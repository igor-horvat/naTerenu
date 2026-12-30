import { createHash, randomUUID } from 'crypto';
import { Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { ReturnData } from '../../../common/database/mysql.db.return';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { CONSENT_TEXTS_DRAFT, CONSENT_VERSIONS, consentLangOf, consentText } from '../../../common/legal/consentTexts';
import { PdfService } from '../../../common/pdf/pdf.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { fileNameFor } from '../clubAnnouncements/announcementRules';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { FILE_MIMES } from '../glas/decisionRules';
import { attachmentHeader } from '../members/membersRegister';
import { deviceOf } from '../members/signup.controller';
import { sendPdf } from '../slips/slipViews';
import {
    VolunteerActionDto, VolunteerActionIdParam, VolunteerClubActionParam, VolunteerActionStatusDto, VolunteerAddDto, VolunteerClubIdParam, VolunteerConfirmationAskDto,
    VolunteerConfirmationIdParam, VolunteerConfirmationIssueDto, VolunteerConsentDto, VolunteerContractDto, VolunteerCostDto, VolunteerCostLinkDto,
    VolunteerDecideDto, VolunteerHoursAnswerDto, VolunteerHoursDto, VolunteerHoursIdParam, VolunteerIdParam, VolunteerLangQuery, VolunteerMemberIdParam,
    VolunteerOptionsQuery, VolunteerPutOnDto, VolunteerReportQuery, VolunteerSaveDto, VolunteerSignUpDto, VolunteerSignupIdParam, VolunteersQuery,
} from './dto';
import { confirmationFileName, contractFileName, renderConfirmationPdf, renderContractPdf } from './volunteerPdf';
import { CONTRACT_MAX_BYTES, CONTRACT_PREFIX, REPORT_LABELS, parseReasons, reportCsv, reportFileName, reportLines, reportNumbers } from './volunteerRules';
import { type ActionInput, VolunteersService } from './volunteers.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
const num = (r: Row | null | undefined, k: string): number => Number(r?.[k] ?? 0);
const bit = (v: unknown): 0 | 1 => (Number(v) === 1 ? 1 : 0);
const langOf = (v: unknown): 'hr' | 'en' => (v === 'en' ? 'en' : 'hr');
interface UploadedFileShape { originalname?: string; size: number; buffer: Buffer }

/** A sign-up's row with its reasons for a written contract as a list. */
const withReasons = (r: Row): Row => ({ ...r, Reasons: parseReasons(r['Reasons']) });

/**
 * VOLUNTEERS (task 83; PLAN §4.28, Phase 3): the club's volunteering actions, who signs up, the age rule and the criminal-record check
 * for work with children, the written contract when the law asks for one and its signed scan, the hours the leader enters and the
 * volunteer confirms, the costs paid back through Blagajna (never a reward), the confirmation on request and the yearly report's numbers.
 *   - the BOARD (the console's Volonteri; the president or the secretary write, the treasurer reads and pays the costs): /clubs/:id/volunteers
 *     (…/options, …/report, …/report/csv, …/actions), /clubs/:id/volunteer-actions/:id (PUT), /volunteer-actions/:id (…/status, …/volunteers), /volunteer-signups/:id (…/decide,
 *     …/contract, …/contract/pdf, …/contract/file, …/hours), /volunteer-hours/:id (PUT, DELETE, …/paper), /volunteers/:id (…/costs,
 *     …/costs/link, …/confirmations), /volunteer-confirmations/:id (…/issue, …/pdf);
 *   - the ACTION'S LEADER (the app): the action in /volunteering/actions/:id, the hours through /volunteer-signups/:id/hours and
 *     /volunteer-hours/:id;
 *   - the MEMBER and the PARENT (Moje › Volontiranje): /volunteering/mine, /volunteering/actions/:id (…/sign-up), /volunteering/signups/:id/withdraw,
 *     /volunteering/hours/:id, /volunteering/volunteers/:id/confirmation, /volunteering/consent/:MemberID.
 * NO AUTHORISATION IN HERE: every proc takes the token's user. THE BOARD'S WRITES ARE AUDITED (runAudited, refusals too: volunteers.*), ids
 * and counts only, never a name or a note.
 */
@ApiTags('volunteers')
@ApiForbiddenResponse({ description: 'Not the board (118301), no such action for you (118302), no such volunteer for you (118303), a helper cannot sign a child up (118305), no such sign-up or entry for you (118321), not yours to confirm (118326), no such confirmation for you (118335).' })
@Controller()
export class VolunteersController {
    private readonly logger = new Logger(VolunteersController.name);

    constructor(
        private readonly svc: VolunteersService,
        private readonly notify: ClubsNotifyService,
        private readonly pdfs: PdfService,
        private readonly audit: AuditService,
        private readonly s3: S3Service,
    ) { }

    /** After a write: the proc's alerts out (socket + push), and the club's screens read again. */
    private after(requestID: string, ret: ReturnData, clubID: number): void {
        this.notify.fanOut(requestID, ret);
        if (clubID) this.notify.afterClubChange(requestID, clubID, 'volunteers');
    }

    // ================================================================================================================
    // THE MEMBER AND THE PARENT (declared first: /volunteering/...)
    // ================================================================================================================

    @Get('/volunteering/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ people [{ ClubID, ClubName, ClubStatus, MemberID (0 = myself as an account), Level own | full, VolunteerID, Name, Surname, BirthKnown, Age, Consent, ForeignCitizen, consent { Purpose, Version, Title, Body } (a minor, for the full guardian) }], actions [{ ActionID, ClubID, ClubName, Title, What, Expected, Place, StartsOn, StartTime, EndsOn, EndTime, Needed, Accepted, LeaderName, LongTerm, WithChildren, Abroad, AbroadRegion, MinorsAccompanied, HigherRisk, Educational, Service, Status, Leader }], signups [{ SignupID, ActionID, VolunteerID, Status, DecideNote, ClubID, Title, StartsOn, EndsOn, ActionStatus, Reasons [], ContractSigned, Minutes }], hours [{ HoursID, VolunteerID, ActionID, Title, Day, FromTime, ToTime, Minutes, Status, ConfirmedHow, DisputeReason, EnteredByName, Level }], confirmations [{ ConfirmationID, VolunteerID, Status, FromDay, ToDay, Minutes, AskedOn, IssuedOn }], leading [{ ActionID, ClubID, ClubName, Title, StartsOn, EndsOn, Status, Accepted, HoursOpen }], Draft }' })
    async mine(@RequestID() requestID: string, @Query() q: VolunteerLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET volunteering/mine => validationOK' });
        res.json(this.mineView((await this.svc.mine(requestID, uid(res)))['data'], langOf(q.Lang)));
    }

    private mineView(d: unknown, lang: 'hr' | 'en'): Row {
        return {
            people: pickSet(d, 'people').map((p) => {
                const minor = p['Age'] === null || p['Age'] === undefined ? Number(p['MemberID'] ?? 0) > 0 : Number(p['Age']) < 18;
                const t = minor && cellText(p['Level']) === 'full' ? consentText('volunteering', consentLangOf(lang), cellText(p['ClubName'])) : null;
                return { ...p, consent: t ? { Purpose: t.Purpose, Version: t.Version, Title: t.Title, Body: t.Body } : null };
            }),
            actions: pickSet(d, 'actions'),
            signups: pickSet(d, 'signups').map(withReasons),
            hours: pickSet(d, 'hours'),
            confirmations: pickSet(d, 'confirmations'),
            leading: pickSet(d, 'leading'),
            Draft: CONSENT_TEXTS_DRAFT ? 1 : 0,
        };
    }

    @Get('/volunteering/actions/:ActionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ action { …, Leader }, people [{ MemberID, Level, VolunteerID, Name, Surname, BirthKnown, Age, Consent, ForeignCitizen, SignupID, Status, DecideNote, ContractSigned, WantsContract, Minutes }], volunteers [{ SignupID, VolunteerID, Status, Name, Surname, Under15, Minutes }] (the leader\'s), hours [{ HoursID, SignupID, VolunteerID, Day, FromTime, ToTime, Minutes, Status, ConfirmedHow, DisputeReason }] (the leader\'s) }' })
    async actionMine(@RequestID() requestID: string, @Param() p: VolunteerActionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET volunteering/actions/:id => validationOK' });
        const d = (await this.svc.actionMine(requestID, uid(res), p.ActionID))['data'];
        res.json({ action: pickRow(d, 'action'), people: pickSet(d, 'people'), volunteers: pickSet(d, 'volunteers'), hours: pickSet(d, 'hours') });
    }

    @Post('/volunteering/actions/:ActionID/sign-up')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ signup { SignupID, VolunteerID, Status: signed, ClubID } } -- the leader and the secretaries are told.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42288), the action is not open (118304), the birth date or the sex (118339), already on it (118319), declined or taken off before (118320), no account for work with children (118308), the age rule (118310-118315), read-only (117003 / 117004).' })
    async signUp(@RequestID() requestID: string, @Param() p: VolunteerActionIdParam, @Body() b: VolunteerSignUpDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteering/actions/:id/sign-up => validationOK' });
        const ret = await this.svc.signUp(requestID, uid(res), p.ActionID, Number(b.MemberID ?? 0), b.BirthDate ?? null, b.Sex ?? null,
            b.ForeignCitizen === undefined ? null : bit(b.ForeignCitizen), bit(b.WantsContract));
        const s = pickRow(ret['data'], 'signup') ?? {};
        this.after(requestID, ret, num(s, 'ClubID'));
        res.json({ signup: s });
    }

    @Post('/volunteering/signups/:SignupID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ signup { SignupID, Status: withdrawn, ClubID } }' })
    @ApiNotAcceptableResponse({ description: 'Not signed up or accepted any more (118320), read-only (117003 / 117004).' })
    async withdraw(@RequestID() requestID: string, @Param() p: VolunteerSignupIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteering/signups/:id/withdraw => validationOK' });
        const ret = await this.svc.withdraw(requestID, uid(res), p.SignupID);
        const s = pickRow(ret['data'], 'signup') ?? {};
        this.after(requestID, ret, num(s, 'ClubID'));
        res.json({ signup: s });
    }

    @Post('/volunteering/hours/:HoursID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ hours { HoursID, Status confirmed | disputed } } -- "Točno" or "Nije točno" with a reason (the leader is told).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42284), already confirmed (118327), the reason (118328), read-only (117003 / 117004).' })
    async hoursAnswer(@RequestID() requestID: string, @Param() p: VolunteerHoursIdParam, @Body() b: VolunteerHoursAnswerDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteering/hours/:id => validationOK' });
        const ret = await this.svc.hoursAnswer(requestID, uid(res), p.HoursID, b.Answer, b.Reason ?? '');
        const h = pickRow(ret['data'], 'hours') ?? {};
        this.after(requestID, ret, num(h, 'ClubID'));
        res.json({ hours: { HoursID: num(h, 'HoursID'), Status: cellText(h['Status']) } });
    }

    @Post('/volunteering/volunteers/:VolunteerID/confirmation')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ confirmation { ConfirmationID } } -- "Trebam potvrdu": the secretaries are told.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42286), the period (118331), one already asked (118332), no confirmed hours in it (118333), read-only (117003 / 117004).' })
    async confirmationAsk(@RequestID() requestID: string, @Param() p: VolunteerIdParam, @Body() b: VolunteerConfirmationAskDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteering/volunteers/:id/confirmation => validationOK' });
        const ret = await this.svc.confirmationAsk(requestID, uid(res), p.VolunteerID, b.FromDay ?? null, b.ToDay ?? null);
        const c = pickRow(ret['data'], 'confirmation') ?? {};
        this.after(requestID, ret, num(c, 'ClubID'));
        res.json({ confirmation: { ConfirmationID: num(c, 'ConfirmationID') } });
    }

    /** THE LEGAL REPRESENTATIVE'S WRITTEN CONSENT to a minor's volunteering (čl. 12(1), 13(2)): a full guardian signs or withdraws it. */
    @Put('/volunteering/consent/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'As GET /volunteering/mine, plus Written: how many consent rows were added (0 = it already said so).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42288), only for a member under 18 (118309), until 18 the parent signs (117573).' })
    async consent(@RequestID() requestID: string, @Param() p: VolunteerMemberIdParam, @Body() b: VolunteerConsentDto, @Query() q: VolunteerLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT volunteering/consent/:id => validationOK' });
        const userID = uid(res);
        const items = [{ Purpose: 'volunteering', Given: bit(b.Given), Version: CONSENT_VERSIONS.volunteering }];
        const row = pickRow((await this.svc.consentSet(requestID, userID, p.MemberID, items, deviceOf(res), b.AppName ?? '', b.Locale ?? ''))['data'], 'result') ?? {};
        res.json({ ...this.mineView((await this.svc.mine(requestID, userID))['data'], langOf(q.Lang ?? b.Locale)), Written: num(row, 'Written') });
    }

    // ================================================================================================================
    // THE BOARD (the console's Volonteri)
    // ================================================================================================================

    @Get('/clubs/:ClubID/volunteers')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Board, Money, Year, Today }, actions [...], volunteers [...], requests [...] }' })
    async overview(@RequestID() requestID: string, @Param() p: VolunteerClubIdParam, @Query() q: VolunteersQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/volunteers => validationOK' });
        const year = Number(q.Year ?? Number(zagrebToday().slice(0, 4)));
        const d = (await this.svc.overview(requestID, uid(res), p.ClubID, year))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, actions: pickSet(d, 'actions'), volunteers: pickSet(d, 'volunteers'), requests: pickSet(d, 'requests') });
    }

    @Get('/clubs/:ClubID/volunteers/options')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ people [{ UserID, Name, Surname, Roles, VolunteerID }] (accounts the club knows: a leader, an adult volunteer), members [{ MemberID, Name, Surname, VolunteerID }] (Search of 2+ characters) }' })
    async options(@RequestID() requestID: string, @Param() p: VolunteerClubIdParam, @Query() q: VolunteerOptionsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/volunteers/options => validationOK' });
        const d = (await this.svc.options(requestID, uid(res), p.ClubID, (q.Search ?? '').trim()))['data'];
        res.json({ people: pickSet(d, 'people'), members: pickSet(d, 'members') });
    }

    /** THE YEARLY REPORT'S NUMBERS (Pravilnik NN 109/2021): the form's lines to copy, who was counted, what was not counted and why. */
    @Get('/clubs/:ClubID/volunteers/report')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club { LegalName, ShortName, Oib, Address, PostalCode, City, ContactEmail, ContactPhone, Website, LegalForm, Year, DueOn, PresidentName, SecretaryName, ObligationStatus, ObligationID }, numbers { people, longTerm, women, men, sexUnknown, ages, croatian, foreign, regions, services, minutes, hours, programs, coordinators, confirmations, costs }, lines [{ Key, Label, Value }], people [{ VolunteerID, Kind, Name, Surname, Sex, ForeignCitizen, Age, LongTerm, Regions, Services, Minutes, Actions }], pending { Entries, Minutes, People, Disputed }, unlinked { Entries, Cents } }' })
    @ApiNotAcceptableResponse({ description: 'The year (42287, 118337).' })
    async report(@RequestID() requestID: string, @Param() p: VolunteerClubIdParam, @Query() q: VolunteerReportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/volunteers/report => validationOK' });
        const d = (await this.svc.report(requestID, uid(res), p.ClubID, q.Year))['data'];
        const lang = langOf(q.Lang);
        const n = this.numbersOf(d);
        res.json({
            club: pickRow(d, 'club') ?? {}, numbers: n,
            lines: reportLines(n).map(([k, v]) => ({ Key: k, Label: REPORT_LABELS[lang][k] ?? k, Value: v })),
            people: pickSet(d, 'people'), pending: pickRow(d, 'pending') ?? {}, unlinked: pickRow(d, 'unlinked') ?? {},
        });
    }

    private numbersOf(d: unknown): ReturnType<typeof reportNumbers> {
        const people = pickSet(d, 'people').map((r) => ({
            VolunteerID: num(r, 'VolunteerID'), Sex: cellText(r['Sex']), Age: r['Age'] === null || r['Age'] === undefined ? null : Number(r['Age']),
            ForeignCitizen: num(r, 'ForeignCitizen'), LongTerm: num(r, 'LongTerm'), Regions: cellText(r['Regions']), Services: cellText(r['Services']), Minutes: num(r, 'Minutes'),
        }));
        const costs = pickSet(d, 'costs').map((c) => ({ Kind: cellText(c['Kind']), Cents: num(c, 'Cents') }));
        const x = pickRow(d, 'numbers') ?? {};
        return reportNumbers(people, costs, { Programs: num(x, 'Programs'), Coordinators: num(x, 'Coordinators'), Confirmations: num(x, 'Confirmations') });
    }

    @Get('/clubs/:ClubID/volunteers/report/csv')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The report\'s lines as CSV ("line;value", UTF-8 with a BOM), as an attachment. Audited (volunteers.report-export).' })
    async reportCsv(@RequestID() requestID: string, @Param() p: VolunteerClubIdParam, @Query() q: VolunteerReportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/volunteers/report/csv => validationOK' });
        const actor = uid(res);
        const lang = langOf(q.Lang);
        const csv = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.report-export', targetType: 'club', targetID: p.ClubID },
            async () => reportCsv(this.numbersOf((await this.svc.report(requestID, actor, p.ClubID, q.Year))['data']), q.Year, lang),
            () => ({ summary: `The volunteers' report ${String(q.Year)} of club #${String(p.ClubID)} as CSV`, details: { clubID: p.ClubID, year: q.Year } }));
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', attachmentHeader(reportFileName(q.Year, lang)));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.end(csv);
    }

    private actionInput(b: VolunteerActionDto): ActionInput {
        return {
            Title: b.Title.trim(), What: (b.What ?? '').trim(), Expected: (b.Expected ?? '').trim(), Place: (b.Place ?? '').trim(),
            StartsOn: b.StartsOn, StartTime: b.StartTime ?? null, EndsOn: b.EndsOn, EndTime: b.EndTime ?? null, Needed: Number(b.Needed ?? 0),
            LeaderUserID: Number(b.LeaderUserID ?? 0), LongTerm: bit(b.LongTerm), WithChildren: bit(b.WithChildren), Abroad: bit(b.Abroad),
            AbroadRegion: bit(b.Abroad) ? (b.AbroadRegion ?? '') : '', MinorsAccompanied: bit(b.MinorsAccompanied), HigherRisk: bit(b.HigherRisk),
            Educational: bit(b.Educational), EduBasis: (b.EduBasis ?? '').trim(), Service: b.Service ?? 'physical',
        };
    }

    @Post('/clubs/:ClubID/volunteers/actions')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ action { ActionID, ClubID } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42278), the fields (118306), an educational action\'s basis and times (118316), under 15 inside 06-23 (118315), the leader (118317), read-only (117003 / 117004).' })
    async actionCreate(@RequestID() requestID: string, @Param() p: VolunteerClubIdParam, @Body() b: VolunteerActionDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/volunteers/actions => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.action-save', targetType: 'club', targetID: p.ClubID },
            () => this.svc.actionSave(requestID, actor, p.ClubID, 0, this.actionInput(b)),
            (r) => ({ summary: `A volunteers' action #${String(num(pickRow(r['data'], 'action'), 'ActionID'))} made in club #${String(p.ClubID)}`,
                details: { clubID: p.ClubID, actionID: num(pickRow(r['data'], 'action'), 'ActionID') } }));
        this.after(requestID, ret, p.ClubID);
        res.json({ action: pickRow(ret['data'], 'action') });
    }

    @Put('/clubs/:ClubID/volunteer-actions/:ActionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ action { ActionID, ClubID } }' })
    @ApiNotAcceptableResponse({ description: 'As POST, plus a cancelled action (118304), a minor on it the new facts would refuse (118318), with children now and a volunteer with no clear check (118307) or no account (118308).' })
    async actionUpdate(@RequestID() requestID: string, @Param() p: VolunteerClubActionParam, @Body() b: VolunteerActionDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/volunteer-actions/:id => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.action-save', targetType: 'volunteer_action', targetID: p.ActionID },
            () => this.svc.actionSave(requestID, actor, p.ClubID, p.ActionID, this.actionInput(b)),
            () => ({ summary: `The volunteers' action #${String(p.ActionID)} changed`, details: { clubID: p.ClubID, actionID: p.ActionID } }));
        this.after(requestID, ret, p.ClubID);
        res.json({ action: pickRow(ret['data'], 'action') });
    }

    @Post('/volunteer-actions/:ActionID/status')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ action { ActionID, ClubID, Status } } -- a cancellation tells everybody signed up.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42279), cancelled already (118304), the reason or the state (118338), read-only (117003 / 117004).' })
    async actionStatus(@RequestID() requestID: string, @Param() p: VolunteerActionIdParam, @Body() b: VolunteerActionStatusDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteer-actions/:id/status => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.action-status', targetType: 'volunteer_action', targetID: p.ActionID },
            () => this.svc.actionStatus(requestID, actor, p.ActionID, b.Status, (b.Reason ?? '').trim()),
            (r) => ({ summary: `The volunteers' action #${String(p.ActionID)}: ${b.Status}`,
                details: { clubID: num(pickRow(r['data'], 'action'), 'ClubID'), status: b.Status, told: pickSet(r['data'], 'alerts').length } }));
        this.after(requestID, ret, num(pickRow(ret['data'], 'action'), 'ClubID'));
        res.json({ action: pickRow(ret['data'], 'action') });
    }

    @Get('/volunteer-actions/:ActionID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Board, Leader, Money, Today }, action {...}, signups [{ SignupID, VolunteerID, Kind, Name, Surname, Status, Reasons [], ContractSigned, HasContractFile, Age, AgeCode, ChildWorkOk, HasAccount, Minutes, ... }], hours [...], costs [...] }' })
    async actionGet(@RequestID() requestID: string, @Param() p: VolunteerActionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET volunteer-actions/:id => validationOK' });
        const d = (await this.svc.actionGet(requestID, uid(res), p.ActionID))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, action: pickRow(d, 'action'), signups: pickSet(d, 'signups').map(withReasons), hours: pickSet(d, 'hours'), costs: pickSet(d, 'costs') });
    }

    @Post('/volunteer-actions/:ActionID/volunteers')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ signup { SignupID, Status: accepted, ActionID, ClubID } } -- the board puts a volunteer of the club on the action.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42280), the action is cancelled (118304), already on it (118319), the age rule (118310-118315), with children: no clear check (118307) or no account (118308).' })
    async putOn(@RequestID() requestID: string, @Param() p: VolunteerActionIdParam, @Body() b: VolunteerPutOnDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteer-actions/:id/volunteers => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.decide', targetType: 'volunteer_action', targetID: p.ActionID },
            () => this.svc.decide(requestID, actor, 0, p.ActionID, b.VolunteerID, 'accept', ''),
            (r) => ({ summary: `Volunteer #${String(b.VolunteerID)} put on action #${String(p.ActionID)}`,
                details: { clubID: num(pickRow(r['data'], 'signup'), 'ClubID'), signupID: num(pickRow(r['data'], 'signup'), 'SignupID') } }));
        this.after(requestID, ret, num(pickRow(ret['data'], 'signup'), 'ClubID'));
        res.json({ signup: pickRow(ret['data'], 'signup') });
    }

    @Post('/volunteer-signups/:SignupID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ signup { SignupID, Status accepted | declined | removed, ActionID, ClubID } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42280), the state (118320), the action (118304), the age rule (118310-118315), with children: no clear check (118307) or no account (118308).' })
    async decide(@RequestID() requestID: string, @Param() p: VolunteerSignupIdParam, @Body() b: VolunteerDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteer-signups/:id/decide => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.decide', targetType: 'volunteer_signup', targetID: p.SignupID },
            () => this.svc.decide(requestID, actor, p.SignupID, 0, 0, b.Decision, (b.Note ?? '').trim()),
            (r) => ({ summary: `Volunteer sign-up #${String(p.SignupID)}: ${b.Decision}`, details: { clubID: num(pickRow(r['data'], 'signup'), 'ClubID'), decision: b.Decision } }));
        this.after(requestID, ret, num(pickRow(ret['data'], 'signup'), 'ClubID'));
        res.json({ signup: pickRow(ret['data'], 'signup') });
    }

    @Post('/clubs/:ClubID/volunteers')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ volunteer { VolunteerID, ClubID } } -- a member, an account the club knows, or a person from outside.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42281), not a member / account of this club (118303), from outside: the name and the birth date (118334), the birth date or the sex (118339), read-only (117003 / 117004).' })
    async volunteerAdd(@RequestID() requestID: string, @Param() p: VolunteerClubIdParam, @Body() b: VolunteerAddDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/volunteers => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.add', targetType: 'club', targetID: p.ClubID },
            () => this.svc.volunteerAdd(requestID, actor, p.ClubID, Number(b.MemberID ?? 0), Number(b.UserID ?? 0), (b.Name ?? '').trim(), (b.Surname ?? '').trim(),
                b.BirthDate ?? null, b.Sex ?? null, b.ForeignCitizen === undefined ? null : bit(b.ForeignCitizen)),
            (r) => ({ summary: `Volunteer #${String(num(pickRow(r['data'], 'volunteer'), 'VolunteerID'))} added in club #${String(p.ClubID)}`,
                details: { clubID: p.ClubID, kind: Number(b.MemberID ?? 0) > 0 ? 'member' : (Number(b.UserID ?? 0) > 0 ? 'adult' : 'outside') } }));
        this.after(requestID, ret, p.ClubID);
        res.json({ volunteer: pickRow(ret['data'], 'volunteer') });
    }

    @Put('/volunteers/:VolunteerID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ volunteer { VolunteerID, ClubID } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42281), the birth date or the sex (118339), the paper consent (118340), read-only (117003 / 117004).' })
    async volunteerSave(@RequestID() requestID: string, @Param() p: VolunteerIdParam, @Body() b: VolunteerSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT volunteers/:id => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.save', targetType: 'volunteer', targetID: p.VolunteerID },
            () => this.svc.volunteerSave(requestID, actor, p.VolunteerID, b.Name === undefined ? null : b.Name.trim(), b.Surname === undefined ? null : b.Surname.trim(),
                b.BirthDate ?? null, b.Sex ?? null, b.ForeignCitizen === undefined ? null : bit(b.ForeignCitizen), b.PaperConsentOn ?? null, bit(b.ClearPaper)),
            (r) => ({ summary: `Volunteer #${String(p.VolunteerID)} changed`,
                details: { clubID: num(pickRow(r['data'], 'volunteer'), 'ClubID'), paperConsent: b.PaperConsentOn ? 'set' : (bit(b.ClearPaper) ? 'cleared' : 'unchanged') } }));
        this.after(requestID, ret, num(pickRow(ret['data'], 'volunteer'), 'ClubID'));
        res.json({ volunteer: pickRow(ret['data'], 'volunteer') });
    }

    @Get('/volunteers/:VolunteerID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my {...}, volunteer {...}, signups [...], hours [...], weeks [{ Monday, Minutes }] (over 38 hours), costs [...], unlinked [...] (Blagajna\'s `volunteer` expenses not linked yet), confirmations [...] }' })
    async volunteerGet(@RequestID() requestID: string, @Param() p: VolunteerIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET volunteers/:id => validationOK' });
        const d = (await this.svc.volunteerGet(requestID, uid(res), p.VolunteerID))['data'];
        res.json({
            my: pickRow(d, 'my') ?? {}, volunteer: pickRow(d, 'volunteer'), signups: pickSet(d, 'signups').map(withReasons), hours: pickSet(d, 'hours'),
            weeks: pickSet(d, 'weeks'), costs: pickSet(d, 'costs'), unlinked: pickSet(d, 'unlinked'), confirmations: pickSet(d, 'confirmations'),
        });
    }

    // ---------------------------------------------------------------------------- the contract

    /** THE CONTRACT TO SIGN, drawn now from the action and the person (the board, or the volunteer / a child's full guardian). */
    @Get('/volunteer-signups/:SignupID/contract/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The contract to sign as a PDF (NACRT until the lawyer\'s wording), as an attachment.' })
    async contractPdf(@RequestID() requestID: string, @Param() p: VolunteerSignupIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET volunteer-signups/:id/contract/pdf => validationOK' });
        const d = (await this.svc.contractGet(requestID, uid(res), p.SignupID))['data'];
        const club = pickRow(d, 'club'); const volunteer = pickRow(d, 'volunteer'); const action = pickRow(d, 'action'); const signup = pickRow(d, 'signup');
        if (!club || !volunteer || !action || !signup) throw new HttpException('118321', HttpStatus.FORBIDDEN);
        sendPdf(res, await renderContractPdf(this.pdfs, { club, volunteer, action, signup, today: zagrebToday() }), contractFileName(volunteer, action));
    }

    @Post('/volunteer-signups/:SignupID/contract')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', 1, { limits: { fileSize: CONTRACT_MAX_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ contract { SignupID, ContractSignedOn } } -- the signed scan kept with the sign-up (a new one replaces it). Multipart: files (1, PDF or a picture, 10 MB), SignedOn.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42282), the file or the day (118336, 117985), storage (117986), read-only (117003 / 117004).' })
    async contractSave(@RequestID() requestID: string, @Param() p: VolunteerSignupIdParam, @Body() b: VolunteerContractDto, @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteer-signups/:id/contract => validationOK' });
        const actor = uid(res);
        const f = (files ?? [])[0];
        const type = f?.buffer && f.size > 0 && f.size <= CONTRACT_MAX_BYTES ? sniffFileType(f.buffer) : null;
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.contract', targetType: 'volunteer_signup', targetID: p.SignupID },
            async () => {
                if (!f || !type || !FILE_MIMES.has(type.mime)) throw new HttpException('118336', HttpStatus.NOT_ACCEPTABLE);
                const pre = (await this.svc.contractGet(requestID, actor, p.SignupID))['data'];
                const clubID = num(pickRow(pre, 'club'), 'ClubID');
                if (num(pickRow(pre, 'my'), 'Board') !== 1 || !clubID) throw new HttpException('118301', HttpStatus.FORBIDDEN);
                if (!this.s3.isEnabled()) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
                const key = `${CONTRACT_PREFIX}${String(clubID)}/${randomUUID()}.${type.ext}`;
                if (!(await this.s3.putPrivate(key, f.buffer, type.mime, requestID))) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
                try {
                    return await this.svc.contractSave(requestID, actor, p.SignupID, key, fileNameFor(f.originalname, type.ext), type.mime, f.size,
                        createHash('sha256').update(f.buffer).digest('hex'), b.SignedOn);
                } catch (err) {
                    await this.s3.deleteByKey(key, requestID);
                    throw err;
                }
            },
            (r) => ({ summary: `The signed contract of volunteer sign-up #${String(p.SignupID)} kept`, details: { clubID: num(pickRow(r['data'], 'contract'), 'ClubID') } }));
        const c = pickRow(ret['data'], 'contract') ?? {};
        const oldKey = cellText(c['OldKey']);
        if (oldKey) await this.s3.deleteByKey(oldKey, requestID);
        this.after(requestID, ret, num(c, 'ClubID'));
        res.json({ contract: { SignupID: p.SignupID, ContractSignedOn: b.SignedOn } });
    }

    @Get('/volunteer-signups/:SignupID/contract/file')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The signed contract\'s scan, streamed inline (the board, or the volunteer / a child\'s full guardian).' })
    @ApiNotAcceptableResponse({ description: 'No scan kept yet (118336), storage (117986).' })
    async contractFile(@RequestID() requestID: string, @Param() p: VolunteerSignupIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET volunteer-signups/:id/contract/file => validationOK' });
        const s = pickRow((await this.svc.contractGet(requestID, uid(res), p.SignupID))['data'], 'signup');
        const key = cellText(s?.['ContractS3Key']);
        if (!s || !key) throw new HttpException('118336', HttpStatus.NOT_ACCEPTABLE);
        const stream = await this.s3.getStream(key, requestID);
        if (!stream) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
        res.setHeader('Content-Type', cellText(s['ContractType']) || 'application/octet-stream');
        res.setHeader('Content-Disposition', attachmentHeader(cellText(s['ContractName']) || 'ugovor').replace(/^attachment/, 'inline'));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'private, no-store');
        stream.pipe(res);
    }

    // ---------------------------------------------------------------------------- hours (the leader, the board)

    @Post('/volunteer-signups/:SignupID/hours')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ hours { HoursID, ActionID, ClubID }, week { Minutes } (the person\'s week: over 38 hours is a warning) } -- the volunteer is asked to confirm.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42283), not accepted (118324), the day or the times (118322), an overlap (118323), a child under 15 outside 06-23 (118315), read-only (117003 / 117004).' })
    async hoursAdd(@RequestID() requestID: string, @Param() p: VolunteerSignupIdParam, @Body() b: VolunteerHoursDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteer-signups/:id/hours => validationOK' });
        const ret = await this.svc.hoursSave(requestID, uid(res), 0, p.SignupID, b.Day, b.FromTime, b.ToTime);
        const h = pickRow(ret['data'], 'hours') ?? {};
        this.after(requestID, ret, num(h, 'ClubID'));
        res.json({ hours: h, week: pickRow(ret['data'], 'week') ?? { Minutes: 0 } });
    }

    @Put('/volunteer-hours/:HoursID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'As POST: the entry corrected, entered again (the volunteer confirms again).' })
    @ApiNotAcceptableResponse({ description: 'As POST, plus a confirmed entry never changes (118325).' })
    async hoursUpdate(@RequestID() requestID: string, @Param() p: VolunteerHoursIdParam, @Body() b: VolunteerHoursDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT volunteer-hours/:id => validationOK' });
        const ret = await this.svc.hoursSave(requestID, uid(res), p.HoursID, 0, b.Day, b.FromTime, b.ToTime);
        const h = pickRow(ret['data'], 'hours') ?? {};
        this.after(requestID, ret, num(h, 'ClubID'));
        res.json({ hours: h, week: pickRow(ret['data'], 'week') ?? { Minutes: 0 } });
    }

    @Delete('/volunteer-hours/:HoursID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ hours { HoursID, ActionID, ClubID } } -- an entry not confirmed yet.' })
    @ApiNotAcceptableResponse({ description: 'A confirmed entry stays (118325), read-only (117003 / 117004).' })
    async hoursDelete(@RequestID() requestID: string, @Param() p: VolunteerHoursIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE volunteer-hours/:id => validationOK' });
        const ret = await this.svc.hoursDelete(requestID, uid(res), p.HoursID);
        const h = pickRow(ret['data'], 'hours') ?? {};
        this.after(requestID, ret, num(h, 'ClubID'));
        res.json({ hours: h });
    }

    @Post('/volunteer-hours/:HoursID/paper')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ hours { HoursID, Status: confirmed } } -- the volunteer confirmed on the club\'s paper list.' })
    @ApiNotAcceptableResponse({ description: 'Already confirmed (118327), read-only (117003 / 117004).' })
    async hoursPaper(@RequestID() requestID: string, @Param() p: VolunteerHoursIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteer-hours/:id/paper => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.hours-paper', targetType: 'volunteer_hours', targetID: p.HoursID },
            () => this.svc.hoursPaper(requestID, actor, p.HoursID),
            (r) => ({ summary: `Volunteer hours #${String(p.HoursID)} confirmed on paper`, details: { clubID: num(pickRow(r['data'], 'hours'), 'ClubID') } }));
        const h = pickRow(ret['data'], 'hours') ?? {};
        this.after(requestID, ret, num(h, 'ClubID'));
        res.json({ hours: { HoursID: num(h, 'HoursID'), Status: cellText(h['Status']) } });
    }

    // ---------------------------------------------------------------------------- costs (the president, the treasurer)

    @Post('/volunteers/:VolunteerID/costs')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ cost { CostID, EntryID, ClubID, CashDocKind: isplatnica, CashDocYear, CashDocNo, EntryDate } } -- paid out of the cash box (Blagajna).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42285), the kind, amount, document or action (118329), the day (117926), a closed month (117927), read-only (117003 / 117004).' })
    async costAdd(@RequestID() requestID: string, @Param() p: VolunteerIdParam, @Body() b: VolunteerCostDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteers/:id/costs => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.cost', targetType: 'volunteer', targetID: p.VolunteerID },
            () => this.svc.costAdd(requestID, actor, p.VolunteerID, Number(b.ActionID ?? 0), b.Kind, b.AmountCents, b.Day, b.DocumentNo.trim(), (b.Description ?? '').trim()),
            (r) => ({ summary: `A volunteer's cost paid back: entry #${String(num(pickRow(r['data'], 'cost'), 'EntryID'))}`,
                details: { clubID: num(pickRow(r['data'], 'cost'), 'ClubID'), kind: b.Kind, cents: b.AmountCents } }));
        const c = pickRow(ret['data'], 'cost') ?? {};
        this.notify.afterClubChange(requestID, num(c, 'ClubID'), 'treasury');
        this.after(requestID, ret, num(c, 'ClubID'));
        res.json({ cost: c });
    }

    @Post('/volunteers/:VolunteerID/costs/link')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ cost { CostID, EntryID, ClubID } } -- a Blagajna expense of type `volunteer` (paid by bank) named.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42285), not such an entry (118330), the kind, the document or the action (118329), read-only (117003 / 117004).' })
    async costLink(@RequestID() requestID: string, @Param() p: VolunteerIdParam, @Body() b: VolunteerCostLinkDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteers/:id/costs/link => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.cost-link', targetType: 'volunteer', targetID: p.VolunteerID },
            () => this.svc.costLink(requestID, actor, b.EntryID, p.VolunteerID, Number(b.ActionID ?? 0), b.Kind, (b.DocumentNo ?? '').trim()),
            (r) => ({ summary: `Treasury entry #${String(b.EntryID)} linked to volunteer #${String(p.VolunteerID)}`,
                details: { clubID: num(pickRow(r['data'], 'cost'), 'ClubID'), kind: b.Kind } }));
        const c = pickRow(ret['data'], 'cost') ?? {};
        this.after(requestID, ret, num(c, 'ClubID'));
        res.json({ cost: c });
    }

    // ---------------------------------------------------------------------------- confirmations

    @Post('/volunteers/:VolunteerID/confirmations')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ confirmation { ConfirmationID, Minutes, ClubID, VolunteerID } } -- the board issues one without a request.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42286), the period (118331), no confirmed hours in it (118333), read-only (117003 / 117004).' })
    async confirmationNew(@RequestID() requestID: string, @Param() p: VolunteerIdParam, @Body() b: VolunteerConfirmationIssueDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteers/:id/confirmations => validationOK' });
        await this.issue(requestID, res, 0, p.VolunteerID, b);
    }

    @Post('/volunteer-confirmations/:ConfirmationID/issue')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ confirmation { ConfirmationID, Minutes, ClubID, VolunteerID } } -- a request answered (its period kept).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42286), already issued (118341), no confirmed hours in the period (118333), read-only (117003 / 117004).' })
    async confirmationIssue(@RequestID() requestID: string, @Param() p: VolunteerConfirmationIdParam, @Body() b: VolunteerConfirmationIssueDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST volunteer-confirmations/:id/issue => validationOK' });
        await this.issue(requestID, res, p.ConfirmationID, 0, b);
    }

    private async issue(requestID: string, res: Response, confirmationID: number, volunteerID: number, b: VolunteerConfirmationIssueDto): Promise<void> {
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'volunteers.confirmation', targetType: confirmationID ? 'volunteer_confirmation' : 'volunteer', targetID: confirmationID || volunteerID },
            () => this.svc.confirmationIssue(requestID, actor, confirmationID, volunteerID, confirmationID ? null : (b.FromDay ?? null), confirmationID ? null : (b.ToDay ?? null), (b.Training ?? '').trim()),
            (r) => ({ summary: `A confirmation of volunteering #${String(num(pickRow(r['data'], 'confirmation'), 'ConfirmationID'))} issued`,
                details: { clubID: num(pickRow(r['data'], 'confirmation'), 'ClubID'), minutes: num(pickRow(r['data'], 'confirmation'), 'Minutes') } }));
        const c = pickRow(ret['data'], 'confirmation') ?? {};
        this.after(requestID, ret, num(c, 'ClubID'));
        res.json({ confirmation: c });
    }

    @Get('/volunteer-confirmations/:ConfirmationID/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The issued confirmation as a PDF (the board, or the volunteer / a child\'s full guardian), as an attachment.' })
    async confirmationPdf(@RequestID() requestID: string, @Param() p: VolunteerConfirmationIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET volunteer-confirmations/:id/pdf => validationOK' });
        const d = (await this.svc.confirmationGet(requestID, uid(res), p.ConfirmationID))['data'];
        const club = pickRow(d, 'club'); const volunteer = pickRow(d, 'volunteer'); const confirmation = pickRow(d, 'confirmation');
        if (!club || !volunteer || !confirmation) throw new HttpException('118335', HttpStatus.FORBIDDEN);
        sendPdf(res, await renderConfirmationPdf(this.pdfs, { club, volunteer, confirmation }), confirmationFileName(volunteer, confirmation));
    }
}
