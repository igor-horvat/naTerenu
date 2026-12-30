/**
 * Moje › VOLONTIRANJE and one action (task 83; PLAN §4.28), pure so it can be tested (utils/__tests__/volunteerView.test.ts):
 *   - **Volontiranje** (screens/VolunteeringScreen): the legal representative's written consent waiting first (a minor of mine:
 *     "Privola za volontiranje: Dino" → the text, Pristajem · Ne pristajem; Zakon o volonterstvu čl. 12(1), 13(2)), the hours the
 *     action's leader entered for me or my child (Točno · Nije točno with a reason), the clubs' open actions, the actions I lead, my
 *     sign-ups, and the confirmations (Trebam potvrdu; the issued PDF);
 *   - **one action** (screens/VolunteerActionScreen): what, when, where, how many, what is expected, the leader, and WHEN THE CLUB
 *     WRITES A CONTRACT (čl. 26(3): long-term, with children, abroad, higher risk; a foreign citizen; asked); each person I may sign
 *     up with their state and, before asking the API, THE AGE RULE in the API's own words (`ageRule`, held to volunteerRules.ts by
 *     the test): 15-17 only with the written consent, under 15 only an educational action inside 06-23, never a higher-risk one;
 *     the sign-up a question per page; the leader's part: the volunteers, Prihvati · Odbij, the hours entered (Koji dan? Od? Do?).
 * WHO MAY DO WHAT IS THE API'S (VolunteeringMine, VolunteerActionMine, VolunteerSignUp, VolunteerHoursSave, ...): a screen offers
 * what arrived and shows the API's code. No contact, no OIB, no check's answer reaches these screens.
 */
import type {
    VolunteerActionFacts, VolunteerActionPerson, VolunteerContractReason, VolunteerLedHours, VolunteerLedRow, VolunteerLeading, VolunteerMyConfirmation,
    VolunteerMyHours, VolunteerMySignup, VolunteerPerson, VolunteerSignupStatus, VolunteerHoursStatus,
} from '@library/services/volunteersService';
import type { ToneKind, Toned } from './tone';

type Tr = (key: string, options?: Record<string, unknown>) => string;
export type Lang = 'hr' | 'en';
type Fact = readonly [label: string, value: string, tone?: ToneKind | null, testID?: string];

// ── the API's limits and codes (volunteerRules.ts, dto/volunteers.dto.ts; the test holds them equal) ─────────────────────

/** VolunteerAgeCheck's codes, in its order. */
export const AGE_CODES = { noBirth: 118310, noConsent: 118311, risk: 118312, abroad: 118313, notEducational: 118314, hours: 118315 } as const;
/** VolunteerHoursSave's. */
export const HOURS_CODES = { bad: 118322, under15: 118315 } as const;
export const HOURS_MIN_MINUTES = 15;
export const HOURS_MAX_MINUTES = 16 * 60;
/** A dispute's reason (VolunteerHoursConfirm: 3..300). */
export const DISPUTE_MIN = 3;
export const DISPUTE_MAX = 300;
export const CONTRACT_REASONS: readonly VolunteerContractReason[] = ['long', 'children', 'abroad', 'risk', 'foreign', 'asked'];

// ── days, times, hours ──────────────────────────────────────────────────────────────────────────────────────────────────

/** "12. 1. 2027." / "12/01/2027" ('YYYY-MM-DD'; '' for none). */
export const dayText = (iso: string | null | undefined, lang: Lang): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
    if (!m) return '';
    return lang === 'en' ? `${m[3]}/${m[2]}/${m[1]}` : `${Number(m[3])}. ${Number(m[2])}. ${m[1]}.`;
};
/** 'HH:MM' or 'HH:MM:SS' as minutes after midnight; null when it is not a time (the API's minutesOfDay). */
export function minutesOfDay(t: string | null | undefined): number | null {
    const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(String(t ?? ''));
    if (!m) return null;
    const h = Number(m[1]); const min = Number(m[2]);
    if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
    return h * 60 + min;
}
/** "3 h", "2 h 30 min", "45 min" (the API's hoursText: the same in hr and en). */
export function hoursText(minutes: number): string {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    const h = Math.floor(m / 60); const r = m % 60;
    if (h === 0) return `${String(r)} min`;
    return r > 0 ? `${String(h)} h ${String(r)} min` : `${String(h)} h`;
}
const clock = (t: string | null | undefined): string => (minutesOfDay(t) === null ? '' : String(t).slice(0, 5));
/** "12. 1. 2027. – 26. 1. 2027., 09:00–13:00" or one day "12. 1. 2027., 09:00–13:00". */
export function actionWhen(a: Pick<VolunteerActionFacts, 'StartsOn' | 'EndsOn' | 'StartTime' | 'EndTime'>, lang: Lang): string {
    const days = a.StartsOn === a.EndsOn ? dayText(a.StartsOn, lang) : `${dayText(a.StartsOn, lang)} – ${dayText(a.EndsOn, lang)}`;
    const from = clock(a.StartTime); const to = clock(a.EndTime);
    return from && to ? `${days}, ${from}–${to}` : days;
}
/** Today in Zagreb as 'YYYY-MM-DD' (en-CA writes it so). */
export const zagrebToday = (now: Date = new Date()): string =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

// ── names ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const fullName = (p: { Name: string; Surname: string }): string => `${p.Name ?? ''} ${p.Surname ?? ''}`.trim();
/** "Ja" for myself (my own record or my account), the name for a child. */
export const personLabel = (p: Pick<VolunteerPerson, 'Level' | 'Name' | 'Surname'>, t: Tr): string => (p.Level === 'own' ? t('volunteer.me') : fullName(p));

// ── THE AGE RULE (čl. 12, 13): the API's ageRule, the same checks in the same order ──────────────────────────────────────

export interface AgeRuleIn {
    age: number | null;
    consent: boolean;
    higherRisk: boolean;
    educational: boolean;
    abroad: boolean;
    accompanied: boolean;
    startTime: string | null;
    endTime: string | null;
}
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
/** A person's age code on an action; an account with no birth date the club knows (BirthKnown 0, no record) is asked it. */
export function ageCodeOn(p: Pick<VolunteerActionPerson, 'Age' | 'Consent'>, a: VolunteerActionFacts): number {
    return ageRule({
        age: p.Age === null || p.Age === undefined ? null : Number(p.Age), consent: Number(p.Consent) === 1,
        higherRisk: Number(a.HigherRisk) === 1, educational: Number(a.Educational) === 1, abroad: Number(a.Abroad) === 1,
        accompanied: Number(a.MinorsAccompanied) === 1, startTime: a.StartTime, endTime: a.EndTime,
    });
}
/** A minor whose consent is still missing: a full guardian gives it (the person's own account under 18 cannot: 117573). */
export const consentMissing = (p: Pick<VolunteerPerson, 'Age' | 'Consent' | 'MemberID'>): boolean =>
    (p.Age === null || p.Age === undefined ? Number(p.MemberID) > 0 : Number(p.Age) < 18) && Number(p.Consent) !== 1;

// ── the contract (čl. 26(3)) ────────────────────────────────────────────────────────────────────────────────────────────

/** Why a written contract is needed, in the API's order (contractReasons). */
export function contractReasons(a: Pick<VolunteerActionFacts, 'LongTerm' | 'WithChildren' | 'Abroad' | 'HigherRisk'>, v: { foreign: boolean; asked: boolean }): VolunteerContractReason[] {
    const out: VolunteerContractReason[] = [];
    if (Number(a.LongTerm) === 1) out.push('long');
    if (Number(a.WithChildren) === 1) out.push('children');
    if (Number(a.Abroad) === 1) out.push('abroad');
    if (Number(a.HigherRisk) === 1) out.push('risk');
    if (v.foreign) out.push('foreign');
    if (v.asked) out.push('asked');
    return out;
}
/** "Klub piše ugovor o volontiranju: dugotrajno volontiranje, rad s djecom." -- '' when an oral agreement is enough. */
export function contractLine(reasons: readonly VolunteerContractReason[], t: Tr): string {
    const r = reasons.filter((x) => CONTRACT_REASONS.includes(x));
    return r.length ? t('volunteer.contractLine', { reasons: r.map((x) => t(`volunteer.contractReason.${x}`)).join(', ') }) : '';
}

// ── states in words ─────────────────────────────────────────────────────────────────────────────────────────────────────

const SIGNUP_TONE: Record<VolunteerSignupStatus, ToneKind | null> = { signed: 'warn', accepted: 'good', declined: 'bad', withdrawn: null, removed: 'bad', cancelled: 'bad' };
export const signupWords = (s: VolunteerSignupStatus | '', t: Tr): Toned | null =>
    s ? { kind: SIGNUP_TONE[s] ?? 'warn', word: t(`volunteer.signup.${s}`) } : null;
const HOURS_TONE: Record<VolunteerHoursStatus, ToneKind> = { entered: 'warn', confirmed: 'good', disputed: 'bad' };
export const hoursWords = (s: VolunteerHoursStatus, t: Tr): Toned => ({ kind: HOURS_TONE[s] ?? 'warn', word: t(`volunteer.hours.${s}`) });
/** "Treba još 6" / "Popunjeno" / "Zatvoreno" / "Otkazano". */
export function spotsWords(a: Pick<VolunteerActionFacts, 'Needed' | 'Accepted' | 'Status'>, t: Tr): Toned {
    if (a.Status === 'cancelled') return { kind: 'bad', word: t('volunteer.cancelled') };
    if (a.Status === 'closed') return { kind: 'warn', word: t('volunteer.closed') };
    const needed = Number(a.Needed) || 0; const left = needed - (Number(a.Accepted) || 0);
    if (needed > 0 && left <= 0) return { kind: 'good', word: t('volunteer.full') };
    return needed > 0 ? { kind: 'notice', word: t('volunteer.spotsLeft', { count: left }) } : { kind: 'notice', word: t('volunteer.open') };
}

// ── Volontiranje: the list ──────────────────────────────────────────────────────────────────────────────────────────────

export interface RowView { title: string; line: string; value: string; tone: ToneKind | null }

/** The consents waiting (a minor of mine, the text arrived only for the full guardian). */
export const consentsWaiting = (people: readonly VolunteerPerson[]): VolunteerPerson[] =>
    people.filter((p) => p.Level === 'full' && p.consent !== null && consentMissing(p));
export const consentRow = (p: VolunteerPerson, t: Tr): RowView => ({
    title: t('volunteer.consentRow', { name: fullName(p) }), line: p.ClubName, value: t('volunteer.consentWaits'), tone: 'warn',
});
/** The hours waiting for my answer, the leader's entries first (the API's order). */
export const hoursWaiting = (hours: readonly VolunteerMyHours[]): VolunteerMyHours[] => hours.filter((h) => h.Status === 'entered');
/** "Potvrdite sate: Uređenje igrališta" · "12. 1. 2027., 09:00–12:00 · Dino Marić" · "3 h". */
export function hoursRow(h: VolunteerMyHours, who: string, t: Tr, lang: Lang): RowView {
    const w = hoursWords(h.Status, t);
    return {
        title: h.Status === 'entered' ? t('volunteer.hoursToConfirm', { title: h.Title }) : h.Title,
        line: [`${dayText(h.Day, lang)}, ${clock(h.FromTime)}–${clock(h.ToTime)}`, who].filter(Boolean).join(' · '),
        value: h.Status === 'entered' ? hoursText(h.Minutes) : `${hoursText(h.Minutes)} · ${w.word}`, tone: w.kind,
    };
}
export const hoursFacts = (h: VolunteerMyHours, who: string, t: Tr, lang: Lang): Fact[] => ([
    [t('volunteer.factAction'), h.Title],
    [t('volunteer.factWho'), who],
    [t('volunteer.factDay'), dayText(h.Day, lang)],
    [t('volunteer.factTime'), `${clock(h.FromTime)}–${clock(h.ToTime)}`],
    [t('volunteer.factEnteredBy'), h.EnteredByName],
] as Fact[]).filter(([, v]) => v !== '');
/** The dispute's reason as the button's reason, or null when it may go. */
export function disputeReason(text: string, t: Tr): string | null {
    const n = text.trim().length;
    if (n < DISPUTE_MIN) return t('volunteer.disputeShort', { min: DISPUTE_MIN });
    if (n > DISPUTE_MAX) return t('volunteer.disputeLong', { max: DISPUTE_MAX });
    return null;
}
export function actionRow(a: VolunteerActionFacts, t: Tr, lang: Lang): RowView {
    const w = spotsWords(a, t);
    return { title: a.Title, line: [a.ClubName, actionWhen(a, lang), a.Place].filter(Boolean).join(' · '), value: w.word, tone: w.kind };
}
export function leadingRow(a: VolunteerLeading, t: Tr, lang: Lang): RowView {
    const open = Number(a.HoursOpen) || 0;
    return {
        title: a.Title, line: [a.ClubName, actionWhen({ StartsOn: a.StartsOn, EndsOn: a.EndsOn, StartTime: null, EndTime: null }, lang)].filter(Boolean).join(' · '),
        value: open > 0 ? t('volunteer.hoursOpen', { count: open }) : t('volunteer.acceptedCount', { count: Number(a.Accepted) || 0 }),
        tone: open > 0 ? 'warn' : null,
    };
}
export function signupRow(s: VolunteerMySignup, who: string, t: Tr, lang: Lang): RowView {
    const w = signupWords(s.Status, t);
    const minutes = Number(s.Minutes) || 0;
    return {
        title: s.Title, line: [who, actionWhen({ StartsOn: s.StartsOn, EndsOn: s.EndsOn, StartTime: null, EndTime: null }, lang), minutes ? hoursText(minutes) : ''].filter(Boolean).join(' · '),
        value: w?.word ?? '', tone: w?.kind ?? null,
    };
}
/** Who a volunteer row is (VolunteerID → "Ja" / the child's name), from the people I may act for. */
export function whoOf(people: readonly VolunteerPerson[], t: Tr): Map<number, string> {
    const m = new Map<number, string>();
    for (const p of people) if (Number(p.VolunteerID) > 0 && !m.has(p.VolunteerID)) m.set(p.VolunteerID, personLabel(p, t));
    return m;
}
/** The people who may ask for a confirmation: confirmed hours (any sign-up's) and no request waiting. */
export function confirmationAskable(people: readonly VolunteerPerson[], signups: readonly VolunteerMySignup[], confirmations: readonly VolunteerMyConfirmation[]): VolunteerPerson[] {
    const seen = new Set<number>();
    return people.filter((p) => {
        const v = Number(p.VolunteerID);
        if (!v || seen.has(v)) return false;
        seen.add(v);
        const minutes = signups.filter((s) => s.VolunteerID === v).reduce((n, s) => n + (Number(s.Minutes) || 0), 0);
        return minutes > 0 && !confirmations.some((c) => c.VolunteerID === v && c.Status === 'asked');
    });
}
export function confirmationRow(c: VolunteerMyConfirmation, who: string, t: Tr, lang: Lang): RowView {
    const period = c.FromDay && c.ToDay ? `${dayText(c.FromDay, lang)} – ${dayText(c.ToDay, lang)}` : t('volunteer.allSoFar');
    return c.Status === 'issued'
        ? { title: t('volunteer.confirmationIssued', { name: who }), line: [period, hoursText(c.Minutes), dayText(c.IssuedOn, lang)].filter(Boolean).join(' · '), value: t('volunteer.pdf'), tone: 'good' }
        : { title: t('volunteer.confirmationAsked', { name: who }), line: [period, dayText(c.AskedOn, lang)].filter(Boolean).join(' · '), value: t('volunteer.confirmationWaits'), tone: 'warn' };
}
export const volunteeringEmpty = (loaded: boolean, n: number, t: Tr): string => (loaded && n === 0 ? t('volunteer.none') : '');

// ── one action ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export function actionFacts(a: VolunteerActionFacts, t: Tr, lang: Lang): Fact[] {
    const yes = (x: number | undefined) => Number(x) === 1;
    const marks = [
        yes(a.LongTerm) ? t('volunteer.mark.long') : '', yes(a.WithChildren) ? t('volunteer.mark.children') : '',
        yes(a.Abroad) ? t('volunteer.mark.abroad') : '', yes(a.HigherRisk) ? t('volunteer.mark.risk') : '',
        yes(a.Educational) ? t('volunteer.mark.educational') : '',
    ].filter(Boolean).join(', ');
    const needed = Number(a.Needed) || 0;
    return ([
        [t('volunteer.factClub'), a.ClubName],
        [t('volunteer.factWhen'), actionWhen(a, lang)],
        [t('volunteer.factPlace'), a.Place],
        [t('volunteer.factWhat'), a.What],
        [t('volunteer.factExpected'), a.Expected],
        [t('volunteer.factPeople'), needed > 0 ? t('volunteer.peopleOf', { accepted: Number(a.Accepted) || 0, needed }) : String(Number(a.Accepted) || 0)],
        [t('volunteer.factLeader'), a.LeaderName],
        [t('volunteer.factService'), t(`volunteer.service.${a.Service}`)],
        [t('volunteer.factMarks'), marks],
    ] as Fact[]).filter(([, v]) => v !== '');
}

/** What a person's row on the action offers: sign up, withdraw, give the consent, the contract's PDF, or nothing (and why). */
export type PersonAction = 'signUp' | 'withdraw' | 'consent' | null;
export interface PersonView extends RowView { action: PersonAction; ageCode: number; contract: boolean }

export function personView(p: VolunteerActionPerson, a: VolunteerActionFacts, t: Tr): PersonView {
    const name = p.Level === 'own' ? t('volunteer.me') : fullName(p);
    const w = signupWords(p.Status, t);
    const live = p.Status === 'signed' || p.Status === 'accepted';
    const reasons = contractReasons(a, { foreign: Number(p.ForeignCitizen) === 1, asked: Number(p.WantsContract) === 1 });
    if (p.Status) {
        const line = [p.DecideNote, Number(p.Minutes) ? t('volunteer.confirmedHours', { hours: hoursText(p.Minutes) }) : ''].filter(Boolean).join(' · ');
        return { title: name, line, value: w?.word ?? '', tone: w?.kind ?? null, action: live && a.Status !== 'cancelled' ? 'withdraw' : null, ageCode: 0, contract: live && reasons.length > 0 };
    }
    if (a.Status !== 'open') return { title: name, line: '', value: t('volunteer.notOpen'), tone: null, action: null, ageCode: 0, contract: false };
    // a minor: the written consent first (a full guardian gives it here; the minor's own account cannot)
    const minor = p.Age === null || p.Age === undefined ? Number(p.MemberID) > 0 : Number(p.Age) < 18;
    if (minor && Number(p.Consent) !== 1) {
        return p.Level === 'full'
            ? { title: name, line: t('volunteer.consentFirst'), value: t('volunteer.consentWaits'), tone: 'warn', action: 'consent', ageCode: AGE_CODES.noConsent, contract: false }
            : { title: name, line: t('volunteer.consentByParent'), value: t('volunteer.cannot'), tone: 'bad', action: null, ageCode: AGE_CODES.noConsent, contract: false };
    }
    // no birth date the club knows: an account (no record) is asked it on the sign-up; a record's missing one is the club's to fill
    if ((p.Age === null || p.Age === undefined) && Number(p.MemberID) === 0) return { title: name, line: '', value: t('volunteer.canSignUp'), tone: 'good', action: 'signUp', ageCode: 0, contract: false };
    const code = ageCodeOn(p, a);
    if (code) return { title: name, line: t(`volunteer.age.${code}`), value: t('volunteer.cannot'), tone: 'bad', action: null, ageCode: code, contract: false };
    return { title: name, line: '', value: t('volunteer.canSignUp'), tone: 'good', action: 'signUp', ageCode: 0, contract: false };
}

/** The sign-up's questions in order, for one person (one per page): the birth date and the sex only for an account the club has no
 *  record of, the citizenship the first time in that club, the contract's wish only when no reason makes one required anyway. */
export type SignStep = 'birth' | 'sex' | 'foreign' | 'contract' | 'ask';
export function signSteps(p: Pick<VolunteerActionPerson, 'MemberID' | 'VolunteerID' | 'BirthKnown'>, a: VolunteerActionFacts): SignStep[] {
    const steps: SignStep[] = [];
    const account = Number(p.MemberID) === 0;
    if (account && Number(p.BirthKnown) !== 1) steps.push('birth');
    if (account && Number(p.VolunteerID) === 0) steps.push('sex');
    if (Number(p.VolunteerID) === 0) steps.push('foreign');
    if (contractReasons(a, { foreign: false, asked: false }).length === 0) steps.push('contract');
    steps.push('ask');
    return steps;
}

export interface SignDraft { birth: string | null; sex: '' | 'm' | 'f' | null; foreign: 0 | 1 | null; wants: 0 | 1 }
export const EMPTY_DRAFT: SignDraft = { birth: null, sex: null, foreign: null, wants: 0 };
/** The body of POST /volunteering/actions/:id/sign-up from the draft (a question not asked is not sent). */
export function signUpBody(p: Pick<VolunteerActionPerson, 'MemberID'>, d: SignDraft): { MemberID: number; BirthDate?: string; Sex?: '' | 'm' | 'f'; ForeignCitizen?: 0 | 1; WantsContract: 0 | 1 } {
    return {
        MemberID: Number(p.MemberID) || 0,
        ...(d.birth ? { BirthDate: d.birth } : {}),
        ...(d.sex !== null ? { Sex: d.sex } : {}),
        ...(d.foreign !== null ? { ForeignCitizen: d.foreign } : {}),
        WantsContract: d.wants,
    };
}
/** "Prijaviti Dino Marić na Uređenje igrališta?" and what follows, in words. */
export function signAskBody(name: string, a: VolunteerActionFacts, d: SignDraft, t: Tr, lang: Lang): string {
    const reasons = contractReasons(a, { foreign: d.foreign === 1, asked: d.wants === 1 });
    return [
        t('volunteer.signAskWhat', { name, title: a.Title, when: actionWhen(a, lang) }),
        t('volunteer.signAskNext'),
        contractLine(reasons, t),
    ].filter(Boolean).join('\n\n');
}

// ── the leader's part ───────────────────────────────────────────────────────────────────────────────────────────────────

export function ledRow(v: VolunteerLedRow, t: Tr): RowView {
    const w = signupWords(v.Status, t);
    return { title: fullName(v), line: [Number(v.Under15) === 1 ? t('volunteer.under15') : '', Number(v.Minutes) ? hoursText(v.Minutes) : ''].filter(Boolean).join(' · '), value: w?.word ?? '', tone: w?.kind ?? null };
}
export function ledHoursRow(h: VolunteerLedHours, t: Tr, lang: Lang): RowView {
    const w = hoursWords(h.Status, t);
    return { title: `${dayText(h.Day, lang)}, ${clock(h.FromTime)}–${clock(h.ToTime)}`, line: h.Status === 'disputed' ? h.DisputeReason : '', value: `${hoursText(h.Minutes)} · ${w.word}`, tone: w.kind };
}
/** THE HOURS' CHECK before saving (the API's hoursProblem): 0 or the code, its words `volunteer.hoursWhy.<code>`. */
export function hoursProblem(i: { day: string; from: string; to: string; startsOn: string; endsOn: string; today: string; under15: boolean }): number {
    const f = minutesOfDay(i.from); const to = minutesOfDay(i.to);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(i.day) || i.day > i.today || i.day < i.startsOn || i.day > i.endsOn || f === null || to === null) return HOURS_CODES.bad;
    const m = to - f;
    if (m < HOURS_MIN_MINUTES || m > HOURS_MAX_MINUTES) return HOURS_CODES.bad;
    if (i.under15 && (f < 6 * 60 || to > 23 * 60)) return HOURS_CODES.under15;
    return 0;
}
/** The last day hours may be entered for: the action's end or today, whichever is earlier. */
export const lastHoursDay = (endsOn: string, today: string): string => (endsOn < today ? endsOn : today);
/** The minutes between two clocks ('' when not a time or not after). */
export const spanMinutes = (from: string, to: string): number => {
    const f = minutesOfDay(from); const x = minutesOfDay(to);
    return f === null || x === null || x <= f ? 0 : x - f;
};

// ── what each page explains ─────────────────────────────────────────────────────────────────────────────────────────────

export const VOLUNTEERING_WHAT_IS: readonly string[] = ['app:volunteer.whatIs1', 'app:volunteer.whatIs2', 'app:volunteer.whatIs3'];
export const ACTION_WHAT_IS: readonly string[] = ['app:volunteer.whatIsAction1', 'app:volunteer.whatIsAction2', 'app:volunteer.whatIs3'];
