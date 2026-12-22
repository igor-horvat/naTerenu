import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type {
    TournamentEntryRow, TournamentEventDetail, TournamentMatchDetail, TournamentMatchRow, TournamentScheduleRow,
} from '@library/services/tournamentsService';
import * as api from '../../../../../api/src/modules/core/tournaments/tournamentRules';
import { alertTarget } from '../alertTarget';
import { homeTiles } from '../homeTiles';
import {
    drawSections, enterAskBody, enterBody, enterWhom, entryLabel, eventAnswer, firstDay, groupLetter, matchActions, matchAnswer, matchOpens, matchRow,
    matchTileContext, matchTileValue, orderOfPlay, partnerChoices, roundKey, roundName, roundsByEvent, roundsOf, scheduleRow, sideText, stageName,
    tableRow, tournamentDays, whenWords, withdrawShown,
} from '../tournamentView';

/*
 * TASK 74 (PLAN §4.21): the app's tournament pages over utils/tournamentView.ts. THE NAMES ARE THE API'S: the rounds' and the groups'
 * against api/src/modules/core/tournaments/tournamentRules.ts (imported), a side's words against the draw's PDF (tournamentPdf.ts, read
 * as text: it loads Nest's PDF service). The draw's list is built from the API's own makeDraw. Then what each page offers for exactly
 * the API's `my`, the order of play per court, Početna's Meč danas, the alerts' targets, every key in HR and EN, and the sources.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8');
const apiCode = (rel: string) => readFileSync(join(root, '..', '..', '..', 'api', 'src', 'modules', 'core', rel), 'utf8');
const locale = (l: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${l}.json`), 'utf8')) as Record<string, unknown>;
const HR = locale('HR');
const EN = locale('EN');
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined), o);
const trOf = (o: Record<string, unknown>) => (key: string, vars: Record<string, unknown> = {}): string => {
    const v = lookup(o, key);
    if (typeof v !== 'string') return `?${key}`;
    return v.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? `{{${k}}}`));
};
const t = trOf(HR);
const te = trOf(EN);

const SCREENS = ['screens/TournamentsScreen/index.tsx', 'screens/TournamentMatchScreen/index.tsx', 'screens/KlubTournamentsScreen/index.tsx'];

/**
 * A match row of TournamentEventGet from the API's draw plan (the proc's statuses: a bye in round 1, ready with both, else waiting).
 * The plan holds a knockout's first round only: the later rounds are TournamentKnockoutBuild's (size / 2^r empty matches each).
 */
function rowsOf(plan: api.DrawPlan, names: Map<number, string>, seeds: Map<number, number>): TournamentMatchRow[] {
    const later: api.DrawPlan['matches'] = [];
    if (plan.matches.some((m) => m.st === 'knockout')) {
        for (let r = 2; r <= api.roundsOf(plan.size); r++) {
            for (let s = 1; s <= plan.size / 2 ** r; s++) later.push({ st: 'knockout', g: 0, r, s, a: null, b: null, la: '', lb: '' });
        }
    }
    return [...plan.matches, ...later].map((m, i) => {
        const bye = m.st === 'knockout' && m.r === 1 && ((m.a === null) !== (m.b === null));
        return {
            MatchID: i + 1, Stage: m.st, GroupNo: m.g, Round: m.r, Slot: m.s, Entry1ID: m.a, Entry2ID: m.b,
            Name1: m.a ? names.get(m.a) ?? '' : '', Name2: m.b ? names.get(m.b) ?? '' : '', Seed1: m.a ? seeds.get(m.a) ?? null : null, Seed2: m.b ? seeds.get(m.b) ?? null : null,
            Label1: m.la, Label2: m.lb, NextMatchID: null, NextSide: null, Status: bye ? 'bye' : m.a && m.b ? 'ready' : 'waiting', WinnerEntryID: null,
            PlaceID: null, Court: '', StartLocal: null, NotBefore: 0, ResultID: null, ResultStatus: null, Kind: null, Sets: null, ScoreText: '',
            WinnerSide: null, RetiredSide: null, EnteredSide: null, ConfirmBy: null, MySides: 0,
        };
    });
}
const NAMES = new Map([[1, 'Ivan Horvat'], [2, 'Marko Kovač'], [3, 'Petar Babić'], [4, 'Boris Babić'], [5, 'Nika Perić'], [6, 'Tea Kovač'], [7, 'Ana Ban'], [8, 'Iva Lovrić']]);

describe('the API\'s names, copied (tournamentRules.ts, tournamentPdf.ts)', () => {
    it('roundsOf, roundKey, groupLetter, entryLabel are the API\'s on every size and round', () => {
        for (let size = 2; size <= 64; size *= 2) {
            assert.equal(roundsOf(size), api.roundsOf(size), `size ${size}`);
            for (let r = 1; r <= roundsOf(size); r++) assert.deepEqual(roundKey(r, roundsOf(size)), api.roundKey(r, api.roundsOf(size)), `${size}/${r}`);
        }
        for (let g = 1; g <= 8; g++) assert.equal(groupLetter(g), api.groupLetter(g));
        assert.equal(entryLabel('Ana Kovač', 'Iva Horvat'), api.entryLabel('Ana Kovač', 'Iva Horvat'));
        assert.equal(entryLabel('Ana Kovač', ''), api.entryLabel('Ana Kovač', ''));
    });
    it('the round names in Croatian are the PDF\'s and the alerts\' (roundNameHr) for every draw 2-64', () => {
        for (let size = 2; size <= 64; size *= 2) {
            for (let r = 1; r <= roundsOf(size); r++) assert.equal(roundName(r, roundsOf(size), t), api.roundNameHr(r, api.roundsOf(size)), `${size}/${r}`);
        }
        assert.equal(roundName(3, 3, te), 'Final');
        assert.equal(roundName(1, 4, te), 'Round 1');
        assert.equal(stageName({ Stage: 'group', GroupNo: 2, Round: 3 }, 0, t), 'Grupa B · 3. kolo');
    });
    it('a side as the draw\'s PDF writes it: the seed in brackets, "slobodan prolaz", the place while not known "(čeka)"', () => {
        const pdf = apiCode('tournaments/tournamentPdf.ts');
        assert.match(pdf, /seed > 0 \? `\$\{name\} \(\$\{String\(seed\)\}\)` : name/);
        assert.match(pdf, /return 'slobodan prolaz';/);
        assert.match(pdf, /`\$\{label\} \(čeka\)` : '\(čeka\)'/);
        const base = { Name1: 'Ivan Horvat', Name2: '', Seed1: 1, Seed2: null, Label1: '', Label2: 'A1', Status: 'waiting' };
        assert.equal(sideText(base, 1, t), 'Ivan Horvat (1)');
        assert.equal(sideText(base, 2, t), 'A1 (čeka)');
        assert.equal(sideText({ ...base, Label2: '' }, 2, t), '(čeka)');
        assert.equal(sideText({ ...base, Label2: '', Status: 'bye' }, 2, t), 'slobodan prolaz');
        assert.equal(sideText({ ...base, Seed1: null }, 1, t), 'Ivan Horvat');
    });
});

describe('the draw as a list round by round (from the API\'s makeDraw)', () => {
    it('THE TASK\'S DRAW: six entries and two seeds -> 8 lines, the seeds\' byes, Četvrtfinale · Polufinale · Finale', () => {
        const entries = [1, 2, 3, 4, 5, 6].map((e) => ({ e, s: e <= 2 ? e : null }));
        const plan = api.makeDraw('knockout', entries, { groupCount: 2 }, 74);
        const rows = rowsOf(plan, NAMES, new Map([[1, 1], [2, 2]]));
        const s = drawSections({ matches: rows, rounds: roundsOf(plan.size) }, t);
        assert.deepEqual(s.map((x) => x.title), ['Četvrtfinale', 'Polufinale', 'Finale']);
        assert.deepEqual(s.map((x) => x.matches.length), [4, 2, 1]);
        const byes = s[0].matches.filter((m) => m.Status === 'bye');
        assert.equal(byes.length, 2);
        assert.deepEqual(byes.map((m) => sideText(m, m.Entry1ID ? 1 : 2, t)).sort(), ['Ivan Horvat (1)', 'Marko Kovač (2)']);
        assert.ok(byes.every((m) => !matchOpens(m)), 'a bye opens nothing');
        assert.deepEqual(matchRow(byes[0], t, 'hr').line, 'slobodan prolaz u sljedeće kolo');
        assert.equal(matchRow(s[1].matches[0], t, 'hr').line, 'Čeka se protivnik');
    });
    it('every knockout 2..64: one section per round, size − 1 matches in all, in slot order', () => {
        for (let n = 2; n <= 64; n++) {
            const entries = Array.from({ length: n }, (_, i) => ({ e: i + 1, s: null }));
            const plan = api.makeDraw('knockout', entries, { groupCount: 2 }, n * 7);
            const s = drawSections({ matches: rowsOf(plan, new Map(), new Map()), rounds: roundsOf(plan.size) }, t);
            assert.equal(s.length, roundsOf(plan.size), `n ${n}`);
            assert.equal(s.reduce((x, y) => x + y.matches.length, 0), plan.size - 1, `n ${n}`);
            assert.equal(s[s.length - 1].title, 'Finale');
            for (const sec of s) assert.deepEqual(sec.matches.map((m) => m.Slot), [...sec.matches.map((m) => m.Slot)].sort((a, b) => a - b));
        }
    });
    it('round robin 3..8 is one group; groups then knockout: the groups first (A, B), then the knockout\'s rounds', () => {
        for (let n = 3; n <= 8; n++) {
            const plan = api.makeDraw('roundrobin', Array.from({ length: n }, (_, i) => ({ e: i + 1, s: null })), { groupCount: 1 }, n);
            const s = drawSections({ matches: rowsOf(plan, new Map(), new Map()), rounds: 0 }, t);
            assert.deepEqual(s.map((x) => x.title), ['Grupa A'], `n ${n}`);
            assert.equal(s[0].matches.length, (n * (n - 1)) / 2);
            assert.deepEqual(s[0].matches.map((m) => m.Round), [...s[0].matches.map((m) => m.Round)].sort((a, b) => a - b));
        }
        const groups = api.makeDraw('groups_knockout', Array.from({ length: 8 }, (_, i) => ({ e: i + 1, s: null })), { groupCount: 2 }, 3);
        const ko = api.makeKnockoutFromGroups([[1, 2, 3, 4], [5, 6, 7, 8]], 2);
        const rows = [...rowsOf(groups, NAMES, new Map()), ...rowsOf(ko, new Map(), new Map()).map((m) => ({ ...m, MatchID: m.MatchID + 100 }))];
        assert.deepEqual(drawSections({ matches: rows, rounds: roundsOf(ko.size) }, t).map((x) => x.title), ['Grupa A', 'Grupa B', 'Polufinale', 'Finale']);
        const semi = drawSections({ matches: rows, rounds: roundsOf(ko.size) }, t)[2].matches[0];
        assert.match(matchRow({ ...semi, Name1: '', Name2: '' }, t, 'hr').title, /^A1 \(čeka\) – B2 \(čeka\)$/);
    });
    it('a match\'s row says its state in words, its tone with the word', () => {
        const base = rowsOf(api.makeDraw('knockout', [1, 2].map((e) => ({ e, s: null })), { groupCount: 2 }, 1), NAMES, new Map())[0];
        assert.deepEqual(matchRow({ ...base, Status: 'played', WinnerSide: 2, ScoreText: '6:4 6:3' }, t, 'hr'), { title: matchRow(base, t, 'hr').title, line: `Pobjednik: ${base.Name2}`, value: '6:4 6:3', tone: 'good' });
        assert.equal(matchRow({ ...base, ResultStatus: 'pending', ScoreText: '6:4 6:3' }, t, 'hr').line, 'Čeka potvrdu');
        assert.equal(matchRow({ ...base, ResultStatus: 'disputed' }, t, 'hr').tone, 'bad');
        assert.equal(matchRow(base, t, 'hr').line, 'još nije u rasporedu');
        assert.equal(matchRow({ ...base, StartLocal: '2027-01-02 09:00', Court: 'Teren 1' }, t, 'hr').line, '2. 1. 09:00 · Teren 1');
        assert.equal(whenWords({ StartLocal: '2027-01-02 10:00', NotBefore: 1, Court: '' }, t, 'hr'), 'ne prije 10:00 · 2. 1.');
    });
    it('a group\'s table row: the place, wins of played, sets and games (the API works the table out)', () => {
        const r = { entryId: 6, place: 1, played: 2, wins: 2, losses: 0, setsWon: 4, setsLost: 1, gamesWon: 27, gamesLost: 15, Name: 'Tea Kovač' };
        assert.deepEqual(tableRow(r, t), { title: '1. Tea Kovač', line: 'setovi 4:1 · gemovi 27:15', value: 'pobjede 2 od 2' });
        assert.deepEqual(tableRow(r, te).value, 'won 2 of 2');
    });
});

const eventOf = (over: Partial<TournamentEventDetail['event']> = {}, my: Partial<TournamentEventDetail['my']> = {}, entries: TournamentEntryRow[] = [],
    eligible: TournamentEventDetail['eligible'] = []): TournamentEventDetail => ({
    my: { Staff: 0, CanEdit: 0, Referee: 0, CanEnter: 1, SeeList: 0, ...my },
    event: {
        TournamentEventID: 4, TournamentID: 2, TournamentName: 'Zimski turnir', TournamentStatus: 'published', ClubID: 30, Name: 'Muški singl', Kind: 'singles',
        JoinScope: 'all', BornFrom: null, BornTo: null, MaxEntries: 16, EntryDeadline: '2027-01-01', FeeCents: 1000, Format: 'knockout', GroupCount: 0, Advance: 0,
        Status: 'open', WinnerEntryID: null, MatchMinutes: 90, StartDate: '2027-01-02', EndDate: '2027-01-03', GroupIDs: '', ...over,
    },
    entries, draw: null, matches: [], eligible, tables: [], rounds: 0,
});
const entry = (id: number, over: Partial<TournamentEntryRow> = {}): TournamentEntryRow => ({
    EntryID: id, MemberID: id, Name: NAMES.get(id) ?? `M${id}`, Guest: 0, PartnerMemberID: null, PartnerName: '', PartnerGuest: 0, Status: 'entered', Seed: null, Mine: 0, ...over,
});

describe('an event: its answer, entering, withdrawing', () => {
    it('the answer: open until the deadline with the count, closed, the draw made, the winner, cancelled', () => {
        const d = eventOf({}, {}, [entry(1), entry(2), entry(3, { Status: 'partner' })]);
        assert.deepEqual(eventAnswer(d, t, 'hr'), { word: 'Prijave do 1. 1.', line: 'Prijavljeno 2 od najviše 16', tone: null });
        assert.equal(eventAnswer({ ...d, my: { ...d.my, CanEnter: 0 } }, t, 'hr').word, 'Prijave su zatvorene');
        assert.equal(eventAnswer({ ...d, event: { ...d.event, Status: 'drawn' } }, t, 'hr').line, 'Ždrijeb je napravljen za 2 prijava.');
        assert.deepEqual(eventAnswer({ ...d, event: { ...d.event, Status: 'finished', WinnerEntryID: 2 } }, t, 'hr').word, 'Marko Kovač');
        assert.equal(eventAnswer({ ...d, event: { ...d.event, Status: 'cancelled' } }, t, 'hr').tone, 'bad');
    });
    it('Za koga?: my people the event takes who are not in yet, only while the API says CanEnter; the partner: anybody offered, not in, not the player', () => {
        const eligible = [
            { MemberID: 1, Name: 'Ivan Horvat', Adult: 1, Mine: 1, Entered: 0 },
            { MemberID: 3, Name: 'Luka Horvat', Adult: 0, Mine: 1, Entered: 1 },
            { MemberID: 5, Name: 'Nika Perić', Adult: 1, Mine: 0, Entered: 0 },
            { MemberID: 6, Name: 'Tea Kovač', Adult: 1, Mine: 0, Entered: 1 },
        ];
        const d = eventOf({ Kind: 'doubles' }, {}, [], eligible);
        assert.deepEqual(enterWhom(d).map((x) => x.MemberID), [1]);
        assert.deepEqual(enterWhom({ ...d, my: { ...d.my, CanEnter: 0 } }), []);
        assert.deepEqual(partnerChoices(d, 1).map((x) => x.MemberID), [5]);
        assert.deepEqual(enterBody(1), { MemberID: 1 });
        assert.deepEqual(enterBody(1, 5), { MemberID: 1, PartnerMemberID: 5 });
        assert.equal(enterAskBody(d, 'Ivan Horvat', 'Nika Perić', t, 'hr'),
            'Ivan Horvat u disciplini Muški singl. Nika Perić potvrđuje da igra u paru. Kotizacija 10,00 € ide na račun člana; uplatnica stiže kao i za članarinu.');
        assert.equal(enterAskBody({ ...d, event: { ...d.event, FeeCents: 0 } }, 'Ivan Horvat', null, t, 'hr'), 'Ivan Horvat u disciplini Muški singl. Bez kotizacije.');
    });
    it('Povuci prijavu: only my own, only while the entries are open (after the draw the API refuses: 118140)', () => {
        const d = eventOf();
        assert.equal(withdrawShown(d, entry(1, { Mine: 1 })), true);
        assert.equal(withdrawShown(d, entry(1, { Mine: 1, Status: 'partner' })), true);
        assert.equal(withdrawShown(d, entry(1, { Mine: 0 })), false);
        for (const s of ['closed', 'drawn', 'finished', 'cancelled'] as const) assert.equal(withdrawShown({ ...d, event: { ...d.event, Status: s } }, entry(1, { Mine: 1 })), false, s);
        assert.equal(withdrawShown(d, entry(1, { Mine: 1, Status: 'withdrawn' })), false);
    });
});

const matchOf = (my: Partial<TournamentMatchDetail['my']>, status: TournamentMatchDetail['match']['Status'], result: Partial<NonNullable<TournamentMatchDetail['result']>> | null): TournamentMatchDetail => ({
    my: { Sides: 0, Referee: 0, Board: 0, Staff: 0, ...my },
    match: {
        MatchID: 9, ClubID: 30, TournamentID: 2, TournamentName: 'Zimski turnir', TournamentStatus: 'published', TournamentEventID: 4, EventName: 'Muški singl',
        EventKind: 'singles', Format: 'knockout', Stage: 'knockout', GroupNo: 0, Round: 2, Slot: 1, Rounds: 3, Entry1ID: 1, Entry2ID: 4, Name1: 'Ivan Horvat',
        Name2: 'Boris Babić', Seed1: 1, Seed2: null, Label1: '', Label2: '', Status: status, WinnerEntryID: null, PlaceID: 7, Court: 'Teren 1',
        StartLocal: '2027-01-02 10:30', NotBefore: 0,
    },
    result: result ? {
        ResultID: 3, Status: 'pending', Kind: 'sets', Sets: [[6, 4], [6, 3]], ScoreText: '6:4 6:3', WinnerSide: 1, RetiredSide: null, EnteredSide: 1, EnteredByName: 'Tea Kovač',
        ConfirmBy: '2027-01-04T09:30:00Z', ConfirmedHow: null, DisputedByName: '', DisputeReason: '', ...result,
    } : null,
});

describe('a match: what it offers is what the procs allow', () => {
    it('a side enters a ready match with no result; the OTHER side confirms or disputes; the side that entered waits', () => {
        assert.deepEqual(matchActions(matchOf({ Sides: 1 }, 'ready', null)), ['enter']);
        assert.deepEqual(matchActions(matchOf({ Sides: 2 }, 'ready', null)), ['enter']);
        assert.deepEqual(matchActions(matchOf({ Sides: 2 }, 'ready', { EnteredSide: 1 })), ['confirm', 'dispute']);
        assert.deepEqual(matchActions(matchOf({ Sides: 1 }, 'ready', { EnteredSide: 1 })), [], '118120: not the side that entered it');
        assert.deepEqual(matchActions(matchOf({ Sides: 1 }, 'ready', { EnteredSide: 2 })), ['confirm', 'dispute']);
        assert.deepEqual(matchActions(matchOf({ Sides: 3 }, 'ready', { EnteredSide: 1 })), ['confirm', 'dispute'], 'a guardian of both children');
        assert.deepEqual(matchActions(matchOf({ Sides: 2 }, 'ready', { EnteredSide: 1, Status: 'disputed' })), [], 'the board decides');
        assert.deepEqual(matchActions(matchOf({ Sides: 1 }, 'waiting', null)), [], '118151: both sides not known');
        assert.deepEqual(matchActions(matchOf({ Sides: 1 }, 'played', { Status: 'confirmed' })), []);
        assert.deepEqual(matchActions(matchOf({ Sides: 1, Referee: 1, Board: 1 }, 'ready', { EnteredSide: 1 })), [], 'a player who is also staff acts as a player');
    });
    it('the referee (the board, a coach) enters from the court side while nothing is confirmed; the board also confirms a waiting or disputed one', () => {
        assert.deepEqual(matchActions(matchOf({ Referee: 1 }, 'ready', null)), ['enter']);
        assert.deepEqual(matchActions(matchOf({ Referee: 1 }, 'ready', { Status: 'pending' })), ['enter'], 'a coach replaces a waiting one');
        assert.deepEqual(matchActions(matchOf({ Referee: 1, Board: 1 }, 'ready', { Status: 'disputed' })), ['confirm', 'enter']);
        assert.deepEqual(matchActions(matchOf({ Referee: 1, Board: 1 }, 'ready', null)), ['enter']);
        assert.deepEqual(matchActions(matchOf({ Referee: 1, Board: 1 }, 'played', { Status: 'confirmed' })), []);
        assert.deepEqual(matchActions(matchOf({ Referee: 1 }, 'waiting', null)), []);
        assert.deepEqual(matchActions(matchOf({ Staff: 1 }, 'ready', null)), [], 'a treasurer only reads');
    });
    it('the answer in words: when it is, waiting for confirmation (until when), disputed, the winner', () => {
        assert.equal(matchAnswer(matchOf({}, 'ready', null), t, 'hr').word, '2. 1. 10:30 · Teren 1');
        assert.equal(matchAnswer(matchOf({}, 'ready', {}), t, 'hr').word, 'Čeka potvrdu');
        assert.match(matchAnswer(matchOf({}, 'ready', {}), t, 'hr').line, /^6:4 6:3 · potvrda do \d+\. 1\. \d\d:30$/);
        assert.equal(matchAnswer(matchOf({}, 'ready', { Status: 'disputed' }), t, 'hr').tone, 'bad');
        assert.deepEqual(matchAnswer(matchOf({}, 'played', { Status: 'confirmed', WinnerSide: 2, ScoreText: '4:6 3:6' }), t, 'hr'),
            { word: '4:6 3:6', line: 'Pobjednik: Boris Babić', tone: 'good' });
    });
});

describe('"Klub" › Turniri: the day\'s order of play per court', () => {
    const s = (id: number, court: string, start: string, over: Partial<TournamentScheduleRow> = {}): TournamentScheduleRow => ({
        MatchID: id, TournamentEventID: 4, EventName: 'Muški singl', Stage: 'knockout', GroupNo: 0, Round: 1, Slot: id, PlaceID: court ? 1 : null, Court: court,
        StartLocal: start, Day: start.slice(0, 10), NotBefore: 0, Status: 'ready', Name1: 'Ivan Horvat', Name2: 'Boris Babić', Seed1: 1, Seed2: null, Label1: '', Label2: '',
        ScoreText: '', WinnerSide: null, ResultStatus: null, ...over,
    });
    it('per court by name (none last), each by its time; only that day', () => {
        const rows = [s(3, 'Teren 2', '2027-01-02 10:30'), s(1, 'Teren 1', '2027-01-02 10:30'), s(2, 'Teren 1', '2027-01-02 09:00'), s(4, '', '2027-01-02 12:00', { NotBefore: 1 }),
            s(5, 'Teren 1', '2027-01-03 09:00')];
        assert.deepEqual(orderOfPlay(rows, '2027-01-02').map((c) => [c.court, c.rows.map((r) => r.MatchID)]), [['Teren 1', [2, 1]], ['Teren 2', [3]], ['', [4]]]);
        assert.deepEqual(orderOfPlay(rows, '2027-01-03').map((c) => c.court), ['Teren 1']);
        assert.equal(scheduleRow(rows[2], 3, t).title, '09:00 · Ivan Horvat (1) – Boris Babić');
        assert.equal(scheduleRow(rows[2], 3, t).line, 'Muški singl · Četvrtfinale');
        assert.equal(scheduleRow(rows[3], 3, t).title, 'ne prije 12:00 · Ivan Horvat (1) – Boris Babić');
        assert.equal(scheduleRow({ ...rows[2], Status: 'played', ScoreText: '6:1 6:0' }, 3, t).value, '6:1 6:0');
        assert.deepEqual([...roundsByEvent([{ TournamentEventID: 4, DrawSize: 8 }, { TournamentEventID: 5, DrawSize: 0 }])], [[4, 3], [5, 0]]);
    });
    it('the days, and the first shown: today while it is one, else the next, else the first', () => {
        assert.deepEqual(tournamentDays('2026-12-31', '2027-01-02'), ['2026-12-31', '2027-01-01', '2027-01-02']);
        assert.deepEqual(tournamentDays('2027-01-02', '2027-01-02'), ['2027-01-02']);
        assert.equal(firstDay(['2027-01-02', '2027-01-03'], '2027-01-03'), '2027-01-03');
        assert.equal(firstDay(['2027-01-02', '2027-01-03'], '2026-12-22'), '2027-01-02');
        assert.equal(firstDay(['2027-01-02', '2027-01-03'], '2027-02-01'), '2027-01-02');
    });
});

describe('Početna: Meč danas', () => {
    it('one tile after Teren danas, its value the hour (or "ne prije"), its context the sides, the court, the event', () => {
        const base = { consent: false, announcement: false, update: false, clubInvites: [], childInvites: 0, events: 0, fees: [], warnings: 0, klub: false, noClub: false };
        assert.deepEqual(homeTiles({ ...base, bookings: 1, matches: 2 }).tiles.map((x) => x.kind), ['booking', 'match']);
        assert.deepEqual(homeTiles({ ...base }).tiles.map((x) => x.kind), []);
        const m = { StartLocal: '2027-01-02 09:00', NotBefore: 0, Name1: 'Ivan Horvat', Name2: 'Boris Babić', Court: 'Teren 1', EventName: 'Muški singl' };
        assert.equal(matchTileValue(m, t), '09:00');
        assert.equal(matchTileValue({ ...m, NotBefore: 1 }, t), 'ne prije 09:00');
        assert.equal(matchTileContext(m), 'Ivan Horvat – Boris Babić · Teren 1 · Muški singl');
        const home = code('screens/HomeScreen/index.tsx');
        assert.match(home, /forPick\(home\?\.tournamentMatches \?\? \[\], selected, myPID\)/);
        assert.match(home, /onPress: \(\) => onOpenTournamentMatch\(m\.MatchID\), testID: 'home-tournament-match'/);
        assert.match(apiCode('home/homeRules.ts'), /filter\(\(m\) => cellText\(m\['Day'\]\) === x\.today\)/, 'the API sends today\'s only');
    });
});

describe('the alerts, the keys, the sources', () => {
    it('the six alerts open the tournament, the event or the match', () => {
        const a = (type: string, ref: number) => alertTarget(type, ref);
        assert.deepEqual(a('tournament_partner', 2), { push: { screen: 'tournaments', tournamentID: 2 } });
        assert.deepEqual(a('tournament_entry', 2), { push: { screen: 'tournaments', tournamentID: 2 } });
        assert.deepEqual(a('tournament_draw', 4), { push: { screen: 'tournaments', eventID: 4 } });
        for (const k of ['tournament_match', 'tournament_result', 'tournament_disputed']) assert.deepEqual(a(k, 9), { push: { screen: 'tournamentMatch', matchID: 9 } }, k);
    });
    it('every tournament key the code names is in HR and EN, with the same variables', () => {
        const files = ['utils/tournamentView.ts', ...SCREENS];
        const keys = new Set<string>();
        for (const f of files) for (const m of code(f).matchAll(/'(tournament\.[A-Za-z0-9_.]+)'/g)) keys.add(m[1]);
        for (const tmpl of ['status', 'eventStatus', 'entryStatus', 'format', 'kind', 'round', 'confirmedHow', 'fact', 'whatIs']) {
            const hr = lookup(HR, `tournament.${tmpl}`) as Record<string, string>;
            for (const k of Object.keys(hr)) keys.add(`tournament.${tmpl}.${k}`);
        }
        assert.ok(keys.size > 120, String(keys.size));
        const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        for (const k of keys) {
            const hr = lookup(HR, k);
            const en = lookup(EN, k);
            assert.equal(typeof hr, 'string', `HR ${k}`);
            assert.equal(typeof en, 'string', `EN ${k}`);
            assert.deepEqual(vars(hr as string), vars(en as string), k);
        }
        for (const k of ['menu.tournaments', 'menu.desc.tournaments', 'klubMenu.tournaments', 'klubMenu.desc.tournaments', 'home.tile.match', 'home.tile.matchMore']) {
            assert.equal(typeof lookup(HR, k), 'string', k);
            assert.equal(typeof lookup(EN, k), 'string', k);
        }
    });
    it('THE SOURCES: the blocks only, every question on the page, each write once, no chat, the menus\' feature, App.tsx\'s cases', () => {
        for (const f of SCREENS) {
            const s = code(f);
            assert.doesNotMatch(s, /appAlert|Alert\.alert|TouchableOpacity|<Switch/, f);
            assert.doesNotMatch(s, /chatService|ChatMemberButton|openConversation/, `${f}: a match has no chat (PLAN §4.9 rule 1)`);
        }
        const list = code(SCREENS[0]);
        for (const w of ['svc.enter(evID, enterBody(', 'svc.withdraw(l.entryID)', 'svc.answer(l.entryID, true)', 'svc.answer(l.entryID, false)']) {
            assert.equal(list.split(w).length - 1, 1, w);
        }
        const match = code(SCREENS[1]);
        for (const w of ['svc.result(matchID, body)', 'svc.confirm(matchID)', 'svc.dispute(matchID, reason.trim())']) assert.equal(match.split(w).length - 1, 1, w);
        assert.doesNotMatch(code(SCREENS[2]), /svc\.(schedule|draw|save|eventSave|seeds|knockout)\(/, '"Klub" in the app reads the order of play; the board sets it in the console');
        const tabs = code('navigation/appTabs.ts');
        assert.match(tabs, /key: 'tournaments', path: '\/turniri'.*feature: 'tournaments'/);
        assert.match(tabs, /key: 'kTournaments', path: '\/klub\/turniri'.*roles: \['president', 'secretary', 'coach'\], feature: 'tournaments'/);
        const app = code('App.tsx');
        for (const c of ["case 'tournaments':", "case 'tournamentMatch':", "case 'klubTournaments':"]) assert.ok(app.includes(c), c);
        assert.match(app, /onOpenTournamentMatch: \(matchID\) => requireAccount\(\{ screen: 'tournamentMatch', matchID \}\)/);
    });
    it('NO TYPE OF tournamentsService CARRIES AN E-MAIL, A PHONE, AN OIB OR AN ADDRESS (names only: PLAN §4.21 step 7)', () => {
        const svc = readFileSync(join(root, '..', 'library', 'services', 'tournamentsService.ts'), 'utf8');
        assert.doesNotMatch(svc, /\b(Email|Phone|Oib|OibEnc|Address)\b/);
        assert.match(svc, /\/tournament-events\/\$\{eventID\}/);
        assert.doesNotMatch(svc, /\/public\//, 'no public route: the names are the members\' only');
    });
});
