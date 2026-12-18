import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { MedicalIconRow } from '@library/services/medicalService';

import { useThemedStyles } from '../providers/ThemeProvider';
import type { AppColors } from '../stylesheets/shared';
import { MEDICAL_STATUS_KEY, medicalLine } from '../utils/medical';

/**
 * ONE MEMBER'S MEDICAL DOT (task 20) where a list draws it on its own -- the RSVP list and the attendance sheet (the roster
 * passes it to RosterStatusIcons): green valid, orange runs out within 30 days (or a new member's grace month), red expired
 * or missing, grey = not known to this role. A "✎" marks a date a parent entered that the club has not confirmed yet.
 */
export function MedicalDot({ row, testID }: { row: MedicalIconRow | undefined; testID?: string }) {
    const { t } = useTranslation('app');
    const s = useThemedStyles(makeStyles);
    const label = row ? `${t('roster.iconMedical')}: ${t(MEDICAL_STATUS_KEY[row.Status])}. ${medicalLine(t, row)}` : `${t('roster.iconMedical')}: ${t('medical.notShown')}`;
    return (
        <View style={[s.dot, row?.Icon === 'ok' && s.ok, row?.Icon === 'warn' && s.warn, row?.Icon === 'bad' && s.bad]} accessibilityLabel={label}
            testID={testID ? `${testID}-${row?.Icon ?? 'none'}` : undefined}>
            <Text style={[s.icon, !row && s.grey]}>🩺</Text>
            {row && Number(row.Unconfirmed) === 1 ? <Text style={s.mark}>✎</Text> : null}
        </View>
    );
}

const makeStyles = (c: AppColors) => StyleSheet.create({
    dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceMuted },
    ok: { backgroundColor: c.successSurface },
    warn: { backgroundColor: c.warningSurface },
    bad: { backgroundColor: c.dangerSurface },
    icon: { fontSize: 12 },
    grey: { opacity: 0.3 },
    mark: { position: 'absolute', right: -4, top: -4, fontSize: 10, color: c.textSecondary },
});
