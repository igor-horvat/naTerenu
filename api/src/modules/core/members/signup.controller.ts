import { randomUUID } from 'crypto';
import { Response } from 'express';
import {
    Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import {
    ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags, ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { Public, RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { CONSENT_TEXTS_DRAFT, consentLangOf, consentTextsFor } from '../../../common/legal/consentTexts';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { PersonsNotifyService } from '../persons/personsNotify.service';
import { MAIL_SUBJECTS, mailLangOf } from '../user/templates/mailChrome';
import {
    ClubSlugParam, LangQuery, SignupAnswerBackDto, SignupDecideDto, SignupFormDto, SignupRequestDto, SignupRequestIdParam, SignupRequestsQuery,
} from './dto';
import { memberOibScope } from './memberRules';
import { MembersService } from './members.service';
import { attachmentHeader } from './membersRegister';
import { FormQuestion, checkAnswers, optionsOf, parsePurposes, signedOnForm } from './signupRules';
import { giveMeMailTemplateSignupDecided } from './templates/signupMail.template';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
/** The session's device (the token carries it): "from which device" a form or a consent was signed. */
export const deviceOf = (res: Response): string => cellText((res.locals as { decoded?: { deviceID?: unknown } }).decoded?.deviceID).slice(0, 36);
type Upload = { size: number; buffer: Buffer; originalname?: string } | undefined;

/** The club's rules as a file: one PDF. */
export const RULES_PDF_MAX_BYTES = 5 * 1024 * 1024;
/** Per address, per minute: a page's reads (the page, its logo, the form, the rules). */
const READ_PER_MINUTE = 60;

const oneLine = (s: unknown): string => cellText(s).replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
/** A JSON column as a value (mysql2 hands it parsed; a string when it came through a function). */
const jsonOf = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return null; }
};
/** The proc's "not found" as a real 404, so a page that is off looks like a page that never was. */
async function notFoundAs404<T>(code: string, work: () => Promise<T>): Promise<T> {
    try {
        return await work();
    } catch (err) {
        if (err instanceof HttpException && err.message === code) throw new HttpException(code, HttpStatus.NOT_FOUND);
        throw err;
    }
}

/**
 * WHAT ANYBODY MAY READ WITH NO ACCOUNT (PLAN §1.5, §2.4, §2.6, §5.12; task 11): the club's public page <web>/k/<slug>
 * and the club's sign-up form <app>/k/<slug>/upis. "The site's club page and slip page are the only pages without a
 * login, and they carry no list of people": these routes return the club's name, sports, groups and contact, the
 * form's questions and the consent texts -- NEVER a member, a coach or a count of them.
 * A page that is switched off, a club that is not active and a slug nobody has are the same 404 (117561). Throttled
 * per address (117111).
 */
@ApiTags('public')
@Controller('public/clubs')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: READ_PER_MINUTE, ttl: 60_000 } })
export class SignupPublicController {
    private readonly logger = new Logger(SignupPublicController.name);

    constructor(private readonly members: MembersService, private readonly s3: S3Service) { }

    /** The club's public page: only what the club switched on. Off by default. */
    @Get('/:Slug')
    @Public()
    @ApiOkResponse({ description: '{ club: { ShortName, LegalName, City, Slug, HasLogo, FormOpen, ShowSports, ShowGroups, ShowContact, ContactEmail, ContactPhone, Website, Address, PostalCode }, sports: [{ Sport }], groups: [{ Name, Sport, BornFrom, BornTo }] }. No person, ever.' })
    @ApiNotFoundResponse({ description: 'No such page: the page is off, the club is not active, or no club has that address (117561).' })
    @ApiTooManyRequestsResponse({ description: 'Too many requests (117111).' })
    async page(@RequestID() requestID: string, @Param() param: ClubSlugParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET public/clubs/:slug => validationOK' });
        const d = (await notFoundAs404('117561', () => this.members.clubPublicPage(requestID, param.Slug)))['data'];
        res.setHeader('Cache-Control', 'no-store');
        res.json({ club: pickRow(d, 'club'), sports: pickSet(d, 'sports'), groups: pickSet(d, 'groups') });
    }

    /** The logo of a club whose public page shows it. */
    @Get('/:Slug/logo')
    @Public()
    @ApiOkResponse({ description: 'The image.' })
    @ApiNotFoundResponse({ description: 'No such page, or it shows no logo (117561).' })
    async logo(@RequestID() requestID: string, @Param() param: ClubSlugParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET public/clubs/:slug/logo => validationOK' });
        const d = (await notFoundAs404('117561', () => this.members.signupPublicFile(requestID, param.Slug, 'logo')))['data'];
        const key = cellText(pickRow(d, 'file')?.['S3Key']);
        const stream = key ? await this.s3.getStream(key, requestID) : null;
        if (!stream) throw new HttpException('117561', HttpStatus.NOT_FOUND);
        const ext = key.split('.').pop() ?? '';
        res.setHeader('Content-Type', ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        stream.pipe(res);
    }

    /**
     * THE SIGN-UP FORM, READABLE SIGNED OUT (PLAN §2.4): the club's intro, the groups that take new members (with their
     * age limits: the app filters by the date of birth), the club's questions, and THE CONSENT TEXTS with their
     * versions -- the notice, the club's rules, and the optional purposes this club asks. Sending needs an account.
     */
    @Get('/:Slug/signup-form')
    @Public()
    @ApiOkResponse({ description: '{ club: { ShortName, LegalName, City, Slug }, form: { IntroText, RulesText, HasRulesFile, RulesFileName, RulesVersion }, questions: [{ QuestionID, Kind: text | choice | yesno, Label, Options: [], Required }], groups: [{ GroupID, Name, Sport, BornFrom, BornTo }], consents: [{ Purpose, Version, Title, Body: [], Required }], Draft: 1 while the texts are drafts }' })
    @ApiNotAcceptableResponse({ description: 'The club takes no sign-ups through the form now (117562).' })
    async form(@RequestID() requestID: string, @Param() param: ClubSlugParam, @Query() query: LangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET public/clubs/:slug/signup-form => validationOK' });
        const d = (await this.members.signupFormPublic(requestID, param.Slug))['data'];
        const club = pickRow(d, 'club') ?? {};
        const form = pickRow(d, 'form') ?? {};
        res.setHeader('Cache-Control', 'no-store');
        res.json({
            club: { ShortName: club['ShortName'], LegalName: club['LegalName'], City: club['City'], Slug: club['Slug'] },
            form: {
                IntroText: form['IntroText'], RulesText: form['RulesText'], HasRulesFile: form['HasRulesFile'], RulesFileName: form['RulesFileName'],
                RulesVersion: form['RulesVersion'],
            },
            questions: pickSet(d, 'questions').map((q) => ({ ...q, Options: optionsOf({ Options: q['Options'] }) })),
            groups: pickSet(d, 'groups'),
            consents: consentTextsFor(parsePurposes(form['ConsentPurposes']), consentLangOf(query.Lang), cellText(club['ShortName']), cellText(form['RulesVersion'])),
            Draft: CONSENT_TEXTS_DRAFT ? 1 : 0,
        });
    }

    /** The club's rules as a PDF, while the form is open. */
    @Get('/:Slug/rules')
    @Public()
    @ApiOkResponse({ description: 'The PDF.' })
    @ApiNotAcceptableResponse({ description: 'The form is not open (117562), no file (117579).' })
    async rules(@RequestID() requestID: string, @Param() param: ClubSlugParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET public/clubs/:slug/rules => validationOK' });
        const file = pickRow((await this.members.signupPublicFile(requestID, param.Slug, 'rules'))['data'], 'file') ?? {};
        await sendPdf(this.s3, requestID, res, cellText(file['S3Key']), cellText(file['FileName']));
    }
}

/** A stored PDF to the client, shown in the browser (inline) under its own name. */
export async function sendPdf(s3: S3Service, requestID: string, res: Response, key: string, fileName: string): Promise<void> {
    const stream = key ? await s3.getStream(key, requestID) : null;
    if (!stream) throw new HttpException('117579', HttpStatus.NOT_ACCEPTABLE);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', attachmentHeader(fileName || 'pravila.pdf').replace(/^attachment/, 'inline'));
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
}

/**
 * THE SIGN-UP FORM AND ITS REQUESTS (PLAN §3.3; task 11): the club's form in the console ("Upisi -> Obrazac"), a
 * parent's request through <app>/k/<slug>/upis, and the secretary's answer -- approve into a group, ask a question
 * back, refuse with a reason.
 *
 * NO AUTHORISATION IN HERE: every proc takes the caller's UserID from the token and decides -- ClubAccessGet for the
 * club's people (the president and the secretary), PersonAccessCheck for "a child I am already a guardian of" (A HELPER
 * CANNOT SIGN A CHILD UP: 117302), and a request belongs to whoever sent it.
 *
 * AN OIB typed on the form is checked by the DTO and ENCRYPTED HERE for the form's club before any proc sees it.
 * THE CONSENT VERSIONS ARE STAMPED HERE (common/legal/consentTexts.ts): a client sends yes or no, never a version.
 * NOTHING OF A REQUEST'S BODY IS LOGGED.
 */
@ApiTags('signup')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002), not your child (117301), only a guardian may sign a child up (117302).' })
@Controller()
export class SignupController {
    private readonly logger = new Logger(SignupController.name);

    constructor(
        private readonly members: MembersService,
        private readonly notify: ClubsNotifyService,
        private readonly personsNotify: PersonsNotifyService,
        private readonly crypto: FieldCryptoService,
        private readonly s3: S3Service,
        private readonly mail: MailService,
        private readonly audit: AuditService,
        private readonly config: ConfigService,
    ) { }

    private links(): { app: string; web: string } {
        const l = this.config.get<IEnvConfigFixLinks>('fixLinks')!;
        return { app: l.claimLink.replace(/p\/$/, ''), web: l.inviteLink.replace(/invite\/$/, '') };
    }

    // ================================================================================================================
    // THE SENDER'S SIDE (the app and its web build)
    // ================================================================================================================

    /**
     * THE FORM IS SENT. The answers are held to the form as it is now (a required question, a choice's options), the
     * notice and the rules must be accepted, and every optional purpose the form asks is recorded as yes or no with
     * the version of the text the API published.
     */
    @Post('/signup/:Slug/requests')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, ClubID, Status: open }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42103-42107, 42073), a required question (42106), the form is not open (117562), your e-mail is not verified (117104), say mama, tata or skrbnik (117547), the child\'s data (117564), not of full age (117565), already a member (117566), a request already waits (117567), the group (117568, 117569), the notice and the rules (117570), too many (117571), no encryption key (117516).' })
    async create(@RequestID() requestID: string, @Param() param: ClubSlugParam, @Body() body: SignupRequestDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST signup/:slug/requests => validationOK' });
        const userID = uid(res);
        const d = (await this.members.signupFormPublic(requestID, param.Slug))['data'];
        const clubID = Number(pickRow(d, 'club')?.['ClubID'] ?? 0);
        const form = pickRow(d, 'form') ?? {};
        const checked = checkAnswers(pickSet(d, 'questions') as unknown as FormQuestion[], body.Answers ?? []);
        if (!checked.ok) throw new HttpException(checked.reason === 'required' ? '42106' : '42105', HttpStatus.NOT_ACCEPTABLE);
        const consents = signedOnForm(parsePurposes(form['ConsentPurposes']), body.Consents, cellText(form['RulesVersion']));
        if (!consents) throw new HttpException('117570', HttpStatus.NOT_ACCEPTABLE);
        let oibEnc: string | null = null;
        let oibHash: string | null = null;
        if (body.Oib) {
            if (!this.crypto.ready()) throw new HttpException('117516', HttpStatus.NOT_ACCEPTABLE);
            const scope = memberOibScope(clubID);
            oibEnc = this.crypto.encrypt(scope, body.Oib);
            oibHash = this.crypto.oibHash(scope, body.Oib);
        }
        const ret = await this.members.signupRequestCreate(requestID, userID, param.Slug, {
            Who: body.Who, PersonID: body.Who === 'child' ? body.PersonID ?? 0 : 0, Relation: body.Relation ?? '', Name: body.Name ?? '', Surname: body.Surname ?? '',
            BirthDate: body.BirthDate ?? null, Sex: body.Sex ?? '', OibEnc: oibEnc, OibHash: oibHash, Address: body.Address ?? '', PostalCode: body.PostalCode ?? '',
            City: body.City ?? '', GroupID: body.GroupID ?? 0, Phone: body.Phone ?? '',
            Contacts: (body.Contacts ?? []).map((c) => ({ Name: c.Name, Relation: c.Relation, Email: c.Email ?? '', Phone: c.Phone ?? '' })),
            Answers: checked.answers, Consents: consents, Note: body.Note ?? '', DeviceID: deviceOf(res), AppName: body.AppName ?? '', Locale: body.Locale ?? '',
        });
        const row = pickRow(ret['data'], 'request') ?? {};
        this.notify.fanOut(requestID, ret);
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'signups');
        res.json({ RequestID: row['RequestID'], ClubID: row['ClubID'], Status: row['Status'] });
    }

    /** My sign-up requests and where each stands: the club's question, the refusal's reason, the member it became. */
    @Get('/signup/requests')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ requests: [{ RequestID, ClubID, ClubName, Slug, Who, Name, Surname, BirthDate, GroupName, Status: open | approved | refused | withdrawn, Question, QuestionAt, Answer, AnswerAt, DecideReason, CreatedAt, DecidedAt, MemberID }] }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET signup/requests => validationOK' });
        res.json({ requests: pickSet((await this.members.signupRequestsMine(requestID, uid(res)))['data'], 'requests') });
    }

    /** I take my open request back. */
    @Post('/signup/requests/:RequestID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, ClubID, Status: withdrawn }' })
    @ApiNotAcceptableResponse({ description: 'No such open request of yours (117572).' })
    async withdraw(@RequestID() requestID: string, @Param() param: SignupRequestIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST signup/requests/:id/withdraw => validationOK' });
        const row = pickRow((await this.members.signupRequestWithdraw(requestID, uid(res), param.RequestID))['data'], 'request') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'signups');
        res.json(row);
    }

    /** I answer the club's question; the request stays open. */
    @Post('/signup/requests/:RequestID/answer')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'No such open request of yours (117572), nothing was asked (117581), no text (42108, 117576).' })
    async answer(@RequestID() requestID: string, @Param() param: SignupRequestIdParam, @Body() body: SignupAnswerBackDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST signup/requests/:id/answer => validationOK' });
        const ret = await this.members.signupRequestAnswer(requestID, uid(res), param.RequestID, body.Answer);
        const row = pickRow(ret['data'], 'request') ?? {};
        this.notify.fanOut(requestID, ret);
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'signups');
        res.json(row);
    }

    // ================================================================================================================
    // THE CLUB'S SIDE (the president and the secretary; the console's "Upisi", "Klub" mode in the app)
    // ================================================================================================================

    /** The form as the board keeps it, with the addresses to hand out. */
    @Get('/clubs/:ClubID/signup-form')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ club: { ClubID, ShortName, Slug, Status, PublicPage, HasLogo }, form: { Open, IntroText, Purposes: [], RulesText, HasRulesFile, RulesFileName, RulesVersion, PageLogo, PageSports, PageGroups, PageContact, Saved }, questions: [...], groups: [{ GroupID, Name, Sport, BornFrom, BornTo, TakesNewMembers }], summary: { OpenRequests }, links: { Form, Page }, allPurposes: [{ Purpose, Title }], Draft }' })
    async formGet(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: LangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/signup-form => validationOK' });
        const d = (await this.members.signupFormGet(requestID, uid(res), param.ClubID))['data'];
        const club = pickRow(d, 'club') ?? {};
        const form = pickRow(d, 'form') ?? {};
        const { app, web } = this.links();
        const slug = cellText(club['Slug']);
        const { ConsentPurposes: stored, ...rest } = form;
        res.json({
            club,
            form: { ...rest, Purposes: parsePurposes(stored) },
            questions: pickSet(d, 'questions').map((q) => ({ ...q, Options: optionsOf({ Options: q['Options'] }) })),
            groups: pickSet(d, 'groups'),
            summary: pickRow(d, 'summary'),
            links: { Form: `${app}k/${slug}/upis`, Page: `${web}k/${slug}` },
            // every text we have, so the board reads what a switch asks before switching it on
            texts: consentTextsFor(parsePurposes('photos_internal,public_web,social_media,live_stream,recording_archive,results_names'),
                consentLangOf(query.Lang), cellText(club['ShortName']), cellText(form['RulesVersion'])),
            Draft: CONSENT_TEXTS_DRAFT ? 1 : 0,
        });
    }

    /** The form is saved: open or not, the intro, the purposes, the rules' text, the questions, the open groups, the public page. */
    @Put('/clubs/:ClubID/signup-form')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, Open, RulesVersion }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42101, 42102), a bad value (117563), a group that is not an active group of the current season (117505), closed (117003), paused (117004).' })
    async formSave(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: SignupFormDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/signup-form => validationOK' });
        const row = pickRow((await this.members.signupFormSave(requestID, uid(res), param.ClubID, body))['data'], 'form') ?? {};
        this.notify.afterClubChange(requestID, param.ClubID, 'signups');
        this.notify.afterClubChange(requestID, param.ClubID, 'checklist');
        res.json(row);
    }

    /** The club's rules as one PDF (a new file is a new version of the rules). */
    @Post('/clubs/:ClubID/signup-form/rules-file')
    @Roles('user')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RULES_PDF_MAX_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, HasRulesFile: 1, RulesFileName, RulesVersion }' })
    @ApiNotAcceptableResponse({ description: 'Not a PDF of at most 5 MB (42110), not stored (117580).' })
    async rulesFileSet(@RequestID() requestID: string, @Param() param: ClubIdParam, @UploadedFile() file: Upload, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/signup-form/rules-file => validationOK' });
        if (!file || file.size === 0 || file.size > RULES_PDF_MAX_BYTES || sniffFileType(file.buffer)?.mime !== 'application/pdf') {
            throw new HttpException('42110', HttpStatus.NOT_ACCEPTABLE);
        }
        if (!this.s3.isEnabled()) throw new HttpException('117580', HttpStatus.NOT_ACCEPTABLE);
        const key = `clubs/${String(param.ClubID)}/rules-${randomUUID()}.pdf`;
        if (!(await this.s3.putPrivate(key, file.buffer, 'application/pdf', requestID))) throw new HttpException('117580', HttpStatus.NOT_ACCEPTABLE);
        // multer hands the name as latin1; a Croatian letter in it would arrive broken.
        const name = Buffer.from(file.originalname ?? 'pravila.pdf', 'latin1').toString('utf8').replace(/[\\/\r\n]/g, ' ').trim().slice(0, 150) || 'pravila.pdf';
        let row: Record<string, unknown>;
        try {
            // The proc decides who may AFTER the file is stored: a refusal takes the file away again.
            row = pickRow((await this.members.signupRulesFileSet(requestID, uid(res), param.ClubID, key, name))['data'], 'rules') ?? {};
        } catch (err) {
            await this.s3.deleteByKey(key, requestID);
            throw err;
        }
        await this.s3.deleteByKey(cellText(row['OldKey']) || null, requestID);
        this.notify.afterClubChange(requestID, param.ClubID, 'signups');
        res.json({ ClubID: param.ClubID, HasRulesFile: 1, RulesFileName: name, RulesVersion: row['RulesVersion'] });
    }

    @Delete('/clubs/:ClubID/signup-form/rules-file')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, HasRulesFile: 0, RulesVersion }' })
    async rulesFileRemove(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE clubs/:id/signup-form/rules-file => validationOK' });
        const row = pickRow((await this.members.signupRulesFileSet(requestID, uid(res), param.ClubID, '', ''))['data'], 'rules') ?? {};
        await this.s3.deleteByKey(cellText(row['OldKey']) || null, requestID);
        this.notify.afterClubChange(requestID, param.ClubID, 'signups');
        res.json({ ClubID: param.ClubID, HasRulesFile: 0, RulesVersion: row['RulesVersion'] });
    }

    /** The rules' PDF for the board (also while the form is closed). */
    @Get('/clubs/:ClubID/signup-form/rules-file')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF.' })
    @ApiNotAcceptableResponse({ description: 'No file (117579).' })
    async rulesFileGet(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/signup-form/rules-file => validationOK' });
        const file = pickRow((await this.members.signupRulesFileGet(requestID, uid(res), param.ClubID))['data'], 'file') ?? {};
        await sendPdf(this.s3, requestID, res, cellText(file['S3Key']), cellText(file['FileName']));
    }

    /** The club's sign-up requests (no OIB in the list). */
    @Get('/clubs/:ClubID/signup-requests')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ requests: [{ RequestID, Who, Name, Surname, BirthDate, GroupID, GroupName, ByName, Status, HasOib, HasQuestion, HasAnswer, CreatedAt, DecidedAt, DecidedByName, DecideReason, MemberID }], summary: { Open } }' })
    async requestsList(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: SignupRequestsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/signup-requests => validationOK' });
        const d = (await this.members.signupRequestsList(requestID, uid(res), param.ClubID, query.Status ?? 'open'))['data'];
        res.json({ requests: pickSet(d, 'requests'), summary: pickRow(d, 'summary') });
    }

    /** One request with everything the form carried; the OIB is opened for the president and the secretary. */
    @Get('/signup-requests/:RequestID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ request: { RequestID, ClubID, Who, Relation, Name, Surname, BirthDate, Sex, Oib, Address, PostalCode, City, GroupID, GroupName, ByName, ByEmail, Phone, Contacts: [], Answers: [], Consents: [], Note, Status, Question, QuestionAt, QuestionByName, Answer, AnswerAt, DecidedByName, DecideReason, DecidedAt, MemberID, CreatedAt, KnownPerson, SameOibMemberID, SameNameMembers }, groups: [{ GroupID, Name, Sport, BornFrom, BornTo, TakesNewMembers }] }' })
    @ApiNotAcceptableResponse({ description: 'No such request of a club of yours (117572).' })
    async requestGet(@RequestID() requestID: string, @Param() param: SignupRequestIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET signup-requests/:id => validationOK' });
        const d = (await this.members.signupRequestGet(requestID, uid(res), param.RequestID))['data'];
        const { OibEnc: enc, ...q } = pickRow(d, 'request') ?? {};
        res.json({
            request: {
                ...q,
                Oib: enc ? this.crypto.decrypt(memberOibScope(Number(q['ClubID'] ?? 0)), enc) : null,
                Contacts: jsonOf(q['Contacts']) ?? [], Answers: jsonOf(q['Answers']) ?? [], Consents: jsonOf(q['Consents']) ?? [],
            },
            groups: pickSet(d, 'groups'),
        });
    }

    /**
     * THE SECRETARY DECIDES: approve into a group (the member record, claimed, the sender as guardian, the consents
     * signed on the form), refuse with a reason, or ask a question back. Audited as signup.decide (the ids and the
     * action; never a name, a reason or a question). The sender gets the alert and a mail.
     */
    @Post('/signup-requests/:RequestID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, ClubID, Action, Status: approved | refused | open, MemberID, MemberNo, PersonID }' })
    @ApiNotAcceptableResponse({ description: 'No such open request (117572), no reason / question (117576), pick a group (117577), that OIB is a member already (117503), that person is a member already (117566), the club is not active (117009), closed (117003), paused (117004), the claim\'s refusals (117303, 117544, 117545).' })
    async decide(@RequestID() requestID: string, @Param() param: SignupRequestIdParam, @Body() body: SignupDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST signup-requests/:id/decide => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'signup.decide', targetType: 'signup_request', targetID: param.RequestID },
            () => this.members.signupRequestDecide(requestID, actor, param.RequestID, body.Action, body.GroupID ?? 0, body.Text ?? ''),
            (r) => {
                const row = pickRow(r['data'], 'result') ?? {};
                return {
                    summary: `Sign-up request #${String(param.RequestID)} of club #${cellText(row['ClubID'])}: ${body.Action}${row['MemberID'] ? ` -> member #${cellText(row['MemberID'])}` : ''}`,
                    details: { clubID: row['ClubID'] ?? null, action: body.Action, memberID: row['MemberID'] ?? null },
                };
            });
        const row = pickRow(ret['data'], 'result') ?? {};
        this.notify.fanOut(requestID, ret);
        const clubID = Number(row['ClubID'] ?? 0);
        this.notify.afterClubChange(requestID, clubID, 'signups');
        if (body.Action === 'approve') {
            this.notify.afterClubChange(requestID, clubID, 'members');
            this.personsNotify.afterOwnChange(requestID, Number(row['ByUserID'] ?? 0), Number(row['PersonID'] ?? 0) || null);
        }
        await this.mailDecision(requestID, ret, body.Action);
        res.json({
            RequestID: row['RequestID'], ClubID: row['ClubID'], Action: row['Action'], Status: row['Status'], MemberID: row['MemberID'] ?? null,
            MemberNo: row['MemberNo'] ?? null, PersonID: row['PersonID'] ?? null,
        });
    }

    /** The sender's mail. Best effort: a mail that did not go never undoes a decision (the alert is in the inbox). */
    private async mailDecision(requestID: string, ret: ReturnData, action: string): Promise<void> {
        const row = pickRow(ret['data'], 'result') ?? {};
        const email = cellText(row['AskerEmail']);
        if (!email) return;
        const lang = mailLangOf(row['LangID']);
        const kind = action === 'approve' ? 'approved' : action === 'refuse' ? 'refused' : 'question';
        const subject = MAIL_SUBJECTS[kind === 'approved' ? 'signupApproved' : kind === 'refused' ? 'signupRefused' : 'signupQuestion'][lang];
        try {
            const html = giveMeMailTemplateSignupDecided(kind, {
                clubName: cellText(row['ClubName']), memberName: cellText(row['MemberName']), groupName: cellText(row['GroupName']), text: cellText(row['Text']),
                appLink: `${this.links().app}klubovi`,
            }, lang);
            await this.mail.sendThatMail(requestID, email, `${subject} ${oneLine(row['ClubName'])}`, htmlMailToTextMail(html), html, undefined,
                kind === 'question' ? 'signup_question' : 'signup_decided');
        } catch (err) {
            this.logger.error({ requestID, message: '|sign-up mail failed (the decision stands)', err });
        }
    }
}
