import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type {
    ClubTeamMatchRow, TeamMatchCandidate, TeamMatchDetail, TeamMatchEventRow, TeamMatchPlayer, TeamMatchRow, TeamMatchTapInput, TeamStatRow,
} from '@library/services/teamMatchesService';
import * as api from '../../../../../api/src/modules/core/teamMatches/teamMatchRules';
import { alertTarget } from '../alertTarget';
import { KLUB_MENU, MOJE_MENU } from '../../navigation/appTabs';
import {
    MATCHES_WHAT_IS, MATCH_WHAT_IS, PERIOD_LIMITS, PLAIN_LIST, STATS_MIN_AGE_DEFAULT, STATS_MIN_AGE_MAX, TEAM_MATCH_SPORTS, addDays, candidateRow,
    clubMatchRow, clubMatchesSplit, lastUndoable, lineupBody, lineupComplete, lineupDraft, lineupReason, lineupRefusal, liveTaps, logTaps, makeTap,
    matchActions, matchAnswer, matchFacts, matchRowShown, medicalBlocks, meetTime, mergedTaps, minuteAt, nextPeriod, outcomeOf, periodLength,
    periodName, periodNow, periodOffset, periodsLine, periodsMax, pickedOf, positionChoices, publicName, recordLine, resultBody, resultTextOk,
    scoreLine, scoreOf, scorerState, scorersNote, setLine, sidesLine, sportRulesOf, squadOrder, squadReason, squadRefusal, startersLine, statRow,
    tapButtons, tapLabel, tapWords, togglePick, type LineupLine, type StoredTap, type TeamMatchSport,
} from '../teamMatchView';

/**
 * A TEAM'S MATCH IN THE APP (task 79; PLAN §4.24): utils/teamMatchView.ts, which screens/TeamMatchScreen and screens/KlubMatchesScreen
 * draw. THE RULES BY SPORT ARE THE API'S: the file copies them from api/src/modules/core/teamMatches/teamMatchRules.ts (the app's
 * bundle reaches nothing outside the app), and this test imports that file and holds every copy to it -- the sports field by field,
 * the rest on random input with fixed seeds. Then each sport's page (positions, numbers, the squad, a complete lineup, the buttons of
 * the live page, the periods), the view rules, the words in HR and EN, and the screens' sources.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8');
const locale = (l: 'HR' | 'EN', dir = 'app') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', dir === 'shared' ? '' : dir, `${l}.json`), 'utf8')) as Record<string, unknown>;
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const trOf = (set: Record<string, unknown>, shared: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, '')) ?? lookup(shared, key);
    assert.equal(typeof v, 'string', `the text ${key}`);
    return String(v).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars?.[k] ?? `{{${k}}}`));
};
const HR = locale('HR');
const EN = locale('EN');
const tr = trOf(HR, locale('HR', 'shared'));
const en = trOf(EN, locale('EN', 'shared'));

/** mulberry32: the same random cases every run. */
function rng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const ALL_SPORTS: readonly TeamMatchSport[] = [...TEAM_MATCH_SPORTS, PLAIN_LIST];
const MEDICAL = ['valid', 'expiring', 'expired', 'missing', null, undefined, ''] as const;

const row = (o: Partial<TeamMatchRow> = {}): TeamMatchRow => ({
    TeamMatchID: 7, EventID: 40, OccurDate: '2027-03-06', ClubID: 10, ClubName: 'NK Proba', SportCode: 'nogomet', Title: 'Utakmica', Opponent: 'NK Gost',
    Venue: 'home', Competition: 'Liga U11', Periods: 2, PeriodMinutes: 25, Status: 'planned', OurScore: null, TheirScore: null, ScoreText: '',
    ScoreSource: '', SquadSentAt: null, LineupShow: 'manual', LineupVisible: 0, SquadVisible: 0, ScorerName: '', StartedAt: null, FinishedAt: null,
    StartLocal: '2027-03-06 10:00', EndLocal: '2027-03-06 11:30', MeetMinutes: 45, Place: 'Igralište Proba', Cancelled: 0, CancelReason: null, RsvpOn: 1,
    StatsMinAge: 12, DayCome: 0, Groups: 'U11', ...o,
});
const player = (id: number, o: Partial<TeamMatchPlayer> = {}): TeamMatchPlayer => ({
    MemberID: id, Name: `Ime${String(id)}`, Surname: `Prezime${String(id)}`, Starter: 0, Position: '', ShirtNo: null, Captain: 0, Young: 1, Mine: 0, Told: 0, ...o,
});
const detail = (my: Partial<TeamMatchDetail['my']>, m: Partial<TeamMatchRow> = {}, players: TeamMatchPlayer[] = []): TeamMatchDetail => ({
    my: { Staff: 0, Picker: 0, Scorer: 0, IsScorer: 0, Mine: 0, ...my }, match: row(m), players, candidates: [], events: [],
});

describe('THE TWINS: the app\'s copies are the API\'s teamMatchRules.ts (imported)', () => {
    it('the six sports and the plain list, field by field; the limits', () => {
        assert.equal(TEAM_MATCH_SPORTS.length, api.TEAM_MATCH_SPORTS.length);
        for (const [i, s] of api.TEAM_MATCH_SPORTS.entries()) {
            for (const k of Object.keys(s) as Array<keyof typeof s>) assert.deepEqual(TEAM_MATCH_SPORTS[i][k], s[k], `${s.code}.${k}`);
            assert.deepEqual(Object.keys(TEAM_MATCH_SPORTS[i]).sort(), Object.keys(s).sort(), s.code);
        }
        assert.deepEqual({ ...PLAIN_LIST }, { ...api.PLAIN_LIST });
        assert.deepEqual(TEAM_MATCH_SPORTS.map((s) => s.code), ['nogomet', 'futsal', 'rukomet', 'kosarka', 'odbojka', 'vaterpolo']);
        assert.deepEqual({ ...PERIOD_LIMITS }, { ...api.PERIOD_LIMITS });
        assert.equal(STATS_MIN_AGE_DEFAULT, api.STATS_MIN_AGE_DEFAULT);
        assert.equal(STATS_MIN_AGE_MAX, api.STATS_MIN_AGE_MAX);
        for (const c of [...TEAM_MATCH_SPORTS.map((s) => s.code), 'ragbi', '', null, undefined]) assert.deepEqual(sportRulesOf(c), api.sportRulesOf(c), String(c));
        assert.equal(sportRulesOf('ragbi'), PLAIN_LIST, 'another team sport: the plain list');
    });

    it('the periods and the minute agree on 3 000 random taps (the clock past the period, before its start, extra time)', () => {
        const r = rng(79);
        for (let i = 0; i < 3000; i++) {
            const s = ALL_SPORTS[Math.floor(r() * ALL_SPORTS.length)];
            const a = api.sportRulesOf(s.code);
            const periods = 1 + Math.floor(r() * 4);
            const minutes = 5 + Math.floor(r() * 56);
            const p = 1 + Math.floor(r() * (periods + s.extraPeriods));
            const start = r() < 0.15 ? null : 1_800_000_000_000 + Math.floor(r() * 1e6);
            const tapAt = (start ?? 1_800_000_000_000) + Math.floor((r() * 80 - 5) * 60_000);
            assert.equal(periodLength(s, periods, minutes, p), api.periodLength(a, periods, minutes, p));
            assert.equal(periodOffset(s, periods, minutes, p), api.periodOffset(a, periods, minutes, p));
            assert.equal(periodsMax(s, periods), api.periodsMax(a, periods));
            assert.equal(minuteAt(s, periods, minutes, p, start, tapAt), api.minuteAt(a, periods, minutes, p, start, tapAt), `${s.code} ${String(periods)}x${String(minutes)} p${String(p)}`);
        }
        // Football's 46th minute is the second half's first; a goal 30 s in is the 1st minute; volleyball has none.
        const fb = sportRulesOf('nogomet');
        assert.equal(minuteAt(fb, 2, 45, 2, 0, 30_000), 46);
        assert.equal(minuteAt(fb, 2, 45, 1, 0, 30_000), 1);
        assert.equal(minuteAt(fb, 2, 45, 1, 0, 50 * 60_000), 45, 'capped at the period');
        assert.equal(minuteAt(fb, 2, 45, 3, 0, 60_000), 92, 'extra time: 90 + its 2nd minute');
        assert.equal(minuteAt(sportRulesOf('odbojka'), 5, 0, 2, 0, 60_000), null);
    });

    it('medicalBlocks, squadRefusal agree on 3 000 random squads (no "Dolazim", too many, a certificate)', () => {
        const r = rng(7901);
        for (const s of ALL_SPORTS) for (const m of MEDICAL) assert.equal(medicalBlocks(s, m), api.medicalBlocks(api.sportRulesOf(s.code), m), `${s.code} ${String(m)}`);
        let fine = 0;
        for (let i = 0; i < 3000; i++) {
            const s = ALL_SPORTS[Math.floor(r() * ALL_SPORTS.length)];
            const n = Math.floor(r() * (s.squadMax + 6));
            const candidates = Array.from({ length: n }, (_, k) => ({
                MemberID: k + 1,
                Answer: (r() < 0.9 ? 'yes' : r() < 0.5 ? 'no' : null) as 'yes' | 'no' | null,
                Medical: r() < 0.93 ? 'valid' : MEDICAL[Math.floor(r() * MEDICAL.length)] ?? null,
            }));
            const picked = candidates.filter(() => r() < 0.85).map((c) => c.MemberID);
            if (r() < 0.05) picked.push(999);
            const rsvp = r() < 0.8;
            const got = squadRefusal(s, rsvp, candidates, picked);
            assert.equal(got, api.squadRefusal(api.sportRulesOf(s.code), rsvp, candidates, picked));
            if (got === 0) fine += 1;
        }
        assert.ok(fine > 300, `enough squads pass (${String(fine)})`);
    });

    it('lineupRefusal and lineupComplete agree on 3 000 random lineups (positions, numbers, starters, the goalkeeper)', () => {
        const r = rng(7902);
        const shows = ['manual', 'now', 'meet', 'start'] as const;
        let fine = 0;
        for (let i = 0; i < 3000; i++) {
            const s = ALL_SPORTS[Math.floor(r() * ALL_SPORTS.length)];
            const squad = Array.from({ length: 1 + Math.floor(r() * Math.min(s.squadMax, 20)) }, (_, k) => k + 1);
            const lines: LineupLine[] = squad.filter(() => r() < 0.95).map((id) => ({
                MemberID: r() < 0.02 ? 500 + id : id,
                Starter: r() < s.onFieldMax / Math.max(1, squad.length) + 0.1 ? 1 : 0,
                Position: s.positions.length && r() < 0.8 ? s.positions[Math.floor(r() * s.positions.length)] : r() < 0.03 ? 'XX' : '',
                ShirtNo: r() < 0.8 ? Math.floor(r() * 110) - 3 : null,
            }));
            const show = shows[Math.floor(r() * shows.length)];
            const got = lineupRefusal(s, squad, lines, show);
            assert.equal(got, api.lineupRefusal(api.sportRulesOf(s.code), squad, lines, show));
            assert.equal(lineupComplete(s, lines), api.lineupComplete(api.sportRulesOf(s.code), lines));
            if (got === 0) fine += 1;
        }
        assert.ok(fine > 150, `enough lineups pass (${String(fine)})`);
    });

    it('liveTaps and scoreOf agree on 3 000 random tap lists of every sport (undone taps, sets finished or not, +1..+3)', () => {
        const r = rng(7903);
        const kinds = ['goal', 'point', 'yellow', 'red', 'suspension', 'foul', 'sub', 'period_start', 'period_end', 'end', 'undo'] as const;
        for (let i = 0; i < 3000; i++) {
            const s = ALL_SPORTS[Math.floor(r() * ALL_SPORTS.length)];
            const taps: StoredTap[] = Array.from({ length: Math.floor(r() * 60) }, (_, k) => ({
                ClientID: `c${String(k)}`,
                Kind: r() < 0.7 ? (s.score === 'sets' ? 'point' : 'goal') : kinds[Math.floor(r() * kinds.length)],
                Side: r() < 0.5 ? 'us' : 'them',
                Period: 1 + Math.floor(r() * 5),
                Points: 1 + Math.floor(r() * 4),
                Undone: r() < 0.1 ? 1 : 0,
            }));
            assert.deepEqual(liveTaps(taps), api.liveTaps(taps));
            assert.deepEqual(scoreOf(s, taps), api.scoreOf(api.sportRulesOf(s.code), taps), s.code);
        }
        const vb = sportRulesOf('odbojka');
        const pts = (p: number, us: number, them: number, done: boolean): StoredTap[] => [
            ...Array.from({ length: us }, (_, k) => ({ ClientID: `u${String(p)}-${String(k)}`, Kind: 'point' as const, Side: 'us' as const, Period: p })),
            ...Array.from({ length: them }, (_, k) => ({ ClientID: `t${String(p)}-${String(k)}`, Kind: 'point' as const, Side: 'them' as const, Period: p })),
            ...(done ? [{ ClientID: `e${String(p)}`, Kind: 'period_end' as const, Period: p }] : []),
        ];
        assert.deepEqual(scoreOf(vb, [...pts(1, 25, 21, true), ...pts(2, 18, 25, true), ...pts(3, 9, 7, false)]), { our: 1, their: 1, text: '25:21 18:25 9:7' });
    });

    it('publicName agrees on every mix: the name only with the consent, else the shirt number, else "bez broja"', () => {
        const r = rng(7904);
        for (let i = 0; i < 500; i++) {
            const p = { Name: r() < 0.5 ? 'Luka' : 'Ana', Surname: r() < 0.5 ? 'Proba' : '', ShirtNo: r() < 0.6 ? Math.floor(r() * 99) : null, Consent: r() < 0.4 ? 1 : r() < 0.5 ? 0 : null };
            assert.equal(publicName(p, 'bez broja'), api.publicName(p, 'bez broja'));
        }
        assert.equal(publicName({ Name: 'Luka', Surname: 'Proba', ShirtNo: 9, Consent: 0 }, 'x'), '#9');
        assert.equal(publicName({ Name: 'Luka', Surname: 'Proba', ShirtNo: 9, Consent: 1 }, 'x'), 'Luka Proba');
    });

    it('every code the app shows for a refusal is in HR and EN (118191-118216)', () => {
        for (const n of Object.values(api.CODES)) {
            for (const set of [locale('HR', 'shared'), locale('EN', 'shared')]) {
                const v = lookup(set, `errorcode.${String(api.code(n))}`);
                assert.ok(typeof v === 'string' && v.trim() !== '', `errorcode.${String(api.code(n))}`);
            }
        }
    });
});

describe('each sport\'s page: what the coach and the scorer get (one case per sport)', () => {
    const lineupOf = (s: TeamMatchSport): { squad: number[]; lines: LineupLine[] } => {
        const squad = Array.from({ length: Math.min(s.squadMax, s.onFieldMax + 3) }, (_, k) => k + 1);
        const lines = squad.map((id, k) => ({
            MemberID: id, Starter: k < s.onFieldMax ? 1 : 0,
            Position: s.goalkeeper && k === 0 ? s.goalkeeper : s.positions.filter((p) => p !== s.goalkeeper)[k % Math.max(1, s.positions.length - 1)] ?? '',
            ShirtNo: s.numberMin + k,
        }));
        return { squad, lines };
    };
    const buttonKeys: Record<string, string[]> = {
        nogomet: ['goal', 'yellow', 'red', 'sub', 'them'],
        futsal: ['goal', 'yellow', 'red', 'sub', 'them'],
        rukomet: ['goal', 'yellow', 'suspension', 'red', 'sub', 'them'],
        kosarka: ['goal1', 'goal2', 'goal3', 'foul', 'sub', 'them1', 'them2', 'them3'],
        odbojka: ['point', 'yellow', 'red', 'sub', 'them'],
        vaterpolo: ['goal', 'suspension', 'red', 'sub', 'them'],
        '': ['goal', 'yellow', 'red', 'sub', 'them'],
    };
    for (const s of ALL_SPORTS) {
        it(`${s.code || 'the plain list (any other team sport)'}: positions, the squad, a complete lineup, the buttons, the periods`, () => {
            // Positions: none for the plain list; each in words, HR and EN.
            assert.deepEqual(positionChoices(s), ['', ...s.positions]);
            assert.equal(s.lineup, s.code !== '');
            for (const p of s.positions) { assert.ok(tr(`match.position.${p}`)); assert.ok(en(`match.position.${p}`)); }
            // The squad: at most the sport's; one more is refused with 118196 in words.
            const cands = Array.from({ length: s.squadMax + 1 }, (_, k) => ({ MemberID: k + 1, Answer: 'yes' as const, Medical: 'valid' }));
            assert.equal(squadRefusal(s, true, cands, cands.slice(0, s.squadMax).map((c) => c.MemberID)), 0);
            assert.equal(squadRefusal(s, true, cands, cands.map((c) => c.MemberID)), 118196);
            assert.ok(tr('match.squadCount', { n: 3, max: s.squadMax }).includes(String(s.squadMax)));
            // An expired certificate blocks in every sport (Zakon o sportu čl. 15).
            assert.equal(squadRefusal(s, true, [{ MemberID: 1, Answer: 'yes', Medical: 'expired' }], [1]), 118195);
            // A complete lineup; one starter too many (118200); the goalkeeper twice (118201 once shown).
            const { squad, lines } = lineupOf(s);
            assert.equal(lineupRefusal(s, squad, lines, 'now'), 0, 'complete');
            assert.ok(lineupComplete(s, lines));
            assert.ok(startersLine(s, lines, tr).includes(String(s.onFieldMax)));
            if (squad.length > s.onFieldMax) assert.equal(lineupRefusal(s, squad, lines.map((l) => ({ ...l, Starter: 1 })), 'manual'), 118200);
            if (s.goalkeeper) {
                const two = lines.map((l, k) => (k === 1 ? { ...l, Position: s.goalkeeper } : l));
                assert.equal(lineupRefusal(s, squad, two, 'manual'), 0, 'a draft may be anything while hidden');
                assert.equal(lineupRefusal(s, squad, two, 'start'), 118201);
            }
            const dup = lines.map((l, k) => (k === 1 ? { ...l, ShirtNo: lines[0].ShirtNo } : l));
            assert.equal(lineupRefusal(s, squad, dup, 'manual'), 118198, 'a shirt number twice');
            assert.equal(lineupRefusal(s, squad, [{ ...lines[0], ShirtNo: s.numberMax + 1 }], 'manual'), 118198);
            if (!s.lineup) assert.equal(lineupRefusal(s, squad, [{ ...lines[0], Position: 'GK' }], 'manual'), 118199, 'the plain list has no positions');
            // The live page's buttons, ours first, then the other team's; their words in HR and EN.
            const b = tapButtons(s);
            assert.deepEqual(b.map((x) => x.key), buttonKeys[s.code]);
            for (const x of b) { assert.ok(tapLabel(x, s, tr)); assert.ok(tapLabel(x, s, en)); }
            assert.deepEqual(b.filter((x) => x.needsPlayer).map((x) => x.kind), s.taps.filter((k) => k !== 'goal' && k !== 'point'), 'a card names its player');
            // The periods in words.
            const line = periodsLine({ SportCode: s.code, Periods: s.periods, PeriodMinutes: s.periodMinutes }, tr);
            assert.ok(s.score === 'sets' ? line.includes('3') : line.includes(String(s.periodMinutes)), line);
            assert.ok(periodName(s, s.periods, 1, tr).startsWith('1.'));
            if (s.extraPeriods > 0) assert.equal(periodName(s, s.periods, s.periods + 1, tr), tr('match.extraPeriod', { n: 1 }));
        });
    }
    it('basketball scores +1 +2 +3 per side; volleyball sets and no minute; a stopped clock\'s minute is "≈"', () => {
        const bb = sportRulesOf('kosarka');
        const taps: StoredTap[] = [
            { ClientID: 'a', Kind: 'goal', Side: 'us', Points: 3, Period: 1 }, { ClientID: 'b', Kind: 'goal', Side: 'them', Points: 2, Period: 1 },
            { ClientID: 'c', Kind: 'goal', Side: 'us', Points: 2, Period: 2, Undone: 1 },
        ];
        assert.deepEqual(scoreOf(bb, taps), { our: 3, their: 2, text: '' });
        assert.equal(tapLabel(tapButtons(bb)[2], bb, tr), 'Koš +3');
        const names = new Map([[5, 'Luka Proba']]);
        assert.equal(tapWords({ ClientID: 'x', Kind: 'goal', Side: 'us', Minute: 7, MemberID: 5, Points: 2 }, names, bb, 4, tr), '≈7\' Koš za 2 · Luka Proba');
        assert.equal(tapWords({ ClientID: 'x', Kind: 'goal', Side: 'us', Minute: 7, MemberID: 5 }, names, sportRulesOf('nogomet'), 2, tr), '7\' Gol · Luka Proba');
        assert.equal(tapWords({ ClientID: 'x', Kind: 'point', Side: 'us', Minute: null }, names, sportRulesOf('odbojka'), 5, tr), 'Poen');
    });
});

describe('the match\'s page: the answer, the facts, the actions by `my`', () => {
    it('the answer: the time, live, the final score in the venue\'s order with its tone, a cancelled match', () => {
        assert.deepEqual(matchAnswer(detail({}), tr, 'hr'), { value: '6. 3. 10:00', line: 'NK Proba U11 – NK Gost', tone: null });
        assert.equal(matchAnswer(detail({}, { Status: 'live', OurScore: 1, TheirScore: 0 }), tr, 'hr').value, '1:0');
        const away = matchAnswer(detail({}, { Status: 'finished', Venue: 'away', OurScore: 3, TheirScore: 1 }), tr, 'hr');
        assert.deepEqual([away.value, away.line, away.tone], ['1:3', 'NK Gost – NK Proba U11', 'good']);
        assert.equal(matchAnswer(detail({}, { Status: 'finished', OurScore: 1, TheirScore: 1 }), tr, 'hr').tone, 'warn');
        assert.equal(matchAnswer(detail({}, { Cancelled: 1, CancelReason: 'kiša' }), tr, 'hr').tone, 'bad');
        const hand = matchAnswer(detail({}, { Status: 'planned', OurScore: 2, TheirScore: 1, ScoreSource: 'hand' }), tr, 'hr');
        assert.deepEqual([hand.value, hand.tone], ['2:1', 'good'], 'a result entered by hand (the API\'s ScoreSource "hand") is the answer');
        assert.equal(matchAnswer(detail({}, { Status: 'planned', OurScore: 2, TheirScore: 1, ScoreSource: 'live' }), tr, 'hr').value, '6. 3. 10:00');
        assert.equal(outcomeOf({ OurScore: null, TheirScore: 1 }), null);
        assert.equal(scoreLine({ OurScore: 2, TheirScore: 0, Venue: 'neutral' }), '2:0');
        assert.equal(sidesLine({ ClubName: 'NK Proba', Groups: null, Opponent: '', Venue: 'home' }), 'NK Proba – —');
    });
    it('the facts in their order; the gathering time (across midnight too); the scorer only for the staff', () => {
        const f = matchFacts(detail({}, { ScorerName: 'Ivo Trener' }), tr, 'hr').map((x) => x[0]);
        assert.deepEqual(f, ['Protivnik', 'Igramo kao', 'Natjecanje', 'Početak', 'Mjesto', 'Okupljanje', 'Trajanje']);
        assert.ok(matchFacts(detail({ Staff: 1 }, { ScorerName: 'Ivo Trener' }), tr, 'hr').some((x) => x[1] === 'Ivo Trener'));
        assert.equal(meetTime('2027-03-06 10:00', 45), '09:15');
        assert.equal(meetTime('2027-03-06 00:30', 45), '23:45');
        assert.equal(meetTime('2027-03-06 10:00', null), '');
    });
    it('the actions for exactly what the API\'s `my` says, in their order; a cancelled match none', () => {
        const ps = [player(1)];
        assert.deepEqual(matchActions(detail({ Picker: 1 }, {}, [])), ['details', 'squad']);
        assert.deepEqual(matchActions(detail({ Picker: 1 }, {}, ps)), ['details', 'squad', 'lineup', 'call']);
        assert.deepEqual(matchActions(detail({ Picker: 1, Scorer: 1 }, { DayCome: 1 }, ps)), ['details', 'squad', 'lineup', 'call', 'live', 'result']);
        assert.deepEqual(matchActions(detail({ Picker: 1, Scorer: 1 }, { DayCome: 1, Status: 'finished', OurScore: 2, TheirScore: 1 }, ps)), ['result', 'report']);
        assert.deepEqual(matchActions(detail({ Scorer: 1 }, { DayCome: 1, Status: 'live' }, ps)), ['live'], 'a team manager who only scores');
        assert.deepEqual(matchActions(detail({ Mine: 1 }, { DayCome: 1, Status: 'live' }, ps)), [], 'a parent reads');
        assert.deepEqual(matchActions(detail({ Picker: 1, Scorer: 1 }, { DayCome: 1, Cancelled: 1 }, ps)), []);
    });
    it('who scores: a scorer taps; while another holds the live match, Preuzmi zapisnik; nobody else', () => {
        assert.equal(scorerState(detail({ Scorer: 1 }, { DayCome: 1 })), 'tap');
        assert.equal(scorerState(detail({ Scorer: 1 }, { DayCome: 1, Status: 'live', ScorerName: 'Ivo' })), 'takeOver');
        assert.equal(scorerState(detail({ Scorer: 1, IsScorer: 1 }, { DayCome: 1, Status: 'live', ScorerName: 'Ivo' })), 'tap');
        assert.equal(scorerState(detail({ Scorer: 1 }, { DayCome: 0 })), 'none', 'not before the day');
        assert.equal(scorerState(detail({ Scorer: 0 }, { DayCome: 1 })), 'none');
        assert.equal(scorerState(detail({ Scorer: 1 }, { DayCome: 1, Status: 'finished' })), 'none');
    });
});

describe('Sastav, Postava: the pick and the lineup', () => {
    const cand = (id: number, o: Partial<TeamMatchCandidate> = {}): TeamMatchCandidate => ({ MemberID: id, Name: 'Luka', Surname: `P${String(id)}`, GroupName: 'U11', Answer: 'yes', InSquad: 0, ...o });
    const fb = sportRulesOf('nogomet');
    it('a candidate\'s row says why one cannot be picked; the pick starts from the squad; Spremi sastav\'s reason in words', () => {
        assert.deepEqual(candidateRow(cand(1), 'valid', fb, true, tr), { title: 'Luka P1', line: 'dolazi · U11', blocked: false, tone: 'good' });
        assert.equal(candidateRow(cand(1, { Answer: null }), 'valid', fb, true, tr).blocked, true);
        assert.equal(candidateRow(cand(1, { Answer: null }), 'valid', fb, false, tr).blocked, false, 'no RSVP asked: anybody of the list');
        const exp = candidateRow(cand(1), 'expired', fb, true, tr);
        assert.deepEqual([exp.blocked, exp.tone, exp.line.includes(tr('match.medicalExpired'))], [true, 'bad', true]);
        assert.equal(candidateRow(cand(1), undefined, fb, true, tr).blocked, false, 'a status not read (no right to see it): the API decides');
        assert.deepEqual(pickedOf([cand(1, { InSquad: 1 }), cand(2), cand(3, { InSquad: 1 })]), [1, 3]);
        assert.deepEqual(togglePick(togglePick([1, 3], 2), 1), [3, 2]);
        const cs = [cand(1), cand(2, { Answer: 'no' })];
        assert.equal(squadReason(fb, true, cs, new Map(), [], tr), tr('match.squadEmpty'));
        assert.equal(squadReason(fb, true, cs, new Map(), [1], tr), null);
        assert.equal(squadReason(fb, true, cs, new Map(), [1, 2], tr), tr('errorcode.118194'));
        assert.equal(squadReason(fb, true, cs, new Map([[1, 'missing']]), [1], tr), tr('errorcode.118195'));
    });
    it('the lineup: the draft from the squad, one captain, the body sent, its reason; the squad in the coach\'s order', () => {
        const ps = [player(1, { Starter: 1, Position: 'FW', ShirtNo: 9 }), player(2, { Starter: 1, Position: 'GK', ShirtNo: 1, Captain: 1 }), player(3, { ShirtNo: 4 })];
        const draft = lineupDraft(ps);
        assert.deepEqual(draft[2], { MemberID: 3, Starter: 0, Position: '', ShirtNo: 4, Captain: 0 });
        const capt = setLine(draft, 1, { Captain: 1 });
        assert.deepEqual(capt.map((l) => l.Captain), [1, 0, 0], 'one captain');
        assert.deepEqual(lineupBody(capt)[0], { MemberID: 1, Starter: 1, Position: 'FW', ShirtNo: 9, Captain: 1 });
        assert.equal(lineupReason(fb, [1, 2, 3], draft, 'manual', tr), null);
        assert.equal(lineupReason(fb, [1, 2, 3], draft, 'now', tr), tr('errorcode.118201'), 'two starters: not a lineup the players may see');
        assert.deepEqual(squadOrder(ps, fb).map((p) => p.MemberID), [2, 1, 3], 'the goalkeeper, then the forward, then the bench');
    });
});

describe('Zapisnik uživo: the periods, the taps, undo, the phone\'s list merged with the server\'s', () => {
    const fb = sportRulesOf('nogomet');
    const m = { Periods: 2, PeriodMinutes: 45 };
    const at = (min: number) => new Date(Date.UTC(2027, 2, 6, 9, 0) + min * 60_000).toISOString();
    it('the period being played, the next one, the end', () => {
        assert.deepEqual(periodNow([]), { period: 0, running: false, startedAt: null, ended: false });
        assert.equal(nextPeriod(fb, m, []), 1);
        const t1: StoredTap[] = [{ ClientID: 's1', Kind: 'period_start', Period: 1, TappedAt: at(0) }];
        assert.deepEqual(periodNow(t1), { period: 1, running: true, startedAt: at(0), ended: false });
        assert.equal(nextPeriod(fb, m, t1), null, 'not while one runs');
        const t2 = [...t1, { ClientID: 'e1', Kind: 'period_end' as const, Period: 1 }, { ClientID: 's2', Kind: 'period_start' as const, Period: 2 }, { ClientID: 'e2', Kind: 'period_end' as const, Period: 2 }];
        assert.equal(nextPeriod(fb, m, t2), 3, 'extra time may follow');
        assert.equal(nextPeriod(sportRulesOf('vaterpolo'), { Periods: 4 }, [1, 2, 3, 4].flatMap((p) => [{ ClientID: `s${String(p)}`, Kind: 'period_start' as const, Period: p }, { ClientID: `e${String(p)}`, Kind: 'period_end' as const, Period: p }])), null, 'water polo has none');
        assert.equal(periodNow([...t2, { ClientID: 'end', Kind: 'end' }]).ended, true);
    });
    it('a tap as the phone makes it: its minute from the phone\'s clock, the control taps none, an undo naming its tap', () => {
        const taps: StoredTap[] = [{ ClientID: 's1', Kind: 'period_start', Period: 1, TappedAt: at(0) }];
        const g = makeTap(fb, m, taps, 'g1', Date.parse(at(12.5)), { kind: 'goal', memberID: 5 });
        assert.deepEqual(g, {
            ClientID: 'g1', Kind: 'goal', Side: 'us', Period: 1, Minute: 13, MemberID: 5, InMemberID: null, Points: 1, OwnGoal: 0, UndoesClientID: null, TappedAt: at(12.5),
        });
        assert.equal(makeTap(fb, m, taps, 'e1', Date.parse(at(46)), { kind: 'period_end', period: 1 }).Minute, null);
        const u = makeTap(fb, m, taps, 'u1', Date.parse(at(13)), { kind: 'undo', undoes: 'g1' });
        assert.deepEqual([u.Period, u.UndoesClientID], [0, 'g1']);
    });
    it('the server\'s taps and the phone\'s as one list: a tap the server has is not twice, an undo still on the phone takes its tap out', () => {
        const server = [{ TeamMatchEventID: 1, ClientID: 'g1', Kind: 'goal', Side: 'us', Period: 1, Minute: 3, MemberID: 5, Hidden: 0, InMemberID: null, Points: 1, OwnGoal: 0, UndoesClientID: null, Undone: 0, TappedAt: at(3), ByName: 'Ivo' }] as TeamMatchEventRow[];
        const pending: TeamMatchTapInput[] = [{ ClientID: 'g1', Kind: 'goal', Period: 1 }, { ClientID: 'g2', Kind: 'goal', Side: 'them', Period: 1 }, { ClientID: 'u1', Kind: 'undo', UndoesClientID: 'g1' }];
        const all = mergedTaps(server, pending);
        assert.deepEqual(all.map((x) => x.ClientID), ['g1', 'g2', 'u1']);
        assert.equal(all[0].Undone, 1);
        assert.deepEqual(scoreOf(fb, all), { our: 0, their: 1, text: '' });
        assert.deepEqual(logTaps(all).map((x) => x.ClientID), ['g2'], 'the log: newest first, the undone tap and the undo left out');
        assert.equal(lastUndoable(all)?.ClientID, 'g2');
        assert.equal(lastUndoable([]), null);
    });
    it('a child\'s goal under the club\'s age limit: the API sends it Hidden, the log says it without a name', () => {
        const w = tapWords({ ClientID: 'g', Kind: 'goal', Side: 'us', Minute: 9, MemberID: null, Hidden: 1 }, new Map(), fb, 2, tr);
        assert.equal(w, `9' Gol · ${tr('match.log.hidden')}`);
        assert.equal(tapWords({ ClientID: 's', Kind: 'sub', Minute: 30, MemberID: 1, InMemberID: 2 }, new Map([[1, 'Ana'], [2, 'Iva']]), fb, 2, tr), '30\' Izmjena: Iva za Ana');
    });
});

describe('Rezultat rukom, "Klub" › Utakmice, the season', () => {
    it('the result is asked in the venue\'s order and sent in ours; the sets\' text only digits and colons', () => {
        assert.deepEqual(resultBody('2027-03-06', 'away', 1, 3, ' 25:21 '), { Date: '2027-03-06', Our: 3, Their: 1, Text: '25:21' });
        assert.deepEqual(resultBody('2027-03-06', 'home', 1, 3, ''), { Date: '2027-03-06', Our: 1, Their: 3, Text: '' });
        assert.equal(resultTextOk('25:21 18:25 15:9'), true);
        assert.equal(resultTextOk('pobjeda'), false);
    });
    it('the club\'s list: the next matches soonest first, then the played newest first; a row in words', () => {
        const r = (id: number, day: string, o: Partial<ClubTeamMatchRow> = {}): ClubTeamMatchRow => ({
            EventID: id, OccurDate: day, Title: 'Utakmica', Opponent: 'NK Gost', StartLocal: `${day} 10:00`, Cancelled: 0, Place: '', Groups: 'U11', TeamMatchID: id,
            Venue: 'home', Competition: 'Liga', Status: 'planned', OurScore: null, TheirScore: null, ScoreText: '', ScoreSource: '', Source: 'app', Called: 0, Squad: 0, Picker: 1, ...o,
        });
        const rows = [r(1, '2027-03-01', { Status: 'finished', OurScore: 2, TheirScore: 1 }), r(2, '2027-03-20'), r(3, '2027-03-13'), r(4, '2027-02-20', { Status: 'finished', OurScore: 0, TheirScore: 1 })];
        const s = clubMatchesSplit(rows, '2027-03-06');
        assert.deepEqual([s.next.map((x) => x.EventID), s.last.map((x) => x.EventID)], [[3, 2], [1, 4]]);
        assert.deepEqual(clubMatchRow(rows[0], tr, 'hr'), { title: 'U11 – NK Gost', value: '2:1', line: '1. 3. 10:00 · Domaćin · Liga · završena', tone: 'good' });
        assert.equal(clubMatchRow(r(5, '2027-03-27', { Called: 1, Squad: 14 }), tr, 'hr').line.endsWith(tr('match.calledCount', { n: 14 })), true);
        assert.equal(clubMatchRow(r(6, '2027-03-27', { Cancelled: 1 }), tr, 'hr').tone, 'bad');
    });
    it('a player\'s season line: a child under the age limit has no goals in it; the scorers\' note says the limit', () => {
        const st = (o: Partial<TeamStatRow>): TeamStatRow => ({ MemberID: 1, Name: 'Luka', Surname: 'Proba', Young: 0, apps: 6, starts: 5, minutes: 240, goals: 4, points: 0, yellow: 1, red: 0, suspensions: 0, fouls: 0, ...o });
        const fb = sportRulesOf('nogomet');
        assert.deepEqual(statRow(st({}), fb, tr), { title: 'Proba Luka', value: '6 nast.', line: 'od početka 5 · 240 min · golova 4 · žutih 1' });
        assert.equal(statRow(st({ Young: 1 }), fb, tr).line.includes('golova'), false);
        assert.equal(statRow(st({ minutes: null }), sportRulesOf('kosarka'), tr).line, 'od početka 5 · poena 0 · žutih 1');
        assert.ok(scorersNote(0, tr).includes('12'));
        assert.ok(scorersNote(14, tr).includes('14'));
        assert.ok(recordLine({ played: 6, won: 4, drawn: 1, lost: 1, scored: 14, conceded: 6 }, tr).includes('14'));
    });
    it('Termin\'s Utakmica tile: a match of a club whose `matches` is on; a training or a racket club none', () => {
        const on = [{ ClubID: 10, Feature: 'matches', IsOn: 1 }, { ClubID: 30, Feature: 'booking', IsOn: 1 }];
        assert.equal(matchRowShown('match', 10, on), true);
        assert.equal(matchRowShown('training', 10, on), false);
        assert.equal(matchRowShown('match', 30, on), false);
        assert.equal(matchRowShown('match', 10, [{ ClubID: 10, Feature: 'matches', IsOn: 0 }]), false);
    });
    it('the days over the month\'s and the year\'s end; Što je ovo?\'s texts in HR and EN; the two alerts open the match', () => {
        assert.equal(addDays('2026-12-31', 1), '2027-01-01');
        assert.equal(addDays('2027-03-01', -90), '2026-12-01');
        for (const k of [...MATCH_WHAT_IS, ...MATCHES_WHAT_IS]) { assert.ok(tr(k).length > 20, k); assert.ok(en(k).length > 20, k); }
        assert.deepEqual(alertTarget('match_called', 7), { push: { screen: 'teamMatch', teamMatchID: 7 } });
        assert.deepEqual(alertTarget('match_result', '7'), { push: { screen: 'teamMatch', teamMatchID: 7 } });
    });
});

describe('THE SOURCES: the screens, the menu, the service', () => {
    const screen = code('screens/TeamMatchScreen/index.tsx');
    const klub = code('screens/KlubMatchesScreen/index.tsx');
    it('the blocks only, every question on the page: no Alert.alert, appAlert, TouchableOpacity or system Switch', () => {
        for (const [name, src] of [['TeamMatchScreen', screen], ['KlubMatchesScreen', klub]] as const) {
            for (const bad of [/Alert\.alert/, /appAlert\(/, /TouchableOpacity/, /<Switch\b/]) assert.doesNotMatch(src, bad, `${name}: ${String(bad)}`);
        }
        for (const ask of ['match-call-ask', 'match-end-ask', 'match-undo-ask', 'match-discard-ask']) assert.ok(screen.includes(ask), ask);
    });
    it('each write once, from its own button; the taps only through the outbox (with no signal too)', () => {
        const count = (re: RegExp) => (screen.match(re) ?? []).length;
        for (const call of ['svc.save(', 'svc.squad(', 'svc.lineup(', 'svc.call(']) assert.equal(screen.split(call).length - 1, 1, call);
        assert.equal(count(/svc\.result\(/g), 2, 'Spremi rezultat and Vrati na zapisnik');
        assert.doesNotMatch(screen, /svc\.taps\(/);
        assert.match(screen, /addTap\(\{ key, eventID, date \}, makeTap\(sport, data\.match, taps, newClientID\(\), Date\.now\(\), what\)\);\n\s+void flush\(\);/);
        assert.match(screen, /useHoldRestart\(inLive\)/);
        assert.match(code('hooks/useTeamMatchOutbox.ts'), /send: \(eventID, body\) => svcRef\.current\.taps\(eventID, body\)/);
    });
    it('the certificates: ONE logged look per opening of Sastav (useMedicalIcons only while that level is open), never in "Klub" › Utakmice', () => {
        assert.equal(screen.split('useMedicalIcons(').length - 1, 1);
        assert.match(screen, /useMedicalIcons\(levels\.includes\('squad'\) && eventID && date \? \{ eventID, date \} : null\)/);
        assert.doesNotMatch(klub, /useMedicalIcons|medicalService/);
    });
    it('the menu row names the feature; AppContent\'s cases and the web address; the service carries no contact', () => {
        const row = KLUB_MENU.find((m) => m.key === 'kMatches');
        assert.deepEqual([row?.feature, row?.roles, row?.screen], ['matches', ['president', 'secretary', 'coach', 'team_manager'], { screen: 'klubMatches' }]);
        assert.ok(!MOJE_MENU.some((m) => m.feature === 'matches'), '"Moje" opens a match from its event');
        const app = code('App.tsx');
        assert.match(app, /case 'teamMatch':/);
        assert.match(app, /case 'klubMatches':/);
        assert.match(code('screens/EventScreen/index.tsx'), /matchRowShown\(ev\.Kind, ev\.ClubID, clubFeatures\)/);
        assert.match(code('navigation/webRoutes.ts'), /\/utakmica\/:id\/:date/);
        const svc = readFileSync(join(root, '..', 'library', 'services', 'teamMatchesService.ts'), 'utf8');
        const types = svc.slice(svc.indexOf('export type TeamMatchStatus'), svc.indexOf('export const teamStatsCsvPath'));
        assert.doesNotMatch(types, /Email|Phone|Oib|Address|BirthDate/);
    });
    it('ScoreSource: the service\'s values are the table\'s enum, and the pages compare to them', () => {
        const table = readFileSync(join(root, '..', '..', '..', 'api', 'mysql', 'tables', '353_TeamMatches.sql'), 'utf8');
        const en = /`ScoreSource`\s+enum\(([^)]*)\)/.exec(table);
        assert.ok(en, 'the table\'s ScoreSource enum');
        const values: string[] = (en[1].match(/'[^']*'/g) ?? []).sort();
        const svc = readFileSync(join(root, '..', 'library', 'services', 'teamMatchesService.ts'), 'utf8');
        const ty = /ScoreSource: ('[^;]*');/.exec(svc);
        assert.ok(ty, 'the service\'s ScoreSource union');
        assert.deepEqual((ty[1].match(/'[^']*'/g) ?? []).sort(), values);
        for (const f of ['utils/teamMatchView.ts', 'screens/TeamMatchScreen/index.tsx', '../naTerenuSrv/src/screens/club/MatchesScreen.tsx']) {
            for (const m of code(f).matchAll(/ScoreSource === ('[^']*')/g)) assert.ok(values.includes(m[1]), `${f} compares ScoreSource to ${m[1]}`);
        }
    });
    it('the API file says the app copies it and this test holds the copies', () => {
        const apiSrc = readFileSync(join(root, '..', '..', '..', 'api', 'src', 'modules', 'core', 'teamMatches', 'teamMatchRules.ts'), 'utf8');
        assert.match(apiSrc, /utils\/teamMatchView\.ts copies/);
    });
});
