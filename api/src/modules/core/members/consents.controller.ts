import { Response } from 'express';
import { Body, Controller, Get, Logger, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { CONSENT_TEXTS_DRAFT, consentLangOf, consentTextsFor } from '../../../common/legal/consentTexts';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { consentsFileBase, consentsXlsx } from './consentsExport';
import { ConsentSetDto, ConsentsOverviewQuery, LangQuery, MemberIdParam } from './dto';
import { dayOf } from './memberRules';
import { MembersService } from './members.service';
import { attachmentHeader } from './membersRegister';
import { deviceOf, sendPdf } from './signup.controller';
import { ConsentRow, OverviewMember, consentStates, missingConsents, overviewRows, overviewTotals, parsePurposes, versionFor } from './signupRules';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * CONSENTS (privole; PLAN §3.3 step 3, §5.12; task 11): one per purpose and per member, signed by a guardian (or the
 * member of full age), APPEND-ONLY -- giving and revoking each add a row and nothing is ever edited.
 *
 * NO AUTHORISATION IN HERE: MemberConsentSet and MemberConsentsMine ask MEMBERACCESSCHECK with the token's user and
 * decide who may sign -- A GUARDIAN (level full), never a helper (117302, a 403); until 18 the guardian signs also for
 * a child with an own account. The club's overview is the president's and the secretary's (ClubAccessGet).
 *
 * THE TEXT'S VERSION IS STAMPED HERE from common/legal/consentTexts.ts (the club's rules: the form's RulesVersion,
 * read by the proc's own answer); a client sends a purpose and yes or no. "FROM WHICH DEVICE" is the session's device
 * id from the token.
 */
@ApiTags('consents')
@ApiForbiddenResponse({ description: 'Not your member (117501), only a guardian may (117302), no role in that club that allows it (117001, 117002).' })
@Controller()
export class ConsentsController {
    private readonly logger = new Logger(ConsentsController.name);

    constructor(
        private readonly members: MembersService,
        private readonly notify: ClubsNotifyService,
        private readonly s3: S3Service,
        private readonly audit: AuditService,
    ) { }

    /** One member's states from MemberConsentsMine's sets. */
    private statesOf(member: Record<string, unknown>, current: Record<string, unknown>[]): { States: ReturnType<typeof consentStates>; Missing: string[] } {
        const rows = current.filter((c) => Number(c['MemberID']) === Number(member['MemberID'])) as unknown as ConsentRow[];
        const states = consentStates(parsePurposes(member['Purposes']), rows, cellText(member['RulesVersion']));
        return { States: states, Missing: missingConsents(states) };
    }

    // ================================================================================================================
    // ☰ -> PRIVOLE (the app and its web build)
    // ================================================================================================================

    /**
     * Everybody I can sign for or read consents of: me, and each child I am a GUARDIAN of -- per member the purposes
     * the club asks, each with its state and date, and what is missing (the first run after a claim asks for those).
     * A child I only help with is not here.
     */
    @Get('/members/consents')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ members: [{ MemberID, ClubID, ClubName, Name, Surname, Level: own | full, CanSign, WhyNot: \'\' | minor | adult, States: [{ Purpose, State: given | refused | none, Required, Outdated, Version, SignedAt, SignedByName }], Missing: [purpose] }], Draft }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/consents => validationOK' });
        const d = (await this.members.consentsMine(requestID, uid(res), 0))['data'];
        const current = pickSet(d, 'current');
        res.json({
            members: pickSet(d, 'members').map((m) => {
                const rest = { ...m };
                for (const k of ['Purposes', 'RulesVersion', 'Slug']) delete rest[k];
                return { ...rest, ...this.statesOf(m, current) };
            }),
            Draft: CONSENT_TEXTS_DRAFT ? 1 : 0,
        });
    }

    /** One member: the states, THE TEXTS TO READ (with the club's rules), and every row there ever was. */
    @Get('/members/mine/:MemberID/consents')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member: { MemberID, ClubID, ClubName, Name, Surname, Level, CanSign, WhyNot, HasRules }, states: [...], missing: [purpose], texts: [{ Purpose, Version, Title, Body: [], Required }], rules: { RulesText, HasRulesFile, RulesFileName, RulesVersion, Slug, FormOpen }, history: [{ ConsentID, Purpose, Given, TextVersion, SignedAt, SignedByName, SignedAs, Source }], Draft }' })
    async mineGet(@RequestID() requestID: string, @Param() param: MemberIdParam, @Query() query: LangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/mine/:id/consents => validationOK' });
        const d = (await this.members.consentsMine(requestID, uid(res), param.MemberID))['data'];
        res.json(this.memberView(d, query.Lang));
    }

    private memberView(d: unknown, lang: unknown): Record<string, unknown> {
        const m = pickRow(d, 'members') ?? {};
        const { States, Missing } = this.statesOf(m, pickSet(d, 'current'));
        const rules = pickRow(d, 'rules') ?? {};
        const { Purposes: asked, RulesVersion: version, ...member } = m;
        delete member['Slug'];
        return {
            member, states: States, missing: Missing,
            texts: consentTextsFor(parsePurposes(asked), consentLangOf(lang), cellText(m['ClubName']), cellText(version)),
            rules: {
                RulesText: rules['RulesText'] ?? '', HasRulesFile: rules['HasRulesFile'] ?? 0, RulesFileName: rules['RulesFileName'] ?? '',
                RulesVersion: rules['RulesVersion'] ?? '', Slug: rules['Slug'] ?? '', FormOpen: rules['FormOpen'] ?? 0,
            },
            history: pickSet(d, 'history'),
            Draft: CONSENT_TEXTS_DRAFT ? 1 : 0,
        };
    }

    /**
     * A SWITCH IS TURNED, or the first run's list is saved: EVERY ITEM THAT CHANGES SOMETHING IS A NEW ROW (a
     * revocation too). Only a guardian of a minor, or the member of full age.
     */
    @Post('/members/mine/:MemberID/consents')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The member\'s view again (as GET), plus Written: how many rows were added.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42107), a bad item (117575), until 18 the guardian signs (117573), the member is of full age (117574).' })
    async set(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: ConsentSetDto, @Query() query: LangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/mine/:id/consents => validationOK' });
        const userID = uid(res);
        // The club's rules have the club's own version: read it (MemberAccessCheck decides there, and again in the write).
        const before = (await this.members.consentsMine(requestID, userID, param.MemberID))['data'];
        const rulesVersion = cellText(pickRow(before, 'members')?.['RulesVersion']);
        const items = body.Items.map((i) => ({ Purpose: i.Purpose, Given: i.Given, Version: versionFor(i.Purpose, rulesVersion) }));
        const row = pickRow((await this.members.consentSet(requestID, userID, param.MemberID, items, deviceOf(res), body.AppName ?? '', body.Locale ?? ''))['data'], 'result') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'consents');
        const after = (await this.members.consentsMine(requestID, userID, param.MemberID))['data'];
        res.json({ ...this.memberView(after, query.Lang ?? body.Locale), Written: Number(row['Written'] ?? 0) });
    }

    /** The club's rules as a PDF, for somebody who acts for one of its members. */
    @Get('/members/mine/:MemberID/rules-file')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF.' })
    @ApiNotAcceptableResponse({ description: 'No file (117579).' })
    async rulesFile(@RequestID() requestID: string, @Param() param: MemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/mine/:id/rules-file => validationOK' });
        const file = pickRow((await this.members.memberRulesFile(requestID, uid(res), param.MemberID))['data'], 'file') ?? {};
        await sendPdf(this.s3, requestID, res, cellText(file['S3Key']), cellText(file['FileName']));
    }

    // ================================================================================================================
    // THE BOARD'S OVERVIEW (the president and the secretary; the console's "Upisi -> Privole")
    // ================================================================================================================

    private async overview(requestID: string, userID: number, clubID: number, groupID: number): Promise<{
        purposes: string[]; groups: Record<string, unknown>[]; rows: ReturnType<typeof overviewRows>;
    }> {
        const d = (await this.members.consentsOverview(requestID, userID, clubID, groupID))['data'];
        const asked = parsePurposes(pickRow(d, 'form')?.['Purposes']);
        // The overview compares versions of OUR texts; the club's rules count as answered whatever their version.
        const rows = overviewRows(pickSet(d, 'members') as unknown as OverviewMember[], pickSet(d, 'current') as unknown as ConsentRow[], asked, '');
        return { purposes: ['notice', 'rules', ...asked], groups: pickSet(d, 'groups'), rows };
    }

    /** Per group: who has which consent, and what is missing. */
    @Get('/clubs/:ClubID/consents')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ purposes: [purpose], groups: [{ GroupID, Name }], rows: [{ MemberID, MemberNo, Name, Surname, BirthDate, Groups, CanSign, States: [...], Missing }], totals: [{ Purpose, Given, Refused, None }], summary: { Members, WithMissing, CannotSign }, Draft }' })
    @ApiNotAcceptableResponse({ description: 'Not a group of this club (117505).' })
    async clubOverview(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: ConsentsOverviewQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/consents => validationOK' });
        const o = await this.overview(requestID, uid(res), param.ClubID, query.GroupID ?? 0);
        res.json({
            ...o, totals: overviewTotals(o.rows),
            summary: { Members: o.rows.length, WithMissing: o.rows.filter((r) => r.Missing > 0).length, CannotSign: o.rows.filter((r) => Number(r.CanSign) !== 1).length },
            Draft: CONSENT_TEXTS_DRAFT ? 1 : 0,
        });
    }

    /** The same as an Excel file. Audited as consents.export (the club, the group and the count; never a name). */
    @Get('/clubs/:ClubID/consents/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The .xlsx file, as an attachment; X-Rows = how many members.' })
    async clubExport(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: ConsentsOverviewQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/consents/export => validationOK' });
        const actor = uid(res);
        const groupID = query.GroupID ?? 0;
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'consents.export', targetType: 'club', targetID: param.ClubID },
            async () => {
                const o = await this.overview(requestID, actor, param.ClubID, groupID);
                // The club's name comes from a read the same roles may make (the form's own).
                const club = pickRow((await this.members.signupFormGet(requestID, actor, param.ClubID))['data'], 'club') ?? {};
                const groupName = cellText(o.groups.find((g) => Number(g['GroupID']) === groupID)?.['Name']);
                const today = dayOf(new Date()) ?? '';
                const file = await consentsXlsx({ clubName: cellText(club['ShortName']), groupName, printedOn: today, purposes: o.purposes, rows: o.rows, draft: CONSENT_TEXTS_DRAFT });
                return { file, count: o.rows.length, base: consentsFileBase(cellText(club['ShortName']), groupName, today) };
            },
            (r) => ({ summary: `Consents overview of club #${String(param.ClubID)} exported: ${String(r.count)} members${groupID ? ` of group #${String(groupID)}` : ''}`, details: { members: r.count, groupID } }));
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', attachmentHeader(`${out.base}.xlsx`));
        res.setHeader('X-Rows', String(out.count));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(out.file);
    }

    /** Every consent row of one member, newest first: the evidence (a revocation is the row above what it revokes). */
    @Get('/members/:MemberID/consents')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member: { MemberID, ClubID, MemberNo, Name, Surname }, rows: [{ ConsentID, Purpose, Given, TextVersion, SignedByName, SignedAs, SignedAt, AppName, Locale, DeviceID, Source }] }' })
    async memberRows(@RequestID() requestID: string, @Param() param: MemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/:id/consents => validationOK' });
        const d = (await this.members.memberConsents(requestID, uid(res), param.MemberID))['data'];
        res.json({ member: pickRow(d, 'member'), rows: pickSet(d, 'rows') });
    }
}
