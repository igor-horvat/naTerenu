import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { useOnTopAgain } from '../../hooks/useOnTopAgain';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useNotificationsService, type NotificationItem } from '../../services/notificationsService';
import { useAppNavigationStore } from '../../stores/useAppNavigationStore';
import { alertTarget, type AlertTarget } from '../../utils/alertTarget';
import {
    afterDelete, alertAnswer, alertLevelsBack, alertRow, alertsState, isUnread, readAllReason, swipeButtonWidth, swipeRevealWidth,
    unreadCountOf, withAllRead, without, withRead, type AlertLevel,
} from '../../utils/alertsView';
import { dateLocale } from '../../utils/dateLocale';
import { reduceMotion } from '../../utils/reduceMotion';
import { makeStyles } from './styles';

/**
 * ☰ › OBAVIJESTI and the headers' 🔔 (`alerts`, `/obavijesti`; everyone signed in): the account's alerts, newest first, from
 * the API's `notifications` module (the socket's `notification:new` and a push bring new ones; this reads the list). It sets
 * the app's unread count (the 🔔's badge and Izbornik's "Nepročitano: n"), as hooks/useNotificationPolling does.
 *
 * **Task 64 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", Appendix A.35 items 317–321; its
 * rules utils/alertsView.ts, where an alert opens utils/alertTarget.ts): the root `alerts-screen`; ‹ Natrag, "Obavijesti", pull;
 * EACH ALERT A ROW (`alert-row-<id>`: the kind, the message, the age, "Novo" in words while unread: it was a blue dot) → **the
 * alert's page** (`alert-page-<id>`: the kind and its state as the answer `alert-answer`, the whole text `alert-text`, **Otvori**
 * the bottom button `alert-open` for every kind the push opens -- the same table as App.tsx's `onPushOpened`, so
 * club_request_refused, medical_digest and coach_proposal_decided open from here too --, **Označi kao pročitano** `alert-mark-read`
 * while unread, **Više › Obriši** `alert-delete` → the question on the page `alert-delete-ask` with Odustani `alert-delete-no` ·
 * Obriši `alert-delete-ok`: it deleted at once); **Označi sve pročitanim** the bottom button (`alerts-read-all`, off with nothing
 * unread and saying so: it was the top bar's words); the swipe to the left stays a shortcut (R13: Pročitano at once,
 * `alert-swipe-read-<id>`; Obriši to the same question, `alert-swipe-delete-<id>`); a failed read a retry row (`alerts-error`) that
 * leaves the badge as it was (it said "Još nema obavijesti." and set the badges to 0); "Još nema obavijesti." (`alerts-empty`) only
 * when the API sent none; on top again it reads quietly (`useOnTopAgain`).
 */
interface AlertsScreenProps {
    onClose: () => void;
    /** Otvori: where the alert's kind opens (utils/alertTarget.ts, the push's table), through AppContent. */
    onOpenAlertTarget: (target: AlertTarget) => void;
}

/** One alert's row with its swipe: a shortcut to Pročitano and Obriši, both also on the alert's page (R13). */
function AlertSwipeRow({ item, now, revealed, onReveal, onOpen, onMarkRead, onDelete }: {
    item: NotificationItem;
    now: number;
    revealed: boolean;
    onReveal: (id: number | null) => void;
    onOpen: () => void;
    onMarkRead: () => void;
    onDelete: () => void;
}) {
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const unread = isUnread(item);
    const reveal = swipeRevealWidth(sizes.heights.row, unread);
    const translateX = useRef(new Animated.Value(0)).current;
    const xRef = useRef(0);
    const revealedRef = useRef(revealed);
    const revealRef = useRef(reveal);
    useEffect(() => { revealedRef.current = revealed; }, [revealed]);
    useEffect(() => { revealRef.current = reveal; }, [reveal]);

    // A slide reads Reduce Motion: with it on, the row is put where it goes at once.
    const settle = useCallback((to: number) => {
        if (reduceMotion()) { translateX.setValue(to); xRef.current = to; return; }
        Animated.spring(translateX, { toValue: to, useNativeDriver: Platform.OS !== 'web', bounciness: 0 }).start(() => { xRef.current = to; });
    }, [translateX]);

    // Another row opened (or this one was used): this one closes.
    useEffect(() => { if (!revealed) settle(0); }, [revealed, settle]);

    const pan = useMemo(() => PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy) && Math.abs(g.dx) > 8,
        onPanResponderGrant: () => { translateX.stopAnimation(); },
        onPanResponderMove: (_, g) => {
            const base = revealedRef.current ? -revealRef.current : 0;
            const next = Math.max(-revealRef.current, Math.min(12, base + g.dx));
            translateX.setValue(next);
            xRef.current = next;
        },
        onPanResponderRelease: () => {
            if (xRef.current < -(revealRef.current / 2)) { settle(-revealRef.current); onReveal(item.NotificationID); } else { settle(0); onReveal(null); }
        },
        onPanResponderTerminate: () => { settle(0); },
    }), [item.NotificationID, onReveal, settle, translateX]);

    const row = alertRow(item, now, t);
    const button = { width: swipeButtonWidth(sizes.heights.row) };
    return (
        <View style={styles.swipe}>
            {/* The buttons show only while the row is moved: at rest none of their colour shows at the row's round corners. */}
            <Animated.View
                style={[StyleSheet.absoluteFill, styles.swipePanel, { opacity: translateX.interpolate({ inputRange: [-1, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }]}
                importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
                accessibilityElementsHidden={!revealed}
            >
                {unread ? (
                    <Pressable style={[styles.swipeButton, styles.swipeRead, button]} onPress={() => { onReveal(null); onMarkRead(); }}
                        accessibilityRole="button" accessibilityLabel={t('alerts.markRead')} testID={`alert-swipe-read-${item.NotificationID}`}>
                        <Text style={styles.swipeGlyph} accessible={false}>✓</Text>
                        <Text style={styles.swipeWord} numberOfLines={1} adjustsFontSizeToFit>{t('alerts.actionRead')}</Text>
                    </Pressable>
                ) : null}
                <Pressable style={[styles.swipeButton, styles.swipeDelete, button]} onPress={() => { onReveal(null); onDelete(); }}
                    accessibilityRole="button" accessibilityLabel={t('alerts.delete')} testID={`alert-swipe-delete-${item.NotificationID}`}>
                    <Text style={styles.swipeGlyph} accessible={false}>✕</Text>
                    <Text style={styles.swipeWord} numberOfLines={1} adjustsFontSizeToFit>{t('alerts.delete')}</Text>
                </Pressable>
            </Animated.View>
            <Animated.View style={{ transform: [{ translateX }] }} {...pan.panHandlers}>
                <Row title={row.title} line={row.line} value={row.value} valueLine={row.valueLine} strong={row.strong}
                    onPress={() => { onReveal(null); onOpen(); }} testID={`alert-row-${item.NotificationID}`} />
            </Animated.View>
        </View>
    );
}

export default function AlertsScreen({ onClose, onOpenAlertTarget }: AlertsScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation('app');
    const { getNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification } = useNotificationsService();
    const { setUnreadNotificationsCount } = useAppNavigationStore();
    // null until the first read answers (a spinner), or after it failed (a retry row): never an empty list that lies.
    const [list, setList] = useState<NotificationItem[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);
    const [revealedId, setRevealedId] = useState<number | null>(null);
    const [levels, setLevels] = useState<AlertLevel[]>([]);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await getNotifications();
        if (res.success && Array.isArray(res.data)) { setList(res.data); setLoadError(null); } else setLoadError(res.error ?? t('alerts.loadFailed'));
        // The service's functions are new at every render: read on opening, a pull and the retry only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    // On top again after the screen an alert opened: Alerts stayed mounted under it (task 40, weAndMe's 41), so the list is where
    // it was left. What came in meanwhile is read in quietly: no spinner, the list stays put, a failure says nothing.
    useOnTopAgain(() => {
        void getNotifications().then((res) => {
            if (res.success && Array.isArray(res.data)) { setList(res.data); setLoadError(null); }
        });
    });

    const onRefresh = async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    // The 🔔's and Izbornik's count, from a list that was read: a failed read leaves the badge as it was.
    const unread = unreadCountOf(list);
    useEffect(() => {
        if (unread !== null) setUnreadNotificationsCount(unread);
    }, [unread, setUnreadNotificationsCount]);

    // The API's answer to a read is not waited on for the list, as before (the next read says what the server has).
    const markRead = (id: number) => {
        setList((l) => (l ? withRead(l, id) : l));
        void markNotificationRead(id);
    };
    const markAll = async () => {
        setMarkingAll(true);
        await markAllNotificationsRead();
        setList((l) => (l ? withAllRead(l) : l));
        setMarkingAll(false);
    };
    const remove = async (id: number) => {
        if (deleting) return;
        setDeleting(true); setDeleteError(null);
        const res = await deleteNotification(id);
        setDeleting(false);
        if (!res.success) { setDeleteError(res.error ?? t('alerts.deleteFailed')); return; }
        setList((l) => (l ? without(l, id) : l));
        setLevels((ls) => afterDelete(ls, id));
    };
    /** Otvori: marks it read (as a tap on it did) and opens where the push opens it. */
    const open = (item: NotificationItem, target: AlertTarget) => {
        if (isUnread(item)) markRead(item.NotificationID);
        onOpenAlertTarget(target);
    };

    const back = () => {
        const b = alertLevelsBack(levels);
        if (b === 'close') onClose(); else { setDeleteError(null); setLevels(b); }
    };
    const push = (l: AlertLevel) => { setDeleteError(null); setLevels((ls) => [...ls, l]); };
    const header = (onBack: () => void, title = t('alerts.title')) => <ScreenHeader title={title} back={{ label: t('alerts.back'), onPress: onBack }} />;
    // The month in words: "9. prosinca 2026. u 09:54", "December 9, 2026 at 09:54 AM" (a numeric date reads month-first in English).
    const when = (iso: string): string => {
        const d = new Date(iso);
        return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    };
    const now = Date.now();
    const state = alertsState(list, !!loadError);
    const allReadReason = readAllReason(list);

    // ── The list ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    const listLevel = (
        <View style={styles.container}>
            <Page
                header={header(onClose)}
                refreshing={refreshing}
                onRefresh={() => { void onRefresh(); }}
                bottom={state === 'list' ? (
                    <BottomButton label={t('alerts.readAll')} disabled={!!allReadReason} reason={allReadReason ? t(allReadReason) : null} busy={markingAll}
                        onPress={() => { void markAll(); }} testID="alerts-read-all" />
                ) : null}
                testID="alerts-screen"
            >
                {state === 'loading' ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => { void load(); }} testID="alerts-error" /> : null}
                {state === 'empty' ? <Text style={styles.line} testID="alerts-empty">{t('alerts.emptyList')}</Text> : null}
                {(list ?? []).map((n) => (
                    <AlertSwipeRow key={n.NotificationID} item={n} now={now} revealed={revealedId === n.NotificationID} onReveal={setRevealedId}
                        onOpen={() => push({ kind: 'alert', id: n.NotificationID })}
                        onMarkRead={() => markRead(n.NotificationID)}
                        onDelete={() => push({ kind: 'delete', id: n.NotificationID })} />
                ))}
            </Page>
        </View>
    );

    // ── An alert's page ───────────────────────────────────────────────────────────────────────────────────────────────────
    const alertLevel = (id: number) => {
        const item = list?.find((n) => n.NotificationID === id) ?? null;
        const target = item ? alertTarget(item.Type, item.RefID) : null;
        const answer = item ? alertAnswer(item, when(item.DateLC), t) : null;
        return (
            <View style={styles.container}>
                <Page header={header(back, t('alerts.alertTitle'))}
                    bottom={item && target ? <BottomButton label={t('alerts.open')} onPress={() => open(item, target)} testID="alert-open" /> : null}
                    testID={`alert-page-${id}`}>
                    {answer ? <PageAnswer value={answer.value} line={answer.line} testID="alert-answer" /> : null}
                    {item ? <Text style={styles.body} selectable testID="alert-text">{item.Message}</Text> : null}
                    {item && isUnread(item) ? <Row title={t('alerts.markRead')} chevron={false} onPress={() => markRead(id)} testID="alert-mark-read" /> : null}
                    {item ? (
                        <MoreGroup>
                            <Row title={t('alerts.delete')} danger onPress={() => push({ kind: 'delete', id })} testID="alert-delete" />
                        </MoreGroup>
                    ) : null}
                </Page>
            </View>
        );
    };

    // ── Obriši, asked on the page (it deleted at once) ─────────────────────────────────────────────────────────────────────
    const deleteLevel = (id: number) => (
        <Ask header={{ title: t('alerts.alertTitle'), back: { label: t('alerts.back'), onPress: back } }}
            question={t('alerts.deleteAsk')} body={t('alerts.deleteAskBody')} error={deleteError}
            actions={[
                { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'alert-delete-no' },
                { label: t('alerts.delete'), look: 'danger', busy: deleting, onPress: () => { void remove(id); }, testID: 'alert-delete-ok' },
            ]}
            testID="alert-delete-ask" />
    );

    const levelOf = (l: AlertLevel): React.ReactNode => (l.kind === 'alert' ? alertLevel(l.id) : deleteLevel(l.id));
    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container}>
            <SwipeBackWrapper parent={listLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
