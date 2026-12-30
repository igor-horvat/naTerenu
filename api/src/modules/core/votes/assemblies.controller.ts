import { createHash, randomUUID } from 'crypto';
import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { PdfService } from '../../../common/pdf/pdf.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { S3Service } from '../../../common/s3/s3.service';
import { AuditService } from '../audit/audit.service';
import { type KnownCard, cardKeyContext, verifyCode } from '../cards/cardRules';
import { fileNameFor } from '../clubAnnouncements/announcementRules';
import { FILE_MIMES, MAX_FILE_BYTES } from '../glas/decisionRules';
import { attachmentHeader } from '../members/membersRegister';
import { sendPdf } from '../slips/slipViews';
import { type SessionItemInput, type StoredFile, AssembliesService } from './assemblies.service';
import {
    SessionAttendDto, SessionCardDto, SessionCreateDto, SessionEntryParam, SessionFilingDoneDto, SessionFilingParam, SessionIdParam,
    SessionJoinDto, SessionMinutesDto, SessionPreviewDto, SessionOfficersDto, SessionPaperTotalsDto, SessionPostponeDto, SessionProxyDto, SessionProxyParam,
    SessionRoundDto, VoteClubParam, VoteLangQuery,
} from './dto';
import { minutesPdfName, presentLines, renderMinutesPdf } from './minutesPdf';
import { proposalLines, resultHead } from './voteCount';
import { type Lang } from './voteRules';
import {
    FILING_TEXT, type FilingKind, type ItemResult, MAX_ROUNDS, ROUND_MINUTES, againAllowed, filingsFor, itemResults, minutesDraft,
    paperTotalsToCounts, sessionDayOf, tieOutcome,
} from './voteSession';
import { VotesNotifyService } from './votesNotify.service';

type Row = Record<string, unknown>;
const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
const num = (r: Row | null | undefined, k: string): number => Number(r?.[k] ?? 0);
const langOf = (v: unknown): Lang => (v === 'en' ? 'en' : 'hr');
/** The card's key as task 78 keeps it (encrypted per card). */
const KEY_RE = /^[0-9a-f]{64}$/;
/** The part of multer's file object used here. */
interface UploadedFileShape { originalname?: string; size: number; buffer: Buffer }
/** 'YYYY-MM-DD HH:MM:SS' (UTC) for a DATETIME parameter. */
const utcOf = (iso: string): string | null => {
    const at = new Date(iso);
    return Number.isNaN(at.getTime()) ? null : at.toISOString().slice(0, 19).replace('T', ' ');
};
const optionsOf = (v: unknown): string[] => {
    try { const a = JSON.parse(cellText(v) || '[]') as unknown; return Array.isArray(a) ? a.map((x) => String(x)) : []; } catch { return []; }
};

/** AssemblyGet's sets by name (every set the screens and the minutes read). */
const SESSION_SETS = ['access', 'session', 'items', 'rounds', 'roundProposals', 'roundOptions', 'roll', 'attendance', 'proxies', 'live',
    'paperVoters', 'paperTotals', 'files', 'minutes', 'filings'] as const;
function setsOf(d: unknown): Record<string, Row[]> {
    return Object.fromEntries(SESSION_SETS.map((k) => [k, pickSet(d, k)]));
}

/**
 * The desk's view of a session: every item with its rounds counted (voteSession.itemResults: the statute's rule, both bases, the
 * chair's vote on a public tie), what the statute's tie rule offers next (tieOutcome) and whether a round may be put again, the
 * minutes' draft, the filings the lock will keep (filingsFor). Nothing of a round's ballots before it is counted: the proc gives
 * its `closed` payload only then.
 */
function sessionView(d: unknown, lang: Lang): Row {
    const sets = setsOf(d);
    const s = sets['session']?.[0] ?? {};
    const tieRule = cellText(s['TieRule']) || 'not_adopted';
    const items = itemResults({ items: sets['items'], rounds: sets['rounds'], roundProposals: sets['roundProposals'], roundOptions: sets['roundOptions'] }, tieRule);
    const itemRows = new Map(sets['items'].map((i) => [num(i, 'ItemID'), i]));
    const open = sets['rounds'].find((r) => !cellText(r['FinishedAt'])) ?? null;
    const itemOut = (it: ItemResult): Row => {
        const last = it.Last;
        const seats = num(itemRows.get(it.ItemID), 'Seats') || 1;
        const roundNo = it.Rounds.length ? it.Rounds[it.Rounds.length - 1].RoundNo : 0;
        const tie = last ? tieOutcome({ tieRule, secret: last.Secret, kind: it.Kind, seats: last.Proposal?.Seats ?? seats, roundNo }, last.Proposal) : null;
        return {
            ItemID: it.ItemID, Seq: it.Seq, Title: it.Title, Text: it.Text, Decides: it.Decides ? 1 : 0, TypeCode: it.TypeCode, Kind: it.Kind,
            Represents: it.Represents ? 1 : 0, Majority: cellText(itemRows.get(it.ItemID)?.['Majority']), Secret: num(itemRows.get(it.ItemID), 'Secret'),
            TypeArticle: cellText(itemRows.get(it.ItemID)?.['TypeArticle']), Seats: seats, Options: optionsOf(itemRows.get(it.ItemID)?.['Options']),
            Adopted: it.Adopted ? 1 : 0, ByChair: it.ByChair ? 1 : 0, Voted: last ? 1 : 0,
            Tie: tie ? { Outcome: tie.outcome, Options: tie.options, Seats: tie.seats } : null,
            Again: last && it.Decides && !open ? (againAllowed(it.Kind, roundNo, it.Adopted) ? 1 : 0) : 0,
            MaxRounds: MAX_ROUNDS,
            Rounds: it.Rounds.map((r) => {
                const row = sets['rounds'].find((x) => num(x, 'VoteID') === r.VoteID) ?? {};
                return {
                    VoteID: r.VoteID, RoundNo: r.RoundNo, Reason: r.Reason, Secret: r.Secret ? 1 : 0, Finished: r.Finished ? 1 : 0,
                    StartsAt: row['StartsAt'] ?? null, EndsAt: row['EndsAt'] ?? null, FinishedAt: row['FinishedAt'] ?? null,
                    Present: row['Present'] ?? null, Room: row['Room'] ?? null, Online: row['Online'] ?? null, Proxies: row['Proxies'] ?? null,
                    PaperVoters: row['PaperVoters'] ?? null, PaperDoneAt: row['PaperDoneAt'] ?? null, PaperDoneByName: row['PaperDoneByName'] ?? null,
                    Quorum: row['Quorum'] ?? null, Reduced: row['Reduced'] ?? 0, ClosedHash: r.ClosedHash || null,
                    Proposals: sets['roundProposals'].filter((p) => num(p, 'VoteID') === r.VoteID).map((p) => ({
                        ...p, Options: sets['roundOptions'].filter((o) => num(o, 'ProposalID') === num(p, 'ProposalID')),
                    })),
                    Result: r.Result ? { ...r.Result, Head: resultHead(r.Result, lang), Lines: r.Result.Proposals.map((x) => proposalLines(x, r.Result!, lang)) } : null,
                };
            }),
        };
    };
    const minutes = sets['minutes'][0] ?? null;
    const sessionDay = sessionDayOf(s);
    const suggested = filingsFor({ regular: num(s, 'Regular'), sessionDay, items: sets['items'], adopted: items.map((i) => ({ ItemID: i.ItemID, Adopted: i.Adopted })) });
    const textOf = (k: FilingKind): string => FILING_TEXT[k][lang];
    return {
        access: sets['access'][0] ?? null,
        session: s,
        live: sets['live'][0] ?? null,
        items: items.map(itemOut),
        openRound: open ? num(open, 'VoteID') : 0,
        roll: sets['roll'],
        attendance: sets['attendance'],
        proxies: sets['proxies'],
        paperVoters: sets['paperVoters'],
        paperTotals: sets['paperTotals'],
        files: sets['files'],
        minutes,
        draft: minutesDraft(sets),
        filings: sets['filings'].map((f) => ({ ...f, Text: textOf(cellText(f['Kind']) as FilingKind) })),
        suggestedFilings: suggested.map((f) => ({ ...f, Text: textOf(f.Kind) })),
        roundMinutes: ROUND_MINUTES,
    };
}

/**
 * VOTES 3: A SESSION IN THE ROOM AND ONLINE, ITS ROUNDS, PAPER, PROXIES, THE MINUTES AND THE COUNTY OFFICE'S LIST (task 82; PLAN
 * §4.27). EVERY DECISION IS THE PROCS' (mysql/proc/Assemblies/; AssembliesService): who works the desk, who is present, who votes in a
 * round and how many times (ONE VOTE PER MEMBER PER ITEM, by phone, paper or proxy: VoteCast with AssemblyCastCheck), the quorum, the
 * tie, the lock. Here: shaping (sessionView), the card's code checked (task 78's verifyCode over the session's cards), files stored
 * (a proxy's signed paper, the minutes' signed scan) after the proc said yes and before it records them, the minutes' PDF.
 *   - The board's writes are audited (session.*): ids and counts, never a text, a name or a ballot. Presence and ballots are not
 *     (they are a meeting's, kept in the session's hash chain).
 *   - A round's ballot is POST /votes/:roundID/ballot (votes.controller, task 81's): for oneself, a child, or the member whose proxy
 *     one holds; the desk's paper ballot the same with the voter's MemberID (the second person's entry confirms the first).
 *   - The app sends nothing to the county office: the filings are a list with deadlines and articles.
 */
@ApiTags('votes')
@ApiForbiddenResponse({ description: 'Not the desk (118266), no access to this session (118267), not the proxy\'s (118287), not this filing\'s (118291).' })
@Controller()
export class AssembliesController {
    private readonly logger = new Logger(AssembliesController.name);

    constructor(
        private readonly sessions: AssembliesService,
        private readonly notify: VotesNotifyService,
        private readonly pdfs: PdfService,
        private readonly audit: AuditService,
        private readonly s3: S3Service,
        private readonly crypto: FieldCryptoService,
    ) { }

    // -------------------------------------------------------------------------------------------------------------- the call

    @Post('/clubs/:ClubID/sessions/preview')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ preview { StatuteID, Version, Reference, Body, Quorum, QuorumArticle, NoticeDays, NoticeArticle, EarliestStart, Remote, RemoteArticle, ProxiesAllowed, ProxyLimit, ProxiesArticle, TieRule, TieArticle, WaitMinutes, WaitQuorum, WaitArticle, RollDate, RollSize, Eligible, SendCode }, types [], reasons [], roll [] } -- nothing is written. Body: { Body }.' })
    @ApiNotAcceptableResponse({ description: 'No confirmed statute (118227), the body is not in it (118228).' })
    async preview(@RequestID() requestID: string, @Param() p: VoteClubParam, @Body() b: SessionPreviewDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/sessions/preview => validationOK' });
        const d = (await this.sessions.create(requestID, uid(res), p.ClubID, { Body: b.Body, Title: '', Regular: 0, Place: '', StartsAtUtc: null, Remote: 0, OnlineUrl: '', Items: [], RepeatOf: 0 }, 0))['data'];
        res.json({ preview: pickRow(d, 'preview'), types: pickSet(d, 'types'), reasons: pickSet(d, 'reasons'), roll: pickSet(d, 'roll') });
    }

    @Post('/clubs/:ClubID/sessions')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ vote { VoteID, ClubID, Year, No, Title, StartsAt, RollSize, RollEligible }, counts { People, Push } } -- CALLED: the agenda, the statute\'s rules copied, the roll frozen, the chain begun, the invitations sent.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42269), no confirmed statute (118227), the body (118228), nobody with the right to vote (118229), the start (118230), the notice period (118246), online (118271), the agenda (118293), a repeat (118297), setup (117009), read-only (117003 / 117004).' })
    async create(@RequestID() requestID: string, @Param() p: VoteClubParam, @Body() b: SessionCreateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/sessions => validationOK' });
        const actor = uid(res);
        const startsUtc = utcOf(b.StartsAt);
        if (!startsUtc) throw new HttpException('42269', HttpStatus.NOT_ACCEPTABLE);
        const items: SessionItemInput[] = b.Items.map((i) => ({
            Title: i.Title, Text: (i.Text ?? '').trim(), Decides: Number(i.Decides) === 1 ? 1 : 0, TypeCode: i.TypeCode ?? '', Kind: i.Kind ?? 'yes_no',
            Seats: i.Kind === 'election' ? Number(i.Seats ?? 1) : 1, Options: (i.Options ?? []).map((o) => o.trim()), Represents: Number(i.Represents) === 1 ? 1 : 0,
        }));
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.call', targetType: 'club', targetID: p.ClubID },
            () => this.sessions.create(requestID, actor, p.ClubID, {
                Body: b.Body, Title: b.Title, Regular: Number(b.Regular) === 1 ? 1 : 0, Place: b.Place, StartsAtUtc: startsUtc,
                Remote: Number(b.Remote) === 1 ? 1 : 0, OnlineUrl: b.OnlineUrl ?? '', Items: items, RepeatOf: Number(b.RepeatOf ?? 0),
            }, 1),
            (r) => {
                const v = pickRow(r['data'], 'vote') ?? {};
                return { summary: `Session ${cellText(v['No'])}/${cellText(v['Year'])} (#${cellText(v['VoteID'])}) of club #${String(p.ClubID)} called: ${b.Body}, ${String(items.length)} item(s), roll ${String(num(v, 'RollSize'))}`,
                    details: { clubID: p.ClubID, voteID: num(v, 'VoteID'), body: b.Body, regular: Number(b.Regular) === 1 ? 1 : 0, items: items.length, repeatOf: Number(b.RepeatOf ?? 0) } };
            });
        const vote = pickRow(ret['data'], 'vote') ?? {};
        this.notify.alerts(requestID, ret, num(vote, 'VoteID'));
        this.notify.club(requestID, p.ClubID, 'votes');
        res.json({ vote, counts: pickRow(ret['data'], 'counts') });
    }

    // -------------------------------------------------------------------- literal paths first (before /sessions/:VoteID/...)

    @Post('/sessions/rounds/:VoteID/paper/totals')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ entry { EntryID, State pending | confirmed } } -- A SECRET ROUND\'S PAPER BOX counted at the desk: the first person\'s totals wait (pending), the second person\'s, typed blind, confirm them when they agree. Never audited or logged: the totals go to the proc only.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42274), the totals do not add up (118281), the second entry by the same person (118279), it differs from the first (118280), the paper is closed or confirmed already (118282), the round is over (118270).' })
    async paperTotals(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionPaperTotalsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/rounds/:id/paper/totals => validationOK' });
        const picks = b.Picks ?? [];
        const counts = paperTotalsToCounts({ kind: b.Kind, proposalID: b.ProposalID, options: picks.map((x) => x.OptionID) }, {
            valid: Math.max(0, b.Ballots - b.Invalid), abstain: b.Abstain, for: b.For ?? 0, against: b.Against ?? 0,
            picks: Object.fromEntries(picks.map((x) => [x.OptionID, x.Votes])),
        });
        const ret = await this.sessions.paperTotals(requestID, uid(res), p.VoteID, counts, b.Ballots, b.Invalid);
        res.json({ entry: pickRow(ret['data'], 'entry') });
    }

    @Post('/sessions/rounds/:VoteID/paper/done')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ round { VoteID, PaperDoneAt, Finished } } -- the desk says the paper is in; the round is counted once its minutes are over (or every phone voter has voted).' })
    @ApiNotAcceptableResponse({ description: 'A paper entry still waits for its second person, or a secret round\'s totals are not confirmed (118294), closed already (118282), the round is over (118270).' })
    async paperDone(@RequestID() requestID: string, @Param() p: SessionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/rounds/:id/paper/done => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.paper-done', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.paperDone(requestID, actor, p.VoteID),
            (r) => ({ summary: `Round #${String(p.VoteID)}: the paper is in`, details: { finished: num(pickRow(r['data'], 'round'), 'Finished') } }));
        res.json({ round: pickRow(ret['data'], 'round') });
    }

    @Post('/sessions/paper/:EntryID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ entry { EntryID, State withdrawn } } -- a pending paper entry taken back (typed wrong); the paper is typed again.' })
    @ApiNotAcceptableResponse({ description: 'Not pending any more (118282), the round is over (118270).' })
    async paperWithdraw(@RequestID() requestID: string, @Param() p: SessionEntryParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/paper/:id/withdraw => validationOK' });
        const ret = await this.sessions.paperWithdraw(requestID, uid(res), p.EntryID);
        res.json({ entry: pickRow(ret['data'], 'entry') });
    }

    @Post('/sessions/proxies/:ProxyID/withdraw')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ proxy { ProxyID, Status withdrawn } } -- by the desk, or by the member who gave it (or their full guardian); counts from the next round opened.' })
    @ApiNotAcceptableResponse({ description: 'Not an active proxy (118286), the item\'s round is open or the session ended (118270).' })
    async proxyWithdraw(@RequestID() requestID: string, @Param() p: SessionProxyParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/proxies/:id/withdraw => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.proxy-withdraw', targetType: 'proxy', targetID: p.ProxyID },
            () => this.sessions.proxyWithdraw(requestID, actor, p.ProxyID),
            () => ({ summary: `Proxy #${String(p.ProxyID)} withdrawn`, details: {} }));
        this.notify.changed([actor], num(pickRow(ret['data'], 'proxy'), 'SessionVoteID'));
        res.json({ proxy: pickRow(ret['data'], 'proxy') });
    }

    @Get('/sessions/proxies/:ProxyID/file')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The proxy\'s signed paper, streamed inline (X-Sha256), for the desk and the board.' })
    async proxyFile(@RequestID() requestID: string, @Param() p: SessionProxyParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET sessions/proxies/:id/file => validationOK' });
        const f = pickRow((await this.sessions.proxyFile(requestID, uid(res), p.ProxyID))['data'], 'file');
        await this.stream(requestID, f, res, 'punomoc');
    }

    @Post('/sessions/filings/:FilingID/done')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ filing { FilingID, DoneOn, SessionVoteID } } -- the board marks a filing handed in to the county office (DoneOn; none = taken back). The app sends nothing.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42277), the day (118289).' })
    async filingDone(@RequestID() requestID: string, @Param() p: SessionFilingParam, @Body() b: SessionFilingDoneDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/filings/:id/done => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.filing-done', targetType: 'filing', targetID: p.FilingID },
            () => this.sessions.filingDone(requestID, actor, p.FilingID, b.DoneOn ?? null, b.Note ?? ''),
            () => ({ summary: `Filing #${String(p.FilingID)} ${b.DoneOn ? 'marked done' : 'taken back'}`, details: { done: b.DoneOn ? 1 : 0 } }));
        const f = pickRow(ret['data'], 'filing') ?? {};
        this.notify.club(requestID, num(f, 'ClubID'), 'votes');
        res.json({ filing: f });
    }

    // ------------------------------------------------------------------------------------------------- the member's side

    @Get('/sessions/:VoteID/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ session, items [], mine [{ MemberID, Name, Surname, Level, Eligible, Casts, Via, Paper, InAt, OutAt }], proxiesGiven [{ ProxyID, HolderName, Status, ... }], proxiesHeld [{ ProxyID, PrincipalName, Status }], rounds [{ VoteID, ItemSeq, RoundNo, Title, Secret, EndsAt, FinishedAt, Open, Mine, Done }] } -- for whom the caller acts on the roll (own, a full guardian\'s child).' })
    async mine(@RequestID() requestID: string, @Param() p: SessionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET sessions/:id/mine => validationOK' });
        const d = (await this.sessions.mine(requestID, uid(res), p.VoteID))['data'];
        res.json({
            session: pickRow(d, 'session'), items: pickSet(d, 'items'), mine: pickSet(d, 'mine'),
            proxiesGiven: pickSet(d, 'proxiesGiven'), proxiesHeld: pickSet(d, 'proxiesHeld'), rounds: pickSet(d, 'rounds'),
        });
    }

    @Post('/sessions/:VoteID/join')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ attendance [], live { Present, Room, Online, Proxies } } -- the member (or a full guardian for a child on the roll) joins online (In 1) or leaves (In 0); only where the statute allows online, once the chair opened the session.' })
    @ApiNotAcceptableResponse({ description: 'Not opened yet (118268), ended (118270), online not allowed (118271), not on the roll (118272).' })
    async join(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionJoinDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/join => validationOK' });
        const ret = await this.sessions.attend(requestID, uid(res), p.VoteID, b.MemberID, 'self', 'online', 0, b.In === undefined ? 1 : Number(b.In) === 1 ? 1 : 0);
        this.notify.changed([uid(res)], p.VoteID);
        res.json({ attendance: pickSet(ret['data'], 'attendance'), live: pickRow(ret['data'], 'live') });
    }

    // ------------------------------------------------------------------------------------------------------ the desk

    @Get('/sessions/:VoteID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ access { Board, Enter, Desk, Role }, session { ..., TieRule, WaitMinutes, WaitEndsAt, WaitOver, Chair/Recorder/Verifier names, Now }, live { Present, Room, Online, Proxies, PaperVoters, Eligible, EligibleNow, Quorum, Reduced, QuorumMet }, items [{ ..., Adopted, ByChair, Tie { Outcome, Options, Seats } | null, Again, Rounds [{ VoteID, RoundNo, ..., Proposals [], Result | null }] }], openRound, roll [], attendance [], proxies [], paperVoters [], paperTotals [], files [], minutes | null, draft (the minutes\' draft), filings [], suggestedFilings [], roundMinutes } -- for the board and the desk.' })
    async get(@RequestID() requestID: string, @Param() p: SessionIdParam, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET sessions/:id => validationOK' });
        const ret = await this.sessions.get(requestID, uid(res), p.VoteID);
        res.json(sessionView(ret['data'], langOf(q.Lang)));
    }

    @Put('/sessions/:VoteID/officers')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ officers { ChairName, RecorderName, Verifier1Name, Verifier2Name } } -- each a member of the roll (MemberID) or a name typed (a guest chair); before the session ends.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42270), four different persons of the roll or typed names (118292), ended (118270).' })
    async officers(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionOfficersDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT sessions/:id/officers => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.officers', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.officers(requestID, actor, p.VoteID, { Chair: b.Chair, Recorder: b.Recorder, Verifier1: b.Verifier1, Verifier2: b.Verifier2 }),
            () => ({ summary: `Session #${String(p.VoteID)}: the officers set`, details: { verifiers: (b.Verifier1 ? 1 : 0) + (b.Verifier2 ? 1 : 0) } }));
        res.json({ officers: pickRow(ret['data'], 'officers') });
    }

    @Post('/sessions/:VoteID/open')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ session { VoteID, OpenedAt, ContentHash } } -- the chair opens the session: the agenda\'s and the files\' fingerprint locked (SHA-256).' })
    @ApiNotAcceptableResponse({ description: 'Before its start or opened already (118269), cancelled / postponed (118270).' })
    async open(@RequestID() requestID: string, @Param() p: SessionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/open => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.open', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.open(requestID, actor, p.VoteID),
            () => ({ summary: `Session #${String(p.VoteID)} opened`, details: {} }));
        res.json({ session: pickRow(ret['data'], 'session') });
    }

    @Post('/sessions/:VoteID/attend')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ attendance [], live { Present, Room, Online, Proxies } } -- the desk marks a member of the roll in (In 1, the default) or out (In 0), in the room or online, on paper (no phone). Not audited: the session\'s chain keeps it.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42271), too early / ended (118270), online not allowed (118271), not on the roll (118272).' })
    async attend(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionAttendDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/attend => validationOK' });
        const via = b.Via === 'online' ? 'online' : 'room';
        const ret = await this.sessions.attend(requestID, uid(res), p.VoteID, b.MemberID, 'hand', via, via === 'room' && Number(b.Paper) === 1 ? 1 : 0,
            b.In === undefined ? 1 : Number(b.In) === 1 ? 1 : 0);
        res.json({ attendance: pickSet(ret['data'], 'attendance'), live: pickRow(ret['data'], 'live') });
    }

    @Post('/sessions/:VoteID/card')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ member { MemberID }, attendance [], live {} } -- a member\'s card read at the door (task 78\'s code: the app\'s changing one or a printed card\'s): checked against the session roll\'s cards, then marked in the room.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42272), not a valid card of this session\'s roll (118296), too early / ended (118270).' })
    async card(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionCardDto, @Res() res: Response): Promise<void> {
        // the code is a credential of the moment: never logged
        this.logger.log({ requestID, message: '|router POST sessions/:id/card => validationOK' });
        const actor = uid(res);
        const d = (await this.sessions.cards(requestID, actor, p.VoteID))['data'];
        const cards: KnownCard[] = pickSet(d, 'cards').flatMap((k) => {
            const ref = cellText(k['Ref']);
            const key = this.crypto.decrypt(cardKeyContext(ref), k['SecretEnc']);
            const kind = cellText(k['Kind']) === 'print' ? 'print' : 'app';
            return key && KEY_RE.test(key) ? [{ CardID: num(k, 'CardID'), MemberID: num(k, 'MemberID'), Kind: kind, Ref: ref, Key: key } as KnownCard] : [];
        });
        const cancelled = pickSet(d, 'cancelled').map((c) => ({ Ref: cellText(c['Ref']), MemberID: num(c, 'MemberID') }));
        const verdict = verifyCode(b.Code, cards, cancelled, Date.now());
        if (!verdict.ok) throw new HttpException('118296', HttpStatus.NOT_ACCEPTABLE);
        const ret = await this.sessions.attend(requestID, actor, p.VoteID, verdict.card.MemberID, 'card', 'room', Number(b.Paper) === 1 ? 1 : 0, 1);
        res.json({ member: { MemberID: verdict.card.MemberID }, attendance: pickSet(ret['data'], 'attendance'), live: pickRow(ret['data'], 'live') });
    }

    @Post('/sessions/:VoteID/wait')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ wait { WaitStartedAt, WaitEndsAt } } -- no quorum at the start: the statute\'s wait begins; when it is over the lower quorum holds (WaitQuorum).' })
    @ApiNotAcceptableResponse({ description: 'The statute has no wait, waited already, or the quorum is there (118288), not open (118268), ended (118270).' })
    async wait(@RequestID() requestID: string, @Param() p: SessionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/wait => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.wait', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.wait(requestID, actor, p.VoteID),
            () => ({ summary: `Session #${String(p.VoteID)}: the statute's wait for the quorum begun`, details: {} }));
        res.json({ wait: pickRow(ret['data'], 'wait') });
    }

    @Post('/sessions/:VoteID/rounds')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ round { VoteID, SessionVoteID, ItemSeq, RoundNo, EndsAt, Present, Room, Online, Proxies, PaperVoters, Quorum, Reduced } } -- the chair puts an item to a vote for a few minutes; the voters frozen (those present now and the proxies they hold); a push "Glasanje je otvoreno" to them.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42273), another round is open (118273), no quorum (118274), the item / minutes (118275), a repeat (118276), not open (118268), ended (118270).' })
    async roundOpen(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionRoundDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/rounds => validationOK' });
        const actor = uid(res);
        const reason = b.Reason ?? 'first';
        const options = b.Options && b.Options.length ? b.Options.map((o) => o.trim()) : null;
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.round-open', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.roundOpen(requestID, actor, p.VoteID, b.ItemID, b.Minutes, reason, options, Number(b.Seats ?? 0)),
            (r) => {
                const x = pickRow(r['data'], 'round') ?? {};
                return { summary: `Session #${String(p.VoteID)}: item ${cellText(x['ItemSeq'])} round ${cellText(x['RoundNo'])} opened (#${cellText(x['VoteID'])}) for ${String(b.Minutes)} min, ${String(num(x, 'Present'))} present`,
                    details: { itemID: b.ItemID, roundID: num(x, 'VoteID'), roundNo: num(x, 'RoundNo'), reason, minutes: b.Minutes, present: num(x, 'Present') } };
            });
        const round = pickRow(ret['data'], 'round') ?? {};
        this.notify.alerts(requestID, ret, num(round, 'VoteID'));
        res.json({ round });
    }

    @Post('/sessions/:VoteID/proxies')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', 1, { limits: { fileSize: MAX_FILE_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ proxy { ProxyID, PrincipalMemberID, HolderMemberID } } -- multipart: Principal, Holder and files (ONE: the signed paper, a PDF or a picture). Only where the statute allows proxies, within its limit per person.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42275), a file (117985), storage (117986), the statute allows none (118283), the limit (118284), who for whom (118285), the paper (118286), ended (118270).' })
    async proxyAdd(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionProxyDto, @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/proxies => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.proxy-add', targetType: 'vote', targetID: p.VoteID },
            () => this.storeThenApply(requestID, files, 'proxy', (f, apply) => this.sessions.proxyAdd(requestID, actor, p.VoteID, b.Principal, b.Holder, f, apply), '118286'),
            (r) => ({ summary: `Session #${String(p.VoteID)}: proxy #${String(num(pickRow(r['data'], 'proxy'), 'ProxyID'))} added`, details: { proxyID: num(pickRow(r['data'], 'proxy'), 'ProxyID') } }));
        res.json({ proxy: pickRow(ret['data'], 'proxy') });
    }

    @Post('/sessions/:VoteID/postpone')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ session { VoteID, Status postponed } } -- no quorum even after the statute\'s wait (or another reason): the session is postponed; a new one is called with RepeatOf.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42277), the session has voted already or a round is open (118273), ended (118270).' })
    async postpone(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionPostponeDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/postpone => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.postpone', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.postpone(requestID, actor, p.VoteID, b.Reason),
            () => ({ summary: `Session #${String(p.VoteID)} postponed`, details: {} }));
        res.json({ session: pickRow(ret['data'], 'session') });
    }

    @Post('/sessions/:VoteID/end')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ session { VoteID, FinishedAt } } -- the chair closes the session; the chain\'s `ended` event names every round\'s closing hash.' })
    @ApiNotAcceptableResponse({ description: 'A round or its paper is still open (118273), not open (118268), ended (118270).' })
    async end(@RequestID() requestID: string, @Param() p: SessionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/end => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.end', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.end(requestID, actor, p.VoteID),
            () => ({ summary: `Session #${String(p.VoteID)} ended`, details: {} }));
        res.json({ session: pickRow(ret['data'], 'session') });
    }

    // ---------------------------------------------------------------------------------------------------- the minutes

    @Put('/sessions/:VoteID/minutes')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ minutes { VoteID, SavedAt } } -- the recorder\'s text (the app\'s draft, edited); after the session ends, until the lock.' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42276), the session has not ended / the minutes are locked (118289).' })
    async minutesSave(@RequestID() requestID: string, @Param() p: SessionIdParam, @Body() b: SessionMinutesDto, @Res() res: Response): Promise<void> {
        // NEVER LOG THE TEXT: the line below names the route only
        this.logger.log({ requestID, message: '|router PUT sessions/:id/minutes => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.minutes-save', targetType: 'vote', targetID: p.VoteID },
            () => this.sessions.minutesSave(requestID, actor, p.VoteID, b.Text),
            () => ({ summary: `Session #${String(p.VoteID)}: the minutes saved (${String(b.Text.length)} characters)`, details: { length: b.Text.length } }));
        res.json({ minutes: pickRow(ret['data'], 'minutes') });
    }

    @Get('/sessions/:VoteID/minutes/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The minutes as a PDF: the saved text (or the app\'s draft, marked NACRT), then the list of those present as its attachment. Audited.' })
    async minutesPdf(@RequestID() requestID: string, @Param() p: SessionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET sessions/:id/minutes/pdf => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.minutes-export', targetType: 'vote', targetID: p.VoteID },
            async () => {
                const sets = setsOf((await this.sessions.get(requestID, actor, p.VoteID))['data']);
                const session = sets['session'][0] ?? {};
                const saved = cellText(sets['minutes'][0]?.['Text']);
                const present = presentLines(sets);
                const file = await renderMinutesPdf(this.pdfs, { session, text: saved || minutesDraft(sets), draft: !saved, present, today: zagrebToday() });
                return { file, session, draft: !saved, present: present.length };
            },
            (r) => ({ summary: `Session #${String(p.VoteID)}: the minutes' PDF${r.draft ? ' (draft)' : ''}`, details: { draft: r.draft ? 1 : 0, present: r.present } }));
        sendPdf(res, out.file, minutesPdfName(out.session));
    }

    @Post('/sessions/:VoteID/minutes/scan')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', 1, { limits: { fileSize: MAX_FILE_BYTES + 1, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ minutes { VoteID, ScanFileName, ScanSha256 } } -- the signed minutes\' scan (ONE file: a PDF or a picture); a new one replaces it until the lock.' })
    @ApiNotAcceptableResponse({ description: 'A file (117985), storage (117986), the text not saved / locked (118289), the scan (118290).' })
    async minutesScan(@RequestID() requestID: string, @Param() p: SessionIdParam, @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/minutes/scan => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.minutes-scan', targetType: 'vote', targetID: p.VoteID },
            () => this.storeThenApply(requestID, files, 'minutes', (f, apply) => this.sessions.minutesScan(requestID, actor, p.VoteID, f, apply), '117985'),
            () => ({ summary: `Session #${String(p.VoteID)}: the signed minutes' scan kept`, details: {} }));
        res.json({ minutes: pickRow(ret['data'], 'minutes') });
    }

    @Get('/sessions/:VoteID/minutes/scan')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The signed minutes\' scan, streamed inline (X-Sha256), for the board and the desk.' })
    async minutesScanGet(@RequestID() requestID: string, @Param() p: SessionIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET sessions/:id/minutes/scan => validationOK' });
        const f = pickRow((await this.sessions.minutesFile(requestID, uid(res), p.VoteID))['data'], 'file');
        await this.stream(requestID, f, res, 'zapisnik');
    }

    @Post('/sessions/:VoteID/minutes/lock')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ minutes { VoteID, TextSha256, ScanSha256, LockedAt, LockedHash }, filings [{ FilingID, Kind, ItemID, Article, DueOn, Text }] } -- LOCKED: the text\'s and the scan\'s fingerprints in the chain; what must go to the county office kept as a list (Zakon o udrugama čl. 19, 27). The app sends nothing.' })
    @ApiNotAcceptableResponse({ description: 'The text not saved / locked already (118289), no signed scan (118290), a filing\'s item (118293).' })
    async minutesLock(@RequestID() requestID: string, @Param() p: SessionIdParam, @Query() q: VoteLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST sessions/:id/minutes/lock => validationOK' });
        const actor = uid(res);
        const lang = langOf(q.Lang);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'session.minutes-lock', targetType: 'vote', targetID: p.VoteID },
            async () => {
                const sets = setsOf((await this.sessions.get(requestID, actor, p.VoteID))['data']);
                const s = sets['session'][0] ?? {};
                const items = itemResults({ items: sets['items'], rounds: sets['rounds'], roundProposals: sets['roundProposals'], roundOptions: sets['roundOptions'] }, cellText(s['TieRule']));
                const filings = filingsFor({ regular: num(s, 'Regular'), sessionDay: sessionDayOf(s), items: sets['items'], adopted: items.map((i) => ({ ItemID: i.ItemID, Adopted: i.Adopted })) });
                return this.sessions.minutesLock(requestID, actor, p.VoteID, filings);
            },
            (r) => ({ summary: `Session #${String(p.VoteID)}: the minutes locked, ${String(pickSet(r['data'], 'filings').length)} filing(s) for the county office`,
                details: { filings: pickSet(r['data'], 'filings').map((f) => cellText(f['Kind'])) } }));
        res.json({
            minutes: pickRow(ret['data'], 'minutes'),
            filings: pickSet(ret['data'], 'filings').map((f) => ({ ...f, Text: FILING_TEXT[cellText(f['Kind']) as FilingKind]?.[lang] ?? '' })),
        });
    }

    // ---------------------------------------------------------------------------------------------------- helpers

    /**
     * A file the proc must accept before it is stored: ask (_Apply 0, which also names the club for the key), store it under
     * assemblies/<ClubID>/, record it (_Apply 1); a refusal after the store deletes it again.
     */
    private async storeThenApply(requestID: string, files: UploadedFileShape[] | undefined, what: 'proxy' | 'minutes',
        call: (f: StoredFile | null, apply: 0 | 1) => Promise<ReturnData>, missing: string): Promise<ReturnData> {
        const f = (files ?? [])[0];
        if (!f) throw new HttpException(missing, HttpStatus.NOT_ACCEPTABLE);
        const type = f.buffer && f.size > 0 && f.size <= MAX_FILE_BYTES ? sniffFileType(f.buffer) : null;
        if (!type || !FILE_MIMES.has(type.mime)) throw new HttpException('117985', HttpStatus.NOT_ACCEPTABLE);
        const pre = pickRow((await call(null, 0))['data'], 'check') ?? {};
        if (!this.s3.isEnabled()) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
        const key = `assemblies/${String(num(pre, 'ClubID'))}/${what}-${randomUUID()}.${type.ext}`;
        if (!(await this.s3.putPrivate(key, f.buffer, type.mime, requestID))) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
        try {
            return await call({ key, name: fileNameFor(f.originalname, type.ext), mime: type.mime, size: f.size, sha256: createHash('sha256').update(f.buffer).digest('hex') }, 1);
        } catch (err) {
            await this.s3.deleteByKey(key, requestID);
            throw err;
        }
    }

    private async stream(requestID: string, f: Row | null, res: Response, fallback: string): Promise<void> {
        if (!f || !cellText(f['S3Key'])) throw new HttpException('118267', HttpStatus.FORBIDDEN);
        const stream = await this.s3.getStream(cellText(f['S3Key']), requestID);
        if (!stream) throw new HttpException('117986', HttpStatus.NOT_ACCEPTABLE);
        res.setHeader('Content-Type', cellText(f['MimeType']) || 'application/octet-stream');
        res.setHeader('Content-Disposition', attachmentHeader(cellText(f['FileName']) || fallback).replace(/^attachment/, 'inline'));
        res.setHeader('X-Sha256', cellText(f['Sha256']));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Sha256');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
        stream.pipe(res);
    }
}
