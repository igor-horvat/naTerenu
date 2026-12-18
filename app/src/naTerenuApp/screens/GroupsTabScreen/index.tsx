import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppHeaderNav, type HeaderNavAction } from '../../components/AppHeaderNav';
import { AppFooterNav } from '../../components/AppFooterNav';
import { KlubBar } from '../../components/KlubBar';
import { GroupsList } from '../../components/GroupsList';
import { useThemedStyles } from '../../providers/ThemeProvider';
import type { AppColors } from '../../stylesheets/shared';
import type { ScreenNavigationProps, TabName } from '../../navigation/types';

/**
 * "Klub" mode's tab Grupe (/klub/grupe; task 08): the active club's groups of the current season (components/GroupsList, a
 * `Page` above the tab bar since task 52). A group opens its roster as a pushed screen (/klub/grupe/<id>, screens/RosterScreen),
 * a member of it the member's page.
 */
export default function GroupsTabScreen({ activeTab, onTabPress, onOpenAlerts, onOpenHelp, onOpenClubs, onOpenGroup }: ScreenNavigationProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);

    const headerActions: HeaderNavAction[] = [
        { key: 'help', label: t('menu.headerHelp'), icon: '❓' },
        { key: 'alerts', label: t('home.headerAlerts'), icon: '🔔' },
    ];

    return (
        <View style={styles.container} testID="tab-groups">
            <GroupsList
                inTab
                header={(
                    <>
                        <AppHeaderNav
                            title={t('nav.tabGroups')}
                            actions={headerActions}
                            onActionPress={(key) => {
                                if (key === 'alerts') onOpenAlerts();
                                if (key === 'help') onOpenHelp();
                            }}
                        />
                        <KlubBar onOpenClubs={onOpenClubs} />
                    </>
                )}
                onOpenGroup={onOpenGroup}
            />
            <AppFooterNav activeKey={activeTab} onTabPress={(key) => onTabPress(key as TabName)} />
        </View>
    );
}

const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
});
