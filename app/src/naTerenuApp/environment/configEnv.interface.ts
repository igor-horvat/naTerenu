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
    /**
     * The clubs' console of this environment (naTerenuSrv's klub build, PLAN §1.5: klub.naterenu.app; task 75, admin.* until
     * then): "Otvori konzolu" in "Klub" mode (☰ and Danas) for the board, and the links in Obveze (`fix.path`, a `/club/...`
     * path the klub build has). The name stays: the console's AppName is 'srv' for both builds.
     */
    srvUrl: string;
}

export interface IConfig {
    api: IApiConfig;
    web: IWebConfig;
    notifications: INotificationConfig;
    debug: IDebugConfig;
}

