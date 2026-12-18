import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { EVENT_KINDS, daysToMask, type EventDetail, type EventInput, type EventKind } from '@library/services/eventsService';

import { parseBirthDate } from '../birthDate';
import { addDays } from '../dateStep';
import {
    DEADLINE_HOURS, MEET_MINUTES, afterAnswer, afterSave, asksScope, backFrom, clashLines, dayTitleKey, eventBody, formDirty, formFromEvent,
    groupRowOff, initialScope, isProblem, newEventForm, offeredGroups, onlyGroup, onlyOneOf, parseTypedDay, repeatSwitched, saveCall, scopeChangeAsks,
    scopeChoices, scopedFields, stepProblem, summaryRows, summaryWhatIs, targetAfterSave, timeValue, toggleDay, toggleGroup, typedDayOf, walkOf,
    weekdayLong, withScope, type EventForm, type FormStep,
} from '../eventFormSteps';

/**
 * Task 53 (docs/LAYOUT-ONE-HAND.md §2 "The event form and Moj profil trenera", §6 12 and 25, §7.1 found 2 and 3, Appendix A.13):
 * Novi termin / Promjena termina one question per screen, as utils/eventFormSteps.ts works it out -- which pages the walk asks
 * (the only group preselected and its step skipped: a usual training in 3 taps), the summary's rows (and what "Samo ovaj termin"
 * keeps as it is), the checks per page, the scope's rules, leaving with answers, the save's call -- and THE BODY SENT: the old
 * form's `build()` (copied below as it was on 2026-12-08) and `eventBody` give the same for the same answers, on random ones.
 * And the screen's source: the steppers, the testIDs `api/bin/e2eTask16ui.sh` drives, no Spremi after a failed load.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// ── The old form's build(), as screens/KlubEventFormScreen had it until task 53 (its texts as their keys) ─────────────
const TIME = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;
const normTime = (s: string): string | null => { const m = TIME.exec(s.trim()); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };
interface OldFields {
    kind: EventKind; title: string; groups: number[]; placeID: number | null; placeText: string; day: string; start: string; end: string; endDay: string;
    meet: number; opponent: string; note: string; repeat: boolean; days: number[]; until: string; rsvp: boolean; deadline: number; reasonNeeded: boolean;
}
const t = (k: string) => `app:${k}`;
function oldBuild(o: OldFields): EventInput | string {
    const { kind, title, groups, placeID, placeText, day, start, end, endDay, meet, opponent, note, repeat, days, until, rsvp, deadline, reasonNeeded } = o;
    const d = parseBirthDate(day);
    const s = normTime(start);
    const e = normTime(end);
    if (!d) return t('events.form.badDay');
    if (!s || !e) return t('events.form.badTime');
    const ed = endDay.trim() ? parseBirthDate(endDay) : d;
    if (!ed) return t('events.form.badDay');
    if (`${ed} ${e}` <= `${d} ${s}`) return t('events.form.endBeforeStart');
    if (groups.length === 0) return t('events.form.noGroup');
    let repeatDays = 0;
    let repeatUntil: string | null = null;
    if (repeat) {
        const u = parseBirthDate(until);
        if (days.length === 0) return t('events.form.noDays');
        if (!u || u < d) return t('events.form.badUntil');
        repeatDays = daysToMask(days); repeatUntil = u;
    }
    return {
        Kind: kind, Title: title.trim(), GroupIDs: groups, PlaceID: placeID, PlaceText: placeID ? '' : placeText.trim(), StartLocal: `${d} ${s}`, EndLocal: `${ed} ${e}`,
        MeetMinutes: meet || null, RepeatDays: repeatDays, RepeatUntil: repeatUntil, RsvpOn: rsvp ? 1 : 0, RsvpDeadlineHours: deadline, RsvpReasonNeeded: reasonNeeded ? 1 : 0,
        Note: note.trim(), Opponent: kind === 'match' ? opponent.trim() : '',
    };
}

/** A seeded random (mulberry32), so a failure repeats. */
function rng(seed: number) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const typedAsCroatians = (iso: string, r: () => number): string => {
    const [y, m, d] = iso.split('-').map(Number);
    const pick = r();
    return pick < 0.5 ? `${d}.${m}.${y}` : pick < 0.8 ? `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}.` : iso;
};

const base = (): EventForm => newEventForm('2026-12-08', [{ GroupID: 7, Name: 'U11', CanWrite: 1 }]);
const detailOf = (over: Partial<EventDetail['event']> = {}, occ: Partial<NonNullable<EventDetail['occurrence']>> | null = null): EventDetail => ({
    event: {
        EventID: 5, ClubID: 1, ClubName: 'NK Primjer', ClubStatus: 'active', Kind: 'training', Title: 'Trening U11', PlaceID: 1, PlaceText: '', Place: 'Glavni teren',
        StartLocal: '2026-12-07 17:00', EndLocal: '2026-12-07 18:30', MeetMinutes: 15, RepeatDays: 21, RepeatUntil: '2027-03-01', RsvpOn: 1, RsvpDeadlineHours: 2,
        RsvpReasonNeeded: 0, Note: 'Kopačke', Opponent: '', CancelledAt: null, CancelReason: '', SplitFromEventID: null, ...over,
    },
    groups: [{ GroupID: 7, Name: 'U11' }],
    occurrence: occ ? {
        EventID: 5, OccurDate: '2026-12-09', StartLocal: '2026-12-09 17:30', EndLocal: '2026-12-09 19:00', StartUtc: '', EndUtc: '', Cancelled: 0, CancelReason: '',
        Changed: 1, PlaceID: null, PlaceText: 'Dvorana OŠ', Place: 'Dvorana OŠ', Note: 'Samo danas', DeadlineUtc: '', Started: 0, Ended: 0, ...occ,
    } : null,
    my: { Staff: 1, IsBoard: 0, CanWrite: 1, CanSeeReplies: 1, CanAnswerStaff: 1 },
    mine: [],
});

describe('the body sent is the old form\'s for the same answers (task 53: same body, steppers instead of typing)', () => {
    it('on 3000 random answers: eventBody(the steps\' answers) = the old build(the same answers as a Croatian typed them)', () => {
        const r = rng(53);
        const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
        const day = () => addDays('2026-11-20', Math.floor(r() * 120));
        const clock = () => pick(['00:00', '07:05', '16:45', '17:00', '17:30', '18:30', '19:00', '23:45', '7:05', '17.00', '9:30']);
        for (let i = 0; i < 3000; i += 1) {
            const f: EventForm = {
                kind: pick(EVENT_KINDS), title: pick(['', '  ', 'Trening U11', ' Utakmica ']), groups: pick([[], [7], [7, 9], [9, 7]]),
                placeID: pick([null, 1, 2]), placeText: pick(['', 'Gradski stadion', '  Dvorana ']), day: day(), start: clock(), end: clock(),
                endDay: r() < 0.7 ? '' : day(), meet: pick(MEET_MINUTES), opponent: pick(['', 'NK Zrinski', ' NK Lokomotiva ']), note: pick(['', 'Kopačke', ' x ']),
                repeat: r() < 0.4, days: pick([[], [0], [0, 2, 4], [6]]), until: r() < 0.2 ? '' : day(), rsvp: r() < 0.7, deadline: pick(DEADLINE_HOURS),
                reasonNeeded: r() < 0.5,
            };
            const old = oldBuild({ ...f, day: typedAsCroatians(f.day, r), endDay: f.endDay ? typedAsCroatians(f.endDay, r) : '', until: f.until ? typedAsCroatians(f.until, r) : '' });
            const now = eventBody(f);
            if (typeof old === 'string') assert.deepEqual(now, { error: old }, JSON.stringify(f));
            else assert.deepEqual(now, old, JSON.stringify(f));
        }
    });

    it('a new event as it opens (as before): a training tomorrow 17:00-18:30, the RSVP on with 2 h; the only group in it', () => {
        const f = base();
        assert.equal(f.day, '2026-12-09');
        assert.equal(newEventForm('2026-12-31', []).day, '2027-01-01');
        assert.deepEqual([f.kind, f.start, f.end, f.rsvp, f.deadline, f.reasonNeeded, f.repeat, f.meet], ['training', '17:00', '18:30', true, 2, false, false, 0]);
        assert.deepEqual(f.groups, [7]);
        const body = eventBody({ ...f, placeID: 1 });
        assert.ok(!isProblem(body));
        assert.deepEqual(body, {
            Kind: 'training', Title: '', GroupIDs: [7], PlaceID: 1, PlaceText: '', StartLocal: '2026-12-09 17:00', EndLocal: '2026-12-09 18:30', MeetMinutes: null,
            RepeatDays: 0, RepeatUntil: null, RsvpOn: 1, RsvpDeadlineHours: 2, RsvpReasonNeeded: 0, Note: '', Opponent: '',
        });
    });
});

describe('the groups: the API\'s CanWrite decides; the only one is preselected (§2: "the only group is preselected and the step skipped")', () => {
    const groups = [{ GroupID: 7, Name: 'U11', CanWrite: 1 }, { GroupID: 8, Name: 'U13', CanWrite: 0 }, { GroupID: 9, Name: 'U9', CanWrite: 1 }];
    it('offered: the ones I may write, and an edited event\'s own (shown, off when not mine), as before', () => {
        assert.deepEqual(offeredGroups(groups, []).map((g) => g.GroupID), [7, 9]);
        assert.deepEqual(offeredGroups(groups, [8]).map((g) => g.GroupID), [7, 8, 9]);
        assert.equal(groupRowOff(groups[1], false), true);
        assert.equal(groupRowOff(groups[0], false), false);
        assert.equal(groupRowOff(groups[0], true), true, '"Samo ovaj termin" keeps the groups');
    });
    it('the only group I may write is preselected; two (or none) are not', () => {
        assert.equal(onlyGroup([groups[0], groups[1]]), 7);
        assert.equal(onlyGroup(groups), null);
        assert.equal(onlyGroup([groups[1]]), null);
        assert.deepEqual(newEventForm('2026-12-08', groups).groups, []);
    });
    it('a tap adds or takes out, in the order tapped', () => {
        assert.deepEqual(toggleGroup([7], 9), [7, 9]);
        assert.deepEqual(toggleGroup([7, 9], 7), [9]);
    });
});

describe('the walk: one question per screen, only what has no answer yet', () => {
    it('a new event with one group: Gdje?, then the summary -- ＋ Novi termin, the place, Spremi termin: 3 taps (4 before)', () => {
        const walk = walkOf({ isNew: true, preselected: true, asksScope: false });
        assert.deepEqual(walk, ['place', 'summary']);
        // The place is a Choice that goes on: one tap from the first page to the summary.
        assert.deepEqual(afterAnswer(['place'], 'place', walk), ['place', 'summary']);
    });
    it('with more groups Koja grupa? first (its Dalje), then Gdje?', () => {
        const walk = walkOf({ isNew: true, preselected: false, asksScope: false });
        assert.deepEqual(walk, ['groups', 'place', 'summary']);
        assert.deepEqual(afterAnswer(['groups'], 'groups', walk), ['groups', 'place']);
        // Drugo mjesto typed answers Gdje? and goes on (the typed page does not stay under the summary).
        assert.deepEqual(afterAnswer(['groups', 'place', 'placeTyped'], 'place', walk), ['groups', 'place', 'summary']);
    });
    it('an edit: a series opened with a day asks Što mijenjate? first; anything else opens on the summary', () => {
        assert.deepEqual(walkOf({ isNew: false, preselected: false, asksScope: true }), ['scope', 'summary']);
        assert.deepEqual(walkOf({ isNew: false, preselected: false, asksScope: false }), ['summary']);
    });
    it('a question opened from the summary goes back to it; one opened from its page back to that page', () => {
        const walk: FormStep[] = ['place', 'summary'];
        assert.deepEqual(afterAnswer(['place', 'summary', 'day'], 'day', walk), ['place', 'summary']);
        assert.deepEqual(afterAnswer(['place', 'summary', 'day', 'dayTyped'], 'day', walk), ['place', 'summary'], 'Drugi dan… answers Koji dan?');
        assert.deepEqual(afterAnswer(['place', 'summary', 'repeatDays', 'until'], 'until', walk), ['place', 'summary', 'repeatDays']);
        assert.deepEqual(afterAnswer(['place', 'summary', 'kind'], 'kind', walk), ['place', 'summary']);
    });
    it('Natrag goes back one page; at the first the form is left (asked when something would be lost)', () => {
        assert.deepEqual(backFrom(['place', 'summary']), ['place']);
        assert.equal(backFrom(['place']), 'leave');
    });
    it('leaving asks only when an answer differs from what the form opened with', () => {
        const f = base();
        assert.equal(formDirty(f, base()), false);
        assert.equal(formDirty({ ...f, placeID: 1 }, f), true);
        assert.equal(formDirty({ ...f, days: [0] }, f), true);
        assert.equal(formDirty({ ...f }, { ...f }), false);
    });
});

describe('the summary\'s rows (§2) and "Samo ovaj termin" (as before: only the day, the times, the place and the note)', () => {
    it('a new event: the answers, then Vrsta, Naziv, Okupljanje, Napomena, Ponavlja se, Pitaj tko dolazi and its details', () => {
        const rows = summaryRows(base(), { series: false, scope: 'all', scopeShown: false });
        assert.deepEqual(rows.map((r) => r.id), ['groups', 'day', 'time', 'place', 'kind', 'title', 'meet', 'note', 'repeat', 'rsvp', 'rsvpDetails']);
        assert.ok(rows.every((r) => !r.off));
    });
    it('a match has Protivnik; weekly the days\' row; no RSVP no details', () => {
        const rows = summaryRows({ ...base(), kind: 'match', repeat: true, rsvp: false }, { series: false, scope: 'all', scopeShown: false }).map((r) => r.id);
        assert.deepEqual(rows, ['groups', 'day', 'time', 'place', 'kind', 'title', 'opponent', 'meet', 'note', 'repeat', 'repeatDays', 'rsvp']);
    });
    it('"Samo ovaj termin": the kind, the title, the groups, the opponent and the meeting off; the series and the RSVP hidden', () => {
        const rows = summaryRows({ ...base(), kind: 'match' }, { series: true, scope: 'one', scopeShown: true });
        assert.deepEqual(rows.map((r) => r.id), ['scope', 'groups', 'day', 'time', 'place', 'kind', 'title', 'opponent', 'meet', 'note']);
        assert.deepEqual(rows.filter((r) => r.off).map((r) => r.id), ['groups', 'kind', 'title', 'opponent', 'meet']);
        assert.equal(onlyOneOf(true, 'one'), true);
        assert.equal(onlyOneOf(false, 'one'), false);
        assert.equal(onlyOneOf(true, 'following'), false);
    });
    it('the day\'s row says "Prvi dan" for a series on "Svi termini" (as before); the times in words', () => {
        assert.equal(dayTitleKey(true, 'all'), 'app:events.form.firstDay');
        assert.equal(dayTitleKey(true, 'one'), 'app:events.form.day');
        assert.equal(dayTitleKey(false, 'all'), 'app:events.form.day');
        assert.equal(timeValue(base()), '17:00–18:30');
        assert.equal(timeValue({ ...base(), endDay: '2026-12-11', end: '10:00' }), '17:00–11.12. 10:00');
    });
    it('Što je ovo?: the foot, and the reminders\' hint where the RSVP\'s rows are', () => {
        assert.deepEqual(summaryWhatIs(false, true), ['app:events.form.foot', 'app:events.form.rsvpHint']);
        assert.deepEqual(summaryWhatIs(true, true), ['app:events.form.foot']);
        assert.deepEqual(summaryWhatIs(false, false), ['app:events.form.foot']);
    });
});

describe('each page\'s check, its words above the button (§2: "the validation sentences sit right above the bottom button")', () => {
    it('Koja grupa? waits for a group; U koliko sati? for an end after the start (another day too)', () => {
        assert.equal(stepProblem('groups', { ...base(), groups: [] }), 'app:events.form.noGroup');
        assert.equal(stepProblem('groups', base()), null);
        assert.equal(stepProblem('time', { ...base(), end: '17:00' }), 'app:events.form.endBeforeStart');
        assert.equal(stepProblem('time', { ...base(), end: '10:00', endDay: '2026-12-10' }), null);
        assert.equal(stepProblem('time', { ...base(), groups: [] }), null, 'the time page is not about the groups');
    });
    it('the days\' page waits for a weekday and a Do after the first day; the summary for all of it', () => {
        const weekly = { ...base(), repeat: true, days: [], until: '2027-03-01' };
        assert.equal(stepProblem('repeatDays', weekly), 'app:events.form.noDays');
        assert.equal(stepProblem('repeatDays', { ...weekly, days: [2], until: '2026-12-01' }), 'app:events.form.badUntil');
        assert.equal(stepProblem('repeatDays', { ...weekly, days: [2] }), null);
        assert.equal(stepProblem('summary', { ...base(), groups: [] }), 'app:events.form.noGroup');
        assert.equal(stepProblem('summary', base()), null);
    });
    it('"Ponavlja se" switched on: today\'s weekday and Do + 90 days when empty (as before); off keeps the days', () => {
        const on = repeatSwitched(base(), true, '2026-12-08');
        assert.deepEqual([on.repeat, on.days, on.until], [true, [2], '2027-03-09']);
        const kept = repeatSwitched({ ...base(), days: [0, 4], until: '2027-01-31' }, true, '2026-12-08');
        assert.deepEqual([kept.days, kept.until], [[0, 4], '2027-01-31']);
        assert.deepEqual(repeatSwitched(on, false, '2026-12-08').days, [2]);
        assert.deepEqual(toggleDay([4, 0], 2), [0, 2, 4]);
        assert.equal(weekdayLong(0, 'hr'), 'ponedjeljak');
        assert.equal(weekdayLong(6, 'en'), 'Sunday');
    });
});

describe('Drugi dan…: typed and read the same way in both languages (§7.1 found 3)', () => {
    it('the field shows the day first (D.M.YYYY), and reads it back as the same day -- never the month first', () => {
        assert.equal(typedDayOf('2026-03-04'), '4.3.2026');
        assert.equal(parseTypedDay(typedDayOf('2026-03-04')), '2026-03-04');
        for (const iso of ['2026-01-31', '2026-12-09', '2027-02-28']) assert.equal(parseTypedDay(typedDayOf(iso)), iso);
        assert.equal(parseTypedDay('16. 12. 2026.'), '2026-12-16');
        assert.equal(parseTypedDay('2026-12-16'), '2026-12-16');
        assert.equal(parseTypedDay('12/16/2026'), null, 'an English M/D/YYYY is no day, not a swapped one');
        assert.equal(parseTypedDay('31.2.2027'), null);
    });
});

describe('the scope of a series\' edit (as before), asked before it resets (§2)', () => {
    it('with a day all three, "Samo ovaj termin" first; without one only the whole series (no question); not a series none', () => {
        assert.deepEqual(scopeChoices(true, true), ['one', 'following', 'all']);
        assert.deepEqual(scopeChoices(true, false), ['all']);
        assert.deepEqual(scopeChoices(false, true), []);
        assert.equal(asksScope(true, true), true);
        assert.equal(asksScope(true, false), false);
        assert.equal(initialScope(true, true), 'one');
        assert.equal(initialScope(true, false), 'all');
        assert.equal(initialScope(false, true), 'all');
    });
    it('loaded with a day: the occurrence\'s day, times, place and note (= "Samo ovaj termin"); the series\' rest', () => {
        const d = detailOf({}, {});
        const f = formFromEvent(d);
        assert.deepEqual([f.day, f.start, f.end, f.placeID, f.placeText, f.note], ['2026-12-09', '17:30', '19:00', null, 'Dvorana OŠ', 'Samo danas']);
        assert.deepEqual([f.kind, f.meet, f.repeat, f.days, f.until, f.groups], ['training', 15, true, [0, 2, 4], '2027-03-01', [7]]);
        const one = scopedFields(d, 'one');
        assert.deepEqual([one.day, one.start, one.placeID, one.placeText, one.note], [f.day, f.start, f.placeID, f.placeText, f.note]);
        // "this and the following": the occurrence's times, the series' place and note; "all": the first day's.
        const following = scopedFields(d, 'following');
        assert.deepEqual([following.day, following.start, following.placeID, following.note], ['2026-12-09', '17:30', 1, 'Kopačke']);
        const all = scopedFields(d, 'all');
        assert.deepEqual([all.day, all.start, all.end, all.placeID, all.note], ['2026-12-07', '17:00', '18:30', 1, 'Kopačke']);
        assert.deepEqual(withScope(f, d, 'all').day, '2026-12-07');
        assert.equal(withScope(f, d, 'all').kind, 'training');
    });
    it('another scope asks only after the day, a time, the place or the note was changed; untouched it changes at once', () => {
        const d = detailOf({}, {});
        const f = formFromEvent(d);
        assert.equal(scopeChangeAsks(f, d, 'one', 'all'), false);
        assert.equal(scopeChangeAsks({ ...f, start: '18:00' }, d, 'one', 'all'), true);
        assert.equal(scopeChangeAsks({ ...f, note: 'Nova' }, d, 'one', 'following'), true);
        assert.equal(scopeChangeAsks({ ...f, title: 'Novo ime' }, d, 'one', 'all'), false, 'the title is not the scope\'s');
        assert.equal(scopeChangeAsks({ ...f, start: '18:00' }, d, 'one', 'one'), false);
    });
});

describe('saving (as before), and Spremljeno\'s way back to the summary', () => {
    it('the call: POST a new one; PUT with the scope, the day only for "one" and "following"', () => {
        assert.deepEqual(saveCall({ eventID: null, scope: 'all', date: null }), { kind: 'create' });
        assert.deepEqual(saveCall({ eventID: 5, scope: 'one', date: '2026-12-09' }), { kind: 'update', eventID: 5, scope: 'one', date: '2026-12-09' });
        assert.deepEqual(saveCall({ eventID: 5, scope: 'following', date: '2026-12-09' }), { kind: 'update', eventID: 5, scope: 'following', date: '2026-12-09' });
        assert.deepEqual(saveCall({ eventID: 5, scope: 'all', date: '2026-12-09' }), { kind: 'update', eventID: 5, scope: 'all', date: null });
    });
    it('Spremljeno when the group was told or a clash came back; else straight back', () => {
        assert.equal(afterSave({ clashes: [], Told: 0 }), 'close');
        assert.equal(afterSave({}), 'close');
        assert.equal(afterSave({ clashes: [], Told: 3 }), 'saved');
        assert.equal(afterSave({ clashes: [{} as never] }), 'saved');
    });
    it('"Promijeni vrijeme ili mjesto" saves the event just saved: a new one\'s id, the split series, the same occurrence -- never a second new one', () => {
        assert.deepEqual(targetAfterSave({ eventID: null, scope: 'all', date: null }, { EventID: 41 }), { eventID: 41, scope: 'all', date: null });
        assert.deepEqual(targetAfterSave({ eventID: 5, scope: 'following', date: '2026-12-09' }, { EventID: 42 }), { eventID: 42, scope: 'all', date: null });
        assert.deepEqual(targetAfterSave({ eventID: 5, scope: 'one', date: '2026-12-09' }, { EventID: 5 }), { eventID: 5, scope: 'one', date: '2026-12-09' });
        assert.equal(saveCall(targetAfterSave({ eventID: null, scope: 'all', date: null }, { EventID: 41 })).kind, 'update');
    });
    it('the clash card: the first 8 lines and how many more (as before)', () => {
        const c = Array.from({ length: 11 }, () => ({} as never));
        assert.equal(clashLines(c).shown.length, 8);
        assert.equal(clashLines(c).more, 3);
        assert.equal(clashLines(c.slice(0, 2)).more, 0);
    });
});

describe('the screen\'s source (task 53)', () => {
    const src = code('screens/KlubEventFormScreen/index.tsx');
    const styles = code('screens/KlubEventFormScreen/styles.ts');
    it('chooses, does not type, the day and the times: DateStep by the day, two TimeSteps by 15 minutes (§6, 25)', () => {
        assert.match(src, /<DateStep byDay value=\{form\.day\}/);
        assert.equal((src.match(/<TimeStep minuteStep=\{15\}/g) ?? []).length, 2);
        assert.doesNotMatch(src, /placeholder="dd\.mm\.gggg"/, 'the typed day\'s placeholder is the app\'s text now');
        assert.doesNotMatch(src, /TouchableOpacity|\bSwitch\b|appAlert/);
        assert.doesNotMatch(styles, /fontSize: \d|height: \d|minHeight: \d/, 'sizes come from the blocks');
    });
    it('keeps the testIDs api/bin/e2eTask16ui.sh drives, on the elements that do the same', () => {
        for (const id of ['"klub-event-form"', '`klub-event-form-kind-${k}`', '\'klub-event-form-opponent\'', '`klub-event-form-group-${String(g.GroupID)}`',
            '`klub-event-form-place-${String(p.PlaceID)}`', '\'klub-event-form-day\'', '"klub-event-form-start"', '"klub-event-form-end"', '"klub-event-form-save"',
            '"klub-event-clashes"']) assert.ok(src.includes(id), id);
        const e2e = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask16ui.sh'), 'utf8');
        for (const step of ['klub-event-form-place-$FIELD', 'klub-event-form-kind-row', 'klub-event-form-opponent-row', 'klub-event-form-day-other',
            'klub-event-form-start-plus', 'klub-event-form-end-plus', 'klub-event-form-time-next', 'klub-event-form-save', 'klub-event-clashes']) assert.ok(e2e.includes(step), step);
    });
    it('after a failed load no Spremi (the summary is only drawn from a loaded form); leaving and the scope ask on the page', () => {
        assert.match(src, /if \(loading \|\| loadError \|\| stack\.length === 0\)/);
        assert.equal((src.match(/testID="klub-event-form-save"/g) ?? []).length, 1);
        assert.match(src, /<SwipeBackWrapper parent=\{null\} onBack=\{leave\}>/);
        assert.match(src, /testID="klub-event-form-leave-ask"/);
        assert.match(src, /testID="klub-event-form-scope-ask"/);
        assert.match(src, /formDirty\(form, first\)/);
        // The root paints no background, so the swipe on the first page shows the screen under it.
        assert.match(styles, /root: \{ flex: 1 \}/);
    });
    it('App.tsx hands it Što je ovo?', () => {
        assert.match(code('App.tsx'), /<KlubEventFormScreen eventID=\{s\.eventID\} date=\{s\.date\} onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
