import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useAppUpdates, useUpdateReady } from '../../hooks/useAppUpdates';
import { useRestartHold } from '../../hooks/useRestartHold';
import { GAP } from '../../stylesheets/sizes';
import { barText } from '../../utils/updateStatus';
import { makeStyles, MIN_BAR } from './styles';

/**
 * A quiet line right above the tab bar (AppFooterNav draws it on every tab screen) when a downloaded fix waits for a
 * restart (task 37; weAndMe's components/UpdateReadyBar, after tempoLab's): "Ispravak je spreman. · Kasnije · Ponovno
 * pokreni". No modal, and NEVER A RESTART ON ITS OWN. While attendance taps still wait to be sent, or something is being
 * saved or sent, "Ponovno pokreni" is greyed and the line says what it waits for (hooks/useRestartHold). "Kasnije" hides
 * it until the next start, which uses the fix anyway. The fix can come from the automatic check (hooks/useOtaUpdateCheck)
 * or from Postavke › O aplikaciji › Verzija; both are the same state (hooks/useAppUpdates). Nothing on the web or in a build with
 * updates off.
 *
 * Task 47 (docs/LAYOUT-ONE-HAND.md §1, weAndMe's task 52): at least 50 pt high, and **Kasnije** and **Ponovno pokreni**
 * (filled, on the right, where the thumb is) two targets of 44 pt or more (`useSizes().heights.roundButton`: 44 · 44 · 52)
 * and 10 pt apart, where they were 14 pt words 2 pt apart. When the line and the two do not fit on one row (the longer
 * "waits" lines, Croatian, a narrow phone), the two go under the line, on the right; the line is never cut.
 */
export function UpdateReadyBar() {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const ready = useUpdateReady();
    const hidden = useAppUpdates((s) => s.barHidden);
    const restart = useAppUpdates((s) => s.restart);
    const hide = useAppUpdates((s) => s.hideBar);
    const hold = useRestartHold();
    if (!ready || hidden) return null;
    const waits = hold !== null;
    const gap = Math.max(GAP, sizes.gap);
    const target = { minHeight: sizes.heights.roundButton, borderRadius: sizes.heights.roundButton / 2 };
    return (
        <View style={[styles.bar, { minHeight: Math.max(MIN_BAR, sizes.heights.bottomButton), columnGap: gap }]} testID="update-ready-bar">
            <Text style={styles.text}>{barText(t, hold)}</Text>
            <View style={[styles.actions, { gap }]}>
                <Pressable
                    onPress={hide}
                    hitSlop={4}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.later, target, pressed && styles.pressed]}
                    testID="update-ready-later"
                >
                    <Text style={styles.laterText} numberOfLines={1}>{t('settings.updates.barLater')}</Text>
                </Pressable>
                <Pressable
                    onPress={() => { void restart(); }}
                    disabled={waits}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: waits }}
                    aria-disabled={waits}
                    style={({ pressed }) => [styles.restart, target, waits && styles.off, pressed && !waits && styles.pressed]}
                    testID="update-ready-restart"
                >
                    <Text style={styles.restartText} numberOfLines={1}>{t('settings.updates.barRestart')}</Text>
                </Pressable>
            </View>
        </View>
    );
}
