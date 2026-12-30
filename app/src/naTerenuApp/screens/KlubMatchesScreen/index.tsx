import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTeamMatchesService, type ClubTeamMatchesAnswer, type TeamStatsAnswer } from '@library/services/teamMatchesService';

import type { HelpArticleID } from '../../assets/helpContent';
import { Choice } from '../../components/Choice';
import { Facts } from '../../components/Facts';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { WhatIsRow } from '../../components/WhatIsRow';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { activeClubOf, useClubsStore } from '../../stores/useClubsStore';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { dateLocale } from '../../utils/dateLocale';
import { localNow } from '../../utils/ladderView';
import { MATCHES_WHAT_IS, addDays, clubMatchRow, clubMatchesSplit, recordLine, scorersNote, sportRulesOf, statRow } from '../../utils/teamMatchView';
import type { WhatIsParams } from '../../utils/whatIsView';

interface KlubMatchesScreenProps {
    onClose: () => void;
    onOpenMatch: (eventID: number, date: string) => void;
    onOpenClubs: () => void;
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

type Level = 'groups' | 'season';

/**
 * "KLUB" ☰ › UTAKMICE (/klub/utakmice; PLAN §4.24; task 79; the feature `matches`): the active club's matches -- the next ones first,
 * then the played ones with their results -- each opening its page (Utakmica), and **Sezona momčadi**: a team's record and every
 * player's appearances, minutes, goals and cards (the goals of a child under the club's age limit never shown; the scorers' list only
 * those at or over it: the API sends only them). The fixtures' import and the season's CSV are the console's.
 */
export default function KlubMatchesScreen({ onClose, onOpenMatch, onOpenClubs, onOpenWhatIs, onOpenHelp }: KlubMatchesScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const svc = useTeamMatchesService();
    const bump = useRealtimeStore((s) => s.bumpCounter);
    const club = useClubsStore((s) => activeClubOf(s));
    const clubID = club ? Number(club.ClubID) : 0;
    const lang: 'hr' | 'en' = dateLocale().startsWith('en') ? 'en' : 'hr';
    const today = localNow().slice(0, 10);

    const [data, setData] = useState<ClubTeamMatchesAnswer | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [groupID, setGroupID] = useState(0);
    const [season, setSeason] = useState<TeamStatsAnswer | null>(null);
    const [seasonError, setSeasonError] = useState<string | null>(null);
    const [levels, setLevels] = useState<Level[]>([]);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.club(clubID, addDays(today, -90), addDays(today, 180));
        if (r.success && r.data) { setData(r.data); setLoadError(null); } else setLoadError(r.error ?? t('match.loadFailed'));
        // svc is a fresh object every render; the call never changes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, today]);
    const loadSeason = useCallback(async (id: number) => {
        if (!id || !clubID) return;
        const r = await svc.stats(clubID, id);
        if (r.success && r.data) { setSeason(r.data); setSeasonError(null); } else setSeasonError(r.error ?? t('match.loadFailed'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load, bump]);
    useEffect(() => { void loadSeason(groupID); }, [groupID, loadSeason, bump]);

    const push = (l: Level) => setLevels((x) => [...x, l]);
    const back = () => setLevels((x) => x.slice(0, -1));
    const groups = data ? data.groups.filter((g) => Number(g.Mine) === 1) : [];
    const openSeason = (id: number) => { if (id !== groupID) { setSeason(null); setGroupID(id); } push('season'); };
    const openSeasons = () => { if (groups.length === 1) openSeason(Number(groups[0].GroupID)); else push('groups'); };

    const header = (title: string, onBack: () => void) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: onBack }} />;
    const heading = (s: string) => <Text style={styles.heading} accessibilityRole="header">{s}</Text>;
    const split = data ? clubMatchesSplit(data.matches, today) : { next: [], last: [] };
    const row = (m: ClubTeamMatchesAnswer['matches'][number]) => {
        const r = clubMatchRow(m, t, lang);
        return <Row key={`${String(m.EventID)}-${m.OccurDate}`} title={r.title} line={r.line} value={r.value || null} valueTone={r.tone} wrap
            onPress={() => onOpenMatch(Number(m.EventID), m.OccurDate.slice(0, 10))} testID={`klub-matches-row-${String(m.EventID)}-${m.OccurDate.slice(0, 10)}`} />;
    };

    const mainLevel = (
        <View style={styles.container}>
            <Page header={<>{header(t('match.klubTitle'), onClose)}<KlubBar onOpenClubs={onOpenClubs} /></>} refreshing={false} onRefresh={() => void load()} testID="klub-matches-page">
                {!data && !loadError ? <ActivityIndicator style={styles.loading} /> : null}
                {loadError ? <Row title={loadError} line={t('schedule.retry')} wrap onPress={() => void load()} testID="klub-matches-load-error" /> : null}
                {data ? (
                    <>
                        <PageAnswer value={String(split.next.length)} line={split.next.length ? t('match.klubNext', { n: split.next.length }) : t('match.klubNone')} testID="klub-matches-answer" />
                        {groups.length > 0 ? <Row title={t('match.season')} line={groups.length === 1 ? groups[0].Name : t('match.seasonGroups', { n: groups.length })} onPress={openSeasons} testID="klub-matches-season" /> : null}
                        {split.next.length > 0 ? heading(t('match.klubNextTitle')) : null}
                        {split.next.map(row)}
                        {split.last.length > 0 ? heading(t('match.klubLastTitle')) : null}
                        {split.last.slice(0, 30).map(row)}
                        <Text style={styles.line}>{t('match.klubConsole')}</Text>
                        <WhatIsRow name="match.klubTitle" texts={[...MATCHES_WHAT_IS]} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="klub-matches-what-is" />
                    </>
                ) : null}
            </Page>
        </View>
    );

    const renderLevel = (l: Level): React.ReactNode => {
        if (l === 'groups') {
            return (
                <Page header={header(t('match.season'), back)} testID="klub-matches-groups-page">
                    {heading(t('match.groupQuestion'))}
                    {groups.map((g) => <Choice key={g.GroupID} label={g.Name} chosen={Number(g.GroupID) === groupID} onPress={() => openSeason(Number(g.GroupID))} testID={`klub-matches-group-${String(g.GroupID)}`} />)}
                </Page>
            );
        }
        const sport = sportRulesOf(season?.group.SportCode);
        return (
            <Page header={header(season ? `${season.group.Name} · ${season.group.SeasonName}` : t('match.season'), back)} refreshing={false} onRefresh={() => void loadSeason(groupID)} testID="klub-matches-season-page">
                {!season && !seasonError ? <ActivityIndicator style={styles.loading} /> : null}
                {seasonError ? <Row title={seasonError} line={t('schedule.retry')} wrap onPress={() => void loadSeason(groupID)} testID="klub-matches-season-error" /> : null}
                {season ? (
                    <>
                        <PageAnswer value={`${String(season.record.won)}-${String(season.record.drawn)}-${String(season.record.lost)}`} line={recordLine(season.record, t)} testID="klub-matches-record" />
                        {heading(t('match.playersTitle'))}
                        {season.players.length === 0 ? <Text style={styles.line}>{t('match.noPlayers')}</Text> : null}
                        {season.players.length > 0 ? (
                            <Facts items={season.players.map((p) => {
                                const r = statRow(p, sport, t);
                                return [r.title, `${r.value} · ${r.line}`, null, `klub-matches-player-${String(p.MemberID)}`] as const;
                            })} testID="klub-matches-players" />
                        ) : null}
                        {heading(t('match.scorersTitle'))}
                        <Text style={styles.line}>{scorersNote(season.group.StatsMinAge, t)}</Text>
                        {season.scorers.length > 0 ? (
                            <Facts items={season.scorers.map((p) => [`${p.Surname} ${p.Name}`.trim(), String(sport.score === 'points' ? p.points : p.goals)] as const)} testID="klub-matches-scorers" />
                        ) : <Text style={styles.line}>{t('match.noScorers')}</Text>}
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
        <View style={styles.container} testID="klub-matches-screen">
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
    line: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, marginHorizontal: spacing.xs },
    heading: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '700', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
});
