/**
 * PRIVATE LESSONS WITH A COACH (PLAN §4.19; task 72), in one readable place. THE PROCEDURES DECIDE (mysql/proc/Lessons/, and
 * Courts/BookingCreate, CourtBusyFill for the court a slot holds); these pure functions say the same thing for the DTOs, the
 * screens and the specs:
 *   typeRefusal         LessonTypeSave's checks of a type and its packs (118086)
 *   settingsRefusal     ClubLessonSettingsSave's checks (118100)
 *   slotPieces          LessonSlotsOpen: the span cut into slots, repeated weekly (118087 when it does not fit)
 *   isMinorOn           a member is a minor on that day (no birth date = a minor): the coach's clearance is asked
 *   bookBill            LessonBook: what a player owes at booking (a pack: nothing, it was the pack's charge)
 *   cancelOwes          LessonCancel: what a cancelled player owes and whether the pack lesson comes back
 *   markOwes            LessonMark: what a marked player owes (Održan, Nije došao, taken back)
 *   packUsable          LessonBook: may this pack pay for this lesson
 *   lessonChargeName / packChargeName / noShowChargeName   the charge's PlanName (always Croatian, as the slips)
 *   hoursCsv            the coach hours' CSV (ClubLessonHours)
 * lessons.spec.ts reads the procs against this file; lessons.db.spec.ts runs them. The app's utils/lessonView.ts copies slotPieces,
 * typeRefusal, packUsable and cancelOwes (its test, utils/__tests__/lessonView.test.ts, imports this file and runs both on the same input).
 */

export const BILL_ATS = ['booking', 'held'] as const;
export type BillAt = (typeof BILL_ATS)[number];
export const LESSON_LATE_CANCELS = ['none', 'half', 'all'] as const;
export type LessonLateCancel = (typeof LESSON_LATE_CANCELS)[number];
export const OUTCOMES = ['', 'held', 'no_show'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface LessonSettings {
    BillAt: BillAt; DueDays: number; CancelHours: number; LateCancel: LessonLateCancel; NoShowCents: number;
}
/** No row in LessonSettings = these (LessonSettingsRead between its LESSON-DEFAULTS markers). */
export const DEFAULT_LESSON_SETTINGS: LessonSettings = { BillAt: 'booking', DueDays: 8, CancelHours: 24, LateCancel: 'all', NoShowCents: 0 };

/** The ranges of a type and its packs (LessonTypeSave, the DTOs). */
export const TYPE_RANGES = {
    nameMin: 2, nameMax: 60, minutesMin: 15, minutesMax: 240, minutesStep: 15, playersMin: 1, playersMax: 4, priceMax: 100_000,
    packLessonsMin: 2, packLessonsMax: 50, packPriceMax: 1_000_000, weeksMin: 1, weeksMax: 104, offersMax: 5,
} as const;
/** The settings' ranges (ClubLessonSettingsSave). */
export const SETTINGS_RANGES = { dueMax: 90, cancelHoursMax: 168, noShowMax: 100_000 } as const;
/** A slot: on 15 minutes, the same day, at most 180 days ahead, repeated at most 14 weeks on (98 days), 200 slots at a time. */
export const SLOT_RANGES = { step: 15, aheadDays: 180, repeatDays: 98, maxSlots: 200, lenMin: 15, lenMax: 240 } as const;

export interface PackOfferIn { OfferID?: number | null; Lessons: number; PriceCents: number; ValidWeeks: number }
export interface TypeIn { Name: string; Minutes: number; MaxPlayers: number; PriceCents: number; Offers: readonly PackOfferIn[] }

const intIn = (n: unknown, lo: number, hi: number): boolean => typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;

/** LessonTypeSave's checks, in its order: 118086 (the name, the length on 15 minutes, 1-4 players, the price, the packs). */
export function typeRefusal(t: TypeIn): number | null {
    const r = TYPE_RANGES;
    const name = t.Name.trim();
    if (name.length < r.nameMin || name.length > r.nameMax) return 118086;
    if (!intIn(t.Minutes, r.minutesMin, r.minutesMax) || t.Minutes % r.minutesStep !== 0) return 118086;
    if (!intIn(t.MaxPlayers, r.playersMin, r.playersMax) || !intIn(t.PriceCents, 0, r.priceMax)) return 118086;
    if (t.Offers.length > r.offersMax) return 118086;
    for (const o of t.Offers) {
        if (!intIn(o.Lessons, r.packLessonsMin, r.packLessonsMax) || !intIn(o.PriceCents, 0, r.packPriceMax) || !intIn(o.ValidWeeks, r.weeksMin, r.weeksMax)) return 118086;
    }
    return null;
}

/** ClubLessonSettingsSave's checks: 118100. */
export function settingsRefusal(s: LessonSettings): number | null {
    if (!(BILL_ATS as readonly string[]).includes(s.BillAt) || !(LESSON_LATE_CANCELS as readonly string[]).includes(s.LateCancel)) return 118100;
    if (!intIn(s.DueDays, 0, SETTINGS_RANGES.dueMax) || !intIn(s.CancelHours, 0, SETTINGS_RANGES.cancelHoursMax)
        || !intIn(s.NoShowCents, 0, SETTINGS_RANGES.noShowMax)) return 118100;
    return null;
}

/** 'YYYY-MM-DD' + n days (UTC arithmetic on a calendar day). */
export const addDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
const minutesOf = (local: string): number => Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
const at = (day: string, min: number): string => `${day} ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export interface SlotPiece { start: string; end: string }
/**
 * LessonSlotsOpen's slots: the span [start, end) of the first day cut into pieces of `slotMinutes` (0 = the whole span), and the same
 * on every 7th day up to `repeatUntil` (null = once). The times are Zagreb's wall clock 'YYYY-MM-DD HH:MM'; `now` too. 118087 when the
 * times do not fit (the proc's checks, in its order), else the pieces.
 */
export function slotPieces(startLocal: string, endLocal: string, slotMinutes: number, repeatUntil: string | null, now: string): SlotPiece[] | 118087 {
    const day = startLocal.slice(0, 10);
    const from = minutesOf(startLocal);
    const to = minutesOf(endLocal);
    const span = to - from;
    const len = slotMinutes === 0 ? span : slotMinutes;
    const until = repeatUntil ?? day;
    if (endLocal.slice(0, 10) !== day || span <= 0 || from % SLOT_RANGES.step !== 0 || to % SLOT_RANGES.step !== 0) return 118087;
    if (len < SLOT_RANGES.lenMin || len > SLOT_RANGES.lenMax || len % SLOT_RANGES.step !== 0 || span % len !== 0) return 118087;
    if (startLocal.slice(0, 16) <= now.slice(0, 16) || day > addDays(now.slice(0, 10), SLOT_RANGES.aheadDays)) return 118087;
    if (until < day || until > addDays(day, SLOT_RANGES.repeatDays)) return 118087;
    const out: SlotPiece[] = [];
    for (let d = day; d <= until; d = addDays(d, 7)) {
        for (let m = from; m < to; m += len) out.push({ start: at(d, m), end: at(d, m + len) });
    }
    return out.length > SLOT_RANGES.maxSlots ? 118087 : out;
}

/** A minor on that day: no birth date, or under 18 (the procs: BirthDate IS NULL OR BirthDate > day - 18 years). */
export function isMinorOn(birthDate: string | null, day: string): boolean {
    if (!birthDate) return true;
    const y = Number(day.slice(0, 4)) - 18;
    const eighteen = `${String(y)}${day.slice(4, 10)}`;
    // Feb 29 minus 18 years is Feb 28 in MySQL's INTERVAL arithmetic
    const cut = eighteen.endsWith('-02-29') && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? `${String(y)}-02-28` : eighteen;
    return birthDate > cut;
}

/** LessonBook: what a player owes at booking -- the type's price when billed at booking; a pack lesson nothing (its pack was charged). */
export const bookBill = (billAt: BillAt, priceCents: number, fromPack: boolean): number => (fromPack || billAt !== 'booking' ? 0 : priceCents);

export interface CancelAsk {
    /** inside the cancel window (only the staff can cancel then) */
    late: boolean;
    /** the staff waived it, or the coach / the board cancelled the whole lesson */
    waive: boolean;
    rule: LessonLateCancel;
    priceCents: number;
    fromPack: boolean;
}
/** LessonCancel: what the player owes after a cancel and whether the pack lesson comes back. */
export function cancelOwes(a: CancelAsk): { billCents: number; packBack: boolean } {
    const free = !a.late || a.waive || a.rule === 'none';
    if (free) return { billCents: 0, packBack: a.fromPack };
    if (a.fromPack) return { billCents: 0, packBack: false };
    return { billCents: a.rule === 'half' ? Math.floor((a.priceCents + 1) / 2) : a.priceCents, packBack: false };
}

/** LessonMark: what a marked player owes (a pack lesson nothing; Održan / Nije došao the price; taken back: as at booking). */
export const markOwes = (outcome: Outcome, billAt: BillAt, priceCents: number, fromPack: boolean): number =>
    (fromPack ? 0 : outcome === 'held' || outcome === 'no_show' || billAt === 'booking' ? priceCents : 0);

export interface PackRow { MemberID: number; TypeID: number; Status: string; Lessons: number; Used: number; ValidUntil: string }
/** LessonBook: a pack pays for a lesson of that member and type, while active, with a lesson left, valid on the lesson's day. */
export const packUsable = (p: PackRow, memberID: number, typeID: number, lessonDay: string): boolean =>
    p.MemberID === memberID && p.TypeID === typeID && p.Status === 'active' && p.Used < p.Lessons && p.ValidUntil >= lessonDay;

/** A pack bought today is valid for `weeks` weeks (the proc: today + INTERVAL weeks WEEK). */
export const packValidUntil = (today: string, weeks: number): string => addDays(today, weeks * 7);

const dm = (local: string): string => `${String(Number(local.slice(8, 10)))}.${String(Number(local.slice(5, 7)))}.`;
/** 'Privatni sat 60 min, 22.12. 17:00-18:00' (+ ', kasno otkazano'): LessonPlayerBill's name, at most 80 characters. */
export const lessonChargeName = (typeName: string, startLocal: string, endLocal: string, late: boolean): string =>
    `${typeName.slice(0, 48)}, ${dm(startLocal)} ${startLocal.slice(11, 16)}-${endLocal.slice(11, 16)}${late ? ', kasno otkazano' : ''}`.slice(0, 80);
/** 'Paket 5 × Privatni sat 60 min': the pack's one charge (LessonBook). */
export const packChargeName = (lessons: number, typeName: string): string => `Paket ${String(lessons)} × ${typeName}`.slice(0, 80);
/** 'Nedolazak: Privatni sat 60 min, 22.12. 17:00': the no-show fee (LessonMark). */
export const noShowChargeName = (typeName: string, startLocal: string): string =>
    `Nedolazak: ${typeName.slice(0, 48)}, ${dm(startLocal)} ${startLocal.slice(11, 16)}`.slice(0, 80);

/** A CSV cell: `;`-separated, quoted when it must be, a formula's first character escaped (PLAN §5.12; treasuryRules.ts' rule). */
const csvCell = (v: string): string => {
    const s = /^[=+\-@\t\r]/.test(v) && !/^-\d+(,\d+)?$/.test(v) ? `'${v}` : v;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const HOURS_COLUMNS = ['Trener', 'Mjesec', 'Održani sati', 'Minuta', 'Sati (h)', 'Igrača na održanim', 'Nije došao', 'Neoznačeni', 'Otkazani'] as const;
export interface HoursRow { CoachName: string; Month: string; Held: number; Minutes: number; Players: number; NoShow: number; Unmarked: number; Cancelled: number }
/** The coach hours as CSV (UTF-8 with a BOM, ';', CRLF, as the treasury's): one row per coach; '202612' -> '12/2026'; hours with a comma. */
export function hoursCsv(rows: readonly HoursRow[]): Buffer {
    const month = (m: string): string => (/^\d{6}$/.test(m) ? `${m.slice(4, 6)}/${m.slice(0, 4)}` : m);
    const hours = (min: number): string => (Math.round((min / 60) * 100) / 100).toFixed(2).replace('.', ',');
    const lines = [HOURS_COLUMNS.join(';'), ...rows.map((r) => [r.CoachName, month(r.Month), String(r.Held), String(r.Minutes), hours(r.Minutes),
        String(r.Players), String(r.NoShow), String(r.Unmarked), String(r.Cancelled)].map(csvCell).join(';'))];
    return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}
