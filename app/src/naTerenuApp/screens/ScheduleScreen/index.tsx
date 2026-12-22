import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addDays, isoDay, mondayOf, useEventsService, type MyEventRow } from '@library/services/eventsService';
import { useBookingsService, type MyBookingRow } from '@library/services/bookingsService';
import { useLessonsService, type MyLessonRow } from '@library/services/lessonsService';

import { AppFooterNav } from '../../components/AppFooterNav';
import { AppHeaderNav, type HeaderNavAction } from '../../components/AppHeaderNav';
import { BottomButton } from '../../components/BottomButton';
import { EventCard } from '../../components/EventCard';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { RoundButton } from '../../components/RoundButton';
import { Row } from '../../components/Row';
import { useRsvpReason } from '../../components/RsvpButtons';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSchedule } from '../../hooks/useSchedule';
import { useSizes } from '../../hooks/useSizes';
import type { ScreenNavigationProps, TabName } from '../../navigation/types';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { useScheduleStore } from '../../stores/useScheduleStore';
import { spacing, type AppColors, type ThemeMode } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { bookingPicked, bookingRow } from '../../utils/bookingView';
import { lessonPicked, lessonRow } from '../../utils/lessonView';
import { dayHeading, personColor } from '../../utils/events';
import { personPickView, pickNoteKey } from '../../utils/homeTiles';
import { linkColor } from '../../utils/tone';

const ddmm = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
const capital = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1);

/**
 * "RASPORED", "Moje" mode's second tab (/raspored; PLAN §2.3, §4.7 step 5; task 16; task 49 rebuilt it for one hand,
 * docs/LAYOUT-ONE-HAND.md §2 "Raspored and Termin"): THE CALENDAR OF ALL MY PEOPLE IN ALL CLUBS -- my children's (as a guardian
 * or a helper) and mine --, a colour per person that always comes with the person's name, as a WEEK or a LIST (the coming four
 * weeks, days with something only). Top to bottom:
 *   - Za koga, as Početna's (the same pick, usePersonsStore.selected): a Segment with exactly three choices, else a row opening
 *     Za koga? (screens/PersonPickScreen); none without a child;
 *   - **Tjedan · Popis** a Segment (44 pt; before, 27.6 pt touching chips);
 *   - Tjedan: the week as the answer ("Ovaj tjedan" / "14.12. – 20.12."), **‹ · Ovaj tjedan · ›** three targets of 44 pt and more
 *     (before, ≈ 31 × 25 and a hidden 16.8 pt label), the seven days ("Srijeda, 9. prosinca · danas"), an empty day "—";
 *   - each occurrence the rebuilt components/EventCard (its tile → Termin; Dolazim · Ne dolazim under it, 50 pt; Ne dolazim with
 *     a reason opens **Zašto ne dolazi?**, an inner level of this tab);
 *   - a failed first read says so with a "Pokušajte ponovno" row (before, the spinner never stopped), and so does a week outside
 *     the store's window (before, seven "—");
 *   - Što je ovo? (the empty schedule's sentence, the pick's note). Pull to refresh stays.
 * The rows come from stores/useScheduleStore (GET /events/mine: the API's rows decide whose occurrences I see, P, H, PL, M),
 * re-read on the socket; a week outside its window is read here. No medical read.
 */
export default function ScheduleScreen({ activeTab, onTabPress, onOpenAlerts, onOpenHelp, onOpenEvent, onOpenWhatIs, onOpenPersonPick, onOpenBooking, onOpenLesson }: ScreenNavigationProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const svc = useEventsService();
    const bookingsSvc = useBookingsService();
    const lessonsSvc = useLessonsService();
    const { loadSchedule } = useSchedule();
    const stored = useScheduleStore((s) => s.rows);
    const storeFrom = useScheduleStore((s) => s.from);
    const storeTo = useScheduleStore((s) => s.to);
    const loadedAt = useScheduleStore((s) => s.loadedAt);
    const me = usePersonsStore((s) => s.me);
    const children = usePersonsStore((s) => s.children);
    const selected = usePersonsStore((s) => s.selected);
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const today = isoDay(new Date());
    const thisWeek = mondayOf(today);
    const [view, setView] = useState<'week' | 'list'>('week');
    const [week, setWeek] = useState(thisWeek);
    const [extra, setExtra] = useState<{ week: string; rows: MyEventRow[] } | null>(null);
    // A week outside the store's window that could not be read (its failure row instead of seven "—").
    const [weekFailed, setWeekFailed] = useState<string | null>(null);
    // The first read failed and nothing is in the store yet (its failure row instead of a spinner that never stops).
    const [firstFailed, setFirstFailed] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const reason = useRsvpReason();
    // Task 70: my court bookings and my people's beside the events, read for the window shown (a week, or Popis' 60 days).
    const [bookings, setBookings] = useState<MyBookingRow[]>([]);
    // Task 72: my private lessons and my children's (a guardian's, never a helper's), and the ones I give as a coach.
    const [lessons, setLessons] = useState<MyLessonRow[]>([]);

    const order = useMemo(() => [...(me ? [me.PersonID] : []), ...children.map((c) => c.PersonID)], [me, children]);
    const inStore = (w: string) => !!storeFrom && w >= storeFrom && addDays(w, 6) <= storeTo;
    const loadWeek = useCallback(async (w: string) => {
        if (inStore(w)) { setExtra(null); setWeekFailed(null); return; }
        const r = await svc.mine(w, addDays(w, 6));
        if (r.success && r.data) { setExtra({ week: w, rows: r.data.events ?? [] }); setWeekFailed(null); } else setWeekFailed(w);
        // svc and inStore read the store's window; the week is the input
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storeFrom, storeTo]);
    // The store's read; a failure shows only while nothing was ever read (a later one keeps the rows on screen).
    const readStore = useCallback(async () => {
        const ok = await loadSchedule();
        setFirstFailed(!ok && !useScheduleStore.getState().loadedAt);
    }, [loadSchedule]);
    useEffect(() => { if (!loadedAt) void readStore(); }, [loadedAt, readStore]);
    useEffect(() => { void readStore(); }, [bump, readStore]);
    useEffect(() => { if (view === 'week') void loadWeek(week); }, [view, week, loadWeek, bump]);
    const loadBookings = useCallback(async () => {
        const from = view === 'week' ? week : today;
        const [r, l] = await Promise.all([bookingsSvc.mine(from, addDays(from, view === 'week' ? 6 : 60)), lessonsSvc.mine(from, addDays(from, view === 'week' ? 6 : 60))]);
        if (r.success && r.data) setBookings(r.data.bookings ?? []);
        if (l.success && l.data) setLessons(l.data.lessons ?? []);
        // bookingsSvc and lessonsSvc are fresh objects every render; the window is the input
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, week, today]);
    useEffect(() => { void loadBookings(); }, [loadBookings, bump]);

    const refresh = async () => {
        setRefreshing(true);
        await readStore();
        if (view === 'week') await loadWeek(week);
        await loadBookings();
        setRefreshing(false);
    };
    const retryFirst = () => { setFirstFailed(false); void readStore(); };
    const retryWeek = () => { setWeekFailed(null); void loadWeek(week); };
    const answered = () => { void loadSchedule(); if (view === 'week') void loadWeek(week); };

    const picked = (r: MyEventRow): boolean => selected === 'all' || (selected === 'me' ? r.Level === 'own' : r.PersonID === selected);
    const outside = view === 'week' && !inStore(week);
    const weekReady = !outside || extra?.week === week;
    const source = view === 'week' && extra && extra.week === week ? extra.rows : stored;
    const rows = source.filter(picked);
    const myBookings = bookings.filter((b) => bookingPicked(b, selected, me?.PersonID ?? null));
    const myLessons = lessons.filter((l) => lessonPicked(l, selected, me?.PersonID ?? null));
    const days = view === 'week'
        ? [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(week, i))
        : [...new Set([...rows.filter((r) => r.OccurDate >= today).map((r) => r.StartLocal.slice(0, 10)),
            ...myBookings.filter((b) => b.Day >= today).map((b) => b.Day),
            ...myLessons.filter((l) => l.StartLocal.slice(0, 10) >= today).map((l) => l.StartLocal.slice(0, 10))])].sort();

    // Za koga (as Početna's).
    const pickView = personPickView(children);
    const pickedChild = typeof selected === 'number' ? children.find((c) => c.PersonID === selected) ?? null : null;
    const noteKey = pickNoteKey(selected);
    const note = `${t(noteKey, { name: pickedChild?.Name ?? '' })}${pickedChild?.Level === 'helper' ? ` ${t('home.helperNote')}` : ''}`;
    const pickWord = selected === 'all' ? t('home.peopleAll') : selected === 'me' ? t('home.peopleMe') : pickedChild?.Name ?? t('home.peopleAll');

    const weekWords = `${ddmm(week)} – ${ddmm(addDays(week, 6))}`;
    const headerActions: HeaderNavAction[] = [
        { key: 'help', label: t('menu.headerHelp'), icon: '❓' },
        { key: 'alerts', label: t('home.headerAlerts'), icon: '🔔' },
    ];

    const failureRow = (words: string, onRetry: () => void, testID: string) => (
        <Row title={words} line={t('schedule.retry')} wrap onPress={onRetry} testID={testID} />
    );

    const scheduleLevel = (
        <View style={styles.container} testID="tab-schedule">
            <Page
                header={(
                    <AppHeaderNav title={t('nav.tabSchedule')} actions={headerActions} onActionPress={(key) => { if (key === 'alerts') onOpenAlerts?.(); if (key === 'help') onOpenHelp?.(); }} />
                )}
                inTab
                refreshing={refreshing}
                onRefresh={() => void refresh()}
            >
                {/* Za koga (§2: as Početna's, the same pick): Svi · Luka · Ja a Segment, more people a row -> Za koga?; none without a child. */}
                {pickView.kind === 'segment' ? (
                    <View style={[styles.group, { gap: sizes.gap }]}>
                        <Segment
                            options={[['all', t('home.peopleAll')], [pickView.choices[1], children[0].Name], ['me', t('home.peopleMe')]]}
                            value={selected}
                            onChange={(v) => usePersonsStore.getState().setSelected(v)}
                            label={t('home.forWhom')}
                            testID="schedule-person"
                        />
                        <Text style={styles.note} testID="schedule-for">{note}</Text>
                    </View>
                ) : pickView.kind === 'row' ? (
                    <Row title={t('home.forWhomTitle', { who: pickWord })} line={note} wrap value={t('home.forWhomCount', { n: pickView.choices.length - 1 })}
                        onPress={onOpenPersonPick} testID="schedule-people" />
                ) : null}

                <Segment options={[['week', t('schedule.week')], ['list', t('schedule.list')]]} value={view} onChange={setView} label={t('schedule.view')} testID="schedule-view" />

                {view === 'week' ? (
                    <View style={[styles.group, { gap: sizes.gap }]}>
                        <PageAnswer value={week === thisWeek ? t('schedule.thisWeek') : weekWords} line={week === thisWeek ? weekWords : null} testID="schedule-week" />
                        <View style={[styles.weekNav, { gap: sizes.gap }]}>
                            <RoundButton glyph="‹" label={t('schedule.prevWeek')} onPress={() => setWeek(addDays(week, -7))} testID="schedule-prev" />
                            <View style={styles.flex}>
                                <BottomButton label={t('schedule.thisWeek')} look="secondary" disabled={week === thisWeek} onPress={() => setWeek(thisWeek)} testID="schedule-this-week" />
                            </View>
                            <RoundButton glyph="›" label={t('schedule.nextWeek')} onPress={() => setWeek(addDays(week, 7))} testID="schedule-next" />
                        </View>
                    </View>
                ) : null}

                {!loadedAt && firstFailed ? failureRow(t('schedule.loadFailed'), retryFirst, 'schedule-failed') : null}
                {!loadedAt && !firstFailed ? <ActivityIndicator style={styles.loading} /> : null}
                {loadedAt && outside && !weekReady && weekFailed === week ? failureRow(t('schedule.weekFailed'), retryWeek, 'schedule-week-failed') : null}
                {loadedAt && outside && !weekReady && weekFailed !== week ? <ActivityIndicator style={styles.loading} /> : null}
                {/* Popis with nothing in it: the state's words stay on the page. */}
                {loadedAt && view === 'list' && days.length === 0 ? (
                    <Text style={styles.empty} testID="schedule-empty">{stored.length === 0 ? t('schedule.emptyAll') : t('schedule.emptyPick')}</Text>
                ) : null}

                {loadedAt && weekReady ? days.map((d) => {
                    const list = rows.filter((r) => r.StartLocal.slice(0, 10) === d);
                    const dayBookings = myBookings.filter((b) => b.Day === d);
                    const dayLessons = myLessons.filter((l) => l.StartLocal.slice(0, 10) === d);
                    if (view === 'list' && list.length === 0 && dayBookings.length === 0 && dayLessons.length === 0) return null;
                    return (
                        <View key={d} style={[styles.group, { gap: sizes.gap }]} testID={`schedule-day-${d}`}>
                            <Text style={[styles.day, d === today && styles.today]} accessibilityRole="header">
                                {capital(dayHeading(d))}{d === today ? ` · ${t('schedule.today')}` : ''}
                            </Text>
                            {list.length === 0 && dayBookings.length === 0 && dayLessons.length === 0 ? <Text style={styles.none}>—</Text> : list.map((r) => (
                                <EventCard key={`${String(r.EventID)}-${r.OccurDate}-${String(r.MemberID)}`} row={r} color={personColor(r.PersonID, order)}
                                    onOpen={() => onOpenEvent(r.EventID, r.OccurDate)} onAnswered={answered} onAskReason={reason.open} />
                            ))}
                            {dayBookings.map((b) => {
                                const v = bookingRow(b, t);
                                return (
                                    <Row key={`booking-${String(b.BookingID)}`} icon="🎾" title={v.title} line={v.line} value={v.value} valueTone={v.tone}
                                        onPress={() => onOpenBooking(b.BookingID)} testID={`schedule-booking-${String(b.BookingID)}`} />
                                );
                            })}
                            {dayLessons.map((l) => {
                                const v = lessonRow(l, t);
                                return (
                                    <Row key={`lesson-${String(l.LessonID)}-${l.Role}-${String(l.MemberID ?? 0)}`} icon="🧑‍🏫" title={v.title} line={v.line} value={v.value} valueTone={v.tone}
                                        onPress={() => onOpenLesson(l.LessonID)} testID={`schedule-lesson-${String(l.LessonID)}`} />
                                );
                            })}
                        </View>
                    );
                }) : null}

                <WhatIsRow
                    name="nav.tabSchedule"
                    texts={['schedule.emptyAll', children.length > 0 ? { key: noteKey, vars: { name: pickedChild?.Name ?? '' } } : null,
                        children.some((c) => c.Level === 'helper') ? 'home.helperNote' : null]}
                    onOpenWhatIs={onOpenWhatIs}
                    onOpenHelp={onOpenHelp}
                    testID="schedule-what-is"
                />
            </Page>
            <AppFooterNav activeKey={activeTab} onTabPress={(key) => onTabPress(key as TabName)} />
        </View>
    );

    // Zašto ne dolazi? is an inner level of Raspored: the swipe, Android's back, Esc and VoiceOver's Z go back to the week.
    return (
        <SwipeBackWrapper parent={scheduleLevel} onBack={reason.close}>
            {reason.page ? <View style={styles.container} onAccessibilityEscape={reason.close}>{reason.page}</View> : null}
        </SwipeBackWrapper>
    );
}

// Task 49: Raspored on the one-hand blocks. The fonts at Srednja: useThemedStyles scales them; every height and gap is the
// blocks' own (useSizes), none here. Words in textSecondary, never textMuted.
const makeStyles = (c: AppColors, mode: ThemeMode) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    flex: { flex: 1 },
    weekNav: { flexDirection: 'row', alignItems: 'center' },
    note: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A day's heading ("Srijeda, 9. prosinca · danas"): today's in the blue words with its word, never the colour alone.
    day: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700', color: c.textSecondary, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    today: { color: linkColor(c, mode) },
    none: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    loading: { marginTop: spacing.xl },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, textAlign: 'center', marginTop: spacing.lg, marginHorizontal: spacing.xs },
});
