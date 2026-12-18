import React, { useEffect, useState } from 'react';
import { AppState, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BottomButton } from '../../components/BottomButton';
import { Page } from '../../components/Page';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Tile } from '../../components/Tile';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useVersionCheckStore } from '../../stores/useVersionCheckStore';
import { useUserSettingsStore } from '../../stores/useUserSettingsStore';
import { openStoreListing } from '../../hooks/useVersionGate';
import { STORE_UPDATES_APPLY, updateStoreName } from '../../utils/appUpdate';
import type { UpdateDeadlineTier } from '../../utils/updateDeadline';
import { updateCard } from '../../utils/versionGate';
import { dateLocale } from '../../utils/dateLocale';
import type { Toned } from '../../utils/tone';
import { makeStyles } from './styles';

/** The sentence for each tier. Literal keys, so the i18n key checks can see them. */
const DEADLINE_KEYS: Record<UpdateDeadlineTier, string> = {
    month: 'home.updateDeadlineMonth',
    week: 'home.updateDeadlineWeek',
    tomorrow: 'home.updateDeadlineTomorrow',
    today: 'home.updateDeadlineToday',
};

/** What the Nova verzija tile and its page show: null when this build is current (or on the web, where a deploy updates it). */
export interface UpdateView {
    latest: string;
    store: string;
    /** "Verzija X spremna je za instalaciju (App Store). Koristite Y." */
    body: string;
    /** The deadline's sentence (a month, a week, tomorrow, today), or null without one. */
    deadlineText: string | null;
    /** The tile's tone and its word (R10): "Ažurirajte uskoro" amber, "Ažurirajte odmah" red; none without a deadline. */
    tone: Toned | null;
    /** Sakrij's words: "Sakrij zasad" with a deadline, else "Sakrij do sljedeće verzije". */
    hideLabel: string;
    /** ✕ until task 48: hides THAT announced version (and THAT tier of the deadline); the next one brings it back. */
    hide: () => void;
}

/**
 * "New version available" (busLine 2026-10-14, ported 2026-10-28; a card on Home until task 48, now Početna's **Nova verzija**
 * tile and its page, docs/LAYOUT-ONE-HAND.md §2 "Početna").
 *
 * Shown while the version announced on the console's Configuration page (`app_version_app`, GET /check/version
 * `latestVersion`) is above this build's own version. It refuses nothing -- an install below the FLOOR gets the Update required
 * screen instead, and this stands aside for it. Ažuriraj opens the server's store link, else the store this build comes from
 * (hooks/useVersionGate's openStoreListing).
 *
 * Dismissible: an update is the person's own choice. Sakrij hides it for THAT announced version; the next announcement brings
 * it back. The answer is stored with the gate (useVersionCheckStore), so it also shows offline, from the last answer.
 *
 * With a DEADLINE (busLine 2026-10-26): when `min_required_version_expire_app` (/check/version `expireDate`) is 30 days away or
 * less, it says by when, in LOCAL calendar days (utils/updateDeadline), louder at each tier -- a month, a week, tomorrow, today
 * (the tile amber, then red, with its words). Only while this build is below the announced version. Sakrij then hides THAT tier
 * of that date; the next, nearer tier brings it back even for a version whose plain notice was closed.
 */
export function useUpdateView(): UpdateView | null {
    const { t } = useTranslation();
    const latest = useVersionCheckStore((s) => s.latestVersion);
    const dismissed = useVersionCheckStore((s) => s.dismissedUpdateVersion);
    const updateRequired = useVersionCheckStore((s) => s.updateRequired);
    const dismissUpdate = useVersionCheckStore((s) => s.dismissUpdate);
    const expireDate = useVersionCheckStore((s) => s.expireDate);
    const dismissedDeadline = useVersionCheckStore((s) => s.dismissedDeadline);
    const dismissDeadline = useVersionCheckStore((s) => s.dismissDeadline);
    const current = useUserSettingsStore((s) => s.appVersion);
    // Today, for counting days: renewed on every return to the foreground, since an app left open on Home overnight has
    // nothing else that would redraw the tile.
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') setNow(new Date());
        });
        return () => sub.remove();
    }, []);

    // When it shows, and with which deadline: utils/versionGate.ts' updateCard (pure, tested).
    const card = STORE_UPDATES_APPLY
        ? updateCard({ latestVersion: latest, current, updateRequired, dismissedUpdateVersion: dismissed, expireDate, dismissedDeadline }, now)
        : null;
    if (!card || !latest) return null;
    const { deadline, deadlineKey } = card;
    const store = updateStoreName();
    const urgent = deadline?.tier === 'tomorrow' || deadline?.tier === 'today';
    return {
        latest,
        store,
        body: t('appUpdate.body', { latest, store, current }),
        deadlineText: deadline
            ? t(DEADLINE_KEYS[deadline.tier], {
                // Day and long month: it sits inside a sentence ("30 November", HR "30. studenoga"), and is never more than 30 days off.
                date: deadline.date.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long' }),
                days: deadline.days,
            })
            : null,
        tone: deadline ? (urgent ? { kind: 'alert', word: t('home.updateDeadlineTitleNow') } : { kind: 'notice', word: t('home.updateDeadlineTitle') }) : null,
        hideLabel: deadline ? t('home.updateDeadlineHide') : t('appUpdate.hide'),
        hide: () => {
            dismissUpdate(latest);
            if (deadlineKey) dismissDeadline(deadlineKey);
        },
    };
}

/** Početna's Nova verzija tile: the version (or the deadline's words in its tone) and one line; it opens the page. */
export function UpdateTile({ view, onPress }: { view: UpdateView; onPress: () => void }) {
    const { t } = useTranslation();
    return (
        <Tile
            label={t('home.tile.update')}
            value={view.tone ? null : view.latest}
            tone={view.tone}
            context={view.deadlineText ?? t('appUpdate.title')}
            onPress={onPress}
            testID="home-update"
        />
    );
}

/** Nova verzija's page (an inner level of Početna): the deadline's sentence, the body, Sakrij · Ažuriraj at the bottom. */
export function UpdatePage({ view, onClose }: { view: UpdateView; onClose: () => void }) {
    const { t } = useTranslation();
    const styles = useThemedStyles(makeStyles);
    const [openFailed, setOpenFailed] = useState(false);
    return (
        <Page
            header={<ScreenHeader title={t('home.tile.update')} back={{ label: t('common.back'), onPress: onClose }} />}
            bottom={(
                <BottomButton
                    beside={{ label: view.hideLabel, look: 'secondary', onPress: () => { view.hide(); onClose(); }, testID: 'home-update-hide' }}
                    label={t('appUpdate.button')}
                    onPress={() => { void openStoreListing().then((ok) => setOpenFailed(!ok)); }}
                    testID="home-update-open"
                />
            )}
        >
            {view.tone ? <Text style={styles.pageHeading} accessibilityRole="header">{view.tone.word}</Text> : (
                <Text style={styles.pageHeading} accessibilityRole="header">{t('appUpdate.title')}</Text>
            )}
            {view.deadlineText ? <Text style={styles.pageText}>{view.deadlineText}</Text> : null}
            <Text style={styles.pageText}>{view.body}</Text>
            {openFailed ? <Text style={styles.pageError} accessibilityLiveRegion="polite">{t('appUpdate.openFailed', { store: view.store })}</Text> : null}
        </Page>
    );
}
