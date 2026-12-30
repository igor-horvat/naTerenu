import type { IConfig } from './configEnv.interface';

// The site on the dev host https://dev.naterenu.app (noindex), built by
// `app/bin/exportWebToAWSgen.sh` (TARGET=dev, the default) and talking to the dev API.
// The dev API's mailed links (verify, new password, invitation) land here. Hosts: PLAN §1.5,
// api/src/configs/hosts.ts.
export const configEnvDev: IConfig = {
    name: 'development',
    appScheme: 'naterenudev',
    appWebUrl: 'https://app.dev.naterenu.app',
    siteUrl: 'https://dev.naterenu.app',
    klubUrl: 'https://klub.dev.naterenu.app',

    api: {
        baseUrl: 'https://api.dev.naterenu.app',
        timeout: 20000,
    },

    debug: {
        enabled: true,
        logLevel: 'warn',
    },
};
