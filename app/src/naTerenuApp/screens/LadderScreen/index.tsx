import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLadderService, type LadderDetail, type LadderMoveRow, type LadderPlayerDetail, type LaddersMineAnswer } from '@library/services/ladderService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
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
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import {
    LADDER_WHAT_IS, activeMine, challengeRow, challengeTargets, joinChoices, ladderAnswer, moveReasonOk, moveRow, placeWord, playerResultRow, playerRow,
    resultRow, rulesFacts, shortDay, targetLine, addDays,
} from '../../utils/ladderView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface LadderScreenProps {
    /** One ladder (an alert, "Klub" › Rang-liste); none = my clubs' ladders ("Moje" ☰ › Rang-lista). */
    ladderID?: number;
    onClose: () => void;
    onOpenChallenge: (challengeID: number) => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The inner levels over the list or the ladder: a ladder, Pridruži se (whom, the question), a challenge's question, a player, the moves, the hand move. */
type Level =
    | { kind: 'ladder'; ladderID: number }
    | { kind: 'joinWhom' }
    | { kind: 'joinAsk'; memberID: number; name: string }
    | { kind: 'leaveAsk'; playerID: number; name: string }
    | { kind: 'challengeAsk'; targetID: number; name: string; place: number }
    | { kind: 'player'; playerID: number }
    | { kind: 'moves' }
    | { kind: 'movePlace'; playerID: number; name: string; from: number }
    | { kind: 'moveReason'; playerID: number; name: string; from: number; to: number };

/**
 * RANG-LISTA ("Moje" ☰ › Rang-lista, /rang-lista; a ladder's page /rang-lista/<id>; PLAN §4.20; task 73): the ladders of my clubs
 * (the feature `ladder` on), then a ladder's page -- MY PLACE ON TOP, Koga možete izazvati (the players within my range, each with why
 * not when they cannot be: busy, safe after a defence), my challenges with what each waits for (→ the challenge's page), the order
 * (→ a player's results and moves), the latest results, the rules. **Pridruži se** at the bottom while I (or my child, as a full
 * guardian) may join: its question SAYS IT PLAINLY -- the name, the place and the results are shown to the club's members on this
 * ladder; a new player goes to the bottom. Napusti rang-listu under Više (the history stays). For the board (`CanEdit`) a player's page
 * has **Pomakni ručno** (the place, then the reason: logged and audited) and Više › Pomaci the ladder's log. A challenge has NO CHAT.
 * Nothing here decides: LadderGet / LadderJoin / LadderChallengeCreate / LadderHandMove do.
 */
export default function LadderScreen({ ladderID, onClose, onOpenChallenge, onOpenWhatIs, onOpenHelp }: LadderScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useLadderService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [mine, setMine] = useState<LaddersMineAnswer | null>(null);
    const [mineError, setMineError] = useState<string | null>(null);
    const [detail, setDetail] = useState<LadderDetail | null>(null);
    const [detailError, setDetailError] = useState<string | null>(null);
    const [openID, setOpenID] = useState<number>(ladderID ?? 0);
    const [forID, setForID] = useState(0);
    const [levels, setLevels] = useState<Level[]>([]);
    const [player, setPlayer] = useState<LadderPlayerDetail | null>(null);
    const [moves, setMoves] = useState<LadderMoveRow[] | null>(null);
    const [movePlace, setMovePlace] = useState(1);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadMine = useCallback(async () => {
        if (ladderID) return;
        const r = await svc.mine();
        if (r.success && r.data) {
            setMine(r.data); setMineError(null);
            // one ladder: its page at once
            if (r.data.ladders.length === 1) setOpenID((x) => x || Number(r.data?.ladders[0].LadderID));
        } else setMineError(r.error ?? t('ladder.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ladderID]);
    const loadDetail = useCallback(async (id: number) => {
        if (!id) return;
        const r = await svc.get(id);
        if (r.success && r.data) {
            setDetail(r.data); setDetailError(null);
            const own = activeMine(r.data);
            setForID((x) => (own.some((p) => Number(p.LadderPlayerID) === x) ? x : Number(own[0]?.LadderPlayerID ?? 0)));
        } else setDetailError(r.error ?? t('ladder.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void loadMine(); }, [loadMine, bump]);
    useEffect(() => { void loadDetail(openID); }, [openID, loadDetail, bump]);

    const listFirst = !ladderID && (mine?.ladders.length ?? 0) > 1;
    const top = levels[levels.length - 1];
    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => {
        setError(null);
        setLevels((x) => {
            const out = x.slice(0, -1);
            if (listFirst && !out.some((l) => l.kind === 'ladder')) setOpenID(0);
            return out;
        });
    };
    const popTo = (kind: Level['kind']) => setLevels((x) => x.slice(0, x.findIndex((l) => l.kind === kind) + 1));
    const done = () => { setLevels((x) => (listFirst ? x.slice(0, 1) : [])); setReason(''); void loadDetail(openID); void loadMine(); };

    // A player's page and the ladder's moves are read when opened.
    useEffect(() => {
        if (top?.kind !== 'player') return;
        setPlayer(null);
        void svc.player(top.playerID).then((r) => { if (r.success && r.data) setPlayer(r.data); else setError(r.error ?? t('ladder.loadFailed')); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [top?.kind === 'player' ? top.playerID : 0, bump]);
    useEffect(() => {
        if (top?.kind !== 'moves' || !openID) return;
        setMoves(null);
        void svc.moves(openID).then((r) => { if (r.success && r.data) setMoves(r.data.moves); else setError(r.error ?? t('ladder.loadFailed')); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [top?.kind, openID]);

    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, after: () => void) => {
        if (busy) return;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('ladder.failed')); return; }
        after();
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const heading = (s: string) => <Text style={styles.heading} accessibilityRole="header">{s}</Text>;
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;

    // ── the list of my clubs' ladders (several) ────────────────────────────────────────────────────────────────────────────
    const listLevel = (
        <View style={styles.container}>
            <Page header={header(t('ladder.title'), onClose)} refreshing={false} onRefresh={() => void loadMine()} testID="ladders-page">
                <ReadOnlyNote feature="ladder" />
                {!mine && !mineError ? <ActivityIndicator style={styles.loading} /> : null}
                {mineError ? <Row title={mineError} line={t('schedule.retry')} wrap onPress={() => void loadMine()} testID="ladders-load-error" /> : null}
                {mine ? (
                    <>
                        <PageAnswer value={t('ladder.laddersN', { n: mine.ladders.length })} line={mine.ladders.length === 0 ? t('ladder.noLadders') : null} testID="ladders-answer" />
                        {mine.challenges.length > 0 ? heading(t('ladder.myChallenges')) : null}
                        {mine.challenges.map((c) => {
                            const row = challengeRow(c, t, lang);
                            return <Row key={c.ChallengeID} title={row.title} line={row.line} value={row.value} valueTone={row.tone} valueWrap
                                onPress={() => onOpenChallenge(Number(c.ChallengeID))} testID={`ladders-challenge-${String(c.ChallengeID)}`} />;
                        })}
                        {mine.ladders.length > 0 ? heading(t('ladder.laddersHeading')) : null}
                        {mine.ladders.map((l) => {
                            const me = mine.mine.filter((p) => Number(p.LadderID) === Number(l.LadderID) && p.Position);
                            return <Row key={l.LadderID} title={l.Name} line={`${l.ClubName} · ${t('ladder.players', { n: Number(l.Players) })}`}
                                value={me.length ? me.map((p) => placeWord(p.Position, t)).join(' · ') : ''}
                                onPress={() => { setOpenID(Number(l.LadderID)); setDetail(null); push({ kind: 'ladder', ladderID: Number(l.LadderID) }); }}
                                testID={`ladders-row-${String(l.LadderID)}`} />;
                        })}
                        <WhatIsRow name="ladder.title" texts={[...LADDER_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="ladders-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── a ladder's page ──────────────────────────────────────────────────────────────────────────────────────────────────
    const d = detail && Number(detail.ladder.LadderID) === openID ? detail : null;
    const own = d ? activeMine(d) : [];
    const joinable = d ? joinChoices(d) : [];
    const canEdit = !!d && Number(d.ladder.CanEdit) === 1;
    const answer = d ? ladderAnswer(d, forID, t) : null;
    const targets = d ? challengeTargets(d, forID) : [];
    const ladderLevel = (
        <View style={styles.container}>
            <Page header={header(d?.ladder.Name ?? t('ladder.title'), listFirst ? back : onClose)} refreshing={false} onRefresh={() => void loadDetail(openID)}
                bottom={joinable.length > 0 ? (
                    <BottomButton label={t('ladder.join')} onPress={() => (joinable.length === 1
                        ? push({ kind: 'joinAsk', memberID: Number(joinable[0].MemberID), name: joinable[0].Name })
                        : push({ kind: 'joinWhom' }))} testID="ladder-join" />
                ) : null}
                testID="ladder-page">
                <ReadOnlyNote feature="ladder" clubID={d?.ladder.ClubID} />
                {!d && !detailError && !mineError ? <ActivityIndicator style={styles.loading} /> : null}
                {detailError ? <Row title={detailError} line={t('schedule.retry')} wrap onPress={() => void loadDetail(openID)} testID="ladder-load-error" /> : null}
                {!ladderID && mine && mine.ladders.length === 0 ? <PageAnswer value={t('ladder.laddersN', { n: 0 })} line={t('ladder.noLadders')} testID="ladder-none" /> : null}
                {d && answer ? (
                    <>
                        <PageAnswer value={answer.word} tone={answer.tone ? { kind: answer.tone, word: answer.word } : null} line={answer.line} testID="ladder-answer" />
                        <Text style={styles.line}>{`${d.ladder.Sport} · ${d.ladder.ClubName}`}</Text>
                        {own.length > 1 ? own.map((p) => (
                            <Row key={p.LadderPlayerID} title={p.Name} value={placeWord(p.Position, t)} chosen={forID === Number(p.LadderPlayerID)}
                                onPress={() => setForID(Number(p.LadderPlayerID))} testID={`ladder-for-${String(p.LadderPlayerID)}`} />
                        )) : null}
                        {own.length > 0 ? heading(t('ladder.targetsHeading')) : null}
                        {own.length > 0 && targets.length === 0 ? <Text style={styles.line} testID="ladder-no-targets">{t('ladder.noTargets')}</Text> : null}
                        {targets.map((r) => {
                            const line = targetLine(r, t, lang);
                            return <Row key={r.player.LadderPlayerID} title={`${String(r.player.Position)}. ${r.player.Name}`} line={line || t('ladder.targetFree')}
                                value={r.code === null ? t('ladder.challenge') : ''} disabled={r.code !== null}
                                onPress={() => { if (r.code === null) push({ kind: 'challengeAsk', targetID: Number(r.player.LadderPlayerID), name: r.player.Name, place: Number(r.player.Position) }); }}
                                testID={`ladder-target-${String(r.player.LadderPlayerID)}`} />;
                        })}
                        {d.challenges.length > 0 ? heading(t('ladder.myChallenges')) : null}
                        {d.challenges.map((c) => {
                            const row = challengeRow(c, t, lang);
                            return <Row key={c.ChallengeID} title={row.title} line={row.line} value={row.value} valueTone={row.tone} valueWrap
                                onPress={() => onOpenChallenge(Number(c.ChallengeID))} testID={`ladder-challenge-${String(c.ChallengeID)}`} />;
                        })}
                        {heading(t('ladder.orderHeading'))}
                        {d.players.length === 0 ? <Text style={styles.line}>{t('ladder.empty')}</Text> : null}
                        {d.players.map((p) => {
                            const row = playerRow(p, t);
                            return <Row key={p.LadderPlayerID} title={row.title} line={row.line} value={row.value} strong={Number(p.Mine) === 1}
                                onPress={() => push({ kind: 'player', playerID: Number(p.LadderPlayerID) })} testID={`ladder-player-${String(p.LadderPlayerID)}`} />;
                        })}
                        {d.results.length > 0 ? heading(t('ladder.resultsHeading')) : null}
                        {d.results.slice(0, 10).map((r) => {
                            const row = resultRow(r, t, lang);
                            return <Row key={r.ChallengeID} title={row.title} line={row.line} value={row.value} onPress={() => onOpenChallenge(Number(r.ChallengeID))}
                                testID={`ladder-result-${String(r.ChallengeID)}`} />;
                        })}
                        {heading(t('ladder.rulesHeading'))}
                        <Facts items={rulesFacts(d.ladder, t)} testID="ladder-rules" />
                        {own.length > 0 || canEdit ? (
                            <MoreGroup>
                                {canEdit ? <Row title={t('ladder.moves')} onPress={() => push({ kind: 'moves' })} testID="ladder-moves" /> : null}
                                {own.map((p) => (
                                    <Row key={p.LadderPlayerID} title={own.length > 1 ? t('ladder.leaveFor', { name: p.Name }) : t('ladder.leave')} danger
                                        onPress={() => push({ kind: 'leaveAsk', playerID: Number(p.LadderPlayerID), name: p.Name })} testID={`ladder-leave-${String(p.LadderPlayerID)}`} />
                                ))}
                            </MoreGroup>
                        ) : null}
                        {errorLine(error, 'ladder-error')}
                        <WhatIsRow name="ladder.title" texts={[...LADDER_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="ladder-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    // ── the inner levels ─────────────────────────────────────────────────────────────────────────────────────────────────
    const title = d?.ladder.Name ?? t('ladder.title');
    const renderLevel = (l: Level): React.ReactNode => {
        switch (l.kind) {
            case 'ladder':
                return ladderLevel;
            case 'joinWhom':
                return (
                    <View style={styles.container}>
                        <Page header={header(title, back)} testID="ladder-join-whom-page">
                            {question(t('ladder.joinWhom'))}
                            {joinable.map((m) => (
                                <Choice key={m.MemberID} label={m.Level === 'own' ? t('ladder.me', { name: m.Name }) : m.Name}
                                    onPress={() => push({ kind: 'joinAsk', memberID: Number(m.MemberID), name: m.Name })} testID={`ladder-join-whom-${String(m.MemberID)}`} />
                            ))}
                        </Page>
                    </View>
                );
            case 'joinAsk':
                return (
                    <View style={styles.container}>
                        <Ask header={{ title, back: { label: t('common.back'), onPress: back } }}
                            question={t('ladder.joinAsk', { name: l.name })}
                            body={`${t('ladder.joinNotice')}\n\n${t('ladder.joinBottom', { n: Number(d?.ladder.Players ?? 0) + 1 })}`}
                            actions={[
                                { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'ladder-join-no' },
                                { label: t('ladder.join'), look: 'primary', busy, onPress: () => { void run(() => svc.join(openID, l.memberID), done); }, testID: 'ladder-join-ok' },
                            ]}
                            error={error} testID="ladder-join-ask" />
                    </View>
                );
            case 'leaveAsk':
                return (
                    <View style={styles.container}>
                        <Ask header={{ title, back: { label: t('common.back'), onPress: back } }}
                            question={t('ladder.leaveAsk', { name: l.name })} body={t('ladder.leaveBody')}
                            actions={[
                                { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'ladder-leave-no' },
                                { label: t('ladder.leaveDo'), look: 'danger', busy, onPress: () => { void run(() => svc.leave(l.playerID), done); }, testID: 'ladder-leave-ok' },
                            ]}
                            error={error} testID="ladder-leave-ask" />
                    </View>
                );
            case 'challengeAsk': {
                const answerBy = d ? shortDay(addDays(d.ladder.Today, Number(d.ladder.AnswerDays)), lang) : '';
                return (
                    <View style={styles.container}>
                        <Ask header={{ title, back: { label: t('common.back'), onPress: back } }}
                            question={t('ladder.challengeAsk', { name: l.name, place: l.place })}
                            body={`${t('ladder.challengeBody', { name: l.name, day: answerBy })} ${t(d?.ladder.Unanswered === 'nothing' ? 'ladder.unansweredNothing' : 'ladder.unansweredLoss')}`}
                            actions={[
                                { label: t('common.cancel'), look: 'secondary', onPress: back, testID: 'ladder-challenge-no' },
                                {
                                    label: t('ladder.challenge'), look: 'primary', busy, testID: 'ladder-challenge-ok',
                                    onPress: () => {
                                        void (async () => {
                                            if (busy) return;
                                            setBusy(true); setError(null);
                                            const r = await svc.challenge(forID, l.targetID);
                                            setBusy(false);
                                            if (!r.success || !r.data) { setError(r.error ?? t('ladder.failed')); return; }
                                            done();
                                            onOpenChallenge(Number(r.data.ChallengeID));
                                        })();
                                    },
                                },
                            ]}
                            error={error} testID="ladder-challenge-ask" />
                    </View>
                );
            }
            case 'player': {
                const p = player && Number(player.player.LadderPlayerID) === l.playerID ? player : null;
                const pos = p?.player.Position ? Number(p.player.Position) : 0;
                return (
                    <View style={styles.container}>
                        <Page header={header(p?.player.Name ?? title, back)} testID="ladder-player-page"
                            bottom={canEdit && p && pos > 0 && Number(d?.ladder.Players ?? 0) > 1 ? (
                                <BottomButton label={t('ladder.moveByHand')} look="secondary"
                                    onPress={() => { setMovePlace(pos > 1 ? pos - 1 : pos + 1); setReason(''); push({ kind: 'movePlace', playerID: l.playerID, name: p.player.Name, from: pos }); }}
                                    testID="ladder-move-hand" />
                            ) : null}>
                            {!p && !error ? <ActivityIndicator style={styles.loading} /> : null}
                            {p ? (
                                <>
                                    <PageAnswer value={placeWord(p.player.Position, t)}
                                        line={Number(p.player.Played) > 0 ? t('ladder.playedWon', { played: Number(p.player.Played), won: Number(p.player.Won) }) : t('ladder.noMatches')}
                                        testID="ladder-player-answer" />
                                    {p.results.length > 0 ? heading(t('ladder.resultsHeading')) : null}
                                    {p.results.map((r) => {
                                        const row = playerResultRow(r, t, lang);
                                        return <Row key={r.ChallengeID} title={row.title} line={row.line} value={row.value}
                                            onPress={() => onOpenChallenge(Number(r.ChallengeID))} testID={`ladder-player-result-${String(r.ChallengeID)}`} />;
                                    })}
                                    {p.moves.length > 0 ? heading(t('ladder.movesHeading')) : null}
                                    {p.moves.length > 0 ? <Facts items={p.moves.map((m) => { const row = moveRow(m, t, lang); return [row.title, row.line, null, `ladder-player-move-${String(m.MoveID)}`] as const; })}
                                        testID="ladder-player-moves" /> : null}
                                </>
                            ) : null}
                            {errorLine(error, 'ladder-player-error')}
                        </Page>
                    </View>
                );
            }
            case 'moves':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('ladder.moves'), back)} testID="ladder-moves-page">
                            {!moves && !error ? <ActivityIndicator style={styles.loading} /> : null}
                            {moves && moves.length === 0 ? <Text style={styles.line}>{t('ladder.noMoves')}</Text> : null}
                            {moves && moves.length > 0 ? <Facts items={moves.map((m) => { const row = moveRow(m, t, lang); return [row.title, row.line, null, `ladder-move-${String(m.MoveID)}`] as const; })}
                                testID="ladder-moves-list" /> : null}
                            {errorLine(error, 'ladder-moves-error')}
                        </Page>
                    </View>
                );
            case 'movePlace':
                return (
                    <View style={styles.container}>
                        <Page header={header(t('ladder.moveByHand'), back)} testID="ladder-move-place-page"
                            bottom={<BottomButton label={t('ladder.next')} disabled={movePlace === l.from} reason={movePlace === l.from ? t('ladder.movePickPlace') : null}
                                onPress={() => push({ kind: 'moveReason', playerID: l.playerID, name: l.name, from: l.from, to: movePlace })} testID="ladder-move-place-next" />}>
                            {question(t('ladder.moveWhere', { name: l.name }))}
                            <Text style={styles.line}>{t('ladder.moveNow', { n: l.from })}</Text>
                            <Stepper value={movePlace} onChange={(v) => setMovePlace(v ?? 1)} min={1} max={Math.max(1, Number(d?.ladder.Players ?? 1))}
                                format={(n) => t('ladder.place', { n })} label={t('ladder.moveWhere', { name: l.name })} testID="ladder-move-place" />
                            <Text style={styles.line}>{t('ladder.moveLine')}</Text>
                        </Page>
                    </View>
                );
            case 'moveReason': {
                const ok = moveReasonOk(reason);
                return (
                    <View style={styles.container}>
                        <Page header={header(t('ladder.moveByHand'), back)} testID="ladder-move-reason-page"
                            bottom={<BottomButton label={t('ladder.moveDo', { n: l.to })} disabled={!ok} reason={ok ? null : t('ladder.reasonShort')} busy={busy}
                                onPress={() => { void run(() => svc.move(l.playerID, l.to, reason.trim()), () => { popTo('player'); setReason(''); void loadDetail(openID); }); }}
                                testID="ladder-move-do" />}>
                            {question(t('ladder.moveWhy'))}
                            <Text style={styles.line}>{t('ladder.moveSummary', { name: l.name, from: l.from, to: l.to })}</Text>
                            <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={reason} onChangeText={setReason} maxLength={300} autoFocus multiline
                                placeholder={t('ladder.moveWhyPlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('ladder.moveWhy')} testID="ladder-move-reason" />
                            <Text style={styles.line}>{t('ladder.moveAudited')}</Text>
                            {errorLine(error, 'ladder-move-error')}
                        </Page>
                    </View>
                );
            }
        }
    };

    const base = listFirst ? listLevel : ladderLevel;
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={renderLevel(levels[i])} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="ladder-screen">
            <SwipeBackWrapper parent={base} onBack={back}>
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
