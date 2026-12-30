import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
    hhmm, isoDay, maskToDays, meetTime, timeRange, useEventsService, type EventDetail, type EventReplyRow, type EventScope,
} from '@library/services/eventsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { EventCard } from '../../components/EventCard';
import { Facts } from '../../components/Facts';
import { MedicalDot } from '../../components/MedicalDot';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { RsvpButtons, RsvpReasonPage, type RsvpReasonAsk } from '../../components/RsvpButtons';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { Tile } from '../../components/Tile';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useMedicalIcons } from '../../hooks/useMedicalIcons';
import { useSchedule } from '../../hooks/useSchedule';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { useClubsStore } from '../../stores/useClubsStore';
import { matchRowShown } from '../../utils/teamMatchView';
import { useScheduleStore } from '../../stores/useScheduleStore';
import { formatBirthDate } from '../../utils/birthDate';
import {
    CANCEL_REASON_KEYS, EVENT_KIND_ICON, EVENT_KIND_KEY, EVENT_SCOPE_KEY, REPLY_LEVEL_KEY, WEEKDAY_SHORT_KEY, dayHeading, dayTitle, instantText, personColor,
} from '../../utils/events';
import {
    cancelAsksScope, cancelCall, cancelDefaultScope, cancelsWholeSeries, eventView, restoreCall, restoresWholeSeries,
} from '../../utils/eventView';
import { MEDICAL_STATUS_KEY } from '../../utils/medical';
import { CANCEL_REASON_MAX, deadlineState, reasonReady, replyGroups, replyWord, type ReplyWord } from '../../utils/rsvpView';
import { toneColors, type ToneKind } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/** Termin's own pages (inner levels: they live on Termin's data); each replaces the one under it, Natrag goes back one. */
type EventStep =
    | { kind: 'whoComes' }
    | { kind: 'cancelWhy' }
    | { kind: 'cancelAsk' }
    | { kind: 'cancelScope' }
    | { kind: 'restoreAsk' }
    | { kind: 'deleteAsk' }
    | { kind: 'reason'; ask: RsvpReasonAsk };

const CANCEL_REASON_IDS = ['rain', 'field', 'coach'] as const;
const capital = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1);
const REPLY_TONE: Record<ReplyWord, ToneKind> = { yes: 'good', no: 'bad', none: 'warn', unreachable: 'warn' };

/**
 * TERMIN (/termin/<id>/<day>; PLAN §4.7, §2.3 "an event opens the RSVP list with who answered what and who has not"; task 16;
 * task 49 rebuilt it for one hand, docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin"). One screen for both sides -- WHAT ARRIVED
 * decides what is drawn (the API's GET /events/:id; the parts' rule is utils/eventView.ts):
 *   - the answer: the title, "Srijeda, 9. prosinca · 17:00–18:30" (only the time without a day), "⚽ Trening · NK Primjer";
 *     "Otkazano: kiša" in its tone; `Facts`: the change, the place, okupljanje, Protivnik, the groups, "Ponavlja se", "Odgovorite
 *     do …" or after the deadline "Rok za odgovor je prošao" (before task 49 it said "Odgovorite do" after it too), the note;
 *   - **Dolazi li?** (`mine`: my members on the list): per member the answer in words and Dolazim · Ne dolazim (50 pt) while the
 *     API lets me answer; Ne dolazim with a reason opens **Zašto ne dolazi?** (an inner level);
 *   - **Sljedeći termini** (opened without a day: an alert): my next occurrences of it from Raspored's store;
 *   - the staff (`my.CanSeeReplies`, with a day): the **Tko dolazi** tile → its page: Bez odgovora · Ne dolaze · Dolaze, the
 *     answer in words, who answered, "nitko ne može odgovoriti u aplikaciji (nazovite)", THE 🩺 DOT WITH ITS WORD -- read ONCE
 *     PER OPENING of Termin, exactly as before (a look the API logs; never on a socket event, a timer or a focus refresh) --,
 *     and for `my.CanAnswerStaff` Dolazi · Ne dolazi answered for a player who phoned (50 pt);
 *   - the **Evidencija dolazaka** tile (the same people, the day came, not cancelled) → the sheet;
 *   - **Više** (`my.CanWrite`, never the treasurer): **Uredi termin** (the header's "Uredi" until task 49) → the form; **Otkaži
 *     termin** → Zašto? (Kiša · Teren pod vodom · Trener je spriječen as Choices that go on, Drugi razlog typed) → the question
 *     on the page with the series' scope as a row (Samo ovaj termin preselected, as before) and Odustani · Otkaži i obavijesti;
 *     opened without a day it says it cancels the whole series; **Vrati termin** asking first (before, unasked); **Obriši termin**
 *     (with a day, nobody answered) asking with its words, naming the series when it is one;
 *   - Što je ovo?: "Za ovaj termin ne prijavljuje se dolazak.", "Evidencija dolazaka otvara se na dan termina.", the cancel's hint.
 */
interface EventScreenProps {
    eventID: number;
    date?: string;
    onClose: () => void;
    /** One of my next occurrences of it. */
    onOpenEvent: (eventID: number, date?: string) => void;
    /** Više › Uredi termin: the event's form, for a writer. */
    onOpenEventForm: (eventID: number, date?: string) => void;
    /** The Evidencija dolazaka tile: the occurrence's attendance sheet. */
    onOpenAttendance: (eventID: number, date: string) => void;
    /** Task 79: the Utakmica tile, a team's match (its club's feature `matches`). */
    onOpenMatch: (eventID: number, date: string) => void;
    /** Što je ovo? (task 49). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function EventScreen({ eventID, date, onClose, onOpenEvent, onOpenEventForm, onOpenAttendance, onOpenMatch, onOpenWhatIs, onOpenHelp }: EventScreenProps) {
    const { t } = useTranslation('app');
    const clubFeatures = useClubsStore((st) => st.features);
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useEventsService();
    const { loadSchedule } = useSchedule();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const schedule = useScheduleStore((s) => s.rows);
    const me = usePersonsStore((s) => s.me);
    const children = usePersonsStore((s) => s.children);
    const [data, setData] = useState<EventDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [steps, setSteps] = useState<EventStep[]>([]);
    const [scope, setScope] = useState<EventScope>('one');
    // Zašto?'s answer: a quick reason's words or the typed one; the typed field on its own.
    const [reason, setReason] = useState('');
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [writeError, setWriteError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);

    const load = useCallback(async () => {
        const r = await svc.get(eventID, date ?? null);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('events.loadFailed')); }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventID, date]);
    useEffect(() => { void load(); }, [load, bump]);

    const ev = data?.event;
    const occ = data?.occurrence ?? null;
    // Task 20: the medical dots of the staff's list -- read ONCE when Termin opens with the list (a logged look), never on `bump`.
    // Since task 49 the list is the Tko dolazi page: the read stays here, when and as often as before; the page only draws it.
    const medicalOn = !!data?.replies && data.replies.length > 0;
    const medical = useMedicalIcons(medicalOn && occ ? { eventID, date: occ.OccurDate } : null);
    const series = (ev?.RepeatDays ?? 0) > 0;
    const hasDay = !!date;
    const cancelled = occ ? occ.Cancelled === 1 : !!ev?.CancelledAt;
    const order = [...(me ? [me.PersonID] : []), ...children.map((c) => c.PersonID)];
    const mineUpcoming = !date ? schedule.filter((r) => r.EventID === eventID) : [];
    const view = eventView({
        hasDay: hasDay && !!occ,
        rsvpOn: !!ev?.RsvpOn,
        cancelled,
        canWrite: !!data?.my.CanWrite,
        hasReplies: !!data?.counts,
        answered: data?.counts ? data.counts.Yes + data.counts.No : null,
        dayCame: !!occ && occ.StartLocal.slice(0, 10) <= isoDay(new Date()),
        mine: data?.mine.length ?? 0,
        upcoming: mineUpcoming.length,
    });

    const push = (s: EventStep) => { setWriteError(null); setSteps((x) => [...x, s]); };
    const back = () => { setWriteError(null); if (steps.length > 0) setSteps((x) => x.slice(0, -1)); else onClose(); };
    const backToEvent = () => { setWriteError(null); setSteps([]); };
    const askReason = (ask: RsvpReasonAsk) => push({ kind: 'reason', ask });

    // ── the words ─────────────────────────────────────────────────────────────────────────────────────────────────────
    const when = occ ? `${capital(dayHeading(occ.StartLocal.slice(0, 10)))} · ${timeRange(occ.StartLocal, occ.EndLocal)}`
        : ev ? timeRange(ev.StartLocal, ev.EndLocal) : '';
    const kindLine = ev ? `${EVENT_KIND_ICON[ev.Kind]} ${t(EVENT_KIND_KEY[ev.Kind])} · ${ev.ClubName}` : '';
    const shortWhen = occ ? `${dayTitle(occ.OccurDate).replace(',', '')} ${hhmm(occ.StartLocal)}` : '';
    const cancelWord = t('events.cancelledBecause', { reason: (occ?.CancelReason || ev?.CancelReason) || '—' });
    const seriesWords = ev && series
        ? { days: maskToDays(ev.RepeatDays).map((d) => t(WEEKDAY_SHORT_KEY[d])).join(', '), until: formatBirthDate(ev.RepeatUntil) }
        : null;
    const deadline = ev?.RsvpOn && occ && !cancelled ? deadlineState(occ.DeadlineUtc, Date.now()) : null;
    const facts: [string, string, ToneKind?][] = [];
    if (ev) {
        if (occ?.Changed && !cancelled) facts.push([t('events.fact.changed'), t('events.changed'), 'warn']);
        const place = occ?.Place || ev.Place;
        if (place) facts.push([t('events.fact.place'), `📍 ${place}`]);
        if (ev.MeetMinutes) facts.push([t('events.fact.meet'), meetTime(occ?.StartLocal ?? ev.StartLocal, ev.MeetMinutes)]);
        if (ev.Kind === 'match' && ev.Opponent) facts.push([t('events.fact.opponent'), ev.Opponent]);
        if ((data?.groups.length ?? 0) > 0) facts.push([t('events.fact.groups'), data?.groups.map((g) => g.Name).join(', ') ?? '']);
        if (seriesWords) facts.push([t('events.fact.repeats'), t('events.fact.repeatsValue', seriesWords)]);
        if (deadline && occ) {
            facts.push(deadline === 'passed'
                ? [t('events.fact.answer'), t('events.deadlinePassed'), 'warn']
                : [t('events.fact.answer'), t('events.answerBy', { when: instantText(occ.DeadlineUtc) })]);
        }
        const note = occ?.Note || ev.Note;
        if (note) facts.push([t('events.fact.note'), note]);
    }
    const counts = data?.counts ? t('events.counts', { yes: data.counts.Yes, no: data.counts.No, pending: data.counts.Pending }) : '';

    // ── the writer's three actions ────────────────────────────────────────────────────────────────────────────────────
    const afterWrite = (told?: number, mailed?: number) => {
        setDone(told !== undefined ? t('events.told', { n: told, m: mailed ?? 0 }) : t('events.saved'));
        void load();
        void loadSchedule();
    };
    const startCancel = () => {
        setScope(cancelDefaultScope(series, hasDay));
        setReason(''); setTyped(''); setDone(null);
        push({ kind: 'cancelWhy' });
    };
    const pickReason = (words: string) => { setReason(words); push({ kind: 'cancelAsk' }); };
    const doCancel = async () => {
        if (!ev) return;
        setBusy(true); setWriteError(null);
        const call = cancelCall(series, scope, date ?? null);
        const r = await svc.cancel(ev.EventID, call.scope, call.date, reason.trim());
        setBusy(false);
        if (r.success && r.data) { backToEvent(); setReason(''); setTyped(''); afterWrite(r.data.Told, r.data.Mailed); }
        else setWriteError(r.error ?? t('events.saveFailed'));
    };
    const doRestore = async () => {
        if (!ev) return;
        setBusy(true); setWriteError(null);
        const call = restoreCall(series, !!ev.CancelledAt, date ?? null);
        const r = await svc.restore(ev.EventID, call.scope, call.date);
        setBusy(false);
        if (r.success && r.data) { backToEvent(); afterWrite(r.data.Told, r.data.Mailed); } else setWriteError(r.error ?? t('events.saveFailed'));
    };
    const doDelete = async () => {
        if (!ev) return;
        setBusy(true); setWriteError(null);
        const r = await svc.remove(ev.EventID);
        setBusy(false);
        if (r.success) { void loadSchedule(); onClose(); } else setWriteError(r.error ?? t('events.saveFailed'));
    };

    // ── a person on Dolazi li? and on Tko dolazi ─────────────────────────────────────────────────────────────────────
    const byWords = (byName: string | null, byLevel: EventReplyRow['ByLevel']) => (byName ? ` · ${byName}${byLevel ? ` (${t(REPLY_LEVEL_KEY[byLevel])})` : ''}` : '');
    const answerWords = (w: ReplyWord, why: string | null) => (w === 'yes' ? t('events.answeredYes') : w === 'no' ? t('events.answeredNo', { reason: why || '—' })
        : w === 'unreachable' ? t('events.unreachable') : t('events.noAnswer'));
    const answerLine = (w: ReplyWord, why: string | null, by: string) => (
        <Text style={styles.line}>
            <Text style={[styles.word, { color: toneColors(colors, REPLY_TONE[w]).text }]}>{answerWords(w, why)}</Text>{by}
        </Text>
    );

    const replyBlock = (r: EventReplyRow) => {
        const m = medicalOn ? medical.icons?.get(r.MemberID) : undefined;
        const w = replyWord(r);
        const name = `${r.Surname} ${r.Name}`.trim();
        return (
            <View key={r.MemberID} style={[styles.person, { gap: sizes.gap }]} testID={`event-reply-${String(r.MemberID)}`}>
                <View style={styles.personTop}>
                    <View style={styles.flex}>
                        <Text style={styles.name}>{name}</Text>
                        {answerLine(w, r.Reason, byWords(r.ByName, r.ByLevel))}
                    </View>
                    {/* Task 20: the medical dot (the board, the group's coaches) WITH ITS WORD since task 49; grey and wordless where the role sees none. */}
                    {medicalOn ? (
                        <View style={styles.medical}>
                            <MedicalDot row={m} testID={`event-reply-${String(r.MemberID)}-medical`} />
                            {m ? (
                                <Text style={[styles.medicalWord, { color: toneColors(colors, m.Icon === 'ok' ? 'good' : m.Icon === 'warn' ? 'warn' : 'bad').text }]}>
                                    {t(MEDICAL_STATUS_KEY[m.Status])}
                                </Text>
                            ) : null}
                        </View>
                    ) : null}
                </View>
                {data?.my.CanAnswerStaff && occ ? (
                    <RsvpButtons eventID={eventID} date={occ.OccurDate} memberID={r.MemberID} answer={r.Answer} reasonNeeded={ev?.RsvpReasonNeeded === 1}
                        canAnswer staff onDone={() => void load()} onAskReason={askReason} about={[name, ev?.Title, shortWhen].filter(Boolean).join(' · ')}
                        testID={`event-staff-${String(r.MemberID)}`} />
                ) : null}
            </View>
        );
    };

    // ── Termin ────────────────────────────────────────────────────────────────────────────────────────────────────────
    const header = <ScreenHeader title={ev ? ev.Title : t('events.title')} back={{ label: t('common.back'), onPress: onClose }} />;
    const mainLevel = (
        <View style={styles.container} testID="event-screen">
            <Page header={header}>
                {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Text style={styles.error} accessibilityLiveRegion="polite" testID="event-error">{error}</Text> : null}
                {!data && error && !loading ? (
                    <Row title={t('events.loadFailed')} line={t('schedule.retry')} wrap onPress={() => { setLoading(true); void load(); }} testID="event-retry" />
                ) : null}
                {done ? <Text style={[styles.done, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID="event-done">{done}</Text> : null}

                {ev ? (
                    <PageAnswer
                        value={cancelled ? null : ev.Title}
                        tone={cancelled ? { kind: 'bad', word: cancelWord } : null}
                        line={[cancelled ? ev.Title : null, when, kindLine].filter(Boolean).join('\n')}
                        testID={cancelled ? 'event-cancelled' : 'event-card'}
                    />
                ) : null}
                {facts.length > 0 ? <Facts items={facts} testID="event-facts" /> : null}

                {/* My members on this occurrence: Dolazim · Ne dolazim for each, while the API lets me answer. */}
                {view.mine && occ ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="event-mine">
                        <Text style={styles.heading} accessibilityRole="header">{t('events.mineTitle')}</Text>
                        {data?.mine.map((m) => {
                            const name = `${m.Name} ${m.Surname}`.trim();
                            return (
                                <View key={m.MemberID} style={[styles.person, { gap: sizes.gap }]} testID={`event-mine-${String(m.MemberID)}`}>
                                    <Text style={styles.name}>{name}</Text>
                                    {answerLine(m.Answer === 'yes' ? 'yes' : m.Answer === 'no' ? 'no' : 'none', m.Reason, byWords(m.ByName, m.ByLevel))}
                                    <RsvpButtons eventID={eventID} date={occ.OccurDate} memberID={m.MemberID} answer={m.Answer} reasonNeeded={ev?.RsvpReasonNeeded === 1}
                                        canAnswer={m.CanAnswer === 1} onDone={() => { void load(); void loadSchedule(); }} onAskReason={askReason}
                                        about={[m.Name, ev?.Title, shortWhen].filter(Boolean).join(' · ')} testID={`event-mine-${String(m.MemberID)}-rsvp`} />
                                </View>
                            );
                        })}
                    </View>
                ) : null}
                {view.upcoming ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="event-upcoming">
                        <Text style={styles.heading} accessibilityRole="header">{t('events.upcomingMine')}</Text>
                        {mineUpcoming.map((r) => (
                            <EventCard key={`${r.OccurDate}-${String(r.MemberID)}`} row={r} color={personColor(r.PersonID, order)} withDay
                                onOpen={() => onOpenEvent(r.EventID, r.OccurDate)} onAnswered={() => void loadSchedule()} onAskReason={askReason} />
                        ))}
                    </View>
                ) : null}

                {/* The staff (the board, the coaches of its groups): the list is its own page. */}
                {view.whoComes ? (
                    <Tile label={t('events.whoComes')} context={counts} onPress={() => push({ kind: 'whoComes' })} testID="event-replies-open" />
                ) : null}
                {/* Task 17: the attendance sheet, on the occurrence's day. */}
                {view.attendance && occ ? (
                    <Tile label={t('events.attendanceOpen')} context={`${dayTitle(occ.OccurDate)} · ${timeRange(occ.StartLocal, occ.EndLocal)}`}
                        onPress={() => onOpenAttendance(eventID, occ.OccurDate)} testID="event-attendance" />
                ) : null}
                {/* Task 79: a team's match -- the squad, the lineup, the live score -- where its club's feature `matches` is on. */}
                {occ && ev && matchRowShown(ev.Kind, ev.ClubID, clubFeatures) ? (
                    <Tile label={t('match.title')} context={t('match.eventTile')} onPress={() => onOpenMatch(eventID, occ.OccurDate)} testID="event-match" />
                ) : null}

                {/* The writer's (my.CanWrite): moved here from the header and the bottom of the page. */}
                {view.more.length > 0 && ev ? (
                    <MoreGroup>
                        {view.more.map((k) => (k === 'edit' ? (
                            <Row key={k} title={t('events.editEvent')} onPress={() => onOpenEventForm(ev.EventID, date)} testID="event-edit" />
                        ) : k === 'cancel' ? (
                            <Row key={k} title={t('events.cancel')} onPress={startCancel} testID="event-cancel" />
                        ) : k === 'restore' ? (
                            <Row key={k} title={t('events.restore')} onPress={() => { setDone(null); push({ kind: 'restoreAsk' }); }} testID="event-restore" />
                        ) : (
                            <Row key={k} title={t('events.delete')} danger onPress={() => { setDone(null); push({ kind: 'deleteAsk' }); }} testID="event-delete" />
                        )))}
                    </MoreGroup>
                ) : null}

                {ev ? (
                    <WhatIsRow
                        name="events.title"
                        texts={[view.noRsvp ? 'events.noRsvp' : null, view.attendanceLater ? 'events.attendanceOnDay' : null, view.cancelHint ? 'events.cancelHint' : null]}
                        onOpenWhatIs={onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                        testID="event-what-is"
                    />
                ) : null}
            </Page>
        </View>
    );

    // ── Termin's pages ────────────────────────────────────────────────────────────────────────────────────────────────
    const stepHeader = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: back }} />;
    const replies = data?.replies ?? [];
    const groups = replyGroups(replies);
    const cancelTitle = ev ? (hasDay && occ ? t('events.cancelQuestion', { title: ev.Title, when: shortWhen }) : t('events.cancelQuestionAll', { title: ev.Title })) : '';
    const renderStep = (s: EventStep): React.ReactNode => {
        switch (s.kind) {
            case 'whoComes':
                return (
                    <View style={styles.container} testID="event-replies">
                        <Page header={stepHeader(t('events.whoComes'))}>
                            <PageAnswer value={ev?.Title ?? ''} line={[when, counts].filter(Boolean).join('\n')} testID="event-counts" />
                            {([['pending', 'events.groupPending'], ['no', 'events.groupNo'], ['yes', 'events.groupYes']] as const).map(([g, key]) => (
                                groups[g].length > 0 ? (
                                    <View key={g} style={[styles.group, { gap: sizes.gap }]} testID={`event-replies-${g}`}>
                                        <Text style={styles.heading} accessibilityRole="header">{t(key)} ({groups[g].length})</Text>
                                        {groups[g].map(replyBlock)}
                                    </View>
                                ) : null
                            ))}
                            {replies.length === 0 ? <Text style={styles.body}>{t('events.nobodyListed')}</Text> : null}
                        </Page>
                    </View>
                );
            case 'cancelWhy': {
                const ready = reasonReady(typed);
                return (
                    <View style={styles.container} testID="event-cancel-form">
                        <Page
                            header={stepHeader(t('events.cancel'))}
                            bottom={<BottomButton label={t('blocks.next')} disabled={!ready} reason={!ready ? t('events.reasonShort') : null}
                                onPress={() => pickReason(typed.trim())} testID="event-cancel-next" />}
                        >
                            <Text style={styles.question} accessibilityRole="header">{t('events.cancelWhy')}</Text>
                            <Text style={styles.about}>{[ev?.Title, shortWhen].filter(Boolean).join(' · ')}</Text>
                            {CANCEL_REASON_IDS.map((id, i) => (
                                <Choice key={id} label={t(CANCEL_REASON_KEYS[i])} onPress={() => pickReason(t(CANCEL_REASON_KEYS[i]))} testID={`event-cancel-why-${id}`} />
                            ))}
                            <Text style={styles.label}>{t('events.reasonOther')}</Text>
                            <TextInput
                                style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                                value={typed}
                                onChangeText={setTyped}
                                placeholder={t('events.cancelReasonPlaceholder')}
                                placeholderTextColor={colors.textSecondary}
                                maxLength={CANCEL_REASON_MAX}
                                accessibilityLabel={t('events.reasonOther')}
                                returnKeyType="next"
                                onSubmitEditing={() => { if (ready) pickReason(typed.trim()); }}
                                testID="event-cancel-reason"
                            />
                        </Page>
                    </View>
                );
            }
            case 'cancelAsk':
                return (
                    <View style={styles.container} testID="event-cancel-ask">
                        <Page
                            header={stepHeader(t('events.cancel'))}
                            bottom={(
                                <BottomButton
                                    beside={{ label: t('common.cancel'), look: 'secondary', onPress: backToEvent, disabled: busy, testID: 'event-cancel-no' }}
                                    label={t('events.cancelOk')} look="danger" busy={busy} onPress={() => void doCancel()} testID="event-cancel-ok"
                                />
                            )}
                        >
                            <Text style={styles.question} accessibilityRole="header">{cancelTitle}</Text>
                            <Text style={styles.body}>{t('events.cancelReasonLine', { reason })}</Text>
                            {cancelsWholeSeries(series, hasDay) && seriesWords ? <Text style={styles.body} testID="event-cancel-whole">{t('events.cancelWholeSeries', seriesWords)}</Text> : null}
                            <Text style={styles.body}>{t('events.cancelHint')}</Text>
                            {cancelAsksScope(series, hasDay) ? (
                                <Row title={t('events.cancelScopeRow')} value={t(EVENT_SCOPE_KEY[scope])} valueWrap onPress={() => push({ kind: 'cancelScope' })} testID="event-cancel-scope" />
                            ) : null}
                            {writeError ? <Text style={styles.error} accessibilityLiveRegion="polite" testID="event-cancel-error">{writeError}</Text> : null}
                        </Page>
                    </View>
                );
            case 'cancelScope':
                return (
                    <View style={styles.container} testID="event-cancel-scopes">
                        <Page header={stepHeader(t('events.cancel'))}>
                            <Text style={styles.question} accessibilityRole="header">{t('events.cancelScopeAsk')}</Text>
                            {(['one', 'following', 'all'] as const).map((x) => (
                                <Choice key={x} label={t(EVENT_SCOPE_KEY[x])} chosen={scope === x} onPress={() => { setScope(x); back(); }} testID={`event-cancel-scope-${x}`} />
                            ))}
                        </Page>
                    </View>
                );
            case 'restoreAsk':
                return (
                    <Ask
                        header={{ title: t('events.restoreOk'), back: { label: t('common.back'), onPress: back } }}
                        question={t('events.restoreTitle')}
                        body={[t('events.restoreBody'), ev && restoresWholeSeries(series, !!ev.CancelledAt, date ?? null) ? t('events.restoreWhole') : null].filter(Boolean).join('\n\n')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, disabled: busy, testID: 'event-restore-no' },
                            { label: t('events.restoreOk'), look: 'primary', busy, onPress: () => void doRestore(), testID: 'event-restore-ok' },
                        ]}
                        error={writeError}
                        testID="event-restore-ask"
                    />
                );
            case 'deleteAsk':
                return (
                    <Ask
                        header={{ title: t('events.delete'), back: { label: t('common.back'), onPress: back } }}
                        question={t('events.deleteTitle')}
                        body={[t('events.deleteBody'), seriesWords ? t('events.deleteSeries', seriesWords) : null].filter(Boolean).join('\n\n')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, disabled: busy, testID: 'event-delete-no' },
                            { label: t('events.delete'), look: 'danger', busy, onPress: () => void doDelete(), testID: 'event-delete-ok' },
                        ]}
                        error={writeError}
                        testID="event-delete-ask"
                    />
                );
            case 'reason':
                return <RsvpReasonPage ask={s.ask} onBack={back} />;
        }
    };

    // The steps nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(steps[i])}</View>} onBack={back}>
            {i + 1 < steps.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <SwipeBackWrapper parent={mainLevel} onBack={back}>
            {steps.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}
