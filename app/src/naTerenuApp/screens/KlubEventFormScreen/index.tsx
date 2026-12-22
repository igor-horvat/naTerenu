import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
    EVENT_KINDS, isoDay, useEventsService, type ClubEventsAnswer, type EventBookingClash, type EventClash, type EventDetail, type EventScope,
} from '@library/services/eventsService';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { BookingClashes } from '../../components/BookingClashes';
import { DateStep } from '../../components/DateStep';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { TimeStep } from '../../components/TimeStep';
import { WhatIsRow } from '../../components/WhatIsRow';
import type { HelpArticleID } from '../../assets/helpContent';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { dateLocale } from '../../utils/dateLocale';
import { addDays, dateInWords, dayMonthInWords, dayWordKey } from '../../utils/dateStep';
import {
    DEADLINE_HOURS, MEET_MINUTES, NOTE_MAX, TITLE_MAX, afterAnswer, afterSave, asksScope, backFrom, clashLines, dayTitleKey, eventBody, formDirty,
    formFromEvent, groupRowOff, initialScope, isProblem, newEventForm, offeredGroups, onlyGroup, onlyOneOf, parseTypedDay, repeatSwitched, saveCall,
    scopeChangeAsks, scopeChoices, stepProblem, summaryRows, summaryWhatIs, targetAfterSave, timeValue, toggleDay, toggleGroup, typedDayOf, walkOf,
    weekdayLong, withScope, type EventForm, type FormStep, type SaveTarget,
} from '../../utils/eventFormSteps';
import { EVENT_KIND_ICON, EVENT_KIND_KEY, EVENT_SCOPE_KEY, WEEKDAY_SHORT_KEY } from '../../utils/events';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface KlubEventFormScreenProps {
    eventID?: number;
    date?: string;
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * A NEW EVENT, OR A CHANGE (/klub/dogadaji/novi, /klub/dogadaji/<event>[/<day>]/uredi; PLAN §4.7 steps 1-4; task 16, rebuilt for
 * one hand in task 53: docs/LAYOUT-ONE-HAND.md §2 "The event form and Moj profil trenera", Appendix A.13). ONE QUESTION PER
 * SCREEN, the pages nested as inner levels (‹ Natrag, the edge swipe, Android back, Esc and VoiceOver's Z go back one), their
 * rules in utils/eventFormSteps.ts:
 *   * a new event asks Koja grupa? (not with the only group I may write: preselected) and Gdje?, then the SUMMARY: the day
 *     and the times (tomorrow 17:00-18:30, as before) are its rows, each opening Koji dan? (DateStep, "Drugi dan…" typed) or
 *     U koliko sati? (two TimeSteps by 15 minutes, "Završava drugi dan" a DateStep); then Vrsta, Naziv, Protivnik (a match),
 *     Okupljanje, Napomena, Ponavlja se and Pitaj tko dolazi (switch rows) with their pages; Spremi termin at the bottom, the
 *     check's sentence right above it;
 *   * an edit of a series opened with a day asks Što mijenjate? first ("Samo ovaj termin": only the day, the times, the place and
 *     the note, as before); another scope after an edit of those asks before it resets them; after "Termin se ne može učitati."
 *     there is no Spremi (it saved the defaults over the event until task 53);
 *   * leaving with answers asks on the page (Odbaciti termin? · Odustani · Odbaci); the first page is itself a level over an
 *     empty one, so the swipe there shows the screen under it and lands on the question when something would be lost;
 *   * SAVING NEVER STOPS AT A CLASH: Spremljeno says how many were told and shows the clashes, Gotovo at the bottom and
 *     "Promijeni vrijeme ili mjesto" back to the summary, which then saves the same event again.
 * THE API DECIDES who writes and which groups (`my.CanWriteAny`, the groups' `CanWrite`, an edit's `my.CanWrite`); the body sent
 * is the one the old form sent for the same answers (utils/__tests__/eventFormSteps.test.ts).
 */
export default function KlubEventFormScreen({ eventID, date, onClose, onOpenWhatIs, onOpenHelp }: KlubEventFormScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useEventsService();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const today = isoDay(new Date());
    const locale = dateLocale();

    const [opts, setOpts] = useState<ClubEventsAnswer | null>(null);
    const [detail, setDetail] = useState<EventDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [form, setForm] = useState<EventForm>(() => newEventForm(today, []));
    // What the form opened with (or last saved): leaving asks only when an answer differs.
    const [first, setFirst] = useState<EventForm | null>(null);
    const [scope, setScope] = useState<EventScope>('all');
    const [target, setTarget] = useState<SaveTarget>({ eventID: eventID ?? null, scope: 'all', date: date ?? null });
    // A save went through: the summary then edits what was saved (no Što mijenjate? any more).
    const [savedOnce, setSavedOnce] = useState(false);
    const [walk, setWalk] = useState<FormStep[]>(['summary']);
    const [stack, setStack] = useState<FormStep[]>([]);
    const [leaving, setLeaving] = useState(false);
    const [pendingScope, setPendingScope] = useState<EventScope | null>(null);
    const [typedDay, setTypedDay] = useState('');
    const [endDraft, setEndDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saved, setSaved] = useState<{ clashes: EventClash[]; told: number; bookingClashes: EventBookingClash[] } | null>(null);

    const load = useCallback(async () => {
        setLoading(true); setLoadError(null);
        if (!clubID) { setLoading(false); return; }
        const o = await svc.clubList(clubID, today, today);
        if (!o.success || !o.data) { setLoadError(o.error ?? t('events.loadFailed')); setLoading(false); return; }
        setOpts(o.data);
        if (eventID) {
            const d = await svc.get(eventID, date ?? null);
            if (!d.success || !d.data) { setLoadError(d.error ?? t('events.loadFailed')); setLoading(false); return; }
            const series = d.data.event.RepeatDays > 0;
            const f = formFromEvent(d.data);
            const sc = initialScope(series, !!date);
            setDetail(d.data); setForm(f); setFirst(f); setScope(sc);
            setTarget({ eventID, scope: sc, date: date ?? null });
            const w = walkOf({ isNew: false, preselected: false, asksScope: asksScope(series, !!date) });
            setWalk(w); setStack([w[0]]);
        } else {
            const f = newEventForm(today, o.data.groups);
            setForm(f); setFirst(f);
            const w = walkOf({ isNew: true, preselected: onlyGroup(o.data.groups) !== null, asksScope: false });
            setWalk(w); setStack([w[0]]);
        }
        setLoading(false);
        // svc is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, eventID, date]);
    useEffect(() => { void load(); }, [load]);

    const series = savedOnce ? (target.scope === 'one' || form.repeat) : !!detail && detail.event.RepeatDays > 0;
    const onlyOne = onlyOneOf(series, scope);
    const isNew = target.eventID === null;
    const formTitle = isNew ? t('events.form.newTitle') : t('events.form.editTitle');
    const set = (patch: Partial<EventForm>) => setForm((f) => ({ ...f, ...patch }));
    const push = (s: FormStep) => setStack((x) => [...x, s]);
    const answered = (s: FormStep) => setStack((x) => afterAnswer(x, s, walk));
    const pop = () => setStack((x) => x.slice(0, -1));

    // Leaving: asks when an answer would be lost; else the screen closes (the pushed screen's own Back).
    const leave = () => {
        if (busy) return;
        if (first && formDirty(form, first) && !saved) setLeaving(true);
        else onClose();
    };
    const back = () => {
        const b = backFrom(stack);
        if (b === 'leave') leave();
        else setStack(b);
    };

    // ── the scope (a series' edit) ─────────────────────────────────────────────────────────────────────────────────────
    const pickScope = (s: EventScope) => {
        if (!detail) return;
        if (scopeChangeAsks(form, detail, scope, s)) { setPendingScope(s); push('scopeAsk'); return; }
        if (s !== scope) { setScope(s); setForm(withScope(form, detail, s)); setTarget((x) => ({ ...x, scope: s })); }
        answered('scope');
    };
    const applyScope = () => {
        if (!detail || !pendingScope) return;
        setScope(pendingScope); setForm(withScope(form, detail, pendingScope)); setTarget((x) => ({ ...x, scope: pendingScope }));
        setPendingScope(null);
        answered('scope');
    };

    // ── saving ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const save = async () => {
        const body = eventBody(form);
        if (isProblem(body) || busy) return;
        setBusy(true); setSaveError(null);
        const call = saveCall(target);
        const r = call.kind === 'create' ? await svc.create(clubID, body) : await svc.update(call.eventID, call.scope, call.date, body);
        setBusy(false);
        if (!r.success || !r.data) { setSaveError(r.error ?? t('events.saveFailed')); return; }
        if (afterSave(r.data) === 'close') { onClose(); return; }
        setTarget(targetAfterSave(target, r.data));
        setScope(target.scope === 'one' ? 'one' : 'all');
        setSavedOnce(true);
        setFirst(form);
        setSaved({ clashes: r.data.clashes ?? [], told: r.data.Told ?? 0, bookingClashes: r.data.bookingClashes ?? [] });
        setStack(['saved']);
    };
    // Spremljeno › Promijeni vrijeme ili mjesto: the summary again, saving the same event (never a second new one).
    const changeAgain = () => { setSaved(null); setSaveError(null); setStack(['summary']); };

    // ── the words ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const groupsAll = opts?.groups ?? [];
    const groupName = (id: number) => groupsAll.find((g) => g.GroupID === id)?.Name ?? detail?.groups.find((g) => g.GroupID === id)?.Name ?? '';
    const groupNames = form.groups.map(groupName).filter(Boolean).join(', ');
    const placeName = form.placeID !== null
        ? (opts?.places.find((p) => p.PlaceID === form.placeID)?.Name ?? (form.placeID === detail?.event.PlaceID ? detail?.event.Place : '') ?? '')
        : form.placeText.trim();
    const dayWord = (iso: string) => { const k = dayWordKey(iso, today); return k ? t(k) : (dayMonthInWords(iso, locale) ?? iso); };
    const kindWord = `${EVENT_KIND_ICON[form.kind]} ${t(EVENT_KIND_KEY[form.kind])}`;
    // The answer: the title, or (empty) the kind and the groups as the API names it, a match with " – the opponent".
    const preview = form.title.trim()
        || `${[kindWord, groupNames].filter(Boolean).join(' ')}${form.kind === 'match' && form.opponent.trim() ? ` – ${form.opponent.trim()}` : ''}`;
    const when = [dayWord(form.day), timeValue(form), placeName].filter(Boolean).join(' · ');
    const meetWord = (m: number) => (m === 0 ? t('events.form.meetNone') : t('events.form.meetMin', { n: m }));
    const deadlineWord = (h: number) => (h === 0 ? t('events.form.deadlineStart') : t('events.form.deadlineHours', { n: h }));
    const daysWord = form.days.length ? form.days.map((d) => t(WEEKDAY_SHORT_KEY[d])).join(', ') : t('events.form.daysNone');

    const header = (root: boolean, title = formTitle) => (
        <>
            <ScreenHeader title={title} back={{ label: t('common.back'), onPress: root ? leave : back }} />
            {root ? <KlubBar /> : null}
        </>
    );
    const askHeading = (q: string, about?: string | null) => (
        <>
            <Text style={styles.question} accessibilityRole="header">{q}</Text>
            {about ? <Text style={styles.about}>{about}</Text> : null}
        </>
    );
    const typed = (value: string, onChange: (v: string) => void, testID: string, o: { placeholder?: string; max?: number; multiline?: boolean; label: string }) => (
        <TextInput
            style={[styles.input, { minHeight: o.multiline ? sizes.heights.bottomButton * 2 : sizes.heights.bottomButton }, o.multiline && styles.note]}
            value={value}
            onChangeText={onChange}
            placeholder={o.placeholder}
            placeholderTextColor={colors.textSecondary}
            maxLength={o.max}
            multiline={o.multiline}
            accessibilityLabel={o.label}
            autoFocus
            testID={testID}
        />
    );
    const done = (s: FormStep, testID: string, problem?: string | null, label = t('events.form.done')) => (
        <BottomButton label={label} disabled={!!problem} reason={problem ? t(problem) : null} onPress={() => answered(s)} testID={testID} />
    );

    // ── the pages ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const renderStep = (s: FormStep, root: boolean): React.ReactNode => {
        switch (s) {
            case 'scope':
                return (
                    <Page header={header(root)} testID="klub-event-form-scope">
                        {askHeading(t('events.form.scopeAsk'), detail ? [detail.event.Title, date ? dayWord(date) : ''].filter(Boolean).join(' · ') : null)}
                        {scopeChoices(series, !!date).map((x) => (
                            <Choice key={x} label={t(EVENT_SCOPE_KEY[x])} line={x === 'one' ? t('events.form.scopeOneHint') : null} chosen={scope === x}
                                onPress={() => pickScope(x)} testID={`klub-event-form-scope-${x}`} />
                        ))}
                    </Page>
                );
            case 'scopeAsk':
                return (
                    <Ask
                        header={{ title: formTitle, back: { label: t('common.back'), onPress: back } }}
                        question={t('events.form.scopeResetTitle', { scope: pendingScope ? t(EVENT_SCOPE_KEY[pendingScope]) : '' })}
                        body={t('events.form.scopeResetBody', { scope: pendingScope ? t(EVENT_SCOPE_KEY[pendingScope]) : '' })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'klub-event-form-scope-ask-no' },
                            { label: t('events.form.scopeResetOk'), look: 'primary', onPress: applyScope, testID: 'klub-event-form-scope-ask-ok' },
                        ]}
                        testID="klub-event-form-scope-ask"
                    />
                );
            case 'groups': {
                const problem = stepProblem('groups', form);
                return (
                    <Page header={header(root)} bottom={done('groups', 'klub-event-form-groups-next', problem, t('blocks.next'))}
                        testID="klub-event-form-groups">
                        {askHeading(t('events.form.askGroups'))}
                        {offeredGroups(groupsAll, form.groups).map((g) => (
                            <Row key={g.GroupID} title={g.Name} chosen={form.groups.includes(g.GroupID)} disabled={groupRowOff(g, onlyOne)}
                                onPress={() => set({ groups: toggleGroup(form.groups, g.GroupID) })} testID={`klub-event-form-group-${String(g.GroupID)}`} />
                        ))}
                    </Page>
                );
            }
            case 'place':
                return (
                    <Page header={header(root)} testID="klub-event-form-places">
                        {askHeading(t('events.form.askPlace'), [preview, dayWord(form.day), timeValue(form)].filter(Boolean).join(' · '))}
                        {(opts?.places ?? []).map((p) => (
                            <Choice key={p.PlaceID} label={p.Name} chosen={form.placeID === p.PlaceID}
                                onPress={() => { set({ placeID: p.PlaceID }); answered('place'); }} testID={`klub-event-form-place-${String(p.PlaceID)}`} />
                        ))}
                        <Choice label={t('events.form.placeOther')} line={form.placeID === null && form.placeText.trim() ? form.placeText.trim() : null}
                            chosen={form.placeID === null && !!form.placeText.trim()} onPress={() => push('placeTyped')} testID="klub-event-form-place-0" />
                    </Page>
                );
            case 'placeTyped':
                return (
                    <Page header={header(root)} bottom={(
                        <BottomButton label={t('events.form.done')} onPress={() => { set({ placeID: null }); answered('place'); }} testID="klub-event-form-place-ok" />
                    )}>
                        {askHeading(t('events.form.placeOther'))}
                        {typed(form.placeText, (v) => set({ placeText: v }), 'klub-event-form-place-text',
                            { placeholder: t('events.form.placeTyped'), max: TITLE_MAX, label: t('events.form.placeOther') })}
                    </Page>
                );
            case 'day':
                return (
                    <Page header={header(root)} bottom={done('day', 'klub-event-form-day-next')} testID="klub-event-form-day-page">
                        {askHeading(t('events.form.askDay'))}
                        <DateStep byDay value={form.day} onChange={(v) => { if (v) set({ day: v }); }} today={today} testID="klub-event-form-day-step" />
                        <Row title={t('events.form.dayOther')} line={t('events.form.dayPlaceholder')}
                            onPress={() => { setTypedDay(typedDayOf(form.day)); push('dayTyped'); }} testID="klub-event-form-day-other" />
                    </Page>
                );
            case 'dayTyped': {
                const parsed = parseTypedDay(typedDay);
                return (
                    <Page header={header(root)} bottom={(
                        <BottomButton label={t('events.form.done')} disabled={!parsed} reason={!parsed ? t('events.form.badDay') : null}
                            onPress={() => { if (parsed) { set({ day: parsed }); answered('day'); } }} testID="klub-event-form-day-ok" />
                    )}>
                        {askHeading(t('events.form.askDayTyped'), parsed ? (dateInWords(parsed, locale) ?? null) : null)}
                        {typed(typedDay, setTypedDay, 'klub-event-form-day', { placeholder: t('events.form.dayPlaceholder'), max: 12, label: t('events.form.day') })}
                    </Page>
                );
            }
            case 'time':
                return (
                    <Page header={header(root)} bottom={done('time', 'klub-event-form-time-next', stepProblem('time', form))} testID="klub-event-form-time">
                        {askHeading(t('events.form.askTime'), dayWord(form.day))}
                        <TimeStep minuteStep={15} value={form.start} onChange={(v) => set({ start: v })} label={t('events.form.start')} testID="klub-event-form-start" />
                        <TimeStep minuteStep={15} value={form.end} onChange={(v) => set({ end: v })} label={t('events.form.end')} testID="klub-event-form-end" />
                        <Row title={t('events.form.endDay')} value={form.endDay ? dayWord(form.endDay) : t('events.form.endDayNone')} valueWrap
                            onPress={() => { setEndDraft(form.endDay || addDays(form.day, 1)); push('endDay'); }} testID="klub-event-form-end-day" />
                    </Page>
                );
            case 'endDay':
                return (
                    <Page header={header(root)} bottom={(
                        <BottomButton label={t('events.form.done')} onPress={() => { set({ endDay: endDraft }); pop(); }} testID="klub-event-form-end-day-ok" />
                    )}>
                        {askHeading(t('events.form.askEndDay'))}
                        <DateStep byDay value={endDraft} onChange={(v) => { if (v) setEndDraft(v); }} min={addDays(form.day, 1)} today={today}
                            testID="klub-event-form-end-day-step" />
                        <Choice label={t('events.form.endSameDay')} chosen={!form.endDay} onPress={() => { set({ endDay: '' }); pop(); }} testID="klub-event-form-end-same" />
                    </Page>
                );
            case 'kind':
                return (
                    <Page header={header(root)}>
                        {askHeading(t('events.form.askKind'))}
                        {EVENT_KINDS.map((k) => (
                            <Choice key={k} label={`${EVENT_KIND_ICON[k]} ${t(EVENT_KIND_KEY[k])}`} chosen={form.kind === k}
                                onPress={() => { set({ kind: k }); answered('kind'); }} testID={`klub-event-form-kind-${k}`} />
                        ))}
                    </Page>
                );
            case 'title':
                return (
                    <Page header={header(root)} bottom={done('title', 'klub-event-form-title-ok')}>
                        {askHeading(t('events.form.title'))}
                        {typed(form.title, (v) => set({ title: v }), 'klub-event-form-title', { placeholder: t('events.form.titlePlaceholder'), max: TITLE_MAX, label: t('events.form.title') })}
                    </Page>
                );
            case 'opponent':
                return (
                    <Page header={header(root)} bottom={done('opponent', 'klub-event-form-opponent-ok')}>
                        {askHeading(t('events.form.opponent'))}
                        {typed(form.opponent, (v) => set({ opponent: v }), 'klub-event-form-opponent', { max: TITLE_MAX, label: t('events.form.opponent') })}
                    </Page>
                );
            case 'meet':
                return (
                    <Page header={header(root)}>
                        {askHeading(t('events.form.meet'))}
                        {MEET_MINUTES.map((m) => (
                            <Choice key={m} label={meetWord(m)} chosen={form.meet === m} onPress={() => { set({ meet: m }); answered('meet'); }}
                                testID={`klub-event-form-meet-${String(m)}`} />
                        ))}
                    </Page>
                );
            case 'note':
                return (
                    <Page header={header(root)} bottom={done('note', 'klub-event-form-note-ok')}>
                        {askHeading(t('events.form.note'))}
                        {typed(form.note, (v) => set({ note: v }), 'klub-event-form-note', { max: NOTE_MAX, multiline: true, label: t('events.form.note') })}
                    </Page>
                );
            case 'repeatDays':
                return (
                    <Page header={header(root)} bottom={done('repeatDays', 'klub-event-form-repeat-ok', stepProblem('repeatDays', form))}>
                        {askHeading(t('events.form.askDays'))}
                        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                            <Row key={d} title={weekdayLong(d, locale)} toggle={{ on: form.days.includes(d), onChange: () => set({ days: toggleDay(form.days, d) }) }}
                                testID={`klub-event-form-wd-${String(d)}`} />
                        ))}
                        <Row title={t('events.form.until')} value={form.until ? (dayMonthInWords(form.until, locale) ?? form.until) : '—'} valueWrap
                            onPress={() => { if (!form.until) set({ until: addDays(form.day, 90) }); push('until'); }} testID="klub-event-form-until" />
                    </Page>
                );
            case 'until':
                return (
                    <Page header={header(root)} bottom={<BottomButton label={t('events.form.done')} onPress={pop} testID="klub-event-form-until-ok" />}>
                        {askHeading(t('events.form.until'), dateInWords(form.until, locale))}
                        <DateStep byDay value={form.until || form.day} onChange={(v) => { if (v) set({ until: v }); }} min={form.day} today={today}
                            testID="klub-event-form-until-step" />
                    </Page>
                );
            case 'rsvpDetails':
                return (
                    <Page header={header(root)} bottom={done('rsvpDetails', 'klub-event-form-rsvp-ok')}>
                        {askHeading(t('events.form.deadline'))}
                        {DEADLINE_HOURS.map((h) => (
                            <Choice key={h} label={deadlineWord(h)} chosen={form.deadline === h} onPress={() => set({ deadline: h })}
                                testID={`klub-event-form-deadline-${String(h)}`} />
                        ))}
                        <Row title={t('events.form.reasonNeeded')} toggle={{ on: form.reasonNeeded, onChange: (on) => set({ reasonNeeded: on }) }}
                            testID="klub-event-form-reason-needed" />
                    </Page>
                );
            case 'summary':
                return renderSummary(root);
            case 'saved':
                return renderSaved();
            case 'leaveAsk':
                return null;
        }
    };

    const renderSummary = (root: boolean) => {
        const rows = summaryRows(form, { series, scope, scopeShown: series && !savedOnce && !!detail });
        const problem = stepProblem('summary', form);
        const row = (id: string, off: boolean) => {
            switch (id) {
                case 'scope':
                    return asksScope(series, !!date)
                        ? <Row key={id} title={t('events.form.scopeAsk')} value={t(EVENT_SCOPE_KEY[scope])} valueWrap line={onlyOne ? t('events.form.scopeOneHint') : null} wrap
                            onPress={() => setStack(['scope'])} testID="klub-event-form-scope-row" />
                        : <Facts key={id} items={[[t('events.form.scopeAsk'), t(EVENT_SCOPE_KEY[scope])]]} testID="klub-event-form-scope-row" />;
                case 'groups':
                    return <Row key={id} title={t('events.form.groups')} value={groupNames || '—'} valueWrap disabled={off} onPress={() => push('groups')} testID="klub-event-form-groups-row" />;
                case 'day':
                    return <Row key={id} title={t(dayTitleKey(series, scope))} value={dayWord(form.day)} line={dateInWords(form.day, locale)} onPress={() => push('day')} testID="klub-event-form-day-row" />;
                case 'time':
                    return <Row key={id} title={t('events.form.rowTime')} value={timeValue(form)} valueWrap onPress={() => push('time')} testID="klub-event-form-time-row" />;
                case 'place':
                    return <Row key={id} title={t('events.form.place')} value={placeName || '—'} valueWrap line={form.placeID === null && placeName ? t('events.form.placeOther') : null}
                        onPress={() => push('place')} testID="klub-event-form-place-row" />;
                case 'kind':
                    return <Row key={id} title={t('events.form.kind')} value={kindWord} disabled={off} onPress={() => push('kind')} testID="klub-event-form-kind-row" />;
                case 'title':
                    return <Row key={id} title={t('events.form.title')} value={form.title.trim() || '—'} valueWrap line={form.title.trim() ? null : t('events.form.titlePlaceholder')}
                        disabled={off} onPress={() => push('title')} testID="klub-event-form-title-row" />;
                case 'opponent':
                    return <Row key={id} title={t('events.form.opponent')} value={form.opponent.trim() || '—'} valueWrap disabled={off} onPress={() => push('opponent')} testID="klub-event-form-opponent-row" />;
                case 'meet':
                    return <Row key={id} title={t('events.form.meet')} value={meetWord(form.meet)} disabled={off} onPress={() => push('meet')} testID="klub-event-form-meet-row" />;
                case 'note':
                    return <Row key={id} title={t('events.form.note')} value={form.note.trim() ? null : '—'} line={form.note.trim() || null} onPress={() => push('note')} testID="klub-event-form-note-row" />;
                case 'repeat':
                    return <Row key={id} title={t('events.form.repeat')} toggle={{ on: form.repeat, onChange: (on) => setForm((f) => repeatSwitched(f, on, today)) }} testID="klub-event-form-repeat" />;
                case 'repeatDays':
                    return <Row key={id} title={t('events.form.repeatDays')} value={daysWord} valueWrap
                        valueLine={form.until ? t('events.form.untilValue', { day: dayMonthInWords(form.until, locale) ?? form.until }) : null}
                        onPress={() => push('repeatDays')} testID="klub-event-form-repeat-days" />;
                case 'rsvp':
                    return <Row key={id} title={t('events.form.rsvp')} toggle={{ on: form.rsvp, onChange: (on) => set({ rsvp: on }) }} testID="klub-event-form-rsvp" />;
                case 'rsvpDetails':
                    return <Row key={id} title={t('events.form.rsvpDetails')} value={deadlineWord(form.deadline)} valueWrap
                        valueLine={form.reasonNeeded ? t('events.form.reasonYes') : t('events.form.reasonNo')} onPress={() => push('rsvpDetails')} testID="klub-event-form-rsvp-details" />;
                default:
                    return null;
            }
        };
        return (
            <Page
                header={header(root)}
                bottom={(
                    <>
                        {saveError ? <Text style={styles.error} accessibilityLiveRegion="polite" testID="klub-event-form-error">{saveError}</Text> : null}
                        <BottomButton label={isNew ? t('events.form.saveNew') : t('events.form.saveChange')} busy={busy} disabled={!!problem}
                            reason={problem ? t(problem) : null} onPress={() => void save()} testID="klub-event-form-save" />
                    </>
                )}
                testID="klub-event-form-summary"
            >
                <PageAnswer value={preview} line={when} testID="klub-event-form-answer" />
                {rows.map((r) => row(r.id, r.off))}
                <WhatIsRow name={isNew ? 'events.form.newTitle' : 'events.form.editTitle'} texts={summaryWhatIs(onlyOne, form.rsvp)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-event-form-what-is" />
            </Page>
        );
    };

    const renderSaved = () => {
        if (!saved) return null;
        const c = clashLines(saved.clashes);
        return (
            <Page header={header(true, t('events.form.savedTitle'))}
                bottom={<BottomButton label={t('events.form.done')} onPress={onClose} testID="klub-event-form-done" />}
                testID="klub-event-form-saved">
                <PageAnswer tone={{ kind: 'good', word: t('events.form.savedTitle') }} line={saved.told > 0 ? t('events.form.toldLine', { n: saved.told }) : null} />
                {c.shown.length > 0 ? (
                    <View style={styles.warn} testID="klub-event-clashes">
                        <Text style={styles.warnTitle}>⚠️ {t('events.form.clashTitle')}</Text>
                        {c.shown.map((x) => (
                            <Text key={`${x.OccurDate}-${String(x.OtherEventID)}-${x.OtherOccurDate}`} style={styles.line}>
                                {dayMonthInWords(x.OccurDate, locale) ?? x.OccurDate} {x.StartLocal.slice(11, 16)}: {x.OtherTitle} ({x.OtherGroups}) {x.OtherStart.slice(11, 16)}–{x.OtherEnd.slice(11, 16)}, {x.Place}
                            </Text>
                        ))}
                        {c.more > 0 ? <Text style={styles.hint}>{t('events.form.clashMore', { n: c.more })}</Text> : null}
                        <Text style={styles.hint}>{t('events.form.clashHint')}</Text>
                    </View>
                ) : null}
                {/* Task 70: the court bookings the event now takes; the board may cancel them with a reason (the bookers are told). */}
                <BookingClashes clubID={clubID} clashes={saved.bookingClashes} testID="klub-event-booking-clashes" />
                {c.shown.length > 0 || saved.bookingClashes.length > 0 ? <Row title={t('events.form.changeAgain')} onPress={changeAgain} testID="klub-event-form-change" /> : null}
            </Page>
        );
    };

    // ── the levels ─────────────────────────────────────────────────────────────────────────────────────────────────────
    let formLevels: React.ReactNode;
    if (loading || loadError || stack.length === 0) {
        formLevels = (
            <View style={styles.container}>
                <Page header={header(true)}>
                    {loading ? <ActivityIndicator style={styles.loading} /> : null}
                    {/* A failed load says so and offers no Spremi (it saved the defaults over the event until task 53). */}
                    {loadError && !loading ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="klub-event-form-error" /> : null}
                </Page>
            </View>
        );
    } else {
        // Each page replaces the one under it, nested, so the swipe, Android's back, Esc and VoiceOver's Z go back one.
        const nest = (i: number): React.ReactNode => (
            <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(stack[i], i === 0)}</View>} onBack={back}>
                {i + 1 < stack.length ? nest(i + 1) : null}
            </SwipeBackWrapper>
        );
        formLevels = nest(0);
    }
    const leaveTitle = isNew ? t('events.form.leaveNewTitle') : t('events.form.leaveEditTitle');

    // The form is a level over an empty one: Back at its first page (the button, the swipe, Android's, Esc, VoiceOver's Z) is
    // `leave`, which asks first when an answer would be lost (Odbaciti termin?, a level over the form), else closes.
    return (
        <View style={styles.root} testID="klub-event-form">
            <SwipeBackWrapper parent={null} onBack={leave}>
                <SwipeBackWrapper parent={formLevels} onBack={() => setLeaving(false)}>
                    {leaving ? (
                        <Ask
                            header={{ title: formTitle, back: { label: t('common.back'), onPress: () => setLeaving(false) } }}
                            question={leaveTitle}
                            body={t('events.form.leaveBody')}
                            actions={[
                                { label: t('common.cancel'), look: 'secondary', onPress: () => setLeaving(false), testID: 'klub-event-form-leave-no' },
                                { label: t('events.form.leaveOk'), look: 'danger', onPress: onClose, testID: 'klub-event-form-leave-ok' },
                            ]}
                            testID="klub-event-form-leave-ask"
                        />
                    ) : null}
                </SwipeBackWrapper>
            </SwipeBackWrapper>
        </View>
    );
}
