import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import type { AppColors, ThemeMode } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';
import { useClubsStore, activeClubOf, klubClubs, rolesOf } from '../../stores/useClubsStore';
import { CLUB_STATUS_KEY, ROLE_KEY } from '../../utils/labels';
import { linkColor } from '../../utils/tone';

/**
 * "Klub" mode's bar under the header, on every one of its tabs (and the pushed screens that draw it): the active club and my
 * roles there, so it is always plain whose data this is (PLAN §2.3). A club that is not active says so in words (setup: the
 * club cannot write to parents yet; paused: read only).
 *
 * Task 47 (docs/LAYOUT-ONE-HAND.md §1 "The club bar"; ~/_mycode/_docs/ONE-HAND-DESIGN.md R4): a row of 56 pt at Srednja
 * (`useSizes().heights.row`: 49 · 56 · 66), "Klub: NK Primjer" (16) with my roles and the club's state as its 15 pt second
 * line (it was 12). With roles in several clubs the whole row is ONE target, "Promijeni ›" on its right, opening Moji klubovi
 * (the switcher) as before; with one club it is text, not a target, and draws nothing that looks like one (no ›, no press).
 * `klub-bar` on both.
 */
export function KlubBar({ onOpenClubs }: { onOpenClubs?: () => void }) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const club = useClubsStore((s) => activeClubOf(s));
    const several = useClubsStore((s) => klubClubs(s.clubs).length > 1);
    if (!club) return null;
    const name = t('klub.barTitle', { club: club.ShortName });
    const roles = rolesOf(club).map((r) => t(ROLE_KEY[r] ?? 'app:role.unknown')).join(' · ');
    const state = club.Status !== 'active' ? t(CLUB_STATUS_KEY[club.Status] ?? 'app:clubStatus.active') : null;
    const line = [roles, state].filter(Boolean).join('  ·  ');
    const words = (
        <View style={styles.texts}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            {line ? <Text style={styles.roles} numberOfLines={2}>{line}</Text> : null}
        </View>
    );
    if (!several || !onOpenClubs) {
        return (
            <View style={[styles.bar, { minHeight: sizes.heights.row }]} testID="klub-bar">
                {words}
            </View>
        );
    }
    return (
        <Pressable
            style={({ pressed }) => [styles.bar, { minHeight: sizes.heights.row }, pressed && styles.pressed]}
            onPress={onOpenClubs}
            accessibilityRole="button"
            accessibilityLabel={[name, line, t('klub.change')].filter(Boolean).join(', ')}
            testID="klub-bar"
        >
            {words}
            <Text style={styles.change} accessible={false}>{t('klub.change')} ›</Text>
        </Pressable>
    );
}

// The fonts at Srednja (useThemedStyles scales them); the row's height is the step's, inline.
const makeStyles = (c: AppColors, mode: ThemeMode) => StyleSheet.create({
    bar: {
        flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, paddingHorizontal: 16,
        backgroundColor: c.primarySurface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.headerBorder,
    },
    pressed: { opacity: 0.6 },
    texts: { flex: 1, minWidth: 0, gap: 1 },
    name: { fontSize: FONTS.body, lineHeight: 21, fontWeight: '700', color: c.textHeading },
    // textSecondary on primarySurface: 5.0 : 1 light, 6.6 dark.
    roles: { fontSize: FONTS.second, lineHeight: 20, color: c.textSecondary },
    change: { fontSize: FONTS.second, fontWeight: '700', color: linkColor(c, mode) },
});
