/**
 * PRIVATE LESSONS IN THE APP (task 72; PLAN §4.19; docs/LAYOUT-ONE-HAND.md: one question per screen, asking on the page). Pure: the
 * screens (screens/LessonsScreen -- "Moje" ☰ › Privatni sati and its walk --, screens/LessonScreen, screens/KlubLessonsScreen, the
 * Raspored rows) read the API and draw what this says (utils/__tests__/lessonView.test.ts).
 *
 * THE RULES OFFERED HERE ARE THE API'S: `slotPieces`, `typeRefusal`, `packUsable` and `cancelOwes` below are copies of
 * api/src/modules/core/lessons/lessonRules.ts (the procs' checks), and the test imports that file and runs both on the same random
 * input. The API decides again on every call (a slot taken a second ago comes back as its sentence, 118092).
 * Times are Zagreb's wall clock, 'YYYY-MM-DD HH:MM[:SS]', as the API sends them.
 *
 * WHO: a lesson is booked for my own record or my child's as a FULL guardian, never as a helper (the API's 118103); a coach who may
 * not take minors is refused with a neutral sentence (118094) -- why is on the coach's own page only.
 */
import { formatEur } from '@library/services/feesService';
import type {
    CoachMeAnswer, CoachSlotRow, LessonBookInput, LessonDetail, LessonFreeSlot, LessonLateCancel, LessonOfferRow, LessonOptionsAnswer, LessonOutcome,
    LessonPackRow, LessonPlayerRow, LessonSlotsInput, LessonTypeInput, LessonTypeRow, MinorsWhy, MyLessonRow,
} from '@library/services/lessonsService';
import type { ToneKind } from './tone';

type Tr = (key: string, vars?: Record<string, unknown>) => string;
type Lang = 'hr' | 'en';

// ── the wall clock ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** 'YYYY-MM-DD' + n days (a calendar day, UTC arithmetic). */
export const addDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
const minutesOf = (local: string): number => Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
const at = (day: string, min: number): string => `${day} ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const clockOf = (local: string): string => local.slice(11, 16);
export const timeRange = (start: string, end: string): string => `${clockOf(start)}–${clockOf(end)}`;

// ── the API's rules, copied (lessonRules.ts) ─────────────────────────────────────────────────────────────────────────────────

export const SLOT_RANGES = { step: 15, aheadDays: 180, repeatDays: 98, maxSlots: 200, lenMin: 15, lenMax: 240 } as const;
export const TYPE_RANGES = {
    nameMin: 2, nameMax: 60, minutesMin: 15, minutesMax: 240, minutesStep: 15, playersMin: 1, playersMax: 4, priceMax: 100_000,
    packLessonsMin: 2, packLessonsMax: 50, packPriceMax: 1_000_000, weeksMin: 1, weeksMax: 104, offersMax: 5,
} as const;

/** LessonSlotsOpen's slots (lessonRules.ts `slotPieces`): the span cut into pieces, repeated every 7th day; 118087 when it does not fit. */
export function slotPieces(startLocal: string, endLocal: string, slotMinutes: number, repeatUntil: string | null, now: string): Array<{ start: string; end: string }> | 118087 {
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
    const out: Array<{ start: string; end: string }> = [];
    for (let d = day; d <= until; d = addDays(d, 7)) {
        for (let m = from; m < to; m += len) out.push({ start: at(d, m), end: at(d, m + len) });
    }
    return out.length > SLOT_RANGES.maxSlots ? 118087 : out;
}

const intIn = (n: unknown, lo: number, hi: number): boolean => typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;
/** LessonTypeSave's checks (lessonRules.ts `typeRefusal`): 118086 or null. */
export function typeRefusal(t: { Name: string; Minutes: number; MaxPlayers: number; PriceCents: number; Offers: ReadonlyArray<{ Lessons: number; PriceCents: number; ValidWeeks: number }> }): number | null {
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

/** LessonBook (lessonRules.ts `packUsable`): a pack pays for a lesson of that member and type, with a lesson left, valid that day. */
export const packUsable = (p: Pick<LessonPackRow, 'MemberID' | 'TypeID' | 'Lessons' | 'Used' | 'ValidUntil'> & { Status?: string }, memberID: number, typeID: number, lessonDay: string): boolean =>
    Number(p.MemberID) === memberID && Number(p.TypeID) === typeID && (p.Status ?? 'active') === 'active' && Number(p.Used) < Number(p.Lessons) && p.ValidUntil >= lessonDay;

/** LessonCancel (lessonRules.ts `cancelOwes`): what a cancelled player owes, and whether the pack lesson comes back. */
export function cancelOwes(a: { late: boolean; waive: boolean; rule: LessonLateCancel; priceCents: number; fromPack: boolean }): { billCents: number; packBack: boolean } {
    const free = !a.late || a.waive || a.rule === 'none';
    if (free) return { billCents: 0, packBack: a.fromPack };
    if (a.fromPack) return { billCents: 0, packBack: false };
    return { billCents: a.rule === 'half' ? Math.floor((a.priceCents + 1) / 2) : a.priceCents, packBack: false };
}

// ── Rezerviraj sat: the walk ─────────────────────────────────────────────────────────────────────────────────────────────────

export type LessonStep = 'club' | 'coach' | 'type' | 'whom' | 'when' | 'pay' | 'summary';
/** How it is paid: a single lesson, from a pack I have, or buying a pack with this lesson. */
export type LessonPay = { kind: 'single' } | { kind: 'pack'; PackID: number } | { kind: 'offer'; OfferID: number };
export interface LessonDraft {
    clubID: number; coachUserID: number; typeID: number; forMemberID: number; slotID: number; slotStart: string; slotEnd: string; placeName: string;
    pay: LessonPay | null;
}
export const emptyLessonDraft = (clubID = 0): LessonDraft => ({ clubID, coachUserID: 0, typeID: 0, forMemberID: 0, slotID: 0, slotStart: '', slotEnd: '', placeName: '', pay: null });

export const lessonClubs = (o: LessonOptionsAnswer | null): LessonOptionsAnswer['clubs'] => o?.clubs ?? [];
export const lessonCoaches = (o: LessonOptionsAnswer | null, clubID: number): LessonOptionsAnswer['coaches'] =>
    (o?.coaches ?? []).filter((c) => Number(c.ClubID) === clubID);
/** The coach's own types and the club's (no coach), active ones (the API sends only those). */
export const lessonTypes = (o: LessonOptionsAnswer | null, clubID: number, coachUserID: number): LessonTypeRow[] =>
    (o?.types ?? []).filter((t) => Number(t.ClubID) === clubID && (t.CoachUserID === null || Number(t.CoachUserID) === 0 || Number(t.CoachUserID) === coachUserID));
/** Za koga?: my own record and my children as a FULL guardian -- the API never sends a helper's. */
export const lessonWhom = (o: LessonOptionsAnswer | null, clubID: number): LessonOptionsAnswer['members'] =>
    (o?.members ?? []).filter((m) => Number(m.ClubID) === clubID && (m.Level === 'own' || m.Level === 'full'));
export const typeOf = (o: LessonOptionsAnswer | null, typeID: number): LessonTypeRow | null => (o?.types ?? []).find((t) => Number(t.TypeID) === typeID) ?? null;
export const offersOf = (o: LessonOptionsAnswer | null, typeID: number): LessonOfferRow[] => (o?.offers ?? []).filter((x) => Number(x.TypeID) === typeID);
export const packsFor = (o: LessonOptionsAnswer | null, memberID: number, typeID: number, day: string): LessonPackRow[] =>
    (o?.packs ?? []).filter((p) => packUsable(p, memberID, typeID, day));

/** Kako plaćate?: the packs that pay for it first (the one running out soonest), then a single lesson, then the packs to buy. */
export function payChoices(o: LessonOptionsAnswer | null, d: LessonDraft): LessonPay[] {
    const packs = packsFor(o, d.forMemberID, d.typeID, d.slotStart.slice(0, 10)).sort((a, b) => a.ValidUntil.localeCompare(b.ValidUntil));
    return [
        ...packs.map((p): LessonPay => ({ kind: 'pack', PackID: Number(p.PackID) })),
        { kind: 'single' },
        ...offersOf(o, d.typeID).map((x): LessonPay => ({ kind: 'offer', OfferID: Number(x.OfferID) })),
    ];
}
export const samePay = (a: LessonPay | null, b: LessonPay): boolean =>
    !!a && a.kind === b.kind && (a.kind !== 'pack' || (b.kind === 'pack' && a.PackID === b.PackID)) && (a.kind !== 'offer' || (b.kind === 'offer' && a.OfferID === b.OfferID));

/** The walk's pages: a question with one answer is skipped (it is preselected), Kako plaćate? only when there is more than one way. */
export function lessonSteps(c: { clubs: number; coaches: number; types: number; whom: number; pays: number }): LessonStep[] {
    return [
        ...(c.clubs > 1 ? ['club' as const] : []),
        ...(c.coaches === 1 ? [] : ['coach' as const]),
        ...(c.types === 1 ? [] : ['type' as const]),
        ...(c.whom === 1 ? [] : ['whom' as const]),
        'when' as const,
        ...(c.pays > 1 ? ['pay' as const] : []),
        'summary' as const,
    ];
}
export function nextLessonStep(steps: readonly LessonStep[], at: LessonStep): LessonStep {
    const i = steps.indexOf(at);
    return i >= 0 && i + 1 < steps.length ? steps[i + 1] : 'summary';
}

/** What Rezerviraj sends: a pack's id, or the offer bought with it; a single lesson neither (the API: 42223 for both). */
export function lessonBookBody(d: LessonDraft): LessonBookInput {
    return {
        SlotID: d.slotID, TypeID: d.typeID, ForMemberID: d.forMemberID,
        ...(d.pay?.kind === 'pack' ? { PackID: d.pay.PackID } : {}),
        ...(d.pay?.kind === 'offer' ? { OfferID: d.pay.OfferID } : {}),
    };
}
/** Why Rezerviraj is off (an i18n key), in the walk's order; null = it may be sent. */
export function lessonBookReason(d: LessonDraft): string | null {
    if (!d.clubID || !d.coachUserID) return 'lessons.reasonCoach';
    if (!d.typeID) return 'lessons.reasonType';
    if (!d.forMemberID) return 'lessons.reasonWhom';
    if (!d.slotID) return 'lessons.reasonWhen';
    return null;
}

/** "25,00 €", "Iz paketa, ostalo 4" (after this one), "Paket 5 × Privatni sat 60 min · 110,00 €" (+ the lessons it leaves). */
export function payWords(p: LessonPay, o: LessonOptionsAnswer | null, d: Pick<LessonDraft, 'typeID'>, t: Tr, lang: Lang = 'hr'): { title: string; line: string | null } {
    const type = typeOf(o, d.typeID);
    if (p.kind === 'single') {
        const price = Number(type?.PriceCents ?? 0);
        return { title: t('lessons.paySingle'), line: price > 0 ? formatEur(price, lang) : t('lessons.free') };
    }
    if (p.kind === 'pack') {
        const pk = (o?.packs ?? []).find((x) => Number(x.PackID) === p.PackID);
        const left = Math.max(0, Number(pk?.Left ?? 0) - 1);
        return { title: t('lessons.payPack', { name: pk?.Name ?? '' }), line: t('lessons.packLeftAfter', { n: left, until: dayLabel(pk?.ValidUntil ?? '') }) };
    }
    const x = (o?.offers ?? []).find((y) => Number(y.OfferID) === p.OfferID);
    return {
        title: t('lessons.payOffer', { n: Number(x?.Lessons ?? 0), name: type?.Name ?? '' }),
        line: t('lessons.offerLine', { amount: formatEur(Number(x?.PriceCents ?? 0), lang), left: Math.max(0, Number(x?.Lessons ?? 0) - 1), weeks: Number(x?.ValidWeeks ?? 0) }),
    };
}

/** The summary's price line: what it costs and when the club charges it. */
export function priceLine(d: LessonDraft, o: LessonOptionsAnswer | null, t: Tr, lang: Lang = 'hr'): string {
    const club = (o?.clubs ?? []).find((c) => Number(c.ClubID) === d.clubID);
    const pay = d.pay ?? { kind: 'single' as const };
    const w = payWords(pay, o, d, t, lang);
    if (pay.kind === 'pack') return w.line ?? '';
    if (pay.kind === 'offer') return t('lessons.offerCharged', { line: w.line ?? '' });
    const price = Number(typeOf(o, d.typeID)?.PriceCents ?? 0);
    if (price <= 0) return t('lessons.free');
    return club?.BillAt === 'held' ? t('lessons.chargedHeld', { amount: formatEur(price, lang) }) : t('lessons.chargedBooking', { amount: formatEur(price, lang) });
}

/** '22.12.' and '22.12.2026' (the year when it is not this one). */
export const dayLabel = (day: string, thisYear?: string): string => {
    if (!/^\d{4}-\d{2}-\d{2}/.test(day)) return day;
    const dm = `${String(Number(day.slice(8, 10)))}.${String(Number(day.slice(5, 7)))}.`;
    return thisYear && day.slice(0, 4) !== thisYear ? `${dm}${day.slice(0, 4)}.` : dm;
};

/** Kada?: a free time's row -- "Utorak 22.12. · 17:00–18:00", the court or "bez terena", seats left in a group lesson. */
export function freeSlotRow(s: LessonFreeSlot, weekday: string, t: Tr): { title: string; line: string } {
    const seats = Number(s.SeatsLeft);
    const place = s.PlaceName ? s.PlaceName : t('lessons.noCourt');
    return {
        title: `${weekday} ${dayLabel(s.StartLocal.slice(0, 10))} · ${timeRange(s.StartLocal, s.EndLocal)}`,
        line: s.LessonID ? `${place} · ${t('lessons.seatsLeft', { n: seats })}` : place,
    };
}

// ── my lessons (Privatni sati, Raspored) ───────────────────────────────────────────────────────────────────────────────────

/** A lesson's row: "Privatni sat 60 min · 17:00–18:00", "Mia Servić · Toni Reketić · Teren 3", cancelled or the pack's count in words. */
export function lessonRow(r: Pick<MyLessonRow, 'Role' | 'TypeName' | 'StartLocal' | 'EndLocal' | 'ForName' | 'CoachName' | 'PlaceName' | 'Status' | 'Players' | 'PackLeft'>, t: Tr):
    { title: string; line: string; value: string | null; tone: ToneKind | null } {
    const cancelled = r.Status === 'cancelled';
    const coach = r.Role === 'coach';
    return {
        title: `${r.TypeName} · ${timeRange(r.StartLocal, r.EndLocal)}`,
        line: [coach ? t('lessons.youTeach', { n: Number(r.Players) }) : r.ForName, coach ? null : r.CoachName, r.PlaceName || null].filter(Boolean).join(' · '),
        value: cancelled ? t('lessons.cancelledWord') : !coach && r.PackLeft !== null && r.PackLeft !== undefined ? t('lessons.packLeft', { n: Number(r.PackLeft) }) : null,
        tone: cancelled ? 'bad' : null,
    };
}
/** Raspored's pick, as its events': 'all', 'me' (my own record, and the lessons I give), or a child's PersonID. */
export function lessonPicked(r: Pick<MyLessonRow, 'Role' | 'PersonID' | 'Level'>, pick: 'all' | 'me' | number, myPersonID: number | null): boolean {
    if (pick === 'all') return true;
    if (pick === 'me') return r.Role === 'coach' || r.Level === 'own' || (myPersonID !== null && Number(r.PersonID) === myPersonID);
    return r.Role !== 'coach' && Number(r.PersonID) === pick;
}
/** My packs, one row each: "Paket 5 × Privatni sat 60 min", "Mia · ostalo 4 · vrijedi do 1.3." */
export function packRow(p: LessonPackRow, whom: string, t: Tr): { title: string; line: string } {
    return { title: p.Name, line: [whom, t('lessons.packLeft', { n: Number(p.Left) }), t('lessons.validUntil', { day: dayLabel(p.ValidUntil) })].filter(Boolean).join(' · ') };
}

// ── a lesson's page ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export const OUTCOME_KEY: Record<Exclude<LessonOutcome, ''>, string> = { held: 'lessons.outcomeHeld', no_show: 'lessons.outcomeNoShow' };
/** A player's line on the page: the outcome in words, a pack's count (staff and the member's own adults), cancelled. */
export function playerLine(p: LessonPlayerRow, t: Tr, lang: Lang = 'hr'): string {
    const parts: string[] = [];
    if (p.Status === 'cancelled') parts.push(t('lessons.cancelledWord'));
    else if (p.Outcome === 'held' || p.Outcome === 'no_show') parts.push(t(OUTCOME_KEY[p.Outcome]));
    else parts.push(t('lessons.outcomeNone'));
    if (p.PackID && p.PackLeft !== null && p.PackLeft !== undefined) parts.push(t('lessons.fromPackLeft', { n: Number(p.PackLeft) }));
    else if (p.PriceCents !== null && p.PriceCents !== undefined && Number(p.PriceCents) > 0) parts.push(formatEur(Number(p.PriceCents), lang));
    return parts.join(' · ');
}

export type LessonAction = 'cancel' | 'contact' | 'none';
/** The page's answer and what Otkaži offers: mine until the club's time, the coach's and the board's any time with a reason. */
export function lessonPage(d: LessonDetail, t: Tr): { word: string; tone: ToneKind; action: LessonAction; needsReason: boolean } {
    const l = d.lesson;
    if (l.Status === 'cancelled') return { word: t('lessons.cancelledWord'), tone: 'bad', action: 'none', needsReason: false };
    if (Number(l.Over) === 1) return { word: t('lessons.overWord'), tone: 'good', action: 'none', needsReason: false };
    if (Number(d.my.CanCancelAny) === 1) return { word: t('lessons.bookedWord'), tone: 'good', action: 'cancel', needsReason: true };
    if (Number(d.my.CanCancel) === 1) return { word: t('lessons.bookedWord'), tone: 'good', action: 'cancel', needsReason: false };
    const mine = d.players.some((p) => Number(p.Mine) === 1 && p.Status === 'booked');
    return { word: t('lessons.bookedWord'), tone: 'good', action: mine ? 'contact' : 'none', needsReason: false };
}
export function lessonFacts(d: LessonDetail, dayWords: string, t: Tr): Array<readonly [string, string]> {
    const l = d.lesson;
    return [
        [t('lessons.factWhen'), `${dayWords} · ${timeRange(l.StartLocal, l.EndLocal)}`],
        [t('lessons.factCoach'), l.CoachName || '—'],
        [t('lessons.factType'), `${l.TypeName} · ${t('lessons.minutes', { n: Number(l.Minutes) })}`],
        [t('lessons.factCourt'), l.PlaceName || t('lessons.noCourt')],
        ...(l.Status === 'cancelled' && l.CancelReason ? [[t('lessons.factReason'), l.CancelledByName ? `${l.CancelReason} (${l.CancelledByName})` : l.CancelReason] as const] : []),
        ...(Number(l.Over) === 0 && l.Status === 'booked' && Number(d.my.CanCancel) === 1 ? [[t('lessons.factCancelUntil'), `${dayLabel(d.my.CancelUntil.slice(0, 10))} ${clockOf(d.my.CancelUntil)}`] as const] : []),
    ];
}
/** The members I may cancel for (mine, booked); the whole lesson for the coach and the board (memberID 0). */
export const myBookedPlayers = (d: LessonDetail): LessonPlayerRow[] => d.players.filter((p) => Number(p.Mine) === 1 && p.Status === 'booked');
/** Održan / Nije došao: offered for a booked player once the lesson started, to its coach and the board (`CanMark`). */
export const markShown = (d: LessonDetail, p: LessonPlayerRow): boolean => Number(d.my.CanMark) === 1 && p.Status === 'booked';
/** A tap on the chosen outcome takes it back (''), another sets it. */
export const markNext = (p: Pick<LessonPlayerRow, 'Outcome'>, tapped: 'held' | 'no_show'): LessonOutcome => ((p.Outcome ?? '') === tapped ? '' : tapped);
export const cancelReasonOk = (reason: string, needsReason: boolean): boolean => !needsReason || reason.trim().length >= 3;
/** The message row ("Poruka igraču i roditeljima"): the coach and the board, for a member player. */
export const messageShown = (d: LessonDetail): boolean => (Number(d.my.IsCoach) === 1 || Number(d.my.Staff) === 1) && d.players.some((p) => p.Status === 'booked');

// ── the coach's side ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export const MINORS_WHY_KEY: Record<Exclude<MinorsWhy, ''>, string> = { ban: 'lessons.whyBan', missing: 'lessons.whyMissing', expired: 'lessons.whyExpired' };
/** The coach's own page: may I take minors, and why not ("Lessons with a minor wait for …"). */
export function minorsLine(me: CoachMeAnswer['me'], t: Tr): { word: string; tone: ToneKind; line: string } {
    if (Number(me.MinorsOk) === 1) return { word: t('lessons.minorsOk'), tone: 'good', line: t('lessons.minorsOkLine') };
    const why = me.MinorsWhy && me.MinorsWhy in MINORS_WHY_KEY ? MINORS_WHY_KEY[me.MinorsWhy as Exclude<MinorsWhy, ''>] : 'lessons.whyMissing';
    return { word: t('lessons.minorsNo'), tone: 'warn', line: t(why) };
}
/** The month's count for the coach: "Održano 6 · 6 h · Nije došao 1 · Neoznačeno 2". */
export function monthLine(m: CoachMeAnswer['month'], t: Tr): string {
    const h = Math.round((Number(m.Minutes) / 60) * 10) / 10;
    return [t('lessons.monthHeld', { n: Number(m.Held) }), t('lessons.hours', { n: String(h).replace('.', ',') }),
        ...(Number(m.NoShow) > 0 ? [t('lessons.monthNoShow', { n: Number(m.NoShow) })] : []),
        ...(Number(m.Unmarked) > 0 ? [t('lessons.monthUnmarked', { n: Number(m.Unmarked) })] : [])].join(' · ');
}
/** My slot's row: free, or booked with the type and players. */
export function coachSlotRow(s: CoachSlotRow, weekday: string, t: Tr): { title: string; line: string; value: string; tone: ToneKind } {
    const booked = !!s.LessonID;
    return {
        title: `${weekday} ${dayLabel(s.StartLocal.slice(0, 10))} · ${timeRange(s.StartLocal, s.EndLocal)}`,
        line: [s.PlaceName || t('lessons.noCourt'), booked ? `${s.TypeName ?? ''} · ${t('lessons.players', { n: Number(s.Players), max: Number(s.MaxPlayers ?? 1) })}` : null].filter(Boolean).join(' · '),
        value: booked ? t('lessons.slotBooked') : t('lessons.slotFree'),
        tone: booked ? 'warn' : 'good',
    };
}

/** Otvori termine: one question per page -- the day, from, to, the length of one lesson, the court, weekly until. */
export type SlotStep = 'day' | 'from' | 'to' | 'length' | 'court' | 'repeat' | 'until' | 'summary';
export const SLOT_STEPS: readonly SlotStep[] = ['day', 'from', 'to', 'length', 'court', 'repeat', 'until', 'summary'];
/** The next page: Na kojem terenu? only when the club has courts, Do kada se ponavlja? only for a weekly one. */
export function slotNext(at: SlotStep, d: Pick<SlotDraft, 'weekly'>, courts: number): SlotStep {
    const walk = SLOT_STEPS.filter((s) => (s !== 'court' || courts > 0) && (s !== 'until' || d.weekly));
    const i = walk.indexOf(at);
    return i >= 0 && i + 1 < walk.length ? walk[i + 1] : 'summary';
}
export interface SlotDraft { day: string; from: string; to: string; length: number; placeID: number; weekly: boolean; until: string }
export const emptySlotDraft = (day: string): SlotDraft => ({ day, from: '17:00', to: '18:00', length: 60, placeID: 0, weekly: false, until: addDays(day, 28) });
/** The lengths offered for the span: those that cut it in whole lessons (0 = one over the whole span). */
export function slotLengths(d: Pick<SlotDraft, 'from' | 'to'>): number[] {
    const span = minutesOf(`0000-00-00 ${d.to}`) - minutesOf(`0000-00-00 ${d.from}`);
    return [30, 45, 60, 90, 120].filter((n) => n <= span && span % n === 0);
}
export const slotBody = (d: SlotDraft, coachUserID: number): LessonSlotsInput => ({
    CoachUserID: coachUserID, ...(d.placeID ? { PlaceID: d.placeID } : {}), StartLocal: `${d.day} ${d.from}`, EndLocal: `${d.day} ${d.to}`,
    SlotMinutes: d.length, ...(d.weekly ? { RepeatUntil: d.until } : {}),
});
/** How many slots it opens, or why it cannot (an i18n key): the API's own pieces. */
export function slotCount(d: SlotDraft, now: string): { n: number } | { reason: string } {
    if (minutesOf(`0000-00-00 ${d.to}`) <= minutesOf(`0000-00-00 ${d.from}`)) return { reason: 'lessons.reasonToAfterFrom' };
    const p = slotPieces(`${d.day} ${d.from}`, `${d.day} ${d.to}`, d.length, d.weekly ? d.until : null, now);
    if (p === 118087) return { reason: 'errorcode.118087' };
    return { n: p.length };
}

/** Vrsta sata: one question per page -- the name, the length, the players, the price, a pack (optional). */
export type TypeStep = 'name' | 'minutes' | 'players' | 'price' | 'pack' | 'packLessons' | 'packPrice' | 'packWeeks' | 'summary';
export const TYPE_STEPS: readonly TypeStep[] = ['name', 'minutes', 'players', 'price', 'pack', 'packLessons', 'packPrice', 'packWeeks', 'summary'];
/** The next page: the pack's three questions only with a pack. */
export function typeNext(at: TypeStep, d: Pick<TypeDraft, 'pack'>): TypeStep {
    const walk = TYPE_STEPS.filter((s) => d.pack || !s.startsWith('pack') || s === 'pack');
    const i = walk.indexOf(at);
    return i >= 0 && i + 1 < walk.length ? walk[i + 1] : 'summary';
}
export interface TypeDraft { typeID: number; name: string; minutes: number; players: number; price: string; pack: boolean; packLessons: number; packPrice: string; packWeeks: number; offerID: number }
export const emptyTypeDraft = (): TypeDraft => ({ typeID: 0, name: '', minutes: 60, players: 1, price: '', pack: false, packLessons: 5, packPrice: '', packWeeks: 10, offerID: 0 });
export function typeDraftOf(t: LessonTypeRow, offers: readonly LessonOfferRow[]): TypeDraft {
    const o = offers.find((x) => Number(x.TypeID) === Number(t.TypeID) && Number(x.Active ?? 1) === 1);
    const eur = (c: number) => (c / 100).toFixed(2).replace('.', ',');
    return {
        typeID: Number(t.TypeID), name: t.Name, minutes: Number(t.Minutes), players: Number(t.MaxPlayers), price: eur(Number(t.PriceCents)),
        pack: !!o, packLessons: Number(o?.Lessons ?? 5), packPrice: o ? eur(Number(o.PriceCents)) : '', packWeeks: Number(o?.ValidWeeks ?? 10), offerID: Number(o?.OfferID ?? 0),
    };
}
/** '25', '25,5', '25,50', '1.250,00' -> cents; '' -> 0; anything else NaN. */
export function eurCents(s: string): number {
    const v = s.trim().replace(/\s/g, '').replace(/€$/, '');
    if (v === '') return 0;
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+(\.\d{1,2})?$/.test(v)) return NaN;
    const norm = /,\d{1,2}$/.test(v) || /^\d{1,3}(\.\d{3})+/.test(v) ? v.replace(/\./g, '').replace(',', '.') : v;
    return Math.round(Number(norm) * 100);
}
export const typeBody = (d: TypeDraft, coachUserID: number): LessonTypeInput => ({
    CoachUserID: coachUserID, Name: d.name.trim(), Minutes: d.minutes, MaxPlayers: d.players, PriceCents: eurCents(d.price),
    Offers: d.pack ? [{ ...(d.offerID ? { OfferID: d.offerID } : {}), Lessons: d.packLessons, PriceCents: eurCents(d.packPrice), ValidWeeks: d.packWeeks }] : [],
});
/** Why Spremi is off: the API's own check first, said by the step it belongs to. */
export function typeReason(d: TypeDraft): string | null {
    if (d.name.trim().length < TYPE_RANGES.nameMin) return 'lessons.reasonName';
    if (Number.isNaN(eurCents(d.price)) || eurCents(d.price) > TYPE_RANGES.priceMax) return 'lessons.reasonPrice';
    if (d.pack && (Number.isNaN(eurCents(d.packPrice)) || eurCents(d.packPrice) <= 0 || eurCents(d.packPrice) > TYPE_RANGES.packPriceMax)) return 'lessons.reasonPackPrice';
    const b = typeBody(d, 0);
    return typeRefusal({ Name: b.Name, Minutes: b.Minutes, MaxPlayers: b.MaxPlayers, PriceCents: b.PriceCents, Offers: b.Offers ?? [] }) ? 'errorcode.118086' : null;
}

export const LESSONS_WHAT_IS = ['lessons.whatIs', 'lessons.whatIsPack', 'lessons.whatIsCancel'] as const;
export const COACH_WHAT_IS = ['lessons.coachWhatIs', 'lessons.coachWhatIsCourt', 'lessons.coachWhatIsMinors'] as const;
