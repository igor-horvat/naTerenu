import React from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { spacing } from '../../stylesheets/shared';
import { makeStyles } from './styles';

interface PageProps {
    /** The page's top bar (components/ScreenHeader), above the scroll; none for a tab root (App draws its header) or a part of a page. */
    header?: React.ReactNode;
    children: React.ReactNode;
    /** Pull to refresh (R13: the page's own row or button does the same; the web has no pull). */
    refreshing?: boolean;
    onRefresh?: () => void;
    /** The page's BottomButton (or two side by side): fixed under the scroll, above the home indicator and the keyboard. */
    bottom?: React.ReactNode;
    /**
     * A tab root's page: the tab bar (components/AppFooterNav) is under it and keeps the home indicator, so the bottom area
     * sits right above the tab bar with no room of its own for the indicator.
     */
    inTab?: boolean;
    /** The page's scroll, so a row can bring the top back into view. */
    scrollRef?: React.Ref<ScrollView>;
    testID?: string;
}

/**
 * A page's frame (task 46 = weAndMe's task 51; docs/LAYOUT-ONE-HAND.md §2 "Every page has the same shape"), so the later
 * steps do not each build one: the header, the scrolling content with its blocks `useSizes().gap` apart and an optional pull
 * to refresh, and a fixed area under the scroll for its BottomButtons, above the home indicator (or, `inTab`, the tab bar).
 * On iOS the whole page below the header is lifted with the keyboard (`KeyboardAvoidingView` `padding`), as Poruke' composer
 * is lifted, so a page's Spremi stays above the keyboard; Android resizes the window itself, the web has no keyboard to
 * avoid. The tab bar and the ready bar stay AppFooterNav's.
 */
export function Page({ header, children, refreshing, onRefresh, bottom, inTab, scrollRef, testID }: PageProps) {
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const insets = useSafeAreaInsets();
    const edge = inTab ? 0 : insets.bottom;
    return (
        <View style={styles.page} testID={testID}>
            {header}
            <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView
                    ref={scrollRef}
                    style={styles.body}
                    contentContainerStyle={[styles.content, { gap: sizes.gap }, !bottom && { paddingBottom: Math.max(edge, spacing.lg) + spacing.lg }]}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} /> : undefined}
                >
                    {children}
                </ScrollView>
                {bottom ? (
                    <View style={[styles.bottom, { paddingBottom: Math.max(edge, spacing.md) }]}>
                        <View style={[styles.bottomInner, { gap: sizes.gap }]}>{bottom}</View>
                    </View>
                ) : null}
            </KeyboardAvoidingView>
        </View>
    );
}
