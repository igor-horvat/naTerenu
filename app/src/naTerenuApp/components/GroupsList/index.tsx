import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRealtime } from '@library/providers';
import { useMembersService, bornLabel, type GroupCoach, type GroupsReturn } from '@library/services/membersService';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { useClubsStore, activeClubOf } from '../../stores/useClubsStore';
import { COACH_KIND_KEY } from '../../utils/labels';
import { fullName } from '../../utils/members';
import { coachesOf, groupsEmptyKey, listState } from '../../utils/rosterView';
import { Page } from '../Page';
import { Row } from '../Row';

/**
 * The active club's groups of the current season (GET /clubs/:id/groups; task 08, PLAN §2.2): a coach and a team manager get
 * only their own, the board all -- the API's choice, this list shows what arrived. The page of "Klub" mode's tab Grupe
 * (screens/GroupsTabScreen) and of ☰ › Popis grupe (screens/GroupsScreen), each with its own header.
 * **Task 52 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Grupe, the roster, the member, Članovi"; A.9 items 102-105):
 * "Sezona 2026./2027." the heading; each group a `Row` ("U11" · "Nogomet · godište 2015. · Igralište" and its coaches ·
 * "Članova: 14" its value, "neaktivna" IN WORDS under it where the opacity alone said so) -> the roster (`group-row-<id>` kept);
 * the empty texts as before; a failed read a "Pokušajte ponovno" row (it was a sentence with no button). Read on opening, on a
 * pull and on the socket's `club:changed`, as before.
 */
export function GroupsList({ header, inTab, onOpenGroup }: { header: React.ReactNode; inTab?: boolean; onOpenGroup: (groupID: number) => void }) {
    const { t } = useTranslation('app');
    const own = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const api = useMembersService();
    const realtime = useRealtime();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? null);
    const [data, setData] = useState<GroupsReturn | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        const res = await api.groups(clubID);
        if (res.success && res.data) { setData(res.data); setError(null); }
        else setError(res.error ?? t('groups.loadFailed'));
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, t]);

    useEffect(() => { setData(null); setError(null); void load(); }, [load]);
    // A group, a coach or a member changed in this club: the counts and the names read again.
    useEffect(() => realtime.on('club:changed', (p) => {
        if (Number((p as { ClubID?: number } | null)?.ClubID) === clubID) void load();
    }), [realtime, clubID, load]);

    const coachLine = (list: GroupCoach[]): string => list
        .map((c) => `${fullName(c)} (${t(COACH_KIND_KEY[c.Role === 'team_manager' ? 'team_manager' : c.Kind] ?? 'app:coachKind.main')})`)
        .join(', ');

    const my = data?.my ?? null;
    const onBoard = !!my && (my.IsPresident === 1 || my.IsSecretary === 1 || my.IsTreasurer === 1);
    const groups = data?.groups ?? [];
    const state = listState(data ? groups : null, error);
    const retry = () => { setError(null); void load(); };

    return (
        <Page header={header} inTab={inTab} refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} testID="groups-screen">
            {state === 'loading' ? <ActivityIndicator style={own.loading} /> : null}
            {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={retry} testID="groups-error" /> : null}
            {data?.season ? <Text style={own.heading} accessibilityRole="header" testID="groups-season">{t('groups.season', { name: data.season.Name })}</Text> : null}
            {data && state === 'empty' ? <Text style={own.empty} testID="groups-empty">{t(groupsEmptyKey(!!data.season, onBoard))}</Text> : null}
            {groups.length > 0 ? (
                <View style={[own.group, { gap: sizes.gap }]}>
                    {groups.map((g) => {
                        const coaches = coachesOf(data?.coaches, g.GroupID);
                        const born = bornLabel(g.BornFrom, g.BornTo);
                        const facts = [g.Sport, born ? t('groups.born', { years: born }) : '', g.PlaceName].filter(Boolean).join(' · ');
                        const line = [facts, coaches.length > 0 ? coachLine(coaches) : t('groups.noCoach')].filter(Boolean).join('\n');
                        return (
                            <Row key={g.GroupID} title={g.Name} line={line} wrap
                                value={t('groups.members', { n: g.MemberCount })}
                                valueLine={g.Active === 0 ? t('groups.inactive') : null}
                                onPress={() => onOpenGroup(g.GroupID)} testID={`group-row-${g.GroupID}`} />
                        );
                    })}
                </View>
            ) : null}
        </Page>
    );
}

// Task 52: the fonts at Srednja (useThemedStyles scales them); every height and gap is the blocks' own. Words in textSecondary.
const makeStyles = (c: AppColors) => StyleSheet.create({
    group: { alignSelf: 'stretch' },
    loading: { marginTop: spacing.xl },
    // "Sezona 2026./2027.": a tile's label, as MoreGroup's heading.
    heading: {
        fontSize: FONTS.tileLabel, lineHeight: 17, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', color: c.textSecondary,
        marginTop: spacing.xs, marginHorizontal: spacing.xs,
    },
    empty: { fontSize: FONTS.body, lineHeight: 22, color: c.textSecondary, textAlign: 'center', marginTop: spacing.lg, marginHorizontal: spacing.xs },
});
