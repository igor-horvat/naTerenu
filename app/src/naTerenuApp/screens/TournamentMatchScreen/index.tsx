import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTournamentsService, type TournamentMatchDetail } from '@library/services/tournamentsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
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
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import {
    disputeReasonOk, emptyResult, resultBody, resultStepReason, resultSteps, resultSummary, type ResultDraft, type ResultKind, type ResultStep,
} from '../../utils/ladderView';
import { TOURNAMENTS_WHAT_IS, matchActions, matchAnswer, matchFacts, resultNames, resultSaveLine } from '../../utils/tournamentView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface TournamentMatchScreenProps {
    matchID: number;
    onClose: () => void;
    onOpenEvent: (eventID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels: the result's walk (one question each), Ne slažem se. */
type Level = `result-${ResultStep}` | 'dispute';

/**
 * MEČ TURNIRA (/turnir-mec/<id>; PLAN §4.21 step 5; task 74): one match -- the two sides, the round, the court and the time, the
 * result. **Upiši rezultat** in task 73's form (Kako je završilo? → the sets as tennis writes them, from the first side's view →
 * who won a walkover / who gave up → the summary → Spremi): a side's adult's result waits 48 hours for the other side, which gets
 * **Potvrđujem** · **Ne slažem se** (a reason: the board decides); THE REFEREE -- the president, the secretary, a coach, from the court
 * side ("Klub" › Turniri) -- enters it and it holds at once, and the board confirms a waiting or disputed one. THE WINNER MOVES ON BY
 * ITSELF (the API's TournamentMatchFinish). What it offers is `matchActions` over the API's `my`; the procs decide again.
 */
export default function TournamentMatchScreen({ matchID, onClose, onOpenEvent, onOpenWhatIs, onOpenHelp }: TournamentMatchScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useTournamentsService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<TournamentMatchDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [draft, setDraft] = useState<ResultDraft>(emptyResult());
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const r = await svc.match(matchID);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('tournament.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [matchID]);
    useEffect(() => { void load(); }, [load, bump]);

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('tournament.failed')); return; }
        setLevels([]); setReason(''); setDraft(emptyResult());
        void load();
    };

    const actions = data ? matchActions(data) : [];
    const answer = data ? matchAnswer(data, t, lang) : null;
    const names = data ? resultNames(data, t) : { challenger: '', challenged: '' };
    const header = (onBack: () => void) => <ScreenHeader title={t('tournament.matchTitle')} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const typed = (value: string, onChange: (v: string) => void, label: string, testID: string, placeholder: string, multiline = false) => (
        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={value} onChangeText={onChange} autoFocus maxLength={300} multiline={multiline}
            placeholder={placeholder} placeholderTextColor={colors.textSecondary} accessibilityLabel={label} testID={testID} />
    );
    const startResult = () => { setDraft(emptyResult()); push('result-kind'); };
    const resultNext = (at: ResultStep, d: ResultDraft = draft) => {
        const walk = resultSteps(d.kind);
        push(`result-${walk[Math.min(walk.indexOf(at) + 1, walk.length - 1)]}`);
    };

    const primary = actions[0];
    const bottom = !data || !primary ? null
        : primary === 'confirm' ? (
            <BottomButton label={t('tournament.confirm')} busy={busy} onPress={() => { void run(() => svc.confirm(matchID)); }} testID="tournament-match-confirm"
                beside={actions.includes('dispute')
                    ? { label: t('tournament.dispute'), look: 'secondary', onPress: () => { setReason(''); push('dispute'); }, testID: 'tournament-match-dispute' }
                    : undefined} />
        ) : primary === 'enter' ? (
            <BottomButton label={t('tournament.enterResult')} onPress={startResult} testID="tournament-match-enter" />
        ) : null;

    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={false} onRefresh={() => void load()} bottom={bottom} testID="tournament-match-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="tournament-match-load-error" /> : null}
                {data && answer ? (
                    <>
                        <PageAnswer value={answer.word} tone={answer.tone ? { kind: answer.tone, word: answer.word } : null} line={answer.line} testID="tournament-match-answer" />
                        <Facts items={matchFacts(data, t, lang)} testID="tournament-match-facts" />
                        {primary === 'confirm' && actions.includes('enter')
                            ? <Row title={t('tournament.enterOther')} line={t('tournament.refereeLine')} wrap onPress={startResult} testID="tournament-match-enter" /> : null}
                        <Row title={t('tournament.openDraw')} value={data.match.EventName} onPress={() => onOpenEvent(Number(data.match.TournamentEventID))} testID="tournament-match-draw" />
                        {errorLine(error, 'tournament-match-error')}
                        <WhatIsRow name="tournament.matchTitle" texts={[...TOURNAMENTS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="tournament-match-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const kindLabel = (k: ResultKind) => t(`ladder.kind.${k}`);
    const sideName = (s: 1 | 2) => (s === 1 ? names.challenger : names.challenged);
    const renderLevel = (l: Level): React.ReactNode => {
        switch (l) {
            case 'dispute': {
                const ok = disputeReasonOk(reason);
                return (
                    <Page header={header(back)} testID="tournament-dispute-page"
                        bottom={<BottomButton label={t('tournament.send')} busy={busy} disabled={!ok} reason={ok ? null : t('ladder.reasonShort')}
                            onPress={() => { void run(() => svc.dispute(matchID, reason.trim())); }} testID="tournament-dispute-send" />}>
                        {question(t('ladder.disputeQuestion'))}
                        <Text style={styles.line}>{t('tournament.disputeLine')}</Text>
                        {typed(reason, setReason, t('ladder.disputeQuestion'), 'tournament-dispute-reason', t('ladder.disputePlaceholder'), true)}
                        {errorLine(error, 'tournament-dispute-error')}
                    </Page>
                );
            }
            case 'result-kind':
                return (
                    <Page header={header(back)} testID="tournament-result-kind-page">
                        {question(t('ladder.kindQuestion'))}
                        {(['sets', 'walkover', 'retired'] as const).map((k) => (
                            <Choice key={k} label={kindLabel(k)} line={t(`ladder.kindLine.${k}`)} chosen={draft.kind === k}
                                onPress={() => { const d = { ...draft, kind: k }; setDraft(d); resultNext('kind', d); }} testID={`tournament-kind-${k}`} />
                        ))}
                    </Page>
                );
            case 'result-score': {
                const why = resultStepReason(draft, 'score', t);
                return (
                    <Page header={header(back)} testID="tournament-result-score-page"
                        bottom={<BottomButton label={t('ladder.next')} disabled={!!why} reason={why} onPress={() => resultNext('score')} testID="tournament-score-next" />}>
                        {question(t('ladder.scoreQuestion'))}
                        <Text style={styles.line}>{t('ladder.scoreOrder', { first: names.challenger, second: names.challenged })}</Text>
                        {typed(draft.line, (v) => setDraft((x) => ({ ...x, line: v })), t('ladder.scoreQuestion'), 'tournament-score', t('ladder.scorePlaceholder'))}
                        <Text style={styles.line}>{t(draft.kind === 'retired' ? 'ladder.scoreHintRetired' : 'ladder.scoreHint')}</Text>
                    </Page>
                );
            }
            case 'result-side':
                return (
                    <Page header={header(back)} testID="tournament-result-side-page">
                        {question(t(draft.kind === 'walkover' ? 'ladder.winnerQuestion' : 'ladder.retiredQuestion'))}
                        {([1, 2] as const).map((s) => (
                            <Choice key={s} label={sideName(s)} chosen={(draft.kind === 'walkover' ? draft.winnerSide : draft.retiredSide) === s}
                                onPress={() => {
                                    const d = draft.kind === 'walkover' ? { ...draft, winnerSide: s } : { ...draft, retiredSide: s };
                                    setDraft(d); resultNext('side', d);
                                }} testID={`tournament-side-${String(s)}`} />
                        ))}
                    </Page>
                );
            case 'result-summary': {
                const body = resultBody(draft);
                const why = resultStepReason(draft, 'summary', t);
                return (
                    <Page header={header(back)} testID="tournament-result-summary-page"
                        bottom={<BottomButton label={t('ladder.save')} busy={busy} disabled={!body} reason={why}
                            onPress={() => { if (body) void run(() => svc.result(matchID, body)); }} testID="tournament-result-save" />}>
                        {question(t('ladder.resultSummaryQuestion'))}
                        <Facts items={[
                            [t('ladder.kindFact'), draft.kind ? kindLabel(draft.kind) : ''],
                            [t('ladder.resultFact'), resultSummary(draft, names, t)],
                        ]} testID="tournament-result-summary" />
                        {data ? <Text style={styles.line}>{resultSaveLine(data, t)}</Text> : null}
                        {errorLine(error, 'tournament-result-error')}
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
        <View style={styles.container} testID="tournament-match-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 74: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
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
