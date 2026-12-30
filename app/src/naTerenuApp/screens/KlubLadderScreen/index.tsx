import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLadderService, type ClubLaddersAnswer } from '@library/services/ladderService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Stepper } from '../../components/Stepper';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import {
    KLUB_LADDER_WHAT_IS, RULE_STEPPERS, clubLadderRow, clubLaddersAnswer, emptyLadder, ladderBody, ladderDraftOf, ladderFormSteps, ladderGroups, ladderStepReason,
    ruleValue, shortDay, toggleGroup, type LadderDraft, type LadderFormStep, type RuleKey,
} from '../../utils/ladderView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface KlubLadderScreenProps {
    onClose: () => void;
    onOpenLadder: (ladderID: number) => void;
    onOpenChallenge: (challengeID: number) => void;
    onOpenClubs: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The form's pages (one question each), a rule's Stepper, the rule for no answer, and leaving with changes. */
type Level = { kind: 'form'; step: LadderFormStep } | { kind: 'rule'; key: RuleKey } | { kind: 'unanswered' } | { kind: 'leaveAsk' };

/**
 * "KLUB" ☰ › RANG-LISTE (/klub/rang-liste; PLAN §4.20 steps 1, 4; task 73): the active club's ladders -- the DISPUTES TO DECIDE first
 * (→ the challenge's page, where the board's Odluči is), then each ladder (→ its page: the order, a player's page with **Pomakni ručno**
 * for the president and the secretary, Više › Pomaci). **Nova rang-lista** (the president, the secretary): one question per page --
 * Naziv, Koji sport? (a racket section; with more than one), Tko se može pridružiti? (svi članovi · odabrane grupe), the groups --,
 * then the summary with the rules at their defaults (3 places up, 7 days to answer, 14 to play, no answer = a loss, 7 safe days, the
 * drop for inactivity off), each a row to its Stepper; Spremi. Singles only. Nothing here decides: ClubLaddersGet / LadderSave do.
 */
export default function KlubLadderScreen({ onClose, onOpenLadder, onOpenChallenge, onOpenClubs, onOpenWhatIs, onOpenHelp }: KlubLadderScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useLadderService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club ? Number(club.ClubID) : 0;
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<ClubLaddersAnswer | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [draft, setDraft] = useState<LadderDraft | null>(null);
    const [dirty, setDirty] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.club(clubID);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('ladder.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load, bump]);

    const canEdit = !!data && Number(data.my.CanEdit) === 1;
    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const set = (p: Partial<LadderDraft>) => { setDraft((d) => (d ? { ...d, ...p } : d)); setDirty(true); setError(null); };
    const steps = draft && data ? ladderFormSteps(data.sections.length, draft.JoinScope) : [];
    const next = (at: LadderFormStep, d: LadderDraft | null = draft) => {
        if (!d || !data) return;
        if (levels.some((l) => l.kind === 'form' && l.step === 'summary')) { setLevels((x) => x.slice(0, x.findIndex((l) => l.kind === 'form' && l.step === 'summary') + 1)); return; }
        const walk = ladderFormSteps(data.sections.length, d.JoinScope);
        push({ kind: 'form', step: walk[Math.min(walk.indexOf(at) + 1, walk.length - 1)] });
    };
    const startNew = () => { if (!data) return; setDraft(emptyLadder(data.sections)); setDirty(false); push({ kind: 'form', step: 'name' }); };
    const startEdit = (l: ClubLaddersAnswer['ladders'][number]) => { setDraft(ladderDraftOf(l)); setDirty(false); push({ kind: 'form', step: 'summary' }); };
    const leaveForm = () => { if (dirty && levels.length === 1) push({ kind: 'leaveAsk' }); else back(); };
    const save = async () => {
        if (busy || !draft || ladderStepReason(draft, 'summary', t)) return;
        setBusy(true); setError(null);
        const r = await svc.save(clubID, ladderBody(draft));
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('ladder.failed')); return; }
        setLevels([]); setDraft(null); setDirty(false);
        void load();
    };

    const header = (onBack: () => void) => <ScreenHeader title={t('ladder.klubTitle')} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const heading = (s: string) => <Text style={styles.heading} accessibilityRole="header">{s}</Text>;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const answer = data ? clubLaddersAnswer(data, t) : null;

    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar onOpenClubs={onOpenClubs} /></>} refreshing={false} onRefresh={() => void load()} testID="klub-ladders-page"
                bottom={canEdit ? <BottomButton label={t('ladder.newLadder')} onPress={startNew} testID="klub-ladders-new" /> : null}>
                <ReadOnlyNote feature="ladder" />
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="klub-ladders-load-error" /> : null}
                {data && answer ? (
                    <>
                        <PageAnswer value={answer.word} tone={answer.tone ? { kind: answer.tone, word: answer.word } : null} line={answer.line} testID="klub-ladders-answer" />
                        {data.disputes.length > 0 ? heading(t('ladder.disputesHeading')) : null}
                        {data.disputes.map((x) => (
                            <Row key={x.ChallengeID} title={`${x.ChallengerName} → ${x.ChallengedName}`} line={`${x.LadderName} · «${x.DisputeReason}» · ${x.DisputedByName}`} wrap
                                value={x.ScoreText} valueLine={shortDay(x.DisputedAt?.slice(0, 10), lang)} onPress={() => onOpenChallenge(Number(x.ChallengeID))}
                                testID={`klub-ladders-dispute-${String(x.ChallengeID)}`} />
                        ))}
                        {data.ladders.length > 0 ? heading(t('ladder.laddersHeading')) : null}
                        {data.ladders.map((l) => {
                            const row = clubLadderRow(l, t);
                            return <Row key={l.LadderID} title={row.title} line={row.line} value={row.value} valueTone={row.tone}
                                onPress={() => onOpenLadder(Number(l.LadderID))} testID={`klub-ladders-row-${String(l.LadderID)}`} />;
                        })}
                        {data.ladders.length > 0 && canEdit ? <Text style={styles.line}>{t('ladder.handHint')}</Text> : null}
                        {canEdit && data.ladders.length > 0 ? (
                            <MoreGroup>
                                {data.ladders.map((l) => (
                                    <Row key={l.LadderID} title={t('ladder.editLadder', { name: l.Name })} onPress={() => startEdit(l)} testID={`klub-ladders-edit-${String(l.LadderID)}`} />
                                ))}
                            </MoreGroup>
                        ) : null}
                        {canEdit && data.sections.length === 0 ? <Text style={styles.line} testID="klub-ladders-no-section">{t('ladder.form.noSection')}</Text> : null}
                        <WhatIsRow name="ladder.klubTitle" texts={[...KLUB_LADDER_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-ladders-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const sectionName = (id: number) => data?.sections.find((s) => Number(s.SectionID) === id)?.Sport ?? '';
    const groupNames = (ids: readonly number[]) => (data?.groups ?? []).filter((g) => ids.includes(Number(g.GroupID))).map((g) => g.Name).join(', ');
    const formLevel = (step: LadderFormStep): React.ReactNode => {
        if (!draft || !data) return null;
        const why = ladderStepReason(draft, step, t);
        const nextButton = <BottomButton label={t('ladder.next')} disabled={!!why} reason={why} onPress={() => next(step)} testID={`klub-ladder-${step}-next`} />;
        const first = steps[0] === step && levels.length === 1;
        const head = header(first ? leaveForm : back);
        switch (step) {
            case 'name':
                return (
                    <Page header={head} bottom={nextButton} testID="klub-ladder-name-page">
                        {question(t('ladder.form.name'))}
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={draft.Name} onChangeText={(v) => set({ Name: v })} maxLength={60} autoFocus
                            placeholder={t('ladder.form.namePlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('ladder.form.name')}
                            onSubmitEditing={() => { if (!why) next('name'); }} testID="klub-ladder-name" />
                    </Page>
                );
            case 'sport':
                return (
                    <Page header={head} testID="klub-ladder-sport-page">
                        {question(t('ladder.form.sport'))}
                        {data.sections.map((s) => (
                            <Choice key={s.SectionID} label={s.Sport} chosen={draft.SectionID === Number(s.SectionID)}
                                onPress={() => { const d = { ...draft, SectionID: Number(s.SectionID), GroupIDs: [] }; setDraft(d); setDirty(true); next('sport', d); }}
                                testID={`klub-ladder-sport-${String(s.SectionID)}`} />
                        ))}
                    </Page>
                );
            case 'scope':
                return (
                    <Page header={head} testID="klub-ladder-scope-page">
                        {question(t('ladder.form.scope'))}
                        {(['all', 'groups'] as const).map((k) => (
                            <Choice key={k} label={t(`ladder.form.scope_${k}`)} line={t(`ladder.form.scopeLine_${k}`)} chosen={draft.JoinScope === k}
                                onPress={() => {
                                    const d = { ...draft, JoinScope: k };
                                    setDraft(d); setDirty(true);
                                    if (k === 'groups') push({ kind: 'form', step: 'groups' }); else next('scope', d);
                                }} testID={`klub-ladder-scope-${k}`} />
                        ))}
                        <Text style={styles.line}>{t('ladder.form.singlesOnly')}</Text>
                    </Page>
                );
            case 'groups':
                return (
                    <Page header={head} bottom={nextButton} testID="klub-ladder-groups-page">
                        {question(t('ladder.form.groups'))}
                        {ladderGroups(data, draft.SectionID).map((g) => (
                            <Row key={g.GroupID} title={g.Name} chosen={draft.GroupIDs.includes(Number(g.GroupID))}
                                onPress={() => set({ GroupIDs: toggleGroup(draft.GroupIDs, Number(g.GroupID)) })} testID={`klub-ladder-group-${String(g.GroupID)}`} />
                        ))}
                        {ladderGroups(data, draft.SectionID).length === 0 ? <Text style={styles.line}>{t('ladder.form.noGroups')}</Text> : null}
                    </Page>
                );
            case 'summary':
                return (
                    <Page header={header(levels.length === 1 ? leaveForm : back)} testID="klub-ladder-summary-page"
                        bottom={<BottomButton label={t('ladder.save')} busy={busy} disabled={!!why} reason={why} onPress={() => { void save(); }} testID="klub-ladder-save" />}>
                        {question(draft.LadderID ? t('ladder.form.editTitle') : t('ladder.form.newTitle'))}
                        <Row title={t('ladder.form.name')} value={draft.Name.trim() || '—'} onPress={() => push({ kind: 'form', step: 'name' })} testID="klub-ladder-sum-name" />
                        {data.sections.length > 1 || !draft.LadderID ? (
                            <Row title={t('ladder.form.sport')} value={sectionName(draft.SectionID) || '—'} disabled={data.sections.length <= 1}
                                onPress={() => { if (data.sections.length > 1) push({ kind: 'form', step: 'sport' }); }} testID="klub-ladder-sum-sport" />
                        ) : null}
                        <Row title={t('ladder.form.scope')} value={draft.JoinScope === 'all' ? t('ladder.form.scope_all') : groupNames(draft.GroupIDs) || t('ladder.form.scope_groups')}
                            valueWrap onPress={() => push({ kind: 'form', step: 'scope' })} testID="klub-ladder-sum-scope" />
                        {RULE_STEPPERS.filter((r) => r.key !== 'DropDays' || draft.DropPlaces > 0).map((r) => (
                            <Row key={r.key} title={t(r.label)} value={ruleValue(draft, r.key, t)} onPress={() => push({ kind: 'rule', key: r.key })} testID={`klub-ladder-sum-${r.key}`} />
                        ))}
                        <Row title={t('ladder.rule.unanswered')} value={t(draft.Unanswered === 'loss' ? 'ladder.rule.loss' : 'ladder.rule.nothing')}
                            onPress={() => push({ kind: 'unanswered' })} testID="klub-ladder-sum-unanswered" />
                        <Row title={t('ladder.form.open')} toggle={{ on: draft.Status === 'open', onChange: (on) => set({ Status: on ? 'open' : 'closed' }) }}
                            testID="klub-ladder-sum-status" />
                        {errorLine(error, 'klub-ladder-error')}
                    </Page>
                );
        }
        return null;
    };

    const renderLevel = (l: Level): React.ReactNode => {
        if (l.kind === 'form') return formLevel(l.step);
        if (!draft) return null;
        if (l.kind === 'rule') {
            const r = RULE_STEPPERS.find((x) => x.key === l.key) ?? RULE_STEPPERS[0];
            return (
                <Page header={header(back)} bottom={<BottomButton label={t('ladder.done')} onPress={back} testID="klub-ladder-rule-done" />} testID="klub-ladder-rule-page">
                    {question(t(r.label))}
                    <Stepper value={Number(draft[l.key])} onChange={(v) => set({ [l.key]: v ?? r.min } as Partial<LadderDraft>)} min={r.min} max={r.max}
                        format={(n) => ruleValue({ ...draft, [l.key]: n }, l.key, t)} label={t(r.label)} testID={`klub-ladder-rule-${l.key}`} />
                    <Text style={styles.line}>{t(`ladder.ruleLine.${l.key}`)}</Text>
                </Page>
            );
        }
        if (l.kind === 'unanswered') {
            return (
                <Page header={header(back)} testID="klub-ladder-unanswered-page">
                    {question(t('ladder.rule.unanswered'))}
                    {(['loss', 'nothing'] as const).map((k) => (
                        <Choice key={k} label={t(`ladder.rule.${k}`)} line={t(k === 'loss' ? 'ladder.unansweredLoss' : 'ladder.unansweredNothing')} chosen={draft.Unanswered === k}
                            onPress={() => { set({ Unanswered: k }); back(); }} testID={`klub-ladder-unanswered-${k}`} />
                    ))}
                </Page>
            );
        }
        return (
            <Ask header={{ title: t('ladder.klubTitle'), back: { label: t('common.back'), onPress: back } }}
                question={t('ladder.form.leaveAsk')} body={t('ladder.form.leaveBody')}
                actions={[
                    { label: t('ladder.form.keep'), look: 'secondary', onPress: back, testID: 'klub-ladder-leave-no' },
                    { label: t('ladder.form.discard'), look: 'danger', onPress: () => { setLevels([]); setDraft(null); setDirty(false); }, testID: 'klub-ladder-leave-ok' },
                ]}
                testID="klub-ladder-leave-ask" />
        );
    };

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-ladders-screen">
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
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
