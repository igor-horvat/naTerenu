import type { ClubRole } from '@library/services/clubsService';

/**
 * The console's menu, ONE list (PLAN §2.5): the sidebar, the header search's "go to" commands and the router's
 * placeholders all read it. Which entries a person sees depends on their roles, never on a setting:
 *
 *   club      a BOARD role in the club picked in the header (ClubProvider). `roles` narrows an entry to the roles of
 *             PLAN §2.1 / §2.2: the president sees every one; the treasurer the money; the secretary the members, the
 *             structure and the paperwork. Uloge: the president and the secretary (who invites coaches). Postavke kluba:
 *             the president.
 *   ourAdmin  Users.Role 0 (our admin): Klubovi, Zahtjevi klubova, RNO registar, Ugovori i paketi
 *   platform  Users.Role <= 1: the platform screens ported from weAndMe
 *
 * A coach or a team manager has no entry at all: the console is for the board (screens/club/AppOnlyScreen).
 *
 * The API decides again on every call (a role per (user, club), checked in the procs): hiding an entry is a
 * convenience, not the security boundary.
 *
 * `task` marks an item a later build task fills (PLAN §11): its route shows a placeholder naming the task. Since task 25 no Phase 1
 * entry carries one (the mechanism stays for the later phases).
 * Labels are `srv:menu.<key>`, search words `srv:menu.keywords.<key>`, the placeholder's text `srv:placeholder.what.<key>`.
 */
export type MenuAudience = 'club' | 'ourAdmin' | 'platform';
export type BoardRole = Extract<ClubRole, 'president' | 'treasurer' | 'secretary'>;

export interface MenuEntry {
    key: string;
    path: string;
    icon: string;
    audience: MenuAudience;
    /** audience 'club' only: the board roles that see it. The president is always one of them. */
    roles?: readonly BoardRole[];
    /** A later task builds it: the placeholder names these task numbers. */
    task?: string;
    /**
     * A sub-page of another entry (its key): the guard reads THIS entry's roles (so a role the parent does not have still gets
     * in), and the sidebar lists it only for whom cannot see the parent -- the others reach it through the parent's
     * sub-navigation. Task 25: Obveze, inside Uprava for the president and the secretary, its own item for the treasurer.
     */
    sub?: string;
}

const ALL: readonly BoardRole[] = ['president', 'treasurer', 'secretary'];
const MONEY: readonly BoardRole[] = ['president', 'treasurer'];
const PAPERS: readonly BoardRole[] = ['president', 'secretary'];
const PRESIDENT: readonly BoardRole[] = ['president'];

export const MENU: readonly MenuEntry[] = [
    // ---- the club (the board)
    // Task 25: Pregled -- today, what is waiting, the obligations, the last charge run and statement (each part by role)
    { key: 'overview', path: '/club/overview', icon: '⌂', audience: 'club', roles: ALL },
    { key: 'onboarding', path: '/club/onboarding', icon: '🚀', audience: 'club', roles: ALL },
    { key: 'members', path: '/club/members', icon: '👥', audience: 'club', roles: PAPERS },
    { key: 'groups', path: '/club/groups', icon: '▦', audience: 'club', roles: PAPERS },
    { key: 'signups', path: '/club/signups', icon: '✍', audience: 'club', roles: PAPERS },
    { key: 'fees', path: '/club/fees', icon: '💶', audience: 'club', roles: MONEY },
    { key: 'statements', path: '/club/statements', icon: '🏦', audience: 'club', roles: MONEY },
    { key: 'debtors', path: '/club/debtors', icon: '⏰', audience: 'club', roles: MONEY },
    // Task 16: the club's month (read only; events are made in the app's "Klub" mode)
    { key: 'calendar', path: '/club/calendar', icon: '📅', audience: 'club', roles: ALL },
    // Task 17: the numbers, the sheets with their corrections, the Excel (sheets are taken in the app's "Klub" mode)
    { key: 'attendance', path: '/club/attendance', icon: '✅', audience: 'club', roles: PAPERS },
    { key: 'treasury', path: '/club/treasury', icon: '📒', audience: 'club', roles: MONEY },
    // Task 20: Uprava -- the medical certificates (the president and the secretary) and the sensitive-data log (the president);
    // the coach register / criminal-record certificates (21) and the obligations (25) are named in its sub-navigation
    // Task 25: Obveze -- in Uprava's sub-navigation (the president, the secretary), its own item for the treasurer (the money's kinds).
    // BEFORE 'board': the guard takes the first entry whose path matches.
    { key: 'obligations', path: '/club/board/obligations', icon: '📌', audience: 'club', roles: ALL, sub: 'board' },
    { key: 'board', path: '/club/board', icon: '🗂', audience: 'club', roles: PAPERS },
    // Task 19: the club's announcements (the list, the audience picker, "seen by"; a coach writes to own groups in the app)
    { key: 'announcements_club', path: '/club/announcements', icon: '📣', audience: 'club', roles: PAPERS },
    // Task 24: Glas kluba, first step -- polls (always advisory) and the register of decisions (never edited)
    { key: 'polls', path: '/club/polls', icon: '🗳', audience: 'club', roles: PAPERS },
    { key: 'roles', path: '/club/roles', icon: '🎽', audience: 'club', roles: PAPERS },
    // Task 26: Postavke kluba › Izvoz i zatvaranje (the club's export and closing): the president, through the settings' sub-navigation
    { key: 'clubExport', path: '/club/settings/export', icon: '📦', audience: 'club', roles: PRESIDENT, sub: 'settings' },
    { key: 'settings', path: '/club/settings', icon: '⚙', audience: 'club', roles: PRESIDENT },
    // ---- our admin (Users.Role 0)
    { key: 'clubs', path: '/admin/clubs', icon: '🏟', audience: 'ourAdmin' },
    { key: 'clubRequests', path: '/admin/club-requests', icon: '📥', audience: 'ourAdmin' },
    { key: 'rno', path: '/admin/rno', icon: '🏛', audience: 'ourAdmin' },
    { key: 'contracts', path: '/admin/contracts', icon: '📑', audience: 'ourAdmin' },
    // ---- the platform (ported from weAndMe; Users.Role <= 1)
    { key: 'home', path: '/home', icon: '◈', audience: 'platform' },
    { key: 'users', path: '/users', icon: '☰', audience: 'platform' },
    { key: 'notifications', path: '/notifications', icon: '◎', audience: 'platform' },
    { key: 'mailLog', path: '/mail-log', icon: '✉', audience: 'platform' },
    { key: 'deletionRequests', path: '/deletion-requests', icon: '⌫', audience: 'platform' },
    { key: 'announcements', path: '/announcements', icon: '📢', audience: 'platform' },
    { key: 'audit', path: '/audit', icon: '✎', audience: 'platform' },
    { key: 'system', path: '/system', icon: '⚙', audience: 'platform' },
    { key: 'config', path: '/config', icon: '⇪', audience: 'platform' },
    { key: 'reference', path: '/reference', icon: '◇', audience: 'platform' },
    { key: 'i18n', path: '/i18n', icon: '⌘', audience: 'platform' },
    { key: 's3Sweep', path: '/s3-sweep', icon: '🗑', audience: 'platform' },
    { key: 'database', path: '/database', icon: '▤', audience: 'platform' },
    { key: 'logs', path: '/logs', icon: '≡', audience: 'platform' },
];

/** What the signed-in person may see (from AuthProvider + ClubProvider). */
export interface MenuAccess {
    /** A board role in the club picked in the header. */
    club: boolean;
    president: boolean;
    treasurer: boolean;
    secretary: boolean;
    /** Users.Role 0. */
    ourAdmin: boolean;
    /** Users.Role <= 1. */
    platform: boolean;
}

export const canSee = (entry: Pick<MenuEntry, 'audience' | 'roles'>, access: MenuAccess): boolean => {
    switch (entry.audience) {
        case 'club': return access.club && (entry.roles ?? ALL).some((r) => access[r]);
        case 'ourAdmin': return access.ourAdmin;
        case 'platform': return access.platform;
        default: return false;
    }
};

export const visibleMenu = (access: MenuAccess): MenuEntry[] => MENU.filter((e) => {
    if (!canSee(e, access)) return false;
    // a sub-page is listed only for whom its parent is not (they reach it through the parent's sub-navigation)
    const parent = e.sub ? MENU.find((x) => x.key === e.sub) : undefined;
    return !parent || !canSee(parent, access);
});

/** Where a signed-in person lands: their club's first screen, else our admin's clubs, else the platform home. */
export const landingPath = (access: MenuAccess): string => {
    if (access.club) return '/club/overview';
    if (access.ourAdmin) return '/admin/clubs';
    if (access.platform) return '/home';
    return '/login';
};
