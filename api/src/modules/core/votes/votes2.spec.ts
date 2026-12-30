import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { type AuditSets, FINDING_TEXT, ZERO_HASH, boxHash, chainHash, chainReport, countsOf, receiptsHash, sha256, verifyChain } from './voteChain';
import { decisionText, majorityMet, neededFor, proposalLines, quorumMet, resultHead, turnoutText, voteResult } from './voteCount';
import {
    DEFAULT_BODIES, DEFAULT_DECISION_TYPES, MAJORITIES, MIN_SECRET, type ProposalInput, QUORUMS, type StatuteInput, callTimesRefusal,
    proposalsRefusal, statuteRefusal,
} from './voteRules';

const API = join(__dirname, '../../../..');
const read = (p: string): string => readFileSync(join(API, p), 'utf8');
const strip = (sql: string): string => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--([ \t][^\n]*)?$/gm, ' ');
const allProcs = (): { dir: string; name: string; sql: string }[] => readdirSync(join(API, 'mysql/proc'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql'))
        .map((f) => ({ dir: d.name, name: f.replace(/\.sql$/, ''), sql: strip(readFileSync(join(API, 'mysql/proc', d.name, f), 'utf8')) })));
const proc = (name: string): string => strip(read(`mysql/proc/Votes/${name}.sql`));
const statements = (sql: string): string[] => sql.split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
const TABLES81 = ['365_VoteProposals', '366_VoteOptions', '367_VoteFiles', '368_VoteCasts', '369_VoteBallots', '370_VoteSecretBallots', '371_VoteChain'];

type Row = Record<string, unknown>;
let seed = Number(process.env['VOTES2_SEED'] ?? Math.floor(Math.random() * 1e9));
const rand = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const int = (n: number): number => Math.floor(rand() * n);

/**
 * TASK 81 (PLAN §4.26): BINDING VOTES -- the pure rules (the chain and its check, the count with both ways of counting, the call's
 * checks), then the procs read for what the secret ballot and the chain promise (votes2.db.spec.ts runs them on a throwaway MySQL).
 *
 *   npx jest votes2      # VOTES2_SEED=n repeats a random run
 */

// ---------------------------------------------------------------------------------------------------------------------------- a vote
interface Made { s: AuditSets; receipts: string[]; closedHash: string }
const PROPS: Row[] = [
    { ProposalID: 11, Seq: 1, Kind: 'yes_no', Title: 'Godišnje izvješće', Text: '', Seats: 1 },
    { ProposalID: 12, Seq: 2, Kind: 'election', Title: 'Predsjednik', Text: 'Jedno mjesto', Seats: 1 },
];
const OPTS: Row[] = [
    { OptionID: 21, ProposalID: 12, Seq: 1, Label: 'Ana' },
    { OptionID: 22, ProposalID: 12, Seq: 2, Label: 'Ivo' },
];
const pad = (n: number): string => String(n).padStart(2, '0');
const at = (min: number, sec = 0): string => `2027-03-01 10:${pad(min)}:${pad(sec)}`;
const STARTS = at(5);
const ENDS = at(50);
/** A whole vote as the procs would leave it: called, opened, `n` casts, closed, and (optionally) its decision in the register. */
function makeVote(o: { secret: boolean; n?: number; decision?: boolean } = { secret: true }): Made {
    const voteID = 7;
    const n = o.n ?? 6;
    const roll: Row[] = Array.from({ length: 8 }, (_, i) => ({ MemberID: 100 + i, Eligible: i < 7 ? 1 : 0, Reason: i < 7 ? 'eligible' : 'category', Casts: 'self' }));
    const content = JSON.stringify({
        Proposals: PROPS.map((p) => ({ ...p, Options: OPTS.filter((x) => x.ProposalID === p['ProposalID']).map((x) => ({ OptionID: x['OptionID'], Seq: x['Seq'], Label: x['Label'] })) })),
        Files: [],
        Roll: roll.map((r) => [r['MemberID'], r['Eligible'], r['Reason'], r['Casts']]),
    });
    const rules = { Secret: o.secret ? 1 : 0, Binding: 1, Majority: 'present_half', Quorum: 'half', StartsAt: STARTS, EndsAt: ENDS };
    const chain: Row[] = [];
    const add = (kind: string, when: string, payload: string): string => {
        const prev = chain.length ? String(chain[chain.length - 1]['Hash']) : ZERO_HASH;
        const seq = chain.length + 1;
        const h = chainHash(prev, voteID, seq, kind, when, payload);
        chain.push({ Seq: seq, Kind: kind, At: when, Payload: payload, PrevHash: prev, Hash: h });
        return h;
    };
    add('called', at(1), JSON.stringify({ Rules: rules, Content: JSON.parse(content) as unknown }));
    add('opened', at(5), content);
    const casts: Row[] = [];
    const ballots: Row[] = [];
    const box: Row[] = [];
    const receipts: string[] = [];
    for (let i = 0; i < n; i++) {
        const memberID = 100 + i;
        const receipt = `A${pad(i)}B-C${pad(i)}D-E${pad(i)}F`;
        receipts.push(receipt);
        const choices = [
            { ProposalID: 11, Answer: (['for', 'for', 'against', 'abstain'] as const)[i % 4], Picks: null },
            { ProposalID: 12, Answer: 'option', Picks: [i % 3 === 0 ? 22 : 21] },
        ];
        const payload = o.secret ? JSON.stringify({ MemberID: memberID, Receipt: receipt, CastAs: 'self' })
            : JSON.stringify({ MemberID: memberID, Receipt: receipt, CastAs: 'self', Choices: choices });
        add('cast', at(10 + i), payload);
        casts.push({ MemberID: memberID, CastAs: 'self', Receipt: receipt, ChainSeq: chain.length });
        for (const c of choices) {
            const picks = c.Picks ? JSON.stringify(c.Picks) : null;
            if (o.secret) box.push({ BallotKey: sha256(`key${i}:${c.ProposalID}`).slice(0, 32), ProposalID: c.ProposalID, Answer: c.Answer, Picks: picks });
            else ballots.push({ MemberID: memberID, ProposalID: c.ProposalID, Answer: c.Answer, Picks: picks });
        }
    }
    const counted = [...countsOf(o.secret ? box : ballots)].map(([k, v]) => {
        const [p, a, x] = k.split(':');
        return [Number(p), a, Number(x), v];
    });
    const closedHash = add('closed', at(50), JSON.stringify({
        Casts: casts.length, Eligible: 7, Secret: o.secret ? 1 : 0, Counts: counted, BoxHash: boxHash(o.secret, ballots, box), ReceiptsHash: receiptsHash(receipts),
    }));
    const s: AuditSets = {
        vote: { VoteID: voteID, Status: 'called', ContentHash: sha256(content), OpenedAt: at(5), FinishedAt: at(50), ...rules },
        chain, casts, ballots, box, roll, proposals: PROPS, options: OPTS, files: [], decision: [],
    };
    if (o.decision) {
        s.decision = [{ DecisionID: 3, Year: 2027, Number: 4, Text: `... Otisak zatvaranja glasanja (SHA-256): ${closedHash}` }];
        add('decision', at(55), JSON.stringify({ DecisionID: 3, Year: 2027, Number: 4 }));
    }
    return { s, receipts, closedHash };
}
const codes = (s: AuditSets, expect?: string[]): string[] => [...new Set(verifyChain(s, { expect }).map((f) => f.Code))].sort();
/** Every hash after `from` recomputed: what somebody with the database would do after changing a row. */
function rehash(s: AuditSets, from = 0): void {
    const voteID = Number(s.vote?.['VoteID']);
    s.chain.forEach((e, i) => {
        if (i < from) return;
        const prev = i === 0 ? ZERO_HASH : String(s.chain[i - 1]['Hash']);
        e['PrevHash'] = prev;
        e['Hash'] = chainHash(prev, voteID, Number(e['Seq']), String(e['Kind']), String(e['At']), String(e['Payload']));
    });
}

describe('THE CHAIN: every event carries the fingerprint of the one before; the check finds a changed, removed or added row', () => {
    it('VoteChainAdd\'s hash, exactly: SHA-256 of PrevHash|VoteID|Seq|Kind|At|Payload, the first PrevHash 64 zeros', () => {
        expect(ZERO_HASH).toMatch(/^0{64}$/);
        expect(chainHash(ZERO_HASH, 7, 1, 'called', '2027-03-01 10:00:00', '{}')).toBe(sha256(`${ZERO_HASH}|7|1|called|2027-03-01 10:00:00|{}`));
        const add = strip(read('mysql/proc/Votes/VoteChainAdd.sql'));
        expect(add).toMatch(/SHA2\(CONCAT_WS\('\|', myprev, CAST\(_VoteID AS CHAR\), CAST\(_Seq AS CHAR\), _Kind, DATE_FORMAT\(myat, '%Y-%m-%d %H:%i:%s'\),\s*CONVERT\(IFNULL\(_Payload, ''\) USING utf8mb4\)\), 256\)/);
        expect(add).toContain("DEFAULT '0000000000000000000000000000000000000000000000000000000000000000'");
    });
    for (const secret of [true, false]) {
        it(`a whole ${secret ? 'secret' : 'public'} vote checks clean, with its decision and every receipt's hash`, () => {
            const { s } = makeVote({ secret, decision: true });
            const hashes = s.chain.map((e) => String(e['Hash']));
            expect(verifyChain(s, { expect: hashes })).toEqual([]);
            const report = chainReport(s, [], 'hr');
            expect(report).toMatchObject({ Ok: 1, Events: s.chain.length, LastHash: hashes[hashes.length - 1] });
            // the report names no member and no choice: kinds, times and hashes only
            expect(JSON.stringify(report['Chain'])).not.toMatch(/MemberID|Receipt|Choices/);
        });
    }
    it('A CHANGED ROW: any byte of any event\'s payload, kind or time -> its hash; the next link follows', () => {
        for (let round = 0; round < 40; round++) {
            const { s } = makeVote({ secret: rand() < 0.5 });
            const i = int(s.chain.length);
            const field = (['Payload', 'At', 'Kind'] as const)[int(3)];
            const e = s.chain[i];
            e[field] = field === 'At' ? String(e['At']).replace(/:(\d\d)$/, (_m, x: string) => `:${pad((Number(x) + 1) % 60)}`)
                : field === 'Kind' ? (e['Kind'] === 'cast' ? 'reminder' : 'cast') : `${String(e['Payload']).slice(0, -1)} }`;
            expect(codes(s)).toContain('hash');
        }
    });
    it('A REMOVED ROW: a cast taken out -> the gap, the broken link, and its VoteCasts row without its event', () => {
        const { s } = makeVote({ secret: true });
        s.chain.splice(3, 1);
        expect(codes(s)).toEqual(expect.arrayContaining(['seq', 'prev', 'cast']));
        // taken out with its VoteCasts row and the rest renumbered and rehashed: the close's numbers and receipts give it away
        const b = makeVote({ secret: true });
        const gone = b.s.chain.splice(3, 1)[0];
        b.s.casts = b.s.casts.filter((k) => k['ChainSeq'] !== gone['Seq']).map((k) => ({ ...k, ChainSeq: Number(k['ChainSeq']) > 4 ? Number(k['ChainSeq']) - 1 : k['ChainSeq'] }));
        b.s.chain.forEach((e, i) => { e['Seq'] = i + 1; });
        rehash(b.s);
        expect(codes(b.s)).toContain('closed');
    });
    it('AN ADDED ROW: a cast after the close, a second opening, a cast before the opening -> kind; a ballot without a cast', () => {
        const a = makeVote({ secret: false });
        const last = a.s.chain[a.s.chain.length - 1];
        a.s.chain.push({ Seq: Number(last['Seq']) + 1, Kind: 'cast', At: at(51), Payload: JSON.stringify({ MemberID: 106, Receipt: 'X', CastAs: 'self', Choices: [] }), PrevHash: last['Hash'], Hash: '' });
        rehash(a.s, a.s.chain.length - 1);
        expect(codes(a.s)).toEqual(expect.arrayContaining(['kind', 'cast', 'time']));
        const b = makeVote({ secret: true });
        b.s.chain.splice(2, 0, { Seq: 0, Kind: 'opened', At: at(6), Payload: '{}', PrevHash: '', Hash: '' });
        b.s.chain.forEach((e, i) => { e['Seq'] = i + 1; });
        b.s.casts = b.s.casts.map((k) => ({ ...k, ChainSeq: Number(k['ChainSeq']) + 1 }));
        rehash(b.s);
        expect(codes(b.s)).toContain('kind');
        const c = makeVote({ secret: false });
        c.s.ballots.push({ MemberID: 107, ProposalID: 11, Answer: 'for', Picks: null });
        expect(codes(c.s)).toEqual(expect.arrayContaining(['ballot', 'closed']));
    });
    it('THE TABLES AGAINST THE CHAIN: a public ballot changed, a secret box row changed, added or removed after the close', () => {
        const a = makeVote({ secret: false });
        a.s.ballots[0] = { ...a.s.ballots[0], Answer: a.s.ballots[0]['Answer'] === 'for' ? 'against' : 'for' };
        expect(codes(a.s)).toEqual(['ballot', 'closed']);
        const b = makeVote({ secret: true });
        const row = b.s.box.find((r) => r['ProposalID'] === 11 && r['Answer'] === 'against');
        if (row) row['Answer'] = 'for';
        expect(codes(b.s)).toEqual(['closed']);
        const c = makeVote({ secret: true });
        c.s.box.push({ BallotKey: 'f'.repeat(32), ProposalID: 11, Answer: 'for', Picks: null });
        expect(codes(c.s)).toEqual(['box', 'closed']);
        const d = makeVote({ secret: true });
        d.s.box.pop();
        expect(codes(d.s)).toEqual(['box', 'closed']);
        // a secret cast event that names choices, or named ballots on a secret vote
        const e = makeVote({ secret: true });
        e.s.ballots.push({ MemberID: 100, ProposalID: 11, Answer: 'for', Picks: null });
        expect(codes(e.s)).toContain('ballot');
    });
    it('THE CONTENT LOCKED AT THE OPENING: a proposal, an option, the roll or the content hash changed later', () => {
        const a = makeVote({ secret: true });
        a.s.proposals = a.s.proposals.map((p) => (p['ProposalID'] === 11 ? { ...p, Title: 'Godišnje izvješće (ispravljeno)' } : p));
        expect(codes(a.s)).toEqual(['content']);
        const b = makeVote({ secret: true });
        b.s.options = b.s.options.map((x) => (x['OptionID'] === 22 ? { ...x, Label: 'Iva' } : x));
        expect(codes(b.s)).toEqual(['content']);
        const c = makeVote({ secret: true });
        c.s.roll = c.s.roll.map((r) => (r['MemberID'] === 107 ? { ...r, Eligible: 1, Reason: 'eligible' } : r));
        expect(codes(c.s)).toEqual(expect.arrayContaining(['closed', 'content']));
        const d = makeVote({ secret: true });
        if (d.s.vote) d.s.vote['ContentHash'] = sha256('drugo');
        expect(codes(d.s)).toEqual(['content_hash']);
    });
    it('THE RULES AND TIMES OF THE CALL: the end moved, the majority or the secrecy changed on the vote\'s row; a cast at the end', () => {
        for (const [k, v] of [['EndsAt', at(59)], ['Majority', 'votes_cast'], ['Quorum', 'none'], ['Secret', 0], ['StartsAt', at(2)]] as const) {
            const a = makeVote({ secret: true });
            if (a.s.vote) a.s.vote[k] = v;
            // a secret vote turned public on its row is also read as public: the box no longer fits
            expect({ k, codes: codes(a.s).filter((c) => k !== 'Secret' || c === 'rules') }).toEqual({ k, codes: ['rules'] });
        }
        // a cast written at the very second of the end (or later), with the chain rehashed: the close stays, the time is found
        const b = makeVote({ secret: true });
        const cast = b.s.chain.find((e) => e['Kind'] === 'cast');
        if (cast) cast['At'] = ENDS;
        rehash(b.s);
        expect(codes(b.s)).toEqual(['time']);
    });
    it('A WHOLE CHAIN REWRITTEN CONSISTENTLY: found only against a hash kept outside it -- the register\'s entry, a receipt\'s screen', () => {
        const { s, closedHash } = makeVote({ secret: false, decision: true });
        const kept = s.chain.map((e) => String(e['Hash']));
        // the attacker changes a public ballot AND its cast event, and rehashes everything after it
        s.ballots = s.ballots.map((b) => (b['MemberID'] === 100 && b['ProposalID'] === 11 ? { ...b, Answer: 'against' } : b));
        const ev = s.chain.find((e) => e['Kind'] === 'cast');
        if (ev) ev['Payload'] = String(ev['Payload']).replace('"Answer":"for"', '"Answer":"against"');
        const closed = s.chain.find((e) => e['Kind'] === 'closed');
        if (closed) {
            const p = JSON.parse(String(closed['Payload'])) as { Counts: unknown[][]; BoxHash: string };
            p.Counts = [...countsOf(s.ballots)].map(([k, v]) => { const [a, b, c] = k.split(':'); return [Number(a), b, Number(c), v]; });
            p.BoxHash = boxHash(false, s.ballots, s.box);
            closed['Payload'] = JSON.stringify(p);
        }
        rehash(s);
        // the register's entry was written with the old close's hash; it is never edited
        expect(codes(s)).toEqual(['anchor']);
        expect(String(s.decision[0]['Text'])).toContain(closedHash);
        // without a decision: clean -- unless a member kept a hash (the receipt's screen shows the cast's)
        s.decision = [];
        s.chain = s.chain.filter((e) => e['Kind'] !== 'decision');
        expect(codes(s)).toEqual([]);
        expect(codes(s, [kept[kept.length - 2]])).toEqual(['anchor']);
    });
    it('every finding has its words in hr and en', () => {
        for (const [, t] of Object.entries(FINDING_TEXT)) {
            expect(t.hr.length).toBeGreaterThan(5);
            expect(t.en.length).toBeGreaterThan(5);
        }
        const { s } = makeVote({ secret: true });
        s.chain.splice(2, 1);
        const report = chainReport(s, verifyChain(s), 'en');
        expect(report['Ok']).toBe(0);
        for (const f of report['Findings'] as Row[]) expect(f['Text']).not.toBe(f['Code']);
    });
});

// --------------------------------------------------------------------------------------------------------------------------- the count
const closedOf = (casts: number, eligible: number, counts: [number, string, number, number][]): string => JSON.stringify({ Casts: casts, Eligible: eligible, Secret: 1, Counts: counts });
const vote = (over: Row = {}): { Majority: string; Quorum: string; Binding: unknown; Secret: unknown } =>
    ({ Majority: 'present_half', Quorum: 'none', Binding: 1, Secret: 1, ...over } as { Majority: string; Quorum: string; Binding: unknown; Secret: unknown });

describe('THE RESULT: turnout, quorum and majority by the frozen rules, both ways of counting', () => {
    it('the quorums: a third, more than half, two thirds; none', () => {
        expect([quorumMet('third', 3, 9), quorumMet('third', 2, 9)]).toEqual([true, false]);
        expect([quorumMet('half', 5, 10), quorumMet('half', 6, 10)]).toEqual([false, true]);
        expect([quorumMet('two_thirds', 6, 9), quorumMet('two_thirds', 5, 9)]).toEqual([true, false]);
        expect(quorumMet('none', 0, 100)).toBe(true);
        for (const q of QUORUMS) expect(typeof quorumMet(q, 1, 1)).toBe('boolean');
    });
    it('every majority: met exactly from neededFor on, on random numbers', () => {
        for (let i = 0; i < 3000; i++) {
            const E = 1 + int(60);
            const T = int(E + 1);
            const f = int(T + 1);
            const a = int(T - f + 1);
            for (const m of MAJORITIES) expect({ m, f, a, T, E, met: majorityMet(m, f, a, T, E) }).toEqual({ m, f, a, T, E, met: f >= neededFor(m, a, T, E) });
        }
        // the task's own: 9 with the right to vote, 6 voted, 4 for, 1 against, 1 abstained
        expect(majorityMet('votes_cast', 4, 1, 6, 9)).toBe(true);
        expect(majorityMet('present_half', 4, 1, 6, 9)).toBe(true);
        expect(majorityMet('all_half', 4, 1, 6, 9)).toBe(false);
        expect(majorityMet('present_two_thirds', 4, 1, 6, 9)).toBe(true);
        expect(majorityMet('all_two_thirds', 4, 1, 6, 9)).toBe(false);
    });
    it('a yes / no: adopted by the statute\'s rule, and BOTH WAYS on the page (of those who voted, of all with the right to vote)', () => {
        const r = voteResult({ vote: vote(), payload: closedOf(6, 9, [[11, 'for', 0, 4], [11, 'against', 0, 1], [11, 'abstain', 0, 1]]), proposals: PROPS.slice(0, 1), options: [] });
        expect(r).not.toBeNull();
        if (!r) return;
        expect(r).toMatchObject({ Casts: 6, Eligible: 9, TurnoutPermille: 667, QuorumMet: true, Binding: true, SmallGroup: false });
        expect(r.Proposals[0]).toMatchObject({ For: 4, Against: 1, Abstain: 1, Adopted: true, Present: { Base: 6, Needed: 4, Met: true }, All: { Base: 9, Needed: 5, Met: false } });
        const lines = proposalLines(r.Proposals[0], r, 'hr');
        expect(lines[0]).toBe('1. Godišnje izvješće: za 4, protiv 1, suzdržano 1. Prihvaćeno.');
        expect(lines[1]).toBe('Od onih koji su glasovali: 4 od 6 (potrebno 4). Od svih s pravom glasa: 4 od 9 (potrebno 5).');
        expect(resultHead(r, 'hr')[0]).toBe('S pravom glasa: 9; glasovalo: 6 (66,7 %).');
        expect(turnoutText(667, 'en')).toBe('66.7%');
        // all_half by the statute: the same numbers are not adopted
        const all = voteResult({ vote: vote({ Majority: 'all_half' }), payload: closedOf(6, 9, [[11, 'for', 0, 4], [11, 'against', 0, 1], [11, 'abstain', 0, 1]]), proposals: PROPS.slice(0, 1), options: [] });
        expect(all?.Proposals[0].Adopted).toBe(false);
    });
    it('no quorum: nothing adopted, nobody elected; a consultation says it would be', () => {
        const payload = closedOf(4, 10, [[11, 'for', 0, 4], [12, 'option', 0, 4], [12, 'pick', 21, 4]]);
        const r = voteResult({ vote: vote({ Quorum: 'half' }), payload, proposals: PROPS, options: OPTS });
        expect(r?.QuorumMet).toBe(false);
        expect(r?.Proposals.map((p) => p.Adopted)).toEqual([false, false]);
        if (r) expect(proposalLines(r.Proposals[0], r, 'hr')[0]).toContain('Nema kvoruma: nije prihvaćeno.');
        const c = voteResult({ vote: vote({ Binding: 0 }), payload, proposals: PROPS, options: OPTS });
        if (c) expect(proposalLines(c.Proposals[0], c, 'hr')[0]).toContain('Bilo bi prihvaćeno (savjetovanje).');
        if (c) expect(proposalLines(c.Proposals[1], c, 'hr')[0]).toContain('Bili bi izabrani: Ana.');
    });
    it('a choice: the top option alone wins; a tie at the top adopts nothing', () => {
        const choice: Row[] = [{ ProposalID: 31, Seq: 1, Kind: 'choice', Title: 'Boja dresa', Text: '', Seats: 1 }];
        const options: Row[] = [{ OptionID: 41, ProposalID: 31, Seq: 1, Label: 'Plava' }, { OptionID: 42, ProposalID: 31, Seq: 2, Label: 'Crvena' }, { OptionID: 43, ProposalID: 31, Seq: 3, Label: 'Zelena' }];
        const won = voteResult({ vote: vote({ Majority: 'votes_cast' }), payload: closedOf(7, 9, [[31, 'option', 0, 7], [31, 'pick', 41, 4], [31, 'pick', 42, 2], [31, 'pick', 43, 1]]), proposals: choice, options });
        expect(won?.Proposals[0]).toMatchObject({ Adopted: true, For: 4, Against: 3, Tie: false });
        expect(won?.Proposals[0].Options.find((o) => o.Won)?.Label).toBe('Plava');
        const tie = voteResult({ vote: vote({ Majority: 'votes_cast' }), payload: closedOf(6, 9, [[31, 'option', 0, 6], [31, 'pick', 41, 3], [31, 'pick', 42, 3]]), proposals: choice, options });
        expect(tie?.Proposals[0]).toMatchObject({ Adopted: false, Tie: true });
        if (tie) expect(proposalLines(tie.Proposals[0], tie, 'hr')[0]).toContain('Izjednačeno na vrhu: ništa nije odabrano.');
    });
    it('an election of N: the first N strictly above the next; a tie at the border fills neither seat', () => {
        const el: Row[] = [{ ProposalID: 51, Seq: 1, Kind: 'election', Title: 'Upravni odbor', Text: '', Seats: 2 }];
        const options: Row[] = ['Ana', 'Ivo', 'Eva', 'Tin'].map((l, i) => ({ OptionID: 61 + i, ProposalID: 51, Seq: i + 1, Label: l }));
        const two = voteResult({ vote: vote(), payload: closedOf(8, 10, [[51, 'option', 0, 8], [51, 'pick', 61, 7], [51, 'pick', 62, 5], [51, 'pick', 63, 3], [51, 'pick', 64, 1]]), proposals: el, options });
        expect(two?.Proposals[0]).toMatchObject({ Elected: [61, 62], Tie: false, Adopted: true });
        const tie = voteResult({ vote: vote(), payload: closedOf(8, 10, [[51, 'option', 0, 8], [51, 'pick', 61, 7], [51, 'pick', 62, 5], [51, 'pick', 63, 5]]), proposals: el, options });
        expect(tie?.Proposals[0]).toMatchObject({ Elected: [61], Tie: true });
        if (tie) expect(proposalLines(tie.Proposals[0], tie, 'hr')[0]).toContain('Izjednačeno za posljednje mjesto');
        // a candidate under the statute's rule is not elected even in the first N (present_half of 8: 5 needed)
        const low = voteResult({ vote: vote(), payload: closedOf(8, 10, [[51, 'option', 0, 8], [51, 'pick', 61, 7], [51, 'pick', 62, 4], [51, 'pick', 63, 2]]), proposals: el, options });
        expect(low?.Proposals[0].Elected).toEqual([61]);
    });
    it('a secret vote of fewer than five with the right to vote is a small group, said in the register', () => {
        const r = voteResult({ vote: vote(), payload: closedOf(3, MIN_SECRET - 1, [[11, 'for', 0, 3]]), proposals: PROPS.slice(0, 1), options: [] });
        expect(r?.SmallGroup).toBe(true);
        if (r) expect(decisionText({ No: 2, Year: 2027, Body: 'assembly' }, r, 'a'.repeat(64), '1. 3. 2027. u 11:00')).toContain('tajnost se ne može jamčiti');
        expect(voteResult({ vote: vote({ Secret: 0 }), payload: closedOf(3, 4, []), proposals: [], options: [] })?.SmallGroup).toBe(false);
        expect(voteResult({ vote: vote(), payload: 'nije JSON', proposals: [], options: [] })).toBeNull();
    });
    it('THE REGISTER\'S ENTRY: the vote, the head lines, each proposal, the close\'s hash; a consultation\'s notice first', () => {
        const r = voteResult({ vote: vote({ Binding: 0 }), payload: closedOf(6, 9, [[11, 'for', 0, 4], [11, 'against', 0, 2]]), proposals: PROPS.slice(0, 1), options: [] });
        if (!r) throw new Error('no result');
        const text = decisionText({ No: 2, Year: 2027, Body: 'assembly' }, r, 'b'.repeat(64), '1. 3. 2027. u 11:00');
        const lines = text.split('\n');
        expect(lines[0]).toMatch(/^Savjetovanje, nije odluka kluba/);
        expect(lines[1]).toBe('Elektroničko glasanje 2/2027, završeno 1. 3. 2027. u 11:00.');
        expect(lines[lines.length - 1]).toBe(`Otisak zatvaranja glasanja (SHA-256): ${'b'.repeat(64)}`);
        expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    });
});

// ----------------------------------------------------------------------------------------------------------------------------- the call
const P = (over: Partial<ProposalInput> = {}): ProposalInput => ({ Title: 'Godišnje izvješće', Text: '', Kind: 'yes_no', Seats: 1, Options: [], ...over });
describe('THE CALL: the proposals, the start and the end, the notice period from the statute', () => {
    it('proposalsRefusal = ClubVoteCreate\'s 118248', () => {
        expect(proposalsRefusal([P()])).toBe('');
        expect(proposalsRefusal([])).toBe('118248');
        expect(proposalsRefusal(Array.from({ length: 11 }, () => P()))).toBe('118248');
        expect(proposalsRefusal([P({ Title: 'Da' })])).toBe('118248');
        expect(proposalsRefusal([P({ Options: ['Da'] })])).toBe('118248');
        expect(proposalsRefusal([P({ Kind: 'choice', Options: ['Plava'] })])).toBe('118248');
        expect(proposalsRefusal([P({ Kind: 'choice', Options: ['Plava', 'Crvena'] })])).toBe('');
        expect(proposalsRefusal([P({ Kind: 'election', Seats: 3, Options: ['Ana', 'Ivo'] })])).toBe('118248');
        expect(proposalsRefusal([P({ Kind: 'election', Seats: 2, Options: ['Ana', 'Ivo'] })])).toBe('');
        expect(proposalsRefusal([P({ Kind: 'election', Seats: 1, Options: ['Ana', ' '] })])).toBe('118248');
        expect(proposalsRefusal([P({ Text: 'x'.repeat(5001) })])).toBe('118248');
        const sql = proc('ClubVoteCreate');
        expect(sql).toContain('118248');
    });
    it('callTimesRefusal = ClubVoteCreate\'s 118230 / 118246 / 118247: the notice period counts from the call', () => {
        const now = new Date('2027-03-01T10:00:00Z');
        const d = (iso: string): Date => new Date(iso);
        expect(callTimesRefusal(d('2027-03-09T10:00:00Z'), d('2027-03-10T10:00:00Z'), 8, now)).toBe('');
        expect(callTimesRefusal(d('2027-03-08T09:59:59Z'), d('2027-03-10T10:00:00Z'), 8, now)).toBe('118246');
        expect(callTimesRefusal(d('2027-03-01T10:00:00Z'), d('2027-03-02T10:00:00Z'), 0, now)).toBe('118230');
        expect(callTimesRefusal(d('2027-03-02T10:00:00Z'), d('2027-03-02T10:59:59Z'), 0, now)).toBe('118247');
        expect(callTimesRefusal(d('2027-03-02T10:00:00Z'), d('2027-04-01T10:00:01Z'), 0, now)).toBe('118247');
        const sql = proc('ClubVoteCreate');
        expect(sql).toMatch(/_StartsAt < UTC_TIMESTAMP\(\) \+ INTERVAL IFNULL\(mynotice, 0\) DAY/);
        expect(sql).toMatch(/_EndsAt < _StartsAt \+ INTERVAL 1 HOUR OR _EndsAt > _StartsAt \+ INTERVAL 30 DAY/);
    });
    it('the statute\'s notice period: 0..90 days, an article when there is one (42255 / 42256); the default none', () => {
        const base: StatuteInput = {
            AdoptedOn: '2024-03-28', Reference: 'Statut', VoterCategories: ['active'], VotersArticle: '12', FeeRule: 'none', FeeArticle: '',
            MinorsVote: 0, MinorsArticle: '', ParentVotes: 0, ParentVotesArticle: '', ProxiesAllowed: 0, ProxyLimit: 0, ProxiesArticle: '',
            SecretAllowed: 1, SecretArticle: '21', Bodies: [{ Body: 'assembly', Article: '18', Quorum: 'half', QuorumArticle: '19', EVote: 1, EVoteArticle: '20', NoticeDays: 8, NoticeArticle: '17' }],
            Types: DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t })),
        };
        expect(statuteRefusal(base, '2027-03-01')).toBe('');
        expect(statuteRefusal({ ...base, Bodies: [{ ...base.Bodies[0], NoticeDays: 91 }] }, '2027-03-01')).toBe('42255');
        expect(statuteRefusal({ ...base, Bodies: [{ ...base.Bodies[0], NoticeDays: 1.5 }] }, '2027-03-01')).toBe('42255');
        expect(statuteRefusal({ ...base, Bodies: [{ ...base.Bodies[0], NoticeArticle: '' }] }, '2027-03-01')).toBe('42256');
        expect(DEFAULT_BODIES.every((b) => b.NoticeDays === 0 && b.NoticeArticle === '')).toBe(true);
        // the route hands both to ClubStatuteDraftSave (the rehearsal's R33 found the body's mapping had dropped them)
        const ctl = read('src/modules/core/votes/votes.controller.ts');
        const bodies = ctl.slice(ctl.indexOf('Bodies: b.Bodies.map('), ctl.indexOf('as BodyRules)'));
        expect(bodies).toMatch(/NoticeDays: Number\(x\.NoticeDays \?\? 0\)/);
        expect(bodies).toMatch(/NoticeArticle: x\.NoticeArticle \?\? ''/);
    });
});

// ------------------------------------------------------------------------------------------------------------------- the procs, read
describe('THE PROCS, READ: one writer of the chain, nothing ever rewritten, a secret box that names nobody', () => {
    const procs = allProcs();
    it('VoteChainAdd is the ONLY writer of VoteChain; nothing UPDATEs or DELETEs the chain, the casts\' events, the box or the proposals', () => {
        const writers = procs.filter((p) => /INSERT\s+(IGNORE\s+)?INTO\s+`?VoteChain`?/i.test(p.sql)).map((p) => p.name);
        expect(writers).toEqual(['VoteChainAdd']);
        for (const t of ['VoteChain', 'VoteSecretBallots', 'VoteBallots', 'VoteProposals', 'VoteOptions']) {
            const touch = procs.filter((p) => new RegExp(`(UPDATE|DELETE\\s+FROM)\\s+\`?${t}\`?[\\s;]`, 'i').test(p.sql)).map((p) => p.name);
            expect({ t, touch }).toEqual({ t, touch: [] });
        }
        // VoteCasts: only the erase, and only the caster's id and name (the member, the receipt and the seq stay: the chain holds)
        const casts = procs.filter((p) => /(UPDATE|DELETE\s+FROM)\s+`?VoteCasts`?\s/i.test(p.sql));
        expect(casts.map((p) => p.name)).toEqual(['AdminUserErase']);
        expect(casts[0].sql).toMatch(/UPDATE `VoteCasts` SET `CastByUserID` = NULL, `CastByName` = myformer WHERE `CastByUserID` = _TargetUserID/);
        // VoteFiles: the erase's added-by only; files are never removed from a vote
        expect(procs.filter((p) => /DELETE\s+FROM\s+`?VoteFiles`?/i.test(p.sql)).map((p) => p.name)).toEqual([]);
    });
    it('THE SECRET BOX HAS NO MEMBER, NO USER, NO TIME AND NO COUNTER: a random key, the vote, the proposal, the answer', () => {
        const t = strip(read('mysql/tables/370_VoteSecretBallots.sql'));
        const cols = [...t.matchAll(/^\s+`(\w+)`\s+\w/gm)].map((m) => m[1]);
        expect(cols).toEqual(['BallotKey', 'VoteID', 'ProposalID', 'Answer', 'Picks']);
        expect(t).not.toMatch(/AUTO_INCREMENT|TIMESTAMP|DATETIME|Member|User|Seq|Receipt/i);
        expect(t).toMatch(/PRIMARY KEY \(`BallotKey`\)/);
        // its one writer is the cast, with RANDOM_BYTES as the key
        const writers = procs.filter((p) => /INSERT\s+INTO\s+`?VoteSecretBallots`?/i.test(p.sql)).map((p) => p.name);
        expect(writers).toEqual(['VoteCast']);
        expect(proc('VoteCast')).toMatch(/INSERT INTO `VoteSecretBallots` \(`BallotKey`, `VoteID`, `ProposalID`, `Answer`, `Picks`\)\s+SELECT LOWER\(HEX\(RANDOM_BYTES\(16\)\)\)/);
    });
    it('NOTHING JOINS THE BOX TO A PERSON: no statement that reads VoteSecretBallots names a cast, the roll, a member or a user', () => {
        const readers = procs.filter((p) => /`VoteSecretBallots`/.test(p.sql));
        expect(readers.map((p) => p.name).sort()).toEqual(['ClubExportData', 'VoteAuditSets', 'VoteCast', 'VoteCountFill', 'VoteFinishApply']);
        for (const p of readers) {
            for (const st of statements(p.sql).filter((x) => x.includes('`VoteSecretBallots`'))) {
                expect({ p: p.name, st, person: /`(VoteCasts|VoteRoll|ClubMembers|Users|Persons|Guardians|MemberID|UserID|CastAt|Receipt|ChainSeq)`/.test(st) })
                    .toEqual({ p: p.name, st, person: false });
            }
        }
        // the cast's event of a secret vote carries the member and the receipt, never the choices
        expect(proc('VoteCast')).toMatch(/IF mysecret = 1 THEN\s+SET mypayload = CAST\(JSON_OBJECT\('MemberID', _MemberID, 'Receipt', myreceipt, 'CastAs', mycasts\) AS CHAR CHARACTER SET utf8mb4\);/);
        // the export of a person names their casts, never a secret box row; the club's box only once counted, by its key alone
        const exp = strip(read('mysql/proc/Users/UserDataExportGet.sql'));
        expect(exp).not.toContain('VoteSecretBallots');
        expect(strip(read('mysql/proc/ClubExit/ClubExportData.sql'))).toMatch(/'voteSecretBox' AS _set, CONCAT\(v\.`No`, '\/', v\.`Year`\) AS `Vote`, s\.`BallotKey`, p\.`Seq` AS `Proposal`, s\.`Answer`/);
    });
    it('NOTHING OF A BALLOT IN A LOG: the cast\'s error handler writes a number only; the route is not audited and logs no body', () => {
        const cast = proc('VoteCast');
        expect(cast).not.toMatch(/MESSAGE_TEXT/);
        expect([...cast.matchAll(/INSERT INTO `Log4Procedures`[^;]*;/g)].map((m) => m[0])).toEqual(["INSERT INTO `Log4Procedures` (`Log`) VALUES (CONCAT('VoteCast: error ', IFNULL(@myerrno, 0)));"]);
        expect(cast).not.toMatch(/AuditLog|AdminActions|SensitiveAccessLog/);
        const ctl = read('src/modules/core/votes/votes.controller.ts');
        const start = ctl.indexOf("@Post('/votes/:VoteID/ballot')");
        expect(start).toBeGreaterThan(0);
        const rest = ctl.slice(start + 10);
        const route = rest.slice(0, rest.search(/\n {4}@(Get|Post|Put|Delete)\(/));
        expect(route).toContain('this.votes.cast(');
        expect(route).not.toMatch(/runAudited|JSON\.stringify\(b|JSON\.stringify\(body|Choices\}/);
        for (const line of route.split('\n').filter((l) => /this\.logger\./.test(l))) expect(line).not.toMatch(/Choices|body|b\./);
    });
    it('NO COUNT BEFORE THE END, FOR ANYBODY: the casts, the turnout and the hash only once counted; the chain to the board only then', () => {
        const sets = proc('VoteBallotSets');
        expect(sets).toMatch(/SET myshow = IF\(myfinished IS NOT NULL OR mystatus = 'cancelled', 1, 0\)/);
        expect(sets).toMatch(/IF\(myshow = 1, \(SELECT COUNT\(\*\) FROM `VoteCasts` k WHERE k\.`VoteID` = v\.`VoteID`\), NULL\) AS `Casts`/);
        expect(sets).toMatch(/IF myfinished IS NOT NULL THEN\s+SELECT 'result' AS _set/);
        expect(proc('VoteChainGet')).toMatch(/v\.`FinishedAt` IS NOT NULL OR v\.`Status` = 'cancelled'\)\) THEN\s+SELECT 118259 AS exit_code/);
        // the lists answer no turnout either
        for (const n of ['ClubVotesList', 'VotesMine', 'VoteGet', 'VoteMineGet']) expect({ n, casts: /FROM `VoteCasts`/.test(proc(n)) && !/tmpVoteMine|VoteBallotSets/.test(proc(n)) }).toEqual({ n, casts: false });
    });
    it('A REMINDER SAYS NOTHING OF HOW OTHERS VOTED: its text names the vote and its end; nobody who voted gets it', () => {
        const r = proc('VoteRemindApply');
        const insert = statements(r).find((s) => s.startsWith('INSERT INTO `Notifications`')) ?? '';
        expect(insert).toContain("'vote_reminder'");
        expect(insert).not.toMatch(/COUNT|VoteCasts|_People|myeligible|Turnout/);
        expect(r).toMatch(/CALL `VoteTellFill`\(_VoteID, 1, IFNULL\(_ByUserID, 0\)\)/);
        expect(proc('VoteTellFill')).toContain('VoteCasts');
        expect(proc('VoteRemind')).not.toMatch(/'reminded' AS _set[^;]*People/);
    });
    it('two taps at once wait for each other: the vote\'s row locked, the check and the insert in one transaction, a unique key behind', () => {
        const cast = proc('VoteCast');
        const tx = cast.slice(cast.indexOf('START TRANSACTION;'));
        expect(tx).toMatch(/^START TRANSACTION;\s+SELECT v\.`VoteID` INTO mylock FROM `Votes` v WHERE v\.`VoteID` = _VoteID FOR UPDATE;\s+CALL `VoteTickApply`\(_VoteID\);/);
        expect(tx.indexOf('118251')).toBeLessThan(tx.indexOf('INSERT INTO `VoteCasts`'));
        expect(read('mysql/tables/368_VoteCasts.sql')).toMatch(/UNIQUE KEY `UK_VoteCasts_Member` \(`VoteID`, `MemberID`\)/);
        // the last second counts, the next does not
        expect(tx).toMatch(/IF myfinished IS NOT NULL OR mynow >= myends THEN/);
    });
    it('the codes are in the registry; the 403s are forbidden; the tables are the transform\'s; the DB version is 31 or later', () => {
        const registry = read('src/common/errors/errorCode.service.ts');
        for (const c of ['42266', '42267', '42268', ...Array.from({ length: 20 }, (_, i) => String(118246 + i)).filter((c) => c !== '118256')]) {
            expect({ c, there: new RegExp(`^${c}=`, 'm').test(registry) }).toEqual({ c, there: true });
        }
        for (const c of [118253, 118258]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        const transform = read('mysql/transform/ver30_to_ver31.sql');
        // task 82 (ver31_to_ver32) widened two enums of these tables (VoteCasts.CastAs, VoteChain.Kind): those lines are left out of both
        const later = read('mysql/transform/ver31_to_ver32.sql');
        for (const t of TABLES81) {
            const name = t.replace(/^\d+_/, '');
            const changed = [...later.matchAll(new RegExp(`ALTER TABLE \`${name}\` MODIFY COLUMN \`(\\w+)\``, 'g'))].map((m) => m[1]);
            const table = read(`mysql/tables/${t}.sql`);
            const body = (sql: string): string => (sql.match(new RegExp(`CREATE TABLE IF NOT EXISTS \`${name}\` \\(([\\s\\S]*?)\\) ENGINE`)) ?? ['', ''])[1]
                .split('\n').filter((l) => !changed.some((c) => l.includes(`\`${c}\``))).join('\n').replace(/\s+/g, ' ').trim();
            expect({ t, same: body(transform) === body(table) && body(table) !== '' }).toEqual({ t, same: true });
        }
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(31);
    });
});
