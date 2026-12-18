/**
 * naTerenuApp's theme palettes (weAndMe's, the console's blue).
 *
 * The token *vocabulary* lives in `@library/stylesheets/theme` (`ThemeColors`) so
 * library components can be themed without depending on this app. This file only
 * supplies the values.
 *
 * `light` reproduces the app's historical colors exactly — converting a screen to
 * themed styles must be a no-op in light mode. `dark` is the new counterpart.
 *
 * Screens consume these through `useThemedStyles(makeStyles)`, never by importing
 * a palette directly — a direct import freezes the screen to one theme.
 */

import type { Palettes, ThemeColors } from '@library/stylesheets/theme';

export type { ThemeMode } from '@library/stylesheets/theme';
export { radii, spacing, sharedShadows } from '@library/stylesheets/theme';

/**
 * Alias kept so already-converted screens can keep importing `AppColors` from
 * here. New code may use either name; they are the same contract.
 */
export type AppColors = ThemeColors;

export const lightColors: ThemeColors = {
  appBackground: '#f2f2f2',
  screenBackground: '#f5f5f5',
  surface: '#fff',
  surfaceSubtle: '#f5f6fa',
  surfaceMuted: '#f0f0f0',

  // Light chrome, kept distinguishable from the content area: the bars are white
  // while screens sit on `appBackground` (#f2f2f2), and `headerBorder` draws the
  // header's bottom edge and the tab bar's top edge.
  headerBackground: '#fff',
  headerSurface: '#eef1f7',
  headerActive: '#e3e7ef',
  headerBorder: '#dfe3ea',
  headerOutline: '#c9d0da',
  headerText: '#1f2430',
  // Task 47 (weAndMe's task 52): the tab bar's grey labels, 5.4 : 1 on the white bar (#8a91a1 was 3.2 : 1).
  headerTextMuted: '#646b7a',

  primary: '#1565c0',
  primaryStrong: '#0d47a1',
  primaryBright: '#2f7ff7',
  primarySurface: '#e8f0fe',
  primarySurfaceSoft: '#f0f5ff',
  onPrimary: '#fff',
  disabledFill: '#ccc',
  neutralFill: '#888',

  textPrimary: '#222',
  textHeading: '#1f2430',
  textBody: '#2f3647',
  textSecondary: '#666',
  textMuted: '#8a91a1',
  textDisabled: '#9aa0ad',
  textOnBadge: '#333',

  border: '#e6e6e6',
  borderStrong: '#d6dbe5',
  divider: '#e6e9f0',
  primaryBorder: '#cfdfff',
  successBorder: '#c8e6c9',
  warningBorder: '#ffe082',
  dangerBorder: '#ffcdd2',
  swatchBorder: '#bdbdbd',

  danger: '#c62828',
  dangerFill: '#c62828',
  dangerSurface: '#fdecea',
  // Words (task 46 = weAndMe's 51): #e65100 read 3.8 : 1 on white. The fills keep it: warningFill, utils/tone.ts warningFillOf.
  warning: '#a33c00',
  warningFill: '#e65100',
  warningSurface: '#fff3e0',
  success: '#1b7a3d',
  successFill: '#2e7d32',
  successSurface: '#e8f5e9',
  // Words (task 46 = weAndMe's 51; nothing in this app draws it yet): #f57f17 read 2.7 : 1 on white.
  notice: '#965500',
  noticeSurface: '#fff8e1',

  accentIndigo: '#3b5bdb',
  accentIndigoSurface: '#eef3ff',
  // Words (task 46 = weAndMe's 51; nothing in this app draws it yet): #c2610a read 4.2 : 1 on white, 3.8 on its surface.
  accentOrange: '#9c4f09',
  accentOrangeSurface: '#fdf0e6',

  scale0: '#e0e0e0',
  scale1: '#90caf9',
  scale2: '#42a5f5',
  scale3: '#1565c0',

  backdrop: 'rgba(0,0,0,0.45)',
  shadow: '#000',
};

export const darkColors: ThemeColors = {
  appBackground: '#0e1013',
  screenBackground: '#0e1013',
  surface: '#171a1f',
  surfaceSubtle: '#12151a',
  surfaceMuted: '#22262e',

  headerBackground: '#08090b',
  headerSurface: '#23272f',
  headerActive: '#1a1d23',
  headerBorder: '#1c1f25',
  headerOutline: '#3a3f47',
  headerText: '#f2f4f7',
  headerTextMuted: '#8a929e',

  primary: '#2563eb',
  primaryStrong: '#7aabff',
  primaryBright: '#7aabff',
  primarySurface: '#16233a',
  primarySurfaceSoft: '#131d2e',
  onPrimary: '#fff',
  disabledFill: '#343a45',
  neutralFill: '#4a5261',

  textPrimary: '#e8eaef',
  textHeading: '#f2f4f8',
  textBody: '#d3d8e0',
  textSecondary: '#a0a8b6',
  textMuted: '#7f8797',
  textDisabled: '#5d6574',
  textOnBadge: '#e6e9ef',

  border: '#262a32',
  borderStrong: '#343a45',
  divider: '#22262e',
  primaryBorder: '#2a3a5c',
  successBorder: '#1e4a30',
  warningBorder: '#4a3a15',
  dangerBorder: '#5c2226',
  swatchBorder: '#4a5261',

  danger: '#f87171',
  dangerFill: '#b91c1c',
  dangerSurface: '#3a1c1e',
  warning: '#f5a524',
  warningFill: '#b45309',
  warningSurface: '#3a2a12',
  success: '#4ade80',
  successFill: '#15803d',
  successSurface: '#14301f',
  notice: '#fbbf24',
  noticeSurface: '#332a10',

  accentIndigo: '#94a8ff',
  accentIndigoSurface: '#1b2242',
  accentOrange: '#f0a35e',
  accentOrangeSurface: '#33220f',

  scale0: '#262a32',
  scale1: '#1a3a5c',
  scale2: '#1e5aa8',
  scale3: '#2f7ff7',

  backdrop: 'rgba(0,0,0,0.65)',
  shadow: '#000',
};

export const palettes: Palettes = {
  light: lightColors,
  dark: darkColors,
};

/**
 * Legacy static palette — resolves to the light theme and will NOT react to the
 * theme setting. Screens still importing this are pending conversion; new code
 * must use `useTheme()` / `useThemedStyles()` instead.
 *
 * `primarySoft` lives here rather than on `ThemeColors` on purpose: it is the old
 * name for `primarySurface`, kept only so unconverted screens still compile.
 * Converting a screen means dropping it, not carrying it over.
 */
export const appColors = {
    ...lightColors,
    /** @deprecated use `primarySurface` */
    primarySoft: lightColors.primarySurface,
};
