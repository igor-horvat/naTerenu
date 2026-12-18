import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

export interface VersionCheckResult {
    ok: boolean;
    minVersion: string;
    expireWarning: boolean;
    /**
     * The floor's expire date (`min_required_version_expire_<app>`) as a calendar day,
     * 'YYYY-MM-DD', or null (API 2026-10-26). A DAY, not an instant: count local days to
     * it. Optional because an older API does not send it, and absent reads as none.
     */
    expireDate?: string | null;
    /** Which per-app AppConfig row answered, or null when the global fallback did. */
    app?: string | null;
    /**
     * The version announced as current for this app (`app_version_<app>`, the console's
     * Configuration page), or null when none is, or while the console's "announce in 1
     * hour" holds it back (busLine API 2026-10-14 / 10-22). Refuses nothing: the phone
     * app shows an update card on Home while it is below it. Optional because an older
     * API does not send it, and absent reads as "nothing announced".
     */
    latestVersion?: string | null;
    /** Maintenance mode (DB 23): this route stays open during a window. */
    maintenance?: { enabled: boolean; message: string };
    /**
     * Where "Update required" sends people (DB 25): the store listing per platform, or
     * null where the server has none yet. Absent from an older API.
     */
    storeUrl?: { ios: string | null; android: string | null };
}

export const useCheckService = () => {
    const { get, appName } = useApiClient();

    const token = (): Promise<ApiResponse<boolean>> => get<boolean>('/api/v1/check/token');

    /**
     * `minVersion` comes from this app's own AppConfig row (`min_required_version_<app>`),
     * so a phone release raising its floor never reports "update required" to the console
     * or the finder. Falls back to the global row when the host app set no appName.
     */
    const versionCheck = (v: string): Promise<ApiResponse<VersionCheckResult>> =>
        get<VersionCheckResult>(
            `/api/v1/check/version?v=${encodeURIComponent(v)}${appName ? `&app=${encodeURIComponent(appName)}` : ''}`,
        );

    return { token, versionCheck };
};

