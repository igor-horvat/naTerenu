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

export interface IConfig {
    /** Which profile produced this config — shown on the Home screen. */
    name: 'coding' | 'development' | 'production';
    api: IApiConfig;
    debug: IDebugConfig;
}
