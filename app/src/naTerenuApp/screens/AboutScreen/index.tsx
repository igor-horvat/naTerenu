import React from 'react';
import { Linking, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useUserSettingsStore } from '../../stores/useUserSettingsStore';
import configEnv from '../../environment/configEnv';
import { Page } from '../../components/Page';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useSizes } from '../../hooks/useSizes';
import { ABOUT_SECTIONS, CONTACT_EMAIL, LEGAL_PATHS, versionValue, type AboutRow } from '../../utils/settingsView';
import { makeStyles } from '../SettingsScreen/styles';
import { OTA_LABEL, UpdatesRestart, UpdatesRow, useRestartWaiting, useRunningLine } from './UpdatesRow';

interface AboutScreenProps {
    onClose: () => void;
    /** The Version row's tap: NOVOSTI (WhatsNewScreen). */
    onOpenWhatsNew: () => void;
}

/**
 * Postavke › O aplikaciji Na Terenu (task 39; weAndMe's screens/AboutScreen, its task 38), the last section of Postavke:
 *
 *   Verzija   the number (" · 1a2b3c4d" while an over-the-air update runs), which code runs under it, a tap opens NOVOSTI --
 *             and the updates block under it (Provjeri ažuriranja / Ponovno pokreni za ažuriranje), both moved from
 *             Postavke › Račun unchanged (task 37)
 *   Pravno    the privacy policy and the terms of use (were Postavke › Privatnost) and the club's data processing agreement
 *             (the site's /dpa summary, new here), on the website
 *   Kontakt   Pišite nam, the address the legal pages give
 *
 * and "Na Terenu 0.0.1" at the foot, as Postavke had it. The order is utils/settingsView.ts ABOUT_SECTIONS. A pushed screen
 * of its own (`{ screen: 'about' }`, /postavke/o-aplikaciji), so Natrag and the left-edge swipe return to Postavke.
 *
 * **Task 65, one hand** (docs/LAYOUT-ONE-HAND.md §2 "O aplikaciji", Appendix A.33 items 310–312): on a `Page`, every line a `Row`
 * -- Verzija (`settings-version`, the number its value, which code runs its second line `settings-update-running`, → Novosti),
 * Provjeri ažuriranja with its status as the second line (`settings-update-check`), the legal pages and Pišite nam ↗
 * (`about-<privacyPolicy|terms|dpa>`, `about-contact`) -- and **Ponovno pokreni za ažuriranje the page's bottom button while a
 * fix waits** (`settings-update-restart`), greyed with today's words while the restart is held. Nothing of the updates on the
 * web, as before.
 */
export default function AboutScreen({ onClose, onOpenWhatsNew }: AboutScreenProps) {
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const appVersion = useUserSettingsStore((s) => s.appVersion);
    const runningLine = useRunningLine();
    const restartWaiting = useRestartWaiting();
    const site = configEnv().web.siteUrl;

    const open = (url: string) => { void Linking.openURL(url).catch(() => { /* nowhere to go */ }); };

    const link = (key: 'privacyPolicy' | 'terms' | 'dpa', label: string) => (
        <Row title={label} external onPress={() => open(`${site}${LEGAL_PATHS[key]}`)} testID={`about-${key}`} />
    );

    const row = (key: AboutRow) => {
        switch (key) {
            case 'version':
                // Task 37: which code runs (built-in, the fallback, the update with its date) and the channel, or that updates
                // are off in this build; nothing on the web. Its own line in the row's slot, so it keeps its testID
                // (settings-update-running); VoiceOver hears it in the row's label.
                return (
                    <Row title={t('settings.versionLabel')} value={versionValue(appVersion, OTA_LABEL)} onPress={onOpenWhatsNew}
                        accessibilityLabel={[t('settings.versionLabel'), versionValue(appVersion, OTA_LABEL), runningLine].filter(Boolean).join(', ')}
                        testID="settings-version">
                        {runningLine ? <Text style={styles.line} testID="settings-update-running">{runningLine}</Text> : null}
                    </Row>
                );
            case 'updates':
                // Provjeri ažuriranja; nothing where updates are off (UpdatesRow decides).
                return <UpdatesRow />;
            case 'privacyPolicy':
                return link('privacyPolicy', t('settings.privacyPolicy'));
            case 'terms':
                return link('terms', t('settings.termsOfService'));
            case 'dpa':
                return link('dpa', t('settings.dpa'));
            case 'contact':
                return (
                    <Row title={t('settings.yourDataWrite')} line={CONTACT_EMAIL} external
                        onPress={() => open(`mailto:${CONTACT_EMAIL}?subject=Na%20Terenu`)} testID="about-contact" />
                );
        }
    };

    return (
        <View style={styles.container}>
            <Page
                header={<ScreenHeader title={t('settings.aboutTitle')} back={{ label: t('settings.back'), onPress: onClose }} />}
                bottom={restartWaiting ? <UpdatesRestart /> : null}
                testID="about-screen"
            >
                {ABOUT_SECTIONS.map(({ section, title, rows }) => (
                    <View key={section} style={{ gap: sizes.gap }}>
                        {title ? <Text style={styles.heading} accessibilityRole="header">{t(title)}</Text> : null}
                        {rows.map((r) => <React.Fragment key={r}>{row(r)}</React.Fragment>)}
                    </View>
                ))}
                <Text style={styles.line}>{t('settings.version', { version: appVersion })}</Text>
            </Page>
        </View>
    );
}
