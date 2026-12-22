import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLadderService, type ChallengeDetail, type DisputeDecision } from '@library/services/ladderService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { DateStep } from '../../components/DateStep';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { TimeStep } from '../../components/TimeStep';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import {
    LADDER_WHAT_IS, MAX_TIMES, challengeActions, challengeAnswer, challengeFacts, disputeReasonOk, emptyResult, localNow, nextTime, parseSets, proposedTimes,
    resultBody, resultStepReason, resultSteps, resultSummary, scoreCheck, shortDay, shortTime, timesLastDay, timesReason, type ResultDraft, type ResultKind, type ResultStep,
} from '../../utils/ladderView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface ChallengeScreenProps {
    challengeID: number;
    onClose: () => void;
    onOpenLadder: (ladderID: number) => void;
    onOpenBookCourt: (p: { clubID: number; challengeID: number }) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: Prihvaćam's times, Odbijam's question, the pick, the result's walk, Ne slažem se, the board's decision, Povuci. */
type Level =
    | 'times' | 'declineAsk' | 'pick' | 'withdrawAsk' | 'dispute'
    | `result-${ResultStep}`
    | 'decide' | 'decideScore' | 'decideNote';

/**
 * IZAZOV (/izazov/<id>; PLAN §4.20 steps 3-4; task 73): one challenge's page -- what it waits for in my words, the two players with
 * their places, the deadlines, the times, the court, the result. What it offers is exactly the API's `my.Can*`: the challenged side
 * **Prihvaćam** (up to three times, each a day and an hour by 15 minutes, until the last day to play) or **Odbijam** (asking: it counts
 * as the ladder's rule for no answer); the challenger Odaberite termin and Povuci izazov; both sides **Rezerviraj teren** (task 70's
 * booking with both players filled in) and **Upiši rezultat** (Kako je završilo? → the sets as tennis writes them, from the
 * challenger's side → the summary → Spremi); the other side **Potvrđujem** or **Ne slažem se** (a reason: the board decides); the board
 * Odluči. For a child its guardians act and see everything. A CHALLENGE HAS NO CHAT: its times and answers are fields (PLAN §4.9
 * rule 1). Nothing here decides: LadderChallengeGet and the challenge's procs do.
 */
export default function ChallengeScreen({ challengeID, onClose, onOpenLadder, onOpenBookCourt, onOpenWhatIs, onOpenHelp }: ChallengeScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useLadderService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<ChallengeDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [times, setTimes] = useState<string[]>([]);
    const [draft, setDraft] = useState<ResultDraft>(emptyResult());
    const [reason, setReason] = useState('');
    const [decision, setDecision] = useState<DisputeDecision | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const r = await svc.challengeGet(challengeID);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('ladder.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [challengeID]);
    useEffect(() => { void load(); }, [load, bump]);

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('ladder.failed')); return; }
        setLevels([]); setReason(''); setDecision(null); setDraft(emptyResult());
        void load();
    };

    const c = data?.challenge;
    const names = { challenger: c?.ChallengerName ?? '', challenged: c?.ChallengedName ?? '' };
    const actions = data ? challengeActions(data.my) : [];
    const answer = data ? challengeAnswer(data, t, lang) : null;
    const lastDay = c ? timesLastDay(c) : '';
    const now = localNow();

    const header = (onBack: () => void) => <ScreenHeader title={t('ladder.challengeTitle')} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const typed = (value: string, onChange: (v: string) => void, label: string, testID: string, placeholder: string, multiline = false) => (
        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={value} onChangeText={onChange} autoFocus maxLength={300} multiline={multiline}
            placeholder={placeholder} placeholderTextColor={colors.textSecondary} accessibilityLabel={label} testID={testID} />
    );

    const startTimes = () => { if (c) setTimes([nextTime([], c.Today, lastDay)]); push('times'); };
    const startResult = () => { setDraft(emptyResult()); push('result-kind'); };
    const resultNext = (at: ResultStep, d: ResultDraft = draft) => {
        const walk = resultSteps(d.kind);
        const i = walk.indexOf(at);
        push(`result-${walk[Math.min(i + 1, walk.length - 1)]}`);
    };

    // The bottom button is the first action the API allows; the rest are rows.
    const primary = actions[0];
    const bottom = !data || !primary ? null
        : primary === 'answer' ? (
            <BottomButton label={t('ladder.accept')} onPress={startTimes} testID="challenge-accept"
                beside={{ label: t('ladder.decline'), look: 'secondary', onPress: () => push('declineAsk'), testID: 'challenge-decline' }} />
        ) : primary === 'confirm' ? (
            <BottomButton label={t('ladder.confirm')} busy={busy} onPress={() => { void run(() => svc.confirm(challengeID)); }} testID="challenge-confirm"
                beside={{ label: t('ladder.dispute'), look: 'secondary', onPress: () => { setReason(''); push('dispute'); }, testID: 'challenge-dispute' }} />
        ) : primary === 'decide' ? (
            <BottomButton label={t('ladder.decide')} onPress={() => { setDecision(null); setReason(''); setDraft({ ...emptyResult(), kind: 'sets' }); push('decide'); }} testID="challenge-decide" />
        ) : primary === 'pick' ? (
            <BottomButton label={t('ladder.pick')} onPress={() => push('pick')} testID="challenge-pick" />
        ) : primary === 'book' ? (
            <BottomButton label={t('ladder.bookCourt')} onPress={() => c && onOpenBookCourt({ clubID: Number(c.ClubID), challengeID })} testID="challenge-book" />
        ) : primary === 'enter' ? (
            <BottomButton label={t('ladder.enterResult')} onPress={startResult} testID="challenge-enter" />
        ) : (
            <BottomButton label={t('ladder.withdraw')} look="danger" onPress={() => push('withdrawAsk')} testID="challenge-withdraw" />
        );

    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={false} onRefresh={() => void load()} bottom={bottom} testID="challenge-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="challenge-load-error" /> : null}
                {data && c && answer ? (
                    <>
                        <PageAnswer value={answer.word} tone={answer.tone ? { kind: answer.tone, word: answer.word } : null} line={answer.line} testID="challenge-answer" />
                        <Facts items={challengeFacts(data, t, lang)} testID="challenge-facts" />
                        {actions.slice(1).map((a) => {
                            if (a === 'pick') return <Row key={a} title={t('ladder.pick')} onPress={() => push('pick')} testID="challenge-pick" />;
                            if (a === 'book') return <Row key={a} title={t('ladder.bookCourt')} line={t('ladder.bookCourtLine')} onPress={() => onOpenBookCourt({ clubID: Number(c.ClubID), challengeID })} testID="challenge-book" />;
                            if (a === 'enter') return <Row key={a} title={t('ladder.enterResult')} onPress={startResult} testID="challenge-enter" />;
                            if (a === 'withdraw') return <Row key={a} title={t('ladder.withdraw')} danger onPress={() => push('withdrawAsk')} testID="challenge-withdraw" />;
                            return null;
                        })}
                        <Row title={t('ladder.openLadder')} value={c.LadderName} onPress={() => onOpenLadder(Number(c.LadderID))} testID="challenge-ladder" />
                        <Text style={styles.line}>{t('ladder.noChatLine')}</Text>
                        {errorLine(error, 'challenge-error')}
                        <WhatIsRow name="ladder.challengeTitle" texts={[...LADDER_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="challenge-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const sendTimesReason = c ? timesReason(times, now, lastDay, t) : null;
    const setTime = (i: number, v: string) => setTimes((x) => x.map((y, j) => (j === i ? v : y)));
    const kindLabel = (k: ResultKind) => t(`ladder.kind.${k}`);
    const sideNames = (s: 1 | 2) => (s === 1 ? names.challenger : names.challenged);

    const renderLevel = (l: Level): React.ReactNode => {
        switch (l) {
            case 'times':
                return (
                    <Page header={header(back)} testID="challenge-times-page"
                        bottom={<BottomButton label={t('ladder.send')} busy={busy} disabled={!!sendTimesReason} reason={sendTimesReason}
                            onPress={() => { void run(() => svc.answer(challengeID, true, times)); }} testID="challenge-times-send" />}>
                        {question(t('ladder.timesQuestion'))}
                        <Text style={styles.line}>{t('ladder.timesLine', { day: shortDay(lastDay, lang) })}</Text>
                        {times.map((tm, i) => (
                            <View key={i} style={[styles.card, { gap: sizes.gap, padding: sizes.gap }]} testID={`challenge-time-${String(i + 1)}`}>
                                <Text style={styles.cardTitle}>{t('ladder.timeN', { n: i + 1 })}</Text>
                                <DateStep byDay value={tm.slice(0, 10)} onChange={(v) => v && setTime(i, `${v} ${tm.slice(11, 16)}`)} min={c?.Today ?? null} max={lastDay}
                                    today={c?.Today} testID={`challenge-time-${String(i + 1)}-day`} />
                                <TimeStep value={tm.slice(11, 16)} onChange={(v) => setTime(i, `${tm.slice(0, 10)} ${v}`)} minuteStep={15} label={t('ladder.timeN', { n: i + 1 })}
                                    testID={`challenge-time-${String(i + 1)}-clock`} />
                                {times.length > 1 ? <Row title={t('ladder.timeRemove')} danger onPress={() => setTimes((x) => x.filter((_, j) => j !== i))}
                                    testID={`challenge-time-${String(i + 1)}-remove`} /> : null}
                            </View>
                        ))}
                        {times.length < MAX_TIMES && c ? <Row title={t('ladder.timeAdd')} onPress={() => setTimes((x) => [...x, nextTime(x, c.Today, lastDay)])} testID="challenge-time-add" /> : null}
                        {errorLine(error, 'challenge-times-error')}
                    </Page>
                );
            case 'declineAsk':
                return (
                    <Ask header={{ title: t('ladder.challengeTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={t('ladder.declineAsk')} body={t(c?.Unanswered === 'nothing' ? 'ladder.declineNothing' : 'ladder.declineLoss', { name: names.challenger })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'challenge-decline-no' },
                            { label: t('ladder.decline'), look: 'danger', busy, onPress: () => { void run(() => svc.answer(challengeID, false)); }, testID: 'challenge-decline-ok' },
                        ]}
                        error={error} testID="challenge-decline-ask" />
                );
            case 'pick':
                return (
                    <Page header={header(back)} testID="challenge-pick-page">
                        {question(t('ladder.pickQuestion'))}
                        {c ? proposedTimes(c).map((x) => (
                            <Choice key={x.n} label={shortTime(x.local, lang)} chosen={Number(c.PickedTime) === x.n}
                                onPress={() => { void run(() => svc.pick(challengeID, x.n)); }} testID={`challenge-pick-${String(x.n)}`} />
                        )) : null}
                        {errorLine(error, 'challenge-pick-error')}
                    </Page>
                );
            case 'withdrawAsk':
                return (
                    <Ask header={{ title: t('ladder.challengeTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={t('ladder.withdrawAsk')} body={t('ladder.withdrawBody', { name: names.challenged })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'challenge-withdraw-no' },
                            { label: t('ladder.withdraw'), look: 'danger', busy, onPress: () => { void run(() => svc.withdraw(challengeID)); }, testID: 'challenge-withdraw-ok' },
                        ]}
                        error={error} testID="challenge-withdraw-ask" />
                );
            case 'dispute': {
                const ok = disputeReasonOk(reason);
                return (
                    <Page header={header(back)} testID="challenge-dispute-page"
                        bottom={<BottomButton label={t('ladder.send')} busy={busy} disabled={!ok} reason={ok ? null : t('ladder.reasonShort')}
                            onPress={() => { void run(() => svc.dispute(challengeID, reason.trim())); }} testID="challenge-dispute-send" />}>
                        {question(t('ladder.disputeQuestion'))}
                        <Text style={styles.line}>{t('ladder.disputeLine')}</Text>
                        {typed(reason, setReason, t('ladder.disputeQuestion'), 'challenge-dispute-reason', t('ladder.disputePlaceholder'), true)}
                        {errorLine(error, 'challenge-dispute-error')}
                    </Page>
                );
            }
            case 'result-kind':
                return (
                    <Page header={header(back)} testID="challenge-result-kind-page">
                        {question(t('ladder.kindQuestion'))}
                        {(['sets', 'walkover', 'retired'] as const).map((k) => (
                            <Choice key={k} label={kindLabel(k)} line={t(`ladder.kindLine.${k}`)} chosen={draft.kind === k}
                                onPress={() => { const d = { ...draft, kind: k }; setDraft(d); resultNext('kind', d); }} testID={`challenge-kind-${k}`} />
                        ))}
                    </Page>
                );
            case 'result-score': {
                const why = resultStepReason(draft, 'score', t);
                return (
                    <Page header={header(back)} testID="challenge-result-score-page"
                        bottom={<BottomButton label={t('ladder.next')} disabled={!!why} reason={why} onPress={() => resultNext('score')} testID="challenge-score-next" />}>
                        {question(t('ladder.scoreQuestion'))}
                        <Text style={styles.line}>{t('ladder.scoreOrder', { first: names.challenger, second: names.challenged })}</Text>
                        {typed(draft.line, (v) => setDraft((x) => ({ ...x, line: v })), t('ladder.scoreQuestion'), 'challenge-score', t('ladder.scorePlaceholder'))}
                        <Text style={styles.line}>{t(draft.kind === 'retired' ? 'ladder.scoreHintRetired' : 'ladder.scoreHint')}</Text>
                    </Page>
                );
            }
            case 'result-side':
                return (
                    <Page header={header(back)} testID="challenge-result-side-page">
                        {question(t(draft.kind === 'walkover' ? 'ladder.winnerQuestion' : 'ladder.retiredQuestion'))}
                        {([1, 2] as const).map((s) => (
                            <Choice key={s} label={sideNames(s)} chosen={(draft.kind === 'walkover' ? draft.winnerSide : draft.retiredSide) === s}
                                onPress={() => {
                                    const d = draft.kind === 'walkover' ? { ...draft, winnerSide: s } : { ...draft, retiredSide: s };
                                    setDraft(d); resultNext('side', d);
                                }} testID={`challenge-side-${String(s)}`} />
                        ))}
                    </Page>
                );
            case 'result-summary': {
                const body = resultBody(draft);
                const why = resultStepReason(draft, 'summary', t);
                return (
                    <Page header={header(back)} testID="challenge-result-summary-page"
                        bottom={<BottomButton label={t('ladder.save')} busy={busy} disabled={!body} reason={why}
                            onPress={() => { if (body) void run(() => svc.result(challengeID, body)); }} testID="challenge-result-save" />}>
                        {question(t('ladder.resultSummaryQuestion'))}
                        <Facts items={[
                            [t('ladder.kindFact'), draft.kind ? kindLabel(draft.kind) : ''],
                            [t('ladder.resultFact'), resultSummary(draft, names, t)],
                        ]} testID="challenge-result-summary" />
                        <Text style={styles.line}>{t('ladder.confirmLine')}</Text>
                        {errorLine(error, 'challenge-result-error')}
                    </Page>
                );
            }
            case 'decide':
                return (
                    <Page header={header(back)} testID="challenge-decide-page">
                        {question(t('ladder.decideQuestion'))}
                        {data?.result ? <Text style={styles.line}>{t('ladder.decideLine', { score: data.result.ScoreText, reason: data.result.DisputeReason })}</Text> : null}
                        {(['upheld', 'replaced', 'void'] as const).map((k) => (
                            <Choice key={k} label={t(`ladder.decision.${k}`)} line={t(`ladder.decisionLine.${k}`)} chosen={decision === k}
                                onPress={() => { setDecision(k); push(k === 'replaced' ? 'decideScore' : 'decideNote'); }} testID={`challenge-decide-${k}`} />
                        ))}
                    </Page>
                );
            case 'decideScore': {
                const sets = parseSets(draft.line);
                const ok = !!sets && scoreCheck({ kind: 'sets', sets }).ok;
                return (
                    <Page header={header(back)} testID="challenge-decide-score-page"
                        bottom={<BottomButton label={t('ladder.next')} disabled={!ok} reason={ok ? null : t('ladder.resultBad')} onPress={() => push('decideNote')} testID="challenge-decide-score-next" />}>
                        {question(t('ladder.scoreQuestion'))}
                        <Text style={styles.line}>{t('ladder.scoreOrder', { first: names.challenger, second: names.challenged })}</Text>
                        {typed(draft.line, (v) => setDraft((x) => ({ ...x, line: v })), t('ladder.scoreQuestion'), 'challenge-decide-score', t('ladder.scorePlaceholder'))}
                    </Page>
                );
            }
            case 'decideNote': {
                const ok = disputeReasonOk(reason);
                const sets = parseSets(draft.line) ?? [];
                return (
                    <Page header={header(back)} testID="challenge-decide-note-page"
                        bottom={<BottomButton label={t('ladder.save')} busy={busy} disabled={!ok || !decision} reason={ok ? null : t('ladder.reasonShort')}
                            onPress={() => { if (decision) void run(() => svc.decide(challengeID, decision, reason.trim(), decision === 'replaced' ? { Kind: 'sets', Sets: sets } : undefined)); }}
                            testID="challenge-decide-save" />}>
                        {question(t('ladder.decideNote'))}
                        <Text style={styles.line}>{decision ? t(`ladder.decisionLine.${decision}`) : ''}</Text>
                        {typed(reason, setReason, t('ladder.decideNote'), 'challenge-decide-note', t('ladder.decideNotePlaceholder'), true)}
                        <Text style={styles.line}>{t('ladder.moveAudited')}</Text>
                        {errorLine(error, 'challenge-decide-error')}
                    </Page>
                );
            }
        }
        return null;
    };

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="challenge-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 73: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    card: { alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small },
    cardTitle: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textPrimary },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
