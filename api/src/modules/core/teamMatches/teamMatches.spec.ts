import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';

import {
    CODES, LIMITS, PLAIN_LIST, TEAM_MATCH_SPORTS, code, fixtureDate, fixtureEnd, fixtureTime, fixtureVenue, isYoung, lineupComplete, lineupRefusal,
    matchLines, minuteAt, parseFixturesCsv, periodOffset, publicName, reportText, scoreOf, seasonCsv, seasonCsvName, seasonLines, seasonTable,
    sportRulesOf, squadRefusal, statsMinAgeOk, tapRefusal, teamRecord, type LineupLine, type MatchTap, type StatMatch, type StatTap, type StoredTap,
    type TeamMatchSport,
} from './teamMatchRules';

const API = join(__dirname, '../../../..');
const read = (p: string): string => readFileSync(join(API, p), 'utf8');

/**
 * TASK 79'S RULES BY SPORT, PURE (PLAN §4.24): the proc's twin of the sports' list, then each sport's squad, lineup, taps, score and
 * minutes, the age limit, the public name, the report and the fixtures' CSV. The database runs are teamMatches.db.spec.ts.
 */
describe('the sports list: TeamMatchSportFill = TEAM_MATCH_SPORTS', () => {
    it('the proc carries the same rows between its markers, in the file\'s order, the plain list last', () => {
        const sql = read('mysql/proc/TeamMatches/TeamMatchSportFill.sql');
        const block = sql.slice(sql.indexOf('-- MATCH-SPORTS-BEGIN'), sql.indexOf('-- MATCH-SPORTS-END'));
        const rows = [...block.matchAll(/\(\s*'([^']*)',\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']*)',\s*'([^']*)',\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*(\d+)\)/g)]
            .map((m) => ({
                code: m[1], lineup: m[2] === '1', onFieldMin: Number(m[3]), onFieldMax: Number(m[4]), squadMax: Number(m[5]), numberMin: Number(m[6]),
                numberMax: Number(m[7]), positions: m[8] ? m[8].split(',') : [], goalkeeper: m[9], periods: Number(m[10]), periodMinutes: Number(m[11]),
                extraPeriods: Number(m[12]), extraMinutes: Number(m[13]), score: m[14], taps: m[15].split(','), clock: m[16], medicalBlock: m[17] === '1',
            }));
        const strip = (s: TeamMatchSport) => ({ ...s, periodWord: undefined, positions: [...s.positions], taps: [...s.taps] });
        expect(rows.map((r) => ({ ...r, periodWord: undefined }))).toEqual([...TEAM_MATCH_SPORTS, PLAIN_LIST].map(strip));
    });
    it('the six are the team sports of the list (Sports codes), every other team sport the plain list', () => {
        const sports = read('mysql/tables/199_Sports.sql');
        for (const s of TEAM_MATCH_SPORTS) expect(sports).toMatch(new RegExp(`'${s.code}'[^\\n]*'team'`));
        expect(sportRulesOf('ragbi')).toBe(PLAIN_LIST);
        expect(sportRulesOf(null).code).toBe('');
        expect(sportRulesOf('nogomet').onFieldMax).toBe(11);
    });
    it('every code the rules name is in the registry, and the 403s are 403', () => {
        const reg = read('src/common/errors/errorCode.service.ts');
        for (const n of Object.values(CODES)) expect(reg).toMatch(new RegExp(`^${code(n)}=`, 'm'));
        const status = read('src/common/database/exitStatus.ts');
        for (const c of [118191, 118193, 118212]) expect(status).toContain(String(c));
    });
});

const lines = (n: number, gk = 1, extra: Partial<LineupLine> = {}): LineupLine[] => Array.from({ length: n }, (_, i) => ({
    MemberID: i + 1, Starter: 1, Position: i < gk ? 'GK' : '', ShirtNo: i + 1, ...extra,
}));
const squad = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

describe('the lineup by sport', () => {
    it('football: 11 starters with one goalkeeper; 12 too many; two goalkeepers not complete; a youth 7-a-side is fine', () => {
        const f = sportRulesOf('nogomet');
        expect(lineupRefusal(f, squad(18), lines(11), 'now')).toBe(0);
        expect(lineupRefusal(f, squad(18), lines(12), 'manual')).toBe(code(CODES.startersFull));
        expect(lineupRefusal(f, squad(18), lines(11, 2), 'now')).toBe(code(CODES.incomplete));
        expect(lineupRefusal(f, squad(18), lines(11, 2), 'manual')).toBe(0);
        expect(lineupRefusal(f, squad(10), lines(7), 'now')).toBe(0);
        expect(lineupRefusal(f, squad(10), lines(4), 'now')).toBe(code(CODES.incomplete));
        expect(lineupRefusal(f, squad(5), lines(6), 'manual')).toBe(code(CODES.notInSquad));
        expect(lineupRefusal(f, squad(18), [...lines(10), { MemberID: 11, Starter: 1, Position: 'C', ShirtNo: 11 }], 'manual')).toBe(code(CODES.position));
        expect(lineupRefusal(f, squad(18), [...lines(10), { MemberID: 11, Starter: 1, Position: '', ShirtNo: 10 }], 'manual')).toBe(code(CODES.number));
    });
    it('futsal 5, handball 7, water polo 7 with numbers to 15, each with a goalkeeper', () => {
        expect(lineupRefusal(sportRulesOf('futsal'), squad(12), lines(5), 'now')).toBe(0);
        expect(lineupRefusal(sportRulesOf('futsal'), squad(12), lines(6), 'now')).toBe(code(CODES.startersFull));
        expect(lineupRefusal(sportRulesOf('rukomet'), squad(14), lines(7), 'now')).toBe(0);
        expect(lineupRefusal(sportRulesOf('rukomet'), squad(14), lines(6), 'now')).toBe(code(CODES.incomplete));
        expect(lineupRefusal(sportRulesOf('vaterpolo'), squad(13), lines(7), 'start')).toBe(0);
        expect(lineupRefusal(sportRulesOf('vaterpolo'), squad(16), [...lines(6), { MemberID: 16, Starter: 1, Position: '', ShirtNo: 16 }], 'manual')).toBe(code(CODES.number));
    });
    it('basketball and volleyball have no goalkeeper; basketball numbers from 0; volleyball\'s libero a position', () => {
        const b = sportRulesOf('kosarka');
        expect(lineupRefusal(b, squad(12), lines(5, 0, { Position: 'PG' }).map((l, i) => ({ ...l, ShirtNo: i })), 'now')).toBe(0);
        expect(lineupRefusal(b, squad(12), lines(5, 1), 'now')).toBe(code(CODES.position));
        const v = sportRulesOf('odbojka');
        expect(lineupRefusal(v, squad(12), lines(6, 0, { Position: 'L' }), 'now')).toBe(0);
        expect(lineupComplete(v, lines(5, 0))).toBe(false);
    });
    it('the plain list: no positions, from 1 to 30 starters', () => {
        expect(lineupRefusal(PLAIN_LIST, squad(30), lines(1, 0), 'now')).toBe(0);
        expect(lineupRefusal(PLAIN_LIST, squad(30), lines(3, 1), 'manual')).toBe(code(CODES.position));
    });
});

describe('the squad: "Dolazim", the size, the certificate', () => {
    const cands = [
        { MemberID: 1, Answer: 'yes' as const, Medical: 'valid' }, { MemberID: 2, Answer: 'yes' as const, Medical: 'expiring' },
        { MemberID: 3, Answer: 'yes' as const, Medical: 'expired' }, { MemberID: 4, Answer: 'no' as const, Medical: 'valid' },
        { MemberID: 5, Answer: null, Medical: 'missing' },
    ];
    it('in this order: not on the list or not "Dolazim" (while RSVP is on), over the squad, a blocked certificate', () => {
        const f = sportRulesOf('nogomet');
        expect(squadRefusal(f, true, cands, [1, 2])).toBe(0);
        expect(squadRefusal(f, true, cands, [1, 4])).toBe(code(CODES.notYes));
        expect(squadRefusal(f, true, cands, [1, 99])).toBe(code(CODES.notYes));
        expect(squadRefusal(f, false, cands, [1, 4])).toBe(0);
        expect(squadRefusal(f, true, cands, [1, 3])).toBe(code(CODES.medical));
        expect(squadRefusal(f, false, cands, [5])).toBe(code(CODES.medical));
        const big = Array.from({ length: 24 }, (_, i) => ({ MemberID: 100 + i, Answer: 'yes' as const, Medical: 'expired' }));
        expect(squadRefusal(f, true, big, big.map((c) => c.MemberID))).toBe(code(CODES.squadFull));
    });
});

const tap = (t: Partial<MatchTap>): MatchTap => ({ ClientID: `c-${Math.random().toString(36).slice(2, 12)}`, Kind: 'goal', Side: 'us', Period: 1, ...t });

describe('the taps by sport', () => {
    const sq = new Set([1, 2, 3]);
    const none = new Map<string, StoredTap>();
    it('each sport taps its own kinds; the other side only scores', () => {
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'yellow', MemberID: 1 }))).toBe(0);
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'suspension', MemberID: 1 }))).toBe(code(CODES.tapKind));
        expect(tapRefusal(sportRulesOf('rukomet'), 2, sq, none, tap({ Kind: 'suspension', MemberID: 1 }))).toBe(0);
        expect(tapRefusal(sportRulesOf('kosarka'), 4, sq, none, tap({ Kind: 'foul', MemberID: 2 }))).toBe(0);
        expect(tapRefusal(sportRulesOf('kosarka'), 4, sq, none, tap({ Kind: 'yellow', MemberID: 2 }))).toBe(code(CODES.tapKind));
        expect(tapRefusal(sportRulesOf('odbojka'), 5, sq, none, tap({ Kind: 'point' }))).toBe(0);
        expect(tapRefusal(sportRulesOf('odbojka'), 5, sq, none, tap({ Kind: 'goal' }))).toBe(code(CODES.tapKind));
        expect(tapRefusal(sportRulesOf('vaterpolo'), 4, sq, none, tap({ Kind: 'yellow', MemberID: 1 }))).toBe(code(CODES.tapKind));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'yellow', Side: 'them' }))).toBe(code(CODES.tapKind));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'goal', Side: 'them' }))).toBe(0);
    });
    it('basketball\'s 1-3 points; a goal elsewhere is 1', () => {
        expect(tapRefusal(sportRulesOf('kosarka'), 4, sq, none, tap({ Points: 3, MemberID: 1 }))).toBe(0);
        expect(tapRefusal(sportRulesOf('kosarka'), 4, sq, none, tap({ Points: 4, MemberID: 1 }))).toBe(code(CODES.tapKind));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Points: 2, MemberID: 1 }))).toBe(code(CODES.tapKind));
    });
    it('the period within the match and its extra ones; a player of the squad; a substitution of two', () => {
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Period: 4 }))).toBe(0);
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Period: 5 }))).toBe(code(CODES.period));
        expect(tapRefusal(sportRulesOf('vaterpolo'), 4, sq, none, tap({ Period: 5 }))).toBe(code(CODES.period));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ MemberID: 9 }))).toBe(code(CODES.notInSquad));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ MemberID: null }))).toBe(0);
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'red' }))).toBe(code(CODES.notInSquad));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'sub', MemberID: 1, InMemberID: 1 }))).toBe(code(CODES.sub));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'sub', MemberID: 1, InMemberID: 9 }))).toBe(code(CODES.notInSquad));
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, none, tap({ Kind: 'sub', MemberID: 1, InMemberID: 3 }))).toBe(0);
    });
    it('an undo names a tap that counts', () => {
        const known = new Map<string, StoredTap>([['g-1', { ClientID: 'g-1', Kind: 'goal' }], ['g-2', { ClientID: 'g-2', Kind: 'goal', Undone: 1 }], ['u-1', { ClientID: 'u-1', Kind: 'undo' }]]);
        expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, known, tap({ Kind: 'undo', UndoesClientID: 'g-1' }))).toBe(0);
        for (const id of ['g-2', 'u-1', 'nope']) expect(tapRefusal(sportRulesOf('nogomet'), 2, sq, known, tap({ Kind: 'undo', UndoesClientID: id }))).toBe(code(CODES.undo));
    });
});

describe('the score', () => {
    it('goals: each side\'s goals, the undone ones never; basketball\'s points added up', () => {
        const f = sportRulesOf('nogomet');
        expect(scoreOf(f, [{ ClientID: 'a', Kind: 'goal' }, { ClientID: 'b', Kind: 'goal', Side: 'them' }, { ClientID: 'c', Kind: 'goal', Undone: 1 }, { ClientID: 'd', Kind: 'undo' }]))
            .toEqual({ our: 1, their: 1, text: '' });
        expect(scoreOf(sportRulesOf('kosarka'), [{ ClientID: 'a', Kind: 'goal', Points: 3 }, { ClientID: 'b', Kind: 'goal', Points: 2 }, { ClientID: 'c', Kind: 'goal', Side: 'them', Points: 1 }]))
            .toEqual({ our: 5, their: 1, text: '' });
    });
    it('volleyball: a set counts when it is finished; the text every set\'s points', () => {
        const v = sportRulesOf('odbojka');
        const pts = (p: number, us: number, them: number): StoredTap[] => [
            ...Array.from({ length: us }, (_, i) => ({ ClientID: `u${p}-${i}`, Kind: 'point' as const, Period: p })),
            ...Array.from({ length: them }, (_, i) => ({ ClientID: `t${p}-${i}`, Kind: 'point' as const, Side: 'them' as const, Period: p })),
        ];
        const taps = [...pts(1, 25, 21), { ClientID: 'e1', Kind: 'period_end' as const, Period: 1 }, ...pts(2, 18, 25), { ClientID: 'e2', Kind: 'period_end' as const, Period: 2 }, ...pts(3, 4, 2)];
        expect(scoreOf(v, taps)).toEqual({ our: 1, their: 1, text: '25:21 18:25 4:2' });
    });
});

describe('the minute and the minutes played', () => {
    it('football\'s 46th minute is the second half\'s first; capped at the period; volleyball none', () => {
        const f = sportRulesOf('nogomet');
        expect(periodOffset(f, 2, 45, 2)).toBe(45);
        expect(minuteAt(f, 2, 45, 2, 0, 20_000)).toBe(46);
        expect(minuteAt(f, 2, 45, 1, 0, 60 * 60_000)).toBe(45);
        expect(minuteAt(f, 2, 45, 3, 0, 60_000)).toBe(92);
        expect(minuteAt(sportRulesOf('odbojka'), 5, 0, 1, 0, 60_000)).toBeNull();
    });
    it('a sub and a red card: from the minute on to the minute off, the periods started', () => {
        const m: StatMatch = { TeamMatchID: 1, SportCode: 'nogomet', Periods: 2, PeriodMinutes: 30, Status: 'finished', HasTaps: 1, HasLineup: 1 };
        const players = [{ TeamMatchID: 1, MemberID: 1, Starter: 1 }, { TeamMatchID: 1, MemberID: 2, Starter: 1 }, { TeamMatchID: 1, MemberID: 3, Starter: 0 }, { TeamMatchID: 1, MemberID: 4, Starter: 0 }];
        const taps: StatTap[] = [
            { TeamMatchID: 1, ClientID: 's1', Kind: 'period_start', Period: 1 }, { TeamMatchID: 1, ClientID: 's2', Kind: 'period_start', Period: 2 },
            { TeamMatchID: 1, ClientID: 'g', Kind: 'goal', Period: 1, Minute: 12, MemberID: 1 },
            { TeamMatchID: 1, ClientID: 'x', Kind: 'sub', Period: 2, Minute: 40, MemberID: 1, InMemberID: 3 },
            { TeamMatchID: 1, ClientID: 'r', Kind: 'red', Period: 2, Minute: 50, MemberID: 2 },
        ];
        const l = matchLines(m, players, taps);
        expect(l.map((x) => [x.MemberID, x.apps, x.starts, x.minutes, x.goals, x.red])).toEqual([[1, 1, 1, 40, 1, 0], [2, 1, 1, 50, 0, 1], [3, 1, 0, 20, 0, 0]]);
    });
    it('a result typed by hand counts the starters (no minutes); no lineup the whole squad; the season adds up the finished', () => {
        const hand: StatMatch = { TeamMatchID: 2, SportCode: 'nogomet', Periods: 2, PeriodMinutes: 45, Status: 'finished', HasTaps: 0, HasLineup: 0 };
        const p = [{ TeamMatchID: 2, MemberID: 7, Starter: 0 }, { TeamMatchID: 2, MemberID: 8, Starter: 0 }];
        expect(matchLines(hand, p, []).map((x) => [x.MemberID, x.apps, x.minutes])).toEqual([[7, 1, null], [8, 1, null]]);
        const planned = { ...hand, TeamMatchID: 3, Status: 'planned' };
        expect(seasonLines([hand, planned], [...p, { TeamMatchID: 3, MemberID: 7, Starter: 1 }], []).map((x) => [x.MemberID, x.apps])).toEqual([[7, 1], [8, 1]]);
    });
});

describe('the age limit, the public name, the report', () => {
    it('under 12 by default (no birth date = under); a club only stricter, to 18', () => {
        expect(isYoung('2015-01-01', '2026-12-31', 12)).toBe(true);
        expect(isYoung('2014-12-31', '2026-12-31', 12)).toBe(false);
        expect(isYoung(null, '2026-12-31', 12)).toBe(true);
        expect([11, 12, 18, 19, 12.5].map(statsMinAgeOk)).toEqual([false, true, true, false, false]);
    });
    it('a name only with the consent; else the shirt number or "igrač"', () => {
        expect(publicName({ Name: 'Luka', Surname: 'Horvat', ShirtNo: 9, Consent: 1 }, 'igrač')).toBe('Luka Horvat');
        expect(publicName({ Name: 'Luka', Surname: 'Horvat', ShirtNo: 9, Consent: 0 }, 'igrač')).toBe('#9');
        expect(publicName({ Name: 'Luka', Surname: 'Horvat', ShirtNo: null, Consent: null }, 'igrač')).toBe('igrač');
    });
    it('the report: the venue\'s order, who played by the public name, NO CHILD UNDER THE LIMIT AS A SCORER', () => {
        const base = {
            lang: 'hr' as const, day: '2026-12-12', clubName: 'NK Primjer', teamName: 'U13', opponent: 'NK Varaždin', venue: 'away' as const, competition: 'Liga U13',
            our: 2, their: 1, scoreText: '', sport: sportRulesOf('nogomet'), statsMinAge: 12,
            players: [
                { MemberID: 1, Name: 'Dino', Surname: 'Marić', ShirtNo: 10, Young: 0, Consent: 1, Appeared: 1 },
                { MemberID: 2, Name: 'Nika', Surname: 'Babić', ShirtNo: 7, Young: 0, Consent: 0, Appeared: 1 },
                { MemberID: 3, Name: 'Leon', Surname: 'Božić', ShirtNo: 3, Young: 1, Consent: 1, Appeared: 1 },
            ],
            taps: [{ ClientID: 'a', Kind: 'goal' as const, MemberID: 1, Minute: 12 }, { ClientID: 'b', Kind: 'goal' as const, MemberID: 3, Minute: 30 }, { ClientID: 'c', Kind: 'goal' as const, MemberID: 2, Minute: 70 }],
        };
        expect(reportText(base).split('\n')).toEqual([
            'NK Varaždin – NK Primjer U13 1:2', 'Liga U13, subota 12.12.2026.', 'Nastupili: Dino Marić, #7, Leon Božić', "Strijelci: Dino Marić 12', #7 70'",
        ]);
        const young = { ...base, players: base.players.map((p) => ({ ...p, Young: 1 })) };
        expect(reportText(young).split('\n')[3]).toBe('Strijelci se ne objavljuju za mlađe od 12 godina.');
        expect(reportText({ ...base, lang: 'en', venue: 'home' }).split('\n')[0]).toBe('NK Primjer U13 – NK Varaždin 2:1');
    });
});

describe('the fixtures\' CSV', () => {
    it('Croatian headers with ";", the dates and times as people write them, the meet as minutes or a time', () => {
        const csv = '\uFEFFDatum;Vrijeme;Protivnik;Domaćin;Mjesto;Natjecanje;Okupljanje\n13.3.2027.;10:00;NK Varaždin;G;Stadion Varaždin;Liga U11;9:00\n20.3.2027;9.30;"NK ""Lokomotiva""";D;Glavni teren;Liga U11;45\n\n';
        const r = parseFixturesCsv(csv);
        expect(r.errors).toEqual([]);
        expect(r.rows.map((x) => [x.line, x.date, x.time, x.opponent, x.venue, x.meetMinutes, x.minutes])).toEqual([
            [2, '2027-03-13', '10:00', 'NK Varaždin', 'away', 60, 90], [3, '2027-03-20', '09:30', 'NK "Lokomotiva"', 'home', 45, 90],
        ]);
        expect(fixtureEnd('2027-03-13', '23:00', 90)).toBe('2027-03-14 00:30');
    });
    it('every wrong cell named by its line and column; a header without the needed columns', () => {
        const r = parseFixturesCsv('Date,Time,Opponent,Venue\n31.2.2027,10:00,NK A,H\n1.3.2027,25:00,B,X\n');
        expect(r.errors).toEqual([{ line: 2, field: 'date' }, { line: 3, field: 'time' }, { line: 3, field: 'opponent' }, { line: 3, field: 'venue' }]);
        expect(parseFixturesCsv('Protivnik;Mjesto\nNK A;X').errors.map((e) => e.field)).toEqual(['date', 'time']);
        expect(parseFixturesCsv('').errors).toEqual([{ line: 1, field: 'header' }]);
        expect([fixtureDate('2027-02-29'), fixtureDate('29.2.2028.'), fixtureTime('9:05'), fixtureVenue('gosti'), fixtureVenue('Domaći')]).toEqual([null, '2028-02-29', '09:05', 'away', 'home']);
        const many = `Datum;Vrijeme;Protivnik\n${Array.from({ length: LIMITS.csvRowsMax + 1 }, (_, i) => `1.3.2027;10:00;Klub ${String(i)}`).join('\n')}`;
        expect(parseFixturesCsv(many).errors.map((e) => e.field)).toEqual(['tooMany']);
    });
});

describe('the coach\'s season', () => {
    it('by surname, never ranked; the scorers only at or over the limit; the record; the CSV escapes a formula', () => {
        const matches = [
            { TeamMatchID: 1, SportCode: 'nogomet', Periods: 2, PeriodMinutes: 30, Status: 'finished', HasTaps: 1, HasLineup: 1, OurScore: 3, TheirScore: 1 },
            { TeamMatchID: 2, SportCode: 'nogomet', Periods: 2, PeriodMinutes: 30, Status: 'finished', HasTaps: 0, HasLineup: 0, OurScore: 0, TheirScore: 0 },
        ];
        const players = [{ TeamMatchID: 1, MemberID: 1, Starter: 1 }, { TeamMatchID: 1, MemberID: 2, Starter: 1 }, { TeamMatchID: 2, MemberID: 1, Starter: 0 }];
        const taps: StatTap[] = [{ TeamMatchID: 1, ClientID: 'g1', Kind: 'goal', Period: 1, Minute: 5, MemberID: 2 }, { TeamMatchID: 1, ClientID: 'g2', Kind: 'goal', Period: 1, Minute: 9, MemberID: 1 },
            { TeamMatchID: 1, ClientID: 'g3', Kind: 'goal', Period: 2, Minute: 40, MemberID: 1 }];
        const members = [{ MemberID: 1, Name: 'Ana', Surname: 'Zorić', Young: 1 }, { MemberID: 2, Name: '=cmd', Surname: 'Babić', Young: 0 }];
        const t = seasonTable(matches, players, taps, members);
        expect(t.rows.map((r) => [r.Surname, r.apps, r.goals])).toEqual([['Babić', 1, 1], ['Zorić', 2, 2]]);
        expect(t.scorers.map((r) => r.Surname)).toEqual(['Babić']);
        expect(teamRecord(matches)).toEqual({ played: 2, won: 1, drawn: 1, lost: 0, scored: 3, conceded: 1 });
        const csv = seasonCsv(t.rows, 'hr').toString('utf8');
        expect(csv.startsWith('\uFEFFPrezime;Ime;Nastupi')).toBe(true);
        expect(csv).toContain("Babić;'=cmd;1;1;");
        expect(seasonCsvName('U11', '2026./2027.')).toBe('utakmice-u11-2026-2027.csv');
    });
});

describe('the data rights', () => {
    it('the erase and the export know the three tables; the club\'s export has the matches and the squads; the data-rights page names them', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        const exp = read('mysql/proc/Users/UserDataExportGet.sql');
        for (const t of ['TeamMatches', 'TeamMatchPlayers', 'TeamMatchEvents']) {
            expect({ t, erase: erase.includes(`UPDATE \`${t}\``) }).toEqual({ t, erase: true });
            expect({ t, exp: exp.includes(`\`${t}\``) }).toEqual({ t, exp: true });
        }
        // whoever did something for others loses the id and keeps "Bivši korisnik"
        for (const c of ['CreatedBy', 'SquadSentBy', 'Scorer', 'CalledBy']) expect(erase).toMatch(new RegExp(`\`${c}UserID\` = NULL, \`${c}Name\` = myformer`));
        expect(erase).toMatch(/UPDATE `TeamMatchEvents` SET `ByUserID` = NULL, `ByName` = myformer/);
        for (const s of ['teamMatchSquadsOfYou', 'teamMatchTapsOfYou', 'teamMatchesKeptByYou']) expect(exp).toContain(`'${s}' AS _set`);
        const club = read('mysql/proc/ClubExit/ClubExportData.sql');
        for (const s of ['teamMatches', 'teamMatchPlayers']) expect(club).toContain(`'${s}' AS _set`);
        const rights = read('docs/DATA-rights.md');
        for (const t of ['TeamMatches', 'TeamMatchPlayers', 'TeamMatchEvents']) expect({ t, named: rights.includes(`| \`${t}\` |`) }).toEqual({ t, named: true });
    });
});
