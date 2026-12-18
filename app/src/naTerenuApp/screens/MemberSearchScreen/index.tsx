import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRealtime } from '@library/providers';
import { useMembersService, type MemberRow } from '@library/services/membersService';

import { ScreenHeader } from '../../components/ScreenHeader';
import { KlubBar } from '../../components/KlubBar';
import { Row } from '../../components/Row';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { useClubsStore, activeClubOf } from '../../stores/useClubsStore';
import { birthYear, fullName } from '../../utils/members';
import { searchCountKey } from '../../utils/rosterView';

const DEBOUNCE_MS = 350;

/**
 * ☰ › Članovi in "Klub" mode (/klub/clanovi; task 08, PLAN §2.2: the secretary's member search; the president has the row too,
 * and the treasurer: KLUB_MENU's board). A search field -- a name, a member number, or a whole OIB -- over GET
 * /clubs/:id/members?Search= (debounced); empty, the club's current members. A tap opens the member's page. Who may search is the
 * API's decision: a refusal is shown as it says.
 * **Task 52** (docs/LAYOUT-ONE-HAND.md §2 "Članovi"; A.12 items 122-123): the field 50 pt (it was 40), "Sadašnjih članova: 214" /
 * "Pronađeno: 3" its line under it (in the body's size: it was 12 pt), each member a 56 pt `Row` ("br. 12 · U9, U11 · 2015. godište
 * · bivši član", never cut); a failed read a "Pokušajte ponovno" row. The list stays a FlatList (a club's members can be hundreds).
 */
interface MemberSearchScreenProps {
    onClose: () => void;
    onOpenMember: (memberID: number) => void;
}

export default function MemberSearchScreen({ onClose, onOpenMember }: MemberSearchScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const api = useMembersService();
    const realtime = useRealtime();
    const clubID = useClubsStore((s) => activeClubOf(s)?.ClubID ?? null);
    const [text, setText] = useState('');
    const [search, setSearch] = useState('');
    const [members, setMembers] = useState<MemberRow[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    /** Only the latest call's answer is shown. */
    const seq = useRef(0);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(text.trim()), DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [text]);

    const load = useCallback(async () => {
        if (!clubID) return;
        const mine = ++seq.current;
        setBusy(true);
        const res = await api.list(clubID, search ? { Search: search } : {});
        if (mine !== seq.current) return;
        setBusy(false);
        if (res.success && res.data) { setMembers(res.data.members ?? []); setError(null); }
        else { setMembers(null); setError(res.error ?? t('memberSearch.loadFailed')); }
        // api is a fresh object every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, search, t]);

    useEffect(() => { void load(); }, [load]);
    useEffect(() => realtime.on('club:changed', (p) => {
        const e = p as { ClubID?: number; What?: string } | null;
        if (Number(e?.ClubID) === clubID && e?.What === 'members') void load();
    }), [realtime, clubID, load]);

    const detail = (m: MemberRow): string => {
        const year = birthYear(m.BirthDate);
        return [
            t('memberSearch.number', { n: m.MemberNo }),
            m.Groups,
            year !== null ? t('roster.bornYear', { year }) : '',
            m.LeftDate ? t('member.former') : '',
        ].filter(Boolean).join(' · ');
    };

    return (
        <View style={styles.container} testID="member-search">
            <ScreenHeader title={t('klubMenu.members')} back={{ label: t('common.back'), onPress: onClose }} />
            <KlubBar />
            <View style={[styles.searchBox, { gap: spacing.sm }]}>
                <TextInput
                    style={[styles.input, { minHeight: sizes.heights.bottomButton }]}
                    value={text}
                    onChangeText={setText}
                    placeholder={t('memberSearch.placeholder')}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t('memberSearch.placeholder')}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                    maxLength={60}
                    testID="member-search-input"
                />
                <View style={styles.statusLine}>
                    <Text style={styles.status} accessibilityLiveRegion="polite" testID="member-search-count">
                        {members ? t(searchCountKey(search), { n: members.length }) : ' '}
                    </Text>
                    {busy ? <ActivityIndicator size="small" /> : null}
                </View>
            </View>
            {error ? (
                <View style={styles.errorBox}>
                    <Row title={error} line={t('schedule.retry')} wrap onPress={() => void load()} testID="member-search-error" />
                </View>
            ) : null}
            <FlatList
                data={members ?? []}
                keyExtractor={(m) => String(m.MemberID)}
                contentContainerStyle={[styles.list, { gap: sizes.gap }]}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                    <Row
                        title={fullName(item)}
                        line={detail(item)}
                        wrap
                        onPress={() => onOpenMember(item.MemberID)}
                        testID={`member-search-row-${item.MemberID}`}
                    />
                )}
                ListEmptyComponent={members && !busy ? (
                    <Text style={styles.empty} testID="member-search-empty">{search ? t('memberSearch.none') : t('memberSearch.empty')}</Text>
                ) : null}
            />
        </View>
    );
}

// Task 52: the fonts at Srednja (useThemedStyles scales them); the field's height the bottom button's (useSizes). Words in
// textSecondary, never textMuted.
const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
    searchBox: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
    input: {
        fontSize: FONTS.body, color: c.textPrimary, backgroundColor: c.surface, borderRadius: CORNERS.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    },
    statusLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginHorizontal: spacing.xs },
    status: { flexShrink: 1, color: c.textSecondary, fontSize: FONTS.second, lineHeight: 20, fontWeight: '600' },
    errorBox: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
    list: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl * 2 },
    empty: { color: c.textSecondary, fontSize: FONTS.body, textAlign: 'center', marginTop: spacing.lg, lineHeight: 22 },
});
