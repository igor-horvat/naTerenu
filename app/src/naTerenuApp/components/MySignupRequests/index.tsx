import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSignupService, type MySignupRequest } from '@library/services/signupService';

import { Ask } from '../Ask';
import { BottomButton } from '../BottomButton';
import { Page } from '../Page';
import { PageAnswer } from '../PageAnswer';
import { Row } from '../Row';
import { ScreenHeader } from '../ScreenHeader';
import { SwipeBackWrapper } from '../SwipeBackWrapper';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { SIGNUP_STATUS_KEY } from '../../utils/consents';
import { dateLocale } from '../../utils/dateLocale';
import { fullName } from '../../utils/members';
import { signupActions, signupAsked, signupDay, signupTone } from '../../utils/clubsView';
import { toneColors } from '../../utils/tone';
import { makeStyles as makePageStyles } from './styles';

/**
 * MY SIGN-UP REQUESTS AND WHERE EACH STANDS (PLAN §3.3 step 4; task 11): waiting, approved (with the membership it became),
 * refused with the club's reason, withdrawn. The club's QUESTION is answered on the request's page; an open request can be
 * WITHDRAWN there. Read again when the socket says anything happened (the club's decision is an alert).
 *
 * **Moji klubovi (task 60)** and **the sign-up form (task 61: its first screen and its sent page, the requests sent to that
 * club)** draw the requests as rows from `useMySignupRequests` (a failed read says so) and open each one's page,
 * `SignupRequestPage`, below. The old card the form drew under it went with task 61.
 */

// ── Moji klubovi (task 60): the rows' data and each request's page ──────────────────────────────────────────────────────

/** "9. 12. 2026." (the old badge's day). */
export const signupDayText = (v: string | null): string => (v ? new Date(v).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : '');

/**
 * My sign-up requests (GET /signup-requests/mine, the sender's only), read when the screen opens, when `reloadKey` changes (back
 * on top: one sent from a club's form shows; the form's own send) and on the socket's bump, as the card was; only while `enabled`. `rows` null until the first answer;
 * `failed` when the last read failed (the card was silent: Moji klubovi now says so with a retry row).
 */
export function useMySignupRequests(reloadKey?: unknown, enabled = true): { rows: MySignupRequest[] | null; failed: boolean; load: () => Promise<void> } {
    const svc = useSignupService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [rows, setRows] = useState<MySignupRequest[] | null>(null);
    const [failed, setFailed] = useState(false);
    const load = useCallback(async () => {
        const r = await svc.mine();
        if (r.success && r.data) { setRows(r.data.requests ?? []); setFailed(false); } else setFailed(true);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // `enabled` false (the sign-up form signed out: the old card was drawn only signed in): no read, nothing shown.
    useEffect(() => { if (enabled) void load(); else { setRows(null); setFailed(false); } }, [load, reloadKey, bump, enabled]);
    return { rows, failed, load };
}

/**
 * One sign-up request's page (task 60; Appendix A.22 item 223): the name and "NK Primjer · U11" as the answer, the status in
 * words with its day in its tone ("Odbijen · 9. 12. 2026."), "Klub još nije odgovorio.", the club's reason, the club's question
 * with my answer; **Vaš odgovor klubu** typed with **Pošaljite odgovor** at the bottom while the question waits for me;
 * **Otvorite članstvo** at the bottom on an approved one; **Povucite zahtjev** a row on an open one, ASKING ON THE PAGE with the
 * old alert's words (`Ask`, its own level). The same calls as the card. testIDs as the card's, per request.
 */
export function SignupRequestPage({ request: r, onBack, onChanged, onOpenMembership }: {
    request: MySignupRequest;
    onBack: () => void;
    /** Read the list again after a write. */
    onChanged: () => Promise<void>;
    onOpenMembership?: (memberID: number) => void;
}) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makePageStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useSignupService();
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const [answer, setAnswer] = useState('');
    const [busy, setBusy] = useState<'answer' | 'withdraw' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [asking, setAsking] = useState(false);
    const id = String(r.RequestID);
    const acts = signupActions(r, !!onOpenMembership);
    const tone = signupTone(r.Status);

    const sendAnswer = async () => {
        const text = answer.trim();
        if (!text) return;
        setBusy('answer'); setError(null);
        const res = await svc.answer(r.RequestID, text);
        if (res.success) { setAnswer(''); await onChanged(); } else setError(res.error ?? t('signup.failed'));
        setBusy(null);
    };
    const withdraw = async () => {
        setBusy('withdraw'); setError(null);
        const res = await svc.withdraw(r.RequestID);
        if (res.success) { await onChanged(); setBusy(null); setAsking(false); } else { setBusy(null); setError(res.error ?? t('signup.failed')); }
    };
    const closeAsk = () => { if (busy) return; setError(null); setAsking(false); };

    const bottom = acts.answer ? (
        <BottomButton label={t('signup.mine.answerSend')} busy={busy === 'answer'} disabled={!answer.trim() || isOffline}
            reason={isOffline ? t('profile.offlineHint') : !answer.trim() ? t('signup.mine.needAnswer') : null}
            onPress={() => { void sendAnswer(); }} testID={`signup-request-answer-send-${id}`} />
    ) : acts.openMembership && onOpenMembership ? (
        <BottomButton label={t('signup.mine.openMembership')} onPress={() => onOpenMembership(Number(r.MemberID))} testID={`signup-request-open-${id}`} />
    ) : null;

    const page = (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('signup.mine.title')} back={{ label: t('common.back'), onPress: onBack }} />} bottom={bottom} testID={`signup-request-page-${id}`}>
                <PageAnswer value={fullName(r)} line={[r.ClubName, r.GroupName].filter(Boolean).join(' · ')} />
                <Text style={[styles.note, { color: tone ? toneColors(colors, tone).text : colors.textPrimary }]} testID={`signup-request-status-${id}`}>
                    {t(SIGNUP_STATUS_KEY[r.Status] ?? 'app:signup.status.open')}{' · '}{signupDayText(signupDay(r))}
                </Text>
                {r.Status === 'open' && !signupAsked(r) ? <Text style={styles.line}>{t('signup.mine.waiting')}</Text> : null}
                {r.Status === 'refused' && r.DecideReason ? (
                    <View style={styles.noteBox}><Text style={styles.noteText} testID={`signup-request-reason-${id}`}>{t('signup.mine.reason', { reason: r.DecideReason })}</Text></View>
                ) : null}
                {signupAsked(r) ? (
                    <View style={styles.noteBox}>
                        <Text style={styles.noteText} testID={`signup-request-question-${id}`}>{t('signup.mine.question', { question: r.Question })}</Text>
                        {r.Answer ? <Text style={styles.noteText}>{t('signup.mine.answered', { answer: r.Answer })}</Text> : null}
                    </View>
                ) : null}
                {acts.answer ? (
                    <TextInput
                        style={[styles.input, { minHeight: sizes.heights.tile }]} value={answer} multiline maxLength={500} onChangeText={setAnswer}
                        placeholder={t('signup.mine.answerPlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('signup.mine.answerPlaceholder')}
                        testID={`signup-request-answer-${id}`}
                    />
                ) : null}
                {error && !asking ? (
                    <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="signup-requests-error">{error}</Text>
                ) : null}
                {acts.withdraw ? (
                    <Row title={t('signup.mine.withdraw')} danger disabled={busy !== null || isOffline} onPress={() => { setError(null); setAsking(true); }} testID={`signup-request-withdraw-${id}`} />
                ) : null}
            </Page>
        </View>
    );

    return (
        <SwipeBackWrapper parent={page} onBack={closeAsk}>
            {asking ? (
                <Ask
                    header={{ title: t('signup.mine.title'), back: { label: t('common.back'), onPress: closeAsk } }}
                    question={t('signup.mine.withdrawTitle')} body={t('signup.mine.withdrawBody', { name: fullName(r), club: r.ClubName })}
                    actions={[
                        { label: t('common.cancel'), look: 'secondary', onPress: closeAsk, testID: `signup-request-withdraw-${id}-no` },
                        { label: t('signup.mine.withdraw'), look: 'danger', busy: busy === 'withdraw', disabled: isOffline, onPress: () => { void withdraw(); }, testID: `signup-request-withdraw-${id}-ok` },
                    ]}
                    error={error} testID={`signup-request-withdraw-${id}-ask`}
                />
            ) : null}
        </SwipeBackWrapper>
    );
}
