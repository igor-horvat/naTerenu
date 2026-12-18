import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';

// No font: the blocks on the page bring their own. The gap is the step's (useSizes).
export const makeStyles = (c: AppColors) => StyleSheet.create({
    page: { flex: 1, backgroundColor: c.appBackground },
    body: { flex: 1 },
    // The page runs its width: in a wide window the whole app is one 600 pt column (task 47, App.tsx AppColumn).
    content: { paddingTop: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
    // On the page's colour, a hairline above it so the scroll ends visibly.
    bottom: {
        paddingTop: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: c.appBackground,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border,
    },
    bottomInner: { width: '100%' },
});
