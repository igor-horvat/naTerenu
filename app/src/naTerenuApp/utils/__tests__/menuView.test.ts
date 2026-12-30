import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ClubRole } from '@library/services/clubsService';
import { KLUB_MENU, MOJE_MENU, menuFor, type MenuItemDef } from '../../navigation/appTabs';
import {
    ACCOUNT_KEYS, ACCOUNT_TILE_KEY, KLUB_FIRST, KLUB_MORE, MOJE_FIRST, MOJE_MORE, menuItems, menuRowValue, menuView, modeTileView,
} from '../menuView';

/**
 * Task 48 (docs/LAYOUT-ONE-HAND.md §2 "Izbornik", §6 questions 2–4): Izbornik's rows as `utils/menuView.ts` places them. THE
 * RULE: every role (a parent, a helper, a player; a coach, a team manager, the president, the treasurer, the secretary and
 * their mixes) sees exactly the rows it saw in the two-column grid until task 48 -- not one more, not one less -- only placed
 * on the account tile, first, or under Više; Prijavi zabrinutost is first-level in both modes.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const ACCOUNT = ['profile', 'settings', 'help', 'alerts'];
/**
 * What each club role saw in "Klub" mode's grid on 2026-12-08 (task 47's app: `KLUB_MENU`'s `roles`, A.2 item 29), written
 * out: a change to who sees a row fails here first.
 */
const TODAY: Record<ClubRole, string[]> = {
    president: ['kEvents', 'kAttendance', 'kCourts', 'kLadders', 'kTournaments', 'kMatches', 'kRoster', 'kMembers', 'kSignups', 'kAnnounce', 'kMedical', 'kDebtors', 'kCash', 'kPolls', 'kDecisions', 'kDuties', 'kSafeguarding', 'kConcern'],
    treasurer: ['kCourts', 'kMembers', 'kDebtors', 'kCash', 'kDecisions', 'kDuties', 'kSafeguarding', 'kConcern'],
    secretary: ['kEvents', 'kAttendance', 'kCourts', 'kLadders', 'kTournaments', 'kMatches', 'kMembers', 'kSignups', 'kAnnounce', 'kMedical', 'kPolls', 'kDecisions', 'kDuties', 'kSafeguarding', 'kConcern'],
    coach: ['kEvents', 'kAttendance', 'kLessons', 'kCourts', 'kLadders', 'kTournaments', 'kMatches', 'kRoster', 'kAnnounce', 'kMedical', 'kCoachProfile', 'kPolls', 'kDecisions', 'kSafeguarding', 'kConcern'],
    team_manager: ['kEvents', 'kAttendance', 'kMatches', 'kRoster', 'kAnnounce', 'kCoachProfile', 'kPolls', 'kDecisions', 'kSafeguarding', 'kConcern'],
};
const MIXES: ClubRole[][] = [
    ['president'], ['treasurer'], ['secretary'], ['coach'], ['team_manager'],
    ['coach', 'treasurer'], ['president', 'coach'], ['secretary', 'team_manager'], ['treasurer', 'secretary'], ['coach', 'team_manager'],
    ['president', 'treasurer', 'secretary', 'coach', 'team_manager'],
];
const todayKlub = (roles: ClubRole[]) => [...new Set(roles.flatMap((r) => TODAY[r]))];
/** "Moje" mode has no role filter: a parent, a helper, a player, a coach in "Moje" -- everybody -- saw every row. */
/** Task 78: Članska iskaznica, for everybody in "Moje" (a holder of no card sees an empty list that says so). */
/** Task 80: Glasanja, for everybody in "Moje" under Više beside Odluke (one with no vote called for them sees a page that says so). */
/** Task 83: Volontiranje, for everybody in "Moje" under Više after Glasanja (one whose clubs have no action sees a page that says so). */
const TODAY_MOJE = ['children', 'clubs', 'card', 'bookCourt', 'lessons', 'ladder', 'tournaments', 'clubRequest', 'fees', 'consents', 'profile', 'settings', 'help', 'alerts', 'concern', 'decisions', 'votes', 'volunteering', 'background'];

/**
 * Task 70: the rows that name a club feature (the booking's: Rezerviraj teren in "Moje", Tereni in "Klub"). They are in the lists
 * above for the roles that get them, and show only while the feature is on (utils/featureGate.ts): without a context they do not.
 * Task 72: Privatni sati in both modes (the feature `lessons`; "Klub" for a coach). Task 73: Rang-lista in "Moje", Rang-liste in "Klub"
 * for the president, the secretary and a coach (the feature `ladder`). Task 74: Turniri in "Moje", Turniri in "Klub" for the same three
 * (the feature `tournaments`). Task 79: Klub › Utakmice for the president, the secretary, a coach and a team manager (the feature
 * `matches`, a team sport's; "Moje" has no row: a match opens from its event).
 */
const FEATURE_ROWS = ['bookCourt', 'kCourts', 'lessons', 'kLessons', 'ladder', 'kLadders', 'tournaments', 'kTournaments', 'kMatches'];
const noFeature = (keys: string[]) => keys.filter((k) => !FEATURE_ROWS.includes(k));
const keysOf = (v: ReturnType<typeof menuView>) => [...(v.account ? [v.account.key] : []), ...v.rows.map((m) => m.key), ...v.more.map((m) => m.key)];

describe('Izbornik: every role sees exactly today\'s rows (task 48)', () => {
    it('the lists today are what this test says (KLUB_MENU\'s roles and MOJE_MENU unchanged)', () => {
        for (const r of Object.keys(TODAY) as ClubRole[]) {
            assert.deepEqual(menuFor(KLUB_MENU, [r]).map((m) => m.key).sort(), [...TODAY[r]].sort(), r);
        }
        assert.deepEqual(MOJE_MENU.map((m) => m.key).sort(), [...TODAY_MOJE].sort());
        // menuItems is the grid's own list, moved unchanged.
        assert.deepEqual([...ACCOUNT_KEYS], ACCOUNT);
        assert.deepEqual(menuItems('moje', []).map((m) => m.key), noFeature(MOJE_MENU.map((m) => m.key)));
        assert.deepEqual(menuItems('klub', ['coach']).map((m) => m.key), noFeature([...menuFor(KLUB_MENU, ['coach']).map((m) => m.key), ...MOJE_MENU.filter((m) => ACCOUNT.includes(m.key)).map((m) => m.key)]));
    });

    it('"Moje": every row in exactly one place, for everybody (roles do not change it)', () => {
        for (const roles of [[], ...MIXES] as ClubRole[][]) {
            const v = menuView('moje', roles);
            const keys = keysOf(v);
            assert.equal(new Set(keys).size, keys.length, 'each row once');
            assert.deepEqual([...keys].sort(), noFeature(TODAY_MOJE).sort());
            assert.equal(v.account?.key, ACCOUNT_TILE_KEY);
            assert.deepEqual(v.rows.map((m) => m.key), noFeature([...MOJE_FIRST]));
            assert.deepEqual(v.more.map((m) => m.key), [...MOJE_MORE]);
        }
    });

    it('"Klub": each role and each mix sees exactly the rows it saw, placed first or under Više', () => {
        for (const roles of MIXES) {
            const v = menuView('klub', roles);
            const keys = keysOf(v);
            assert.equal(new Set(keys).size, keys.length, `${roles.join('+')}: each row once`);
            assert.deepEqual([...keys].sort(), noFeature([...todayKlub(roles), ...ACCOUNT]).sort(), roles.join('+'));
            assert.equal(v.account?.key, 'profile');
            for (const m of v.rows) assert.ok(KLUB_FIRST.includes(m.key), `${m.key} first`);
            for (const m of v.more) assert.ok(KLUB_MORE.includes(m.key), `${m.key} under Više`);
            // In the first list's order.
            assert.deepEqual(v.rows.map((m) => m.key), KLUB_FIRST.filter((k) => keys.includes(k)));
            assert.deepEqual(v.more.map((m) => m.key), KLUB_MORE.filter((k) => keys.includes(k)));
        }
        // No club role at all ("Klub" never opens so, but the list must not invent rows): only the rows for every role.
        assert.deepEqual(keysOf(menuView('klub', [])).sort(), ['kConcern', 'kDecisions', 'kSafeguarding', ...ACCOUNT].sort());
    });

    it('the phone checks\' lists (UPUTE.md §6, task 48): the coach, the treasurer, the president', () => {
        const v = menuView('klub', ['coach']);
        assert.deepEqual(v.rows.map((m) => m.key), ['kEvents', 'kAttendance', 'kRoster', 'kAnnounce', 'kPolls', 'kCoachProfile', 'alerts', 'help', 'settings', 'kConcern']);
        assert.deepEqual(v.more.map((m) => m.key), ['kMedical', 'kDecisions', 'kSafeguarding']);
        const tr = menuView('klub', ['treasurer']);
        assert.deepEqual(tr.more.map((m) => m.key), ['kDebtors', 'kCash', 'kDuties', 'kDecisions', 'kSafeguarding']);
        assert.ok(!tr.rows.some((m) => m.key === 'kAttendance'));
        assert.equal(menuView('klub', ['president']).rows.length + menuView('klub', ['president']).more.length + 1, 14 + 4);
        // With the booking on (a racket club, task 70): Tereni right after Dolasci for the coach, Rezerviraj teren after Moji klubovi.
        const on = (m: MenuItemDef) => !m.feature || m.feature === 'booking';
        assert.deepEqual(menuView('klub', ['coach'], on).rows.map((m) => m.key).slice(0, 4), ['kEvents', 'kAttendance', 'kCourts', 'kRoster']);
        assert.deepEqual(menuView('klub', ['treasurer'], on).rows.map((m) => m.key)[0], 'kCourts');
        assert.ok(!menuView('klub', ['team_manager'], on).rows.some((m) => m.key === 'kCourts'), 'a team manager does not run the courts');
        assert.deepEqual(menuView('moje', [], on).rows.map((m) => m.key).slice(0, 5), ['children', 'clubs', 'card', 'bookCourt', 'fees']);
        // Task 72, with the lessons on too: Privatni sati after Rezerviraj teren in "Moje", the coach's before Tereni in "Klub".
        const both = (m: MenuItemDef) => !m.feature || m.feature === 'booking' || m.feature === 'lessons';
        assert.deepEqual(menuView('moje', [], both).rows.map((m) => m.key).slice(0, 6), ['children', 'clubs', 'card', 'bookCourt', 'lessons', 'fees']);
        assert.deepEqual(menuView('klub', ['coach'], both).rows.map((m) => m.key).slice(0, 5), ['kEvents', 'kAttendance', 'kLessons', 'kCourts', 'kRoster']);
        assert.ok(!menuView('klub', ['president'], both).rows.some((m) => m.key === 'kLessons'), 'the board marks coaches in the console; the row is the coach\'s own');
        // Task 73, with the ladder on too: Rang-lista after Privatni sati in "Moje", Rang-liste after Tereni in "Klub" (not the treasurer's).
        const all = (m: MenuItemDef) => !m.feature || ['booking', 'lessons', 'ladder'].includes(m.feature);
        assert.deepEqual(menuView('moje', [], all).rows.map((m) => m.key).slice(0, 7), ['children', 'clubs', 'card', 'bookCourt', 'lessons', 'ladder', 'fees']);
        assert.deepEqual(menuView('klub', ['coach'], all).rows.map((m) => m.key).slice(0, 6), ['kEvents', 'kAttendance', 'kLessons', 'kCourts', 'kLadders', 'kRoster']);
        assert.deepEqual(menuView('klub', ['president'], all).rows.map((m) => m.key).slice(0, 5), ['kEvents', 'kAttendance', 'kCourts', 'kLadders', 'kRoster']);
        assert.ok(!menuView('klub', ['treasurer'], all).rows.some((m) => m.key === 'kLadders'), 'the treasurer runs no ladder');
        // Task 74, with the tournaments on too: Turniri after Rang-lista in "Moje", Klub › Turniri after Rang-liste (not the treasurer's).
        const every = (m: MenuItemDef) => !m.feature || ['booking', 'lessons', 'ladder', 'tournaments'].includes(m.feature);
        assert.deepEqual(menuView('moje', [], every).rows.map((m) => m.key).slice(0, 8), ['children', 'clubs', 'card', 'bookCourt', 'lessons', 'ladder', 'tournaments', 'fees']);
        assert.deepEqual(menuView('klub', ['coach'], every).rows.map((m) => m.key).slice(0, 7), ['kEvents', 'kAttendance', 'kLessons', 'kCourts', 'kLadders', 'kTournaments', 'kRoster']);
        assert.ok(!menuView('klub', ['treasurer'], every).rows.some((m) => m.key === 'kTournaments'), 'the treasurer runs no tournament');
        // Task 79, a team club with the matches on: Klub › Utakmice after Dolasci (the racket rows off), for the team manager too.
        const team = (m: MenuItemDef) => !m.feature || m.feature === 'matches';
        assert.deepEqual(menuView('klub', ['coach'], team).rows.map((m) => m.key).slice(0, 4), ['kEvents', 'kAttendance', 'kMatches', 'kRoster']);
        assert.deepEqual(menuView('klub', ['team_manager'], team).rows.map((m) => m.key).slice(0, 4), ['kEvents', 'kAttendance', 'kMatches', 'kRoster']);
        assert.ok(!menuView('klub', ['treasurer'], team).rows.some((m) => m.key === 'kMatches'), 'the treasurer keeps no match');
        assert.deepEqual(menuView('moje', [], team), menuView('moje', []), '"Moje" has no matches row');
    });

    it('Prijavi zabrinutost is first-level in both modes; Zaštita djece shows to every club role, as today (the API refuses all but SG and PR)', () => {
        assert.ok(menuView('moje', []).rows.some((m) => m.key === 'concern'));
        for (const roles of MIXES) {
            const v = menuView('klub', roles);
            assert.ok(v.rows.some((m) => m.key === 'kConcern'), roles.join('+'));
            assert.ok(v.more.some((m) => m.key === 'kSafeguarding'), roles.join('+'));
        }
    });

    it('every row of both lists has its place: the account tile, a first list or a Više list (none left to chance)', () => {
        const placed = [ACCOUNT_TILE_KEY, ...MOJE_FIRST, ...MOJE_MORE];
        for (const m of MOJE_MENU) assert.equal(placed.filter((k) => k === m.key).length, 1, m.key);
        const klubPlaced = [...KLUB_FIRST, ...KLUB_MORE];
        for (const m of KLUB_MENU) assert.equal(klubPlaced.filter((k) => k === m.key).length, 1, m.key);
        for (const k of ACCOUNT.filter((k) => k !== ACCOUNT_TILE_KEY)) assert.ok(KLUB_FIRST.includes(k), k);
        // The paperwork (§6, 4) is under Više, the everyday rows are not.
        for (const k of ['consents', 'decisions', 'votes', 'volunteering', 'background', 'clubRequest']) assert.ok(MOJE_MORE.includes(k), k);
        for (const k of ['kDebtors', 'kCash', 'kMedical', 'kDuties', 'kDecisions', 'kSafeguarding']) assert.ok(KLUB_MORE.includes(k), k);
    });

    it('a row a later task adds to a list is never dropped (first level, at the end)', () => {
        const extra: MenuItemDef = { key: 'kNew', path: '/klub/novo', icon: '🆕', labelKey: 'app:x', descKey: 'app:y', screen: { screen: 'help' } };
        KLUB_MENU.push(extra);
        try {
            const v = menuView('klub', ['coach']);
            assert.equal(v.rows[v.rows.length - 1].key, 'kNew');
        } finally {
            KLUB_MENU.pop();
        }
    });
});

describe('the rows\' values in words (the badges, A.2 item 27)', () => {
    const item = (key: string) => MOJE_MENU.find((m) => m.key === key)!;
    it('Obavijesti "Nepročitano: 3" (99+), Moja djeca "Poziva: 1", nothing else and nothing at zero', () => {
        assert.deepEqual(menuRowValue(item('alerts'), { unread: 3, invites: 0 }), { key: 'app:menu.unread', vars: { n: 3 } });
        assert.deepEqual(menuRowValue(item('alerts'), { unread: 120, invites: 0 }), { key: 'app:menu.unread', vars: { n: '99+' } });
        assert.equal(menuRowValue(item('alerts'), { unread: 0, invites: 2 }), null);
        assert.deepEqual(menuRowValue(item('children'), { unread: 5, invites: 1 }), { key: 'app:menu.invitesWaiting', vars: { n: 1 } });
        assert.equal(menuRowValue(item('fees'), { unread: 5, invites: 1 }), null);
    });
    it('the texts say the count in words, one form for every number (HR and EN)', () => {
        const hr = JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', 'HR.json'), 'utf8'));
        const en = JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', 'EN.json'), 'utf8'));
        assert.equal(hr.menu.unread, 'Nepročitano: {{n}}');
        assert.equal(en.menu.unread, 'Unread: {{n}}');
        assert.equal(hr.menu.invitesWaiting, 'Poziva: {{n}}');
        // §6, 3: the club's announcements are "Obavijesti kluba", so "Klub" Izbornik has no two rows called Obavijesti.
        assert.equal(hr.klubMenu.announce, 'Obavijesti kluba');
        assert.equal(en.klubMenu.announce, 'Club announcements');
        assert.notEqual(hr.klubMenu.announce, hr.menu.alerts);
    });
});

describe('the mode tile and its rows (A.2 items 25, 26)', () => {
    const base = { klubClubs: 1, named: 'NK Primjer', activeClub: 'NK Primjer', board: false, offline: false };
    it('"Moje": only with a club role; "Klub: NK Primjer" or "Klub: odaberite klub"; off offline', () => {
        assert.equal(modeTileView({ ...base, mode: 'moje', klubClubs: 0 }), null);
        assert.deepEqual(modeTileView({ ...base, mode: 'moje' }), { kind: 'enter', named: 'NK Primjer', disabled: false });
        assert.deepEqual(modeTileView({ ...base, mode: 'moje', klubClubs: 2, named: null }), { kind: 'enter', named: null, disabled: false });
        assert.deepEqual(modeTileView({ ...base, mode: 'moje', offline: true }), { kind: 'enter', named: 'NK Primjer', disabled: true });
    });
    it('"Klub": Natrag u Moje always (it works offline); Promijeni klub with several clubs (off offline); Otvori konzolu for the board', () => {
        assert.deepEqual(modeTileView({ ...base, mode: 'klub' }), { kind: 'leave', club: 'NK Primjer', change: null, console: false });
        assert.deepEqual(modeTileView({ ...base, mode: 'klub', klubClubs: 2, offline: true, board: true }), { kind: 'leave', club: 'NK Primjer', change: { disabled: true }, console: true });
        assert.deepEqual(modeTileView({ ...base, mode: 'klub', activeClub: null }), { kind: 'leave', club: null, change: null, console: false });
    });
});

describe('YouScreen draws what menuView says (read as text)', () => {
    const you = code('screens/YouScreen/index.tsx');
    it('the rows and Više from menuView, the values from menuRowValue, the mode tile from modeTileView; the board from isBoardOf', () => {
        // Task 69: with the features' gate (utils/featureGate.ts): a row naming a club feature only while it is on.
        assert.match(you, /menuView\(mode, rolesOf\(activeClub\), \(m\) => menuItemShown\(m, \{ mode, activeClubID, features \}\)\)/);
        assert.match(you, /menuRowValue\(/);
        assert.match(you, /modeTileView\(\{/);
        assert.match(you, /board: !!activeClub && isBoardOf\(activeClub\)/);
        assert.match(you, /klubClubs: mineKlub\.length/);
        // No list of its own: no MOJE_MENU / KLUB_MENU / menuFor in the screen.
        assert.doesNotMatch(you, /\bMOJE_MENU\b|\bKLUB_MENU\b|\bmenuFor\(/);
    });
    it('a row opens the screen its row names (weAndMe\'s one exception, `pushScreen(menuScreen(item))`); 👤 left the header', () => {
        assert.match(you, /useAppNavigationStore\.getState\(\)\.pushScreen\(menuScreen\(item\)\)/);
        assert.doesNotMatch(you, /key: 'me'/);
        assert.match(you, /\{ key: 'help', label: t\('menu\.headerHelp'\), icon: '❓' \},\s*\{ key: 'settings', label: t\('menu\.headerSettings'\), icon: '⚙️' \},/);
    });
    it('the testIDs the e2e scripts drive stay on what does the same: menu-<key>, mode-card-*, menu-klub-switch, klub-change, klub-console, klub-leave', () => {
        for (const id of ['testID={`menu-${item.key}`}', 'testID="mode-card-moje"', 'testID="mode-card-klub"', 'testID="menu-klub-switch"', 'testID="klub-change"', 'testID="klub-console"', 'testID="klub-leave"', 'testID="menu-screen"']) {
            assert.ok(you.includes(id), id);
        }
    });
});
