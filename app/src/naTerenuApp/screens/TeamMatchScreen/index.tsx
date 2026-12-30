import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import {
    TEAM_MATCH_LINEUP_SHOW, TEAM_MATCH_VENUES, useTeamMatchesService, type TeamMatchDetail, type TeamMatchLineupShow, type TeamMatchTapInput, type TeamMatchVenue,
} from '@library/services/teamMatchesService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { Stepper } from '../../components/Stepper';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useMedicalIcons } from '../../hooks/useMedicalIcons';
import { useSizes } from '../../hooks/useSizes';
import { useTeamMatchOutbox } from '../../hooks/useTeamMatchOutbox';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { useHoldRestart } from '../../stores/useSavingStore';
import { useTeamMatchOutboxStore } from '../../stores/useTeamMatchOutboxStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { matchKey, newClientID } from '../../utils/teamMatchOutbox';
import {
    LINEUP_SHOW_KEY, MATCH_WHAT_IS, PERIOD_LIMITS, RESULT_MAX, VENUE_KEY, candidateRow, lastUndoable, lineupBody, lineupDraft, lineupLineWords, lineupReason,
    logTaps, makeTap, matchActions, matchAnswer, matchFacts, meetTime, mergedTaps, nextPeriod, periodName, periodNow, pickedOf, playerRow, positionChoices,
    resultBody, resultTextOk, scoreOf, scorerState, setLine, sportRulesOf, squadCountLine, squadOrder, squadReason, startersLine, tapButtons, tapLabel,
    tapWords, togglePick, type LineupLine, type TapButton,
} from '../../utils/teamMatchView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';

interface TeamMatchScreenProps {
    eventID?: number;
    date?: string;
    /** From an alert (match_called, match_result: its RefID). */
    teamMatchID?: number;
    onClose: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The page's inner levels. */
type Level =
    | 'details' | 'squad' | 'lineup' | 'lineup-show' | `line-${number}` | 'call' | 'live' | 'end' | 'undo' | 'discard'
    | `pick-${string}` | 'sub-out' | `sub-in-${number}` | 'result' | 'report';

/**
 * UTAKMICA (Termin › Utakmica, /utakmica/<event>/<day>; PLAN §4.24; task 79): one match of a team -- the opponent, home or away, the
 * competition, the gathering time, the result. THE COACH (the board, a coach of the event's groups: the API's `my.Picker`) picks
 * **Sastav** from those who answered "Dolazim" (a certificate expired or missing blocks where the sport asks: the icons are ONE logged
 * look per opening of the pick, never on a socket event), sends **Pošalji poziv** (the gathering time to the players and their
 * parents), makes **Postava** by sport (positions, numbers, the bench; when the players see it), types **Rezultat rukom** and shares
 * **Podijeli izvještaj** (names only with the consent, else the shirt number). ONE SCORER (`my.Scorer`) taps goals, cards,
 * substitutions and periods on **Zapisnik uživo**, with undo: THE TAPS WAIT ON THE PHONE with no signal (utils/teamMatchOutbox.ts)
 * and go in order; the families see the result live (`match:changed` reads the match again). The procs decide again.
 */
export default function TeamMatchScreen({ eventID: eventProp, date: dateProp, teamMatchID, onClose, onOpenWhatIs, onOpenHelp }: TeamMatchScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const svc = useTeamMatchesService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<TeamMatchDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [fromCache, setFromCache] = useState(false);
    const [levels, setLevels] = useState<Level[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [picked, setPicked] = useState<number[]>([]);
    const [lines, setLines] = useState<LineupLine[]>([]);
    const [show, setShow] = useState<TeamMatchLineupShow>('manual');
    const [venue, setVenue] = useState<TeamMatchVenue>('home');
    const [competition, setCompetition] = useState('');
    const [periods, setPeriods] = useState<number | null>(null);
    const [minutes, setMinutes] = useState<number | null>(null);
    const [home, setHome] = useState<number | null>(0);
    const [away, setAway] = useState<number | null>(0);
    const [resultText, setResultText] = useState('');
    const [report, setReport] = useState<string | null>(null);

    const eventID = data ? Number(data.match.EventID) : Number(eventProp ?? 0);
    const date = data ? data.match.OccurDate.slice(0, 10) : (dateProp ?? '');
    const key = eventID && date ? matchKey(eventID, date) : '';
    const pending = useTeamMatchOutboxStore((s) => (key ? s.matches[key] : undefined));
    const remember = useTeamMatchOutboxStore((s) => s.remember);
    const addTap = useTeamMatchOutboxStore((s) => s.add);
    const discard = useTeamMatchOutboxStore((s) => s.discard);

    const load = useCallback(async () => {
        const r = eventProp && dateProp ? await svc.get(eventProp, dateProp) : await svc.byID(Number(teamMatchID ?? 0));
        if (r.success && r.data) {
            setData(r.data); setLoadError(null); setFromCache(false);
            remember(matchKey(Number(r.data.match.EventID), r.data.match.OccurDate.slice(0, 10)), r.data);
            return;
        }
        const cache = useTeamMatchOutboxStore.getState().cache;
        const kept = r.unreachable ? (eventProp && dateProp ? cache[matchKey(eventProp, dateProp)]
            : Object.values(cache).find((c) => Number(c.detail.match.TeamMatchID) === Number(teamMatchID))) : undefined;
        if (kept) { setData(kept.detail); setFromCache(true); setLoadError(null); } else setLoadError(r.error ?? t('match.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventProp, dateProp, teamMatchID]);
    useEffect(() => { void load(); }, [load, bump]);
    const { flush } = useTeamMatchOutbox(() => { void load(); });

    const inLive = levels.includes('live');
    useHoldRestart(inLive);
    // ONE logged look per opening of Sastav (task 20's rule): the source is null while the pick is closed.
    const { icons } = useMedicalIcons(levels.includes('squad') && eventID && date ? { eventID, date } : null);
    const medical = useMemo(() => new Map([...(icons?.entries() ?? [])].map(([id, row]) => [id, String(row.Status)])), [icons]);

    const push = (l: Level) => { setError(null); setNote(null); setLevels((x) => [...x, l]); };
    const back = () => { setError(null); setLevels((x) => x.slice(0, -1)); };
    const backTo = (l: Level) => setLevels((x) => (x.includes(l) ? x.slice(0, x.indexOf(l) + 1) : x));
    const run = async (call: () => Promise<{ success: boolean; error?: string | null }>, after: () => void = () => setLevels([])) => {
        if (busy) return false;
        setBusy(true); setError(null);
        const r = await call();
        setBusy(false);
        if (!r.success) { setError(r.error ?? t('match.failed')); return false; }
        after();
        void load();
        return true;
    };

    const sport = sportRulesOf(data?.match.SportCode);
    const taps = useMemo(() => mergedTaps(data?.events ?? [], pending?.taps ?? []), [data, pending]);
    const names = useMemo(() => new Map((data?.players ?? []).map((p) => [Number(p.MemberID), `${p.Name} ${p.Surname}`.trim()])), [data]);
    const actions = data ? matchActions(data) : [];
    const answer = data ? matchAnswer(data, t, lang) : null;
    const scorer = data ? scorerState(data) : 'none';
    const squadIDs = (data?.players ?? []).map((p) => Number(p.MemberID));

    const header = (onBack: () => void, title = t('match.title')) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const errorLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const goodLine = (e: string | null, testID: string) => (e ? (
        <Text style={[styles.note, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID={testID}>{e}</Text>
    ) : null);
    const question = (q: string) => <Text style={styles.question} accessibilityRole="header">{q}</Text>;
    const lineText = (s: string) => <Text style={styles.line}>{s}</Text>;

    // ── the taps ──
    const tap = (what: Parameters<typeof makeTap>[5]) => {
        if (!data || !key) return;
        addTap({ key, eventID, date }, makeTap(sport, data.match, taps, newClientID(), Date.now(), what));
        void flush();
    };
    const takeOver = () => { if (!key) return; addTap({ key, eventID, date }, null, 1); void flush(); };
    const tapPressed = (b: TapButton) => {
        if (b.kind === 'sub') { push('sub-out'); return; }
        if (b.side === 'them') { tap({ kind: b.kind, side: 'them', points: b.points }); return; }
        push(`pick-${b.key}`);
    };

    const openSquad = () => { if (data) { setPicked(pickedOf(data.candidates)); push('squad'); } };
    const openLineup = () => { if (data) { setLines(lineupDraft(data.players)); setShow(data.match.LineupShow ?? 'manual'); push('lineup'); } };
    const openDetails = () => {
        if (!data) return;
        setVenue(data.match.Venue ?? 'home'); setCompetition(data.match.Competition ?? '');
        setPeriods(Number(data.match.Periods)); setMinutes(Number(data.match.PeriodMinutes)); push('details');
    };
    const openResult = () => {
        if (!data) return;
        const m = data.match;
        const our = m.OurScore ?? 0; const their = m.TheirScore ?? 0;
        setHome(m.Venue === 'away' ? their : our); setAway(m.Venue === 'away' ? our : their); setResultText(m.ScoreText ?? ''); push('result');
    };
    const openReport = async () => {
        setReport(null); push('report');
        const r = await svc.report(eventID, date, lang);
        if (r.success && r.data) setReport(r.data.text); else setError(r.error ?? t('match.failed'));
    };

    const rowOf = (a: string): React.ReactNode => {
        if (!data) return null;
        switch (a) {
            case 'details': return <Row key={a} title={t('match.details')} value={t(VENUE_KEY[data.match.Venue] ?? VENUE_KEY.home)} line={data.match.Competition || null} onPress={openDetails} testID="match-details" />;
            case 'squad': return <Row key={a} title={t('match.squad')} value={String(data.players.length)} line={data.match.SquadSentAt ? t('match.called') : t('match.notCalled')} onPress={openSquad} testID="match-squad" />;
            case 'lineup': return <Row key={a} title={t('match.lineup')} value={t(LINEUP_SHOW_KEY[data.match.LineupShow] ?? LINEUP_SHOW_KEY.manual)} onPress={openLineup} testID="match-lineup" />;
            case 'call': return <Row key={a} title={data.match.SquadSentAt ? t('match.callAgain') : t('match.call')} line={t('match.callLine')} onPress={() => push('call')} testID="match-call" />;
            case 'live': return <Row key={a} title={t('match.live')} line={scorer === 'takeOver' ? t('match.takeOverLine', { name: data.match.ScorerName }) : t('match.liveRowLine')} onPress={() => push('live')} testID="match-live" />;
            case 'result': return <Row key={a} title={t('match.resultByHand')} line={data.match.ScoreSource === 'hand' ? t('match.resultManual') : null} onPress={openResult} testID="match-result" />;
            case 'report': return <Row key={a} title={t('match.report')} line={t('match.reportLine')} onPress={() => { void openReport(); }} testID="match-report" />;
        }
        return null;
    };

    const log = data ? logTaps(taps) : [];
    const mainLevel = (
        <View style={styles.container}>
            <Page header={header(onClose)} refreshing={false} onRefresh={() => void load()} testID="match-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="match-load-error" /> : null}
                {data && answer ? (
                    <>
                        <PageAnswer value={answer.value} tone={answer.tone ? { kind: answer.tone, word: answer.value } : null} line={answer.line} testID="match-answer" />
                        {fromCache ? lineText(t('match.fromCache')) : null}
                        <Facts items={matchFacts(data, t, lang)} testID="match-facts" />
                        {actions.map(rowOf)}
                        {data.players.length > 0 && Number(data.match.SquadVisible) === 1 ? (
                            <>
                                {question(t('match.squadTitle', { n: data.players.length }))}
                                <Facts items={squadOrder(data.players, sport).map((p) => {
                                    const r = playerRow(p, sport, t);
                                    return [r.title, [r.value, r.line].filter(Boolean).join(' · ') || '—', Number(p.Mine) === 1 ? 'good' : null, `match-player-${String(p.MemberID)}`] as const;
                                })} testID="match-squad-list" />
                                {Number(data.match.LineupVisible) !== 1 && Number(data.my.Picker) !== 1 ? lineText(t('match.lineupLater')) : null}
                            </>
                        ) : null}
                        {log.length > 0 ? (
                            <>
                                {question(t('match.logTitle'))}
                                <Facts items={log.slice(0, 30).map((x, i) => [String(log.length - i), tapWords(x, names, sport, Number(data.match.Periods), t)] as const)} testID="match-log" />
                            </>
                        ) : null}
                        {goodLine(levels.length === 0 ? note : null, 'match-note')}
                        {errorLine(error, 'match-error')}
                        <WhatIsRow name="match.title" texts={[...MATCH_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="match-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const pairs = <T,>(xs: readonly T[]): T[][] => xs.reduce<T[][]>((acc, x, i) => (i % 2 ? (acc[acc.length - 1].push(x), acc) : [...acc, [x]]), []);

    const renderLevel = (l: Level): React.ReactNode => {
        if (!data) return null;
        const m = data.match;
        if (l === 'details') {
            const minutesOn = sport.score !== 'sets';
            return (
                <Page header={header(back, t('match.details'))} testID="match-details-page"
                    bottom={<BottomButton label={t('match.save')} busy={busy}
                        onPress={() => { void run(() => svc.save(eventID, { Date: date, Venue: venue, Competition: competition.trim(), ...(periods ? { Periods: periods } : {}), ...(minutesOn && minutes ? { PeriodMinutes: minutes } : {}) })); }}
                        testID="match-details-save" />}>
                    {question(t('match.venueQuestion'))}
                    <Segment options={[[TEAM_MATCH_VENUES[0], t(VENUE_KEY.home)], [TEAM_MATCH_VENUES[1], t(VENUE_KEY.away)], [TEAM_MATCH_VENUES[2], t(VENUE_KEY.neutral)]]}
                        value={venue} onChange={setVenue} label={t('match.venueQuestion')} testID="match-venue" />
                    {question(t('match.competitionQuestion'))}
                    <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={competition} onChangeText={setCompetition} maxLength={80}
                        placeholder={t('match.competitionPlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('match.competitionQuestion')} testID="match-competition" />
                    {question(sport.score === 'sets' ? t('match.setsQuestion') : t('match.periodsQuestion'))}
                    {sport.score === 'sets' ? (
                        <View style={[styles.pair, { gap: sizes.gap }]}>
                            {[3, 5].map((n) => <Choice key={n} half label={t('match.setsLine', { n: Math.ceil(n / 2) })} chosen={periods === n} onPress={() => setPeriods(n)} testID={`match-sets-${String(n)}`} />)}
                        </View>
                    ) : (
                        <>
                            <Stepper value={periods} onChange={setPeriods} min={PERIOD_LIMITS.countMin} max={PERIOD_LIMITS.countMax} label={t('match.periodsCount')} testID="match-periods" />
                            <Stepper value={minutes} onChange={setMinutes} min={PERIOD_LIMITS.minutesMin} max={PERIOD_LIMITS.minutesMax} unit={t('match.min')} label={t('match.periodMinutes')} testID="match-minutes" />
                        </>
                    )}
                    {errorLine(error, 'match-details-error')}
                </Page>
            );
        }
        if (l === 'squad') {
            const why = squadReason(sport, Number(m.RsvpOn) === 1, data.candidates, medical, picked, t);
            return (
                <Page header={header(back, t('match.squad'))} testID="match-squad-page"
                    bottom={<BottomButton label={t('match.saveSquad')} busy={busy} disabled={!!why} reason={why}
                        onPress={() => { void run(() => svc.squad(eventID, date, picked), () => back()); }} testID="match-squad-save" />}>
                    {question(t('match.squadQuestion'))}
                    {lineText(squadCountLine(picked.length, sport, t))}
                    {data.candidates.length === 0 ? lineText(t('match.noCandidates')) : null}
                    {data.candidates.map((c) => {
                        const r = candidateRow(c, icons ? (medical.get(Number(c.MemberID)) ?? 'missing') : undefined, sport, Number(m.RsvpOn) === 1, t);
                        const on = picked.includes(Number(c.MemberID));
                        return (
                            <Row key={c.MemberID} title={r.title} line={r.line} wrap chosen={on} valueTone={r.tone} disabled={r.blocked && !on}
                                onPress={() => setPicked((x) => togglePick(x, Number(c.MemberID)))} testID={`match-candidate-${String(c.MemberID)}`} />
                        );
                    })}
                    {lineText(t('match.squadMedicalLine'))}
                    {errorLine(error, 'match-squad-error')}
                </Page>
            );
        }
        if (l === 'lineup') {
            const why = lineupReason(sport, squadIDs, lines, show, t);
            return (
                <Page header={header(back, t('match.lineup'))} testID="match-lineup-page"
                    bottom={<BottomButton label={t('match.saveLineup')} busy={busy} disabled={!!why} reason={why}
                        onPress={() => { void run(() => svc.lineup(eventID, date, lineupBody(lines), show), () => back()); }} testID="match-lineup-save" />}>
                    {question(t('match.lineupQuestion'))}
                    {lineText(startersLine(sport, lines, t))}
                    {squadOrder(data.players, sport).map((p) => {
                        const line = lines.find((x) => x.MemberID === Number(p.MemberID));
                        return line ? (
                            <Row key={p.MemberID} title={`${p.Name} ${p.Surname}`.trim()} line={lineupLineWords(line, sport, t) || t('match.lineEmpty')} wrap
                                onPress={() => push(`line-${Number(p.MemberID)}`)} testID={`match-line-${String(p.MemberID)}`} />
                        ) : null;
                    })}
                    <Row title={t('match.showQuestion')} value={t(LINEUP_SHOW_KEY[show])} onPress={() => push('lineup-show')} testID="match-show" />
                    {errorLine(error, 'match-lineup-error')}
                </Page>
            );
        }
        if (l === 'lineup-show') {
            return (
                <Page header={header(back, t('match.lineup'))} testID="match-show-page">
                    {question(t('match.showQuestion'))}
                    {TEAM_MATCH_LINEUP_SHOW.map((s) => (
                        <Choice key={s} label={t(LINEUP_SHOW_KEY[s])} line={t(`${LINEUP_SHOW_KEY[s]}Line`, { meet: meetTime(m.StartLocal, m.MeetMinutes) || '—' })} chosen={show === s}
                            onPress={() => { setShow(s); back(); }} testID={`match-show-${s}`} />
                    ))}
                </Page>
            );
        }
        if (l.startsWith('line-')) {
            const id = Number(l.slice(5));
            const line = lines.find((x) => x.MemberID === id);
            const p = data.players.find((x) => Number(x.MemberID) === id);
            if (!line || !p) return null;
            return (
                <Page header={header(back, `${p.Name} ${p.Surname}`.trim())} testID="match-line-page"
                    bottom={<BottomButton label={t('match.done')} onPress={back} testID="match-line-done" />}>
                    <Segment options={[[1, t('match.starter')], [0, t('match.bench')]]} value={Number(line.Starter) === 1 ? 1 : 0}
                        onChange={(v) => setLines((x) => setLine(x, id, { Starter: v }))} label={t('match.starterQuestion')} testID="match-line-starter" />
                    {sport.positions.length > 0 ? question(t('match.positionQuestion')) : null}
                    {sport.positions.length > 0 ? pairs(positionChoices(sport)).map((row, i) => (
                        <View key={i} style={[styles.pair, { gap: sizes.gap }]}>
                            {row.map((pos) => (
                                <Choice key={pos || 'none'} half label={pos ? t(`match.position.${pos}`) : t('match.positionNone')} chosen={line.Position === pos}
                                    onPress={() => setLines((x) => setLine(x, id, { Position: pos }))} testID={`match-position-${pos || 'none'}`} />
                            ))}
                        </View>
                    )) : null}
                    {question(t('match.numberQuestion'))}
                    <Stepper value={line.ShirtNo} onChange={(v) => setLines((x) => setLine(x, id, { ShirtNo: v }))} min={sport.numberMin} max={sport.numberMax}
                        off="below" offLabel={t('match.noNumber')} label={t('match.numberQuestion')} testID="match-line-number" />
                    <Row title={t('match.captain')} toggle={{ on: Number(line.Captain) === 1, onChange: (on) => setLines((x) => setLine(x, id, { Captain: on ? 1 : 0 })) }} testID="match-line-captain" />
                </Page>
            );
        }
        if (l === 'call') {
            return (
                <Ask header={{ title: t('match.call'), back: { label: t('common.back'), onPress: back } }} question={t('match.callQuestion')}
                    body={t('match.callBody', { n: data.players.length, meet: meetTime(m.StartLocal, m.MeetMinutes) || m.StartLocal.slice(11, 16) })}
                    actions={[
                        { label: t('common.cancel'), look: 'secondary', onPress: back },
                        { label: t('match.callSend'), busy, onPress: () => { void run(() => svc.call(eventID, date).then((r) => { if (r.success && r.data) setNote(t('match.calledNote', { n: r.data.Told })); return r; }), () => back()); } },
                    ]} error={error} testID="match-call-ask" />
            );
        }
        if (l === 'end') {
            return (
                <Ask header={{ title: t('match.live'), back: { label: t('common.back'), onPress: back } }} question={t('match.endQuestion')} body={t('match.endBody')}
                    actions={[
                        { label: t('common.cancel'), look: 'secondary', onPress: back },
                        { label: t('match.endSend'), onPress: () => { tap({ kind: 'end' }); back(); } },
                    ]} testID="match-end-ask" />
            );
        }
        if (l === 'undo') {
            const last = lastUndoable(taps);
            return (
                <Ask header={{ title: t('match.live'), back: { label: t('common.back'), onPress: back } }} question={t('match.undoQuestion')}
                    body={last ? tapWords(last, names, sport, Number(m.Periods), t) : null}
                    actions={[
                        { label: t('common.cancel'), look: 'secondary', onPress: back },
                        { label: t('match.undo'), look: 'danger', disabled: !last, onPress: () => { if (last) tap({ kind: 'undo', undoes: last.ClientID }); back(); } },
                    ]} testID="match-undo-ask" />
            );
        }
        if (l === 'discard') {
            return (
                <Ask header={{ title: t('match.live'), back: { label: t('common.back'), onPress: back } }} question={t('match.discardQuestion')} body={pending?.failed ?? null}
                    actions={[
                        { label: t('common.cancel'), look: 'secondary', onPress: back },
                        { label: t('match.discard'), look: 'danger', onPress: () => { if (key) discard(key); back(); } },
                    ]} testID="match-discard-ask" />
            );
        }
        if (l.startsWith('pick-') || l === 'sub-out' || l.startsWith('sub-in-')) {
            const isSub = l === 'sub-out' || l.startsWith('sub-in-');
            const outID = l.startsWith('sub-in-') ? Number(l.slice(7)) : 0;
            const b = isSub ? null : tapButtons(sport).find((x) => x.key === l.slice(5)) ?? null;
            const scoring = !!b && (b.kind === 'goal' || b.kind === 'point');
            const title = isSub ? t(l === 'sub-out' ? 'match.subOutQuestion' : 'match.subInQuestion') : t('match.whoQuestion', { what: b ? tapLabel(b, sport, t) : '' });
            const choose = (memberID: number | null) => {
                if (l === 'sub-out') { push(`sub-in-${Number(memberID)}`); return; }
                if (isSub) tap({ kind: 'sub', memberID: outID, inMemberID: memberID });
                else if (b) tap({ kind: b.kind, side: 'us', points: b.points, memberID });
                backTo('live');
            };
            return (
                <Page header={header(back, t('match.live'))} testID="match-pick-page">
                    {question(title)}
                    {squadOrder(data.players, sport).filter((p) => Number(p.MemberID) !== outID).map((p) => {
                        const r = playerRow(p, sport, t);
                        return <Choice key={p.MemberID} label={`${r.value ? `${r.value} ` : ''}${r.title}`} onPress={() => choose(Number(p.MemberID))} testID={`match-pick-${String(p.MemberID)}`} />;
                    })}
                    {scoring ? <Choice label={t('match.unknownScorer')} line={t('match.unknownScorerLine')} onPress={() => choose(null)} testID="match-pick-none" /> : null}
                </Page>
            );
        }
        if (l === 'live') {
            const now = periodNow(taps);
            const score = scoreOf(sport, taps);
            const next = nextPeriod(sport, m, taps);
            const our = m.Venue === 'away' ? score.their : score.our;
            const their = m.Venue === 'away' ? score.our : score.their;
            const waiting = pending ? pending.taps.length : 0;
            const canTap = scorer === 'tap' && !now.ended;
            const periodWord = now.period > 0 ? periodName(sport, Number(m.Periods), now.period, t) : '';
            const bottom = scorer === 'takeOver' && !pending?.takeOver
                ? <BottomButton label={t('match.takeOver')} onPress={takeOver} testID="match-take-over" />
                : canTap && next !== null
                    ? <BottomButton label={t('match.periodStart', { period: periodName(sport, Number(m.Periods), next, t) })} onPress={() => tap({ kind: 'period_start', period: next })} testID="match-period-start" />
                    : canTap && now.running
                        ? <BottomButton label={t('match.periodEnd', { period: periodWord })} look="secondary" onPress={() => tap({ kind: 'period_end', period: now.period })} testID="match-period-end" />
                        : null;
            return (
                <Page header={header(back, t('match.live'))} bottom={bottom} testID="match-live-page">
                    <PageAnswer value={`${String(our)}:${String(their)}`} line={[score.text, periodWord ? `${periodWord}${now.running ? '' : ` · ${t('match.paused')}`}` : t('match.notStarted'), now.ended ? t('match.status.finished') : ''].filter(Boolean).join(' · ')}
                        tone={now.ended ? { kind: 'good', word: t('match.status.finished') } : null} testID="match-live-answer" />
                    {waiting > 0 && !pending?.failed ? lineText(t('match.waiting', { n: waiting })) : null}
                    {pending?.failed ? <Row title={pending.failed} line={t('match.discardLine')} wrap valueTone="bad" onPress={() => push('discard')} testID="match-failed" /> : null}
                    {scorer === 'takeOver' ? lineText(t('match.takeOverLine', { name: m.ScorerName })) : null}
                    {canTap ? pairs(tapButtons(sport)).map((row, i) => (
                        <View key={i} style={[styles.pair, { gap: sizes.gap }]}>
                            {row.map((b) => <Choice key={b.key} half label={tapLabel(b, sport, t)} onPress={() => tapPressed(b)} testID={`match-tap-${b.key}`} />)}
                        </View>
                    )) : null}
                    {canTap && lastUndoable(taps) ? <Row title={t('match.undoLast')} line={tapWords(lastUndoable(taps)!, names, sport, Number(m.Periods), t)} wrap onPress={() => push('undo')} testID="match-undo" /> : null}
                    {canTap && now.period > 0 && !now.running ? <Row title={t('match.endSend')} danger onPress={() => push('end')} testID="match-end" /> : null}
                    {logTaps(taps).length > 0 ? (
                        <Facts items={logTaps(taps).slice(0, 40).map((x, i, all) => [String(all.length - i), tapWords(x, names, sport, Number(m.Periods), t)] as const)} testID="match-live-log" />
                    ) : null}
                </Page>
            );
        }
        if (l === 'result') {
            const ok = resultTextOk(resultText);
            return (
                <Page header={header(back, t('match.resultByHand'))} testID="match-result-page"
                    bottom={<BottomButton label={t('match.save')} busy={busy} disabled={!ok || home === null || away === null} reason={ok ? null : t('match.resultTextBad')}
                        onPress={() => { void run(() => svc.result(eventID, resultBody(date, m.Venue, home ?? 0, away ?? 0, resultText))); }} testID="match-result-save" />}>
                    {question(t('match.resultQuestion'))}
                    <Stepper value={home} onChange={setHome} min={0} max={RESULT_MAX} label={t('match.homeScore', { team: m.Venue === 'away' ? m.Opponent : m.ClubName })} testID="match-result-home" />
                    <Stepper value={away} onChange={setAway} min={0} max={RESULT_MAX} label={t('match.awayScore', { team: m.Venue === 'away' ? m.ClubName : m.Opponent })} testID="match-result-away" />
                    {lineText(t('match.resultOrder', { home: m.Venue === 'away' ? m.Opponent : m.ClubName, away: m.Venue === 'away' ? m.ClubName : m.Opponent }))}
                    <TextInput style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={resultText} onChangeText={setResultText} maxLength={60}
                        placeholder={t('match.resultTextPlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('match.resultTextLabel')} testID="match-result-text" />
                    {m.ScoreSource === 'hand' ? (
                        <Row title={t('match.resultClear')} line={t('match.resultClearLine')} wrap
                            onPress={() => { void run(() => svc.result(eventID, { Date: date, Clear: 1 })); }} testID="match-result-clear" />
                    ) : null}
                    {errorLine(error, 'match-result-error')}
                </Page>
            );
        }
        if (l === 'report') {
            return (
                <Page header={header(back, t('match.report'))} testID="match-report-page"
                    bottom={report ? <BottomButton label={t('match.share')} onPress={() => { void Share.share({ message: report }).catch(() => undefined); }} testID="match-report-share" /> : null}>
                    {report === null && !error ? <ActivityIndicator style={styles.loading} /> : null}
                    {report ? <Text style={styles.report} selectable testID="match-report-text">{report}</Text> : null}
                    {report ? <Row title={t('match.copy')} onPress={() => { void Clipboard.setStringAsync(report).then(() => setNote(t('match.copied'))); }} testID="match-report-copy" /> : null}
                    {goodLine(note, 'match-report-note')}
                    {lineText(t('match.reportPrivacy', { n: m.StatsMinAge || 12 }))}
                    {errorLine(error, 'match-report-error')}
                </Page>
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
        <View style={styles.container} testID="match-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 79: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    pair: { flexDirection: 'row' },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    note: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '600', marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    report: {
        fontSize: FONTS.body, lineHeight: 22, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small, padding: spacing.lg,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong,
    },
    input: {
        alignSelf: 'stretch', fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
});
