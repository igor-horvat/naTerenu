import type { ClubRole } from '@library/services/clubsService';
import type { NavScreen } from '../stores/useAppNavigationStore';
import type { AppMode } from '../stores/useAppModeStore';
import type { KlubTabName, MojeTabName, TabName } from './types';

/**
 * Every place the footers and the ☰ Menu lead to, in one list each (PLAN §2.2, §2.3).
 *
 * The footer (components/AppFooterNav), App.tsx's swipe back and the Menu (screens/YouScreen)
 * all read these, so a new tab or Menu row is one line here. Every row opens its own built
 * `screen` (task 66 took out the placeholders: `tasks`, `TAB_PLACEHOLDERS` and the `soon`
 * screens, unreachable since task 25 built the last one).
 */

export interface FooterTabDef<K extends TabName = TabName> {
    key: K;
    icon: string;
    labelKey: string;
}

/** "Moje" mode (everyone): Početna · Raspored · Poruke · ☰ Izbornik. */
export const MOJE_TABS: FooterTabDef<MojeTabName>[] = [
    { key: 'home',     icon: '🏠', labelKey: 'app:nav.tabHome' },
    { key: 'schedule', icon: '📅', labelKey: 'app:nav.tabSchedule' },
    { key: 'messages', icon: '💬', labelKey: 'app:nav.tabMessages' },
    { key: 'you',      icon: '☰',  labelKey: 'app:nav.tabMenu' },
];

/** "Klub" mode (only with a club role): Danas · Grupe · Poruke · ☰. */
export const KLUB_TABS: FooterTabDef<KlubTabName>[] = [
    { key: 'today',        icon: '📋', labelKey: 'app:nav.tabToday' },
    { key: 'groups',       icon: '👥', labelKey: 'app:nav.tabGroups' },
    { key: 'clubMessages', icon: '💬', labelKey: 'app:nav.tabMessages' },
    { key: 'you',          icon: '☰',  labelKey: 'app:nav.tabMenu' },
];

export const tabsFor = (mode: AppMode): FooterTabDef[] => (mode === 'klub' ? KLUB_TABS : MOJE_TABS);

/** The first tab of each mode: where a mode switch lands, and where the swipe back ends. */
export const firstTab = (mode: AppMode): TabName => (mode === 'klub' ? 'today' : 'home');

/**
 * The tab one stop to the left of `tab` along this footer (none for the first). A
 * left-edge swipe (and Android back) on a tab with nothing pushed over it walks one stop
 * left, down to the first tab, where Android back leaves the app (App.tsx).
 */
export const tabPrev = (tabs: readonly FooterTabDef[], tab: TabName): TabName | undefined => {
    const i = tabs.findIndex((t) => t.key === tab);
    return i > 0 ? tabs[i - 1].key : undefined;
};

export interface MenuItemDef {
    key: string;
    icon: string;
    labelKey: string;
    /** One line under the name. */
    descKey: string;
    /** The screen the row opens. */
    screen: NavScreen;
    /** "Klub" mode: the roles that see the row (PLAN §2.2); none = every club role. */
    roles?: readonly ClubRole[];
    /** The row's address in the web app (navigation/webRoutes.ts reads it; PLAN §2.4). */
    path: string;
}

/** The screen a ☰ row opens (YouScreen's push, webRoutes' address). */
export const menuScreen = (item: MenuItemDef): NavScreen => item.screen;

/** ☰ in "Moje" mode, top to bottom (PLAN §2.3). */
export const MOJE_MENU: MenuItemDef[] = [
    { key: 'children', path: '/djeca', icon: '🧒', labelKey: 'app:menu.children', descKey: 'app:menu.desc.children', screen: { screen: 'children' } },
    { key: 'clubs', path: '/klubovi', icon: '🏟️', labelKey: 'app:menu.clubs',    descKey: 'app:menu.desc.clubs',    screen: { screen: 'clubs' } },
    { key: 'clubRequest', path: '/prijava-kluba', icon: '📝', labelKey: 'app:menu.clubRequest', descKey: 'app:menu.desc.clubRequest', screen: { screen: 'clubRequest' } },
    { key: 'fees', path: '/clanarine', icon: '💶', labelKey: 'app:menu.fees',     descKey: 'app:menu.desc.fees',     screen: { screen: 'fees' } },
    { key: 'consents', path: '/privole', icon: '✍️', labelKey: 'app:menu.consents', descKey: 'app:menu.desc.consents', screen: { screen: 'consents' } },
    { key: 'profile', path: '/profil', icon: '👤', labelKey: 'app:menu.profile',  descKey: 'app:menu.desc.profile',  screen: { screen: 'profile' } },
    { key: 'settings', path: '/postavke', icon: '⚙️', labelKey: 'app:menu.settings', descKey: 'app:menu.desc.settings', screen: { screen: 'settings' } },
    { key: 'help', path: '/pomoc', icon: '❓', labelKey: 'app:menu.help',     descKey: 'app:menu.desc.help',     screen: { screen: 'help' } },
    { key: 'alerts', path: '/obavijesti', icon: '🔔', labelKey: 'app:menu.alerts',   descKey: 'app:menu.desc.alerts',   screen: { screen: 'alerts' } },
    // task 18, PLAN §4.9 rule 10: a concern to the club's safeguarding contact
    { key: 'concern', path: '/zabrinutost', icon: '🛟', labelKey: 'app:menu.concern', descKey: 'app:menu.desc.concern', screen: { screen: 'concern' } },
    // task 24, PLAN §4.15 "Members read the published decisions": the clubs' registers of decisions as far as I may read them
    { key: 'decisions', path: '/odluke', icon: '📜', labelKey: 'app:menu.decisions', descKey: 'app:menu.desc.decisions', screen: { screen: 'decisions' } },
    // task 21, PLAN §4.13 step 4: my own criminal-record certificate (a coach, a volunteer) and who looked at it
    { key: 'background', path: '/posebno-uvjerenje', icon: '📄', labelKey: 'app:menu.background', descKey: 'app:menu.desc.background', screen: { screen: 'backgroundMine' } },
];

const BOARD: readonly ClubRole[] = ['president', 'treasurer', 'secretary'];
const OFFICE: readonly ClubRole[] = ['president', 'secretary'];
const MONEY: readonly ClubRole[] = ['president', 'treasurer'];
const TEAM: readonly ClubRole[] = ['president', 'coach', 'team_manager'];

/**
 * ☰ in "Klub" mode: what the role allows in the app (PLAN §2.2); every row is built since task 25 built Obveze
 * (Popis grupe and Članovi, task 08; Upisi, task 11; task 12 opened Članovi to the
 * treasurer, whose member page carries the member card; Dužnici, task 15; Termini, task 16; Evidencija, task 17 -- the board
 * and the coaches: PLAN §4.8 "secretary and president for all"). The API decides again on
 * every call: hiding a row is a convenience.
 */
export const KLUB_MENU: MenuItemDef[] = [
    { key: 'kEvents', path: '/klub/dogadaji', icon: '📅', labelKey: 'app:klubMenu.events',     descKey: 'app:klubMenu.desc.events',     screen: { screen: 'klubEvents' }, roles: ['president', 'secretary', 'coach', 'team_manager'] },
    { key: 'kAttendance', path: '/klub/evidencija', icon: '✅', labelKey: 'app:klubMenu.attendance', descKey: 'app:klubMenu.desc.attendance', screen: { screen: 'klubAttendance' }, roles: ['president', 'secretary', 'coach', 'team_manager'] },
    { key: 'kRoster', path: '/klub/popis', icon: '👥', labelKey: 'app:klubMenu.roster',     descKey: 'app:klubMenu.desc.roster',     screen: { screen: 'klubGroups' }, roles: TEAM },
    { key: 'kMembers', path: '/klub/clanovi', icon: '🔎', labelKey: 'app:klubMenu.members',    descKey: 'app:klubMenu.desc.members',    screen: { screen: 'klubMembers' }, roles: BOARD },
    { key: 'kSignups', path: '/klub/upisi', icon: '📝', labelKey: 'app:klubMenu.signups',    descKey: 'app:klubMenu.desc.signups',    screen: { screen: 'klubSignups' }, roles: OFFICE },
    // task 19: the club's announcements for those who write them (the board every one, a coach their own); the API decides again
    { key: 'kAnnounce', path: '/klub/obavijesti', icon: '📣', labelKey: 'app:klubMenu.announce',   descKey: 'app:klubMenu.desc.announce',   screen: { screen: 'klubAnnouncements' }, roles: ['president', 'secretary', 'coach', 'team_manager'] },
    // task 20: the medical certificates -- the board every member, a coach their groups (the API decides again: 117871 to the rest)
    { key: 'kMedical', path: '/klub/lijecnicki', icon: '🩺', labelKey: 'app:klubMenu.medical',    descKey: 'app:klubMenu.desc.medical',    screen: { screen: 'klubMedical' }, roles: ['president', 'secretary', 'coach'] },
    // task 21: the coach's own profile in the coach register (the API answers 117904 to a role that is not a coach's)
    { key: 'kCoachProfile', path: '/klub/profil-trenera', icon: '🎽', labelKey: 'app:klubMenu.coachProfile', descKey: 'app:klubMenu.desc.coachProfile', screen: { screen: 'klubCoachProfile' }, roles: ['coach', 'team_manager'] },
    { key: 'kDebtors', path: '/klub/duznici', icon: '💶', labelKey: 'app:klubMenu.debtors',    descKey: 'app:klubMenu.desc.debtors',    screen: { screen: 'klubDebtors' }, roles: MONEY },
    // task 22: the cash box's balance and a quick cash entry with the bill's photo (the treasurer, the president; the API decides again)
    { key: 'kCash', path: '/klub/blagajna', icon: '🧾', labelKey: 'app:klubMenu.cash',       descKey: 'app:klubMenu.desc.cash',       screen: { screen: 'klubTreasury' }, roles: MONEY },
    // task 24: Glas kluba -- the club's polls for those who ask them (the board every one, a coach their own); the register of
    // decisions as far as my role reads it (the board all, staff the published ones; entering is the console's)
    { key: 'kPolls', path: '/klub/ankete', icon: '🗳️', labelKey: 'app:klubMenu.polls',      descKey: 'app:klubMenu.desc.polls',      screen: { screen: 'klubPolls' }, roles: ['president', 'secretary', 'coach', 'team_manager'] },
    // task 57: the ACTIVE club's decisions (AppContent hands the screen its id; it passed none and listed every club's)
    { key: 'kDecisions', path: '/klub/odluke', icon: '📜', labelKey: 'app:klubMenu.decisions',  descKey: 'app:klubMenu.desc.decisions',  screen: { screen: 'decisions', activeClub: true } },
    // task 25: the club's obligations -- the board (each kind to its roles; criminal-record lines the president's only: the API decides)
    { key: 'kDuties', path: '/klub/obveze', icon: '📌', labelKey: 'app:klubMenu.duties',     descKey: 'app:klubMenu.desc.duties',     screen: { screen: 'klubObligations' }, roles: BOARD },
    // task 18: the safeguarding contact (any club role may be named) and the president -- the API answers 117839 to anybody else
    { key: 'kSafeguarding', path: '/klub/zastita', icon: '🛡️', labelKey: 'app:klubMenu.safeguarding', descKey: 'app:klubMenu.desc.safeguarding', screen: { screen: 'klubSafeguarding' } },
    { key: 'kConcern', path: '/klub/zabrinutost', icon: '🛟', labelKey: 'app:menu.concern', descKey: 'app:menu.desc.concern', screen: { screen: 'concern' } },
];

/** The rows of `menu` these roles see. */
export const menuFor = (menu: readonly MenuItemDef[], roles: readonly ClubRole[]): MenuItemDef[] =>
    menu.filter((m) => !m.roles || m.roles.some((r) => roles.includes(r)));
