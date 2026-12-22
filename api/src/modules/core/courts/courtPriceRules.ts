/**
 * COURT PRICES ON THE MEMBER'S ACCOUNT (PLAN §4.18 steps 11-16; task 71), in one readable place. THE PROCEDURES DECIDE
 * (mysql/proc/CourtPrices/, Courts/BookingCreate, BookingCancel); these pure functions
 * say the same thing for the DTOs, the screens and the specs:
 *   courtPrice          CourtPriceFill: what a booking costs -- its pieces, the rule of each, the sum
 *   priceRuleRefusal    ClubCourtPriceRuleSave's checks of one rule (118077)
 *   priceRuleClash      ClubCourtPriceRuleSave's overlap (118078): the rule it meets (ruleWord: how a refusal names it)
 *   settingsRefusal     ClubCourtPriceSettingsSave's checks (118079)
 *   lateCancelCents     BookingCancel: what a booking cancelled late still owes
 *   cancelBill          BookingCancel: BillCents after a cancel
 *   monthlyChargeName / bookingChargeName / noShowChargeName   the charge's PlanName (always Croatian, as the slips)
 *   overdueStops        BookingCreate's overdue stop (118080)
 * courtPrices.spec.ts reads the procs against this file; courtPrices.db.spec.ts runs CourtPriceFill against courtPrice on random
 * rules and bookings. THE APP'S TWIN of courtPrice is the library's (app/src/library/services/bookingsService.ts courtPrice): the
 * app's bookingView.test.ts runs it against this one, so the price the summary shows is the price that is frozen.
 */

/** Monday = bit 0 ... Sunday = bit 6 (MySQL's WEEKDAY(), CourtHours.Weekday, the calendar's RepeatDays). */
export const ALL_DAYS = 127;
/** The month's charge of a member (P3 of its reference); a booking's own and a no-show's take 9001..9999. */
export const COURT_PLAN_NO = 9000;
export const COURT_PLAN_MAX = 9999;
/** Fee plans stop below the courts' numbers (ClubFeePlanSave: 117604). */
export const FEE_PLAN_MAX = COURT_PLAN_NO - 1;
/** At most this much an hour (1 000,00 €), a no-show fee likewise; the stop at most 100 000,00 €. */
export const MAX_HOUR_CENTS = 100_000;
export const MAX_STOP_CENTS = 10_000_000;
export const MAX_DUE_DAYS = 90;
export const MAX_LABEL = 60;

export const BILLINGS = ['booking', 'monthly'] as const;
export type Billing = (typeof BILLINGS)[number];
export const LATE_CANCELS = ['none', 'half', 'all'] as const;
export type LateCancel = (typeof LATE_CANCELS)[number];

export interface PriceSettings {
    Billing: Billing; DueDays: number; LateCancel: LateCancel; NoShowCents: number; StopOverdueCents: number;
}
/** No row in CourtPriceSettings = these (CourtPriceSettingsRead between its PRICE-DEFAULTS markers). */
export const DEFAULT_PRICE_SETTINGS: PriceSettings = { Billing: 'booking', DueDays: 8, LateCancel: 'all', NoShowCents: 0, StopOverdueCents: 0 };

export interface PriceRule {
    RuleID: number;
    /** null = every court of the club */
    PlaceID: number | null;
    Label: string;
    Days: number;
    /** 'HH:MM' (or 'HH:MM:SS'), Zagreb's wall clock; ToTime at the latest '24:00' */
    FromTime: string;
    ToTime: string;
    /** 'YYYY-MM-DD' or null (open on that side) */
    FromDate: string | null;
    ToDate: string | null;
    MemberCents: number;
    GuestCents: number;
    LightsCents: number;
}

export interface PriceAsk {
    placeID: number;
    /** the court has lights (Places.Lights) */
    lights: boolean;
    /** 'YYYY-MM-DD' */
    day: string;
    /** minutes of the day, end at the latest 1440 */
    start: number;
    end: number;
    /** a guest plays (or the booking is for somebody who is not a member): the guest's price */
    guest: boolean;
}

export interface PriceLine {
    From: number; To: number; Minutes: number; PerHour: number; LightsPerHour: number; RuleID: number | null; Label: string;
}
export interface PriceAnswer { cents: number; lines: PriceLine[] }

/** '19:30' / '19:30:00' / '24:00' -> minutes of the day. */
export const toMinutes = (t: string): number => {
    const m = /^(\d{1,2}):(\d{2})/.exec(t);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
/** 1170 -> '19:30' (1440 -> '24:00'). */
export const fromMinutes = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
/** MySQL's WEEKDAY(): Monday 0 ... Sunday 6. */
export const weekdayOf = (day: string): number => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

/** The rules that count on that day for that court (CourtPriceFill's tmpPriceRules). */
const candidates = (rules: readonly PriceRule[], ask: PriceAsk): PriceRule[] => {
    const wd = weekdayOf(ask.day);
    return rules.filter((r) => ((r.Days >> wd) & 1) === 1
        && (r.FromDate === null || r.FromDate <= ask.day) && (r.ToDate === null || ask.day <= r.ToDate)
        && (r.PlaceID === null || r.PlaceID === ask.placeID)
        && toMinutes(r.ToTime) > toMinutes(r.FromTime));
};

/**
 * WHAT A BOOKING COSTS (CourtPriceFill is the same, step by step). The booking is cut at every edge of a rule that counts that day
 * (its weekday, its period, every court or this one); each piece takes THE COURT'S OWN RULE covering it, else THE CLUB'S, else none
 * (free); its price per hour is the guest's when a guest plays, else the member's, plus the lights' surcharge on a court with lights.
 * The sum of (per hour x minutes), divided by 60, rounded half up to the cent -- once, at the end.
 */
export function courtPrice(rules: readonly PriceRule[], ask: PriceAsk): PriceAnswer {
    if (!(ask.end > ask.start)) return { cents: 0, lines: [] };
    const cand = candidates(rules, ask);
    const cuts = new Set<number>([ask.start, ask.end]);
    for (const r of cand) {
        for (const m of [toMinutes(r.FromTime), toMinutes(r.ToTime)]) if (m > ask.start && m < ask.end) cuts.add(m);
    }
    const sorted = [...cuts].sort((a, b) => a - b);
    const lines: PriceLine[] = [];
    let num = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i];
        const b = sorted[i + 1];
        const pick = cand
            .filter((r) => toMinutes(r.FromTime) <= a && toMinutes(r.ToTime) >= b)
            .sort((x, y) => (x.PlaceID === null ? 1 : 0) - (y.PlaceID === null ? 1 : 0) || x.RuleID - y.RuleID)[0];
        const perHour = pick ? (ask.guest ? pick.GuestCents : pick.MemberCents) : 0;
        const lightsPerHour = pick && ask.lights ? pick.LightsCents : 0;
        num += (perHour + lightsPerHour) * (b - a);
        lines.push({ From: a, To: b, Minutes: b - a, PerHour: perHour, LightsPerHour: lightsPerHour, RuleID: pick ? pick.RuleID : null, Label: pick ? pick.Label : '' });
    }
    return { cents: Math.floor((num + 30) / 60), lines };
}

/** Is a date 'YYYY-MM-DD' a real day? */
const isDay = (d: string | null): boolean => d === null || (/^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))
    && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d);

/** ClubCourtPriceRuleSave's checks, in its order: 118077 (days, the window on the half hour, the dates, the amounts, the label). */
export function priceRuleRefusal(r: Omit<PriceRule, 'RuleID'>): number | null {
    const from = toMinutes(r.FromTime);
    const to = toMinutes(r.ToTime);
    if (!Number.isInteger(r.Days) || r.Days < 1 || r.Days > ALL_DAYS) return 118077;
    if (Number.isNaN(from) || Number.isNaN(to) || from % 30 !== 0 || to % 30 !== 0 || from < 0 || to > 1440 || to <= from) return 118077;
    if (!isDay(r.FromDate) || !isDay(r.ToDate) || (r.FromDate !== null && r.ToDate !== null && r.ToDate < r.FromDate)) return 118077;
    for (const c of [r.MemberCents, r.GuestCents, r.LightsCents]) if (!Number.isInteger(c) || c < 0 || c > MAX_HOUR_CENTS) return 118077;
    if (r.Label.length > MAX_LABEL) return 118077;
    return null;
}

/**
 * THE RULES OF ONE SCOPE NEVER OVERLAP: the first rule (by RuleID) of the same scope -- every court, or the same court -- that shares a
 * weekday, a minute of the day [From, To) and a day of the year (a missing date is open) with this one; null = none. The rule itself
 * (the same RuleID, when changed) is not counted.
 */
export function priceRuleClash(rules: readonly PriceRule[], r: PriceRule): PriceRule | null {
    const lo = (d: string | null): string => d ?? '0000-01-01';
    const hi = (d: string | null): string => d ?? '9999-12-31';
    return [...rules].sort((a, b) => a.RuleID - b.RuleID).find((o) => o.RuleID !== r.RuleID
        && o.PlaceID === r.PlaceID
        && (o.Days & r.Days) !== 0
        && toMinutes(o.FromTime) < toMinutes(r.ToTime) && toMinutes(r.FromTime) < toMinutes(o.ToTime)
        && lo(o.FromDate) <= hi(r.ToDate) && lo(r.FromDate) <= hi(o.ToDate)) ?? null;
}

/** How a refusal names a rule (118078's {{rule}}): its label, else its window ('18:00-24:00'), in any language. */
export const ruleWord = (r: Pick<PriceRule, 'Label' | 'FromTime' | 'ToTime'>): string =>
    r.Label.trim() !== '' ? r.Label.trim() : `${fromMinutes(toMinutes(r.FromTime))}-${fromMinutes(toMinutes(r.ToTime))}`;

/** ClubCourtPriceSettingsSave's checks: 118079. */
export function settingsRefusal(s: PriceSettings): number | null {
    if (!(BILLINGS as readonly string[]).includes(s.Billing) || !(LATE_CANCELS as readonly string[]).includes(s.LateCancel)) return 118079;
    if (!Number.isInteger(s.DueDays) || s.DueDays < 0 || s.DueDays > MAX_DUE_DAYS) return 118079;
    if (!Number.isInteger(s.NoShowCents) || s.NoShowCents < 0 || s.NoShowCents > MAX_HOUR_CENTS) return 118079;
    if (!Number.isInteger(s.StopOverdueCents) || s.StopOverdueCents < 0 || s.StopOverdueCents > MAX_STOP_CENTS) return 118079;
    return null;
}

/** What a booking cancelled late still owes by the club's rule: none 0, half the price rounded half up, all the price. */
export const lateCancelCents = (price: number, rule: LateCancel): number => (rule === 'none' ? 0 : rule === 'half' ? Math.floor((price + 1) / 2) : price);

/**
 * BillCents after a cancel (BookingCancel): in time (before the cancel window) nothing; late -- only the staff cancel late -- the
 * club's rule, unless the staff waive it (also every booking the club cancels for its own event or block: the clash card).
 */
export function cancelBill(o: { price: number; late: boolean; waive: boolean; rule: LateCancel }): number {
    if (!o.late || o.waive) return 0;
    return lateCancelCents(o.price, o.rule);
}

/** BookingCreate's overdue stop: a member (never staff) whose overdue charges are above the club's amount (0 = off). */
export const overdueStops = (o: { stopCents: number; overdueCents: number; staff: boolean }): boolean => !o.staff && o.stopCents > 0 && o.overdueCents > o.stopCents;

const MONTHS_HR = ['siječanj', 'veljača', 'ožujak', 'travanj', 'svibanj', 'lipanj', 'srpanj', 'kolovoz', 'rujan', 'listopad', 'studeni', 'prosinac'];
/** 360 -> '6', 450 -> '7,5', 425 -> '7,08' (the hours, as the charge's name says them). */
export const hoursWord = (minutes: number): string => {
    const h = Math.round((minutes / 60) * 100) / 100;
    return String(h).replace('.', ',');
};
/** The month's charge: 'Tereni, studeni 2026: 6 h'. */
export const monthlyChargeName = (period: string, minutes: number): string =>
    `Tereni, ${MONTHS_HR[Number(period.slice(4, 6)) - 1]} ${period.slice(0, 4)}: ${hoursWord(minutes)} h`.slice(0, 80);
/** One booking's charge: 'Teren 1, 12.11. 19:00-20:00' (+ ', kasno otkazano'). */
export const bookingChargeName = (court: string, startLocal: string, endLocal: string, late = false): string => {
    const d = startLocal.slice(0, 10);
    const head = `${court}, ${String(Number(d.slice(8, 10)))}.${String(Number(d.slice(5, 7)))}. ${startLocal.slice(11, 16)}-${endLocal.slice(11, 16) === '00:00' ? '24:00' : endLocal.slice(11, 16)}`;
    return `${head}${late ? ', kasno otkazano' : ''}`.slice(0, 80);
};
/** A no-show's fee: 'Nedolazak: Teren 1, 12.11. 19:00'. */
export const noShowChargeName = (court: string, startLocal: string): string => {
    const d = startLocal.slice(0, 10);
    return `Nedolazak: ${court}, ${String(Number(d.slice(8, 10)))}.${String(Number(d.slice(5, 7)))}. ${startLocal.slice(11, 16)}`.slice(0, 80);
};
