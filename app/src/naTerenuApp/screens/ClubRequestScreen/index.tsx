import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BOOKKEEPING, LEGAL_FORMS, REQUEST_ROLES, useClubsService, type Bookkeeping, type LegalForm, type Sport } from '@library/services/clubsService';
import { isValidOib, useClubRequestsService, type MyClubRequest, type RnoLookup } from '@library/services/clubRequestsService';

import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import type { HelpArticleID } from '../../assets/helpContent';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useClubs } from '../../hooks/useClubs';
import { ROLE_KEY } from '../../utils/labels';
import {
    CR_FIELDS, CR_FIELD_INPUT, CR_FIELD_KEY, CR_STATUS_KEY, createBody, crBlocked, crStatusHint, crStepReason, crTone, crWhatIs, emptyCrForm,
    nextCrStep, switchNote, type CrField, type CrForm, type CrStep, otherChosen, sportChosen, sportsLines, toggleSport, FEATURE_GROUP_KEY,
} from '../../utils/clubRequestView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * PRIJAVA KLUBA (/prijava-kluba; PLAN §3.1 steps 1-3; task 07): how a club gets into Na Terenu. A board member with an account types
 * the club's OIB; the API checks the check digit and looks the club up in our copy of the RNO register. Found: the name, the RNO
 * number, the address and the legal form are filled in (and can be corrected). Not found (an s.d.d., a d.o.o., a new club): the
 * fields are typed by hand. Then the tax profile, the role the asker holds (the president's e-mail when that is somebody else), and
 * "Pošalji". The asker uploads nothing. MY REQUESTS with their status -- waiting, approved (the club is then in "Moji klubovi"),
 * refused with the reason. Our admin approves in the console after the data processing agreement is signed. The site's "Prijavite
 * klub" links here. It needs an account: signed out, sign-in comes first (App.tsx). The form is component state.
 *
 * **Task 60 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2, Appendix A.27 items 257–262; its rules
 * utils/clubRequestView.ts): ONE QUESTION PER SCREEN (it was about fifteen on one), each step an inner level over the first screen:
 *   the first screen   OIB kluba (Potraži at the bottom) and MOJI ZAHTJEVI as rows → each one's page (a failed read says so: it
 *                      said "none"); the lead and the waiting note in Što je ovo?
 *   data               the register's answer, the legal name; each field a row → typed on its page; **Točno** at the bottom
 *   the tax profile    Pravni oblik, U sustavu PDV-a?, Obveznik poreza na dobit?, Knjigovodstvo: one each, preselected as before,
 *                      the live note of what it switches under each (`cr-switches` on Knjigovodstvo's)
 *   founded            Godina osnivanja, said as required
 *   sports             Koji sport? (task 69): the list as chosen Rows (one or more), Ostalo's typed name, the live line (`sportsLines`)
 *   role               Vaša uloga u klubu: NONE PRESELECTED (Predsjednik was); a tap goes on
 *   president          not the president: the president's e-mail and name
 *   note               Napomena (nije obavezno), "Ne učitavate nikakve dokumente …", **Pošalji zahtjev**: THE OLD BODY (`createBody`)
 * testIDs `cr-*` (the old ones on what does the same; `cr-next-<step>`, `cr-row-<field>`, `cr-step-<step>` new) are what
 * `api/bin/e2eTask07ui.sh` drives.
 */
interface ClubRequestScreenProps {
    onClose: () => void;
    onOpenClubs: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

const LEGAL_FORM_KEY: Record<LegalForm, string> = {
    udruga: 'app:clubRequest.legalForm.udruga', sdd: 'app:clubRequest.legalForm.sdd', doo: 'app:clubRequest.legalForm.doo',
    obrt: 'app:clubRequest.legalForm.obrt', ustanova: 'app:clubRequest.legalForm.ustanova',
};
const BOOKKEEPING_KEY: Record<Bookkeeping, string> = { single: 'app:clubRequest.bookkeeping.single', double: 'app:clubRequest.bookkeeping.double' };

/** The screen's inner levels, over the first screen. */
type Level = { kind: 'step'; step: CrStep } | { kind: 'field'; field: CrField } | { kind: 'request'; requestID: number };

export default function ClubRequestScreen({ onClose, onOpenClubs, onOpenWhatIs, onOpenHelp }: ClubRequestScreenProps) {
    const { t, i18n } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useClubRequestsService();
    const clubsSvc = useClubsService();
    const { loadMine } = useClubs();
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const [requests, setRequests] = useState<MyClubRequest[] | null>(null);
    const [requestsFailed, setRequestsFailed] = useState(false);
    const [oib, setOib] = useState('');
    const [lookup, setLookup] = useState<RnoLookup | null>(null);
    const [form, setForm] = useState<CrForm | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    const [levels, setLevels] = useState<Level[]>([]);
    const [sports, setSports] = useState<Sport[] | null>(null);
    const [sportsFailed, setSportsFailed] = useState(false);

    const loadRequests = useCallback(async () => {
        const r = await svc.mine();
        if (r.success && r.data) { setRequests(r.data.requests); setRequestsFailed(false); } else setRequestsFailed(true);
        // An approved request means a new club with my role: "Moji klubovi" reads again.
        if (r.success && r.data?.requests.some((q) => q.Status === 'approved')) void loadMine();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void loadRequests(); }, [loadRequests]);

    /** The sports list for Koji sport? (task 69), read once when the form opens. */
    const loadSports = useCallback(async () => {
        const r = await clubsSvc.sports();
        if (r.success && r.data) { setSports(r.data.sports); setSportsFailed(false); } else setSportsFailed(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { if (form && sports === null && !sportsFailed) void loadSports(); }, [form, sports, sportsFailed, loadSports]);

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => {
        if (busy && levels.length > 0) return;
        setError(null);
        if (levels.length === 0) { onClose(); return; }
        setLevels((x) => x.slice(0, -1));
    };

    const cleanOib = oib.replace(/\s+/g, '');
    const find = async () => {
        if (busy) return;
        setError(null);
        setSent(false);
        if (!isValidOib(cleanOib)) { setError(t('clubRequest.badOib')); return; }
        setBusy(true);
        const r = await svc.lookup(cleanOib);
        setBusy(false);
        if (r.success && r.data) {
            setLookup(r.data);
            setForm(emptyCrForm(r.data));
            setLevels([{ kind: 'step', step: 'data' }]);
        } else { setLookup(null); setForm(null); setError(r.error ?? t('clubRequest.failed')); }
    };

    const set = <K extends keyof CrForm>(k: K, v: CrForm[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

    const send = async () => {
        if (!form || busy) return;
        const body = createBody(cleanOib, form);
        if (!body) { setError(t(crBlocked(form) ?? 'app:clubRequest.failed')); return; }
        setBusy(true);
        setError(null);
        const r = await svc.create(body);
        setBusy(false);
        if (r.success) {
            setSent(true); setForm(null); setLookup(null); setOib(''); setLevels([]);
            void loadRequests();
        } else setError(r.error ?? t('clubRequest.failed'));
    };

    const header = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: back }} />;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    /** "Porezni profil" over its four questions (the old card's heading). */
    const taxQuestion = (q: string) => <><Text style={styles.line}>{t('clubRequest.taxTitle')}</Text>{question(q)}</>;
    const toned = (kind: 'good' | 'bad') => ({ color: toneColors(colors, kind).text });
    const offReason = isOffline ? t('profile.offlineHint') : null;
    const roleWord = (r: string) => t(ROLE_KEY[r] ?? 'app:role.unknown');
    const field = (k: 'founded' | 'presidentEmail' | 'presidentName' | 'note' | 'otherName' | CrField, opts: {
        label?: string; hideLabel?: boolean; max: number; numeric?: boolean; email?: boolean; placeholder?: string; multiline?: boolean; autoFocus?: boolean;
    }) => (
        <>
            {opts.label && !opts.hideLabel ? <Text style={styles.label}>{opts.label}</Text> : null}
            <TextInput
                style={[styles.input, opts.multiline ? [styles.multiline, { minHeight: sizes.heights.tile }] : { minHeight: sizes.heights.bottomButton }]}
                value={form?.[k] ?? ''} onChangeText={(v) => set(k, v)} maxLength={opts.max} placeholder={opts.placeholder}
                placeholderTextColor={colors.textSecondary} accessibilityLabel={opts.label}
                keyboardType={opts.numeric ? 'number-pad' : opts.email ? 'email-address' : 'default'} autoCapitalize={opts.email ? 'none' : 'sentences'}
                autoCorrect={false} multiline={opts.multiline} autoFocus={opts.autoFocus} testID={`cr-${k}`}
            />
        </>
    );
    /** Dalje under a step, off with its reason while the step is not ready. */
    const nextButton = (s: CrStep) => {
        const reasonKey = form ? crStepReason(s, form) : null;
        const next = form ? nextCrStep(form.role, s) : null;
        return (
            <BottomButton label={s === 'data' ? t('clubRequest.correct') : t('blocks.next')} disabled={!!reasonKey} reason={reasonKey ? t(reasonKey) : null}
                onPress={() => { if (next) push({ kind: 'step', step: next }); }} testID={`cr-next-${s}`} />
        );
    };
    /** The live note under each tax question (as before): what the profile switches. */
    const switches = (s: CrStep) => {
        if (!form) return null;
        const [a, b] = switchNote(form);
        return (
            <View style={styles.noteBox} testID={s === 'books' ? 'cr-switches' : `cr-switches-${s}`}>
                <Text style={styles.noteText}>{t(a)}</Text>
                <Text style={styles.noteText}>{t(b)}</Text>
            </View>
        );
    };
    const yesNo = (value: boolean, onChange: (v: boolean) => void, key: string) => (
        <View style={[styles.row, { gap: sizes.gap }]}>
            <Choice half label={t('clubRequest.no')} chosen={!value} onPress={() => onChange(false)} testID={`cr-${key}-no`} />
            <Choice half label={t('clubRequest.yes')} chosen={value} onPress={() => onChange(true)} testID={`cr-${key}-yes`} />
        </View>
    );

    // ── the first screen ──────────────────────────────────────────────────────────────────────────────────────────────────
    const firstLevel = (
        <View style={styles.container} testID="club-request-screen">
            <Page
                header={header(t('clubRequest.title'))}
                bottom={<BottomButton label={t('clubRequest.find')} busy={busy && !form} disabled={busy || isOffline} reason={offReason} onPress={() => { void find(); }} testID="cr-find" />}
            >
                {sent ? <Text style={[styles.note, toned('good')]} accessibilityLiveRegion="polite" testID="cr-sent">{t('clubRequest.sent')}</Text> : null}
                {question(t('clubRequest.oib'))}
                <TextInput
                    style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={oib}
                    onChangeText={(v) => { setOib(v); if (form) { setForm(null); setLookup(null); } }}
                    keyboardType="number-pad" maxLength={11} placeholder="12345678901" placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t('clubRequest.oib')} onSubmitEditing={() => { void find(); }} testID="cr-oib"
                />
                <Text style={styles.line}>{t('clubRequest.oibHint')}</Text>
                {error && levels.length === 0 ? <Text style={[styles.note, toned('bad')]} accessibilityLiveRegion="polite" testID="cr-error">{error}</Text> : null}

                <View style={[styles.group, { gap: sizes.gap }]} testID="cr-requests">
                    <Text style={styles.heading} accessibilityRole="header">{t('clubRequest.mineTitle')}</Text>
                    {requestsFailed ? (
                        <Row title={t('clubRequest.mineFailed')} line={t('schedule.retry')} wrap onPress={() => { setRequestsFailed(false); void loadRequests(); }} testID="cr-requests-error" />
                    ) : null}
                    {requests === null && !requestsFailed ? <ActivityIndicator style={styles.loading} /> : null}
                    {requests !== null && requests.length === 0 ? <Text style={styles.line} testID="cr-requests-none">{t('clubRequest.mineNone')}</Text> : null}
                    {(requests ?? []).map((q) => (
                        <Row key={q.RequestID} title={q.ShortName} line={`OIB ${q.Oib} · ${roleWord(q.RoleClaimed)}`}
                            value={t(CR_STATUS_KEY[q.Status] ?? 'app:clubRequest.status.open')} valueTone={crTone(q.Status)} valueWrap
                            onPress={() => push({ kind: 'request', requestID: q.RequestID })} testID={`cr-request-${String(q.RequestID)}`} />
                    ))}
                </View>
                <WhatIsRow name="menu.clubRequest" texts={crWhatIs(requests)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="cr-what-is" />
            </Page>
        </View>
    );

    // ── the steps ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const stepLevel = (s: CrStep): React.ReactNode => {
        if (!form || !lookup) return <Page header={header(t('clubRequest.title'))}>{null}</Page>;
        const page = (body: React.ReactNode, bottom: React.ReactNode, testID: string) => (
            <Page header={header(t('clubRequest.title'))} bottom={bottom} testID={testID}>{body}</Page>
        );
        switch (s) {
            case 'data':
                return page(
                    <>
                        <View style={styles.noteBox}>
                            <Text style={styles.noteText} testID="cr-found">{Number(lookup.Found) === 1 ? t('clubRequest.found') : t('clubRequest.notFound')}</Text>
                        </View>
                        <PageAnswer value={form.legalName.trim() || null} line={`OIB ${cleanOib}`} />
                        {question(t('clubRequest.dataQuestion'))}
                        {CR_FIELDS.map((k) => (
                            <Row key={k} title={t(CR_FIELD_KEY[k])} line={form[k].trim() || t('member.notSet')} wrap
                                onPress={() => push({ kind: 'field', field: k })} testID={`cr-row-${k}`} />
                        ))}
                    </>,
                    nextButton('data'), 'cr-form',
                );
            case 'legalForm':
                return page(
                    <>
                        {taxQuestion(t('clubRequest.legalFormLabel'))}
                        <Text style={styles.line}>{t('clubRequest.taxHint')}</Text>
                        <View style={[styles.group, { gap: sizes.gap }]}>
                            {LEGAL_FORMS.map((f) => <Choice key={f} label={t(LEGAL_FORM_KEY[f])} chosen={form.legalForm === f} onPress={() => set('legalForm', f)} testID={`cr-form-${f}`} />)}
                        </View>
                        {switches('legalForm')}
                    </>,
                    nextButton('legalForm'), 'cr-step-legalForm',
                );
            case 'vat':
                return page(<>{taxQuestion(`${t('clubRequest.inVat')}?`)}{yesNo(form.inVat, (v) => set('inVat', v), 'vat')}{switches('vat')}</>, nextButton('vat'), 'cr-step-vat');
            case 'profit':
                return page(<>{taxQuestion(`${t('clubRequest.profitTax')}?`)}{yesNo(form.profitTax, (v) => set('profitTax', v), 'profit')}{switches('profit')}</>, nextButton('profit'), 'cr-step-profit');
            case 'books':
                return page(
                    <>
                        {taxQuestion(t('clubRequest.bookkeepingLabel'))}
                        <View style={[styles.row, { gap: sizes.gap }]}>
                            {BOOKKEEPING.map((b) => <Choice key={b} half label={t(BOOKKEEPING_KEY[b])} chosen={form.bookkeeping === b} onPress={() => set('bookkeeping', b)} testID={`cr-books-${b}`} />)}
                        </View>
                        {switches('books')}
                    </>,
                    nextButton('books'), 'cr-step-books',
                );
            case 'founded':
                return page(
                    <>
                        {question(t('clubRequest.founded'))}
                        <Text style={styles.line}>{t('clubRequest.foundedRequired')}</Text>
                        {field('founded', { max: 4, numeric: true, placeholder: '1998', autoFocus: true, label: t('clubRequest.founded'), hideLabel: true })}
                    </>,
                    nextButton('founded'), 'cr-step-founded',
                );
            case 'sports': {
                const lines = sportsLines(form, i18n.language);
                return page(
                    <>
                        {question(t('clubRequest.sportsQuestion'))}
                        <Text style={styles.line}>{t('clubRequest.sportsHint')}</Text>
                        {sportsFailed ? (
                            <Row title={t('clubRequest.sportsLoadFailed')} line={t('schedule.retry')} wrap onPress={() => { setSportsFailed(false); void loadSports(); }} testID="cr-sports-failed" />
                        ) : sports === null ? <ActivityIndicator color={colors.primary} /> : (
                            <View style={[styles.group, { gap: sizes.gap }]}>
                                {sports.map((sp) => (
                                    <Row key={sp.SportID} title={i18n.language === 'en' ? sp.NameEn : sp.NameHr} chosen={sportChosen(form, sp.SportID)}
                                        onPress={() => setForm(toggleSport(form, sp))} testID={`cr-sport-${sp.Code}`} />
                                ))}
                            </View>
                        )}
                        {otherChosen(form) ? field('otherName', { label: t('clubRequest.otherName'), max: 60 }) : null}
                        {lines.length > 0 ? (
                            <View style={styles.noteBox} testID="cr-sports-line" accessibilityLiveRegion="polite">
                                {lines.map((l, i) => (
                                    <Text key={`${String(i)}-${l.name}`} style={styles.noteText}>
                                        {l.groups.length > 0
                                            ? t('clubRequest.sportLine', { sport: l.name || t('clubRequest.otherName'), what: l.groups.map((g) => t(FEATURE_GROUP_KEY[g])).join(', ') })
                                            : t('clubRequest.sportBasic', { sport: l.name || t('clubRequest.otherName') })}
                                    </Text>
                                ))}
                            </View>
                        ) : null}
                    </>,
                    nextButton('sports'), 'cr-step-sports',
                );
            }
            case 'role':
                return page(
                    <>
                        {question(t('clubRequest.roleTitle'))}
                        <View style={[styles.group, { gap: sizes.gap }]}>
                            {REQUEST_ROLES.map((r) => (
                                <Choice key={r} label={roleWord(r)} chosen={form.role === r} testID={`cr-role-${r}`}
                                    onPress={() => { const f = { ...form, role: r }; setForm(f); const next = nextCrStep(r, 'role'); if (next) push({ kind: 'step', step: next }); }} />
                            ))}
                        </View>
                    </>,
                    nextButton('role'), 'cr-step-role',
                );
            case 'president':
                return page(
                    <>
                        {question(t('clubRequest.presidentQuestion'))}
                        {field('presidentEmail', { label: t('clubRequest.presidentEmail'), max: 100, email: true, autoFocus: true })}
                        <Text style={styles.line}>{t('clubRequest.presidentHint')}</Text>
                        {field('presidentName', { label: t('clubRequest.presidentName'), max: 100 })}
                    </>,
                    nextButton('president'), 'cr-step-president',
                );
            case 'note':
                return page(
                    <>
                        {question(t('clubRequest.note'))}
                        {field('note', { max: 500, multiline: true, autoFocus: true, label: t('clubRequest.note'), hideLabel: true })}
                        <Text style={styles.line}>{t('clubRequest.whatNext')}</Text>
                        {error ? <Text style={[styles.note, toned('bad')]} accessibilityLiveRegion="polite" testID="cr-send-error">{error}</Text> : null}
                    </>,
                    <BottomButton label={t('clubRequest.send')} busy={busy} disabled={isOffline} reason={offReason} onPress={() => { void send(); }} testID="cr-send" />,
                    'cr-step-note',
                );
        }
    };

    const fieldLevel = (k: CrField): React.ReactNode => {
        const input = CR_FIELD_INPUT[k];
        return (
            <Page header={header(t('clubRequest.title'))}
                bottom={<BottomButton label={t('whatIs.done')} onPress={back} testID={`cr-field-done-${k}`} />} testID={`cr-field-${k}`}>
                {question(t(CR_FIELD_KEY[k]))}
                {k === 'legalName' ? <Text style={styles.line}>{t('clubRequest.legalNameHint')}</Text> : null}
                {field(k, { max: input.max, numeric: input.numeric, placeholder: input.placeholder ? t(input.placeholder) : undefined, autoFocus: true, label: t(CR_FIELD_KEY[k]), hideLabel: true })}
            </Page>
        );
    };

    const requestLevel = (requestID: number): React.ReactNode => {
        const q = (requests ?? []).find((x) => x.RequestID === requestID);
        if (!q) return <Page header={header(t('clubRequest.mineTitle'))}>{null}</Page>;
        const tone = crTone(q.Status);
        const hint = crStatusHint(q.Status);
        return (
            <Page header={header(t('clubRequest.mineTitle'))}
                bottom={q.Status === 'approved' ? <BottomButton label={t('clubRequest.openClubs')} onPress={onOpenClubs} testID={`cr-open-clubs-${String(q.RequestID)}`} /> : null}
                testID="cr-request-page">
                <PageAnswer value={q.ShortName} line={`OIB ${q.Oib} · ${roleWord(q.RoleClaimed)}`} />
                <Text style={[styles.note, tone ? { color: toneColors(colors, tone).text } : { color: colors.textPrimary }]} testID={`cr-status-${String(q.RequestID)}`}>
                    {t(CR_STATUS_KEY[q.Status] ?? 'app:clubRequest.status.open')}
                </Text>
                {hint ? <Text style={styles.line}>{t(hint)}</Text> : null}
                {q.Status === 'refused' && q.RefuseReason ? <Text style={styles.line}>{t('clubRequest.reason')} {q.RefuseReason}</Text> : null}
            </Page>
        );
    };

    const renderLevel = (l: Level): React.ReactNode => {
        switch (l.kind) {
            case 'step': return stepLevel(l.step);
            case 'field': return fieldLevel(l.field);
            case 'request': return requestLevel(l.requestID);
        }
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i < levels.length - 1 ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <SwipeBackWrapper parent={firstLevel} onBack={back}>
            {levels.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}
