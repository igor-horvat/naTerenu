import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { addDays, isoDay, timeRange, useEventsService, weekdayOf, type ClubEventsAnswer, type ClubEventRow } from '@library/services/eventsService';
import { useHomeService, type TodayAnswer } from '@library/services/homeService';

import { AppFooterNav } from '../../components/AppFooterNav';
import { AppHeaderNav, type HeaderNavAction } from '../../components/AppHeaderNav';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { Tile } from '../../components/Tile';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useOfflineDay } from '../../hooks/useOfflineDay';
import { useSizes } from '../../hooks/useSizes';
import type { ScreenNavigationProps, TabName } from '../../navigation/types';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { pendingCount, useAttendanceOutboxStore } from '../../stores/useAttendanceOutboxStore';
import { activeClubOf, rolesOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { useTodayCacheStore } from '../../stores/useTodayCacheStore';
import { spacing, type AppColors, type ThemeMode } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { sheetKey } from '../../utils/attendance';
import { dateLocale } from '../../utils/dateLocale';
import { EVENT_KIND_ICON, dayHeading, dayTitle } from '../../utils/events';
import { money } from '../../utils/fees';
import { clockOf, dayWord } from '../../utils/homeTiles';
import { linkColor, toneColors, type Toned, type ToneKind } from '../../utils/tone';
import {
    answerKey, daysOf, debtorsFact, keptAt, listTiles, myGroups, obligationCounts, offlineSheets, rsvpCounts, sheetValue, shownRows, todayAnswer, todayCacheKey,
    todayTileKey, todayTiles, treasuryFor, waitingLines, type TodayTile, type WaitingLine,
} from '../../utils/todayView';

const capital = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1);

/**
 * "KLUB" MODE: DANAS (the first tab, /klub; PLAN §2.3 "today's and this week's events of my groups; an event opens the RSVP
 * list"; tasks 16, 17, 25) and ☰ › TERMINI (/klub/dogadaji: the coming four weeks, a group filter). **Task 50 rebuilt both for
 * one hand** (docs/LAYOUT-ONE-HAND.md §2 "Danas and Termini"; what goes where: utils/todayView.ts, pure, with its test):
 *   Danas   the answer ("Danas: 2 termina", the next one's time and title); the tiles, at most five, in this order --
 *           **Evidencija** per occurrence whose sheet I may take or that has marks (`AttCanWrite` / `AttMarked`, the old chip's
 *           rule: the sheet AT ONCE, one tap, `klub-event-<e>-<d>-attendance`), **Sljedeći termin**, my roles' counts from
 *           GET /clubs/:id/today (**Upisi**, **Dužnici**, **Blagajna** for the roles KLUB_MENU gives it, **Obveze**), the rest
 *           a row each under Više; the secretary's debtor count a line to read; the week as rows (no target inside a row);
 *           **＋ Novi termin** a row after the week (`my.CanWriteAny`); **Moje grupe** (a coach, a team manager: each group a
 *           row → the roster); **Više › Što čeka upravu** (the board: every other line of the old cards, an inner level, the
 *           console's lines ↗); **Što je ovo?** (the old foot); a failed read a "Pokušajte ponovno" row.
 *   Termini the Evidencija tiles of its rows, the same rows for four weeks, **Grupa: Sve grupe** a row → **Koja grupa?** (an
 *           inner level, `Choice`s), ＋ Novi termin its bottom button.
 * Two reads, as before (no new call): GET /clubs/:id/events (Mine 1: a coach's and a team manager's groups, the board's all)
 * and, on Danas, GET /clubs/:id/today (counts only, never a name: no logged look, so both read again on the socket's bump
 * and on a pull). No medical or criminal-record data.
 */
/** What Termini opens: an occurrence, its attendance sheet, "＋ Novi termin" (Danas: the tabs' screenProps). */
type Opens = Pick<ScreenNavigationProps, 'onOpenEvent' | 'onOpenAttendance' | 'onOpenEventForm'>;
type KlubTodayScreenProps = ({ variant: 'today' } & ScreenNavigationProps) | ({ variant: 'list'; onClose: () => void } & Opens);

/** Danas' and Termini's own pages (inner levels: they live on the screen's data; Natrag, the swipe, Esc go back). */
type TodayPage = 'waiting' | 'group';

/** A tile's words and what it opens; drawn as a Tile, or as a Row under Više when it did not fit. */
interface TileParts {
    label: string;
    value?: string | null;
    tone?: Toned | null;
    context?: string | null;
    onPress: () => void;
    testID: string;
}

export default function KlubTodayScreen(props: KlubTodayScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useEventsService();
    const home = useHomeService();
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club?.ClubID ?? 0;
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const outbox = useAttendanceOutboxStore((s) => s.sheets);
    const isToday = props.variant === 'today';
    const today = isoDay(new Date());
    // Danas: today to the coming Sunday (on a Sunday: the next week too); Termini: four weeks
    const to = isToday ? addDays(today, weekdayOf(today) === 6 ? 7 : 6 - weekdayOf(today)) : addDays(today, 27);
    const [groupID, setGroupID] = useState(0);
    const [data, setData] = useState<ClubEventsAnswer | null>(null);
    const [parts, setParts] = useState<TodayAnswer | null>(null);
    const [error, setError] = useState<string | null>(null);
    /** Task 78: no connection, the kept answer shown (its time on the phone), or null (the answer is fresh). */
    const [keptMs, setKeptMs] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [page, setPage] = useState<TodayPage | null>(null);
    const { onOpenEvent, onOpenAttendance, onOpenEventForm } = props;
    // What only Danas opens (its role's tiles): the tabs' screenProps.
    const opens = props.variant === 'today' ? props : null;

    const load = useCallback(async () => {
        if (!clubID) { setLoading(false); return; }
        const r = await svc.clubList(clubID, today, to, { Mine: 1, GroupID: groupID });
        // Task 78: an answer is kept on the phone; with no connection the kept one is shown, saying from when (it said "retry").
        const cacheKey = todayCacheKey(clubID, today, to, groupID);
        const kept = r.unreachable ? useTodayCacheStore.getState().answers[cacheKey] : undefined;
        if (r.success && r.data) { setData(r.data); setError(null); setKeptMs(null); useTodayCacheStore.getState().remember(cacheKey, r.data, Date.now()); }
        else if (kept) { setData(kept.data); setError(null); setKeptMs(kept.at); }
        else setError(r.error ?? t('events.loadFailed'));
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, today, to, groupID]);
    // Danas only: what my roles get today (task 25's one call, GET /clubs/:id/today; a part a role may not see is absent).
    const loadParts = useCallback(async () => {
        if (!clubID || !isToday) return;
        const r = await home.today(clubID);
        setParts(r.success && r.data ? r.data : null);
        // home is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, isToday]);
    useEffect(() => { void load(); }, [load, bump]);
    useEffect(() => { void loadParts(); }, [loadParts, bump]);
    // Task 78: Danas, read online, takes today's sheets I may write and their check-in lists onto the phone (hooks/useOfflineDay).
    useOfflineDay(isToday && data ? offlineSheets(data.events, today) : [], keptMs === null);
    const refresh = async () => {
        setRefreshing(true);
        await Promise.all([load(), loadParts()]);
        setRefreshing(false);
    };
    const retry = () => { setError(null); setLoading(true); void load(); void loadParts(); };
    const closePage = () => setPage(null);

    const nowMs = Date.now();
    const rows = shownRows(data?.events ?? [], today, nowMs);
    const days = daysOf(rows);
    const byKey = (eventID: number, date: string) => rows.find((e) => e.EventID === eventID && e.OccurDate === date) ?? null;
    const view = isToday
        ? todayTiles({ rows, nowMs, parts, treasury: treasuryFor(rolesOf(club)) })
        : { tiles: listTiles(rows), more: [] as TodayTile[] };
    const lines = isToday ? waitingLines(parts, view.tiles) : [];
    const ob = obligationCounts(parts);
    const console_ = () => { void Linking.openURL(configEnv().web.srvUrl).catch(() => {}); };

    // ── words ────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const dayLabel = (day: string) => {
        const w = dayWord(day, today);
        if (w === 'today') return t('home.tile.today');
        if (w === 'tomorrow') return t('home.tile.tomorrow');
        return capital(w === 'week' ? new Date(`${day}T12:00:00`).toLocaleDateString(dateLocale(), { weekday: 'long' }) : dayTitle(day));
    };
    const titleOf = (e: ClubEventRow) => `${EVENT_KIND_ICON[e.Kind]} ${e.Title}`.trim();
    const countsOf = (e: ClubEventRow) => {
        const c = rsvpCounts(e);
        return c ? `✓ ${String(c.yes)} · ✗ ${String(c.no)} · ? ${String(c.pending)}` : null;
    };
    const countWords = (e: ClubEventRow) => {
        const c = rsvpCounts(e);
        return c ? t('events.counts', { yes: c.yes, no: c.no, pending: c.pending }) : null;
    };

    // ── the answer: today's count, the next one ──────────────────────────────────────────────────────────────────────────
    const answer = todayAnswer(rows, today, nowMs);
    const nextRow = answer.next ? byKey(answer.next.eventID, answer.next.date) : null;
    const nextWords = nextRow
        ? (answer.next?.isToday ? `${clockOf(nextRow.StartLocal)} · ${titleOf(nextRow)}`
            : t('klubToday.answerNext', { what: `${dayLabel(nextRow.StartLocal.slice(0, 10))} ${clockOf(nextRow.StartLocal)} · ${titleOf(nextRow)}` }))
        : null;

    // ── the tiles (Danas' and Termini's Evidencija; Danas' counts of my roles) ─────────────────────────────────────────────
    const partsOf = (x: TodayTile): TileParts | null => {
        switch (x.kind) {
            case 'attendance': {
                const e = byKey(x.eventID, x.date);
                if (!e) return null;
                const v = sheetValue(e, pendingCount(outbox[sheetKey(e.EventID, e.OccurDate)]));
                const value = v.of === null && v.marked === 0 ? t('klubToday.sheetNotTaken') : t('klubToday.sheetOf', { n: v.marked, of: v.of ?? 0 });
                return {
                    label: t('attendance.chipTake'),
                    value: v.unsent ? null : value,
                    tone: v.unsent ? { kind: 'warn', word: `${value} · ${t('attendance.unsentTag')}` } : null,
                    context: `${titleOf(e)} · ${clockOf(e.StartLocal)}`,
                    onPress: () => onOpenAttendance(e.EventID, e.OccurDate),
                    testID: `klub-event-${String(e.EventID)}-${e.OccurDate}-attendance`,
                };
            }
            case 'next': {
                const e = byKey(x.eventID, x.date);
                if (!e) return null;
                return {
                    label: t('klubToday.nextTile'),
                    value: `${dayLabel(e.StartLocal.slice(0, 10))} ${clockOf(e.StartLocal)}`,
                    context: [titleOf(e), countsOf(e)].filter(Boolean).join(' · '),
                    onPress: () => onOpenEvent(e.EventID, e.OccurDate),
                    testID: 'klub-today-next',
                };
            }
            case 'signups':
                return { label: t('klubMenu.signups'), value: t('klubToday.signupsValue', { n: x.n }), onPress: () => opens?.onOpenSignups(), testID: 'klub-today-signups' };
            case 'debtors':
                return {
                    label: t('klubMenu.debtors'), value: String(x.n),
                    context: parts?.debtors?.OverdueCents != null ? t('klubToday.overdue', { amount: money(parts.debtors.OverdueCents) }) : null,
                    onPress: () => opens?.onOpenDebtors(), testID: 'klub-today-debtors',
                };
            case 'treasury':
                return { label: t('klubMenu.cash'), value: t('klubToday.quickEntry'), onPress: () => opens?.onOpenTreasury(), testID: 'klub-today-treasury' };
            case 'obligations':
                return {
                    label: t('klubMenu.duties'),
                    value: ob && ob.overdue > 0 ? null : t('klubToday.openValue', { n: ob?.open ?? 0 }),
                    tone: ob && ob.overdue > 0 ? { kind: 'bad', word: t('klubToday.lateValue', { n: ob.overdue }) } : null,
                    context: ob ? t('klubToday.obligationsLine', { n: ob.open, soon: ob.soon, late: ob.overdue }) : null,
                    onPress: () => opens?.onOpenObligations(),
                    testID: 'klub-today-obligations-open',
                };
        }
    };
    const asTile = (p: TileParts, key: string) => (
        <Tile key={key} label={p.label} value={p.value} tone={p.tone} context={p.context} onPress={p.onPress} testID={p.testID} />
    );
    const asRow = (p: TileParts, key: string) => (
        <Row key={key} title={p.label} value={p.tone?.word ?? p.value} valueTone={p.tone?.kind ?? null} valueWrap line={p.context} wrap
            onPress={p.onPress} testID={p.testID} />
    );

    // ── an occurrence: one row (≥ 56 pt), → Termin; no target inside it ─────────────────────────────────────────────────────
    const occurrenceRow = (e: ClubEventRow) => {
        const id = `klub-event-${String(e.EventID)}-${e.OccurDate}`;
        const cancelled = Number(e.Cancelled) === 1;
        const where = [e.GroupNames, e.Place].filter(Boolean).join(' · ');
        const line = [[titleOf(e), where].filter(Boolean).join(' · '), !cancelled && Number(e.Changed) === 1 ? t('events.changed') : null].filter(Boolean).join('\n');
        const cancelWords = cancelled ? t('events.cancelledBecause', { reason: e.CancelReason || '—' }) : null;
        const time = timeRange(e.StartLocal, e.EndLocal);
        return (
            <Row key={id} title={time} line={line} wrap
                value={cancelWords ?? countsOf(e)} valueTone={cancelled ? 'bad' : null} valueWrap={cancelled}
                accessibilityLabel={[time, line.replace('\n', ', '), cancelWords ?? countWords(e)].filter(Boolean).join(', ')}
                onPress={() => onOpenEvent(e.EventID, e.OccurDate)} testID={id} />
        );
    };

    const week = (
        <>
            {loading && !data ? <ActivityIndicator style={styles.loading} /> : null}
            {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={retry} testID="klub-events-error" /> : null}
            {keptMs !== null ? (
                <Text style={[styles.empty, { color: toneColors(colors, 'warn').text }]} accessibilityLiveRegion="polite" testID="klub-today-offline">
                    {t(keptAt(keptMs, Date.now()).key, { at: keptAt(keptMs, Date.now()).at })}
                </Text>
            ) : null}
            {data && rows.length === 0 ? (
                <Text style={styles.empty} testID="klub-events-empty">{isToday ? t('events.noneThisWeek') : t('events.noneSoon')}</Text>
            ) : null}
            {days.map(({ day, rows: list }) => (
                <View key={day} style={[styles.group, { gap: sizes.gap }]} testID={`klub-events-day-${day}`}>
                    <Text style={[styles.day, day === today && styles.today]} accessibilityRole="header">
                        {day === today ? t('events.todayHeading') : capital(dayHeading(day))}
                    </Text>
                    {list.map(occurrenceRow)}
                </View>
            ))}
        </>
    );
    const tiles = view.tiles.map((x) => {
        const p = partsOf(x);
        return p ? asTile(p, todayTileKey(x)) : null;
    });

    // ── Termini (☰ › Termini, a pushed page) ─────────────────────────────────────────────────────────────────────────────
    if (props.variant === 'list') {
        const groups = [{ GroupID: 0, Name: t('events.allGroups') }, ...(data?.groups ?? []).filter((g) => data?.my.IsBoard || g.Mine)];
        const groupName = groups.find((g) => g.GroupID === groupID)?.Name ?? t('events.allGroups');
        const listLevel = (
            <View style={styles.container} testID="klub-events-screen">
                <Page
                    header={(
                        <>
                            <ScreenHeader title={t('events.listTitle')} back={{ label: t('common.back'), onPress: props.onClose }} />
                            <KlubBar />
                        </>
                    )}
                    refreshing={refreshing}
                    onRefresh={() => void refresh()}
                    bottom={data?.my.CanWriteAny ? <BottomButton label={`＋ ${t('events.new')}`} onPress={() => onOpenEventForm()} testID="klub-event-new" /> : null}
                >
                    {(data?.groups.length ?? 0) > 1 ? (
                        <Row title={t('klubToday.groupRow', { name: groupName })} onPress={() => setPage('group')} testID="klub-events-group" />
                    ) : null}
                    {tiles.length > 0 ? <View style={[styles.group, { gap: sizes.gap }]} testID="klub-events-sheets">{tiles}</View> : null}
                    {week}
                </Page>
            </View>
        );
        return (
            <SwipeBackWrapper parent={listLevel} onBack={closePage}>
                {page === 'group' ? (
                    <View style={styles.container} testID="klub-events-groups">
                        <Page header={<ScreenHeader title={t('events.listTitle')} back={{ label: t('common.back'), onPress: closePage }} />}>
                            <Text style={styles.question} accessibilityRole="header">{t('klubToday.whichGroup')}</Text>
                            {groups.map((g) => (
                                <Choice key={g.GroupID} label={g.Name} chosen={groupID === g.GroupID}
                                    onPress={() => { setGroupID(g.GroupID); closePage(); }} testID={`klub-events-group-${String(g.GroupID)}`} />
                            ))}
                        </Page>
                    </View>
                ) : null}
            </SwipeBackWrapper>
        );
    }

    // ── Danas (the "Klub" tab) ───────────────────────────────────────────────────────────────────────────────────────────
    const nav = props;
    const headerActions: HeaderNavAction[] = [
        { key: 'help', label: t('menu.headerHelp'), icon: '❓' },
        { key: 'alerts', label: t('home.headerAlerts'), icon: '🔔' },
    ];
    const secretaryDebtors = debtorsFact(parts);
    const groupsMine = myGroups(parts);

    const todayLevel = (
        <View style={styles.container} testID="tab-today">
            <Page
                header={(
                    <>
                        <AppHeaderNav title={t('nav.tabToday')} actions={headerActions} onActionPress={(key) => { if (key === 'alerts') nav.onOpenAlerts(); if (key === 'help') nav.onOpenHelp(); }} />
                        <KlubBar onOpenClubs={nav.onOpenClubs} />
                    </>
                )}
                inTab
                refreshing={refreshing}
                onRefresh={() => void refresh()}
            >
                {data ? (
                    <PageAnswer value={answer.today > 0 ? t(answerKey(answer.today), { n: answer.today }) : t('klubToday.answerNone')} line={nextWords}
                        testID="klub-today-answer" />
                ) : null}

                {tiles.length > 0 || secretaryDebtors !== null ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="klub-today-cards">
                        {tiles}
                        {/* The secretary's debtor count: a line to read, no target (as before; no amount was sent). */}
                        {secretaryDebtors !== null ? <Facts items={[[t('klubMenu.debtors'), String(secretaryDebtors)]]} testID="klub-today-debtors" /> : null}
                    </View>
                ) : null}

                {week}

                {data?.my.CanWriteAny ? <Row title={`＋ ${t('events.new')}`} onPress={() => onOpenEventForm()} testID="klub-event-new" /> : null}

                {groupsMine.length > 0 ? (
                    <View style={styles.group} testID="klub-today-groups">
                        <MoreGroup title={t('klubToday.groups')}>
                            {groupsMine.map((g) => (
                                <Row key={g.GroupID} title={g.Name} value={t('klubToday.members', { n: g.Members })}
                                    onPress={() => nav.onOpenGroup(g.GroupID)} testID={`klub-today-group-${String(g.GroupID)}`} />
                            ))}
                        </MoreGroup>
                    </View>
                ) : null}

                <MoreGroup>
                    {view.more.map((x) => {
                        const p = partsOf(x);
                        return p ? asRow(p, todayTileKey(x)) : null;
                    })}
                    {lines.length > 0 ? <Row title={t('klubToday.waitingTitle')} onPress={() => setPage('waiting')} testID="klub-today-waiting" /> : null}
                </MoreGroup>

                <WhatIsRow name="nav.tabToday" texts={['events.todayFoot']} onOpenWhatIs={nav.onOpenWhatIs} onOpenHelp={nav.onOpenHelp} testID="klub-today-what-is" />
            </Page>
            <AppFooterNav activeKey={nav.activeTab} onTabPress={(key) => nav.onTabPress(key as TabName)} />
        </View>
    );

    // Što čeka upravu: every other line of the old cards, each for whom it showed and opening what it opened.
    const waitingLine = (l: WaitingLine) => {
        switch (l.kind) {
            case 'signups':
                return <Row key={l.kind} title={t('klubToday.signups', { n: l.n })} onPress={() => nav.onOpenSignups()} testID="klub-today-signups" />;
            case 'requests':
                return <Row key={l.kind} title={t('klubToday.requests', { n: l.n })} external onPress={console_} testID="klub-today-requests" />;
            case 'proposals':
                return <Row key={l.kind} title={t('klubToday.proposals', { n: l.n })} external onPress={console_} testID="klub-today-proposals" />;
            case 'debtors':
                return (
                    <Row key={l.kind} title={t('klubToday.debtors', { n: l.n, amount: money(parts?.debtors?.OverdueCents ?? 0) })} wrap
                        onPress={() => nav.onOpenDebtors()} testID="klub-today-debtors" />
                );
            case 'statement': {
                const words = l.state === 'noAccount' ? t('klubToday.noAccount') : l.state === 'none' ? t('klubToday.noStatement') : t('klubToday.lastStatement', { n: l.days });
                return (
                    <Row key={l.kind} title={words} wrap external value={l.late ? t('klubToday.statementLate') : null} valueTone={l.late ? 'bad' : null} valueWrap
                        onPress={console_} testID="klub-today-statement" />
                );
            }
            case 'lines':
                return <Row key={l.kind} title={t('klubToday.linesWaiting', { n: l.n })} wrap external onPress={console_} testID="klub-today-lines" />;
            case 'run': {
                const run = parts?.lastRun;
                if (!run) return null;
                const status = t(run.Status === 'issued' ? 'klubToday.runIssued' : 'klubToday.runDraft');
                return <Facts key={l.kind} items={[[t('klubToday.lastRunLabel'), `${run.Period} · ${status}`]]} testID="klub-today-run" />;
            }
            case 'obligations': {
                const late: ToneKind | null = ob && ob.overdue > 0 ? 'bad' : null;
                return (
                    <Row key={l.kind} wrap
                        title={!ob || ob.open === 0 ? t('klubToday.obligationsNone') : t('klubToday.obligationsLine', { n: ob.open, soon: ob.soon, late: ob.overdue })}
                        value={late && ob ? t('klubToday.lateValue', { n: ob.overdue }) : null} valueTone={late}
                        onPress={() => nav.onOpenObligations()} testID="klub-today-waiting-obligations" />
                );
            }
        }
    };

    const waitingPage = (
        <View style={styles.container} testID="klub-today-waiting-page">
            <Page header={<ScreenHeader title={t('klubToday.waitingTitle')} back={{ label: t('common.back'), onPress: closePage }} />}
                refreshing={refreshing} onRefresh={() => void refresh()}>
                {lines.map(waitingLine)}
            </Page>
        </View>
    );

    // Što čeka upravu is an inner level of Danas: the swipe, Android's back, Esc and VoiceOver's Z go back to Danas.
    return (
        <SwipeBackWrapper parent={todayLevel} onBack={closePage}>
            {page ? <View style={styles.container} onAccessibilityEscape={closePage}>{waitingPage}</View> : null}
        </SwipeBackWrapper>
    );
}

// Task 50: Danas and Termini on the one-hand blocks. The fonts at Srednja: useThemedStyles scales them; every height and gap
// is the blocks' own (useSizes), none here. Words in textSecondary, never textMuted.
const makeStyles = (c: AppColors, mode: ThemeMode) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    // A day's heading ("Srijeda, 9. prosinca"); today's "Danas" in the blue words, the word itself saying it.
    day: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '700', color: c.textSecondary, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    today: { color: linkColor(c, mode) },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, textAlign: 'center', marginTop: spacing.lg, marginHorizontal: spacing.xs },
    // Koja grupa?: the page's one question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
