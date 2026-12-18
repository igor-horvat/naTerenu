import React, { useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { RoundButton } from '../../components/RoundButton';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import {
    CLOSE_CHOICES, POLL_MAX, POLL_MIN, POLL_OPTION_MAX, POLL_QUESTION_MAX, addOption, emptyPoll, nextStep, pollBack, pollInput,
    pollLevels, removeOption, stepReason, type PollDraft, type PollLevel, type PollStep,
} from '../../utils/chatPollForm';
import { makeStyles } from './styles';

export interface PollInput { Question: string; Options: string[]; IsMultiple: number; CloseAt?: string }

interface Props {
    /** Closes the form (sent, or left: nothing typed, or Odbaci). */
    onCancel: () => void;
    /** Sends it: null = sent (the form closes), else the sentence to show above Pošalji. */
    onSend: (poll: PollInput) => Promise<string | null>;
    /**
     * The thread's Back on this level (‹ Natrag of the first step, the edge swipe, Android back, Esc, VoiceOver's Z) comes here:
     * a step back, or "Odbaciti anketu?" with something typed (MessagesScreen's `subBack` calls what the form puts in it).
     */
    backRef: React.MutableRefObject<(() => void) | null>;
}

/**
 * "Nova anketa" in a conversation (task 18; task 55 for one hand, docs/LAYOUT-ONE-HAND.md §2 "Nova anketa u razgovoru"): ONE
 * QUESTION PER SCREEN -- Pitanje → Odgovori (2 to 10; ＋ Dodaj odgovor a row, Ukloni beside each, asking nothing: a draft line) →
 * Jedan ili više odgovora (a Segment) → Kada se zatvara (Ručno · Za 1 sat · Za 1 dan · Za 3 dana · Za tjedan dana as Choices),
 * whose bottom button is Pošalji. Why a step cannot go on is written above its button (Pošalji was greyed with no word);
 * leaving with something typed asks "Odbaciti anketu?" (it was lost unasked). The steps are levels, nested, so Back goes one
 * step at a time; what is sent is exactly as before (utils/chatPollForm.ts). The poll is not asked about (§6, 24).
 */
export function PollForm({ onCancel, onSend, backRef }: Props) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation();
    const [draft, setDraft] = useState<PollDraft>(emptyPoll);
    const [level, setLevel] = useState<PollLevel>('question');
    const [busy, setBusy] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const optionRefs = useRef<Array<TextInput | null>>([]);

    const back = () => {
        const to = pollBack(level, draft);
        if (to === 'close') { onCancel(); return; }
        setLevel(to);
    };
    // The thread's Back on the form's first level (the levels above it are the form's own).
    backRef.current = back;

    /** Every change from the draft as it is now (two quick edits never undo each other). */
    const set = (patch: (d: PollDraft) => Partial<PollDraft>) => { setSendError(null); setDraft((d) => ({ ...d, ...patch(d) })); };
    const goOn = (step: PollStep) => {
        if (stepReason(step, draft)) return;
        const next = nextStep(step);
        if (next) { setLevel(next); return; }
        void send();
    };
    const send = async () => {
        if (busy || stepReason('closes', draft)) return;
        setBusy(true);
        const error = await onSend(pollInput(draft));
        setBusy(false);
        if (error) { setSendError(error); return; }
        onCancel();
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('chat.back'), onPress: onBack }} />;
    const fieldHeight = sizes.heights.bottomButton;

    const stepLevel = (step: PollLevel): React.ReactNode => {
        const stepBack = () => { const to = pollBack(step, draft); if (to === 'close') onCancel(); else setLevel(to); };
        if (step === 'leave') {
            return (
                <Ask
                    header={{ title: t('chat.pollNew'), back: { label: t('chat.back'), onPress: () => setLevel('question') } }}
                    question={t('chat.pollDiscardTitle')}
                    body={t('chat.pollDiscardBody')}
                    actions={[
                        { label: t('chat.cancel'), look: 'secondary', onPress: () => setLevel('question'), testID: 'chat-poll-discard-no' },
                        { label: t('chat.discardOk'), look: 'danger', onPress: onCancel, testID: 'chat-poll-discard-yes' },
                    ]}
                    testID="chat-poll-discard-ask"
                />
            );
        }
        const reason = stepReason(step, draft);
        const next = (
            <BottomButton
                label={step === 'closes' ? t('chat.send') : t('blocks.next')}
                disabled={!!reason}
                reason={reason ? t(reason) : null}
                busy={step === 'closes' && busy}
                onPress={() => goOn(step)}
                testID={step === 'closes' ? 'chat-poll-send' : `chat-poll-${step}-next`}
            />
        );
        switch (step) {
            case 'question':
                return (
                    <View style={styles.container} testID="chat-poll-form">
                        <Page header={header(t('chat.pollNew'), stepBack)} bottom={next}>
                            <Text style={styles.question} accessibilityRole="header">{t('chat.pollQuestion')}</Text>
                            <TextInput
                                style={[styles.field, styles.fieldMulti, { minHeight: fieldHeight * 2 }]}
                                value={draft.question}
                                onChangeText={(v) => set(() => ({ question: v }))}
                                placeholder={t('chat.pollQuestionPlaceholder')}
                                placeholderTextColor={colors.textSecondary}
                                maxLength={POLL_QUESTION_MAX}
                                multiline
                                autoFocus
                                accessibilityLabel={t('chat.pollQuestion')}
                                testID="chat-poll-question"
                            />
                        </Page>
                    </View>
                );
            case 'options':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('chat.pollNew'), stepBack)} bottom={next}>
                            <Text style={styles.question} accessibilityRole="header">{t('chat.pollOptions')}</Text>
                            {draft.options.map((o, i) => (
                                <View key={i} style={[styles.fieldRow, { gap: sizes.gap }]}>
                                    <TextInput
                                        ref={(r) => { optionRefs.current[i] = r; }}
                                        style={[styles.field, styles.fieldFlex, { minHeight: fieldHeight }]}
                                        value={o}
                                        onChangeText={(v) => set((d) => ({ options: d.options.map((x, j) => (j === i ? v : x)) }))}
                                        placeholder={t('chat.pollOptionN', { n: i + 1 })}
                                        placeholderTextColor={colors.textSecondary}
                                        maxLength={POLL_OPTION_MAX}
                                        autoFocus={i === 0}
                                        // Return goes to the next answer: no tap on each field
                                        returnKeyType={i + 1 < draft.options.length ? 'next' : 'done'}
                                        blurOnSubmit={i + 1 >= draft.options.length}
                                        onSubmitEditing={() => optionRefs.current[i + 1]?.focus()}
                                        accessibilityLabel={t('chat.pollOptionN', { n: i + 1 })}
                                        testID={`chat-poll-answer-${i}`}
                                    />
                                    {draft.options.length > POLL_MIN ? (
                                        <RoundButton glyph="✕" label={`${t('chat.pollOptionRemove')} ${i + 1}`}
                                            onPress={() => set((d) => ({ options: removeOption(d.options, i) }))} testID={`chat-poll-answer-remove-${i}`} />
                                    ) : null}
                                </View>
                            ))}
                            {draft.options.length < POLL_MAX ? (
                                <Row icon="＋" title={t('chat.pollOptionAdd')} chevron={false}
                                    onPress={() => set((d) => ({ options: addOption(d.options) }))} testID="chat-poll-answer-add" />
                            ) : null}
                        </Page>
                    </View>
                );
            case 'multiple':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('chat.pollNew'), stepBack)} bottom={next}>
                            <Text style={styles.question} accessibilityRole="header">{t('chat.pollMultipleAsk')}</Text>
                            <Segment
                                options={[['one', t('chat.pollSingle')], ['many', t('chat.pollMultiple')]]}
                                value={draft.multiple ? 'many' : 'one'}
                                onChange={(v) => set(() => ({ multiple: v === 'many' }))}
                                label={t('chat.pollMultipleAsk')}
                                testID="chat-poll-multiple"
                            />
                        </Page>
                    </View>
                );
            case 'closes':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('chat.pollNew'), stepBack)} bottom={next}>
                            <Text style={styles.question} accessibilityRole="header">{t('chat.pollCloses')}</Text>
                            {CLOSE_CHOICES.map((c) => (
                                <Choice key={c.key} label={t(c.labelKey)} chosen={draft.close === c.key}
                                    onPress={() => set(() => ({ close: c.key }))} testID={`chat-poll-close-${c.key}`} />
                            ))}
                            {/* Who sees the answers, said before it is sent (A.16, 158) */}
                            <Text style={styles.pageText}>{t('chat.pollHint')}</Text>
                            {sendError ? <Text style={styles.pageError} accessibilityLiveRegion="polite" testID="chat-poll-error">{sendError}</Text> : null}
                        </Page>
                    </View>
                );
        }
    };

    /** Nested so Back, the swipe, Android's back, Esc and VoiceOver's Z go back one step at a time. */
    const levels = pollLevels(level);
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={stepLevel(levels[i])} onBack={() => setLevel(levels[i])}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return <>{nest(0)}</>;
}
