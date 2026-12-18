import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing, type AppColors } from '../../stylesheets/shared';
import { CORNERS, FONTS } from '../../stylesheets/sizes';
import { toneColors } from '../../utils/tone';

interface PollNoticeProps {
    /** The notice's words; the API's own (`PollDetail.notice`) where the page has them, else the app's `polls.notice`. */
    text?: string | null;
    /** Its second sentence, "Odgovori pomažu upravi i trenerima, ali ne odlučuju: odluke donose tijela kluba." (Anketa's top). */
    hint?: boolean;
    testID?: string;
}

/**
 * THE POLL'S NOTICE (task 24; task 57 for one hand, docs/LAYOUT-ONE-HAND.md §2 "Glas kluba" and §4): "Anketa: savjetodavno, nije
 * odluka kluba", word for word, on every page that shows a poll, its answer or its results (`app/CLAUDE.md`: POLL_NOTICE). Words
 * in the notice tone on its surface (R10: the words say it, the colour only marks it); text to read, not a target. Its sizes are
 * the type scale's, scaled by the Size setting.
 */
export function PollNotice({ text, hint, testID }: PollNoticeProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const tone = toneColors(colors, 'notice');
    const words = text || t('polls.notice');
    return (
        <View style={[styles.box, { backgroundColor: tone.surface }]} accessible accessibilityLabel={hint ? `${words}. ${t('polls.noticeHint')}` : words} testID={testID}>
            <Text style={[styles.title, { color: tone.text }]}>{words}</Text>
            {hint ? <Text style={[styles.hint, { color: tone.text }]}>{t('polls.noticeHint')}</Text> : null}
        </View>
    );
}

// The fonts at Srednja: useThemedStyles scales them by the Size setting (stylesheets/sizes.ts).
const makeStyles = (_c: AppColors) => StyleSheet.create({
    box: { alignSelf: 'stretch', borderRadius: CORNERS.small, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs },
    title: { fontSize: FONTS.second, lineHeight: 20, fontWeight: '800' },
    hint: { fontSize: FONTS.second, lineHeight: 20 },
});
