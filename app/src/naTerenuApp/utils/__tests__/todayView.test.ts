import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
    MAX_TODAY_TILES, OFFLINE_SHEETS_MAX, answerKey, daysOf, debtorsFact, keptAt, listTiles, myGroups, obligationCounts, offlineSheets, rsvpCounts, sheetShown,
    sheetValue, shownRows, todayAnswer, todayCacheKey, todayTileKey, todayTiles, treasuryFor, waitingLines, type TodayEventLike, type TodayPartsLike,
    type TodayTilesInput,
} from '../todayView';

/**
 * Task 50 (docs/LAYOUT-ONE-HAND.md §2 "Danas and Termini", §6 questions 9 and 10, Appendix A.6): Danas' answer, its tiles as
 * utils/todayView.ts orders them (Evidencija per sheet -- the old chip's rule --, Sljedeći termin, Upisi, Dužnici, Blagajna,
 * Obveze; at most five, the rest rows under Više), Što čeka upravu's lines, the week's rows, Termini's tiles. Who sees a part is
 * the API's (the occurrence's `AttCanWrite` / `AttMarked` / counts, GET /clubs/:id/today's parts by role) and KLUB_MENU's for
 * Blagajna, never these rules: they only place what arrived, and every line of the old cards keeps a place.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

const TODAY = '2026-12-08';
/** 16:00 in Zagreb on TODAY (UTC+1). */
const NOW = Date.parse('2026-12-08T15:00:00Z');

/** An occurrence: `day` 'YYYY-MM-DD', `start` 'HH:MM' Zagreb (UTC+1 in December), an hour and a half long. */
function ev(id: number, day: string, start: string, more: Partial<TodayEventLike> = {}): TodayEventLike {
    const s = Date.parse(`${day}T${start}:00+01:00`);
    return {
        EventID: id, OccurDate: day, StartLocal: `${day} ${start}`, StartUtc: new Date(s).toISOString(), EndUtc: new Date(s + 90 * 60000).toISOString(),
        Cancelled: 0, RsvpOn: 1, Listed: 14, Yes: 9, No: 1, AttMarked: 0, AttCanWrite: 0, ...more,
    };
}
const keys = (v: { tiles: Parameters<typeof todayTileKey>[0][] }) => v.tiles.map(todayTileKey);
const base: TodayTilesInput = { rows: [], nowMs: NOW, parts: null, treasury: false };

// What GET /clubs/:id/today sends each role (api/src/modules/core/home/homeRules.ts todayParts: a part a role may not see is absent).
const coach: TodayPartsLike = { groups: [{ GroupID: 3, Name: 'U11', Members: 14 }, { GroupID: 4, Name: 'U9', Members: 10 }] };
const president: TodayPartsLike = {
    signups: { Open: 1 }, requests: { Open: 2 }, proposals: { Open: 1 },
    debtors: { Count: 37, OverdueCents: 190900 },
    money: { Accounts: 1, LastImport: null, LastImportDays: null, LinesWaiting: 0 },
    lastRun: { Period: '202612', Status: 'draft' },
    obligations: [{ Open: 30, Overdue: 9, DueSoon: 29 }, { Open: 3, Overdue: 0, DueSoon: 0 }],
};
const treasurer: TodayPartsLike = {
    debtors: { Count: 5, OverdueCents: 23000 },
    money: { Accounts: 1, LastImport: '2026-11-26', LastImportDays: 12, LinesWaiting: 4 },
    lastRun: { Period: '202611', Status: 'issued' },
    obligations: [{ Open: 2, Overdue: 0, DueSoon: 1 }],
};
const secretary: TodayPartsLike = {
    signups: { Open: 0 }, requests: { Open: 0 }, proposals: { Open: 0 },
    debtors: { Count: 3, OverdueCents: null },
    obligations: [{ Open: 0, Overdue: 0, DueSoon: 0 }],
};

describe('Danas\' rows (task 50): the week as before', () => {
    it('today\'s rows stay all day (a held training too); a past day\'s ended one goes; days in order', () => {
        const held = ev(1, TODAY, '08:00');
        const yesterday = ev(2, '2026-12-07', '17:00');
        const later = ev(3, '2026-12-10', '16:30');
        const soon = ev(4, TODAY, '17:00');
        const shown = shownRows([later, held, yesterday, soon], TODAY, NOW);
        assert.deepEqual(shown.map((e) => e.EventID), [3, 1, 4]);
        assert.deepEqual(daysOf(shown).map((d) => [d.day, d.rows.map((e) => e.EventID)]), [[TODAY, [1, 4]], ['2026-12-10', [3]]]);
    });

    it('the counts ✓ · ✗ · ? only with RSVP on, counts sent (CanSeeReplies) and not cancelled', () => {
        assert.deepEqual(rsvpCounts(ev(1, TODAY, '17:00')), { yes: 9, no: 1, pending: 4 });
        assert.equal(rsvpCounts(ev(1, TODAY, '17:00', { Listed: null, Yes: null, No: null })), null);
        assert.equal(rsvpCounts(ev(1, TODAY, '17:00', { RsvpOn: 0 })), null);
        assert.equal(rsvpCounts(ev(1, TODAY, '17:00', { Cancelled: 1 })), null);
        // never below zero (a member who left after answering)
        assert.deepEqual(rsvpCounts(ev(1, TODAY, '17:00', { Listed: 2, Yes: 2, No: 1 })), { yes: 2, no: 1, pending: 0 });
    });
});

describe('the Evidencija tile: the chip\'s rule (AttCanWrite or AttMarked), not on a cancelled one', () => {
    it('shows for a sheet I may take or one with marks, never on a cancelled occurrence, never otherwise', () => {
        assert.equal(sheetShown(ev(1, TODAY, '17:00', { AttCanWrite: 1 })), true);
        assert.equal(sheetShown(ev(1, TODAY, '17:00', { AttMarked: 12 })), true);
        assert.equal(sheetShown(ev(1, TODAY, '17:00', { AttCanWrite: 1, Cancelled: 1 })), false);
        assert.equal(sheetShown(ev(1, TODAY, '17:00', { AttMarked: null })), false);
        assert.equal(sheetShown(ev(1, TODAY, '17:00')), false);
    });

    it('its value: marked of listed, "nije poslano" while taps wait on this phone', () => {
        assert.deepEqual(sheetValue(ev(1, TODAY, '17:00', { AttMarked: 12 }), 0), { marked: 12, of: 14, unsent: false });
        assert.deepEqual(sheetValue(ev(1, TODAY, '17:00', { AttCanWrite: 1 }), 3), { marked: 0, of: 14, unsent: true });
        assert.deepEqual(sheetValue(ev(1, TODAY, '17:00', { AttCanWrite: 1, AttMarked: null, Listed: null }), 0), { marked: 0, of: null, unsent: false });
    });
});

describe('Danas\' tiles (task 50), in §2\'s order, each only when it has something', () => {
    const training = ev(1, TODAY, '17:00', { AttCanWrite: 1 });
    const tomorrow = ev(2, '2026-12-09', '17:00');
    const thursday = ev(3, '2026-12-10', '16:30');

    it('the coach on the field: the Evidencija tile FIRST (one tap to the sheet), then the next occurrence without a sheet', () => {
        const v = todayTiles({ ...base, rows: [training, tomorrow, thursday], parts: coach });
        assert.deepEqual(keys(v), [`attendance-1-${TODAY}`, 'next-2-2026-12-09']);
        assert.deepEqual(v.more, []);
        // the coach's groups are rows under Moje grupe, never tiles
        assert.deepEqual(myGroups(coach).map((g) => g.Name), ['U11', 'U9']);
    });

    it('no sheet yet (before its day): Sljedeći termin is the next to start; a cancelled one is never next', () => {
        const cancelled = ev(5, TODAY, '17:00', { Cancelled: 1 });
        const v = todayTiles({ ...base, rows: [cancelled, tomorrow], parts: coach });
        assert.deepEqual(keys(v), ['next-2-2026-12-09']);
        // one started already (not over) is not "next"
        const started = ev(6, TODAY, '15:30');
        assert.deepEqual(keys(todayTiles({ ...base, rows: [started, tomorrow] })), ['next-2-2026-12-09']);
        assert.deepEqual(keys(todayTiles(base)), []);
    });

    it('a sheet per occurrence: two trainings today are two Evidencija tiles', () => {
        const second = ev(7, TODAY, '18:30', { AttMarked: 3 });
        assert.deepEqual(keys(todayTiles({ ...base, rows: [training, second, tomorrow] })), [`attendance-1-${TODAY}`, `attendance-7-${TODAY}`, 'next-2-2026-12-09']);
    });

    it('the president: Evidencija, Sljedeći termin, Upisi, Dužnici, Blagajna -- Obveze, the sixth, a row under Više', () => {
        const v = todayTiles({ ...base, rows: [training, tomorrow], parts: president, treasury: treasuryFor(['president']) });
        assert.deepEqual(keys(v), [`attendance-1-${TODAY}`, 'next-2-2026-12-09', 'signups', 'debtors', 'treasury']);
        assert.equal(v.tiles.length, MAX_TODAY_TILES);
        assert.deepEqual(v.more.map(todayTileKey), ['obligations']);
        // with no sheet today all four of the role's counts are tiles
        assert.deepEqual(keys(todayTiles({ ...base, rows: [tomorrow], parts: president, treasury: true })), ['next-2-2026-12-09', 'signups', 'debtors', 'treasury', 'obligations']);
    });

    it('the treasurer: Dužnici and Blagajna (and Obveze); no Upisi (not sent)', () => {
        const v = todayTiles({ ...base, rows: [], parts: treasurer, treasury: treasuryFor(['treasurer']) });
        assert.deepEqual(keys(v), ['debtors', 'treasury', 'obligations']);
    });

    it('the secretary: no Dužnici tile (her line was no target: a line to read with the count only), no Blagajna', () => {
        const v = todayTiles({ ...base, rows: [], parts: secretary, treasury: treasuryFor(['secretary']) });
        assert.deepEqual(keys(v), []);
        assert.equal(debtorsFact(secretary), 3);
        // nobody else gets that line: the president's and the treasurer's count is their tile; a coach gets no debtors
        assert.equal(debtorsFact(president), null);
        assert.equal(debtorsFact(coach), null);
        assert.equal(debtorsFact(null), null);
    });

    it('a count of 0 is no tile: Upisi 0, nobody owing, nothing open', () => {
        const calm: TodayPartsLike = { ...president, signups: { Open: 0 }, debtors: { Count: 0, OverdueCents: 0 }, obligations: [{ Open: 0, Overdue: 0, DueSoon: 0 }] };
        assert.deepEqual(keys(todayTiles({ ...base, parts: calm, treasury: true })), ['treasury']);
    });

    it('while GET /clubs/:id/today is unread (or failed): the occurrences\' tiles alone, and Blagajna by the roles', () => {
        assert.deepEqual(keys(todayTiles({ ...base, rows: [training], parts: null, treasury: true })), [`attendance-1-${TODAY}`, 'treasury']);
    });
});

describe('Blagajna\'s tile goes to exactly the roles KLUB_MENU gives Blagajna', () => {
    it('the president and the treasurer; never the secretary, a coach or a team manager', () => {
        assert.equal(treasuryFor(['president']), true);
        assert.equal(treasuryFor(['treasurer']), true);
        assert.equal(treasuryFor(['coach', 'treasurer']), true);
        for (const r of ['secretary', 'coach', 'team_manager'] as const) assert.equal(treasuryFor([r]), false, r);
        assert.equal(treasuryFor([]), false);
        const menu = code('navigation/appTabs.ts');
        assert.match(menu, /screen: \{ screen: 'klubTreasury' \}, roles: MONEY \}/);
        assert.match(menu, /const MONEY: readonly ClubRole\[\] = \['president', 'treasurer'\];/);
    });
});

describe('Više › Što čeka upravu: every other line of the old cards, for whom each showed', () => {
    it('the president: the requests and proposals (the console), the statement, the run, the obligations\' line', () => {
        const tiles = todayTiles({ ...base, parts: president, treasury: true }).tiles;
        assert.deepEqual(waitingLines(president, tiles).map((l) => l.kind), ['requests', 'proposals', 'statement', 'run', 'obligations']);
        // an account with no statement yet is late (the old red line)
        assert.deepEqual(waitingLines(president, tiles).find((l) => l.kind === 'statement'), { kind: 'statement', state: 'none', days: 0, late: true });
    });

    it('the treasurer: the statement (12 days: late), its lines, the run, the obligations', () => {
        const tiles = todayTiles({ ...base, parts: treasurer, treasury: true }).tiles;
        const lines = waitingLines(treasurer, tiles);
        assert.deepEqual(lines.map((l) => l.kind), ['statement', 'lines', 'run', 'obligations']);
        assert.deepEqual(lines[0], { kind: 'statement', state: 'days', days: 12, late: true });
        assert.equal(waitingLines({ ...treasurer, money: { Accounts: 1, LastImport: '2026-12-01', LastImportDays: 7, LinesWaiting: 0 } }, tiles)[0].kind, 'statement');
        assert.deepEqual(waitingLines({ ...treasurer, money: { Accounts: 0, LastImport: null, LastImportDays: null, LinesWaiting: 0 } }, tiles)[0],
            { kind: 'statement', state: 'noAccount', days: 0, late: false });
    });

    it('the secretary: Upisi za odobrenje: 0 (no tile, so the line stays), the obligations; no money, no debtors (her count is on Danas)', () => {
        assert.deepEqual(waitingLines(secretary, []).map((l) => l.kind), ['signups', 'obligations']);
    });

    it('a count that is no tile because it is 0 keeps its line: nobody owes, nothing to approve', () => {
        const calm: TodayPartsLike = { ...president, signups: { Open: 0 }, debtors: { Count: 0, OverdueCents: 0 } };
        const tiles = todayTiles({ ...base, parts: calm, treasury: true }).tiles;
        assert.deepEqual(waitingLines(calm, tiles).map((l) => l.kind), ['signups', 'requests', 'proposals', 'debtors', 'statement', 'run', 'obligations']);
    });

    it('a coach, and an unread answer: nothing', () => {
        assert.deepEqual(waitingLines(coach, []), []);
        assert.deepEqual(waitingLines(null, []), []);
    });

    it('the obligations summed over kinds', () => {
        assert.deepEqual(obligationCounts(president), { open: 33, overdue: 9, soon: 29 });
        assert.equal(obligationCounts(coach), null);
    });
});

describe('the answer: today\'s count and the next one', () => {
    it('today\'s not cancelled; the next not over, today first', () => {
        const a = todayAnswer([ev(1, TODAY, '17:00'), ev(2, TODAY, '18:30', { Cancelled: 1 }), ev(3, '2026-12-09', '17:00')], TODAY, NOW);
        assert.deepEqual(a, { today: 1, next: { eventID: 1, date: TODAY, isToday: true } });
    });

    it('none today: the week\'s next one; nothing at all: none', () => {
        assert.deepEqual(todayAnswer([ev(3, '2026-12-09', '17:00')], TODAY, NOW), { today: 0, next: { eventID: 3, date: '2026-12-09', isToday: false } });
        assert.deepEqual(todayAnswer([], TODAY, NOW), { today: 0, next: null });
    });

    it('one in Croatian is "termin" (1, 21), the rest "termina" (2, 5, 11)', () => {
        for (const n of [1, 21, 31]) assert.equal(answerKey(n), 'app:klubToday.answerOne', String(n));
        for (const n of [2, 4, 5, 11, 12]) assert.equal(answerKey(n), 'app:klubToday.answerMany', String(n));
    });
});

describe('Termini (task 50): the Evidencija tiles of its rows, nothing of the role\'s counts', () => {
    it('one tile per sheet shown, as the chip was on its cards', () => {
        const rows = [ev(1, TODAY, '17:00', { AttCanWrite: 1 }), ev(2, '2026-12-09', '17:00'), ev(3, TODAY, '18:30', { AttMarked: 4, Cancelled: 1 })];
        assert.deepEqual(listTiles(rows).map(todayTileKey), [`attendance-1-${TODAY}`]);
    });
});

describe('task 78: Danas with no signal (PLAN §4.23 step 6)', () => {
    it('the sheets read ahead: today\'s, not cancelled, that I may write -- at most OFFLINE_SHEETS_MAX, in the API\'s order', () => {
        const rows = [ev(1, TODAY, '16:30', { AttCanWrite: 1 }), ev(2, TODAY, '18:00', { AttCanWrite: 0, AttMarked: 4 }), ev(3, TODAY, '19:00', { AttCanWrite: 1, Cancelled: 1 }),
            ev(4, '2026-12-09', '17:00', { AttCanWrite: 1 }), ev(5, TODAY, '20:00', { AttCanWrite: 1 })];
        assert.deepEqual(offlineSheets(rows, TODAY), [{ eventID: 1, date: TODAY }, { eventID: 5, date: TODAY }]);
        const many = Array.from({ length: 9 }, (_, i) => ev(10 + i, TODAY, '17:00', { AttCanWrite: 1 }));
        assert.equal(offlineSheets(many, TODAY).length, OFFLINE_SHEETS_MAX);
        assert.deepEqual(offlineSheets([], TODAY), []);
    });
    it('the kept answer\'s key (club, range, group) and its time in words: the hour today, the day before', () => {
        assert.equal(todayCacheKey(3, TODAY, '2026-12-13', 0), '3|2026-12-08|2026-12-13|0');
        assert.notEqual(todayCacheKey(3, TODAY, '2026-12-13', 7), todayCacheKey(3, TODAY, '2026-12-13', 0));
        assert.deepEqual(keptAt(Date.parse('2026-12-08T09:05:00'), Date.parse('2026-12-08T16:00:00')), { key: 'app:klubToday.offlineKept', at: '09:05' });
        assert.deepEqual(keptAt(Date.parse('2026-12-07T18:30:00'), Date.parse('2026-12-08T08:00:00')), { key: 'app:klubToday.offlineKeptDay', at: '7. 12. 18:30' });
    });
    it('THE SCREEN: an answer kept on every read, the kept one shown only with no connection (saying from when); the read-ahead after a fresh read', () => {
        const screen = code('screens/KlubTodayScreen/index.tsx');
        assert.match(screen, /const kept = r\.unreachable \? useTodayCacheStore\.getState\(\)\.answers\[cacheKey\] : undefined;/);
        assert.match(screen, /else if \(kept\) \{ setData\(kept\.data\); setError\(null\); setKeptMs\(kept\.at\); \}/);
        assert.match(screen, /useOfflineDay\(isToday && data \? offlineSheets\(data\.events, today\) : \[\], keptMs === null\);/);
        assert.ok(screen.includes('klub-today-offline'));
        const hook = code('hooks/useOfflineDay.ts');
        assert.match(hook, /if \(!online \|\| !keys\) return;/);
        assert.match(hook, /\}, \[online, keys\]\);/, 'the keys, never the socket\'s bump');
        assert.doesNotMatch(hook, /medical|useMedical/i, 'no logged look');
    });
});

describe('the screen (screens/KlubTodayScreen)', () => {
    const screen = code('screens/KlubTodayScreen/index.tsx');

    it('reads what it read before, and nothing else: the club\'s occurrences and, on Danas, the role\'s counts (no medical data)', () => {
        assert.equal(count(screen, /svc\.clubList\(/g), 1);
        assert.equal(count(screen, /home\.today\(/g), 1);
        assert.doesNotMatch(screen, /useMedical|medicalService|backgroundService|\.mine\(/);
        assert.match(screen, /if \(!clubID \|\| !isToday\) return;/, 'Termini never reads the today answer');
        // each read again on the socket's bump (counts only: no logged look), as before
        assert.match(screen, /useEffect\(\(\) => \{ void load\(\); \}, \[load, bump\]\);/);
        assert.match(screen, /useEffect\(\(\) => \{ void loadParts\(\); \}, \[loadParts, bump\]\);/);
    });

    it('the Evidencija tile carries the chip\'s testID and opens the sheet at once; ＋ Novi termin keeps klub-event-new', () => {
        assert.match(screen, /testID: `klub-event-\$\{String\(e\.EventID\)\}-\$\{e\.OccurDate\}-attendance`/);
        assert.match(screen, /onPress: \(\) => onOpenAttendance\(e\.EventID, e\.OccurDate\)/);
        assert.equal(count(screen, /testID="klub-event-new"/g), 2, 'Danas\' row and Termini\'s bottom button');
        assert.match(screen, /data\?\.my\.CanWriteAny \? <Row title=\{`＋ \$\{t\('events\.new'\)\}`\}/);
        assert.match(screen, /bottom=\{data\?\.my\.CanWriteAny \? <BottomButton/);
    });

    it('an occurrence is ONE row with no target inside it (the old card held the chip: a button in a button)', () => {
        assert.doesNotMatch(screen, /TouchableOpacity|Pressable/);
        const row = screen.slice(screen.indexOf('const occurrenceRow'), screen.indexOf('const week ='));
        assert.equal(count(row, /<Row\b/g), 1);
        assert.doesNotMatch(row, /<(Tile|BottomButton|Choice)\b/);
    });

    it('the old cards are gone, their testIDs moved with their lines (e2eTask25ui reads them)', () => {
        assert.equal(existsSync(join(root, 'components', 'KlubTodayCards')), false);
        for (const id of ['klub-today-cards', 'klub-today-groups', 'klub-today-signups', 'klub-today-debtors', 'klub-today-requests', 'klub-today-proposals',
            'klub-today-statement', 'klub-today-lines', 'klub-today-run', 'klub-today-obligations-open', 'klub-today-waiting']) {
            assert.ok(screen.includes(id), id);
        }
        assert.ok(screen.includes('klub-today-group-${String(g.GroupID)}'));
        assert.match(code('../../../api/bin/e2eTask25ui.sh'), /klub-today-obligations-open/);
    });
});
