import {
    daysToMask, hhmm, maskToDays, timeRange, weekdayOf, type EventClash, type EventDetail, type EventInput, type EventKind, type EventScope,
    type EventWriteAnswer,
} from '@library/services/eventsService';

import { parseBirthDate } from './birthDate';
import { addDays, parseDate } from './dateStep';

/**
 * NOVI TERMIN / PROMJENA TERMINA, ONE QUESTION PER SCREEN (task 53; docs/LAYOUT-ONE-HAND.md §2 "The event form and Moj profil
 * trenera", §6 questions 12 and 25, §7.1 found 2 and 3, Appendix A.13 items 124-134): screens/KlubEventFormScreen's rules.
 *
 *   * THE WALK asks, in §2's order (Koja grupa? · Koji dan? · U koliko sati? · Gdje?), only what has no answer yet: the group
 *     when more than one is offered (THE ONLY GROUP IS PRESELECTED AND ITS STEP SKIPPED), and the place (there is no default
 *     place). The day and the times carry today's prefill (tomorrow, 17:00-18:30), so they are rows of the summary, each
 *     opening its step (DateStep, two TimeSteps). So a usual training is ＋ Novi termin, the place, Spremi termin: 3 taps
 *     (§2's count; 4 before). An edit opens on Što mijenjate? (a series opened with a day) or straight on the summary.
 *   * THE SUMMARY: the answers as rows, then what has a default (Vrsta, Naziv, Protivnik for a match, Okupljanje, Napomena,
 *     Ponavlja se and Pitaj tko dolazi as switch rows with their details' rows); a series' "Samo ovaj termin" keeps only the
 *     day, the times, the place and the note editable, as before; the validation sentence above Spremi termin.
 *   * THE BODY SENT is today's for the same answers (`eventBody`, utils/__tests__/eventFormSteps.test.ts holds it to the old
 *     form's `build()` on random answers): only the day is now a date, not the text typed (dd.mm.gggg, the D.M parse), and the
 *     typed fallback (Drugi dan…) shows the date the way it parses it, in both languages (§7.1 found 3: English showed M/D/YYYY).
 *   * The scope's rules (which scopes a series offers, the times and the place per scope as before), a scope changed AFTER
 *     editing the day / times / place / note asks first (it reset them unasked until task 53), leaving with answers asks
 *     (`formDirty`), the save's call, and after a save that told the group or found a clash the page Spremljeno, whose
 *     "Promijeni vrijeme ili mjesto" edits the event just saved (never a second new one).
 * WHO WRITES IS THE API'S (`my.CanWriteAny`, the groups' `CanWrite`, an edit's `my.CanWrite`): this file only offers what the
 * API sent. Pure: no React, no i18n (the keys are written whole), tested in utils/__tests__/eventFormSteps.test.ts.
 */

/** The answers, as the form holds them (component state). Dates `YYYY-MM-DD`, times `HH:MM`. */
export interface EventForm {
    kind: EventKind;
    title: string;
    groups: number[];
    /** A club's place, or null for "Drugo mjesto" (then `placeText`). */
    placeID: number | null;
    placeText: string;
    day: string;
    start: string;
    end: string;
    /** The day it ends when that is another (a camp, a tournament); '' = the same day. */
    endDay: string;
    meet: number;
    opponent: string;
    note: string;
    repeat: boolean;
    /** Monday = 0 ... Sunday = 6 (the API's RepeatDays bits). */
    days: number[];
    /** The series' last day, '' when none. */
    until: string;
    rsvp: boolean;
    deadline: number;
    reasonNeeded: boolean;
}

/** A group the API offered (`ClubEventsAnswer.groups`). */
export interface OfferedGroup {
    GroupID: number;
    Name: string;
    CanWrite: number;
}

/** Okupljanje prije početka: Bez · 15 · 30 · 45 · 60 min (as before). */
export const MEET_MINUTES = [0, 15, 30, 45, 60] as const;
/** Rok za odgovor: Do početka · 2 h · 24 h · 48 h prije (as before; 2 the default). */
export const DEADLINE_HOURS = [0, 2, 24, 48] as const;
/** Naziv, Protivnik (as before) and Napomena's lengths. */
export const TITLE_MAX = 120;
export const NOTE_MAX = 1000;

// ── The groups ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The groups the form offers (as before): those I may write, and an edited event's own (shown, off when not mine). */
export const offeredGroups = <G extends OfferedGroup>(all: readonly G[], chosen: readonly number[]): G[] =>
    all.filter((g) => g.CanWrite === 1 || chosen.includes(g.GroupID));

/** The group a new event starts with: the only one I may write, else none (§2: "the only group is preselected"). */
export function onlyGroup(all: readonly OfferedGroup[]): number | null {
    const mine = all.filter((g) => g.CanWrite === 1);
    return mine.length === 1 ? mine[0].GroupID : null;
}

/** A group's row: chosen or not; off when the API does not let me write it (as before), or on "Samo ovaj termin". */
export const groupRowOff = (g: OfferedGroup, onlyOne: boolean): boolean => onlyOne || g.CanWrite !== 1;

/** A tap on a group: in or out of the list, in the order tapped (as before). */
export const toggleGroup = (groups: readonly number[], id: number): number[] => (groups.includes(id) ? groups.filter((x) => x !== id) : [...groups, id]);

// ── The answers' first values ──────────────────────────────────────────────────────────────────────────────────────────

/** A new event (as before: a training, tomorrow 17:00-18:30, RSVP on, the deadline 2 h before) with the only group in it. */
export function newEventForm(today: string, all: readonly OfferedGroup[]): EventForm {
    const g = onlyGroup(all);
    return {
        kind: 'training', title: '', groups: g === null ? [] : [g], placeID: null, placeText: '', day: addDays(today, 1), start: '17:00', end: '18:30',
        endDay: '', meet: 0, opponent: '', note: '', repeat: false, days: [], until: '', rsvp: true, deadline: 2, reasonNeeded: false,
    };
}

/** The scopes a series' edit offers (as before): with a day all three, without one only the whole series; not a series none. */
export function scopeChoices(series: boolean, hasDate: boolean): EventScope[] {
    if (!series) return [];
    return hasDate ? ['one', 'following', 'all'] : ['all'];
}
/** Whether Što mijenjate? is a question (more than one answer). */
export const asksScope = (series: boolean, hasDate: boolean): boolean => scopeChoices(series, hasDate).length > 1;
/** The scope an edit starts on (as before): a series opened with a day "Samo ovaj termin", else the whole event. */
export const initialScope = (series: boolean, hasDate: boolean): EventScope => (series && hasDate ? 'one' : 'all');

/** An event as loaded (as before): the occurrence's day, times, place and note when it came with one, else the event's. */
export function formFromEvent(detail: EventDetail): EventForm {
    const e = detail.event;
    const occ = detail.occurrence;
    const s = occ?.StartLocal ?? e.StartLocal;
    const en = occ?.EndLocal ?? e.EndLocal;
    return {
        kind: e.Kind, title: e.Title, groups: detail.groups.map((g) => g.GroupID),
        placeID: occ ? occ.PlaceID : e.PlaceID, placeText: occ ? (occ.PlaceID ? '' : occ.PlaceText) : e.PlaceText,
        day: s.slice(0, 10), start: hhmm(s), end: hhmm(en), endDay: en.slice(0, 10) !== s.slice(0, 10) ? en.slice(0, 10) : '',
        meet: e.MeetMinutes ?? 0, opponent: e.Opponent, note: occ?.Note ?? e.Note,
        repeat: e.RepeatDays > 0, days: maskToDays(e.RepeatDays), until: e.RepeatUntil ?? '',
        rsvp: e.RsvpOn === 1, deadline: e.RsvpDeadlineHours, reasonNeeded: e.RsvpReasonNeeded === 1,
    };
}

/** The answers a scope decides (as before): the day and the times, the place, the note. */
type Scoped = Pick<EventForm, 'day' | 'start' | 'end' | 'endDay' | 'placeID' | 'placeText' | 'note'>;
const SCOPED_KEYS = ['day', 'start', 'end', 'endDay', 'placeID', 'placeText', 'note'] as const;

/**
 * A scope's day, times, place and note (as before): the whole series starts on its first day; "this one" and "this and the
 * following" on the occurrence's; the place and the note are the occurrence's only for "this one".
 */
export function scopedFields(detail: EventDetail, scope: EventScope): Scoped {
    const e = detail.event;
    const occ = detail.occurrence;
    const s = scope !== 'all' && occ ? occ.StartLocal : e.StartLocal;
    const en = scope !== 'all' && occ ? occ.EndLocal : e.EndLocal;
    return {
        day: s.slice(0, 10), start: hhmm(s), end: hhmm(en), endDay: en.slice(0, 10) !== s.slice(0, 10) ? en.slice(0, 10) : '',
        placeID: scope === 'one' && occ ? occ.PlaceID : e.PlaceID,
        placeText: scope === 'one' && occ ? (occ.PlaceID ? '' : occ.PlaceText) : e.PlaceText,
        note: scope === 'one' && occ ? occ.Note : e.Note,
    };
}

/** The form on another scope: its day, times, place and note reset to that scope's (what a tap on a scope did before). */
export const withScope = (form: EventForm, detail: EventDetail, scope: EventScope): EventForm => ({ ...form, ...scopedFields(detail, scope) });

/**
 * Whether choosing another scope asks first (§2: "changing the scope after editing asks on the page before it resets them"):
 * the day, the times, the place or the note differ from what the CURRENT scope loaded. Untouched, it changes at once.
 */
export function scopeChangeAsks(form: EventForm, detail: EventDetail, current: EventScope, next: EventScope): boolean {
    if (next === current) return false;
    const was = scopedFields(detail, current);
    return SCOPED_KEYS.some((k) => form[k] !== was[k]);
}

/** "Samo ovaj termin" of a series: only the day, the times, the place and the note (as before). */
export const onlyOneOf = (series: boolean, scope: EventScope): boolean => series && scope === 'one';

// ── The steps ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The form's pages. The walk's: `scope` (Što mijenjate?), `groups` (Koja grupa?), `place` (Gdje?), `summary`; the summary's
 * questions: `day` (Koji dan?) with `dayTyped` (Drugi dan…), `time` (U koliko sati?) with `endDay`, `placeTyped` (Drugo
 * mjesto), `kind`, `title`, `opponent`, `meet`, `note`, `repeatDays` with `until`, `rsvpDetails`; the asking pages `scopeAsk`
 * and `leaveAsk`; `saved` (Spremljeno).
 */
export type FormStep =
    | 'scope' | 'groups' | 'day' | 'dayTyped' | 'time' | 'endDay' | 'place' | 'placeTyped' | 'summary'
    | 'kind' | 'title' | 'opponent' | 'meet' | 'note' | 'repeatDays' | 'until' | 'rsvpDetails' | 'scopeAsk' | 'leaveAsk' | 'saved';

/**
 * The walk: the pages from the first to the summary. A new event: Koja grupa? (not with the only group, preselected), Gdje?,
 * the summary; an edit: Što mijenjate? when it is a question, the summary.
 */
export function walkOf(p: { isNew: boolean; preselected: boolean; asksScope: boolean }): FormStep[] {
    if (!p.isNew) return p.asksScope ? ['scope', 'summary'] : ['summary'];
    return [...(p.preselected ? [] : ['groups' as const]), 'place', 'summary'];
}

/**
 * The pages open after `step` is answered (each replaces the one under it, Natrag goes back one): asked from the summary (or a
 * page of it), back there; on the walk, on to its next page. `dayTyped` answers `day`, `placeTyped` answers `place`.
 */
export function afterAnswer(stack: readonly FormStep[], step: FormStep, walk: readonly FormStep[]): FormStep[] {
    const i = stack.lastIndexOf(step);
    if (i < 0) return [...stack];
    const below = stack.slice(0, i);
    if (below.includes('summary')) return below;
    const w = walk.indexOf(step);
    const next = w >= 0 && w + 1 < walk.length ? walk[w + 1] : 'summary';
    return [...stack.slice(0, i + 1), next];
}

/** One page back; at the first page the form is left (`leave`: asked when there are answers, `formDirty`). */
export const backFrom = (stack: readonly FormStep[]): FormStep[] | 'leave' => (stack.length > 1 ? stack.slice(0, -1) : 'leave');

/** Whether leaving asks (§2: "Leaving with answers asks on the page"): an answer differs from what the form opened with. */
export function formDirty(form: EventForm, first: EventForm): boolean {
    return (Object.keys(first) as (keyof EventForm)[]).some((k) => JSON.stringify(form[k]) !== JSON.stringify(first[k]));
}

// ── The summary ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SummaryRow =
    | 'scope' | 'groups' | 'day' | 'time' | 'place' | 'kind' | 'title' | 'opponent' | 'meet' | 'note' | 'repeat' | 'repeatDays' | 'rsvp' | 'rsvpDetails';

export interface SummaryContext {
    /** A loaded series (the scope's rules) and the scope chosen. */
    series: boolean;
    scope: EventScope;
    /** Što mijenjate? is shown (a series' edit not saved yet), and whether it is a question (more than one scope). */
    scopeShown: boolean;
}

/**
 * The summary's rows in §2's order -- the answers (Što mijenjate?, Grupe, Dan, Vrijeme, Mjesto), then Vrsta, Naziv, Protivnik
 * (a match), Okupljanje, Napomena, Ponavlja se (+ its days and Do), Pitaj tko dolazi (+ its deadline and reason) -- each with
 * `off` where "Samo ovaj termin" keeps it as it is (as before: the kind, the title, the groups, the opponent, the meeting
 * time); "Samo ovaj" also hides the series' and the RSVP's rows (as before).
 */
export function summaryRows(form: EventForm, c: SummaryContext): { id: SummaryRow; off: boolean }[] {
    const onlyOne = onlyOneOf(c.series, c.scope);
    const rows: { id: SummaryRow; off: boolean }[] = [];
    const add = (id: SummaryRow, off = false) => rows.push({ id, off });
    if (c.scopeShown) add('scope');
    add('groups', onlyOne);
    add('day'); add('time'); add('place');
    add('kind', onlyOne); add('title', onlyOne);
    if (form.kind === 'match') add('opponent', onlyOne);
    add('meet', onlyOne); add('note');
    if (!onlyOne) {
        add('repeat');
        if (form.repeat) add('repeatDays');
        add('rsvp');
        if (form.rsvp) add('rsvpDetails');
    }
    return rows;
}

/** The day's row title (as before): "Prvi dan" for a loaded series on "Svi termini", else "Dan". */
export const dayTitleKey = (series: boolean, scope: EventScope): string =>
    (series && scope === 'all' ? 'app:events.form.firstDay' : 'app:events.form.day');

/** The times as a row says them: "17:00–18:30", or with another end day "17:00–18.12. 10:00" (the library's timeRange). */
export const timeValue = (f: EventForm): string => timeRange(`${f.day} ${f.start}`, `${f.endDay || f.day} ${f.end}`);

/** "Ponavlja se svaki tjedan" switched on (as before): today's weekday when none is chosen, and Do the day + 90 when empty. */
export function repeatSwitched(f: EventForm, on: boolean, today: string): EventForm {
    if (!on) return { ...f, repeat: false };
    const day = parseDate(f.day) ? f.day : today;
    return { ...f, repeat: true, days: f.days.length === 0 ? [weekdayOf(day)] : f.days, until: f.until || addDays(day, 90) };
}

/** A weekday's switch: in or out, in the week's order. */
export const toggleDay = (days: readonly number[], d: number): number[] =>
    (days.includes(d) ? days.filter((x) => x !== d) : [...days, d]).sort((a, b) => a - b);

/** A weekday's name in `locale`'s words, Monday = 0 ("ponedjeljak", "Monday"). */
export const weekdayLong = (d: number, locale: string): string =>
    new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + d)));

// ── The checks and the body ────────────────────────────────────────────────────────────────────────────────────────────

const TIME = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;
/** A time as before: 17:00, 17.00, 7:05. */
export const normTime = (s: string): string | null => {
    const m = TIME.exec(s.trim());
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};
const fullDay = (s: string): string | null => {
    const p = parseDate(s);
    return p && p.y !== null ? s.trim() : null;
};

/** A refusal's words, a key written whole. */
export interface FormProblem { error: string }
const problem = (key: string): FormProblem => ({ error: key });
export const isProblem = (x: EventInput | FormProblem): x is FormProblem => 'error' in x;

/**
 * WHAT IS SENT: today's form's body for the same answers, its checks in the same order with the same words (a bad day, a bad
 * time, the end before the start, no group, no weekdays, no or an early Do).
 */
export function eventBody(f: EventForm): EventInput | FormProblem {
    const d = fullDay(f.day);
    const s = normTime(f.start);
    const e = normTime(f.end);
    if (!d) return problem('app:events.form.badDay');
    if (!s || !e) return problem('app:events.form.badTime');
    const ed = f.endDay.trim() ? fullDay(f.endDay) : d;
    if (!ed) return problem('app:events.form.badDay');
    if (`${ed} ${e}` <= `${d} ${s}`) return problem('app:events.form.endBeforeStart');
    if (f.groups.length === 0) return problem('app:events.form.noGroup');
    let repeatDays = 0;
    let repeatUntil: string | null = null;
    if (f.repeat) {
        const u = fullDay(f.until);
        if (f.days.length === 0) return problem('app:events.form.noDays');
        if (!u || u < d) return problem('app:events.form.badUntil');
        repeatDays = daysToMask(f.days);
        repeatUntil = u;
    }
    return {
        Kind: f.kind, Title: f.title.trim(), GroupIDs: f.groups, PlaceID: f.placeID, PlaceText: f.placeID ? '' : f.placeText.trim(),
        StartLocal: `${d} ${s}`, EndLocal: `${ed} ${e}`, MeetMinutes: f.meet || null, RepeatDays: repeatDays, RepeatUntil: repeatUntil,
        RsvpOn: f.rsvp ? 1 : 0, RsvpDeadlineHours: f.deadline, RsvpReasonNeeded: f.reasonNeeded ? 1 : 0, Note: f.note.trim(),
        Opponent: f.kind === 'match' ? f.opponent.trim() : '',
    };
}

/** The problem a page's Gotovo / Dalje waits on (§2: "the validation per step"), its words above the button; null = fine. */
export function stepProblem(step: FormStep, f: EventForm): string | null {
    if (step === 'groups') return f.groups.length === 0 ? 'app:events.form.noGroup' : null;
    if (step === 'time') {
        const b = eventBody({ ...f, groups: f.groups.length ? f.groups : [0], repeat: false });
        return isProblem(b) ? b.error : null;
    }
    if (step === 'repeatDays') {
        const b = eventBody({ ...f, groups: f.groups.length ? f.groups : [0], repeat: true });
        return isProblem(b) && (b.error.endsWith('noDays') || b.error.endsWith('badUntil')) ? b.error : null;
    }
    if (step === 'summary') {
        const b = eventBody(f);
        return isProblem(b) ? b.error : null;
    }
    return null;
}

/** Drugi dan…: a date typed as it is read back (D.M.YYYY, the day first in both languages: §7.1 found 3). */
export function typedDayOf(iso: string): string {
    const p = parseDate(iso);
    return p && p.y !== null ? `${p.d}.${p.m}.${p.y}` : '';
}
/** A typed day (as before: "16.12.2026", "16. 12. 2026.", "16/12/2026", "2026-12-16") → `YYYY-MM-DD`, or null. */
export const parseTypedDay = (text: string): string | null => parseBirthDate(text);

// ── Saving ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** What a save writes to: a new event (no id), or an event's scope ('one' / 'following' with the occurrence's day). */
export interface SaveTarget {
    eventID: number | null;
    scope: EventScope;
    date: string | null;
}

/** The call (as before): POST a new event; PUT the event with its scope, the day for "one" and "following" only. */
export function saveCall(t: SaveTarget): { kind: 'create' } | { kind: 'update'; eventID: number; scope: EventScope; date: string | null } {
    if (t.eventID === null) return { kind: 'create' };
    return { kind: 'update', eventID: t.eventID, scope: t.scope, date: t.scope === 'all' ? null : t.date };
}

/** After a save (as before): Spremljeno when the group was told or a clash was found, else straight back. */
export const afterSave = (a: Pick<EventWriteAnswer, 'clashes' | 'Told' | 'bookingClashes'>): 'saved' | 'close' =>
    ((a.clashes ?? []).length > 0 || (a.bookingClashes ?? []).length > 0 || (a.Told ?? 0) > 0 ? 'saved' : 'close');

/**
 * What "Promijeni vrijeme ili mjesto" saves to after a save: the event saved (a new one's id, the new series of "this and the
 * following"), "Samo ovaj termin" the same occurrence; never a second new event.
 */
export const targetAfterSave = (t: SaveTarget, a: Pick<EventWriteAnswer, 'EventID'>): SaveTarget => ({
    eventID: a.EventID || t.eventID,
    scope: t.scope === 'one' ? 'one' : 'all',
    date: t.scope === 'one' ? t.date : null,
});

/** The clash card's lines (as before): the first 8 and how many more. */
export const clashLines = (clashes: readonly EventClash[]): { shown: EventClash[]; more: number } =>
    ({ shown: clashes.slice(0, 8), more: Math.max(0, clashes.length - 8) });

/** Što je ovo? on the summary: the foot, and the RSVP's reminder hint where the RSVP's rows are (as before). */
export const summaryWhatIs = (onlyOne: boolean, rsvp: boolean): string[] =>
    ['app:events.form.foot', ...(!onlyOne && rsvp ? ['app:events.form.rsvpHint'] : [])];
