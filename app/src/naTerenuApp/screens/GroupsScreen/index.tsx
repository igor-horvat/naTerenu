import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ScreenHeader } from '../../components/ScreenHeader';
import { KlubBar } from '../../components/KlubBar';
import { GroupsList } from '../../components/GroupsList';
import { useThemedStyles } from '../../providers/ThemeProvider';
import type { AppColors } from '../../stylesheets/shared';

/**
 * ☰ › Popis grupe (/klub/popis; task 08): the same groups as the tab Grupe, as a pushed screen (components/GroupsList, a `Page`
 * since task 52); a group opens its roster.
 */
interface GroupsScreenProps {
    onClose: () => void;
    onOpenGroup: (groupID: number) => void;
}

export default function GroupsScreen({ onClose, onOpenGroup }: GroupsScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    return (
        <View style={styles.container} testID="klub-groups">
            <GroupsList
                header={(
                    <>
                        <ScreenHeader title={t('klubMenu.roster')} back={{ label: t('common.back'), onPress: onClose }} />
                        <KlubBar />
                    </>
                )}
                onOpenGroup={onOpenGroup}
            />
        </View>
    );
}

const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.appBackground },
});
