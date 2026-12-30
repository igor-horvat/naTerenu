import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type {
    MyVoteRollRow, VoteBallotState, VoteCastRow, VoteFileRow, VoteOptionRow, VoteProposalRow, VoteResultView,
} from '@library/services/votesService';
import * as api from '../../../../../api/src/modules/core/votes/voteRules';
import {
    BALLOT_WHAT_IS, MIN_SECRET, type AnswerChoice, type BallotDraft, answerChoices, ballotBody, ballotLine, ballotOpen, ballotParts, castAskBody,
    castFacts, castable, choiceDone, choiceOf, fileRow, inOrder, isChosen, multiPick, myBallotLines, pickLine, receiptLine, resultLines, sizeText,
    smallGroupLine, stepReason, summaryLines, tapChoice,
} from '../ballotView';

/**
 * Task 81 (PLAN §4.26): the ballot on a vote's page as utils/ballotView.ts works it out -- who may vote (the roll's Casts and my level,
 * as VoteCast checks), one proposal per screen, WHAT POŠALJI GLAS SENDS (every proposal once, as VoteCast takes it: its rule copied
 * from the proc's WHERE and held to the file's text), the receipt that never says what was chosen, no result before the end -- and the
 * screen's source: ONE `svc.cast(` from the asking page, no Alert.alert / appAlert, the steps one per screen.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : `!${key}`;
};
const tr = trOf(HR);
const en = trOf(EN);

const opt = (id: number, seq: number, label: string, proposal = 2): VoteOptionRow => ({ OptionID: id, ProposalID: proposal, Seq: seq, Label: label });
const yesNo: VoteProposalRow = { ProposalID: 1, Seq: 1, Kind: 'yes_no', Title: 'Godišnje izvješće', Text: 'Usvaja se izvješće za 2026.', Seats: 0, Options: [] };
const choice: VoteProposalRow = { ProposalID: 2, Seq: 2, Kind: 'choice', Title: 'Boja dresa', Text: '', Seats: 1, Options: [opt(22, 2, 'Plava'), opt(21, 1, 'Crvena')] };
const election: VoteProposalRow = {
    ProposalID: 3, Seq: 3, Kind: 'election', Title: 'Upravni odbor', Text: '', Seats: 2, Options: [opt(31, 1, 'Ana Glas', 3), opt(32, 2, 'Ivo Glas', 3), opt(33, 3, 'Eva Glas', 3)],
};
const oneSeat: VoteProposalRow = { ...election, ProposalID: 4, Seq: 4, Title: 'Predsjednik', Seats: 1, Options: [opt(41, 1, 'Ana Glas', 4), opt(42, 2, 'Ivo Glas', 4)] };
const ALL = [election, yesNo, choice];

const ballot = (over: Partial<VoteBallotState> = {}): VoteBallotState => ({
    Ballots: 1, Phase: 'open', EndsAt: '2027-01-19T17:00:00Z', NoticeDays: 8, NoticeArticle: '19', OpenedAt: '2027-01-12T17:00:00Z', FinishedAt: null,
    ContentHash: 'a'.repeat(64), Eligible: 9, SmallGroup: 0, ...over,
} as VoteBallotState);
const roll = (over: Partial<MyVoteRollRow> = {}): MyVoteRollRow => ({
    MemberID: 10, Name: 'Ivana', Surname: 'Horvat', Level: 'own', Category: 'active', Age: 38, Eligible: 1, Reason: '', Casts: 'self', AddedLater: 0, CorrectedAt: null, ...over,
});
const castRow = (over: Partial<VoteCastRow> = {}): VoteCastRow => ({
    MemberID: 10, Receipt: 'AB12-CD34-EF56', CastAs: 'self', CastByName: 'Ivana Horvat', CastAt: '2027-01-13T09:05:00Z', ChainHash: 'b'.repeat(64), ...over,
});
const tapKey = (d: BallotDraft, p: VoteProposalRow, key: string): BallotDraft => {
    const a = answerChoices(p, tr).find((x) => x.key === key);
    assert.ok(a, key);
    return tapChoice(d, p, a);
};

/**
 * VoteCast's rule (mysql/proc/Votes/VoteCast.sql), word for word as its WHERE: a yes / no proposal for | against | abstain with no
 * picks; a choice or an election abstain with no picks; a choice exactly one of its own options; an election 1..Seats of its own,
 * no option twice (the proc counts the distinct good picks).
 */
function castTakes(p: VoteProposalRow, answer: string | null, picks: number[]): boolean {
    const own = new Set(p.Options.map((o) => o.OptionID));
    const good = new Set(picks.filter((x) => own.has(x))).size;
    const n = picks.length;
    return (p.Kind === 'yes_no' && ['for', 'against', 'abstain'].includes(String(answer)) && n === 0)
        || ((p.Kind === 'choice' || p.Kind === 'election') && answer === 'abstain' && n === 0)
        || (p.Kind === 'choice' && answer === 'option' && n === 1 && good === 1)
        || (p.Kind === 'election' && answer === 'option' && n >= 1 && n <= p.Seats && good === n);
}

describe('who may vote now (VoteCast decides again)', () => {
    it('only an open vote with ballots; a task 80 vote (no ballots) never', () => {
        assert.equal(ballotOpen(ballot()), true);
        for (const Phase of ['called', 'finished', 'cancelled', 'roll'] as const) assert.equal(ballotOpen(ballot({ Phase })), false, Phase);
        assert.equal(ballotOpen(ballot({ Ballots: 0 })), false);
        assert.equal(ballotOpen(null), false);
        assert.equal(ballotOpen(undefined), false);
    });
    it('my rows with the right to vote, not cast yet, and the caller is who the roll says casts it', () => {
        const me = roll();
        const child = roll({ MemberID: 11, Level: 'full', Casts: 'guardian', Age: 15 });
        const ownMinor = roll({ MemberID: 12, Level: 'own', Casts: 'guardian' });
        const notMine = roll({ MemberID: 13, Level: 'full', Casts: 'self' });
        const noRight = roll({ MemberID: 14, Eligible: 0, Reason: 'fee_unpaid' });
        const proxied = roll({ MemberID: 15, Level: 'proxy', Casts: 'self' });          // task 82: a round, the proxy I hold
        const rows = [me, child, ownMinor, notMine, noRight, proxied];
        assert.deepEqual(castable(ballot(), rows, []).map((r) => r.MemberID), [10, 11, 15]);
        assert.deepEqual(castable(ballot(), rows.slice(0, 5), []).map((r) => r.MemberID), [10, 11]);
        assert.deepEqual(castable(ballot(), rows, [castRow()]).map((r) => r.MemberID), [11, 15]);
        assert.deepEqual(castable(ballot({ Phase: 'finished' }), rows, []), []);
        assert.deepEqual(castable(ballot({ Phase: 'called' }), rows, []), []);
    });
    it('the rule is VoteCast\'s: self needs own, guardian needs full (the proc\'s 118253 line)', () => {
        const sql = readFileSync(join(root, '..', '..', '..', 'api', 'mysql', 'proc', 'Votes', 'VoteCast.sql'), 'utf8');
        assert.match(sql, /\(mycasts = 'self' AND mylevel <> 'own'\) OR \(mycasts = 'guardian' AND mylevel <> 'full'\)/);
        // task 82: a proxy's holder casts as 'proxy' (the roll's Casts replaced), so the line above never refuses it
        assert.match(sql, /IF mylevel IN \('proxy', 'paper'\) THEN\s+SET mycasts = mylevel;/);
    });
});

describe('one proposal per screen', () => {
    it('the answers offered: Za · Protiv · Suzdržan; the options in their order, then Suzdržan', () => {
        assert.deepEqual(answerChoices(yesNo, tr).map((a) => a.label), ['Za', 'Protiv', 'Suzdržan']);
        assert.deepEqual(answerChoices(yesNo, en).map((a) => a.label), ['For', 'Against', 'Abstain']);
        assert.deepEqual(answerChoices(choice, tr).map((a) => a.label), ['Crvena', 'Plava', 'Suzdržan']);
        assert.deepEqual(answerChoices(choice, tr).map((a) => a.key), ['o21', 'o22', 'abstain']);
        assert.equal(multiPick(election), true);
        assert.equal(multiPick(oneSeat), false);
        assert.equal(multiPick(choice), false);
        assert.equal(multiPick(yesNo), false);
    });
    it('a tap replaces the answer; an election of N toggles, never beyond N; Suzdržan clears the picks', () => {
        let d: BallotDraft = {};
        d = tapKey(d, yesNo, 'for');
        d = tapKey(d, yesNo, 'against');
        assert.deepEqual(choiceOf(d, yesNo), { Answer: 'against', Picks: [] });
        d = tapKey(d, choice, 'o21');
        d = tapKey(d, choice, 'o22');
        assert.deepEqual(choiceOf(d, choice), { Answer: 'option', Picks: [22] });
        d = tapKey(d, election, 'o31');
        d = tapKey(d, election, 'o32');
        d = tapKey(d, election, 'o33');
        assert.deepEqual(choiceOf(d, election).Picks, [31, 32], 'a third pick on two seats changes nothing');
        d = tapKey(d, election, 'o31');
        assert.deepEqual(choiceOf(d, election), { Answer: 'option', Picks: [32] });
        d = tapKey(d, election, 'o32');
        assert.deepEqual(choiceOf(d, election), { Answer: null, Picks: [] }, 'nothing picked = not answered');
        d = tapKey(d, election, 'o33');
        d = tapKey(d, election, 'abstain');
        assert.deepEqual(choiceOf(d, election), { Answer: 'abstain', Picks: [] });
        d = tapKey(d, election, 'o31');
        assert.deepEqual(choiceOf(d, election), { Answer: 'option', Picks: [31] }, 'a pick after Suzdržan starts again');
        const a = answerChoices(election, tr);
        assert.equal(isChosen(choiceOf(d, election), a[0] as AnswerChoice), true);
        assert.equal(isChosen(choiceOf(d, election), a[1] as AnswerChoice), false);
        assert.equal(isChosen(choiceOf(d, election), a[3] as AnswerChoice), false);
        d = tapKey(d, oneSeat, 'o41');
        d = tapKey(d, oneSeat, 'o42');
        assert.deepEqual(choiceOf(d, oneSeat).Picks, [42], 'one seat: a tap replaces');
    });
    it('choiceDone is VoteCast\'s rule (its WHERE read from the proc) on every answer and up to four picks', () => {
        const sql = readFileSync(join(root, '..', '..', '..', 'api', 'mysql', 'proc', 'Votes', 'VoteCast.sql'), 'utf8').replace(/\s+/g, ' ');
        for (const clause of [
            "(t.`Kind` = 'yes_no' AND t.`Answer` IN ('for', 'against', 'abstain') AND t.`NPicks` = 0)",
            "(t.`Kind` IN ('choice', 'election') AND t.`Answer` = 'abstain' AND t.`NPicks` = 0)",
            "(t.`Kind` = 'choice' AND t.`Answer` = 'option' AND t.`NPicks` = 1 AND t.`Good` = 1)",
            "(t.`Kind` = 'election' AND t.`Answer` = 'option' AND t.`NPicks` BETWEEN 1 AND t.`Seats` AND t.`Good` = t.`NPicks`)",
        ]) assert.ok(sql.includes(clause), clause);
        const pool = [21, 22, 31, 32, 33, 41, 99];
        let checked = 0;
        for (const p of [yesNo, choice, election, oneSeat]) {
            for (const answer of [null, ...api.ANSWERS]) {
                for (let mask = 0; mask < 1 << pool.length; mask++) {
                    const picks = pool.filter((_, i) => mask & (1 << i));
                    if (picks.length > 4) continue;
                    const twice = picks.length ? [...picks, picks[0] as number] : picks;
                    for (const ps of [picks, twice]) {
                        assert.equal(choiceDone(p, { Answer: answer as never, Picks: ps }), castTakes(p, answer, ps), `${p.Kind} ${String(answer)} ${ps.join(',')}`);
                        checked++;
                    }
                }
            }
        }
        assert.ok(checked > 2000);
    });
    it('Dalje on an election waits for 1..N picks and says so; the line under each question', () => {
        assert.equal(stepReason(election, { Answer: null, Picks: [] }, tr), 'Odaberite od 1 do 2.');
        assert.equal(stepReason(election, { Answer: 'option', Picks: [31] }, tr), null);
        assert.equal(stepReason(election, { Answer: 'abstain', Picks: [] }, tr), null);
        assert.equal(pickLine(yesNo, tr), 'Odaberite jedan odgovor.');
        assert.equal(pickLine(choice, tr), 'Odaberite jedno, ili Suzdržan.');
        assert.equal(pickLine(election, tr), 'Odaberite do 2, ili Suzdržan.');
        assert.equal(pickLine(election, en), 'Pick up to 2, or Abstain.');
    });
});

describe('WHAT POŠALJI GLAS SENDS', () => {
    it('every proposal once, in its order, only when each is answered as VoteCast takes it', () => {
        let d: BallotDraft = {};
        assert.equal(ballotBody(ALL, d), null);
        d = tapKey(d, yesNo, 'for');
        d = tapKey(d, choice, 'o22');
        assert.equal(ballotBody(ALL, d), null, 'the election not answered yet');
        d = tapKey(d, election, 'o33');
        d = tapKey(d, election, 'o31');
        assert.deepEqual(ballotBody(ALL, d), [
            { ProposalID: 1, Answer: 'for' },
            { ProposalID: 2, Answer: 'option', Picks: [22] },
            { ProposalID: 3, Answer: 'option', Picks: [33, 31] },
        ]);
        d = tapKey(d, choice, 'abstain');
        assert.deepEqual(ballotBody(ALL, d)?.[1], { ProposalID: 2, Answer: 'abstain' });
        assert.equal(ballotBody([], {}), null);
        assert.deepEqual(inOrder(ALL).map((p) => p.Seq), [1, 2, 3]);
    });
    it('"Poslati glas?" says for whom, every answer in words, that it cannot be changed, and what secret means', () => {
        let d: BallotDraft = {};
        d = tapKey(d, yesNo, 'for');
        d = tapKey(d, election, 'o32');
        d = tapKey(d, election, 'o31');
        assert.deepEqual(summaryLines(ALL, d, tr), ['1. Godišnje izvješće: Za', '2. Boja dresa: bez odgovora', '3. Upravni odbor: Ivo Glas, Ana Glas']);
        const secret = castAskBody(ALL, d, 'Luka Horvat', true, tr);
        assert.match(secret, /^Glas za: Luka Horvat\n1\. Godišnje izvješće: Za\n/);
        assert.match(secret, /ne može se promijeniti/);
        assert.match(secret, /tajno: bilježi se da ste glasali, a ne što ste odabrali/);
        assert.match(castAskBody(ALL, d, 'Luka', false, en), /The vote is public: who voted how is recorded\.$/);
    });
});

describe('the line, the receipt, the files, the result', () => {
    it('the ballot\'s phase in words; nothing for a vote with no ballots', () => {
        assert.deepEqual(ballotLine(ballot({ Ballots: 0 }), '2027-01-12T17:00:00Z', tr, 'hr'), { line: '', tone: null });
        assert.equal(ballotLine(ballot({ Phase: 'called' }), '2027-01-12T17:00:00Z', tr, 'hr').line,
            'Glasanje traje od 12. 1. 2027. u 18:00 do 19. 1. 2027. u 18:00.');
        assert.deepEqual(ballotLine(ballot(), '2027-01-12T17:00:00Z', tr, 'hr'), { line: 'Glasanje je otvoreno do 19. 1. 2027. u 18:00.', tone: 'good' });
        assert.equal(ballotLine(ballot({ Phase: 'finished', FinishedAt: '2027-01-19T17:00:01Z' }), '', en, 'en').line, 'Voting ended 19/01/2027 at 18:00.');
        assert.deepEqual(ballotLine(ballot({ Phase: 'cancelled' }), '', tr, 'hr'), { line: 'otkazano', tone: 'bad' });
    });
    it('the small group: the API\'s MIN_SECRET, said only where the API says', () => {
        assert.equal(MIN_SECRET, api.MIN_SECRET);
        assert.equal(smallGroupLine(ballot(), tr), null);
        assert.match(smallGroupLine(ballot({ SmallGroup: 1 }), tr) ?? '', /^Pravo glasa ima manje od 5 osoba: tajnost se ne može jamčiti/);
    });
    it('the receipt says who, when and its code -- never what was chosen; once counted, whether it is on the list', () => {
        const line = receiptLine(castRow(), 'Ivana Horvat', tr, 'hr');
        assert.equal(line, 'Glas za Ivana Horvat predan 13. 1. 2027. u 10:05 · potvrda AB12-CD34-EF56');
        assert.match('AB12-CD34-EF56', api.RECEIPT_RE);
        const names = new Map([[10, 'Ivana Horvat'], [11, 'Luka Horvat']]);
        const casts = [castRow(), castRow({ MemberID: 11, Receipt: '0000-1111-2222', CastAs: 'guardian' })];
        const before = castFacts(casts, names, null, tr, 'hr');
        assert.deepEqual(before.map((f) => f[0]), ['Ivana Horvat', 'Luka Horvat']);
        assert.equal(before[0]?.[1], 'glasano 13. 1. 2027. u 10:05 · potvrda AB12-CD34-EF56');
        const after = castFacts(casts, names, ['AB12-CD34-EF56'], tr, 'hr');
        assert.match(after[0]?.[1] ?? '', /potvrda je među prebrojanima$/);
        assert.match(after[1]?.[1] ?? '', /POTVRDE NEMA među prebrojanima/);
        assert.equal(after[1]?.[2], 'bad');
        assert.equal(after[0]?.[3], 'vote-cast-10');
        for (const f of [...before, ...after]) assert.doesNotMatch(f[1], /\bZa\b|Protiv|Suzdržan/);
    });
    it('a public vote\'s own answers once counted, per member, in the proposals\' order', () => {
        const names = new Map([[10, 'Ivana'], [11, 'Luka']]);
        const lines = myBallotLines([
            { MemberID: 10, ProposalID: 3, Answer: 'option', Picks: [31, 33] },
            { MemberID: 10, ProposalID: 1, Answer: 'against', Picks: null },
            { MemberID: 11, ProposalID: 2, Answer: 'abstain', Picks: null },
        ], ALL, names, tr);
        assert.deepEqual(lines, ['Ivana: 1. Protiv, 3. Ana Glas, Eva Glas', 'Luka: 2. Suzdržan']);
        assert.deepEqual(myBallotLines([], ALL, names, tr), []);
    });
    it('a file\'s row: its name, size and the start of its fingerprint', () => {
        const f: VoteFileRow = { FileID: 5, FileName: 'izvjesce.pdf', MimeType: 'application/pdf', SizeBytes: 153600, Sha256: '0123456789abcdef'.repeat(4), AddedAt: '' };
        assert.deepEqual(fileRow(f, tr, 'hr'), { title: 'izvjesce.pdf', line: '150,0 kB · otisak 0123456789ab…' });
        assert.equal(sizeText(3 * 1024 * 1024, 'en'), '3.0 MB');
        assert.equal(sizeText(10, 'hr'), '0,1 kB');
    });
    it('NO RESULT BEFORE THE END: the parts by the phase; the result in the API\'s words', () => {
        const r = { Head: ['Odaziv: 7 od 9'], Lines: [['1. Za: 5'], ['2. Ana Glas: 5']] } as unknown as VoteResultView;
        assert.deepEqual(ballotParts(ballot(), r), { proposals: true, result: false, waiting: false }, 'an open vote shows no result even if one arrived');
        assert.deepEqual(ballotParts(ballot({ Phase: 'called' }), null), { proposals: true, result: false, waiting: false });
        assert.deepEqual(ballotParts(ballot({ Phase: 'finished' }), r), { proposals: true, result: true, waiting: false });
        assert.deepEqual(ballotParts(ballot({ Phase: 'finished' }), null), { proposals: true, result: false, waiting: true });
        assert.deepEqual(ballotParts(ballot({ Ballots: 0 }), r), { proposals: false, result: false, waiting: false });
        assert.deepEqual(ballotParts(undefined, undefined), { proposals: false, result: false, waiting: false });
        assert.deepEqual(resultLines(r), ['Odaziv: 7 od 9', '1. Za: 5', '2. Ana Glas: 5']);
        assert.deepEqual(resultLines(null), []);
    });
});

describe('texts and the screen', () => {
    it('every key ballotView and VoteScreen name is in HR and EN with the same variables', () => {
        const keys = new Set<string>();
        for (const rel of ['utils/ballotView.ts', 'utils/voteView.ts', 'screens/VoteScreen/index.tsx']) {
            for (const m of code(rel).matchAll(/t\('(votes\.[\w.]+)'/g)) keys.add(m[1] as string);
        }
        for (const k of BALLOT_WHAT_IS) keys.add(k.replace(/^app:/, ''));
        for (const k of ['votes.answer.for', 'votes.answer.against', 'votes.answer.abstain']) keys.add(k);
        assert.ok(keys.size > 40);
        const vars = (s: unknown) => [...String(s).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        for (const k of keys) {
            const h = lookup(HR, k);
            const e = lookup(EN, k);
            assert.equal(typeof h, 'string', `HR ${k}`);
            assert.equal(typeof e, 'string', `EN ${k}`);
            assert.deepEqual(vars(h), vars(e), k);
        }
    });
    it('THE SOURCE: one svc.cast( from the asking page, the steps a level each, the receipt on the page, no alert', () => {
        const s = code('screens/VoteScreen/index.tsx');
        assert.equal(s.match(/svc\.cast\(/g)?.length, 1);
        assert.match(s, /const sendCast = async \(\) => \{\s*const body = ballotBody\(proposals, draft\);/);
        assert.match(s, /onPress: \(\) => \{ void sendCast\(\); \}, testID: 'vote-cast-ok'/);
        assert.match(s, /question=\{t\('votes\.castAsk'\)\} body=\{castAskBody\(/);
        assert.match(s, /setSent\(receiptLine\(r\.data\.cast, castName, t, lang\)\)/);
        assert.match(s, /`step:\$\{number\}`/);
        assert.match(s, /castable\(b, mine, casts\)/);
        assert.match(s, /testID="vote-cast"/);
        assert.doesNotMatch(s, /Alert\.alert|appAlert|TouchableOpacity|<Switch/);
        assert.match(s, /parts\.result && data\?\.result/, 'the result only through ballotParts');
        assert.match(s, /voteFilePath\(voteID, fileID\), name, mime, api\.authHeaders\(\)/, 'a file with the session\'s token, never a link with a secret');
    });
});
