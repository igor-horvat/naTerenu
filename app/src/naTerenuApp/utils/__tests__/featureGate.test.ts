import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { KLUB_MENU, MOJE_MENU, type MenuItemDef } from '../../navigation/appTabs';
import { featureOfScreen, featureOnIn, menuItemShown, noFeatureRows, screenBlocked, type FeatureContext } from '../featureGate';
import { menuView } from '../menuView';

/**
 * Task 69 (PLAN §4.17): a ☰ row that names a club feature shows only while the feature is on -- for the ACTIVE club in "Klub", for a
 * club of mine in "Moje" -- and its screen is taken off once the clubs are read and the feature is off (AppContent's guard). The
 * lists below are made up; task 70 gave the real lists their first two (Rezerviraj teren, Tereni: `feature: 'booking'`).
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8');

const courts: MenuItemDef = { key: 'kCourts', path: '/klub/tereni', icon: 'T', labelKey: 'app:menu.k.courts', descKey: 'app:menu.k.desc.courts', screen: { screen: 'clubs' }, feature: 'courts' };
const plain: MenuItemDef = { key: 'kPlain', path: '/klub/x', icon: 'X', labelKey: 'x', descKey: 'x', screen: { screen: 'fees' } };
const tk = 30; const nk = 10;
const features = [
    { ClubID: tk, Feature: 'courts' as const, IsOn: 1 },
    { ClubID: tk, Feature: 'booking' as const, IsOn: 0 },
];
const ctx = (mode: 'moje' | 'klub', activeClubID: number | null): FeatureContext => ({ mode, activeClubID, features });

describe('a row with a feature', () => {
    it('"Klub": only while the feature is on for the ACTIVE club', () => {
        assert.equal(featureOnIn(ctx('klub', tk), 'courts'), true);
        assert.equal(featureOnIn(ctx('klub', nk), 'courts'), false, 'NK Primjer has no courts');
        assert.equal(featureOnIn(ctx('klub', null), 'courts'), false);
        assert.equal(featureOnIn(ctx('klub', tk), 'booking'), false, 'offered but not on (not built, or switched off)');
        assert.equal(menuItemShown(courts, ctx('klub', tk)), true);
        assert.equal(menuItemShown(courts, ctx('klub', nk)), false);
        assert.equal(menuItemShown(plain, ctx('klub', nk)), true, 'a row with no feature always');
    });
    it('"Moje": while it is on for any club of mine', () => {
        assert.equal(featureOnIn(ctx('moje', null), 'courts'), true);
        assert.equal(featureOnIn({ mode: 'moje', activeClubID: null, features: [] }, 'courts'), false);
        assert.equal(featureOnIn(ctx('moje', nk), 'ladder'), false);
    });
    it('without a context no feature row shows; a row without one does', () => {
        assert.equal(noFeatureRows(courts), false);
        assert.equal(noFeatureRows(plain), true);
    });
});

describe('the guard: a typed address cannot open a feature that is off', () => {
    const menus = [[courts, plain]];
    it('a feature\'s screen is taken off once the clubs are read and it is off; never before they are read', () => {
        assert.equal(featureOfScreen({ screen: 'clubs' }, menus), 'courts');
        assert.equal(featureOfScreen({ screen: 'fees' }, menus), null);
        assert.equal(screenBlocked({ screen: 'clubs' }, ctx('klub', nk), true, menus), true);
        assert.equal(screenBlocked({ screen: 'clubs' }, ctx('klub', tk), true, menus), false);
        assert.equal(screenBlocked({ screen: 'clubs' }, ctx('klub', nk), false, menus), false, 'not before the clubs are read');
        assert.equal(screenBlocked({ screen: 'fees' }, ctx('klub', nk), true, menus), false);
        assert.equal(screenBlocked(null, ctx('klub', nk), true, menus), false);
    });
    it('task 70: Rezerviraj teren and Tereni name the booking, no other row names a feature; off, they hide and their screens close', () => {
        const named = [...MOJE_MENU, ...KLUB_MENU].filter((m) => m.feature).map((m) => [m.key, m.feature]);
        // task 72: Privatni sati in both modes name the lessons
        // task 73: Rang-lista and Klub › Rang-liste name the ladder; task 74: Turniri and Klub › Turniri the tournaments
        // task 79: Klub › Utakmice names the matches (a team sport's); "Moje" has no row, a match opens from its event
        assert.deepEqual(named, [['bookCourt', 'booking'], ['lessons', 'lessons'], ['ladder', 'ladder'], ['tournaments', 'tournaments'], ['kLessons', 'lessons'], ['kCourts', 'booking'],
            ['kLadders', 'ladder'], ['kTournaments', 'tournaments'], ['kMatches', 'matches']]);
        assert.equal(featureOfScreen({ screen: 'klubMatches' }), 'matches');
        assert.equal(featureOfScreen({ screen: 'teamMatch', eventID: 4, date: '2027-03-06' }), null, 'one match opens from its event and its alerts: not a row\'s screen');
        assert.equal(featureOfScreen({ screen: 'teamMatch', teamMatchID: 9 }), null);
        assert.equal(screenBlocked({ screen: 'klubMatches' }, ctx('klub', tk), true), true, 'TK Primjer (tennis) has no matches');
        assert.equal(featureOfScreen({ screen: 'tournaments' }), 'tournaments');
        assert.equal(featureOfScreen({ screen: 'klubTournaments' }), 'tournaments');
        assert.equal(featureOfScreen({ screen: 'tournaments', eventID: 4 }), null, 'one event opens from a match and an alert: not a row\'s screen');
        assert.equal(featureOfScreen({ screen: 'tournamentMatch', matchID: 9 }), null, 'one match opens from Početna, a draw and its alerts');
        assert.equal(screenBlocked({ screen: 'klubTournaments' }, ctx('klub', nk), true), true, 'NK Primjer has no tournaments');
        assert.equal(featureOfScreen({ screen: 'ladder' }), 'ladder');
        assert.equal(featureOfScreen({ screen: 'klubLadder' }), 'ladder');
        assert.equal(featureOfScreen({ screen: 'ladder', ladderID: 3 }), null, 'one ladder opens from "Klub" and an alert: not a row\'s screen');
        assert.equal(featureOfScreen({ screen: 'challenge', challengeID: 7 }), null, 'one challenge opens from its alerts');
        assert.equal(screenBlocked({ screen: 'ladder' }, ctx('moje', null), true), true, 'no club of this context has the ladder on');
        assert.equal(featureOfScreen({ screen: 'lessons' }), 'lessons');
        assert.equal(featureOfScreen({ screen: 'klubLessons' }), 'lessons');
        assert.equal(featureOfScreen({ screen: 'lesson', lessonID: 7 }), null, 'one lesson opens from Raspored and alerts: not a row\'s screen');
        assert.equal(screenBlocked({ screen: 'lessons' }, ctx('moje', null), true), true, 'no club of this context has the lessons on');
        assert.equal(featureOfScreen({ screen: 'bookCourt' }), 'booking');
        assert.equal(featureOfScreen({ screen: 'klubCourts' }), 'booking');
        // The booking's own pages (one booking, a booking's day picked on Tereni) open from Raspored and alerts: not a ☰ row's screen.
        assert.equal(featureOfScreen({ screen: 'booking', bookingID: 7 }), null);
        assert.equal(featureOfScreen({ screen: 'bookCourt', clubID: 30, day: '2026-12-22', placeID: 5, start: '18:00' }), null);
        // NK Primjer (no racket sport): both blocked; TK Primjer with the booking on: both open.
        assert.equal(screenBlocked({ screen: 'klubCourts' }, ctx('klub', nk), true), true);
        assert.equal(screenBlocked({ screen: 'bookCourt' }, ctx('moje', null), true), true, 'the booking is off in every club of this context');
        const on = { mode: 'klub' as const, activeClubID: tk, features: [{ ClubID: tk, Feature: 'booking' as const, IsOn: 1 }] };
        assert.equal(screenBlocked({ screen: 'klubCourts' }, on, true), false);
        assert.equal(screenBlocked({ screen: 'bookCourt' }, { ...on, mode: 'moje' }, true), false);
        // Every other row as before.
        for (const m of [...MOJE_MENU, ...KLUB_MENU].filter((x) => !x.feature)) assert.equal(screenBlocked(m.screen, ctx('klub', nk), true), false, m.key);
        const keys = (v: ReturnType<typeof menuView>) => [...v.rows, ...v.more].map((m) => m.key);
        assert.deepEqual(keys(menuView('klub', ['president'], (m) => menuItemShown(m, ctx('klub', nk)))), keys(menuView('klub', ['president'])));
        assert.ok(keys(menuView('klub', ['president'], (m) => menuItemShown(m, on))).includes('kCourts'));
        assert.deepEqual(menuView('moje', [], (m) => menuItemShown(m, ctx('moje', null))), menuView('moje', []));
    });
    it('the sources: YouScreen passes the gate, AppContent pops a blocked screen, the store keeps the features', () => {
        assert.match(code('screens/YouScreen/index.tsx'), /menuView\(mode, rolesOf\(activeClub\), \(m\) => menuItemShown\(m, \{ mode, activeClubID, features \}\)\)/);
        assert.match(code('App.tsx'), /if \(screenBlocked\(currentScreen, \{ mode, activeClubID: activeClubIDForGate, features: clubFeatures \}, clubsLoaded\)\) popScreen\(\);/);
        assert.match(code('hooks/useClubs.ts'), /setMine\(res\.data\.clubs \?\? \[\], res\.data\.roles \?\? \[\], res\.data\.ActiveClubID \?\? null, res\.data\.sports \?\? \[\], res\.data\.features \?\? \[\],\s*res\.data\.readOnly \?\? \[\]\)/);
        assert.match(code('navigation/appTabs.ts'), /feature\?: ClubFeatureKey;/);
    });
});
