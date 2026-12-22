import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * COURTS AND THE BOOKING CALENDAR (Tereni, Rezerviraj teren; api/src/modules/core/courts/; PLAN §4.18; task 70):
 *   * the members' side: `options()` -- the clubs where I may book (the feature on) and for whom (own record, my children);
 *     `day(clubID, date)` -- the day's sheet: the courts with the day's hours, what takes them (others' bookings as "zauzeto"
 *     unless the club shows names), the rules; `create(clubID, …)`; `mine(from, to)` -- Raspored and Početna; `get(id)` --
 *     a booking's page with `my.CanCancel` / `my.TooLate` and the club's contact; `cancel(id, reason)`.
 *   * the club's side (the board and the coaches): `day` with names, `create` for anyone, `cancel` with a reason,
 *     `cancelMany` (the clash warning's "Otkaži rezervacije"), `clubList` (the console's Rezervacije), `players` (names only);
 *     the settings (the president and the secretary): `courts`, `courtSave`, `rulesSave`, `periodSave` / `periodDelete`;
 *     blocks (the board): `blockAdd` (answers the bookings already under it), `blockRemove`.
 *   * THE PRICES (task 71; PLAN §4.18 steps 11-16): `day` carries the club's `priceRules` and `my.PricesOn`, so the summary shows
 *     the price before Rezerviraj (`courtPrice` below, THE API'S OWN RULE copied: api/src/modules/core/courts/courtPriceRules.ts,
 *     held together by the app's bookingView.test.ts); the API prices again and FREEZES it on the booking (`create` answers it).
 *     The president and the treasurer: `prices`, `priceSave` / `priceDelete`, `priceSettings`, `chargesRun` (the month's charges);
 *     staff: `noShow`; a late cancel by staff may `waive` the club's rule.
 * TIMES are ZAGREB'S WALL CLOCK ('YYYY-MM-DD HH:MM': show them as they are), `StartUtc` / `EndUtc` instants (ISO, 'Z').
 * THE API DECIDES who may book, for whom, when and which court: a screen offers what arrived and shows the API's code.
 */
export const SURFACES = ['clay', 'hard', 'grass', 'artificial', 'carpet', 'other'] as const;
export type Surface = (typeof SURFACES)[number];
export type BookingStatus = 'booked' | 'cancelled';
export type BookingLevel = 'own' | 'full' | 'helper' | '';
/** task 72: 'lesson' = a coach's lesson time on the court (its slot holds the court, booked or not). */
export type BusyKind = 'booking' | 'event' | 'block' | 'lesson';
/** Monday = bit 0 ... Sunday = bit 6 (as the calendar's RepeatDays). */
export const COURT_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

// ── the prices (task 71): THE API'S RULE, copied from api/src/modules/core/courts/courtPriceRules.ts ──────────────────────────

export type CourtBilling = 'booking' | 'monthly';
export type LateCancelRule = 'none' | 'half' | 'all';
export interface CourtPriceSettings { Billing: CourtBilling; DueDays: number; LateCancel: LateCancelRule; NoShowCents: number; StopOverdueCents: number }
export const DEFAULT_PRICE_SETTINGS: CourtPriceSettings = { Billing: 'booking', DueDays: 8, LateCancel: 'all', NoShowCents: 0, StopOverdueCents: 0 };
/** At most this much an hour (1 000,00 €), a no-show fee likewise; the stop at most 100 000,00 €; the days to pay at most 90. */
export const MAX_HOUR_CENTS = 100_000;
export const MAX_STOP_CENTS = 10_000_000;
export const MAX_DUE_DAYS = 90;
export const MAX_PRICE_LABEL = 60;

export interface CourtPriceRule {
    RuleID: number;
    /** null = every court of the club */
    PlaceID: number | null;
    Label: string;
    /** Monday = bit 0 ... Sunday = bit 6 */
    Days: number;
    /** 'HH:MM', the end at the latest '24:00' */
    FromTime: string;
    ToTime: string;
    /** 'YYYY-MM-DD' or null (open on that side) */
    FromDate: string | null;
    ToDate: string | null;
    MemberCents: number;
    GuestCents: number;
    LightsCents: number;
}
export interface CourtPriceAsk { placeID: number; lights: boolean; day: string; start: number; end: number; guest: boolean }
export interface CourtPriceLine { From: number; To: number; Minutes: number; PerHour: number; LightsPerHour: number; RuleID: number | null; Label: string }

const priceMinutes = (t: string): number => {
    const m = /^(\d{1,2}):(\d{2})/.exec(t);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
const weekdayOfDay = (day: string): number => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * WHAT A BOOKING COSTS -- courtPriceRules.ts' `courtPrice`, step by step (CourtPriceFill is the same in SQL): the booking cut at every
 * edge of a rule that counts that day (its weekday, its period, every court or this one); each piece the court's own rule, else the
 * club's, else free; the guest's price per hour when a guest plays, else the member's, + the lights' on a court with lights; the sum of
 * (per hour x minutes) / 60, rounded half up once at the end.
 */
export function courtPrice(rules: readonly CourtPriceRule[], ask: CourtPriceAsk): { cents: number; lines: CourtPriceLine[] } {
    if (!(ask.end > ask.start)) return { cents: 0, lines: [] };
    const wd = weekdayOfDay(ask.day);
    const cand = rules.filter((r) => ((Number(r.Days) >> wd) & 1) === 1
        && (r.FromDate === null || r.FromDate <= ask.day) && (r.ToDate === null || ask.day <= r.ToDate)
        && (r.PlaceID === null || Number(r.PlaceID) === ask.placeID)
        && priceMinutes(r.ToTime) > priceMinutes(r.FromTime));
    const cuts = new Set<number>([ask.start, ask.end]);
    for (const r of cand) {
        for (const m of [priceMinutes(r.FromTime), priceMinutes(r.ToTime)]) if (m > ask.start && m < ask.end) cuts.add(m);
    }
    const sorted = [...cuts].sort((a, b) => a - b);
    const lines: CourtPriceLine[] = [];
    let num = 0;
    for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i];
        const b = sorted[i + 1];
        const pick = cand
            .filter((r) => priceMinutes(r.FromTime) <= a && priceMinutes(r.ToTime) >= b)
            .sort((x, y) => (x.PlaceID === null ? 1 : 0) - (y.PlaceID === null ? 1 : 0) || x.RuleID - y.RuleID)[0];
        const perHour = pick ? Number(ask.guest ? pick.GuestCents : pick.MemberCents) : 0;
        const lightsPerHour = pick && ask.lights ? Number(pick.LightsCents) : 0;
        num += (perHour + lightsPerHour) * (b - a);
        lines.push({ From: a, To: b, Minutes: b - a, PerHour: perHour, LightsPerHour: lightsPerHour, RuleID: pick ? pick.RuleID : null, Label: pick ? pick.Label : '' });
    }
    return { cents: Math.floor((num + 30) / 60), lines };
}

/** The rules as the API sends them (numbers may come as strings, a missing PlaceID as null). */
export const priceRulesOf = (rows: readonly Partial<Record<keyof CourtPriceRule, unknown>>[] | undefined): CourtPriceRule[] => (rows ?? []).map((r) => ({
    RuleID: Number(r.RuleID), PlaceID: r.PlaceID === null || r.PlaceID === undefined || Number(r.PlaceID) === 0 ? null : Number(r.PlaceID),
    Label: String(r.Label ?? ''), Days: Number(r.Days), FromTime: String(r.FromTime ?? ''), ToTime: String(r.ToTime ?? ''),
    FromDate: r.FromDate ? String(r.FromDate) : null, ToDate: r.ToDate ? String(r.ToDate) : null,
    MemberCents: Number(r.MemberCents ?? 0), GuestCents: Number(r.GuestCents ?? 0), LightsCents: Number(r.LightsCents ?? 0),
}));

/** A court charge of a booking: its own, the month's, or a no-show's fee (IncomeType 'court', always Croatian names). */
export interface BookingCharge {
    ChargeID: number; For: 'booking' | 'month' | 'noShow'; PlanName: string; AmountCents: number; PaidCents: number;
    Status: 'open' | 'partly' | 'paid' | 'cancelled' | 'written_off'; DueDate: string; Reference: string | null;
}

export interface CourtRules {
    SlotMinutes: number; MinMinutes: number; MaxMinutes: number; DaysAhead: number; MaxOpen: number; CancelHours: number; MembersSeeNames: number;
}

export interface MyBookingRow {
    BookingID: number; ClubID: number; ClubName: string; PlaceID: number; Court: string; Day: string; StartLocal: string; EndLocal: string;
    StartUtc: string; EndUtc: string; ForMemberID: number | null; PersonID: number; ForName: string; BookedByMe: number; Level: BookingLevel; Status: BookingStatus;
    CancelReason: string; CancelUntil: string; CanCancel: number;
}

export interface BookingClubOption { ClubID: number; ClubName: string; Status: string; Staff: number; MembersSeeList: number }
export interface BookingMemberOption { ClubID: number; MemberID: number; Name: string; Surname: string; Level: 'own' | 'full' }
export interface BookingOptionsAnswer { clubs: BookingClubOption[]; members: BookingMemberOption[] }

export interface BookingDetail {
    booking: {
        BookingID: number; ClubID: number; PlaceID: number; Court: string; StartLocal: string; EndLocal: string; StartUtc: string;
        ForMemberID: number | null; ForName: string; BookedByName: string; BookedByMe: number; Source: 'member' | 'staff'; Status: BookingStatus;
        CancelledAt: string | null; CancelledBy: '' | 'booker' | 'staff'; CancelledByName: string; CancelReason: string;
        /** task 71: the price frozen when it was booked (Priced 0 = before the prices, or the feature off), what it owes now */
        Priced?: number; PriceCents?: number; PriceGuest?: number; PriceLines?: CourtPriceLine[] | null; BillCents?: number; CancelLate?: number;
        NoShow?: number; NoShowAt?: string | null; NoShowByName?: string;
    };
    players: Array<{ Ord: number; MemberID: number | null; Name: string; Guest: number }>;
    my: {
        Staff: number; Mine: number; Level: BookingLevel; CancelUntil: string; CancelHours: number; CanCancel: number; TooLate: number; Over: number;
        /** task 71: prices on in this club; how it bills; the late rule; staff: a cancel now is late, Nije došao offered, the fee */
        PricesOn?: number; Billing?: CourtBilling; LateCancel?: LateCancelRule; CancelLate?: number; CanNoShow?: number; NoShowCents?: number;
    };
    club: { ClubID: number; ClubName: string; ContactPhone: string | null; ContactEmail: string | null };
    /** task 71: its charges (the booker's own, a guardian, the president and the treasurer) */
    charges?: BookingCharge[];
}

export interface CourtDayMy extends CourtRules {
    ClubID: number; ClubName: string; ClubStatus: string; Staff: number; CanBlock: number; Day: string; Now: string; MembersSeeList: number; LastDay: string;
    /** task 71: prices on; how it bills; the late rule; the no-show fee (staff); the overdue stop (0 = off); the fiscal notice (staff) */
    PricesOn?: number; Billing?: CourtBilling; DueDays?: number; LateCancel?: LateCancelRule; NoShowCents?: number; StopOverdueCents?: number; FiscalNotice?: number;
}
export interface CourtDayCourt {
    PlaceID: number; Name: string; Surface: Surface | ''; Indoor: number; Lights: number; Bookable: number; Sports: string | null;
    OpensAt: string | null; ClosesAt: string | null; PeriodName: string | null;
}
export interface CourtBusyRow {
    PlaceID: number; StartLocal: string; EndLocal: string; Kind: BusyKind;
    /** A booking's id for staff and for my own; 0 for another member's. */
    RefID: number; Mine: number; EventKind: string;
    /** A booking's "for whom" (staff, mine, or when the club shows names), an event's title (staff), a block's reason; else ''. */
    Title: string; Players: string; Source: '' | 'member' | 'staff';
    /** task 71: the frozen price (staff and my own), the no-show mark (staff) */
    Priced?: number; PriceCents?: number; NoShow?: number;
}
export interface CourtDayMember {
    MemberID: number; Name: string; Surname: string; Level: 'own' | 'full'; OpenCount: number;
    /** task 71: what it owes past its due date (only while the club stops at an amount) and whether that stops a booking now */
    OverdueCents?: number; Stopped?: number;
}
export interface CourtDayAnswer { my: CourtDayMy; courts: CourtDayCourt[]; busy: CourtBusyRow[]; mine: CourtDayMember[]; priceRules?: CourtPriceRule[] }

export interface CourtRow {
    PlaceID: number; Name: string; Address: string; Surface: Surface | ''; Indoor: number; Lights: number; Bookable: number; Active: number;
    /** '3,7' */
    SectionIDs: string | null;
}
export interface CourtPeriodRow { PeriodID: number; PlaceID: number | null; Name: string; FromDate: string; ToDate: string; Current: number }
export interface CourtHoursRow { PeriodID: number; Weekday: number; OpensAt: string; ClosesAt: string }
export interface CourtBlockRow {
    BlockID: number; PlaceID: number | null; Court: string; Reason: string; StartLocal: string; EndLocal: string; RepeatDays: number; RepeatUntil: string | null;
}
export interface ClubCourtsAnswer {
    my: { ClubID: number; CanEdit: number; CanBlock: number; ClubStatus: string; PricesOn?: number; CanPrice?: number };
    courts: CourtRow[];
    sections: Array<{ SectionID: number; Sport: string; Active: number }>;
    rules: CourtRules;
    periods: CourtPeriodRow[];
    hours: CourtHoursRow[];
    blocks: CourtBlockRow[];
}

export interface ClubBookingRow {
    BookingID: number; PlaceID: number; Court: string; StartLocal: string; EndLocal: string; ForMemberID: number | null; ForName: string;
    Players: string | null; BookedByName: string; Source: 'member' | 'staff'; Status: BookingStatus; CancelledBy: '' | 'booker' | 'staff';
    CancelledByName: string; CancelReason: string; CreatedAt: string;
    /** task 71 */
    Priced?: number; PriceCents?: number; PriceGuest?: number; BillCents?: number; CancelLate?: number; NoShow?: number; ChargeStatus?: string | null;
}
export interface ClubBookingsAnswer {
    courts: Array<{ PlaceID: number; Name: string; Bookable: number; Active: number }>;
    bookings: ClubBookingRow[];
    busy: Array<{ PlaceID: number; StartLocal: string; EndLocal: string; Kind: 'event' | 'block'; RefID: number; Title: string }>;
}

/** A booking under a new event or block: the clash warning lists it, the board may cancel it with a reason. */
export interface BookingClash {
    BookingID: number; PlaceID: number; Court: string; StartLocal: string; EndLocal: string; ForName: string; BookedByName: string; Source: 'member' | 'staff';
}

/** A player: a member of the club (picked, when the club shows its list) or a guest's typed name. */
export type BookingPlayer = { MemberID: number } | { Name: string };
export interface BookingInput {
    PlaceID: number; StartLocal: string; EndLocal: string;
    /** My own record or my child's; staff: any member, or 0 with `ForName` (somebody who is not a member). */
    ForMemberID?: number; ForName?: string;
    Players?: BookingPlayer[];
}
export interface CourtInput {
    Name: string; Address?: string; Surface?: Surface | ''; Indoor?: number; Lights?: number; Bookable?: number; Active?: number; SectionIDs?: number[];
}
export interface CourtPeriodInput {
    /** 0 = the club's (every court), else that court's own. */
    PlaceID?: number; Name: string; FromDate: string; ToDate: string;
    Hours: Array<{ Weekday: number; OpensAt: string; ClosesAt: string }>;
}
export interface CourtBlockInput {
    /** 0 = every court. */
    PlaceID?: number; Reason: string; StartLocal: string; EndLocal: string;
    /** 0 = once; else the weekdays' bits, until `RepeatUntil`. */
    RepeatDays?: number; RepeatUntil?: string | null;
}

/** Tereni › Cijene (the console; the president and the treasurer). */
export interface CourtPricesAnswer {
    my: { ClubID: number; ClubName: string; ClubStatus: string; CanPrice: number; CanWrite: number; FiscalNotice: number; ChargeRunDay: number; Today: string; RunBefore: string };
    rules: Array<CourtPriceRule & { Court: string | null }>;
    settings: CourtPriceSettings;
    /** monthly billing: what the next run charges, per member and month (Ready 1 = the month is over) */
    pending: Array<{ MemberID: number; Name: string; Period: string; Bookings: number; Minutes: number; Cents: number; Ready: number }>;
    charges: Array<{
        ChargeID: number; MemberID: number; Name: string; PlanNo: number; PlanName: string; Period: string; AmountCents: number; PaidCents: number;
        Status: string; Reason: string; DueDate: string; EntryDate: string; Reference: string | null;
    }>;
}
export interface CourtPriceRuleInput {
    /** 0 = every court */
    PlaceID: number; Label: string; Days: number; FromTime: string; ToTime: string; FromDate: string | null; ToDate: string | null;
    MemberCents: number; GuestCents: number; LightsCents: number;
}

export const useBookingsService = () => {
    const api = useApiClient();
    const q = (o: Record<string, string | number | undefined>): string => {
        const p = Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== 0).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
        return p.length > 0 ? `?${p.join('&')}` : '';
    };

    const mine = (from: string, to: string): Promise<ApiResponse<{ bookings: MyBookingRow[] }>> => api.get(`/api/v1/bookings/mine${q({ From: from, To: to })}`);
    const options = (): Promise<ApiResponse<BookingOptionsAnswer>> => api.get<BookingOptionsAnswer>('/api/v1/bookings/options');
    const get = (bookingID: number): Promise<ApiResponse<BookingDetail>> => api.get<BookingDetail>(`/api/v1/bookings/${bookingID}`);
    /** `waive` (staff, a late cancel): nothing owed, whatever the club's rule. */
    const cancel = (bookingID: number, reason = '', waive = false): Promise<ApiResponse<{ BookingID: number; ClubID: number; Status: BookingStatus; Late: number; BillCents: number }>> =>
        api.post(`/api/v1/bookings/${bookingID}/cancel`, { ...(reason ? { Reason: reason } : {}), ...(waive ? { Waive: 1 } : {}) });
    /** Nije došao (staff, once it started); `on` false takes it back. */
    const noShow = (bookingID: number, on: boolean): Promise<ApiResponse<{ BookingID: number; ClubID: number; NoShow: number; FeeChargeID: number | null }>> =>
        api.post(`/api/v1/bookings/${bookingID}/no-show`, { On: on ? 1 : 0 });

    const day = (clubID: number, date?: string): Promise<ApiResponse<CourtDayAnswer>> =>
        api.get<CourtDayAnswer>(`/api/v1/clubs/${clubID}/courts/day${q({ Date: date })}`);
    const create = (clubID: number, data: BookingInput): Promise<ApiResponse<{ BookingID: number; ClubID: number; Priced: number; PriceCents: number; BillCents: number; ChargeID: number | null }>> =>
        api.post(`/api/v1/clubs/${clubID}/bookings`, data);
    const cancelMany = (clubID: number, bookingIDs: number[], reason: string): Promise<ApiResponse<{ cancelled: number[]; refused: Array<{ BookingID: number; Code: string }> }>> =>
        api.post(`/api/v1/clubs/${clubID}/bookings/cancel`, { BookingIDs: bookingIDs, Reason: reason });
    const clubList = (clubID: number, from: string, to: string, placeID = 0): Promise<ApiResponse<ClubBookingsAnswer>> =>
        api.get<ClubBookingsAnswer>(`/api/v1/clubs/${clubID}/bookings${q({ From: from, To: to, PlaceID: placeID })}`);
    const players = (clubID: number, search: string): Promise<ApiResponse<{ players: Array<{ MemberID: number; Name: string; Surname: string }> }>> =>
        api.get(`/api/v1/clubs/${clubID}/bookings/players${q({ Q: search })}`);

    const courts = (clubID: number): Promise<ApiResponse<ClubCourtsAnswer>> => api.get<ClubCourtsAnswer>(`/api/v1/clubs/${clubID}/courts`);
    const courtSave = (clubID: number, placeID: number, data: CourtInput): Promise<ApiResponse<{ PlaceID: number }>> =>
        placeID > 0 ? api.put(`/api/v1/clubs/${clubID}/courts/${placeID}`, data) : api.post(`/api/v1/clubs/${clubID}/courts`, data);
    const rulesSave = (clubID: number, rules: CourtRules): Promise<ApiResponse<{ rules: CourtRules }>> => api.put(`/api/v1/clubs/${clubID}/court-rules`, rules);
    const periodSave = (clubID: number, periodID: number, data: CourtPeriodInput): Promise<ApiResponse<{ PeriodID: number }>> =>
        periodID > 0 ? api.put(`/api/v1/clubs/${clubID}/court-periods/${periodID}`, data) : api.post(`/api/v1/clubs/${clubID}/court-periods`, data);
    const periodDelete = (periodID: number): Promise<ApiResponse<{ PeriodID: number; ClubID: number }>> => api.delete(`/api/v1/court-periods/${periodID}`);
    const blockAdd = (clubID: number, data: CourtBlockInput): Promise<ApiResponse<{ BlockID: number; bookingClashes: BookingClash[] }>> =>
        api.post(`/api/v1/clubs/${clubID}/court-blocks`, data);
    const blockRemove = (blockID: number): Promise<ApiResponse<{ BlockID: number; ClubID: number }>> => api.delete(`/api/v1/court-blocks/${blockID}`);

    const prices = (clubID: number): Promise<ApiResponse<CourtPricesAnswer>> => api.get<CourtPricesAnswer>(`/api/v1/clubs/${clubID}/court-prices`);
    const priceSave = (clubID: number, ruleID: number, data: CourtPriceRuleInput): Promise<ApiResponse<{ RuleID: number }>> =>
        ruleID > 0 ? api.put(`/api/v1/clubs/${clubID}/court-prices/${ruleID}`, data) : api.post(`/api/v1/clubs/${clubID}/court-prices`, data);
    const priceDelete = (clubID: number, ruleID: number): Promise<ApiResponse<{ RuleID: number }>> => api.delete(`/api/v1/clubs/${clubID}/court-prices/${ruleID}`);
    const priceSettings = (clubID: number, data: CourtPriceSettings): Promise<ApiResponse<{ settings: CourtPriceSettings }>> =>
        api.put(`/api/v1/clubs/${clubID}/court-price-settings`, data);
    const chargesRun = (clubID: number): Promise<ApiResponse<{ ClubID: number; Charges: number; Cents: number; Slips: number }>> =>
        api.post(`/api/v1/clubs/${clubID}/court-charges/run`, {});

    return {
        mine, options, get, cancel, noShow, day, create, cancelMany, clubList, players, courts, courtSave, rulesSave, periodSave, periodDelete, blockAdd, blockRemove,
        prices, priceSave, priceDelete, priceSettings, chargesRun,
    };
};
