/**
 * "Moje" and "Klub" mode and the active club (task 35; utils/clubMode.ts, used by stores/useClubsStore.ts,
 * hooks/useClubs.ts and App.tsx; PLAN §2.3): which clubs "Klub" mode may open (a role, not closed), the server's active
 * club only while it is still one of those, the roles a club gives, where "Klub: …" leads (open / set the only one /
 * the switcher / none) -- the same decision App.tsx makes when "Klub" mode has lost its club --, and what each mode
 * shows: its footer and first tab, its addresses (`/` keeps the device's mode), "Klub" ☰ per role.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ClubStatus, MyClub } from '@library/services/clubsService';

import { firstTab, KLUB_MENU, menuFor, tabsFor } from '../../navigation/appTabs';
import { parsePath, pathFor } from '../../navigation/webRoutes';
import { activeClubOf, klubClubs, klubEntry, rolesOf, withActiveClub } from '../clubMode';

const APP = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(APP, rel), 'utf8');

const club = (ClubID: number, Roles: string, Status: ClubStatus = 'active', IsActive = 0): MyClub => ({
    ClubID, ShortName: `K${ClubID}`, LegalName: `Klub ${ClubID}`, Slug: `klub-${ClubID}`, City: null, Status, HasLogo: 0, Roles, IsActive,
});
const NK = club(1, 'coach');
const KK = club(2, 'treasurer,secretary', 'setup');
const OLD = club(3, 'president', 'closed');
const NONE = club(4, '');
const ids = (list: MyClub[]) => list.map((c) => c.ClubID);

describe('the clubs "Klub" mode may open', () => {
    it('a club role there, and not closed (setup and paused clubs too: the API decides what each may do)', () => {
        assert.deepEqual(ids(klubClubs([NK, KK, OLD, NONE])), [1, 2]);
        assert.deepEqual(ids(klubClubs([club(5, 'president', 'paused')])), [5]);
        assert.deepEqual(klubClubs([]), []);
    });

    it('a role is one the API names; anything else in the list counts for nothing', () => {
        assert.deepEqual(rolesOf(KK), ['treasurer', 'secretary']);
        assert.deepEqual(rolesOf(club(6, 'parent,player')), [], 'being a parent or a player is not a club role');
        assert.deepEqual(ids(klubClubs([club(6, 'parent,player')])), []);
        assert.deepEqual(rolesOf({ Roles: ' coach , team_manager ' }), ['coach', 'team_manager']);
        assert.deepEqual(rolesOf(null), []);
    });
});

describe('the active club is the server\'s, only while it is still one of mine', () => {
    it('the one the server names', () => {
        assert.equal(activeClubOf({ clubs: [NK, KK], activeClubID: 2 })?.ClubID, 2);
    });

    it('none chosen, a closed club, a club with no role left, or a club not in the list: none', () => {
        assert.equal(activeClubOf({ clubs: [NK, KK], activeClubID: null }), null);
        assert.equal(activeClubOf({ clubs: [NK, OLD], activeClubID: 3 }), null, 'closed');
        assert.equal(activeClubOf({ clubs: [NK, NONE], activeClubID: 4 }), null, 'the role taken away');
        assert.equal(activeClubOf({ clubs: [NK], activeClubID: 99 }), null);
    });

    it('a switch marks exactly that club IsActive (useClubsStore.setActive); none clears them all', () => {
        assert.deepEqual(withActiveClub([club(1, 'coach', 'active', 1), KK], 2).map((c) => c.IsActive), [0, 1]);
        assert.deepEqual(withActiveClub([club(1, 'coach', 'active', 1), KK], null).map((c) => c.IsActive), [0, 0]);
    });
});

describe('"Klub: …" -- where it leads (klubEntry)', () => {
    it('the server\'s active club, when it is one of mine: open it', () => {
        assert.deepEqual(klubEntry([NK, KK], 2), { kind: 'open', clubID: 2 });
    });

    it('no usable active club and ONE club: set it on the server (a second device then opens the same)', () => {
        assert.deepEqual(klubEntry([NK], null), { kind: 'switch', clubID: 1 });
        assert.deepEqual(klubEntry([NK, OLD, NONE], 3), { kind: 'switch', clubID: 1 }, 'the active one closed, one left');
    });

    it('no usable active club and several: the switcher (Moji klubovi)', () => {
        assert.deepEqual(klubEntry([NK, KK], null), { kind: 'pick' });
        assert.deepEqual(klubEntry([NK, KK], 99), { kind: 'pick' });
    });

    it('no club "Klub" mode may open: "Moje" stays', () => {
        assert.deepEqual(klubEntry([], null), { kind: 'none' });
        assert.deepEqual(klubEntry([OLD, NONE], 3), { kind: 'none' });
    });

    it('hooks/useClubs and App.tsx both ask it, and keep their own copy of nothing', () => {
        const hook = read('hooks/useClubs.ts');
        assert.match(hook, /const entry = klubEntry\(st\.clubs, st\.activeClubID\);/);
        assert.match(hook, /if \(entry\.kind === 'switch'\) \{\s*const r = await switchClub\(entry\.clubID, open\);/);
        const app = read('App.tsx');
        assert.match(app, /const entry = klubEntry\(myKlubClubs, null\);/);
        assert.match(app, /entry\.kind === 'pick'\) \{\s*toMoje\(\{ screen: 'clubs' \}\);/);
        assert.ok(!/klubClubs\(/.test(hook) && !/klubClubs\(/.test(app));
        // going back to "Moje" is this device's: the server's active club is not touched
        // task 45: the stack and the tab are AppContent's (`open`, its openMode), the mode the hook's
        const leave = /const leaveKlub = useCallback\(\(open: OpenMode\) => \{([^]*?)\}, \[\]\);/.exec(hook)?.[1] ?? '';
        assert.match(leave, /setMode\('moje'\);\s*open\('moje'\);/);
        assert.ok(!/\bsetActive\(|switchClub/.test(leave), 'leaveKlub clears nothing on the server');
    });
});

describe('what each mode shows', () => {
    it('its footer and its first tab: "Moje" Početna, "Klub" Danas', () => {
        assert.equal(firstTab('moje'), 'home');
        assert.equal(firstTab('klub'), 'today');
        assert.equal(tabsFor('moje')[0].key, 'home');
        assert.equal(tabsFor('klub')[0].key, 'today');
        assert.ok(!tabsFor('klub').some((t) => t.key === 'home'), 'no Početna in "Klub" mode');
    });

    it('its addresses: `/` keeps the device\'s mode (a coach\'s laptop opens Danas), /klub… names "Klub"', () => {
        assert.deepEqual(parsePath('/'), { tab: 'home', stack: [] });
        assert.equal('mode' in (parsePath('/') ?? {}), false);
        assert.deepEqual(parsePath('/klub'), { mode: 'klub', tab: 'today', stack: [] });
        assert.deepEqual(parsePath('/raspored'), { mode: 'moje', tab: 'schedule', stack: [] });
        assert.equal(pathFor({ mode: 'klub', tab: 'today', stack: [] }), '/klub');
        assert.equal(pathFor({ mode: 'moje', tab: 'home', stack: [] }), '/');
    });

    it('"Klub" ☰ by role: a coach no money, a treasurer no attendance', () => {
        const keys = (roles: Parameters<typeof menuFor>[1]) => menuFor(KLUB_MENU, roles).map((m) => m.key);
        assert.ok(keys(['coach']).includes('kAttendance') && !keys(['coach']).includes('kCash'));
        assert.ok(keys(['treasurer']).includes('kCash') && !keys(['treasurer']).includes('kAttendance'));
        assert.ok(keys(rolesOf(KK)).includes('kCash'), 'the roles of a club, as the API sent them');
    });
});
