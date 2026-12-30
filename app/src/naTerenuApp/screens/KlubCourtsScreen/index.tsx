import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useBookingsService, type BookingClash, type CourtBusyRow, type CourtDayAnswer } from '@library/services/bookingsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BookingClashes } from '../../components/BookingClashes';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { DateStep } from '../../components/DateStep';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { TimeStep } from '../../components/TimeStep';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import {
    COURTS_WHAT_IS, blockBody, blockReason, busyLine, busyOpens, busyTitle, courtLine, courtSheet, emptyBlock, timeRange, toggleWeekday, type BlockDraft,
} from '../../utils/bookingView';
import { dateLocale } from '../../utils/dateLocale';
import { dayMonthInWords, dayWordKey } from '../../utils/dateStep';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface KlubCourtsScreenProps {
    onClose: () => void;
    onOpenBooking: (bookingID: number) => void;
    onOpenBookCourt: (p: { clubID: number; day?: string; placeID?: number; start?: string }) => void;
    onOpenEvent: (eventID: number, date?: string) => void;
    onOpenClubs?: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

type Level = 'block' | 'bCourt' | 'bReason' | 'bDay' | 'bTime' | 'bDays' | 'bUntil' | 'bDone' | 'removeBlock';
const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;

/**
 * "KLUB" › ☰ › TERENI (/klub/tereni; PLAN §4.18 step 7; task 70), the board and the coaches: THE DAY'S SHEET PER COURT -- what
 * takes each court (a booking with its names: staff see them; a club event; a block) and the free times between the opening
 * and the closing; a booking opens its page (cancel with a reason), an event its Termin, a free time Rezerviraj teren for
 * somebody. **Rezerviraj za nekoga** at the bottom; Više › **Dodaj blokadu** (the board: one-off or weekly, a court or all of
 * them), whose answer lists the bookings already under it for the board to cancel with a reason. The courts, the hours and the
 * rules are the console's (Tereni). The API decides everything again (BookingDayGet, ClubCourtBlockAdd, CourtBlockRemove).
 */
export default function KlubCourtsScreen({ onClose, onOpenBooking, onOpenBookCourt, onOpenEvent, onOpenClubs, onOpenWhatIs, onOpenHelp }: KlubCourtsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useBookingsService();
    const locale = dateLocale();
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club ? Number(club.ClubID) : 0;
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [dayISO, setDayISO] = useState('');
    const [data, setData] = useState<CourtDayAnswer | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [block, setBlock] = useState<BlockDraft>(() => emptyBlock(''));
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [clashes, setClashes] = useState<BookingClash[]>([]);
    const [removing, setRemoving] = useState<CourtBusyRow | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.day(clubID, dayISO || undefined);
        if (r.success && r.data) {
            setData(r.data); setLoadError(null);
            if (!dayISO) setDayISO(r.data.my.Day);
        } else setLoadError(r.error ?? t('booking.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, dayISO]);
    useEffect(() => { void load(); }, [load, bump]);

    const today = data?.my.Now.slice(0, 10) ?? dayISO;
    const dayWords = (iso: string) => { const k = dayWordKey(iso, today); return k ? t(k) : (dayMonthInWords(iso, locale) ?? iso); };
    const weekday = (w: number) => new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + w)));
    const canBlock = Number(data?.my.CanBlock ?? 0) === 1;
    const back = () => { setError(null); setLevels((l) => l.slice(0, -1)); };
    const openLevel = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const setB = (p: Partial<BlockDraft>) => { setBlock((x) => ({ ...x, ...p })); setError(null); };
    const header = (onBack: () => void, title = t('booking.courtsTitle')) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = error ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="klub-courts-error">{error}</Text> : null;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;

    const addBlock = async () => {
        if (busy || blockReason(block)) return;
        setBusy(true); setError(null);
        const r = await svc.blockAdd(clubID, blockBody(block));
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('booking.blockFailed')); return; }
        setClashes(r.data.bookingClashes ?? []);
        setLevels(['block', 'bDone']);
        void load();
    };
    const removeBlock = async () => {
        if (busy || !removing) return;
        setBusy(true); setError(null);
        const r = await svc.blockRemove(Number(removing.RefID));
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('booking.blockFailed')); return; }
        setRemoving(null); setLevels([]);
        void load();
    };

    const itemRow = (placeID: number, it: ReturnType<typeof courtSheet>[number], i: number) => {
        if (it.kind === 'free') {
            return (
                <Row key={`free-${String(i)}`} title={timeRange(it.start, it.end)} line={t('booking.freeLine')} value={t('booking.book')}
                    onPress={() => onOpenBookCourt({ clubID, day: dayISO, placeID, start: it.start })} testID={`klub-courts-free-${String(placeID)}-${it.start.slice(11, 16).replace(':', '')}`} />
            );
        }
        const b = it.row;
        const title = `${timeRange(b.StartLocal, b.EndLocal)} · ${busyTitle(b, t)}`;
        const tone = b.Kind === 'booking' ? null : 'warn';
        let onPress: (() => void) | undefined;
        if (busyOpens(b)) onPress = () => onOpenBooking(Number(b.RefID));
        else if (b.Kind === 'event' && Number(b.RefID) > 0) onPress = () => onOpenEvent(Number(b.RefID), b.StartLocal.slice(0, 10));
        else if (b.Kind === 'block' && canBlock && Number(b.RefID) > 0) onPress = () => { setRemoving(b); openLevel('removeBlock'); };
        const key = `${b.Kind}-${String(b.RefID)}-${b.StartLocal}`;
        const testID = `klub-courts-busy-${b.Kind}-${String(b.RefID)}`;
        const value = b.Kind === 'block' ? t('booking.blockWord') : b.Kind === 'event' ? t('booking.eventWord') : null;
        const line = busyLine(b, t);
        // Nothing to open (a block for a coach): words to read, not a target.
        if (!onPress) {
            return (
                <View key={key} style={[styles.item, { minHeight: sizes.heights.row }]} accessible accessibilityLabel={[title, line, value].filter(Boolean).join(', ')} testID={testID}>
                    <Text style={styles.itemTitle}>{title}</Text>
                    {line ? <Text style={styles.line}>{line}</Text> : null}
                </View>
            );
        }
        return <Row key={key} title={title} line={line} wrap valueTone={tone} value={value} onPress={onPress} testID={testID} />;
    };

    const sheetCount = data ? data.busy.filter((b) => b.Kind === 'booking').length : 0;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar onOpenClubs={onOpenClubs} /></>}
                refreshing={false} onRefresh={() => void load()}
                bottom={data ? <BottomButton label={t('booking.bookFor')} onPress={() => onOpenBookCourt({ clubID, day: dayISO })} testID="klub-courts-book" /> : null}
                testID="klub-courts-page">
                <ReadOnlyNote feature="booking" />
                {dayISO ? <DateStep byDay value={dayISO} onChange={(v) => { if (v) setDayISO(v); }} today={today} testID="klub-courts-day" /> : null}
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="klub-courts-load-error" /> : null}
                {data ? <PageAnswer value={dayWords(data.my.Day)} line={t('booking.sheetLine', { n: sheetCount, courts: data.courts.length })} testID="klub-courts-answer" /> : null}
                {data?.courts.map((c) => (
                    <View key={c.PlaceID} style={[styles.group, { gap: sizes.gap }]} testID={`klub-courts-court-${String(c.PlaceID)}`}>
                        <Text style={styles.heading} accessibilityRole="header">{c.Name}</Text>
                        <Text style={styles.line}>{courtLine(c, t)}{Number(c.Bookable) === 1 ? '' : ` · ${t('booking.notBookable')}`}</Text>
                        {(() => {
                            const items = courtSheet(data, c);
                            return items.length === 0 ? <Text style={styles.line}>—</Text> : items.map((it, i) => itemRow(Number(c.PlaceID), it, i));
                        })()}
                    </View>
                ))}
                {data && data.courts.length === 0 ? <Text style={styles.line} testID="klub-courts-none">{t('booking.noCourtsKlub')}</Text> : null}
                {canBlock ? (
                    <MoreGroup>
                        <Row title={t('booking.addBlock')} icon="⛔" onPress={() => { setBlock(emptyBlock(dayISO || today)); setClashes([]); openLevel('block'); }} testID="klub-courts-add-block" />
                    </MoreGroup>
                ) : null}
                <WhatIsRow name="booking.courtsTitle" texts={[...COURTS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-courts-what-is" />
            </Page>
        </View>
    );

    const courtName = (id: number) => (id === 0 ? t('booking.allCourts') : data?.courts.find((c) => Number(c.PlaceID) === id)?.Name ?? '—');
    const daysWords = block.days.length === 0 ? t('booking.once') : block.days.map((w) => weekday(w)).join(', ');
    const renderLevel = (l: Level): React.ReactNode => {
        switch (l) {
            case 'block': {
                const reason = blockReason(block);
                return (
                    <Page header={header(back, t('booking.blockTitle'))} testID="klub-block-page"
                        bottom={<BottomButton label={t('booking.addBlock')} busy={busy} disabled={!!reason} reason={reason ? t(reason) : null}
                            onPress={() => { void addBlock(); }} testID="klub-block-save" />}>
                        <Row title={t('booking.court')} value={courtName(block.placeID)} onPress={() => openLevel('bCourt')} testID="klub-block-court" />
                        <Row title={t('booking.blockWhy')} value={block.reason || '—'} valueWrap onPress={() => { setTyped(block.reason); openLevel('bReason'); }} testID="klub-block-reason-row" />
                        <Row title={t('booking.blockDay')} value={dayWords(block.day)} onPress={() => openLevel('bDay')} testID="klub-block-day" />
                        <Row title={t('booking.blockTime')} value={`${block.start}–${block.end}`} onPress={() => openLevel('bTime')} testID="klub-block-time" />
                        <Row title={t('booking.blockRepeat')} value={daysWords} valueWrap onPress={() => openLevel('bDays')} testID="klub-block-days" />
                        {block.days.length > 0 ? <Row title={t('booking.blockUntil')} value={dayWords(block.until)} onPress={() => openLevel('bUntil')} testID="klub-block-until" /> : null}
                        {errorLine}
                    </Page>
                );
            }
            case 'bCourt':
                return (
                    <Page header={header(back, t('booking.blockTitle'))} testID="klub-block-court-page">
                        {question(t('booking.whichCourt'))}
                        <Choice label={t('booking.allCourts')} chosen={block.placeID === 0} onPress={() => { setB({ placeID: 0 }); back(); }} testID="klub-block-court-0" />
                        {data?.courts.map((c) => (
                            <Choice key={c.PlaceID} label={c.Name} chosen={block.placeID === Number(c.PlaceID)} onPress={() => { setB({ placeID: Number(c.PlaceID) }); back(); }}
                                testID={`klub-block-court-${String(c.PlaceID)}`} />
                        ))}
                    </Page>
                );
            case 'bReason':
                return (
                    <Page header={header(back, t('booking.blockTitle'))} testID="klub-block-reason-page"
                        bottom={<BottomButton label={t('common.save')} onPress={() => { setB({ reason: typed.trim() }); back(); }} testID="klub-block-reason-done" />}>
                        {question(t('booking.blockWhy'))}
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={typed} onChangeText={setTyped} maxLength={200} autoFocus
                            placeholder={t('booking.blockWhyPlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('booking.blockWhy')} testID="klub-block-reason" />
                    </Page>
                );
            case 'bDay':
                return (
                    <Page header={header(back, t('booking.blockTitle'))} bottom={<BottomButton label={t('common.save')} onPress={back} testID="klub-block-day-done" />}>
                        {question(t('booking.blockDay'))}
                        <DateStep byDay value={block.day} onChange={(v) => { if (v) setB({ day: v, until: block.until < v ? v : block.until }); }} min={today} today={today} testID="klub-block-day-step" />
                    </Page>
                );
            case 'bTime':
                return (
                    <Page header={header(back, t('booking.blockTitle'))} bottom={<BottomButton label={t('common.save')} onPress={back} testID="klub-block-time-done" />}>
                        {question(t('booking.blockTime'))}
                        <TimeStep minuteStep={15} value={block.start} onChange={(v) => setB({ start: v })} label={t('booking.from')} testID="klub-block-start" />
                        <TimeStep minuteStep={15} value={block.end} onChange={(v) => setB({ end: v })} label={t('booking.to')} testID="klub-block-end" />
                    </Page>
                );
            case 'bDays':
                return (
                    <Page header={header(back, t('booking.blockTitle'))} bottom={<BottomButton label={t('common.save')} onPress={back} testID="klub-block-days-done" />}>
                        {question(t('booking.blockRepeat'))}
                        <Text style={styles.line}>{t('booking.blockRepeatLine')}</Text>
                        {WEEK.map((w) => (
                            <Row key={w} title={weekday(w)} chosen={block.days.includes(w)} onPress={() => setB({ days: toggleWeekday(block.days, w) })} testID={`klub-block-weekday-${String(w)}`} />
                        ))}
                    </Page>
                );
            case 'bUntil':
                return (
                    <Page header={header(back, t('booking.blockTitle'))} bottom={<BottomButton label={t('common.save')} onPress={back} testID="klub-block-until-done" />}>
                        {question(t('booking.blockUntil'))}
                        <DateStep byDay value={block.until} onChange={(v) => { if (v) setB({ until: v }); }} min={block.day} today={today} testID="klub-block-until-step" />
                    </Page>
                );
            case 'bDone':
                return (
                    <Page header={header(() => setLevels([]), t('booking.blockTitle'))} testID="klub-block-done"
                        bottom={<BottomButton label={t('whatIs.done')} onPress={() => setLevels([])} testID="klub-block-done-close" />}>
                        <PageAnswer tone={{ kind: 'good', word: t('booking.blockAdded') }} line={`${courtName(block.placeID)} · ${block.start}–${block.end} · ${daysWords}`} />
                        <BookingClashes clubID={clubID} clashes={clashes} testID="klub-block-clashes" />
                    </Page>
                );
            case 'removeBlock':
                return (
                    <Ask
                        header={{ title: t('booking.courtsTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={t('booking.removeBlockQuestion')}
                        body={removing ? `${timeRange(removing.StartLocal, removing.EndLocal)} · ${busyTitle(removing, t)}. ${t('booking.removeBlockBody')}` : null}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'klub-block-remove-no' },
                            { label: t('booking.removeBlock'), look: 'danger', busy, onPress: () => { void removeBlock(); }, testID: 'klub-block-remove-ok' },
                        ]}
                        error={error}
                        testID="klub-block-remove-ask"
                    />
                );
            default:
                return null;
        }
    };
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-courts-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 70: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    // A busy time with nothing to open: as a row's words, no target.
    item: { alignSelf: 'stretch', justifyContent: 'center', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
    itemTitle: { fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
