import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { tapNow, useAttendanceService, type AttendanceStatus, type GuestRow } from '@library/services/attendanceService';
import { useCardsService } from '@library/services/cardsService';
import { timeRange } from '@library/services/eventsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton, type BottomAction } from '../../components/BottomButton';
import { CardScanner, scannerAvailable, signal } from '../../components/CardScanner';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { MedicalDot } from '../../components/MedicalDot';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper, useSwipeBackLive } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useAttendanceOutbox } from '../../hooks/useAttendanceOutbox';
import { useMedicalIcons } from '../../hooks/useMedicalIcons';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { pendingCount, useAttendanceOutboxStore, type PendingMark } from '../../stores/useAttendanceOutboxStore';
import { useCheckinStore } from '../../stores/useCheckinStore';
import { useHoldRestart } from '../../stores/useSavingStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { STATUS_BUTTONS, STATUS_KEY, STATUS_SHORT_KEY, sheetKey } from '../../utils/attendance';
import { EVENT_KIND_ICON, dayHeading } from '../../utils/events';
import { SCAN_WHAT_IS, changeLine, feeWord, feedbackOf, listLine, scanMark, scanStep, scanWords, viaWordKey, type ScanOutcome } from '../../utils/checkinView';
import { MEDICAL_STATUS_KEY } from '../../utils/medical';
import {
    SHEET_WHAT_IS, allPresentShown, bannerView, changesRowShown, coachGroups, dayTime, guestQueryReady, overlay, sheetCounts, sheetFacts,
    statusButtons, statusColumns, statusRows, statusShown, type ShownCoach, type ShownPlayer, type StatusButton,
} from '../../utils/sheetView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { PLAYER_PAD, makeStyles } from './styles';

interface AttendanceSheetScreenProps {
    eventID: number;
    date: string;
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** A help article from Što je ovo? (AppContent's `onOpenHelp`). */
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The sheet's own pages (inner levels: they live on the sheet's data; Natrag, the swipe, Android's back, Esc go back). */
type SheetPage = 'guest' | 'changes' | 'discard' | 'scan';

const capital = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1);

/**
 * THE ATTENDANCE SHEET (/klub/evidencija/<event>/<day>; PLAN §4.8; task 17), opened from Danas' Evidencija tile, Termini's,
 * Termin's and Dolasci' rows: the occurrence's roster with each player's RSVP and the medical dot (task 20: read once per
 * opening -- a logged look; grey for a role that does not see it, and offline); "SVI PRISUTNI", then ONE TAP per player who is
 * missing: absent / excused (pre-filled from "Ne dolazim" with its reason) / late; a guest from another group; the coaches
 * present; the counts; the change log.
 * EVERY TAP GOES TO THE PHONE'S OUTBOX FIRST and is sent at once (stores/useAttendanceOutboxStore, hooks/useAttendanceOutbox):
 * with no connection it waits, the row and the banner say "nije poslano", and it is sent when the connection is back --
 * sending twice changes nothing. A sheet read once stays on the phone (the outbox's cache), so it opens again offline.
 * The API decides who may write (my.CanWrite / WriteCode: the board; a coach of its groups for 7 days; a team manager when the
 * club allows); a read-only sheet says why.
 *
 * **Task 51 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The attendance sheet and Dolasci"; what it shows:
 * utils/sheetView.ts, pure, with its test): the answer (the occurrence, the counts as its line), the facts (cancelled, read
 * only and why, until when), the offline notice; the unsent banner with Pošalji sada and Odbaci at 50 pt -- Odbaci ASKS ON THE
 * PAGE; each player with the 🩺 dot AND ITS WORD and the status in its tone with its word, then ✓ Tu · Kasni · Ispričan ·
 * ✗ Nema as 50 pt `inCard` buttons ≥ 10 pt apart, one tap each (one row of four where they fit, else two rows of two:
 * `statusColumns`); the reason and Spremi at 50 pt; **✓ Svi prisutni (n) the page's bottom button** while anyone is
 * unmarked; ＋ Gost iz druge grupe a row → its page (the search autofocused, Traži, the hits as rows); the coaches as switch
 * rows, Ostali treneri kluba a row; Više › Promjene evidencije → its page with the first-saved line; Što je ovo?.
 * NOTHING ABOUT HOW A TAP IS KEPT, SENT, RESENT OR REFUSED CHANGED: the same outbox calls, the same flush, the same hold.
 *
 * **Task 78: Skeniraj iskaznice** (PLAN §4.23 steps 4-6; a writer, on a phone): an inner level with the camera
 * (components/CardScanner, on only while the page is open and the sheet on top) that reads one member's card after another with
 * NO TAP: each code is checked ON THE PHONE against the check-in list kept for this sheet (stores/useCheckinStore, read when the
 * sheet opens online), so it works with no signal; a "yes" goes into the same outbox as a tap (`scanMark`: Via 'scan', 'offline'
 * for a card shown from a copy) and is sent once. The big answer is about the card and the sheet only; the fee shows small and
 * only as this role sees it today, the medical dot as the sheet shows it (the same one read). The change log names a LOST tap
 * (two coaches, one child: the later mark stands, both named).
 */
export default function AttendanceSheetScreen({ eventID, date, onClose, onOpenWhatIs, onOpenHelp }: AttendanceSheetScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors, fontScale } = useTheme();
    const sizes = useSizes();
    const svc = useAttendanceService();
    const { flush } = useAttendanceOutbox();
    const key = sheetKey(eventID, date);
    const sheet = useAttendanceOutboxStore((s) => s.cache[key]?.sheet ?? null);
    const pend = useAttendanceOutboxStore((s) => s.sheets[key]);
    const sending = useAttendanceOutboxStore((s) => !!s.sending[key]);
    const add = useAttendanceOutboxStore((s) => s.add);
    const remember = useAttendanceOutboxStore((s) => s.remember);
    const discard = useAttendanceOutboxStore((s) => s.discard);
    const cardsSvc = useCardsService();
    const checkin = useCheckinStore((s) => s.lists[key]);
    const rememberCheckin = useCheckinStore((s) => s.remember);
    const live = useSwipeBackLive();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [offlineCopy, setOfflineCopy] = useState(false);
    const [guestQ, setGuestQ] = useState('');
    const [guestRows, setGuestRows] = useState<GuestRow[]>([]);
    const [guestMsg, setGuestMsg] = useState<string | null>(null);
    const [otherCoaches, setOtherCoaches] = useState(false);
    const [reasons, setReasons] = useState<Record<number, string>>({});
    const [page, setPage] = useState<SheetPage | null>(null);
    const [listWidth, setListWidth] = useState(0);
    const [scanned, setScanned] = useState<ScanOutcome | null>(null);
    const seenRef = useRef<Record<string, number>>({});
    const medical = useMedicalIcons({ eventID, date });
    // Task 37: a restart into an over-the-air update waits while a sheet is open (and while its taps wait in the outbox).
    useHoldRestart(true);

    const load = useCallback(async () => {
        const r = await svc.sheet(eventID, date);
        if (r.success && r.data) { remember(key, r.data); setError(null); setOfflineCopy(false); }
        else if (r.unreachable) setOfflineCopy(true);
        else setError(r.error ?? t('attendance.loadFailed'));
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventID, date, key]);
    useEffect(() => { void load(); }, [load, bump]);
    // Task 78: the check-in list (the sheet's members' card keys) is read once per opening and when the scan page opens, and
    // kept on the phone; with no signal (or an older API) the kept one, or none, stays.
    const loadCards = useCallback(async () => {
        const r = await cardsSvc.sheet(eventID, date);
        if (r.success && r.data && r.data.my.CanWrite === 1) rememberCheckin(key, r.data, Date.now());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventID, date, key]);
    useEffect(() => { void loadCards(); }, [loadCards]);

    const shown = useMemo(() => overlay(sheet, pend), [sheet, pend]);
    const occ = sheet?.occurrence ?? null;
    const canWrite = sheet?.my.CanWrite === 1;
    const meta = { key, eventID, date, title: occ?.Title ?? '', startLocal: occ?.StartLocal ?? '' };
    const counts = sheetCounts(shown.players);
    const banner = bannerView(pend, sending);
    const facts = sheetFacts(sheet);
    const scanLine = listLine(checkin, Date.now());
    const closePage = () => setPage(null);

    // ── the taps: exactly task 17's, into the outbox, then a flush ─────────────────────────────────────────────────────────
    const tapAll = () => { add(meta, { allPresentAt: tapNow() }); void flush(); };
    const tap = (p: ShownPlayer, status: AttendanceStatus) => {
        // excused keeps what was typed or already there, else the reason of "Ne dolazim"
        const typed = reasons[p.MemberID];
        const reason = status !== 'excused' ? '' : ((typed ?? (p.shown === 'excused' ? p.shownReason : '')) || (p.Rsvp === 'no' ? (p.RsvpReason ?? '') : ''));
        const mark: PendingMark = {
            key: `m:${String(p.MemberID)}`, MemberID: p.MemberID, Status: status, Reason: reason, ...(p.Guest === 1 ? { Guest: 1 as const } : {}), TappedAt: tapNow(),
            label: `${p.Name} ${p.Surname}`.trim(), groupName: p.GroupName ?? undefined,
        };
        add(meta, { mark });
        void flush();
    };
    const saveReason = (p: ShownPlayer) => {
        const reason = (reasons[p.MemberID] ?? '').trim();
        add(meta, { mark: { key: `m:${String(p.MemberID)}`, MemberID: p.MemberID, Status: 'excused', Reason: reason, ...(p.Guest === 1 ? { Guest: 1 as const } : {}), TappedAt: tapNow(), label: `${p.Name} ${p.Surname}`.trim() } });
        setReasons((r) => { const n = { ...r }; delete n[p.MemberID]; return n; });
        void flush();
    };
    const tapCoach = (c: ShownCoach) => {
        if (!c.UserID) return;
        add(meta, { mark: { key: `c:${String(c.UserID)}`, CoachUserID: c.UserID, Status: c.shown === 'present' ? 'absent' : 'present', TappedAt: tapNow(), label: c.Name } });
        void flush();
    };
    const findGuests = async () => {
        setGuestMsg(null);
        if (!guestQueryReady(guestQ)) { setGuestRows([]); return; }
        const r = await svc.guests(eventID, date, guestQ.trim());
        if (r.success && r.data) { setGuestRows(r.data.guests); if (r.data.guests.length === 0) setGuestMsg(t('attendance.guestNone')); }
        else setGuestMsg(r.unreachable ? t('attendance.guestOffline') : (r.error ?? t('attendance.loadFailed')));
    };
    const addGuest = (g: GuestRow) => {
        add(meta, { mark: { key: `m:${String(g.MemberID)}`, MemberID: g.MemberID, Status: 'present', Guest: 1, TappedAt: tapNow(), label: `${g.Name} ${g.Surname}`.trim(), groupName: g.GroupName } });
        setGuestRows([]); setGuestQ(''); setGuestMsg(null); closePage();
        void flush();
    };
    const doDiscard = () => { discard(key); void load(); closePage(); };
    // ── a scanned card: checked on the phone; a yes is a mark into the same outbox, then the same flush ──────────────────────
    const onScan = (text: string) => {
        const step = scanStep({ text, entry: checkin, players: shown.players, phoneMs: Date.now(), seen: seenRef.current });
        seenRef.current = step.seen;
        const o = step.outcome;
        if (!o) return;
        signal(feedbackOf(o));
        setScanned(o);
        if (o.kind !== 'yes') return;
        add(meta, { mark: scanMark(o, tapNow()) });
        void flush();
    };
    const openScan = () => { seenRef.current = {}; setScanned(null); setPage('scan'); void loadCards(); };
    const refresh = () => { setRefreshing(true); void Promise.all([load(), flush()]).then(() => setRefreshing(false)); };

    // ── a player: the name, the RSVP, the 🩺 dot with its word, the status in its tone with its word; then the four buttons ─────
    const labels = STATUS_BUTTONS.map((s) => t(STATUS_SHORT_KEY[s]));
    const columns = statusColumns(listWidth - 2 * PLAYER_PAD, fontScale, sizes.gap, labels);
    const statusAction = (p: ShownPlayer, b: StatusButton, id: string): BottomAction => ({
        label: t(STATUS_SHORT_KEY[b.status]),
        look: b.look,
        onPress: () => tap(p, b.status),
        accessibilityHint: [t(STATUS_KEY[b.status]), b.chosen ? t('blocks.chosen') : null].filter(Boolean).join(', '),
        testID: `${id}-${b.status}`,
    });
    const playerBlock = (p: ShownPlayer) => {
        const id = `attendance-player-${String(p.MemberID)}`;
        const rsvp = p.Rsvp === 'yes' ? t('attendance.rsvpYes') : p.Rsvp === 'no' ? t('attendance.rsvpNo', { reason: p.RsvpReason || '—' }) : occ?.RsvpOn ? t('attendance.rsvpNone') : '';
        const st = statusShown(p);
        const via = st.unsent ? null : viaWordKey(p.Via, p.ScanMark);
        const words = [rsvp, p.OnList === 0 && p.Guest === 0 ? t('attendance.offList') : '', via ? t(via) : ''].filter(Boolean).join(' · ');
        const m = medical.icons?.get(p.MemberID);
        const rows = statusRows(statusButtons(p.shown), columns);
        const typed = reasons[p.MemberID];
        return (
            <View key={p.MemberID} style={[styles.player, p.shown === 'absent' && styles.playerAbsent]} testID={id}>
                <View style={[styles.playerTop, { minHeight: sizes.heights.row - 2 * PLAYER_PAD }]}>
                    <View style={styles.flex}>
                        <Text style={styles.name}>{`${p.Surname} ${p.Name}`.trim()}{p.Guest === 1 ? ` · ${t('attendance.guest', { group: p.GroupName ?? '' })}` : ''}</Text>
                        {words ? <Text style={styles.line}>{words}</Text> : null}
                        <Text style={[styles.status, st.tone ? { color: toneColors(colors, st.tone).text } : null]} testID={`${id}-status`}>
                            {st.icon ? `${st.icon} ${t(st.key)}${st.reason ? `: ${st.reason}` : ''}` : t(st.key)}
                            {st.unsent ? ` · ${t('attendance.unsentTag')}` : ''}
                        </Text>
                    </View>
                    {/* Task 20: the medical dot, read once per opening (a logged look) -- WITH ITS WORD since task 51; grey and wordless where the role sees none. */}
                    <View style={styles.medical}>
                        <MedicalDot row={m} testID={`${id}-medical`} />
                        {m ? (
                            <Text style={[styles.medicalWord, { color: toneColors(colors, m.Icon === 'ok' ? 'good' : m.Icon === 'warn' ? 'warn' : 'bad').text }]}>
                                {t(MEDICAL_STATUS_KEY[m.Status])}
                            </Text>
                        ) : null}
                    </View>
                </View>
                {canWrite ? (
                    columns === 4 ? (
                        <View style={[styles.buttonsRow, { gap: sizes.gap }]}>
                            <View style={styles.flex}><BottomButton placement="inCard" beside={statusAction(p, rows[0][0], id)} {...statusAction(p, rows[0][1], id)} /></View>
                            <View style={styles.flex}><BottomButton placement="inCard" beside={statusAction(p, rows[0][2], id)} {...statusAction(p, rows[0][3], id)} /></View>
                        </View>
                    ) : rows.map((r, i) => <BottomButton key={i} placement="inCard" beside={statusAction(p, r[0], id)} {...statusAction(p, r[1], id)} />)
                ) : null}
                {canWrite && p.shown === 'excused' ? (
                    <View style={[styles.reasonRow, { gap: sizes.gap, marginTop: sizes.gap }]}>
                        <TextInput
                            style={[styles.input, styles.flex, { minHeight: sizes.heights.bottomButton }]}
                            value={typed ?? p.shownReason}
                            onChangeText={(v) => setReasons((r) => ({ ...r, [p.MemberID]: v }))}
                            placeholder={t('attendance.reasonPlaceholder')}
                            placeholderTextColor={colors.textSecondary}
                            accessibilityLabel={t('attendance.reasonPlaceholder')}
                            maxLength={300}
                            testID={`${id}-reason`}
                        />
                        {typed !== undefined && typed !== p.shownReason ? (
                            <View style={styles.flex}>
                                <BottomButton label={t('attendance.reasonSave')} onPress={() => saveReason(p)} testID={`${id}-reason-save`} />
                            </View>
                        ) : null}
                    </View>
                ) : null}
            </View>
        );
    };

    // ── a coach: a switch row ("Prisutan" / "Bez oznake"), the whole row the target; read only: a line to read ───────────────
    const { ofGroup, others } = coachGroups(shown.coaches);
    const coachList = otherCoaches && canWrite ? [...ofGroup, ...others] : ofGroup;
    const coachName = (c: ShownCoach) => `${c.Name}${c.Role === 'team_manager' ? ` · ${t('attendance.manager')}` : ''}`;
    const coachWord = (c: ShownCoach) => t(c.shown === 'present' ? STATUS_KEY.present : c.shown === 'absent' ? STATUS_KEY.absent : 'app:attendance.unmarked');
    const tappable = coachList.filter((c) => canWrite && !!c.UserID);
    const readOnlyCoaches = coachList.filter((c) => !(canWrite && !!c.UserID));

    // ── the sheet ────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const header = (
        <>
            <ScreenHeader title={t('attendance.title')} back={{ label: t('common.back'), onPress: onClose }} />
            <KlubBar />
        </>
    );
    const sheetLevel = (
        <View style={styles.container} testID="attendance-screen">
            <Page
                header={header}
                refreshing={refreshing}
                onRefresh={refresh}
                bottom={allPresentShown(canWrite, counts.unmarked)
                    ? <BottomButton label={`✓ ${t('attendance.allPresent', { n: counts.unmarked })}`} onPress={tapAll} testID="attendance-all" />
                    : null}
            >
                {loading && !sheet ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="attendance-error" /> : null}
                {offlineCopy ? (
                    <Text style={[styles.notice, { color: toneColors(colors, 'warn').text }]} accessibilityLiveRegion="polite" testID="attendance-offline">
                        {sheet ? t('attendance.offlineCopy') : t('attendance.offlineNoCopy')}
                    </Text>
                ) : null}

                {occ ? (
                    <View style={styles.group}>
                        <PageAnswer
                            value={`${EVENT_KIND_ICON[occ.Kind as keyof typeof EVENT_KIND_ICON] ?? ''} ${occ.Title}`.trim()}
                            line={[`${capital(dayHeading(occ.StartLocal.slice(0, 10)))} · ${timeRange(occ.StartLocal, occ.EndLocal)}`, occ.GroupNames, occ.Place].filter(Boolean).join(' · ')}
                            testID="attendance-occurrence"
                        />
                        {sheet ? (
                            <Text style={styles.counts} testID="attendance-counts">
                                {t('attendance.counts', { present: counts.present, late: counts.late, excused: counts.excused, absent: counts.absent, unmarked: counts.unmarked, guests: counts.guests })}
                            </Text>
                        ) : null}
                    </View>
                ) : null}
                {facts.cancelled ? <Facts items={[[t('attendance.factCancelled'), facts.cancelled, 'bad']]} testID="attendance-cancelled" /> : null}
                {facts.readOnlyKey ? <Facts items={[[t('attendance.factReadOnly'), t(facts.readOnlyKey), 'warn']]} testID="attendance-readonly" /> : null}
                {facts.until ? <Facts items={[[t('attendance.factUntil'), facts.until]]} testID="attendance-until" /> : null}

                {banner.shown ? (
                    <View style={[styles.banner, banner.failed ? styles.bannerFailed : null]} testID="attendance-unsent">
                        {banner.line ? (
                            <Text style={styles.bannerText} accessibilityLiveRegion="polite">
                                {banner.line === 'sending' ? t('attendance.sending') : t('attendance.unsent', { n: pendingCount(pend) })}
                            </Text>
                        ) : null}
                        {banner.failed && pend?.failed ? <Text style={styles.bannerText} testID="attendance-failed">{t('attendance.failed', { why: pend.failed })}</Text> : null}
                        {banner.sendNow ? <BottomButton placement="inCard" look="secondary" label={t('attendance.sendNow')} onPress={() => void flush()} testID="attendance-send-now" /> : null}
                        {banner.discard ? <BottomButton placement="inCard" look="danger" label={t('attendance.discard')} onPress={() => setPage('discard')} testID="attendance-discard" /> : null}
                    </View>
                ) : null}

                {sheet ? (
                    <>
                        <View style={[styles.group, { gap: sizes.gap }]} testID="attendance-players" onLayout={(e) => setListWidth(e.nativeEvent.layout.width)}>
                            {shown.players.length === 0 ? <Text style={styles.empty}>{t('attendance.nobody')}</Text> : null}
                            {shown.players.map(playerBlock)}
                        </View>
                        {canWrite && scannerAvailable ? (
                            <Row title={`🪪 ${t('checkin.row')}`} line={t(scanLine.key, scanLine.vars)} wrap
                                onPress={openScan} testID="attendance-scan" />
                        ) : null}
                        {canWrite ? <Row title={`＋ ${t('attendance.guestAdd')}`} onPress={() => setPage('guest')} testID="attendance-guest-add" /> : null}

                        <View style={[styles.group, { gap: sizes.gap }]} testID="attendance-coaches">
                            <Text style={styles.heading} accessibilityRole="header">{t('attendance.coachesTitle')}</Text>
                            {tappable.map((c) => (
                                <Row key={`${String(c.UserID)}-${c.Name}`} title={coachName(c)} line={c.unsent ? t('attendance.unsentTag') : null}
                                    toggle={{ on: c.shown === 'present', onChange: () => tapCoach(c), words: [t(STATUS_KEY.present), coachWord(c)] }}
                                    testID={`attendance-coach-${String(c.UserID ?? 0)}`} />
                            ))}
                            {readOnlyCoaches.length > 0 ? (
                                <Facts items={readOnlyCoaches.map((c) => [coachName(c), coachWord(c), c.shown === 'present' ? 'good' : null] as const)} testID="attendance-coaches-read" />
                            ) : null}
                            {canWrite && others.length > 0 && !otherCoaches ? (
                                <Row title={t('attendance.coachesMore', { n: others.length })} onPress={() => setOtherCoaches(true)} testID="attendance-coaches-more" />
                            ) : null}
                            {shown.coaches.length === 0 ? <Text style={styles.empty}>{t('attendance.noCoaches')}</Text> : null}
                        </View>

                        <MoreGroup>
                            {changesRowShown(sheet.my, sheet.changes.length) ? (
                                <Row title={t('attendance.changesRow', { n: sheet.changes.length })}
                                    line={sheet.my.FirstSavedAt ? t('attendance.firstSaved', { at: dayTime(sheet.my.FirstSavedAt) }) : null} wrap
                                    onPress={() => setPage('changes')} testID="attendance-changes-open" />
                            ) : null}
                        </MoreGroup>
                    </>
                ) : null}

                <WhatIsRow name="attendance.title" texts={SHEET_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="attendance-what-is" />
            </Page>
        </View>
    );

    // ── its pages ────────────────────────────────────────────────────────────────────────────────────────────────────────────
    const pageHeader = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: closePage }} />;
    const pageView = (p: SheetPage) => {
        switch (p) {
            case 'guest':
                return (
                    <View style={styles.container} testID="attendance-guest-form">
                        <Page header={pageHeader(t('attendance.title'))}
                            bottom={<BottomButton label={t('attendance.guestFind')} onPress={() => void findGuests()} testID="attendance-guest-find" />}>
                            <Text style={styles.question} accessibilityRole="header">{t('attendance.guestTitle')}</Text>
                            <TextInput
                                style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                                value={guestQ}
                                onChangeText={setGuestQ}
                                onSubmitEditing={() => void findGuests()}
                                placeholder={t('attendance.guestPlaceholder')}
                                placeholderTextColor={colors.textSecondary}
                                accessibilityLabel={t('attendance.guestPlaceholder')}
                                returnKeyType="search"
                                autoFocus
                                maxLength={60}
                                testID="attendance-guest-q"
                            />
                            {guestMsg ? <Text style={styles.about} accessibilityLiveRegion="polite" testID="attendance-guest-msg">{guestMsg}</Text> : null}
                            {guestRows.map((g) => (
                                <Row key={g.MemberID} title={`${g.Surname} ${g.Name}`} line={g.GroupName} onPress={() => addGuest(g)} testID={`attendance-guest-${String(g.MemberID)}`} />
                            ))}
                        </Page>
                    </View>
                );
            case 'changes':
                return (
                    <View style={styles.container} testID="attendance-changes-page">
                        <Page header={pageHeader(t('attendance.changesHeading'))}>
                            {sheet?.my.FirstSavedAt ? <Text style={styles.about}>{t('attendance.firstSaved', { at: dayTime(sheet.my.FirstSavedAt) })}</Text> : null}
                            {sheet && sheet.changes.length > 0 ? (
                                <Facts
                                    items={sheet.changes.map((c) => {
                                        const lost = changeLine(c);
                                        return lost
                                            ? [c.Who, `${t(lost.key, { ...lost.vars, lost: t(STATUS_KEY[lost.lostStatus]), kept: t(STATUS_KEY[lost.keptStatus]) })} · ${dayTime(c.ChangedAt)}`, 'warn'] as const
                                            : [c.Who, `${t(STATUS_KEY[c.OldStatus])} → ${t(STATUS_KEY[c.NewStatus])} · ${c.ByName || '—'} · ${dayTime(c.ChangedAt)}${c.AfterDays > 7 ? ` · ${t('attendance.correction')}` : ''}${c.Via === 'scan' ? ` · ${t('checkin.viaScan')}` : ''}`] as const;
                                    })}
                                    testID="attendance-changes"
                                />
                            ) : <Text style={styles.empty}>{t('attendance.changesNone')}</Text>}
                        </Page>
                    </View>
                );
            case 'scan': {
                const words = scanned ? scanWords(scanned) : null;
                const id = scanned && scanned.kind !== 'no' ? scanned.memberID : (scanned?.memberID ?? 0);
                const fee = scanned && scanned.kind !== 'no' ? feeWord(checkin?.list, id) : null;
                const dot = id ? medical.icons?.get(id) : undefined;
                return (
                    <View style={styles.container} testID="checkin-page">
                        <Page header={pageHeader(t('checkin.title'))}
                            bottom={<BottomButton label={t('checkin.done')} onPress={closePage} testID="checkin-done" />}>
                            <CardScanner active={page === 'scan' && live} onCode={onScan} testID="checkin-camera" />
                            <View accessibilityLiveRegion="assertive" testID="checkin-answer">
                                {words ? (
                                    <PageAnswer tone={{ kind: words.tone, word: `${words.tone === 'good' ? '✓' : '✗'} ${t(words.key)}` }}
                                        line={[words.name, words.offline ? t('checkin.offlineCard') : ''].filter(Boolean).join(' · ') || null} />
                                ) : <Text style={styles.about}>{t('checkin.hint')}</Text>}
                            </View>
                            {fee ? <Text style={[styles.about, { color: toneColors(colors, fee.tone).text }]} testID="checkin-fee">{t(fee.key)}</Text> : null}
                            {dot ? (
                                <View style={styles.reasonRow} testID="checkin-medical">
                                    <MedicalDot row={dot} />
                                    <Text style={[styles.medicalWord, { color: toneColors(colors, dot.Icon === 'ok' ? 'good' : dot.Icon === 'warn' ? 'warn' : 'bad').text }]}>
                                        {t(MEDICAL_STATUS_KEY[dot.Status])}
                                    </Text>
                                </View>
                            ) : null}
                            <Text style={styles.counts} testID="checkin-counts">
                                {t('attendance.counts', { present: counts.present, late: counts.late, excused: counts.excused, absent: counts.absent, unmarked: counts.unmarked, guests: counts.guests })}
                            </Text>
                            <Text style={[styles.about, checkin ? null : { color: toneColors(colors, 'warn').text }]} testID="checkin-list">{t(scanLine.key, scanLine.vars)}</Text>
                            <WhatIsRow name="checkin.title" texts={SCAN_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="checkin-what-is" />
                        </Page>
                    </View>
                );
            }
            case 'discard':
                return (
                    <Ask
                        header={{ title: t('attendance.discard'), back: { label: t('common.back'), onPress: closePage } }}
                        question={t('attendance.discardTitle')}
                        body={t('attendance.discardBody')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: closePage, testID: 'attendance-discard-no' },
                            { label: t('attendance.discard'), look: 'danger', onPress: doDiscard, testID: 'attendance-discard-ok' },
                        ]}
                        testID="attendance-discard-ask"
                    />
                );
        }
    };

    // The guest's search, the change log and Odbaci's question are inner levels of the sheet: the swipe, Android's back, Esc and
    // VoiceOver's Z (App's top layer) go back to the sheet; the outbox, the hold and the medical dots stay as they were.
    return (
        <SwipeBackWrapper parent={sheetLevel} onBack={closePage}>
            {page ? <View style={styles.container}>{pageView(page)}</View> : null}
        </SwipeBackWrapper>
    );
}
