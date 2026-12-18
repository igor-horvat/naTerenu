import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMembersService, type MembersForMembers } from '@library/services/membersService';

import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { CATEGORY_KEY } from '../../utils/labels';
import { fullName } from '../../utils/members';
import { membersListAnswer } from '../../utils/membershipView';

/**
 * The members list for a member (/klubovi/<club>/popis-clanova; task 08, PLAN §4.1): GET /clubs/:id/members/for-members. The club's
 * switch decides: `Open` 1 = the names with their categories; `Open` 0 = the one sentence "Popis članova dostupan je na uvid kod
 * tajnika." and no rows. Anybody who is not a member of full age there gets the API's refusal, shown as it says.
 *
 * **Task 59 for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", Appendix A.26 item 256; its words
 * utils/membershipView.ts `membersListAnswer`): the answer is the club and "Članova: 214" (the closed list: its sentence, then the
 * club); each member a line in one card with the category beside the name -- text to read, as before (a member opens nothing, so
 * no row pretends to); a failed read is said with Pokušajte ponovno; pull to refresh as before.
 */
export default function MembersListScreen({ clubID, onClose }: { clubID: number; onClose: () => void }) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const api = useMembersService();
    const [data, setData] = useState<MembersForMembers | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        const res = await api.forMembers(clubID);
        if (res.success && res.data) { setData(res.data); setError(null); }
        else setError(res.error ?? t('membersList.loadFailed'));
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, t]);

    useEffect(() => { void load(); }, [load]);

    const members = data?.members ?? [];
    const answer = data ? membersListAnswer(data, t) : null;

    return (
        <View style={styles.container} testID="members-list-screen">
            <Page
                header={<ScreenHeader title={t('membersList.title')} back={{ label: t('common.back'), onPress: onClose }} />}
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }}
            >
                {error ? <Row title={error} line={t('schedule.retry')} wrap onPress={() => { setError(null); void load(); }} testID="members-list-error" /> : null}
                {!data && !error ? <ActivityIndicator style={styles.loading} /> : null}
                {answer ? <PageAnswer value={answer.value} line={answer.line} testID={data?.Open === 1 ? 'members-list-open' : 'members-list-closed'} /> : null}
                {data && data.Open === 1 && members.length > 0 ? (
                    <View style={styles.card} testID="members-list-rows">
                        {members.map((m, i) => (
                            <View key={`${i}-${m.Name}-${m.Surname}`} style={[styles.item, i > 0 && styles.divider]} accessible
                                accessibilityLabel={`${fullName(m)}, ${t(CATEGORY_KEY[m.Category] ?? 'app:category.active')}`}>
                                <Text style={styles.name}>{fullName(m)}</Text>
                                <Text style={styles.category}>{t(CATEGORY_KEY[m.Category] ?? 'app:category.active')}</Text>
                            </View>
                        ))}
                    </View>
                ) : null}
            </Page>
        </View>
    );
}

// Task 59: the fonts at Srednja (useThemedStyles scales them; they were 12 pt for the count and the category); no height of its
// own: the lines are text to read, the page's gap the blocks'. Words in textSecondary, never textMuted.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    loading: { marginTop: spacing.xl },
    card: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs,
        ...sharedShadows.card,
    },
    item: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm + 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider },
    name: { flexShrink: 1, fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.textPrimary },
    category: { flexShrink: 1, fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary, textAlign: 'right' },
});
