import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useGlasService, type PollDetail } from '@library/services/glasService';

import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { PollNotice } from '../../components/PollNotice';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { usePolls } from '../../hooks/usePolls';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { usePollsStore } from '../../stores/usePollsStore';
import { STRIPE_WIDTH } from '../../stylesheets/sizes';
import { levelBack } from '../../utils/announcementView';
import {
    anonSentenceShown, answerBody, answeredText, answerPart, optionsKind, peopleRows, pickTitle, pickedLabels, pollHeadline, pollKinds, pollMore, pollResults,
    pollState, togglePick, youAsLine, type PollStep,
} from '../../utils/pollView';
import { toneColors } from '../../utils/tone';
import { makeStyles } from './styles';

/**
 * ONE POLL (/anketa/<id>; PLAN §4.15 "Polls", §9 question 27; task 24), in both modes; rebuilt for one hand in task 57
 * (docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", §6 16, 17 and 24, Appendix A.19 items 183–189). THE ADVISORY NOTICE on top ("Anketa:
 * savjetodavno, nije odluka kluba"), on each of its pages and under the results. The question is the page's answer. A recipient
 * picks one option (`Choice` buttons) or several (chosen rows) and taps **Pošaljite odgovor**, which opens THE ANSWER'S OWN ASKING
 * PAGE ("Poslati odgovor?", the chosen answers, "Odgovor se šalje jednom i ne može se promijeniti. Odgovarate u svoje ime …",
 * Odustani · Pošalji odgovor): sent ONCE with exactly today's `glasService.answer(id, picked)` -- the answer is final and is MINE,
 * not my children's. Answered: "Odgovorili ste …" (an anonymous poll keeps no link, so it names nothing); the API's refusal as the
 * page's notice. **Rezultati** a row → its page when the API says so (a count and a share per option; never who chose what),
 * else the line when they show; **Tko je što odabrao (n)** a row → its page for a NAMED poll's manager only (the API sends `people`
 * to nobody else); the anonymous poll's sentence. **Više**: Zatvorite anketu (the author, PR, SE: `IsManager`; open) asking on its
 * page, Ova anketa je savjetovala odluku kluba → Odluke. Opening it reads its alert (the API); re-read on `polls:changed`. Its
 * rules: utils/pollView.ts.
 */
interface PollScreenProps {
    pollID: number;
    onClose: () => void;
    /** ☰ › Odluke: where a poll's decision is recorded. */
    onOpenDecisions: () => void;
}

export default function PollScreen({ pollID, onClose, onOpenDecisions }: PollScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const { t, i18n } = useTranslation('app');
    const svc = useGlasService();
    const { loadPolls } = usePolls();
    const revision = usePollsStore((s) => s.revision);
    const [data, setData] = useState<PollDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [picked, setPicked] = useState<number[]>([]);
    const [steps, setSteps] = useState<PollStep[]>([]);
    const [busy, setBusy] = useState(false);
    const [stepError, setStepError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await svc.get(pollID);
        if (!res.success || !res.data) { setError(res.error ?? t('polls.loadFailed')); return; }
        setData(res.data); setError(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pollID]);
    useEffect(() => { void load(); }, [load, revision]);

    const p = data?.poll ?? null;
    const notice = (i18n.language.startsWith('en') ? data?.notice.en : data?.notice.hr) ?? null;
    const push = (s: PollStep) => { setStepError(null); setSteps((x) => [...x, s]); };
    const back = () => {
        if (busy) return;
        const b = levelBack(steps);
        if (b === 'close') onClose(); else setSteps(b);
    };

    // The answer, ONCE: what is picked, as picked (the asking page's Pošalji odgovor; a second tap waits for the first).
    const send = async () => {
        const body = answerBody(picked);
        if (busy || !body) return;
        setBusy(true); setStepError(null);
        const res = await svc.answer(pollID, body);
        setBusy(false);
        if (!res.success) { setStepError(res.error ?? t('polls.saveFailed')); void load(); return; }
        setPicked([]); setSteps([]);
        await load();
        void loadPolls();
    };
    const close = async () => {
        if (busy) return;
        setBusy(true); setStepError(null);
        const res = await svc.close(pollID);
        setBusy(false);
        if (!res.success) { setStepError(res.error ?? t('polls.saveFailed')); return; }
        setSteps([]);
        await load();
        void loadPolls();
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const part = data ? answerPart(data) : 'none';
    const results = data ? pollResults(data, t) : null;
    const more = data ? pollMore(data) : [];
    const headline = p ? pollHeadline(p, t) : null;
    const youAs = data ? youAsLine(data, t) : null;
    const errorLine = (testID: string) => (stepError
        ? <Text style={[styles.state, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{stepError}</Text>
        : null);

    // ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page
                header={header(t('polls.title'), onClose)}
                bottom={part === 'pick' && p ? (
                    <BottomButton label={t('polls.send')} disabled={picked.length === 0} reason={pickTitle(p, t)} onPress={() => push('send')} testID="poll-send" />
                ) : undefined}
            >
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="poll-error" /> : null}
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {p && data && headline ? (
                    <>
                        <PollNotice text={notice} hint testID="poll-notice" />
                        <PageAnswer value={headline.value} line={headline.line} testID="poll-question" />
                        <Text style={styles.line}>{pollKinds(p, t)}</Text>
                        <Text style={styles.state} testID="poll-state">{pollState(p, t)}</Text>
                        {youAs ? <Text style={styles.line}>{youAs}</Text> : null}

                        {/* the answer: once, final */}
                        {part === 'answered' ? (
                            <View style={styles.card} testID="poll-answer-card">
                                <Text style={styles.cardTitle}>{t('polls.yourAnswer')}</Text>
                                <Text style={[styles.cardText, { color: toneColors(colors, 'good').text }]} testID="poll-answered">{answeredText(data, t)}</Text>
                            </View>
                        ) : null}
                        {part === 'pick' ? (
                            <View testID="poll-answer-card">
                                <Text style={styles.heading} accessibilityRole="header">{pickTitle(p, t)}</Text>
                            </View>
                        ) : null}
                        {part === 'pick' && optionsKind(p) === 'choice' ? data.options.map((o) => (
                            <Choice key={o.OptionID} label={o.Label} chosen={picked.includes(o.OptionID)}
                                onPress={() => setPicked((l) => togglePick(l, o.OptionID, false))} testID={`poll-pick-${o.OptionID}`} />
                        )) : null}
                        {part === 'pick' && optionsKind(p) === 'rows' ? data.options.map((o) => (
                            <Row key={o.OptionID} title={o.Label} chosen={picked.includes(o.OptionID)}
                                onPress={() => setPicked((l) => togglePick(l, o.OptionID, true))} testID={`poll-pick-${o.OptionID}`} />
                        )) : null}
                        {part === 'cannot' ? (
                            <PollNotice text={t(`errorcode.${String(data.my.AnswerCode)}`, { ns: 'translation' })} testID="poll-cannot" />
                        ) : null}

                        {/* the results: a row to their page, or when they show */}
                        {results?.visible ? (
                            <Row title={t('polls.results')} value={results.answeredOf} valueWrap onPress={() => push('results')} testID="poll-results" />
                        ) : results ? (
                            <View testID="poll-results"><Text style={styles.line} testID="poll-results-hidden">{results.hidden}</Text></View>
                        ) : null}

                        {/* who chose what: a NAMED poll's manager only */}
                        {data.people ? (
                            <Row title={t('polls.people', { n: data.people.length })} onPress={() => push('people')} testID="poll-people-toggle" />
                        ) : null}
                        {anonSentenceShown(data) ? <Text style={styles.line} testID="poll-anon-no-names">{t('polls.anonNoNames')}</Text> : null}

                        <MoreGroup>
                            {more.includes('close') ? (
                                <Row title={t('polls.close')} danger onPress={() => push('close')} testID="poll-close" />
                            ) : null}
                            {more.includes('decisions') ? (
                                <Row title={t('polls.hasDecision')} onPress={onOpenDecisions} testID="poll-decisions" />
                            ) : null}
                        </MoreGroup>
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── its pages ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const renderStep = (s: PollStep): React.ReactNode => {
        if (!data || !p) return null;
        switch (s) {
            case 'send':
                // The answer's own asking page (§6 17): the answer is final, one per account.
                return (
                    <Page
                        header={header(t('polls.title'), back)}
                        bottom={(
                            <BottomButton label={t('polls.sendOk')} busy={busy} disabled={picked.length === 0} onPress={() => void send()} testID="poll-send-ok"
                                beside={{ label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'poll-send-no' }} />
                        )}
                        testID="poll-send-page"
                    >
                        <PollNotice text={notice} />
                        <Text style={styles.question} accessibilityRole="header">{t('polls.sendAsk')}</Text>
                        <View style={styles.card} testID="poll-send-chosen">
                            <Text style={styles.cardLine}>{t('polls.yourAnswer')}</Text>
                            {pickedLabels(data, picked).map((l) => <Text key={l} style={styles.cardTitle}>{l}</Text>)}
                        </View>
                        <Text style={styles.line}>{t('polls.confirmBody')}</Text>
                        {errorLine('poll-send-error')}
                    </Page>
                );
            case 'results': {
                const r = pollResults(data, t);
                return (
                    <Page header={header(t('polls.results'), back)} testID="poll-results-page">
                        <PollNotice text={notice} />
                        <PageAnswer value={p.Question} line={r.visible ? r.answeredOf : r.hidden} />
                        {r.visible ? r.options.map((o) => (
                            <View key={o.OptionID} style={styles.card} accessible accessibilityLabel={o.mine ? `${o.text}, ${t('polls.yourAnswer')}` : o.text}
                                testID={`poll-result-${o.OptionID}`}>
                                <Text style={styles.cardText}>{o.text}</Text>
                                <View style={[styles.barTrack, { height: STRIPE_WIDTH, borderRadius: STRIPE_WIDTH / 2 }]}>
                                    <View style={[styles.barFill, { height: STRIPE_WIDTH, width: `${String(o.pct)}%` as `${number}%` }]} />
                                </View>
                            </View>
                        )) : null}
                    </Page>
                );
            }
            case 'people':
                return (
                    <Page header={header(t('polls.people', { n: data.people?.length ?? 0 }), back)} testID="poll-people">
                        <PollNotice text={notice} />
                        {peopleRows(data, t).map((r) => (
                            <View key={r.RecipientID} style={styles.card} accessible accessibilityLabel={[r.title, r.line].filter(Boolean).join(', ')} testID={`poll-person-${r.RecipientID}`}>
                                <Text style={styles.cardTitle}>{r.title}</Text>
                                {r.line ? <Text style={styles.cardLine}>{r.line}</Text> : null}
                            </View>
                        ))}
                    </Page>
                );
            case 'close':
                // Closing asks on the page (§7.1 found 2: it was unasked and final).
                return (
                    <Page
                        header={header(t('polls.close'), back)}
                        bottom={(
                            <BottomButton label={t('polls.closeOk')} look="danger" busy={busy} onPress={() => void close()} testID="poll-close-ok"
                                beside={{ label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'poll-close-no' }} />
                        )}
                        testID="poll-close-page"
                    >
                        <PollNotice text={notice} />
                        <Text style={styles.question} accessibilityRole="header">{t('polls.closeAsk')}</Text>
                        <Text style={styles.line}>{t('polls.closeHint')}</Text>
                        {errorLine('poll-close-error')}
                    </Page>
                );
        }
    };

    // The pages nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(steps[i])}</View>} onBack={back}>
            {i + 1 < steps.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="poll-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {steps.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
