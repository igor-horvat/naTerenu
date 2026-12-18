import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { appChangesIn, currentRelease, releaseKey, releaseLabel, type AppChanges, type Release } from '@library/utils/changelogView';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useUserSettingsStore } from '../../stores/useUserSettingsStore';
import { Page } from '../../components/Page';
import { ScreenHeader } from '../../components/ScreenHeader';
import changelog from '../../assets/changelog.json';
import { makeStyles } from '../SettingsScreen/styles';

/** NOVOSTI: assets/changelog.json, newest first (a version and each of its updates, each its own entry). */
const changelogEntries = changelog as Release<AppChanges>[];

/**
 * NOVOSTI (task 39; weAndMe's screens/AboutScreen/WhatsNewScreen.tsx): `assets/changelog.json`, newest first, the running
 * version marked "Ova verzija". Opened from O aplikaciji › Verzija and from Postavke › Novosti (`{ screen: 'whatsnew' }`,
 * /postavke/novosti). Until task 39 it was Postavke' changelog sheet (task 37's entries); moved unchanged.
 *
 * **Task 65, one hand** (docs/LAYOUT-ONE-HAND.md §2 "Novosti", Appendix A.33 item 313): as before, a list to read (no targets, no
 * empty state), on a `Page`; each entry a card (`changelog-<key>`) with "v0.0.1" / "v0.0.1, ažuriranje N", **"Ova verzija" in
 * words at the tile label's size** (a 10 pt pill until then) and the date, then its lines; the sizes follow Veličina.
 */
export default function WhatsNewScreen({ onClose }: { onClose: () => void }) {
    const styles = useThemedStyles(makeStyles);
    const { t, i18n } = useTranslation('app');
    // As before (the library's utils/__tests__/changelogView.test.ts reads this line).
    const settings = useUserSettingsStore();
    const currentChangelog = currentRelease(changelogEntries, settings.appVersion);

    return (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('settings.changelogTitle')} back={{ label: t('settings.back'), onPress: onClose }} />} testID="whatsnew-screen">
                {changelogEntries.map((entry, idx) => {
                    // A version and each of its updates are separate entries, newest first; an update keeps its version's
                    // number and carries `update` ("v0.0.1, ažuriranje 2"). The current one is the first with the app's
                    // version (library/utils/changelogView.ts, task 37).
                    const isCurrent = idx === currentChangelog;
                    return (
                        <View key={releaseKey(entry)} style={[styles.entry, isCurrent && styles.entryCurrent]} testID={`changelog-${releaseKey(entry)}`}>
                            <View style={styles.entryHead}>
                                <Text style={styles.entryTitle} accessibilityRole="header">v{releaseLabel(t, entry)}</Text>
                                {isCurrent ? <Text style={styles.entryCurrentWord}>{t('settings.changelogCurrent')}</Text> : null}
                                {entry.date ? <Text style={styles.entryDate}>{entry.date}</Text> : null}
                            </View>
                            {appChangesIn(entry.changes, i18n.language).map((c, i) => (
                                <Text key={i} style={styles.entryLine}>•  {c}</Text>
                            ))}
                        </View>
                    );
                })}
            </Page>
        </View>
    );
}
