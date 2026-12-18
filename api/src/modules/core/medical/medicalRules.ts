/**
 * MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG (PLAN §4.11, §5.8; task 20): THE PURE TWINS of the procs in
 * mysql/proc/Medical/. The procs decide; these say the same thing in TypeScript so medical.spec.ts can hold the SQL to
 * them (the boundary days, who may see what) and medical.db.spec.ts can run both on random input. Nothing here is a
 * second authority: a screen shows what the API answered.
 *
 *   the interval     the shortest MedicalMonths of the member's current sections, else the club's, else 12
 *                    (MedicalStatusFill; Pravilnik NN 27/2026 čl. 6: 24 months class IA, 12 months IB-IIIC, or the
 *                    federation's shorter one -- the club sets it per section)
 *   "fit until"      the exam day + the interval - 1 day; it may be shortened, never lengthened (MedicalCheckSave)
 *   a new member     one month from the joining day: "potrebna do <joined + 1 month>" (PLAN §4.11 step 2, §3.3 step 5)
 *   the status       expired (the day after "fit until") | expiring (0..30 days left) | valid | missing
 *   the reminders    d30 (8..30 days left), d7 (1..7), d0 (the day, up to 3 days late) -- once each
 *   who sees         the president, the secretary, the coaches of the member's current groups; the member and their
 *                    full guardians; NOT the treasurer, a team manager, a helper (pratnja) or our admin
 *   the log          every staff look and change; never the caller's own record or their own children
 */

export const MEDICAL_DEFAULT_MONTHS = 12;
export const MEDICAL_GRACE_MONTHS = 1;
export const MEDICAL_EXPIRING_DAYS = 30;
/** d0 is still sent this many days after the day, should the daily job miss a day. */
export const MEDICAL_REMINDER_LATE_DAYS = 3;
/** An exam day may lie at most this many years back (MedicalCheckSave: 117873). */
export const MEDICAL_EXAM_MAX_YEARS = 5;

export const MEDICAL_STATUSES = ['valid', 'expiring', 'expired', 'missing'] as const;
export type MedicalStatus = typeof MEDICAL_STATUSES[number];
export type MedicalIcon = 'ok' | 'warn' | 'bad';
/** The list's status filter (ClubMedicalList's _Status). */
export const MEDICAL_LIST_FILTERS = ['', 'valid', 'expiring', 'expired', 'missing', 'unconfirmed'] as const;
export const MEDICAL_REMINDER_KINDS = ['d30', 'd7', 'd0', 'digest'] as const;
export type MedicalReminderStep = 'd30' | 'd7' | 'd0';

export const SENSITIVE_KINDS = ['medical', 'background'] as const;
export const SENSITIVE_ACTIONS = ['list', 'view', 'create', 'change', 'delete', 'export'] as const;
export const SENSITIVE_CONTEXTS = ['roster', 'occurrence', 'list', 'member', 'check', 'export'] as const;
/** The club roles that see medical data (MedicalStaffAccess). Never the treasurer, never a team manager. */
export const MEDICAL_STAFF_ROLES = ['president', 'secretary', 'coach'] as const;
export type MedicalStaffRole = typeof MEDICAL_STAFF_ROLES[number];

// ---- days (Zagreb's calendar days as 'YYYY-MM-DD'; no time zone is involved)

const parts = (day: string): [number, number, number] => {
    const [y, m, d] = day.slice(0, 10).split('-').map(Number);
    return [y, m, d];
};
const iso = (y: number, m: number, d: number): string => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
const utc = (day: string): number => { const [y, m, d] = parts(day); return Date.UTC(y, m - 1, d); };

/** MySQL's DATE_ADD(day, INTERVAL n MONTH): the same day n months on, or the month's last day when it is shorter. */
export function addMonths(day: string, n: number): string {
    const [y, m, d] = parts(day);
    const total = y * 12 + (m - 1) + n;
    const ny = Math.floor(total / 12);
    const nm = total - ny * 12 + 1;
    return iso(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function addDays(day: string, n: number): string {
    const t = new Date(utc(day) + n * 86_400_000);
    return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** MySQL's DATEDIFF(to, from): whole days from `from` to `to`. */
export function daysBetween(from: string, to: string): number {
    return Math.round((utc(to) - utc(from)) / 86_400_000);
}

// ---- the rules

/** The interval in months: the shortest of the member's current sections', else the club's shortest active, else 12. */
export function intervalFor(stayMonths: readonly number[], clubMonths: readonly number[]): number {
    if (stayMonths.length) return Math.min(...stayMonths);
    if (clubMonths.length) return Math.min(...clubMonths);
    return MEDICAL_DEFAULT_MONTHS;
}

/** "Sposoban do" worked out: the exam day + the interval - 1 day. */
export const fitUntilFor = (examDate: string, months: number): string => addDays(addMonths(examDate, months), -1);

/** A typed "fit until" is allowed between the exam day and the worked-out day (117874 otherwise). */
export const fitUntilAllowed = (examDate: string, fitUntil: string, months: number): boolean =>
    fitUntil >= examDate && fitUntil <= fitUntilFor(examDate, months);

/** The exam day: not in the future, at most 5 years back (117873). */
export const examDateAllowed = (examDate: string, today: string): boolean =>
    examDate <= today && examDate >= addMonths(today, -12 * MEDICAL_EXAM_MAX_YEARS);

/** A new member has one month from the joining day; no joining day = no grace. */
export const dueByFor = (joined: string | null | undefined): string | null => (joined ? addMonths(joined, MEDICAL_GRACE_MONTHS) : null);

/** A minor at the exam (the guardian's consent tick applies): no birth date counts as a minor. */
export const minorAt = (birthDate: string | null | undefined, day: string): boolean => !birthDate || addMonths(birthDate, 12 * 18) > day;

export interface MedicalState { status: MedicalStatus; icon: MedicalIcon; daysLeft: number | null; dueBy: string | null }

/** THE STATUS (MedicalStatusFill's twin): from the current check's "fit until", or for none from the joining day. */
export function medicalStatus(i: { fitUntil: string | null; joined: string | null }, asOf: string): MedicalState {
    if (i.fitUntil) {
        const daysLeft = daysBetween(asOf, i.fitUntil);
        if (daysLeft < 0) return { status: 'expired', icon: 'bad', daysLeft, dueBy: null };
        if (daysLeft <= MEDICAL_EXPIRING_DAYS) return { status: 'expiring', icon: 'warn', daysLeft, dueBy: null };
        return { status: 'valid', icon: 'ok', daysLeft, dueBy: null };
    }
    const dueBy = dueByFor(i.joined);
    if (!dueBy) return { status: 'missing', icon: 'bad', daysLeft: null, dueBy: null };
    const daysLeft = daysBetween(asOf, dueBy);
    return { status: 'missing', icon: daysLeft >= 0 ? 'warn' : 'bad', daysLeft, dueBy };
}

/** Which reminder is due with this many days left to the day a certificate is needed (MedicalRemindersRun). */
export function reminderStepFor(daysLeft: number | null): MedicalReminderStep | null {
    if (daysLeft === null) return null;
    if (daysLeft >= 8 && daysLeft <= 30) return 'd30';
    if (daysLeft >= 1 && daysLeft <= 7) return 'd7';
    if (daysLeft <= 0 && daysLeft >= -MEDICAL_REMINDER_LATE_DAYS) return 'd0';
    return null;
}

/** The ISO week's Monday: the weekly digest goes once per week (ForDate). */
export const mondayOf = (day: string): string => addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));

/** WHO SEES MEDICAL DATA AS STAFF (MedicalStaffAccess's twin): the first that holds. */
export function medicalStaffRole(r: { president?: boolean; secretary?: boolean; coach?: boolean; treasurer?: boolean; teamManager?: boolean }): MedicalStaffRole | '' {
    if (r.president) return 'president';
    if (r.secretary) return 'secretary';
    if (r.coach) return 'coach';
    return '';
}

export type ParentLevel = 'own' | 'full' | 'helper' | '';

/** ONE MEMBER (MedicalMemberAccess's twin): the parents' side first, then staff, else the refusal. */
export function memberMedicalAccess(i: {
    level: ParentLevel; clubStatus: string; staffRole: MedicalStaffRole | ''; hasRole: boolean; inCoachGroups: boolean;
}): { code: number; view: 'parent' | 'staff' | ''; role: string } {
    if ((i.level === 'own' || i.level === 'full') && ['active', 'paused'].includes(i.clubStatus)) {
        return { code: 0, view: 'parent', role: i.level === 'own' ? 'self' : 'guardian' };
    }
    if (i.staffRole === 'president' || i.staffRole === 'secretary' || (i.staffRole === 'coach' && i.inCoachGroups)) {
        return { code: 0, view: 'staff', role: i.staffRole };
    }
    return { code: i.level === 'helper' ? 117872 : i.hasRole ? 117871 : 117501, view: '', role: '' };
}

/** May this parent change / delete that entry (117876 otherwise): only their own, only while staff have not confirmed it. */
export const parentMayEdit = (c: { enteredBy: string; enteredByUserID: number | null; confirmedAt: unknown }, userID: number): boolean =>
    c.enteredBy !== 'staff' && c.enteredByUserID === userID && (c.confirmedAt === null || c.confirmedAt === undefined);

/** WHOSE DATA A LOG ROW COVERS (SensitiveAccessLogAdd's twin): the caller's own records and own children are dropped; none left = no row. */
export function logSubjects(memberIDs: readonly number[], ownOrChildIDs: readonly number[]): number[] {
    const own = new Set(ownOrChildIDs);
    return [...new Set(memberIDs)].filter((id) => !own.has(id));
}

/** The digest's numbers, as the proc words them (nothing when every count is 0). */
export function digestText(c: { clubName: string; asCoach: boolean; expiring: number; expired: number; missing: number; unconfirmed: number }, lang: 'hr' | 'en'): string | null {
    if (c.expiring + c.expired + c.missing + c.unconfirmed === 0) return null;
    const hr = lang === 'hr';
    const bits = [
        c.expiring > 0 ? `${hr ? 'uskoro istječe' : 'running out'} ${c.expiring}` : null,
        c.expired > 0 ? `${hr ? 'istekla' : 'expired'} ${c.expired}` : null,
        c.missing > 0 ? `${hr ? 'nema je' : 'missing'} ${c.missing}` : null,
        c.unconfirmed > 0 ? `${hr ? 'unio roditelj' : 'entered by a parent'} ${c.unconfirmed}` : null,
    ].filter((b): b is string => b !== null);
    const who = c.asCoach ? (hr ? ' (vaše grupe)' : ' (your groups)') : '';
    return `${hr ? 'Liječničke svjedodžbe' : 'Medical certificates'} – ${c.clubName}${who}: ${bits.join(', ')}.`;
}

/** 'YYYY-MM-DD' -> 'DD.MM.YYYY.' (Croatian), the way every medical text writes a day. */
export const hrDay = (day: string | null | undefined): string => {
    if (!day) return '';
    const [y, m, d] = parts(day);
    return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}.`;
};

/** A DATE column as it arrives (a string or a Date at local midnight) -> 'YYYY-MM-DD'. */
export const dayText = (v: unknown): string | null => {
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    if (v instanceof Date && !Number.isNaN(v.getTime())) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate());
    return null;
};
