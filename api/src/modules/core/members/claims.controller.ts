import { Request, Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { isValidOib } from '../../../common/validation/oib';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { INVITE_EXPIRES_DAYS } from '../clubs/inviteToken';
import { PersonsNotifyService } from '../persons/personsNotify.service';
import { MAIL_SUBJECTS } from '../user/templates/mailChrome';
import {
    CLAIM_CODE_DAYS, CLAIM_CODE_SCOPE, WRONG_CODES_PER_ACCOUNT, WRONG_CODES_PER_IP, WrongCodeThrottle, newClaimCode, normaliseClaimCode,
} from './claimRules';
import { LetterMember, letterFileBase, lettersPdf } from './claimLetters';
import {
    ClaimCodeDto, ClaimDto, GuardianEndDto, InvitePreviewQuery, KeepGuardiansDto, MemberContactMineDto, MemberGuardianParam, MemberIdParam,
    MemberIdsDto, MemberInviteDecideDto, MemberInviteIdParam, MemberInviteOneDto, MemberPayerDto, MemberRequestDecideDto, MemberRequestDto,
    MemberRequestIdParam, MemberRequestsQuery,
} from './dto';
import { dayOf, memberOibScope } from './memberRules';
import { MemberInviteWorker } from './memberInvite.worker';
import { MembersService } from './members.service';
import { attachmentHeader } from './membersRegister';
import { giveMeMailTemplateMemberInvite } from './templates/memberMail.template';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * GUARDIANS, INVITATIONS AND CLAIMS (PLAN §3.2, §4.1 steps 4-7; task 10): linking the club's member record to a person,
 * whose claimer becomes the child's guardian -- by the club's mailed invitation or by the personal code of a printed
 * letter -- and what follows from it: the child's second parent, the secretary's route to end a guardian's link,
 * payers, a guardian's contact details and corrections, "leave the club", the rule at 18.
 *
 * NO AUTHORISATION IN HERE: every proc takes the caller's UserID from the token and decides -- ClubAccessGet for the
 * club's people, MEMBERACCESSCHECK FOR A PARENT OR A MEMBER (own / full = guardian / helper). A member that is not the
 * caller's is "not found" (117501, a 403). A member's club comes from the member's row, never from the request.
 *
 * A CLAIM CODE never reaches a proc or a log: it is normalised and hashed here (the keyed hash, scope 'claim-code'),
 * and it is readable in one place only, the letters' PDF. WRONG CODES ARE THROTTLED PER ACCOUNT AND PER ADDRESS
 * (iZgrada's wrongCodeThrottle): only a wrong code counts.
 *
 * NOTHING IS SENT TO PARENTS WHILE THE CLUB IS IN SETUP: a batch only queues; MemberInviteWorker mails the queued rows
 * of ACTIVE clubs.
 */
@ApiTags('claims')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002), no such member for you (117501), only a guardian may (117302), no such guardian link (117305).' })
@Controller()
export class ClaimsController {
    private readonly logger = new Logger(ClaimsController.name);
    private readonly wrongByAccount = new WrongCodeThrottle(WRONG_CODES_PER_ACCOUNT);
    private readonly wrongByIp = new WrongCodeThrottle(WRONG_CODES_PER_IP);

    constructor(
        private readonly members: MembersService,
        private readonly notify: ClubsNotifyService,
        private readonly personsNotify: PersonsNotifyService,
        private readonly crypto: FieldCryptoService,
        private readonly pdf: PdfService,
        private readonly audit: AuditService,
        private readonly config: ConfigService,
        private readonly worker: MemberInviteWorker,
    ) { }

    /** The code as its keyed hash; a throttled or malformed try never reaches the database. */
    private codeHash(req: Request, userID: number, input: string): string {
        const ip = `ip:${req.ip ?? ''}`;
        const account = `u:${String(userID)}`;
        if (this.wrongByAccount.blocked(account) || this.wrongByIp.blocked(ip)) throw new HttpException('117550', HttpStatus.TOO_MANY_REQUESTS);
        if (!this.crypto.ready()) throw new HttpException('117556', HttpStatus.NOT_ACCEPTABLE);
        const code = normaliseClaimCode(input);
        if (code === null) {
            this.countWrong(req, userID);
            throw new HttpException('117548', HttpStatus.NOT_ACCEPTABLE);
        }
        return this.crypto.hash(CLAIM_CODE_SCOPE, code);
    }
    private countWrong(req: Request, userID: number): void {
        this.wrongByAccount.wrong(`u:${String(userID)}`);
        this.wrongByIp.wrong(`ip:${req.ip ?? ''}`);
    }
    /** Runs a code proc; ONLY the "wrong code" answer (117548) counts against the account and the address. */
    private async withCode<T>(req: Request, userID: number, work: () => Promise<T>): Promise<T> {
        try {
            return await work();
        } catch (err) {
            if (err instanceof HttpException && err.message === '117548') this.countWrong(req, userID);
            throw err;
        }
    }

    // ================================================================================================================
    // THE PARENTS' AND THE MEMBERS' SIDE
    // ================================================================================================================

    /** The clubs' invitations waiting for me: "NK Primjer vas je povezao s članom Luka H." */
    @Get('/members/invites/received')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ received: [{ InviteID, ClubName, MemberName (\'Luka H.\'), Relation, IsSelf, ExpiresAt, MatchPersonID (a child of mine it may be, or null) }] }' })
    async invitesReceived(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET members/invites/received => validationOK' });
        res.json({ received: pickSet((await this.members.invitesMine(requestID, uid(res)))['data'], 'received') });
    }

    /** I confirm (and say I am mama, tata or skrbnik; or that it is a child I already have) or decline. */
    @Post('/members/invites/:InviteID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID, Accepted, MemberID, PersonID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'No such invitation for you (117101), your e-mail is not verified (117104), say who you are (117547), the member left (117541), of full age (117544), under 16 / no birth date for an own account (117553), the child does not match (117545), already tied (117542, 117543), the club is not active (117009).' })
    async inviteDecide(@RequestID() requestID: string, @Param() param: MemberInviteIdParam, @Body() body: MemberInviteDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/invites/:id/decide => validationOK' });
        const ret = await this.members.inviteDecide(requestID, uid(res), param.InviteID, body.Accept, body.Relation ?? '', body.PersonID ?? 0);
        const row = pickRow(ret['data'], 'result') ?? {};
        this.notify.fanOut(requestID, ret);
        this.personsNotify.afterOwnChange(requestID, uid(res), null);
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }

    /** The claim screen's first step: whose code is this? The record's name and birth date, to check. Writes nothing. */
    @Post('/members/claim/check')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ claim: { ClubName, Name, Surname, BirthDate, CanSelf, CanGuardian, Claimed, Mine }, matches: [{ PersonID, Name, Surname, BirthDate }] }' })
    @ApiNotAcceptableResponse({ description: 'A wrong, used or expired code (117548), your e-mail is not verified (117104), the member left (117541), the club is not active yet (117009).' })
    @ApiTooManyRequestsResponse({ description: 'Too many wrong codes from this account or address (117550).' })
    async claimCheck(@RequestID() requestID: string, @Body() body: ClaimCodeDto, @Req() req: Request, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/claim/check => validationOK' });
        const userID = uid(res);
        const hash = this.codeHash(req, userID, body.Code);
        const d = (await this.withCode(req, userID, () => this.members.claimCheck(requestID, userID, hash)))['data'];
        res.json({ claim: pickRow(d, 'claim'), matches: pickSet(d, 'matches') });
    }

    /** The claim by code: "my child" (mama, tata, skrbnik) or "this is me" (from 16). The code is dead after it. */
    @Post('/members/claim')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MemberID, PersonID, ClubID, ClubName }' })
    @ApiNotAcceptableResponse({ description: 'A wrong, used or expired code (117548), and the claim\'s refusals: 117541, 117544, 117545, 117547, 117553, 117542, 117543, 117303, 117009.' })
    @ApiTooManyRequestsResponse({ description: 'Too many wrong codes from this account or address (117550).' })
    async claim(@RequestID() requestID: string, @Body() body: ClaimDto, @Req() req: Request, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/claim => validationOK' });
        const userID = uid(res);
        const hash = this.codeHash(req, userID, body.Code);
        const ret = await this.withCode(req, userID, () => this.members.claimByCode(requestID, userID, hash, body.As, body.Relation ?? '', body.PersonID ?? 0));
        const row = pickRow(ret['data'], 'result') ?? {};
        this.notify.fanOut(requestID, ret);
        this.personsNotify.afterOwnChange(requestID, userID, Number(row['PersonID'] ?? 0) || null);
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }

    /** Payers: every guardian (GuardianID 0), or the one adult a guardian names -- who may be a helper. */
    @Put('/members/mine/:MemberID/payer')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MemberID, PayerGuardianID }' })
    @ApiNotAcceptableResponse({ description: 'Not an adult tied to this member (117555).' })
    async payerSet(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: MemberPayerDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT members/mine/:id/payer => validationOK' });
        const ret = await this.members.payerSet(requestID, uid(res), param.MemberID, body.GuardianID);
        this.personsNotify.afterOwnChange(requestID, uid(res), null);
        res.json(pickRow(ret['data'], 'payer'));
    }

    /** A guardian's contact details change at once: my own contact row of the member, and the member's address. */
    @Put('/members/mine/:MemberID/contact')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MemberID, ClubID, ContactID }' })
    async contactSet(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: MemberContactMineDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT members/mine/:id/contact => validationOK' });
        const row = pickRow((await this.members.contactMineSet(requestID, uid(res), param.MemberID, body))['data'], 'contact') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }

    /**
     * A guardian asks the secretary: a correction of statutory fields (the record changes only when the secretary
     * accepts), or to leave the club (the end date is the club's to set). An OIB is checked and ENCRYPTED here, for the
     * member's club, before it is stored with the request.
     */
    @Post('/members/mine/:MemberID/requests')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ requests: [{ RequestID, MemberID, ClubID, Kind, Field }] }' })
    @ApiNotAcceptableResponse({ description: 'A bad field or value (117552, 42098), not a valid OIB (42075), the member left (117541), no encryption key (117516).' })
    async requestCreate(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: MemberRequestDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/mine/:id/requests => validationOK' });
        const userID = uid(res);
        const out: Array<Record<string, unknown>> = [];
        if (body.Kind === 'leave') {
            const ret = await this.members.requestCreate(requestID, userID, param.MemberID, 'leave', '', null, null, body.Note ?? '');
            this.notify.fanOut(requestID, ret);
            out.push(pickRow(ret['data'], 'request') ?? {});
        } else {
            const list = body.Corrections ?? [];
            if (list.length === 0 || new Set(list.map((c) => c.Field)).size !== list.length) throw new HttpException('42098', HttpStatus.NOT_ACCEPTABLE);
            // The OIB is encrypted for the member's club, which only the row knows: my own view of the record names it
            // (MemberAccessCheck decides there, and again in MemberRequestCreate).
            let clubID = 0;
            if (list.some((c) => c.Field === 'Oib')) {
                clubID = Number(pickRow((await this.members.mineGet(requestID, userID, param.MemberID))['data'], 'member')?.['ClubID'] ?? 0);
                if (!this.crypto.ready()) throw new HttpException('117516', HttpStatus.NOT_ACCEPTABLE);
            }
            for (const c of list) {
                let value: string = c.Value;
                let hash: string | null = null;
                if (c.Field === 'Oib') {
                    const digits = c.Value.replace(/[\s.\-/]/g, '');
                    if (!isValidOib(digits)) throw new HttpException('42075', HttpStatus.NOT_ACCEPTABLE);
                    const scope = memberOibScope(clubID);
                    value = this.crypto.encrypt(scope, digits);
                    hash = this.crypto.oibHash(scope, digits);
                }
                const ret = await this.members.requestCreate(requestID, userID, param.MemberID, 'correction', c.Field, value, hash, body.Note ?? '');
                this.notify.fanOut(requestID, ret);
                out.push(pickRow(ret['data'], 'request') ?? {});
            }
        }
        this.notify.afterClubChange(requestID, Number(out[0]?.['ClubID'] ?? 0), 'members');
        res.json({ requests: out });
    }

    /** The rule at 18, the member's own say: my guardians stay after I turn 18 (or not: of full age, their links end now). */
    @Put('/persons/me/keep-guardians')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PersonID, KeepGuardians, Ended }' })
    async keepGuardians(@RequestID() requestID: string, @Body() body: KeepGuardiansDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT persons/me/keep-guardians => validationOK' });
        const ret = await this.members.keepGuardiansSet(requestID, uid(res), body.Keep);
        this.notify.fanOut(requestID, ret);
        this.personsNotify.afterOwnChange(requestID, uid(res), null);
        res.json(pickRow(ret['data'], 'result'));
    }

    // ================================================================================================================
    // THE CLUB'S SIDE (the president and the secretary; the console's "Članovi -> Pozivnice")
    // ================================================================================================================

    /**
     * THE BATCH: an invitation is queued to the guardian's e-mail on the record (or the member's own, for an adult) of
     * every member picked. In setup the batch is PREPARED and not sent (`Prepared: 1`); in an active club the worker
     * mails it. Audited as members.invite-batch (the counts, never an address).
     */
    @Post('/clubs/:ClubID/members/invites')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ results: [{ MemberID, MemberNo, Name, Surname, Email, InviteID, Skip }], summary: { Queued, Skipped, Prepared } }. Skip: \'\' | noEmail | left | noBirthDate | under16 | adult | claimed | tied.' })
    @ApiNotAcceptableResponse({ description: 'No members or too many (42092, 117554), closed (117003), paused (117004).' })
    async inviteBatch(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: MemberIdsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/members/invites => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'members.invite-batch', targetType: 'club', targetID: param.ClubID },
            async () => {
                const d = (await this.members.inviteBatch(requestID, actor, param.ClubID, body.MemberIDs))['data'];
                return { results: pickSet(d, 'results'), summary: pickRow(d, 'summary') ?? {} };
            },
            (r) => ({
                summary: `Invitations to claim in club #${String(param.ClubID)}: ${String(r.summary['Queued'] ?? 0)} queued, ${String(r.summary['Skipped'] ?? 0)} members skipped${Number(r.summary['Prepared'] ?? 0) === 1 ? ' (prepared: the club is not active)' : ''}`,
                details: { members: body.MemberIDs.length, queued: r.summary['Queued'] ?? 0, skipped: r.summary['Skipped'] ?? 0, prepared: r.summary['Prepared'] ?? 0 },
            }));
        this.notify.afterClubChange(requestID, param.ClubID, 'members');
        this.worker.kick();
        res.json(out);
    }

    @Get('/clubs/:ClubID/members/invites')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ invites: [{ InviteID, MemberID, MemberNo, MemberName, MemberSurname, Email, Name, Relation, Status: queued | pending | accepted | declined | revoked | failed | expired, CreatedAt, SentAt, ExpiresAt, AcceptedAt, InvitedByName }], summary: { Queued, Pending, Accepted, Prepared } }' })
    async invitesList(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/members/invites => validationOK' });
        const d = (await this.members.invitesList(requestID, uid(res), param.ClubID))['data'];
        res.json({ invites: pickSet(d, 'invites'), summary: pickRow(d, 'summary') });
    }

    /**
     * "A check before parents hear of it" (PLAN §3.1 step 10): the invitation mail as a parent will get it (with a
     * sample link that opens nothing), and how many members can be reached by e-mail. NOTHING IS SENT. `Seen=1` turns
     * the onboarding checklist's "preview" line green.
     */
    @Get('/clubs/:ClubID/members/invites/preview')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ preview: { ClubID, ClubName, Status, SampleMember, Members, WithEmail, NoEmail, Queued, PreviewSeenAt }, mail: { Subject, Html }, letter: { Code, Link } }' })
    async invitePreview(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: InvitePreviewQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/members/invites/preview => validationOK' });
        const p = pickRow((await this.members.invitePreview(requestID, uid(res), param.ClubID, query.Seen === 1 ? 1 : 0))['data'], 'preview') ?? {};
        const links = this.config.get<IEnvConfigFixLinks>('fixLinks')!;
        const clubName = cellText(p['ClubName']);
        const html = giveMeMailTemplateMemberInvite(
            { clubName, memberName: cellText(p['SampleMember']), name: '', self: false, hasAccount: false },
            `${links.inviteLink}primjer-poveznice`, INVITE_EXPIRES_DAYS, 'hr');
        if (query.Seen === 1) this.notify.afterClubChange(requestID, param.ClubID, 'checklist');
        res.json({
            preview: p,
            mail: { Subject: `${MAIL_SUBJECTS['memberInvite']['hr']} ${clubName}`, Html: html },
            letter: { Code: 'ABCDE-FGHJK', Link: `${links.claimLink}ABCDE-FGHJK` },
        });
    }

    /** Take a queued or pending invitation back. */
    @Delete('/members/invites/:InviteID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID, ClubID, MemberID }' })
    @ApiNotAcceptableResponse({ description: 'No such open invitation of a club of yours (117101).' })
    async inviteRevoke(@RequestID() requestID: string, @Param() param: MemberInviteIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE members/invites/:id => validationOK' });
        const row = pickRow((await this.members.inviteRevoke(requestID, uid(res), param.InviteID))['data'], 'revoked') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }

    /**
     * One invitation from a member's page: THE SECOND PARENT (a full link to the same person), an address the record
     * did not have, or -- Relation 'self' -- the member's own e-mail (an adult member; A CHILD'S OWN ACCOUNT FROM 16).
     */
    @Post('/members/:MemberID/invites')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID, MemberID, ClubID, Prepared }' })
    @ApiNotAcceptableResponse({ description: 'A bad address or relation (42095, 117104, 117311), the member left (117541), under 16 or no birth date for an own account (117553), of full age (117544), has an account (117543), already tied (117546).' })
    async inviteOne(@RequestID() requestID: string, @Param() param: MemberIdParam, @Body() body: MemberInviteOneDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/:id/invites => validationOK' });
        const row = pickRow((await this.members.inviteOne(requestID, uid(res), param.MemberID, body.Email, body.Name ?? '', body.Relation))['data'], 'result') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        this.worker.kick();
        res.json(row);
    }

    /**
     * THE PRINTABLE LETTERS WITH A CLAIM CODE, as one PDF (a page per member): every member picked gets a NEW personal
     * code (its old one dies), stored only as a keyed hash with an expiry; the code and its QR (<app>/p/<code>) exist
     * in this PDF and nowhere else. Audited as members.claim-letters (the count, never a code or a name).
     */
    @Post('/clubs/:ClubID/members/claim-letters')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The PDF (application/pdf), as an attachment; X-Letters = how many.' })
    @ApiNotAcceptableResponse({ description: 'No members or too many (42092, 117554), none of them is a current member of this club (117554), no encryption key (117556), closed (117003), paused (117004).' })
    async claimLetters(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: MemberIdsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/members/claim-letters => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'members.claim-letters', targetType: 'club', targetID: param.ClubID },
            async () => {
                if (!this.crypto.ready()) throw new HttpException('117556', HttpStatus.NOT_ACCEPTABLE);
                const codes = new Map<number, string>();
                for (const id of new Set(body.MemberIDs)) codes.set(id, newClaimCode());
                const d = (await this.members.claimCodesSet(requestID, actor, param.ClubID,
                    [...codes].map(([MemberID, code]) => ({ MemberID, Hash: this.crypto.hash(CLAIM_CODE_SCOPE, code) })), CLAIM_CODE_DAYS))['data'];
                const club = pickRow(d, 'club') ?? {};
                const letters: LetterMember[] = pickSet(d, 'letters').map((m) => ({
                    Name: cellText(m['Name']), Surname: cellText(m['Surname']), MemberNo: Number(m['MemberNo'] ?? 0), Groups: cellText(m['Groups']),
                    ContactName: cellText(m['ContactName']), ExpiresAt: dayOf(m['ExpiresAt']), Code: codes.get(Number(m['MemberID'])) ?? '',
                })).filter((m) => m.Code !== '');
                if (letters.length === 0) throw new HttpException('117554', HttpStatus.NOT_ACCEPTABLE);
                const today = dayOf(new Date()) ?? '';
                const file = await lettersPdf(this.pdf, {
                    ShortName: cellText(club['ShortName']), LegalName: cellText(club['LegalName']), Address: cellText(club['Address']),
                    PostalCode: cellText(club['PostalCode']), City: cellText(club['City']),
                }, letters, this.config.get<IEnvConfigFixLinks>('fixLinks')!.claimLink, today);
                return { file, count: letters.length, base: letterFileBase(cellText(club['ShortName']), today) };
            },
            (r) => ({ summary: `Claim-code letters of club #${String(param.ClubID)}: ${String(r.count)} letters (new codes)`, details: { letters: r.count } }));
        this.notify.afterClubChange(requestID, param.ClubID, 'members');
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', attachmentHeader(pdfFileName(out.base)));
        res.setHeader('X-Letters', String(out.count));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Letters');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(out.file);
    }

    /**
     * THE SECRETARY'S ROUTE TO END A GUARDIAN'S LINK, on a written request, WITH A REASON: audited as
     * member.guardian-end (the ids and the reason; a refusal too). The adult is told; the member record stays.
     */
    @Post('/members/:MemberID/guardians/:GuardianID/end')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GuardianID, MemberID, ClubID, PersonID }' })
    @ApiNotAcceptableResponse({ description: 'No reason (117549, 42096), closed (117003), paused (117004).' })
    async guardianEnd(@RequestID() requestID: string, @Param() param: MemberGuardianParam, @Body() body: GuardianEndDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/:id/guardians/:gid/end => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'member.guardian-end', targetType: 'member', targetID: param.MemberID },
            () => this.members.guardianEnd(requestID, actor, param.MemberID, param.GuardianID, body.Reason),
            () => ({
                summary: `Guardian link #${String(param.GuardianID)} of member #${String(param.MemberID)} ended by the club on a written request`,
                details: { guardianID: param.GuardianID, reason: body.Reason },
            }));
        const row = await this.personsNotify.afterRemove(requestID, ret, actor);
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json({ GuardianID: row['GuardianID'], MemberID: row['MemberID'], ClubID: row['ClubID'], PersonID: row['PersonID'] });
    }

    /** The guardians' requests: corrections of statutory fields and "leave the club". An OIB is opened for these two roles. */
    @Get('/clubs/:ClubID/members/requests')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ requests: [{ RequestID, MemberID, MemberNo, MemberName, MemberSurname, Kind: correction | leave, Field, OldValue, NewValue, Note, Status, ByName, CreatedAt, DecidedByName, DecideReason, DecidedAt }], summary: { Open } }' })
    async requestsList(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: MemberRequestsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/members/requests => validationOK' });
        const d = (await this.members.requestsList(requestID, uid(res), param.ClubID, query.Status ?? 'open'))['data'];
        const scope = memberOibScope(param.ClubID);
        const open = (v: unknown): string | null => (v ? this.crypto.decrypt(scope, v) : null);
        res.json({
            requests: pickSet(d, 'requests').map((q) => (q['Field'] === 'Oib' ? { ...q, OldValue: open(q['OldValue']), NewValue: open(q['NewValue']) } : q)),
            summary: pickRow(d, 'summary'),
        });
    }

    /**
     * The secretary accepts or refuses. An accepted correction changes the field AND IS IN THE CHANGE LOG
     * (MemberChanges); an accepted "leave" marks the member as left on the club's date. Audited as member.request-decide.
     */
    @Post('/members/requests/:RequestID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, MemberID, ClubID, Kind, Field, Status: accepted | refused }' })
    @ApiNotAcceptableResponse({ description: 'No such open request (117551), a bad date (117502, 42074), that OIB is another member\'s (117503), closed (117003), paused (117004).' })
    async requestDecide(@RequestID() requestID: string, @Param() param: MemberRequestIdParam, @Body() body: MemberRequestDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST members/requests/:id/decide => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'member.request-decide', targetType: 'member_request', targetID: param.RequestID },
            () => this.members.requestDecide(requestID, actor, param.RequestID, body.Accept, body.Reason ?? '', body.LeftDate ?? null),
            (r) => {
                const row = pickRow(r['data'], 'result') ?? {};
                // The field's name, never its value.
                return {
                    summary: `Request #${String(param.RequestID)} of member #${String(row['MemberID'] ?? '')} (${cellText(row['Kind'])}${row['Field'] ? ` ${cellText(row['Field'])}` : ''}) ${cellText(row['Status'])}`,
                    details: { memberID: row['MemberID'] ?? null, kind: row['Kind'] ?? null, field: row['Field'] ?? null, status: row['Status'] ?? null },
                };
            });
        const row = pickRow(ret['data'], 'result') ?? {};
        this.notify.fanOut(requestID, ret);
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }
}
