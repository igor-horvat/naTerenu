import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistJSONStorage, readSettled } from './persistStorage';

import appJson from '../app.json';
import { mergeStoredGate } from '../utils/versionGate';
import { isCalendarDay } from '../utils/updateDeadline';

interface VersionCheckState {
    /** "YYYY-MM-DD" of the last time we hit /check/version; null = never. */
    lastCheckedDate: string | null;
    /**
     * Server said the current app build is below min_required_version. Asked at every
     * start, and on every return to the foreground while it is set (hooks/useVersionGate,
     * busLine 2026-10-26); cleared locally at hydration once this build meets the stored
     * floor (see `merge` below).
     */
    updateRequired: boolean;
    /** Server-reported min version (latest known). */
    minVersion: string | null;
    /** Server-reported soft "update required soon" hint. */
    expireWarning: boolean;
    /** When the last check ANSWERED (ms). The foreground re-check waits an hour after it. */
    lastCheckedAt: number | null;
    /**
     * The store listing the server says "Update required" should open (DB 25). Kept, so a
     * blocked app still has the link when it is opened offline.
     */
    storeUrl: { ios: string | null; android: string | null } | null;
    /**
     * The version announced as current (`app_version_app`, GET /check/version
     * `latestVersion`), or null when none is. Drives the update card on Home
     * (UpdateAvailableCard); refuses nothing.
     */
    latestVersion: string | null;
    /**
     * The announced version whose card the person closed. The card stays away for that
     * version only and comes back by itself when a newer one is announced.
     */
    dismissedUpdateVersion: string | null;
    /**
     * `min_required_version_expire_app` as a local calendar day, 'YYYY-MM-DD', or null
     * (GET /check/version `expireDate`). Puts a deadline on the update card
     * (utils/updateDeadline); refuses nothing.
     */
    expireDate: string | null;
    /** `<expireDate>|<tier>` of the deadline card the person closed; a nearer tier comes back. */
    dismissedDeadline: string | null;

    setLastCheckedDate: (date: string) => void;
    setUpdateRequired: (required: boolean) => void;
    setMinVersion: (v: string | null) => void;
    setExpireWarning: (w: boolean) => void;
    setLatestVersion: (v: string | null) => void;
    dismissUpdate: (v: string) => void;
    /** Anything that is not a real 'YYYY-MM-DD' day is stored as null. */
    setExpireDate: (v: unknown) => void;
    dismissDeadline: (key: string) => void;
    clear: () => void;
}

const todayLocalDate = (): string => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
};

/** The first read from disk is over (see readSettled). An answer written before it would be lost. */
const versionCheckRead = readSettled();
export const isVersionCheckStoreSettled = versionCheckRead.isSettled;
export const versionCheckStoreSettled = versionCheckRead.whenSettled;

export const useVersionCheckStore = create<VersionCheckState>()(
    persist(
        (set) => ({
            lastCheckedDate: null,
            updateRequired: false,
            minVersion: null,
            expireWarning: false,
            lastCheckedAt: null,
            storeUrl: null,
            latestVersion: null,
            dismissedUpdateVersion: null,
            expireDate: null,
            dismissedDeadline: null,
            setLastCheckedDate: (lastCheckedDate) => set({ lastCheckedDate }),
            setUpdateRequired: (updateRequired) => set({ updateRequired }),
            setMinVersion: (minVersion) => set({ minVersion }),
            setExpireWarning: (expireWarning) => set({ expireWarning }),
            setLatestVersion: (latestVersion) => set({ latestVersion }),
            dismissUpdate: (dismissedUpdateVersion) => set({ dismissedUpdateVersion }),
            setExpireDate: (v) => set({ expireDate: isCalendarDay(v) ? v : null }),
            dismissDeadline: (dismissedDeadline) => set({ dismissedDeadline }),
            clear: () => set({
                lastCheckedDate: null,
                updateRequired: false,
                minVersion: null,
                expireWarning: false,
                lastCheckedAt: null,
                // The person's own choices go with the account.
                dismissedUpdateVersion: null,
                dismissedDeadline: null,
                // storeUrl, latestVersion and expireDate are kept: they are not about
                // this account, and the next sign-in's Home shows them before the next check.
            }),
        }),
        {
            name: 'version-check',
            storage: persistJSONStorage(),
            onRehydrateStorage: versionCheckRead.onRehydrateStorage,
            // The gate is persisted, and the copy outlives the build that earned it:
            // installing the newer version from the store kept the old `true` (busLine
            // 2026-10-26). Cleared here, on the way in, when the stored floor is one THIS
            // build meets: before it can reach the screen, with no network, and against
            // app.json's version, the string GET /check/version is asked about.
            // Unreadable or missing floor: kept, and the start check settles it.
            // The rule is utils/versionGate.ts' mergeStoredGate (pure, tested).
            merge: (persisted, current) =>
                mergeStoredGate(persisted as Partial<VersionCheckState> | undefined, current, appJson.expo.version),
        },
    ),
);

export const todayDateString = todayLocalDate;
