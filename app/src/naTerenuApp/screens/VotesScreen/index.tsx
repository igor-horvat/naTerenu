import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useVotesService, type MinorVoteConsentRow, type VotesMine } from '@library/services/votesService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { toneColors } from '../../utils/tone';
import { VOTES_WHAT_IS, consentFacts, consentRow, voteGroups, voteRow, votesEmpty, type Lang } from '../../utils/voteView';
import type { WhatIsParams } from '../../utils/whatIsView';

interface VotesScreenProps {
    onClose: () => void;
    onOpenVote: (voteID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * ☰ › GLASANJA (/glasanja; PLAN §4.25; task 80): the club votes called for me and my children, one row per vote -- "1/2027 ·
 * Godišnja skupština", its club, its body, BINDING OR A CONSULTATION ONLY, when it opens, and the right to vote in words ("Imaš pravo
 * glasa", "Luka nema pravo glasa"; the reason on the vote's page). A row opens the vote. Above them, the minors 14-17 of a club whose
 * statute lets minors vote: "Privola za glasanje: Ana Horvat" → the consent's text (a draft for the lawyer, said so), Pristajem · Ne
 * pristajem (a new MemberConsents row, never an edit; the API's MemberConsentSet). A helper gets nothing here (the API's). Calling a
 * vote, the statute and the roll's corrections are the console's. Its rules: utils/voteView.ts.
 */
export default function VotesScreen({ onClose, onOpenVote, onOpenWhatIs, onOpenHelp }: VotesScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useVotesService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: Lang = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<VotesMine | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [consentFor, setConsentFor] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const r = await svc.mine(lang);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('votes.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lang]);
    useEffect(() => { void load(); }, [load, bump]);
    const refresh = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };

    const answer = async (memberID: number, given: boolean) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await svc.consent(memberID, given, lang);
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('votes.failed')); return; }
        setData(r.data);
        setConsentFor(null);
    };

    const groups = data ? voteGroups(data.votes) : [];
    const consents = data?.consents ?? [];
    const empty = votesEmpty(!!data, groups.length, consents.length, t);
    const header = (onBack: () => void) => <ScreenHeader title={t('votes.title')} back={{ label: t('common.back'), onPress: onBack }} />;

    const listLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={refreshing} onRefresh={refresh} testID="votes-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => { setLoadError(null); void load(); }} testID="votes-error" /> : null}
                {consents.map((c) => {
                    const v = consentRow(c, t);
                    return <Row key={`c-${c.MemberID}`} icon="✍️" title={v.title} line={v.line} value={v.value} valueTone={v.valueTone} wrap
                        onPress={() => { setError(null); setConsentFor(c.MemberID); }} testID={`votes-consent-${c.MemberID}`} />;
                })}
                {empty ? <Text style={styles.line} testID="votes-none">{empty}</Text> : null}
                {groups.map((g) => {
                    const v = voteRow(g, t, lang);
                    return <Row key={g.vote.VoteID} icon="🗳️" title={v.title} line={v.line} value={v.value} valueTone={v.valueTone} valueWrap wrap
                        onPress={() => onOpenVote(g.vote.VoteID)} testID={`votes-row-${g.vote.VoteID}`} />;
                })}
                <WhatIsRow name="votes.title" texts={VOTES_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="votes-what-is" />
            </Page>
        </View>
    );

    const c: MinorVoteConsentRow | undefined = consents.find((x) => x.MemberID === consentFor);
    const consentLevel = c ? (
        <View style={styles.container}>
            <Page header={header(() => setConsentFor(null))} testID="votes-consent-page">
                <PageAnswer value={consentRow(c, t).title} line={consentRow(c, t).value} testID="votes-consent-answer" />
                <View style={styles.card} testID="votes-consent-text">
                    <Text style={styles.cardTitle} accessibilityRole="header">{c.text.Title}</Text>
                    <Text style={styles.body} selectable>{c.text.Body}</Text>
                </View>
                {Number(data?.Draft ?? 0) === 1 ? <Text style={styles.line} testID="votes-consent-draft">{t('votes.consentDraft')}</Text> : null}
                <Facts items={consentFacts(c, t, lang)} testID="votes-consent-facts" />
                <Text style={styles.line}>{t('votes.consentLine')}</Text>
                <View style={[styles.pair, { gap: sizes.gap }]}>
                    <Choice half label={t('votes.consentYes')} chosen={Number(c.Has) === 1} onPress={() => { void answer(c.MemberID, true); }} testID="votes-consent-yes" />
                    <Choice half label={t('votes.consentNo')} onPress={() => { void answer(c.MemberID, false); }} testID="votes-consent-no" />
                </View>
                {busy ? <ActivityIndicator /> : null}
                {error ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="votes-consent-error">{error}</Text> : null}
            </Page>
        </View>
    ) : null;

    return (
        <View style={styles.container} testID="votes-screen">
            <SwipeBackWrapper parent={listLevel} onBack={() => setConsentFor(null)}>
                {consentLevel}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 80: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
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
