import React, { useState } from 'react';
import { View, Text, Image, Pressable, Linking, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import type { AppColors } from '../../stylesheets/shared';
import { RoundButton } from '../RoundButton';
import { useVersionCheckStore } from '../../stores/useVersionCheckStore';
import { hideGetAppBarForADay, isGetAppBarHidden, phoneBrowserOS, storeUrlFor } from '../../utils/getTheApp';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ICON = require('../../assets/icon.png');

/**
 * "Get the app", across the top of the web app in a phone's browser (PLAN §2.4; naRedu's
 * GetAppBar, task 06). The reason it gives is the true one: the app tells you about a changed
 * training or a new message even with the page closed (no push on the web, PLAN §1.6). Mounted
 * once, above every screen (App.tsx), so a sign-up form opened from a poster's QR shows it at
 * once -- signed in or not.
 *
 * NEVER BLOCKS A FORM: it takes its own row and the screen below is shorter; nothing waits
 * for it. Never on a desktop and never inside the phone app (phoneBrowserOS is null there).
 * ✕ hides it for a day (utils/getTheApp). The store link is the API's (AppConfig
 * store_url_*_naterenu), a placeholder until the listings exist.
 *
 * Task 47 (docs/LAYOUT-ONE-HAND.md §2 "The frame"): ✕ is a 44 pt components/RoundButton ("Sakrij na jedan dan",
 * `get-app-hide`; it was 24 pt with a 10 pt slop) and Preuzmi a link at least 44 pt high (`get-app-download`; it was 29.6);
 * the words and the day's hiding as before, the body's 12 pt raised to 13 (11.5 at Manja). In a wide window it sits at the
 * top of the app's column (App.tsx `AppColumn`), with the rest of the app.
 */
export function GetAppBar() {
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const [os] = useState(phoneBrowserOS);
    const [hidden, setHidden] = useState(() => isGetAppBarHidden());
    const fromServer = useVersionCheckStore((s) => s.storeUrl);

    if (!os || hidden) return null;

    const open = () => { void Linking.openURL(storeUrlFor(os, fromServer)).catch(() => {}); };
    const close = () => {
        hideGetAppBarForADay();
        setHidden(true);
    };

    return (
        <View style={styles.bar} accessibilityRole="summary" testID="get-app-bar">
            <RoundButton label={t('getApp.barClose')} glyph="✕" onPress={close} testID="get-app-hide" />
            <Image source={ICON} style={styles.icon} accessibilityIgnoresInvertColors />
            <View style={styles.texts}>
                <Text style={styles.title} numberOfLines={2}>{t('getApp.barTitle')}</Text>
                <Text style={styles.body} numberOfLines={2}>{t('getApp.barBody')}</Text>
            </View>
            <Pressable
                onPress={open}
                accessibilityRole="link"
                testID="get-app-download"
                style={({ pressed }) => [styles.button, { minHeight: sizes.heights.roundButton, borderRadius: sizes.heights.roundButton / 2 }, pressed && styles.pressed]}
            >
                <Text style={styles.buttonText}>{t('getApp.barButton')}</Text>
            </Pressable>
        </View>
    );
}

const makeStyles = (c: AppColors) => StyleSheet.create({
    bar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 6,
        paddingLeft: 8,
        paddingRight: 12,
        backgroundColor: c.surface,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: c.border,
    },
    icon: { width: 40, height: 40, borderRadius: 9 },
    texts: { flex: 1, minWidth: 0 },
    title: { fontSize: 14, fontWeight: '700', color: c.textHeading },
    body: { fontSize: 13, lineHeight: 17, color: c.textSecondary },
    // Preuzmi: white on primary (5.7 : 1 light, 5.2 dark), at least 44 pt high (inline, the step's).
    button: { backgroundColor: c.primary, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.8 },
    buttonText: { color: c.onPrimary, fontSize: 15, fontWeight: '700' },
});
