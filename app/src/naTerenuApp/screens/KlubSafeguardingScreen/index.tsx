import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
    CHAT_LIMITS, chatKeptPhotoPath, chatReportPhotoPath, useChatService, type ChatConcern, type ChatKeptCopy, type ChatReport, type Safeguarding,
} from '@library/services/chatService';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { PrivateImage } from '../../components/PrivateImage';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { levelBack } from '../../utils/announcementView';
import { dateLocale } from '../../utils/dateLocale';
import {
    safeguardingAnswer, safeguardingConcernRow, safeguardingHandleReason, safeguardingKeptReason, safeguardingKeptRow, safeguardingLists, safeguardingOpenRow,
    safeguardingReportRow, safeguardingStartLevels, safeguardingState, type SafeguardingLevel, type SafeguardingList,
} from '../../utils/safeguardingView';
import { toneColors } from '../../utils/tone';
import { KIND_KEY } from '../MessagesScreen/messagesModel';
import { makeStyles } from './styles';

/**
 * "Klub" ☰ › "ZAŠTITA DJECE" (PLAN §4.9 rules 7, 8, 10; task 18), for the club's SAFEGUARDING CONTACT and its PRESIDENTS
 * (anybody else gets the API's sentence: 117839) -- our admin never (rule 9):
 *   * REPORTED MESSAGES: each with the copy kept at the moment of the report, even when the message was deleted since
 *     (rule 7); "Riješeno" with a note;
 *   * CONCERNS sent from ☰ (rule 10), with "Riješeno";
 *   * THE 90-DAY COPIES of messages deleted in conversations with minors -- THE CONTACT ONLY, and each opens ONLY THROUGH A
 *     LOGGED REQUEST WITH A REASON (rule 8): the list carries no text; "Otvori" asks why, the API writes the request, then
 *     shows the text. The president sees the log of openings (who, when, why), never the copies.
 * Opened from an alert (chat_report / chat_concern) the screen goes straight to that report or concern (its list under it).
 *
 * **Task 63 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.31 items 287–291; its rules
 * utils/safeguardingView.ts): the root `klub-safeguarding-screen`; the club bar; THE ANSWER (`safeguarding-answer`: what is open,
 * the info as its line); the four lists as ROWS (`safeguarding-list-<reports|concerns|kept|opens>`) → their pages
 * (`safeguarding-<list>-page`) with a row per item (`safeguarding-report-row-<id>`, `-concern-row-<id>`, `-kept-row-<id>`; the
 * openings `safeguarding-open-<id>`); a report's / a concern's page (`safeguarding-report-<id>`, `safeguarding-concern-<id>`: it had a
 * 23 pt "‹ Natrag na popis"; the page's own ‹ Natrag now) with **Što je učinjeno** a row (`safeguarding-note-row`) → typed
 * (`safeguarding-note`) and **Označi kao riješeno** at the bottom (`safeguarding-handle`), off with its reason, ASKING ON THE PAGE
 * (`safeguarding-handle-ask`, `-ok`, `-no`: it was unasked); a kept copy's page (`safeguarding-kept-<id>`): the reason typed
 * (`safeguarding-reason`) and **Otvori kopiju (zabilježit će se)** at the bottom (`safeguarding-open`; the page is its question), then
 * the text (`safeguarding-kept-body`). No active club or a failed read is a row (`safeguarding-no-club`, `safeguarding-error` with
 * its retry), never a spinner forever. The reads as before: on opening, on the socket's bump, after a decision or an opening.
 */
interface KlubSafeguardingScreenProps {
    onClose: () => void;
    reportID?: number;
    concernID?: number;
}

export default function KlubSafeguardingScreen({ onClose, reportID, concernID }: KlubSafeguardingScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const chat = useChatService();
    const activeClubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const bump = useRealtimeStore((s) => s.bumpCounter);
    // the club a report / concern opened from an alert belongs to; else the active club (read when it arrives)
    const [pickedClub, setClubID] = useState(0);
    const clubID = pickedClub || activeClubID;
    const [data, setData] = useState<Safeguarding | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [levels, setLevels] = useState<SafeguardingLevel[]>(() => safeguardingStartLevels(reportID, concernID));
    const [report, setReport] = useState<ChatReport | null>(null);
    const [concern, setConcern] = useState<ChatConcern | null>(null);
    const [itemError, setItemError] = useState<string | null>(null);
    const [kept, setKept] = useState<ChatKeptCopy | null>(null);
    const [reason, setReason] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        const res = await chat.safeguarding(clubID);
        if (res.success && res.data) { setData(res.data); setError(null); } else { setData(null); setError(res.error ?? t('chat.loadFailed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load, bump]);

    // What is open: a report or a concern loads when its page opens; a kept copy waits for the reason.
    const item = [...levels].reverse().find((l) => l.kind === 'report' || l.kind === 'concern' || l.kind === 'kept') ?? null;
    const itemKey = item && 'id' in item ? `${item.kind}:${String(item.id)}` : '';
    const loadItem = useCallback(() => {
        setReport(null); setConcern(null); setKept(null); setReason(''); setNote(''); setItemError(null); setActionError(null);
        if (item?.kind === 'report') {
            void chat.report(item.id).then((res) => {
                if (res.success && res.data) { setReport(res.data); if (res.data.report.ClubID !== clubID) setClubID(res.data.report.ClubID); } else setItemError(res.error ?? t('chat.loadFailed'));
            });
        } else if (item?.kind === 'concern') {
            void chat.concernGet(item.id).then((res) => {
                if (res.success && res.data) { setConcern(res.data); if (res.data.concern.ClubID !== clubID) setClubID(res.data.concern.ClubID); } else setItemError(res.error ?? t('chat.loadFailed'));
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [itemKey]);
    useEffect(() => { loadItem(); }, [loadItem]);

    const when = (v: string | null | undefined): string => (v ? new Date(v).toLocaleString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
    const back = () => {
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const push = (l: SafeguardingLevel) => setLevels((ls) => [...ls, l]);
    /** Back to the list under the item (after Označi kao riješeno). */
    const toList = () => setLevels((ls) => ls.slice(0, Math.max(0, ls.findIndex((l) => l.kind === 'report' || l.kind === 'concern'))));

    const openKept = async () => {
        if (item?.kind !== 'kept' || busy) return;
        setBusy(true); setActionError(null);
        const res = await chat.keptOpen(item.id, reason.trim());
        setBusy(false);
        if (res.success && res.data) { setKept(res.data); void load(); } else setActionError(res.error ?? t('chat.saveFailed'));
    };
    const handle = async () => {
        if (!item || (item.kind !== 'report' && item.kind !== 'concern') || busy || note.trim().length < CHAT_LIMITS.handleMin) return;
        setBusy(true); setActionError(null);
        const res = item.kind === 'report' ? await chat.reportHandle(item.id, note.trim()) : await chat.concernHandle(item.id, note.trim());
        setBusy(false);
        if (!res.success) { setActionError(res.error ?? t('chat.saveFailed')); return; }
        toList();
        void load();
    };

    const header = (onBack: () => void) => <ScreenHeader title={t('safeguarding.title')} back={{ label: t('chat.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e
        ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text> : null);
    const photo = { width: sizes.heights.tile * 1.4, height: sizes.heights.tile * 1.4 };

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const answer = data ? safeguardingAnswer(data, t) : null;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>}>
                {!clubID ? <Row title={t('klub.noClub')} chevron={false} onPress={() => { void load(); }} testID="safeguarding-no-club" /> : null}
                {clubID && !data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="safeguarding-error" /> : null}
                {answer ? <PageAnswer value={answer.value} line={answer.line} testID="safeguarding-answer" /> : null}
                {data ? (
                    <View style={[styles.group, { gap: sizes.gap }]}>
                        {safeguardingLists(data, t).map((l) => (
                            <Row key={l.list} title={l.title} line={l.line} value={l.value} valueTone={l.tone} onPress={() => push({ kind: 'list', list: l.list })}
                                testID={`safeguarding-list-${l.list}`} />
                        ))}
                    </View>
                ) : null}
            </Page>
        </View>
    );

    // ── A list's page ─────────────────────────────────────────────────────────────────────────────────────────────────────
    const listLevel = (list: SafeguardingList) => {
        const d = data;
        let body: React.ReactNode = null;
        if (d && list === 'reports') {
            body = d.reports.map((r) => {
                const v = safeguardingReportRow(r, t, when, KIND_KEY);
                return <Row key={r.ReportID} title={v.title} line={v.line} wrap value={v.value} valueTone={v.tone} onPress={() => push({ kind: 'report', id: r.ReportID })} testID={`safeguarding-report-row-${r.ReportID}`} />;
            });
        } else if (d && list === 'concerns') {
            body = d.concerns.map((k) => {
                const v = safeguardingConcernRow(k, t, when);
                return <Row key={k.ConcernID} title={v.title} line={v.line} value={v.value} valueTone={v.tone} onPress={() => push({ kind: 'concern', id: k.ConcernID })} testID={`safeguarding-concern-row-${k.ConcernID}`} />;
            });
        } else if (d && list === 'kept') {
            body = d.kept.map((k) => {
                const v = safeguardingKeptRow(k, t, when, KIND_KEY);
                return <Row key={k.KeptID} title={v.title} line={v.line} wrap onPress={() => push({ kind: 'kept', id: k.KeptID })} testID={`safeguarding-kept-row-${k.KeptID}`} />;
            });
        } else if (d && list === 'opens') {
            body = <Facts items={d.opens.map((o) => { const v = safeguardingOpenRow(o, when); return [v.title, v.line, null, `safeguarding-open-${o.OpenID}`] as const; })} />;
        }
        const n = d ? (list === 'reports' ? d.reports.length : list === 'concerns' ? d.concerns.length : list === 'kept' ? d.kept.length : d.opens.length) : 0;
        return (
            <View style={styles.container}>
                <Page header={header(back)} testID={`safeguarding-${list}-page`}>
                    <PageAnswer value={t(`safeguarding.${list}`)} line={list === 'kept' ? t('safeguarding.keptHint') : null} />
                    {d && n === 0 ? <Text style={styles.line}>{t('safeguarding.none')}</Text> : null}
                    <View style={[styles.group, { gap: sizes.gap }]}>{body}</View>
                </Page>
            </View>
        );
    };

    // ── A report's or a concern's page ────────────────────────────────────────────────────────────────────────────────────
    const itemLevel = (l: { kind: 'report' | 'concern'; id: number }) => {
        const r = l.kind === 'report' && report?.report.ReportID === l.id ? report : null;
        const k = l.kind === 'concern' && concern?.concern.ConcernID === l.id ? concern : null;
        const status = r?.report.Status ?? k?.concern.Status ?? null;
        const h = safeguardingHandleReason(note, CHAT_LIMITS.handleMin);
        const bottom = status === 'open' ? (
            <BottomButton label={t('safeguarding.handle')} disabled={h.off} reason={h.reasonKey ? t(h.reasonKey, { n: CHAT_LIMITS.handleMin }) : null}
                onPress={() => push({ kind: 'ask' })} testID="safeguarding-handle" />
        ) : null;
        return (
            <View style={styles.container}>
                <Page header={header(back)} bottom={bottom} testID={`safeguarding-${l.kind}-${l.id}`}>
                    {!r && !k && !itemError ? <ActivityIndicator style={styles.loading} /> : null}
                    {itemError ? <Row title={itemError} line={t('schedule.retry')} wrap onPress={loadItem} testID="safeguarding-item-error" /> : null}
                    {r ? (
                        <>
                            <PageAnswer value={`🚩 ${t(`chat.reportReason.${r.report.Reason}`)}`} line={`${safeguardingState(r.report.Status, t).word} · ${t('safeguarding.reportedBy', { name: r.report.ByName, when: when(r.report.CreatedAt) })}`} />
                            <Text style={styles.line}>{t('safeguarding.inConversation', { kind: t(KIND_KEY[r.report.ConversationKind] ?? 'app:chat.conversation'), title: r.report.ConversationTitle })}</Text>
                            <Text style={styles.label}>{t('safeguarding.message', { name: r.report.MsgFromName, when: when(r.report.MsgSentAt) })}</Text>
                            <Text style={styles.body} selectable testID="safeguarding-report-body">{r.report.Body ?? t('chat.unreadable')}</Text>
                            {Number(r.report.MessageDeleted) === 1 ? <Text style={styles.line}>{t('safeguarding.deletedSince')}</Text> : null}
                            {r.photos.length > 0 ? (
                                <View style={[styles.photos, { gap: sizes.gap }]}>
                                    {r.photos.map((p) => <PrivateImage key={p.PhotoID} path={chatReportPhotoPath(r.report.ReportID, p.PhotoID)} style={[styles.photo, photo]} />)}
                                </View>
                            ) : null}
                            {r.report.Note ? <Text style={styles.line}>{t('safeguarding.note', { note: r.report.Note })}</Text> : null}
                            {r.report.Status === 'handled' ? <Text style={styles.line} testID="safeguarding-handled">✓ {t('safeguarding.handledBy', { name: r.report.HandledByName, note: r.report.HandledNote ?? '' })}</Text> : null}
                        </>
                    ) : null}
                    {k ? (
                        <>
                            <PageAnswer value={t('safeguarding.concernFrom', { name: k.concern.ByName, when: when(k.concern.CreatedAt) })} line={safeguardingState(k.concern.Status, t).word} />
                            <Text style={styles.body} selectable testID="safeguarding-concern-text">{k.concern.Text ?? t('chat.unreadable')}</Text>
                            {k.concern.Status === 'handled' ? <Text style={styles.line} testID="safeguarding-handled">✓ {t('safeguarding.handledBy', { name: k.concern.HandledByName, note: k.concern.HandledNote ?? '' })}</Text> : null}
                        </>
                    ) : null}
                    {status === 'open' ? (
                        <Row title={t('safeguarding.handleNote')} line={note.trim() ? note.trim() : t('safeguarding.handlePlaceholder')} wrap
                            onPress={() => push({ kind: 'note' })} testID="safeguarding-note-row" />
                    ) : null}
                    {errorLine(actionError, 'safeguarding-action-error')}
                </Page>
            </View>
        );
    };

    // ── A kept copy's page: the reason, then the text ─────────────────────────────────────────────────────────────────────
    const keptLevel = (id: number) => {
        const open = kept?.kept.KeptID === id ? kept : null;
        const kr = safeguardingKeptReason(reason, CHAT_LIMITS.keptReasonMin);
        const bottom = open ? null : (
            <BottomButton label={t('safeguarding.keptOpen')} disabled={kr.off} busy={busy} reason={kr.reasonKey ? t(kr.reasonKey, { n: CHAT_LIMITS.keptReasonMin }) : null}
                onPress={() => { void openKept(); }} testID="safeguarding-open" />
        );
        return (
            <View style={styles.container}>
                <Page header={header(back)} bottom={bottom} testID={`safeguarding-kept-${id}`}>
                    {!open ? (
                        <>
                            <PageAnswer value={`🔐 ${t('safeguarding.keptOpenTitle')}`} line={t('safeguarding.keptOpenHint')} />
                            <TextInput style={[styles.input, { minHeight: sizes.heights.tile }]} value={reason} onChangeText={setReason} multiline
                                maxLength={CHAT_LIMITS.keptReasonMax} placeholder={t('safeguarding.reasonPlaceholder')} placeholderTextColor={colors.textSecondary}
                                accessibilityLabel={t('safeguarding.keptOpenTitle')} testID="safeguarding-reason" />
                            {errorLine(actionError, 'safeguarding-action-error')}
                        </>
                    ) : (
                        <>
                            <PageAnswer value={t('safeguarding.message', { name: open.kept.FromName, when: when(open.kept.SentAt) })} line={t('safeguarding.keptLogged', { until: when(open.kept.KeptUntil) })} />
                            <Text style={styles.body} selectable testID="safeguarding-kept-body">{open.kept.Body ?? t('chat.unreadable')}</Text>
                            {open.photos.length > 0 ? (
                                <View style={[styles.photos, { gap: sizes.gap }]}>
                                    {open.photos.map((p) => <PrivateImage key={p.PhotoID} path={chatKeptPhotoPath(open.kept.KeptID, p.PhotoID)} style={[styles.photo, photo]} />)}
                                </View>
                            ) : null}
                        </>
                    )}
                </Page>
            </View>
        );
    };

    // ── Što je učinjeno, typed; the question before Označi kao riješeno ───────────────────────────────────────────────────
    const noteLevel = (
        <View style={styles.container}>
            <Page header={header(back)} bottom={<BottomButton label={t('common.save')} onPress={back} testID="safeguarding-note-done" />} testID="safeguarding-note-page">
                <Text style={styles.question} accessibilityRole="header">{t('safeguarding.handleNote')}</Text>
                <TextInput style={[styles.input, { minHeight: sizes.heights.tile }]} value={note} onChangeText={setNote} multiline maxLength={1000} autoFocus
                    placeholder={t('safeguarding.handlePlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('safeguarding.handleNote')}
                    testID="safeguarding-note" />
            </Page>
        </View>
    );
    const askLevel = (
        <Ask header={{ title: t('safeguarding.title'), back: { label: t('chat.back'), onPress: back } }}
            question={t('safeguarding.handleAsk')} body={t('safeguarding.handleAskBody')} error={actionError}
            actions={[
                { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'safeguarding-handle-no' },
                { label: t('safeguarding.handle'), busy, onPress: () => { void handle(); }, testID: 'safeguarding-handle-ok' },
            ]}
            testID="safeguarding-handle-ask" />
    );

    const levelOf = (l: SafeguardingLevel): React.ReactNode => {
        if (l.kind === 'list') return listLevel(l.list);
        if (l.kind === 'report' || l.kind === 'concern') return itemLevel(l);
        if (l.kind === 'kept') return keptLevel(l.id);
        if (l.kind === 'note') return noteLevel;
        return askLevel;
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-safeguarding-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
