/**
 * VOLUNTEERS' RULES (task 83; PLAN §4.28) -- the twins of the procs (mysql/proc/Volunteers/), so the app and the console say what the
 * API will say before it is asked, and the yearly report's counting in one place. The law: Zakon o volonterstvu NN 58/07, 22/13, 84/21
 * (in force since 31 July 2021) and the Pravilnik o sadržaju izvješća o obavljenim uslugama ili aktivnostima organizatora volontiranja
 * NN 109/2021 (8 October 2021). Pure functions: no I/O, no clock (the day comes in).
 */

/** The age rule's codes (VolunteerAgeCheck, the same checks in the same order). */
export const AGE_CODES = {
    noBirth: 118310, noConsent: 118311, risk: 118312, abroad: 118313, notEducational: 118314, hours: 118315,
} as const;

export interface AgeRuleIn {
    /** The age on the action's first day (or today once it has begun); null = no birth date. */
    age: number | null;
    /** A full guardian's tap (MemberConsents 'volunteering') or the signed paper the board noted. */
    consent: boolean;
    higherRisk: boolean;
    educational: boolean;
    abroad: boolean;
    /** An adult of the club goes with the minors (abroad). */
    accompanied: boolean;
    /** The action's daily window, 'HH:MM' (null = not set). */
    startTime: string | null;
    endTime: string | null;
}

/** 'HH:MM' or 'HH:MM:SS' as minutes after midnight; null when it is not a time. */
export function minutesOfDay(t: string | null | undefined): number | null {
    const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(String(t ?? ''));
    if (!m) return null;
    const h = Number(m[1]); const min = Number(m[2]);
    if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
    return h * 60 + min;
}

/**
 * MAY THIS PERSON VOLUNTEER ON THIS ACTION BY AGE (čl. 12, 13)? 0 or the code:
 *   no birth date 118310; 18+ fine; a minor without the legal representative's written consent 118311 (čl. 12(1), 13(2));
 *   a minor on a higher-risk action 118312 (čl. 12(2), (5)); under 15 on an action that is not educational 118314 (čl. 13(1));
 *   abroad under 15, or 15-17 unaccompanied 118313 (čl. 12(5)); under 15 outside 06:00-23:00 or with no daily times 118315 (čl. 13(3)).
 */
export function ageRule(i: AgeRuleIn): number {
    if (i.age === null || !Number.isFinite(i.age)) return AGE_CODES.noBirth;
    if (i.age >= 18) return 0;
    if (!i.consent) return AGE_CODES.noConsent;
    if (i.higherRisk) return AGE_CODES.risk;
    if (i.age < 15 && !i.educational) return AGE_CODES.notEducational;
    if (i.abroad && (i.age < 15 || !i.accompanied)) return AGE_CODES.abroad;
    if (i.age < 15) {
        const from = minutesOfDay(i.startTime); const to = minutesOfDay(i.endTime);
        if (from === null || to === null || from < 6 * 60 || to > 23 * 60 || to <= from) return AGE_CODES.hours;
    }
    return 0;
}

/** The age in whole years on a day ('YYYY-MM-DD'); null without a birth date. */
export function ageOn(birth: string | null | undefined, day: string): number | null {
    const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(birth ?? ''));
    const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
    if (!b || !d) return null;
    let age = Number(d[1]) - Number(b[1]);
    if (Number(d[2]) < Number(b[2]) || (Number(d[2]) === Number(b[2]) && Number(d[3]) < Number(b[3]))) age--;
    return age;
}

/** WHY A WRITTEN CONTRACT IS REQUIRED (čl. 26(3)), in VolunteerSignupFill's order. Empty = an oral contract is enough. */
export const CONTRACT_REASONS = ['long', 'children', 'abroad', 'risk', 'foreign', 'asked'] as const;
export type ContractReason = (typeof CONTRACT_REASONS)[number];

export function contractReasons(a: { longTerm: boolean; withChildren: boolean; abroad: boolean; higherRisk: boolean }, v: { foreign: boolean; asked: boolean }): ContractReason[] {
    const out: ContractReason[] = [];
    if (a.longTerm) out.push('long');
    if (a.withChildren) out.push('children');
    if (a.abroad) out.push('abroad');
    if (a.higherRisk) out.push('risk');
    if (v.foreign) out.push('foreign');
    if (v.asked) out.push('asked');
    return out;
}

/** The proc's comma list as reasons (unknown words dropped). */
export function parseReasons(s: unknown): ContractReason[] {
    return (typeof s === 'string' ? s : '').split(',').map((x) => x.trim()).filter((x): x is ContractReason => (CONTRACT_REASONS as readonly string[]).includes(x));
}

/** The hours' codes (VolunteerHoursSave). */
export const HOURS_CODES = { bad: 118322, under15: 118315 } as const;
export const HOURS_MIN_MINUTES = 15;
export const HOURS_MAX_MINUTES = 16 * 60;
/** Zakon o volonterstvu čl. 11(2): at most 38 hours a week when volunteering lasts longer than three months -- a warning here. */
export const WEEK_WARN_MINUTES = 38 * 60;

/**
 * IS THIS HOURS ENTRY RIGHT? 0 or the code: the day inside the action's days and not after today, From < To on the same day, 15
 * minutes to 16 hours (118322); a child under 15 on that day only between 06:00 and 23:00 (118315, čl. 13(3)).
 */
export function hoursProblem(i: { day: string; from: string; to: string; startsOn: string; endsOn: string; today: string; under15: boolean }): number {
    const f = minutesOfDay(i.from); const t = minutesOfDay(i.to);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(i.day) || i.day > i.today || i.day < i.startsOn || i.day > i.endsOn || f === null || t === null) return HOURS_CODES.bad;
    const m = t - f;
    if (m < HOURS_MIN_MINUTES || m > HOURS_MAX_MINUTES) return HOURS_CODES.bad;
    if (i.under15 && (f < 6 * 60 || t > 23 * 60)) return HOURS_CODES.under15;
    return 0;
}

/** Minutes as "12 h 30 min" / "12 h" / "45 min" (hr and en read the same). */
export function hoursText(minutes: number): string {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    const h = Math.floor(m / 60); const r = m % 60;
    if (h === 0) return `${String(r)} min`;
    return r > 0 ? `${String(h)} h ${String(r)} min` : `${String(h)} h`;
}

// ================================================================================================================
// THE YEARLY REPORT (Pravilnik NN 109/2021, the form's section 2): the numbers it asks for, from ClubVolunteerReportGet's rows
// ================================================================================================================

/** The form's age groups (0-14 are "djeca u odgoju za volontiranje"). */
export const AGE_GROUPS = ['0-14', '15-17', '18-30', '31-45', '46-65', '66+'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number] | 'unknown';

export function ageGroup(age: number | null): AgeGroup {
    if (age === null || !Number.isFinite(age) || age < 0) return 'unknown';
    if (age <= 14) return '0-14';
    if (age <= 17) return '15-17';
    if (age <= 30) return '18-30';
    if (age <= 45) return '31-45';
    if (age <= 65) return '46-65';
    return '66+';
}

/** Where Croatian citizens volunteered: the form's regions ('hr' = in Croatia). */
export const REGIONS = ['hr', 'eu', 'europe', 'africa', 'asia', 'other'] as const;
export type Region = (typeof REGIONS)[number];
export const SERVICES = ['administrative', 'intellectual', 'social', 'physical', 'other'] as const;
export type Service = (typeof SERVICES)[number];
export const COST_KINDS = ['travel', 'lodging', 'food', 'training', 'other'] as const;
export type CostKind = (typeof COST_KINDS)[number];

export interface ReportPerson {
    VolunteerID: number;
    Sex: string;          // m | f | ''
    Age: number | null;   // on the first confirmed day in the year
    ForeignCitizen: number;
    LongTerm: number;
    Regions: string;      // 'hr,eu'
    Services: string;     // 'physical,social'
    Minutes: number;
}

export interface ReportNumbers {
    people: number;
    longTerm: number;
    women: number;
    men: number;
    sexUnknown: number;
    ages: Record<AgeGroup, number>;
    croatian: number;
    foreign: number;
    /** Croatian citizens by where they volunteered (a person in two regions counts in each). */
    regions: Record<Region, number>;
    /** People per kind of service (a person in two kinds counts in each). */
    services: Record<Service, number>;
    minutes: number;
    hours: number;
    programs: number;
    coordinators: number;
    confirmations: number;
    /** Euros, in cents, per kind and in total: only costs linked to a volunteer, not a storno. */
    costs: Record<CostKind, number> & { total: number };
}

const zeroOf = <K extends string>(keys: readonly K[]): Record<K, number> => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
const listOf = (s: unknown): string[] => (typeof s === 'string' ? s : '').split(',').map((x) => x.trim()).filter(Boolean);

/** COUNT THE FORM'S LINES from the proc's rows. */
export function reportNumbers(people: ReportPerson[], costs: { Kind: string; Cents: number }[], extra: { Programs: number; Coordinators: number; Confirmations: number }): ReportNumbers {
    const ages = { ...zeroOf(AGE_GROUPS), unknown: 0 } as Record<AgeGroup, number>;
    const regions = zeroOf(REGIONS);
    const services = zeroOf(SERVICES);
    let longTerm = 0, women = 0, men = 0, sexUnknown = 0, foreign = 0, minutes = 0;
    for (const p of people) {
        if (Number(p.LongTerm) === 1) longTerm++;
        if (p.Sex === 'f') women++; else if (p.Sex === 'm') men++; else sexUnknown++;
        ages[ageGroup(p.Age === null || p.Age === undefined ? null : Number(p.Age))]++;
        if (Number(p.ForeignCitizen) === 1) foreign++;
        else for (const r of new Set(listOf(p.Regions))) if ((REGIONS as readonly string[]).includes(r)) regions[r as Region]++;
        for (const s of new Set(listOf(p.Services))) if ((SERVICES as readonly string[]).includes(s)) services[s as Service]++;
        minutes += Math.max(0, Number(p.Minutes) || 0);
    }
    const c = zeroOf(COST_KINDS);
    for (const row of costs) if ((COST_KINDS as readonly string[]).includes(row.Kind)) c[row.Kind as CostKind] += Number(row.Cents) || 0;
    const total = COST_KINDS.reduce((s, k) => s + c[k], 0);
    return {
        people: people.length, longTerm, women, men, sexUnknown, ages, croatian: people.length - foreign, foreign, regions, services,
        minutes, hours: Math.round((minutes / 60) * 100) / 100,
        programs: Number(extra.Programs) || 0, coordinators: Number(extra.Coordinators) || 0, confirmations: Number(extra.Confirmations) || 0,
        costs: { ...c, total },
    };
}

/** Euros from cents with a comma, as the form is typed: 1234,50. */
export const eurText = (cents: number): string => (Math.round(Number(cents) || 0) / 100).toFixed(2).replace('.', ',');

/** The report's lines in the form's order: [the label's key, the value as typed]. The labels are the caller's (hr / en). */
export function reportLines(n: ReportNumbers): [string, string][] {
    return [
        ['people', String(n.people)],
        ['longTerm', String(n.longTerm)],
        ['women', String(n.women)],
        ['men', String(n.men)],
        ...(n.sexUnknown > 0 ? [['sexUnknown', String(n.sexUnknown)] as [string, string]] : []),
        ...AGE_GROUPS.map((g) => [`age.${g}`, String(n.ages[g])] as [string, string]),
        ...(n.ages.unknown > 0 ? [['age.unknown', String(n.ages.unknown)] as [string, string]] : []),
        ['croatian', String(n.croatian)],
        ['foreign', String(n.foreign)],
        ...REGIONS.map((r) => [`region.${r}`, String(n.regions[r])] as [string, string]),
        ['programs', String(n.programs)],
        ['coordinators', String(n.coordinators)],
        ['hours', String(n.hours).replace('.', ',')],
        ['confirmations', String(n.confirmations)],
        ['competences', '0'],
        ...COST_KINDS.map((k) => [`cost.${k}`, eurText(n.costs[k])] as [string, string]),
        ['cost.total', eurText(n.costs.total)],
        ...SERVICES.map((s) => [`service.${s}`, String(n.services[s])] as [string, string]),
    ];
}

/** The labels of reportLines, as the form says them (hr) and in English. */
export const REPORT_LABELS: Record<'hr' | 'en', Record<string, string>> = {
    hr: {
        people: 'Ukupan broj volontera', longTerm: 'od toga dugotrajno volontiranje', women: 'Ž', men: 'M', sexUnknown: 'spol nije upisan',
        'age.0-14': '0-14 (djeca u odgoju za volontiranje)', 'age.15-17': '15-17', 'age.18-30': '18-30', 'age.31-45': '31-45', 'age.46-65': '46-65',
        'age.66+': '66 i više', 'age.unknown': 'dob nije upisana', croatian: 'Državljani RH', foreign: 'Strani državljani',
        'region.hr': 'Hrvatski državljani: u RH', 'region.eu': 'Hrvatski državljani: EU osim RH', 'region.europe': 'Hrvatski državljani: Europa izvan EU',
        'region.africa': 'Hrvatski državljani: Afrika', 'region.asia': 'Hrvatski državljani: Azija', 'region.other': 'Hrvatski državljani: ostale regije',
        programs: 'Broj volonterskih programa (akcija)', coordinators: 'Broj koordinatora volontera', hours: 'Ukupan broj sati volontiranja',
        confirmations: 'Ukupan broj izdanih potvrda o volontiranju', competences: 'Ukupan broj izdanih potvrda o stečenim kompetencijama',
        'cost.travel': 'Troškovi: prijevoz (EUR)', 'cost.lodging': 'Troškovi: smještaj (EUR)', 'cost.food': 'Troškovi: prehrana (EUR)',
        'cost.training': 'Troškovi: edukacija (EUR)', 'cost.other': 'Troškovi: ostalo (EUR)', 'cost.total': 'Troškovi: ukupno (EUR)',
        'service.administrative': 'Administrativne usluge (broj volontera)', 'service.intellectual': 'Intelektualne usluge (broj volontera)',
        'service.social': 'Socijalne usluge (broj volontera)', 'service.physical': 'Fizički poslovi (broj volontera)', 'service.other': 'Drugo (broj volontera)',
    },
    en: {
        people: 'Volunteers in total', longTerm: 'of them long-term', women: 'Women', men: 'Men', sexUnknown: 'sex not entered',
        'age.0-14': '0-14 (children in education for volunteering)', 'age.15-17': '15-17', 'age.18-30': '18-30', 'age.31-45': '31-45', 'age.46-65': '46-65',
        'age.66+': '66 and over', 'age.unknown': 'age not entered', croatian: 'Croatian citizens', foreign: 'Foreign citizens',
        'region.hr': 'Croatian citizens: in Croatia', 'region.eu': 'Croatian citizens: EU outside Croatia', 'region.europe': 'Croatian citizens: Europe outside the EU',
        'region.africa': 'Croatian citizens: Africa', 'region.asia': 'Croatian citizens: Asia', 'region.other': 'Croatian citizens: other regions',
        programs: 'Volunteering programmes (actions)', coordinators: 'Volunteer coordinators', hours: 'Hours of volunteering in total',
        confirmations: 'Confirmations of volunteering issued', competences: 'Confirmations of competences issued',
        'cost.travel': 'Costs: travel (EUR)', 'cost.lodging': 'Costs: lodging (EUR)', 'cost.food': 'Costs: food (EUR)',
        'cost.training': 'Costs: training (EUR)', 'cost.other': 'Costs: other (EUR)', 'cost.total': 'Costs: total (EUR)',
        'service.administrative': 'Administrative services (volunteers)', 'service.intellectual': 'Intellectual services (volunteers)',
        'service.social': 'Social services (volunteers)', 'service.physical': 'Physical work (volunteers)', 'service.other': 'Other (volunteers)',
    },
};

const csvCell = (s: string): string => (/[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** THE REPORT AS CSV: "line;value" in the form's order, ';' (what a Croatian spreadsheet opens), a BOM for Excel. */
export function reportCsv(n: ReportNumbers, year: number, lang: 'hr' | 'en'): string {
    const labels = REPORT_LABELS[lang];
    const head = lang === 'en' ? ['Line', `Value ${String(year)}`] : ['Stavka', `Vrijednost ${String(year)}`];
    const rows = [head, ...reportLines(n).map(([k, v]) => [labels[k] ?? k, v])];
    return `\uFEFF${rows.map((r) => r.map(csvCell).join(';')).join('\r\n')}\r\n`;
}

/** The report's file name: volonteri-izvjesce-2027.csv / volunteers-report-2027.csv. */
export const reportFileName = (year: number, lang: 'hr' | 'en'): string => (lang === 'en' ? `volunteers-report-${String(year)}.csv` : `volonteri-izvjesce-${String(year)}.csv`);

/** The yearly report's reminder steps (VolunteerRemindersRun): from 1 March, and 7 days before the due day. */
export const REPORT_FIRST_DAY = '03-01';
export const REPORT_LAST_DAYS = 7;

/** The jobs worker's daily step: the volunteers' yearly report's reminder (volunteers.step.ts). */
export const VOLUNTEERS_STEP = 'volunteers';
/** 07:00 Zagreb: with the medical and background reminders, after the obligations list (06:00). */
export const VOLUNTEERS_HOUR = 7;

/** The scan of a signed contract: a PDF or a picture, 10 MB at most (ClubVolunteerContractSave says the same). */
export const CONTRACT_MAX_BYTES = 10 * 1024 * 1024;
/** Where the scans live (S3ReferencedKeysGet reads VolunteerSignups.ContractS3Key; storage's SWEPT_PREFIXES has the prefix). */
export const CONTRACT_PREFIX = 'volunteer-contracts/';
