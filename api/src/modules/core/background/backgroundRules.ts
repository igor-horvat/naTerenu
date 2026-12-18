/**
 * THE COACH REGISTER AND CRIMINAL-RECORD CERTIFICATES (PLAN §4.12, §4.13, §5.8; task 21): THE PURE TWINS of the procs in
 * mysql/proc/Coaches/ and mysql/proc/Background/. The procs decide; these say the same thing in TypeScript so
 * background.spec.ts can hold the SQL to them (each warning's condition, the three dates, who may read) and
 * background.db.spec.ts can run both on the local database. Nothing here is a second authority: a screen shows what the
 * API answered.
 *
 *   groups with minors   a member now in it under 18 (no birth date = a minor) or limits that admit one (ClubMinorGroupsFill)
 *   the four warnings    notInRegister, level1Alone, licence (60 days), noCheck (CoachWarningsFill) -- they NEVER block
 *   who needs a check    a coach / team manager of a group with minors, and whoever the president adds (BackgroundStatusFill)
 *   the status           valid (> 30 days to the next check) | due (0..30) | expired | pending (asked for) | missing
 *   a check              only dates and "clear: yes"; the request only with the person's consent; the next check = issued +
 *                        the club's interval (default 12 months), shortened only (BackgroundCheckSave)
 *   a ban                the president only, the step-up; out of every group with minors and their chats in the same call;
 *                        a conviction's three steps: removed + 3 days, the contract ended + 8, the office left + 30
 *   who sees             the president; the secretary only with the club's switch; the person their own; never our admin
 */

export const BACKGROUND_DEFAULT_MONTHS = 12;
export const BACKGROUND_DUE_DAYS = 30;
export const LICENCE_WARN_DAYS = 60;
/** The days of a conviction's steps, from the day the club learned of it (Zakon o sportu čl. 111). */
export const BAN_STEP_DAYS = { removed: 3, contract: 8, office: 30 } as const;
/** A check's days lie at most this many years back; a ban's at most one year (117896 / 117901). */
export const BACKGROUND_MAX_YEARS = 10;

export const COACH_WARNING_KINDS = ['noCheck', 'level1Alone', 'notInRegister', 'licence'] as const;
export type CoachWarningKind = typeof COACH_WARNING_KINDS[number];
export const BACKGROUND_STATUSES = ['valid', 'due', 'expired', 'pending', 'missing'] as const;
export type BackgroundStatus = typeof BACKGROUND_STATUSES[number];
export const BAN_KINDS = ['pending', 'conviction'] as const;
export const BAN_STEPS = ['contract', 'office'] as const;
export const BAN_STEP_STATES = ['open', 'done', 'na'] as const;
export const BAN_LIFT_REASONS = ['case_closed', 'acquitted', 'mistake', 'other'] as const;
export const BACKGROUND_PERSON_KINDS = ['volunteer', 'driver', 'board', 'other'] as const;
/** The keys a coach's profile takes (CoachProfileApply): the DTO, a proposal's Changes. */
export const COACH_PROFILE_KEYS = ['Level', 'InRegister', 'RegisterNumber', 'Pedagogical', 'MentorName', 'MentorLevel', 'LicenceNumber',
    'LicenceValidUntil', 'TrainingHours', 'TrainingFrom', 'HasContract', 'ContractFrom', 'BirthDate'] as const;
export type CoachProfileKey = typeof COACH_PROFILE_KEYS[number];

/** A profile's / a proposal's keys that were SENT (null = empty the field): what the proc writes, nothing else. */
export const changesOf = (b: object): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const k of COACH_PROFILE_KEYS) {
        const v = (b as Record<string, unknown>)[k];
        if (v !== undefined) out[k] = v;
    }
    return out;
};

// ---- days ('YYYY-MM-DD', Zagreb's calendar; no time zone is involved)

const parts = (day: string): [number, number, number] => {
    const [y, m, d] = day.slice(0, 10).split('-').map(Number);
    return [y, m, d];
};
const iso = (y: number, m: number, d: number): string => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const utc = (day: string): number => { const [y, m, d] = parts(day); return Date.UTC(y, m - 1, d); };

/** MySQL's DATE_ADD(day, INTERVAL n MONTH). */
export function addMonths(day: string, n: number): string {
    const [y, m, d] = parts(day);
    const total = y * 12 + (m - 1) + n;
    const ny = Math.floor(total / 12);
    const nm = total - ny * 12 + 1;
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return iso(ny, nm, Math.min(d, last));
}
export function addDays(day: string, n: number): string {
    const t = new Date(utc(day) + n * 86_400_000);
    return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
/** MySQL's DATEDIFF(to, from). */
export const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / 86_400_000);
/** MySQL's `day - INTERVAL n YEAR`. */
export const yearsBefore = (day: string, n: number): string => addMonths(day, -12 * n);

// ---- groups with minors (ClubMinorGroupsFill)

export interface GroupForMinors { bornFrom: string | null; bornTo: string | null; memberBirths: Array<string | null> }

/** Does the group hold (or admit) somebody under `age` today? No birth date counts as under age. */
export function groupHasUnder(g: GroupForMinors, asOf: string, age: number): boolean {
    const limit = yearsBefore(asOf, age);
    if ((g.bornFrom !== null || g.bornTo !== null) && (g.bornTo === null || g.bornTo > limit)) return true;
    return g.memberBirths.some((b) => b === null || b > limit);
}
export const groupMinors = (g: GroupForMinors, asOf: string): { minors: boolean; under16: boolean } =>
    ({ minors: groupHasUnder(g, asOf, 18), under16: groupHasUnder(g, asOf, 16) });

// ---- the coach register's four warnings (CoachWarningsFill)

export interface CoachProfileFacts {
    level: number | null; inRegister: number | null; pedagogical: number; mentorLevel: number | null; licenceValidUntil: string | null;
}
export interface WarningGroup { groupID: number; minors: boolean; under16: boolean; staff: Array<{ userID: number; role: 'coach' | 'team_manager' }> }
export interface CoachWarning { kind: CoachWarningKind; userID: number; groupID: number; daysLeft: number | null; unknown: boolean }

/** THE FOUR WARNINGS, per (kind, person, group). `hasCurrentCheck`: a clear, issued check whose next check has not passed. */
export function coachWarnings(groups: readonly WarningGroup[], profiles: ReadonlyMap<number, CoachProfileFacts>,
    hasCurrentCheck: (userID: number) => boolean, asOf: string): CoachWarning[] {
    const out = new Map<string, CoachWarning>();
    const add = (w: CoachWarning) => { const k = `${w.kind}:${w.userID}:${w.groupID}`; if (!out.has(k)) out.set(k, w); };
    for (const g of groups) {
        const coaches = [...new Set(g.staff.filter((s) => s.role === 'coach').map((s) => s.userID))];
        for (const userID of coaches) {
            const p = profiles.get(userID);
            if ((p?.inRegister ?? 0) !== 1) add({ kind: 'notInRegister', userID, groupID: g.groupID, daysLeft: null, unknown: p?.inRegister === null || p === undefined });
            if (p?.licenceValidUntil) {
                const left = daysBetween(asOf, p.licenceValidUntil);
                if (left <= LICENCE_WARN_DAYS) add({ kind: 'licence', userID, groupID: g.groupID, daysLeft: left, unknown: false });
            }
        }
        if (g.under16 && coaches.length === 1) {
            const p = profiles.get(coaches[0]);
            if (p && p.level === 1 && p.pedagogical === 0 && (p.mentorLevel ?? 0) < 3) {
                add({ kind: 'level1Alone', userID: coaches[0], groupID: g.groupID, daysLeft: null, unknown: false });
            }
        }
        if (g.minors) {
            for (const userID of new Set(g.staff.map((s) => s.userID))) {
                if (!hasCurrentCheck(userID)) add({ kind: 'noCheck', userID, groupID: g.groupID, daysLeft: null, unknown: false });
            }
        }
    }
    return [...out.values()];
}

/** The values CoachProfileApply refuses: 117905 a range, 117911 a mentor below level 3, 117912 a birth date; 0 = fine. */
export function profileValuesCode(p: { level?: number | null; mentorLevel?: number | null; trainingHours?: number | null; birthDate?: string | null;
    trainingFrom?: string | null; licenceValidUntil?: string | null; contractFrom?: string | null }, today: string): number {
    if (p.level !== undefined && p.level !== null && (p.level < 1 || p.level > 5)) return 117905;
    if (p.trainingHours !== undefined && p.trainingHours !== null && (p.trainingHours < 0 || p.trainingHours > 2000)) return 117905;
    if (p.licenceValidUntil && (p.licenceValidUntil < '1990-01-01' || p.licenceValidUntil > yearsBefore(today, -20))) return 117905;
    if (p.trainingFrom && (p.trainingFrom > today || p.trainingFrom < yearsBefore(today, 10))) return 117905;
    if (p.contractFrom && (p.contractFrom > yearsBefore(today, -1) || p.contractFrom < '1950-01-01')) return 117905;
    if (p.mentorLevel !== undefined && p.mentorLevel !== null && (p.mentorLevel < 3 || p.mentorLevel > 5)) return 117911;
    if (p.birthDate && (p.birthDate > yearsBefore(today, 14) || p.birthDate < yearsBefore(today, 100))) return 117912;
    return 0;
}

// ---- who sees criminal-record data (BackgroundAccess)

/** THE ONE RULE: the president; the secretary only with the club's switch; else 117891 ("not found"), no role 117001. */
export function backgroundRole(r: { hasRole: boolean; president: boolean; secretary: boolean; secretarySees: boolean }): { code: number; role: '' | 'president' | 'secretary' } {
    if (!r.hasRole) return { code: 117001, role: '' };
    if (r.president) return { code: 0, role: 'president' };
    if (r.secretary && r.secretarySees) return { code: 0, role: 'secretary' };
    return { code: 117891, role: '' };
}
/** Only the president records, steps or lifts a ban (117892 for the secretary even with the switch). */
export const mayBan = (role: '' | 'president' | 'secretary'): boolean => role === 'president';

// ---- a person's status (BackgroundStatusFill)

/** From the latest issued, clear check's next day (or none) and whether a later one was asked for. */
export function backgroundStatus(i: { nextCheckOn: string | null; hasIssued: boolean; pending: boolean }, asOf: string): { status: BackgroundStatus; icon: 'ok' | 'warn' | 'bad'; daysLeft: number | null } {
    if (i.hasIssued) {
        const daysLeft = i.nextCheckOn ? daysBetween(asOf, i.nextCheckOn) : null;
        if (daysLeft === null || daysLeft > BACKGROUND_DUE_DAYS) return { status: 'valid', icon: 'ok', daysLeft };
        if (i.pending) return { status: 'pending', icon: 'warn', daysLeft };
        return daysLeft < 0 ? { status: 'expired', icon: 'bad', daysLeft } : { status: 'due', icon: 'warn', daysLeft };
    }
    return i.pending ? { status: 'pending', icon: 'warn', daysLeft: null } : { status: 'missing', icon: 'bad', daysLeft: null };
}

// ---- a check (BackgroundCheckSave)

/** The days of a check, as the proc checks them: the code it answers (0 = fine). */
export function checkDatesCode(c: { consentOn: string | null; requestedOn: string | null; issuedOn: string | null; clear: boolean }, today: string): number {
    const days = [c.consentOn, c.requestedOn, c.issuedOn].filter((d): d is string => d !== null);
    const floor = yearsBefore(today, BACKGROUND_MAX_YEARS);
    if (days.length === 0 || days.some((d) => d > today || d < floor)) return 117896;
    if (c.requestedOn && !c.consentOn) return 117899;
    if ((c.requestedOn && c.consentOn && c.requestedOn < c.consentOn) || (c.issuedOn && c.requestedOn && c.issuedOn < c.requestedOn)) return 117896;
    if (c.issuedOn && !c.clear) return 117897;
    return 0;
}
/** The next check: issued + the club's interval; a typed day may only shorten it (117898 otherwise: null). */
export function nextCheckFor(issuedOn: string, months: number, typed: string | null): string | null {
    const auto = addMonths(issuedOn, months);
    const next = typed ?? auto;
    return next <= issuedOn || next > auto ? null : next;
}

// ---- a ban (ChildWorkBanCreate)

/** A conviction's three dated steps, counted from the day the club learned of it. */
export const banSteps = (convictionOn: string): { removedBy: string; contractBy: string; officeBy: string } => ({
    removedBy: addDays(convictionOn, BAN_STEP_DAYS.removed),
    contractBy: addDays(convictionOn, BAN_STEP_DAYS.contract),
    officeBy: addDays(convictionOn, BAN_STEP_DAYS.office),
});
/** Which steps apply at first: the contract for a coach / team manager or a contract on the profile; the office for the board. */
export const banStepDefaults = (roles: readonly string[], hasContract: boolean): { contract: 'open' | 'na'; office: 'open' | 'na' } => ({
    contract: roles.some((r) => r === 'coach' || r === 'team_manager') || hasContract ? 'open' : 'na',
    office: roles.some((r) => r === 'president' || r === 'treasurer' || r === 'secretary') ? 'open' : 'na',
});
/** The daily step's reminder for an open step this many days ahead: 1-2 before, the day and 3 days late. */
export function stepReminderFor(daysLeft: number): 'step_before' | 'step_due' | null {
    if (daysLeft >= 1 && daysLeft <= 2) return 'step_before';
    if (daysLeft <= 0 && daysLeft >= -3) return 'step_due';
    return null;
}

/** The president's weekly counts, as the proc words them (nothing when every count is 0). */
export function backgroundDigestText(c: { clubName: string; missing: number; expired: number; due: number; pending: number; steps: number }, lang: 'hr' | 'en'): string | null {
    if (c.missing + c.expired + c.due + c.pending + c.steps === 0) return null;
    const hr = lang === 'hr';
    const bits = [
        c.missing > 0 ? `${hr ? 'nedostaje' : 'missing'} ${c.missing}` : null,
        c.expired > 0 ? `${hr ? 'isteklo' : 'expired'} ${c.expired}` : null,
        c.due > 0 ? `${hr ? 'uskoro novo' : 'due again soon'} ${c.due}` : null,
        c.pending > 0 ? `${hr ? 'zatraženo' : 'requested'} ${c.pending}` : null,
        c.steps > 0 ? `${hr ? 'otvoreni koraci' : 'open steps'} ${c.steps}` : null,
    ].filter((b): b is string => b !== null);
    return `${hr ? 'Posebna uvjerenja' : 'Criminal-record certificates'} – ${c.clubName}: ${bits.join(', ')}.`;
}

/** 'YYYY-MM-DD' -> 'DD.MM.YYYY.' */
export const hrDay = (day: string | null | undefined): string => {
    if (!day) return '';
    const [y, m, d] = parts(day);
    return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}.`;
};
