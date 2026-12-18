import { IConfig } from './configEnv.interface';

// Na Terenu app - Production (PLAN §1.5)
export const configEnvProd: IConfig = {
    api: {
        baseUrl: 'https://api.naterenu.app',
        timeout: 10000,
    },

    web: {
        appUrl: 'https://app.naterenu.app',
        siteUrl: 'https://naterenu.app',
        srvUrl: 'https://admin.naterenu.app',
    },

    notifications: {
        enabled: true,
        sound: true,
        badge: true,
    },

    debug: {
        enabled: false,
        logLevel: 'error' as const,
    },
};
