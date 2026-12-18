import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { MIN_TEXT, TAB_BAR_PADDING } from '../../stylesheets/sizes';
import { makeStyles, TAB_FONT_CAP } from './styles';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useAppModeStore } from '../../stores/useAppModeStore';
import { useFooterTabs } from '../../hooks/useFooterTabs';
import { UpdateReadyBar } from '../UpdateReadyBar';

interface AppFooterNavProps {
    activeKey?: string;
    onTabPress?: (key: string) => void;
}

/**
 * The footer of the mode this device is in (PLAN §2.3; navigation/appTabs.ts):
 *   "Moje"   Početna · Raspored · Poruke · ☰ Izbornik
 *   "Klub"   Danas · Grupe · Poruke · ☰ Izbornik
 * Every one is a tab; a swipe back on a tab moves one place left along this bar, down to
 * the first (App.tsx, tabPrev). "Klub" mode draws the bar in the club colour, so a coach
 * who is also a parent never mistakes the club's screens for their own.
 *
 * In offline mode the whole bar turns red with the word OFFLINE over its places -- the one thing on
 * every tab screen, so it cannot be missed.
 *
 * Right above it, in the same column, the "Ispravak je spreman" line when an over-the-air
 * update waits for a restart (components/UpdateReadyBar, task 37): a row of its own, so the
 * screen's content ends above it rather than under it. Only on the tab screens: a pushed
 * screen (a form, the slip, an attendance sheet) covers the tab bar and the line with it.
 *
 * For VoiceOver / TalkBack (task 44, weAndMe's 46, tempoLab's AppFooterNav) the bar is a tab list
 * and every item a tab, the open one selected ("Početna, kartica, odabrano"). Na Terenu has no
 * pinned shortcuts (weAndMe's stay buttons: they push a screen), so there is no exception.
 *
 * Task 47 (docs/LAYOUT-ONE-HAND.md §1 "The tab bar", weAndMe's task 52, TempoLab's task 109; ~/_mycode/_docs/ONE-HAND-DESIGN.md
 * R4, R10): places of 52 pt (`useSizes().heights.tabItem`, 46 · 52 · 61), 24 pt glyphs, 12 pt labels in the words they have, on
 * one line: their size comes from `useSizes().fonts`, so it never goes under 11 pt at Manja (the sheet's scaling would make it
 * 10.5), and a label that does not fit shrinks to 11 pt, never to two lines. A place is as wide as its label and the bar's
 * leftover shared out (weAndMe's), so a longer label never cuts. The phone's own text size grows the labels to `TAB_FONT_CAP`
 * at most and the glyphs not at all, so both stay inside a place. The open tab is marked by its background and bold words,
 * not by colour alone. On a coloured bar ("Klub" mode's primary, offline's red) every word is white (5.2 : 1 or more, light
 * and dark), the open place a darker shade of the bar; offline the word OFFLINE is written over the places in white, where it
 * was a 0.22-alpha watermark. The bottom padding is the home indicator's inset (it was × 1.5, about 51 pt on a Face ID
 * iPhone), at least `TAB_BAR_PADDING`.
 */
export const AppFooterNav: React.FC<AppFooterNavProps> = ({ activeKey, onTabPress }) => {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const sizes = useSizes();
    const bottomPadding = Math.max(insets.bottom, TAB_BAR_PADDING);
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const isKlub = useAppModeStore((s) => s.mode === 'klub');
    const tabs = useFooterTabs();
    /** A coloured bar: offline's red, else "Klub" mode's primary; white words on it. */
    const onStatus = isOffline || isKlub;
    // Already at the step's size (11 pt at the least): inline, never in the sheet.
    const labelFont = { fontSize: sizes.fonts.tabLabel, lineHeight: Math.round(sizes.fonts.tabLabel * 1.25) };
    const labelMinScale = Math.min(1, MIN_TEXT / sizes.fonts.tabLabel);

    return (
        <>
            <UpdateReadyBar />
            <View
                style={[
                    styles.bar,
                    { paddingTop: TAB_BAR_PADDING, paddingBottom: bottomPadding },
                    isOffline ? styles.barOffline : isKlub ? styles.barKlub : null,
                ]}
            >
                {isOffline ? (
                    <Text style={[styles.offlineWord, labelFont]} numberOfLines={1} maxFontSizeMultiplier={TAB_FONT_CAP} testID="footer-offline">
                        {t('app:nav.offlineBanner')}
                    </Text>
                ) : null}
                <View style={styles.places} accessibilityRole="tablist">
                    {tabs.map((tab) => {
                        const isActive = activeKey === tab.key;
                        const label = t(tab.labelKey);
                        return (
                            <TouchableOpacity
                                key={tab.key}
                                style={[
                                    styles.tab,
                                    { height: sizes.heights.tabItem },
                                    isActive && (onStatus ? styles.activeTabOnStatus : styles.activeTab),
                                ]}
                                accessibilityRole="tab"
                                accessibilityLabel={label}
                                accessibilityState={{ selected: isActive }}
                                aria-selected={isActive}
                                testID={`footer-${tab.key}`}
                                onPress={() => onTabPress?.(tab.key)}
                            >
                                <Text
                                    style={[styles.tabIcon, tab.key === 'you' && styles.menuIcon, tab.key === 'you' && onStatus && styles.onStatus]}
                                    maxFontSizeMultiplier={1}
                                    accessible={false}
                                >
                                    {tab.icon}
                                </Text>
                                <Text
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={labelMinScale}
                                    maxFontSizeMultiplier={TAB_FONT_CAP}
                                    style={[
                                        styles.tabLabel,
                                        labelFont,
                                        isActive && styles.activeTabLabel,
                                        onStatus && styles.onStatus,
                                    ]}
                                >
                                    {label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </View>
        </>
    );
};
