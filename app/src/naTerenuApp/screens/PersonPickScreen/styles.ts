import { StyleSheet } from 'react-native';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { FONTS } from '../../stylesheets/sizes';

// The fonts at Srednja: useThemedStyles scales them by the Size setting; the buttons' heights are the blocks' own.
export const makeStyles = (c: AppColors) => StyleSheet.create({
    // The one question.
    question: { fontSize: FONTS.question, lineHeight: 28, fontWeight: '800', color: c.textHeading, marginTop: spacing.sm, marginHorizontal: spacing.xs },
    // The choices, one under another, the gap between them the step's (inline).
    choices: { alignSelf: 'stretch' },
    // The line under the buttons: what the pick changes; textSecondary (never textMuted).
    note: { fontSize: FONTS.body, lineHeight: 23, color: c.textSecondary, marginTop: spacing.xs, marginHorizontal: spacing.xs },
});
