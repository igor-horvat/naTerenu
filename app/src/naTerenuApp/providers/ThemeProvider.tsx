import React, { useEffect, useState } from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';

import { ThemeProvider as BaseThemeProvider } from '@library/providers';
import type { ThemeMode } from '@library/stylesheets/theme';

import { useUserSettingsStore } from '../stores/useUserSettingsStore';
import { palettes } from '../stylesheets/shared';
import { fontScaleOf } from '../stylesheets/sizes';

// Re-exported so app screens have a single local import point for theming.
export { useTheme, useThemedStyles } from '@library/providers';
export type { ThemeColors, ThemeMode } from '@library/stylesheets/theme';
/**
 * UserSettings.FontSizeID → the factor every text size (and, since task 46, every block's height) is multiplied by.
 * Defined in stylesheets/sizes.ts since task 46 (weAndMe's task 51: Postavke › Prikaz › Veličina); re-exported here so
 * nothing that imported it from the provider breaks. No other repo's test reads a line of this file (checked 2026-12-08).
 */
export { FONT_SCALES } from '../stylesheets/sizes';

/**
 * `ThemeID` values, matching the `Themes` lookup table in the database.
 * The stored setting has three states; the *resolved* theme only ever has two.
 */
export const THEME_SYSTEM = 0;
export const THEME_DARK = 1;
export const THEME_LIGHT = 2;

function resolveMode(themeID: number, systemScheme: ColorSchemeName | null | undefined): ThemeMode {
    if (themeID === THEME_DARK) return 'dark';
    if (themeID === THEME_LIGHT) return 'light';
    // 'unspecified' / null (system hasn't reported yet) falls back to light.
    return systemScheme === 'dark' ? 'dark' : 'light';
}

/**
 * Resolves the stored `ThemeID` (+ the OS appearance) into a concrete
 * light/dark mode and feeds it to the library ThemeProvider along with this app's
 * palettes.
 *
 * Must be mounted ABOVE AllProviders so AuthScreen and DialogScreen are themed.
 */
export function AppThemeProvider({ children }: { children: React.ReactNode }) {
    const themeID = useUserSettingsStore((s) => s.ThemeID);
    // Postavke › Prikaz › Veličina (Text size until task 46). Applied to every useThemedStyles sheet by the library, and to
    // the building blocks' heights through hooks/useSizes.ts. Anything but 0, 1, 2 is Srednja (stylesheets/sizes.ts).
    const fontSizeID = useUserSettingsStore((s) => s.FontSizeID);
    const fontScale = fontScaleOf(fontSizeID);

    // We track the system scheme ourselves instead of using `useColorScheme()`.
    //
    // `useColorScheme()` re-renders only when Appearance emits its 'change'
    // event, but `Appearance.setColorScheme()` (called below) mutates the cached
    // scheme WITHOUT emitting. So our own override poisons the value we read:
    // after forcing 'light' and then switching to THEME_SYSTEM, the next render
    // still reads the stale 'light', and clearing the override to 'unspecified'
    // updates the cache silently — no re-render, stuck on the wrong theme.
    //
    // Reading it into state, refreshing it after we clear the override, and
    // listening for real OS changes closes that gap.
    const [systemScheme, setSystemScheme] = useState<ColorSchemeName | null | undefined>(
        () => Appearance.getColorScheme(),
    );

    // Real OS-level appearance changes (user flips the system setting). This
    // listener is load-bearing: native updates `_currentColorScheme` from the
    // trait-collection notification, which can land a tick after the effect
    // below reads it, so this is what delivers the corrected value.
    useEffect(() => {
        const sub = Appearance.addChangeListener(({ colorScheme }) => setSystemScheme(colorScheme));
        return () => sub.remove();
    }, []);

    // Mirror an explicit choice onto the native appearance so RN-rendered
    // primitives we don't style ourselves match the JS chrome — this is what
    // makes Alert.alert, the keyboard, action sheets and RefreshControl follow
    // the theme (it sets window.overrideUserInterfaceStyle natively).
    // 'unspecified' hands control back to the OS, which is THEME_SYSTEM.
    //
    // NOTE: this only has any effect while app.json sets
    // `"userInterfaceStyle": "automatic"`. Locking it to "light"/"dark" pins the
    // native scheme and the OS never reports anything else.
    //
    // Not on the web (naRedu's fix, 2026-11-02): react-native-web's Appearance has no
    // setColorScheme (calling it threw and took the whole app down in a browser), and a
    // page cannot override the browser's scheme anyway. There the JS theme is all there is.
    useEffect(() => {
        if (typeof Appearance.setColorScheme === 'function') {
            Appearance.setColorScheme(
                themeID === THEME_DARK ? 'dark' : themeID === THEME_LIGHT ? 'light' : 'unspecified',
            );
        }
        // Only meaningful once the override is cleared: with no override active,
        // this returns the true OS scheme. While an override IS active the value
        // is just our own forced choice, which `resolveMode` ignores anyway.
        if (themeID === THEME_SYSTEM) {
            setSystemScheme(Appearance.getColorScheme());
        }
    }, [themeID]);

    const mode = resolveMode(themeID, systemScheme);

    return (
        // The top bar now follows the theme (white in light, near-black in dark), so the
        // status bar content has to invert with it or the clock/battery disappear.
        <BaseThemeProvider
            palettes={palettes}
            mode={mode}
            statusBarStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
            fontScale={fontScale}
        >
            {children}
        </BaseThemeProvider>
    );
}
