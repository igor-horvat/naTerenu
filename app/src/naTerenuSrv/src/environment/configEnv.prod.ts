import type { IConfig } from './configEnv.interface';

// Configuration for naTerenu Admin Console — Production
//
// Deployed to https://admin.naterenu.app, talking to the production API
// (the API configEnv.prod.ts), whose cors.accConAllowOrigin lists this origin.
export const configEnvProd: IConfig = {
    name: 'production',

    api: {
        baseUrl: 'https://api.naterenu.app',
        timeout: 20000,
    },

    debug: {
        enabled: false,
        logLevel: 'error',
    },
};
