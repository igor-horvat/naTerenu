/**
 * VOTES 2: A VOTE'S HASH CHAIN AND ITS CHECK (task 81; PLAN §4.26 step 4) -- pure, no database.
 *
 * Every event of a vote (VoteChain: called, roll_changed, file_added, opened, cast, reminder, cancelled, closed, decision) carries the
 * fingerprint of the one before it:
 *   Hash = SHA-256( PrevHash | VoteID | Seq | Kind | At 'YYYY-MM-DD HH:MM:SS' | Payload )     PrevHash of Seq 1 = 64 zeros
 * VoteChainAdd (the one writer) is the SQL; chainHash below is its twin. verifyChain reads a vote's rows as VoteAuditSets gives them
 * and answers WHAT DOES NOT HOLD, one finding each:
 *   - the chain itself: a Seq missing or out of order (a removed row), a PrevHash that is not the previous Hash or a Hash that is not
 *     the recomputed one (a changed row), an event where none may be (an added row: a cast before the opening or after the close, a
 *     second opening or close);
 *   - the vote's rules and times against its call (Secret, Binding, Majority, Quorum, StartsAt, EndsAt as the `called` event froze
 *     them), and every event in its time: no cast at or after the end, no opening or cast before the start, no close before the end;
 *   - the tables against the chain: the content locked at the opening (Votes.ContentHash = SHA-256 of the `opened` payload; the
 *     proposals, options, files and roll as it says), every cast (VoteCasts row <-> its `cast` event, member, receipt, as whom), a
 *     public vote's ballots against the choices its cast events carry, a secret box with one row per cast and proposal;
 *   - the close: the casts, the eligible, the counts, the box's hash and the receipts' hash in the `closed` event recomputed from the
 *     rows -- after the close, a ballot changed, added or removed in the box is found;
 *   - the anchors outside the chain: the decision register's text names the `closed` event's hash (decisionText); any hash a member
 *     kept from their receipt (`expect`) must be in the chain.
 * WHAT IT CANNOT FIND (PLAN §4.26 "Limits"): somebody with the database who rewrites a whole chain consistently, before anybody kept
 * a hash outside it; a secret ballot changed while the vote runs (the box is hashed only at the close).
 * Used by GET /votes/:id/chain (the board, once the vote is counted or cancelled) and bin/CheckVoteChain.js (on the server).
 *
 * TASK 82 (PLAN §4.27): A ROUND of a session (Votes.Mode 'round') is a vote of its own with these differences: a paper ballot typed
 * at the desk (CastAs 'paper') may come after the round's minutes, the close may come before the end when every phone voter has
 * voted (`Early` 1), and its close carries who could vote (Present, Voters, PaperVoters: = its AssemblyRounds row and its frozen
 * voters) and a secret round's confirmed paper totals (PaperCounts = the desk's confirmed entry). A SESSION (Mode 'session') has
 * no ballots: verifySession checks its own events (the agenda and the roll at the opening, attendance, proxies with their paper's
 * SHA-256, the rounds it opened, the end naming every round's close hash -- a round changed later is found from the session too --
 * and the minutes' text and scan against the locked hashes).
 */
import { createHash } from 'crypto';

import { pickRow, pickSet } from '../../../common/database/resultSets';

export const ZERO_HASH = '0'.repeat(64);
export const CHAIN_KINDS = ['called', 'roll_changed', 'file_added', 'opened', 'cast', 'reminder', 'cancelled', 'closed', 'decision'] as const;
/** Task 82: a session's own events (no cast, no close: its rounds are votes of their own). */
export const SESSION_KINDS = ['called', 'roll_changed', 'file_added', 'officers', 'opened', 'attendance', 'proxy', 'waited', 'round_opened',
    'postponed', 'cancelled', 'ended', 'minutes', 'decision'] as const;
export type ChainKind = (typeof CHAIN_KINDS)[number];

export const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

/** VoteChainAdd's hash, exactly. */
export function chainHash(prev: string, voteID: number, seq: number, kind: string, at: string, payload: string): string {
    return sha256([prev, String(voteID), String(seq), kind, at, payload].join('|'));
}

type Row = Record<string, unknown>;
const num = (v: unknown): number => Number(v ?? 0);
const str = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v as number));

export interface AuditSets {
    vote: Row | null;
    chain: Row[];
    casts: Row[];
    ballots: Row[];
    box: Row[];
    roll: Row[];
    proposals: Row[];
    options: Row[];
    files: Row[];
    decision: Row[];
    /** task 82, a round: its AssemblyRounds row, its frozen voters, a secret round's confirmed paper totals */
    round?: Row | null;
    voters?: Row[];
    paper?: Row[];
    /** task 82, a session: its rules, agenda, attendance, proxies, rounds and minutes */
    assembly?: Row | null;
    items?: Row[];
    attendance?: Row[];
    proxies?: Row[];
    rounds?: Row[];
    minutes?: Row[];
}

const SET_NAMES = ['chain', 'casts', 'ballots', 'box', 'roll', 'proposals', 'options', 'files', 'decision', 'voters', 'paper', 'items',
    'attendance', 'proxies', 'rounds', 'minutes'] as const;
const ROW_NAMES = ['vote', 'round', 'assembly'] as const;

/**
 * The sets VoteAuditSets gives, as verifyChain reads them: from a proc's answer (an array of result sets, the API's and
 * bin/CheckVoteChain.js's) or from a map of named sets (the specs').
 */
export function auditSetsOf(d: unknown): AuditSets {
    const named = !Array.isArray(d) && d !== null && typeof d === 'object' ? (d as Record<string, unknown>) : null;
    const set = (name: string): Row[] => {
        if (!named) return pickSet(d, name);
        const v = named[name];
        return Array.isArray(v) ? (v as Row[]) : [];
    };
    const row = (name: string): Row | null => (named ? set(name)[0] ?? null : pickRow(d, name));
    const out = {} as Record<string, unknown>;
    for (const n of SET_NAMES) out[n] = set(n);
    for (const n of ROW_NAMES) out[n] = row(n);
    return out as unknown as AuditSets;
}

export interface Finding { Seq: number; Code: string; Detail: string }

export const FINDING_TEXT: Record<string, { hr: string; en: string }> = {
    empty: { hr: 'Glasanje nema lanca.', en: 'The vote has no chain.' },
    seq: { hr: 'Nedostaje ili je premješten zapis lanca.', en: 'A chain record is missing or out of order.' },
    prev: { hr: 'Zapis ne nosi otisak prethodnog.', en: 'A record does not carry the previous one\'s fingerprint.' },
    hash: { hr: 'Zapis je izmijenjen: otisak se ne slaže.', en: 'A record was changed: its fingerprint does not match.' },
    kind: { hr: 'Zapis koji ne smije biti na tom mjestu.', en: 'A record that may not stand there.' },
    payload: { hr: 'Sadržaj zapisa nije ispravan.', en: 'A record\'s content is not valid.' },
    content_hash: { hr: 'Otisak sadržaja glasanja ne slaže se s otvaranjem.', en: 'The vote\'s content fingerprint does not match its opening.' },
    content: { hr: 'Prijedlozi, prilozi ili popis birača promijenjeni su nakon otvaranja.', en: 'The proposals, files or roll changed after the opening.' },
    rules: { hr: 'Pravila ili vrijeme glasanja ne slažu se s raspisivanjem.', en: 'The vote\'s rules or times do not match its call.' },
    time: { hr: 'Zapis s vremenom izvan trajanja glasanja.', en: 'A record timed outside the vote\'s time.' },
    cast: { hr: 'Predani glas ne slaže se s lancem.', en: 'A cast does not match the chain.' },
    ballot: { hr: 'Javni listić ne slaže se s lancem.', en: 'A public ballot does not match the chain.' },
    box: { hr: 'Tajna glasačka kutija ne slaže se s brojem predanih glasova.', en: 'The secret box does not match the number of casts.' },
    closed: { hr: 'Zatvaranje ne slaže se s glasovima u bazi.', en: 'The close does not match the votes in the database.' },
    anchor: { hr: 'Otisak zapisan izvan lanca nije u lancu.', en: 'A fingerprint kept outside the chain is not in it.' },
    round: { hr: 'Broj prisutnih ili glasača kruga ne slaže se s otvaranjem kruga.', en: 'The round\'s present or voters do not match its opening.' },
    voters: { hr: 'Glas predan na način koji glasaču kruga nije bio dopušten.', en: 'A vote cast in a way the round\'s voter was not allowed.' },
    paper: { hr: 'Papirnati zbroj ne slaže se s potvrđenim unosom.', en: 'The paper totals do not match the confirmed entry.' },
    attendance: { hr: 'Prisutnost ne slaže se s lancem sjednice.', en: 'The attendance does not match the session\'s chain.' },
    proxy: { hr: 'Punomoć ne slaže se s lancem sjednice.', en: 'A proxy does not match the session\'s chain.' },
    session_round: { hr: 'Krug glasanja ne slaže se s lancem sjednice.', en: 'A voting round does not match the session\'s chain.' },
    session_round_hash: { hr: 'Zatvaranje kruga promijenjeno je nakon kraja sjednice.', en: 'A round\'s close changed after the session ended.' },
    minutes: { hr: 'Zapisnik ili njegov potpisani sken ne slažu se sa zaključavanjem.', en: 'The minutes or their signed scan do not match the lock.' },
};

interface Choice { ProposalID: number; Answer: string; Picks: number[] | null }

function parseJson(text: string): unknown {
    try { return JSON.parse(text) as unknown; } catch { return undefined; }
}
function picksOf(v: unknown): number[] | null {
    if (v === null || v === undefined || v === '') return null;
    const arr = typeof v === 'string' ? parseJson(v) : v;
    return Array.isArray(arr) ? arr.map((x) => Number(x)) : null;
}
const choiceKey = (c: Choice): string => `${c.ProposalID}:${c.Answer}:${c.Picks ? c.Picks.join(',') : ''}`;

/** A ballot row's line in the box's hash (VoteFinishApply: CONCAT_WS(':', key, ProposalID, Answer, IFNULL(Picks text, ''))). */
const boxLine = (key: string, r: Row): string => [key, String(num(r['ProposalID'])), str(r['Answer']), str(r['Picks'])].join(':');

/** The box's hash as VoteFinishApply makes it: a secret vote by BallotKey, a public one by member and proposal. */
export function boxHash(secret: boolean, ballots: readonly Row[], box: readonly Row[]): string {
    const lines = secret
        ? [...box].sort((a, b) => (str(a['BallotKey']) < str(b['BallotKey']) ? -1 : str(a['BallotKey']) > str(b['BallotKey']) ? 1 : 0))
            .map((r) => boxLine(str(r['BallotKey']), r))
        : [...ballots].sort((a, b) => num(a['MemberID']) - num(b['MemberID']) || num(a['ProposalID']) - num(b['ProposalID']))
            .map((r) => boxLine(String(num(r['MemberID'])), r));
    return sha256(lines.join('\n'));
}

/** The receipts' hash as VoteFinishApply makes it: sorted, joined by ','. */
export const receiptsHash = (receipts: readonly string[]): string => sha256([...receipts].sort().join(','));

/** The counts as VoteCountFill makes them: 'p:answer:0' per ballot, 'p:pick:option' per pick. */
export function countsOf(rows: readonly Row[]): Map<string, number> {
    const m = new Map<string, number>();
    const add = (k: string): void => { m.set(k, (m.get(k) ?? 0) + 1); };
    for (const r of rows) {
        const p = num(r['ProposalID']);
        const a = str(r['Answer']);
        add(`${p}:${a}:0`);
        if (a === 'option') for (const o of picksOf(r['Picks']) ?? []) add(`${p}:pick:${o}`);
    }
    return m;
}
function countsFromPayload(v: unknown): Map<string, number> | null {
    if (!Array.isArray(v)) return null;
    const m = new Map<string, number>();
    for (const row of v) {
        if (!Array.isArray(row) || row.length !== 4) return null;
        m.set(`${num(row[0])}:${str(row[1])}:${num(row[2])}`, num(row[3]));
    }
    return m;
}
const sameMap = (a: Map<string, number>, b: Map<string, number>): boolean =>
    a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

export interface VerifyOptions {
    /** hashes kept outside the database (a member's receipt screen, a printout): each must be a Hash of the chain */
    expect?: readonly string[];
}

type Find = (Seq: number, Code: string, Detail: string) => void;

/** Every Seq in its place, every PrevHash the previous Hash, every Hash recomputed. */
function checkLinks(chain: readonly Row[], voteID: number, find: Find): void {
    let prev = ZERO_HASH;
    chain.forEach((e, i) => {
        const seq = num(e['Seq']);
        if (seq !== i + 1) find(seq, 'seq', `expected ${i + 1}`);
        if (str(e['PrevHash']) !== prev) find(seq, 'prev', 'PrevHash is not the previous Hash');
        const h = chainHash(str(e['PrevHash']), voteID, seq, str(e['Kind']), str(e['At']), str(e['Payload']));
        if (h !== str(e['Hash'])) find(seq, 'hash', 'recomputed hash differs');
        prev = str(e['Hash']);
    });
}

/** The anchors kept outside the chain: each must be a Hash of it. */
function checkExpect(chain: readonly Row[], expect: readonly string[] | undefined, find: Find): void {
    const hashes = new Set(chain.map((e) => str(e['Hash'])));
    for (const h of expect ?? []) if (!hashes.has(h.trim().toLowerCase())) find(0, 'anchor', `expected hash ${h.slice(0, 12)}…`);
}

const fileLine = (f: Row): string => `${num(f['FileID'])}:${str(f['Sha256'])}:${num(f['SizeBytes'])}:${str(f['FileName'])}`;
const rollLine = (r: Row): string => `${num(r['MemberID'])}:${num(r['Eligible'])}:${str(r['Reason'])}:${str(r['Casts'])}`;
const rollOf = (c: unknown[][] | undefined): string => (c ?? []).map((r) => `${num(r[0])}:${num(r[1])}:${str(r[2])}:${str(r[3])}`).join('|');
const tableRoll = (roll: readonly Row[]): string => [...roll].sort((a, b) => num(a['MemberID']) - num(b['MemberID'])).map(rollLine).join('|');
const tableFiles = (files: readonly Row[]): string => [...files].sort((a, b) => num(a['FileID']) - num(b['FileID'])).map(fileLine).join('|');

/** THE CHECK OF ONE VOTE, from its first event to its last. No finding = the chain and the tables agree. */
export function verifyChain(s: AuditSets, opts: VerifyOptions = {}): Finding[] {
    if (str(s.vote?.['Mode']) === 'session') return verifySession(s, opts);
    const out: Finding[] = [];
    const find = (Seq: number, Code: string, Detail: string): void => { out.push({ Seq, Code, Detail }); };
    const voteID = num(s.vote?.['VoteID']);
    const secret = num(s.vote?.['Secret']) === 1;
    const isRound = str(s.vote?.['Mode']) === 'round';
    const chain = [...s.chain].sort((a, b) => num(a['Seq']) - num(b['Seq']));
    if (!chain.length) { find(0, 'empty', 'no events'); return out; }

    // 1. the links
    checkLinks(chain, voteID, find);

    // 2. what may stand where
    const kinds = chain.map((e) => str(e['Kind']));
    const at = (k: string): number[] => kinds.flatMap((x, i) => (x === k ? [i] : []));
    if (kinds[0] !== 'called') find(num(chain[0]['Seq']), 'kind', 'the first event is not the call');
    for (const k of ['called', 'opened', 'closed', 'cancelled', 'decision']) {
        for (const i of at(k).slice(1)) find(num(chain[i]['Seq']), 'kind', `a second ${k}`);
    }
    const opened = at('opened')[0] ?? -1;
    const closed = at('closed')[0] ?? -1;
    const cancelled = at('cancelled')[0] ?? -1;
    if (opened >= 0 && cancelled >= 0 && cancelled < opened) find(num(chain[opened]['Seq']), 'kind', 'opened after the cancel');
    if (closed >= 0 && (opened < 0 || closed < opened)) find(num(chain[closed]['Seq']), 'kind', 'closed before the opening');
    if (closed >= 0 && cancelled >= 0) find(num(chain[cancelled]['Seq']), 'kind', 'both cancelled and closed');
    chain.forEach((e, i) => {
        const k = kinds[i];
        const seq = num(e['Seq']);
        if (k === 'cast' && (opened < 0 || i < opened)) find(seq, 'kind', 'a cast before the opening');
        if (k === 'cast' && closed >= 0 && i > closed) find(seq, 'kind', 'a cast after the close');
        if (k === 'cast' && cancelled >= 0 && i > cancelled) find(seq, 'kind', 'a cast after the cancel');
        if ((k === 'roll_changed' || k === 'file_added') && opened >= 0 && i > opened) find(seq, 'kind', `${k} after the opening`);
        if (k === 'decision' && (closed < 0 || i < closed)) find(seq, 'kind', 'a decision before the close');
        if (closed >= 0 && i > closed && k !== 'decision') find(seq, 'kind', `${k} after the close`);
        if (!(CHAIN_KINDS as readonly string[]).includes(k)) find(seq, 'kind', `unknown kind ${k}`);
        if (typeof parseJson(str(e['Payload'])) !== 'object') find(seq, 'payload', 'not JSON');
    });

    // 2b. the rules and the times frozen at the call (an administrator who moves the end to let a late ballot in is found here)
    const call = parseJson(str(chain[0]['Payload'])) as { Rules?: Row } | undefined;
    const rules = call && typeof call === 'object' ? call.Rules : undefined;
    if (kinds[0] === 'called' && rules && s.vote) {
        for (const k of ['Secret', 'Binding', 'Majority', 'Quorum', 'StartsAt', 'EndsAt']) {
            if (k in s.vote && str(rules[k]) !== str(s.vote[k])) find(num(chain[0]['Seq']), 'rules', k);
        }
        if (isRound && 'Present' in rules && num(rules['Present']) !== num(s.round?.['Present'])) find(num(chain[0]['Seq']), 'round', 'Present at the call');
        const starts = str(rules['StartsAt']);
        const ends = str(rules['EndsAt']);
        const closedEarly = isRound && closed >= 0 && num((parseJson(str(chain[closed]['Payload'])) as Row | undefined)?.['Early']) === 1;
        chain.forEach((e, i) => {
            const k = kinds[i];
            const when = str(e['At']);
            // a round's paper ballot is typed at the desk after the minutes too (the round closes when the paper is done)
            const paper = isRound && k === 'cast' && str((parseJson(str(e['Payload'])) as Row | undefined)?.['CastAs']) === 'paper';
            if (ends && k === 'cast' && !paper && when >= ends) find(num(e['Seq']), 'time', 'a cast at or after the end');
            if (starts && (k === 'opened' || k === 'cast') && when < starts) find(num(e['Seq']), 'time', `${k} before the start`);
            if (ends && k === 'closed' && when < ends && !closedEarly) find(num(e['Seq']), 'time', 'closed before the end');
        });
    }

    // 3. the content locked at the opening
    if (opened >= 0) {
        const e = chain[opened];
        const payload = str(e['Payload']);
        if (sha256(payload) !== str(s.vote?.['ContentHash'])) find(num(e['Seq']), 'content_hash', 'Votes.ContentHash');
        const c = parseJson(payload) as { Proposals?: Row[]; Files?: Row[]; Roll?: unknown[][] } | undefined;
        if (c && typeof c === 'object') {
            const props = (c.Proposals ?? []).map((p) => ({
                ProposalID: num(p['ProposalID']), Seq: num(p['Seq']), Kind: str(p['Kind']), Title: str(p['Title']), Text: str(p['Text']),
                Seats: num(p['Seats']),
                Options: ((p['Options'] as Row[] | undefined) ?? []).map((o) => `${num(o['OptionID'])}:${num(o['Seq'])}:${str(o['Label'])}`).join('|'),
            }));
            const tableProps = [...s.proposals].sort((a, b) => num(a['Seq']) - num(b['Seq'])).map((p) => ({
                ProposalID: num(p['ProposalID']), Seq: num(p['Seq']), Kind: str(p['Kind']), Title: str(p['Title']), Text: str(p['Text']),
                Seats: num(p['Seats']),
                Options: s.options.filter((o) => num(o['ProposalID']) === num(p['ProposalID'])).sort((a, b) => num(a['Seq']) - num(b['Seq']))
                    .map((o) => `${num(o['OptionID'])}:${num(o['Seq'])}:${str(o['Label'])}`).join('|'),
            }));
            if (JSON.stringify(props) !== JSON.stringify(tableProps)) find(num(e['Seq']), 'content', 'proposals or options');
            if ((c.Files ?? []).map(fileLine).join('|') !== tableFiles(s.files)) find(num(e['Seq']), 'content', 'files');
            if (rollOf(c.Roll) !== tableRoll(s.roll)) find(num(e['Seq']), 'content', 'roll');
        }
    }

    // 4. every cast <-> its event; a public vote's ballots <-> the choices its event carries
    const castEvents = chain.filter((e) => str(e['Kind']) === 'cast');
    const castBySeq = new Map(s.casts.map((k) => [num(k['ChainSeq']), k]));
    const ballotsOf = (memberID: number): string[] => s.ballots.filter((b) => num(b['MemberID']) === memberID)
        .map((b) => choiceKey({ ProposalID: num(b['ProposalID']), Answer: str(b['Answer']), Picks: picksOf(b['Picks']) })).sort();
    for (const e of castEvents) {
        const seq = num(e['Seq']);
        const p = parseJson(str(e['Payload'])) as { MemberID?: unknown; Receipt?: unknown; CastAs?: unknown; Choices?: Row[] } | undefined;
        const k = castBySeq.get(seq);
        if (!p || !k) { find(seq, 'cast', 'a cast event without its VoteCasts row'); continue; }
        if (num(p.MemberID) !== num(k['MemberID']) || str(p.Receipt) !== str(k['Receipt']) || str(p.CastAs) !== str(k['CastAs'])) {
            find(seq, 'cast', 'member, receipt or as whom differ');
        }
        if (secret) {
            if (p.Choices !== undefined) find(seq, 'cast', 'a secret cast event names choices');
        } else {
            const want = (p.Choices ?? []).map((c) => choiceKey({ ProposalID: num(c['ProposalID']), Answer: str(c['Answer']), Picks: picksOf(c['Picks']) })).sort();
            if (want.join('|') !== ballotsOf(num(k['MemberID'])).join('|')) find(seq, 'ballot', `member #${num(k['MemberID'])}`);
        }
    }
    const eventSeqs = new Set(castEvents.map((e) => num(e['Seq'])));
    for (const k of s.casts) if (!eventSeqs.has(num(k['ChainSeq']))) find(num(k['ChainSeq']), 'cast', 'a VoteCasts row without its event');
    if (!secret) {
        const castMembers = new Set(s.casts.map((k) => num(k['MemberID'])));
        for (const b of s.ballots) if (!castMembers.has(num(b['MemberID']))) find(0, 'ballot', `a ballot of member #${num(b['MemberID'])} who has no cast`);
        if (s.box.length) find(0, 'box', 'a public vote with rows in the secret box');
    } else {
        if (s.ballots.length) find(0, 'ballot', 'a secret vote with named ballots');
        const perCast = s.proposals.length;
        if (closed >= 0 && s.box.length !== s.casts.length * perCast) find(0, 'box', `${s.box.length} rows for ${s.casts.length} casts`);
        if (closed < 0 && s.box.length > s.casts.length * perCast) find(0, 'box', `${s.box.length} rows for ${s.casts.length} casts`);
    }

    // 5. the close
    if (closed >= 0) {
        const e = chain[closed];
        const seq = num(e['Seq']);
        const p = parseJson(str(e['Payload'])) as { Casts?: unknown; Eligible?: unknown; Secret?: unknown; Counts?: unknown; BoxHash?: unknown; ReceiptsHash?: unknown } | undefined;
        if (!p) {
            find(seq, 'payload', 'closed');
        } else {
            if (num(p.Casts) !== s.casts.length) find(seq, 'closed', `Casts ${num(p.Casts)} != ${s.casts.length}`);
            const eligible = s.roll.filter((r) => num(r['Eligible']) === 1).length;
            if (num(p.Eligible) !== eligible) find(seq, 'closed', `Eligible ${num(p.Eligible)} != ${eligible}`);
            if ((num(p.Secret) === 1) !== secret) find(seq, 'closed', 'Secret');
            const counted = countsFromPayload(p.Counts);
            if (!counted || !sameMap(counted, countsOf(secret ? s.box : s.ballots))) find(seq, 'closed', 'Counts');
            if (str(p.BoxHash) !== boxHash(secret, s.ballots, s.box)) find(seq, 'closed', 'BoxHash');
            if (str(p.ReceiptsHash) !== receiptsHash(s.casts.map((k) => str(k['Receipt'])))) find(seq, 'closed', 'ReceiptsHash');
            if (isRound) checkRoundClose(s, p as Row, seq, secret, find);
        }
    }
    if (isRound) checkRoundVoters(s, find);

    // 6. anchors outside the chain
    checkExpect(chain, opts.expect, find);
    const d = s.decision[0];
    if (d) {
        const closedHash = closed >= 0 ? str(chain[closed]['Hash']) : '';
        if (!closedHash || !str(d['Text']).includes(closedHash)) find(0, 'anchor', 'the register\'s entry does not name the close\'s hash');
        const de = at('decision')[0];
        const dp = de === undefined ? undefined : parseJson(str(chain[de]['Payload'])) as { DecisionID?: unknown } | undefined;
        if (!dp || num(dp.DecisionID) !== num(d['DecisionID'])) find(de === undefined ? 0 : num(chain[de]['Seq']), 'anchor', 'the decision event');
    }
    return out;
}

/** A round's close against its AssemblyRounds row, its frozen voters and a secret round's confirmed paper totals. */
function checkRoundClose(s: AuditSets, p: Row, seq: number, secret: boolean, find: Find): void {
    const r = s.round ?? {};
    const voters = s.voters ?? [];
    const v = (p['Voters'] ?? {}) as Row;
    if (num(p['Present']) !== num(r['Present']) || num(p['Present']) !== voters.length) find(seq, 'round', `Present ${num(p['Present'])}`);
    if (num(v['Room']) !== num(r['Room']) || num(v['Online']) !== num(r['Online']) || num(v['Proxies']) !== num(r['Proxies'])) find(seq, 'round', 'Voters');
    if (num(v['Proxies']) !== voters.filter((x) => str(x['Via']) === 'proxy').length) find(seq, 'round', 'Proxies');
    if (num(p['PaperVoters']) !== num(r['PaperVoters']) || num(p['PaperVoters']) !== voters.filter((x) => num(x['Paper']) === 1).length) {
        find(seq, 'round', 'PaperVoters');
    }
    if (!str(r['PaperDoneAt'])) find(seq, 'round', 'closed before the paper was done');
    if (num(p['Early']) === 1) {
        const cast = new Set(s.casts.map((k) => num(k['MemberID'])));
        if (voters.some((x) => num(x['Paper']) === 0 && !cast.has(num(x['MemberID'])))) find(seq, 'round', 'closed early with a phone voter not voted');
    }
    const confirmed = (s.paper ?? [])[0];
    if (secret) {
        const want = confirmed ? countsFromPayload(parseJson(str(confirmed['ChoicesKey']))) : new Map<string, number>();
        const got = countsFromPayload(p['PaperCounts']);
        if (!want || !got || !sameMap(want, got)) find(seq, 'paper', 'PaperCounts');
        if (num(p['PaperBallots']) !== num(confirmed?.['Ballots']) || num(p['PaperInvalid']) !== num(confirmed?.['Invalid'])) find(seq, 'paper', 'PaperBallots');
        if (!confirmed && num(r['PaperVoters']) > 0) find(seq, 'paper', 'a secret round with paper voters and no confirmed totals');
    } else if (confirmed || num(p['PaperBallots']) !== 0) {
        find(seq, 'paper', 'paper totals in a public round');
    }
}

/** Every cast of a round by one of its frozen voters, in the way that voter could vote (phone, the proxy's holder, paper). */
function checkRoundVoters(s: AuditSets, find: Find): void {
    const voters = new Map((s.voters ?? []).map((x) => [num(x['MemberID']), x]));
    for (const k of s.casts) {
        const x = voters.get(num(k['MemberID']));
        const as = str(k['CastAs']);
        if (!x) { find(num(k['ChainSeq']), 'voters', `member #${num(k['MemberID'])} was not a voter of the round`); continue; }
        const paper = num(x['Paper']) === 1;
        const proxy = str(x['Via']) === 'proxy';
        const ok = paper ? as === 'paper' : proxy ? as === 'proxy' : as === 'self' || as === 'guardian';
        if (!ok) find(num(k['ChainSeq']), 'voters', `member #${num(k['MemberID'])} as ${as}`);
    }
}

/** An item of the agenda as a line, from the content's JSON or the AssemblyItems row (Options a JSON text there). */
function itemLine(i: Row): string {
    const raw = i['Options'];
    const opts = typeof raw === 'string' ? parseJson(raw) : raw;
    return JSON.stringify([num(i['ItemID']), num(i['Seq']), str(i['Title']), str(i['Text']), num(i['Decides']), str(i['TypeCode']), str(i['Majority']),
        num(i['Secret']), str(i['Kind']), num(i['Seats']), Array.isArray(opts) ? opts.map((o) => str(o)) : [], num(i['Represents'])]);
}

/**
 * THE CHECK OF A SESSION (task 82): its links; its events in their order; the rules and the agenda frozen at the call and the
 * opening (Votes.ContentHash); every attendance row as its last event says; every proxy as its events (its paper's SHA-256); the
 * rounds it opened; the end's list of every round's close hash against the rounds now (`session_round_hash`); the minutes' text
 * and scan against the `minutes` event and the lock.
 */
export function verifySession(s: AuditSets, opts: VerifyOptions = {}): Finding[] {
    const out: Finding[] = [];
    const find: Find = (Seq, Code, Detail) => { out.push({ Seq, Code, Detail }); };
    const voteID = num(s.vote?.['VoteID']);
    const chain = [...s.chain].sort((a, b) => num(a['Seq']) - num(b['Seq']));
    if (!chain.length) { find(0, 'empty', 'no events'); return out; }
    checkLinks(chain, voteID, find);

    // what may stand where
    const kinds = chain.map((e) => str(e['Kind']));
    const seqAt = (i: number): number => num(chain[i]['Seq']);
    const first = (k: string): number => kinds.indexOf(k);
    if (kinds[0] !== 'called') find(seqAt(0), 'kind', 'the first event is not the call');
    for (const k of ['called', 'opened', 'ended', 'postponed', 'cancelled', 'minutes']) {
        kinds.forEach((x, i) => { if (x === k && i !== first(k)) find(seqAt(i), 'kind', `a second ${k}`); });
    }
    const opened = first('opened');
    const ended = first('ended');
    const stopped = [first('ended'), first('postponed'), first('cancelled')].filter((i) => i >= 0);
    if (stopped.length > 1) find(seqAt(Math.max(...stopped)), 'kind', 'ended, postponed or cancelled twice');
    const stop = stopped.length ? Math.min(...stopped) : -1;
    const payloads = chain.map((e) => parseJson(str(e['Payload'])) as Row | undefined);
    kinds.forEach((k, i) => {
        const seq = seqAt(i);
        if (!(SESSION_KINDS as readonly string[]).includes(k)) find(seq, 'kind', `unknown kind ${k}`);
        if (!payloads[i] || typeof payloads[i] !== 'object') find(seq, 'payload', 'not JSON');
        if ((k === 'attendance' || k === 'round_opened' || k === 'waited' || k === 'ended') && (opened < 0 || i < opened)) find(seq, 'kind', `${k} before the opening`);
        if ((k === 'roll_changed' || k === 'file_added') && opened >= 0 && i > opened) find(seq, 'kind', `${k} after the opening`);
        if (stop >= 0 && i > stop && k !== 'minutes' && k !== 'decision') find(seq, 'kind', `${k} after the end`);
        if (k === 'minutes' && (ended < 0 || i < ended)) find(seq, 'kind', 'the minutes before the end');
    });

    // the rules frozen at the call
    const call = payloads[0] as { Rules?: Row; Content?: Row } | undefined;
    const rules = call?.Rules;
    if (rules && s.vote) {
        for (const k of ['Secret', 'Binding', 'Majority', 'Quorum', 'StartsAt']) {
            if (k in rules && k in s.vote && str(rules[k]) !== str(s.vote[k])) find(seqAt(0), 'rules', k);
        }
        for (const k of ['Remote', 'ProxiesAllowed', 'ProxyLimit', 'TieRule', 'WaitMinutes', 'WaitQuorum']) {
            if (k in rules && s.assembly && k in s.assembly && str(rules[k]) !== str(s.assembly[k])) find(seqAt(0), 'rules', k);
        }
        const starts = str(rules['StartsAt']);
        if (starts && opened >= 0 && str(chain[opened]['At']) < starts) find(seqAt(opened), 'time', 'opened before the start');
    }

    // the agenda, the files and the roll locked at the opening
    if (opened >= 0) {
        const payload = str(chain[opened]['Payload']);
        if (sha256(payload) !== str(s.vote?.['ContentHash'])) find(seqAt(opened), 'content_hash', 'Votes.ContentHash');
        const c = payloads[opened] as { Agenda?: Row[]; Files?: Row[]; Roll?: unknown[][] } | undefined;
        if (c) {
            const agenda = (c.Agenda ?? []).map(itemLine).join('|');
            const table = [...(s.items ?? [])].sort((a, b) => num(a['Seq']) - num(b['Seq'])).map(itemLine).join('|');
            if (agenda !== table) find(seqAt(opened), 'content', 'agenda');
            if ((c.Files ?? []).map(fileLine).join('|') !== tableFiles(s.files)) find(seqAt(opened), 'content', 'files');
            if (rollOf(c.Roll) !== tableRoll(s.roll)) find(seqAt(opened), 'content', 'roll');
        }
    }

    // attendance: each member's row as their last event says
    const lastAtt = new Map<number, Row>();
    kinds.forEach((k, i) => { if (k === 'attendance' && payloads[i]) lastAtt.set(num(payloads[i]?.['MemberID']), payloads[i] as Row); });
    for (const a of s.attendance ?? []) {
        const e = lastAtt.get(num(a['MemberID']));
        const inNow = str(a['OutAt']) === '' ? 1 : 0;
        if (!e || num(e['In']) !== inNow || (inNow === 1 && (str(e['Via']) !== str(a['Via']) || num(e['Paper']) !== num(a['Paper']) || str(e['Method']) !== str(a['Method'])))) {
            find(0, 'attendance', `member #${num(a['MemberID'])}`);
        }
        lastAtt.delete(num(a['MemberID']));
    }
    for (const id of lastAtt.keys()) find(0, 'attendance', `member #${id} has events and no row`);

    // proxies: added with the paper's fingerprint; withdrawn as the row says
    const proxyEvents = new Map<number, Row[]>();
    kinds.forEach((k, i) => {
        if (k !== 'proxy' || !payloads[i]) return;
        const id = num(payloads[i]?.['ProxyID']);
        proxyEvents.set(id, [...(proxyEvents.get(id) ?? []), payloads[i] as Row]);
    });
    for (const x of s.proxies ?? []) {
        const ev = proxyEvents.get(num(x['ProxyID'])) ?? [];
        const added = ev.find((e) => str(e['Action']) === 'added');
        const withdrawn = ev.some((e) => str(e['Action']) === 'withdrawn');
        if (!added || num(added['Principal']) !== num(x['PrincipalMemberID']) || num(added['Holder']) !== num(x['HolderMemberID']) || str(added['Sha256']) !== str(x['Sha256'])) {
            find(0, 'proxy', `proxy #${num(x['ProxyID'])}`);
        }
        if (withdrawn !== (str(x['Status']) === 'withdrawn')) find(0, 'proxy', `proxy #${num(x['ProxyID'])} status`);
        proxyEvents.delete(num(x['ProxyID']));
    }
    for (const id of proxyEvents.keys()) find(0, 'proxy', `proxy #${id} has events and no row`);

    // the rounds it opened, and the end's hashes of their closes
    const rounds = new Map((s.rounds ?? []).map((r) => [num(r['VoteID']), r]));
    const openedRounds = new Set<number>();
    kinds.forEach((k, i) => {
        if (k !== 'round_opened' || !payloads[i]) return;
        const p = payloads[i] as Row;
        const r = rounds.get(num(p['RoundVoteID']));
        openedRounds.add(num(p['RoundVoteID']));
        if (!r || num(r['ItemSeq']) !== num(p['ItemSeq']) || num(r['RoundNo']) !== num(p['RoundNo'])) find(seqAt(i), 'session_round', `round #${num(p['RoundVoteID'])}`);
    });
    for (const id of rounds.keys()) if (!openedRounds.has(id)) find(0, 'session_round', `round #${id} without its opening in the session`);
    if (ended >= 0) {
        const listed = ((payloads[ended]?.['Rounds'] as unknown[][] | undefined) ?? []);
        const seen = new Set<number>();
        for (const l of listed) {
            const id = num(l[0]);
            seen.add(id);
            const r = rounds.get(id);
            if (!r || num(r['ItemSeq']) !== num(l[1]) || num(r['RoundNo']) !== num(l[2])) { find(seqAt(ended), 'session_round', `round #${id}`); continue; }
            if (str(r['ClosedHash']) !== str(l[3])) find(seqAt(ended), 'session_round_hash', `round #${id}`);
        }
        for (const id of rounds.keys()) if (!seen.has(id)) find(seqAt(ended), 'session_round', `round #${id} not in the end`);
    }

    // the minutes against the lock
    const mi = first('minutes');
    const m = (s.minutes ?? [])[0];
    if (mi >= 0) {
        const p = payloads[mi] ?? {};
        if (!m || str(p['TextSha256']) !== sha256(str(m['Text'])) || str(p['TextSha256']) !== str(m['TextSha256'])
            || str(p['ScanSha256']) !== str(m['ScanSha256']) || str(m['LockedHash']) !== str(chain[mi]['Hash'])) {
            find(seqAt(mi), 'minutes', 'text, scan or lock');
        }
    } else if (m && str(m['LockedAt'])) {
        find(0, 'minutes', 'locked with no event');
    }

    checkExpect(chain, opts.expect, find);
    return out;
}

/** The answer of GET /votes/:id/chain and the script's report: the events (no payload of a cast: it names a member) and the findings. */
export function chainReport(s: AuditSets, findings: readonly Finding[], lang: 'hr' | 'en'): Row {
    return {
        Ok: findings.length === 0 ? 1 : 0,
        Events: s.chain.length,
        LastHash: str(s.chain.length ? [...s.chain].sort((a, b) => num(b['Seq']) - num(a['Seq']))[0]['Hash'] : ''),
        ContentHash: str(s.vote?.['ContentHash']),
        Findings: findings.map((f) => ({ ...f, Text: (FINDING_TEXT[f.Code] ?? { hr: f.Code, en: f.Code })[lang] })),
        Chain: [...s.chain].sort((a, b) => num(a['Seq']) - num(b['Seq']))
            .map((e) => ({ Seq: num(e['Seq']), Kind: str(e['Kind']), At: str(e['At']), Hash: str(e['Hash']) })),
    };
}
