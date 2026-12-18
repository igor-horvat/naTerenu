import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { pickChoices, type PickKey } from '../../utils/homeTiles';
import { LEVEL_KEY } from '../../utils/labels';
import { makeStyles } from './styles';

interface PersonPickScreenProps {
    onClose: () => void;
}

/**
 * Za koga? (task 48, docs/LAYOUT-ONE-HAND.md §2 "Početna", §6 question 5): Početna's person pick when there are more than three
 * choices (two children or more; with one child Početna has its Segment, utils/homeTiles.ts `personPickView`). One question,
 * the choices as big buttons in today's order -- Svi, each child (as the API sorts them; a child I only help with says
 * "pratnja"), Ja -- the current one chosen. A tap picks (stores/usePersonsStore `selected`, which Raspored shares, exactly as a
 * chip did) and goes back to Početna. Its choices keep the chips' testIDs, `person-chip-<all|me|PersonID>`. No web address.
 */
export default function PersonPickScreen({ onClose }: PersonPickScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const children = usePersonsStore((s) => s.children);
    const selected = usePersonsStore((s) => s.selected);
    const pick = (key: PickKey) => {
        usePersonsStore.getState().setSelected(key);
        onClose();
    };
    const labelOf = (key: PickKey) => (key === 'all' ? t('home.peopleAll') : key === 'me' ? t('home.peopleMe') : children.find((c) => c.PersonID === key)?.Name ?? '');
    const lineOf = (key: PickKey) => {
        const child = typeof key === 'number' ? children.find((c) => c.PersonID === key) : null;
        return child?.Level === 'helper' ? t(LEVEL_KEY.helper) : null;
    };
    return (
        <Page header={<ScreenHeader title={t('home.forWhom')} back={{ label: t('common.back'), onPress: onClose }} />} testID="person-pick-screen">
            <Text style={styles.question} accessibilityRole="header">{t('home.pickQuestion')}</Text>
            <View style={[styles.choices, { gap: sizes.gap }]} testID="person-pick-choices">
                {pickChoices(children).map((key) => (
                    <Choice key={String(key)} label={labelOf(key)} line={lineOf(key)} chosen={selected === key} onPress={() => pick(key)} testID={`person-chip-${String(key)}`} />
                ))}
            </View>
            <Text style={styles.note}>{t('home.pickNote')}</Text>
        </Page>
    );
}
