import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useBookingsService, type BookingClash } from '@library/services/bookingsService';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { clashLine, clashOutcome, clashReasonOk } from '../../utils/bookingView';
import { toneColors } from '../../utils/tone';
import { BottomButton } from '../BottomButton';
import { Row } from '../Row';

interface BookingClashesProps {
    clubID: number;
    clashes: readonly BookingClash[];
    testID?: string;
}

/**
 * THE BOOKINGS UNDER A NEW EVENT OR BLOCK (task 70, PLAN §4.18 step 3): the clash warning lists them (the court, the day, the
 * time, for whom; never a contact), and the board may cancel them all with ONE reason, asked on the page: Otkaži rezervacije →
 * the reason typed → Odustani · Otkaži rezervacije. The bookers get an alert and a push with the reason (BookingCancel). A
 * saved event or block is never undone here: leaving the bookings is a choice too.
 */
export function BookingClashes({ clubID, clashes, testID = 'booking-clashes' }: BookingClashesProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useBookingsService();
    const [asking, setAsking] = useState(false);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [outcome, setOutcome] = useState<string | null>(null);
    if (clashes.length === 0) return null;

    const cancelAll = async () => {
        if (busy || !clashReasonOk(reason)) return;
        setBusy(true); setError(null);
        const r = await svc.cancelMany(clubID, clashes.map((c) => c.BookingID), reason.trim());
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('booking.cancelFailed')); return; }
        setOutcome(clashOutcome(r.data, t));
        setAsking(false);
    };
    const warn = toneColors(colors, 'warn');
    return (
        <View style={[styles.card, { gap: sizes.gap, borderColor: warn.text }]} testID={testID}>
            <Text style={styles.title}>{t('booking.clashTitle', { n: clashes.length })}</Text>
            {clashes.map((c) => <Text key={c.BookingID} style={styles.line} testID={`${testID}-${String(c.BookingID)}`}>{clashLine(c)}</Text>)}
            {outcome ? <Text style={[styles.line, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID={`${testID}-done`}>{outcome}</Text> : null}
            {!outcome && !asking ? <Text style={styles.line}>{t('booking.clashHint')}</Text> : null}
            {!outcome && !asking ? <Row title={t('booking.clashCancel')} danger onPress={() => setAsking(true)} testID={`${testID}-cancel`} /> : null}
            {!outcome && asking ? (
                <>
                    <Text style={styles.line}>{t('booking.clashReason')}</Text>
                    <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={reason} onChangeText={setReason} maxLength={200} autoFocus
                        accessibilityLabel={t('booking.clashReason')} testID={`${testID}-reason`} />
                    {error ? <Text style={[styles.line, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite">{error}</Text> : null}
                    <BottomButton placement="inCard" label={t('booking.clashCancel')} look="danger" busy={busy} disabled={!clashReasonOk(reason)}
                        reason={clashReasonOk(reason) ? null : t('booking.reasonNeeded')} onPress={() => { void cancelAll(); }} testID={`${testID}-ok`}
                        beside={{ label: t('common.cancel'), look: 'secondary', onPress: () => setAsking(false), testID: `${testID}-no` }} />
                </>
            ) : null}
        </View>
    );
}

const makeStyles = (c: AppColors) => StyleSheet.create({
    card: { alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md },
    title: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.appBackground, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
