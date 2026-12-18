import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { running, updatesOn, updatesShown, useAppUpdates, useUpdateReady } from '../../hooks/useAppUpdates';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useRestartHold } from '../../hooks/useRestartHold';
import { BottomButton } from '../../components/BottomButton';
import { Row } from '../../components/Row';
import { checkText, holdText, runningText, shownPhase, versionSuffix } from '../../utils/updateStatus';
import { dateLocale } from '../../utils/dateLocale';

/**
 * " · 1a2b3c4d" after the version while an over-the-air update runs (task 28): the first 8 characters of the EAS Update
 * id, as expo.dev shows it; empty for the bundle the build came with and wherever updates are off (the web, the `coding`
 * variant, a build made before its EAS project existed, __DEV__). An update keeps the store build's version number, so
 * without this two different bundles read alike in a report.
 */
export const OTA_LABEL = versionSuffix(running);

/**
 * The Version row's second line (task 37; weAndMe's task 28; on the About page since task 39): which code runs and its
 * channel ("Ugrađeni kod · kanal development", "Ažuriranje 1a2b3c4d · 20. studenoga 2026. 14:05 · kanal development"), or
 * that over-the-air updates are off in this build (the coding build, Metro, every build until its EAS project exists).
 * Null on the web: the web app gets a new version with the next deploy.
 */
export function useRunningLine(): string | null {
    const { t } = useTranslation('app');
    if (!updatesShown) return null;
    return runningText(t, running, (d) => d.toLocaleString(dateLocale(), {
        day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }));
}

/**
 * The About page's check (task 37, weAndMe's; Postavke › Račun › Verzija until task 39 moved it here unchanged, as weAndMe's
 * task 38 did): **Provjeri ažuriranja** (check → download, the same check the app makes by itself, hooks/useAppUpdates), with
 * how it went as its second line. In offline mode it says so and asks nothing. Nothing at all in a build with updates off: a
 * button there could only fail.
 *
 * **Task 65, one hand** (docs/LAYOUT-ONE-HAND.md §2 "O aplikaciji"): a `Row` (`settings-update-check`), its status the second
 * line, also while a fix waits ("Ažuriranje je preuzeto."); **Ponovno pokreni za ažuriranje** is the page's bottom button
 * (`UpdatesRestart` below; it was this row's place while a fix waited).
 */
export function UpdatesRow() {
    const { t } = useTranslation('app');
    const phase = useAppUpdates((s) => s.phase);
    const message = useAppUpdates((s) => s.message);
    const check = useAppUpdates((s) => s.check);
    const ready = useUpdateReady();
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    if (!updatesOn) return null;

    const shown = shownPhase(phase, ready);
    const status = checkText(t, shown, message);
    const working = shown === 'checking' || shown === 'downloading';
    const off = isOffline || working;
    return (
        <Row
            title={isOffline ? t('settings.updates.checkOffline') : t('settings.updates.check')}
            line={status && !isOffline ? status : null}
            wrap
            chevron={false}
            disabled={off}
            onPress={() => { void check(); }}
            testID="settings-update-check"
        >
            {working ? <ActivityIndicator style={styles.spinner} /> : null}
        </Row>
    );
}

/** A fix waits for the restart (and no new check is running): the About page then has its bottom button. */
export function useRestartWaiting(): boolean {
    const phase = useAppUpdates((s) => s.phase);
    const ready = useUpdateReady();
    if (!updatesOn) return false;
    const shown = shownPhase(phase, ready);
    return ready && shown !== 'checking' && shown !== 'downloading';
}

/**
 * **Ponovno pokreni za ažuriranje**, the About page's bottom button while a fix waits (task 65; this file's row until then):
 * the restart the ready bar also offers, the same `restart()`. While attendance taps wait to be sent or something is being
 * saved, sent or typed, it is greyed and says what it waits for above it, in today's words (`holdText`). THE APP NEVER
 * RESTARTS ON ITS OWN: only this and the bar call `restart()` (utils/__tests__/updateRun.test.ts).
 */
export function UpdatesRestart() {
    const { t } = useTranslation('app');
    const restart = useAppUpdates((s) => s.restart);
    const hold = useRestartHold();
    const waits = hold !== null;
    return (
        <BottomButton
            label={t('settings.updates.restart')}
            onPress={() => { void restart(); }}
            disabled={waits}
            reason={holdText(t, hold)}
            testID="settings-update-restart"
        />
    );
}

const styles = StyleSheet.create({ spinner: { alignSelf: 'flex-start' } });
