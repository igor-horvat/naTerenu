/**
 * What Postavke shows and in which order (task 39; weAndMe's utils/settingsView.ts, its task 38, after tempoLab's task 66):
 *
 *   the account card (the name, the e-mail; the active club and my roles there; the clubs I am a member of; my children)
 *   Profil · How to · Jezik · Prikaz · Obavijesti · Obavijesti klubova · Dopuštenja · Izvanmrežni način ·
 *   Privatnost (Vaši podaci, Privole, Pošalji mi moje podatke) · Račun (Obriši podatke aplikacije, Obriši račun) · Odjava
 *   O aplikaciji (O aplikaciji Na Terenu → its own page, Novosti)
 *
 * and the About page: the version (→ Novosti) with the over-the-air updates under it (task 37's block, moved), the privacy
 * policy, the terms and the DPA, the contact. Every setting the screen had before is in exactly one place
 * (utils/__tests__/settingsView.test.ts checks the list, for a guardian, a player, a coach and a board member); the screens
 * draw the rows in this order and only the rows `settingsSections` keeps, so the order and the rules live here.
 *
 * **Task 65 rebuilt the screens for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Postavke, O aplikaciji, Obriši račun", Appendix A.32
 * items 296–309 and A.33 items 310–313): the account card a tile, every row a `Row` in the same sections and order, the switches
 * as switch rows, and every question on the page (`Ask`) in a level over Postavke: what those levels are, what Back does, the
 * deletion's steps and its three states, the clear-data question with the unsent attendance (the sign-out question's count),
 * the offline row's line and Dopuštenja' words are worked out here too (`SettingsLevel` and below).
 *
 * Pure: no React, no React Native, no i18next (the library's services are imported for their types and their pure helpers
 * only). The screens are screens/SettingsScreen (with AccountCard.tsx) and screens/AboutScreen (with WhatsNewScreen.tsx).
 */
import type { ClubRole, ClubStatus, MyClub } from '@library/services/clubsService';
import type { MyMembership } from '@library/services/membersService';
import type { MyChild } from '@library/services/personsService';
import { releaseLabel, type Release } from '@library/utils/changelogView';
import { SIZE_STEPS, toSizeStep, type SizeStep } from '../stylesheets/sizes';
import { pendingCount, type OutboxSheets } from './attendanceOutbox';
import { activeClubOf, klubClubs, rolesOf } from './clubMode';

/** i18next's `t`, as far as this file uses it. */
type T = (key: string, vars?: Record<string, unknown>) => string;

/** Where the legal pages say to write: the site's CONTACT_EMAIL (naTerenuWeb/src/site.ts). About › Kontakt, Vaši podaci. */
export const CONTACT_EMAIL = 'info@naterenu.app';

// ── Postavke ────────────────────────────────────────────────────────────────

export type SettingsSection =
    | 'profile' | 'help' | 'language' | 'display' | 'alerts' | 'clubAlerts' | 'permissions' | 'offline' | 'privacy'
    | 'account' | 'logout' | 'about';

export type SettingsRow =
    | 'profile'
    | 'howTo'
    | 'language'
    | 'theme' | 'textSize'
    | 'pushNotifications' | 'alertSounds'
    | 'clubAnnouncements'
    | 'permissions'
    | 'offlineMode'
    | 'yourData' | 'consents' | 'exportData'
    | 'clearData' | 'deleteAccount'
    | 'logout'
    | 'about' | 'whatsNew';

export interface SettingsSectionView {
    section: SettingsSection;
    /**
     * The i18n key (namespace `app`) of the small title above the section's rows; null = none (Profil and How to right under
     * the account tile, Obavijesti klubova which draws its own, Odjava). Since task 65 every row is a `Row`, a card of its own.
     */
    title: string | null;
    rows: SettingsRow[];
}

/**
 * The sections under the account card, in order, with every row they can have (PLAN §2.3: "profile, language, theme, text
 * size, alerts, privacy, export my data, delete account, sessions, sign out"; the sessions are on the Profile). Profil has
 * no title (its row says it, right under the card), and How to sits right under it: somebody stuck opens Postavke looking
 * for it. About last. The section titles are the old ones, so the
 * help articles' paths ("Postavke › Izvanmrežni način", "Postavke › Privatnost", "Postavke › Račun › Obriši račun") still
 * lead there.
 */
export const SETTINGS_SECTIONS: readonly Readonly<SettingsSectionView>[] = [
    { section: 'profile', title: null, rows: ['profile'] },
    { section: 'help', title: null, rows: ['howTo'] },
    { section: 'language', title: 'settings.language', rows: ['language'] },
    { section: 'display', title: 'settings.sectionDisplay', rows: ['theme', 'textSize'] },
    { section: 'alerts', title: 'settings.notifications', rows: ['pushNotifications', 'alertSounds'] },
    { section: 'clubAlerts', title: null, rows: ['clubAnnouncements'] },
    { section: 'permissions', title: 'settings.permissionsSection', rows: ['permissions'] },
    { section: 'offline', title: 'settings.offlineSection', rows: ['offlineMode'] },
    { section: 'privacy', title: 'settings.sectionPrivacy', rows: ['yourData', 'consents', 'exportData'] },
    { section: 'account', title: 'settings.account', rows: ['clearData', 'deleteAccount'] },
    { section: 'logout', title: null, rows: ['logout'] },
    { section: 'about', title: 'settings.sectionAbout', rows: ['about', 'whatsNew'] },
];

/** What decides whether a row is shown. */
export interface SettingsContext {
    /** Offline mode is on: Delete account and the export file a server-side request, so they are hidden. */
    offline: boolean;
    /** This build does push (services/pushNotifications `pushAvailable`): the two switches; elsewhere they control nothing. */
    push: boolean;
}

/**
 * Obavijesti klubova (components/ClubAnnouncementPrefs) is always in the list: the component asks the API which clubs'
 * announcements reach me and draws nothing when none does, as it did before.
 */
const shown = (row: SettingsRow, c: SettingsContext): boolean => {
    switch (row) {
        case 'pushNotifications':
        case 'alertSounds':
            return c.push;
        case 'exportData':
        case 'deleteAccount':
            return !c.offline;
        default:
            return true;
    }
};

/** The sections as the screen draws them: the rows `c` hides left out, an emptied section dropped. */
export function settingsSections(c: SettingsContext): SettingsSectionView[] {
    return SETTINGS_SECTIONS
        .map((s) => ({ ...s, rows: s.rows.filter((r) => shown(r, c)) }))
        .filter((s) => s.rows.length > 0);
}

// ── Prikaz › Veličina (task 46, weAndMe's task 51; Veličina teksta until then) ──

/**
 * Each step's words: Manja · Srednja · Veća (EN Small · Medium · Large); the keys are Veličina teksta's, with new words
 * (docs/LAYOUT-ONE-HAND.md §7.2). Stored as `FontSizeID` 0 · 1 · 2 (stylesheets/sizes.ts).
 */
export const SIZE_WORD_KEYS: Record<SizeStep, string> = { 0: 'settings.textSmall', 1: 'settings.textNormal', 2: 'settings.textLarge' };

/** The Veličina row's value: the stored step's word (anything but 0, 1, 2 is Srednja). */
export const sizeValue = (t: T, fontSizeID: unknown): string => t(SIZE_WORD_KEYS[toSizeStep(fontSizeID)]);

/** Koliko veliko?'s three big buttons, in order, the stored one chosen. */
export const sizeChoices = (t: T, fontSizeID: unknown): { step: SizeStep; label: string; chosen: boolean }[] =>
    SIZE_STEPS.map((step) => ({ step, label: t(SIZE_WORD_KEYS[step]), chosen: step === toSizeStep(fontSizeID) }));

// ── Prikaz › Tema (task 46: a Segment of three, 44 pt) ──────────────────────────

/** `ThemeID` as the API stores it (providers/ThemeProvider.tsx THEME_SYSTEM · THEME_DARK · THEME_LIGHT). */
export type ThemeStep = 0 | 1 | 2;

/** Tema's three parts, in their order on the screen: Sustav · Svijetlo · Tamno (the API's 0 · 2 · 1). */
export const THEME_PARTS: readonly (readonly [ThemeStep, string])[] = [[0, 'settings.themeSystem'], [2, 'settings.themeLight'], [1, 'settings.themeDark']];

/** The Segment's options in words, as a tuple of three (components/Segment takes two or three). */
export const themeOptions = (t: T): readonly [readonly [ThemeStep, string], readonly [ThemeStep, string], readonly [ThemeStep, string]] => {
    const [a, b, c] = THEME_PARTS.map(([id, key]) => [id, t(key)] as const);
    return [a, b, c];
};

/** The stored theme as a part: anything but 0, 1, 2 is Sustav (the store's default). */
export const toThemeStep = (v: unknown): ThemeStep => (v === 1 || v === 2 ? v : 0);

// ── The About page ──────────────────────────────────────────────────────────

export type AboutSection = 'version' | 'legal' | 'contact';
export type AboutRow = 'version' | 'updates' | 'privacyPolicy' | 'terms' | 'dpa' | 'contact';

/**
 * Postavke › O aplikaciji Na Terenu, in order. `updates` is task 37's block that was under Postavke › Račun › Verzija
 * (nothing where over-the-air updates are off: screens/AboutScreen/UpdatesRow decides).
 */
export const ABOUT_SECTIONS: readonly Readonly<{ section: AboutSection; title: string | null; rows: AboutRow[] }>[] = [
    { section: 'version', title: null, rows: ['version', 'updates'] },
    { section: 'legal', title: 'settings.sectionLegal', rows: ['privacyPolicy', 'terms', 'dpa'] },
    { section: 'contact', title: 'settings.sectionContact', rows: ['contact'] },
];

/** The site's pages behind About's legal rows (naTerenuWeb/src/router.tsx). */
export const LEGAL_PATHS: Readonly<Record<'privacyPolicy' | 'terms' | 'dpa', string>> = {
    privacyPolicy: '/privacy',
    terms: '/terms',
    dpa: '/dpa',
};

/** "0.0.1", "0.0.1 · 1a2b3c4d" while an over-the-air update runs (utils/updateStatus versionSuffix), "—" before it is known. */
export const versionValue = (appVersion: string | null | undefined, suffix: string): string =>
    (appVersion ? `${appVersion}${suffix}` : '—');

/** Postavke' About row: the version on the right; "Ispravak je spreman." under the name while one waits for a restart. */
export function aboutRowView(t: T, appVersion: string | null | undefined, suffix: string, updateReady: boolean): { value: string; hint: string | null } {
    return { value: versionValue(appVersion, suffix), hint: updateReady ? t('settings.updates.bar') : null };
}

/** Postavke' Novosti row, under its name: the newest entry, "v0.0.1, ažuriranje 1 · 2026-11-20"; null with no entries. */
export function whatsNewHint(t: T, list: readonly Release<unknown>[]): string | null {
    const top = list[0];
    if (!top) return null;
    return [`v${releaseLabel(t, top)}`, top.date || null].filter(Boolean).join(' · ');
}

// ── The account card ────────────────────────────────────────────────────────

export interface AccountCardView {
    /** The name, or the e-mail when the account has no name. */
    title: string;
    /** The e-mail under the name; null when the title already is it. */
    subtitle: string | null;
    /** The avatar's letter when there is no photo. */
    initial: string;
    /**
     * The active club of "Klub" mode (the server's, UserSettings.ActiveClubID) with my roles there -- or, with none chosen,
     * my only club with a role. Null for somebody with no club role (a parent, a player).
     */
    club: { name: string; roles: ClubRole[]; status: ClubStatus } | null;
    /** The other clubs where I hold a role (Moji klubovi is the switcher). */
    otherClubs: number;
    /** The clubs where I am a member myself (my own member record, not left): a player. */
    memberOf: string[];
    /** The children I am a parent / guardian of (Level full), first names, as the API sorts them. */
    children: string[];
    /** The children I accompany (Level helper, pratnja). */
    helping: string[];
}

const unique = (list: string[]): string[] => [...new Set(list.filter((s) => s !== ''))];

/**
 * The card on top of Postavke: who is signed in, then the club side (the active club and my roles, the clubs I play for)
 * and the family side (my children). Each part is shown only when it has something: a parent sees the children, a
 * player their club, a coach or a board member the club with the roles. From the stores the app already keeps
 * (useClubsStore, useMembershipsStore, usePersonsStore): nothing is asked for to draw it.
 */
export function accountCardView(
    user: { name?: string | null; email?: string | null } | null | undefined,
    clubs: { clubs: MyClub[]; activeClubID: number | null },
    children: readonly Pick<MyChild, 'Name' | 'Level'>[],
    memberships: readonly Pick<MyMembership, 'ClubName' | 'Level' | 'HasLeft'>[],
): AccountCardView {
    const name = (user?.name ?? '').trim();
    const email = (user?.email ?? '').trim();
    const title = name || email;
    const withRole = klubClubs(clubs.clubs);
    const active = activeClubOf(clubs) ?? (withRole.length === 1 ? withRole[0] : null);
    return {
        title: title || '—',
        subtitle: name && email ? email : null,
        initial: title ? title.charAt(0).toLocaleUpperCase() : '?',
        club: active ? { name: active.ShortName, roles: rolesOf(active), status: active.Status } : null,
        otherClubs: withRole.length - (active ? 1 : 0),
        memberOf: unique(memberships.filter((m) => m.Level === 'own' && !Number(m.HasLeft)).map((m) => m.ClubName)),
        children: children.filter((c) => c.Level === 'full').map((c) => c.Name),
        helping: children.filter((c) => c.Level === 'helper').map((c) => c.Name),
    };
}

// ── Postavke for one hand (task 65; docs/LAYOUT-ONE-HAND.md §2 "Postavke, O aplikaciji, Obriši račun") ─────────────────────

/**
 * The pages over Postavke, each an inner level (SwipeBackWrapper), nested so Back, the edge swipe, Android's back, Esc and
 * VoiceOver's Z go back one at a time: Jezik, Dopuštenja, Vaši podaci (pages until task 65 too); the questions asked on the
 * page (they were system alerts): turning offline mode on, Pošalji mi moje podatke, Obriši podatke aplikacije; and Obriši
 * račun, one question per screen: what happens (or the open request, or our admin's text) → Zašto odlazite? → Upišite
 * OBRIŠI → "Obrisati račun?"; Povuci zahtjev's question over the open request.
 */
export type SettingsLevel =
    | { kind: 'language' } | { kind: 'permissions' } | { kind: 'yourData' }
    | { kind: 'offlineAsk' } | { kind: 'exportAsk' } | { kind: 'clearAsk' }
    | { kind: 'delete' } | { kind: 'deleteReason' } | { kind: 'deleteWord' } | { kind: 'deleteAsk' } | { kind: 'withdrawAsk' };

/** Back one level; at the first, Postavke closes. */
export const settingsBack = (levels: readonly SettingsLevel[]): SettingsLevel[] | 'close' =>
    (levels.length > 0 ? levels.slice(0, -1) : 'close');

/** The next level on top. */
export const settingsPush = (levels: readonly SettingsLevel[], next: SettingsLevel): SettingsLevel[] => [...levels, next];

/** After the deletion was requested: Obriši račun's first page, which now shows the open request (as the sheet did). */
export const afterDeletionRequest = (): SettingsLevel[] => [{ kind: 'delete' }];

/** After the request was withdrawn: back to Postavke, where an alert says it (an alert that only reports stays). */
export const afterWithdraw = (): SettingsLevel[] => [];

// ── Obriši račun ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * What Obriši račun's first page is, as the sheet decided (in this order): an open request (Status 0) → "Brisanje je
 * zatraženo" with its dates and Povuci zahtjev; our admin's own account (blockedCode 115613, any code but 0) → its text only;
 * else the steps. Until the state is read it is the steps, as before (the API refuses what it must).
 */
export type DeletePage = 'pending' | 'blocked' | 'steps';
export const deletePage = (openRequest: unknown, blockedCode: number): DeletePage =>
    (openRequest ? 'pending' : blockedCode !== 0 ? 'blocked' : 'steps');

/** The open request among the API's (Status 0), as the sheet took it. */
export const openRequestOf = <R extends { Status: number | string }>(requests: readonly R[]): R | null =>
    requests.find((r) => Number(r.Status) === 0) ?? null;

/**
 * A date inside a sentence that ends in its own full stop: "9. prosinca 2026." loses its last dot, so the open request's words
 * read "Zatražili ste 9. prosinca 2026. Račun …" (it read "2026.." until task 65). An English date has none to lose.
 */
export const inSentence = (date: string): string => date.replace(/\.$/, '');

/** OBRIŠI typed (any case, spaces around it), as the sheet compared it: a typed word, not a second tap. */
export const deleteWordOk = (typed: string, word: string): boolean => typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase();

/** Obriši račun's steps before its question, in order (one question per screen). */
export const DELETE_STEPS = ['delete', 'deleteReason', 'deleteWord'] as const;

/** Its four lines of what happens, in the sheet's order. */
export const DELETE_WHAT_KEYS = ['settings.deleteWhat1', 'settings.deleteWhat2', 'settings.deleteWhat3', 'settings.deleteWhat4'] as const;

/** Obriši račun's Što je ovo?: the sheet's foot note, then its "Kako: Obrišite svoj račun". */
export const DELETE_WHAT_IS: readonly string[] = ['app:settings.deleteStaySignedIn'];

// ── Obriši podatke aplikacije ─────────────────────────────────────────────────────────────────────────────────────────

/**
 * The attendance taps on this phone that did not reach the club: THE SIGN-OUT QUESTION'S COUNT (App.tsx `unsentAttendance`,
 * `pendingCount` of every sheet in the outbox, a refused one too). Clearing the app's data clears the outbox
 * (utils/clearAllAppData.ts) as a sign-out does, so the question says it now.
 */
export const unsentTaps = (sheets: Readonly<OutboxSheets>): number =>
    Object.values(sheets).reduce((n, x) => n + pendingCount(x), 0);

/** The question's words: today's alert's, and the unsent attendance when taps wait (task 65; it went unsaid). */
export const clearDataBody = (t: T, unsent: number): string =>
    (unsent > 0 ? `${t('settings.clearDataMsg')}\n\n${t('settings.clearDataUnsent', { n: unsent })}` : t('settings.clearDataMsg'));

// ── Izvanmrežni način ─────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The switch row's second line: off, what it does ("Koristite aplikaciju bez interneta: …"); on, since when and its warning
 * ("Dok je izvanmrežni način uključen, ništa se ne sinkronizira. …", the red notice under the switch until task 65).
 */
export const offlineLine = (t: T, on: boolean, since: string | null): string =>
    (on
        ? [since ? t('settings.offlineActiveSince', { time: since }) : null, t('settings.offlineWarning')].filter(Boolean).join('\n')
        : t('settings.offlineHint'));

// ── Dopuštenja ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type PermissionState = 'granted' | 'denied' | 'undetermined' | null;

/**
 * Dopuštenja' lines: each permission with its hint and its state in words. Obavijesti: "Dopušteno" / "Isključeno" / "Još nije
 * pitano" as the phone has it, "Ne koristi se" where this build does no push; Kamera: "Pita se pri korištenju" (the phone asks
 * the first time). **On the web both "Ne koristi se"** (a browser has neither permission to give) **and no button**: Otvori
 * postavke telefona did nothing there.
 */
export function permissionLines(c: { web: boolean; push: boolean; notifications: PermissionState }): {
    lines: { key: 'notifications' | 'camera'; label: string; hint: string; state: string }[];
    phoneSettings: boolean;
} {
    const notif = !c.push || c.web ? 'settings.permNotUsed'
        : c.notifications === 'granted' ? 'settings.permAllowed'
            : c.notifications === 'denied' ? 'settings.permDenied' : 'settings.permNotAsked';
    return {
        lines: [
            { key: 'notifications', label: 'settings.permNotifications', hint: 'settings.permNotificationsHint', state: notif },
            { key: 'camera', label: 'settings.permCamera', hint: 'settings.permCameraHint', state: c.web ? 'settings.permNotUsed' : 'settings.permWhenUsed' },
        ],
        phoneSettings: !c.web,
    };
}

// ── Jezik, Vaši podaci, Postavke' Što je ovo? ─────────────────────────────────────────────────────────────────────────

/** Jezik's choices in the store's order, the chosen one marked: the language's own name, its code as the second line. */
export const languageChoices = (
    order: readonly number[], names: Readonly<Record<number, { code: string; nativeLabel: string }>>, langID: number,
): { langID: number; label: string; line: string; chosen: boolean }[] =>
    order.map((id) => ({ langID: id, label: names[id]?.nativeLabel ?? String(id), line: names[id]?.code ?? '', chosen: id === langID }));

/** Vaši podaci' five texts, in order (a title and its text each; {{email}} is CONTACT_EMAIL). */
export const YOUR_DATA_KEYS = ['yourDataWhat', 'yourDataWhere', 'yourDataCorrect', 'yourDataDelete', 'yourDataContact'] as const;

/** Postavke' Što je ovo?: the offline card's "Kako: Koristite aplikaciju bez mreže" (no text of its own: the row opens it). */
export const SETTINGS_WHAT_IS_ARTICLE = 'offline' as const;

/** A switch that did not save goes back to what the account keeps (it was left ahead of the server, silently undone later). */
export const afterSwitchSave = <V>(saved: boolean, wanted: V, before: V): V => (saved ? wanted : before);
