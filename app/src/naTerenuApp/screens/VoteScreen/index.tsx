import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useApiClient } from '@library/providers';
import {
    useVotesService, voteFilePath, type SessionMine, type VoteMineDetail, type VoteObjectionRow, type VoteProposalRow,
} from '@library/services/votesService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { PollNotice } from '../../components/PollNotice';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import configEnv from '../../environment/configEnv';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import {
    BALLOT_WHAT_IS, type BallotDraft, answerChoices, ballotBody, ballotLine, ballotParts, castAskBody, castFacts, castable, choiceOf, fileRow,
    inOrder, isChosen, multiPick, myBallotLines, pickLine, receiptLine, resultLines, smallGroupLine, stepReason, tapChoice,
} from '../../utils/ballotView';
import { dateLocale } from '../../utils/dateLocale';
import {
    SESSION_WHAT_IS, agendaLines, givenRow, heldLine, isSession, joinActions, presenceFacts, roundRows, roundWaiting, sessionAnswer, sessionFacts,
    sessionNames,
} from '../../utils/sessionView';
import { shareSlipFile } from '../../utils/slipFiles';
import { toneColors } from '../../utils/tone';
import {
    OBJECTION_MAX, VOTE_WHAT_IS, changeLine, myRollFacts, namesOf, objectionMembers, objectionReason, objectionRow, ruleFacts, voteAnswer,
    voteDay, withdrawShown, type Lang,
} from '../../utils/voteView';
import type { WhatIsParams } from '../../utils/whatIsView';

interface VoteScreenProps {
    voteID: number;
    onClose: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
    /** task 82: a session's round opens its own page (AppContent pushes another `vote`) */
    onOpenVote: (voteID: number) => void;
}

/**
 * The page's inner levels: Za koga? (several of mine), the objection's text, Povuci prigovor's question; task 81's ballot: Za koga
 * glasate? (several of mine who may still vote), one proposal per screen (`step:<i>`), "Poslati glas?".
 */
type Level = 'who' | 'text' | 'withdrawAsk' | 'castWho' | `step:${number}` | 'castAsk' | 'proxyAsk';

/**
 * GLASANJE (/glasanje/<id>; PLAN §4.25; task 80): one club vote as a member or a parent sees it. THE NOTICE FIRST, the API's own
 * words: a binding vote names the statute's article for electronic voting; otherwise it is A CONSULTATION ONLY, never called a
 * decision. Then the vote (its number of the year and title, when it opens, or cancelled with the reason), MY ROWS ON ITS FROZEN ROLL
 * ("Imaš pravo glasa", "Luka nema pravo glasa. Mlađi od 14 godina" -- the roll froze on the day of the call: a later payment or a new
 * member does not change it), the rules copied at the call with their articles, the board's corrections of my rows (with the
 * reason), my objections. **Prigovor na popis** while the vote has not opened: Za koga? (skipped with one), the text (5-500) →
 * Pošalji (the board decides; an accepted one corrects the roll, in its log). An open objection of mine: Povuci prigovor, asking.
 * TASK 81 (PLAN §4.26): while the vote is open, **Glasaj** (the bottom button) for each of my rows that may still vote: Za koga
 * glasate? (skipped with one), ONE PROPOSAL PER SCREEN (a tap answers it; an election of N seats: up to N, then Dalje), "Poslati
 * glas?" with every answer in words, Pošalji glas: ONE call, the receipt on the page. The proposals, the files (opened with the
 * session's token) and the small-group warning; ONLY ONCE COUNTED the result in the API's words, my receipts found on the counted
 * list, a public vote's own answers. Nothing here decides: VoteMineGet, VoteCast and VoteObjectionAdd / Withdraw do.
 * TASK 82 (PLAN §4.27): A SESSION (`Mode` 'session') shows the session instead of a ballot (`utils/sessionView.ts`): when and where,
 * the agenda, my members' presence, Pridruži se na daljinu / Napusti sjednicu where the statute allows taking part online, THE ROUNDS
 * (a row opens the round's own page, task 81's ballot; Glasaj the bottom button while one waits for my ballot), the proxies my members
 * gave (Povuci punomoć, asking on the page) and hold. AssemblyMineGet, AssemblyJoin and AssemblyProxyWithdraw decide.
 */
export default function VoteScreen({ voteID, onClose, onOpenWhatIs, onOpenHelp, onOpenVote }: VoteScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useVotesService();
    const api = useApiClient();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: Lang = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<VoteMineDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);
    const [memberID, setMemberID] = useState(0);
    const [text, setText] = useState('');
    const [withdrawing, setWithdrawing] = useState<VoteObjectionRow | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<string | null>(null);
    const [castMember, setCastMember] = useState(0);
    const [draft, setDraft] = useState<BallotDraft>({});
    const [opening, setOpening] = useState(0);
    const [fileError, setFileError] = useState<string | null>(null);
    const [sess, setSess] = useState<SessionMine | null>(null);
    const [proxyID, setProxyID] = useState(0);

    const load = useCallback(async () => {
        const r = await svc.mineGet(voteID, lang);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('votes.loadFailed'));
        // task 82: a session's own part (presence, rounds, proxies) is one more read, only for a session
        if (r.success && r.data && isSession(r.data.vote)) {
            const m = await svc.sessionMine(voteID);
            if (m.success && m.data) setSess(m.data); else setLoadError(m.error ?? t('votes.loadFailed'));
        }
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [voteID, lang]);
    useEffect(() => { void load(); }, [load, bump]);

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, done: string) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('votes.failed')); return; }
        setLevels([]); setText(''); setWithdrawing(null); setProxyID(0); setSent(done);
        void load();
    };
    const openFile = async (fileID: number, name: string, mime: string) => {
        if (opening) return;
        setOpening(fileID); setFileError(null);
        try {
            const done = await shareSlipFile(configEnv().api.baseUrl + voteFilePath(voteID, fileID), name, mime, api.authHeaders(), data?.vote.Title ?? t('votes.voteTitle'));
            if (done === 'unavailable') setFileError(t('votes.fileUnavailable'));
        } catch {
            setFileError(t('votes.fileFailed'));
        } finally {
            setOpening(0);
        }
    };

    const v = data?.vote;
    const mine = data?.mine ?? [];
    const names = namesOf(mine, t);
    const offered = v ? objectionMembers(v, mine, data?.objections ?? []) : [];
    const b = data?.ballot ?? null;
    const proposals = inOrder(data?.proposals ?? []);
    const casts = data?.casts ?? [];
    const canCast = castable(b, mine, casts);
    const parts = ballotParts(b, data?.result);
    const counted = parts.result ? (data?.receipts ?? []) : null;
    const stepOf = (i: number): Level => (i < proposals.length ? `step:${i}` : 'castAsk');
    const header = (onBack: () => void) => <ScreenHeader title={t('votes.voteTitle')} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;

    const startObjection = () => {
        setText(''); setSent(null);
        if (offered.length === 1) { setMemberID(offered[0].MemberID); push('text'); } else { setMemberID(0); push('who'); }
    };
    const startCast = () => {
        setSent(null); setDraft({});
        if (canCast.length === 1) { setCastMember(canCast[0].MemberID); push(stepOf(0)); } else { setCastMember(0); push('castWho'); }
    };
    const session = isSession(v);
    const rounds = sess ? roundRows(sess.rounds, t, lang) : [];
    const waitingRound = sess && roundWaiting(sess.rounds) ? rounds.find((r) => r.open && r.tone === 'warn') ?? null : null;
    const bottom = session && waitingRound
        ? <BottomButton label={t('votes.cast')} onPress={() => onOpenVote(waitingRound.roundID)} testID="vote-session-cast" />
        : v && canCast.length > 0 && proposals.length > 0
        ? <BottomButton label={t('votes.cast')} onPress={startCast} testID="vote-cast" />
        : v && offered.length > 0
            ? <BottomButton label={t('votes.objectionAdd')} look="secondary" onPress={startObjection} testID="vote-objection-add" />
            : null;
    const bLine = v ? ballotLine(b, v.StartsAt, t, lang) : { line: '', tone: null };
    const small = smallGroupLine(b, t);
    const mineBallots = myBallotLines(data?.myBallots ?? [], proposals, names, t);

    const answer = v ? voteAnswer(v, t, lang) : null;
    const sNames = sess ? sessionNames(sess.mine, t) : new Map<number, string>();
    const sAnswer = v && session ? sessionAnswer(v, sess?.session ?? null, t, lang) : null;
    const joins = sess ? joinActions(sess.session, sess.mine) : [];
    const joinRun = (memberID: number, join: boolean) => run(() => svc.sessionJoin(voteID, memberID, join), t(join ? 'votes.session.joinedLine' : 'votes.session.leftLine'));
    const sessionPart = v && session ? (
        <>
            <PollNotice text={v.Notice} testID="vote-notice" />
            {sAnswer ? <PageAnswer value={sAnswer.value} line={sAnswer.line} testID="vote-answer" /> : null}
            {sent ? <Text style={[styles.note, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID="vote-sent">{sent}</Text> : null}
            {errorLine(error, 'vote-error')}
            {!sess && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
            {sess ? (
                <>
                    {rounds.length ? <Text style={styles.heading} accessibilityRole="header">{t('votes.session.roundsHeading')}</Text> : null}
                    {rounds.map((r) => (
                        <Row key={r.roundID} title={r.title} line={r.line} value={r.value} valueTone={r.tone} wrap
                            onPress={() => onOpenVote(r.roundID)} testID={`vote-session-round-${r.roundID}`} />
                    ))}
                    <Text style={styles.heading} accessibilityRole="header">{t('votes.session.presenceHeading')}</Text>
                    <Facts items={presenceFacts(sess.mine, t, lang)} testID="vote-session-presence" />
                    {joins.map((j) => (
                        <Row key={`j${j.memberID}`} title={t(j.join ? 'votes.session.join' : 'votes.session.leave', { name: sNames.get(j.memberID) ?? '' })}
                            line={j.join ? t('votes.session.joinLine') : t('votes.session.leaveLine')} danger={!j.join}
                            onPress={() => { setSent(null); void joinRun(j.memberID, j.join); }} testID={`vote-session-${j.join ? 'join' : 'leave'}-${j.memberID}`} />
                    ))}
                    {sess.session && Number(sess.session.Remote) === 1 && sess.session.OnlineUrl && /^https:\/\//.test(sess.session.OnlineUrl) ? (
                        <Row title={t('votes.session.meetingLink')} line={sess.session.OnlineUrl} external wrap
                            onPress={() => { void Linking.openURL(String(sess.session?.OnlineUrl)); }} testID="vote-session-link" />
                    ) : null}
                    {sess.items.length ? <Text style={styles.heading} accessibilityRole="header">{t('votes.session.agendaHeading')}</Text> : null}
                    {agendaLines(sess.items, t).map((a) => (
                        <View key={a.key} testID={`vote-session-item-${a.key}`}>
                            <Text style={styles.proposal}>{a.title}</Text>
                            <Text style={styles.line}>{a.line}</Text>
                            {a.text ? <Text style={styles.line}>{a.text}</Text> : null}
                        </View>
                    ))}
                    {sess.proxiesGiven.length || sess.proxiesHeld.length ? <Text style={styles.heading} accessibilityRole="header">{t('votes.session.proxiesHeading')}</Text> : null}
                    {sess.proxiesGiven.map((p) => {
                        const g = givenRow(p, sNames, sess.session, t, lang);
                        return g.canWithdraw ? (
                            <Row key={p.ProxyID} title={g.title} line={g.line} value={g.value} valueTone={g.tone} wrap
                                onPress={() => { setProxyID(p.ProxyID); setSent(null); push('proxyAsk'); }} testID={`vote-session-given-${p.ProxyID}`} />
                        ) : (
                            <Facts key={p.ProxyID} items={[[g.title, `${g.value}. ${g.line}`, g.tone, `vote-session-given-${p.ProxyID}`]]} />
                        );
                    })}
                    {sess.proxiesHeld.length ? <Facts items={sess.proxiesHeld.map((p) => heldLine(p, t))} testID="vote-session-held" /> : null}
                    <Text style={styles.heading} accessibilityRole="header">{t('votes.rollHeading', { day: voteDay(v.RollDate, lang) })}</Text>
                    <Facts items={myRollFacts(mine, t)} testID="vote-mine" />
                    {sess.session ? (
                        <>
                            <Text style={styles.heading} accessibilityRole="header">{t('votes.session.factsHeading')}</Text>
                            <Facts items={sessionFacts(sess.session, t, lang)} testID="vote-session-facts" />
                        </>
                    ) : null}
                    <WhatIsRow name="votes.session.title" texts={SESSION_WHAT_IS} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="vote-session-what-is" />
                </>
            ) : null}
        </>
    ) : null;
    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={false} onRefresh={() => void load()} bottom={bottom} testID="vote-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="vote-load-error" /> : null}
                {v && session ? sessionPart : null}
                {v && answer && !session ? (
                    <>
                        <PollNotice text={v.Notice} testID="vote-notice" />
                        <PageAnswer value={answer.value} line={answer.line} testID="vote-answer" />
                        {bLine.line ? (
                            <Text style={[styles.note, bLine.tone ? { color: toneColors(colors, bLine.tone).text } : null]} testID="vote-ballot-line">{bLine.line}</Text>
                        ) : null}
                        {small ? <Text style={[styles.note, { color: toneColors(colors, 'warn').text }]} testID="vote-small-group">{small}</Text> : null}
                        {sent ? <Text style={[styles.note, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID="vote-sent">{sent}</Text> : null}
                        {casts.length ? <Facts items={castFacts(casts, names, counted, t, lang)} testID="vote-casts" /> : null}
                        {parts.result && data?.result ? (
                            <>
                                <Text style={styles.heading} accessibilityRole="header">{t('votes.resultHeading')}</Text>
                                {resultLines(data.result).map((l, i) => <Text key={i} style={styles.line} testID={`vote-result-${i}`}>{l}</Text>)}
                                {mineBallots.map((l, i) => <Text key={`m${i}`} style={styles.line} testID={`vote-my-ballot-${i}`}>{t('votes.myBallot', { line: l })}</Text>)}
                            </>
                        ) : null}
                        {parts.waiting ? <Text style={styles.line} testID="vote-counting">{t('votes.counting')}</Text> : null}
                        {parts.proposals && proposals.length ? (
                            <>
                                <Text style={styles.heading} accessibilityRole="header">{t('votes.proposalsHeading')}</Text>
                                {proposals.map((p) => (
                                    <View key={p.ProposalID} testID={`vote-proposal-${p.ProposalID}`}>
                                        <Text style={styles.proposal}>{`${p.Seq}. ${p.Title}`}</Text>
                                        {p.Text ? <Text style={styles.line}>{p.Text}</Text> : null}
                                        {p.Kind !== 'yes_no' ? <Text style={styles.line}>{p.Options.map((o) => o.Label).join(' · ')}</Text> : null}
                                    </View>
                                ))}
                                {(data?.files ?? []).map((f) => {
                                    const r = fileRow(f, t, lang);
                                    return <Row key={f.FileID} title={r.title} line={opening === f.FileID ? t('votes.fileOpening') : r.line} external wrap
                                        onPress={() => { void openFile(f.FileID, f.FileName, f.MimeType); }} testID={`vote-file-${f.FileID}`} />;
                                })}
                                {fileError ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="vote-file-error">{fileError}</Text> : null}
                            </>
                        ) : null}
                        <Text style={styles.heading} accessibilityRole="header">{t('votes.rollHeading', { day: voteDay(v.RollDate, lang) })}</Text>
                        <Facts items={myRollFacts(mine, t)} testID="vote-mine" />
                        <Text style={styles.line}>{t('votes.frozenLine')}</Text>
                        {(data?.changes ?? []).length ? (
                            <>
                                <Text style={styles.heading} accessibilityRole="header">{t('votes.changesHeading')}</Text>
                                {(data?.changes ?? []).map((c) => <Text key={c.ChangeID} style={styles.line} testID={`vote-change-${c.ChangeID}`}>{changeLine(c, names, t, lang)}</Text>)}
                            </>
                        ) : null}
                        {(data?.objections ?? []).map((o) => {
                            const r = objectionRow(o, names, t, lang);
                            const can = withdrawShown(o, v);
                            return can ? (
                                <Row key={o.ObjectionID} title={r.title} line={r.line} value={r.value} valueTone={r.valueTone} wrap
                                    onPress={() => { setWithdrawing(o); setSent(null); push('withdrawAsk'); }} testID={`vote-objection-${o.ObjectionID}`} />
                            ) : (
                                <Facts key={o.ObjectionID} items={[[r.title, `${r.value}${r.line ? `. ${r.line}` : ''}`, r.valueTone, `vote-objection-${o.ObjectionID}`]]} />
                            );
                        })}
                        {errorLine(error, 'vote-error')}
                        <Text style={styles.heading} accessibilityRole="header">{t('votes.rulesHeading')}</Text>
                        <Facts items={ruleFacts(v, t, lang)} testID="vote-rules" />
                        <WhatIsRow name="votes.voteTitle" texts={parts.proposals ? [...VOTE_WHAT_IS, ...BALLOT_WHAT_IS] : VOTE_WHAT_IS}
                            onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="vote-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const why = objectionReason(text, t);
    const castName = names.get(castMember) ?? '';
    const sendCast = async () => {
        const body = ballotBody(proposals, draft);
        if (!body || busy) return;
        setBusy(true); setError(null);
        const r = await svc.cast(voteID, castMember, body);
        setBusy(false);
        if (!r.success || !r.data) { setError(r.error ?? t('votes.failed')); return; }
        setLevels([]); setDraft({}); setSent(receiptLine(r.data.cast, castName, t, lang));
        void load();
    };
    const proposalPage = (i: number, p: VoteProposalRow): React.ReactNode => {
        const c = choiceOf(draft, p);
        const multi = multiPick(p);
        const reason = multi ? stepReason(p, c, t) : null;
        return (
            <Page header={header(back)} testID={`vote-step-${i}`}
                bottom={multi ? <BottomButton label={t('blocks.next')} disabled={!!reason} reason={reason} onPress={() => push(stepOf(i + 1))} testID={`vote-step-${i}-next`} /> : null}>
                <Text style={styles.line}>{t('votes.stepOf', { n: i + 1, all: proposals.length, name: castName })}</Text>
                {question(p.Title)}
                {p.Text ? <Text style={styles.line}>{p.Text}</Text> : null}
                <Text style={styles.line}>{pickLine(p, t)}</Text>
                {answerChoices(p, t).map((a) => (multi && a.optionID !== null ? (
                    <Row key={a.key} title={a.label} chosen={isChosen(c, a)} onPress={() => setDraft((d) => tapChoice(d, p, a))} testID={`vote-step-${i}-${a.key}`} />
                ) : (
                    <Choice key={a.key} label={a.label} chosen={isChosen(c, a)}
                        onPress={() => { setDraft((d) => tapChoice(d, p, a)); if (!multi || a.optionID === null) push(stepOf(i + 1)); }} testID={`vote-step-${i}-${a.key}`} />
                )))}
            </Page>
        );
    };
    const renderLevel = (l: Level): React.ReactNode => {
        if (l.startsWith('step:')) {
            const i = Number(l.slice(5));
            const p = proposals[i];
            return p ? proposalPage(i, p) : null;
        }
        switch (l) {
            case 'castWho':
                return (
                    <Page header={header(back)} testID="vote-cast-who-page">
                        {question(t('votes.castWhoQuestion'))}
                        {canCast.map((m) => (
                            <Choice key={m.MemberID} label={names.get(m.MemberID) ?? ''} chosen={castMember === m.MemberID}
                                onPress={() => { setCastMember(m.MemberID); setDraft({}); push(stepOf(0)); }} testID={`vote-cast-who-${m.MemberID}`} />
                        ))}
                    </Page>
                );
            case 'castAsk':
                return (
                    <Ask header={{ title: t('votes.voteTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={t('votes.castAsk')} body={castAskBody(proposals, draft, castName, Number(v?.Secret ?? 0) === 1, t)}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'vote-cast-no' },
                            { label: t('votes.castSend'), busy, disabled: !ballotBody(proposals, draft), onPress: () => { void sendCast(); }, testID: 'vote-cast-ok' },
                        ]}
                        error={error} testID="vote-cast-ask" />
                );
            case 'who':
                return (
                    <Page header={header(back)} testID="vote-who-page">
                        {question(t('votes.whoQuestion'))}
                        {offered.map((m) => (
                            <Choice key={m.MemberID} label={names.get(m.MemberID) ?? ''} chosen={memberID === m.MemberID}
                                onPress={() => { setMemberID(m.MemberID); push('text'); }} testID={`vote-who-${m.MemberID}`} />
                        ))}
                    </Page>
                );
            case 'text':
                return (
                    <Page header={header(back)} testID="vote-text-page"
                        bottom={<BottomButton label={t('votes.objectionSend')} busy={busy} disabled={!!why} reason={why}
                            onPress={() => { void run(() => svc.objectionAdd(voteID, memberID, text.trim()), t('votes.objectionSentLine')); }} testID="vote-objection-send" />}>
                        {question(t('votes.textQuestion', { name: names.get(memberID) ?? '' }))}
                        <Text style={styles.line}>{t('votes.textLine')}</Text>
                        <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={text} onChangeText={setText} autoFocus multiline
                            maxLength={OBJECTION_MAX} placeholder={t('votes.textPlaceholder')} placeholderTextColor={colors.textSecondary}
                            accessibilityLabel={t('votes.textQuestion', { name: names.get(memberID) ?? '' })} testID="vote-objection-text" />
                        {errorLine(error, 'vote-text-error')}
                    </Page>
                );
            case 'proxyAsk':
                return (
                    <Ask header={{ title: t('votes.voteTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={t('votes.session.proxyAsk')} body={t('votes.session.proxyAskBody')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'vote-proxy-no' },
                            {
                                label: t('votes.session.proxyWithdraw'), look: 'danger', busy,
                                onPress: () => { if (proxyID) void run(() => svc.proxyWithdraw(proxyID), t('votes.session.proxyWithdrawnLine')); },
                                testID: 'vote-proxy-ok',
                            },
                        ]}
                        error={error} testID="vote-proxy-ask" />
                );
            case 'withdrawAsk':
                return (
                    <Ask header={{ title: t('votes.voteTitle'), back: { label: t('common.back'), onPress: back } }}
                        question={t('votes.withdrawAsk')} body={t('votes.withdrawBody')}
                        actions={[
                            { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'vote-withdraw-no' },
                            {
                                label: t('votes.withdraw'), look: 'danger', busy,
                                onPress: () => { if (withdrawing) void run(() => svc.objectionWithdraw(withdrawing.ObjectionID), t('votes.withdrawnLine')); },
                                testID: 'vote-withdraw-ok',
                            },
                        ]}
                        error={error} testID="vote-withdraw-ask" />
                );
        }
        return null;
    };

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="vote-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 80: on the one-hand blocks; the fonts at Srednja (useThemedStyles scales them), every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    proposal: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textPrimary, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
        textAlignVertical: 'top',
    },
});
