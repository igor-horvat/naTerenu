import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CHAT_LIMITS, useChatService, type ConcernClub } from '@library/services/chatService';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import {
    CONCERN_WHAT_IS, concernFirstClub, concernLoadState, concernPicksClub, concernReceiver, concernSendReason, concernSentLine,
} from '../../utils/concernView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * ☰ › "PRIJAVI ZABRINUTOST" (PLAN §4.9 rule 10; task 18): a concern that is not about one message, to the club's
 * SAFEGUARDING CONTACT (the presidents when none is set) -- the form names who receives it, never a contact detail. The text
 * is encrypted by the API before it is stored and the alert names the club only. THE FORM SAYS IT FIRST: urgent cases go to
 * the police (192), and everyone in sport has a duty to report abuse (Zakon o sportu čl. 29/2). Anybody with standing in a
 * club (a role, their own record, a guardian of a member) may send one; a helper is told the API's sentence.
 *
 * **Task 63 rebuilt it for one hand** (first-level in both modes' ☰; docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix
 * A.28 items 266–267; its rules utils/concernView.ts): THE POLICE'S LINE a row on top (`concern-police`: on a phone it dials 192,
 * in a browser it is text, as before), the duty to report as the answer's line (`concern-duty`); **Klub** as Choice buttons where
 * there are several (`concern-club-<id>`), "Prijavu prima: …" and who reads the text as lines (`concern-receiver`); the text typed
 * (`concern-text`), its minimum said above **Pošalji prijavu** (`concern-send`, at the bottom, unasked: the page is the question);
 * the sent state as the answer (`concern-sent`) with Gotovo (`concern-done`) and Nova prijava (`concern-again`); a failed load a
 * retry row (`concern-load-error`: it said "none"), "none" only when the API sent none (`concern-none`); the intro in Što je ovo?
 * (`concern-what-is`); a failed send in its tone (`concern-error`).
 */
interface ConcernScreenProps {
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

export default function ConcernScreen({ onClose, onOpenWhatIs, onOpenHelp }: ConcernScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const chat = useChatService();
    const activeClubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const [clubs, setClubs] = useState<ConcernClub[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [clubID, setClubID] = useState(0);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<{ toContact: boolean; club: string } | null>(null);

    const loadClubs = useCallback(() => {
        setLoadError(null);
        void chat.concernClubs().then((res) => {
            if (!res.success || !res.data) { setClubs(null); setLoadError(res.error ?? t('chat.loadFailed')); return; }
            setClubs(res.data.clubs);
            setClubID(concernFirstClub(res.data.clubs, activeClubID));
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { loadClubs(); }, [loadClubs]);

    const club = clubs?.find((c) => c.ClubID === clubID) ?? null;
    const reasonKey = concernSendReason(clubID, text, CHAT_LIMITS.concernMin);
    const send = async () => {
        if (reasonKey || busy) return;
        setBusy(true); setError(null);
        const res = await chat.concern(clubID, text.trim());
        setBusy(false);
        if (!res.success || !res.data) { setError(res.error ?? t('chat.saveFailed')); return; }
        setSent({ toContact: Number(res.data.ToContact) === 1, club: club?.ClubName ?? '' });
        setText('');
    };
    const call192 = () => { if (Platform.OS !== 'web') void Linking.openURL('tel:192'); };
    const state = concernLoadState(clubs, !!loadError);

    // The police's line: a row that dials 192 on a phone; in a browser the same words as text (a row with nothing to do).
    const police = Platform.OS === 'web'
        ? <View style={[styles.police, { minHeight: sizes.heights.row }]} accessibilityRole="text" testID="concern-police"><Text style={styles.policeText}>🚨 {t('concern.police')}</Text></View>
        : <Row title={`🚨 ${t('concern.police')}`} wrap strong external onPress={call192} testID="concern-police" />;

    let bottom: React.ReactNode = null;
    if (sent) {
        bottom = <BottomButton label={t('whatIs.done')} onPress={onClose} testID="concern-done" />;
    } else if (state === 'form') {
        bottom = (
            <BottomButton label={t('concern.send')} disabled={!!reasonKey} busy={busy} reason={reasonKey ? t(reasonKey, { n: CHAT_LIMITS.concernMin }) : null}
                onPress={() => { void send(); }} testID="concern-send" />
        );
    }

    return (
        <View style={styles.container} testID="concern-screen">
            <Page header={<ScreenHeader title={t('concern.title')} back={{ label: t('chat.back'), onPress: onClose }} />} bottom={bottom}>
                {police}
                {sent ? (
                    <>
                        <View testID="concern-sent">
                            <PageAnswer tone={{ kind: 'good', word: `✓ ${t('concern.sentTitle')}` }} line={concernSentLine(sent.toContact, sent.club, t)} />
                        </View>
                        <Row title={t('concern.again')} onPress={() => setSent(null)} testID="concern-again" />
                    </>
                ) : (
                    <>
                        <View testID="concern-duty"><PageAnswer line={t('concern.duty')} /></View>
                        {state === 'loading' ? <ActivityIndicator style={styles.loading} /> : null}
                        {state === 'failed' ? <Row title={loadError ?? ''} line={t('schedule.retry')} wrap onPress={loadClubs} testID="concern-load-error" /> : null}
                        {state === 'none' ? <Text style={styles.line} testID="concern-none">{t('concern.noClub')}</Text> : null}
                        {state === 'form' ? (
                            <>
                                {concernPicksClub(clubs) ? (
                                    <>
                                        <Text style={styles.question} accessibilityRole="header">{t('concern.club')}</Text>
                                        {(clubs ?? []).map((c) => (
                                            <Choice key={c.ClubID} label={c.ClubName} chosen={c.ClubID === clubID} onPress={() => setClubID(c.ClubID)} testID={`concern-club-${c.ClubID}`} />
                                        ))}
                                    </>
                                ) : null}
                                {club ? <Text style={styles.line} testID="concern-receiver">{concernReceiver(club, t)}</Text> : null}
                                <Text style={styles.line}>{t('concern.private')}</Text>
                                <Text style={styles.question} accessibilityRole="header">{t('concern.text')}</Text>
                                <TextInput style={[styles.input, { minHeight: sizes.heights.tile * 2 }]} value={text} onChangeText={setText} multiline maxLength={CHAT_LIMITS.concernMax}
                                    placeholder={t('concern.placeholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('concern.text')} testID="concern-text" />
                                {error ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="concern-error">{error}</Text> : null}
                            </>
                        ) : null}
                    </>
                )}
                <WhatIsRow name="concern.title" texts={CONCERN_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="concern-what-is" />
            </Page>
        </View>
    );
}
