import React, { createContext, useContext, useMemo } from 'react';
import { Platform, StatusBar, type StatusBarStyle } from 'react-native';

import type { Palettes, ThemeColors, ThemeMode } from '../stylesheets/theme';

export interface ThemeContextValue {
    /** Resolved theme actually being rendered. */
    mode: ThemeMode;
    isDark: boolean;
    colors: ThemeColors;
    /** Bar style that reads correctly against `colors.headerBackground`. */
    statusBarStyle: StatusBarStyle;
    /** The user's text size as a factor (1 = normal). Applied by useThemedStyles. */
    fontScale: number;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
    /** The app's own light/dark color values. */
    palettes: Palettes;
    /**
     * Already-resolved mode. Resolving *how* the mode is chosen (a stored user
     * setting, the OS appearance, or both) is the app's job — the library only
     * renders what it is told. See `naTerenuApp/providers/AppThemeProvider`.
     */
    mode: ThemeMode;
    /**
     * Status bar content style. Defaults to 'light-content' because a dark top bar
     * is the common case; apps with a light header should pass 'dark-content'.
     */
    statusBarStyle?: StatusBarStyle;
    /**
     * Text size factor (the app's Settings → Text size, UserSettings.FontSizeID). Every
     * `fontSize` and `lineHeight` a `useThemedStyles` factory returns is multiplied by
     * it, so no screen carries its own sizes. Default 1.
     */
    fontScale?: number;
    children: React.ReactNode;
}

export function ThemeProvider({ palettes, mode, statusBarStyle = 'light-content', fontScale = 1, children }: ThemeProviderProps) {
    const value = useMemo<ThemeContextValue>(() => ({
        mode,
        isDark: mode === 'dark',
        colors: palettes[mode],
        statusBarStyle,
        fontScale,
    }), [palettes, mode, statusBarStyle, fontScale]);

    return (
        <ThemeContext.Provider value={value}>
            {/* Owned here so no app has to remember it: the status bar content must
                contrast with whatever the top bar resolved to. On Android the bar has
                its own background; on iOS it is transparent over the header. */}
            <StatusBar
                barStyle={statusBarStyle}
                {...(Platform.OS === 'android'
                    ? { backgroundColor: value.colors.headerBackground }
                    : null)}
            />
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme(): ThemeContextValue {
    const ctx = useContext(ThemeContext);
    if (!ctx) {
        throw new Error('useTheme must be used inside <ThemeProvider>');
    }
    return ctx;
}

/**
 * Build a component's StyleSheet from the active palette.
 *
 * `factory` must be defined at module scope (not inline in the component) so its
 * identity is stable and the StyleSheet is only rebuilt when the theme changes:
 *
 *   const makeStyles = (c: ThemeColors) => StyleSheet.create({ ... });
 *   // in the component:
 *   const styles = useThemedStyles(makeStyles);
 */
export function useThemedStyles<T>(factory: (colors: ThemeColors, mode: ThemeMode) => T): T {
    const { colors, mode, fontScale } = useTheme();
    return useMemo(() => scaleFonts(factory(colors, mode), fontScale), [factory, colors, mode, fontScale]);
}

/**
 * Multiply `fontSize` / `lineHeight` in each style of a StyleSheet-shaped object.
 * One level deep, as StyleSheet.create builds them; anything else is left alone.
 * Rounded to half points so text stays crisp.
 */
export function scaleFonts<T>(sheet: T, scale: number): T {
    if (scale === 1 || sheet === null || typeof sheet !== 'object') return sheet;
    const out: Record<string, unknown> = {};
    for (const [key, style] of Object.entries(sheet as Record<string, unknown>)) {
        if (style && typeof style === 'object' && !Array.isArray(style)) {
            const s = style as Record<string, unknown>;
            if (typeof s.fontSize === 'number' || typeof s.lineHeight === 'number') {
                const next: Record<string, unknown> = { ...s };
                if (typeof s.fontSize === 'number') next.fontSize = Math.round(s.fontSize * scale * 2) / 2;
                if (typeof s.lineHeight === 'number') next.lineHeight = Math.round(s.lineHeight * scale * 2) / 2;
                out[key] = next;
                continue;
            }
        }
        out[key] = style;
    }
    return out as T;
}
