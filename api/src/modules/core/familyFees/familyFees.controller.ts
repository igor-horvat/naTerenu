import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { pdf417Png, pdf417SvgPath, pdf417Matrix } from '../../../common/pdf/pdf417';
import { PdfService } from '../../../common/pdf/pdf.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { ChargeIdParam, FeeMemberIdParam } from '../fees/dto';
import { attachmentHeader } from '../members/membersRegister';
import { hub3Bytes, hub3FieldValues, hub3Payload } from '../slips/hub3';
import { SlipMailWorker } from '../slips/slipMail.worker';
import { dayText } from '../slips/slipPdf';
import { centsText, slipCopyValues, slipHub3Fields } from '../slips/slipRules';
import { sendBarcodePng, sendPdf } from '../slips/slipViews';
import { BankLineIdParam, ReasonDto } from '../statements/dto';
import { type ConfirmationLang, confirmationFileName, confirmationNumber, renderConfirmationPdf } from '../statements/paymentConfirmation';
import { giveMeMailTemplatePayment, paymentMailSubject } from '../statements/templates/paymentMail.template';
import { mailLangOf } from '../user/templates/mailChrome';
import {
    AcceptFamilyDto, CashFamilyDto, CreditRefundDto, CreditTransferDto, FamilySlipDto, FamilySlipIdParam, FamilySlipPdfQuery, InstalmentRefuseDto,
    InstalmentRequestDto, InstalmentRequestIdParam, InstalmentRequestsQuery, InstalmentsDto, PaymentGroupIdParam, RefundIdParam, RefundLinkDto,
} from './dto';
import { familySlipRow, refundOrderFields } from './familyFeesRules';
import { FamilyFeesService } from './familyFees.service';
import { familySlipFileName, renderFamilySlipPdf } from './familySlipPdf';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
const json = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return null; }
};

/**
 * ONE PAYMENT FOR SEVERAL CHILDREN, INSTALMENTS AND CREDITS (task 77; PLAN §4.22). NO CARD PAYMENTS: slips, the bank and cash
 * only, and THE APP PREPARES THE DATA, IT NEVER SENDS MONEY.
 *
 *   - THE PAYER (the app's Članarine): a FAMILY SLIP over open charges of several children in one club -- one amount, one
 *     reference, one HUB-3A barcode; each charge keeps its own -- made again when one was paid separately; a request to pay a
 *     charge in instalments (the club decides); a group payment's confirmation.
 *   - THE CLUB (the treasurer and the president): the instalments (2-12 parts adding up to the cent), a charge cancelled into
 *     the member's credit, the requests, a family's open charges and cash for a family in ONE entry with ONE confirmation, a
 *     family line's split accepted, the credits -- paid back by cash (an isplatnica in Blagajna) or by bank (the order's data
 *     to copy; paid when the statement's line comes), moved to a brother or sister with the payer's consent, logged.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user (FamilyPickCheck / MemberFeesAccessCheck for a payer;
 * ClubAccessGet + ClubWriteCheck for the club). AFTER A CHANGE the procs' `watchers` get `fees:changed`, the club's screens
 * `club:changed` ('fees', 'statements', 'treasury'), the `alerts` go out (ClubsNotifyService.fanOut). EVERY CLUB ACTION IS
 * AUDITED (runAudited, refusals too); the payer's own steps are not (their own slips and requests, as task 13's "Plati").
 */
@ApiTags('familyFees')
@ApiForbiddenResponse({ description: 'Not a member you pay for (118162), no such family slip / request / refund / group of yours (118163, 118170, 118176, 118183), no role that allows it (117001, 117002), no such charge or member (117609, 117501).' })
@Controller()
export class FamilyFeesController {
    private readonly logger = new Logger(FamilyFeesController.name);

    constructor(
        private readonly family: FamilyFeesService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
        private readonly realtime: RealtimeGateway,
        private readonly pdfs: PdfService,
        private readonly mail: MailService,
        private readonly slipMails: SlipMailWorker,
    ) { }

    /** The changed members' payers and the club's screens hear at once; the alerts go out. Best effort. */
    private afterChange(requestID: string, clubID: number, ret: ReturnData | null, what: string[] = ['fees']): void {
        if (!ret) return;
        const seen = new Set<string>();
        for (const w of pickSet(ret['data'], 'watchers')) {
            const userID = Number(w['UserID'] ?? 0);
            const memberID = Number(w['MemberID'] ?? 0);
            const key = `${String(userID)}:${String(memberID)}`;
            if (!userID || seen.has(key)) continue;
            seen.add(key);
            try { this.realtime.emitToUser(userID, 'fees:changed', { MemberID: memberID }); } catch (err) {
                this.logger.warn({ requestID, message: '|realtime fees:changed failed', err });
            }
        }
        this.notify.fanOut(requestID, ret);
        if (clubID) for (const x of what) this.notify.afterClubChange(requestID, clubID, x);
    }

    /** A family slip's answer: the slip, its charges (with what changed), and only while it is open the copy values and the barcode. */
    private slipView(d: unknown): Row {
        const slip = pickRow(d, 'slip');
        if (!slip) throw new HttpException('118163', HttpStatus.FORBIDDEN);
        const charges = pickSet(d, 'charges');
        const view: Row = {
            slip: {
                FamilySlipID: Number(slip['FamilySlipID'] ?? 0), ClubID: Number(slip['ClubID'] ?? 0), ClubName: cellText(slip['ClubName']), No: Number(slip['No'] ?? 0),
                Period: cellText(slip['Period']), Model: cellText(slip['Model']), Reference: cellText(slip['Reference']), AmountCents: Number(slip['AmountCents'] ?? 0),
                OpenCents: Number(slip['OpenCents'] ?? 0), Changed: Number(slip['Changed'] ?? 0), State: cellText(slip['State']), CreatedAt: slip['CreatedAt'],
                ReplacedByID: slip['ReplacedByID'] ?? null, UsedAt: slip['UsedAt'] ?? null,
                RecipientName: cellText(slip['RecipientName']), RecipientStreet: cellText(slip['RecipientStreet']), RecipientCity: cellText(slip['RecipientCity']),
            },
            charges: charges.map((c) => ({
                ChargeID: Number(c['ChargeID'] ?? 0), MemberID: Number(c['MemberID'] ?? 0), Name: cellText(c['Name']), Surname: cellText(c['Surname']),
                Kind: cellText(c['Kind']), PlanName: cellText(c['PlanName']), Period: cellText(c['Period']), DueDate: cellText(c['DueDate']).slice(0, 10),
                Reference: cellText(c['Reference']), SlipCents: Number(c['SlipCents'] ?? 0), OpenCents: Number(c['OpenCents'] ?? 0), Status: cellText(c['Status']),
                Changed: Number(c['Changed'] ?? 0),
            })),
            copy: null, barcode: null,
        };
        if (cellText(slip['State']) === 'open') {
            const row = familySlipRow(slip, charges);
            const matrix = pdf417Matrix(hub3Bytes(hub3Payload(slipHub3Fields(row))));
            view['copy'] = slipCopyValues(row);
            view['barcode'] = { Path: pdf417SvgPath(matrix), Cols: matrix.cols, Rows: matrix.rows, RowModules: 3, Quiet: 2 };
        }
        return view;
    }

    // ================================================================================================================
    // THE PAYER (the app's Članarine)
    // ================================================================================================================

    /** What a family slip can be made of: the open charges of the members the caller pays for, per club; their slips. */
    @Get('/fees/mine/family-slips')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ charges: [{ ChargeID, ClubID, ClubName, MemberID, Name, Surname, Kind, PlanName, Period, DueDate, OpenCents, Reference }], slips: [{ FamilySlipID, ClubID, ClubName, No, Reference, AmountCents, State, CreatedAt }] }' })
    async options(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/family-slips => validationOK' });
        const d = (await this.family.slipOptions(requestID, uid(res)))['data'];
        res.json({ charges: pickSet(d, 'charges'), slips: pickSet(d, 'slips') });
    }

    /** ONE SLIP FOR THE FAMILY: 2-30 open charges of members the caller pays for, in one club. */
    @Post('/fees/mine/family-slips')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ slip, charges, copy, barcode } (the barcode only while the slip is open).' })
    @ApiNotAcceptableResponse({ description: 'The charges: 2 to 30, open, of one club (42238, 118161); the reference does not fit (118164).' })
    async make(@RequestID() requestID: string, @Body() body: FamilySlipDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/mine/family-slips => validationOK' });
        res.json(this.slipView((await this.family.slipMake(requestID, uid(res), body.Charges))['data']));
    }

    @Get('/fees/mine/family-slips/:FamilySlipID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ slip { State open | changed | paid | replaced | unavailable, … }, charges, copy, barcode }' })
    async get(@RequestID() requestID: string, @Param() param: FamilySlipIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/family-slips/:id => validationOK' });
        res.json(this.slipView((await this.family.slipGet(requestID, uid(res), param.FamilySlipID))['data']));
    }

    /** The slip made again from its charges still open (the old one is replaced). */
    @Post('/fees/mine/family-slips/:FamilySlipID/remake')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The new slip: { slip, charges, copy, barcode }' })
    @ApiNotAcceptableResponse({ description: 'Fewer than two of its charges are still open (118184).' })
    async remake(@RequestID() requestID: string, @Param() param: FamilySlipIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/mine/family-slips/:id/remake => validationOK' });
        res.json(this.slipView((await this.family.slipRemake(requestID, uid(res), param.FamilySlipID))['data']));
    }

    private async openSlip(requestID: string, res: Response, id: number): Promise<{ row: Row; charges: Row[] }> {
        const d = (await this.family.slipGet(requestID, uid(res), id))['data'];
        const slip = pickRow(d, 'slip');
        if (!slip) throw new HttpException('118163', HttpStatus.FORBIDDEN);
        if (cellText(slip['State']) !== 'open') throw new HttpException(cellText(slip['State']) === 'unavailable' ? '117627' : '117626', HttpStatus.NOT_ACCEPTABLE);
        const charges = pickSet(d, 'charges');
        return { row: familySlipRow(slip, charges), charges };
    }

    @Get('/fees/mine/family-slips/:FamilySlipID/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF (the letter in the payer\'s language, the HUB-3A order in Croatian).' })
    @ApiNotAcceptableResponse({ description: 'The slip is not open (117626), the club takes no payments (117627).' })
    async pdf(@RequestID() requestID: string, @Param() param: FamilySlipIdParam, @Query() query: FamilySlipPdfQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/family-slips/:id/pdf => validationOK' });
        const { row, charges } = await this.openSlip(requestID, res, param.FamilySlipID);
        sendPdf(res, await renderFamilySlipPdf(this.pdfs, row, charges, query.Lang === 'en' ? 'en' : 'hr', zagrebToday()), familySlipFileName(row));
    }

    @Get('/fees/mine/family-slips/:FamilySlipID/png')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The barcode as a PNG (for a banking app that reads a picture).' })
    async png(@RequestID() requestID: string, @Param() param: FamilySlipIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/family-slips/:id/png => validationOK' });
        const { row } = await this.openSlip(requestID, res, param.FamilySlipID);
        sendBarcodePng(res, row, familySlipFileName(row).replace(/\.pdf$/, '.png'));
    }

    /** A payer asks to pay a charge in instalments; the club's treasurers and presidents get the alert. */
    @Post('/fees/mine/charges/:ChargeID/instalment-request')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, ChargeID, MemberID, ClubID, Parts, Status: open }' })
    @ApiNotAcceptableResponse({ description: 'The parts (42240), this charge cannot be split (118167), a request is already open (118169), the club is in setup (117009).' })
    async ask(@RequestID() requestID: string, @Param() param: ChargeIdParam, @Body() body: InstalmentRequestDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/mine/charges/:id/instalment-request => validationOK' });
        const ret = await this.family.requestAdd(requestID, uid(res), param.ChargeID, body.Parts, body.Note ?? '');
        const row = pickRow(ret['data'], 'request') ?? {};
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees']);
        res.json(row);
    }

    @Post('/fees/mine/instalment-requests/:RequestID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, Status: withdrawn }' })
    @ApiNotAcceptableResponse({ description: 'The request is not open (118171).' })
    async withdraw(@RequestID() requestID: string, @Param() param: InstalmentRequestIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/mine/instalment-requests/:id/withdraw => validationOK' });
        const ret = await this.family.requestWithdraw(requestID, uid(res), param.RequestID);
        const row = pickRow(ret['data'], 'request') ?? {};
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees']);
        res.json(row);
    }

    /** A family cash payment's one confirmation, for a payer of EVERY child on it. */
    @Get('/fees/mine/payment-groups/:GroupID/confirmation')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF, as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'Not a cash payment (117653).' })
    async groupConfirmationMine(@RequestID() requestID: string, @Param() param: PaymentGroupIdParam, @Query() query: FamilySlipPdfQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/payment-groups/:id/confirmation => validationOK' });
        await this.sendGroupConfirmation(res, (await this.family.groupMine(requestID, uid(res), param.GroupID))['data'], query.Lang === 'en' ? 'en' : 'hr');
    }

    // ================================================================================================================
    // THE CLUB: instalments, a charge into credit, the requests
    // ================================================================================================================

    /** SPLIT A CHARGE INTO INSTALMENTS (2-12 parts adding up to the cent; the parent cancelled, each part its own reference and slip). */
    @Post('/fees/charges/:ChargeID/instalments')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ charge { ChargeID, ClubID, MemberID, Status: cancelled, Instalments }, parts [{ ChargeID, InstalmentNo, DueDate, AmountCents, PaidCents, Status, Reference }], Slips, SlipsHeld }' })
    @ApiNotAcceptableResponse({ description: 'The parts (42239, 118168), this charge cannot be split (118167), the member left (117614), the request (118170, 118171), closed (117003), paused (117004).' })
    async instalments(@RequestID() requestID: string, @Param() param: ChargeIdParam, @Body() body: InstalmentsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/charges/:id/instalments => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.charge-instalments', targetType: 'charge', targetID: param.ChargeID },
            async () => {
                ret = await this.family.instalments(requestID, actor, param.ChargeID, body.Parts.map((p) => ({ DueDate: p.DueDate, AmountCents: p.AmountCents })), body.RequestID ?? 0);
                return { ...(pickRow(ret['data'], 'charge') ?? {}), ...(pickRow(ret['data'], 'slips') ?? {}) };
            },
            (r) => ({
                summary: `Charge #${String(param.ChargeID)} split into ${String(body.Parts.length)} instalments${body.RequestID ? ` (request #${String(body.RequestID)})` : ''}`,
                details: { clubID: Number(r['ClubID'] ?? 0), memberID: Number(r['MemberID'] ?? 0), parts: body.Parts.map((p) => [p.DueDate, p.AmountCents]), requestID: body.RequestID ?? 0 },
            }));
        if (Number(row['Slips'] ?? 0) > 0) this.slipMails.kick();
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret);
        res.json({ ...row, parts: ret ? pickSet((ret as ReturnData)['data'], 'parts') : [] });
    }

    /** CANCEL A CHARGE INTO THE CREDIT: what was paid of it (or of its instalments) becomes the member's credit. */
    @Post('/fees/charges/:ChargeID/cancel-to-credit')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChargeID, ClubID, MemberID, Status: cancelled, Cancelled (charges), ReleasedCents, CreditCents }' })
    @ApiNotAcceptableResponse({ description: 'A reason (42124, 117612), this charge cannot be cancelled so (118167), closed (117003), paused (117004).' })
    async cancelToCredit(@RequestID() requestID: string, @Param() param: ChargeIdParam, @Body() body: ReasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/charges/:id/cancel-to-credit => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.charge-cancel-to-credit', targetType: 'charge', targetID: param.ChargeID },
            async () => { ret = await this.family.cancelToCredit(requestID, actor, param.ChargeID, body.Reason); return pickRow(ret['data'], 'charge') ?? {}; },
            (r) => ({
                summary: `Charge #${String(param.ChargeID)} cancelled into credit (${cellText(r['ReleasedCents'])} cents released): ${body.Reason.slice(0, 200)}`,
                details: { clubID: Number(r['ClubID'] ?? 0), memberID: Number(r['MemberID'] ?? 0), released: Number(r['ReleasedCents'] ?? 0), reason: body.Reason },
            }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees', 'treasury']);
        res.json(row);
    }

    @Get('/clubs/:ClubID/fees/instalment-requests')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ requests: [{ RequestID, MemberID, Name, Surname, ChargeID, PlanName, Period, AmountCents, OpenCents, DueDate, Parts, Note, Status, AskedByName, CreatedAt, DecisionNote }] }' })
    async requests(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: InstalmentRequestsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/instalment-requests => validationOK' });
        const d = (await this.family.requests(requestID, uid(res), param.ClubID, query.Status ?? ''))['data'];
        res.json({ requests: pickSet(d, 'requests') });
    }

    /** The club says no (approving is the split itself, with the RequestID). */
    @Post('/fees/instalment-requests/:RequestID/refuse')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, ClubID, Status: refused }' })
    @ApiNotAcceptableResponse({ description: 'An answer (42240, 118172), the request is not open (118171).' })
    async refuse(@RequestID() requestID: string, @Param() param: InstalmentRequestIdParam, @Body() body: InstalmentRefuseDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/instalment-requests/:id/refuse => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.instalment-refuse', targetType: 'instalment_request', targetID: param.RequestID },
            async () => { ret = await this.family.requestRefuse(requestID, actor, param.RequestID, body.Note); return pickRow(ret['data'], 'request') ?? {}; },
            (r) => ({ summary: `Instalment request #${String(param.RequestID)} refused`, details: { clubID: Number(r['ClubID'] ?? 0), chargeID: Number(r['ChargeID'] ?? 0) } }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret);
        res.json(row);
    }

    // ================================================================================================================
    // THE CLUB: a family, its cash, a family line
    // ================================================================================================================

    /** A member's brothers and sisters for the club (a common payer): their open charges and the payers' names. */
    @Get('/fees/members/:MemberID/family')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ members: [{ MemberID, MemberNo, Name, Surname, LeftDate, CreditCents }], charges: [{ ChargeID, MemberID, PlanName, Period, DueDate, OpenCents, Reference }], payers: [{ UserID, Name, Surname, MemberIDs }] }' })
    async familyOf(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/members/:id/family => validationOK' });
        const d = (await this.family.family(requestID, uid(res), param.MemberID))['data'];
        res.json({ members: pickSet(d, 'members'), charges: pickSet(d, 'charges'), payers: pickSet(d, 'payers') });
    }

    /** CASH FOR A FAMILY in ONE entry with ONE confirmation, mailed to the payers of every child (not in setup). */
    @Post('/fees/members/:MemberID/cash-family')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GroupID, ClubID, AmountCents, PaidOn, ConfirmationNo, ConfirmationYear, CreditMemberID, payments, Mailed }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42243), a charge not of the family or more than is open (118182), the day (117640), closed (117003), paused (117004).' })
    async cashFamily(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: CashFamilyDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/cash-family => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statements.cash-family', targetType: 'member', targetID: param.MemberID },
            async () => {
                ret = await this.family.cashFamily(requestID, actor, param.MemberID, {
                    AmountCents: body.AmountCents, CreditMemberID: body.CreditMemberID, PayerName: body.PayerName, PaidOn: body.PaidOn, Note: body.Note,
                    Allocations: body.Allocations.map((x) => ({ ChargeID: x.ChargeID, AmountCents: x.AmountCents })),
                });
                return pickRow(ret['data'], 'group') ?? {};
            },
            (r) => ({
                summary: `Family cash payment group #${cellText(r['GroupID'])}: ${cellText(r['AmountCents'])} cents, confirmation ${confirmationNumber(r)}`,
                details: { groupID: Number(r['GroupID'] ?? 0), clubID: Number(r['ClubID'] ?? 0), amountCents: Number(r['AmountCents'] ?? 0), charges: body.Allocations.length },
            }));
        const d = ret ? (ret as ReturnData)['data'] : null;
        const mailed = d ? await this.mailGroupConfirmation(requestID, actor, Number(row['GroupID'] ?? 0), pickSet(d, 'mail')) : 0;
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees', 'treasury']);
        res.json({ ...row, payments: d ? pickSet(d, 'payments') : [], Mailed: mailed });
    }

    /** The group's confirmation to each payer with an address, in their language. Best effort: the payment stands either way. */
    private async mailGroupConfirmation(requestID: string, actor: number, groupID: number, to: Row[]): Promise<number> {
        if (!groupID || to.length === 0) return 0;
        let sent = 0;
        try {
            const d = (await this.family.group(requestID, actor, groupID))['data'];
            const data = { payment: pickRow(d, 'payment') ?? {}, member: pickRow(d, 'member'), club: pickRow(d, 'club'), allocations: pickSet(d, 'allocations') };
            const pdfs = new Map<ConfirmationLang, Buffer>();
            for (const r of to) {
                const email = cellText(r['Email']);
                if (!email) continue;
                const lang = mailLangOf(r['LangID']);
                if (!pdfs.has(lang)) pdfs.set(lang, await renderConfirmationPdf(this.pdfs, data, lang, zagrebToday()));
                const input = {
                    clubName: cellText(data.club?.['ShortName']) || cellText(data.club?.['LegalName']),
                    member: cellText(data.member?.['Name']),
                    amount: `${centsText(Number(data.payment['AmountCents'] ?? 0), lang)} €`, day: dayText(data.payment['PaidOn'], lang),
                    number: confirmationNumber(data.payment), takenBy: cellText(data.payment['TakenByName']),
                };
                const html = giveMeMailTemplatePayment(input, lang);
                const ok = await this.mail.sendThatMail(requestID, email, paymentMailSubject(input, lang), htmlMailToTextMail(html), html,
                    { filename: confirmationFileName(data.payment), content: pdfs.get(lang)!, contentType: 'application/pdf' }, 'payment_confirmation');
                if (ok) sent++;
            }
            await this.family.groupMailed(requestID, groupID, sent);
        } catch (err) {
            this.logger.warn({ requestID, message: `|family confirmation mail failed (the payment stands): ${err instanceof Error ? err.message : String(err)}` });
        }
        return sent;
    }

    private async sendGroupConfirmation(res: Response, d: unknown, lang: ConfirmationLang): Promise<void> {
        const payment = pickRow(d, 'payment');
        if (!payment) throw new HttpException('118183', HttpStatus.FORBIDDEN);
        if (cellText(payment['Method']) !== 'cash') throw new HttpException('117653', HttpStatus.NOT_ACCEPTABLE);
        const pdf = await renderConfirmationPdf(this.pdfs, { payment, member: pickRow(d, 'member'), club: pickRow(d, 'club'), allocations: pickSet(d, 'allocations') }, lang, zagrebToday());
        sendPdf(res, pdf, confirmationFileName(payment));
    }

    @Get('/payment-groups/:GroupID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ payment (the group), member (the names), club, allocations, payments (one per member) }' })
    async group(@RequestID() requestID: string, @Param() param: PaymentGroupIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET payment-groups/:id => validationOK' });
        const d = (await this.family.group(requestID, uid(res), param.GroupID))['data'];
        res.json({ payment: pickRow(d, 'payment'), member: pickRow(d, 'member'), club: pickRow(d, 'club'), allocations: pickSet(d, 'allocations'), payments: pickSet(d, 'payments') });
    }

    @Get('/payment-groups/:GroupID/confirmation')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF, as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'Not a cash payment (117653).' })
    async groupConfirmation(@RequestID() requestID: string, @Param() param: PaymentGroupIdParam, @Query() query: FamilySlipPdfQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET payment-groups/:id/confirmation => validationOK' });
        await this.sendGroupConfirmation(res, (await this.family.group(requestID, uid(res), param.GroupID))['data'], query.Lang === 'en' ? 'en' : 'hr');
    }

    /** ACCEPT A FAMILY LINE'S SPLIT (worked out again now: oldest due first), the rest a credit of the member picked. */
    @Post('/bank-lines/:TransactionID/accept-family')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TransactionID, StatementID, ClubID, Status: matched, MatchKind: family, PaymentGroupID, … }' })
    @ApiNotAcceptableResponse({ description: 'The credit\'s member is not on the slip (118166), no family slip of that number (118165), the line is decided (117636), closed (117003), paused (117004).' })
    async acceptFamily(@RequestID() requestID: string, @Param() param: BankLineIdParam, @Body() body: AcceptFamilyDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST bank-lines/:id/accept-family => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statements.line-accept-family', targetType: 'bank_line', targetID: param.TransactionID },
            async () => { ret = await this.family.acceptFamily(requestID, actor, param.TransactionID, body.CreditMemberID ?? 0); return pickRow(ret['data'], 'line') ?? {}; },
            (r) => ({
                summary: `Bank line #${String(param.TransactionID)} accepted as a family payment (group #${cellText(r['PaymentGroupID'])})`,
                details: { clubID: Number(r['ClubID'] ?? 0), groupID: Number(r['PaymentGroupID'] ?? 0), creditMemberID: body.CreditMemberID ?? 0 },
            }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees', 'statements', 'treasury']);
        res.json({ ...row, Suggestion: json(row['Suggestion']) });
    }

    // ================================================================================================================
    // THE CLUB: credits -- paid back, moved, listed
    // ================================================================================================================

    /** The refund's answer: the row, and for a bank one THE ORDER'S DATA to copy (the club pays the payee) with its barcode. */
    private refundView(d: unknown): Row {
        const r = pickRow(d, 'refund');
        if (!r) throw new HttpException('118176', HttpStatus.FORBIDDEN);
        if (cellText(r['Method']) !== 'bank' || cellText(r['Status']) !== 'prepared') return { refund: r, order: null, barcode: null };
        const f = refundOrderFields(r);
        const v = hub3FieldValues(f);
        const matrix = pdf417Matrix(hub3Bytes(hub3Payload(f)));
        return {
            refund: r,
            order: { FromIban: cellText(r['ClubIban']), Payer: v[3], ToIban: v[9], Recipient: v[6], Model: v[10], Reference: v[11], Purpose: v[12],
                Description: v[13], Amount: centsText(Number(r['AmountCents'] ?? 0), 'hr') },
            barcode: { Path: pdf417SvgPath(matrix), Cols: matrix.cols, Rows: matrix.rows, RowModules: 3, Quiet: 2 },
        };
    }

    /** PAY A CREDIT BACK, by cash (an isplatnica now) or by bank (prepared: the order's data; paid when the statement's line comes). */
    @Post('/fees/members/:MemberID/refunds')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ refund { RefundID, Method, AmountCents, Status prepared | paid, CashDocNo, … }, order (bank), barcode (bank) }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42241), more than the credit (118174), the method, the payee or the IBAN (118175), the day (117640), closed (117003), paused (117004).' })
    async refund(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: CreditRefundDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/refunds => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.credit-refund', targetType: 'member', targetID: param.MemberID },
            async () => { ret = await this.family.refund(requestID, actor, param.MemberID, body); return pickRow(ret['data'], 'refund') ?? {}; },
            (r) => ({
                summary: `Credit refund #${cellText(r['RefundID'])} (${body.Method}, ${String(body.AmountCents)} cents) for member #${String(param.MemberID)}`,
                details: { refundID: Number(r['RefundID'] ?? 0), clubID: Number(r['ClubID'] ?? 0), method: body.Method, amountCents: body.AmountCents },
            }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees', 'treasury']);
        res.json(this.refundView(ret ? (ret as ReturnData)['data'] : null));
    }

    @Get('/fees/refunds/:RefundID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ refund, order (a prepared bank refund: what to copy into the club\'s internet banking), barcode }' })
    async refundGet(@RequestID() requestID: string, @Param() param: RefundIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/refunds/:id => validationOK' });
        res.json(this.refundView((await this.family.refundGet(requestID, uid(res), param.RefundID))['data']));
    }

    @Get('/fees/refunds/:RefundID/png')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'A prepared bank refund\'s order as a PDF417 PNG (a banking app that reads a picture).' })
    async refundPng(@RequestID() requestID: string, @Param() param: RefundIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/refunds/:id/png => validationOK' });
        const r = pickRow((await this.family.refundGet(requestID, uid(res), param.RefundID))['data'], 'refund');
        if (!r) throw new HttpException('118176', HttpStatus.FORBIDDEN);
        if (cellText(r['Method']) !== 'bank' || cellText(r['Status']) !== 'prepared') throw new HttpException('118176', HttpStatus.FORBIDDEN);
        const png = pdf417Png(pdf417Matrix(hub3Bytes(hub3Payload(refundOrderFields(r)))), 8, 4);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Disposition', attachmentHeader(`Povrat-preplate-${String(param.RefundID)}.png`));
        res.setHeader('Cache-Control', 'no-store');
        res.end(png);
    }

    @Post('/fees/refunds/:RefundID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ refund (Status cancelled) } -- a paid cash one: its isplatnica reversed (storno); the credit is the member\'s again' })
    @ApiNotAcceptableResponse({ description: 'A reason (42124, 117612), a refund paid by bank cannot be cancelled (118176).' })
    async refundCancel(@RequestID() requestID: string, @Param() param: RefundIdParam, @Body() body: ReasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/refunds/:id/cancel => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.credit-refund-cancel', targetType: 'credit_refund', targetID: param.RefundID },
            async () => { ret = await this.family.refundCancel(requestID, actor, param.RefundID, body.Reason); return pickRow(ret['data'], 'refund') ?? {}; },
            (r) => ({ summary: `Credit refund #${String(param.RefundID)} cancelled: ${body.Reason.slice(0, 200)}`, details: { clubID: Number(r['ClubID'] ?? 0), reason: body.Reason } }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees', 'treasury']);
        res.json({ refund: row });
    }

    /** A prepared bank refund is this outgoing statement line (when the automatic link did not find it). */
    @Post('/fees/refunds/:RefundID/link')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ refund (Status paid, TransactionID) }' })
    @ApiNotAcceptableResponse({ description: 'The line does not fit the refund (118185).' })
    async refundLink(@RequestID() requestID: string, @Param() param: RefundIdParam, @Body() body: RefundLinkDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/refunds/:id/link => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.credit-refund-link', targetType: 'credit_refund', targetID: param.RefundID },
            async () => { ret = await this.family.refundLink(requestID, actor, param.RefundID, body.TransactionID); return pickRow(ret['data'], 'refund') ?? {}; },
            (r) => ({ summary: `Credit refund #${String(param.RefundID)} linked to bank line #${String(body.TransactionID)}`, details: { clubID: Number(r['ClubID'] ?? 0), transactionID: body.TransactionID } }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret, ['fees', 'statements', 'treasury']);
        res.json({ refund: row });
    }

    /** MOVE A CREDIT TO A BROTHER OR SISTER, only with one of their common payers' consent (who, how, when: logged). */
    @Post('/fees/members/:MemberID/credit-transfer')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TransferID, ClubID, FromMemberID, ToMemberID, AmountCents, OutChargeID, InChargeID, AgreedByName, AgreedHow, AgreedOn, UsedCents }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42242), not another member of the club (118177), not a brother or sister or the payer is not theirs (118178), more than the credit (118179), how or when it was agreed (118180).' })
    async transfer(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: CreditTransferDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/credit-transfer => validationOK' });
        const actor = uid(res);
        let ret: ReturnData | null = null;
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.credit-transfer', targetType: 'member', targetID: param.MemberID },
            async () => { ret = await this.family.transfer(requestID, actor, param.MemberID, body); return pickRow(ret['data'], 'transfer') ?? {}; },
            (r) => ({
                summary: `Credit of ${String(body.AmountCents)} cents moved from member #${String(param.MemberID)} to #${String(body.ToMemberID)} (agreed ${body.AgreedHow} on ${body.AgreedOn})`,
                details: { transferID: Number(r['TransferID'] ?? 0), clubID: Number(r['ClubID'] ?? 0), toMemberID: body.ToMemberID, amountCents: body.AmountCents,
                    agreedHow: body.AgreedHow, agreedOn: body.AgreedOn },
            }));
        this.afterChange(requestID, Number(row['ClubID'] ?? 0), ret);
        res.json(row);
    }

    /** The club's credits (members who left first), the refunds and the transfers. */
    @Get('/clubs/:ClubID/fees/credits')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ credits: [{ MemberID, MemberNo, Name, Surname, LeftDate, CreditCents, LastPayerName, LastPayerIban }], refunds, transfers }' })
    async credits(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/credits => validationOK' });
        const d = (await this.family.credits(requestID, uid(res), param.ClubID))['data'];
        res.json({ credits: pickSet(d, 'credits'), refunds: pickSet(d, 'refunds'), transfers: pickSet(d, 'transfers') });
    }
}
