import type { IConfig } from './configEnv.interface';

import { configEnvCode } from './configEnv.code';
import { configEnvDev } from './configEnv.dev';
import { configEnvProd } from './configEnv.prod';

// Three profiles, read from `import.meta.env.VITE_APP_ENV`: Vite inlines it at build time,
// so the profile is baked into each `npm run build:*` artifact.
const resolveConfig = (): IConfig => {
    const appEnv = import.meta.env.VITE_APP_ENV;

    if (appEnv === 'production' || appEnv === 'prod') {
        return configEnvProd;
    }
    if (appEnv === 'development' || appEnv === 'dev') {
        return configEnvDev;
    }
    // 'coding' / 'code' / anything unset
    return configEnvCode;
};

export const config: IConfig = resolveConfig();

// Injected by vite.config.ts from package.json. Shown in the footer.
//
// NOT a version gate: the API checks AppVersion on POST /login only, and this site never
// signs anyone in ('web' is a valid AppName; nothing here can trip it).
export const APP_VERSION: string = __APP_VERSION__;

if (config.debug.enabled) {
    console.log(`[naTerenuWeb] env=${config.name} version=${APP_VERSION} api=${config.api.baseUrl}`);
}

export type { IConfig, IApiConfig, IDebugConfig } from './configEnv.interface';
