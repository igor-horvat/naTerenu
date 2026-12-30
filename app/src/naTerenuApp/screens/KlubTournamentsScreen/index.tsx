import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTournamentsService, type ClubTournamentsAnswer, type TournamentDetail } from '@library/services/tournamentsService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Choice } from '../../components/Choice';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { ReadOnlyNote } from '../../components/ReadOnlyNote';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { localNow, shortDay } from '../../utils/ladderView';
import {
    KLUB_TOURNAMENTS_WHAT_IS, clubTournamentRow, clubTournamentsAnswer, firstDay, orderOfPlay, roundsByEvent, scheduleRow, tournamentDays,
} from '../../utils/tournamentView';
import type { WhatIsParams } from '../../utils/whatIsView';

interface KlubTournamentsScreenProps {
    onClose: () => void;
    onOpenMatch: (matchID: number) => void;
    onOpenTournament: (tournamentID: number) => void;
    onOpenClubs: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

type Level = { kind: 'day' } | { kind: 'play' };

/**
 * "KLUB" ☰ › TURNIRI (/klub/turniri; PLAN §4.21 steps 4-6; task 74): the active club's tournaments (today's first), then a tournament's
 * ORDER OF PLAY FOR ONE DAY PER COURT -- each court's matches by their time ("ne prije 10:00" where so set), with the score or what each
 * waits for; a match → its page, where the referee (the president, the secretary, a coach) ENTERS THE RESULT FROM THE COURT SIDE and it
 * holds at once (the bracket moves by itself). Dan: › another of the tournament's days. Making a tournament, the draw and putting matches
 * on courts are the console's (srv › Turniri: the PDFs for the notice board too). Nothing here decides: ClubTournamentsGet /
 * TournamentGet do; a coach reads the club's tournaments, a parent is refused (117002).
 */
export default function KlubTournamentsScreen({ onClose, onOpenMatch, onOpenTournament, onOpenClubs, onOpenWhatIs, onOpenHelp }: KlubTournamentsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const svc = useTournamentsService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club ? Number(club.ClubID) : 0;
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';
    const today = localNow().slice(0, 10);

    const [data, setData] = useState<ClubTournamentsAnswer | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [tourID, setTourID] = useState(0);
    const [tour, setTour] = useState<TournamentDetail | null>(null);
    const [tourError, setTourError] = useState<string | null>(null);
    const [day, setDay] = useState('');
    const [levels, setLevels] = useState<Level[]>([]);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.club(clubID);
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('tournament.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    const loadTour = useCallback(async (id: number) => {
        if (!id) return;
        const r = await svc.get(id);
        if (r.success && r.data) { setTour(r.data); setTourError(null); } else setTourError(r.error ?? t('tournament.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load, bump]);
    useEffect(() => { void loadTour(tourID); }, [tourID, loadTour, bump]);

    const push = (l: Level) => setLevels((x) => [...x, l]);
    const back = () => setLevels((x) => x.slice(0, -1));
    const open = (r: ClubTournamentsAnswer['tournaments'][number]) => {
        if (Number(r.TournamentID) !== tourID) { setTour(null); setTourID(Number(r.TournamentID)); }
        setDay(firstDay(tournamentDays(r.StartDate, r.EndDate), today));
        push({ kind: 'play' });
    };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const heading = (s: string) => <Text style={styles.heading} accessibilityRole="header">{s}</Text>;
    const answer = data ? clubTournamentsAnswer(data, t) : null;
    const sorted = data ? [...data.tournaments].sort((a, b) => Number(b.Today) - Number(a.Today)) : [];

    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(t('tournament.klubTitle'), onClose)}<KlubBar onOpenClubs={onOpenClubs} /></>} refreshing={false} onRefresh={() => void load()}
                testID="klub-tournaments-page">
                <ReadOnlyNote feature="tournaments" />
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="klub-tournaments-load-error" /> : null}
                {data && answer ? (
                    <>
                        <PageAnswer value={answer.word} line={answer.line} testID="klub-tournaments-answer" />
                        {sorted.map((r) => {
                            const row = clubTournamentRow(r, t, lang);
                            return <Row key={r.TournamentID} title={row.title} line={row.line} value={row.value} valueTone={row.tone} wrap
                                onPress={() => open(r)} testID={`klub-tournaments-row-${String(r.TournamentID)}`} />;
                        })}
                        <WhatIsRow name="tournament.klubTitle" texts={[...KLUB_TOURNAMENTS_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-tournaments-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const tr = tour && Number(tour.tournament.TournamentID) === tourID ? tour : null;
    const days = tr ? tournamentDays(tr.tournament.StartDate, tr.tournament.EndDate) : [];
    const rounds = tr ? roundsByEvent(tr.events) : new Map<number, number>();
    const courts = tr ? orderOfPlay(tr.schedule, day) : [];
    const matchesToday = courts.reduce((n, c) => n + c.rows.length, 0);

    const renderLevel = (l: Level): React.ReactNode => {
        if (l.kind === 'day') {
            return (
                <Page header={header(tr?.tournament.Name ?? t('tournament.klubTitle'), back)} testID="klub-tournament-day-page">
                    <Text style={styles.question} accessibilityRole="header">{t('tournament.dayQuestion')}</Text>
                    {days.map((x) => (
                        <Choice key={x} label={shortDay(x, lang)} line={x === today ? t('tournament.today') : null} chosen={x === day}
                            onPress={() => { setDay(x); back(); }} testID={`klub-tournament-day-${x}`} />
                    ))}
                </Page>
            );
        }
        return (
            <Page header={header(tr?.tournament.Name ?? t('tournament.klubTitle'), back)} refreshing={false} onRefresh={() => void loadTour(tourID)} testID="klub-tournament-page">
                {!tr && !tourError ? <ActivityIndicator style={styles.loading} /> : null}
                {tourError ? <Row title={tourError} line={t('schedule.retry')} wrap onPress={() => void loadTour(tourID)} testID="klub-tournament-load-error" /> : null}
                {tr ? (
                    <>
                        <PageAnswer value={t('tournament.matchesN', { n: matchesToday })} line={t('tournament.playLine', { day: shortDay(day, lang) })} testID="klub-tournament-answer" />
                        {days.length > 1 ? <Row title={t('tournament.dayRow')} value={shortDay(day, lang)} onPress={() => push({ kind: 'day' })} testID="klub-tournament-day" /> : null}
                        {courts.map((c) => (
                            <View key={c.court || '-'} style={styles.section} testID={`klub-tournament-court-${c.court || 'none'}`}>
                                {heading(c.court || t('tournament.noCourt'))}
                                {c.rows.map((s) => {
                                    const row = scheduleRow(s, rounds.get(Number(s.TournamentEventID)) ?? 0, t);
                                    return <Row key={s.MatchID} title={row.title} line={row.line} value={row.value} valueTone={row.tone} wrap
                                        onPress={() => onOpenMatch(Number(s.MatchID))} testID={`klub-tournament-match-${String(s.MatchID)}`} />;
                                })}
                            </View>
                        ))}
                        {matchesToday === 0 ? <Text style={styles.line} testID="klub-tournament-empty">{t('tournament.playEmpty')}</Text> : null}
                        <Row title={t('tournament.openTournament')} onPress={() => onOpenTournament(tourID)} testID="klub-tournament-open" />
                        <Text style={styles.line}>{t('tournament.consoleLine')}</Text>
                    </>
                ) : null}
            </Page>
        );
    };

    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i + 1 < levels.length ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <View style={styles.container} testID="klub-tournaments-screen">
            <SwipeBackWrapper parent={mainLevel} onBack={back}>
                {levels.length > 0 ? nest(0) : null}
            </SwipeBackWrapper>
        </View>
    );
}

// Task 74: on the one-hand blocks; the fonts at Srednja, every height and gap the blocks' own.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    section: { alignSelf: 'stretch', gap: spacing.sm },
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
