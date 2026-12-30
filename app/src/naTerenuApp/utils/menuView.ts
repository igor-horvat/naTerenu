/**
 * Izbornik's rules (task 48, docs/LAYOUT-ONE-HAND.md §2 "Izbornik", §6 questions 2–4): which rows it shows, in which order,
 * which go first and which under Više, the account tile and the mode tile. Pure: screens/YouScreen draws what this says
 * (utils/__tests__/menuView.test.ts).
 *
 * WHO SEES A ROW IS NOT DECIDED HERE: today's lists decide, `navigation/appTabs.ts` `MOJE_MENU` and `KLUB_MENU` with each
 * row's `roles` (`menuFor`), exactly as the two-column grid read them until task 48 (`menuItems` is that grid's list,
 * moved here unchanged). This module only places each of those rows: the account tile (Profil, which replaces the header's
 * 👤), the rows of the mode (each role's everyday ones first) and, one tap deeper, the paperwork under Više. Prijavi
 * zabrinutost stays first-level in both modes (a child at risk is never one tap further). The test holds every role and
 * mix of roles to the rows it had.
 */
import type { ClubRole } from '@library/services/clubsService';
import { KLUB_MENU, MOJE_MENU, menuFor, type MenuItemDef } from '../navigation/appTabs';
import type { AppMode } from '../stores/useAppModeStore';
import { noFeatureRows } from './featureGate';

/** "Klub" mode's Izbornik ends with the account's own rows, as "Moje" has them (the grid's `ACCOUNT_KEYS` until task 48). */
export const ACCOUNT_KEYS: readonly string[] = ['profile', 'settings', 'help', 'alerts'];

/** The rows the mode showed until task 48, in the grid's order: "Moje" every row; "Klub" my roles' rows, then the account's. */
export const menuItems = (mode: AppMode, roles: readonly ClubRole[], shown: (m: MenuItemDef) => boolean = noFeatureRows): MenuItemDef[] =>
    (mode === 'klub'
        ? [...menuFor(KLUB_MENU, roles), ...MOJE_MENU.filter((m) => ACCOUNT_KEYS.includes(m.key))]
        : [...MOJE_MENU]).filter(shown);

/** The row the account tile stands for (the photo, the name, the e-mail → Profil). */
export const ACCOUNT_TILE_KEY = 'profile';

/** "Moje": the first-level rows, top to bottom, and the paperwork under Više (§2). */
export const MOJE_FIRST: readonly string[] = ['children', 'clubs', 'card', 'bookCourt', 'lessons', 'ladder', 'tournaments', 'fees', 'alerts', 'help', 'settings', 'concern'];
export const MOJE_MORE: readonly string[] = ['consents', 'decisions', 'votes', 'volunteering', 'background', 'clubRequest'];
/** "Klub": the team's week first, then the office's, the coach's own, the account's and the concern; the paperwork under Više. */
export const KLUB_FIRST: readonly string[] = [
    'kEvents', 'kAttendance', 'kLessons', 'kCourts', 'kLadders', 'kTournaments', 'kMatches', 'kRoster', 'kAnnounce', 'kPolls', 'kSignups', 'kMembers', 'kCoachProfile', 'alerts', 'help', 'settings', 'kConcern',
];
export const KLUB_MORE: readonly string[] = ['kDebtors', 'kCash', 'kMedical', 'kDuties', 'kDecisions', 'kSafeguarding'];

export interface MenuView {
    /** The account tile's row (Profil), or null when the mode's list has none. */
    account: MenuItemDef | null;
    /** The first-level rows, top to bottom. */
    rows: MenuItemDef[];
    /** Under Više. */
    more: MenuItemDef[];
}

/**
 * Each of the mode's rows in exactly one place: the account tile, the first level or Više. `shown` (task 69): a row that names a
 * club feature only while it is on (utils/featureGate.ts `menuItemShown`); without it no feature's row shows.
 */
export function menuView(mode: AppMode, roles: readonly ClubRole[], shown: (m: MenuItemDef) => boolean = noFeatureRows): MenuView {
    const items = menuItems(mode, roles, shown);
    const first = mode === 'klub' ? KLUB_FIRST : MOJE_FIRST;
    const more = mode === 'klub' ? KLUB_MORE : MOJE_MORE;
    const pick = (keys: readonly string[]) => keys.flatMap((k) => items.filter((m) => m.key === k));
    const placed = new Set([ACCOUNT_TILE_KEY, ...first, ...more]);
    return {
        account: items.find((m) => m.key === ACCOUNT_TILE_KEY) ?? null,
        // A row no list names yet (a later task's) is never dropped: it goes to the first level, at the end.
        rows: [...pick(first), ...items.filter((m) => !placed.has(m.key))],
        more: pick(more),
    };
}

/** A row's value in words, where today's tile had a badge: Obavijesti "Nepročitano: 3", Moja djeca "Poziva: 1". */
export function menuRowValue(item: MenuItemDef, counts: { unread: number; invites: number }): { key: string; vars: Record<string, string | number> } | null {
    if (item.key === 'alerts' && counts.unread > 0) return { key: 'app:menu.unread', vars: { n: counts.unread > 99 ? '99+' : counts.unread } };
    if (item.key === 'children' && counts.invites > 0) return { key: 'app:menu.invitesWaiting', vars: { n: counts.invites } };
    return null;
}

export interface ModeTileInput {
    mode: AppMode;
    /** How many clubs "Klub" may open (`klubClubs`). */
    klubClubs: number;
    /** The club "Klub: …" names in "Moje": the server's active one, else the only one; null = "Klub: odaberite klub". */
    named: string | null;
    /** "Klub" mode's club (the server's active one); null = "Klub nije odabran". */
    activeClub: string | null;
    /** The board in the active club (`isBoardOf`). */
    board: boolean;
    offline: boolean;
}

/**
 * The mode tile and the rows under it (A.2 items 25, 26): "Moje" with a club role, "Klub: NK Primjer" (off offline, with
 * its line); "Klub", "Natrag u Moje" (works offline), Promijeni klub with several clubs (off offline, as today), Otvori
 * konzolu for the board.
 */
export type ModeTileView =
    | null
    | { kind: 'enter'; named: string | null; disabled: boolean }
    | { kind: 'leave'; club: string | null; change: { disabled: boolean } | null; console: boolean };

export function modeTileView(x: ModeTileInput): ModeTileView {
    if (x.mode === 'klub') {
        return {
            kind: 'leave',
            club: x.activeClub,
            change: x.klubClubs > 1 ? { disabled: x.offline } : null,
            console: x.board,
        };
    }
    if (x.klubClubs === 0) return null;
    return { kind: 'enter', named: x.named, disabled: x.offline };
}
