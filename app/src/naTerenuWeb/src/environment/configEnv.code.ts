import type { IConfig } from './configEnv.interface';

// The site locally (code profile).
//
// The API host FOLLOWS THE BROWSER: opened at http://localhost:5974 the API is
// localhost:5190, and opened from a phone at http://192.168.x.y:5974 it is that address's
// :5190, with no edit. The port is the API's code profile (api/src/configs/configEnv.code.ts
// httpPort, PLAN §1.3), and the origin this is served from must be in its CORS list
// (5974 and 4974 are; LAN addresses too).
const API_PORT = 5190;
/** The app's Metro web server (`npm run web` in naTerenuApp, PLAN §1.3). */
const APP_WEB_PORT = 8095;
/**
 * The clubs' console on the Mac (task 75; ~/_mycode/_docs/PORTS.txt): its Vite on 5975, its build's preview on 4976. A site
 * served by its own preview (4974) links klub's preview, the dev server (5974) klub's dev server (the console's own rule,
 * naTerenuSrv/src/environment/configEnv.code.ts CONSOLE_PORTS).
 */
const KLUB_PORTS = { vite: 5975, preview: 4976 } as const;
const SITE_PREVIEW_PORT = '4974';

const sameHost = (port: number): string => {
    // No window (a test): loopback.
    if (typeof window === 'undefined') return `http://localhost:${port}`;
    const { protocol, hostname } = window.location;
    return `${protocol}//${hostname}:${port}`;
};

const klubPort = (): number =>
    (typeof window !== 'undefined' && window.location.port === SITE_PREVIEW_PORT ? KLUB_PORTS.preview : KLUB_PORTS.vite);

export const configEnvCode: IConfig = {
    name: 'coding',
    appScheme: 'naterenucode',
    appWebUrl: sameHost(APP_WEB_PORT),
    siteUrl: 'http://localhost:5974',
    klubUrl: sameHost(klubPort()),

    api: {
        baseUrl: sameHost(API_PORT),
        timeout: 15000,
    },

    debug: {
        enabled: true,
        logLevel: 'debug',
    },
};
