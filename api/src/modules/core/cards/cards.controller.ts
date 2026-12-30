import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { PdfService } from '../../../common/pdf/pdf.service';
import { EventIdParam } from '../calendar/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { sendPdf } from '../slips/slipViews';
import { cardFileName, renderCardPdf } from './cardPdf';
import { cardKeyContext, newKeyHex, newRef, printCode } from './cardRules';
import { CardsService } from './cards.service';
import { CardCancelDto, CardIdParam, CardMemberIdParam, CardPdfQuery, CardSheetQuery } from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
const KEY_RE = /^[0-9a-f]{64}$/;

/**
 * THE MEMBERSHIP CARD (task 78; PLAN §4.23): the card in the app, the printed card for a child without a phone, and the
 * coach's check-in list.
 *
 *   - GET /cards/mine: my cards and my children's (own, full, helper), EACH WITH ITS KEY (hex), so the phone makes the code
 *     every 30 seconds with no signal (cardRules.ts appCode; the app's twin utils/cardCode.ts). A member with no app card gets
 *     one here (MemberCardIssue 'app'; the key made and encrypted HERE, context 'card:<Ref>'). A printed card's key never
 *     leaves the API: the phone only shows that one exists.
 *   - POST /members/:id/cards/print, GET /cards/:id/pdf: a printed card (own / full, or the board; never a helper). Printing
 *     again cancels the one before.
 *   - POST /cards/:id/cancel: lost, renewed (an app card: the next GET /cards/mine makes a new key), left (the board).
 *   - GET /members/:id/cards: the console's member panel (the board): the cards' history, no key, no Ref.
 *   - GET /events/:id/attendance/cards?Date=: THE SHEET'S MEMBERS' KEYS for a coach's phone (AttendanceAccessCheck), the
 *     cancelled cards' Refs, whether the fee is paid as the caller sees it today. The marks a scan makes go through the
 *     sheet's own PUT /events/:id/attendance (Via 'scan', ScanMark 'offline').
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. The table is its own log (IssuedBy, CancelledBy, CancelReason),
 * so nothing is audited twice. A key is decrypted only into the answer that needs it, never logged.
 */
@ApiTags('cards')
@ApiForbiddenResponse({ description: 'No such card or member for you (118186), a helper cannot print or cancel (118187), not a sheet of your groups (117721).' })
@Controller()
export class CardsController {
    private readonly logger = new Logger(CardsController.name);

    constructor(
        private readonly cards: CardsService,
        private readonly crypto: FieldCryptoService,
        private readonly pdfs: PdfService,
        private readonly notify: ClubsNotifyService,
    ) { }

    private keyOf(row: Row): string | null {
        const ref = cellText(row['Ref']);
        const key = this.crypto.decrypt(cardKeyContext(ref), row['SecretEnc']);
        return key && KEY_RE.test(key) ? key : null;
    }

    /** A new card's Ref and its key, encrypted (117516 when the server has no field key: a key is never stored plain). */
    private newCard(): { ref: string; key: string; enc: string } {
        if (!this.crypto.ready()) throw new HttpException('117516', HttpStatus.NOT_ACCEPTABLE);
        const ref = newRef();
        const key = newKeyHex();
        return { ref, key, enc: this.crypto.encrypt(cardKeyContext(ref), key) };
    }

    // ================================================================================================================
    // THE HOLDER (Moje › Članska iskaznica)
    // ================================================================================================================

    @Get('/cards/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ServerTime, members [{ MemberID, ClubID, ClubName, ClubStatus, Name, Surname, Level own | full | helper, MemberNo, Category (null for a helper), Groups, Season, CanPrint, card { CardID, Ref, Key, IssuedAt } | null, printed { CardID, PrintNo, IssuedAt } | null }] }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET cards/mine => validationOK' });
        const userID = uid(res);
        let d = (await this.cards.mine(requestID, userID))['data'];
        const missing = pickSet(d, 'missing').map((m) => Number(m['MemberID'] ?? 0)).filter((id) => id > 0);
        if (missing.length && this.crypto.ready()) {
            for (const memberID of missing) {
                const c = this.newCard();
                await this.cards.issue(requestID, userID, memberID, 'app', c.ref, c.enc);
            }
            d = (await this.cards.mine(requestID, userID))['data'];
        }
        const cards = pickSet(d, 'cards');
        const members = pickSet(d, 'members').map((m) => {
            const id = Number(m['MemberID'] ?? 0);
            const app = cards.find((k) => Number(k['MemberID']) === id && cellText(k['Kind']) === 'app');
            const key = app ? this.keyOf(app) : null;
            const printed = cards.find((k) => Number(k['MemberID']) === id && cellText(k['Kind']) === 'print');
            return {
                MemberID: id, ClubID: Number(m['ClubID'] ?? 0), ClubName: cellText(m['ClubName']), ClubStatus: cellText(m['ClubStatus']),
                Name: cellText(m['Name']), Surname: cellText(m['Surname']), Level: cellText(m['Level']),
                MemberNo: m['MemberNo'] === null || m['MemberNo'] === undefined ? null : Number(m['MemberNo']),
                Category: m['Category'] === null || m['Category'] === undefined ? null : cellText(m['Category']),
                Groups: cellText(m['Groups']), Season: cellText(m['Season']), CanPrint: Number(m['CanPrint'] ?? 0),
                card: app && key ? { CardID: Number(app['CardID'] ?? 0), Ref: cellText(app['Ref']), Key: key, IssuedAt: cellText(app['IssuedAt']) } : null,
                printed: printed ? { CardID: Number(printed['CardID'] ?? 0), PrintNo: Number(printed['PrintNo'] ?? 0), IssuedAt: cellText(printed['IssuedAt']) } : null,
            };
        });
        res.json({ ServerTime: new Date().toISOString(), members });
    }

    /** A PRINTED CARD for a member (own / full, or the board): a new Ref and key; the card printed before is cancelled. */
    @Post('/members/:MemberID/cards/print')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ CardID, MemberID, ClubID, Kind: print, PrintNo, IssuedAt } -- then GET /cards/:CardID/pdf' })
    @ApiNotAcceptableResponse({ description: 'The member left (118188), the server has no field key (117516), closed (117003), paused (117004).' })
    async print(@RequestID() requestID: string, @Param() param: CardMemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/:id/cards/print => validationOK' });
        const c = this.newCard();
        const ret = await this.cards.issue(requestID, uid(res), param.MemberID, 'print', c.ref, c.enc);
        const card = pickRow(ret['data'], 'card') ?? {};
        const clubID = Number(card['ClubID'] ?? 0);
        if (clubID) this.notify.afterClubChange(requestID, clubID, 'cards');
        res.json({
            CardID: Number(card['CardID'] ?? 0), MemberID: Number(card['MemberID'] ?? 0), ClubID: clubID, Kind: 'print',
            PrintNo: Number(card['PrintNo'] ?? 0), IssuedAt: cellText(card['IssuedAt']),
        });
    }

    /** The printed card as a PDF (an active printed card only). Drawn when asked for, never stored. */
    @Get('/cards/:CardID/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF, as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'The card is cancelled (118189).' })
    async pdf(@RequestID() requestID: string, @Param() param: CardIdParam, @Query() query: CardPdfQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET cards/:id/pdf => validationOK' });
        const d = (await this.cards.get(requestID, uid(res), param.CardID))['data'];
        const card = pickRow(d, 'card');
        const member = pickRow(d, 'member');
        const club = pickRow(d, 'club');
        if (!card || !member || !club) throw new HttpException('118186', HttpStatus.FORBIDDEN);
        const key = this.keyOf(card);
        if (!key) throw new HttpException('117516', HttpStatus.NOT_ACCEPTABLE);
        const lang = query.Lang === 'en' ? 'en' : 'hr';
        const holder = { Name: cellText(member['Name']), Surname: cellText(member['Surname']), Groups: cellText(member['Groups']), Season: cellText(member['Season']) };
        const print = { Ref: cellText(card['Ref']), Code: printCode(cellText(card['Ref']), key), PrintNo: Number(card['PrintNo'] ?? 0), IssuedAt: cellText(card['IssuedAt']) };
        sendPdf(res, await renderCardPdf(this.pdfs, { ShortName: cellText(club['ShortName']), Name: cellText(club['Name']) }, holder, print, lang),
            cardFileName(holder, print, lang));
    }

    /** CANCEL A CARD: lost (a printed card, or a phone), renewed (an app card: the next GET /cards/mine makes a new one), left (the board). */
    @Post('/cards/:CardID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ CardID, MemberID, Kind, Status: cancelled, CancelledAt, CancelReason }' })
    @ApiNotAcceptableResponse({ description: 'The reason (42245), already cancelled (118189), closed (117003), paused (117004).' })
    async cancel(@RequestID() requestID: string, @Param() param: CardIdParam, @Body() body: CardCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST cards/:id/cancel => validationOK' });
        const ret = await this.cards.cancel(requestID, uid(res), param.CardID, body.Reason);
        const card = pickRow(ret['data'], 'card') ?? {};
        res.json({
            CardID: Number(card['CardID'] ?? 0), MemberID: Number(card['MemberID'] ?? 0), Kind: cellText(card['Kind']), Status: cellText(card['Status']),
            CancelledAt: cellText(card['CancelledAt']), CancelReason: cellText(card['CancelReason']),
        });
    }

    // ================================================================================================================
    // THE CLUB: the console's member panel, the coach's check-in list
    // ================================================================================================================

    @Get('/members/:MemberID/cards')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member { MemberID, ClubID, Name, Surname, HasLeft }, cards [{ CardID, Kind, PrintNo, Status, IssuedAt, IssuedByName, CancelledAt, CancelledByName, CancelReason }], my { CanEdit } }' })
    async clubMember(@RequestID() requestID: string, @Param() param: CardMemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/:id/cards => validationOK' });
        const d = (await this.cards.clubMember(requestID, uid(res), param.MemberID))['data'];
        res.json({ member: pickRow(d, 'member') ?? null, cards: pickSet(d, 'cards'), my: pickRow(d, 'my') ?? { CanEdit: 0 } });
    }

    /** THE CHECK-IN LIST: the keys of the sheet's members (the phone checks a code with no signal), the cancelled Refs, the fees as the caller sees them. */
    @Get('/events/:EventID/attendance/cards')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { CanWrite, WriteCode, Fees: state | owes, ServerTime }, cards [{ CardID, MemberID, Kind, Ref, Key }], cancelled [{ MemberID, Kind, Ref, CancelledAt }], fees [{ MemberID, FeeState } | { MemberID, Owes }] }' })
    @ApiNotAcceptableResponse({ description: 'The day (42246), not a day of it (117707).' })
    async sheet(@RequestID() requestID: string, @Param() param: EventIdParam, @Query() query: CardSheetQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/:id/attendance/cards => validationOK' });
        const d = (await this.cards.sheet(requestID, uid(res), param.EventID, query.Date))['data'];
        const cards = pickSet(d, 'cards').flatMap((k) => {
            const key = this.keyOf(k);
            return key ? [{ CardID: Number(k['CardID'] ?? 0), MemberID: Number(k['MemberID'] ?? 0), Kind: cellText(k['Kind']), Ref: cellText(k['Ref']), Key: key }] : [];
        });
        res.json({ my: pickRow(d, 'my') ?? {}, cards, cancelled: pickSet(d, 'cancelled'), fees: pickSet(d, 'fees') });
    }
}
