import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
    SIGNUP_CONTACT_RELATIONS, clubPublicRulesPath, useSignupService, type SignupFormPublic, type SignupWho,
} from '@library/services/signupService';

import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { SignupRequestPage, signupDayText, useMySignupRequests } from '../../components/MySignupRequests';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import type { HelpArticleID } from '../../assets/helpContent';
import configEnv from '../../environment/configEnv';
import { useMemberships } from '../../hooks/useMemberships';
import { usePersons } from '../../hooks/usePersons';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { EMPTY_SIGNUP_DRAFT, useSignupDraftStore, type SignupDraft, type SignupDraftContact } from '../../stores/useSignupDraftStore';
import { formatBirthDate } from '../../utils/birthDate';
import { signupRequestRow } from '../../utils/clubsView';
import { textLang } from '../../utils/consents';
import { RELATION_KEY } from '../../utils/labels';
import { fullName } from '../../utils/members';
import {
    GUARDIAN_RELATIONS, SIGNUP_WHAT_IS, childrenToPick, choiceAnswer, consentOf, contactBlank, contactIndex, contactPatched,
    contactProblem, contactStep, firstProblem, fromSummary, groupChoices, groupLabel, groupsHintKey, liveStack, mayAddContact, optionalHintKey,
    pickedChild, purposeOf, questionID, signNoteKey, signupBody, signupSteps, stackAfter, stackBack, stepNumber, stepProblem, stepTestKey,
    summaryRows, whoPatch, withContact, withoutContact, type Problem, type SignupContext, type SignupStep, type SummaryRow,
} from '../../utils/signupSteps';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface SignupScreenProps {
    /** The club's slug from /k/<slug>/upis. */
    slug: string;
    signedIn: boolean;
    onClose: () => void;
    /** Sending needs an account: sign-in opens over this form and comes back to it (App.tsx requireAccount). */
    onNeedAccount: () => void;
    /** My request accepted: its membership. */
    onOpenMembership: (memberID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`; public, as this screen). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

const config = configEnv();
const FORM_CLOSED = '117562';
const SEXES: ReadonlyArray<['m' | 'f' | '', string, string]> = [['m', 'app:signup.sexM', 'm'], ['f', 'app:signup.sexF', 'f'], ['', 'app:signup.sexNone', 'none']];

/**
 * THE CLUB'S SIGN-UP FORM, /k/<slug>/upis (PLAN §2.4, §3.3; task 11). THE ONE SCREEN THAT OPENS SIGNED OUT: anybody reads and
 * fills it; sending needs an account, because a consent must belong to a person we can name -- sign-in or sign-up opens over the
 * form (`onNeedAccount`) and comes back to it WITH WHAT WAS TYPED KEPT (stores/useSignupDraftStore: per club, persisted; never
 * this component's state). The form is the club's, read from the API with no token (GET /public/clubs/<slug>/signup-form); the
 * API checks everything again and decides (a helper cannot sign a child up, the age filter, the required questions).
 *
 * **Task 61 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Upis u klub", Appendix A.22 items 214–223; its rules
 * utils/signupSteps.ts): ONE QUESTION PER SCREEN, each step an inner level over the first one, THE STEP PATH IN THE DRAFT (so
 * the sign-in comes back to the summary):
 *   the first screen  the club (its name, town, intro), "Niste prijavljeni …", Tko se upisuje? Moje dijete · Ja, my requests to
 *                     this club as rows → each one's page (signed in); the lead in Što je ovo?
 *   the steps         Koje dijete? · Ime i prezime · Datum rođenja · Spol · OIB · Adresa · Djetetu sam · Željena grupa · Moj
 *                     telefon · Drugi roditelj ili skrbnik? (each a row → its page with Uklonite ovu osobu) · the club's
 *                     questions · Obavijest · Pravila · each optional purpose · Poruka klubu; a Choice goes on by itself,
 *                     Dalje is for coming back and is off WITH THE STEP'S PROBLEM above it
 *   the summary       every answer a row → its step (its Gotovo comes back), "Slanjem potvrđujete …", **Pošaljite zahtjev za
 *                     upis** / **Prijavite se i pošaljite**: THE OLD BODY (`signupBody`)
 *   the sent page     "Zahtjev je poslan", the requests under it, Upišite još nekoga, Gotovo
 * The closed form and the failed load are the answer, Pokušajte ponovno at the bottom. testIDs `signup-*`: the old ones on what
 * does the same (the fields, the choices, `signup-send`, `signup-sent`, …), `signup-step-<step>`, `signup-next-<step>`,
 * `signup-sum-<step>` new; `api/bin/e2eTask11ui.sh` and `e2eTask06.sh` walk them.
 */
export default function SignupScreen({ slug, signedIn, onClose, onNeedAccount, onOpenMembership, onOpenWhatIs, onOpenHelp }: SignupScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useSignupService();
    const { loadPersons } = usePersons();
    const { loadMemberships } = useMemberships();
    const stored = useSignupDraftStore((s) => s.drafts[slug]);
    const draft: SignupDraft = useMemo(() => ({ ...EMPTY_SIGNUP_DRAFT, ...(stored ?? {}) }), [stored]);
    const setDraftOf = useSignupDraftStore((s) => s.setDraft);
    const set = useCallback((patch: Partial<SignupDraft>) => setDraftOf(slug, patch), [setDraftOf, slug]);
    const children = usePersonsStore((s) => s.children);
    const lang = textLang();

    const [form, setForm] = useState<SignupFormPublic | null>(null);
    const [state, setState] = useState<'loading' | 'ok' | 'closed' | 'failed'>('loading');
    const [loadError, setLoadError] = useState('');
    const [sendError, setSendError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(0);
    const [sentShown, setSentShown] = useState(false);
    const [requestID, setRequestID] = useState<number | null>(null);
    // My requests to this club (the old card: signed in only), read again after a send.
    const requests = useMySignupRequests(sent, signedIn);
    const myRequests = (requests.rows ?? []).filter((r) => r.Slug === slug);

    const load = useCallback(async () => {
        setState('loading');
        const r = await svc.publicForm(slug, lang);
        if (r.success && r.data?.club) { setForm(r.data); setState('ok'); } else if (String(r.errorCode ?? '') === FORM_CLOSED) setState('closed');
        else { setLoadError(r.error ?? t('signup.failed')); setState('failed'); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, lang]);
    useEffect(() => { void load(); }, [load]);

    // The children I may sign up: only as a GUARDIAN (a helper cannot; the API refuses it too).
    const mine = useMemo(() => childrenToPick(signedIn, children), [signedIn, children]);
    const ctx: SignupContext = useMemo(() => ({ form: form ?? { questions: [], groups: [], consents: [] }, mine }), [form, mine]);
    const picked = pickedChild(draft, mine);
    // A picked child that is no longer mine (another account signed in): back to "typed".
    useEffect(() => {
        if (signedIn && draft.who === 'child' && draft.personID > 0 && children.length > 0 && !picked) set({ personID: 0 });
    }, [signedIn, draft.who, draft.personID, children.length, picked, set]);
    const groups = form ? groupChoices(draft, ctx) : [];
    // A group that no longer fits the date of birth is dropped from the choice.
    useEffect(() => {
        if (form && draft.groupID > 0 && !groups.some((g) => g.GroupID === draft.groupID)) set({ groupID: 0 });
    }, [form, draft.groupID, groups, set]);

    const steps = signupSteps(draft, ctx);
    // The levels over the first screen: the form's steps as walked (the draft's), else a request's page.
    const stack = form ? liveStack(draft.stack, draft, ctx) : [];
    const problem = form ? firstProblem(draft, ctx) : null;
    const problemText = (p: Problem | null): string | null => (p ? t(p.key, p.params) : null);

    const setStack = (next: SignupStep[]) => { setSendError(null); set({ stack: next }); };
    /** A Choice that goes on by itself, Dalje, Gotovo: the patch, then the next step (or back to the summary it came from). */
    const goOn = (patch: Partial<SignupDraft> = {}) => {
        const d = { ...draft, ...patch };
        setSendError(null);
        set({ ...patch, stack: stackAfter(liveStack(d.stack, d, ctx), signupSteps(d, ctx)) });
    };
    const back = () => {
        if (busy) return;
        setSendError(null);
        if (stack.length === 0 && requestID !== null) { setRequestID(null); return; }
        const b = stackBack(stack);
        if (b === 'close') { onClose(); return; }
        // A contact's page left with nothing typed: the contact goes (it would only stop the form).
        const ci = contactIndex(stack[stack.length - 1]);
        if (ci !== null && contactBlank(draft.contacts[ci])) { set({ contacts: withoutContact(draft, ci), stack: b }); return; }
        set({ stack: b });
    };
    const open = (s: SignupStep) => setStack([...stack, s]);

    const send = async () => {
        if (!form || busy || problem) return;
        if (!signedIn) { onNeedAccount(); return; }
        const body = signupBody(draft, ctx, lang);
        if (!body) return;
        setBusy(true);
        setSendError(null);
        const r = await svc.send(slug, body);
        setBusy(false);
        if (!r.success) { setSendError(r.error ?? t('signup.failed')); return; }
        // Sent: the typed data leaves this device's draft.
        useSignupDraftStore.getState().clearDraft(slug);
        setSent((n) => n + 1);
        setSentShown(true);
        setRequestID(null);
        void loadPersons(); void loadMemberships();
    };

    // ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const header = (first: boolean) => (
        // Signed out there is nothing behind the form but sign-in: the first screen's Back says so.
        <ScreenHeader title={t('signup.title')} back={{ label: first && !signedIn ? t('signup.signIn') : t('common.back'), onPress: back }} />
    );
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const line = (text: string | null | undefined, testID?: string) => (text ? <Text style={styles.line} testID={testID}>{text}</Text> : null);
    const bad = { color: toneColors(colors, 'bad').text };
    const field = (k: 'name' | 'surname' | 'birthDate' | 'oib' | 'address' | 'postalCode' | 'city' | 'phone' | 'note', label: string, o: {
        max: number; keyboard?: KeyboardTypeOptions; placeholder?: string; multiline?: boolean; words?: boolean; focus?: boolean; onDone?: () => void;
        /** The step's one field: the question is its label (VoiceOver still hears it). */
        alone?: boolean;
    }) => (
        <>
            {o.alone ? null : <Text style={styles.label}>{label}</Text>}
            <TextInput
                style={[styles.input, o.multiline ? [styles.multiline, { minHeight: sizes.heights.tile }] : { minHeight: sizes.heights.bottomButton }]}
                value={draft[k]} onChangeText={(v) => { set({ [k]: v }); setSendError(null); }} maxLength={o.max} placeholder={o.placeholder}
                placeholderTextColor={colors.textSecondary} accessibilityLabel={label} multiline={o.multiline} autoCorrect={false}
                keyboardType={o.keyboard ?? 'default'} autoCapitalize={o.words ? 'words' : 'sentences'} autoFocus={o.focus}
                onSubmitEditing={o.onDone} testID={`signup-${k}`}
            />
        </>
    );
    /** Dalje (or Gotovo when the step was opened from the summary), off with the step's problem above it. */
    const nextButton = (s: SignupStep, level: number) => {
        const p = stepProblem(s, draft, ctx);
        const done = fromSummary(stack.slice(0, level + 1));
        return (
            <BottomButton label={done ? t('whatIs.done') : t('blocks.next')} disabled={!!p} reason={problemText(p)}
                onPress={() => goOn()} testID={`signup-next-${stepTestKey(s)}`} />
        );
    };
    const numberLine = (s: SignupStep) => {
        const n = draft.who ? stepNumber(s, steps) : null;
        return n ? line(t('consents.askStep', { i: n.i, n: n.n })) : null;
    };
    const stepPage = (s: SignupStep, level: number, body: React.ReactNode, bottom?: React.ReactNode) => (
        <Page header={header(false)} bottom={bottom === undefined ? nextButton(s, level) : bottom} testID={`signup-step-${stepTestKey(s)}`}>
            {numberLine(s)}
            {body}
        </Page>
    );
    /** A consent's text (the API's, word for word, with its version and the "Nacrt" mark), on its page: text to read. */
    const textCard = (paragraphs: string[], version: string, draftText: boolean, testID: string) => (paragraphs.length ? (
        <View style={styles.textCard} testID={testID}>
            {paragraphs.map((par, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <Text key={i} style={styles.body} selectable>{par}</Text>
            ))}
            <Text style={styles.version}>{draftText ? t('consents.versionDraft', { version }) : t('consents.version', { version })}</Text>
        </View>
    ) : null);
    /**
     * The notice or the rules once confirmed: "Potvrđujem" a chosen row (✓, "Odabrano"); a tap takes it back, as the old tick did.
     * Not confirmed, Potvrđujem is the page's bottom button, under the thumb after the text to read.
     */
    const confirmed = (undo: () => void, testID: string) => (
        <Row title={t('consents.answerConfirm')} chosen onPress={() => { setSendError(null); undo(); }} testID={testID} />
    );
    const choices = (children_: React.ReactNode) => <View style={[styles.group, { gap: sizes.gap }]}>{children_}</View>;
    const pair = (children_: React.ReactNode, key?: number) => <View key={key} style={[styles.row, { gap: sizes.gap }]}>{children_}</View>;
    const requestsBlock = signedIn && (requests.failed || myRequests.length > 0) ? (
        <View style={[styles.group, { gap: sizes.gap }]} testID="signup-requests">
            <Text style={styles.heading} accessibilityRole="header">{t('signup.mine.title')}</Text>
            {requests.failed ? (
                <Row title={t('signup.mine.loadFailed')} line={t('schedule.retry')} wrap onPress={() => { void requests.load(); }} testID="signup-requests-load-error" />
            ) : null}
            {myRequests.map((r) => {
                const v = signupRequestRow(r, t, signupDayText);
                return (
                    <Row key={r.RequestID} title={v.title} line={v.line} wrap value={v.value} valueLine={v.valueLine} valueTone={v.tone} valueWrap strong={v.strong}
                        onPress={() => setRequestID(r.RequestID)} testID={`signup-request-${r.RequestID}`} />
                );
            })}
        </View>
    ) : null;

    // ── the first screen: the club and Tko se upisuje?; or the closed form, the failed load, the sent page ────────────────
    const whoBody = (
        <>
            {question(`${t('signup.whoTitle')}?`)}
            {choices(<>
                <Choice label={t('signup.whoChild')} chosen={draft.who === 'child'} onPress={() => goOn(whoPatch('child' as SignupWho))} testID="signup-who-child" />
                <Choice label={t('signup.whoSelf')} chosen={draft.who === 'self'} onPress={() => goOn(whoPatch('self' as SignupWho))} testID="signup-who-self" />
            </>)}
        </>
    );
    const firstBody = (): { body: React.ReactNode; bottom: React.ReactNode; testID: string } => {
        if (state === 'loading') return { body: <ActivityIndicator style={styles.loading} testID="signup-loading" />, bottom: null, testID: 'signup-first' };
        if (state === 'closed') {
            return {
                body: <View testID="signup-closed"><PageAnswer value={t('signup.closedTitle')} />{line(t('signup.closedBody'))}</View>,
                bottom: null, testID: 'signup-first',
            };
        }
        if (state === 'failed' || !form) {
            return {
                body: <View testID="signup-failed"><PageAnswer value={loadError || t('signup.failed')} /></View>,
                bottom: <BottomButton label={t('signup.retry')} onPress={() => { void load(); }} testID="signup-retry" />, testID: 'signup-first',
            };
        }
        if (sentShown && stack.length === 0) {
            return {
                body: (
                    <>
                        <View testID="signup-sent">
                            <PageAnswer value={t('signup.sentTitle')} line={form.club.ShortName} />
                            {line(t('signup.sentBody'))}
                        </View>
                        {requestsBlock}
                        <Row title={t('signup.another')} onPress={() => { setSentShown(false); setRequestID(null); }} testID="signup-another" />
                    </>
                ),
                bottom: <BottomButton label={t('whatIs.done')} onPress={onClose} testID="signup-done" />, testID: 'signup-sent-page',
            };
        }
        return {
            body: (
                <>
                    <PageAnswer value={form.club.ShortName} line={form.club.City || null} testID="signup-club" />
                    {form.form.IntroText ? <View style={styles.noteBox}><Text style={styles.noteText} testID="signup-intro">{form.form.IntroText}</Text></View> : null}
                    {!signedIn ? <View style={styles.noteBox}><Text style={styles.noteText} testID="signup-signedout">{t('signup.signedOutHint')}</Text></View> : null}
                    {numberLine('who')}
                    {whoBody}
                    {requestsBlock}
                    <WhatIsRow name="signup.title" texts={SIGNUP_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="signup-what-is" />
                </>
            ),
            bottom: nextButton('who', -1), testID: 'signup-step-who',
        };
    };
    const first = firstBody();
    const firstLevel = (
        <View style={styles.container} testID="signup-screen">
            <Page header={header(true)} bottom={first.bottom} testID={first.testID}>
                {first.body}
                {state !== 'ok' ? requestsBlock : null}
            </Page>
        </View>
    );

    // ── the steps ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    const stepLevel = (s: SignupStep, level: number): React.ReactNode => {
        if (!form) return <Page header={header(false)}>{null}</Page>;
        const top = level === stack.length - 1;
        const doneIfReady = (): void => { if (!stepProblem(s, draft, ctx)) goOn(); };
        const ci = contactIndex(s);
        if (ci !== null) return contactLevel(ci, level, top);
        const qid = questionID(s);
        if (qid !== null) {
            const q = form.questions.find((x) => x.QuestionID === qid);
            if (!q) return stepPage(s, level, null);
            const v = draft.answers[String(q.QuestionID)] ?? '';
            const setAnswer = (x: string, go: boolean) => {
                const patch = { answers: { ...draft.answers, [String(q.QuestionID)]: x } };
                if (go) goOn(patch); else { set(patch); setSendError(null); }
            };
            return stepPage(s, level, (
                <>
                    {line(t('signup.questionsTitle'))}
                    {question(q.Label)}
                    {Number(q.Required) === 1 ? line(t('signup.requiredMark')) : null}
                    {q.Kind === 'text' ? (
                        <TextInput
                            style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={v} maxLength={500} onChangeText={(x) => setAnswer(x, false)}
                            accessibilityLabel={q.Label} autoFocus={top} onSubmitEditing={doneIfReady} testID={`signup-q-${String(q.QuestionID)}`}
                        />
                    ) : null}
                    {q.Kind === 'choice' ? choices(q.Options.map((o) => {
                        const x = choiceAnswer(v, o);
                        return <Choice key={o} label={o} chosen={v === o} onPress={() => setAnswer(x, x !== '')} testID={`signup-q-${String(q.QuestionID)}-${o}`} />;
                    })) : null}
                    {q.Kind === 'yesno' ? pair(<>
                        <Choice half label={t('signup.yes')} chosen={v === 'yes'} onPress={() => setAnswer('yes', true)} testID={`signup-q-${String(q.QuestionID)}-yes`} />
                        <Choice half label={t('signup.no')} chosen={v === 'no'} onPress={() => setAnswer('no', true)} testID={`signup-q-${String(q.QuestionID)}-no`} />
                    </>) : null}
                </>
            ));
        }
        const p = purposeOf(s);
        if (p !== null) {
            const c = consentOf(form, p);
            const v = draft.purposes[p];
            const answer = (given: boolean) => goOn({ purposes: { ...draft.purposes, [p]: given } });
            // The answer is the page's bottom pair, under the thumb, after the text to read (as the invitation's Odbijte ·
            // Prihvatite); a tap answers and goes on. What was answered is said in words on the page.
            return stepPage(s, level, (
                <>
                    {line(t('signup.optionalTitle'))}
                    {question(c?.Title ?? p)}
                    {line(t(optionalHintKey(draft)))}
                    {typeof v === 'boolean' ? (
                        <Text style={styles.note} testID={`signup-purpose-${p}-answer`}>{t('signup.mine.answered', { answer: t(v ? 'consents.answerYes' : 'consents.answerNo') })}</Text>
                    ) : null}
                    {c ? textCard(c.Body, c.Version, form.Draft === 1, `signup-text-${p}`) : null}
                </>
            ), (
                <BottomButton label={t('consents.answerYes')} onPress={() => answer(true)} testID={`signup-purpose-${p}-yes`}
                    beside={{ label: t('consents.answerNo'), look: 'secondary', onPress: () => answer(false), testID: `signup-purpose-${p}-no` }} />
            ));
        }
        switch (s) {
            case 'who':
                // Opened again from the summary.
                return stepPage(s, level, whoBody);
            case 'child':
                return stepPage(s, level, (
                    <>
                        {question(`${t('signup.pickChild')}?`)}
                        <View style={[styles.group, { gap: sizes.gap }]} testID="signup-children">
                            {mine.map((c) => (
                                <Choice key={c.PersonID} label={fullName(c)} line={formatBirthDate(c.BirthDate) || null} chosen={draft.personID === c.PersonID}
                                    onPress={() => goOn({ personID: c.PersonID })} testID={`signup-child-${String(c.PersonID)}`} />
                            ))}
                            <Choice label={t('signup.otherChild')} chosen={draft.personID === 0} onPress={() => goOn({ personID: 0 })} testID="signup-child-other" />
                        </View>
                        {picked ? (
                            <View style={styles.noteBox} testID="signup-picked">
                                <Text style={styles.noteText}>{t('signup.pickedNote', { name: fullName(picked), date: formatBirthDate(picked.BirthDate) })}</Text>
                            </View>
                        ) : null}
                    </>
                ));
            case 'name':
                return stepPage(s, level, (
                    <>
                        {question(t('signup.nameTitle'))}
                        {field('name', t('signup.name'), { max: 50, words: true, focus: top })}
                        {field('surname', t('signup.surname'), { max: 50, words: true, onDone: doneIfReady })}
                    </>
                ));
            case 'birth':
                return stepPage(s, level, (
                    <>
                        {question(t('signup.birthDate'))}
                        {field('birthDate', t('signup.birthDate'), { max: 12, placeholder: t('signup.birthDatePlaceholder'), focus: top, onDone: doneIfReady, alone: true })}
                        {draft.who === 'self' ? line(t('signup.selfHint')) : null}
                    </>
                ));
            case 'sex':
                return stepPage(s, level, (
                    <>
                        {question(t('signup.sex'))}
                        {choices(SEXES.map(([v, key, id]) => (
                            <Choice key={id} label={t(key)} chosen={draft.sex === v} onPress={() => goOn({ sex: v })} testID={`signup-sex-${id}`} />
                        )))}
                    </>
                ));
            case 'oib':
                return stepPage(s, level, (
                    <>
                        {question(t('signup.oib'))}
                        {field('oib', t('signup.oib'), { max: 14, keyboard: 'number-pad', focus: top, onDone: doneIfReady, alone: true })}
                        {line(t('signup.oibHint'))}
                    </>
                ));
            case 'address':
                return stepPage(s, level, (
                    <>
                        {question(t('signup.address'))}
                        {field('address', t('signup.street'), { max: 200, focus: top })}
                        {field('postalCode', t('signup.postalCode'), { max: 10, keyboard: 'number-pad' })}
                        {field('city', t('signup.city'), { max: 80, words: true, onDone: doneIfReady })}
                    </>
                ));
            case 'relation':
                return stepPage(s, level, (
                    <>
                        {question(t('signup.iAm'))}
                        {choices(GUARDIAN_RELATIONS.map((r) => (
                            <Choice key={r} label={t(RELATION_KEY[r] ?? 'app:relation.other')} chosen={draft.relation === r} onPress={() => goOn({ relation: r })} testID={`signup-rel-${r}`} />
                        )))}
                        {line(t('signup.iAmHint'))}
                    </>
                ));
            case 'group':
                return stepPage(s, level, (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="signup-groups">
                        {question(t('signup.groupTitle'))}
                        {form.groups.length === 0 ? line(t('signup.noGroups')) : (
                            <>
                                {groups.map((g) => (
                                    <Choice key={g.GroupID} label={groupLabel(g)} chosen={draft.groupID === g.GroupID} onPress={() => goOn({ groupID: g.GroupID })} testID={`signup-group-${String(g.GroupID)}`} />
                                ))}
                                <Choice label={t('signup.groupAny')} chosen={draft.groupID === 0} onPress={() => goOn({ groupID: 0 })} testID="signup-group-0" />
                                {line(t(groupsHintKey(draft, ctx)), 'signup-groups-hint')}
                            </>
                        )}
                    </View>
                ));
            case 'phone':
                return stepPage(s, level, (
                    <>
                        {line(t('signup.contactsTitle'))}
                        {question(t('signup.myPhone'))}
                        {field('phone', t('signup.myPhone'), { max: 20, keyboard: 'phone-pad', placeholder: '+385 91 234 5678', focus: top, onDone: doneIfReady, alone: true })}
                        {line(t('signup.myPhoneHint'))}
                    </>
                ));
            case 'contacts':
                return stepPage(s, level, (
                    <>
                        {line(t('signup.contactsTitle'))}
                        {question(t('signup.contactsQuestion'))}
                        <View style={[styles.group, { gap: sizes.gap }]} testID="signup-contacts">
                            {draft.contacts.map((c, i) => {
                                const cp = contactProblem(c);
                                return (
                                    // eslint-disable-next-line react/no-array-index-key
                                    <Row key={i} title={c.name.trim() || t('signup.contactQuestion', { n: i + 2 })}
                                        line={[c.relation ? t(RELATION_KEY[c.relation] ?? 'app:relation.other') : null, c.email.trim(), c.phone.trim()].filter(Boolean).join(' · ') || null}
                                        wrap value={cp ? t('signup.check') : null} valueTone={cp ? 'bad' : null}
                                        onPress={() => open(contactStep(i))} testID={`signup-contact-${String(i)}`} />
                                );
                            })}
                            {mayAddContact(draft) ? (
                                <Row icon="➕" title={t('signup.contactAdd')} onPress={() => { setSendError(null); set({ contacts: withContact(draft), stack: [...stack, contactStep(draft.contacts.length)] }); }}
                                    testID="signup-contact-add" />
                            ) : null}
                        </View>
                    </>
                ));
            case 'notice': {
                const c = consentOf(form, 'notice');
                return stepPage(s, level, (
                    <>
                        {line(t('signup.requiredTitle'))}
                        {question(t('signup.noticeTick', { title: c?.Title ?? t('consents.purpose.notice') }))}
                        {form.Draft === 1 ? <View style={styles.noteBox}><Text style={styles.noteText} testID="signup-draft">{t('consents.draftNote')}</Text></View> : null}
                        {draft.notice ? confirmed(() => set({ notice: false }), 'signup-notice-given') : null}
                        {c ? textCard(c.Body, c.Version, form.Draft === 1, 'signup-text-notice') : null}
                    </>
                ), draft.notice ? undefined : <BottomButton label={t('consents.answerConfirm')} onPress={() => goOn({ notice: true })} testID="signup-notice" />);
            }
            case 'rules': {
                const c = consentOf(form, 'rules');
                return stepPage(s, level, (
                    <>
                        {line(t('signup.requiredTitle'))}
                        {question(c?.Title ?? t('consents.purpose.rules'))}
                        {draft.rules ? confirmed(() => set({ rules: false }), 'signup-rules-given') : null}
                        {form.form.HasRulesFile === 1 ? (
                            <Row title={t('signup.rulesFile', { name: form.form.RulesFileName || 'PDF' })} external
                                onPress={() => { void Linking.openURL(`${config.api.baseUrl}${clubPublicRulesPath(slug)}`); }} testID="signup-rules-file" />
                        ) : null}
                        {form.form.RulesText ? textCard(form.form.RulesText.split(/\n+/), form.form.RulesVersion, false, 'signup-text-rules') : null}
                    </>
                ), draft.rules ? undefined : <BottomButton label={t('consents.answerConfirm')} onPress={() => goOn({ rules: true })} testID="signup-rules" />);
            }
            case 'note':
                return stepPage(s, level, (
                    <>
                        {question(t('signup.note'))}
                        {field('note', t('signup.note'), { max: 500, multiline: true, focus: top, alone: true })}
                    </>
                ));
            case 'summary':
                return summaryLevel();
            default:
                return stepPage(s, level, null);
        }
    };

    // ── one other parent or guardian, over the contacts step ──────────────────────────────────────────────────────────────
    const contactLevel = (i: number, level: number, top: boolean): React.ReactNode => {
        const c = draft.contacts[i];
        if (!c) return <Page header={header(false)}>{null}</Page>;
        const patch = (x: Partial<SignupDraftContact>) => { setSendError(null); set({ contacts: contactPatched(draft, i, x) }); };
        const p = contactProblem(c);
        const input = (k: 'name' | 'email' | 'phone', label: string, o: { max: number; keyboard?: KeyboardTypeOptions; words?: boolean; focus?: boolean }) => (
            <>
                <Text style={styles.label}>{label}</Text>
                <TextInput
                    style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={c[k]} maxLength={o.max} onChangeText={(v) => patch({ [k]: v })}
                    accessibilityLabel={label} keyboardType={o.keyboard ?? 'default'} autoCapitalize={o.words ? 'words' : 'none'} autoCorrect={false}
                    autoFocus={o.focus} testID={`signup-contact-${k}-${String(i)}`}
                />
            </>
        );
        return (
            <Page header={header(false)} testID={`signup-step-contact-${String(i)}`}
                bottom={<BottomButton label={t('whatIs.done')} disabled={!!p} reason={problemText(p)} onPress={() => setStack(stack.slice(0, level))} testID={`signup-contact-done-${String(i)}`} />}>
                {question(t('signup.contactQuestion', { n: i + 2 }))}
                {input('name', t('signup.nameTitle'), { max: 100, words: true, focus: top && !c.name })}
                <Text style={styles.label}>{t('signup.contactRelation')}</Text>
                {/* Six answers, two to a row (nothing chosen until tapped: "tata" was preselected). */}
                {[0, 2, 4].map((k) => pair(SIGNUP_CONTACT_RELATIONS.slice(k, k + 2).map((r) => (
                    <Choice key={r} half label={t(RELATION_KEY[r] ?? 'app:relation.other')} chosen={c.relation === r} onPress={() => patch({ relation: r })}
                        testID={`signup-contact-rel-${String(i)}-${r}`} />
                )), k))}
                {input('email', t('signup.contactEmail'), { max: 100, keyboard: 'email-address' })}
                {input('phone', t('signup.contactPhone'), { max: 20, keyboard: 'phone-pad' })}
                <Row title={t('signup.contactRemove')} danger onPress={() => { setSendError(null); set({ contacts: withoutContact(draft, i), stack: stack.slice(0, level) }); }}
                    testID={`signup-contact-remove-${String(i)}`} />
            </Page>
        );
    };

    // ── the summary ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const summaryLevel = (): React.ReactNode => {
        if (!form) return null;
        const rows = summaryRows(draft, ctx, t);
        const groupNow = form.groups.find((g) => g.GroupID === draft.groupID);
        const name = picked ? fullName(picked) : `${draft.name.trim()} ${draft.surname.trim()}`.trim();
        const rowOf = (r: SummaryRow) => (
            <Row key={r.step} title={r.title} line={r.problem ?? r.line} wrap value={r.problem ? t('signup.check') : null} valueTone={r.problem ? 'bad' : null}
                onPress={() => open(r.step)} testID={`signup-sum-${stepTestKey(r.step)}`} />
        );
        const section = (key: SummaryRow['section'], title: string | null) => {
            const list = rows.filter((r) => r.section === key);
            if (!list.length) return null;
            return (
                <View style={[styles.group, { gap: sizes.gap }]}>
                    {title ? <Text style={styles.heading} accessibilityRole="header">{title}</Text> : null}
                    {list.map(rowOf)}
                </View>
            );
        };
        return (
            <Page header={header(false)} testID="signup-summary"
                bottom={(
                    <BottomButton label={t(signedIn ? 'signup.send' : 'signup.sendSignedOut')} busy={busy} disabled={!!problem}
                        reason={problem ? problemText(problem.problem) : null} onPress={() => { void send(); }} testID="signup-send" />
                )}>
                <PageAnswer value={name || t(draft.who === 'self' ? 'signup.whoSelf' : 'signup.whoChild')} line={[form.club.ShortName, groupNow ? groupNow.Name : null].filter(Boolean).join(' · ')} />
                {section('who', null)}
                {section('questions', t('signup.questionsTitle'))}
                {section('consents', t('signup.consentsTitle'))}
                {section('note', null)}
                {line(t(signNoteKey(draft)), 'signup-sign-note')}
                {!signedIn ? line(t('signup.signedOutHint'), 'signup-signedout-summary') : null}
                {sendError ? <Text style={[styles.note, bad]} accessibilityLiveRegion="polite" testID="signup-error">{sendError}</Text> : null}
            </Page>
        );
    };

    // ── a request's page (the first screen's and the sent page's rows) ────────────────────────────────────────────────────
    const requestLevel = (id: number): React.ReactNode => {
        const r = myRequests.find((x) => x.RequestID === id);
        if (!r) return <Page header={header(false)}>{null}</Page>;
        return <SignupRequestPage request={r} onBack={back} onChanged={requests.load} onOpenMembership={onOpenMembership} />;
    };

    type Level = { kind: 'step'; step: SignupStep } | { kind: 'request'; requestID: number };
    const levels: Level[] = stack.length
        ? stack.map((s) => ({ kind: 'step', step: s }))
        : requestID !== null ? [{ kind: 'request', requestID }] : [];
    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => {
        const l = levels[i];
        return (
            <SwipeBackWrapper parent={<View style={styles.container}>{l.kind === 'step' ? stepLevel(l.step, i) : requestLevel(l.requestID)}</View>} onBack={back}>
                {i < levels.length - 1 ? nest(i + 1) : null}
            </SwipeBackWrapper>
        );
    };
    return (
        <SwipeBackWrapper parent={firstLevel} onBack={back}>
            {levels.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}
