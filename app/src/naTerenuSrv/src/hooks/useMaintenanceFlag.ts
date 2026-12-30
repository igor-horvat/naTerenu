import { useCallback, useEffect, useState } from 'react';

import { useApiClient } from '@library/providers/ApiClientProvider';
import { APP_VERSION, IS_KLUB } from '@/environment';

/**
 * Fired after any write to the switches, so the banner reflects a flip immediately
 * rather than up to a poll interval later. The operator who just turned maintenance on
 * is watching for confirmation, and "wait 30 seconds to see whether it worked" is the
 * kind of gap that gets a flag flipped twice.
 */
export const FLAGS_CHANGED_EVENT = 'naterenusrv:flags-changed';

export const announceFlagsChange = (): void => {
    try {
        window.dispatchEvent(new Event(FLAGS_CHANGED_EVENT));
    } catch {
        // Not worth failing a successful write over.
    }
};

interface MaintenanceFlag {
    /** null until the first read lands — "not looked yet" is not "off". */
    enabled: boolean | null;
    message: string;
    refresh: () => void;
}

/**
 * Is the platform in maintenance right now? (busLineSrv's hook, read from
 * GET /admin/flags instead of the AppConfig list.)
 *
 * Polled rather than pushed, because there is nothing to push with: the flag lives in
 * `AppConfig` and the API reads it through a 10-second cache. 30 seconds is chosen
 * against what it costs — one read per open console tab, and only staff have one open
 * — versus what it buys: nobody leaves a window running because the banner that says
 * so was on a screen they had already left.
 *
 * Mounted ONCE, by AppShell. A per-screen copy would multiply the poll by however
 * many screens happened to use it.
 *
 * `platform` (Users.Role <= 1, only ever on our build) reads GET /admin/flags; a club's
 * board may not (403), so the clubs' build reads the same switch from the public GET
 * /check/version. Both through the API client here, not adminService: that is our
 * admin's service, and the clubs' build carries none of it (task 75).
 */
export const useMaintenanceFlag = (platform: boolean): MaintenanceFlag => {
    const { get } = useApiClient();
    const [enabled, setEnabled] = useState<boolean | null>(null);
    const [message, setMessage] = useState('');
    const [token, setToken] = useState(0);

    const refresh = useCallback(() => setToken((n) => n + 1), []);

    useEffect(() => {
        let cancelled = false;

        const read = async () => {
            // `!IS_KLUB` folds at the build: the klub bundle carries no /admin/ path at all.
            const response = !IS_KLUB && platform
                ? await get<{ maintenance?: { enabled: boolean; message: string } }>('/api/v1/admin/flags')
                : await get<{ maintenance?: { enabled: boolean; message: string } }>(`/api/v1/check/version?app=srv&v=${encodeURIComponent(APP_VERSION)}`);
            if (cancelled) return;
            if (!response.success || !response.data?.maintenance) {
                // Could not look. Deliberately leaves the previous answer standing
                // rather than reporting "off": a failed read must never be the reason
                // a live maintenance window stops being announced.
                return;
            }
            setEnabled(response.data.maintenance.enabled === true);
            setMessage(response.data.maintenance.message ?? '');
        };

        void read();
        const id = window.setInterval(() => { void read(); }, 30000);
        window.addEventListener(FLAGS_CHANGED_EVENT, read);

        return () => {
            cancelled = true;
            window.clearInterval(id);
            window.removeEventListener(FLAGS_CHANGED_EVENT, read);
        };
        // flags() comes from a hook returning a fresh object each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, platform]);

    return { enabled, message, refresh };
};
