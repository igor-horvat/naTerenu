import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers/ApiClientProvider';
import { memberRulesFilePath, useConsentsService, type MemberConsents, type MyConsents } from '@library/services/consentsService';
import { clubPublicRulesPath } from '@library/services/signupService';
import type { AnyPurpose } from '@library/legal/consentPurposes';

import type { HelpArticleID } from '../../assets/helpContent';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useOnTopAgain } from '../../hooks/useOnTopAgain';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useConsentsStore } from '../../stores/useConsentsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { levelBack } from '../../utils/announcementView';
import { textLang } from '../../utils/consents';
import {
    afterAnswer, answerChoices, answerWord, askStepLine, askText, asksShown, consentMemberRow, historyLine, isRequired, listWhatIs, memberWhatIs, missingItems,
    purposeRowKind, purposeTitle, readOnlyKey, readOnlyNote, readText, saveReason, stateLine, stateTone, textsList, versionLine, type ReadText,
} from '../../utils/consentsView';
import { dateLocale } from '../../utils/dateLocale';
import { fullName } from '../../utils/members';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

const config = configEnv();

interface ConsentsScreenProps {
    /** One member's consents (/privole/<id>); none = the list of everybody I sign for. */
    memberID?: number;
    onClose: () => void;
    /** A row of the list: that member's consents. */
    onOpenMember: (memberID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** A member's inner levels: the next question, the last step (Spremite odgovore), a purpose's text, Tekstovi privola, Povijest. */
type ConsentStep = { kind: 'ask'; index: number } | { kind: 'save' } | { kind: 'text'; purpose: AnyPurpose } | { kind: 'texts' } | { kind: 'history' };

/**
 * ☰ › PRIVOLE (/privole, /privole/<member>; PLAN §3.3 step 3, §3.2 step 6; task 11; rebuilt for one hand in task 58:
 * docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole", §4, §6 22, Appendix A.21 items 208–213).
 *
 * THE LIST: me, and each child I am a GUARDIAN of, per club -- a row each with how many answers are still missing (the first run
 * after a claim asks for those; Početna's Treba vas says the same). A child I only help with is not here: consents are not on a
 * helper's list (the API sends none, and refuses the page).
 *
 * ONE MEMBER: the read-only note when the API's `CanSign` is 0 (a 16-17-year-old's own account: "Do 18. godine …"; the guardian
 * of an adult: "Član je punoljetan …"). **Čeka vaš odgovor** (`CanSign` and something missing): ONE PURPOSE PER SCREEN -- its
 * text to read and **Pristajem · Ne pristajem** (the notice and the rules: **Potvrđujem**), the first on this page, each next on
 * its own level, then **Spremite odgovore** with the answers listed: it sends EXACTLY TODAY'S CALL (one item per missing purpose,
 * each a new row on the server), only an optional purpose's "ne" is now chosen, not assumed (§6 22; it was one card of switches
 * where one left off was saved as "ne"). **Sve privole**: an optional purpose a SWITCH ROW when I may sign (sent at once, a new row
 * each time: a revocation never edits the consent it revokes), every other one a row to its text; its state in words ("da, od
 * 12. 11. 2026. · Ana Horvat"). **Više**: Tekstovi privola (each text its page: the API's, with its version, "nacrt" while the
 * texts are drafts), Povijest (n), Pravila kluba ↗ (on a phone with the club's form closed it says why it cannot open). Its rules:
 * utils/consentsView.ts.
 */
export default function ConsentsScreen({ memberID, onClose, onOpenMember, onOpenWhatIs, onOpenHelp }: ConsentsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useConsentsService();
    const api = useApiClient();
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const lang = textLang();

    const [list, setList] = useState<MyConsents | null>(null);
    const [one, setOne] = useState<MemberConsents | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState('');
    /** The answers to what is missing: purpose -> yes / no (the notice and the rules: confirmed). Sent at the last step. */
    const [pending, setPending] = useState<Record<string, boolean>>({});
    const [steps, setSteps] = useState<ConsentStep[]>([]);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [rulesNote, setRulesNote] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        if (memberID) {
            const r = await svc.mineGet(memberID, lang);
            if (r.success && r.data) { setOne(r.data); setError(null); } else setError(r.error ?? t('consents.failed'));
        } else {
            const r = await svc.mine();
            if (r.success && r.data) { setList(r.data); setError(null); useConsentsStore.getState().setFrom(r.data); } else setError(r.error ?? t('consents.failed'));
        }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID, lang]);
    useEffect(() => { void load(); }, [load]);
    // The list, on top again after a member's consents (task 40, weAndMe's 41): it stayed mounted under
    // them, so it is where it was left; what is missing is read in quietly (the rows stay on a failure).
    useOnTopAgain(() => {
        if (memberID) return;
        void svc.mine().then((r) => { if (r.success && r.data) { setList(r.data); useConsentsStore.getState().setFrom(r.data); } });
    });

    /** After a write: the member's view is the answer; the list's "missing" is read again for Home. */
    const after = (data: MemberConsents) => {
        setOne(data);
        void svc.mine().then((r) => { if (r.success && r.data) useConsentsStore.getState().setFrom(r.data); });
    };
    // One switch: sent at once, a new row on the server (as before).
    const flip = async (purpose: AnyPurpose, given: boolean) => {
        if (!memberID || busy) return;
        setBusy(purpose); setError(null);
        const r = await svc.set(memberID, [{ Purpose: purpose, Given: given ? 1 : 0 }], lang, 'naterenu');
        setBusy('');
        if (r.success && r.data) after(r.data); else setError(r.error ?? t('consents.failed'));
    };
    // Spremite odgovore: today's call, item for item (utils/consentsView.ts missingItems), once every purpose is answered.
    const saveMissing = async () => {
        if (!memberID || !one || busy) return;
        const reason = saveReason(one.missing, pending);
        if (reason) { setSaveError(t(reason)); return; }
        setBusy('missing'); setSaveError(null);
        const r = await svc.set(memberID, missingItems(one.missing, pending), lang, 'naterenu');
        setBusy('');
        if (r.success && r.data) { setPending({}); setSteps([]); after(r.data); } else setSaveError(r.error ?? t('consents.failed'));
    };
    const openRules = async () => {
        if (!one || !memberID) return;
        setRulesNote(null);
        // While the club's form is open the PDF is public; else it needs my token (a browser can fetch it; a phone cannot hand a token to its viewer).
        if (Number(one.rules.FormOpen) === 1 && one.rules.Slug) { void Linking.openURL(`${config.api.baseUrl}${clubPublicRulesPath(one.rules.Slug)}`); return; }
        if (Platform.OS === 'web') {
            try {
                const res = await fetch(`${config.api.baseUrl}${memberRulesFilePath(memberID)}`, { headers: api.authHeaders() });
                if (res.ok) { window.open(URL.createObjectURL(await res.blob()), '_blank', 'noopener'); return; }
            } catch { /* the sentence below */ }
        }
        setRulesNote(t('consents.rulesFileAtClub'));
    };
    const when = (v: unknown): string => (typeof v === 'string' && v ? new Date(v).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : '');
    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorRow = error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="consents-error" /> : null;

    // ---- the list ---------------------------------------------------------------------------------------------------
    if (!memberID) {
        const members = list?.members ?? [];
        return (
            <View style={styles.container} testID="consents-screen">
                <Page header={header(t('consents.title'), onClose)}>
                    {loading && !list ? <ActivityIndicator style={styles.loading} /> : null}
                    {errorRow}
                    {list && members.length === 0 ? <Text style={styles.line} testID="consents-empty">{t('consents.empty')}</Text> : null}
                    {members.map((m) => {
                        const r = consentMemberRow(m, t);
                        return (
                            <Row key={m.MemberID} title={r.title} line={r.line} value={r.value} valueTone={r.valueTone} valueWrap
                                onPress={() => onOpenMember(m.MemberID)} testID={`consents-member-${String(m.MemberID)}`} />
                        );
                    })}
                    <WhatIsRow name="consents.title" texts={listWhatIs(list?.Draft === 1)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="consents-what-is" />
                </Page>
            </View>
        );
    }

    // ---- one member ---------------------------------------------------------------------------------------------------
    const m = one?.member ?? null;
    const canSign = !!m && Number(m.CanSign) === 1;
    const missing = one?.missing ?? [];
    const asks = asksShown(m, missing);
    const note = m ? readOnlyNote(m, t) : null;
    const push = (s: ConsentStep) => setSteps((x) => [...x, s]);
    const back = () => {
        if (busy === 'missing') return;
        setSaveError(null);
        const b = levelBack(steps);
        if (b === 'close') onClose(); else setSteps(b);
    };
    const answer = (index: number, p: AnyPurpose, given: boolean) => {
        setPending((x) => ({ ...x, [p]: given }));
        setError(null); setSaveError(null);
        const next = afterAnswer(missing, index);
        push(next === 'save' ? { kind: 'save' } : { kind: 'ask', index: next });
    };

    /** A text to read: its paragraphs and its version (the API's, word for word). */
    const textBlock = (x: ReadText, testID: string) => (
        <View style={styles.textCard} testID={testID}>
            {x.body.map((par, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <Text key={i} style={styles.body} selectable>{par}</Text>
            ))}
            <Text style={styles.version}>{versionLine(x, t)}</Text>
        </View>
    );
    /** One question: a purpose, its text, its answers (the first on the page, the next ones on their levels). */
    const question = (index: number) => {
        const p = missing[index];
        if (!one || !p) return null;
        const text = askText(p, one);
        const choices = answerChoices(p, t);
        return (
            <View style={[styles.flow, { gap: sizes.gap }]} testID={`consents-pending-${p}`}>
                <Text style={styles.line}>{askStepLine(index, missing.length, t)}</Text>
                <Text style={styles.question} accessibilityRole="header">{purposeTitle(p, one, t)}</Text>
                {isRequired(p) ? <Text style={styles.line}>{t('consents.required')}</Text> : null}
                {text ? textBlock(text, `consents-text-${p}`) : null}
                <View style={[styles.choices, { gap: sizes.gap }]}>
                    {choices.map((c) => (
                        <Choice key={c.id} label={c.label} half={choices.length === 2} chosen={pending[p] === c.given}
                            onPress={() => answer(index, p, c.given)} testID={`consents-pending-${p}-${c.id}`} />
                    ))}
                </View>
            </View>
        );
    };

    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(t('consents.title'), onClose)}>
                {loading && !one ? <ActivityIndicator style={styles.loading} /> : null}
                {errorRow}
                {one && m ? (
                    <>
                        <PageAnswer value={fullName(m)} line={m.ClubName} testID="consents-member-name" />
                        {note ? (
                            <View style={styles.note} testID="consents-cannot-sign"><Text style={styles.noteText}>{note}</Text></View>
                        ) : null}

                        {asks ? (
                            <View style={[styles.flow, { gap: sizes.gap }]} testID="consents-missing">
                                <Text style={styles.heading} accessibilityRole="header">{t('consents.missingTitle')}</Text>
                                {question(0)}
                            </View>
                        ) : null}

                        <Text style={styles.heading} accessibilityRole="header">{t('consents.listTitle')}</Text>
                        <View style={[styles.flow, { gap: sizes.gap }]} testID="consents-states">
                            {one.states.map((s) => {
                                const title = purposeTitle(s.Purpose, one, t);
                                const words = stateLine(s, t, when);
                                const tone = stateTone(s);
                                const stateText = (
                                    <Text style={[styles.stateText, tone ? { color: toneColors(colors, tone).text } : null]} testID={`consents-state-${s.Purpose}`}>{words}</Text>
                                );
                                return (
                                    <View key={s.Purpose} testID={`consents-row-${s.Purpose}`}>
                                        {purposeRowKind(s, canSign) === 'switch' ? (
                                            <Row title={title} accessibilityLabel={`${title}, ${words}`} disabled={isOffline || (!!busy && busy !== s.Purpose)}
                                                toggle={{ on: s.State === 'given', busy: busy === s.Purpose, onChange: (v) => { void flip(s.Purpose, v); } }}
                                                testID={`consents-switch-${s.Purpose}`}>
                                                {stateText}
                                            </Row>
                                        ) : (
                                            <Row title={title} accessibilityLabel={`${title}, ${words}`} onPress={() => push({ kind: 'text', purpose: s.Purpose })}
                                                testID={`consents-open-${s.Purpose}`}>
                                                {stateText}
                                            </Row>
                                        )}
                                    </View>
                                );
                            })}
                        </View>

                        <MoreGroup>
                            <Row title={t('consents.textsTitle')} value={String(textsList(one, t).length)} onPress={() => push({ kind: 'texts' })} testID="consents-texts" />
                            <Row title={t('consents.historyTitle')} value={String(one.history.length)} onPress={() => push({ kind: 'history' })} testID="consents-history-toggle" />
                            {Number(one.rules.HasRulesFile) === 1 ? (
                                <Row title={t('consents.purpose.rules')} line={rulesNote ?? (one.rules.RulesFileName || 'PDF')} wrap external
                                    onPress={() => { void openRules(); }} testID="consents-rules-file" />
                            ) : null}
                        </MoreGroup>
                        <WhatIsRow name="consents.title" texts={memberWhatIs({ asks, whyKey: readOnlyKey(m), draft: one.Draft === 1 })}
                            onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="consents-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ---- its levels ---------------------------------------------------------------------------------------------------
    const renderStep = (s: ConsentStep): React.ReactNode => {
        if (!one || !m) return null;
        switch (s.kind) {
            case 'ask':
                return <Page header={header(t('consents.missingTitle'), back)} testID="consents-ask-page">{question(s.index)}</Page>;
            case 'save': {
                const reason = saveReason(missing, pending);
                return (
                    <Page
                        header={header(t('consents.missingTitle'), back)}
                        bottom={(
                            <BottomButton label={t('consents.saveMissing')} busy={busy === 'missing'} disabled={isOffline || !!reason}
                                reason={isOffline ? t('profile.offlineHint') : reason ? t(reason) : null} onPress={() => { void saveMissing(); }} testID="consents-save-missing" />
                        )}
                        testID="consents-save-page"
                    >
                        <PageAnswer value={t('consents.yourAnswers')} line={fullName(m)} />
                        <Facts items={missing.map((p) => [purposeTitle(p, one, t), answerWord(p, pending, t) ?? '—'] as const)} testID="consents-answers" />
                        <Text style={styles.line}>{t('consents.missingHint')}</Text>
                        {saveError ? (
                            <Text style={[styles.line, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="consents-save-error">{saveError}</Text>
                        ) : null}
                    </Page>
                );
            }
            case 'text': {
                const st = one.states.find((x) => x.Purpose === s.purpose);
                const text = readText(s.purpose, one);
                const tone = st ? stateTone(st) : null;
                return (
                    <Page header={header(purposeTitle(s.purpose, one, t), back)} testID={`consents-purpose-${s.purpose}`}>
                        <PageAnswer value={purposeTitle(s.purpose, one, t)} line={fullName(m)} />
                        {st ? <Text style={[styles.stateText, tone ? { color: toneColors(colors, tone).text } : null]}>{stateLine(st, t, when)}</Text> : null}
                        {text ? textBlock(text, `consents-text-${s.purpose}-read-body`) : null}
                    </Page>
                );
            }
            case 'texts':
                return (
                    <Page header={header(t('consents.textsTitle'), back)} testID="consents-texts-page">
                        {textsList(one, t).map((x) => (
                            <Row key={x.purpose} title={x.title} line={x.line} onPress={() => push({ kind: 'text', purpose: x.purpose })} testID={`consents-text-${x.purpose}-read`} />
                        ))}
                    </Page>
                );
            case 'history':
                return (
                    <Page header={header(t('consents.historyTitle'), back)} testID="consents-history">
                        <View style={styles.card}>
                            {one.history.map((h, i) => {
                                const l = historyLine(h, t, when);
                                return (
                                    <View key={h.ConsentID} style={[styles.item, i > 0 && styles.divider]} accessible accessibilityLabel={`${l.title}, ${l.line}`}
                                        testID={`consents-history-${h.Purpose}`}>
                                        <Text style={styles.itemTitle}>{l.title}</Text>
                                        <Text style={styles.itemLine}>{l.line}</Text>
                                    </View>
                                );
                            })}
                        </View>
                    </Page>
                );
        }
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderStep(steps[i])}</View>} onBack={back}>
            {i + 1 < steps.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="consents-member-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {steps.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
