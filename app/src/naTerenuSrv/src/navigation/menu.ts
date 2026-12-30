import type { ClubFeatureKey, ClubRole } from '@library/services/clubsService';
import { IS_KLUB } from '@/environment/console';

/**
 * The console's menu (PLAN §2.5): the sidebar, the header search's "go to" commands and the router's placeholders all read
 * it. TWO TABLES SINCE TASK 75, one per build (environment/console.ts), and `MENU` is this build's -- the other table is not
 * in the bundle:
 *
 *   KLUB_MENU   klub.naterenu.app: audience `club`, a BOARD role in the club picked in the header (ClubProvider). `roles`
 *               narrows an entry to the roles of PLAN §2.1 / §2.2: the president sees every one; the treasurer the money; the
 *               secretary the members, the structure and the paperwork. Uloge: the president and the secretary (who invites
 *               coaches). Postavke kluba: the president. Labels `srv:menu.<key>`, search words `srv:menu.keywords.<key>`.
 *   STAFF_MENU  admin.naterenu.app (ours): `ourAdmin` = Users.Role 0 (Klubovi, Zahtjevi klubova, RNO registar, Ugovori i
 *               paketi, Sportovi, Pretplate) and `platform` = Users.Role <= 1 (the platform screens ported from weAndMe). Labels
 *               `srv:staffMenu.<key>`, search words `srv:staffMenu.keywords.<key>` (only in our build's texts: i18n.ts).
 *
 * A coach or a team manager has no entry at all: the console is for the board (screens/club/AppOnlyScreen). Our admin on a
 * club's board uses klub for that club, and admin without the club menu.
 *
 * The API decides again on every call (a role per (user, club), checked in the procs): hiding an entry is a
 * convenience, not the security boundary.
 *
 * `feature` (task 69, PLAN §4.17) ties a club entry to what the club's sports switch on (`clubFeatures()`): the entry is shown, and its
 * route let in, only while that feature is ON for the club picked in the header (offered by an active section's sport, built, not
 * switched off in Postavke kluba › Moduli). Task 70 added the first two: Tereni (`courts`) and Rezervacije (`booking`); task 71 the
 * prices inside Tereni (`courtPrices`), task 72 Privatni sati (`lessons`), task 73 Rang-liste (`ladder`), task 74 Turniri (`tournaments`), task 79
 * Utakmice (`matches`, a team sport's).
 *
 * `task` marks an item a later build task fills (PLAN §11): its route shows a placeholder naming the task. Since task 25 no Phase 1
 * entry carries one (the mechanism stays for the later phases). The placeholder's text is `srv:placeholder.what.<key>`.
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
    /** audience 'club' only (task 69): shown only while this feature is on for the picked club (MenuAccess.features). */
    feature?: ClubFeatureKey;
}

const ALL: readonly BoardRole[] = ['president', 'treasurer', 'secretary'];
const MONEY: readonly BoardRole[] = ['president', 'treasurer'];
const PAPERS: readonly BoardRole[] = ['president', 'secretary'];
const PRESIDENT: readonly BoardRole[] = ['president'];

/** The clubs' console (klub.naterenu.app): a club's board. */
const KLUB_MENU: readonly MenuEntry[] = [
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
    // Task 70: Tereni -- the courts, their hours in periods, the booking rules, the blocks (the president and the secretary change
    // them, the treasurer reads them and adds blocks: ClubCourtsGet's my.CanEdit / CanBlock); Rezervacije -- the day and week grid,
    // the list, the CSV, a cancel with a reason. Only for a club whose sports switch them on (feature: the procs' ClubFeatureCheck).
    { key: 'courts', path: '/club/courts', icon: '🎾', audience: 'club', roles: ALL, feature: 'courts' },
    { key: 'bookings', path: '/club/bookings', icon: '🗓', audience: 'club', roles: ALL, feature: 'booking' },
    // Task 72: Privatni sati -- which coaches give lessons (the president and the secretary), the types and their packs, the billing
    // (the president and the treasurer), the lessons, the coach hours with the CSV, the packs bought (ClubLessonsGet's my.*).
    { key: 'lessons', path: '/club/lessons', icon: '🧑‍🏫', audience: 'club', roles: ALL, feature: 'lessons' },
    // Task 73: Rang-liste -- the club's ladders and their rules (the president and the secretary), the disputes to decide, a ladder's
    // order with the hand move and its moves (ClubLaddersGet's my.CanEdit; the coach reads).
    { key: 'ladders', path: '/club/ladders', icon: '🪜', audience: 'club', roles: ALL, feature: 'ladder' },
    // Task 74: Turniri -- the club's tournaments, their events, the entries (a guest by name), the seeds, the draw, the order of play on
    // the courts, the results and the two PDFs (the president and the secretary run them: ClubTournamentsGet's my.CanEdit; the rest read).
    { key: 'tournaments', path: '/club/tournaments', icon: '🏆', audience: 'club', roles: ALL, feature: 'tournaments' },
    // Task 79: Utakmice -- a team sport club's matches: the list with the results (one typed by hand), the season's fixtures from a CSV,
    // a team's season with its CSV, the age limit for goals per child (the president and the secretary). The squad, the lineup and the
    // live record are the coach's, in the app.
    { key: 'matches', path: '/club/matches', icon: '⚽', audience: 'club', roles: PAPERS, feature: 'matches' },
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
    // Task 80: Glasanja -- the statute's rules (typed by the president, confirmed by another board member: the treasurer too), the
    // votes with their frozen rolls. Every board role (the API: VoteBoardAccess; only the president and the secretary call one).
    { key: 'votes', path: '/club/votes', icon: '🏛', audience: 'club', roles: ALL },
    // Task 83: Volonteri -- the volunteering actions, the volunteers, their sign-ups, contracts, hours, costs paid back and
    // confirmations, the yearly report (PLAN §4.28). Every board role: the president and the secretary run it, the treasurer reads and
    // records the costs (the API: VolunteerBoardAccess's Board / Money).
    { key: 'volunteers', path: '/club/volunteers', icon: '🤝', audience: 'club', roles: ALL },
    { key: 'roles', path: '/club/roles', icon: '🎽', audience: 'club', roles: PAPERS },
    // Task 26: Postavke kluba › Izvoz i zatvaranje (the club's export and closing): the president, through the settings' sub-navigation
    { key: 'clubExport', path: '/club/settings/export', icon: '📦', audience: 'club', roles: PRESIDENT, sub: 'settings' },
    { key: 'settings', path: '/club/settings', icon: '⚙', audience: 'club', roles: PRESIDENT },
    // Task 84: Paket kluba -- what the club has, until when, what the next period costs, the slip (the president and the treasurer; the
    // API's 117002 for anybody else). In the console only: the phone app never shows it.
    { key: 'plan', path: '/club/plan', icon: '🎫', audience: 'club', roles: MONEY },
];

/** Our console (admin.naterenu.app): our admin, then the platform. */
const STAFF_MENU: readonly MenuEntry[] = [
    // ---- our admin (Users.Role 0)
    { key: 'clubs', path: '/admin/clubs', icon: '🏟', audience: 'ourAdmin' },
    { key: 'clubRequests', path: '/admin/club-requests', icon: '📥', audience: 'ourAdmin' },
    { key: 'rno', path: '/admin/rno', icon: '🏛', audience: 'ourAdmin' },
    { key: 'contracts', path: '/admin/contracts', icon: '📑', audience: 'ourAdmin' },
    // Task 69: the sports list -- names, kinds (what a club with the sport is offered), the default medical interval
    { key: 'sports', path: '/admin/sports', icon: '🎾', audience: 'ourAdmin' },
    // Task 84: Pretplate -- who is free, paid, due soon, late; payments by hand, what to invoice, prices, the end of the free beta
    { key: 'subscriptions', path: '/admin/subscriptions', icon: '🎫', audience: 'ourAdmin' },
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

/**
 * Task 84: which plan feature a page of klub belongs to (the API's PlanFeatures), the longest path first. While the club's plan does not
 * cover it the shell says so above the page (components/AppShell/PlanBar.tsx): everything is seen and exported, the API refuses new entries
 * (117401, 117403). Pages of the free core are not here.
 */
const PLAN_PAGES: ReadonlyArray<readonly [path: string, feature: string]> = [
    ['/club/board/coaches', 'coaches'], ['/club/board/background', 'background'], ['/club/board', 'medical'],
    ['/club/polls/decisions', 'decisions'], ['/club/treasury', 'treasury'], ['/club/votes', 'votes'], ['/club/volunteers', 'volunteers'],
    ['/club/courts', 'courts'], ['/club/bookings', 'booking'], ['/club/lessons', 'lessons'], ['/club/ladders', 'ladder'], ['/club/tournaments', 'tournaments'],
];
/** Under Uprava but in the free core: Obveze, and the log of who looked (it is only read). */
const FREE_PAGES: readonly string[] = ['/club/board/obligations', '/club/board/sensitive-log'];
export const planFeatureOf = (path: string): string | null => {
    const under = (p: string): boolean => path === p || path.startsWith(`${p}/`);
    return FREE_PAGES.some(under) ? null : PLAN_PAGES.find(([p]) => under(p))?.[1] ?? null;
};

/** THIS build's menu (task 75): the other table is folded away with `IS_KLUB`. */
export const MENU: readonly MenuEntry[] = IS_KLUB ? KLUB_MENU : STAFF_MENU;

/** An entry's label: the clubs' entries under `srv:menu`, ours under `srv:staffMenu` (only our build carries those texts). */
export const menuLabelKey = (entry: Pick<MenuEntry, 'audience' | 'key'>): string =>
    entry.audience === 'club' ? `menu.${entry.key}` : `staffMenu.${entry.key}`;

/** An entry's search words (`srv:menu.keywords.<key>` / `srv:staffMenu.keywords.<key>`). */
export const menuKeywordsKey = (entry: Pick<MenuEntry, 'audience' | 'key'>): string =>
    entry.audience === 'club' ? `menu.keywords.${entry.key}` : `staffMenu.keywords.${entry.key}`;

/** A sidebar section's heading (the club's own section shows the club's name instead). */
export const MENU_SECTION_KEY: Record<MenuAudience, string> = {
    club: 'menu.section.club',
    ourAdmin: 'staffMenu.section.ourAdmin',
    platform: 'staffMenu.section.platform',
};

/** What the signed-in person may see (from AuthProvider + ClubProvider): the other build's part is always false (task 75). */
export interface MenuAccess {
    /** A board role in the club picked in the header (klub only). */
    club: boolean;
    president: boolean;
    treasurer: boolean;
    secretary: boolean;
    /** Users.Role 0 (admin only). */
    ourAdmin: boolean;
    /** Users.Role <= 1 (admin only). */
    platform: boolean;
    /** Task 69: the features ON for the picked club (GET /clubs' `features`, IsOn 1). */
    features: readonly string[];
}

export const canSee = (entry: Pick<MenuEntry, 'audience' | 'roles' | 'feature'>, access: MenuAccess): boolean => {
    switch (entry.audience) {
        case 'club': return access.club && (entry.roles ?? ALL).some((r) => access[r])
            && (entry.feature === undefined || access.features.includes(entry.feature));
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

/**
 * Where a signed-in person lands, by the build (task 75): on klub their club's first screen; on admin our admin's clubs, else
 * the platform home. Anybody else goes back to the sign-in (RequireConsole says why: the coach's /app-only is klub's).
 */
export const landingPath = (access: MenuAccess): string => {
    if (IS_KLUB) return access.club ? '/club/overview' : '/login';
    if (access.ourAdmin) return '/admin/clubs';
    if (access.platform) return '/home';
    return '/login';
};
