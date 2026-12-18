import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { JobsService } from '../../../common/jobs/jobs.service';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { FeeMemberIdParam } from '../fees/dto';
import { attachmentHeader } from '../members/membersRegister';
import { dayText } from '../slips/slipPdf';
import { centsText } from '../slips/slipRules';
import { debtorsFileBase, debtorsXlsx } from './debtorsExport';
import {
    DUNNING_DEFAULTS, DUNNING_PLACEHOLDERS, DUNNING_STEP_KEYS, DUNNING_TEXTS, DUNNING_TEXT_MAX, type DunningLang, type DunningStep, type DunningStepKey,
    STATEMENT_MAX_AGE_DAYS, STEP_DAYS_RANGE, checkSteps, dunningMessage, effectiveSteps, isStepKey,
} from './dunningRules';
import { DebtorsQuery, DunningDayQuery, DunningPauseDto, DunningSampleQuery, DunningSentQuery, DunningStepsDto, PauseIdParam } from './dto';
import { DunningService } from './dunning.service';
import { giveMeMailTemplateDunning } from './templates/dunningMail.template';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * REMINDERS AND DEBTORS ("Dužnici i opomene"; PLAN §4.6, §2.1, §5.12; task 15): the club's reminder steps, what the daily
 * step would send today and why not (the statement too old, a pause, a payment that day, nobody to send to), what went
 * out, a member's pause, and the debtors with their Excel.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. The steps, the preview, the list of what went out, the
 * pauses and the export are THE TREASURER'S AND THE PRESIDENT'S (ClubAccessGet); the debtors list answers every club
 * role its own shape (ClubDebtorsList: full | owes | icon). A pause's reason reaches only those two.
 *
 * THE DAY: today (Zagreb's). Another day for the preview only in the code profile (118602), as the jobs page's "as of".
 * NOTHING IS SENT HERE: the daily step `dunning` queues and DunningMessageWorker sends.
 * AUDITED (runAudited, refusals too): the steps (dunning.settings), a pause and its end (dunning.pause,
 * dunning.pause-end), the debtors' export (dunning.debtors-export). A summary names ids and counts, never a person.
 */
@ApiTags('dunning')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002), no such member of a club of yours (117501), no such pause (117661).' })
@Controller()
export class DunningController {
    private readonly logger = new Logger(DunningController.name);

    constructor(
        private readonly dunning: DunningService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        private readonly jobs: JobsService,
    ) { }

    /** Today, or another day where the code profile allows it (the jobs' "as of"). */
    private dayOf(day: string | undefined): string {
        const today = zagrebToday();
        if (!day || day === today) return today;
        if (!this.jobs.isCodeProfile()) throw new HttpException('118602', HttpStatus.NOT_ACCEPTABLE);
        return day;
    }

    /** The steps as the screens need them: the club's values, our templates and defaults beside them. */
    private stepsOut(rows: Record<string, unknown>[]): Record<string, unknown>[] {
        return rows.map((r) => {
            const k = cellText(r['StepKey']) as DunningStepKey;
            return {
                StepKey: k, Ord: Number(r['Ord'] ?? 0), Enabled: Number(r['Enabled'] ?? 0), Days: Number(r['Days'] ?? 0), Push: Number(r['Push'] ?? 0),
                Email: Number(r['Email'] ?? 0), WithSlip: Number(r['WithSlip'] ?? 0), WithCard: Number(r['WithCard'] ?? 0),
                TextHr: r['TextHr'] ?? null, TextEn: r['TextEn'] ?? null, Custom: Number(r['Custom'] ?? 0),
                TemplateHr: isStepKey(k) ? DUNNING_TEXTS[k].hr : '', TemplateEn: isStepKey(k) ? DUNNING_TEXTS[k].en : '',
                Default: isStepKey(k) ? DUNNING_DEFAULTS[k] : null, Range: isStepKey(k) ? STEP_DAYS_RANGE[k] : null,
            };
        });
    }

    // ================================================================================================================
    // THE STEPS, THE STOP, WHAT WOULD GO OUT ("Dužnici i opomene"; the treasurer and the president)
    // ================================================================================================================

    @Get('/clubs/:ClubID/dunning')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club, steps [{ StepKey, Enabled, Days, Push, Email, WithSlip, WithCard, TextHr, TextEn, Custom, TemplateHr, TemplateEn, Default, Range }], state { Day, Stop: "" | notActive | noStatement | statementOld, LastImportAt, ImportAgeDays, Accounts, MaxAgeDays }, counts { Due, Sent, Paused, PaidToday, NoPayer, Stopped, Messages }, preview [{ ChargeID, MemberID, …, StepKey, Status, Payers }], pauses [{ PauseID, MemberID, …, Until, Reason }], notes { Placeholders, TextMax, StatementMaxAgeDays, DayAllowed } }' })
    @ApiNotAcceptableResponse({ description: 'A bad day (42129), another day outside the code profile (118602).' })
    async get(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: DunningDayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/dunning => validationOK' });
        const day = this.dayOf(query.Day);
        const d = (await this.dunning.get(requestID, uid(res), param.ClubID, day))['data'];
        res.json({
            club: pickRow(d, 'club') ?? {}, steps: this.stepsOut(pickSet(d, 'steps')), state: pickRow(d, 'state') ?? {}, counts: pickRow(d, 'counts') ?? {},
            preview: pickSet(d, 'preview'), pauses: pickSet(d, 'pauses'),
            notes: { Placeholders: DUNNING_PLACEHOLDERS, TextMax: DUNNING_TEXT_MAX, StatementMaxAgeDays: STATEMENT_MAX_AGE_DAYS, DayAllowed: this.jobs.isCodeProfile() ? 1 : 0 },
        });
    }

    /** Save the steps (1..4 of them; a missing one keeps what it has). Audited as dunning.settings. */
    @Put('/clubs/:ClubID/dunning/steps')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ steps }: as GET.' })
    @ApiNotAcceptableResponse({ description: 'The steps are not valid (42127: a range, the order, a step that is on with no channel, a text too long or with an unknown {{placeholder}}; 117662 the same from the proc), closed (117003), paused (117004).' })
    async stepsSave(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: DunningStepsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/dunning/steps => validationOK' });
        const actor = uid(res);
        const steps = body.Steps.map((s) => ({
            StepKey: s['StepKey'], Enabled: Number(s['Enabled']), Days: Number(s['Days']), Push: Number(s['Push']), Email: Number(s['Email']),
            WithSlip: Number(s['WithSlip']), WithCard: Number(s['WithCard']),
            TextHr: typeof s['TextHr'] === 'string' ? s['TextHr'].trim() || null : null, TextEn: typeof s['TextEn'] === 'string' ? s['TextEn'].trim() || null : null,
        })) as Partial<DunningStep>[];
        const rows = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'dunning.settings', targetType: 'club', targetID: param.ClubID },
            async () => {
                // The order (warning after "after") is checked against the club's steps as they are: the proc's answer has them.
                const cur = pickSet((await this.dunning.get(requestID, actor, param.ClubID, zagrebToday()))['data'], 'steps');
                if (checkSteps(steps, effectiveSteps(cur)) !== null) throw new HttpException('42127', HttpStatus.NOT_ACCEPTABLE);
                return pickSet((await this.dunning.stepsSave(requestID, actor, param.ClubID, steps))['data'], 'steps');
            },
            (r) => ({
                summary: `Reminder steps of club #${String(param.ClubID)} saved: ${r.map((s) => `${cellText(s['StepKey'])} ${Number(s['Enabled']) ? cellText(s['Days']) : 'off'}`).join(', ')}`,
                details: { clubID: param.ClubID, steps: r.map((s) => ({ step: cellText(s['StepKey']), enabled: Number(s['Enabled']), days: Number(s['Days']), custom: Number(s['Custom']) })) },
            }));
        this.notify.afterClubChange(requestID, param.ClubID, 'dunning');
        // "owes long" (the coach's icon) follows the warning step
        this.notify.afterClubChange(requestID, param.ClubID, 'fees');
        res.json({ steps: this.stepsOut(rows) });
    }

    /** What went out: one row per message (payer x member x day). */
    @Get('/clubs/:ClubID/dunning/sent')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ messages [{ RunDay, MemberID, MemberNo, Name, Surname, PayerName, Via, StepKey, Charges, OpenCents, Push, Email, WithSlip, WithCard, States, DropReasons, SentAt }] }' })
    async sent(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: DunningSentQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/dunning/sent => validationOK' });
        const d = (await this.dunning.sent(requestID, uid(res), param.ClubID, query.From ?? null, query.To ?? null, query.MemberID ?? 0))['data'];
        res.json({ messages: pickSet(d, 'messages') });
    }

    /**
     * "What parents will get": one step's text and mail, in a language, as the club has it now -- drawn for a made-up
     * "Luka H." with two charges. Nothing is sent.
     */
    @Get('/clubs/:ClubID/dunning/sample')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Step, Lang, Subject, Text, Alert, Html, Push, Email, WithSlip, WithCard }' })
    async sample(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: DunningSampleQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/dunning/sample => validationOK' });
        const d = (await this.dunning.get(requestID, uid(res), param.ClubID, zagrebToday()))['data'];
        const club = pickRow(d, 'club') ?? {};
        const step: DunningStepKey = isStepKey(query.Step) ? query.Step : 'after';
        const lang: DunningLang = query.Lang === 'en' ? 'en' : 'hr';
        const steps = effectiveSteps(pickSet(d, 'steps'));
        const s = steps[step];
        const today = zagrebToday();
        const due = new Date(Date.parse(`${today}T12:00:00Z`) - s.Days * 86_400_000).toISOString().slice(0, 10);
        const rows = [
            { StepKey: step, OpenCents: 3500, DueDate: due, ClubName: club['ShortName'], MemberName: 'Luka', MemberSurname: 'Horvat', TextHr: s.TextHr, TextEn: s.TextEn,
                Push: s.Push, Email: s.Email, WithSlip: s.WithSlip, WithCard: s.WithCard },
            { StepKey: step, OpenCents: 2000, DueDate: due, ClubName: club['ShortName'], MemberName: 'Luka', MemberSurname: 'Horvat', TextHr: s.TextHr, TextEn: s.TextEn },
        ];
        const msg = dunningMessage(rows, lang);
        const items = [
            { what: lang === 'hr' ? 'Trenarina U11 · studeni 2026.' : 'Trenarina U11 · November 2026', amount: `${centsText(3500, lang)} €`, due: dayText(due, lang) },
            { what: lang === 'hr' ? 'Godišnja članarina · studeni 2026.' : 'Godišnja članarina · November 2026', amount: `${centsText(2000, lang)} €`, due: dayText(due, lang) },
        ];
        const html = giveMeMailTemplateDunning({ clubName: msg.club, member: msg.member, text: msg.text, firm: step === 'warning' || step === 'monthly', items,
            slips: s.WithSlip === 1, card: s.WithCard === 1 }, lang);
        res.json({ Step: step, Lang: lang, Subject: msg.subject, Text: msg.text, Alert: msg.alert, Html: s.Email === 1 ? html : '',
            Push: s.Push, Email: s.Email, WithSlip: s.WithSlip, WithCard: s.WithCard, Steps: DUNNING_STEP_KEYS });
    }

    // ================================================================================================================
    // DEBTORS (every club role its own shape) AND THE EXCEL (the treasurer and the president)
    // ================================================================================================================

    @Get('/clubs/:ClubID/debtors')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ View: "full" | "owes" | "icon", groups, debtors, totals }: full = amounts, since, the last reminder, the pause and its reason; owes = names only; icon = the members of my groups with FeeState.' })
    async debtors(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: DebtorsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/debtors => validationOK' });
        const d = (await this.dunning.debtors(requestID, uid(res), param.ClubID, query.GroupID ?? 0))['data'];
        const view = cellText(pickRow(d, 'my')?.['View']);
        res.json({ View: view, groups: pickSet(d, 'groups'), debtors: pickSet(d, 'debtors'), ...(view === 'full' ? { totals: pickRow(d, 'totals') ?? {} } : {}) });
    }

    /** The debtors as Excel. Audited as dunning.debtors-export (the club, the group and the count; never a name). */
    @Get('/clubs/:ClubID/debtors/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The .xlsx file, as an attachment; X-Rows = how many debtors.' })
    async debtorsExport(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: DebtorsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/debtors/export => validationOK' });
        const actor = uid(res);
        const groupID = query.GroupID ?? 0;
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'dunning.debtors-export', targetType: 'club', targetID: param.ClubID },
            async () => {
                const d = (await this.dunning.debtors(requestID, actor, param.ClubID, groupID))['data'];
                // The export is the full list's: the secretary and the coaches have none (117002).
                if (cellText(pickRow(d, 'my')?.['View']) !== 'full') throw new HttpException('117002', HttpStatus.FORBIDDEN);
                const club = pickRow((await this.dunning.get(requestID, actor, param.ClubID, zagrebToday()))['data'], 'club') ?? {};
                const groupName = cellText(pickSet(d, 'groups').find((g) => Number(g['GroupID']) === groupID)?.['Name']);
                const rows = pickSet(d, 'debtors');
                const today = zagrebToday();
                const file = await debtorsXlsx({ clubName: cellText(club['ShortName']), groupName, printedOn: today, rows });
                return { file, count: rows.length, base: debtorsFileBase(cellText(club['ShortName']), groupName, today) };
            },
            (r) => ({ summary: `Debtors of club #${String(param.ClubID)} exported${groupID ? ` (group #${String(groupID)})` : ''}: ${String(r.count)} row(s)`,
                details: { clubID: param.ClubID, groupID, rows: r.count } }));
        res.setHeader('Content-Type', XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(`${out.base}.xlsx`));
        res.setHeader('X-Rows', String(out.count));
        // task 17: the console's notice reads the count (a browser's fetch sees only the headers it is allowed to)
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows');
        res.setHeader('Cache-Control', 'no-store');
        res.end(out.file);
    }

    // ================================================================================================================
    // A MEMBER'S PAUSE (the treasurer and the president)
    // ================================================================================================================

    @Post('/fees/members/:MemberID/dunning-pause')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PauseID, ClubID, MemberID, FromDate, Until }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42128), the end day (after today, at most a year ahead) or the reason (117663), closed (117003), paused (117004).' })
    async pauseSet(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: DunningPauseDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/dunning-pause => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'dunning.pause', targetType: 'member', targetID: param.MemberID },
            async () => pickRow((await this.dunning.pauseSet(requestID, actor, param.MemberID, body.Until, body.Reason, zagrebToday()))['data'], 'pause') ?? {},
            (r) => ({ summary: `Reminders of member #${String(param.MemberID)} paused until ${cellText(r['Until'])} (pause #${cellText(r['PauseID'])})`,
                details: { clubID: Number(r['ClubID'] ?? 0), pauseID: Number(r['PauseID'] ?? 0), until: cellText(r['Until']) } }));
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'dunning');
        res.json(row);
    }

    @Post('/dunning-pauses/:PauseID/end')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PauseID, ClubID, MemberID, EndedAt }' })
    @ApiNotAcceptableResponse({ description: 'Already ended (117664), closed (117003), paused (117004).' })
    async pauseEnd(@RequestID() requestID: string, @Param() param: PauseIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST dunning-pauses/:id/end => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'dunning.pause-end', targetType: 'dunning_pause', targetID: param.PauseID },
            async () => pickRow((await this.dunning.pauseEnd(requestID, actor, param.PauseID))['data'], 'pause') ?? {},
            (r) => ({ summary: `Reminder pause #${String(param.PauseID)} of member #${cellText(r['MemberID'])} ended`,
                details: { clubID: Number(r['ClubID'] ?? 0), memberID: Number(r['MemberID'] ?? 0) } }));
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'dunning');
        res.json(row);
    }
}
