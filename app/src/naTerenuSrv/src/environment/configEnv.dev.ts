import type { IConfig } from './configEnv.interface';

// Configuration for naTerenu Admin Console — Development
//
// The two builds of this profile (task 75, environment/console.ts): ours on
// https://admin.dev.naterenu.app (`npm run build:dev`) and the clubs' on
// https://klub.dev.naterenu.app (`npm run build:klub:dev`), both talking to the dev
// API on api.dev.naterenu.app. Both origins have to be in the API's
// cors.accConAllowOrigin for the dev profile (the API's hosts.ts names them).
// Production is admin / klub / api.naterenu.app (configEnv.prod.ts).
export const configEnvDev: IConfig = {
    name: 'development',

    api: {
        baseUrl: 'https://api.dev.naterenu.app',
        timeout: 20000,
    },

    consoles: {
        staff: 'https://admin.dev.naterenu.app',
        klub: 'https://klub.dev.naterenu.app',
    },

    debug: {
        enabled: true,
        logLevel: 'warn',
    },
};
