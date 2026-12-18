import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, type AlertButton } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useThemedStyles } from '../../providers/ThemeProvider';
import type { ThemeColors } from '../../stylesheets/theme';
import { closeAppDialog, subscribeAppDialogs, type AppDialogRequest } from '../../utils/appAlert';

/**
 * The app's own dialog: what `appAlert` (utils/appAlert.ts) shows in a browser, where
 * react-native-web has no `Alert.alert`. Mounted ONCE, at the app's root, over
 * everything else; on a phone the queue stays empty (appAlert hands the call to the
 * system dialog) and this draws nothing.
 *
 * One dialog at a time, oldest first. Like the system dialog it cannot be dismissed
 * by tapping beside it: a question must be answered with one of its buttons.
 * Button looks follow the Alert styles: `cancel` quiet, `destructive` red, the rest
 * filled. Two buttons sit side by side, more are stacked.
 */
export function AppDialogHost() {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation();
    const [queue, setQueue] = useState<AppDialogRequest[]>([]);

    useEffect(() => subscribeAppDialogs(setQueue), []);

    const dialog = queue[0];
    if (!dialog) return null;

    const press = (button: AlertButton) => {
        closeAppDialog(dialog.id);
        button.onPress?.();
    };
    const stacked = dialog.buttons.length > 2;

    return (
        <View style={styles.backdrop} role="dialog" aria-modal accessibilityViewIsModal>
            <View style={styles.card}>
                <ScrollView style={styles.textBox} contentContainerStyle={styles.textContent}>
                    <Text style={styles.title} role="heading">{dialog.title}</Text>
                    {dialog.message ? <Text style={styles.message}>{dialog.message}</Text> : null}
                </ScrollView>
                <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
                    {dialog.buttons.map((b, i) => {
                        const quiet = b.style === 'cancel';
                        const danger = b.style === 'destructive';
                        return (
                            <Pressable
                                key={`${dialog.id}-${i}`}
                                onPress={() => press(b)}
                                accessibilityRole="button"
                                testID={`dialog-button-${i}`}
                                style={({ pressed }) => [
                                    styles.button,
                                    !stacked && styles.buttonInRow,
                                    quiet ? styles.buttonQuiet : danger ? styles.buttonDanger : styles.buttonFilled,
                                    pressed && styles.pressed,
                                ]}
                            >
                                <Text style={[styles.buttonText, quiet ? styles.buttonTextQuiet : styles.buttonTextFilled]}>
                                    {b.text || t('auth.ok')}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>
            </View>
        </View>
    );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
    backdrop: {
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        zIndex: 1000,
        backgroundColor: c.backdrop,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    card: {
        width: '100%',
        maxWidth: 400,
        maxHeight: '85%',
        backgroundColor: c.surface,
        borderRadius: 14,
        paddingTop: 20,
        paddingHorizontal: 20,
        paddingBottom: 16,
        shadowColor: c.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 16,
        elevation: 8,
    },
    textBox: { flexGrow: 0 },
    textContent: { gap: 8, paddingBottom: 16 },
    title: { fontSize: 18, fontWeight: '700', color: c.textHeading, textAlign: 'center' },
    message: { fontSize: 15, lineHeight: 21, color: c.textBody, textAlign: 'center' },
    buttons: { flexDirection: 'row', gap: 10 },
    buttonsStacked: { flexDirection: 'column' },
    button: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
    buttonInRow: { flex: 1 },
    buttonFilled: { backgroundColor: c.primary },
    buttonDanger: { backgroundColor: c.dangerFill },
    buttonQuiet: { backgroundColor: c.surfaceMuted },
    pressed: { opacity: 0.75 },
    buttonText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
    buttonTextFilled: { color: c.onPrimary },
    buttonTextQuiet: { color: c.textPrimary },
});
