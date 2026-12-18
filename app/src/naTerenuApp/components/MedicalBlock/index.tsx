import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { fitUntilFor, useMedicalService, type MedicalCheckRow, type MemberMedical, type MemberSensitiveLog } from '@library/services/medicalService';

import type { HelpArticleID } from '../../assets/helpContent';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { parseBirthDate } from '../../utils/birthDate';
import { todayIso } from '../../utils/dateStep';
import { dateLocale } from '../../utils/dateLocale';
import { ROLE_KEY } from '../../utils/labels';
import { ENTERED_BY_KEY, LOG_ACTION_KEY, LOG_APP_KEY, LOG_CONTEXT_KEY, MEDICAL_STATUS_KEY, medicalDay, medicalLine } from '../../utils/medical';
import {
    emptyExam, examActions, examBounds, examInput, examRow, examSteps, fitBounds, fitShown, isMinor, mayWrite, medicalWhatIs, statusTone, typedExam,
    withExam, type ExamDraft, type ExamStep,
} from '../../utils/medicalView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { Ask } from '../Ask';
import { BottomButton } from '../BottomButton';
import { DateStep } from '../DateStep';
import { Page } from '../Page';
import { PageAnswer } from '../PageAnswer';
import { Row } from '../Row';
import { ScreenHeader } from '../ScreenHeader';
import { SwipeBackWrapper } from '../SwipeBackWrapper';
import { WhatIsRow } from '../WhatIsRow';
import { makeStyles } from './styles';

/** What a page read, kept by the screen that opened it, so opening the page again reads nothing (task 52). */
export interface MedicalKept { data: MemberMedical | null; keep: (d: MemberMedical) => void }

/**
 * ONE MEMBER'S CERTIFICATE, READ (GET /members/:id/medical): when `on` turns true, ONCE -- a staff read is a look the API logs --,
 * never on a socket event, a timer or a focus refresh; never again while `kept` holds what was read (task 52). A failure or a
 * refusal is said, and its retry is a deliberate tap (`retry`), never automatic. Task 59: the parent's membership page reads it
 * here at once (as the block did when it was drawn on that page), so its row can say the status; the block's page then shows
 * what was kept.
 */
export function useMemberMedical(memberID: number, on: boolean, kept?: MedicalKept) {
    const { t } = useTranslation('app');
    const svc = useMedicalService();
    const [data, setDataOnly] = useState<MemberMedical | null>(kept?.data ?? null);
    const [refused, setRefused] = useState<string | null>(null);
    const set = (d: MemberMedical | null) => { setDataOnly(d); if (d) kept?.keep(d); };
    const load = useCallback(async () => {
        const r = await svc.member(memberID);
        if (r.success && r.data) { setDataOnly(r.data); kept?.keep(r.data); setRefused(null); }
        else { setDataOnly(null); setRefused(r.error ?? t('medical.loadFailed')); }
        // svc is a fresh object every render; the call never changes. `kept` is the opener's (read only here).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    // read ONCE per opening (a staff read is a logged look): never on a socket event or the foreground; never again when the
    // page that opened it kept what was read (task 52)
    const hadKept = !!kept?.data;
    useEffect(() => { if (on && !hadKept) void load(); }, [on, load, hadKept]);
    const retry = () => { setRefused(null); void load(); };
    return { data: kept?.data ?? data, refused, set, retry };
}

/** The block's inner levels: the form's steps, an exam's page, its two questions, "Tko je gledao". */
type MedicalLevel =
    | { kind: 'form'; step: ExamStep }
    | { kind: 'exam'; id: number }
    | { kind: 'ask'; what: 'confirm' | 'delete'; id: number }
    | { kind: 'log' };

interface MedicalBlockProps {
    memberID: number;
    variant: 'staff' | 'parent';
    testID: string;
    /** The page's top bar: its title and Back (the opener's level: the member's or the membership's page). */
    title: string;
    onBack: () => void;
    /** The member's name, for the answer's line. */
    name: string;
    /** What was read, kept by the opener (task 52): opening the page again reads nothing. */
    kept?: MedicalKept;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`, from the screen). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * ONE MEMBER'S MEDICAL CERTIFICATE (PLAN §4.11 steps 3-4, §3.3 step 5; task 20), a page of its own (task 59: docs/LAYOUT-ONE-HAND.md
 * §2 "Moja djeca, Članstvo, Popis članova", Appendix A.26 items 246–248, A.11 item 120; its rules utils/medicalView.ts):
 *   * STAFF (`staff`: the president, the secretary, a coach of the member's group) on the member's page in "Klub" mode: THE ROW
 *     **Liječnička svjedodžba** IS TODAY'S "Prikaži" (task 52) -- this page reads ONCE, A LOOK THE API LOGS, and the member's page
 *     keeps what was read (`kept`), so opening it again reads nothing while the member's page stays open;
 *   * PARENT (`parent`: the member and their full guardians -- never a helper: the opener draws no row for a helper) on Članstvo:
 *     read at once by the membership page (their own child: not logged), shown here from what it kept.
 * The page: the status IN WORDS (its tone with its word) and its line, "✎ Unio roditelj …", "Privola roditelja … nije predana";
 * the exams as rows → each its page with **Potvrdi s papira** (asking on the page: it did not ask) and **Obriši** (asking, as
 * before), each for exactly whom it showed; **Upiši pregled / Upiši datum pregleda** the bottom button → Datum pregleda (a DateStep
 * in the API's range, the typed dd.mm.gggg a row) → Vrijedi do (shorter only) → a minor's Privola predana (a switch row, on) →
 * **Spremi** -- today's body; for the parent **Tko je gledao zdravstvene podatke** a row → its page, read when it opens (a failure
 * said, with Pokušajte ponovno: it said "Nitko …"). Each write answers the member's sets, so a write is never followed by a second
 * logged read. Only dates and the tick: there is no field for a diagnosis, a note or a scan, anywhere.
 */
export function MedicalBlock({ memberID, variant, testID, title, onBack, name, kept, onOpenWhatIs, onOpenHelp }: MedicalBlockProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useMedicalService();
    const med = useMemberMedical(memberID, true, kept);
    const [levels, setLevels] = useState<MedicalLevel[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const today = todayIso();
    const [draft, setDraft] = useState<ExamDraft>(() => emptyExam(today));
    const [typing, setTyping] = useState(false);
    const [typed, setTyped] = useState('');
    const [log, setLog] = useState<MemberSensitiveLog | null>(null);
    const [logFailed, setLogFailed] = useState(false);

    const data = med.data;
    const s = data?.status ?? null;
    const months = s?.Months ?? 12;
    const minor = data ? isMinor(data) : true;
    const steps = examSteps(minor);
    const push = (l: MedicalLevel) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => {
        if (busy) return;
        setError(null);
        if (levels.length === 0) onBack(); else setLevels((x) => x.slice(0, -1));
    };
    const header = (h: string, onPress: () => void) => <ScreenHeader title={h} back={{ label: t('common.back'), onPress }} />;
    const words = { day: medicalDay, enteredBy: (k: MedicalCheckRow['EnteredBy']) => t(ENTERED_BY_KEY[k]) };

    // ── the writes: each answers the member's sets (no second read) ────────────────────────────────────────────────────────
    const done = (r: { success: boolean; data?: MemberMedical | null; error?: string }): boolean => {
        if (r.success && r.data) { med.set(r.data); return true; }
        setError(r.error ?? t('medical.saveFailed'));
        return false;
    };
    const openForm = () => {
        setDraft(emptyExam(today)); setTyping(false); setTyped('');
        push({ kind: 'form', step: 'exam' });
    };
    const save = async () => {
        setBusy(true); setError(null);
        const r = await svc.add(memberID, examInput(draft, months, minor));
        setBusy(false);
        if (done(r)) setLevels([]);
    };
    const act = async (what: 'confirm' | 'delete', id: number) => {
        setBusy(true); setError(null);
        const r = what === 'confirm' ? await svc.confirm(id) : await svc.remove(id);
        setBusy(false);
        if (done(r)) setLevels([]);
    };
    // "Tko je gledao": read each time its page opens (as the toggle did), a failure said.
    const openLog = () => {
        setLog(null); setLogFailed(false);
        push({ kind: 'log' });
        void svc.memberLog(memberID).then((r) => { if (r.success && r.data) setLog(r.data); else setLogFailed(true); });
    };
    const retryLog = () => {
        setLogFailed(false);
        void svc.memberLog(memberID).then((r) => { if (r.success && r.data) setLog(r.data); else setLogFailed(true); });
    };

    // ── the page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const canWrite = !!data && mayWrite(data.my);
    const tone = statusTone(s);
    const main = (
        <View style={styles.container} testID={testID}>
            <Page
                header={header(title, onBack)}
                bottom={canWrite ? (
                    <BottomButton label={data?.my.View === 'staff' ? t('medical.add') : t('medical.addParent')} onPress={openForm} testID={`${testID}-add`} />
                ) : null}
            >
                {!data && !med.refused ? <ActivityIndicator style={styles.loading} /> : null}
                {!data && med.refused ? (
                    <Row title={med.refused} line={t('schedule.retry')} wrap onPress={med.retry} testID={`${testID}-refused`} />
                ) : null}
                {data ? (
                    <>
                        {s ? (
                            <View testID={`${testID}-status-${s.Status}`}>
                                <PageAnswer tone={tone ? { kind: tone, word: t(MEDICAL_STATUS_KEY[s.Status]) } : null} line={`${medicalLine(t, s)} · ${name}`} testID={`${testID}-line`} />
                            </View>
                        ) : <PageAnswer value={name} />}
                        {s && Number(s.Unconfirmed) === 1 ? <Text style={styles.line} testID={`${testID}-unconfirmed`}>✎ {t('medical.unconfirmedNote')}</Text> : null}
                        {s && Number(s.ConsentMissing) === 1 ? (
                            <Text style={[styles.line, { color: toneColors(colors, 'warn').text }]} testID={`${testID}-consent-missing`}>{t('medical.consentMissing')}</Text>
                        ) : null}

                        {data.checks.length === 0 ? <Text style={styles.line}>{t('medical.noChecks')}</Text> : null}
                        {data.checks.map((c) => {
                            const r = examRow(c, t, words);
                            return <Row key={c.MedicalCheckID} title={r.title} line={r.line} wrap onPress={() => push({ kind: 'exam', id: c.MedicalCheckID })} testID={`${testID}-check-${c.MedicalCheckID}`} />;
                        })}
                        {!canWrite ? <Text style={styles.line} testID={`${testID}-readonly`}>{t('medical.readOnly')}</Text> : null}

                        {variant === 'parent' ? (
                            <Row icon="👁" title={t('medical.log.title')} onPress={openLog} testID={`${testID}-log-open`} />
                        ) : null}
                        <WhatIsRow name="medical.title" texts={medicalWhatIs(variant, s?.Months ?? null)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID={`${testID}-what-is`} />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── the levels ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const errorLine = error ? <Text style={[styles.line, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={`${testID}-save-error`}>{error}</Text> : null;
    const question = (q: string, i: number) => (
        <>
            <Text style={styles.line}>{t('children.stepOf', { n: i + 1, of: steps.length })}</Text>
            <Text style={styles.question} accessibilityRole="header">{q}</Text>
        </>
    );
    const formStep = (step: ExamStep): React.ReactNode => {
        const i = steps.indexOf(step);
        const last = i === steps.length - 1;
        const next = last ? null : steps[i + 1];
        const typedCheck = typing && typed.trim() ? typedExam(typed, today, parseBirthDate) : null;
        const typedError = typedCheck && 'error' in typedCheck ? t(typedCheck.error) : null;
        const bottom = last
            ? <BottomButton label={t('medical.save')} busy={busy} onPress={() => { void save(); }} testID={`${testID}-save`} />
            : <BottomButton label={t('blocks.next')} disabled={!!typedError} reason={typedError} onPress={() => push({ kind: 'form', step: next! })} testID={`${testID}-next-${step}`} />;
        const addTitle = data?.my.View === 'staff' ? t('medical.add') : t('medical.addParent');
        let body: React.ReactNode = null;
        if (step === 'exam') {
            const b = examBounds(today);
            body = (
                <>
                    {question(t('medical.examDate'), i)}
                    <DateStep value={draft.exam} onChange={(v) => { if (v) { setDraft(withExam(draft, v)); setTyped(''); } }} min={b.min} max={b.max} today={today}
                        testID={`${testID}-exam-date`} />
                    <Row title={t('medical.typeDate')} line={t('medical.datePlaceholder')} chosen={typing} onPress={() => setTyping(!typing)} testID={`${testID}-exam-type`} />
                    {typing ? (
                        <TextInput
                            style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                            value={typed}
                            onChangeText={(v) => {
                                setTyped(v);
                                const c = typedExam(v, today, parseBirthDate);
                                if ('day' in c) setDraft(withExam(draft, c.day));
                            }}
                            placeholder={t('medical.datePlaceholder')}
                            placeholderTextColor={colors.textSecondary}
                            keyboardType="numbers-and-punctuation"
                            maxLength={12}
                            accessibilityLabel={t('medical.examDate')}
                            testID={`${testID}-exam`}
                        />
                    ) : null}
                </>
            );
        } else if (step === 'fit') {
            const b = fitBounds(draft.exam, months);
            const worked = fitUntilFor(draft.exam, months);
            body = (
                <>
                    {question(t('medical.fitUntil'), i)}
                    <Text style={styles.line} testID={`${testID}-worked`}>{t('medical.workedOut', { date: medicalDay(worked), n: months })}</Text>
                    <DateStep value={fitShown(draft, months)} onChange={(v) => { if (v) setDraft({ ...draft, fit: v === worked ? null : v }); }} min={b.min} max={b.max} today={today}
                        testID={`${testID}-fit`} />
                    <Text style={styles.line}>{t('medical.fitStepLine')}</Text>
                </>
            );
        } else {
            body = (
                <>
                    {question(t('medical.consentSwitch'), i)}
                    <Row title={t('medical.consentSwitch')} toggle={{ on: draft.consent, onChange: (v) => setDraft({ ...draft, consent: v }) }} testID={`${testID}-consent`} />
                </>
            );
        }
        return (
            <Page header={header(addTitle, back)} bottom={bottom} testID={step === 'exam' ? `${testID}-form` : `${testID}-form-${step}`}>
                {body}
                {last ? (
                    <>
                        {variant === 'parent' ? <Text style={styles.line}>{t('medical.parentNote')}</Text> : null}
                        <Text style={styles.line}>{t('medical.datesOnly')}</Text>
                    </>
                ) : null}
                {errorLine}
            </Page>
        );
    };

    const renderLevel = (l: MedicalLevel): React.ReactNode => {
        if (!data) return null;
        switch (l.kind) {
            case 'form':
                return formStep(l.step);
            case 'exam': {
                const c = data.checks.find((x) => x.MedicalCheckID === l.id);
                if (!c) return <Page header={header(t('medical.examTitle'), back)}>{null}</Page>;
                const r = examRow(c, t, words);
                const a = examActions(c, data.my);
                const confirm = { label: t('medical.confirm'), onPress: () => push({ kind: 'ask', what: 'confirm', id: c.MedicalCheckID }), testID: `${testID}-confirm-${c.MedicalCheckID}` };
                const remove = { label: t('medical.delete'), look: 'danger' as const, onPress: () => push({ kind: 'ask', what: 'delete', id: c.MedicalCheckID }), testID: `${testID}-delete-${c.MedicalCheckID}` };
                const bottom = a.confirm && a.delete ? <BottomButton {...confirm} beside={remove} />
                    : a.confirm ? <BottomButton {...confirm} /> : a.delete ? <BottomButton {...remove} /> : null;
                return (
                    <Page header={header(t('medical.examTitle'), back)} bottom={bottom} testID={`${testID}-exam-${c.MedicalCheckID}`}>
                        <PageAnswer value={r.title} line={name} />
                        <Text style={styles.line}>{r.line}</Text>
                    </Page>
                );
            }
            case 'ask': {
                const c = data.checks.find((x) => x.MedicalCheckID === l.id);
                const date = medicalDay(c?.ExamDate);
                const confirm = l.what === 'confirm';
                return (
                    <Ask
                        header={{ title: t('medical.examTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={confirm ? t('medical.confirmTitle') : t('medical.deleteTitle')}
                        body={confirm ? t('medical.confirmBody', { date }) : t('medical.deleteBody', { date })}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: `${testID}-${l.what}-no` },
                            {
                                label: confirm ? t('medical.confirm') : t('medical.delete'), look: confirm ? 'primary' : 'danger', busy,
                                onPress: () => { void act(l.what, l.id); }, testID: `${testID}-${l.what}-ok`,
                            },
                        ]}
                        error={error}
                        testID={`${testID}-${l.what}-ask`}
                    />
                );
            }
            case 'log':
                return (
                    <Page header={header(t('medical.log.title'), back)} testID={`${testID}-log-page`}>
                        <Text style={styles.line}>{t('medical.log.lead')}</Text>
                        {!log && !logFailed ? <ActivityIndicator style={styles.loading} /> : null}
                        {logFailed ? <Row title={t('medical.logFailed')} line={t('schedule.retry')} wrap onPress={retryLog} testID={`${testID}-log-error`} /> : null}
                        {log ? (
                            <View style={[styles.flow, { gap: sizes.gap }]} testID={`${testID}-log`}>
                                {log.rows.length === 0 ? <Text style={styles.line} testID={`${testID}-log-empty`}>{t('medical.log.none')}</Text> : null}
                                {log.rows.length > 0 ? (
                                    <View style={styles.card}>
                                        {log.rows.map((r, i) => {
                                            const who = `${r.ByName || t('medical.log.erased')} · ${t(ROLE_KEY[r.ByRole] ?? 'app:role.coach')}`;
                                            const what = [
                                                new Date(r.At).toLocaleString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
                                                t(LOG_ACTION_KEY[r.Action] ?? 'app:medical.log.action.view'),
                                                t(LOG_CONTEXT_KEY[r.Context] ?? 'app:medical.log.context.member', { group: r.GroupName ?? '', event: r.EventTitle ?? '' }),
                                                r.App ? t(LOG_APP_KEY[r.App] ?? 'app:medical.log.app.web') : '',
                                            ].filter(Boolean).join(' · ');
                                            return (
                                                <View key={r.LogID} style={[styles.item, i > 0 && styles.divider]} accessible accessibilityLabel={`${who}, ${what}`} testID={`${testID}-log-${r.LogID}`}>
                                                    <Text style={styles.itemTitle}>{who}</Text>
                                                    <Text style={styles.itemLine}>{what}</Text>
                                                </View>
                                            );
                                        })}
                                    </View>
                                ) : null}
                            </View>
                        ) : null}
                    </Page>
                );
        }
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <SwipeBackWrapper parent={main} onBack={back}>
            {levels.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}
