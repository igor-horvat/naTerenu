import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { CoachMeAnswer, LessonDetail, LessonOptionsAnswer, LessonPlayerRow, MyLessonRow } from '@library/services/lessonsService';
import { chargeName } from '@library/services/feesService';
import * as api from '../../../../../api/src/modules/core/lessons/lessonRules';
import * as apiCourts from '../../../../../api/src/modules/core/courts/bookingRules';
import { alertTarget } from '../alertTarget';
import { bookingRefusal } from '../bookingView';
import {
    COACH_WHAT_IS, LESSONS_WHAT_IS, MINORS_WHY_KEY, SLOT_RANGES, SLOT_STEPS, TYPE_RANGES, TYPE_STEPS, addDays, cancelOwes, cancelReasonOk, coachSlotRow,
    emptyLessonDraft, emptySlotDraft, emptyTypeDraft, eurCents, freeSlotRow, lessonBookBody, lessonBookReason, lessonClubs, lessonCoaches, lessonFacts,
    lessonPage, lessonPicked, lessonRow, lessonSteps, lessonTypes, lessonWhom, markNext, markShown, messageShown, minorsLine, monthLine, myBookedPlayers,
    nextLessonStep, packRow, packUsable, packsFor, payChoices, payWords, playerLine, priceLine, samePay, slotBody, slotCount, slotLengths, slotNext,
    slotPieces, typeBody, typeDraftOf, typeNext, typeReason, typeRefusal, type LessonDraft,
} from '../lessonView';

/**
 * Task 72 (PLAN §4.19): "Moje" ☰ › Privatni sati (the walk of Rezerviraj sat), a lesson's page (Održan, Nije došao, Otkaži, the message to the
 * player and the parents) and "Klub" ☰ › Privatni sati (the coach's free times and types). THE RULES THE APP OFFERS ARE THE API'S: lessonView's
 * copies of lessonRules.ts (LessonSlotsOpen's pieces, LessonTypeSave's checks, LessonBook's pack, LessonCancel's bill) are run against the API's
 * own file on the same random input. Then the walk, the bodies sent, the pages' words in HR and EN, and the sources.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8');
const locale = (l: 'HR' | 'EN', dir = 'app') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', dir === 'shared' ? '' : dir, `${l}.json`), 'utf8')) as Record<string, unknown>;
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const trOf = (set: Record<string, unknown>, shared: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, '')) ?? lookup(shared, key);
    assert.equal(typeof v, 'string', `the text ${key}`);
    return String(v).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars?.[k] ?? `{{${k}}}`));
};
const HR = locale('HR');
const EN = locale('EN');
const tr = trOf(HR, locale('HR', 'shared'));
const en = trOf(EN, locale('EN', 'shared'));

/** mulberry32: the same random cases every run. */
function rng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

describe('the app offers exactly what the API takes (lessonRules.ts, imported)', () => {
    it('the ranges are the API\'s', () => {
        assert.deepEqual(SLOT_RANGES, api.SLOT_RANGES);
        assert.deepEqual(TYPE_RANGES, api.TYPE_RANGES);
    });
    it('slotPieces agrees on 3 000 random asks (the span, the length, the weeks, the past and the 180 days)', () => {
        const r = rng(72);
        const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
        const nows = ['2026-12-21 10:07', '2026-12-22 17:00', '2026-12-31 23:50', '2027-02-27 08:00'];
        let fits = 0;
        for (let i = 0; i < 3000; i++) {
            const now = pick(nows);
            const day = addDays(now.slice(0, 10), Math.floor(r() * 200) - 3);
            const from = Math.floor(r() * 96) * 15 + (r() < 0.05 ? 7 : 0);
            const to = Math.min(1439, from + pick([0, 15, 30, 45, 60, 90, 120, 180, 240, 300, -30]));
            const len = pick([0, 15, 30, 45, 60, 90, 120, 240, 250, 20]);
            const until = r() < 0.4 ? null : addDays(day, Math.floor(r() * 120) - 5);
            const otherDay = r() < 0.03;
            const start = `${day} ${clock(from)}`;
            const end = `${otherDay ? addDays(day, 1) : day} ${clock(Math.max(0, to))}`;
            const a = api.slotPieces(start, end, len, until, now);
            const b = slotPieces(start, end, len, until, now);
            assert.deepEqual(b, a, `${start}–${end} / ${String(len)} until ${String(until)} at ${now}`);
            if (a !== 118087) fits++;
        }
        assert.ok(fits > 300, `enough asks fit: ${String(fits)}`);
    });
    it('typeRefusal agrees on 3 000 random types and packs', () => {
        const r = rng(7201);
        const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
        let ok = 0;
        for (let i = 0; i < 3000; i++) {
            const offers = Array.from({ length: pick([0, 0, 1, 2, 6]) }, () => ({
                Lessons: pick([1, 2, 5, 10, 50, 51]), PriceCents: pick([0, 11000, 1_000_000, 1_000_001, -1]), ValidWeeks: pick([0, 1, 10, 104, 105]),
            }));
            const t = { Name: pick(['', 'A', ' Sat ', 'Privatni sat 60 min', 'x'.repeat(61)]), Minutes: pick([0, 15, 20, 60, 240, 255, 60.5]),
                MaxPlayers: pick([0, 1, 4, 5]), PriceCents: pick([0, 2500, 100_000, 100_001, -5]), Offers: offers };
            assert.equal(typeRefusal(t), api.typeRefusal(t), JSON.stringify(t));
            if (api.typeRefusal(t) === null) ok++;
        }
        assert.ok(ok > 30, `some types pass: ${String(ok)}`);
    });
    it('packUsable and cancelOwes agree on 3 000 random asks', () => {
        const r = rng(7202);
        const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
        for (let i = 0; i < 3000; i++) {
            const p = { PackID: 1, Name: 'Paket', Left: 0, MemberID: pick([3, 4]), TypeID: pick([1, 2]), Status: pick(['active', 'cancelled', 'used']),
                Lessons: pick([5, 10]), Used: pick([0, 4, 5, 10]), ValidUntil: pick(['2026-12-21', '2027-03-01']) };
            const day = pick(['2026-12-20', '2026-12-21', '2027-03-02']);
            assert.equal(packUsable(p, 3, 1, day), api.packUsable(p, 3, 1, day), JSON.stringify([p, day]));
            const c = { late: r() < 0.5, waive: r() < 0.3, rule: pick(api.LESSON_LATE_CANCELS), priceCents: pick([0, 2500, 2501, 1]), fromPack: r() < 0.5 };
            assert.deepEqual(cancelOwes(c), api.cancelOwes(c), JSON.stringify(c));
        }
    });
    it('a court a lesson holds is refused to a booking as the API refuses it (118083, after the event, the block and the booking)', () => {
        const rules = { SlotMinutes: 30, MinMinutes: 60, MaxMinutes: 120, DaysAhead: 7, MaxOpen: 2, CancelHours: 24, MembersSeeNames: 0 };
        const lesson = { Kind: 'lesson' as const, PlaceID: 3, StartLocal: '2026-12-22 17:00', EndLocal: '2026-12-22 18:00' };
        const ask = (busy: Array<typeof lesson | { Kind: 'event'; PlaceID: number; StartLocal: string; EndLocal: string }>) => ({
            start: '2026-12-22 17:30', end: '2026-12-22 18:30', rules, staff: false, now: '2026-12-21 10:00', hours: { OpensAt: '07:00', ClosesAt: '22:00' }, busy, openCount: 0,
        });
        assert.equal(apiCourts.bookingRefusal(ask([lesson])), 118083);
        assert.equal(bookingRefusal(ask([lesson]) as never), 118083);
        const both = ask([lesson, { Kind: 'event', PlaceID: 3, StartLocal: '2026-12-22 18:00', EndLocal: '2026-12-22 19:00' }]);
        assert.equal(apiCourts.bookingRefusal(both), 118059, 'an event is said first, as BookingCreate does');
        assert.equal(bookingRefusal(both as never), 118059);
        assert.equal(apiCourts.bookingRefusal({ ...ask([lesson]), start: '2026-12-22 18:00', end: '2026-12-22 19:00' }), null, 'right after it is free');
        assert.ok(tr('errorcode.118083').length > 5);
        assert.ok(en('errorcode.118083').length > 5);
    });
    it('every refusal of the lessons has its sentence in HR and EN', () => {
        for (let c = 118083; c <= 118103; c++) { assert.ok(tr(`errorcode.${String(c)}`)); assert.ok(en(`errorcode.${String(c)}`)); }
        for (let c = 42219; c <= 42224; c++) { assert.ok(tr(`errorcode.${String(c)}`)); assert.ok(en(`errorcode.${String(c)}`)); }
    });
});

// ── TK Primjer's lessons ─────────────────────────────────────────────────────────────────────────────────────────────────

const OPTIONS: LessonOptionsAnswer = {
    clubs: [{ ClubID: 30, ClubName: 'TK Primjer', Status: 'active', BillAt: 'booking', CancelHours: 24, LateCancel: 'all' }],
    members: [
        { ClubID: 30, MemberID: 3, Name: 'Mia', Surname: 'Servić', Level: 'full', Minor: 1 },
        { ClubID: 30, MemberID: 9, Name: 'Ana', Surname: 'Servić', Level: 'own', Minor: 0 },
        { ClubID: 31, MemberID: 50, Name: 'Ana', Surname: 'Servić', Level: 'own', Minor: 0 },
    ],
    coaches: [{ ClubID: 30, CoachUserID: 77, Name: 'Toni Reketić' }, { ClubID: 31, CoachUserID: 78, Name: 'Iva' }],
    types: [
        { TypeID: 1, ClubID: 30, CoachUserID: 77, Name: 'Privatni sat 60 min', Minutes: 60, MaxPlayers: 1, PriceCents: 2500 },
        { TypeID: 2, ClubID: 30, CoachUserID: null, Name: 'Sat u paru', Minutes: 60, MaxPlayers: 2, PriceCents: 1500 },
        { TypeID: 3, ClubID: 30, CoachUserID: 99, Name: 'Kod drugog', Minutes: 60, MaxPlayers: 1, PriceCents: 1000 },
    ],
    offers: [{ OfferID: 11, TypeID: 1, Lessons: 5, PriceCents: 11000, ValidWeeks: 10 }],
    packs: [
        { PackID: 21, MemberID: 3, TypeID: 1, Name: 'Paket 5 × Privatni sat 60 min', Lessons: 5, Used: 0, Left: 5, ValidUntil: '2027-03-01' },
        { PackID: 22, MemberID: 3, TypeID: 1, Name: 'Paket 5 × Privatni sat 60 min', Lessons: 5, Used: 5, Left: 0, ValidUntil: '2027-03-01' },
        { PackID: 23, MemberID: 9, TypeID: 1, Name: 'Paket 5 × Privatni sat 60 min', Lessons: 5, Used: 1, Left: 4, ValidUntil: '2027-01-10' },
    ],
};
const draft = (p: Partial<LessonDraft> = {}): LessonDraft => ({
    ...emptyLessonDraft(30), coachUserID: 77, typeID: 1, forMemberID: 3, slotID: 40, slotStart: '2026-12-22 17:00', slotEnd: '2026-12-22 18:00', placeName: 'Teren 3', ...p,
});

describe('Rezerviraj sat: whom, the coach, the type, how it is paid, the walk, what is sent', () => {
    it('the club\'s coaches, the coach\'s types and the club\'s own (never another coach\'s), my records and my children (never a helper)', () => {
        assert.equal(lessonClubs(OPTIONS).length, 1);
        assert.deepEqual(lessonCoaches(OPTIONS, 30).map((c) => c.CoachUserID), [77]);
        assert.deepEqual(lessonTypes(OPTIONS, 30, 77).map((t) => t.TypeID), [1, 2]);
        assert.deepEqual(lessonWhom(OPTIONS, 30).map((m) => m.MemberID), [3, 9]);
        const withHelper = { ...OPTIONS, members: [...OPTIONS.members, { ClubID: 30, MemberID: 8, Name: 'Luka', Surname: 'X', Level: 'helper' as never, Minor: 1 }] };
        assert.deepEqual(lessonWhom(withHelper, 30).map((m) => m.MemberID), [3, 9], 'a helper\'s child is never offered');
    });
    it('Kako plaćate?: a pack with lessons left for that member and type first, then a single lesson, then the pack to buy', () => {
        assert.deepEqual(packsFor(OPTIONS, 3, 1, '2026-12-22').map((p) => p.PackID), [21], 'the used-up pack is not offered');
        assert.deepEqual(payChoices(OPTIONS, draft()), [{ kind: 'pack', PackID: 21 }, { kind: 'single' }, { kind: 'offer', OfferID: 11 }]);
        assert.deepEqual(payChoices(OPTIONS, draft({ typeID: 2 })), [{ kind: 'single' }], 'the pair lesson has no pack');
        assert.deepEqual(payChoices(OPTIONS, draft({ slotStart: '2027-03-02 17:00' })).map((p) => p.kind), ['single', 'offer'], 'past its day');
        assert.ok(samePay({ kind: 'pack', PackID: 21 }, { kind: 'pack', PackID: 21 }));
        assert.ok(!samePay({ kind: 'pack', PackID: 21 }, { kind: 'single' }));
        assert.ok(!samePay(null, { kind: 'single' }));
    });
    it('the walk asks only what has more than one answer, Kako plaćate? only with a choice', () => {
        assert.deepEqual(lessonSteps({ clubs: 1, coaches: 1, types: 1, whom: 1, pays: 1 }), ['when', 'summary']);
        assert.deepEqual(lessonSteps({ clubs: 2, coaches: 2, types: 2, whom: 2, pays: 3 }), ['club', 'coach', 'type', 'whom', 'when', 'pay', 'summary']);
        assert.deepEqual(lessonSteps({ clubs: 1, coaches: 0, types: 0, whom: 0, pays: 1 }), ['coach', 'type', 'whom', 'when', 'summary'], 'none is said on its page');
        const steps = lessonSteps({ clubs: 1, coaches: 1, types: 2, whom: 2, pays: 3 });
        assert.equal(nextLessonStep(steps, 'type'), 'whom');
        assert.equal(nextLessonStep(steps, 'pay'), 'summary');
        assert.equal(nextLessonStep(steps, 'club'), 'summary', 'a step not on the walk goes to the summary');
    });
    it('Rezerviraj sends the slot, the type, for whom and the pack or the offer; off with its reason until each is answered', () => {
        assert.deepEqual(lessonBookBody(draft({ pay: { kind: 'pack', PackID: 21 } })), { SlotID: 40, TypeID: 1, ForMemberID: 3, PackID: 21 });
        assert.deepEqual(lessonBookBody(draft({ pay: { kind: 'offer', OfferID: 11 } })), { SlotID: 40, TypeID: 1, ForMemberID: 3, OfferID: 11 });
        assert.deepEqual(lessonBookBody(draft({ pay: { kind: 'single' } })), { SlotID: 40, TypeID: 1, ForMemberID: 3 });
        assert.deepEqual(lessonBookBody(draft({ pay: null })), { SlotID: 40, TypeID: 1, ForMemberID: 3 });
        assert.equal(lessonBookReason(draft()), null);
        assert.equal(lessonBookReason(draft({ coachUserID: 0 })), 'lessons.reasonCoach');
        assert.equal(lessonBookReason(draft({ typeID: 0 })), 'lessons.reasonType');
        assert.equal(lessonBookReason(draft({ forMemberID: 0 })), 'lessons.reasonWhom');
        assert.equal(lessonBookReason(draft({ slotID: 0 })), 'lessons.reasonWhen');
        for (const k of ['lessons.reasonCoach', 'lessons.reasonType', 'lessons.reasonWhom', 'lessons.reasonWhen']) { assert.ok(tr(k)); assert.ok(en(k)); }
    });
    it('THE SUMMARY\'S PRICE: "iz paketa, ostalo 4" from a pack of 5, the single lesson\'s price and when it is charged, the pack bought with it', () => {
        const pack = payWords({ kind: 'pack', PackID: 21 }, OPTIONS, draft(), tr);
        assert.match(pack.line ?? '', /ostalo 4/i);
        assert.match(priceLine(draft({ pay: { kind: 'pack', PackID: 21 } }), OPTIONS, tr), /ostalo 4/i);
        assert.match(priceLine(draft({ pay: { kind: 'pack', PackID: 21 } }), OPTIONS, en, 'en'), /4 left/i);
        assert.match(priceLine(draft({ pay: { kind: 'single' } }), OPTIONS, tr), /25,00/);
        const held = { ...OPTIONS, clubs: [{ ...OPTIONS.clubs[0], BillAt: 'held' as const }] };
        assert.notEqual(priceLine(draft({ pay: { kind: 'single' } }), held, tr), priceLine(draft({ pay: { kind: 'single' } }), OPTIONS, tr), 'charged after it took place: its own words');
        assert.match(priceLine(draft({ pay: { kind: 'offer', OfferID: 11 } }), OPTIONS, tr), /110,00/);
        const free = { ...OPTIONS, types: OPTIONS.types.map((t) => ({ ...t, PriceCents: 0 })) };
        assert.equal(priceLine(draft({ pay: { kind: 'single' } }), free, tr), tr('lessons.free'));
    });
    it('a free time\'s row: the day and hours, the court or "bez terena", the seats left in a group lesson', () => {
        const row = freeSlotRow({ SlotID: 40, StartLocal: '2026-12-22 17:00:00', EndLocal: '2026-12-22 18:00:00', PlaceID: 3, PlaceName: 'Teren 3', LessonID: null, SeatsLeft: 1 }, 'Utorak', tr);
        assert.equal(row.title, 'Utorak 22.12. · 17:00–18:00');
        assert.equal(row.line, 'Teren 3');
        const group = freeSlotRow({ SlotID: 41, StartLocal: '2026-12-22 18:00', EndLocal: '2026-12-22 19:00', PlaceID: null, PlaceName: '', LessonID: 5, SeatsLeft: 1 }, 'Utorak', tr);
        assert.ok(group.line.startsWith(tr('lessons.noCourt')));
        assert.ok(group.line.includes(tr('lessons.seatsLeft', { n: 1 })));
    });
});

// ── my lessons, a lesson's page ──────────────────────────────────────────────────────────────────────────────────────────

const ROW: MyLessonRow = {
    LessonID: 5, ClubID: 30, ClubName: 'TK Primjer', Role: 'player', MemberID: 3, ForName: 'Mia Servić', TypeName: 'Privatni sat 60 min', CoachName: 'Toni Reketić',
    PlaceName: 'Teren 3', StartLocal: '2026-12-22 17:00:00', EndLocal: '2026-12-22 18:00:00', Status: 'booked', Players: 1, PackLeft: 4, PersonID: 12, Level: 'full',
};
const PLAYER: LessonPlayerRow = {
    LessonPlayerID: 1, MemberID: 3, ForName: 'Mia Servić', Status: 'booked', Mine: 1, Minor: 1, Outcome: null, PackID: 21, PackName: 'Paket', PackLeft: 4, PriceCents: 2500, BillCents: 0,
};
const detail = (my: Partial<LessonDetail['my']> = {}, lesson: Partial<LessonDetail['lesson']> = {}, players: LessonPlayerRow[] = [PLAYER]): LessonDetail => ({
    lesson: {
        LessonID: 5, ClubID: 30, CoachUserID: 77, CoachName: 'Toni Reketić', TypeName: 'Privatni sat 60 min', Minutes: 60, MaxPlayers: 1, PlaceID: 3, PlaceName: 'Teren 3',
        StartLocal: '2026-12-22 17:00:00', EndLocal: '2026-12-22 18:00:00', Status: 'booked', CancelReason: '', CancelledByName: '', Started: 0, Over: 0, Seats: 0, ...lesson,
    },
    my: { Staff: 0, IsCoach: 0, CanCancel: 1, CancelUntil: '2026-12-21 17:00:00', CanCancelAny: 0, CanMark: 0, CancelHours: 24, LateCancel: 'all', ...my },
    players, club: { ClubID: 30, ClubName: 'TK Primjer', ContactPhone: null, ContactEmail: null }, charges: [],
});

describe('Privatni sati and Raspored: my lessons', () => {
    it('a row in words: the player, the coach, the court, the pack\'s count; the coach\'s own; a cancelled one said', () => {
        const r = lessonRow(ROW, tr);
        assert.equal(r.title, 'Privatni sat 60 min · 17:00–18:00');
        assert.equal(r.line, 'Mia Servić · Toni Reketić · Teren 3');
        assert.equal(r.value, tr('lessons.packLeft', { n: 4 }));
        assert.equal(lessonRow({ ...ROW, Status: 'cancelled' }, tr).tone, 'bad');
        const coach = lessonRow({ ...ROW, Role: 'coach', Players: 2 }, tr);
        assert.ok(coach.line.startsWith(tr('lessons.youTeach', { n: 2 })));
        assert.ok(!coach.line.includes('Toni'), 'the coach is not told his own name');
    });
    it('Za koga?: all, me (my own record, the lessons I give), a child by its person', () => {
        assert.ok(lessonPicked(ROW, 'all', 1));
        assert.ok(!lessonPicked(ROW, 'me', 1));
        assert.ok(lessonPicked(ROW, 12, 1));
        assert.ok(!lessonPicked(ROW, 13, 1));
        assert.ok(lessonPicked({ ...ROW, Level: 'own', PersonID: 1 }, 'me', 1));
        assert.ok(lessonPicked({ ...ROW, Role: 'coach', PersonID: 0, Level: '' }, 'me', 1));
        assert.ok(!lessonPicked({ ...ROW, Role: 'coach', PersonID: 0, Level: '' }, 12, 1));
    });
    it('a pack\'s row: its name, whose, the lessons left and until when', () => {
        const p = packRow(OPTIONS.packs[2], 'Ana', tr);
        assert.equal(p.title, 'Paket 5 × Privatni sat 60 min');
        assert.equal(p.line, ['Ana', tr('lessons.packLeft', { n: 4 }), tr('lessons.validUntil', { day: '10.1.' })].join(' · '));
    });
    it('a lesson\'s alerts open its page (booked for the coach, cancelled for the players)', () => {
        assert.deepEqual(alertTarget('lesson_booked', 5), { push: { screen: 'lesson', lessonID: 5 } });
        assert.deepEqual(alertTarget('lesson_cancelled', '5'), { push: { screen: 'lesson', lessonID: 5 } });
    });
});

describe('a lesson\'s page: Otkaži, Održan / Nije došao, the message', () => {
    it('the member cancels until the club\'s time, then the club\'s contact; the coach and the board any time with a reason', () => {
        assert.deepEqual(lessonPage(detail(), tr).action, 'cancel');
        assert.equal(lessonPage(detail(), tr).needsReason, false);
        assert.equal(lessonPage(detail({ CanCancel: 0 }), tr).action, 'contact');
        assert.equal(lessonPage(detail({ CanCancel: 0 }, {}, [{ ...PLAYER, Mine: 0 }]), tr).action, 'none');
        const coach = lessonPage(detail({ IsCoach: 1, CanCancelAny: 1, CanCancel: 0 }), tr);
        assert.equal(coach.action, 'cancel');
        assert.equal(coach.needsReason, true);
        assert.equal(lessonPage(detail({}, { Status: 'cancelled' }), tr).action, 'none');
        assert.equal(lessonPage(detail({}, { Over: 1 }), tr).action, 'none');
        assert.ok(cancelReasonOk('', false));
        assert.ok(!cancelReasonOk(' ab ', true));
        assert.ok(cancelReasonOk('Bolestan', true));
        assert.deepEqual(myBookedPlayers(detail({}, {}, [PLAYER, { ...PLAYER, MemberID: 4, Mine: 0 }, { ...PLAYER, MemberID: 9, Status: 'cancelled' }])).map((p) => p.MemberID), [3]);
    });
    it('its facts in words: when, the coach, the type, the court, the cancel window; the reason of a cancelled one', () => {
        const f = lessonFacts(detail(), 'utorak 22.12.', tr);
        assert.deepEqual(f.map((x) => x[0]), [tr('lessons.factWhen'), tr('lessons.factCoach'), tr('lessons.factType'), tr('lessons.factCourt'), tr('lessons.factCancelUntil')]);
        assert.equal(f[0][1], 'utorak 22.12. · 17:00–18:00');
        assert.equal(f[4][1], '21.12. 17:00');
        const c = lessonFacts(detail({}, { Status: 'cancelled', CancelReason: 'Kiša', CancelledByName: 'Toni Reketić' }), 'x', tr);
        assert.equal(c[c.length - 1][1], 'Kiša (Toni Reketić)');
        assert.equal(lessonFacts(detail({}, { PlaceName: '' }), 'x', tr)[3][1], tr('lessons.noCourt'));
    });
    it('ONE TAP: Održan or Nije došao for the coach and the board once it started; the same tap again takes it back', () => {
        assert.ok(!markShown(detail(), PLAYER));
        assert.ok(markShown(detail({ CanMark: 1 }), PLAYER));
        assert.ok(!markShown(detail({ CanMark: 1 }), { ...PLAYER, Status: 'cancelled' }));
        assert.equal(markNext({ Outcome: null }, 'held'), 'held');
        assert.equal(markNext({ Outcome: 'held' }, 'held'), '');
        assert.equal(markNext({ Outcome: 'held' }, 'no_show'), 'no_show');
    });
    it('a player\'s line: the outcome in words, the pack\'s count after it or the price; cancelled', () => {
        assert.equal(playerLine(PLAYER, tr), [tr('lessons.outcomeNone'), tr('lessons.fromPackLeft', { n: 4 })].join(' · '));
        assert.equal(playerLine({ ...PLAYER, Outcome: 'held' }, tr).split(' · ')[0], tr('lessons.outcomeHeld'));
        assert.equal(playerLine({ ...PLAYER, Outcome: 'no_show', PackID: null }, tr), [tr('lessons.outcomeNoShow'), '25,00 €'].join(' · '));
        assert.equal(playerLine({ ...PLAYER, Status: 'cancelled' }, en, 'en').split(' · ')[0], en('lessons.cancelledWord'));
    });
    it('SAFEGUARDING: the message is the coach\'s and the board\'s only, "Poruka igraču i roditeljima" (never a private chat)', () => {
        assert.ok(!messageShown(detail()));
        assert.ok(messageShown(detail({ IsCoach: 1 })));
        assert.ok(messageShown(detail({ Staff: 1 })));
        assert.ok(!messageShown(detail({ IsCoach: 1 }, {}, [{ ...PLAYER, Status: 'cancelled' }])));
        assert.equal(tr('lessons.message'), 'Poruka igraču i roditeljima');
    });
});

// ── the coach's side ─────────────────────────────────────────────────────────────────────────────────────────────────────

describe('"Klub" ☰ › Privatni sati: the coach\'s page', () => {
    const me = (p: Partial<CoachMeAnswer['me']> = {}): CoachMeAnswer['me'] => ({ CoachUserID: 77, GivesLessons: 1, MinorsOk: 0, MinorsWhy: 'missing', ClubStatus: 'active', ...p });
    it('the coach\'s own profile says why lessons with a minor wait (a ban, the check missing or out of date)', () => {
        assert.equal(minorsLine(me({ MinorsOk: 1, MinorsWhy: '' }), tr).tone, 'good');
        for (const why of Object.keys(MINORS_WHY_KEY) as Array<keyof typeof MINORS_WHY_KEY>) {
            const l = minorsLine(me({ MinorsWhy: why }), tr);
            assert.equal(l.tone, 'warn');
            assert.equal(l.line, tr(MINORS_WHY_KEY[why]));
            assert.ok(en(MINORS_WHY_KEY[why]));
        }
    });
    it('the month in words; a slot free or booked', () => {
        assert.equal(monthLine({ Month: '202612', Held: 6, NoShow: 1, Unmarked: 0, Minutes: 390 }, tr),
            [tr('lessons.monthHeld', { n: 6 }), tr('lessons.hours', { n: '6,5' }), tr('lessons.monthNoShow', { n: 1 })].join(' · '));
        const free = coachSlotRow({ SlotID: 1, StartLocal: '2026-12-22 17:00', EndLocal: '2026-12-22 18:00', PlaceID: 3, PlaceName: 'Teren 3', SeriesID: 4, LessonID: null, TypeName: null, Players: 0, MaxPlayers: null }, 'Utorak', tr);
        assert.equal(free.value, tr('lessons.slotFree'));
        assert.equal(free.line, 'Teren 3');
        const booked = coachSlotRow({ SlotID: 1, StartLocal: '2026-12-22 17:00', EndLocal: '2026-12-22 18:00', PlaceID: null, PlaceName: '', SeriesID: null, LessonID: 5, TypeName: 'Sat u paru', Players: 1, MaxPlayers: 2 }, 'Utorak', tr);
        assert.equal(booked.value, tr('lessons.slotBooked'));
        assert.ok(booked.line.includes(tr('lessons.players', { n: 1, max: 2 })));
    });
    it('Otvori termine: Tuesdays 17-18 on court 3, weekly for four weeks = 5 slots; the court and the weeks asked only where they apply', () => {
        const d = { ...emptySlotDraft('2026-12-22'), placeID: 3, weekly: true, until: '2027-01-19' };
        assert.deepEqual(slotBody(d, 77), { CoachUserID: 77, PlaceID: 3, StartLocal: '2026-12-22 17:00', EndLocal: '2026-12-22 18:00', SlotMinutes: 60, RepeatUntil: '2027-01-19' });
        assert.deepEqual(slotCount(d, '2026-12-21 10:00'), { n: 5 });
        assert.deepEqual(slotCount({ ...d, weekly: false }, '2026-12-21 10:00'), { n: 1 });
        assert.deepEqual(slotCount({ ...d, to: '16:00' }, '2026-12-21 10:00'), { reason: 'lessons.reasonToAfterFrom' });
        assert.deepEqual(slotCount(d, '2026-12-22 17:30'), { reason: 'errorcode.118087' }, 'the past is refused');
        assert.deepEqual(slotBody({ ...d, placeID: 0, weekly: false }, 77), { CoachUserID: 77, StartLocal: '2026-12-22 17:00', EndLocal: '2026-12-22 18:00', SlotMinutes: 60 });
        assert.deepEqual(slotLengths({ from: '17:00', to: '19:00' }), [30, 60, 120]);
        assert.deepEqual(slotLengths({ from: '17:00', to: '17:45' }), [45]);
        const walk = (weekly: boolean, courts: number) => { const out: string[] = []; let s = SLOT_STEPS[0]; while (s !== 'summary') { out.push(s); s = slotNext(s, { weekly }, courts); } return out; };
        assert.deepEqual(walk(true, 3), ['day', 'from', 'to', 'length', 'court', 'repeat', 'until']);
        assert.deepEqual(walk(false, 0), ['day', 'from', 'to', 'length', 'repeat']);
    });
    it('Vrsta sata: what Spremi sends; a pack\'s three questions only with a pack; why Spremi is off, the API\'s check', () => {
        const d = { ...emptyTypeDraft(), name: ' Privatni sat 60 min ', price: '25', pack: true, packLessons: 5, packPrice: '110,00', packWeeks: 10 };
        assert.deepEqual(typeBody(d, 77), { CoachUserID: 77, Name: 'Privatni sat 60 min', Minutes: 60, MaxPlayers: 1, PriceCents: 2500, Offers: [{ Lessons: 5, PriceCents: 11000, ValidWeeks: 10 }] });
        assert.equal(typeReason(d), null);
        assert.equal(typeReason({ ...d, name: 'x' }), 'lessons.reasonName');
        assert.equal(typeReason({ ...d, price: 'abc' }), 'lessons.reasonPrice');
        assert.equal(typeReason({ ...d, packPrice: '' }), 'lessons.reasonPackPrice');
        assert.equal(typeReason({ ...d, minutes: 20 }), 'errorcode.118086');
        assert.deepEqual(typeBody({ ...d, pack: false }, 77).Offers, []);
        const edit = typeDraftOf(OPTIONS.types[0], OPTIONS.offers);
        assert.deepEqual(typeBody(edit, 77).Offers, [{ OfferID: 11, Lessons: 5, PriceCents: 11000, ValidWeeks: 10 }], 'an edit keeps its pack');
        assert.equal(edit.price, '25,00');
        const walk = (pack: boolean) => { const out: string[] = []; let s = TYPE_STEPS[0]; while (s !== 'summary') { out.push(s); s = typeNext(s, { pack }); } return out; };
        assert.deepEqual(walk(false), ['name', 'minutes', 'players', 'price', 'pack']);
        assert.deepEqual(walk(true), ['name', 'minutes', 'players', 'price', 'pack', 'packLessons', 'packPrice', 'packWeeks']);
        for (const [s, c] of [['25', 2500], ['25,5', 2550], ['1.250,00', 125000], ['', 0], ['12.50', 1250], ['x', NaN]] as const) assert.deepEqual(eurCents(s), c, s);
    });
    it('the charges are named as the API names them (Članarine i uplate shows a lesson\'s and a pack\'s by its own name)', () => {
        assert.equal(chargeName(api.lessonChargeName('Privatni sat 60 min', '2026-12-22 17:00', '2026-12-22 18:00', false), '202612'), 'Privatni sat 60 min, 22.12. 17:00-18:00');
        assert.equal(chargeName(api.packChargeName(5, 'Privatni sat 60 min'), '202612'), 'Paket 5 × Privatni sat 60 min');
        assert.equal(chargeName(api.noShowChargeName('Privatni sat 60 min', '2026-12-22 17:00'), '202612'), 'Nedolazak: Privatni sat 60 min, 22.12. 17:00');
    });
    it('Što je ovo?\'s texts in HR and EN', () => {
        for (const k of [...LESSONS_WHAT_IS, ...COACH_WHAT_IS]) { assert.ok(tr(k).length > 20, k); assert.ok(en(k).length > 20, k); }
    });
});

// ── the sources ──────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('the sources', () => {
    const screens = ['screens/LessonsScreen/index.tsx', 'screens/LessonScreen/index.tsx', 'screens/KlubLessonsScreen/index.tsx'];
    const count = (f: string, re: RegExp) => (code(f).match(re) ?? []).length;
    it('the blocks only: no appAlert, no system alert, no TouchableOpacity, no Switch; each write once, from its own button', () => {
        for (const f of screens) assert.doesNotMatch(code(f), /appAlert|Alert\.alert|TouchableOpacity|<Switch\b/, f);
        assert.equal(count(screens[0], /svc\.book\(/g), 1, 'Rezerviraj: one book');
        assert.match(code(screens[0]), /svc\.book\(lessonBookBody\(/);
        assert.equal(count(screens[1], /svc\.cancel\(/g), 1, 'Otkaži: one cancel, from its question');
        assert.equal(count(screens[1], /svc\.mark\(/g), 1, 'Održan / Nije došao: one mark');
        assert.match(code(screens[1]), /<Ask\b/, 'the cancel asks on the page');
        assert.equal(count(screens[2], /svc\.slotsOpen\(/g), 1);
        assert.match(code(screens[2]), /svc\.slotsOpen\(clubID, slotBody\(/);
        assert.equal(count(screens[2], /svc\.slotRemove\(/g), 1);
        assert.equal(count(screens[2], /svc\.typeSave\(/g), 1);
        assert.match(code(screens[2]), /svc\.typeSave\(clubID, type\.typeID, typeBody\(/);
        assert.match(code(screens[2]), /<Ask\b/, 'removing a free time asks on the page');
    });
    it('the medical warning on the lesson\'s page: ONE logged look per opening, the coach\'s and the board\'s only', () => {
        assert.equal(count(screens[1], /= useMedicalIcons\(/g), 1);
        assert.match(code(screens[1]), /useMedicalIcons\(staffLook \? \{ lessonID \} : null\)/);
        assert.match(code('hooks/useMedicalIcons.ts'), /lessonID/);
    });
    it('the message is the club\'s three-way conversation (ChatMemberButton), never a private chat with the player', () => {
        assert.match(code(screens[1]), /messageShown\(data\) && p\.Status === 'booked' \? \(\s*<ChatMemberButton memberID=\{Number\(p\.MemberID\)\}/);
        assert.doesNotMatch(code(screens[1]), /openDirect|directOpen|ConversationDirect|svc\.direct/);
    });
    it('the testIDs the checks drive', () => {
        const ids: Record<string, string[]> = {
            [screens[0]]: ['lessons-screen', 'lessons-book', 'lessons-send', 'lessons-done', 'lessons-done-pack', 'lessons-done-open', 'lessons-what-is'],
            [screens[1]]: ['lesson-screen', 'lesson-cancel', 'lesson-cancel-ask', 'lesson-reason', 'lesson-reason-next', 'lesson-facts', 'lesson-too-late', 'lesson-what-is'],
            [screens[2]]: ['klub-lessons-screen', 'klub-lessons-open', 'klub-lessons-minors', 'klub-slot-open', 'klub-slot-weekly', 'klub-type-save', 'klub-lessons-type-new'],
        };
        for (const [f, list] of Object.entries(ids)) for (const id of list) assert.ok(code(f).includes(`testID="${id}"`), `${f}: ${id}`);
        assert.ok(code(screens[1]).includes('testID={`lesson-held-${String(p.MemberID)}`}'));
        assert.ok(code(screens[1]).includes('testID: `lesson-no-show-${String(p.MemberID)}`'));
        assert.ok(code(screens[0]).includes('testID={`lessons-slot-${String(s.SlotID)}`}'));
        assert.ok(code(screens[2]).includes('testID={`klub-slot-court-${String(p.PlaceID)}`}'));
    });
    it('Raspored draws my lessons by these rules; App.tsx opens the three screens', () => {
        assert.match(code('screens/ScheduleScreen/index.tsx'), /lessons\.filter\(\(l\) => lessonPicked\(l, selected, me\?\.PersonID \?\? null\)\)/);
        assert.match(code('screens/ScheduleScreen/index.tsx'), /schedule-lesson-/);
        const app = code('App.tsx');
        for (const c of ["case 'lessons':", "case 'lesson':", "case 'klubLessons':"]) assert.ok(app.includes(c), c);
        assert.match(app, /onOpenLesson: \(lessonID\) => requireAccount\(\{ screen: 'lesson', lessonID \}\)/);
    });
    it('no phone, e-mail or OIB of another member in the lessons\' types (the club\'s own contact aside)', () => {
        const svc = readFileSync(join(root, '..', 'library', 'services', 'lessonsService.ts'), 'utf8');
        for (const name of ['LessonMemberOption', 'LessonCoachOption', 'MyLessonRow', 'LessonPlayerRow', 'CoachSlotRow', 'ClubLessonListPlayer', 'LessonHoursRow']) {
            const i = svc.indexOf(`export interface ${name}`);
            assert.ok(i >= 0, name);
            const body = svc.slice(i, svc.indexOf('\n}', i) > 0 && svc.indexOf('\n}', i) < svc.indexOf('export', i + 10) ? svc.indexOf('\n}', i) : svc.indexOf('}', i));
            assert.doesNotMatch(body, /Phone|Email|OIB/i, name);
        }
    });
    it('the lessons\' rows are on the menus with their feature (the club\'s sports decide)', () => {
        const tabs = code('navigation/appTabs.ts');
        assert.match(tabs, /key: 'lessons', path: '\/privatni-sati'.*screen: \{ screen: 'lessons' \}, feature: 'lessons' \}/);
        assert.match(tabs, /key: 'kLessons', path: '\/klub\/privatni-sati'.*screen: \{ screen: 'klubLessons' \}, roles: \['coach'\], feature: 'lessons' \}/);
    });
});
