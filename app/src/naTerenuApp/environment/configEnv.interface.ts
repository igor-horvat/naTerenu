export interface IApiConfig {
    baseUrl: string;
    timeout: number;
    headers?: Record<string, string>;
}

export interface INotificationConfig {
    enabled: boolean;
    sound: boolean;
    badge: boolean;
}

export interface IDebugConfig {
    enabled: boolean;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export interface IWebConfig {
    /**
     * The public site of this environment (naTerenuWeb): the sign-up form links its
     * Terms and Privacy pages. It must be the site that matches this build's API.
     */
    siteUrl: string;
    /**
     * The app's web build of this environment (PLAN §1.5: app.naterenu.app): the host of the
     * sign-up form (`/k/<slug>/upis`) and the claim code (`/p/<code>`), tasks 06, 10 and 11.
     */
    appUrl: string;
    /** The console of this environment (naTerenuSrv): "Otvori konzolu" in "Klub" mode, for the board. */
    srvUrl: string;
}

export interface IConfig {
    api: IApiConfig;
    web: IWebConfig;
    notifications: INotificationConfig;
    debug: IDebugConfig;
}

