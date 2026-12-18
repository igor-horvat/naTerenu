import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AnnouncementScope } from '@library/services/clubAnnouncementsService';
import { POLL_LIMITS, useGlasService, type PollOptionsAccess, type PollPreview, type ResultsWhen } from '@library/services/glasService';

import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { PollNotice } from '../../components/PollNotice';
import { RoundButton } from '../../components/RoundButton';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment, type SegmentOptions } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { usePolls } from '../../hooks/usePolls';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { ANN_SCOPE_KEY } from '../../utils/announcements';
import {
    DURATIONS, POLL_AUDIENCE_HINT, POLL_AUDIENCE_KEY, RESULTS_WHEN, addOption, audienceLine, audienceOf, emptyDraft, fromSummary, howLine, oneLine,
    openFromSummary, optionsLine, pollCreateInput, prefillDraft, previewLines, previewWanted, removeOption, scopesOf, shownAudiences, stackAfter,
    stackBack, stepReason, toggleID, type FormStep, type PollDraft,
} from '../../utils/pollFormSteps';
import { toneColors } from '../../utils/tone';
import { makeStyles } from '../PollScreen/styles';

/**
 * "Klub" › NOVA ANKETA (/klub/ankete/nova; PLAN §4.15 "Polls" steps 1-3; task 24; rebuilt for one hand in task 57:
 * docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", R9, §7.1 found 2 and 3, Appendix A.19 items 191–193) for the active club. ONE QUESTION
 * PER SCREEN: **Pitanje** (typed; the notice: a poll decides nothing) → **Odgovori** (2 to 10, ✕ beside each, ＋ Dodajte odgovor a
 * row) → **Kome?** (Cijeli klub · Sekcije · Grupe where the API offers more than one, the sections or groups as chosen rows -- a
 * coach's only group preselected --, the audiences as switch rows with their hints, Uprava only with `MayBoard`) → **Kako?**
 * (Jedan ili više odgovora, Anonimna anketa as switch rows; Kada se vide rezultati a Segment; how long it stays open as Choices)
 * → **the summary**: a row per answer (each opens its step again, Gotovo back here), the live preview ("Anketu će dobiti 23 osobe
 * (svatko jednom)", "Pratnja ne dobiva ankete: izostavljeno 2.": one per ACCOUNT, pratnja never) and **Postavite anketu** at the
 * bottom with why it cannot go above it. Each step's Dalje is off with its reason above it. It sends EXACTLY the old form's
 * `create` body, then the poll opens. ‹ Natrag (the swipe, Android's back, Esc, VoiceOver's Z) goes back a step; leaving with
 * something typed asks "Odbaciti anketu?" (it was lost unasked). Its rules: utils/pollFormSteps.ts; who may ask whom is the API's.
 */
interface KlubPollFormScreenProps {
    onClose: () => void;
    /** After "Postavite anketu": the form goes, the poll sent opens. */
    onOpenPoll: (pollID: number) => void;
}

export default function KlubPollFormScreen({ onClose, onOpenPoll }: KlubPollFormScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const svc = useGlasService();
    const { loadPolls } = usePolls();
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club?.ClubID ?? 0;
    const [opts, setOpts] = useState<PollOptionsAccess | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [draft, setDraft] = useState<PollDraft>(emptyDraft);
    const [preview, setPreview] = useState<PollPreview | null>(null);
    const [stack, setStack] = useState<FormStep[]>(['question']);
    const [leaving, setLeaving] = useState(false);
    const [busy, setBusy] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const optionRefs = useRef<Array<TextInput | null>>([]);

    const loadOptions = () => {
        if (!clubID) return;
        setError(null);
        void svc.options(clubID).then((r) => {
            if (r.success && r.data) {
                const o = r.data;
                setOpts(o);
                setDraft((d) => prefillDraft(d, o));
            } else setError(r.error ?? t('polls.loadFailed'));
        });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(loadOptions, [clubID]);

    // The live preview, 300 ms after the last change of the audience (as before).
    const audienceKey = JSON.stringify(audienceOf(draft));
    useEffect(() => {
        if (!previewWanted(opts, draft)) { setPreview(null); return undefined; }
        const h = setTimeout(() => {
            void svc.preview(clubID, audienceOf(draft)).then((r) => setPreview(r.success && r.data ? r.data.preview : null));
        }, 300);
        return () => clearTimeout(h);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opts, audienceKey]);

    /** Every change from the draft as it is now (two quick edits never undo each other). */
    const set = (patch: (d: PollDraft) => Partial<PollDraft>) => { setSendError(null); setDraft((d) => ({ ...d, ...patch(d) })); };
    const leave = () => {
        if (busy) return;
        const b = stackBack(['question'], draft);
        if (b === 'leave') setLeaving(true); else onClose();
    };
    const back = () => {
        if (busy) return;
        const b = stackBack(stack, draft);
        if (b === 'close') onClose();
        else if (b === 'leave') setLeaving(true);
        else setStack(b);
    };
    const send = async () => {
        if (busy || stepReason('summary', draft, preview, t)) return;
        setBusy(true); setSendError(null);
        const r = await svc.create(clubID, pollCreateInput(draft), audienceOf(draft));
        setBusy(false);
        if (!r.success || !r.data) { setSendError(r.error ?? t('polls.saveFailed')); return; }
        void loadPolls();
        onClose();
        onOpenPoll(r.data.poll.PollID);
    };
    const goOn = (step: FormStep) => {
        if (step === 'summary') { void send(); return; }
        if (stepReason(step, draft, preview, t)) return;
        setStack((s) => stackAfter(s));
    };

    const header = (onBack: () => void) => <ScreenHeader title={t('polls.new')} back={{ label: t('common.back'), onPress: onBack }} />;
    const scopes = scopesOf(opts);
    const scopeOptions = scopes.length > 1
        ? (scopes.slice(0, 3).map((s) => [s, t(ANN_SCOPE_KEY[s])] as const) as unknown as SegmentOptions<AnnouncementScope>)
        : null;
    const fieldHeight = sizes.heights.bottomButton;

    const stepPage = (step: FormStep, onBack: () => void): React.ReactNode => {
        const reason = stepReason(step, draft, preview, t);
        const last = step === 'summary';
        const upToSummary = fromSummary(stack) && stack[stack.length - 1] === step;
        const bottom = (
            <>
                {last && sendError ? <Text style={[styles.state, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="klub-poll-error">{sendError}</Text> : null}
                {last && reason ? <Text style={styles.reason} accessibilityLiveRegion="polite" testID="klub-poll-blocked">{reason}</Text> : null}
                <BottomButton
                    label={last ? t('polls.form.send') : upToSummary ? t('polls.form.done') : t('blocks.next')}
                    disabled={!!reason}
                    reason={last ? null : reason}
                    busy={last && busy}
                    onPress={() => goOn(step)}
                    testID={last ? 'klub-poll-send' : `klub-poll-${step}-next`}
                />
            </>
        );
        switch (step) {
            case 'question':
                return (
                    <Page header={header(onBack)} bottom={opts ? bottom : undefined} testID="klub-poll-question-page">
                        <PollNotice testID="klub-poll-notice" />
                        {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={loadOptions} testID="klub-poll-load-error" /> : null}
                        {!opts && !error ? <ActivityIndicator style={styles.loading} /> : null}
                        {opts ? (
                            <>
                                <Text style={styles.question} accessibilityRole="header">{t('polls.form.question')}</Text>
                                <TextInput
                                    style={[styles.field, styles.fieldMulti, { minHeight: fieldHeight * 2 }]}
                                    value={draft.question}
                                    onChangeText={(v) => set(() => ({ question: oneLine(v) }))}
                                    maxLength={POLL_LIMITS.questionMax}
                                    placeholder={t('polls.form.questionPlaceholder')}
                                    placeholderTextColor={colors.textSecondary}
                                    multiline
                                    autoFocus
                                    accessibilityLabel={t('polls.form.question')}
                                    testID="klub-poll-question"
                                />
                            </>
                        ) : null}
                    </Page>
                );
            case 'options':
                return (
                    <Page header={header(onBack)} bottom={bottom} testID="klub-poll-options-page">
                        <Text style={styles.question} accessibilityRole="header">{t('polls.form.options', { min: POLL_LIMITS.optionsMin, max: POLL_LIMITS.optionsMax })}</Text>
                        {draft.options.map((o, i) => (
                            <View key={String(i)} style={[styles.fieldRow, { gap: sizes.gap }]}>
                                <TextInput
                                    ref={(r) => { optionRefs.current[i] = r; }}
                                    style={[styles.field, styles.fieldFlex, { minHeight: fieldHeight }]}
                                    value={o}
                                    onChangeText={(v) => set((d) => ({ options: d.options.map((x, k) => (k === i ? oneLine(v) : x)) }))}
                                    maxLength={POLL_LIMITS.optionMax}
                                    placeholder={t('polls.form.optionN', { n: i + 1 })}
                                    placeholderTextColor={colors.textSecondary}
                                    autoFocus={i === 0}
                                    // Return goes to the next answer: no tap on each field
                                    returnKeyType={i + 1 < draft.options.length ? 'next' : 'done'}
                                    blurOnSubmit={i + 1 >= draft.options.length}
                                    onSubmitEditing={() => optionRefs.current[i + 1]?.focus()}
                                    accessibilityLabel={t('polls.form.optionN', { n: i + 1 })}
                                    testID={`klub-poll-option-${i}`}
                                />
                                {draft.options.length > POLL_LIMITS.optionsMin ? (
                                    <RoundButton glyph="✕" label={`${t('chat.pollOptionRemove')} ${i + 1}`}
                                        onPress={() => set((d) => ({ options: removeOption(d.options, i) }))} testID={`klub-poll-option-remove-${i}`} />
                                ) : null}
                            </View>
                        ))}
                        {draft.options.length < POLL_LIMITS.optionsMax ? (
                            <Row icon="＋" title={t('polls.form.addOption')} chevron={false}
                                onPress={() => set((d) => ({ options: addOption(d.options) }))} testID="klub-poll-option-add" />
                        ) : null}
                    </Page>
                );
            case 'audience':
                if (!opts) return null;
                return (
                    <Page header={header(onBack)} bottom={bottom} testID="klub-poll-audience-page">
                        <Text style={styles.question} accessibilityRole="header">{t('polls.form.audienceAsk')}</Text>
                        {scopeOptions ? (
                            <Segment options={scopeOptions} value={draft.scope} onChange={(v) => set(() => ({ scope: v }))}
                                label={t('polls.form.audience')} testID="klub-poll-scope" />
                        ) : null}
                        {draft.scope === 'sections' ? opts.sections.map((x) => (
                            <Row key={x.SectionID} title={x.Sport} chosen={draft.sectionIDs.includes(x.SectionID)}
                                onPress={() => set((d) => ({ sectionIDs: toggleID(d.sectionIDs, x.SectionID) }))} testID={`klub-poll-section-${x.SectionID}`} />
                        )) : null}
                        {draft.scope === 'groups' ? opts.groups.map((g) => (
                            <Row key={g.GroupID} title={g.Name} line={t('ann.form.groupMembers', { n: g.Members })} chosen={draft.groupIDs.includes(g.GroupID)}
                                onPress={() => set((d) => ({ groupIDs: toggleID(d.groupIDs, g.GroupID) }))} testID={`klub-poll-group-${g.GroupID}`} />
                        )) : null}
                        {shownAudiences(opts).map((k) => (
                            <Row key={k} title={t(POLL_AUDIENCE_KEY[k])} line={t(POLL_AUDIENCE_HINT[k])} wrap
                                toggle={{ on: draft.to[k], onChange: (on) => set((d) => ({ to: { ...d.to, [k]: on } })) }} testID={`klub-poll-${k}`} />
                        ))}
                    </Page>
                );
            case 'how':
                return (
                    <Page header={header(onBack)} bottom={bottom} testID="klub-poll-how-page">
                        <Text style={styles.question} accessibilityRole="header">{t('polls.form.howAsk')}</Text>
                        <Row title={t('polls.form.multiple')} toggle={{ on: draft.multiple, onChange: (on) => set(() => ({ multiple: on })) }} testID="klub-poll-multiple" />
                        <Row title={t('polls.form.anonymous')} line={t('polls.form.anonymousHint')} wrap
                            toggle={{ on: draft.anonymous, onChange: (on) => set(() => ({ anonymous: on })) }} testID="klub-poll-anonymous" />
                        <Text style={styles.heading}>{t('polls.form.resultsWhen')}</Text>
                        <Segment
                            options={RESULTS_WHEN.map((w) => [w, w === 'closed' ? t('polls.form.afterClose') : t('polls.form.afterAnswer')] as const) as unknown as SegmentOptions<ResultsWhen>}
                            value={draft.resultsWhen}
                            onChange={(v) => set(() => ({ resultsWhen: v }))}
                            label={t('polls.form.resultsWhen')}
                            testID="klub-poll-results"
                        />
                        <Text style={styles.heading}>{t('polls.form.openFor')}</Text>
                        {/* Two to a row, each half wide (as DateStep's quick picks). */}
                        {[0, 2, 4].map((i) => (
                            <View key={i} style={[styles.choices, { gap: sizes.gap }]}>
                                {DURATIONS.slice(i, i + 2).map((n) => (
                                    <Choice key={n} half label={t('polls.form.days', { n })} chosen={draft.days === n} onPress={() => set(() => ({ days: n }))} testID={`klub-poll-days-${n}`} />
                                ))}
                            </View>
                        ))}
                    </Page>
                );
            case 'summary': {
                if (!opts) return null;
                const lines = preview ? previewLines(preview, t) : null;
                const open = (s: FormStep) => setStack((x) => openFromSummary(x, s));
                return (
                    <Page header={header(onBack)} bottom={bottom} testID="klub-poll-summary">
                        <PollNotice />
                        <Row title={t('polls.form.question')} line={draft.question.trim()} wrap onPress={() => open('question')} testID="klub-poll-summary-question" />
                        <Row title={t('polls.form.rowOptions')} line={optionsLine(draft, t)} wrap onPress={() => open('options')} testID="klub-poll-summary-options" />
                        <Row title={t('polls.form.audience')} line={audienceLine(opts, draft, t)} wrap onPress={() => open('audience')} testID="klub-poll-summary-audience" />
                        <Row title={t('polls.form.rowHow')} line={howLine(draft, t)} wrap onPress={() => open('how')} testID="klub-poll-summary-how" />
                        {lines ? (
                            <View style={styles.card} accessible accessibilityLabel={lines.filter(Boolean).join(' ')} testID="klub-poll-preview">
                                <Text style={styles.cardTitle}>{lines[0]}</Text>
                                {lines[1] ? <Text style={styles.cardLine} testID="klub-poll-helpers">{lines[1]}</Text> : null}
                            </View>
                        ) : null}
                    </Page>
                );
            }
        }
    };

    // The steps nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one step at a time; the first step's ‹ Natrag
    // is `leave` (the outer level's own Back, below, the same).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{stepPage(stack[i], i === 0 ? leave : back)}</View>} onBack={back}>
            {i + 1 < stack.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );

    // The form is a level over an empty one: Back on the first step (the button, the swipe, Android's, Esc, VoiceOver's Z) is
    // `leave`, which asks first when something typed would be lost ("Odbaciti anketu?", a level over the form), else closes.
    return (
        <View style={styles.container} testID="klub-poll-form">
            <SwipeBackWrapper parent={null} onBack={leave}>
                <SwipeBackWrapper parent={nest(0)} onBack={() => setLeaving(false)}>
                    {leaving ? (
                        <Ask
                            header={{ title: t('polls.new'), back: { label: t('common.back'), onPress: () => setLeaving(false) } }}
                            question={t('chat.pollDiscardTitle')}
                            body={t('chat.pollDiscardBody')}
                            actions={[
                                { label: t('common.cancel'), look: 'secondary', onPress: () => setLeaving(false), testID: 'klub-poll-leave-no' },
                                { label: t('chat.discardOk'), look: 'danger', onPress: onClose, testID: 'klub-poll-leave-ok' },
                            ]}
                            testID="klub-poll-leave-ask"
                        />
                    ) : null}
                </SwipeBackWrapper>
            </SwipeBackWrapper>
        </View>
    );
}
