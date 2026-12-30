import type { IConfig } from './configEnv.interface';

// Configuration for naTerenu Admin Console — Production
//
// Deployed twice (task 75, environment/console.ts): ours to https://admin.naterenu.app
// (`npm run build:prod`) and the clubs' to https://klub.naterenu.app
// (`npm run build:klub:prod`), both talking to the production API (the API
// configEnv.prod.ts), whose cors.accConAllowOrigin lists both origins.
export const configEnvProd: IConfig = {
    name: 'production',

    api: {
        baseUrl: 'https://api.naterenu.app',
        timeout: 20000,
    },

    consoles: {
        staff: 'https://admin.naterenu.app',
        klub: 'https://klub.naterenu.app',
    },

    debug: {
        enabled: false,
        logLevel: 'error',
    },
};
