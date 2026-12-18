import type { IConfig } from './configEnv.interface';

// Configuration for naTerenu Admin Console — Development
//
// This is the build that gets deployed to https://admin.dev.naterenu.app,
// talking to the dev API on api.dev.naterenu.app. That origin has to be in
// the API's cors.accConAllowOrigin for the dev profile.
// Production is admin.naterenu.* / api.naterenu.* (configEnv.prod.ts).
export const configEnvDev: IConfig = {
    name: 'development',

    api: {
        baseUrl: 'https://api.dev.naterenu.app',
        timeout: 20000,
    },

    debug: {
        enabled: true,
        logLevel: 'warn',
    },
};
