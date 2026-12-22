/**
 * COURTS AND BOOKING IN THE APP (task 70; PLAN §4.18; docs/LAYOUT-ONE-HAND.md's rules: one question per screen, asking on the
 * page). Pure: the screens (screens/BookCourtScreen, screens/BookingScreen, screens/KlubCourtsScreen, the Raspored rows, Početna's
 * tile, components/BookingClashes) read the API and draw what this says (utils/__tests__/bookingView.test.ts).
 *
 * THE TIMES THE APP OFFERS are the API's own rule: `bookingRefusal`, `freeStarts`, `lengthChoices` and `cancelOpen` below are
 * copies of api/src/modules/core/courts/bookingRules.ts (BookingCreate's checks in its order), and the test imports that file
 * and runs both on the same random days. The API decides again on every booking (it locks the court): a time offered here
 * that somebody took a second ago comes back as its sentence (118058), never as a second booking.
 * Times are Zagreb's wall clock, 'YYYY-MM-DD HH:MM', as the API sends them; "now" is the API's (`my.Now`), never the phone's.
 *
 * THE PRICE (task 71; PLAN §4.18 steps 11-16): the summary shows what the booking costs before Rezerviraj (`draftPrice`: the library's
 * `courtPrice`, the API's courtPriceRules.ts copied, over the day's `priceRules`; the test runs both on random asks), who pays it and
 * how the club bills; the overdue stop says why in words (`stopOf`); the booking's page shows the frozen price and its charges, and
 * the staff's Nije došao and a late cancel's question (the club's rule, or without a charge).
 */
import {
    courtPrice, priceRulesOf, type BookingCharge, type BookingClash, type BookingDetail, type BookingInput, type BookingOptionsAnswer, type CourtBlockInput,
    type CourtBusyRow, type CourtDayAnswer, type CourtDayCourt, type CourtPriceLine, type CourtRules, type LateCancelRule, type MyBookingRow,
} from '@library/services/bookingsService';
import { formatEur } from '@library/services/feesService';
import type { ToneKind } from './tone';

type Tr = (key: string, vars?: Record<string, unknown>) => string;

// ── the wall clock (bookingRules.ts' own) ─────────────────────────────────────────────────────────────────────────────────

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Minutes since 1970-01-01 00:00 of a wall-clock time. */
export function minutesOf(local: string): number {
    const m = LOCAL_RE.exec(local);
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000;
}

/** The wall clock back from minutes: 'YYYY-MM-DD HH:MM'. */
export function localOf(minutes: number): string {
    const d = new Date(minutes * 60000);
    const p = (n: number): string => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export const dayOfLocal = (local: string): string => local.slice(0, 10);
export const addMinutes = (local: string, n: number): string => localOf(minutesOf(local) + n);

/** 'YYYY-MM-DD' + n days. */
export function addDays(day: string, n: number): string {
    const m = DAY_RE.exec(day);
    if (!m) return day;
    return localOf(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 60000 + n * 1440).slice(0, 10);
}

/** 'HH:MM' -> minutes from midnight ('24:00' = 1440). */
export function clockMinutes(hhmm: string | null | undefined): number {
    const m = /^(\d{2}):(\d{2})/.exec(String(hhmm ?? ''));
    return m ? +m[1] * 60 + +m[2] : NaN;
}

/** '18:00' of a wall-clock time; midnight at a day's end is '24:00' when `end` is the next day's 00:00. */
export const clockOf = (local: string, dayEnd = false): string => (dayEnd && local.slice(11, 16) === '00:00' ? '24:00' : local.slice(11, 16));
/** '18:00–19:00'. */
export const timeRange = (start: string, end: string): string =>
    `${clockOf(start)}–${clockOf(end, dayOfLocal(end) !== dayOfLocal(start))}`;

// ── the rules (bookingRules.ts' own) ──────────────────────────────────────────────────────────────────────────────────────

export interface BusySpan { PlaceID: number; StartLocal: string; EndLocal: string; Kind: string }
export interface BookingAsk {
    start: string;
    end: string;
    rules: CourtRules;
    staff: boolean;
    now: string;
    hours: { OpensAt: string | null; ClosesAt: string | null };
    busy: readonly BusySpan[];
    openCount?: number;
}

export const overlaps = (a: { StartLocal: string; EndLocal: string }, s: string, e: string): boolean =>
    minutesOf(a.StartLocal) < minutesOf(e) && minutesOf(a.EndLocal) > minutesOf(s);

/** Why the API would refuse (null = it goes ahead), in BookingCreate's order: bookingRules.ts' `bookingRefusal`. */
export function bookingRefusal(a: BookingAsk): number | null {
    const s = minutesOf(a.start);
    const e = minutesOf(a.end);
    const len = e - s;
    const r = a.rules;
    const startClock = clockMinutes(a.start.slice(11, 16));
    const nextMidnight = minutesOf(`${addDays(dayOfLocal(a.start), 1)} 00:00`);
    if (!Number.isFinite(s) || !Number.isFinite(e) || len <= 0 || startClock % r.SlotMinutes !== 0 || len % r.SlotMinutes !== 0
        || !(dayOfLocal(a.end) === dayOfLocal(a.start) || e === nextMidnight)) return 118053;
    if (len < r.MinMinutes || (!a.staff && len > r.MaxMinutes)) return 118054;
    if (s <= minutesOf(a.now)) return 118055;
    if (!a.staff && dayOfLocal(a.start) > addDays(dayOfLocal(a.now), r.DaysAhead)) return 118056;
    const opens = clockMinutes(a.hours.OpensAt);
    const closes = clockMinutes(a.hours.ClosesAt);
    const endClock = e === nextMidnight ? 1440 : clockMinutes(a.end.slice(11, 16));
    if (!Number.isFinite(opens) || !Number.isFinite(closes) || startClock < opens || endClock > closes) return 118057;
    if (a.busy.some((b) => b.Kind === 'event' && overlaps(b, a.start, a.end))) return 118059;
    if (a.busy.some((b) => b.Kind === 'block' && overlaps(b, a.start, a.end))) return 118060;
    if (a.busy.some((b) => b.Kind === 'booking' && overlaps(b, a.start, a.end))) return 118058;
    // task 72: a coach's private-lesson time on the court (its slot holds the court, booked or not)
    if (a.busy.some((b) => b.Kind === 'lesson' && overlaps(b, a.start, a.end))) return 118083;
    if (!a.staff && (a.openCount ?? 0) >= r.MaxOpen) return 118061;
    return null;
}

/** The free starts of one court on a day for a length: bookingRules.ts' `freeStarts`. */
export function freeStarts(day: string, length: number, a: Omit<BookingAsk, 'start' | 'end' | 'openCount'>): string[] {
    const opens = clockMinutes(a.hours.OpensAt);
    const closes = clockMinutes(a.hours.ClosesAt);
    if (!Number.isFinite(opens) || !Number.isFinite(closes)) return [];
    const out: string[] = [];
    const first = Math.ceil(opens / a.rules.SlotMinutes) * a.rules.SlotMinutes;
    for (let t = first; t + length <= closes; t += a.rules.SlotMinutes) {
        const start = localOf(minutesOf(`${day} 00:00`) + t);
        const end = localOf(minutesOf(`${day} 00:00`) + t + length);
        if (bookingRefusal({ ...a, start, end, openCount: 0 }) === null) out.push(start);
    }
    return out;
}

/** The lengths offered: MinMinutes..MaxMinutes by the slot (staff up to 4 hours): bookingRules.ts' `lengthChoices`. */
export function lengthChoices(r: CourtRules, staff: boolean): number[] {
    const top = staff ? Math.max(r.MaxMinutes, 240) : r.MaxMinutes;
    const out: number[] = [];
    for (let n = r.MinMinutes; n <= top; n += r.SlotMinutes) out.push(n);
    return out;
}

/** May a member still cancel at `now`: bookingRules.ts' `cancelOpen`. */
export const cancelOpen = (start: string, cancelHours: number, now: string): boolean => minutesOf(addMinutes(start, -cancelHours * 60)) > minutesOf(now);

// ── Rezerviraj teren: the day ─────────────────────────────────────────────────────────────────────────────────────────────

export const rulesOf = (my: CourtDayAnswer['my']): CourtRules => ({
    SlotMinutes: Number(my.SlotMinutes), MinMinutes: Number(my.MinMinutes), MaxMinutes: Number(my.MaxMinutes), DaysAhead: Number(my.DaysAhead),
    MaxOpen: Number(my.MaxOpen), CancelHours: Number(my.CancelHours), MembersSeeNames: Number(my.MembersSeeNames),
});

const askOf = (day: CourtDayAnswer, court: CourtDayCourt): Omit<BookingAsk, 'start' | 'end' | 'openCount'> => ({
    rules: rulesOf(day.my), staff: Number(day.my.Staff) === 1, now: day.my.Now,
    hours: { OpensAt: court.OpensAt, ClosesAt: court.ClosesAt },
    busy: day.busy.filter((b) => Number(b.PlaceID) === Number(court.PlaceID)),
});

/** One free start on one court, with the longest booking it allows (the row's "najdulje do 21:00"). */
export interface FreeStart { PlaceID: number; Court: string; start: string; longestEnd: string }

/** The courts that may be booked, each with its free starts that day for the shortest length (the page's rows). */
export function dayFree(day: CourtDayAnswer): Array<{ court: CourtDayCourt; starts: FreeStart[] }> {
    const r = rulesOf(day.my);
    return day.courts.filter((c) => Number(c.Bookable) === 1).map((court) => {
        const a = askOf(day, court);
        const starts = freeStarts(day.my.Day, r.MinMinutes, a).map((start) => {
            const fits = lengthsAt(day, court, start);
            const longest = fits.length > 0 ? fits[fits.length - 1] : r.MinMinutes;
            return { PlaceID: Number(court.PlaceID), Court: court.Name, start, longestEnd: addMinutes(start, longest) };
        });
        return { court, starts };
    });
}

/** The lengths that fit from a start on that court (Koliko dugo?): each length the API would take. */
export function lengthsAt(day: CourtDayAnswer, court: CourtDayCourt, start: string): number[] {
    const a = askOf(day, court);
    return lengthChoices(a.rules, a.staff).filter((n) => bookingRefusal({ ...a, start, end: addMinutes(start, n), openCount: 0 }) === null);
}

/** "1 h", "1 h 30 min", "30 min". */
export function lengthWords(n: number, t: Tr): string {
    const h = Math.floor(n / 60);
    const m = n % 60;
    if (h === 0) return t('booking.minutes', { n: m });
    return m === 0 ? t('booking.hours', { n: h }) : t('booking.hoursMinutes', { h, m });
}

/** The day's answer on Rezerviraj teren: how many free starts, or why none ("Nema slobodnih termina"). */
export function dayAnswer(free: ReturnType<typeof dayFree>, t: Tr): { word: string; tone: ToneKind } {
    const n = free.reduce((s, c) => s + c.starts.length, 0);
    return n > 0 ? { word: t('booking.freeCount', { n }), tone: 'good' } : { word: t('booking.noneFree'), tone: 'warn' };
}

/** A court's line: the surface, indoor or out, lights, its hours that day ("Zatvoreno" without). */
export function courtLine(c: Pick<CourtDayCourt, 'Surface' | 'Indoor' | 'Lights' | 'OpensAt' | 'ClosesAt'>, t: Tr): string {
    const parts: string[] = [];
    if (c.Surface) parts.push(t(`booking.surface.${c.Surface}`));
    parts.push(Number(c.Indoor) === 1 ? t('booking.indoor') : t('booking.outdoor'));
    if (Number(c.Lights) === 1) parts.push(t('booking.lights'));
    parts.push(c.OpensAt && c.ClosesAt ? `${c.OpensAt.slice(0, 5)}–${c.ClosesAt.slice(0, 5)}` : t('booking.closed'));
    return parts.join(' · ');
}

// ── Rezerviraj teren: who, the players, the walk ──────────────────────────────────────────────────────────────────────────

export type DraftPlayer = { kind: 'member'; MemberID: number; Name: string } | { kind: 'guest'; Name: string };
export const MAX_PLAYERS = 3;

export interface BookDraft {
    clubID: number;
    /** For whom: my own record or my child's (a member id); staff may pick any member, or 0 with a typed name. */
    forMemberID: number;
    forName: string;
    day: string;
    placeID: number;
    start: string;
    length: number;
    players: DraftPlayer[];
}

export const emptyDraft = (clubID = 0, day = ''): BookDraft => ({ clubID, forMemberID: 0, forName: '', day, placeID: 0, start: '', length: 0, players: [] });

/** The clubs where I may book (the API's options): a club in setup only for its staff. */
export const clubChoices = (o: BookingOptionsAnswer | null): BookingOptionsAnswer['clubs'] => (o?.clubs ?? []);

/** For whom in a club: my own record first, then my children (own / full only: a helper never books). */
export const whomChoices = (o: BookingOptionsAnswer | null, clubID: number): BookingOptionsAnswer['members'] =>
    (o?.members ?? []).filter((m) => Number(m.ClubID) === Number(clubID));

export const isStaffIn = (o: BookingOptionsAnswer | null, clubID: number): boolean =>
    (o?.clubs ?? []).some((c) => Number(c.ClubID) === Number(clubID) && Number(c.Staff) === 1);

/** What the club's list lets a member pick as a player: a member (the list open, or staff) or always a guest's name. */
export const membersPickable = (day: Pick<CourtDayAnswer, 'my'> | null): boolean =>
    !!day && (Number(day.my.Staff) === 1 || Number(day.my.MembersSeeList) === 1);

/** A guest's name: 2..80 characters. */
export const guestNameOk = (s: string): boolean => s.trim().length >= 2 && s.trim().length <= 80;

/** A player added: no more than three, never twice, never the one it is for. */
export function withPlayer(players: readonly DraftPlayer[], p: DraftPlayer, forMemberID: number): DraftPlayer[] {
    if (players.length >= MAX_PLAYERS) return [...players];
    if (p.kind === 'member' && (p.MemberID === forMemberID || players.some((x) => x.kind === 'member' && x.MemberID === p.MemberID))) return [...players];
    if (p.kind === 'guest' && (!guestNameOk(p.Name) || players.some((x) => x.kind === 'guest' && x.Name.trim().toLowerCase() === p.Name.trim().toLowerCase()))) return [...players];
    return [...players, p.kind === 'guest' ? { kind: 'guest', Name: p.Name.trim() } : p];
}

export type BookStep = 'club' | 'whom' | 'day' | 'length' | 'players' | 'summary';

export interface WalkContext {
    /** Clubs offered; the step shows only with more than one. */
    clubs: number;
    /** Choices for whom (my records in the club; staff: + another member, + a typed name); the step shows with more than one. */
    whom: number;
    /** The lengths that fit from the start picked; the step shows with more than one. */
    lengths: number;
}

/** THE WALK: Koji klub? (several) → Za koga? (several) → the day and its free times → Koliko dugo? (several) → Suigrači → the summary. */
export function bookSteps(c: WalkContext): BookStep[] {
    const out: BookStep[] = [];
    if (c.clubs > 1) out.push('club');
    if (c.whom > 1) out.push('whom');
    out.push('day');
    if (c.lengths > 1) out.push('length');
    out.push('players', 'summary');
    return out;
}

/** The step after one, in the walk (the summary is last). */
export function nextStep(steps: readonly BookStep[], at: BookStep): BookStep {
    const i = steps.indexOf(at);
    return i >= 0 && i + 1 < steps.length ? steps[i + 1] : 'summary';
}

/** What the API gets (POST /clubs/:id/bookings). */
export function bookBody(d: BookDraft): BookingInput {
    const end = addMinutes(d.start, d.length);
    return {
        PlaceID: d.placeID,
        StartLocal: d.start,
        EndLocal: end,
        ...(d.forMemberID > 0 ? { ForMemberID: d.forMemberID } : { ForName: d.forName.trim() }),
        Players: d.players.map((p) => (p.kind === 'member' ? { MemberID: p.MemberID } : { Name: p.Name })),
    };
}

/** Why Rezerviraj is off, in words (null = it may go): the times picked, for whom. */
export function bookReason(d: BookDraft): string | null {
    if (!d.clubID) return 'booking.reasonClub';
    if (d.forMemberID <= 0 && d.forName.trim().length < 2) return 'booking.reasonWhom';
    if (!d.placeID || !d.start) return 'booking.reasonTime';
    if (!d.length) return 'booking.reasonLength';
    return null;
}

/** The summary's rows, in the walk's order (each opens its step). */
export function summaryRows(d: BookDraft, words: { club: string; whom: string; day: string; court: string }, t: Tr):
    Array<{ step: BookStep; title: string; value: string }> {
    const players = d.players.length === 0 ? t('booking.noPlayers') : d.players.map((p) => p.Name).join(', ');
    return [
        { step: 'club', title: t('booking.club'), value: words.club },
        { step: 'whom', title: t('booking.forWhom'), value: words.whom },
        { step: 'day', title: t('booking.when'), value: d.start ? `${words.day} · ${timeRange(d.start, addMinutes(d.start, d.length))}` : '—' },
        { step: 'day', title: t('booking.court'), value: words.court },
        { step: 'length', title: t('booking.length'), value: d.length ? lengthWords(d.length, t) : '—' },
        { step: 'players', title: t('booking.players'), value: players },
    ];
}

// ── the price (task 71) ─────────────────────────────────────────────────────────────────────────────────────────────────

/** The guest's price: a guest plays, or the booking is for somebody who is not a member (BookingCreate's `myguest`). */
export const draftGuest = (d: Pick<BookDraft, 'players' | 'forMemberID'>): boolean => d.forMemberID <= 0 || d.players.some((p) => p.kind === 'guest');

export interface DraftPrice { cents: number; guest: boolean; lines: CourtPriceLine[]; charged: boolean }

/**
 * What the booking costs, before Rezerviraj (null = the club has no prices on, or no time picked yet): the day's rules through the
 * library's `courtPrice` (the API's own rule; the API prices again when it books and freezes that). `charged` = it goes on a member's
 * account (a booking for somebody who is not a member is priced at the guest's price and charged to nobody: paid at the club).
 */
export function draftPrice(day: CourtDayAnswer | null, d: BookDraft): DraftPrice | null {
    if (!day || Number(day.my.PricesOn ?? 0) !== 1 || !d.placeID || !d.start || !d.length) return null;
    const court = day.courts.find((c) => Number(c.PlaceID) === Number(d.placeID));
    if (!court) return null;
    const start = clockMinutes(d.start.slice(11, 16));
    const guest = draftGuest(d);
    const p = courtPrice(priceRulesOf(day.priceRules), { placeID: Number(d.placeID), lights: Number(court.Lights) === 1, day: dayOfLocal(d.start), start, end: Math.min(1440, start + d.length), guest });
    return { cents: p.cents, guest, lines: p.lines, charged: d.forMemberID > 0 };
}

/** "18:00–19:00 Večer: 8,00 € / h (+ 2,00 € rasvjeta)" -- a piece of the price, as the summary and the booking's page show it. */
export function priceLineWords(l: CourtPriceLine, t: Tr, lang: 'hr' | 'en' = 'hr'): string {
    const time = `${fromClock(l.From)}–${fromClock(l.To)}`;
    if (l.RuleID === null || l.PerHour + l.LightsPerHour === 0) return t('booking.priceFree', { time });
    const lights = l.LightsPerHour > 0 ? t('booking.priceLights', { amount: formatEur(l.LightsPerHour, lang) }) : '';
    return t('booking.pricePiece', { time, label: l.Label || '', amount: formatEur(l.PerHour, lang), lights }).replace(/\s+/g, ' ').replace(' :', ':').trim();
}
const fromClock = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/** The summary's price row: the amount (or "Besplatno"), whose price, and how the club bills it. */
export function priceRow(p: DraftPrice, billing: string | undefined, dueDays: number | undefined, t: Tr, lang: 'hr' | 'en' = 'hr'): { title: string; value: string; line: string } {
    const value = p.cents > 0 ? formatEur(p.cents, lang) : t('booking.priceZero');
    const whose = p.guest ? t('booking.priceGuest') : t('booking.priceMember');
    const how = p.cents === 0 ? null
        : !p.charged ? t('booking.priceAtClub')
            : billing === 'monthly' ? t('booking.priceMonthly') : t('booking.priceBooking', { n: Number(dueDays ?? 8) });
    return { title: t('booking.price'), value, line: [whose, how].filter(Boolean).join(' · ') };
}

/**
 * THE OVERDUE STOP (BookingCreate's 118080): the member it is for owes more past its due date than the club allows -- the API says it
 * on the day's `mine` (`Stopped`, never for staff). The sentence names the amounts and where to pay.
 */
export function stopOf(day: CourtDayAnswer | null, forMemberID: number, t: Tr, lang: 'hr' | 'en' = 'hr'): string | null {
    if (!day || !forMemberID) return null;
    const m = day.mine.find((x) => Number(x.MemberID) === Number(forMemberID));
    if (!m || Number(m.Stopped ?? 0) !== 1) return null;
    return t('booking.stopped', { owes: formatEur(Number(m.OverdueCents ?? 0), lang), limit: formatEur(Number(day.my.StopOverdueCents ?? 0), lang) });
}

/** A charge of the booking in words: "Teren 1, 12.11. 19:00-20:00 · 12,00 € · otvoreno". */
export function chargeLine(c: BookingCharge, t: Tr, lang: 'hr' | 'en' = 'hr'): readonly [string, string] {
    const title = c.For === 'noShow' ? t('booking.chargeNoShow') : c.For === 'month' ? t('booking.chargeMonth') : t('booking.chargeBooking');
    const status = t(`booking.chargeStatus.${c.Status}`);
    const left = c.Status === 'partly' ? ` (${t('booking.chargeLeft', { amount: formatEur(Number(c.AmountCents) - Number(c.PaidCents), lang) })})` : '';
    return [title, `${c.PlanName} · ${formatEur(Number(c.AmountCents), lang)} · ${status}${left}`] as const;
}

/** The booking's money facts (after bookingFacts'): its frozen price, a late cancel, a no-show, its charges. */
export function bookingMoneyFacts(d: BookingDetail, t: Tr, lang: 'hr' | 'en' = 'hr'): Array<readonly [string, string]> {
    const b = d.booking;
    const out: Array<readonly [string, string]> = [];
    if (Number(b.Priced ?? 0) === 1) {
        const price = Number(b.PriceCents ?? 0);
        out.push([t('booking.price'), price > 0 ? `${formatEur(price, lang)} · ${Number(b.PriceGuest ?? 0) === 1 ? t('booking.priceGuest') : t('booking.priceMember')}` : t('booking.priceZero')]);
        // a price made of several pieces (a rule's edge inside the booking) says them
        const pieces = Array.isArray(b.PriceLines) ? b.PriceLines : [];
        if (pieces.length > 1) out.push([t('booking.pricePieces'), pieces.map((l) => priceLineWords(l, t, lang)).join('; ')]);
        if (b.Status === 'cancelled' && Number(b.CancelLate ?? 0) === 1) {
            out.push([t('booking.lateCancel'), Number(b.BillCents ?? 0) > 0 ? t('booking.lateOwes', { amount: formatEur(Number(b.BillCents), lang) }) : t('booking.lateNothing')]);
        }
    }
    if (Number(b.NoShow ?? 0) === 1) out.push([t('booking.noShow'), b.NoShowByName ? t('booking.noShowBy', { name: b.NoShowByName }) : t('booking.noShowWord')]);
    for (const c of d.charges ?? []) out.push(chargeLine(c, t, lang));
    return out;
}

/** Nije došao (staff, the booking started): mark it, or take a mark back. */
export function noShowAction(d: BookingDetail): 'mark' | 'unmark' | null {
    if (Number(d.my.Staff) !== 1 || d.booking.Status !== 'booked') return null;
    if (Number(d.booking.NoShow ?? 0) === 1) return 'unmark';
    return Number(d.my.CanNoShow ?? 0) === 1 ? 'mark' : null;
}

/** What a late cancel owes by the club's rule (BookingCancel's): none, half rounded half up, all. */
export const lateCancelCents = (price: number, rule: LateCancelRule | undefined): number =>
    (rule === 'none' ? 0 : rule === 'half' ? Math.floor((price + 1) / 2) : price);

/**
 * A late cancel by staff (inside the cancel window, a priced booking that costs something, a rule that charges): the question offers
 * the club's rule ("Član plaća 6,00 €") or without a charge (Waive). Null = no such question (in time, free, or the rule is 'none').
 */
export function lateCancelAsk(d: BookingDetail): { owes: number } | null {
    const b = d.booking;
    if (Number(d.my.Staff) !== 1 || Number(d.my.CancelLate ?? 0) !== 1 || Number(d.my.PricesOn ?? 0) !== 1) return null;
    if (Number(b.Priced ?? 0) !== 1 || Number(b.PriceCents ?? 0) <= 0 || !b.ForMemberID) return null;
    const owes = lateCancelCents(Number(b.PriceCents), d.my.LateCancel);
    return owes > 0 ? { owes } : null;
}

// ── the day's sheet (Klub › Tereni) ─────────────────────────────────────────────────────────────────────────────────────

export type SheetItem =
    | { kind: 'busy'; row: CourtBusyRow }
    | { kind: 'free'; start: string; end: string };

/**
 * One court's day as rows in time order: what takes it (a booking, an event, a block) and the free gaps between the opening
 * and the closing (from now on, today). A gap shorter than the shortest booking is not offered.
 */
export function courtSheet(day: CourtDayAnswer, court: CourtDayCourt): SheetItem[] {
    const busy = day.busy.filter((b) => Number(b.PlaceID) === Number(court.PlaceID))
        .sort((a, b) => (a.StartLocal < b.StartLocal ? -1 : a.StartLocal > b.StartLocal ? 1 : 0));
    const out: SheetItem[] = busy.map((row) => ({ kind: 'busy', row }));
    if (!court.OpensAt || !court.ClosesAt || Number(court.Bookable) !== 1) return out;
    const r = rulesOf(day.my);
    const dayStart = minutesOf(`${day.my.Day} 00:00`);
    let from = dayStart + clockMinutes(court.OpensAt);
    const closes = dayStart + clockMinutes(court.ClosesAt);
    const now = minutesOf(day.my.Now);
    if (now > from) from = Math.ceil(now / r.SlotMinutes) * r.SlotMinutes;
    const free: SheetItem[] = [];
    let cursor = from;
    const spans = busy.map((b) => [minutesOf(b.StartLocal), minutesOf(b.EndLocal)] as const).sort((a, b) => a[0] - b[0]);
    for (const [s, e] of [...spans, [closes, closes] as const]) {
        const gapEnd = Math.min(s, closes);
        if (gapEnd - cursor >= r.MinMinutes) free.push({ kind: 'free', start: localOf(cursor), end: localOf(gapEnd) });
        cursor = Math.max(cursor, e);
        if (cursor >= closes) break;
    }
    const at = (x: SheetItem): string => (x.kind === 'busy' ? x.row.StartLocal : x.start);
    return [...out, ...free].sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
}

/** A busy row's words: a booking's for whom ("Zauzeto" when the club does not show names), an event's, a lesson's coach, a block's reason. */
export function busyTitle(b: Pick<CourtBusyRow, 'Kind' | 'Title' | 'EventKind' | 'Mine'>, t: Tr): string {
    if (b.Kind === 'booking') return b.Title ? b.Title : t('booking.taken');
    if (b.Kind === 'event') return b.Title ? `${t(`events.kind.${b.EventKind || 'other'}`)}: ${b.Title}` : t(`events.kind.${b.EventKind || 'other'}`);
    // task 72: a coach's lesson time holds the court (staff see the coach's name, a member only that it is taken)
    if (b.Kind === 'lesson') return b.Title ? `${t('booking.lesson')}: ${b.Title}` : t('booking.lesson');
    return b.Title ? `${t('booking.block')}: ${b.Title}` : t('booking.block');
}

/** A busy row's second line: the players; "moja rezervacija"; "uprava je rezervirala" (staff see the source). */
export function busyLine(b: Pick<CourtBusyRow, 'Kind' | 'Players' | 'Mine' | 'Source'> & Partial<Pick<CourtBusyRow, 'Priced' | 'PriceCents' | 'NoShow'>>, t: Tr): string | null {
    if (b.Kind !== 'booking') return null;
    const parts: string[] = [];
    if (Number(b.Mine) === 1) parts.push(t('booking.mine'));
    if (b.Players) parts.push(t('booking.withPlayers', { names: b.Players }));
    if (b.Source === 'staff') parts.push(t('booking.byStaff'));
    // task 71: the frozen price (staff and my own) and the no-show mark (staff)
    if (Number(b.Priced ?? 0) === 1 && Number(b.PriceCents ?? 0) > 0) parts.push(formatEur(Number(b.PriceCents)));
    if (Number(b.NoShow ?? 0) === 1) parts.push(t('booking.noShowWord'));
    return parts.length > 0 ? parts.join(' · ') : null;
}

/** May the row open a booking's page: staff every booking, a member only their own (the API hid the rest's id). */
export const busyOpens = (b: Pick<CourtBusyRow, 'Kind' | 'RefID'>): boolean => b.Kind === 'booking' && Number(b.RefID) > 0;

// ── my bookings (Raspored, Početna) ───────────────────────────────────────────────────────────────────────────────────────

/** A booking's row: "🎾 Teren 1 · 18:00–19:00", "Mia · TK Primjer", cancelled in words. */
export function bookingRow(b: Pick<MyBookingRow, 'Court' | 'StartLocal' | 'EndLocal' | 'ForName' | 'ClubName' | 'Status' | 'CancelReason'>, t: Tr):
    { title: string; line: string; value: string | null; tone: ToneKind | null } {
    const cancelled = b.Status === 'cancelled';
    return {
        title: `${b.Court} · ${timeRange(b.StartLocal, b.EndLocal)}`,
        line: [b.ForName, b.ClubName].filter(Boolean).join(' · '),
        value: cancelled ? t('booking.cancelledWord') : null,
        tone: cancelled ? 'bad' : null,
    };
}

/** Raspored's pick, as its events': 'all', 'me' (my own record, or one I booked for a non-member), or a child's PersonID. */
export function bookingPicked(b: Pick<MyBookingRow, 'PersonID' | 'Level' | 'BookedByMe'>, pick: 'all' | 'me' | number, myPersonID: number | null): boolean {
    if (pick === 'all') return true;
    if (pick === 'me') return b.Level === 'own' || (Number(b.PersonID) === 0 && Number(b.BookedByMe) === 1) || (myPersonID !== null && Number(b.PersonID) === myPersonID);
    return Number(b.PersonID) === pick;
}

// ── a booking's page ───────────────────────────────────────────────────────────────────────────────────────────────────

export type BookingAction = 'cancel' | 'contact' | 'none';

/**
 * Rezervacija: the answer (booked / cancelled / over), and what the page offers -- Otkaži rezervaciju while the API says
 * `CanCancel`; after the rule's time the club's contact (`TooLate`); nothing once over or cancelled. Staff cancelling somebody
 * else's booking type a reason (the booker is told it).
 */
export function bookingPage(d: BookingDetail, t: Tr): { word: string; tone: ToneKind; action: BookingAction; needsReason: boolean } {
    const b = d.booking;
    const my = d.my;
    if (b.Status === 'cancelled') return { word: t('booking.cancelledWord'), tone: 'bad', action: 'none', needsReason: false };
    if (Number(my.Over) === 1) return { word: t('booking.overWord'), tone: 'good', action: 'none', needsReason: false };
    const action: BookingAction = Number(my.CanCancel) === 1 ? 'cancel' : Number(my.TooLate) === 1 ? 'contact' : 'none';
    const needsReason = Number(my.Staff) === 1 && Number(my.Mine) !== 1 && Number(b.BookedByMe) !== 1;
    return { word: t('booking.bookedWord'), tone: 'good', action, needsReason };
}

/** Its facts: the court, the day, the time, for whom, the players, who booked it (staff, the booker), the cancel window. */
export function bookingFacts(d: BookingDetail, dayWords: string, t: Tr): Array<readonly [string, string]> {
    const b = d.booking;
    const out: Array<readonly [string, string]> = [
        [t('booking.court'), b.Court],
        [t('booking.when'), `${dayWords} · ${timeRange(b.StartLocal, b.EndLocal)}`],
        [t('booking.forWhom'), b.ForName || '—'],
        [t('booking.players'), d.players.length > 0 ? d.players.map((p) => (Number(p.Guest) === 1 ? t('booking.guestName', { name: p.Name }) : p.Name)).join(', ') : t('booking.noPlayers')],
    ];
    if (b.BookedByName) out.push([t('booking.bookedBy'), b.Source === 'staff' ? t('booking.bookedByStaff', { name: b.BookedByName }) : b.BookedByName]);
    if (b.Status === 'booked' && Number(d.my.Staff) !== 1 && d.my.CancelUntil) {
        out.push([t('booking.cancelUntil'), t('booking.cancelUntilValue', { time: `${d.my.CancelUntil.slice(8, 10)}.${d.my.CancelUntil.slice(5, 7)}. ${d.my.CancelUntil.slice(11, 16)}` })]);
    }
    if (b.Status === 'cancelled') {
        out.push([t('booking.cancelledBy'), b.CancelledBy === 'staff' ? t('booking.cancelledByStaff') : t('booking.cancelledByBooker')]);
        if (b.CancelReason) out.push([t('booking.reason'), b.CancelReason]);
    }
    return out;
}

/** A cancel's reason: staff cancelling another's booking need 3 characters (BookingCancel's 118068); anybody else none. */
export const cancelReasonOk = (reason: string, needsReason: boolean): boolean => !needsReason || reason.trim().length >= 3;

/** The club's contact rows when it is too late (phone, e-mail), only what the club gave. */
export function contactRows(club: BookingDetail['club']): Array<{ kind: 'phone' | 'email'; value: string; url: string }> {
    const out: Array<{ kind: 'phone' | 'email'; value: string; url: string }> = [];
    const phone = (club.ContactPhone ?? '').trim();
    const email = (club.ContactEmail ?? '').trim();
    if (phone) out.push({ kind: 'phone', value: phone, url: `tel:${phone.replace(/[^\d+]/g, '')}` });
    if (email) out.push({ kind: 'email', value: email, url: `mailto:${email}` });
    return out;
}

// ── a block (Klub › Tereni › Dodaj blokadu) ───────────────────────────────────────────────────────────────────────────────

export interface BlockDraft {
    /** 0 = every court. */
    placeID: number;
    reason: string;
    day: string;
    start: string;
    end: string;
    /** Weekly on these weekdays (Monday = 0), until `until`; none = once. */
    days: number[];
    until: string;
}

export const emptyBlock = (day: string): BlockDraft => ({ placeID: 0, reason: '', day, start: '08:00', end: '10:00', days: [], until: addDays(day, 90) });

/** Why Dodaj blokadu is off (null = it may go). */
export function blockReason(d: BlockDraft): string | null {
    if (d.reason.trim().length < 2) return 'booking.blockReasonMissing';
    if (clockMinutes(d.end) <= clockMinutes(d.start)) return 'booking.blockTimesWrong';
    if (d.days.length > 0 && (!d.until || d.until < d.day)) return 'booking.blockUntilWrong';
    return null;
}

/** What the API gets (POST /clubs/:id/court-blocks). */
export function blockBody(d: BlockDraft): CourtBlockInput {
    const mask = d.days.reduce((m, w) => m | (1 << w), 0);
    return {
        PlaceID: d.placeID,
        Reason: d.reason.trim(),
        StartLocal: `${d.day} ${d.start}`,
        EndLocal: `${d.day} ${d.end}`,
        RepeatDays: mask,
        RepeatUntil: mask ? d.until : null,
    };
}

/** A weekday toggled in a block's days, kept in order. */
export const toggleWeekday = (days: readonly number[], w: number): number[] =>
    (days.includes(w) ? days.filter((x) => x !== w) : [...days, w]).sort((a, b) => a - b);

// ── the bookings under a new event or block (components/BookingClashes) ─────────────────────────────────────────────

/** A clash's line: "Teren 1 · 18.12. 18:00–19:00 · Mia H." */
export const clashLine = (c: Pick<BookingClash, 'Court' | 'StartLocal' | 'EndLocal' | 'ForName'>): string =>
    `${c.Court} · ${c.StartLocal.slice(8, 10)}.${c.StartLocal.slice(5, 7)}. ${timeRange(c.StartLocal, c.EndLocal)}${c.ForName ? ` · ${c.ForName}` : ''}`;

/** The board's reason for cancelling them: 3..200 characters (BookingsCancelDto). */
export const clashReasonOk = (s: string): boolean => s.trim().length >= 3 && s.trim().length <= 200;

/** "Otkazano: 2." and, when some could not be, how many. */
export function clashOutcome(a: { cancelled: number[]; refused: Array<{ BookingID: number; Code: string }> }, t: Tr): string {
    return a.refused.length > 0
        ? t('booking.clashCancelledSome', { n: a.cancelled.length, m: a.refused.length })
        : t('booking.clashCancelled', { n: a.cancelled.length });
}

// ── Što je ovo? ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export const BOOK_WHAT_IS = ['booking.whatIs.book', 'booking.whatIs.rules', 'booking.whatIs.cancel', 'booking.whatIs.price'] as const;
export const BOOKING_WHAT_IS = ['booking.whatIs.cancel', 'booking.whatIs.tooLate', 'booking.whatIs.price'] as const;
export const COURTS_WHAT_IS = ['booking.whatIs.sheet', 'booking.whatIs.names', 'booking.whatIs.blocks'] as const;
