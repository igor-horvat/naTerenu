import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    // The page's name, as a one-question page's question.
    name: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    // Each help line, in words at the body size (a lead text, a hint or a footnote was 12–15 pt).
    paragraph: { fontSize: FONTS.body, lineHeight: 24, color: c.textBody, marginHorizontal: spacing.xs },
});
