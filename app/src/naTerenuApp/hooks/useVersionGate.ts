import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { openStorePage } from '@library/utils/storeLink';

import { useCheckService, type VersionCheckResult } from '@library/services/checkService';
import type { ApiResponse } from '@library/types';
import appJson from '../app.json';
import { useMaintenanceStore } from '../stores/useMaintenanceStore';
import { useOfflineModeStore, isOfflineStoreSettled, offlineStoreSettled } from '../stores/useOfflineModeStore';
import {
    useVersionCheckStore, todayDateString, isVersionCheckStoreSettled, versionCheckStoreSettled,
} from '../stores/useVersionCheckStore';
import { foregroundCheckDue, readVersionAnswer } from '../utils/versionGate';

/**
 * The version GET /check/version is asked about: app.json's, the same string App.tsx puts
 * in useUserSettingsStore.appVersion. Read here directly because that store is filled by
 * an effect after the first render, and the start check must not wait for it.
 */
const INSTALLED_VERSION: string = appJson.expo.version;

/**
 * Both stores the check depends on have been read from disk. Until the offline store has,
 * `isOffline` reads its default `false`; until the gate store has, an answer written now
 * would be overwritten by the old copy when it lands.
 */
const storesReady = (): boolean => isVersionCheckStoreSettled() && isOfflineStoreSettled();

/** One /check/version request at a time: the start check, the foreground and "Check again" can coincide. */
let inFlight: Promise<boolean> | null = null;

/**
 * Ask GET /check/version and keep what it says. Resolves true when the server gave a
 * verdict, false when there was none (no network, an error, a body that is not the
 * answer). A request already in flight is shared, not repeated.
 *
 * A failed check changes nothing: it never sets the gate and never clears it. Only an
 * answer does -- or, with no network, this build meeting the stored floor (the store's
 * `merge`, at hydration).
 *
 * Refused (false, nothing asked) before both stores are read, and in offline mode, which
 * by design makes no API calls.
 */
function requestVersionCheck(
    versionCheck: (v: string) => Promise<ApiResponse<VersionCheckResult>>,
): Promise<boolean> {
    if (!storesReady() || useOfflineModeStore.getState().isOffline) return Promise.resolve(false);
    if (inFlight) return inFlight;
    const request = versionCheck(INSTALLED_VERSION)
        .then((res) => {
            inFlight = null;
            // The answer's reading is utils/versionGate.ts' readVersionAnswer (pure, tested):
            // null = no verdict (a 200 that is not the answer included), and nothing changes.
            const answer = readVersionAnswer(res);
            if (!answer) return false;
            useVersionCheckStore.setState({
                lastCheckedDate: todayDateString(),
                lastCheckedAt: Date.now(),
                ...answer.verdict,
            });
            if (answer.maintenance) useMaintenanceStore.getState().set(answer.maintenance.message);
            return true;
        })
        .catch(() => {
            inFlight = null;
            return false;
        });
    inFlight = request;
    return request;
}

/** Once per JS process, however often AppContent mounts: that is what a cold start is. */
let startCheckRan = false;
/** A check got a verdict this run. Until one has, every return to the foreground asks again. */
let gateSettled = false;

export interface VersionGate {
    /** "Check again" on the gate is waiting for the server. */
    checking: boolean;
    /**
     * The last "Check again" got no verdict (no network). Never set in offline mode, where
     * nothing is asked and "could not reach the server" would be untrue.
     */
    failed: boolean;
    /** Ask now; the gate goes away by itself if the answer allows it. */
    checkAgain: () => void;
}

/**
 * The forced update (devel-PLAN 3B.1), asked of the server signed in or not, since the
 * gate covers the login screen too (busLine 2026-10-26):
 *
 *  - at every cold start, once both stores are read from disk;
 *  - on every return to the foreground while the gate is up, or while no check has got
 *    through this run; otherwise at most once an hour;
 *  - when offline mode is switched off (nothing was asked meanwhile);
 *  - on "Check again" on the gate screen.
 *
 * Before this the check ran once a day, and the gate, once set, was only cleared by a
 * check: a floor lowered in the console, or the new build installed from the store, did
 * not reach a phone until the next day. Now installing a build that meets the stored floor
 * clears it at hydration, with no network (useVersionCheckStore's `merge`).
 *
 * The paid launch raises min_required_version_app on the server, and an app that stays
 * open in the background must not keep running an old build. App.tsx renders the blocking
 * screen from the store, and not in offline mode (the way out of it is behind the gate).
 *
 * THIS SHIPS IN THE FIRST PUBLIC BUILD ON PURPOSE: an installed app cannot be taught a new
 * rule later, only told to update by the rule it already has.
 */
export function useVersionGate(): VersionGate {
    const { versionCheck } = useCheckService();
    // useCheckService builds a fresh function every render; the effect below is mounted
    // once and must call the current one.
    const versionCheckRef = useRef(versionCheck);
    versionCheckRef.current = versionCheck;
    const [checking, setChecking] = useState(false);
    const [failed, setFailed] = useState(false);

    const check = useCallback(async (): Promise<boolean> => {
        const answered = await requestVersionCheck(versionCheckRef.current);
        if (answered) {
            gateSettled = true;
            // A note left by an earlier failed "Check again" is out of date now.
            setFailed(false);
        }
        return answered;
    }, []);

    useEffect(() => {
        if (!startCheckRan) {
            startCheckRan = true;
            void Promise.all([versionCheckStoreSettled(), offlineStoreSettled()]).then(() => check());
        }
        const sub = AppState.addEventListener('change', (state) => {
            if (state !== 'active') return;
            const { updateRequired, lastCheckedAt } = useVersionCheckStore.getState();
            if (foregroundCheckDue({ settled: gateSettled, updateRequired, lastCheckedAt }, Date.now())) {
                void check();
            }
        });
        const unsubOffline = useOfflineModeStore.subscribe((st, prev) => {
            if (prev.isOffline && !st.isOffline) void check();
        });
        return () => {
            sub.remove();
            unsubOffline();
        };
    }, [check]);

    const checkAgain = useCallback(() => {
        setChecking(true);
        setFailed(false);
        void check().then((answered) => {
            setChecking(false);
            setFailed(!answered && !useOfflineModeStore.getState().isOffline);
        });
    }, [check]);

    return { checking, failed, checkAgain };
}

/**
 * Open this app's store listing: the server's link when it has one (AppConfig
 * store_url_*, DB 25), else the store THIS build comes from (library/utils/storeLink,
 * busLine 2026-10-26): TestFlight for the dev app on an iPhone, Play by package name on
 * Android, the App Store's front page until the listing exists. Resolves false when
 * nothing could be opened. Used by the gate (App.tsx) and Home's update card.
 */
export const openStoreListing = (): Promise<boolean> => {
    const urls = useVersionCheckStore.getState().storeUrl;
    return openStorePage(Platform.OS === 'ios' ? urls?.ios : urls?.android);
};
