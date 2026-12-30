import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { presentLines } from './minutesPdf';
import { voteResult } from './voteCount';
import { DEFAULT_BODIES, DEFAULT_DECISION_TYPES, type StatuteInput, statuteRefusal, voteNotice } from './voteRules';
import {
    FILING_ARTICLE, FILING_DAYS, FILING_TEXT, MAX_ROUNDS, againAllowed, filingsFor, isTie, itemResults, minutesDraft, paperTotalsProblem,
    paperTotalsToCounts, quorumNow, sessionQuorumMet, tieOutcome, zagrebDayOf,
} from './voteSession';

/**
 * TASK 82 (PLAN §4.27): A SESSION IN THE ROOM AND ONLINE -- the pure rules (the tie, paper totals, the filings, the minutes' draft,
 * the quorum now), then the procs and the routes read for what the task promises (assemblies.db.spec.ts runs the procs on a
 * throwaway MySQL with the demo).
 *
 *   npx jest assemblies
 */
const API = join(__dirname, '../../../..');
const read = (p: string): string => readFileSync(join(API, p), 'utf8');
const strip = (sql: string): string => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--([ \t][^\n]*)?$/gm, ' ');
const DIR = 'mysql/proc/Assemblies';
const procNames = (): string[] => readdirSync(join(API, DIR)).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, '')).sort();
const proc = (name: string): string => strip(read(`${DIR}/${name}.sql`));
const TABLES82 = ['372_Assemblies', '373_AssemblyItems', '374_AssemblyAttendance', '375_AssemblyProxies', '376_AssemblyRounds',
    '377_AssemblyRoundVoters', '378_AssemblyPaperEntries', '379_AssemblyMinutes', '380_AssemblyFilings'];
/** Called only by other procs (never by the API). */
const INTERNAL = ['AssemblyAccess', 'AssemblyCastCheck', 'AssemblyContentBuild', 'AssemblyLiveFill', 'AssemblyRoundDesk', 'AssemblyRoundsTick'];

type Row = Record<string, unknown>;
const P = 11;
/** A round's `closed` payload as VoteFinishApply writes it for a round (Present: those present and represented at its opening). */
const payload = (o: { present: number; eligible: number; counts: [number, string, number, number][]; paper?: number }): string =>
    JSON.stringify({ Casts: o.counts.filter((c) => c[1] !== 'pick').reduce((s, c) => s + c[3], 0) - (o.paper ?? 0), Eligible: o.eligible, Counts: o.counts,
        Present: o.present, PaperBallots: o.paper ?? 0, PaperCounts: [] });
const yesNo = (f: number, a: number, x = 0, present = 10, eligible = 12): ReturnType<typeof voteResult> =>
    voteResult({ vote: { Majority: 'present_half', Quorum: 'half', Binding: 1, Secret: 0 },
        payload: payload({ present, eligible, counts: [[P, 'for', 0, f], [P, 'against', 0, a], [P, 'abstain', 0, x]] }),
        proposals: [{ ProposalID: P, Seq: 1, Kind: 'yes_no', Title: 'Izvješće', Seats: 1 }], options: [] });
const OPTS: Row[] = [{ OptionID: 21, ProposalID: P, Seq: 1, Label: 'Ana' }, { OptionID: 22, ProposalID: P, Seq: 2, Label: 'Ivo' }, { OptionID: 23, ProposalID: P, Seq: 3, Label: 'Eva' }];
const election = (picks: Record<number, number>, ballots: number, seats: number, present = 10): ReturnType<typeof voteResult> =>
    voteResult({ vote: { Majority: 'present_half', Quorum: 'half', Binding: 1, Secret: 1 },
        payload: payload({ present, eligible: 12, counts: [[P, 'option', 0, ballots], ...Object.entries(picks).map(([o, v]) => [P, 'pick', Number(o), v] as [number, string, number, number])] }),
        proposals: [{ ProposalID: P, Seq: 1, Kind: 'election', Title: 'Predsjednik', Seats: seats }], options: OPTS });
const choice = (picks: Record<number, number>, ballots: number): ReturnType<typeof voteResult> =>
    voteResult({ vote: { Majority: 'present_half', Quorum: 'half', Binding: 1, Secret: 0 },
        payload: payload({ present: 10, eligible: 12, counts: [[P, 'option', 0, ballots], ...Object.entries(picks).map(([o, v]) => [P, 'pick', Number(o), v] as [number, string, number, number])] }),
        proposals: [{ ProposalID: P, Seq: 1, Kind: 'choice', Title: 'Boja dresa', Seats: 1 }], options: OPTS });

describe('A ROUND IN THE ROOM: counted of those present and represented', () => {
    it('the base is Present (not the casts): a round of 10 present, 6 for and 3 against, 1 who did not vote -> adopted (more than half of 10)', () => {
        const r = yesNo(6, 3, 0)!;
        expect(r.Round).toBe(true);
        expect(r.Present).toBe(10);
        expect(r.Proposals[0].Adopted).toBe(true);
        expect(yesNo(5, 4, 0)!.Proposals[0].Adopted).toBe(false);          // 5 of 10 present is not more than half
    });
    it('the quorum of the session: of those present and represented, by the body\'s rule; the wait\'s lower one once it is over', () => {
        expect(sessionQuorumMet('half', 7, 12)).toBe(true);
        expect(sessionQuorumMet('half', 6, 12)).toBe(false);
        expect(sessionQuorumMet('none', 0, 12)).toBe(false);                 // nobody present: no session
        const at = '2027-03-01T17:00:00Z';
        expect(quorumNow({ Quorum: 'half', WaitQuorum: 'third', WaitMinutes: 30, WaitStartedAt: at }, new Date('2027-03-01T17:29:59Z'))).toEqual({ quorum: 'half', reduced: false });
        expect(quorumNow({ Quorum: 'half', WaitQuorum: 'third', WaitMinutes: 30, WaitStartedAt: at }, new Date('2027-03-01T17:30:00Z'))).toEqual({ quorum: 'third', reduced: true });
        expect(quorumNow({ Quorum: 'half', WaitQuorum: 'none', WaitMinutes: 0, WaitStartedAt: null }, new Date())).toEqual({ quorum: 'half', reduced: false });
    });
});

describe('A TIE: the statute\'s rule (not adopted | a repeated round | the chair), at most three rounds', () => {
    const t = (tieRule: string, secret: number, roundNo = 1) => tieOutcome({ tieRule, secret, kind: 'yes_no', seats: 1, roundNo }, yesNo(4, 4, 2)!.Proposals[0]);
    it('a yes / no tie', () => {
        expect(isTie(yesNo(4, 4, 2)!.Proposals[0])).toBe(true);
        expect(isTie(yesNo(5, 4, 1)!.Proposals[0])).toBe(false);
        expect(isTie(yesNo(0, 0, 10)!.Proposals[0])).toBe(false);           // nobody for or against is not a tie
        expect(t('not_adopted', 0).outcome).toBe('not_adopted');
        expect(t('repeat', 0)).toEqual({ outcome: 'repeat', options: [], seats: 1 });
        expect(t('chair', 0).outcome).toBe('chair');
        expect(t('chair', 1).outcome).toBe('repeat');                        // the chair's vote cannot show in a secret round
        expect(t('repeat', 0, MAX_ROUNDS).outcome).toBe('not_adopted');      // the rounds are used up
        expect(t('nonsense', 0).outcome).toBe('not_adopted');
        expect(tieOutcome({ tieRule: 'repeat', secret: 0, kind: 'yes_no', seats: 1, roundNo: 1 }, yesNo(6, 2)!.Proposals[0]).outcome).toBe('none');
    });
    it('a choice: the tied at the top go to the repeat', () => {
        const r = choice({ 21: 4, 22: 4, 23: 2 }, 10)!.Proposals[0];
        expect(tieOutcome({ tieRule: 'repeat', secret: 0, kind: 'choice', seats: 1, roundNo: 1 }, r)).toEqual({ outcome: 'repeat', options: ['Ana', 'Ivo'], seats: 1 });
    });
    it('an election of 2: the one elected stays elected, the tied at the border compete for the seat left', () => {
        const r = election({ 21: 7, 22: 4, 23: 4 }, 10, 2)!.Proposals[0];
        expect(r.Elected).toEqual([21]);
        expect(r.Tie).toBe(true);
        expect(tieOutcome({ tieRule: 'repeat', secret: 1, kind: 'election', seats: 2, roundNo: 1 }, r)).toEqual({ outcome: 'repeat', options: ['Ivo', 'Eva'], seats: 1 });
    });
    it('a round with no result may be put again (a choice or an election, not a yes / no), at most three rounds', () => {
        expect(againAllowed('election', 1, false)).toBe(true);
        expect(againAllowed('choice', 2, false)).toBe(true);
        expect(againAllowed('choice', MAX_ROUNDS, false)).toBe(false);
        expect(againAllowed('yes_no', 1, false)).toBe(false);
        expect(againAllowed('election', 1, true)).toBe(false);
    });
    it('the chair\'s public vote decides a public yes / no tie (itemResults: ByChair)', () => {
        const sets = {
            items: [{ ItemID: 1, Seq: 1, Title: 'Izvješće', Text: '', Decides: 1, TypeCode: 'annual_report', Kind: 'yes_no', Represents: 0 }],
            rounds: [{ VoteID: 50, ItemID: 1, ItemSeq: 1, RoundNo: 1, Reason: 'first', Secret: 0, Majority: 'present_half', Quorum: 'half', Binding: 1,
                FinishedAt: '2027-03-01T17:10:00Z', ClosedHash: 'a'.repeat(64), ChairAnswer: 'for',
                ClosedPayload: payload({ present: 10, eligible: 12, counts: [[P, 'for', 0, 4], [P, 'against', 0, 4], [P, 'abstain', 0, 2]] }) }],
            roundProposals: [{ VoteID: 50, ProposalID: P, Seq: 1, Kind: 'yes_no', Title: 'Izvješće', Seats: 1 }],
            roundOptions: [],
        };
        expect(itemResults(sets, 'chair')[0]).toMatchObject({ Adopted: true, ByChair: true });
        expect(itemResults(sets, 'not_adopted')[0]).toMatchObject({ Adopted: false, ByChair: false });
        expect(itemResults({ ...sets, rounds: [{ ...sets.rounds[0], ChairAnswer: 'against' }] }, 'chair')[0]).toMatchObject({ Adopted: false, ByChair: true });
        expect(itemResults({ ...sets, rounds: [{ ...sets.rounds[0], Secret: 1 }] }, 'chair')[0]).toMatchObject({ Adopted: false, ByChair: false });
    });
});

describe('PAPER: a secret round\'s totals typed at the desk (AssemblyPaperTotals\' 118281, the same rules)', () => {
    it('a yes / no: for + against + abstain = the valid ballots', () => {
        const c = paperTotalsToCounts({ kind: 'yes_no', proposalID: P, options: [] }, { valid: 3, abstain: 1, for: 2, against: 0 });
        expect(c).toEqual([[P, 'abstain', 0, 1], [P, 'against', 0, 0], [P, 'for', 0, 2]]);
        expect(paperTotalsProblem('yes_no', 1, 4, 1, 4, c)).toBeNull();
        expect(paperTotalsProblem('yes_no', 1, 4, 0, 4, c)).toBe('118281');      // 4 valid, 3 answers
        expect(paperTotalsProblem('yes_no', 1, 5, 1, 4, c)).toBe('118281');      // more ballots than paper voters
        expect(paperTotalsProblem('yes_no', 1, 1, 2, 4, c)).toBe('118281');      // more invalid than ballots
    });
    it('a choice: one pick per ballot that picked; an election: at most the seats per ballot, each candidate once', () => {
        const ch = paperTotalsToCounts({ kind: 'choice', proposalID: P, options: [21, 22] }, { valid: 3, abstain: 1, picks: { 21: 1, 22: 1 } });
        expect(ch).toEqual([[P, 'abstain', 0, 1], [P, 'option', 0, 2], [P, 'pick', 21, 1], [P, 'pick', 22, 1]]);
        expect(paperTotalsProblem('choice', 1, 3, 0, 3, ch)).toBeNull();
        expect(paperTotalsProblem('choice', 1, 3, 0, 3, paperTotalsToCounts({ kind: 'choice', proposalID: P, options: [21, 22] }, { valid: 3, abstain: 1, picks: { 21: 2, 22: 1 } }))).toBe('118281');
        const el = paperTotalsToCounts({ kind: 'election', proposalID: P, options: [21, 22, 23] }, { valid: 2, abstain: 0, picks: { 21: 2, 22: 1, 23: 1 } });
        expect(paperTotalsProblem('election', 2, 2, 0, 2, el)).toBeNull();
        expect(paperTotalsProblem('election', 1, 2, 0, 2, el)).toBe('118281');    // 4 picks on 2 ballots of one seat
        expect(paperTotalsProblem('election', 2, 2, 0, 2, paperTotalsToCounts({ kind: 'election', proposalID: P, options: [21] }, { valid: 2, abstain: 0, picks: { 21: 3 } }))).toBe('118281');
    });
});

describe('THE COUNTY OFFICE: what must be filed after the session (Zakon o udrugama čl. 19, 27), a list the app never sends', () => {
    const items: Row[] = [
        { ItemID: 1, Seq: 1, Decides: 1, TypeCode: 'annual_report', Represents: 0 },
        { ItemID: 2, Seq: 2, Decides: 1, TypeCode: 'statute_change', Represents: 0 },
        { ItemID: 3, Seq: 3, Decides: 1, TypeCode: 'election', Represents: 1 },
        { ItemID: 4, Seq: 4, Decides: 0, TypeCode: '', Represents: 0 },
    ];
    it('the regular assembly\'s minutes (no deadline); an adopted statute change and an election of those who represent within 60 days', () => {
        const f = filingsFor({ regular: 1, sessionDay: '2027-03-01', items, adopted: [{ ItemID: 1, Adopted: true }, { ItemID: 2, Adopted: true }, { ItemID: 3, Adopted: true }] });
        expect(f).toEqual([
            { Kind: 'minutes', ItemID: null, Article: FILING_ARTICLE.minutes, DueOn: null },
            { Kind: 'statute', ItemID: 2, Article: FILING_ARTICLE.statute, DueOn: '2027-04-30' },
            { Kind: 'representatives', ItemID: 3, Article: FILING_ARTICLE.representatives, DueOn: '2027-04-30' },
        ]);
        expect(FILING_DAYS).toBe(60);
        expect(FILING_ARTICLE.minutes).toMatch(/čl\. 19\./);
        expect(FILING_ARTICLE.statute).toMatch(/čl\. 27\./);
    });
    it('an extraordinary session files only what it adopted; nothing not adopted; a report never', () => {
        expect(filingsFor({ regular: 0, sessionDay: '2027-03-01', items, adopted: [{ ItemID: 2, Adopted: false }, { ItemID: 3, Adopted: true }] }).map((x) => x.Kind)).toEqual(['representatives']);
        expect(filingsFor({ regular: 0, sessionDay: '2027-03-01', items, adopted: [{ ItemID: 4, Adopted: true }] })).toEqual([]);
    });
    it('every kind has its words in hr and en', () => {
        for (const k of Object.keys(FILING_ARTICLE) as (keyof typeof FILING_TEXT)[]) {
            expect(FILING_TEXT[k].hr.length).toBeGreaterThan(10);
            expect(FILING_TEXT[k].en.length).toBeGreaterThan(10);
        }
    });
    it('the day is Zagreb\'s: a session after 23:00 UTC in summer is the next day', () => {
        expect(zagrebDayOf('2027-06-30T22:30:00Z')).toBe('2027-07-01');
        expect(zagrebDayOf('2027-01-10T22:30:00Z')).toBe('2027-01-10');
    });
});

describe('THE MINUTES: the draft and the list of those present', () => {
    const sets: Record<string, Row[]> = {
        session: [{ VoteID: 9, Year: 2027, No: 3, Title: 'Redovna sjednica Skupštine', Body: 'assembly', Regular: 1, ClubName: 'NK Proba', ClubLegalName: 'Nogometni klub Proba',
            StartsAt: '2027-03-01T17:00:00Z', OpenedAt: '2027-03-01T17:05:00Z', FinishedAt: '2027-03-01T18:40:00Z', Place: 'Klupske prostorije', Remote: 1, RollEligible: 12,
            ChairName: 'Ana Anić', RecorderName: 'Ivo Ivić', Verifier1Name: 'Eva Ević', Verifier2Name: 'Mia Mić', TieRule: 'not_adopted', WaitStartedAt: null }],
        items: [
            { ItemID: 1, Seq: 1, Title: 'Izvješće predsjednika', Text: '', Decides: 0, TypeCode: '', Kind: 'yes_no', Represents: 0 },
            { ItemID: 2, Seq: 2, Title: 'Godišnje izvješće', Text: 'Usvajanje izvješća za 2026.', Decides: 1, TypeCode: 'annual_report', Kind: 'yes_no', Represents: 0 },
        ],
        rounds: [{ VoteID: 50, ItemID: 2, ItemSeq: 2, RoundNo: 1, Reason: 'first', Secret: 0, Majority: 'present_half', Quorum: 'half', Binding: 1,
            FinishedAt: '2027-03-01T17:30:00Z', ClosedHash: 'b'.repeat(64), ChairAnswer: null,
            ClosedPayload: payload({ present: 9, eligible: 12, counts: [[P, 'for', 0, 7], [P, 'against', 0, 1], [P, 'abstain', 0, 1]] }) }],
        roundProposals: [{ VoteID: 50, ProposalID: P, Seq: 1, Kind: 'yes_no', Title: 'Godišnje izvješće', Seats: 1 }],
        roundOptions: [],
        attendance: [
            { MemberID: 1, Via: 'room', Paper: 0, OutAt: null }, { MemberID: 2, Via: 'room', Paper: 1, OutAt: null }, { MemberID: 3, Via: 'online', Paper: 0, OutAt: null },
            { MemberID: 4, Via: 'room', Paper: 0, OutAt: '2027-03-01T18:00:00Z' },
        ],
        proxies: [{ PrincipalMemberID: 5, HolderMemberID: 1, Status: 'active' }, { PrincipalMemberID: 6, HolderMemberID: 2, Status: 'withdrawn' }],
        roll: [1, 2, 3, 4, 5, 6].map((i) => ({ MemberID: i, MemberNo: 100 + i, Name: `Ime${i}`, Surname: `Prezime${i}`, Eligible: 1 })),
    };
    it('the time and place, the officers, the numbers present, each item with its text, its round and the decision', () => {
        const d = minutesDraft(sets);
        expect(d).toMatch(/^ZAPISNIK\nsa redovne sjednice Skupštine Nogometni klub Proba/);
        expect(d).toContain('Mjesto: Klupske prostorije; dio članova sudjeluje na daljinu.');
        expect(d).toContain('Predsjedavajući: Ana Anić. Zapisničar: Ivo Ivić. Ovjerovitelji: Eva Ević, Mia Mić.');
        expect(d).toMatch(/Prisutni: \d+ od 12 članova s pravom glasa \(u dvorani \d+, na daljinu 1, po punomoći 1\)\. Popis prisutnih u prilogu\./);
        expect(d).toContain('Točka 1. Izvješće predsjednika\nBez glasanja.');
        expect(d).toContain('Točka 2. Godišnje izvješće\nUsvajanje izvješća za 2026.');
        expect(d).toContain(`Otisak zatvaranja kruga (SHA-256): ${'b'.repeat(64)}`);
        expect(d).toContain('Odluka: prihvaćeno.');
        expect(d).toMatch(/Zapisničar: _+ {4}Predsjedavajući: _+/);
    });
    it('the attachment: those in now (not who left), and the members an active proxy of a present holder represents', () => {
        const l = presentLines(sets);
        expect(l.map((x) => x.no).sort()).toEqual(['101', '102', '103', '105']);
        expect(l.find((x) => x.no === '102')?.paper).toBe('na papiru');
        expect(l.find((x) => x.no === '103')?.via).toBe('na daljinu');
        expect(l.find((x) => x.no === '105')?.via).toBe('po punomoći (Prezime1 Ime1)');
    });
});

describe('THE STATUTE\'S NEW RULES OF A BODY: online, a tie, the wait for the quorum -- each with its article', () => {
    const base = (): StatuteInput => ({
        AdoptedOn: '2024-03-28', Reference: 'Statut NK Proba', VoterCategories: ['active'], VotersArticle: '12', FeeRule: 'none', FeeArticle: '',
        MinorsVote: 0, MinorsArticle: '', ParentVotes: 0, ParentVotesArticle: '', ProxiesAllowed: 0, ProxyLimit: 0, ProxiesArticle: '',
        SecretAllowed: 1, SecretArticle: '21',
        Bodies: [{ Body: 'assembly', Article: '18', Quorum: 'half', QuorumArticle: '19', EVote: 1, EVoteArticle: '20' }],
        Types: DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t })),
    });
    it('every default is the safe one (none online, a tie not adopted, no wait)', () => {
        for (const b of DEFAULT_BODIES) expect(b).toMatchObject({ Remote: 0, TieRule: 'not_adopted', WaitMinutes: 0, WaitQuorum: 'none' });
    });
    it('online, a tie rule or a wait without an article: 42256; a wait over 240 minutes or an unknown rule: 42255', () => {
        const s = base();
        expect(statuteRefusal(s, '2027-03-01')).toBe('');
        const a = s.Bodies[0] as unknown as Row;
        a['Remote'] = 1; a['RemoteArticle'] = '';
        expect(statuteRefusal(s, '2027-03-01')).toBe('42256');
        a['RemoteArticle'] = 'čl. 22.';
        a['TieRule'] = 'chair'; a['TieArticle'] = '';
        expect(statuteRefusal(s, '2027-03-01')).toBe('42256');
        a['TieArticle'] = 'čl. 23.';
        a['WaitMinutes'] = 30; a['WaitArticle'] = '';
        expect(statuteRefusal(s, '2027-03-01')).toBe('42256');
        a['WaitMinutes'] = 241; a['WaitArticle'] = 'čl. 24.';
        expect(statuteRefusal(s, '2027-03-01')).toBe('42255');
        a['WaitMinutes'] = 30; a['TieRule'] = 'coin';
        expect(statuteRefusal(s, '2027-03-01')).toBe('42255');
    });
});

describe('THE NOTICE OF A SESSION AND ITS ROUNDS: the body decides at its session, never "a consultation"', () => {
    it('a session and a round say the session\'s words in HR and EN, whatever Binding says; a plain vote keeps task 80\'s', () => {
        for (const Mode of ['session', 'round']) {
            for (const Binding of [0, 1]) {
                const hr = voteNotice({ Binding, Body: 'assembly', Mode }, 'hr');
                expect(hr).toBe('Glasanje na sjednici: odluku donosi skupština na sjednici; prisutni glasaju na mobitelu ili na papiru.');
                expect(hr).not.toMatch(/Savjetovanje|Obvezujuće/);
                expect(voteNotice({ Binding, Body: 'board', Mode }, 'en')).toMatch(/^A vote at the session: .* decides at its session; those present vote on their phones or on paper\.$/);
            }
        }
        expect(voteNotice({ Binding: 0, Body: 'assembly', Mode: 'vote' }, 'hr')).toMatch(/^Savjetovanje, nije odluka kluba/);
        expect(voteNotice({ Binding: 1, Body: 'assembly' }, 'hr')).toMatch(/^Obvezujuće glasanje/);
    });
    it('the vote\'s routes hand the notice the vote\'s Mode', () => {
        expect(read('src/modules/core/votes/votes.controller.ts')).toMatch(/Mode: cellText\(vote\['Mode'\]\)/);
    });
});

describe('THE PROCS AND THE ROUTES, READ', () => {
    it('the service calls every public Assemblies proc, none of the internal ones; the internal ones exist', () => {
        const svc = read('src/modules/core/votes/assemblies.service.ts');
        const called = [...svc.matchAll(/'(Assembly\w+)'/g)].map((m) => m[1]).sort();
        const names = procNames();
        expect(names.length).toBe(28);
        expect(called).toEqual(names.filter((n) => !INTERNAL.includes(n)));
        for (const n of INTERNAL) expect(names).toContain(n);
    });
    it('A WRITE ASKS ClubWriteCheck AFTER THE ROLE; the call and a round\'s alerts ask ClubSendCheck', () => {
        const role = /CALL `(AssemblyAccess|AssemblyRoundDesk|VoteBoardAccess|VoteMineFill)`\(/;
        for (const n of procNames().filter((x) => !INTERNAL.includes(x))) {
            const s = proc(n);
            if (!/(INSERT INTO|UPDATE|DELETE FROM) `(?!tmp)[A-Z]\w*`/.test(s)) continue;
            const r = s.search(role);
            const w = Math.max(s.search(/CALL `Club(?:Feature)?WriteCheck`\(/), s.indexOf('CALL `AssemblyRoundDesk`('));
            expect({ n, write: r >= 0 && w >= r }).toEqual({ n, write: true });
        }
        expect(proc('AssemblyRoundDesk')).toMatch(/CALL `Club(?:Feature)?WriteCheck`\(/);
        expect(proc('AssemblyCreate')).toMatch(/CALL `ClubSendCheck`\(_ClubID, 'parents'/);
        expect(proc('AssemblyRoundOpen')).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents'/);
        // readers write nothing but temporary tables
        for (const n of ['AssemblyGet', 'AssemblyMineGet', 'AssemblyCardsGet', 'AssemblyProxyFileGet', 'AssemblyMinutesFileGet']) {
            const s = proc(n).replace(/CALL `AssemblyRoundsTick`\(_VoteID\);/, '');
            expect({ n, writes: /(INSERT INTO|UPDATE|DELETE FROM) `(?!tmp)[A-Z]\w*`/.test(s) }).toEqual({ n, writes: false });
        }
    });
    it('ONE VOTE PER MEMBER PER ITEM: a round\'s ballot is VoteCast\'s, which asks AssemblyCastCheck; VoteCasts\' unique key holds it', () => {
        expect(strip(read('mysql/proc/Votes/VoteCast.sql'))).toMatch(/CALL `AssemblyCastCheck`\(_UserID, _VoteID, _MemberID/);
        expect(read('mysql/tables/368_VoteCasts.sql')).toMatch(/UNIQUE KEY `\w+` \(`VoteID`, `MemberID`\)/);
        // nothing else inserts a cast
        const writers = readdirSync(join(API, 'mysql/proc'), { withFileTypes: true }).filter((d) => d.isDirectory())
            .flatMap((d) => readdirSync(join(API, 'mysql/proc', d.name)).filter((f) => /INSERT\s+INTO\s+`VoteCasts`/.test(strip(readFileSync(join(API, 'mysql/proc', d.name, f), 'utf8')))));
        expect(writers).toEqual(['VoteCast.sql']);
    });
    it('NOTHING OF A BODY IN A LOG: every route logs its path only; ballots, paper totals and presence are not audited', () => {
        const c = read('src/modules/core/votes/assemblies.controller.ts');
        for (const line of c.split('\n').filter((l) => /this\.logger\./.test(l))) expect(line).not.toMatch(/\bb\.|Code|Text|JSON\.stringify/);
        const routes = c.split(/\n {4}@(?=Post|Get|Put)/).slice(1);
        const audited = (path: string): boolean => routes.find((r) => r.includes(`'${path}'`))?.includes('runAudited') ?? false;
        for (const path of ['/sessions/rounds/:VoteID/paper/totals', '/sessions/:VoteID/attend', '/sessions/:VoteID/card', '/sessions/:VoteID/join']) expect({ path, audited: audited(path) }).toEqual({ path, audited: false });
        for (const path of ['/clubs/:ClubID/sessions', '/sessions/:VoteID/rounds', '/sessions/:VoteID/proxies', '/sessions/:VoteID/minutes/lock', '/sessions/:VoteID/minutes/pdf', '/sessions/:VoteID/end']) {
            expect({ path, audited: audited(path) }).toEqual({ path, audited: true });
        }
    });
    it('the codes are in the registry and the app\'s i18n; the 403s are forbidden; the tables are the transform\'s; the DB version is 32 or later', () => {
        const registry = read('src/common/errors/errorCode.service.ts');
        const hr = JSON.parse(read('../app/src/assets/i18n/HR.json')) as { errorcode: Record<string, string> };
        const en = JSON.parse(read('../app/src/assets/i18n/EN.json')) as { errorcode: Record<string, string> };
        const codes = [...Array.from({ length: 9 }, (_, i) => String(42269 + i)), ...Array.from({ length: 32 }, (_, i) => String(118266 + i))];
        for (const c of codes) {
            expect({ c, there: new RegExp(`^${c}=`, 'm').test(registry), hr: !!hr.errorcode[c], en: !!en.errorcode[c] }).toEqual({ c, there: true, hr: true, en: true });
        }
        // every code a proc of the folder answers is one of them (or an older one in the registry)
        for (const n of procNames()) for (const m of proc(n).matchAll(/\b(11\d{4})\b/g)) expect({ n, c: m[1], there: new RegExp(`^${m[1]}=`, 'm').test(registry) }).toEqual({ n, c: m[1], there: true });
        for (const c of [118266, 118267, 118287, 118291]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        const transform = read('mysql/transform/ver31_to_ver32.sql');
        for (const t of TABLES82) {
            const name = t.replace(/^\d+_/, '');
            const body = (sql: string): string => (sql.match(new RegExp(`CREATE TABLE IF NOT EXISTS \`${name}\` \\(([\\s\\S]*?)\\) ENGINE`)) ?? ['', ''])[1].replace(/\s+/g, ' ').trim();
            expect({ t, same: body(transform) === body(read(`mysql/tables/${t}.sql`)) && body(transform) !== '' }).toEqual({ t, same: true });
        }
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(32);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(31\), \(32\)/);
    });
});
