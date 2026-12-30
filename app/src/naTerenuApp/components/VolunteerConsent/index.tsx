import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useVolunteersService, type VolunteeringMine } from '@library/services/volunteersService';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { toneColors } from '../../utils/tone';
import { fullName, type Lang } from '../../utils/volunteerView';
import { Choice } from '../Choice';
import { Facts } from '../Facts';
import { Page } from '../Page';
import { PageAnswer } from '../PageAnswer';
import { ScreenHeader } from '../ScreenHeader';

interface VolunteerConsentProps {
    /** the child's member record */
    memberID: number;
    lang: Lang;
    /** what Volontiranje already read (the list), or null: the page reads it itself (an action's page) */
    mine: VolunteeringMine | null;
    onBack: () => void;
    /** the answer saved: the fresh Volontiranje */
    onDone: (mine: VolunteeringMine) => void;
}

/**
 * PRIVOLA ZA VOLONTIRANJE (task 83; PLAN §4.28 step 3; Zakon o volonterstvu čl. 12(1), 13(2)): the legal representative's WRITTEN
 * consent to a minor's volunteering, given in the app by a full guardian -- the text the API sends (a draft for the lawyer, said so),
 * the club, its version, Pristajem · Ne pristajem: a new MemberConsents row (purpose `volunteering`), never an edit; the API stamps
 * the version. Drawn as a level of Volontiranje and of an action's page (both pass their own Back).
 */
export function VolunteerConsent({ memberID, lang, mine, onBack, onDone }: VolunteerConsentProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useVolunteersService();
    const [data, setData] = useState<VolunteeringMine | null>(mine);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const r = await svc.mine(lang);
        if (r.success && r.data) setData(r.data); else setError(r.error ?? t('volunteer.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lang]);
    useEffect(() => { if (!mine) void load(); }, [mine, load]);

    const p = (data?.people ?? []).find((x) => x.MemberID === memberID && x.Level === 'full') ?? null;
    const answer = async (given: boolean) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await svc.consent(memberID, given, lang);
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('volunteer.failed')); return; }
        onDone(r.data);
    };

    return (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('volunteer.consentTitle')} back={{ label: t('common.back'), onPress: onBack }} />} testID="volunteer-consent-page">
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {p ? (
                    <>
                        <PageAnswer value={t('volunteer.consentRow', { name: fullName(p) })} line={Number(p.Consent) === 1 ? t('volunteer.consentGiven') : t('volunteer.consentWaits')} testID="volunteer-consent-answer" />
                        {p.consent ? (
                            <View style={styles.card} testID="volunteer-consent-text">
                                <Text style={styles.cardTitle} accessibilityRole="header">{p.consent.Title}</Text>
                                <Text style={styles.body} selectable>{p.consent.Body}</Text>
                            </View>
                        ) : null}
                        {Number(data?.Draft ?? 0) === 1 ? <Text style={styles.line} testID="volunteer-consent-draft">{t('volunteer.consentDraft')}</Text> : null}
                        <Facts items={[[t('volunteer.factClub'), p.ClubName], [t('volunteer.factVersion'), p.consent?.Version ?? '']].filter(([, v]) => v !== '') as [string, string][]} testID="volunteer-consent-facts" />
                        <Text style={styles.line}>{t('volunteer.consentLine')}</Text>
                        <View style={[styles.pair, { gap: sizes.gap }]}>
                            <Choice half label={t('volunteer.consentYes')} chosen={Number(p.Consent) === 1} onPress={() => { void answer(true); }} testID="volunteer-consent-yes" />
                            <Choice half label={t('volunteer.consentNo')} onPress={() => { void answer(false); }} testID="volunteer-consent-no" />
                        </View>
                        {busy ? <ActivityIndicator /> : null}
                    </>
                ) : data ? <Text style={styles.line} testID="volunteer-consent-none">{t('volunteer.consentNone')}</Text> : null}
                {error ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="volunteer-consent-error">{error}</Text> : null}
            </Page>
        </View>
    );
}

// Task 83: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    pair: { flexDirection: 'row', alignSelf: 'stretch' },
    // The consent's text: text to read (R3's exception), selectable, at the body size.
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        gap: spacing.xs, ...sharedShadows.card,
    },
    cardTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading },
    body: { fontSize: FONTS.body, lineHeight: 24, color: c.textBody },
});
