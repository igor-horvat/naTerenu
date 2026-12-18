import { StyleSheet } from 'react-native';
import type { ThemeColors } from './theme';

export const makeBasicStyles = (c: ThemeColors) => StyleSheet.create({
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: c.appBackground,
    },
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: c.appBackground,
    },
});

/**
 * Static fallback for the few places that render before a ThemeProvider is
 * available (early boot splash/loading states). Prefer
 * `useThemedStyles(makeBasicStyles)` anywhere inside the provider tree.
 */
export const basicStyles = StyleSheet.create({
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fff',
    },
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fff',
    },
});
