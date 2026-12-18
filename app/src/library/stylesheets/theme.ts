/**
 * Theme token contract, shared by every app in the ecosystem.
 *
 * This file defines the *vocabulary* only — no values. Each app supplies its own
 * light/dark palettes (see `naTerenuApp/stylesheets/shared.ts`) and hands them to
 * `ThemeProvider`. That keeps library components themeable without the library
 * ever depending on a specific app's brand colors.
 *
 * Consumers never import a palette directly; they read the active one through
 * `useTheme()` / `useThemedStyles()` from `@library/providers`.
 */

export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  // ── backgrounds ──────────────────────────────────────────────────────────
  appBackground: string;
  screenBackground: string;
  surface: string;           // cards, sheets, rows
  surfaceSubtle: string;     // full-screen modal backdrop behind cards
  surfaceMuted: string;      // neutral chips / inert badges

  // ── top-bar chrome ───────────────────────────────────────────────────────
  // Apps may deliberately keep these dark in BOTH themes when a dark top bar is
  // part of the brand rather than a light-mode artifact.
  headerBackground: string;
  headerSurface: string;     // raised box inside the top bar (title pill)
  headerActive: string;      // pressed / selected state on the bar
  headerBorder: string;      // subtle divider (e.g. tab bar top edge)
  headerOutline: string;     // visible outline on a pill sitting on headerSurface
  headerText: string;
  headerTextMuted: string;   // inactive tab labels

  // ── brand ────────────────────────────────────────────────────────────────
  primary: string;             // fills (buttons, active segments) — pair with onPrimary
  primaryStrong: string;       // emphasis borders, selected swatch ring
  primaryBright: string;       // brand-colored TEXT on app surfaces
  primarySurface: string;      // tinted brand background
  primarySurfaceSoft: string;  // lighter tinted brand background
  onPrimary: string;           // text/icons on top of `primary`
  disabledFill: string;        // inert replacement for `primary` on disabled buttons
  neutralFill: string;         // grey badge fill for hidden/inactive states; carries white text

  // ── text ─────────────────────────────────────────────────────────────────
  textPrimary: string;
  textHeading: string;
  textBody: string;
  textSecondary: string;
  textMuted: string;
  textDisabled: string;
  textOnBadge: string;       // on top of the pale status surfaces below

  // ── lines ────────────────────────────────────────────────────────────────
  border: string;
  borderStrong: string;      // inputs, outlined buttons
  divider: string;
  // Tinted outlines for chips/pills that pair with the matching `*Surface` fill.
  // One step stronger than the surface, never as strong as the text color.
  primaryBorder: string;
  successBorder: string;
  warningBorder: string;
  dangerBorder: string;
  swatchBorder: string;      // outline for arbitrary user-picked colors

  // ── status ───────────────────────────────────────────────────────────────
  // `danger` is a TEXT color (it sits on app/`dangerSurface` backgrounds);
  // `dangerFill` is the solid-button background that always carries white text.
  // They diverge in dark mode, where readable danger text must be light while a
  // filled button must stay dark enough for white to read on it.
  danger: string;
  dangerFill: string;
  dangerSurface: string;
  warning: string;
  warningFill: string;       // solid amber button/badge; carries white text
  warningSurface: string;
  success: string;
  successFill: string;       // solid-button green; carries white text (cf. dangerFill)
  successSurface: string;
  notice: string;
  noticeSurface: string;

  // ── categorical accents ──────────────────────────────────────────────────
  // For type/category badges where the hue carries meaning rather than status.
  // Text color + its paired tinted background.
  accentIndigo: string;
  accentIndigoSurface: string;
  accentOrange: string;
  accentOrangeSurface: string;

  // ── sequential intensity ramp ────────────────────────────────────────────
  // Ordered low→high, for heatmaps and density cells. Always carries white text.
  scale0: string;
  scale1: string;
  scale2: string;
  scale3: string;

  // ── misc ─────────────────────────────────────────────────────────────────
  backdrop: string;
  shadow: string;
}

export type Palettes = Record<ThemeMode, ThemeColors>;

export const radii = {
  sm: 8,
  md: 10,
  lg: 12,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

// Identical in both themes: dark cards separate from the background by their
// lighter `surface` value, so the drop shadow stays a light-mode-only cue and is
// simply invisible (not wrong) in dark mode.
export const sharedShadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 } as const,
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
};
