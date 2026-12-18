import { StyleSheet } from 'react-native';
import { sharedShadows, spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting (stylesheets/sizes.ts).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    box: {
        alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
        ...sharedShadows.card,
    },
    line: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.xs + 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider },
    label: { flexShrink: 1, fontSize: FONTS.body, lineHeight: 23, color: c.textSecondary },
    value: { flexShrink: 1, fontSize: FONTS.body, lineHeight: 23, fontWeight: '600', color: c.textPrimary, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
