import React from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useThemedStyles } from '../../providers/ThemeProvider';
import { Row } from '../Row';
import { makeStyles } from './styles';

interface CopyRowProps {
    /** What it is: "IBAN", "Model i poziv na broj". */
    label: string;
    /** The value as it reads ("HR12 1001 0051 8630 0016 0"); the copy may be the raw one (the screen's `onCopy`). */
    shown: string;
    /** "Kopirano" for a moment after a tap (COPIED_MS, utils/feesView.ts). */
    copied: boolean;
    onCopy: () => void;
    testID?: string;
    /** The value's own testID (`slip-copy-iban-value`): the scripts read it. */
    valueTestID?: string;
}

/**
 * A value to copy (task 58; docs/LAYOUT-ONE-HAND.md §2 "Uplatnica", §6 21): a Row whose whole width copies -- the label its
 * title, "Kopiraj" / "Kopirano" its value (the good tone with its word while copied), the value itself under them at the
 * body size and the row's full width (an IBAN or a description is long). It was a 32 × 76 pt button beside an 11 pt label on
 * the slip, and on Članarine the pay box's values could only be selected by a long press. Uplatnica's five and the Podaci za
 * uplatu page's four.
 */
export function CopyRow({ label, shown, copied, onCopy, testID, valueTestID }: CopyRowProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const word = copied ? t('slip.copied') : t('slip.copy');
    return (
        <Row
            title={label}
            value={word}
            valueTone={copied ? 'good' : null}
            chevron={false}
            onPress={onCopy}
            accessibilityLabel={`${label}, ${shown}, ${word}`}
            testID={testID}
        >
            <Text style={styles.value} testID={valueTestID}>{shown}</Text>
        </Row>
    );
}
