import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    ask: { flex: 1 },
    // The one question (a one-question page's).
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.md, marginHorizontal: spacing.xs },
    body: { fontSize: FONTS.body, lineHeight: 23, color: c.textBody, marginHorizontal: spacing.xs },
    error: { fontSize: FONTS.body, lineHeight: 22, fontWeight: '600', color: c.danger, marginHorizontal: spacing.xs },
});
