import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { courtPrice, priceRulesOf, type BookingDetail, type CourtBusyRow, type CourtDayAnswer, type CourtDayCourt, type CourtPriceRule, type CourtRules } from '@library/services/bookingsService';
import * as api from '../../../../../api/src/modules/core/courts/bookingRules';
import * as apiPrice from '../../../../../api/src/modules/core/courts/courtPriceRules';
import * as lib from '@library/services/bookingsService';
import { chargeName } from '@library/services/feesService';
import { alertTarget } from '../alertTarget';
import {
    MAX_PLAYERS, addMinutes, blockBody, blockReason, bookBody, bookReason, bookSteps, bookingFacts, bookingPage, bookingPicked, bookingRefusal, bookingRow,
    busyLine, busyOpens, busyTitle, cancelOpen, cancelReasonOk, clashLine, clashReasonOk, contactRows, courtLine, courtSheet, dayAnswer, dayFree,
    emptyBlock, emptyDraft, freeStarts, guestNameOk, lengthChoices, lengthWords, lengthsAt, membersPickable, nextStep, summaryRows, timeRange,
    toggleWeekday, whomChoices, withPlayer, type BookingAsk, type DraftPlayer,
    addDays, BOOKING_WHAT_IS, BOOK_WHAT_IS, bookingMoneyFacts, chargeLine, draftGuest, draftPrice, lateCancelAsk, lateCancelCents, noShowAction, priceLineWords, priceRow, stopOf,
} from '../bookingView';

/**
 * Task 70 (PLAN §4.18): Rezerviraj teren, Rezervacija, "Klub" › Tereni and the clash card. THE TIMES THE APP OFFERS ARE THE API'S
 * RULE: bookingView.ts' copies of bookingRules.ts (BookingCreate's checks, the free starts, the lengths, the cancel window) are run
 * against the API's own file on the same random asks. Then the walk, the bodies sent, the day's sheet, a booking's page, the block
 * and the sources (the blocks only, each call once, the testIDs).
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8');
const locale = (l: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${l}.json`), 'utf8')) as Record<string, unknown>;
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    assert.equal(typeof v, 'string', `the text ${key}`);
    return String(v).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars?.[k] ?? `{{${k}}}`));
};
const HR = locale('HR');
const EN = locale('EN');
const tr = trOf(HR);
const en = trOf(EN);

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

const RULES: CourtRules = { SlotMinutes: 60, MinMinutes: 60, MaxMinutes: 120, DaysAhead: 7, MaxOpen: 2, CancelHours: 24, MembersSeeNames: 0 };

describe('the app offers exactly what the API takes (bookingRules.ts, imported)', () => {
    it('bookingRefusal, freeStarts, lengthChoices and cancelOpen agree on 3 000 random asks', () => {
        const r = rng(70);
        const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
        const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        const days = ['2026-12-21', '2026-12-22', '2026-12-31', '2027-01-01', '2026-12-28', '2027-01-05'];
        let refused = 0;
        let offered = 0;
        for (let i = 0; i < 3000; i++) {
            const slot = pick([30, 60]);
            const min = slot * (1 + Math.floor(r() * 3));
            const rules: CourtRules = {
                SlotMinutes: slot, MinMinutes: min, MaxMinutes: min + slot * Math.floor(r() * 4), DaysAhead: 1 + Math.floor(r() * 10),
                MaxOpen: 1 + Math.floor(r() * 3), CancelHours: pick([0, 2, 24, 48]), MembersSeeNames: pick([0, 1]),
            };
            const day = pick(days);
            const now = `${pick(days.slice(0, 3))} ${clock(Math.floor(r() * 96) * 15)}`;
            const opensAt = r() < 0.08 ? null : clock(pick([6, 7, 8]) * 60 + pick([0, 30]));
            const closesAt = opensAt === null ? null : pick(['20:00', '21:30', '22:00', '24:00']);
            const busy = Array.from({ length: Math.floor(r() * 4) }, () => {
                const s = Math.floor(r() * 40) * 30;
                return { PlaceID: 5, StartLocal: `${day} ${clock(s)}`, EndLocal: addMinutes(`${day} ${clock(s)}`, 30 * (1 + Math.floor(r() * 4))), Kind: pick(['booking', 'event', 'block', 'lesson']) };
            });
            const startM = Math.floor(r() * 96) * 15;
            const start = `${day} ${clock(startM)}`;
            const end = addMinutes(start, pick([-30, 0, 30, 45, 60, 90, 120, 180, 240, 300]));
            const ask: BookingAsk = { start, end, rules, staff: r() < 0.3, now, hours: { OpensAt: opensAt, ClosesAt: closesAt }, busy, openCount: Math.floor(r() * 4) };
            const ours = bookingRefusal(ask);
            assert.equal(ours, api.bookingRefusal(ask), JSON.stringify(ask));
            if (ours !== null) refused++;
            const { start: _s, end: _e, openCount: _o, ...base } = ask;
            const len = pick(lengthChoices(rules, ask.staff));
            const starts = freeStarts(day, len, base);
            assert.deepEqual(starts, api.freeStarts(day, len, base));
            offered += starts.length;
            assert.deepEqual(lengthChoices(rules, ask.staff), api.lengthChoices(rules, ask.staff));
            assert.equal(cancelOpen(start, rules.CancelHours, now), api.cancelOpen(start, rules.CancelHours, now));
        }
        // Both kinds of answer came up often: the cases are not all one way.
        assert.ok(refused > 1000 && refused < 2950, String(refused));
        assert.ok(offered > 1000, String(offered));
    });

    it('every refusal the app can meet has its sentence in HR and EN (the API\'s codes, the shared texts)', () => {
        const shared = (l: string) => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', `${l}.json`), 'utf8')) as Record<string, unknown>;
        for (const c of [118053, 118054, 118055, 118056, 118057, 118058, 118059, 118060, 118061]) {
            assert.equal(typeof lookup(shared('HR'), `errorcode.${c}`), 'string', `HR ${c}`);
            assert.equal(typeof lookup(shared('EN'), `errorcode.${c}`), 'string', `EN ${c}`);
        }
    });
});

// TK Primjer's day as BookingDayGet sends it: Teren 1 and 2 open 07:00-22:00, the U10 series on Teren 2 16-18, Mia's 17-18 on Teren 1.
const court = (PlaceID: number, Name: string, extra: Partial<CourtDayCourt> = {}): CourtDayCourt => ({
    PlaceID, Name, Surface: 'clay', Indoor: 0, Lights: 1, Bookable: 1, Sports: 'tennis', OpensAt: '07:00', ClosesAt: '22:00', PeriodName: 'Zima', ...extra,
});
const busyRow = (PlaceID: number, s: string, e: string, Kind: CourtBusyRow['Kind'], extra: Partial<CourtBusyRow> = {}): CourtBusyRow => ({
    PlaceID, StartLocal: `2026-12-22 ${s}`, EndLocal: `2026-12-22 ${e}`, Kind, RefID: 0, Mine: 0, EventKind: '', Title: '', Players: '', Source: '', ...extra,
});
const dayOf = (extra: Partial<CourtDayAnswer['my']> = {}, courts?: CourtDayCourt[], busy?: CourtBusyRow[]): CourtDayAnswer => ({
    my: {
        ClubID: 30, ClubName: 'TK Primjer', ClubStatus: 'active', Staff: 0, CanBlock: 0, Day: '2026-12-22', Now: '2026-12-21 12:00', MembersSeeList: 0,
        LastDay: '2026-12-28', ...RULES, ...extra,
    },
    courts: courts ?? [court(5, 'Teren 1'), court(6, 'Teren 2'), court(7, 'Teren 3', { Bookable: 0 })],
    busy: busy ?? [busyRow(5, '17:00', '18:00', 'booking', { Source: 'member' }), busyRow(6, '16:00', '18:00', 'event', { EventKind: 'training' })],
    mine: [{ MemberID: 41, Name: 'Ana', Surname: 'Tenisač', Level: 'own', OpenCount: 0 }],
});

describe('Rezerviraj teren: the day', () => {
    const day = dayOf();
    it('the free starts per court: a booking and an event hide theirs, a court that cannot be booked is not offered', () => {
        const free = dayFree(day);
        assert.deepEqual(free.map((f) => f.court.Name), ['Teren 1', 'Teren 2']);
        const clocks = (i: number) => free[i].starts.map((s) => s.start.slice(11, 16));
        assert.ok(clocks(0).includes('18:00'), 'court 1 tomorrow 18-19 is free');
        assert.ok(!clocks(0).includes('17:00'), 'Mia has 17-18');
        assert.equal(clocks(0).length, 14);
        assert.ok(!clocks(1).includes('16:00') && !clocks(1).includes('17:00'), 'the training series hides its slots');
        assert.deepEqual(free[0].starts.find((s) => s.start.endsWith('16:00'))?.longestEnd, '2026-12-22 17:00', 'up to Mia\'s booking');
        assert.equal(free[0].starts.find((s) => s.start.endsWith('18:00'))?.longestEnd, '2026-12-22 20:00', 'two hours at most');
        assert.deepEqual(dayAnswer(free, tr), { word: tr('booking.freeCount', { n: 14 + 13 }), tone: 'good' });
        assert.deepEqual(dayAnswer([], tr).tone, 'warn');
    });
    it('the lengths that fit from a start; staff are not held to the longest', () => {
        assert.deepEqual(lengthsAt(day, day.courts[0], '2026-12-22 16:00'), [60]);
        assert.deepEqual(lengthsAt(day, day.courts[0], '2026-12-22 18:00'), [60, 120]);
        assert.deepEqual(lengthsAt(dayOf({ Staff: 1 }), day.courts[0], '2026-12-22 18:00'), [60, 120, 180, 240]);
        assert.deepEqual(lengthsAt(day, day.courts[0], '2026-12-22 21:00'), [60], 'the closing');
    });
    it('too far ahead, today\'s past and a closed court offer nothing to a member', () => {
        assert.equal(dayFree(dayOf({ Now: '2026-12-10 12:00' }))[0].starts.length, 0, 'more than 7 days ahead');
        assert.equal(dayFree(dayOf({ Now: '2026-12-10 12:00', Staff: 1 }))[0].starts.length, 14, 'staff book any day');
        assert.equal(dayFree(dayOf({ Now: '2026-12-22 19:10' }))[0].starts.map((s) => s.start.slice(11, 16)).join(','), '20:00,21:00');
        assert.equal(dayFree(dayOf({}, [court(5, 'Teren 1', { OpensAt: null, ClosesAt: null })]))[0].starts.length, 0);
    });
    it('a court\'s line and the length in words, HR and EN', () => {
        assert.equal(courtLine(day.courts[0], tr), `${tr('booking.surface.clay')} · ${tr('booking.outdoor')} · ${tr('booking.lights')} · 07:00–22:00`);
        assert.equal(courtLine({ ...day.courts[0], Surface: '', Indoor: 1, Lights: 0, OpensAt: null }, en), `${en('booking.indoor')} · ${en('booking.closed')}`);
        assert.equal(lengthWords(60, tr), tr('booking.hours', { n: 1 }));
        assert.equal(lengthWords(90, en), en('booking.hoursMinutes', { h: 1, m: 30 }));
        assert.equal(lengthWords(30, tr), tr('booking.minutes', { n: 30 }));
        for (const s of ['clay', 'hard', 'grass', 'artificial', 'carpet', 'other']) assert.equal(typeof lookup(EN, `booking.surface.${s}`), 'string', s);
        assert.equal(timeRange('2026-12-22 23:00', '2026-12-23 00:00'), '23:00–24:00');
    });
});

describe('Rezerviraj teren: for whom, the players, the walk, what is sent', () => {
    it('the walk asks only what has more than one answer', () => {
        assert.deepEqual(bookSteps({ clubs: 1, whom: 1, lengths: 1 }), ['day', 'players', 'summary']);
        assert.deepEqual(bookSteps({ clubs: 2, whom: 3, lengths: 2 }), ['club', 'whom', 'day', 'length', 'players', 'summary']);
        const steps = bookSteps({ clubs: 1, whom: 2, lengths: 2 });
        assert.equal(nextStep(steps, 'whom'), 'day');
        assert.equal(nextStep(steps, 'day'), 'length');
        assert.equal(nextStep(steps, 'players'), 'summary');
        assert.equal(nextStep(steps, 'club'), 'summary', 'a step not in the walk goes to the summary');
    });
    it('for whom: only that club\'s records (my own, my child\'s: never a helper\'s, the API sends none)', () => {
        const o = { clubs: [], members: [{ ClubID: 30, MemberID: 41, Name: 'Ana', Surname: 'T', Level: 'own' as const }, { ClubID: 10, MemberID: 9, Name: 'Luka', Surname: 'H', Level: 'full' as const }] };
        assert.deepEqual(whomChoices(o, 30).map((m) => m.MemberID), [41]);
        assert.deepEqual(whomChoices(null, 30), []);
    });
    it('the players: a member only where the list is open (or staff), three at most, never twice, never the one it is for', () => {
        assert.equal(membersPickable(dayOf()), false);
        assert.equal(membersPickable(dayOf({ MembersSeeList: 1 })), true);
        assert.equal(membersPickable(dayOf({ Staff: 1 })), true);
        assert.equal(membersPickable(null), false);
        let p: DraftPlayer[] = [];
        p = withPlayer(p, { kind: 'member', MemberID: 41, Name: 'Ana' }, 41);
        assert.equal(p.length, 0, 'not the one it is for');
        p = withPlayer(p, { kind: 'member', MemberID: 42, Name: 'Boris' }, 41);
        p = withPlayer(p, { kind: 'member', MemberID: 42, Name: 'Boris' }, 41);
        p = withPlayer(p, { kind: 'guest', Name: '  Marko  ' }, 41);
        p = withPlayer(p, { kind: 'guest', Name: 'marko' }, 41);
        p = withPlayer(p, { kind: 'guest', Name: 'M' }, 41);
        assert.deepEqual(p, [{ kind: 'member', MemberID: 42, Name: 'Boris' }, { kind: 'guest', Name: 'Marko' }]);
        p = withPlayer(p, { kind: 'guest', Name: 'Iva' }, 41);
        p = withPlayer(p, { kind: 'guest', Name: 'Ivo' }, 41);
        assert.equal(p.length, MAX_PLAYERS);
        assert.equal(guestNameOk('x'.repeat(81)), false);
    });
    it('Rezerviraj sends the court, the times, for whom and the players; off with its reason until each is answered', () => {
        const d = { ...emptyDraft(30, '2026-12-22'), forMemberID: 41, placeID: 5, start: '2026-12-22 18:00', length: 60, players: [{ kind: 'member', MemberID: 42, Name: 'Boris' }, { kind: 'guest', Name: 'Marko' }] as DraftPlayer[] };
        assert.deepEqual(bookBody(d), { PlaceID: 5, StartLocal: '2026-12-22 18:00', EndLocal: '2026-12-22 19:00', ForMemberID: 41, Players: [{ MemberID: 42 }, { Name: 'Marko' }] });
        assert.deepEqual(bookBody({ ...d, forMemberID: 0, forName: ' Gost Gostić ' }).ForName, 'Gost Gostić', 'staff: a typed name');
        assert.equal(bookReason(d), null);
        assert.equal(bookReason({ ...d, clubID: 0 }), 'booking.reasonClub');
        assert.equal(bookReason({ ...d, forMemberID: 0, forName: 'x' }), 'booking.reasonWhom');
        assert.equal(bookReason({ ...d, start: '' }), 'booking.reasonTime');
        assert.equal(bookReason({ ...d, length: 0 }), 'booking.reasonLength');
        for (const k of ['booking.reasonClub', 'booking.reasonWhom', 'booking.reasonTime', 'booking.reasonLength']) tr(k), en(k);
        const rows = summaryRows(d, { club: 'TK Primjer', whom: 'Ana Tenisač', day: 'Sutra', court: 'Teren 1' }, tr);
        assert.deepEqual(rows.map((x) => x.step), ['club', 'whom', 'day', 'day', 'length', 'players']);
        assert.equal(rows[2].value, 'Sutra · 18:00–19:00');
        assert.equal(rows[5].value, 'Boris, Marko');
        assert.equal(summaryRows({ ...d, players: [] }, { club: '', whom: '', day: '', court: '' }, en)[5].value, en('booking.noPlayers'));
    });
});

describe('"Klub" › Tereni: the day\'s sheet', () => {
    it('what takes each court and the free gaps between, in time order; a short gap is not offered', () => {
        const day = dayOf({ Staff: 1 }, [court(5, 'Teren 1')], [busyRow(5, '07:30', '08:00', 'block', { Title: 'Održavanje' }), busyRow(5, '17:00', '18:00', 'booking', { RefID: 9, Title: 'Mia H.' })]);
        const sheet = courtSheet(day, day.courts[0]);
        assert.deepEqual(sheet.map((x) => (x.kind === 'busy' ? `${x.row.Kind} ${x.row.StartLocal.slice(11)}` : `free ${x.start.slice(11)}-${x.end.slice(11)}`)),
            ['block 07:30', 'free 08:00-17:00', 'booking 17:00', 'free 18:00-22:00'], 'the 07:00-07:30 gap is shorter than the shortest booking');
        const today = dayOf({ Staff: 1, Now: '2026-12-22 18:20' }, [court(5, 'Teren 1')], []);
        assert.deepEqual(courtSheet(today, today.courts[0]), [{ kind: 'free', start: '2026-12-22 19:00', end: '2026-12-22 22:00' }], 'today from the next slot on');
        const closed = dayOf({}, [court(7, 'Teren 3', { Bookable: 0 })], [busyRow(7, '10:00', '11:00', 'block')]);
        assert.deepEqual(courtSheet(closed, closed.courts[0]).map((x) => x.kind), ['busy'], 'a court that cannot be booked: only what takes it');
    });
    it('a busy row in words: "Zauzeto" where names are not shown, the event\'s kind, the block\'s reason; who may open it', () => {
        assert.equal(busyTitle(busyRow(5, '17:00', '18:00', 'booking'), tr), tr('booking.taken'));
        assert.equal(busyTitle(busyRow(5, '17:00', '18:00', 'booking', { Title: 'Mia H.' }), tr), 'Mia H.');
        assert.equal(busyTitle(busyRow(6, '16:00', '18:00', 'event', { EventKind: 'training' }), tr), tr('events.kind.training'));
        assert.equal(busyTitle(busyRow(6, '16:00', '18:00', 'event', { EventKind: 'training', Title: 'U10' }), en), `${en('events.kind.training')}: U10`);
        assert.equal(busyTitle(busyRow(7, '07:00', '09:00', 'block', { Title: 'Održavanje terena' }), tr), `${tr('booking.block')}: Održavanje terena`);
        assert.equal(busyLine(busyRow(5, '17:00', '18:00', 'booking', { Mine: 1, Players: 'Boris', Source: 'staff' }), tr),
            [tr('booking.mine'), tr('booking.withPlayers', { names: 'Boris' }), tr('booking.byStaff')].join(' · '));
        assert.equal(busyLine(busyRow(5, '17:00', '18:00', 'event'), tr), null);
        assert.equal(busyOpens(busyRow(5, '17:00', '18:00', 'booking', { RefID: 9 })), true);
        assert.equal(busyOpens(busyRow(5, '17:00', '18:00', 'booking')), false, 'another member\'s booking: the API sends no id');
    });
});

const detail = (b: Partial<BookingDetail['booking']> = {}, my: Partial<BookingDetail['my']> = {}): BookingDetail => ({
    booking: {
        BookingID: 9, ClubID: 30, PlaceID: 5, Court: 'Teren 1', StartLocal: '2026-12-22 18:00', EndLocal: '2026-12-22 19:00', StartUtc: '', ForMemberID: 41,
        ForName: 'Ana Tenisač', BookedByName: 'Ana Tenisač', BookedByMe: 1, Source: 'member', Status: 'booked', CancelledAt: null, CancelledBy: '', CancelledByName: '',
        CancelReason: '', ...b,
    },
    players: [{ Ord: 1, MemberID: null, Name: 'Marko', Guest: 1 }],
    my: { Staff: 0, Mine: 1, Level: 'own', CancelUntil: '2026-12-21 18:00', CancelHours: 24, CanCancel: 1, TooLate: 0, Over: 0, ...my },
    club: { ClubID: 30, ClubName: 'TK Primjer', ContactPhone: '+385 1 234 5678', ContactEmail: 'tk@primjer.test' },
});

describe('Rezervacija: a booking\'s page', () => {
    it('Otkaži rezervaciju while the API says so, the club\'s contact after the rule\'s time, nothing once over or cancelled', () => {
        assert.deepEqual(bookingPage(detail(), tr), { word: tr('booking.bookedWord'), tone: 'good', action: 'cancel', needsReason: false });
        assert.equal(bookingPage(detail({}, { CanCancel: 0, TooLate: 1 }), tr).action, 'contact');
        assert.equal(bookingPage(detail({}, { Over: 1, CanCancel: 0 }), tr).action, 'none');
        assert.deepEqual(bookingPage(detail({ Status: 'cancelled' }), tr), { word: tr('booking.cancelledWord'), tone: 'bad', action: 'none', needsReason: false });
        assert.equal(bookingPage(detail({ BookedByMe: 0 }, { Staff: 1, Mine: 0 }), tr).needsReason, true, 'staff cancelling another\'s booking give a reason');
        assert.equal(bookingPage(detail({}, { Staff: 1 }), tr).needsReason, false, 'their own: no reason');
        assert.equal(cancelReasonOk('ab', true), false);
        assert.equal(cancelReasonOk('kiša', true), true);
        assert.equal(cancelReasonOk('', false), true);
    });
    it('its facts in words; the cancel window for a member; who cancelled and why', () => {
        const f = bookingFactsOf(detail());
        assert.deepEqual(f.map((x) => x[0]), [tr('booking.court'), tr('booking.when'), tr('booking.forWhom'), tr('booking.players'), tr('booking.bookedBy'), tr('booking.cancelUntil')]);
        assert.equal(f[1][1], 'Sutra · 18:00–19:00');
        assert.equal(f[3][1], tr('booking.guestName', { name: 'Marko' }));
        assert.equal(f[5][1], tr('booking.cancelUntilValue', { time: '21.12. 18:00' }));
        const c = bookingFactsOf(detail({ Status: 'cancelled', CancelledBy: 'staff', CancelReason: 'Turnir' }));
        assert.deepEqual(c.slice(-2), [[tr('booking.cancelledBy'), tr('booking.cancelledByStaff')], [tr('booking.reason'), 'Turnir']]);
    });
    it('the club\'s contact rows: only what the club gave, as links', () => {
        assert.deepEqual(contactRows(detail().club), [
            { kind: 'phone', value: '+385 1 234 5678', url: 'tel:+38512345678' },
            { kind: 'email', value: 'tk@primjer.test', url: 'mailto:tk@primjer.test' },
        ]);
        assert.deepEqual(contactRows({ ...detail().club, ContactPhone: null, ContactEmail: ' ' }), []);
    });
    it('a cancelled booking\'s alert and push open its page', () => {
        assert.deepEqual(alertTarget('booking_cancelled', 7), { push: { screen: 'booking', bookingID: 7 } });
        assert.equal(tr('alerts.typeBookingCancelled').length > 3, true);
    });
});

// bookingFacts with the day's words as the screen passes them.
const bookingFactsOf = (d: BookingDetail) => bookingFacts(d, 'Sutra', tr);

describe('Raspored and Početna: my bookings', () => {
    const row = { Court: 'Teren 1', StartLocal: '2026-12-22 18:00', EndLocal: '2026-12-22 19:00', ForName: 'Mia H.', ClubName: 'TK Primjer', Status: 'booked' as const, CancelReason: '' };
    it('a row in words, a cancelled one said', () => {
        assert.deepEqual(bookingRow(row, tr), { title: 'Teren 1 · 18:00–19:00', line: 'Mia H. · TK Primjer', value: null, tone: null });
        assert.deepEqual(bookingRow({ ...row, Status: 'cancelled' }, tr).value, tr('booking.cancelledWord'));
    });
    it('Za koga?: all, me (my record, or one I booked for nobody\'s record), a child', () => {
        assert.equal(bookingPicked({ PersonID: 12, Level: 'full', BookedByMe: 1 }, 'all', 3), true);
        assert.equal(bookingPicked({ PersonID: 3, Level: 'own', BookedByMe: 1 }, 'me', 3), true);
        assert.equal(bookingPicked({ PersonID: 0, Level: 'own', BookedByMe: 1 }, 'me', 3), true);
        assert.equal(bookingPicked({ PersonID: 12, Level: 'full', BookedByMe: 1 }, 'me', 3), false, 'my child\'s is the child\'s');
        assert.equal(bookingPicked({ PersonID: 12, Level: 'full', BookedByMe: 0 }, 12, 3), true);
        assert.equal(bookingPicked({ PersonID: 12, Level: 'full', BookedByMe: 0 }, 13, 3), false);
    });
});

describe('Dodaj blokadu and the clash card', () => {
    it('a block: once, or weekly on its days until a day; its reasons', () => {
        const b = { ...emptyBlock('2026-12-22'), placeID: 7, reason: ' Održavanje ', start: '07:00', end: '09:00' };
        assert.deepEqual(blockBody(b), { PlaceID: 7, Reason: 'Održavanje', StartLocal: '2026-12-22 07:00', EndLocal: '2026-12-22 09:00', RepeatDays: 0, RepeatUntil: null });
        const weekly = { ...b, days: toggleWeekday(toggleWeekday([], 2), 0) };
        assert.deepEqual(weekly.days, [0, 2]);
        assert.deepEqual(blockBody(weekly).RepeatDays, 0b101);
        assert.equal(blockBody(weekly).RepeatUntil, '2027-03-22', 'until 90 days on by default');
        assert.deepEqual(toggleWeekday([0, 2], 0), [2]);
        assert.equal(blockReason(b), null);
        assert.equal(blockReason({ ...b, reason: 'x' }), 'booking.blockReasonMissing');
        assert.equal(blockReason({ ...b, end: '07:00' }), 'booking.blockTimesWrong');
        assert.equal(blockReason({ ...weekly, until: '2026-12-01' }), 'booking.blockUntilWrong');
        for (const k of ['booking.blockReasonMissing', 'booking.blockTimesWrong', 'booking.blockUntilWrong']) tr(k), en(k);
    });
    it('a clash\'s line, the reason\'s length, the outcome', () => {
        assert.equal(clashLine({ Court: 'Teren 1', StartLocal: '2026-12-22 18:00', EndLocal: '2026-12-22 19:00', ForName: 'Mia H.' }), 'Teren 1 · 22.12. 18:00–19:00 · Mia H.');
        assert.equal(clashReasonOk('ab'), false);
        assert.equal(clashReasonOk('Turnir'), true);
        assert.equal(clashReasonOk('x'.repeat(201)), false);
    });
});

describe('the sources', () => {
    const screens = ['screens/BookCourtScreen/index.tsx', 'screens/BookingScreen/index.tsx', 'screens/KlubCourtsScreen/index.tsx', 'components/BookingClashes/index.tsx'];
    it('the blocks only: no appAlert, no system alert, no TouchableOpacity, no Switch; each write once', () => {
        for (const f of screens) {
            const src = code(f);
            assert.doesNotMatch(src, /appAlert|Alert\.alert|TouchableOpacity|<Switch\b/, f);
        }
        const count = (f: string, re: RegExp) => (code(f).match(re) ?? []).length;
        assert.equal(count(screens[0], /svc\.create\(/g), 1, 'Rezerviraj: one create');
        assert.equal(count(screens[1], /svc\.cancel\(/g), 1, 'Otkaži rezervaciju: one cancel, from its question');
        assert.equal(count(screens[2], /svc\.blockAdd\(/g), 1);
        assert.equal(count(screens[2], /svc\.blockRemove\(/g), 1);
        assert.equal(count(screens[3], /svc\.cancelMany\(/g), 1);
        assert.match(code(screens[0]), /bookBody\(/);
        assert.match(code(screens[2]), /blockBody\(/);
        assert.match(code(screens[1]), /<Ask\b/, 'the cancel asks on the page');
    });
    it('the testIDs the checks drive', () => {
        const ids: Record<string, string[]> = {
            [screens[0]]: ['book-screen', 'book-day-step', 'book-send', 'book-done', 'book-player-add', 'book-guest-add', 'book-what-is'],
            [screens[1]]: ['booking-screen', 'booking-cancel', 'booking-cancel-ask', 'booking-too-late', 'booking-facts'],
            [screens[2]]: ['klub-courts-screen', 'klub-courts-day', 'klub-courts-book', 'klub-courts-add-block', 'klub-block-save', 'klub-block-clashes'],
        };
        for (const [f, list] of Object.entries(ids)) for (const id of list) assert.ok(code(f).includes(`testID="${id}"`), `${f}: ${id}`);
        assert.match(code(screens[0]), /testID=\{`book-start-\$\{String\(s\.PlaceID\)\}-/);
        assert.match(code(screens[3]), /\$\{testID\}-cancel/);
    });
    it('Raspored, Početna and the event form draw the bookings by these rules', () => {
        assert.match(code('screens/ScheduleScreen/index.tsx'), /bookings\.filter\(\(b\) => bookingPicked\(b, selected, me\?\.PersonID \?\? null\)\)/);
        assert.match(code('screens/HomeScreen/index.tsx'), /forPick\(home\?\.bookings \?\? \[\], selected, myPID\)/);
        assert.match(code('screens/KlubEventFormScreen/index.tsx'), /<BookingClashes clubID=\{clubID\} clashes=\{saved\.bookingClashes\} testID="klub-event-booking-clashes" \/>/);
        const app = code('App.tsx');
        for (const c of ["case 'bookCourt':", "case 'booking':", "case 'klubCourts':"]) assert.ok(app.includes(c), c);
        assert.match(app, /onOpenBooking: \(bookingID\) => requireAccount\(\{ screen: 'booking', bookingID \}\)/);
    });
    it('no phone or e-mail of another member: the day\'s and the players\' types carry none', () => {
        const svc = readFileSync(join(root, '..', 'library', 'services', 'bookingsService.ts'), 'utf8');
        for (const name of ['CourtBusyRow', 'CourtDayMember', 'ClubBookingRow']) {
            const i = svc.indexOf(`export interface ${name}`);
            assert.ok(i >= 0, name);
            const body = svc.slice(i, svc.indexOf('}', i));
            assert.doesNotMatch(body, /Phone|Email|OIB/i, name);
        }
        // The players' search: names only.
        assert.match(svc, /players: Array<\{ MemberID: number; Name: string; Surname: string \}>/);
    });
});

// ── task 71: the prices ─────────────────────────────────────────────────────────────────────────────────────────────────

/** The task's prices (TK Primjer): members free in the day and 8 EUR an hour after 18:00, guests 12 EUR all day. */
const TASK_RULES: CourtPriceRule[] = [
    { RuleID: 1, PlaceID: null, Label: 'Dan', Days: 127, FromTime: '07:00', ToTime: '18:00', FromDate: null, ToDate: null, MemberCents: 0, GuestCents: 1200, LightsCents: 0 },
    { RuleID: 2, PlaceID: null, Label: 'Večer', Days: 127, FromTime: '18:00', ToTime: '24:00', FromDate: null, ToDate: null, MemberCents: 800, GuestCents: 1200, LightsCents: 0 },
];
const pricedDay = (extra: Partial<CourtDayAnswer['my']> = {}, rules: CourtPriceRule[] = TASK_RULES): CourtDayAnswer => ({
    ...dayOf({ PricesOn: 1, Billing: 'booking', DueDays: 8, StopOverdueCents: 0, ...extra }), priceRules: rules,
});
const draftAt = (start: string, length: number, p: Partial<ReturnType<typeof emptyDraft>> = {}) =>
    ({ ...emptyDraft(30, '2026-12-22'), forMemberID: 41, forName: 'Ana Tenisač', placeID: 5, start: `2026-12-22 ${start}`, length, ...p });

describe('task 71: THE PRICE THE SUMMARY SHOWS IS THE API\'S (courtPriceRules.ts, imported)', () => {
    it('the library\'s courtPrice = the API\'s on 3 000 random asks over random rules (windows, periods, guests, lights, a court\'s own)', () => {
        const r = rng(71);
        const n = (k: number) => Math.floor(r() * k);
        const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        const dayN = (k: number) => addDays('2027-01-01', k);
        let priced = 0;
        let split = 0;
        for (let set = 0; set < 120; set++) {
            const rules: CourtPriceRule[] = [];
            for (let k = 0, m = 1 + n(6); k < m; k++) {
                const from = 30 * n(47);
                const to = from + 30 * (1 + n((1440 - from) / 30));
                rules.push({
                    RuleID: k + 1, PlaceID: n(2) === 0 ? null : 5 + n(3), Label: `R${String(k)}`, Days: 1 + n(127), FromTime: hhmm(from), ToTime: hhmm(to),
                    FromDate: n(3) === 0 ? dayN(n(200)) : null, ToDate: n(3) === 0 ? dayN(n(300)) : null,
                    MemberCents: 50 * n(40), GuestCents: 50 * n(60), LightsCents: 25 * n(20),
                });
            }
            for (let a = 0; a < 25; a++) {
                const start = 30 * n(47);
                const ask = { placeID: 5 + n(3), lights: n(2) === 0, day: dayN(n(365)), start, end: start + 30 * (1 + n(Math.min(16, (1440 - start) / 30))), guest: n(2) === 0 };
                const want = apiPrice.courtPrice(rules, ask);
                assert.deepEqual(courtPrice(rules, ask), want, `set ${String(set)} ask ${String(a)}`);
                if (want.cents > 0) priced++;
                if (want.lines.length > 1) split++;
            }
        }
        assert.ok(priced > 600 && split > 300, `the asks met prices and edges (${String(priced)}, ${String(split)})`);
        // the API sends numbers as it pleases: priceRulesOf reads them back
        assert.deepEqual(priceRulesOf([{ ...TASK_RULES[1], RuleID: '2' as unknown as number, PlaceID: 0, MemberCents: '800' as unknown as number }])[0], TASK_RULES[1]);
        // the defaults and limits are the API's
        for (const k of ['DEFAULT_PRICE_SETTINGS', 'MAX_HOUR_CENTS', 'MAX_STOP_CENTS', 'MAX_DUE_DAYS'] as const) {
            assert.deepEqual((lib as Record<string, unknown>)[k], (apiPrice as Record<string, unknown>)[k], k);
        }
        assert.deepEqual([0, 1, 1199, 1200].map((p) => ['none', 'half', 'all'].map((x) => lateCancelCents(p, x as 'all'))),
            [0, 1, 1199, 1200].map((p) => ['none', 'half', 'all'].map((x) => apiPrice.lateCancelCents(p, x as 'all'))));
    });

    it('THE TASK\'S PRICES: a member with a guest 19-20 sees 12 EUR, alone 8 EUR, 17-19 8 EUR, in the day free; prices off = no row', () => {
        const day = pricedDay();
        assert.deepEqual(draftPrice(day, draftAt('19:00', 60, { players: [{ kind: 'guest', Name: 'Ivo Gost' }] })),
            { cents: 1200, guest: true, charged: true, lines: [{ From: 1140, To: 1200, Minutes: 60, PerHour: 1200, LightsPerHour: 0, RuleID: 2, Label: 'Večer' }] });
        assert.equal(draftPrice(day, draftAt('19:00', 60))?.cents, 800);
        assert.equal(draftPrice(day, draftAt('19:00', 60, { players: [{ kind: 'member', MemberID: 42, Name: 'Boris' }] }))?.cents, 800, 'a member partner is no guest');
        assert.equal(draftPrice(day, draftAt('17:00', 120))?.cents, 800);
        assert.equal(draftPrice(day, draftAt('10:00', 60))?.cents, 0);
        // staff for somebody who is not a member: the guests' price, charged to nobody
        assert.deepEqual(draftPrice(day, draftAt('19:00', 60, { forMemberID: 0, forName: 'Marko' }))?.charged, false);
        assert.equal(draftPrice(day, draftAt('19:00', 60, { forMemberID: 0, forName: 'Marko' }))?.cents, 1200);
        assert.equal(draftGuest({ forMemberID: 0, players: [] }), true);
        assert.equal(draftPrice(dayOf(), draftAt('19:00', 60)), null, 'the club has no prices on');
        assert.equal(draftPrice(day, draftAt('', 60, { start: '' })), null, 'no time yet');
        // the lights on a court with lights
        const lit = { ...pricedDay({}, [{ ...TASK_RULES[1], LightsCents: 200 }]), courts: [court(5, 'Teren 1', { Lights: 1 })] };
        assert.equal(draftPrice(lit, draftAt('19:00', 60))?.cents, 1000);
    });

    it('the summary\'s words: the amount, whose price, how it is billed; the pieces; in HR and EN', () => {
        const p = draftPrice(pricedDay(), draftAt('19:00', 60, { players: [{ kind: 'guest', Name: 'Ivo' }] }));
        assert.ok(p);
        assert.deepEqual(priceRow(p, 'booking', 8, tr), { title: 'Cijena', value: '12,00 €', line: 'cijena za goste · na račun člana, uplatnica odmah, rok 8 dana' });
        assert.deepEqual(priceRow(p, 'monthly', 8, tr).line, 'cijena za goste · na račun člana, zbraja se na kraju mjeseca');
        assert.deepEqual(priceRow({ ...p, charged: false }, 'booking', 8, tr).line, 'cijena za goste · plaća se u klubu');
        assert.deepEqual(priceRow({ ...p, cents: 0, guest: false }, 'booking', 8, tr), { title: 'Cijena', value: 'Besplatno', line: 'cijena za članove' });
        assert.equal(priceRow(p, 'booking', 8, en, 'en').value, '12.00 €');
        const across = draftPrice(pricedDay(), draftAt('17:00', 120));
        assert.deepEqual(across?.lines.map((l) => priceLineWords(l, tr)), ['17:00–18:00 besplatno', '18:00–19:00 Večer: 8,00 € / h']);
        assert.equal(priceLineWords({ From: 1140, To: 1200, Minutes: 60, PerHour: 800, LightsPerHour: 200, RuleID: 9, Label: '' }, tr), '19:00–20:00: 8,00 € / h + 2,00 € / h rasvjeta');
        assert.equal(priceLineWords({ From: 360, To: 420, Minutes: 60, PerHour: 0, LightsPerHour: 0, RuleID: null, Label: '' }, en), '06:00–07:00 free');
    });

    it('THE OVERDUE STOP says why in words, for the member it is for, only when the API says Stopped', () => {
        const day = { ...pricedDay({ StopOverdueCents: 2000 }), mine: [{ MemberID: 41, Name: 'Ana', Surname: 'Tenisač', Level: 'own' as const, OpenCount: 0, OverdueCents: 3000, Stopped: 1 }] };
        assert.equal(stopOf(day, 41, tr), 'Rezervacija nije moguća: dug u kašnjenju je 30,00 €, a klub dopušta najviše 20,00 €. Podmirite dug (Članarine i uplate) ili se javite klubu.');
        assert.match(String(stopOf(day, 41, en, 'en')), /^You cannot book: 30\.00 € is overdue/);
        assert.equal(stopOf(day, 99, tr), null, 'another member');
        assert.equal(stopOf({ ...day, mine: [{ ...day.mine[0], Stopped: 0 }] }, 41, tr), null);
        assert.equal(stopOf(null, 41, tr), null);
    });

    it('Rezervacija: the frozen price, its pieces, a late cancel, a no-show and the charges in words', () => {
        const d = detail({ Priced: 1, PriceCents: 1200, PriceGuest: 1, PriceLines: [{ From: 1080, To: 1140, Minutes: 60, PerHour: 1200, LightsPerHour: 0, RuleID: 2, Label: 'Večer' }], BillCents: 1200 });
        d.charges = [{ ChargeID: 5, For: 'booking', PlanName: 'Teren 1, 22.12. 18:00-19:00', AmountCents: 1200, PaidCents: 0, Status: 'open', DueDate: '2026-12-29', Reference: '2-202612-90011' }];
        assert.deepEqual(bookingMoneyFacts(d, tr), [['Cijena', '12,00 € · cijena za goste'], ['Terećenje', 'Teren 1, 22.12. 18:00-19:00 · 12,00 € · otvoreno']]);
        const two = detail({ Priced: 1, PriceCents: 800, PriceLines: [{ From: 1020, To: 1080, Minutes: 60, PerHour: 0, LightsPerHour: 0, RuleID: 1, Label: 'Dan' }, { From: 1080, To: 1140, Minutes: 60, PerHour: 800, LightsPerHour: 0, RuleID: 2, Label: 'Večer' }] });
        assert.deepEqual(bookingMoneyFacts(two, tr)[1], ['Obračun', '17:00–18:00 besplatno; 18:00–19:00 Večer: 8,00 € / h']);
        const late = detail({ Priced: 1, PriceCents: 1200, Status: 'cancelled', CancelLate: 1, BillCents: 600 });
        assert.deepEqual(bookingMoneyFacts(late, tr)[1], ['Kasno otkazano', 'po pravilu kluba ostaje 6,00 €']);
        assert.deepEqual(bookingMoneyFacts(detail({ Priced: 1, PriceCents: 1200, Status: 'cancelled', CancelLate: 1, BillCents: 0 }), tr)[1], ['Kasno otkazano', 'bez naplate']);
        assert.deepEqual(bookingMoneyFacts(detail({ NoShow: 1, NoShowByName: 'Trener Tk' }), tr), [['Nije došao', 'označio/la Trener Tk']]);
        assert.deepEqual(bookingMoneyFacts(detail(), tr), [], 'a booking from before the prices says nothing of money');
        assert.deepEqual(chargeLine({ ...d.charges[0], For: 'noShow', PlanName: 'Nedolazak: Teren 1, 22.12. 18:00', AmountCents: 500, PaidCents: 200, Status: 'partly' }, tr),
            ['Naknada za nedolazak', 'Nedolazak: Teren 1, 22.12. 18:00 · 5,00 € · djelomično plaćeno (ostalo 3,00 €)']);
        for (const st of ['open', 'partly', 'paid', 'cancelled', 'written_off']) { tr(`booking.chargeStatus.${st}`); en(`booking.chargeStatus.${st}`); }
    });

    it('Nije došao for staff once it started (and taken back); a late cancel asks the club\'s rule or without a charge', () => {
        assert.equal(noShowAction(detail({}, { Staff: 1, CanNoShow: 1 })), 'mark');
        assert.equal(noShowAction(detail({ NoShow: 1 }, { Staff: 1, CanNoShow: 1 })), 'unmark');
        assert.equal(noShowAction(detail({}, { Staff: 1, CanNoShow: 0 })), null, 'not started yet');
        assert.equal(noShowAction(detail({}, { Staff: 0, CanNoShow: 1 })), null, 'a member never');
        assert.equal(noShowAction(detail({ Status: 'cancelled' }, { Staff: 1, CanNoShow: 1 })), null);
        const staffLate = { Staff: 1, CancelLate: 1, PricesOn: 1, LateCancel: 'all' as const };
        assert.deepEqual(lateCancelAsk(detail({ Priced: 1, PriceCents: 1200 }, staffLate)), { owes: 1200 });
        assert.deepEqual(lateCancelAsk(detail({ Priced: 1, PriceCents: 1200 }, { ...staffLate, LateCancel: 'half' })), { owes: 600 });
        assert.equal(lateCancelAsk(detail({ Priced: 1, PriceCents: 1200 }, { ...staffLate, LateCancel: 'none' })), null);
        assert.equal(lateCancelAsk(detail({ Priced: 1, PriceCents: 0 }, staffLate)), null, 'free');
        assert.equal(lateCancelAsk(detail({ Priced: 1, PriceCents: 1200 }, { ...staffLate, CancelLate: 0 })), null, 'in time');
        assert.equal(lateCancelAsk(detail({ Priced: 1, PriceCents: 1200, ForMemberID: null }, staffLate)), null, 'charged to nobody');
        assert.equal(lateCancelAsk(detail({ Priced: 1, PriceCents: 1200 }, { ...staffLate, Staff: 0 })), null);
        // the sheet's line for staff: the price and the mark
        assert.equal(busyLine(busyRow(5, '18:00', '19:00', 'booking', { Priced: 1, PriceCents: 800, NoShow: 1 }), tr), '8,00 € · nije došao');
    });

    it('Članarine i uplate and the console name a court\'s charge by its own name (the API\'s names, imported), a fee plan\'s with its period', () => {
        for (const name of [apiPrice.bookingChargeName('Teren 1', '2026-11-12 19:00', '2026-11-12 20:00'), apiPrice.bookingChargeName('Teren 2', '2026-11-02 23:00', '2026-11-03 00:00', true),
            apiPrice.monthlyChargeName('202611', 360), apiPrice.monthlyChargeName('202701', 450), apiPrice.noShowChargeName('Teren 3', '2026-12-01 07:00')]) {
            assert.equal(chargeName(name, '202611'), name, name);
        }
        assert.equal(chargeName('Trenarina U11', '202611'), 'Trenarina U11 11/2026');
        assert.equal(chargeName('Kamp Poreč, 12.7.', '202707'), 'Kamp Poreč, 12.7. 07/2027');
        assert.match(code('utils/fees.ts'), /return chargeName\(c\.PlanName, c\.Period\);/);
    });

    it('the sources: the summary prices with draftPrice and stops in words; Rezervacija asks Nije došao and the late cancel on the page; every text in HR and EN', () => {
        const book = code('screens/BookCourtScreen/index.tsx');
        assert.match(book, /const price = draftPrice\(day, draft\);/);
        assert.match(book, /const stopped = stopOf\(day, draft\.forMemberID, t, lang\);/);
        assert.match(book, /disabled=\{!!reasonText\} reason=\{reasonText\}/);
        for (const id of ['book-price-facts', 'book-stopped', 'book-done-price', 'book-fiscal']) assert.ok(book.includes(`testID="${id}"`), id);
        const page = code('screens/BookingScreen/index.tsx');
        assert.equal((page.match(/svc\.noShow\(/g) ?? []).length, 1, 'one no-show call, from its question');
        assert.match(page, /svc\.cancel\(bookingID, reason\.trim\(\), waive\)/);
        for (const id of ['booking-money', 'booking-no-show', 'booking-no-show-ask']) assert.ok(page.includes(`testID="${id}"`), id);
        for (const id of ['booking-cancel-waive', 'booking-no-show-ok', 'booking-no-show-no']) assert.ok(page.includes(`testID: '${id}'`), id);
        const keys = ['price', 'priceZero', 'priceGuest', 'priceMember', 'priceAtClub', 'priceMonthly', 'priceBooking', 'pricePays', 'pricePieces', 'priceFree', 'pricePiece',
            'priceLights', 'stopped', 'donePriceBooking', 'donePriceMonthly', 'donePriceAtClub', 'chargeBooking', 'chargeMonth', 'chargeNoShow', 'chargeLeft', 'lateCancel',
            'lateOwes', 'lateNothing', 'noShow', 'noShowWord', 'noShowBy', 'noShowMark', 'noShowUnmark', 'noShowFeeLine', 'noShowQuestion', 'noShowBody', 'noShowBodyFee',
            'noShowUnmarkQuestion', 'noShowUnmarkBody', 'noShowFailed', 'lateQuestion', 'lateBody', 'lateWaive', 'lateKeep'];
        for (const k of keys) { tr(`booking.${k}`); en(`booking.${k}`); }
        for (const k of [...BOOK_WHAT_IS, ...BOOKING_WHAT_IS]) { tr(k); en(k); }
        tr('treasury.fiscalNotice');
    });
});
