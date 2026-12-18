import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { makeStyles } from './styles';

interface MoreGroupProps {
    /** Default "Više" (EN "More"); a page with two groups names its second. */
    title?: string;
    /** Its rows (components/Row), each to what moved off the page. */
    children: React.ReactNode;
}

/**
 * The rows to everything that moved one tap deeper (task 46 = weAndMe's task 51, TempoLab's task 109;
 * ~/_mycode/_docs/ONE-HAND-DESIGN.md R14, "move before squeezing"): the label Više and its rows, at the end of a page, before
 * Što je ovo? (components/WhatIsRow). Nothing when it has no rows.
 */
export function MoreGroup({ title, children }: MoreGroupProps) {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const rows = React.Children.toArray(children).filter(Boolean);
    if (rows.length === 0) return null;
    return (
        <View style={[styles.group, { gap: sizes.gap }]}>
            <Text style={styles.title} accessibilityRole="header">{title ?? t('blocks.more')}</Text>
            {rows}
        </View>
    );
}
