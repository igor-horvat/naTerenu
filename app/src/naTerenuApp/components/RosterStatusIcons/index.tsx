import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import type { AppColors } from '../../stylesheets/shared';
import { DOTS, dotSaid } from '../../utils/rosterView';

/**
 * A roster row's three status icons (PLAN §2.2 "Klub" mode: the roster with status icons):
 *
 *   📅 rsvp     is the member coming to the group's next event        -> task 16
 *   🩺 medical  the medical check: valid, running out, expired, none  -> task 20
 *   💶 fees     the membership fee: paid, due, overdue                -> task 12
 *
 * ALL THREE ARE FED (tasks 12, 16, 20): every prop is optional, and an absent one draws its icon GREY (this role does not
 * see it, or there is nothing to say) -- `ok` green, `warn` orange, `bad` red, `none` grey with a meaning ("no event", "not
 * needed"). **Task 52**: a picture beside the roster row's line, which says in words what needs attention
 * (utils/rosterView.ts `memberAttention`); EACH DOT HAS ITS OWN WORDS for VoiceOver (`dotSaid`: the RSVP "dolazi / bez
 * odgovora / ne dolazi", no longer the fee's words), and the dots follow the Size setting (the glyph from the sheet, scaled by
 * `useThemedStyles`; the circle by the same factor).
 */
export type RosterStatus = 'ok' | 'warn' | 'bad' | 'none';

export interface RosterStatusProps {
    rsvp?: RosterStatus;
    medical?: RosterStatus;
    fees?: RosterStatus;
}

/** The circle's diameter at Srednja; it grows and shrinks with the Size setting as the glyph does. */
const DOT = 26;

export function RosterStatusIcons(props: RosterStatusProps & { testID?: string }) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { fontScale } = useTheme();
    const size = Math.round(DOT * fontScale);
    return (
        <View style={styles.row} testID={props.testID}>
            {DOTS.map(({ kind, icon }) => {
                const status = props[kind];
                const known = status !== undefined && status !== 'none';
                return (
                    <View
                        key={kind}
                        style={[styles.dot, { width: size, height: size, borderRadius: size / 2 }, status === 'ok' && styles.ok, status === 'warn' && styles.warn, status === 'bad' && styles.bad]}
                        accessibilityLabel={dotSaid(t, kind, status)}
                        testID={props.testID ? `${props.testID}-${kind}-${status ?? 'later'}` : undefined}
                    >
                        <Text style={[styles.icon, !known && styles.iconGrey]}>{icon}</Text>
                    </View>
                );
            })}
        </View>
    );
}

// The glyph at Srednja (13, so 11.4 at Manja: never under the 11 pt floor); useThemedStyles scales it.
const makeStyles = (c: AppColors) => StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', columnGap: 6 },
    dot: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted },
    ok: { backgroundColor: c.successSurface },
    warn: { backgroundColor: c.warningSurface },
    bad: { backgroundColor: c.dangerSurface },
    icon: { fontSize: 13 },
    // An emoji takes no colour: grey = washed out on the grey dot.
    iconGrey: { opacity: 0.3 },
});
