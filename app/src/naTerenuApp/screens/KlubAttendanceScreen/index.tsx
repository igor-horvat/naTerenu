import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAttendanceService, type AttendanceStats } from '@library/services/attendanceService';
import { useClubsService } from '@library/services/clubsService';
import { addDays, isoDay, timeRange, useEventsService, type ClubEventRow } from '@library/services/eventsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useAttendanceOutbox } from '../../hooks/useAttendanceOutbox';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { pendingCount, useAttendanceOutboxStore } from '../../stores/useAttendanceOutboxStore';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { EVENT_KIND_PLURAL_KEY, dayFull, dayShort, percentText, sheetKey } from '../../utils/attendance';
import { EVENT_KIND_ICON, dayHeading } from '../../utils/events';
import {
    coachHours, dolasciAnswer, groupRowShown, periodFrom, recentKey, recentRows, recentValue, statsNumbers, waitingSheets, type Period, type StatsNumbers,
} from '../../utils/sheetView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

/**
 * "KLUB" MODE ☰ › DOLASCI (/klub/evidencija; PLAN §4.8 step 4, §2.2; task 17): the coach's and the board's attendance in the
 * app. **Task 51 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The attendance sheet and Dolasci"; its rules in
 * utils/sheetView.ts, pure, with its test):
 *   * the answer: "Nije poslano: n" (in its tone) while any sheet waits on this phone, else "Zadnjih 7 dana: n termina";
 *   * NIJE POSLANO: every sheet with taps still on this phone (the outbox) a row → the sheet, where a refused one's Odbaci ASKS
 *     (it discarded unasked here until task 51); Pošalji sada the page's bottom button while any waits;
 *   * ZADNJIH 7 DANA: the occurrences of my groups (the board: all) that were held, each a row with its sheet's state --
 *     "Evidentirano: n od m", not taken yet, read only, not sent -- opening the sheet;
 *   * Više › BROJKE DOLAZAKA (an inner level): Ovaj mjesec · Sezona a Segment, Grupa: → Koja grupa? (another level), per group
 *     and per event kind as lines to read, per player a row (→ the player's page, its own numbers), the coaches present
 *     (sessions, hours);
 *   * Što je ovo?: the old foot.
 * Everything is the API's answer for my role (ClubAttendanceStats: the board every group, a coach their own); the same three
 * reads as before (the last 7 days, the numbers, the club's season), on opening, on the bump and on a pull. No medical data.
 */
interface KlubAttendanceScreenProps {
    onClose: () => void;
    /** An occurrence's attendance sheet. */
    onOpenAttendance: (eventID: number, date: string) => void;
    /** A player's page (its own numbers). */
    onOpenMember: (memberID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** A help article from Što je ovo? (AppContent's `onOpenHelp`). */
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** Dolasci' own pages (inner levels, nested: Brojke dolazaka, then its Koja grupa?). */
type DolasciPage = 'numbers' | 'group';

export default function KlubAttendanceScreen({ onClose, onOpenAttendance, onOpenMember, onOpenWhatIs, onOpenHelp }: KlubAttendanceScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useAttendanceService();
    const events = useEventsService();
    const clubs = useClubsService();
    const { flush } = useAttendanceOutbox();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const outbox = useAttendanceOutboxStore((s) => s.sheets);
    const sending = useAttendanceOutboxStore((s) => s.sending);
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const today = isoDay(new Date());
    const [period, setPeriod] = useState<Period>('month');
    const [groupID, setGroupID] = useState(0);
    const [seasonFrom, setSeasonFrom] = useState<string | null>(null);
    const [recent, setRecent] = useState<ClubEventRow[] | null>(null);
    const [stats, setStats] = useState<AttendanceStats | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [pages, setPages] = useState<DolasciPage[]>([]);

    const from = periodFrom(period, today, seasonFrom);

    const load = useCallback(async () => {
        if (!clubID) { setLoading(false); return; }
        const [ev, st] = await Promise.all([
            events.clubList(clubID, addDays(today, -7), today, { Mine: 1 }),
            svc.clubStats(clubID, from, today, groupID),
        ]);
        if (ev.success && ev.data) setRecent(recentRows(ev.data.events, today, Date.now()));
        if (st.success && st.data) { setStats(st.data); setError(null); } else setError(st.error ?? t('attendance.loadFailed'));
        setLoading(false);
        // the services are fresh objects every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, today, from, groupID]);
    useEffect(() => { void load(); }, [load, bump]);
    useEffect(() => {
        if (!clubID) return;
        void clubs.get(clubID).then((r) => {
            const s = r.success ? r.data?.seasons?.find((x) => x.IsCurrent === 1) : undefined;
            if (s) setSeasonFrom(String(s.StartDate).slice(0, 10));
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    const refresh = () => { setRefreshing(true); void Promise.all([load(), flush()]).then(() => setRefreshing(false)); };
    const retry = () => { setError(null); setLoading(true); void load(); };
    const push = (p: DolasciPage) => setPages((x) => [...x, p]);
    const back = () => setPages((x) => x.slice(0, -1));

    const waiting = waitingSheets(outbox);
    const answer = dolasciAnswer(waiting.length, recent?.length ?? 0);
    const numbers = (n: StatsNumbers, sessions?: number) => [
        t('attendance.cameOf', { came: n.came, of: n.of }),
        percentText(n.percent),
        n.excused ? t('attendance.excusedN', { n: n.excused }) : null,
        n.guest ? t('attendance.guestN', { n: n.guest }) : null,
        sessions !== undefined ? t('attendance.sessionsN', { n: sessions }) : null,
    ].filter(Boolean).join(' · ');
    const groups = [{ GroupID: 0, Name: t('attendance.allGroups') }, ...(stats?.groups ?? [])];
    const groupName = groups.find((g) => g.GroupID === groupID)?.Name ?? t('attendance.allGroups');
    const periodWord = period === 'month' ? t('attendance.periodMonth') : t('attendance.periodSeason');

    // ── Dolasci ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container} testID="klub-attendance-screen">
            <Page
                header={(
                    <>
                        <ScreenHeader title={t('attendance.listTitle')} back={{ label: t('common.back'), onPress: onClose }} />
                        <KlubBar />
                    </>
                )}
                refreshing={refreshing}
                onRefresh={refresh}
                bottom={waiting.length > 0 ? <BottomButton label={t('attendance.sendNow')} onPress={() => void flush()} testID="klub-attendance-send-now" /> : null}
            >
                {answer.kind === 'unsent'
                    ? <PageAnswer tone={{ kind: 'warn', word: t('attendance.answerUnsent', { n: answer.n }) }} line={t('attendance.answerUnsentLine')} testID="klub-attendance-answer" />
                    : recent ? <PageAnswer value={t(recentKey(answer.n), { n: answer.n })} testID="klub-attendance-answer" /> : null}

                {waiting.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="klub-attendance-unsent">
                        <Text style={styles.heading} accessibilityRole="header">{t('attendance.unsentTitle')}</Text>
                        {waiting.map((s) => (
                            <Row key={s.key}
                                title={`${s.title || t('attendance.title')} · ${dayShort(s.date)}`}
                                line={s.failed ? t('attendance.failed', { why: s.failed }) : sending[s.key] ? t('attendance.sending') : t('attendance.unsent', { n: pendingCount(s) })}
                                wrap
                                value={s.failed ? t('attendance.refused') : null} valueTone={s.failed ? 'bad' : null}
                                onPress={() => onOpenAttendance(s.eventID, s.date)}
                                testID={`klub-attendance-unsent-${String(s.eventID)}-${s.date}`} />
                        ))}
                    </View>
                ) : null}

                {loading && !stats ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={retry} testID="klub-attendance-error" /> : null}

                <View style={[styles.group, { gap: sizes.gap }]} testID="klub-attendance-recent">
                    <Text style={styles.heading} accessibilityRole="header">{t('attendance.recentTitle')}</Text>
                    {recent && recent.length === 0 ? <Text style={styles.empty}>{t('attendance.recentNone')}</Text> : null}
                    {(recent ?? []).map((e) => {
                        const v = recentValue(e, outbox);
                        const state = v.marked !== null ? t('attendance.marked', { n: v.marked, of: v.of }) : t('attendance.notTaken');
                        const more = [v.readOnly ? t('attendance.readOnly') : null, v.unsent ? t('attendance.unsentTag') : null].filter(Boolean).join(' · ');
                        const title = `${EVENT_KIND_ICON[e.Kind]} ${e.Title}`.trim();
                        const line = [dayHeading(e.StartLocal.slice(0, 10)), timeRange(e.StartLocal, e.EndLocal), e.GroupNames].filter(Boolean).join(' · ');
                        // The sheet's state in its tone with its words, on its own line under the words (the row's whole width).
                        return (
                            <Row key={sheetKey(e.EventID, e.OccurDate)} title={title} line={line} wrap
                                accessibilityLabel={[title, line, state, more].filter(Boolean).join(', ')}
                                onPress={() => onOpenAttendance(e.EventID, e.OccurDate)}
                                testID={`klub-attendance-sheet-${String(e.EventID)}-${e.OccurDate}`}>
                                <Text style={[styles.state, { color: toneColors(colors, v.tone).text }]}>
                                    {state}
                                    {more ? <Text style={styles.stateMore}>{` · ${more}`}</Text> : null}
                                </Text>
                            </Row>
                        );
                    })}
                </View>

                <MoreGroup>
                    <Row title={t('attendance.numbersRow')} line={periodWord} onPress={() => push('numbers')} testID="klub-attendance-numbers" />
                </MoreGroup>

                <WhatIsRow name="attendance.listTitle" texts={['attendance.listFoot']} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-attendance-what-is" />
            </Page>
        </View>
    );

    // ── Brojke dolazaka (Više; the week's numbers are paperwork) ───────────────────────────────────────────────────────────
    const pageHeader = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: back }} />;
    const numbersLevel = (
        <View style={styles.container} testID="klub-attendance-numbers-page">
            <Page header={pageHeader(t('attendance.numbersRow'))} refreshing={refreshing} onRefresh={refresh}>
                <Segment options={[['month', t('attendance.periodMonth')], ['season', t('attendance.periodSeason')]]} value={period} onChange={setPeriod}
                    label={t('attendance.numbersTitle')} testID="klub-attendance-period" />
                {groupRowShown(stats?.groups.length ?? 0) || groupID !== 0 ? (
                    <Row title={t('klubToday.groupRow', { name: groupName })} onPress={() => push('group')} testID="klub-attendance-group" />
                ) : null}
                {loading && !stats ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={retry} testID="klub-attendance-numbers-error" /> : null}
                {stats ? (
                    <>
                        <View style={[styles.group, { gap: sizes.gap }]} testID="klub-attendance-groups">
                            <Text style={styles.heading} accessibilityRole="header">{`${t('attendance.byGroup')} · ${dayFull(stats.my.From)} – ${dayFull(stats.my.To)}`}</Text>
                            <Facts items={stats.groups.map((g) => [g.Name, numbers(statsNumbers(g), g.Sheets)] as const)} />
                            {stats.kinds.length > 0 ? <Text style={styles.heading} accessibilityRole="header">{t('attendance.byKind')}</Text> : null}
                            <Facts items={stats.kinds.map((k) => [t(EVENT_KIND_PLURAL_KEY[k.Kind] ?? 'app:attendance.kind.other'), numbers(statsNumbers(k), k.Sheets)] as const)} />
                        </View>
                        <View style={[styles.group, { gap: sizes.gap }]} testID="klub-attendance-players">
                            <Text style={styles.heading} accessibilityRole="header">{t('attendance.byPlayer')}</Text>
                            {stats.players.length === 0 ? <Text style={styles.empty}>{t('attendance.noNumbers')}</Text> : null}
                            {stats.players.map((p) => {
                                const n = statsNumbers(p);
                                return (
                                    <Row key={p.MemberID} title={`${p.Surname} ${p.Name}`} value={`${t('attendance.cameOf', { came: n.came, of: n.of })} · ${percentText(n.percent)}`}
                                        onPress={() => onOpenMember(p.MemberID)} testID={`klub-attendance-player-${String(p.MemberID)}`} />
                                );
                            })}
                        </View>
                        {stats.coaches.length > 0 ? (
                            <View style={[styles.group, { gap: sizes.gap }]}>
                                <Text style={styles.heading} accessibilityRole="header">{t('attendance.byCoach')}</Text>
                                <Facts items={stats.coaches.map((c) => [c.CoachName, `${t('attendance.sessionsN', { n: c.Sessions })} · ${t('attendance.hoursN', { hours: coachHours(c.Minutes).toLocaleString() })}`] as const)}
                                    testID="klub-attendance-coaches" />
                            </View>
                        ) : null}
                    </>
                ) : null}
            </Page>
        </View>
    );
    const groupLevel = (
        <View style={styles.container} testID="klub-attendance-groups-page">
            <Page header={pageHeader(t('attendance.numbersRow'))}>
                <Text style={styles.question} accessibilityRole="header">{t('klubToday.whichGroup')}</Text>
                {groups.map((g) => (
                    <Choice key={g.GroupID} label={g.Name} chosen={groupID === g.GroupID} onPress={() => { setGroupID(g.GroupID); back(); }}
                        testID={`klub-attendance-group-${String(g.GroupID)}`} />
                ))}
            </Page>
        </View>
    );

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z (App's top layer) go back one at a time.
    const levelOf = (p: DolasciPage) => (p === 'numbers' ? numbersLevel : groupLevel);
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{levelOf(pages[i])}</View>} onBack={back}>
            {i + 1 < pages.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <SwipeBackWrapper parent={mainLevel} onBack={back}>
            {pages.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}

// Task 51: Dolasci on the one-hand blocks. The fonts at Srednja: useThemedStyles scales them; every height and gap is the
// blocks' own (useSizes), none here. Words in textSecondary, never textMuted.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    // A list's heading ("Zadnjih 7 dana", "Po igračima"): a tile's label, as MoreGroup's.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.sm, marginHorizontal: spacing.xs,
    },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, marginHorizontal: spacing.xs },
    // A recent sheet's state ("Evidentirano: 12 od 14" good, "Evidencija još nije vođena" warn), then "samo pregled · nije poslano".
    state: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700' },
    stateMore: { fontWeight: '600', color: c.textSecondary },
    // Koja grupa?: the page's one question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
