// The site's configuration: the API, the debug switch, and where the app is (its URL
// scheme for "Otvori aplikaciju", its web build for "Otvori u pregledniku"). Its own copy,
// not the console's: the two apps are free to diverge and neither should break the other.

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
    /** Which profile produced this config: shown in the footer outside production. */
    name: 'coding' | 'development' | 'production';
    api: IApiConfig;
    debug: IDebugConfig;
    /**
     * The app's URL scheme for this profile: `naterenu` in production (PLAN §1.2), with
     * `dev` / `code` appended in the other profiles, as weAndMe and iZgrada do, so three
     * builds on one phone each open their own. Task 05 registers the same three.
     */
    appScheme: 'naterenucode' | 'naterenudev' | 'naterenu';
    /** The app's web build (PLAN §1.5, the `app` host): "Otvori u pregledniku", and the club request. */
    appWebUrl: string;
    /** This site's own address, no trailing slash: canonical links, the sitemap (vite.config.ts reads the prod one). */
    siteUrl: string;
    /**
     * The clubs' console (PLAN §1.5, the API's `hosts.klub`; tasks 75, 76): the landing's "Prijava za upravu kluba" in the
     * header and the footer. No trailing slash. The site never links our admin's console (admin.*): it is ours only.
     */
    klubUrl: string;
}
