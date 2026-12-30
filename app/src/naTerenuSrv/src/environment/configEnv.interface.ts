// Trimmed version of naTerenuApp's IConfig: the admin console has no map, no GPS,
// no compass and no push notifications, so it only carries `api` and `debug`.

export interface IApiConfig {
    baseUrl: string;
    timeout: number;
    headers?: Record<string, string>;
}

export interface IDebugConfig {
    enabled: boolean;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
}

/**
 * The two consoles of this profile (task 75; environment/console.ts): `staff` is ours (admin.*), `klub` the clubs' (klub.*).
 * Each build links to the OTHER one only: the board refused on admin is sent to klub, our admin refused on klub to admin,
 * and admin's old /club/... paths go to the same path on klub.
 */
export interface IConsolesConfig {
    staff: string;
    klub: string;
}

export interface IConfig {
    /** Which profile produced this config — shown on the Home screen. */
    name: 'coding' | 'development' | 'production';
    api: IApiConfig;
    /** The consoles' addresses, no trailing slash. */
    consoles: IConsolesConfig;
    debug: IDebugConfig;
}
