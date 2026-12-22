import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useBookingsService, type BookingDetail } from '@library/services/bookingsService';
import { formatEur } from '@library/services/feesService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { BottomButton } from '../../components/BottomButton';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { BOOKING_WHAT_IS, bookingFacts, bookingMoneyFacts, bookingPage, cancelReasonOk, contactRows, lateCancelAsk, noShowAction } from '../../utils/bookingView';
import { dateLocale } from '../../utils/dateLocale';
import { dateInWords } from '../../utils/dateStep';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface BookingScreenProps {
    bookingID: number;
    onClose: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: the staff's reason, the question; Nije došao's question (task 71). */
type Level = 'reason' | 'ask' | 'noShow';

/**
 * REZERVACIJA (/rezervacija/<id>; PLAN §4.18 step 6; task 70): a booking's page -- the court, the day and the time, for whom, the
 * players (names), who booked it (staff, the booker), the cancel window. **Otkaži rezervaciju** while the API says `CanCancel`
 * (the booker or the member until the rule's time; staff any time), asking on the page; staff cancelling somebody else's
 * booking type a reason first (the booker gets it as an alert and a push). After the rule's time the club's contact instead
 * (`TooLate`). A helper reads it and gets no button. Nothing here decides: BookingGet / BookingCancel do.
 * TASK 71: the frozen price, a late cancel's and a no-show's words, its charges (the booker, a guardian, the president and the
 * treasurer); staff get **Nije došao** once it started (asking on the page: the club's fee is its own charge) and take it back the
 * same way; a staff cancel inside the window asks the club's rule or without a charge (`lateCancelAsk`: Waive).
 */
export default function BookingScreen({ bookingID, onClose, onOpenWhatIs, onOpenHelp }: BookingScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useBookingsService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [data, setData] = useState<BookingDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const r = await svc.get(bookingID);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('booking.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [bookingID]);
    useEffect(() => { void load(); }, [load, bump]);

    const view = data ? bookingPage(data, t) : null;
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';
    const late = data ? lateCancelAsk(data) : null;
    const noShow = data ? noShowAction(data) : null;
    const cancel = async (waive = false) => {
        if (busy || !view) return;
        setBusy(true); setError(null);
        const r = await svc.cancel(bookingID, reason.trim(), waive);
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('booking.cancelFailed')); return; }
        setLevels([]); setReason('');
        void load();
    };
    const markNoShow = async () => {
        if (busy || !noShow) return;
        setBusy(true); setError(null);
        const r = await svc.noShow(bookingID, noShow === 'mark');
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('booking.noShowFailed')); return; }
        setLevels([]);
        void load();
    };
    const back = () => { setError(null); setLevels((l) => l.slice(0, -1)); };
    const startCancel = () => { setError(null); setLevels(view?.needsReason ? ['reason'] : ['ask']); };

    const dayWords = data ? (dateInWords(data.booking.StartLocal.slice(0, 10), dateLocale()) ?? data.booking.StartLocal.slice(0, 10)) : '';
    const errorLine = error ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="booking-error">{error}</Text>
    ) : null;

    const contacts = data ? contactRows(data.club) : [];
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('booking.pageTitle')} back={{ label: t('common.back'), onPress: onClose }} />}
                refreshing={false} onRefresh={() => void load()}
                bottom={view?.action === 'cancel' ? <BottomButton label={t('booking.cancel')} look="danger" onPress={startCancel} testID="booking-cancel" /> : null}
                testID="booking-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="booking-load-error" /> : null}
                {data && view ? (
                    <>
                        <PageAnswer tone={{ kind: view.tone, word: view.word }} line={`${data.booking.Court} · ${data.club.ClubName}`} testID="booking-answer" />
                        <Facts items={bookingFacts(data, dayWords, t)} testID="booking-facts" />
                        {bookingMoneyFacts(data, t, lang).length > 0 ? <Facts items={bookingMoneyFacts(data, t, lang)} testID="booking-money" /> : null}
                        {noShow ? (
                            <Row title={noShow === 'mark' ? t('booking.noShowMark') : t('booking.noShowUnmark')}
                                line={noShow === 'mark' && Number(data.my.NoShowCents ?? 0) > 0 ? t('booking.noShowFeeLine', { amount: formatEur(Number(data.my.NoShowCents), lang) }) : null}
                                danger={noShow === 'mark'} onPress={() => { setError(null); setLevels(['noShow']); }} testID="booking-no-show" />
                        ) : null}
                        {view.action === 'contact' ? (
                            <>
                                <Text style={styles.line} testID="booking-too-late">{t('booking.tooLate', { n: data.my.CancelHours })}</Text>
                                {contacts.map((c) => (
                                    <Row key={c.kind} title={c.kind === 'phone' ? t('booking.callClub') : t('booking.mailClub')} value={c.value} external
                                        onPress={() => { void Linking.openURL(c.url); }} testID={`booking-contact-${c.kind}`} />
                                ))}
                                {contacts.length === 0 ? <Text style={styles.line}>{t('booking.noContact')}</Text> : null}
                            </>
                        ) : null}
                        {errorLine}
                        <WhatIsRow name="booking.pageTitle" texts={[...BOOKING_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="booking-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const reasonLevel = (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('booking.pageTitle')} back={{ label: t('common.back'), onPress: back }} />}
                bottom={<BottomButton label={t('booking.next')} disabled={!cancelReasonOk(reason, true)} reason={cancelReasonOk(reason, true) ? null : t('booking.reasonNeeded')}
                    onPress={() => setLevels(['reason', 'ask'])} testID="booking-reason-next" />}
                testID="booking-reason-page">
                <Text style={styles.question} accessibilityRole="header">{t('booking.reasonQuestion')}</Text>
                <Text style={styles.line}>{t('booking.reasonLine')}</Text>
                <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={reason} onChangeText={setReason} maxLength={200} autoFocus
                    accessibilityLabel={t('booking.reasonQuestion')} testID="booking-reason" />
            </Page>
        </View>
    );
    const cancelBody = view?.needsReason ? t('booking.cancelBodyStaff', { reason: reason.trim() }) : t('booking.cancelBody');
    const askLevel = (
        <View style={styles.container}>
            <Ask
                header={{ title: t('booking.pageTitle'), back: { label: t('common.back'), onPress: back } }}
                question={late ? t('booking.lateQuestion') : t('booking.cancelQuestion')}
                body={late ? `${cancelBody} ${t('booking.lateBody', { amount: formatEur(late.owes, lang) })}` : cancelBody}
                actions={late ? [
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'booking-cancel-no' },
                    { label: t('booking.lateWaive'), look: 'danger', busy, onPress: () => { void cancel(true); }, testID: 'booking-cancel-waive' },
                    { label: t('booking.lateKeep', { amount: formatEur(late.owes, lang) }), look: 'danger', busy, onPress: () => { void cancel(false); }, testID: 'booking-cancel-ok' },
                ] : [
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'booking-cancel-no' },
                    { label: t('booking.cancel'), look: 'danger', busy, onPress: () => { void cancel(); }, testID: 'booking-cancel-ok' },
                ]}
                error={error}
                testID="booking-cancel-ask"
            />
        </View>
    );
    const noShowLevel = (
        <View style={styles.container}>
            <Ask
                header={{ title: t('booking.pageTitle'), back: { label: t('common.back'), onPress: back } }}
                question={noShow === 'unmark' ? t('booking.noShowUnmarkQuestion') : t('booking.noShowQuestion')}
                body={noShow === 'unmark' ? t('booking.noShowUnmarkBody')
                    : Number(data?.my.NoShowCents ?? 0) > 0 && data?.booking.ForMemberID ? t('booking.noShowBodyFee', { amount: formatEur(Number(data.my.NoShowCents), lang) })
                        : t('booking.noShowBody')}
                actions={[
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'booking-no-show-no' },
                    { label: noShow === 'unmark' ? t('booking.noShowUnmark') : t('booking.noShowMark'), look: 'danger', busy, onPress: () => { void markNoShow(); }, testID: 'booking-no-show-ok' },
                ]}
                error={error}
                testID="booking-no-show-ask"
            />
        </View>
    );
    const levelOf = (l: Level) => (l === 'reason' ? reasonLevel : l === 'noShow' ? noShowLevel : askLevel);
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="booking-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 70: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
