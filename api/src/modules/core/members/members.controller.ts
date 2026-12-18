import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { isValidOib } from '../../../common/validation/oib';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { MemberDto, MemberGroupsDto, MemberIdParam, MemberLeftDto, MembersExportQuery, MembersQuery } from './dto';
import { dayOf, memberOibScope } from './memberRules';
import { OibWrite, MembersService } from './members.service';
import { RegisterRow, attachmentHeader, registerFileBase, registerPdf, registerXlsx } from './membersRegister';

type Row = Record<string, unknown>;
const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * MEMBERS (PLAN §4.0-§4.2, §5.4; task 08): the club's own record of a person, and the statutory members list.
 *
 * NO AUTHORISATION IN HERE: every proc takes the caller's UserID from the token and decides -- ClubAccessGet for the
 * club's people (and WHICH COLUMNS a role gets: the procs send a coach no OIB and no address, a treasurer names,
 * groups and payer contacts), MemberAccessCheck for a parent or a member. A member's club comes from the member's row,
 * never from the request.
 *
 * THE OIB (PLAN §5.7): checked and ENCRYPTED HERE before the proc (FieldCryptoService; context and hash scope
 * 'member-oib:<ClubID>'), opened here after it -- and only in the rows the proc gave an `OibEnc`, which it gives only
 * to the president and the secretary. No OIB is ever logged, and none reaches the database readable.
 *
 * Routes with a fixed word come before '/:MemberID', or the word would be read as an id.
 */
@ApiTags('members')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002), or no such member for you (117501).' })
@Controller()
export class MembersController {
    private readonly logger = new Logger(MembersController.name);

    constructor(
        private readonly members: MembersService,
        private readonly notify: ClubsNotifyService,
        private readonly crypto: FieldCryptoService,
        private readonly pdf: PdfService,
        private readonly audit: AuditService,
    ) { }

    /** `OibEnc` -> `Oib` in a row the proc gave it to (the president and the secretary); null + OibUnreadable when it does not open. */
    private openOib(row: Row | null, clubID: number): Row | null {
        if (!row || !('OibEnc' in row)) return row;
        const { OibEnc: enc, ...rest } = row;
        if (enc === null || enc === undefined || enc === '') return { ...rest, Oib: null };
        const oib = this.crypto.decrypt(memberOibScope(clubID), enc);
        return oib === null ? { ...rest, Oib: null, OibUnreadable: 1 } : { ...rest, Oib: oib };
    }

    /** What ClubMemberSave gets for the OIB: absent = keep, null = clear, a value = its ciphertext and keyed hash. */
    private oibWrite(oib: string | null | undefined, clubID: number): OibWrite {
        if (oib === undefined) return { mode: 0, enc: null, hash: null };
        if (oib === null) return { mode: 2, enc: null, hash: null };
        // Never a plain value in the database: without the key the OIB is refused, not stored.
        if (!this.crypto.ready()) throw new HttpException('117516', HttpStatus.NOT_ACCEPTABLE);
        const scope = memberOibScope(clubID);
        return { mode: 1, enc: this.crypto.encrypt(scope, oib), hash: this.crypto.oibHash(scope, oib) };
    }

    // ---- the parents' and the members' side (MemberAccessCheck) --------------------------------------------------

    /** My memberships and my children's: the clubs where I am a member or a parent (GET /clubs lists my club roles). */
    @Get('/members/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ members: [{ MemberID, ClubID, ClubName, ClubStatus, PersonID, Name, Surname, Level: own | full | helper, MemberNo, Category (null for a helper), HasLeft, CanSeeList, Groups }] }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/mine => validationOK' });
        res.json({ members: pickSet((await this.members.mine(requestID, uid(res)))['data'], 'members') });
    }

    /** My own member record or my child's, by my level: a helper gets the name, the club and the groups. Never the OIB. */
    @Get('/members/mine/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member: { MemberID, ClubID, ClubName, Name, Surname, Level, HasLeft, [own / full: MemberNo, BirthDate, JoinedDate, Category, LeftDate, Address, PostalCode, City, HasOib, PersonID, IsMinor; helper: IsPayer] }, groups: [{ GroupID, Name, Sport, PlaceName, FromDate }], adults: [{ GuardianID, Name, Surname, Relation, Level, IsMe, IsPayer, IsNamedPayer }] (own / full), myContact: { ContactID, Phone, Email } | null, requests: [{ RequestID, Kind, Field, NewValue, Note, Status, DecideReason, CreatedAt, DecidedAt }] (mine) }' })
    async mineGet(@RequestID() requestID: string, @Param() param: MemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/mine/:id => validationOK' });
        const d = (await this.members.mineGet(requestID, uid(res), param.MemberID))['data'];
        // task 10: the child's adults by name with who pays, MY OWN contact row and my requests -- a helper gets none of them.
        res.json({
            member: pickRow(d, 'member'), groups: pickSet(d, 'groups'), adults: pickSet(d, 'adults'), myContact: pickRow(d, 'myContact') ?? null,
            requests: pickSet(d, 'requests'),
        });
    }

    /**
     * THE MEMBERS LIST FOR MEMBERS (PLAN §4.2 step 3, §9 question 11): a member of full age, for themself. With the club's
     * switch on: the names and categories of the members of full age. Off (the default): `Open: 0` and no rows -- the app
     * says "Popis članova dostupan je na uvid kod tajnika".
     */
    @Get('/clubs/:ClubID/members/for-members')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, ClubName, Open: 0 | 1, members: [{ Name, Surname, Category }] }' })
    @ApiNotAcceptableResponse({ description: 'Only members of full age (117513).' })
    async forMembers(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/members/for-members => validationOK' });
        const d = (await this.members.forMembers(requestID, uid(res), param.ClubID))['data'];
        res.json({ ...(pickRow(d, 'list') ?? {}), members: pickSet(d, 'members') });
    }

    // ---- the statutory members list as a file ---------------------------------------------------------------------

    /**
     * THE STATUTORY MEMBERS LIST (popis članova, Zakon o udrugama čl. 12) as PDF or Excel, for a day ("stanje na dan"),
     * with or without former members: the president or the secretary; an Uprava feature (free now). EVERY EXPORT IS
     * AUDITED -- who, when, which day, which format -- a refusal too ('members.list-export').
     */
    @Get('/clubs/:ClubID/members/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The file (application/pdf, or the Excel type), as an attachment.' })
    @ApiNotAcceptableResponse({ description: 'A day in the future (117515), a bad format or date (42085), not in the club\'s plan (117401).' })
    async export(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: MembersExportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/members/export => validationOK' });
        const actor = uid(res);
        const former = query.Former === 1;
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'members.list-export', targetType: 'club', targetID: param.ClubID },
            async () => {
                const d = (await this.members.register(requestID, actor, param.ClubID, query.Date ?? null, former ? 1 : 0))['data'];
                const club = pickRow(d, 'club') ?? {};
                const onDate = dayOf(pickRow(d, 'summary')?.['OnDate']) ?? query.Date ?? '';
                const scope = memberOibScope(param.ClubID);
                const rows: RegisterRow[] = pickSet(d, 'register').map((r) => ({
                    Name: cellText(r['Name']), Surname: cellText(r['Surname']), Oib: this.crypto.decrypt(scope, r['OibEnc']) ?? '',
                    BirthDate: dayOf(r['BirthDate']), JoinedDate: dayOf(r['JoinedDate']), Category: cellText(r['Category']), LeftDate: dayOf(r['LeftDate']),
                }));
                const input = {
                    club: {
                        LegalName: cellText(club['LegalName']), Oib: cellText(club['Oib']), Address: cellText(club['Address']),
                        PostalCode: cellText(club['PostalCode']), City: cellText(club['City']),
                    },
                    rows, onDate, withFormer: former, printedOn: dayOf(new Date()) ?? '',
                };
                const file = query.Format === 'pdf' ? await registerPdf(this.pdf, input) : await registerXlsx(input);
                return { file, onDate, rows: rows.length, base: registerFileBase(cellText(club['ShortName']), onDate) };
            },
            // The day, the format and the count: never a name or an OIB.
            (r) => ({
                summary: `Members list of club #${String(param.ClubID)} as ${query.Format}, state on ${r.onDate}, former members: ${former ? 'yes' : 'no'} (${String(r.rows)} rows)`,
                details: { format: query.Format, onDate: r.onDate, withFormer: former, rows: r.rows },
            }));
        const pdfName = pdfFileName(out.base);
        res.setHeader('Content-Type', query.Format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', attachmentHeader(query.Format === 'pdf' ? pdfName : pdfName.replace(/\.pdf$/, '.xlsx')));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(out.file);
    }

    // ---- the club's side: the list, add ---------------------------------------------------------------------------

    /**
     * The club's members as far as my role sees them, with search and filters. A coach and a team manager get only who
     * is now in their groups, with no OIB and no address; `GroupID` makes it a group's roster.
     */
    @Get('/clubs/:ClubID/members')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ members: [...], my: { IsPresident, IsTreasurer, IsSecretary, IsCoach, IsTeamManager, CanEdit }, missing: { Members, NoOib, NoBirthDate, NoJoined, NoAddress, NoGroup, NoContact } | null }. A row: the president / secretary { MemberID, MemberNo, Name, Surname, BirthDate, Sex, Category, JoinedDate, LeftDate, City, IsMinor, HasOib, HasAddress, HasContact, Claimed, Groups, GroupIDs }; the treasurer { MemberID, MemberNo, Name, Surname, Category, LeftDate, Groups, GroupIDs }; a coach / team manager { MemberID, MemberNo, Name, Surname, BirthDate, IsMinor, Groups, GroupIDs }.' })
    @ApiNotAcceptableResponse({ description: 'A group that is not yours to see (117505), a bad filter (42084).' })
    async list(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: MembersQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/members => validationOK' });
        const search = query.Search ?? '';
        // An OIB typed into the search is looked up by its keyed hash (the proc uses it only for the president / secretary).
        const digits = search.replace(/[\s.\-/]/g, '');
        const oibHash = isValidOib(digits) && this.crypto.ready() ? this.crypto.oibHash(memberOibScope(param.ClubID), digits) : '';
        const d = (await this.members.list(requestID, uid(res), param.ClubID, oibHash ? '' : search, oibHash, query.GroupID ?? 0,
            query.Category ?? '', query.Status ?? 'active', query.Missing ?? '', query.Claim ?? ''))['data'];
        res.json({ members: pickSet(d, 'members'), my: pickRow(d, 'my'), missing: pickRow(d, 'missing') });
    }

    /** A new member: the president or the secretary. The number is the club's next free one (or `MemberNo`, when free). */
    @Post('/clubs/:ClubID/members')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MemberID, ClubID, MemberNo, Created: 1 }' })
    @ApiNotAcceptableResponse({ description: 'No name / a bad value (42072-42080, 117502), that OIB is already a member here (117503), the number is taken (117504), a group that is not this season\'s (117505), no encryption key (117516), closed (117003), paused (117004).' })
    async add(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: MemberDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/members => validationOK' });
        const oib = this.oibWrite(body.Oib ?? undefined, param.ClubID);
        const ret = await this.members.save(requestID, uid(res), param.ClubID, 0, body, oib);
        this.notify.afterClubChange(requestID, param.ClubID, 'members');
        res.json(pickRow(ret['data'], 'member'));
    }

    // ---- one member, by its own id (the club comes from the row) ---------------------------------------------------

    /** A member's page, per role: the OIB only for the president and the secretary; a coach gets no OIB and no address. */
    @Get('/members/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member, groups, contacts, changes, my }. member: the president / secretary { MemberID, ClubID, MemberNo, Name, Surname, Oib, HasOib, BirthDate, Sex, Address, PostalCode, City, JoinedDate, Category, LeftDate, LeftReason, Note, IsMinor, Claimed, CreatedAt }; the treasurer { MemberID, ClubID, MemberNo, Name, Surname, Category, LeftDate } with the payer contacts; a coach / team manager (a member now in their group) { MemberID, ClubID, MemberNo, Name, Surname, BirthDate, IsMinor }. changes (the log of the statutory fields) only for the president / secretary.' })
    async get(@RequestID() requestID: string, @Param() param: MemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/:id => validationOK' });
        const d = (await this.members.get(requestID, uid(res), param.MemberID))['data'];
        const raw = pickRow(d, 'member');
        const clubID = Number(raw?.['ClubID'] ?? 0);
        const scope = memberOibScope(clubID);
        // The log's OIB values are ciphertext too: opened for whoever got the log (the president and the secretary).
        const changes = pickSet(d, 'changes').map((c) => (c['Field'] === 'Oib'
            ? { ...c, OldValue: c['OldValue'] ? this.crypto.decrypt(scope, c['OldValue']) : null, NewValue: c['NewValue'] ? this.crypto.decrypt(scope, c['NewValue']) : null }
            : c));
        // task 10: a guardian's correction of the OIB waits as ciphertext too.
        const requests = pickSet(d, 'requests').map((q) => (q['Field'] === 'Oib' ? { ...q, NewValue: q['NewValue'] ? this.crypto.decrypt(scope, q['NewValue']) : null } : q));
        res.json({
            member: this.openOib(raw, clubID), groups: pickSet(d, 'groups'), contacts: pickSet(d, 'contacts'), changes,
            guardians: pickSet(d, 'guardians'), invites: pickSet(d, 'invites'), requests, my: pickRow(d, 'my'),
        });
    }

    /** Change a member record: the president or the secretary. Every change of a statutory field is logged. */
    @Put('/members/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MemberID, ClubID, MemberNo, Created: 0 }' })
    @ApiNotAcceptableResponse({ description: '42072-42078, 117502, 117503, 117516, closed (117003), paused (117004).' })
    async update(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: MemberDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT members/:id => validationOK' });
        // The OIB is encrypted for the member's club, which only the row knows: ask for it first (the proc checks again).
        let oib: OibWrite = { mode: 0, enc: null, hash: null };
        if (body.Oib !== undefined) {
            const current = pickRow((await this.members.get(requestID, uid(res), param.MemberID))['data'], 'member');
            oib = this.oibWrite(body.Oib, Number(current?.['ClubID'] ?? 0));
        }
        const ret = await this.members.save(requestID, uid(res), 0, param.MemberID, body, oib);
        const row = pickRow(ret['data'], 'member') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }

    /** Move a member between groups: the list is the groups from today; the history is kept. */
    @Put('/members/:MemberID/groups')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MemberID, ClubID, GroupIDs }' })
    @ApiNotAcceptableResponse({ description: 'A group that is not an active group of the club\'s current season (42079, 117505), the member has left (117511).' })
    async groupsSet(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: MemberGroupsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT members/:id/groups => validationOK' });
        const row = pickRow((await this.members.groupsSet(requestID, uid(res), param.MemberID, body.GroupIDs))['data'], 'member') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }

    /** Mark a member as left (the row stays, the groups end on that day), or back (`LeftDate` null). */
    @Put('/members/:MemberID/left')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MemberID, ClubID, LeftDate }' })
    @ApiNotAcceptableResponse({ description: 'A day in the future or before the joining date (42074, 117502).' })
    async leftSet(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: MemberLeftDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT members/:id/left => validationOK' });
        const row = pickRow((await this.members.leftSet(requestID, uid(res), param.MemberID, body.LeftDate, body.Reason ?? ''))['data'], 'member') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }
}
