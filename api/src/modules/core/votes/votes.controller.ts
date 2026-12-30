import { createHash, randomUUID } from 'crypto';
import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { CONSENT_TEXTS_DRAFT, CONSENT_VERSIONS, consentLangOf, consentText } from '../../../common/legal/consentTexts';
import { PdfService } from '../../../common/pdf/pdf.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { fileNameFor } from '../clubAnnouncements/announcementRules';
import { FILE_MIMES, MAX_FILE_BYTES } from '../glas/decisionRules';
import { attachmentHeader } from '../members/membersRegister';
import { deviceOf } from '../members/signup.controller';
import { sendPdf } from '../slips/slipViews';
import {
    BodyMembersDto, BodyParam, ObjectionAddDto, ObjectionDecideDto, ObjectionIdParam, RollCorrectDto, StatuteDraftDto, StatuteIdParam,
    StatuteReturnDto, VoteCancelDto, VoteCastDto, VoteChainQuery, VoteClubParam, VoteConsentDto, VoteConsentParam, VoteCreateDto,
    VoteFileParam, VoteIdParam, VoteLangQuery, VoteMemberParam, VotePreviewDto,
} from './dto';
import { auditSetsOf, chainReport, verifyChain } from './voteChain';
import { decisionText, proposalLines, resultHead, voteResult } from './voteCount';
import { renderRollPdf, rollPdfName } from './voteRollPdf';
import {
    type BodyRules, DEFAULT_BODIES, DEFAULT_DECISION_TYPES, type FeeRule, type Lang, type ProposalInput, type ProposalKind, type StatuteInput,
    type TieRule, type TypeRules, VOTE_FILES_MAX, type WaitQuorum, proposalsRefusal, statuteRefusal, voteNotice,
} from './voteRules';
import { VotesService } from './votes.service';
import { VotesNotifyService } from './votesNotify.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
const num = (r: Row | null | undefined, k: string): number => Number(r?.[k] ?? 0);
const langOf = (v: unknown): Lang => (v === 'en' ? 'en' : 'hr');
const bit = (v: unknown): 0 | 1 => (Number(v) === 1 ? 1 : 0);
const cats = (v: unknown): string[] => cellText(v).split(',').map((s) => s.trim()).filter(Boolean);
/** The part of multer's file object used here. */
interface UploadedFileShape { originalname?: string; size: number; buffer: Buffer }
/** 'YYYY-MM-DD HH:MM:SS' (UTC) for a DATETIME parameter. */
const utcOf = (iso: string): string | null => {
    const at = new Date(iso);
    return Number.isNaN(at.getTime()) ? null : at.toISOString().slice(0, 19).replace('T', ' ');
};
/** A JSON array of option ids as the proc gives it ("[3, 5]"), or null. */
const picksOf = (v: unknown): number[] | null => {
    const t = cellText(v);
    if (!t) return null;
    try { const a = JSON.parse(t) as unknown; return Array.isArray(a) ? a.map(Number) : null; } catch { return null; }
};
/** "12. 4. 2027. u 18:00" in Zagreb. */
const zagrebWhen = (iso: string): string => {
    const at = new Date(iso);
    if (Number.isNaN(at.getTime())) return '';
    const parts = new Intl.DateTimeFormat('hr-HR', { timeZone: 'Europe/Zagreb', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
        .formatToParts(at).reduce<Record<string, string>>((m, x) => ({ ...m, [x.type]: x.value }), {});
    return `${parts['day']}. ${parts['month']}. ${parts['year']}. u ${parts['hour']}:${parts['minute']}`;
};


/**
 * Task 81: THE BALLOT'S PART OF A VOTE'S ANSWER (VoteBallotSets): its phase, end, notice period, content fingerprint; the proposals
 * with their options; the files; and ONLY ONCE COUNTED the turnout, the result (voteCount.ts: the statute's rule and both ways of
 * counting) and the receipts. The board also gets, after the end, who voted (and a public vote's named ballots); a member their
 * family's casts (receipt, chain hash) and, for a public vote, their own ballots.
 */
function ballotView(d: unknown, vote: Row, board: boolean, lang: Lang): Row {
    const proposals = pickSet(d, 'proposals');
    const options = pickSet(d, 'options');
    const r = pickRow(d, 'result');
    const res = r ? voteResult({
        vote: { Majority: cellText(vote['Majority']), Quorum: cellText(vote['Quorum']), Binding: vote['Binding'], Secret: vote['Secret'] },
        payload: cellText(r['Payload']), proposals, options,
    }) : null;
    const withPicks = (x: Row): Row => ({ ...x, Picks: picksOf(x['Picks']) });
    return {
        ballot: pickRow(d, 'ballot'),
        proposals: proposals.map((p) => ({ ...p, Options: options.filter((o) => num(o, 'ProposalID') === num(p, 'ProposalID')) })),
        files: pickSet(d, 'files'),
        result: res ? { ...res, Head: resultHead(res, lang), Lines: res.Proposals.map((x) => proposalLines(x, res, lang)) } : null,
        receipts: pickSet(d, 'receipts').map((x) => cellText(x['Receipt'])),
        ...(board
            ? { voters: pickSet(d, 'voters'), named: pickSet(d, 'named').map(withPicks) }
            : { casts: pickSet(d, 'casts'), myBallots: pickSet(d, 'myBallots').map(withPicks) }),
    };
}

/** A statute version's row with its bodies and kinds, as the screens read it. */
function statuteOut(row: Row | null, bodies: Row[], types: Row[]): Row | null {
    if (!row) return null;
    return { ...row, VoterCategories: cats(row['VoterCategories']), Bodies: bodies, Types: types };
}

/** The notice first: every answer about a vote carries the sentence its screen starts with. */
const withNotice = (vote: Row, lang: Lang): Row => ({
    ...vote, Notice: voteNotice({ Binding: vote['Binding'], Body: cellText(vote['Body']), EVoteArticle: vote['EVoteArticle'], Mode: cellText(vote['Mode']) }, lang),
});

/**
 * VOTES 1: THE CLUB'S RULES FROM ITS STATUTE, THE KINDS OF DECISION AND THE VOTER ROLL (task 80; PLAN §4.25).
 *
 *   THE BOARD (the console's Glas kluba › Statut / Glasanja):
 *   - GET /clubs/:id/statute: the confirmed rules, the draft waiting for a second board member, the versions, today's board and
 *     supervisory board, and the app's DEFAULTS -- proposals with their source, not law.
 *   - PUT /clubs/:id/statute/draft: THE PRESIDENT types the rules, each with its article (statuteRefusal: 42255 / 42256, then the
 *     proc); POST /statutes/:id/confirm | return: ANOTHER BOARD MEMBER confirms it or sends it back with a note.
 *   - PUT /clubs/:id/bodies/:Body: who sits on the board / the supervisory board (the president or the secretary).
 *   - GET /clubs/:id/votes, POST /clubs/:id/votes/preview, POST /clubs/:id/votes: the votes; the call's preview (the rules and the
 *     roll as they would freeze); THE CALL: the number of the year, the rules copied, THE ROLL FROZEN, the alerts. Without a statute
 *     clause for electronic voting of that body THE VOTE IS ONLY A CONSULTATION, and every answer's `Notice` says so first.
 *   - GET /votes/:id (+ /roll/pdf): one vote, its roll, the log, the objections; POST /votes/:id/roll/:MemberID: a correction with a
 *     reason; POST /votes/objections/:id/decide; POST /votes/:id/cancel.
 *   THE MEMBER AND THE PARENT (the app's Moje › Glasanja):
 *   - GET /votes/mine, GET /votes/:id/mine: "Imaš pravo glasa" or why not, for me and my children (never a helper); the minors a
 *     parent may give the written consent for (the text and its version from consentTexts.ts).
 *   - POST /votes/:id/objections, POST /votes/objections/:id/withdraw: an objection before the vote opens.
 *   - PUT /votes/consent/:MemberID: a parent's written consent to a minor's vote (14-17), through MemberConsentSet (THE writer of
 *     MemberConsents: a new row, never an edit).
 *
 * VOTES 2: BINDING VOTES (task 81; PLAN §4.26):
 *   - the call carries the proposals (yes / no, one of several, an election of N) and the end; the notice period is the statute's;
 *     POST /votes/:id/files adds a file BEFORE the opening. At the start the texts, the files' fingerprints and the roll are LOCKED
 *     (the chain's `opened` event, Votes.ContentHash): a mistake is cancelled and called again.
 *   - POST /votes/:id/ballot: THE BALLOT, once per member on the roll (for themself, or a parent for a child), with a receipt. A
 *     public vote keeps who chose what; a SECRET one keeps who voted apart from what was chosen (VoteSecretBallots: a random key, no
 *     member, no time, no order). The receipt proves the vote was counted, not what was chosen.
 *   - the result, ONLY AFTER THE END, for everybody (VoteBallotSets): turnout, quorum and majority by the frozen rules, both ways of
 *     counting (voteCount.ts); GET /votes/:id/chain: the chain checked from its first event to its last (voteChain.ts verifyChain);
 *     POST /votes/:id/remind: the board's reminder to those who have not voted (it says nothing of anybody else's vote, nor how many);
 *     POST /votes/:id/decision: the result into the register of decisions (a consultation as "Savjetovanje: ..."), with the close's hash.
 *   - the clock: every read and the minute job `votes` (votes.step.ts) open a vote at its start and count it at its end.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user (VoteBoardAccess, MemberAccessCheck). AUDITED (runAudited, refusals
 * too): statute.draft, statute.confirm, statute.return, bodies.set, vote.call, vote.roll-correct, vote.objection-decide, vote.cancel,
 * vote.roll-export, vote.file-add, vote.remind, vote.decision, vote.chain-check -- ids and counts, never a name or a text. A member's
 * objection is the club's own record (VoteObjections). A BALLOT IS NEVER AUDITED OR LOGGED (no choice, no receipt in any log): its
 * record is the chain.
 */
@ApiTags('votes')
@ApiForbiddenResponse({ description: 'No standing in that club (117001), the board only (118225), the president types (118222), another board member confirms (118223), the president or the secretary (118226), no such vote (118231), a member for themself or a parent for a child (118236), no such objection (118239), not yours to cast (118253), no such file (118258).' })
@Controller()
export class VotesController {
    private readonly logger = new Logger(VotesController.name);

    constructor(
        private readonly votes: VotesService,
        private readonly notify: VotesNotifyService,
        private readonly pdfs: PdfService,
        private readonly audit: AuditService,
        private readonly s3: S3Service,
    ) { }

    // ================================================================================================================
    // THE MEMBER AND THE PARENT (declared first: /votes/mine before /votes/:VoteID)
    // ================================================================================================================

    @Get('/votes/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ votes: [{ VoteID, ClubID, ClubName, Year, No, Title, TypeCode, Body, Binding, Notice, Secret, Status, StartsAt, RollDate, Open, MemberID, Name, Surname, Level own | full, Eligible, Reason, Casts, OpenObjectionID }], consents: [{ MemberID, Name, Surname, ClubID, ClubName, Age, Has, MinorsArticle, text { Purpose, Version, Title, Body } }], Draft }' })
    async mine(@RequestID() requestID: string, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET votes/mine => validationOK' });
        res.json(this.mineView((await this.votes.mine(requestID, uid(res)))['data'], langOf(q.Lang)));
    }

    private mineView(d: unknown, lang: Lang): Row {
        return {
            votes: pickSet(d, 'votes').map((v) => withNotice(v, lang)),
            consents: pickSet(d, 'consents').map((c) => {
                const t = consentText('minor_vote', consentLangOf(lang), cellText(c['ClubName']));
                return { ...c, text: { Purpose: t.Purpose, Version: t.Version, Title: t.Title, Body: t.Body } };
            }),
            Draft: CONSENT_TEXTS_DRAFT ? 1 : 0,
        };
    }

    @Put('/votes/consent/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'As GET /votes/mine, plus Written: how many consent rows were added (0 = it already said so).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42263), only for a member aged 14-17 (118241), until 18 the parent signs (117573).' })
    async consent(@RequestID() requestID: string, @Param() p: VoteConsentParam, @Body() body: VoteConsentDto, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT votes/consent/:id => validationOK' });
        const userID = uid(res);
        const items = [{ Purpose: 'minor_vote', Given: body.Given, Version: CONSENT_VERSIONS.minor_vote }];
        const row = pickRow((await this.votes.consentSet(requestID, userID, p.MemberID, items, deviceOf(res), body.AppName ?? '', body.Locale ?? ''))['data'], 'result') ?? {};
        res.json({ ...this.mineView((await this.votes.mine(requestID, userID))['data'], langOf(q.Lang ?? body.Locale)), Written: num(row, 'Written') });
    }

    @Get('/votes/:VoteID/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ vote { VoteID, ClubID, ClubName, Year, No, Title, TypeCode, Body, Binding, Notice, EVoteArticle, Majority, Quorum, QuorumArticle, Secret, TypeArticle, StatuteReference, VotersArticle, FeeRule, FeeArticle, MinorsVote, MinorsArticle, ParentVotes, ParentVotesArticle, StartsAt, RollDate, Status, CancelReason, Open }, mine [{ MemberID, Name, Surname, Level, Category, Age, Eligible, Reason, Casts, AddedLater, CorrectedAt }], changes [{ ChangeID, MemberID, FromEligible, ToEligible, ToReason, Note, ByRole, At }], objections [{ ObjectionID, MemberID, Text, Status, CreatedAt, DecidedAt, Note, Mine }] }' })
    async mineGet(@RequestID() requestID: string, @Param() p: VoteIdParam, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET votes/:id/mine => validationOK' });
        const ret = await this.votes.mineGet(requestID, uid(res), p.VoteID);
        const d = ret['data'];
        const lang = langOf(q.Lang);
        const vote = pickRow(d, 'vote') ?? {};
        this.notify.alerts(requestID, ret, p.VoteID, 'tickAlerts');
        res.json({
            vote: withNotice(vote, lang), mine: pickSet(d, 'mine'), changes: pickSet(d, 'changes'),
            objections: pickSet(d, 'objections'), ...ballotView(d, vote, false, lang),
        });
    }

    @Post('/votes/:VoteID/ballot')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ cast { VoteID, MemberID, Receipt, CastAt, ChainSeq, ChainHash }, paper { EntryID, MemberID, State pending } | null } -- counted once; the receipt proves that it was counted, never what was chosen. Task 82: in a session\'s round also for the member whose proxy one holds, and the desk\'s paper ballot (the first entry waits: paper, the second person\'s confirms it: cast).' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42267), not open yet (118249), ended (118250), voted already for this member (118251), no right to vote (118252), the ballot does not answer every proposal once as it may (118254), the member left the club (118255), a vote without ballots (118263), cancelled (118265), read-only (117003 / 117004).' })
    async cast(@RequestID() requestID: string, @Param() p: VoteIdParam, @Body() b: VoteCastDto, @Res() res: Response): Promise<void> {
        // NEVER LOG OR AUDIT A BALLOT: the line below names the route only; the choices go to the proc and nowhere else.
        this.logger.log({ requestID, message: '|router POST votes/:id/ballot => validationOK' });
        const choices = b.Choices.map((c) => ({ ProposalID: c.ProposalID, Answer: c.Answer, Picks: [...new Set(c.Picks ?? [])] }));
        const ret = await this.votes.cast(requestID, uid(res), p.VoteID, b.MemberID, choices);
        const cast = pickRow(ret['data'], 'cast');
        this.notify.changed([uid(res)], p.VoteID);
        // task 82: a round's public paper ballot typed by the first person at the desk waits for the second (no cast yet)
        res.json({ cast: cast ?? {}, paper: pickRow(ret['data'], 'paper') });
    }

    @Get('/votes/:VoteID/files/:FileID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'A file of the vote, streamed inline, for the board or a member on its roll (X-Sha256: the fingerprint the opening locked).' })
    async file(@RequestID() requestID: string, @Param() p: VoteFileParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET votes/:id/files/:fileID => validationOK' });
        const f = pickRow((await this.votes.fileGet(requestID, uid(res), p.VoteID, p.FileID))['data'], 'file');
        if (!f) throw new HttpException('118258', HttpStatus.FORBIDDEN);
        const stream = await this.s3.getStream(cellText(f['S3Key']), requestID);
        if (!stream) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
        res.setHeader('Content-Type', cellText(f['MimeType']) || 'application/octet-stream');
        res.setHeader('Content-Disposition', attachmentHeader(cellText(f['FileName']) || 'prilog').replace(/^attachment/, 'inline'));
        res.setHeader('X-Sha256', cellText(f['Sha256']));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Sha256');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
        stream.pipe(res);
    }

    @Post('/votes/:VoteID/objections')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ objection { ObjectionID, VoteID, MemberID, Status } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42259), not on the roll (118244), the vote has opened (118237), an open objection already (118238), read-only (117003 / 117004).' })
    async objectionAdd(@RequestID() requestID: string, @Param() p: VoteIdParam, @Body() body: ObjectionAddDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/:id/objections => validationOK' });
        const ret = await this.votes.objectionAdd(requestID, uid(res), p.VoteID, body.MemberID, body.Text);
        this.notify.alerts(requestID, ret, p.VoteID);
        res.json({ objection: pickRow(ret['data'], 'objection') });
    }

    @Post('/votes/objections/:ObjectionID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ objection { ObjectionID, VoteID, MemberID, Status: withdrawn } }' })
    @ApiNotAcceptableResponse({ description: 'Decided or withdrawn already (118240).' })
    async objectionWithdraw(@RequestID() requestID: string, @Param() p: ObjectionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/objections/:id/withdraw => validationOK' });
        res.json({ objection: pickRow((await this.votes.objectionWithdraw(requestID, uid(res), p.ObjectionID))['data'], 'objection') });
    }

    // ================================================================================================================
    // THE BOARD: THE STATUTE'S RULES AND THE BODIES
    // ================================================================================================================

    @Get('/clubs/:ClubID/statute')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ access { ClubID, ClubStatus, Role, CanType, CanEnter, CanConfirm }, current | null, draft | null (each { StatuteID, Version, Status, AdoptedOn, Reference, VoterCategories [], VotersArticle, FeeRule, FeeArticle, MinorsVote, MinorsArticle, ParentVotes, ParentVotesArticle, ProxiesAllowed, ProxyLimit, ProxiesArticle, SecretAllowed, SecretArticle, TypedByName, TypedAt, ConfirmedByName, ConfirmedAt, ReturnedByName, ReturnedAt, ReturnNote, Mine, Bodies [], Types [] }), versions [], bodyMembers [{ BodyMemberID, Body, MemberID, MemberNo, Name, Surname, FromDate }], defaults { Bodies, Types [{ ..., Source }] } }' })
    async statute(@RequestID() requestID: string, @Param() p: VoteClubParam, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/statute => validationOK' });
        const d = (await this.votes.statute(requestID, uid(res), p.ClubID))['data'];
        const lang = langOf(q.Lang);
        res.json({
            access: pickRow(d, 'access'),
            current: statuteOut(pickRow(d, 'current'), pickSet(d, 'currentBodies'), pickSet(d, 'currentTypes')),
            draft: statuteOut(pickRow(d, 'draft'), pickSet(d, 'draftBodies'), pickSet(d, 'draftTypes')),
            versions: pickSet(d, 'versions'),
            bodyMembers: pickSet(d, 'bodyMembers'),
            defaults: { Bodies: DEFAULT_BODIES, Types: DEFAULT_DECISION_TYPES.map(({ source, ...t }) => ({ ...t, Source: source[lang] })) },
        });
    }

    @Put('/clubs/:ClubID/statute/draft')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ statute { StatuteID, Version, Status: draft } } -- then another board member confirms it.' })
    @ApiNotAcceptableResponse({ description: 'The rules do not fit together (42255), a rule without its article (42256), a body the statute lacks (118228), secret ballots not allowed (118243), read-only (117003 / 117004).' })
    async statuteSave(@RequestID() requestID: string, @Param() p: VoteClubParam, @Body() b: StatuteDraftDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/statute/draft => validationOK' });
        const actor = uid(res);
        const input: StatuteInput = {
            AdoptedOn: b.AdoptedOn ?? null, Reference: b.Reference ?? '', VoterCategories: [...new Set(b.VoterCategories)],
            VotersArticle: b.VotersArticle ?? '', FeeRule: b.FeeRule as FeeRule, FeeArticle: b.FeeArticle ?? '',
            MinorsVote: bit(b.MinorsVote), MinorsArticle: b.MinorsArticle ?? '', ParentVotes: bit(b.ParentVotes), ParentVotesArticle: b.ParentVotesArticle ?? '',
            ProxiesAllowed: bit(b.ProxiesAllowed), ProxyLimit: bit(b.ProxiesAllowed) ? Number(b.ProxyLimit ?? 0) : 0, ProxiesArticle: b.ProxiesArticle ?? '',
            SecretAllowed: bit(b.SecretAllowed), SecretArticle: b.SecretArticle ?? '',
            Bodies: b.Bodies.map((x) => ({ Body: x.Body, Article: x.Article ?? '', Quorum: x.Quorum, QuorumArticle: x.QuorumArticle ?? '', EVote: bit(x.EVote), EVoteArticle: x.EVoteArticle ?? '',
                NoticeDays: Number(x.NoticeDays ?? 0), NoticeArticle: x.NoticeArticle ?? '',
                // task 82: an older console sends none of these: the statute then says nothing (in person only, a tie not adopted, no wait)
                Remote: bit(x.Remote), RemoteArticle: x.RemoteArticle ?? '', TieRule: (x.TieRule ?? 'not_adopted') as TieRule, TieArticle: x.TieArticle ?? '',
                WaitMinutes: Number(x.WaitMinutes ?? 0), WaitQuorum: (x.WaitQuorum ?? 'none') as WaitQuorum, WaitArticle: x.WaitArticle ?? '' }) as BodyRules),
            Types: b.Types.map((x) => ({ TypeCode: x.TypeCode, Body: x.Body, Majority: x.Majority, Secret: bit(x.Secret), Article: x.Article ?? '' }) as TypeRules),
        };
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statute.draft', targetType: 'club', targetID: p.ClubID },
            async () => {
                const refusal = statuteRefusal(input, zagrebToday());
                if (refusal) throw new HttpException(refusal, HttpStatus.NOT_ACCEPTABLE);
                return this.votes.statuteSave(requestID, actor, p.ClubID, input);
            },
            (r) => {
                const s = pickRow(r['data'], 'statute') ?? {};
                return { summary: `The statute's rules of club #${String(p.ClubID)} typed: draft #${cellText(s['StatuteID'])}, version ${cellText(s['Version'])}`,
                    details: { clubID: p.ClubID, statuteID: num(s, 'StatuteID'), version: num(s, 'Version'), bodies: input.Bodies.length } };
            });
        this.notify.club(requestID, p.ClubID, 'statute');
        res.json({ statute: pickRow(ret['data'], 'statute') });
    }

    @Post('/statutes/:StatuteID/confirm')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ statute { StatuteID, ClubID, Version, Status: confirmed, ConfirmedByName, ReplacedStatuteID } }' })
    @ApiNotAcceptableResponse({ description: 'No draft to confirm (118224), read-only (117003 / 117004).' })
    async statuteConfirm(@RequestID() requestID: string, @Param() p: StatuteIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST statutes/:id/confirm => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statute.confirm', targetType: 'statute', targetID: p.StatuteID },
            () => this.votes.statuteConfirm(requestID, actor, p.StatuteID),
            (r) => {
                const s = pickRow(r['data'], 'statute') ?? {};
                return { summary: `The statute's rules #${String(p.StatuteID)} of club #${cellText(s['ClubID'])} confirmed (version ${cellText(s['Version'])})`,
                    details: { clubID: num(s, 'ClubID'), version: num(s, 'Version'), replaced: num(s, 'ReplacedStatuteID') } };
            });
        const s = pickRow(ret['data'], 'statute') ?? {};
        this.notify.club(requestID, num(s, 'ClubID'), 'statute');
        res.json({ statute: s });
    }

    @Post('/statutes/:StatuteID/return')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ statute { StatuteID, ClubID, Version, Status: draft, ReturnedByName } }' })
    @ApiNotAcceptableResponse({ description: 'The note (42265, 118233), no draft (118224), read-only (117003 / 117004).' })
    async statuteReturn(@RequestID() requestID: string, @Param() p: StatuteIdParam, @Body() b: StatuteReturnDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST statutes/:id/return => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'statute.return', targetType: 'statute', targetID: p.StatuteID },
            () => this.votes.statuteReturn(requestID, actor, p.StatuteID, b.Note),
            (r) => {
                const s = pickRow(r['data'], 'statute') ?? {};
                return { summary: `The statute's draft #${String(p.StatuteID)} of club #${cellText(s['ClubID'])} sent back to the president`, details: { clubID: num(s, 'ClubID') } };
            });
        const s = pickRow(ret['data'], 'statute') ?? {};
        this.notify.club(requestID, num(s, 'ClubID'), 'statute');
        res.json({ statute: s });
    }

    @Put('/clubs/:ClubID/bodies/:Body')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ result { Added, Ended, Now } } -- the body\'s members from today; the others\' rows end today.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42262), a member not of the club now (118242), read-only (117003 / 117004).' })
    async bodies(@RequestID() requestID: string, @Param() p: BodyParam, @Body() b: BodyMembersDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/bodies/:Body => validationOK' });
        const actor = uid(res);
        const ids = [...new Set(b.MemberIDs)];
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'bodies.set', targetType: 'club', targetID: p.ClubID },
            () => this.votes.bodyMembers(requestID, actor, p.ClubID, p.Body, ids),
            (r) => {
                const x = pickRow(r['data'], 'result') ?? {};
                return { summary: `The ${p.Body} of club #${String(p.ClubID)}: ${String(num(x, 'Now'))} member(s), ${String(num(x, 'Added'))} added, ${String(num(x, 'Ended'))} ended`,
                    details: { clubID: p.ClubID, body: p.Body, now: num(x, 'Now'), added: num(x, 'Added'), ended: num(x, 'Ended') } };
            });
        this.notify.club(requestID, p.ClubID, 'statute');
        res.json({ result: pickRow(ret['data'], 'result') });
    }

    // ================================================================================================================
    // THE BOARD: VOTES, THE ROLL, OBJECTIONS
    // ================================================================================================================

    @Get('/clubs/:ClubID/votes')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ access { ClubID, ClubStatus, Role, CanEnter, HasStatute }, votes [{ VoteID, Year, No, Title, TypeCode, Body, Binding, Notice, Secret, Status, StartsAt, RollDate, RollSize, RollEligible, EligibleNow, OpenObjections, CalledByName, CalledAt, CancelledAt }] }' })
    async list(@RequestID() requestID: string, @Param() p: VoteClubParam, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/votes => validationOK' });
        const d = (await this.votes.list(requestID, uid(res), p.ClubID))['data'];
        res.json({ access: pickRow(d, 'access'), votes: pickSet(d, 'votes').map((v) => withNotice(v, langOf(q.Lang))) });
    }

    @Post('/clubs/:ClubID/votes/preview')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ preview { StatuteID, Version, Reference, TypeCode, Body, Binding, Notice, EVoteArticle, Majority, Quorum, QuorumArticle, Secret, TypeArticle, RollDate, RollSize, Eligible, SendCode, NoticeDays, NoticeArticle, EarliestStart, SmallGroup }, reasons [{ Reason, People }], roll [{ MemberID, MemberNo, Name, Surname, Category, Age, Eligible, Reason, Casts }] } -- nothing is written.' })
    @ApiNotAcceptableResponse({ description: 'No confirmed statute (118227), the kind\'s body is not in it (118228).' })
    async preview(@RequestID() requestID: string, @Param() p: VoteClubParam, @Body() b: VotePreviewDto, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/votes/preview => validationOK' });
        const d = (await this.votes.create(requestID, uid(res), p.ClubID, '', b.TypeCode, null, null, null, 0))['data'];
        res.json({ preview: withNotice(pickRow(d, 'preview') ?? {}, langOf(q.Lang)), reasons: pickSet(d, 'reasons'), roll: pickSet(d, 'roll') });
    }

    @Post('/clubs/:ClubID/votes')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ vote { VoteID, ClubID, Year, No, Title, Binding, StartsAt, EndsAt, RollSize, RollEligible }, counts { People, Push } } -- CALLED: the proposals written (never edited), the roll frozen, the chain begun, the alerts sent.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42257; the end and the proposals 42266), no confirmed statute (118227), the body (118228), nobody with the right to vote (118229), the start (118230), the statute\'s notice period (118246), the end (118247), the proposals (118248), setup (117009), read-only (117003 / 117004).' })
    async create(@RequestID() requestID: string, @Param() p: VoteClubParam, @Body() b: VoteCreateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/votes => validationOK' });
        const actor = uid(res);
        const startsUtc = utcOf(b.StartsAt);
        if (!startsUtc) throw new HttpException('42257', HttpStatus.NOT_ACCEPTABLE);
        const endsUtc = utcOf(b.EndsAt);
        if (!endsUtc) throw new HttpException('42266', HttpStatus.NOT_ACCEPTABLE);
        const proposals: ProposalInput[] = b.Proposals.map((x) => ({
            Title: x.Title, Text: (x.Text ?? '').trim(), Kind: x.Kind as ProposalKind,
            Seats: x.Kind === 'election' ? Number(x.Seats ?? 1) : 1, Options: (x.Options ?? []).map((o) => o.trim()),
        }));
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.call', targetType: 'club', targetID: p.ClubID },
            async () => {
                const refusal = proposalsRefusal(proposals);
                if (refusal) throw new HttpException(refusal, HttpStatus.NOT_ACCEPTABLE);
                return this.votes.create(requestID, actor, p.ClubID, b.Title, b.TypeCode, startsUtc, endsUtc, proposals, 1);
            },
            (r) => {
                const v = pickRow(r['data'], 'vote') ?? {};
                return { summary: `Vote ${cellText(v['No'])}/${cellText(v['Year'])} (#${cellText(v['VoteID'])}) of club #${String(p.ClubID)} called: ${b.TypeCode}, ${num(v, 'Binding') ? 'binding' : 'a consultation'}, ${String(proposals.length)} proposal(s), roll ${String(num(v, 'RollSize'))} (${String(num(v, 'RollEligible'))} may vote)`,
                    details: { clubID: p.ClubID, voteID: num(v, 'VoteID'), type: b.TypeCode, binding: num(v, 'Binding'), roll: num(v, 'RollSize'), eligible: num(v, 'RollEligible'), proposals: proposals.length } };
            });
        const vote = pickRow(ret['data'], 'vote') ?? {};
        this.notify.alerts(requestID, ret, num(vote, 'VoteID'));
        this.notify.club(requestID, p.ClubID, 'votes');
        res.json({ vote, counts: pickRow(ret['data'], 'counts') });
    }

    @Get('/votes/:VoteID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ vote { ..., Notice, Open }, access { Role, CanEnter }, roll [...], changes [...], objections [...], ballot { Ballots, Phase called | open | finished | cancelled | roll, EndsAt, NoticeDays, NoticeArticle, OpenedAt, FinishedAt, ContentHash, Eligible, SmallGroup, Casts (after the end), LastHash, DecisionID, DecisionYear, DecisionNumber, RemindedAt }, proposals [{ ProposalID, Seq, Kind, Title, Text, Seats, Options [] }], files [], result (after the end) { Casts, Eligible, TurnoutPermille, QuorumMet, Proposals [...], Head [], Lines [] } | null, receipts [], voters [] (after the end), named [] (a public vote, after the end) } (VoteGet\'s sets)' })
    async get(@RequestID() requestID: string, @Param() p: VoteIdParam, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET votes/:id => validationOK' });
        const ret = await this.votes.get(requestID, uid(res), p.VoteID);
        const d = ret['data'];
        const lang = langOf(q.Lang);
        const vote = pickRow(d, 'vote') ?? {};
        this.notify.alerts(requestID, ret, p.VoteID, 'tickAlerts');
        res.json({
            vote: withNotice(vote, lang), access: pickRow(d, 'access'), roll: pickSet(d, 'roll'),
            changes: pickSet(d, 'changes'), objections: pickSet(d, 'objections'), ...ballotView(d, vote, true, lang),
        });
    }

    @Get('/votes/:VoteID/roll/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The voter roll as a PDF (the notice first on every page), as an attachment.' })
    async rollPdf(@RequestID() requestID: string, @Param() p: VoteIdParam, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET votes/:id/roll/pdf => validationOK' });
        const actor = uid(res);
        const lang = langOf(q.Lang);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.roll-export', targetType: 'vote', targetID: p.VoteID },
            async () => {
                const d = (await this.votes.get(requestID, actor, p.VoteID))['data'];
                const vote = pickRow(d, 'vote') ?? {};
                const roll = pickSet(d, 'roll');
                const file = await renderRollPdf(this.pdfs, { vote, roll, changes: pickSet(d, 'changes').length, lang, today: zagrebToday() });
                return { file, vote, rows: roll.length };
            },
            (r) => ({ summary: `The voter roll of vote #${String(p.VoteID)} (club #${cellText(r.vote['ClubID'])}) exported: ${String(r.rows)} row(s)`,
                details: { clubID: num(r.vote, 'ClubID'), rows: r.rows } }));
        sendPdf(res, out.file, rollPdfName(out.vote, lang));
    }

    @Post('/votes/:VoteID/roll/:MemberID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ row { VoteID, MemberID, Eligible, Reason, AddedLater } } -- the change and its reason in the log.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42258), the vote has opened or is cancelled (118232), the reason (118233), not a member on the roll\'s day (118234), the roll already says so (118235), read-only (117003 / 117004).' })
    async correct(@RequestID() requestID: string, @Param() p: VoteMemberParam, @Body() b: RollCorrectDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/:id/roll/:MemberID => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.roll-correct', targetType: 'vote', targetID: p.VoteID },
            () => this.votes.correct(requestID, actor, p.VoteID, p.MemberID, b.Eligible, b.Note),
            (r) => {
                const x = pickRow(r['data'], 'row') ?? {};
                return { summary: `The roll of vote #${String(p.VoteID)} corrected: member #${String(p.MemberID)} ${num(x, 'Eligible') ? 'may vote' : 'may not vote'}${num(x, 'AddedLater') ? ' (added)' : ''}`,
                    details: { memberID: p.MemberID, eligible: num(x, 'Eligible'), added: num(x, 'AddedLater') } };
            });
        res.json({ row: pickRow(ret['data'], 'row') });
    }

    @Post('/votes/objections/:ObjectionID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ objection { ObjectionID, VoteID, MemberID, Status: accepted | refused }, row { MemberID, Eligible, Reason } } -- accepted = the roll corrected in the same call.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42260), the vote has opened or is cancelled (118232), decided already (118240), read-only (117003 / 117004).' })
    async decide(@RequestID() requestID: string, @Param() p: ObjectionIdParam, @Body() b: ObjectionDecideDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/objections/:id/decide => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.objection-decide', targetType: 'vote_objection', targetID: p.ObjectionID },
            () => this.votes.objectionDecide(requestID, actor, p.ObjectionID, b.Accept, b.Note),
            (r) => {
                const o = pickRow(r['data'], 'objection') ?? {};
                return { summary: `Objection #${String(p.ObjectionID)} to the roll of vote #${cellText(o['VoteID'])} ${cellText(o['Status'])}`,
                    details: { voteID: num(o, 'VoteID'), memberID: num(o, 'MemberID'), status: cellText(o['Status']) } };
            });
        const o = pickRow(ret['data'], 'objection') ?? {};
        this.notify.alerts(requestID, ret, num(o, 'VoteID'));
        res.json({ objection: o, row: pickRow(ret['data'], 'row') });
    }

    @Post('/votes/:VoteID/files')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', VOTE_FILES_MAX, { limits: { fileSize: MAX_FILE_BYTES + 1, files: VOTE_FILES_MAX } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ files [{ FileID, FileName, MimeType, SizeBytes, Sha256, AddedAt }] } -- added BEFORE THE OPENING (the opening locks their fingerprints with the texts); never removed. Multipart: files (1..10, PDF or a picture, 20 MB each).' })
    @ApiNotAcceptableResponse({ description: 'A file (117985), storage (117986), only before the vote opens (118257), more than 10 files (118264), a vote without ballots (118263), cancelled (118265), read-only (117003 / 117004).' })
    async fileAdd(@RequestID() requestID: string, @Param() p: VoteIdParam, @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/:id/files => validationOK' });
        const actor = uid(res);
        const checked = (files ?? []).map((f) => {
            const type = f?.buffer && f.size > 0 && f.size <= MAX_FILE_BYTES ? sniffFileType(f.buffer) : null;
            if (!type || !FILE_MIMES.has(type.mime)) throw new HttpException('117985', HttpStatus.NOT_ACCEPTABLE);
            return { f, type };
        });
        if (checked.length === 0) throw new HttpException('117985', HttpStatus.NOT_ACCEPTABLE);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.file-add', targetType: 'vote', targetID: p.VoteID },
            async () => {
                const pre = pickRow((await this.votes.fileAdd(requestID, actor, p.VoteID, checked.map(() => ({ k: '', n: '', m: '', s: 0, h: '' })), 0))['data'], 'check') ?? {};
                if (!this.s3.isEnabled()) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
                const stored: { k: string; n: string; m: string; s: number; h: string }[] = [];
                try {
                    for (const { f, type } of checked) {
                        const key = `votes/${String(num(pre, 'ClubID'))}/${randomUUID()}.${type.ext}`;
                        if (!(await this.s3.putPrivate(key, f.buffer, type.mime, requestID))) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
                        stored.push({ k: key, n: fileNameFor(f.originalname, type.ext), m: type.mime, s: f.size, h: createHash('sha256').update(f.buffer).digest('hex') });
                    }
                    return await this.votes.fileAdd(requestID, actor, p.VoteID, stored, 1);
                } catch (err) {
                    for (const st of stored) await this.s3.deleteByKey(st.k, requestID);
                    throw err;
                }
            },
            (r) => ({ summary: `Vote #${String(p.VoteID)}: ${String(checked.length)} file(s) added`,
                details: { clubID: num(pickRow(r['data'], 'vote'), 'ClubID'), added: checked.length, files: pickSet(r['data'], 'files').length } }));
        this.notify.club(requestID, num(pickRow(ret['data'], 'vote'), 'ClubID'), 'votes');
        res.json({ files: pickSet(ret['data'], 'files') });
    }

    @Get('/votes/:VoteID/chain')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ check { Ok, Events, LastHash, ContentHash, Findings [{ Seq, Code, Detail, Text }], Chain [{ Seq, Kind, At, Hash }] } } -- the vote checked from its first event to its last; ?Expect=<hash>,<hash> = hashes kept from receipts. Once the vote is counted or cancelled (118259 before).' })
    @ApiNotAcceptableResponse({ description: 'The vote still runs (118259).' })
    async chain(@RequestID() requestID: string, @Param() p: VoteIdParam, @Query() q: VoteChainQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET votes/:id/chain => validationOK' });
        const actor = uid(res);
        const expect = (q.Expect ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.chain-check', targetType: 'vote', targetID: p.VoteID },
            async () => {
                const ret = await this.votes.chain(requestID, actor, p.VoteID);
                const sets = auditSetsOf(ret['data']);
                const findings = verifyChain(sets, { expect });
                return { ret, sets, findings };
            },
            (r) => ({ summary: `The chain of vote #${String(p.VoteID)} checked: ${String(r.sets.chain.length)} event(s), ${String(r.findings.length)} finding(s)`,
                details: { events: r.sets.chain.length, findings: r.findings.length, codes: [...new Set(r.findings.map((f) => f.Code))] } }));
        this.notify.alerts(requestID, out.ret, p.VoteID, 'tickAlerts');
        res.json({ check: chainReport(out.sets, out.findings, langOf(q.Lang)) });
    }

    @Post('/votes/:VoteID/remind')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ reminded { VoteID, RemindedAt } } -- a reminder to those on the roll who have not voted yet; it names the vote and its end only (never who voted or how many: not even here).' })
    @ApiNotAcceptableResponse({ description: 'Not open yet (118249), ended (118250), once in 6 hours (118260), cancelled (118265), setup (117009), read-only (117003 / 117004).' })
    async remind(@RequestID() requestID: string, @Param() p: VoteIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/:id/remind => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.remind', targetType: 'vote', targetID: p.VoteID },
            () => this.votes.remind(requestID, actor, p.VoteID),
            () => ({ summary: `A reminder of vote #${String(p.VoteID)} sent`, details: {} }));
        this.notify.alerts(requestID, ret, p.VoteID);
        res.json({ reminded: pickRow(ret['data'], 'reminded') });
    }

    @Post('/votes/:VoteID/decision')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ decision { DecisionID, Year, Number, Consultation } } -- the result into the register of decisions (never edited), with the close\'s hash; a consultation as "Savjetovanje: ...".' })
    @ApiNotAcceptableResponse({ description: 'Not counted yet (118261), entered already (118262), cancelled (118265), read-only (117003 / 117004).' })
    async decision(@RequestID() requestID: string, @Param() p: VoteIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/:id/decision => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.decision', targetType: 'vote', targetID: p.VoteID },
            async () => {
                const d = (await this.votes.get(requestID, actor, p.VoteID))['data'];
                const vote = pickRow(d, 'vote') ?? {};
                const ballot = pickRow(d, 'ballot') ?? {};
                const r = pickRow(d, 'result');
                if (cellText(vote['Status']) === 'cancelled') throw new HttpException('118265', HttpStatus.NOT_ACCEPTABLE);
                if (!r) throw new HttpException('118261', HttpStatus.NOT_ACCEPTABLE);
                if (num(ballot, 'DecisionID') > 0) throw new HttpException('118262', HttpStatus.NOT_ACCEPTABLE);
                const result = voteResult({
                    vote: { Majority: cellText(vote['Majority']), Quorum: cellText(vote['Quorum']), Binding: vote['Binding'], Secret: vote['Secret'] },
                    payload: cellText(r['Payload']), proposals: pickSet(d, 'proposals'), options: pickSet(d, 'options'),
                });
                if (!result) throw new HttpException('118261', HttpStatus.NOT_ACCEPTABLE);
                const text = decisionText(vote, result, cellText(ballot['LastHash']), zagrebWhen(cellText(ballot['FinishedAt'])));
                return this.votes.decision(requestID, actor, p.VoteID, text);
            },
            (r) => {
                const x = pickRow(r['data'], 'decision') ?? {};
                return { summary: `Vote #${String(p.VoteID)} entered as decision ${cellText(x['Number'])}/${cellText(x['Year'])} (#${cellText(x['DecisionID'])})${num(x, 'Consultation') ? ', a consultation' : ''}`,
                    details: { decisionID: num(x, 'DecisionID'), consultation: num(x, 'Consultation') } };
            });
        this.notify.alerts(requestID, ret, p.VoteID, 'tickAlerts');
        res.json({ decision: pickRow(ret['data'], 'decision') });
    }

    @Post('/votes/:VoteID/cancel')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ vote { VoteID, ClubID, Status: cancelled } } -- everybody the call told gets vote_cancelled.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42264), cancelled already (118245), read-only (117003 / 117004).' })
    async cancel(@RequestID() requestID: string, @Param() p: VoteIdParam, @Body() b: VoteCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST votes/:id/cancel => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'vote.cancel', targetType: 'vote', targetID: p.VoteID },
            () => this.votes.cancel(requestID, actor, p.VoteID, b.Reason),
            (r) => {
                const v = pickRow(r['data'], 'vote') ?? {};
                return { summary: `Vote #${String(p.VoteID)} of club #${cellText(v['ClubID'])} cancelled: ${String(pickSet(r['data'], 'alerts').length)} told`,
                    details: { clubID: num(v, 'ClubID'), told: pickSet(r['data'], 'alerts').length } };
            });
        const v = pickRow(ret['data'], 'vote') ?? {};
        this.notify.alerts(requestID, ret, p.VoteID);
        this.notify.club(requestID, num(v, 'ClubID'), 'votes');
        res.json({ vote: v });
    }
}
