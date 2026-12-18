import React from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Choice } from '../../components/Choice';
import { Page } from '../../components/Page';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useSettingsService } from '../../services/settingsService';
import { useUserSettingsStore } from '../../stores/useUserSettingsStore';
import type { SizeStep } from '../../stylesheets/sizes';
import { sizeChoices } from '../../utils/settingsView';
import { makeStyles } from './styles';

interface SizeScreenProps {
    onClose: () => void;
}

/**
 * Postavke › Prikaz › Veličina (task 46 = weAndMe's task 51, docs/LAYOUT-ONE-HAND.md §7.2; Veličina teksta's three buttons
 * until then): one question, Koliko veliko?, and three big buttons, Manja · Srednja · Veća. A tap does what the three buttons
 * did: the step on this phone at once (`FontSizeID`, persisted in `user-settings`), which changes the text, the tiles, the
 * rows and the buttons of the whole app (providers/ThemeProvider.tsx, hooks/useSizes.ts), this page too; and the step on the
 * account (`saveFontSize`, `PUT /api/v1/user/settings/me/font-size`), so the next sign-in, here or on another phone, brings it
 * back. Offline (offline mode, or no network) the save is refused or fails and nothing is said, as before: the phone keeps the
 * step, the page shows it chosen, and the account keeps the one it had until a save gets through (the next sign-in reads the
 * account's back). A sign-out puts Srednja back (`clearSettings`). Under the buttons one line: what it changes, that Srednja
 * is the default, and that the phone's own text size adds to it. Postavke opens only signed in, so this page does too.
 */
export default function SizeScreen({ onClose }: SizeScreenProps) {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const fontSizeID = useUserSettingsStore((s) => s.FontSizeID);
    const setSingleSetting = useUserSettingsStore((s) => s.setSingleSetting);
    const { saveFontSize } = useSettingsService();
    const choose = (step: SizeStep) => {
        setSingleSetting('FontSizeID', step);
        void saveFontSize(step);
    };
    return (
        <Page header={<ScreenHeader title={t('settings.textSize')} back={{ label: t('common.back'), onPress: onClose }} />}>
            <Text style={styles.question} accessibilityRole="header">{t('settings.sizeQuestion')}</Text>
            {sizeChoices(t, fontSizeID).map((c) => (
                <Choice key={c.step} label={c.label} chosen={c.chosen} onPress={() => choose(c.step)} testID={`size-${c.step}`} />
            ))}
            <Text style={styles.note}>{t('settings.sizeNote')}</Text>
        </Page>
    );
}
