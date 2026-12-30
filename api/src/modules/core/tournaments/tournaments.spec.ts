import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ErrorCodeService } from '../../../common/errors/errorCode.service';
import { TournamentEnterDto, TournamentEventSaveDto, TournamentSaveDto, TournamentScheduleDto, TournamentSeedsDto } from './dto';
import { dayLabelHr, matchLine } from './tournamentPdf';
import {
    DrawEntry, DrawMatch, TableMatch, drawShapeOk, eligible, eventRefusal, feeChargeName, fieldRefusal, firstRound, groupTable, groupTables,
    knockoutLines, makeDraw, makeGroups, makeKnockout, makeKnockoutFromGroups, mulberry32, nextOf, nextPow2, resultCounts, roundNameHr,
    roundRobinRounds, roundsOf, seedRanks, seedingOrder, seedsRefusal, tournamentRefusal,
} from './tournamentRules';
import { eventPage } from './tournamentViews';
import { TOURNAMENT_PROCS } from './tournaments.service';
import { TOURNAMENT_CONFIRM_EVERY_SECONDS, TOURNAMENT_CONFIRM_JOB } from './tournamentStepRules';

/**
 * TASK 74 WITHOUT A DATABASE (PLAN §4.21): the draw (seeds and byes for every field size 2-64, round robin 3-8, groups and the knockout
 * after them), the groups' table, the twins of the procs' checks, the DTOs, and the procs' shape: every writer asks who, then
 * ClubWriteCheck, then the feature; what reaches a parent asks ClubSendCheck; a refusal inside a transaction rolls back; every public
 * proc is the service's; the transform is the tables. tournaments.db.spec.ts runs the procs with these functions.
 */
const API_ROOT = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf8');
const proc = (name: string): string => read(`mysql/proc/Tournaments/${name}.sql`);
const FILES = readdirSync(join(API_ROOT, 'mysql/proc/Tournaments')).map((f) => f.replace(/\.sql$/, ''));
const TABLES = ['340_Tournaments', '341_TournamentEvents', '342_TournamentEventGroups', '343_TournamentEntries', '344_TournamentDraws', '345_TournamentMatches'];
const codes = (o: object): string[] => validateSync(o).flatMap(function walk(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(walk)];
});

/** A field of n entries (ids 101..), the first k seeded 1..k. */
const field = (n: number, k: number): DrawEntry[] => Array.from({ length: n }, (_, i) => ({ e: 101 + i, s: i < k ? i + 1 : null }));
const seedOf = (entries: DrawEntry[]): Map<number, number> => new Map(entries.filter((x) => x.s).map((x) => [x.e, x.s ?? 0]));
/** The line (0-based, top to bottom) each entry stands on in a first round. */
const linesOf = (ms: DrawMatch[]): Map<number, number> => {
    const out = new Map<number, number>();
    for (const m of ms) {
        if (m.a !== null) out.set(m.a, (m.s - 1) * 2);
        if (m.b !== null) out.set(m.b, (m.s - 1) * 2 + 1);
    }
    return out;
};

describe('the knockout\'s shape (tournamentRules.ts)', () => {
    it('the lines, the rounds, the next match', () => {
        expect([1, 2, 3, 4, 5, 8, 9, 33, 64].map(nextPow2)).toEqual([2, 2, 4, 4, 8, 8, 16, 64, 64]);
        expect([2, 4, 8, 16, 32, 64].map(roundsOf)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(seedingOrder(2)).toEqual([1, 2]);
        expect(seedingOrder(4)).toEqual([1, 4, 3, 2]);
        expect(seedingOrder(8)).toEqual([1, 8, 5, 4, 3, 6, 7, 2]);
        for (const size of [2, 4, 8, 16, 32, 64]) {
            const o = seedingOrder(size);
            expect([...o].sort((a, b) => a - b)).toEqual(Array.from({ length: size }, (_, i) => i + 1));
            for (let j = 0; j < size / 2; j++) expect(o[2 * j] + o[2 * j + 1]).toBe(size + 1);   // rank r meets size + 1 - r
        }
        expect(nextOf(1, 1)).toEqual({ round: 2, slot: 1, side: 1 });
        expect(nextOf(1, 2)).toEqual({ round: 2, slot: 1, side: 2 });
        expect(nextOf(2, 3)).toEqual({ round: 3, slot: 2, side: 1 });
        expect(roundNameHr(3, 3)).toBe('Finale');
        expect(roundNameHr(2, 3)).toBe('Polufinale');
        expect(roundNameHr(1, 3)).toBe('Četvrtfinale');
        expect(roundNameHr(1, 5)).toBe('1. kolo');
    });

    it('the random part is one function of its seed (mulberry32): the same seed, the same draw', () => {
        const a = mulberry32(42);
        const b = mulberry32(42);
        const xs = Array.from({ length: 50 }, () => a());
        expect(Array.from({ length: 50 }, () => b())).toEqual(xs);
        expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
        expect(makeKnockout(field(13, 4), 7)).toEqual(makeKnockout(field(13, 4), 7));
        const draws = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => JSON.stringify(makeKnockout(field(13, 4), s).matches)));
        expect(draws.size).toBeGreaterThan(4);
    });
});

describe('SEEDS AND BYES FOR EVERY FIELD SIZE 2-64 (PLAN §4.21 step 3)', () => {
    it('every entry once, no empty match, the byes to the top seeds, the seeds on their lines, for every n and number of seeds', () => {
        let checked = 0;
        for (let n = 2; n <= 64; n++) {
            const size = nextPow2(n);
            const byes = size - n;
            for (const k of [...new Set([0, 1, 2, 3, 4, Math.min(8, Math.floor(n / 2)), Math.min(16, Math.floor(n / 2)), Math.floor(n / 2)])].filter((x) => x <= n / 2)) {
                for (const rs of [1, 99, 4242]) {
                    const entries = field(n, k);
                    const plan = makeKnockout(entries, rs);
                    const seeds = seedOf(entries);
                    expect({ n, k, rs, ok: drawShapeOk('knockout', entries.map((x) => x.e), plan, 0) }).toEqual({ n, k, rs, ok: true });
                    expect(plan.size).toBe(size);
                    const withBye = plan.matches.filter((m) => m.a === null || m.b === null).map((m) => m.a ?? m.b ?? 0);
                    expect(withBye.length).toBe(byes);
                    // THE BYES GO TO THE TOP SEEDS: seeds 1..min(byes, k) all have one, and a seed without one only when every bye is taken by a better seed
                    const seededByes = withBye.filter((e) => seeds.has(e)).map((e) => seeds.get(e) ?? 0).sort((a, b) => a - b);
                    expect({ n, k, seededByes }).toEqual({ n, k, seededByes: Array.from({ length: Math.min(byes, k) }, (_, i) => i + 1) });
                    // THE SEEDS' LINES: 1 at the top, 2 at the bottom; 1-2 in other halves, 1-4 in other quarters, 1-8 in other eighths
                    const lines = linesOf(plan.matches);
                    const lineOfSeed = (s: number): number => lines.get(entries[s - 1].e) ?? -1;
                    if (k >= 1) expect(lineOfSeed(1)).toBe(0);
                    if (k >= 2) expect(lineOfSeed(2)).toBe(size - 1);
                    for (const [count, parts] of [[2, 2], [4, 4], [8, 8], [16, 16]] as const) {
                        if (k < count || size < parts * 2) continue;
                        const part = new Set(Array.from({ length: count }, (_, i) => Math.floor(lineOfSeed(i + 1) / (size / parts))));
                        expect({ n, k, count, distinct: part.size }).toEqual({ n, k, count, distinct: count });
                    }
                    // two seeds never meet in the first round
                    for (const m of plan.matches) expect({ n, k, both: m.a !== null && m.b !== null && seeds.has(m.a) && seeds.has(m.b) }).toEqual({ n, k, both: false });
                    checked++;
                }
            }
        }
        expect(checked).toBeGreaterThan(1000);
    });

    it('the seeds\' ranks by their tier: 3-4 drawn between them, 5-8 among ALL four places even with two seeds; the unseeded fill the rest', () => {
        const seen = new Set<string>();
        const seen56 = new Set<string>();
        for (let rs = 1; rs <= 40; rs++) {
            const r = seedRanks(8, 32, mulberry32(rs));
            expect(r.slice(0, 2)).toEqual([1, 2]);
            expect([...r.slice(2, 4)].sort()).toEqual([3, 4]);
            expect([...r.slice(4, 8)].sort()).toEqual([5, 6, 7, 8]);
            seen.add(r.slice(2, 4).join());
            const six = seedRanks(6, 16, mulberry32(rs));
            expect(six.slice(4).every((x) => x >= 5 && x <= 8)).toBe(true);
            seen56.add([...six.slice(4)].sort().join());
            const lines = knockoutLines(field(20, 8), mulberry32(rs));
            expect(lines.filter((x) => x !== null).sort()).toEqual(field(20, 8).map((x) => x.e));
        }
        expect(seen.size).toBe(2);                                        // both orders of seeds 3 and 4 come up
        expect(seen56.size).toBeGreaterThan(2);                           // seeds 5 and 6 are not always on places 5 and 6
    });

    it('a field of 2 is a final; of 6 with 2 seeds the seeds have the byes (the task\'s example)', () => {
        expect(makeKnockout(field(2, 0), 1).matches).toEqual([{ st: 'knockout', g: 0, r: 1, s: 1, a: expect.any(Number), b: expect.any(Number), la: '', lb: '' }]);
        const plan = makeKnockout(field(6, 2), 5);
        expect(plan.size).toBe(8);
        expect(plan.matches[0]).toMatchObject({ s: 1, a: 101, b: null });   // seed 1 on line 1, a bye
        expect(plan.matches[3]).toMatchObject({ s: 4, a: null, b: 102 });   // seed 2 on line 8, a bye
        expect(plan.matches.filter((m) => m.a !== null && m.b !== null)).toHaveLength(2);
    });
});

describe('ROUND ROBIN 3-8 and GROUPS', () => {
    it('every pair once, nobody twice in a round, n - 1 rounds (n for an odd field)', () => {
        for (let n = 3; n <= 8; n++) {
            const ids = Array.from({ length: n }, (_, i) => i + 1);
            const rounds = roundRobinRounds(ids);
            expect(rounds.length).toBe(n % 2 === 0 ? n - 1 : n);
            const pairs = new Set<string>();
            for (const r of rounds) {
                const inRound = r.flat();
                expect(new Set(inRound).size).toBe(inRound.length);
                for (const [a, b] of r) pairs.add(`${String(Math.min(a, b))}-${String(Math.max(a, b))}`);
            }
            expect(pairs.size).toBe((n * (n - 1)) / 2);
            const plan = makeDraw('roundrobin', field(n, 0), { groupCount: 0 }, 3);
            expect({ n, ok: drawShapeOk('roundrobin', field(n, 0).map((x) => x.e), plan, 1) }).toEqual({ n, ok: true });
            expect(plan.size).toBe(0);
        }
    });

    it('groups: seeds in a snake, the rest into the smallest group, every group 3-8 and a round robin', () => {
        for (let gc = 2; gc <= 8; gc++) {
            for (const n of [gc * 3, gc * 3 + 1, gc * 4 + Math.floor(gc / 2), gc * 8]) {
                if (n > 64) continue;
                const k = Math.min(gc * 2, Math.floor(n / 2));
                const entries = field(n, k);
                const groups = makeGroups(entries, gc, mulberry32(n * 7 + gc));
                const sizes = groups.map((g) => g.length);
                expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
                // seed i (0-based) in group i mod gc on an even lap, gc - 1 - (i mod gc) on an odd one
                for (let i = 0; i < k; i++) {
                    const lap = Math.floor(i / gc);
                    const want = lap % 2 === 0 ? i % gc : gc - 1 - (i % gc);
                    expect({ gc, n, i, g: groups.findIndex((g) => g.includes(101 + i)) }).toEqual({ gc, n, i, g: want });
                }
                const plan = makeDraw('groups_knockout', entries, { groupCount: gc }, 11);
                expect({ gc, n, ok: drawShapeOk('groups_knockout', entries.map((x) => x.e), plan, gc) }).toEqual({ gc, n, ok: true });
            }
        }
        expect(fieldRefusal('groups_knockout', 5, 2)).toBe(118144);
        expect(fieldRefusal('groups_knockout', 6, 2)).toBe(0);
        expect(fieldRefusal('roundrobin', 9, 0)).toBe(118144);
        expect(fieldRefusal('knockout', 1, 0)).toBe(118144);
        expect(fieldRefusal('knockout', 64, 0)).toBe(0);
    });

    it('GROUPS INTO A KNOCKOUT: the winners take the top lines (the byes), no first-round rematch of a group, a runner-up in the other half from its winner', () => {
        for (let gc = 2; gc <= 8; gc++) {
            for (const adv of [1, 2]) {
                const standings = Array.from({ length: gc }, (_, g) => [1000 + g * 10 + 1, 1000 + g * 10 + 2, 1000 + g * 10 + 3]);
                const plan = makeKnockoutFromGroups(standings, adv);
                const q = gc * adv;
                expect(plan.size).toBe(nextPow2(q));
                const all = plan.matches.flatMap((m) => [m.a, m.b]).filter((x): x is number => x !== null);
                expect(all.sort()).toEqual(standings.flatMap((s) => s.slice(0, adv)).sort());
                // labels name the group and the place
                for (const m of plan.matches) {
                    if (m.a !== null) expect(m.la).toBe(`${String.fromCharCode(65 + Math.floor((m.a - 1000) / 10))}${String(m.a % 10)}`);
                    if (m.b !== null) expect(m.lb).toBe(`${String.fromCharCode(65 + Math.floor((m.b - 1000) / 10))}${String(m.b % 10)}`);
                }
                // the byes face the winners first (every winner has one when there are more byes than groups)
                const byeTo = plan.matches.filter((x) => x.a === null || x.b === null).map((m) => (m.a ?? m.b ?? 0) % 10);
                const byes = plan.size - q;
                expect({ gc, adv, winners: byeTo.filter((p) => p === 1).length }).toEqual({ gc, adv, winners: Math.min(byes, gc) });
                if (adv === 2) {
                    for (const m of plan.matches) {
                        if (m.a !== null && m.b !== null) expect({ gc, rematch: Math.floor(m.a / 10) === Math.floor(m.b / 10) }).toEqual({ gc, rematch: false });
                    }
                    if (gc % 2 === 0) {
                        const lines = linesOf(plan.matches);
                        for (let g = 0; g < gc; g++) {
                            const half = (e: number): number => ((lines.get(e) ?? 0) < plan.size / 2 ? 0 : 1);
                            expect({ gc, g, apart: half(standings[g][0]) !== half(standings[g][1]) }).toEqual({ gc, g, apart: true });
                        }
                    }
                }
            }
        }
    });
});

describe('THE TABLE: wins, then sets, then games, then the draw\'s order', () => {
    const played = (a: number, b: number, sets: number[][], winnerSide: 1 | 2, kind = 'sets'): TableMatch =>
        ({ a, b, status: 'played', resultStatus: 'confirmed', kind, sets, winnerSide });
    it('what a result counts', () => {
        expect(resultCounts('sets', [[6, 4], [6, 3]], 1)).toEqual([2, 0, 12, 7]);
        expect(resultCounts('sets', [[6, 4], [3, 6], [10, 8]], 1)).toEqual([2, 1, 10, 10]);   // a super tie-break: a set, 1:0 in games
        expect(resultCounts('walkover', null, 2)).toEqual([0, 2, 0, 12]);
        expect(resultCounts('retired', [[6, 2], [2, 1]], 1)).toEqual([2, 0, 8, 3]);            // the winner credited the sets it needed
        expect(resultCounts('retired', [[2, 6], [3, 1]], 1)).toEqual([2, 1, 5, 7]);
    });
    it('the order, a pending result not counted', () => {
        const ids = [1, 2, 3, 4];
        const rows = groupTable(ids, [
            played(1, 2, [[6, 4], [6, 4]], 1), played(3, 4, [[6, 0], [6, 0]], 1), played(1, 3, [[4, 6], [4, 6]], 2),
            played(2, 4, [[6, 1], [6, 1]], 1), played(1, 4, [[6, 3], [6, 3]], 1),
            { a: 2, b: 3, status: 'ready', resultStatus: 'pending', kind: 'sets', sets: [[6, 0], [6, 0]], winnerSide: 1 },
        ]);
        expect(rows.map((r) => [r.entryId, r.place, r.wins, r.played])).toEqual([[3, 1, 2, 2], [1, 2, 2, 3], [2, 3, 1, 2], [4, 4, 0, 3]]);
        // equal wins: the set difference decides (3: +4, 1: +2)
        expect(rows[0].setsWon - rows[0].setsLost).toBe(4);
    });
    it('equal wins and sets: the games; all equal: the draw\'s order', () => {
        const rows = groupTable([5, 6, 7], [played(5, 6, [[7, 6], [7, 6]], 1), played(6, 7, [[6, 0], [6, 0]], 1), played(7, 5, [[6, 0], [6, 0]], 1)]);
        expect(rows.map((r) => r.entryId)).toEqual([6, 7, 5]);   // all 1 win, 2:2 sets; games 6: +10, 7: 0, 5: -10
        expect(groupTable([9, 8], []).map((r) => r.entryId)).toEqual([9, 8]);
    });
    it('the event page works the tables out from the procs\' rows', () => {
        const d = [[{ _set: 'event', TournamentEventID: 1, Format: 'groups_knockout' }],
            [{ _set: 'entries', EntryID: 1, Name: 'Ana', PartnerName: '' }, { _set: 'entries', EntryID: 2, Name: 'Iva', PartnerName: 'Mia' }, { _set: 'entries', EntryID: 3, Name: 'Eva', PartnerName: '' }],
            [{ _set: 'draw', DrawID: 4, Size: 0, Entries: '[{"e":1,"s":null}]', GroupEntries: '[[1,2,3]]' }],
            [{ _set: 'matches', MatchID: 9, Stage: 'group', GroupNo: 1, Entry1ID: 2, Entry2ID: 1, Status: 'played', ResultStatus: 'confirmed', Kind: 'sets', Sets: '[[6,1],[6,1]]', WinnerSide: 1 }]];
        const page = eventPage(d);
        expect((page['tables'] as { rows: { entryId: number; Name: string }[] }[])[0].rows.map((r) => [r.entryId, r.Name])).toEqual([[2, 'Iva / Mia'], [3, 'Eva'], [1, 'Ana']]);   // Eva 0:0 sets before Ana 0:2
        expect((page['matches'] as { Sets: unknown }[])[0].Sets).toEqual([[6, 1], [6, 1]]);
        expect(groupTables(null, [])).toEqual([]);
    });
});

describe('the twins of the procs\' checks; the PDF\'s words', () => {
    const t = { name: 'Zimski turnir', startDate: '2027-01-09', endDate: '2027-01-10', matchMinutes: 90, note: '', status: 'draft', isNew: true, today: '2026-12-22' };
    it('a tournament (118126)', () => {
        expect(tournamentRefusal(t)).toBe(0);
        expect(tournamentRefusal({ ...t, name: 'Z' })).toBe(118126);
        expect(tournamentRefusal({ ...t, endDate: '2027-01-08' })).toBe(118126);
        expect(tournamentRefusal({ ...t, endDate: '2027-02-09' })).toBe(118126);           // 32 days
        expect(tournamentRefusal({ ...t, endDate: '2027-02-08' })).toBe(0);                // 31 days
        expect(tournamentRefusal({ ...t, startDate: '2026-12-01', endDate: '2026-12-02' })).toBe(118126);
        expect(tournamentRefusal({ ...t, startDate: '2026-12-01', endDate: '2026-12-02', isNew: false })).toBe(0);
        expect(tournamentRefusal({ ...t, matchMinutes: 100 })).toBe(118126);
        expect(tournamentRefusal({ ...t, matchMinutes: 255 })).toBe(118126);
    });
    it('an event (118129)', () => {
        const e = { name: 'Muški singl', kind: 'singles', joinScope: 'all', maxEntries: 16, entryDeadline: '2027-01-05', feeCents: 1000, format: 'knockout', tournamentEnd: '2027-01-10' };
        expect(eventRefusal(e)).toBe(0);
        expect(eventRefusal({ ...e, maxEntries: 65 })).toBe(118129);
        expect(eventRefusal({ ...e, entryDeadline: '2027-01-11' })).toBe(118129);
        expect(eventRefusal({ ...e, feeCents: 100001 })).toBe(118129);
        expect(eventRefusal({ ...e, joinScope: 'groups' })).toBe(118129);
        expect(eventRefusal({ ...e, joinScope: 'groups', groupIDs: [3] })).toBe(0);
        expect(eventRefusal({ ...e, format: 'roundrobin', maxEntries: 9 })).toBe(118129);
        expect(eventRefusal({ ...e, format: 'roundrobin', maxEntries: 8 })).toBe(0);
        expect(eventRefusal({ ...e, format: 'groups_knockout', groupCount: 4, advance: 2, maxEntries: 16 })).toBe(0);
        expect(eventRefusal({ ...e, format: 'groups_knockout', groupCount: 4, advance: 3, maxEntries: 16 })).toBe(118129);
        expect(eventRefusal({ ...e, format: 'groups_knockout', groupCount: 4, advance: 2, maxEntries: 11 })).toBe(118129);
        expect(eventRefusal({ ...e, bornFrom: '2015-01-01', bornTo: '2014-01-01' })).toBe(118129);
    });
    it('the seeds (118141), who may play, the fee\'s name', () => {
        expect(seedsRefusal([1, 2, 3], 6)).toBe(0);
        expect(seedsRefusal([1, 2, 3, 4], 7)).toBe(118141);
        expect(seedsRefusal([1, 3], 6)).toBe(118141);
        expect(seedsRefusal([1, 1], 6)).toBe(118141);
        expect(eligible({ birthDate: '2015-03-01', left: false, inGroups: false }, { joinScope: 'all', bornFrom: '2014-01-01' })).toBe(true);
        expect(eligible({ birthDate: null, left: false, inGroups: true }, { joinScope: 'all', bornFrom: '2014-01-01' })).toBe(false);
        expect(eligible({ birthDate: '2010-01-01', left: false, inGroups: false }, { joinScope: 'groups' })).toBe(false);
        expect(eligible({ birthDate: '2010-01-01', left: true, inGroups: true }, { joinScope: 'all' })).toBe(false);
        expect(feeChargeName('Zimski turnir', 'Muški singl')).toBe('Kotizacija: Zimski turnir – Muški singl');
        expect(feeChargeName('x'.repeat(70), 'y'.repeat(30)).length).toBe(80);
    });
    it('the PDF\'s lines', () => {
        expect(dayLabelHr('2026-12-26')).toBe('subota, 26. 12. 2026.');
        expect(matchLine({ Name1: 'Ana', Name2: '', Status: 'bye' })).toBe('Ana: slobodan prolaz');
        expect(matchLine({ Name1: 'Ana', Seed1: 1, Name2: 'Iva', Status: 'played', ScoreText: '6:4 6:3' })).toBe('Ana (1) – Iva   6:4 6:3');
        expect(matchLine({ Name1: 'Ana', Name2: 'Iva', Status: 'ready', StartLocal: '2026-12-26 09:00', Court: 'Teren 1' })).toBe('Ana – Iva   26. 12. 09:00, Teren 1');
        expect(matchLine({ Name1: '', Label1: 'A1', Name2: '', Status: 'waiting' })).toBe('A1 (čeka) – (čeka)');
    });
    it('the first round from ranks with labels', () => {
        expect(firstRound([7, 8, 9], 4, ['A1', 'B1', 'A2'])).toEqual([
            { st: 'knockout', g: 0, r: 1, s: 1, a: 7, b: null, la: 'A1', lb: '' },
            { st: 'knockout', g: 0, r: 1, s: 2, a: 9, b: 8, la: 'A2', lb: 'B1' },
        ]);
    });
});

describe('the DTOs', () => {
    it('keep out what is not a value (42230-42236)', () => {
        expect(codes(plainToInstance(TournamentSaveDto, { SectionID: 1, Name: 'Turnir', StartDate: '2027-01-09', EndDate: '2027-01-10' }))).toEqual([]);
        expect(codes(plainToInstance(TournamentSaveDto, { SectionID: 1, Name: 'Turnir', StartDate: '9.1.2027', EndDate: '2027-01-10' }))).toEqual(['42231']);
        expect(codes(plainToInstance(TournamentSaveDto, { SectionID: 1, Name: 'T', StartDate: '2027-01-09', EndDate: '2027-01-10', Status: 'live' }))).toEqual(['42231']);
        const ev = { Name: 'Muški singl', Kind: 'singles', JoinScope: 'all', MaxEntries: 16, EntryDeadline: '2027-01-05', Format: 'knockout' };
        expect(codes(plainToInstance(TournamentEventSaveDto, ev))).toEqual([]);
        expect(codes(plainToInstance(TournamentEventSaveDto, { ...ev, BornFrom: '' }))).toEqual([]);
        expect(codes(plainToInstance(TournamentEventSaveDto, { ...ev, Format: 'swiss' }))).toEqual(['42232']);
        expect(codes(plainToInstance(TournamentEnterDto, { MemberID: 3, PartnerMemberID: 4 }))).toEqual([]);
        expect(codes(plainToInstance(TournamentEnterDto, { MemberID: -1 }))).toEqual(['42233']);
        expect(codes(plainToInstance(TournamentSeedsDto, { Seeds: [{ EntryID: 3, Seed: 1 }] }))).toEqual([]);
        expect(codes(plainToInstance(TournamentSeedsDto, { Seeds: [{ EntryID: 3, Seed: 0 }] }))).toEqual(['42234']);
        expect(codes(plainToInstance(TournamentScheduleDto, { PlaceID: 3, StartLocal: '2027-01-09 09:00', NotBefore: true }))).toEqual([]);
        expect(codes(plainToInstance(TournamentScheduleDto, { PlaceID: 3, StartLocal: '2027-01-09 9:00' }))).toEqual(['42235']);
        expect(codes(plainToInstance(TournamentScheduleDto, { StartLocal: null }))).toEqual([]);
    });
});

describe('the procs say the same (mysql/proc/Tournaments/)', () => {
    it('the limits of the twins are the procs\'', () => {
        const ev = proc('TournamentEventSave');
        expect(ev).toContain('myadvance NOT BETWEEN 1 AND 2');
        expect(ev).toContain('IFNULL(_MaxEntries, 0) NOT BETWEEN 2 AND 64');
        expect(ev).toContain('100000');
        const ts = proc('TournamentSave');
        for (const v of ['30', '240', '15', '300']) expect(ts).toContain(v);
        expect(proc('TournamentDrawSave')).toContain("(myformat = 'knockout' AND myn NOT BETWEEN 2 AND 64) OR (myformat = 'roundrobin' AND myn NOT BETWEEN 3 AND 8)");
        expect(proc('TournamentResultEnter')).toContain('UTC_TIMESTAMP() + INTERVAL 48 HOUR');
        expect(proc('TournamentKnockoutBuild')).toMatch(/\(m\.`Slot` \+ 1\) DIV 2|\(s\.`Slot` \+ 1\) DIV 2|\(`Slot` \+ 1\) DIV 2/);
        expect(proc('TournamentResultEnter')).toContain('CALL `MatchScoreCheck`(');
    });

    it('EVERY WRITER asks who, then ClubWriteCheck before its transaction, then the feature; what reaches a parent asks ClubSendCheck', () => {
        const writers = ['TournamentSave', 'TournamentEventSave', 'TournamentEventStatusSet', 'TournamentEnter', 'TournamentPartnerAnswer', 'TournamentEntryWithdraw',
            'TournamentSeedsSet', 'TournamentDrawSave', 'TournamentMatchSchedule', 'TournamentResultEnter', 'TournamentResultConfirm', 'TournamentResultDispute'];
        for (const name of writers) {
            const sql = proc(name);
            const who = sql.search(/SELECT 11\d{4} AS exit_code/);
            const write = sql.search(/CALL `Club(?:Feature)?WriteCheck`\((myclub|_ClubID), (?:'\w+', )?mycode\);/);
            const feature = sql.indexOf("'tournaments', mycode);");
            const tx = sql.indexOf('START TRANSACTION');
            expect({ name, ok: who > 0 && write > who && feature > write && (tx < 0 || write < tx) }).toEqual({ name, ok: true });
        }
        // (TournamentResultDispute tells the board only: staff)
        for (const name of ['TournamentEnter', 'TournamentPartnerAnswer', 'TournamentEntryWithdraw', 'TournamentDrawSave', 'TournamentMatchSchedule', 'TournamentResultEnter',
            'TournamentResultConfirm', 'TournamentEventStatusSet']) {
            expect({ name, send: /CALL `ClubSendCheck`\(myclub, 'parents', my(send|code)\);/.test(proc(name)) }).toEqual({ name, send: true });
        }
        // a refusal after START TRANSACTION rolls back first
        for (const name of FILES) {
            const sql = proc(name);
            const tx = sql.indexOf('START TRANSACTION');
            if (tx < 0) continue;
            const after = sql.slice(tx);
            for (const m of after.matchAll(/SELECT (11\d{4}|mycode) AS exit_code; LEAVE MyProc;/g)) {
                const before = after.slice(Math.max(0, (m.index ?? 0) - 40), m.index);
                expect({ name, code: m[1], rollback: /ROLLBACK;\s*$/.test(before) }).toEqual({ name, code: m[1], rollback: true });
            }
        }
        // never a helper: the player's own or a FULL guardian
        expect(proc('TournamentSidesOf')).toMatch(/IN \('own', 'full'\)/);
        expect(proc('TournamentAccessGet')).toContain("'full'");
        // every proc listed for the service but the internal ones
        for (const name of FILES) {
            const internal = /-- INTERNAL/.test(proc(name));
            expect({ name, listed: (TOURNAMENT_PROCS as readonly string[]).includes(name) }).toEqual({ name, listed: !internal });
        }
    });

    it('ONE PLACE EACH: the bracket moves in TournamentMatchFinish / Advance, a court is held by a block, the fee is a charge of TournamentChargeMake; no conversation', () => {
        for (const name of FILES) {
            const sql = proc(name).replace(/--[^\n]*/g, '');
            const winner = /UPDATE `TournamentMatches`[^;]*`WinnerEntryID` =/.test(sql);
            expect({ name, winner }).toEqual({ name, winner: ['TournamentMatchFinish', 'TournamentKnockoutBuild', 'TournamentMatchAdvance'].includes(name) && winner });
            const charge = /INSERT INTO `Charges`/.test(sql);
            expect({ name, charge }).toEqual({ name, charge: name === 'TournamentChargeMake' });
            expect({ name, chat: /Conversation|Messages/.test(sql) }).toEqual({ name, chat: false });
        }
        for (const name of ['TournamentResultEnter', 'TournamentResultConfirm', 'TournamentResultsRun']) {
            expect({ name, finish: proc(name).includes('CALL `TournamentMatchFinish`(') }).toEqual({ name, finish: true });
        }
        expect(proc('TournamentMatchSchedule')).toContain('INSERT INTO `CourtBlocks`');
        expect(proc('TournamentMatchSchedule')).toContain('CALL `CourtBusyFill`(');
        expect(proc('TournamentMatchSchedule')).toContain('CALL `CourtBookingClashesSelect`(');
        expect(read('mysql/proc/Courts/CourtBlockRemove.sql')).toContain('SELECT 118146 AS exit_code');
        expect(read('mysql/proc/CourtPrices/CourtChargeDrop.sql')).toContain("mytype IN ('training', 'event_fee')");
        expect(read('mysql/proc/Clubs/ClubFeaturesFill.sql')).toMatch(/'tournaments', 'racket', 0/);
    });

    it('the codes: in the registry and in the app\'s; no such tournament, event, match, not yours a 403', () => {
        const reg = new ErrorCodeService();
        const hr = JSON.parse(read('../app/src/assets/i18n/HR.json')) as { errorcode: Record<string, string> };
        const en = JSON.parse(read('../app/src/assets/i18n/EN.json')) as { errorcode: Record<string, string> };
        const used = new Set(FILES.flatMap((f) => [...proc(f).matchAll(/SELECT (118\d{3}) AS exit_code/g)].map((m) => Number(m[1]))));
        for (const c of [...Array.from({ length: 27 }, (_, i) => 118126 + i), 42230, 42231, 42232, 42233, 42234, 42235, 42236]) {
            expect({ c, has: reg.giveMeMessage(String(c)).length > 0, hr: !!hr.errorcode[String(c)], en: !!en.errorcode[String(c)] }).toEqual({ c, has: true, hr: true, en: true });
        }
        for (const c of used) expect({ c, has: reg.giveMeMessage(String(c)).length > 0 }).toEqual({ c, has: true });
        for (const c of [118128, 118130, 118134, 118138, 118147]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118132, 118133, 118142, 118151]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });

    it('the transform v25 -> v26 is the tables: every new table word for word, the columns and types it adds, the version', () => {
        const tr = read('mysql/transform/ver25_to_ver26.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        for (const f of TABLES) {
            const t = f.replace(/^\d+_/, '');
            expect({ t, same: create(tr, t) === create(read(`mysql/tables/${f}.sql`), t) }).toEqual({ t, same: true });
        }
        expect(tr).toContain("COLUMN_NAME = 'TournamentMatchID'");
        expect(read('mysql/tables/320_CourtBlocks.sql')).toContain('`TournamentMatchID`');
        expect(tr).toContain("enum('ladder','tournament')");
        expect(read('mysql/tables/337_MatchResults.sql')).toContain("`Context`            enum('ladder','tournament')");
        const enumOf = (s: string): string => /`Type`\s+(?:ENUM|enum)\(([^)]*)\)/.exec(s)?.[1] ?? '';
        // the table's list starts with this transform's (a later version adds its types at the end: task 77's instalments)
        expect(enumOf(read('mysql/tables/29_Notifications.sql')).startsWith(enumOf(tr))).toBe(true);
        for (const t of ['tournament_partner', 'tournament_entry', 'tournament_draw', 'tournament_match', 'tournament_result', 'tournament_disputed']) {
            expect(enumOf(tr)).toContain(`'${t}'`);
            expect(read('src/modules/core/clubs/clubsNotify.service.ts')).toContain(`${t}:`);
        }
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 26 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(26);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(25\),\s*\(26\)/);
        for (const f of [...TABLES.map((x) => `mysql/tables/${x}.sql`), 'mysql/transform/ver25_to_ver26.sql', ...FILES.map((x) => `mysql/proc/Tournaments/${x}.sql`)]) {
            expect({ f, fourByte: /[\u{10000}-\u{10FFFF}]/u.test(read(f)), caseStatement: /END CASE/.test(read(f)) }).toEqual({ f, fourByte: false, caseStatement: false });
        }
    });

    it('the erase and the export know every new table with a person; the data-rights page names them; the hourly run', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        const exp = read('mysql/proc/Users/UserDataExportGet.sql');
        for (const t of ['Tournaments', 'TournamentEvents', 'TournamentEntries', 'TournamentDraws', 'TournamentMatches']) {
            expect({ t, erase: erase.includes(`\`${t}\``) }).toEqual({ t, erase: true });
            expect({ t, exp: exp.includes(`\`${t}\``) }).toEqual({ t, exp: true });
        }
        for (const s of ['tournamentEntriesOfYou', 'tournamentMatchesOfYou', 'tournamentResultsByYou', 'tournamentsKeptByYou']) expect(exp).toContain(`'${s}' AS _set`);
        const rights = read('docs/DATA-rights.md');
        for (const t of TABLES.map((f) => f.replace(/^\d+_/, ''))) expect({ t, named: rights.includes(`| \`${t}\` |`) }).toEqual({ t, named: true });
        expect(TOURNAMENT_CONFIRM_JOB).toBe('tournament-confirm');
        expect(TOURNAMENT_CONFIRM_EVERY_SECONDS).toBe(3600);
    });
});
