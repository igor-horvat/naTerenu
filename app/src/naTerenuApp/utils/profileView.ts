/**
 * Profil for one hand (task 64; docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 2, 3, 5, 6 and 8, Appendix A.36
 * items 322–329), worked out here so screens/ProfileScreen only draws it:
 *   * THE ANSWER: the name and "Djeca: 2" / "Još niste povezani ni s jednim djetetom"; the photo a tile → **Fotografija profila**,
 *     its page (Fotografirajte, Odaberite iz fotografija as rows, **Ukloni fotografiju** asking on the page, Odustani at the bottom:
 *     the system sheet dropped "Odustani" on Android and removed the photo at once);
 *   * `Facts`: E-pošta, Član od, Broj računa, **Jezik in words** ("Hrvatski", as Postavke › Jezik names it: it said "hr"); Moje uloge
 *     u klubovima as `Facts` ("NK Primjer: Trener · Blagajnik");
 *   * rows **Ime i prezime** and **Telefon** → each its question with **Spremi** at the bottom (the Uredi pill's level asked both at
 *     once); **WHAT SPREMI SENDS = THE OLD FORM'S BODY** with the other answer left as it was prefilled. **The phone still cannot be
 *     removed**: the API's `UserUpdateProfile` keeps the stored number when it gets none or '' (api/mysql/proc/Users/
 *     UserUpdateProfile.sql), so an empty field still means "unchanged", as before, and the page now SAYS so (it was silent);
 *   * **Promijeni lozinku** → its page (three fields, Spremi at the bottom), the old checks in their order;
 *   * **Više › Prijavljeni uređaji (2)** → their page: this device as a fact, each other one a row → its page asking **Odjavi**
 *     (the old alert's words); **Odjavi sve ostale uređaje** at the bottom with two or more, asking; a failed read is a retry
 *     (it hid the section);
 *   * the notice in ITS TONE: a save, a changed password in the good tone, every failure in the bad one (all were green).
 * Who sees what is as before: everyone signed in; the sessions not offline; the edits and the photo off offline (and without a
 * profile read). Tested in utils/__tests__/profileView.test.ts.
 */
import type { ProfileEntity, UpdateProfilePayload } from '../services/profileService';
import type { SessionRow } from '../services/sessionsService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** The session's own name and e-mail (AuthProvider's user), shown until the profile is read and when offline. */
export interface SessionUser { name?: string | null; email?: string | null; id?: number | string | null; avatar?: string | null }

/** "Ana Horvat": the profile's name and surname, else the session's name (as before). */
export const profileName = (profile: Pick<ProfileEntity, 'Name' | 'Surname'> | null, user: SessionUser | null): string =>
    (profile ? `${profile.Name ?? ''} ${profile.Surname ?? ''}`.trim() : (user?.name ?? ''));

/** The initial in place of a photo: the name's, else the e-mail's, else "?". */
export const profileInitial = (name: string, email: string | null | undefined): string =>
    (name || email || '?').trim().charAt(0).toUpperCase();

/** The photo shown: the profile's, else the session's (an API path is a private file: PrivateImage). */
export const avatarOf = (profile: Pick<ProfileEntity, 'ProfilePicture'> | null, user: SessionUser | null): string | null =>
    profile?.ProfilePicture || user?.avatar || null;

/** The answer: the name ("—" without one) and the children's line, as the old hero said them. */
export const profileAnswer = (name: string, childCount: number, t: Tr): { value: string; line: string } => ({
    value: name || '—',
    line: childCount > 0 ? t('app:profile.heroChildren', { n: childCount }) : t('app:profile.heroNoChildren'),
});

/** The photo's tile: "Promijenite fotografiju" with one, "Dodajte fotografiju" without; off offline, before the profile is read. */
export const photoValue = (hasPhoto: boolean, t: Tr): string => (hasPhoto ? t('app:profile.photoChange') : t('app:profile.photoAdd'));
export const photoOff = (offline: boolean, profile: unknown, busy: boolean): boolean => offline || !profile || busy;

/** The photo's page: its rows, in the old sheet's order; Ukloni fotografiju only with a photo (as before). */
export type PhotoRow = 'take' | 'choose' | 'remove';
export const photoRows = (hasPhoto: boolean): PhotoRow[] => (hasPhoto ? ['take', 'choose', 'remove'] : ['take', 'choose']);

/** Postavke › Jezik's own names ("Hrvatski", "English"), else the API's code, else "—". */
export const languageWord = (
    profile: Pick<ProfileEntity, 'LangID' | 'LangISO'> | null,
    names: Readonly<Record<number, { nativeLabel: string }>>,
): string => (profile ? names[Number(profile.LangID)]?.nativeLabel ?? profile.LangISO ?? '—' : '—');

/** "#12": the profile's account number, else the session's, else "—". */
export const accountNumber = (profile: Pick<ProfileEntity, 'UserID'> | null, user: SessionUser | null): string =>
    (profile?.UserID ? `#${String(profile.UserID)}` : (user?.id ? `#${String(user.id)}` : '—'));

/** The facts, in the old cards' order: E-pošta (selectable), Član od, Broj računa, Jezik. Telefon is its row's value. */
export const profileFacts = (
    profile: ProfileEntity | null, user: SessionUser | null, memberSince: string, language: string, t: Tr,
): [string, string, null, string][] => [
    [t('app:profile.email'), profile?.Email || user?.email || '—', null, 'profile-fact-email'],
    [t('app:profile.memberSince'), memberSince, null, 'profile-fact-since'],
    [t('app:profile.accountNumber'), accountNumber(profile, user), null, 'profile-fact-account'],
    [t('app:profile.language'), language, null, 'profile-fact-language'],
];

/** Moje uloge u klubovima: one fact per club, "NK Primjer" · "Trener · Blagajnik" (my roles in the API's order). */
export const clubFacts = (
    clubs: readonly { ClubID: number; ShortName: string; roles: readonly string[] }[], roleKey: Readonly<Record<string, string>>, t: Tr,
): [string, string, null, string][] =>
    clubs.map((c) => [c.ShortName, c.roles.map((r) => t(roleKey[r] ?? 'app:role.unknown')).join(' · '), null, `profile-club-${String(c.ClubID)}`]);

/** Telefon's row: the number, or that there is none. */
export const phoneValue = (profile: Pick<ProfileEntity, 'Phone'> | null, t: Tr): string => profile?.Phone || t('app:profile.phoneNone');

/** The edits are off offline and before the profile is read (the Uredi pill was). */
export const editsOff = (offline: boolean, profile: unknown): boolean => offline || !profile;

// ── What Spremi sends: the old form's body ──────────────────────────────────────────────────────────────────────────────

/** The old form's body for its three fields (the old screen's handleSave): the API takes no empty phone, so '' is left out. */
export const oldFormBody = (name: string, surname: string, phone: string): UpdateProfilePayload => ({
    Name: name.trim(),
    Surname: surname.trim(),
    Phone: phone.trim() || undefined,
});

/** Ime i prezime's Spremi: the two answers, the phone as the old form had it prefilled. */
export const nameBody = (profile: Pick<ProfileEntity, 'Phone'> | null, name: string, surname: string): UpdateProfilePayload =>
    oldFormBody(name, surname, profile?.Phone ?? '');

/** Telefon's Spremi: the answer, the name and surname as the old form had them prefilled. */
export const phoneBody = (profile: Pick<ProfileEntity, 'Name' | 'Surname'> | null, phone: string): UpdateProfilePayload =>
    oldFormBody(profile?.Name ?? '', profile?.Surname ?? '', phone);

/** Why Spremi is not sent: the old form's one check ("Ime ne može biti prazno."); the rest is the API's (its words). */
export const saveProblem = (body: UpdateProfilePayload): string | null => (body.Name ? null : 'app:profile.nameRequired');

/**
 * Telefon's page says that an empty field keeps the number (the API cannot remove it: see the top of this file), while the field
 * is empty and there is a number to keep.
 */
export const phoneKeptShown = (profile: Pick<ProfileEntity, 'Phone'> | null, phone: string): boolean => !phone.trim() && !!profile?.Phone;

/** Promijeni lozinku's checks, in the old order (the strength is the API's: 40610). */
export function passwordProblem(current: string, next: string, again: string): string | null {
    if (!current || !next) return 'app:profile.passwordEmpty';
    if (next !== again) return 'app:profile.passwordMismatch';
    return null;
}

// ── The notice ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A notice and its tone: what was saved in the good tone, a failure in the bad one (FIXED: every message was green). */
export interface ProfileNotice { text: string; tone: ToneKind }
export const goodNotice = (text: string): ProfileNotice => ({ text, tone: 'good' });
export const badNotice = (text: string): ProfileNotice => ({ text, tone: 'bad' });

// ── Prijavljeni uređaji ──────────────────────────────────────────────────────────────────────────────────────────────────

/** A device's name: what it said at sign-in, else the console, the website or "Mobitel" (as before). */
export const deviceName = (s: Pick<SessionRow, 'DeviceInfo' | 'AppName'>, t: Tr): string =>
    s.DeviceInfo || (s.AppName === 'srv' ? t('app:profile.deviceConsole') : s.AppName === 'web' ? t('app:profile.deviceWeb') : t('app:profile.devicePhone'));

export const isThisDevice = (s: Pick<SessionRow, 'IsCurrent'>): boolean => Number(s.IsCurrent) === 1;

/** "Ovaj uređaj" / "Prijavljen 3. prosinca 2026." (the date as the screen writes it). */
export const deviceLine = (s: Pick<SessionRow, 'IsCurrent' | 'IssuedAt'>, date: (iso: string) => string, t: Tr): string =>
    (isThisDevice(s) ? t('app:profile.deviceThis') : t('app:profile.deviceSince', { date: date(s.IssuedAt) }));

/** This device (a fact) and the others (rows, each opens its question), in the API's order. */
export const devicesSplit = (sessions: readonly SessionRow[]): { mine: SessionRow[]; others: SessionRow[] } => ({
    mine: sessions.filter(isThisDevice),
    others: sessions.filter((s) => !isThisDevice(s)),
});

/** Odjavi sve ostale uređaje with two or more sessions (as before). */
export const signOutOthersShown = (sessions: readonly SessionRow[]): boolean => sessions.length > 1;

/** What the Više row shows: nothing offline (as before), a retry after a failed read (it hid), the count when read. */
export type DevicesRow = { kind: 'none' } | { kind: 'loading' } | { kind: 'failed' } | { kind: 'list'; n: number };
export function devicesRow(offline: boolean, sessions: readonly SessionRow[] | null, failed: boolean): DevicesRow {
    if (offline) return { kind: 'none' };
    if (sessions) return { kind: 'list', n: sessions.length };
    return failed ? { kind: 'failed' } : { kind: 'loading' };
}

// ── The levels ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The pages over Profil: the photo's (and its question), the name's, the phone's, the password's, the devices' (and a device's question, the others' question). */
export type ProfileLevel =
    | { kind: 'photo' } | { kind: 'photoRemove' }
    | { kind: 'name' } | { kind: 'phone' } | { kind: 'password' }
    | { kind: 'devices' } | { kind: 'device'; id: number } | { kind: 'others' };

/** Back one level; at the first, Profil closes. */
export const profileBack = (levels: readonly ProfileLevel[]): ProfileLevel[] | 'close' => (levels.length > 0 ? levels.slice(0, -1) : 'close');

/** After a saved answer (or a removed photo): back to Profil, where the notice says it. */
export const afterSave = (): ProfileLevel[] => [];

/** After a device was signed out (or all the others): back to the devices' page, read again. */
export const afterSignOut = (levels: readonly ProfileLevel[]): ProfileLevel[] => {
    const i = levels.findIndex((l) => l.kind === 'devices');
    return i < 0 ? [] : levels.slice(0, i + 1);
};

/** Što je ovo?: the hint that stood by the e-mail in the old Uredi level. */
export const PROFILE_WHAT_IS: readonly string[] = ['app:profile.emailFixed'];
