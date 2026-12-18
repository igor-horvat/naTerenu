import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useClubAnnouncementsService, type AnnouncementPref } from '@library/services/clubAnnouncementsService';

import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { makeStyles } from '../../screens/SettingsScreen/styles';
import { Row } from '../Row';

/**
 * ☰ → POSTAVKE → OBAVIJESTI KLUBOVA (right after Obavijesti since task 39; PLAN §4.10 step 2; task 19; iZgrada's
 * per-person settings): for each club whose announcements can reach me, push and e-mail on / off (both on until switched
 * off). An important announcement still comes by e-mail -- the note says so. Each switch is saved at once (PUT
 * /club-announcements/settings); the list is the API's.
 *
 * **Task 65, one hand** (docs/LAYOUT-ONE-HAND.md §2 "Postavke"): its title, then per club the name and two SWITCH ROWS ("Push
 * obavijesti", "E-pošta" / "E-pošta (račun nema adresu)", off without an address, as before), the note at the Size setting's
 * size (an inline 13 pt until then). A switch flips at once and is saved; **a failed save puts it back and says so**
 * ("Nije spremljeno. …", it stayed flipped). **A failed load says so** with a retry (`settings-announcements-failed`: the
 * section was missing). Still nothing when the API says no club's announcements reach me.
 */
export function ClubAnnouncementPrefs() {
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const svc = useClubAnnouncementsService();
    const [prefs, setPrefs] = useState<AnnouncementPref[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);

    const load = useCallback(() => {
        setLoadError(null);
        void svc.prefs().then((r) => {
            if (r.success && r.data) setPrefs(r.data.prefs); else setLoadError(r.error ?? t('ann.prefs.failed'));
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { load(); }, [load]);

    const save = async (clubID: number, which: 'push' | 'email', sw: { PushOn?: number; EmailOn?: number }) => {
        const before = prefs;
        setBusy(`${which}-${clubID}`);
        setPrefs((p) => (p ?? []).map((x) => (x.ClubID === clubID ? { ...x, ...sw } : x)));
        const r = await svc.prefsSave(clubID, sw);
        setBusy(null);
        if (r.success && r.data) { setPrefs(r.data.prefs); setError(null); } else { setPrefs(before); setError(r.error ?? t('ann.saveFailed')); }
    };

    if (loadError) {
        return (
            <View style={{ gap: sizes.gap }}>
                <Text style={styles.heading} accessibilityRole="header">{t('ann.prefs.title')}</Text>
                <Row title={t('ann.prefs.failed')} line={loadError === t('ann.prefs.failed') ? null : loadError} wrap onPress={load}
                    testID="settings-announcements-failed" />
            </View>
        );
    }
    if (!prefs || prefs.length === 0) return null;
    return (
        <View style={{ gap: sizes.gap }} testID="settings-announcements">
            <Text style={styles.heading} accessibilityRole="header">{t('ann.prefs.title')}</Text>
            {prefs.map((p) => (
                <View key={p.ClubID} style={{ gap: sizes.gap }}>
                    <Text style={styles.line} accessibilityRole="header">{p.ClubName}</Text>
                    <Row
                        title={t('ann.prefs.push')}
                        accessibilityLabel={`${p.ClubName}, ${t('ann.prefs.push')}`}
                        toggle={{ on: p.PushOn === 1, busy: busy === `push-${p.ClubID}`, onChange: (v) => { void save(p.ClubID, 'push', { PushOn: v ? 1 : 0 }); } }}
                        testID={`settings-ann-push-${p.ClubID}`}
                    />
                    <Row
                        title={p.HasEmail === 1 ? t('ann.prefs.email') : t('ann.prefs.noEmail')}
                        accessibilityLabel={`${p.ClubName}, ${p.HasEmail === 1 ? t('ann.prefs.email') : t('ann.prefs.noEmail')}`}
                        disabled={p.HasEmail !== 1}
                        toggle={{ on: p.EmailOn === 1, busy: busy === `email-${p.ClubID}`, onChange: (v) => { void save(p.ClubID, 'email', { EmailOn: v ? 1 : 0 }); } }}
                        testID={`settings-ann-email-${p.ClubID}`}
                    />
                </View>
            ))}
            <Text style={styles.line}>{t('ann.prefs.note')}</Text>
            {error ? <Text style={styles.error} accessibilityLiveRegion="polite" testID="settings-announcements-error">{error}</Text> : null}
        </View>
    );
}
