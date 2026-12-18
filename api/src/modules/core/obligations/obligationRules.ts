/**
 * THE OBLIGATIONS LIST'S RULES (PLAN §4.16, §5.10, §5.11; task 25), as pure functions: the TWINS of mysql/proc/Obligations/.
 * obligations.spec.ts holds the procs and the codebook's seed to them by reading the SQL; obligations.db.spec.ts runs both.
 *
 *   OBLIGATION_KINDS   the codebook (tables/309_ObligationKinds.sql's seed): source, who sees it, sensitive, legal forms, lead
 *   kindVisible        ObligationKindsVisibleFill: which board roles see a kind
 *   easterSunday / isHrHoliday / workdayShift   HrWorkdayShift: Croatian working days (Zakon o blagdanima, NN 110/19)
 *   annualReportDue / volunteersReportDue / registryChangeDue / rnoChangeDue / AED_DUE   the calendar's due days
 *   decideRefusal      ClubObligationDecide's checks, in its order
 *
 * Days are 'YYYY-MM-DD' strings (Zagreb's calendar day): no time zone enters.
 */

export type ObligationSource = 'data' | 'calendar';
export type BoardRole = 'president' | 'treasurer' | 'secretary';
export type Sensitive = '' | 'medical' | 'background';
export type ObligationStatus = 'open' | 'done' | 'dismissed' | 'resolved';
export type ObligationReason = '' | 'on_paper' | 'left_club' | 'not_needed' | 'other';

export interface ObligationKindDef {
    code: string;
    source: ObligationSource;
    roles: readonly BoardRole[];
    sensitive: Sensitive;
    /** Clubs.LegalForm values it applies to; empty = every club. */
    legalForms: readonly string[];
    /** Calendar kinds with a yearly / fixed day: raised this many days before. */
    leadDays: number | null;
}

const PSEC: readonly BoardRole[] = ['president', 'secretary'];
const PTRE: readonly BoardRole[] = ['president', 'treasurer'];
const ALL: readonly BoardRole[] = ['president', 'treasurer', 'secretary'];

/** THE CODEBOOK (the seed of tables/309_ObligationKinds.sql, in its SortOrder). */
export const OBLIGATION_KINDS: readonly ObligationKindDef[] = [
    { code: 'medical_missing', source: 'data', roles: PSEC, sensitive: 'medical', legalForms: [], leadDays: null },
    { code: 'medical_expired', source: 'data', roles: PSEC, sensitive: 'medical', legalForms: [], leadDays: null },
    { code: 'coach_register', source: 'data', roles: PSEC, sensitive: '', legalForms: [], leadDays: null },
    { code: 'coach_licence', source: 'data', roles: PSEC, sensitive: '', legalForms: [], leadDays: null },
    { code: 'background_check', source: 'data', roles: ['president'], sensitive: 'background', legalForms: [], leadDays: null },
    { code: 'ban_step', source: 'data', roles: ['president'], sensitive: 'background', legalForms: [], leadDays: null },
    { code: 'member_data', source: 'data', roles: PSEC, sensitive: '', legalForms: [], leadDays: null },
    { code: 'statement_old', source: 'data', roles: PTRE, sensitive: '', legalForms: [], leadDays: null },
    { code: 'annual_report', source: 'calendar', roles: PTRE, sensitive: '', legalForms: ['udruga', 'ustanova'], leadDays: 120 },
    { code: 'volunteers_report', source: 'calendar', roles: PSEC, sensitive: '', legalForms: [], leadDays: 120 },
    { code: 'assembly_minutes', source: 'calendar', roles: PSEC, sensitive: '', legalForms: ['udruga'], leadDays: null },
    { code: 'registry_change', source: 'calendar', roles: PSEC, sensitive: '', legalForms: ['udruga'], leadDays: null },
    { code: 'rno_change', source: 'calendar', roles: ALL, sensitive: '', legalForms: ['udruga', 'ustanova'], leadDays: null },
    { code: 'aed_first_aid', source: 'calendar', roles: ALL, sensitive: '', legalForms: [], leadDays: 540 },
];

export const OBLIGATION_REASONS: readonly Exclude<ObligationReason, ''>[] = ['on_paper', 'left_club', 'not_needed', 'other'];
export const OBLIGATION_NOTE_MAX = 300;
/** A data rule of the fill: the last statement import older than this many days (task 15's STATEMENT_MAX_AGE_DAYS). */
export const STATEMENT_MAX_AGE_DAYS = 10;
/** The assembly's sessions looked back at (the register of decisions). */
export const ASSEMBLY_LOOKBACK_DAYS = 90;
/** The AED and first-aid duty (Pravilnik NN 27/2026, published 18.3.2026, a 2-year transition): AN ESTIMATE, Confirmed 0. */
export const AED_DUE = '2028-03-26';

export const kindOf = (code: string): ObligationKindDef | undefined => OBLIGATION_KINDS.find((k) => k.code === code);

/** ObligationKindsVisibleFill: the kinds these board roles see (the president every one; the rest their own). */
export const kindVisible = (code: string, roles: { president?: boolean; treasurer?: boolean; secretary?: boolean }): boolean => {
    const k = kindOf(code);
    if (!k) return false;
    return (!!roles.president && k.roles.includes('president')) || (!!roles.treasurer && k.roles.includes('treasurer'))
        || (!!roles.secretary && k.roles.includes('secretary'));
};

// ---- days ---------------------------------------------------------------------------------------------------------------------

const toDate = (day: string): Date => new Date(`${day}T00:00:00Z`);
const toDay = (d: Date): string => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => { const d = toDate(day); d.setUTCDate(d.getUTCDate() + n); return toDay(d); };

/** Easter Sunday of a Gregorian year (the anonymous algorithm; HrWorkdayShift computes the same). */
export const easterSunday = (y: number): string => {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const x = h + l - 7 * m + 114;
    return `${String(y)}-${String(Math.floor(x / 31)).padStart(2, '0')}-${String((x % 31) + 1).padStart(2, '0')}`;
};

/** The fixed public holidays (Zakon o blagdanima, spomendanima i neradnim danima, NN 110/19), as MM-DD. */
export const HR_FIXED_HOLIDAYS: readonly string[] = ['01-01', '01-06', '05-01', '05-30', '06-22', '08-05', '08-15', '11-01', '11-18', '12-25', '12-26'];

/** Not a working day in Croatia: Saturday, Sunday, a fixed holiday, Easter Monday, Corpus Christi (Easter + 60). */
export const isHrHoliday = (day: string): boolean => {
    const wd = toDate(day).getUTCDay();
    if (wd === 0 || wd === 6) return true;
    if (HR_FIXED_HOLIDAYS.includes(day.slice(5))) return true;
    const easter = easterSunday(Number(day.slice(0, 4)));
    return day === addDays(easter, 1) || day === addDays(easter, 60);
};

/** HrWorkdayShift: n = 0 -> the day itself if it is a working day, else the next one; n > 0 -> the n-th working day AFTER it. */
export const workdayShift = (day: string, n: number): string => {
    let left = Math.max(0, Math.floor(n));
    let d = left > 0 ? addDays(day, 1) : day;
    for (let guard = 0; guard < 400; guard++) {
        if (!isHrHoliday(d)) {
            if (left <= 1) return d;
            left -= 1;
        }
        d = addDays(d, 1);
    }
    return d;
};

/** The year's financial report: 31 December + 60 days, on a working day (2025's: 2.3.2026). */
export const annualReportDue = (year: number): string => workdayShift(addDays(`${String(year + 1)}-01-01`, 59), 0);
/** The volunteers' report: 31 March of the next year, on a working day. */
export const volunteersReportDue = (year: number): string => workdayShift(`${String(year + 1)}-03-31`, 0);
/** The Registar udruga: 60 days from the change (the law counts from the decision), on a working day. */
export const registryChangeDue = (changedOn: string): string => workdayShift(addDays(changedOn, 60), 0);
/** The RNO: the 7th working day after the change. */
export const rnoChangeDue = (changedOn: string): string => workdayShift(changedOn, 7);

/** A yearly calendar duty is raised from `lead` days before its due day, and only when it falls due on or after the club's start. */
export const yearlyRaised = (today: string, due: string, lead: number, clubCreated: string): boolean =>
    today >= addDays(due, -lead) && due >= clubCreated;

// ---- deciding -----------------------------------------------------------------------------------------------------------------

/** ClubObligationDecide's refusals after the access and the status guard, in its order (0 = it goes). */
export const decideRefusal = (o: { sensitive: Sensitive; statusNow: ObligationStatus }, status: string, reason: string, note: string): number => {
    const r = reason ?? '';
    const n = (note ?? '').trim();
    if (!['done', 'dismissed', 'open'].includes(status) || !['', ...OBLIGATION_REASONS].includes(r)
        || (status === 'open' && !['done', 'dismissed'].includes(o.statusNow))
        || (status !== 'open' && o.statusNow !== 'open')) return 117994;
    if (o.sensitive !== '' && status !== 'open' && (n !== '' || r === '')) return 117993;
    if (status === 'dismissed' && r === '' && n === '') return 117995;
    return 0;
};

/** Overdue: an open row whose due day has passed (no due day = never overdue, "now"). */
export const isOverdue = (status: string, due: string | null, today: string): boolean => status === 'open' && !!due && due < today;
/** Due soon (Danas, Pregled): open, with no due day or one within 30 days. */
export const isDueSoon = (status: string, due: string | null, today: string): boolean => status === 'open' && (!due || due <= addDays(today, 30));
