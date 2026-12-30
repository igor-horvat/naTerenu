import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isoDay } from '@library/services/eventsService';
import { useCoachesService, type CoachPage, type CoachProfileFields } from '@library/services/backgroundService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { DateStep } from '../../components/DateStep';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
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
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import {
    FIELD_EDITOR, FIELD_KEY, PROFILE_WHAT_IS, dateBounds, dateStart, formOf, profileFacts, profileView, proposalChanged, proposalChanges, proposalLines,
    proposalRows, rowValue, stepperOf, stepperText, valueText, warningText, type CoachKey, type ProposalForm,
} from '../../utils/coachProfileView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/** The page's own pages (inner levels: they live on its data); each replaces the one under it, Natrag goes back one. */
type ProfileStep = { kind: 'warnings' } | { kind: 'proposals' } | { kind: 'propose' } | { kind: 'field'; key: CoachKey } | { kind: 'leaveAsk' };

interface KlubCoachProfileScreenProps {
    onClose: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * "KLUB" MODE › ☰ › MOJ PROFIL TRENERA (/klub/profil-trenera; PLAN §4.12 "a coach sees and proposes their own"; task 21, rebuilt
 * for one hand in task 53: docs/LAYOUT-ONE-HAND.md §2 "The event form and Moj profil trenera", Appendix A.14): what the club
 * entered about me in its coach register (the name and my groups the answer, the 13 fields as Facts), MY warnings (never another
 * coach's) and my proposals as rows to their pages, "Predložite izmjenu" the bottom button (`my.CanPropose`) → Što mijenjate?,
 * each field a row opening its own question (a Stepper, a switch row, a DateStep, typed) → Pošalji prijedlog, which sends only
 * the fields I changed; the president or the secretary accepts it in the console. Its rules: utils/coachProfileView.ts. A send's
 * failure says so in its danger tone (it was green until task 53), a pull never resets an open proposal, leaving it with changes
 * asks. Nothing here is criminal-record data: the warning "no criminal-record check" is a yes / no; my own certificate is ☰ ›
 * Posebno uvjerenje in "Moje" mode. The API decides who reads it (C TM; 117904 for anybody else).
 */
export default function KlubCoachProfileScreen({ onClose, onOpenWhatIs, onOpenHelp }: KlubCoachProfileScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useCoachesService();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const today = isoDay(new Date());
    const [page, setPage] = useState<CoachPage | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [steps, setSteps] = useState<ProfileStep[]>([]);
    // The open proposal, apart from the loaded page: a pull (or any reload) never resets it.
    const [draft, setDraft] = useState<ProposalForm | null>(null);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const [sendError, setSendError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!clubID) { setLoading(false); return; }
        const r = await svc.mine(clubID);
        if (r.success && r.data) { setPage(r.data); setError(null); } else { setPage(null); setError(r.error ?? t('coachProfile.loadFailed')); }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    const refresh = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };

    const changes = page && draft ? proposalChanges(page.profile, draft) : {};
    const changed = proposalChanged(changes);
    const top = steps[steps.length - 1];
    const push = (s: ProfileStep) => setSteps((x) => [...x, s]);
    const pop = () => setSteps((x) => x.slice(0, -1));
    const closeProposal = () => { setDraft(null); setSendError(null); setSteps([]); };
    // Back: one level up; leaving Što mijenjate? with changes asks first (they were lost unasked until task 53).
    const back = () => {
        if (top?.kind === 'propose' && changed) { push({ kind: 'leaveAsk' }); return; }
        if (top?.kind === 'propose') { closeProposal(); return; }
        if (steps.length > 0) pop(); else onClose();
    };
    const set = (k: keyof ProposalForm, v: string | boolean) => setDraft((f) => (f ? { ...f, [k]: v } : f));
    const startProposal = () => {
        if (!page) return;
        setNote(null); setSendError(null);
        if (!draft) setDraft(formOf(page.profile));
        push({ kind: 'propose' });
    };
    const send = async () => {
        if (busy || !clubID || !changed) return;
        setBusy(true); setSendError(null);
        const r = await svc.propose(clubID, changes as CoachProfileFields);
        setBusy(false);
        if (r.success) { closeProposal(); setNote(t('coachProfile.sent')); void load(); } else setSendError(r.error ?? t('coachProfile.sendFailed'));
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const view = page ? profileView(page) : null;

    // ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const mainLevel = (
        <View style={styles.container}>
            <Page
                header={<>{header(t('coachProfile.title'), onClose)}<KlubBar /></>}
                refreshing={refreshing}
                onRefresh={refresh}
                bottom={view?.canPropose ? <BottomButton label={t('coachProfile.propose')} onPress={startProposal} testID="coach-profile-propose" /> : undefined}
            >
                <ReadOnlyNote feature="coaches" />
                {loading && !page ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="coach-profile-error" /> : null}
                {note ? <Text style={[styles.note, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID="coach-profile-note">{note}</Text> : null}
                {page && view ? (
                    <>
                        <PageAnswer value={`${page.coach?.Name ?? ''} ${page.coach?.Surname ?? ''}`.trim() || t('coachProfile.title')}
                            line={page.groups.map((g) => g.Name).join(', ') || t('coachProfile.noGroups')} testID="coach-profile-answer" />
                        <Facts items={profileFacts(t, page)} selectable testID="coach-profile-card" />
                        {view.nothingYet ? <Text style={styles.line} testID="coach-profile-nothing">{t('coachProfile.nothingYet')}</Text> : null}
                        {view.warnings === 0
                            ? <Facts items={[[t('coachProfile.warningsTitle'), t('coachProfile.noWarnings')]]} testID="coach-profile-nowarnings" />
                            : <Row icon="⚠️" title={t('coachProfile.warningsTitle')} value={String(view.warnings)}
                                onPress={() => push({ kind: 'warnings' })} testID="coach-profile-warnings" />}
                        {view.proposals > 0 ? (
                            <Row title={t('coachProfile.proposalsTitle')} value={String(view.proposals)}
                                line={proposalLines(t, page.proposals[0]).state} onPress={() => push({ kind: 'proposals' })} testID="coach-profile-proposals" />
                        ) : null}
                        <WhatIsRow name="coachProfile.title" texts={PROFILE_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="coach-profile-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── its pages ──────────────────────────────────────────────────────────────────────────────────────────────────────
    const fieldPage = (k: CoachKey) => {
        if (!draft) return null;
        const ed = FIELD_EDITOR[k];
        const title = t(FIELD_KEY[k]);
        const bottom = <BottomButton label={t('coachProfile.done')} onPress={pop} testID="coach-profile-field-done" />;
        let body: React.ReactNode = null;
        if (ed.kind === 'stepper') {
            body = (
                <Stepper value={stepperOf(String(draft[k]))} min={ed.min} max={ed.max} off="below" offLabel={t('coachProfile.notSet')} label={title}
                    onChange={(v) => set(k, stepperText(v))} testID={`coach-profile-${k}`} />
            );
        } else if (ed.kind === 'date') {
            const v = String(draft[k]);
            const b = dateBounds(k, today);
            body = v
                ? (
                    <>
                        <DateStep value={v} onChange={(x) => set(k, x ?? '')} min={b.min} max={b.max} today={today} testID={`coach-profile-${k}`} />
                        <Choice label={t('coachProfile.notSet')} onPress={() => set(k, '')} testID={`coach-profile-${k}-none`} />
                    </>
                )
                : <Choice label={t('coachProfile.pickDate')} line={t('coachProfile.notSet')} onPress={() => set(k, dateStart(k, today))} testID={`coach-profile-${k}-set`} />;
        } else if (ed.kind === 'text') {
            body = (
                <TextInput
                    style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                    value={String(draft[k])}
                    onChangeText={(v) => set(k, v)}
                    maxLength={ed.max}
                    autoCapitalize="none"
                    autoFocus
                    accessibilityLabel={title}
                    placeholderTextColor={colors.textSecondary}
                    testID={`coach-profile-${k}`}
                />
            );
        }
        return (
            <Page header={header(title, back)} bottom={bottom} testID={`coach-profile-field-${k}`}>
                <Text style={styles.question} accessibilityRole="header">{title}</Text>
                {page ? <Text style={styles.line}>{t('coachProfile.wasValue', { value: valueText(t, k, (page.profile as unknown as Record<string, unknown> | null)?.[k] ?? null) })}</Text> : null}
                {body}
            </Page>
        );
    };

    const renderStep = (s: ProfileStep): React.ReactNode => {
        if (!page) return null;
        switch (s.kind) {
            case 'warnings':
                return (
                    <Page header={header(t('coachProfile.warningsTitle'), back)} testID="coach-profile-warnings-page">
                        {page.warnings.map((w, i) => (
                            <View key={`${w.Kind}-${String(w.GroupID)}-${String(i)}`} style={styles.card} testID={`coach-profile-warning-${w.Kind}`}>
                                <Text style={[styles.cardText, { color: toneColors(colors, 'warn').text }]}>⚠️ {warningText(t, w)}</Text>
                            </View>
                        ))}
                    </Page>
                );
            case 'proposals':
                return (
                    <Page header={header(t('coachProfile.proposalsTitle'), back)} testID="coach-profile-proposals-page">
                        {page.proposals.map((x) => {
                            const l = proposalLines(t, x);
                            return (
                                <View key={x.ProposalID} style={styles.card} testID={`coach-profile-proposal-${String(x.ProposalID)}`}>
                                    <Text style={styles.cardText}>{l.changes}</Text>
                                    <Text style={styles.cardLine}>{l.state}</Text>
                                </View>
                            );
                        })}
                    </Page>
                );
            case 'propose':
                if (!draft) return null;
                return (
                    <Page
                        header={header(t('coachProfile.propose'), back)}
                        bottom={(
                            <>
                                {sendError ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="coach-profile-send-error">{sendError}</Text> : null}
                                <BottomButton label={t('coachProfile.send')} busy={busy} disabled={!changed} reason={!changed ? t('coachProfile.nothingChanged') : null}
                                    onPress={() => void send()} testID="coach-profile-send" />
                            </>
                        )}
                        testID="coach-profile-form"
                    >
                        <Text style={styles.question} accessibilityRole="header">{t('coachProfile.changeAsk')}</Text>
                        {proposalRows(draft).map((k) => {
                            const ed = FIELD_EDITOR[k];
                            const was = k in changes ? valueText(t, k, (page.profile as unknown as Record<string, unknown> | null)?.[k] ?? null) : null;
                            if (ed.kind === 'switch') {
                                return <Row key={k} title={t(FIELD_KEY[k])} toggle={{ on: !!draft[k], onChange: (on) => set(k, on) }} line={was ? t('coachProfile.wasValue', { value: was }) : null}
                                    testID={`coach-profile-${k}`} />;
                            }
                            return (
                                <Row key={k} title={t(FIELD_KEY[k])} value={rowValue(t, draft, k)} valueWrap valueLine={was ? t('coachProfile.wasValue', { value: was }) : null}
                                    onPress={() => push({ kind: 'field', key: k })} testID={`coach-profile-row-${k}`} />
                            );
                        })}
                    </Page>
                );
            case 'field':
                return fieldPage(s.key);
            case 'leaveAsk':
                return (
                    <Ask
                        header={{ title: t('coachProfile.propose'), back: { label: t('common.back'), onPress: pop } }}
                        question={t('coachProfile.leaveTitle')}
                        body={t('coachProfile.leaveBody')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: pop, testID: 'coach-profile-leave-no' },
                            { label: t('coachProfile.leaveOk'), look: 'danger', onPress: closeProposal, testID: 'coach-profile-leave-ok' },
                        ]}
                        testID="coach-profile-leave-ask"
                    />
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
        <View style={styles.container} testID="coach-profile-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {steps.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
