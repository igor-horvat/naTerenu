import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { bornLabel } from '@library/services/membersService';
import { useSignupService, type ClubSignupRequest, type ClubSignupRequests, type SignupAction } from '@library/services/signupService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { MoreGroup } from '../../components/MoreGroup';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { levelBack } from '../../utils/announcementView';
import { formatBirthDate } from '../../utils/birthDate';
import { dateLocale } from '../../utils/dateLocale';
import { fullName } from '../../utils/members';
import {
    SIGNUPS_WHAT_IS, signupActions, signupAnswers, signupApproveReason, signupConsents, signupContacts, signupFacts, signupGroupChoice, signupGroupValue,
    signupListRow, signupQuestion, signupStatusWords, signupTextError, signupsEmpty, signupsScopeOptions, type SignupsFmt, type SignupsScope,
} from '../../utils/signupsView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

interface KlubSignupsScreenProps {
    /** One request (/klub/upisi/<id>); none = the active club's list. */
    requestID?: number;
    onClose: () => void;
    /** One request of the list, with its decision. */
    onOpenRequest: (requestID: number) => void;
    /** An accepted request's member record. */
    onOpenMember: (memberID: number) => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`, `onOpenHelp`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/**
 * "KLUB" MODE › UPISI (/klub/upisi, /klub/upisi/<id>; PLAN §2.2 the secretary's "sign-up requests
 * to approve", §3.3 step 4; task 11), for the president and the secretary of the active club.
 *
 * THE LIST: the requests that came through the club's form -- who, the group wanted, who sent
 * it, the status. ONE REQUEST: what the form carried (the OIB is opened for these two roles),
 * the answers, what was signed -- and the decision: ODOBRI into a group (a member record with
 * the next number and today as the joining date, claimed, the sender as guardian), POSTAVI
 * PITANJE (the request stays open), ODBIJ with a reason. The form itself and the consents
 * overview are the console's. Every row and every decision is the API's to allow: a role that
 * may not gets its sentence.
 *
 * **Task 63 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.31 items 292–295; its rules
 * utils/signupsView.ts). The list (`klub-signups-screen`): the club bar, **Čekaju odluku (3) · Svi** a Segment
 * (`klub-signups-scope-open|all`), a row per request (`klub-signup-<id>`), the footnote in Što je ovo? (`klub-signups-what-is`), a
 * failed read a retry row (`klub-signups-error`). A request (`klub-signup-screen`): the name as the answer (`klub-signup-name`), the
 * status in its tone (`klub-signup-status`), Facts (`klub-signup-facts`, the contacts, the answers, `klub-signup-consents`, the
 * question with `klub-signup-answer`); for an open one (`klub-signup-decide`) **Grupa** a row (`klub-signup-group`) → U koju grupu?
 * (`klub-signup-group-<id>`, "⚠ drugo godište" in words), **Odobrite upis** at the bottom (`klub-signup-approve`), off with its reason,
 * ASKING ON THE PAGE with the old alert's words (`klub-signup-approve-ask`, `-ok`, `-no`), **Više**: Postavite pitanje
 * (`klub-signup-question`) and **Odbijte zahtjev** (`klub-signup-refuse`; it was a 17 pt red text) → the text typed
 * (`klub-signup-text`) with **Odustani · Pošaljite pitanje / Odbijte** (`klub-signup-text-cancel`, `klub-signup-text-send`; a short
 * text says the old error, `klub-signup-error`); an approved one's **Otvorite člana** at the bottom (`klub-signup-member`). The note
 * after a decision (`klub-signup-note`). The reads as before: on opening, on the scope, on the socket's bump, after a decision.
 */
export default function KlubSignupsScreen(props: KlubSignupsScreenProps) {
    return props.requestID ? <SignupRequestScreen {...props} requestID={props.requestID} /> : <SignupsListScreen {...props} />;
}

const fmtOf = (): SignupsFmt => ({
    birth: (v) => formatBirthDate(v),
    day: (v) => (v ? new Date(v).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''),
    born: (from, to) => bornLabel(from, to),
});

// ── The list ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

function SignupsListScreen({ onClose, onOpenRequest, onOpenWhatIs, onOpenHelp }: KlubSignupsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const svc = useSignupService();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? 0);
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [scope, setScope] = useState<SignupsScope>('open');
    const [list, setList] = useState<ClubSignupRequests | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (clubID) {
            const r = await svc.requestsList(clubID, scope);
            if (r.success && r.data) { setList(r.data); setError(null); } else { setList(null); setError(r.error ?? t('klubSignups.failed')); }
        }
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, scope]);
    useEffect(() => { void load(); }, [load, bump]);

    const f = fmtOf();
    const rows = list?.requests ?? [];
    return (
        <View style={styles.container} testID="klub-signups-screen">
            <Page header={<><ScreenHeader title={t('klubSignups.title')} back={{ label: t('common.back'), onPress: onClose }} /><KlubBar /></>}>
                <Segment<SignupsScope> options={signupsScopeOptions(list?.summary ? Number(list.summary.Open) : null, t)} value={scope} onChange={setScope}
                    label={t('klubSignups.title')} testID="klub-signups-scope" />
                {loading && !list ? <ActivityIndicator style={styles.loading} /> : null}
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="klub-signups-error" /> : null}
                {list && rows.length === 0 ? <Text style={styles.empty} testID="klub-signups-empty">{t(signupsEmpty(scope))}</Text> : null}
                {rows.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]}>
                        {rows.map((r) => {
                            const v = signupListRow(r, t, f);
                            return (
                                <Row key={r.RequestID} title={v.title} line={v.line} wrap value={v.value} valueLine={v.valueLine} valueTone={v.tone} valueWrap
                                    onPress={() => onOpenRequest(r.RequestID)} testID={`klub-signup-${String(r.RequestID)}`} />
                            );
                        })}
                    </View>
                ) : null}
                <WhatIsRow name="klubSignups.title" texts={SIGNUPS_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-signups-what-is" />
            </Page>
        </View>
    );
}

// ── One request ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The request page's inner levels: U koju grupu?, the question typed, the refusal typed, the approval asked. */
type SignupLevel = 'group' | 'question' | 'refuse' | 'approve';

function SignupRequestScreen({ requestID, onClose, onOpenMember }: KlubSignupsScreenProps & { requestID: number }) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useSignupService();
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const [one, setOne] = useState<ClubSignupRequest | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [groupID, setGroupID] = useState(0);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const [levels, setLevels] = useState<SignupLevel[]>([]);

    const load = useCallback(async () => {
        const r = await svc.requestGet(requestID);
        if (r.success && r.data) { setOne(r.data); setLoadError(null); setGroupID((g) => g || Number(r.data?.request.GroupID ?? 0)); } else setLoadError(r.error ?? t('klubSignups.failed'));
        setLoading(false);
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestID]);
    useEffect(() => { void load(); }, [load, bump]);

    const decide = async (action: SignupAction) => {
        if (!one || busy) return;
        const q = one.request;
        if (action === 'approve' && !groupID) { setError(t('klubSignups.errGroup')); return; }
        if (action !== 'approve') {
            const e = signupTextError(action, text);
            if (e) { setError(t(e)); return; }
        }
        setBusy(true); setError(null);
        const r = await svc.decide(requestID, action, { groupID: action === 'approve' ? groupID : undefined, text: action === 'approve' ? undefined : text.trim() });
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('klubSignups.failed')); return; }
        setLevels([]); setText('');
        setNote(action === 'approve' ? t('klubSignups.approved', { name: fullName(q) }) : action === 'refuse' ? t('klubSignups.refused') : t('klubSignups.asked'));
        void load();
    };

    const back = () => {
        setError(null);
        const b = levelBack(levels);
        if (b === 'close') onClose(); else setLevels(b);
    };
    const open = (l: SignupLevel) => {
        setError(null);
        if (l === 'question' || l === 'refuse') setText('');
        setLevels((ls) => [...ls, l]);
    };
    const header = (onBack: () => void) => <ScreenHeader title={t('klubSignups.title')} back={{ label: t('common.back'), onPress: onBack }} />;
    const top = levels[levels.length - 1] ?? 'main';
    const errorLine = (where: SignupLevel | 'main') => (error && top === where
        ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="klub-signup-error">{error}</Text> : null);

    const f = fmtOf();
    const q = one?.request ?? null;
    const acts = q ? signupActions(q) : { decide: false, openMember: false };
    const groups = one?.groups ?? [];
    const off = busy || isOffline;

    // ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
    let bottom: React.ReactNode = null;
    if (q && acts.decide) {
        const reasonKey = signupApproveReason(groupID, isOffline);
        bottom = (
            <BottomButton label={t('klubSignups.approve')} disabled={!!reasonKey} busy={busy} reason={reasonKey ? t(reasonKey) : null}
                onPress={() => open('approve')} testID="klub-signup-approve" />
        );
    } else if (q && acts.openMember) {
        bottom = <BottomButton label={t('klubSignups.openMember')} onPress={() => onOpenMember(Number(q.MemberID))} testID="klub-signup-member" />;
    }
    const status = q ? signupStatusWords({ Status: q.Status, HasQuestion: q.Question ? 1 : 0, HasAnswer: q.Answer ? 1 : 0 }, t) : null;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(onClose)}<KlubBar /></>} bottom={bottom}>
                {loading && !one ? <ActivityIndicator style={styles.loading} /> : null}
                {note ? <Text style={[styles.note, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID="klub-signup-note">{note}</Text> : null}
                {loadError && !q ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => { setLoadError(null); void load(); }} testID="klub-signup-error" /> : null}
                {q && status ? (
                    <>
                        <PageAnswer value={fullName(q)} testID="klub-signup-name" />
                        <Text style={[styles.status, status.tone ? { color: toneColors(colors, status.tone).text } : null]} testID="klub-signup-status">
                            {[status.value, status.valueLine].filter(Boolean).join(' · ')}
                        </Text>
                        {q.SameOibMemberID ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} testID="klub-signup-same-oib">{t('klubSignups.sameOib')}</Text> : null}
                        {!q.SameOibMemberID && q.SameNameMembers > 0 ? <Text style={[styles.note, { color: toneColors(colors, 'warn').text }]} testID="klub-signup-same-name">{t('klubSignups.sameName')}</Text> : null}
                        <Facts items={signupFacts(q, t, f)} testID="klub-signup-facts" />
                        <Text style={styles.heading} accessibilityRole="header">{t('klubSignups.contacts')}</Text>
                        <Facts items={signupContacts(q, t)} testID="klub-signup-contacts" />
                        {q.Answers.length > 0 ? (
                            <>
                                <Text style={styles.heading} accessibilityRole="header">{t('klubSignups.answers')}</Text>
                                <Facts items={signupAnswers(q, t)} testID="klub-signup-answers" />
                            </>
                        ) : null}
                        <Text style={styles.heading} accessibilityRole="header">{t('klubSignups.consents')}</Text>
                        <Facts items={signupConsents(q, t)} testID="klub-signup-consents" />
                        <Facts items={signupQuestion(q, t)} testID="klub-signup-question-facts" />
                        {acts.decide ? (
                            <View style={[styles.group, { gap: sizes.gap }]} testID="klub-signup-decide">
                                <Text style={styles.heading} accessibilityRole="header">{t('klubSignups.decide')}</Text>
                                {(() => {
                                    const g = signupGroupValue(groups, groupID, q.BirthDate, t);
                                    return <Row title={t('klubSignups.group')} value={g.value} valueLine={g.valueLine} valueTone={g.tone} valueWrap onPress={() => open('group')} testID="klub-signup-group" />;
                                })()}
                                {errorLine('main')}
                                <MoreGroup>
                                    <Row title={t('klubSignups.ask')} disabled={off} onPress={() => open('question')} testID="klub-signup-question" />
                                    <Row title={t('klubSignups.refuse')} danger disabled={off} onPress={() => open('refuse')} testID="klub-signup-refuse" />
                                </MoreGroup>
                            </View>
                        ) : null}
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── Its levels ───────────────────────────────────────────────────────────────────────────────────────────────────────
    const groupLevel = () => {
        const choices = q ? groups.map((g) => ({ g, c: signupGroupChoice(g, q.BirthDate, t, f) })) : [];
        return (
            <View style={styles.container}>
                <Page header={header(back)} testID="klub-signup-groups-page">
                    <Text style={styles.question} accessibilityRole="header">{t('klubSignups.group')}</Text>
                    {choices.some((x) => !x.c.fits) ? <Text style={styles.line}>{t('klubSignups.groupHint')}</Text> : null}
                    {choices.map(({ g, c }) => (
                        <Choice key={g.GroupID} label={c.label} line={c.line} chosen={groupID === g.GroupID}
                            onPress={() => { setGroupID(g.GroupID); setError(null); back(); }} testID={`klub-signup-group-${String(g.GroupID)}`} />
                    ))}
                </Page>
            </View>
        );
    };
    const textLevel = (mode: 'question' | 'refuse') => (
        <View style={styles.container}>
            <Page header={header(back)} testID={`klub-signup-${mode}-page`}
                bottom={(
                    <BottomButton label={mode === 'refuse' ? t('klubSignups.refuseSend') : t('klubSignups.askSend')} look={mode === 'refuse' ? 'danger' : 'primary'}
                        disabled={isOffline} busy={busy} reason={isOffline ? t('klubSignups.offline') : null} onPress={() => { void decide(mode); }} testID="klub-signup-text-send"
                        beside={{ label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'klub-signup-text-cancel' }} />
                )}>
                <Text style={styles.question} accessibilityRole="header">{mode === 'refuse' ? t('klubSignups.reasonLabel') : t('klubSignups.questionLabel')}</Text>
                {q ? <Text style={styles.line}>{fullName(q)}</Text> : null}
                <TextInput style={[styles.input, { minHeight: sizes.heights.tile }]} value={text} onChangeText={(v) => { setText(v); setError(null); }} multiline autoFocus
                    maxLength={mode === 'refuse' ? 300 : 500} accessibilityLabel={mode === 'refuse' ? t('klubSignups.reasonLabel') : t('klubSignups.questionLabel')}
                    testID="klub-signup-text" />
                {errorLine(mode)}
            </Page>
        </View>
    );
    const approveLevel = () => {
        const g = groups.find((x) => x.GroupID === groupID);
        return (
            <Ask header={{ title: t('klubSignups.title'), back: { label: t('common.back'), onPress: back } }}
                question={t('klubSignups.approveTitle', { name: q ? fullName(q) : '', group: g?.Name ?? '' })} body={t('klubSignups.approveBody')}
                error={top === 'approve' ? error : null}
                actions={[
                    { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'klub-signup-approve-no' },
                    { label: t('klubSignups.approve'), busy, disabled: isOffline, onPress: () => { void decide('approve'); }, testID: 'klub-signup-approve-ok' },
                ]}
                testID="klub-signup-approve-ask" />
        );
    };
    const levelOf = (l: SignupLevel): React.ReactNode => (l === 'group' ? groupLevel() : l === 'approve' ? approveLevel() : textLevel(l));

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={levelOf(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-signup-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}
