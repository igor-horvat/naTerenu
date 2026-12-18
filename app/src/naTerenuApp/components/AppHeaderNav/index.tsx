import React from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useHeaderSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useAppNavigationStore } from '../../stores/useAppNavigationStore';
import { RoundButton } from '../RoundButton';
import { BUTTON_GAP, HEADER_FONT_CAP, makeStyles, TITLE_MIN_SCALE } from './styles';

/** One round button on the right of a tab's header. */
export interface HeaderNavAction {
    /** What the tab does with it (`onActionPress`), and its testID `header-<key>`. */
    key: string;
    /** VoiceOver's (the button shows only its glyph): "Pomoć", "Obavijesti". */
    label: string;
    /** The glyph: ❓, 🔔, ✏️, ⚙️, 👤. */
    icon: string;
}

interface AppHeaderNavProps {
    /** The tab's title: "Na Terenu" on Početna, the tab's name elsewhere (Raspored, Poruke, Izbornik, Danas, Grupe). */
    title: string;
    /** The round buttons, left to right. */
    actions: HeaderNavAction[];
    onActionPress: (key: string) => void;
}

/**
 * A tab root's header (Početna, Raspored, Poruke, Izbornik; Danas, Grupe): the title on the left, the round buttons on the
 * right.
 *
 * Task 47 (docs/LAYOUT-ONE-HAND.md §1 "The header of a tab root", weAndMe's task 52; ~/_mycode/_docs/ONE-HAND-DESIGN.md R4):
 * the title is the screen's heading, large, on the left -- no longer an 11 pt pill in the middle that looked like a button and
 * did nothing -- and it shrinks to fit before it is cut, never under 11 pt. Every action is a components/RoundButton of 44 pt
 * (52 at Veća, 44 on a phone under 375 pt: hooks/useSizes.ts `useHeaderSizes`), 10 pt apart, its glyph half its size and not
 * grown by the phone's text size; the 🔔's unread count is the button's badge (12.5 pt, 11 at Manja), said in words
 * ("Obavijesti, nepročitano: 3"). Each keeps its role (button), its label and its testID `header-<key>`. The default action
 * set and `activeActionKey` went (no caller used them); 👤 on Izbornik stays until task 48 makes Profil its account tile.
 *
 * What each button opens is the tab's (`onActionPress` with its key); the 🔔's count is the only thing read here from the
 * navigation store (stores/__tests__/navigationProps.test.ts).
 */
export const AppHeaderNav: React.FC<AppHeaderNavProps> = ({ title, actions, onActionPress }) => {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const insets = useSafeAreaInsets();
    const topPadding = Math.max(insets.top * 0.83, 8);
    const header = useHeaderSizes();
    const unreadNotificationsCount = useAppNavigationStore((s) => s.unreadNotificationsCount);

    return (
        <View style={[styles.headerSafeArea, { paddingTop: topPadding }]}>
            <View style={[styles.header, { minHeight: header.bar, paddingVertical: header.padding }]}>
                <Text
                    style={styles.title}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={TITLE_MIN_SCALE}
                    maxFontSizeMultiplier={HEADER_FONT_CAP}
                    accessibilityRole="header"
                >
                    {title}
                </Text>
                <View style={[styles.buttons, { gap: BUTTON_GAP }]}>
                    {actions.map((action) => {
                        const unread = action.key === 'alerts' ? unreadNotificationsCount : 0;
                        return (
                            <RoundButton
                                key={action.key}
                                label={action.label}
                                glyph={action.icon}
                                size={header.round}
                                badge={unread}
                                badgeLabel={unread > 0 ? t('home.headerAlertsUnread', { n: unread > 99 ? '99+' : unread }) : undefined}
                                onPress={() => onActionPress(action.key)}
                                testID={`header-${action.key}`}
                            />
                        );
                    })}
                </View>
            </View>
        </View>
    );
};
