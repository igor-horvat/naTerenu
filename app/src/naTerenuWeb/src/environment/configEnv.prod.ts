import type { IConfig } from './configEnv.interface';

// The site on https://naterenu.app (TARGET=prod in app/bin/exportWebToAWSgen.sh). It talks
// to the production API, whose CORS list names this origin and whose mailed links point
// back here. Hosts: PLAN §1.5, api/src/configs/hosts.ts.
export const configEnvProd: IConfig = {
    name: 'production',
    appScheme: 'naterenu',
    appWebUrl: 'https://app.naterenu.app',
    siteUrl: 'https://naterenu.app',
    klubUrl: 'https://klub.naterenu.app',

    api: {
        baseUrl: 'https://api.naterenu.app',
        timeout: 20000,
    },

    debug: {
        enabled: false,
        logLevel: 'error',
    },
};
