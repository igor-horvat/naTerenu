import { IConfig } from './configEnv.interface';

// Na Terenu app - Development (the Staronaut box's dev profile; PLAN §1.5)
export const configEnvDev: IConfig = {
    api: {
        baseUrl: 'https://api.dev.naterenu.app',
        timeout: 10000,
    },

    web: {
        appUrl: 'https://app.dev.naterenu.app',
        siteUrl: 'https://dev.naterenu.app',
        srvUrl: 'https://admin.dev.naterenu.app',
    },

    notifications: {
        enabled: true,
        sound: true,
        badge: true,
    },

    debug: {
        enabled: false,
        logLevel: 'warn' as const,
    },
};
