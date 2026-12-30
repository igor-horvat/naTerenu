import type { IConfig } from './configEnv.interface';
import { CONSOLE, OTHER_CONSOLE } from './console';

import { configEnvCode } from './configEnv.code';
import { configEnvDev } from './configEnv.dev';
import { configEnvProd } from './configEnv.prod';

// Same three-profile pattern as naTerenuApp/environment/configEnv.ts, but read
// from `import.meta.env.VITE_APP_ENV` — Vite only exposes VITE_-prefixed vars to
// client code, and it inlines them at build time, so the profile is baked into
// each `npm run build:*` artifact.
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

// Injected by vite.config.ts from package.json. Login sends it as AppVersion and
// the API rejects anything below the `min_required_version_srv` row in AppConfig —
// the console's own floor, independent of the phone app's release line.
export const APP_VERSION: string = __APP_VERSION__;

if (config.debug.enabled) {
    console.log(`[naTerenuSrv] console=${CONSOLE} env=${config.name} version=${APP_VERSION} api=${config.api.baseUrl}`);
}

/** The other console's address in this profile (task 75): where this build sends a person who belongs there. */
export const otherConsoleUrl = (): string => config.consoles[OTHER_CONSOLE];

export { CONSOLE, IS_KLUB, OTHER_CONSOLE } from './console';
export type { ConsoleKind } from './console';
export type { IConfig, IApiConfig, IConsolesConfig, IDebugConfig } from './configEnv.interface';
