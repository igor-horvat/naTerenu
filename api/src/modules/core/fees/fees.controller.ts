import { Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { FISCAL_NOTICE } from '../clubs/clubRules';
import { ClubIdParam } from '../clubs/dto';
import { ImportFileError, parseImportFile } from '../members/import/importParse';
import { attachmentHeader } from '../members/membersRegister';
import {
    ChargeEditDto, ChargeIdParam, ChargeIssueDto, ChargeReasonDto, ChargesQuery, ClubFeePlanParam, FeeMemberIdParam, FeePlanDto, FeePlansQuery, FeeRuleDto,
    FeeRuleIdParam, FeeRulesQuery, OpeningDto, OpeningsImportDto, RunDraftDto, RunIdParam, RunLineDto, RunLineIdParam,
} from './dto';
import { MAX_PLAN_NO, REFERENCE_MODEL } from './feeReference';
import {
    ACCOUNTANT_QUESTION_TYPES, INCOME_TYPES, INVOICE_WARNING_TYPES, OPENING_MAX_ROWS, OWES_LONG_DAYS, type OpeningMember, type RunLine, TAX_OPINIONS,
    checkOpeningRows, nextPeriod, periodOf, runPeriodFor, runTotals,
} from './feeRules';
import { FeesService } from './fees.service';
import { SlipMailWorker } from '../slips/slipMail.worker';
import { OPENINGS_TEMPLATE_NAME, openingsTemplateXlsx } from './openingsFile';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Upload = { size: number; buffer: Buffer; originalname?: string } | undefined;
const OPENINGS_MAX_BYTES = 1024 * 1024;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** A JSON column arrives parsed or as text, by the driver's mood. */
const json = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return null; }
};

/**
 * FEE PLANS AND CHARGES (članarine; PLAN §4.3, §4.4 step 1, §5.5, §5.12; task 12): what a group pays and when, one
 * charge per member, plan and period with an HR01 reference the bank statement is matched on (task 14), the charge run
 * (draft -> issued), opening balances, and the member card.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. The club's side is the TREASURER's and the PRESIDENT's
 * (ClubAccessGet); `GET /fees/members/:id` answers each club role only what it may see (the card | "owes / doesn't" |
 * one icon); the parents' side goes through MEMBERFEESACCESSCHECK (the member, a guardian, a helper only as the named
 * payer). No route takes a club, a member or a role on trust: a plan, a run, a line and a charge name their club in
 * their own row.
 *
 * ISSUING MAKES THE SLIPS (task 13): the procs queue one per charge and payer in the same transaction (SlipsMakeForCharge:
 * an ACTIVE club with a default account only -- never in `setup`), and this controller kicks the mail worker
 * (SlipMailWorker: the mail with the PDF and the link, the alert, the push). A run's answer says how many slips went to
 * the queue (Slips) or why none (SlipsHeld: setup | noAccount). NO INVOICE IS ISSUED, whatever a plan's income type.
 *
 * AUDITED (AuditService.runAudited, refusals too): issuing a run, a charge issued by hand, a changed charge, cancelling
 * and writing off (each with its reason), opening balances by hand and from the Excel. A summary names ids and amounts,
 * never a person.
 */
@ApiTags('fees')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002), no such member of a club of yours / not yours as a parent (117501), only a guardian or the named payer (117302), no such plan / run / line / charge / rule of a club of yours (117601, 117606, 117608, 117609, 117616).' })
@Controller()
export class FeesController {
    private readonly logger = new Logger(FeesController.name);

    constructor(
        private readonly fees: FeesService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        private readonly slipMails: SlipMailWorker,
    ) { }

    // ================================================================================================================
    // PLANS ("Članarine -> Planovi"; the treasurer and the president)
    // ================================================================================================================

    /**
     * The club's fee plans with their groups and how many members each reaches now; the seasons and groups to pick
     * from; and what the form must say: the income types, which of them warn about an invoice, the two opinions.
     */
    @Get('/clubs/:ClubID/fees/plans')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ plans: [{ FeePlanID, SeasonID, SeasonName, IsCurrent, PlanNo, Name, IncomeType, AmountCents, Rhythm, Months, DueDay, OneOffDate, Categories, Active, Note, GroupIDs, Groups, Members, Charges }], seasons, groups, club: { ClubID, Status, ChargeRunDay, AutoIssueCharges, PlainCase, FiscalNotice }, notes: { IncomeTypes, InvoiceWarningTypes, AccountantQuestionTypes, Opinions: [{ date, about, url }], NoInvoice: 1, FiscalNotice, MaxPlanNo, Model } }' })
    async plans(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: FeePlansQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/plans => validationOK' });
        const d = (await this.fees.plans(requestID, uid(res), param.ClubID, query.SeasonID ?? 0))['data'];
        const club = pickRow(d, 'club') ?? {};
        res.json({
            plans: pickSet(d, 'plans'), seasons: pickSet(d, 'seasons'), groups: pickSet(d, 'groups'), club,
            notes: {
                IncomeTypes: INCOME_TYPES, InvoiceWarningTypes: INVOICE_WARNING_TYPES, AccountantQuestionTypes: ACCOUNTANT_QUESTION_TYPES,
                Opinions: TAX_OPINIONS, NoInvoice: 1, FiscalNotice: Number(club['FiscalNotice'] ?? 0) === 1 ? FISCAL_NOTICE : '',
                MaxPlanNo: MAX_PLAN_NO, Model: REFERENCE_MODEL,
            },
        });
    }

    @Post('/clubs/:ClubID/fees/plans')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ FeePlanID, ClubID, PlanNo }: the new plan with its number in the club (P3 of every reference).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42111), the plan\'s data (117602), a group of another season (117603), 8999 plans (117604), closed (117003), paused (117004).' })
    async planAdd(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: FeePlanDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/fees/plans => validationOK' });
        const row = pickRow((await this.fees.planSave(requestID, uid(res), param.ClubID, 0, body))['data'], 'plan') ?? {};
        this.notify.afterClubChange(requestID, param.ClubID, 'fees');
        res.json(row);
    }

    /** Change a plan, or switch it off (Active 0). Its number and its season never change. */
    @Put('/clubs/:ClubID/fees/plans/:FeePlanID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ FeePlanID, ClubID, PlanNo }' })
    @ApiNotAcceptableResponse({ description: 'As POST.' })
    async planChange(@RequestID() requestID: string, @Param() param: ClubFeePlanParam, @Body() body: FeePlanDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/fees/plans/:id => validationOK' });
        const row = pickRow((await this.fees.planSave(requestID, uid(res), param.ClubID, param.FeePlanID, body))['data'], 'plan') ?? {};
        this.notify.afterClubChange(requestID, param.ClubID, 'fees');
        res.json(row);
    }

    // ================================================================================================================
    // A MEMBER'S DISCOUNT, EXEMPTION OR OTHER PLAN
    // ================================================================================================================

    @Get('/clubs/:ClubID/fees/rules')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ rules: [{ RuleID, MemberID, MemberNo, Name, Surname, HasLeft, Kind, FeePlanID, PlanName, PlanNo, Percent, AmountCents, Reason, ReasonText, FromDate, ToDate, OtherPlanID, OtherPlanName, ByName, CreatedAt, EndedAt }] }' })
    async rules(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: FeeRulesQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/rules => validationOK' });
        res.json({ rules: pickSet((await this.fees.rules(requestID, uid(res), param.ClubID, query.Ended ?? 0))['data'], 'rules') });
    }

    @Post('/fees/members/:MemberID/rules')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RuleID, ClubID, MemberID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42113), the rule (117615), closed (117003), paused (117004).' })
    async ruleAdd(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: FeeRuleDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/rules => validationOK' });
        const row = pickRow((await this.fees.ruleAdd(requestID, uid(res), param.MemberID, body))['data'], 'rule') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    /** End a rule: the row stays (a rule is never edited), charges drafted from now on ignore it. */
    @Delete('/fees/rules/:RuleID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RuleID, ClubID, MemberID }' })
    async ruleEnd(@RequestID() requestID: string, @Param() param: FeeRuleIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE fees/rules/:id => validationOK' });
        const row = pickRow((await this.fees.ruleEnd(requestID, uid(res), param.RuleID))['data'], 'rule') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    // ================================================================================================================
    // THE CHARGE RUN: draft -> corrected -> issued
    // ================================================================================================================

    /** The club's runs, newest first; and which period the next draft would be for. */
    @Get('/clubs/:ClubID/fees/runs')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ runs: [{ RunID, Period, Status, DraftedAt, DraftedByName, ByJob, RefreshedAt, IssuedAt, IssuedByName, Auto, Lines, TotalCents }], club: { ClubID, Status, ChargeRunDay, AutoIssueCharges, Plans }, next: { Period, JobPeriod } }' })
    async runs(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/runs => validationOK' });
        const d = (await this.fees.runs(requestID, uid(res), param.ClubID))['data'];
        const club = pickRow(d, 'club') ?? {};
        const today = zagrebToday();
        const runDay = Number(club['ChargeRunDay'] ?? 1);
        // What the job drafts next: today's period when the club's day has come, else the one its day will bring.
        const jobPeriod = runPeriodFor(today, runDay) ?? (runDay <= 15 ? periodOf(today) : nextPeriod(periodOf(today)));
        res.json({ runs: pickSet(d, 'runs'), club, next: { Period: periodOf(today), JobPeriod: jobPeriod } });
    }

    /**
     * Draft a period, or refresh its draft (corrected lines stay). Works in `setup` too. With nothing to charge no
     * draft is kept and RunID is 0: a second run for a period adds nothing.
     */
    @Post('/clubs/:ClubID/fees/runs')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RunID, ClubID, Period, Lines }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42112), the period (117605), closed (117003), paused (117004).' })
    async runDraft(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: RunDraftDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/fees/runs => validationOK' });
        const row = pickRow((await this.fees.runDraft(requestID, uid(res), param.ClubID, body.Period))['data'], 'run') ?? {};
        this.notify.afterClubChange(requestID, param.ClubID, 'fees');
        res.json(row);
    }

    /** One run as the treasurer opens it: the lines (amounts, discounts, who is new), who is gone, the totals. */
    @Get('/fees/runs/:RunID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ run: { RunID, ClubID, Period, Status, DraftedAt, DraftedByName, ByJob, RefreshedAt, IssuedAt, IssuedByName, Auto, Lines, TotalCents, ClubStatus }, lines: [{ LineID, MemberID, MemberNo, Name, Surname, HasLeft, Groups, FeePlanID, PlanNo, PlanName, IncomeType, BaseCents, DiscountCents, AmountCents, DueDate, Rules: [{ Kind, Reason, Percent, AmountCents }], Exempt, IsNew, Skip, Edited, ChargeID, Reference, ChargeStatus }], gone: [{ MemberID, MemberNo, Name, Surname, PlanName, LastPeriod, Why: left | moved }], totals: { Lines, ToIssue, TotalCents, DiscountCents, New, Exempt, Skipped, Edited } }' })
    async runGet(@RequestID() requestID: string, @Param() param: RunIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/runs/:id => validationOK' });
        const d = (await this.fees.runGet(requestID, uid(res), param.RunID))['data'];
        const lines = pickSet(d, 'lines').map((l) => ({ ...l, Rules: json(l['Rules']) ?? [] }));
        res.json({ run: pickRow(d, 'run'), lines, gone: pickSet(d, 'gone'), totals: runTotals(lines as unknown as RunLine[]) });
    }

    /** Correct a draft's line: the amount, the due date, leave it out -- or forget the correction (Reset). */
    @Put('/fees/run-lines/:LineID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ LineID, RunID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42114), the run is issued (117607), the amount (117618), closed (117003), paused (117004).' })
    async runLine(@RequestID() requestID: string, @Param() param: RunLineIdParam, @Body() body: RunLineDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT fees/run-lines/:id => validationOK' });
        res.json(pickRow((await this.fees.runLineSet(requestID, uid(res), param.LineID, body))['data'], 'line') ?? {});
    }

    /** ISSUE: the lines become charges, each with its reference. ONLY NOW IS ANYTHING OWED -- and the slips go out (task 13). */
    @Post('/fees/runs/:RunID/issue')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RunID, ClubID, Period, Issued, TotalCents, Slips (queued for the mail), SlipsHeld: \'\' | setup (nothing is sent in setup) | noAccount (no default account: no slip) }' })
    @ApiNotAcceptableResponse({ description: 'Already issued (117607), nothing to issue (117620), closed (117003), paused (117004).' })
    async runIssue(@RequestID() requestID: string, @Param() param: RunIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/runs/:id/issue => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.run-issue', targetType: 'charge_run', targetID: param.RunID },
            async () => pickRow((await this.fees.runIssue(requestID, actor, param.RunID))['data'], 'run') ?? {},
            (r) => ({
                summary: `Charge run #${String(param.RunID)} of club #${cellText(r['ClubID'])} issued for ${cellText(r['Period'])}: ${cellText(r['Issued'])} charge(s), ${cellText(r['TotalCents'])} cents`,
                details: { clubID: Number(r['ClubID'] ?? 0), period: cellText(r['Period']), issued: Number(r['Issued'] ?? 0), totalCents: Number(r['TotalCents'] ?? 0), slips: Number(r['Slips'] ?? 0) },
            }));
        if (Number(row['Slips'] ?? 0) > 0) this.slipMails.kick();
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    /** Throw a draft away. An issued run is never deleted. */
    @Delete('/fees/runs/:RunID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RunID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'The run is issued (117607).' })
    async runDiscard(@RequestID() requestID: string, @Param() param: RunIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE fees/runs/:id => validationOK' });
        const row = pickRow((await this.fees.runDiscard(requestID, uid(res), param.RunID))['data'], 'run') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    // ================================================================================================================
    // CHARGES
    // ================================================================================================================

    @Get('/clubs/:ClubID/fees/charges')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ charges: [{ ChargeID, MemberID, MemberNo, Name, Surname, HasLeft, Kind: fee | opening | opening_credit, FeePlanID, PlanNo, PlanName, IncomeType, RunID, Period, BaseCents, DiscountCents, AmountCents, PaidCents, DueDate, EntryDate, Model, Reference, Status, Reason, StatusByName, StatusAt, IssuedByName, IssuedAt, Overdue }], totals: { Charges, AmountCents, PaidCents, OpenCents, OverdueCents } }' })
    async charges(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: ChargesQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/charges => validationOK' });
        const d = (await this.fees.charges(requestID, uid(res), param.ClubID, query.Period ?? '', query.Status ?? '', query.GroupID ?? 0, query.Search ?? ''))['data'];
        res.json({ charges: pickSet(d, 'charges'), totals: pickRow(d, 'totals') ?? {} });
    }

    /** One charge by hand: outside a run, or the second half of "cancel and issue again". */
    @Post('/fees/members/:MemberID/charges')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChargeID, ClubID, MemberID, PlanNo, Period, AmountCents, Reference, Slips, SlipsHeld }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42112, 42114, 42117), not a plan of that club (117601), the period (117605), that charge exists (117610), the member left (117614), the amount is zero (117618), the reference does not fit (117619).' })
    async chargeIssue(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: ChargeIssueDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/charges => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.charge-issue', targetType: 'member', targetID: param.MemberID },
            async () => pickRow((await this.fees.chargeIssue(requestID, actor, param.MemberID, body))['data'], 'charge') ?? {},
            (r) => ({
                summary: `Charge #${cellText(r['ChargeID'])} issued by hand for member #${String(param.MemberID)}: plan no. ${cellText(r['PlanNo'])}, ${cellText(r['Period'])}, ${cellText(r['AmountCents'])} cents`,
                details: { chargeID: Number(r['ChargeID'] ?? 0), clubID: Number(r['ClubID'] ?? 0), period: cellText(r['Period']), amountCents: Number(r['AmountCents'] ?? 0) },
            }));
        if (Number(row['Slips'] ?? 0) > 0) this.slipMails.kick();
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    /** Change an issued charge's amount or due date -- ONLY WHILE NOTHING WAS PAID ON IT (117611: cancel and issue again). */
    @Put('/fees/charges/:ChargeID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChargeID, ClubID, MemberID, OldAmountCents, AmountCents, OldDueDate, DueDate }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42114), it has a payment (117611), cancelled or written off (117613), the amount (117618).' })
    async chargeEdit(@RequestID() requestID: string, @Param() param: ChargeIdParam, @Body() body: ChargeEditDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT fees/charges/:id => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.charge-edit', targetType: 'charge', targetID: param.ChargeID },
            async () => pickRow((await this.fees.chargeEdit(requestID, actor, param.ChargeID, body))['data'], 'charge') ?? {},
            (r) => ({
                summary: `Charge #${String(param.ChargeID)} changed: ${cellText(r['OldAmountCents'])} -> ${cellText(r['AmountCents'])} cents, due ${cellText(r['OldDueDate']).slice(0, 10)} -> ${cellText(r['DueDate']).slice(0, 10)}`,
                details: { clubID: Number(r['ClubID'] ?? 0), memberID: Number(r['MemberID'] ?? 0), oldAmountCents: Number(r['OldAmountCents'] ?? 0), amountCents: Number(r['AmountCents'] ?? 0) },
            }));
        // A changed amount replaced the charge's slips with new ones (ClubChargeEdit -> SlipsMakeForCharge).
        if (Number(row['OldAmountCents'] ?? 0) !== Number(row['AmountCents'] ?? 0)) this.slipMails.kick();
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    private async chargeStatus(requestID: string, res: Response, chargeID: number, action: 'cancel' | 'write_off', reason: string): Promise<void> {
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: action === 'cancel' ? 'fees.charge-cancel' : 'fees.charge-write-off', targetType: 'charge', targetID: chargeID },
            async () => pickRow((await this.fees.chargeStatus(requestID, actor, chargeID, action, reason))['data'], 'charge') ?? {},
            (r) => ({
                // The reason is the treasurer's own sentence about the charge: it is the audit's point.
                summary: `Charge #${String(chargeID)} ${action === 'cancel' ? 'cancelled' : 'written off'} (${cellText(r['AmountCents'])} cents, paid ${cellText(r['PaidCents'])}): ${reason.slice(0, 200)}`,
                details: { clubID: Number(r['ClubID'] ?? 0), memberID: Number(r['MemberID'] ?? 0), period: cellText(r['Period']), planNo: Number(r['PlanNo'] ?? 0), amountCents: Number(r['AmountCents'] ?? 0), paidCents: Number(r['PaidCents'] ?? 0), reason },
            }));
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    /** Cancel a charge, WITH A REASON: it is owed no more and can be issued again. Not with a payment on it (117621). */
    @Post('/fees/charges/:ChargeID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChargeID, ClubID, MemberID, Kind, PlanNo, Period, AmountCents, PaidCents, Status: cancelled }' })
    @ApiNotAcceptableResponse({ description: 'No reason (42115, 117612), not in a state for that (117613), it has a payment (117621).' })
    async chargeCancel(@RequestID() requestID: string, @Param() param: ChargeIdParam, @Body() body: ChargeReasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/charges/:id/cancel => validationOK' });
        await this.chargeStatus(requestID, res, param.ChargeID, 'cancel', body.Reason);
    }

    /** Write off the unpaid rest of a charge, WITH A REASON. */
    @Post('/fees/charges/:ChargeID/write-off')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChargeID, ClubID, MemberID, Kind, PlanNo, Period, AmountCents, PaidCents, Status: written_off }' })
    @ApiNotAcceptableResponse({ description: 'No reason (42115, 117612), not in a state for that (117613).' })
    async chargeWriteOff(@RequestID() requestID: string, @Param() param: ChargeIdParam, @Body() body: ChargeReasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/charges/:id/write-off => validationOK' });
        await this.chargeStatus(requestID, res, param.ChargeID, 'write_off', body.Reason);
    }

    // ================================================================================================================
    // OPENING BALANCES: by hand, and from a small Excel
    // ================================================================================================================

    @Post('/fees/members/:MemberID/opening')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ChargeID, ClubID, MemberID, Kind: opening | opening_credit, AmountCents }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42116), the member left (117614), the member has an opening balance (117617), the amount or the day (117618).' })
    async opening(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Body() body: OpeningDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST fees/members/:id/opening => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.opening', targetType: 'member', targetID: param.MemberID },
            async () => pickRow((await this.fees.openingSet(requestID, actor, param.MemberID, body))['data'], 'charge') ?? {},
            (r) => ({
                summary: `Opening balance of member #${String(param.MemberID)}: ${body.Kind}, ${String(body.AmountCents)} cents`,
                details: { chargeID: Number(r['ChargeID'] ?? 0), clubID: Number(r['ClubID'] ?? 0), kind: body.Kind, amountCents: body.AmountCents },
            }));
        if (body.Kind === 'debt') this.slipMails.kick();
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'fees');
        res.json(row);
    }

    /** The Excel to fill in: the club's current members by number, with an empty amount. */
    @Get('/clubs/:ClubID/fees/openings/template')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The .xlsx file, as an attachment.' })
    async openingsTemplate(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/openings/template => validationOK' });
        const members = pickSet((await this.fees.openingsContext(requestID, uid(res), param.ClubID))['data'], 'members')
            .filter((m) => Number(m['HasLeft']) !== 1)
            .map((m) => ({ MemberNo: Number(m['MemberNo']), Name: cellText(m['Name']), Surname: cellText(m['Surname']) }));
        const file = await openingsTemplateXlsx(members);
        res.setHeader('Content-Type', XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(OPENINGS_TEMPLATE_NAME));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(file);
    }

    /**
     * The opening balances' file (.xlsx or CSV: a member number and an amount; above zero = owes, below = a credit).
     * Without Apply: THE CHECK ONLY -- each row ok or wrong with its reason. With Apply = 1 the same file is checked
     * again and the rows that passed are written in one transaction (each checked once more by the proc). The file is
     * parsed in memory and not kept.
     */
    @Post('/clubs/:ClubID/fees/openings/import')
    @Roles('user')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: OPENINGS_MAX_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Applied: 0 | 1, rows: [{ Row, MemberNo, Name, Cents, State: ok | wrong, Reason: \'\' | noMember | noAmount | zero | left | hasOpening | twice | tooBig }], counts: { Rows, Ok, Wrong, DebtCents, CreditCents }, Added, Skipped }' })
    @ApiNotAcceptableResponse({ description: 'No file, too big or too many rows (117622), not readable (117521, 117522, 117524), no member-number or amount column (117623), the DTO (42116).' })
    async openingsImport(@RequestID() requestID: string, @Param() param: ClubIdParam, @UploadedFile() file: Upload, @Body() body: OpeningsImportDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/fees/openings/import => validationOK' });
        const actor = uid(res);
        const apply = Number(body.Apply ?? 0) === 1;
        const work = async () => {
            // The proc decides who may: asked before the file is even read.
            const members = pickSet((await this.fees.openingsContext(requestID, actor, param.ClubID))['data'], 'members') as unknown as OpeningMember[];
            if (!file || file.size === 0 || file.size > OPENINGS_MAX_BYTES) throw new HttpException('117622', HttpStatus.NOT_ACCEPTABLE);
            let table;
            try {
                table = await parseImportFile(file.buffer);
            } catch (err) {
                if (err instanceof ImportFileError) throw new HttpException(err.code, HttpStatus.NOT_ACCEPTABLE);
                throw err;
            }
            if (table.rows.length > OPENING_MAX_ROWS) throw new HttpException('117622', HttpStatus.NOT_ACCEPTABLE);
            const check = checkOpeningRows(table.headers, table.rows, members.map((m) => ({
                MemberID: Number(m.MemberID), MemberNo: Number(m.MemberNo), Name: cellText(m.Name), Surname: cellText(m.Surname),
                HasLeft: Number(m.HasLeft), HasOpening: Number(m.HasOpening),
            })));
            if (!check.ok) throw new HttpException('117623', HttpStatus.NOT_ACCEPTABLE);
            let added = 0; let skipped = 0;
            if (apply) {
                const rows = check.rows.filter((r) => r.State === 'ok').map((r) => ({ MemberNo: Number(r.MemberNo), Cents: Number(r.Cents) }));
                const result = pickRow((await this.fees.openingsApply(requestID, actor, param.ClubID, rows, body.OnDate ?? null))['data'], 'result') ?? {};
                added = Number(result['Added'] ?? 0); skipped = Number(result['Skipped'] ?? 0);
            }
            return { Applied: apply ? 1 : 0, rows: check.rows, counts: check.counts, Added: added, Skipped: skipped };
        };
        if (!apply) {
            res.json(await work());
            return;
        }
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.openings-import', targetType: 'club', targetID: param.ClubID },
            work,
            (r) => ({
                summary: `Opening balances of club #${String(param.ClubID)} imported: ${String(r.Added)} written, ${String(r.Skipped + r.counts.Wrong)} not`,
                details: { added: r.Added, skipped: r.Skipped, wrong: r.counts.Wrong, debtCents: r.counts.DebtCents, creditCents: r.counts.CreditCents },
            }));
        if (out.Added > 0) this.slipMails.kick();
        this.notify.afterClubChange(requestID, param.ClubID, 'fees');
        res.json(out);
    }

    // ================================================================================================================
    // THE MEMBER CARD
    // ================================================================================================================

    /**
     * A member's fees AS FAR AS MY CLUB ROLE SEES THEM: the president and the treasurer the card (the ledger with the
     * running balance, the charges, the rules); the secretary only "owes / doesn't"; a coach and a team manager one
     * icon for a player now in their groups. What a role may not see is not in its answer.
     */
    @Get('/fees/members/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'View card: { View, member: { MemberID, ClubID, MemberNo, Name, Surname, Category, LeftDate, Groups }, state: { BalanceCents, OverdueCents, FeeState, CreditCents }, ledger: [{ EntryDate, EntryKind: charge | opening | opening_credit | payment (task 14), RefID, PlanName, Period, DueDate, Status, DebitCents, CreditCents, BalanceCents }], charges: [...], rules: [...], plans: [...], payments: [{ PaymentID, Method, AmountCents, PaidOn, PayerName, Note, TakenByName, Status, UndoneAt, UndoneByName, UndoReason, ConfirmationNo, ConfirmationYear, ConfirmationMailedAt, TransactionID, StatementID, BankRef, CreatedByName, CreatedAt, AllocatedCents }], allocations: [{ AllocationID, PaymentID, CreditChargeID, ChargeID, AmountCents, Auto, Status, CreatedAt }], OwesLongDays, dunningPause, dunningSent, instalmentRequests, refunds, transfers (task 77) }. View owes: { View, member: { MemberID, ClubID, MemberNo, Name, Surname }, state: { Owes } }. View icon: { View, member, state: { FeeState: ok | warn | bad } }.' })
    async memberFees(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/members/:id => validationOK' });
        const d = (await this.fees.memberFees(requestID, uid(res), param.MemberID))['data'];
        const view = cellText(pickRow(d, 'my')?.['View']);
        const base = { View: view, member: pickRow(d, 'member'), state: pickRow(d, 'state') ?? {} };
        if (view !== 'card') {
            res.json(base);
            return;
        }
        res.json({
            ...base, ledger: pickSet(d, 'ledger'), charges: pickSet(d, 'charges'), rules: pickSet(d, 'rules'), plans: pickSet(d, 'plans'),
            // task 14: the payments (bank and cash) and what each paid
            payments: pickSet(d, 'payments'), allocations: pickSet(d, 'allocations'),
            // task 15: "owes long" is the club's warning step; the member's reminders: the pause (its reason: these two roles) and what went
            OwesLongDays: Number(pickRow(d, 'state')?.['OwesLongDays'] ?? OWES_LONG_DAYS),
            dunningPause: pickRow(d, 'dunningPause') ?? null, dunningSent: pickSet(d, 'dunningSent'),
            // task 77: the payers' requests to pay in instalments, the credit paid back, the credit moved
            instalmentRequests: pickSet(d, 'instalmentRequests'), refunds: pickSet(d, 'refunds'), transfers: pickSet(d, 'transfers'),
        });
    }

    /** "Članarine" in the app: the members whose fees I may see (me, my children as a guardian, a member whose named payer I am). */
    @Get('/fees/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ members: [{ MemberID, ClubID, ClubName, Name, Surname, Level: own | full | helper, BalanceCents, OverdueCents, FeeState, OpenCount, OpenCents, NextDue }] }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine => validationOK' });
        res.json({ members: pickSet((await this.fees.mine(requestID, uid(res)))['data'], 'members') });
    }

    /** One member's card for who acts for them: the charges with model and reference, and the ledger with the balance. */
    @Get('/fees/mine/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member: { MemberID, ClubID, ClubName, MemberNo, Name, Surname, Level, HasLeft }, state: { BalanceCents, OverdueCents, FeeState, CreditCents }, charges: [{ ChargeID, Kind, PlanName, Period, BaseCents, DiscountCents, AmountCents, PaidCents, DueDate, EntryDate, Model, Reference, Status, Overdue }], ledger: [...: EntryKind payment = a payment, PlanName its method], payee: { Name, Iban } | null (the club\'s account; "Plati" is GET /fees/mine/charges/:id/slip), payments: [{ PaymentID, Method, AmountCents, PaidOn, Status, ConfirmationNo, ConfirmationYear, AllocatedCents }] (task 14; a cash one\'s confirmation: GET /fees/mine/payments/:id/confirmation), instalmentRequests: [{ RequestID, ChargeID, Parts, Note, Status, DecisionNote, DecidedAt, CreatedAt }] (task 77: the caller\'s own only), refunds: [{ RefundID, Method, AmountCents, Status, PaidOn, CreatedAt }] }' })
    async mineGet(@RequestID() requestID: string, @Param() param: FeeMemberIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/:id => validationOK' });
        const d = (await this.fees.mineGet(requestID, uid(res), param.MemberID))['data'];
        res.json({
            member: pickRow(d, 'member'), state: pickRow(d, 'state') ?? {}, charges: pickSet(d, 'charges'), ledger: pickSet(d, 'ledger'), payee: pickRow(d, 'payee'),
            payments: pickSet(d, 'payments'),
            // task 77: the caller's OWN requests to pay in instalments (another guardian's are not sent), the credit paid back
            instalmentRequests: pickSet(d, 'instalmentRequests'), refunds: pickSet(d, 'refunds'),
        });
    }
}
