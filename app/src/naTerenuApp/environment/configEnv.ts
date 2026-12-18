import { IConfig } from './configEnv.interface';

import { configEnvCode } from './configEnv.code';
import { configEnvDev } from './configEnv.dev';
import { configEnvProd } from './configEnv.prod';

// Resolved once. Expo inlines EXPO_PUBLIC_* at build time, so the answer cannot
// change while the app is running — and without this the five log lines below
// fired on every call, including from component render paths, drowning the
// Metro console.
let resolved: IConfig | null = null;

export default (): IConfig => {
    if (resolved) return resolved;

    // EXPO_PUBLIC_APP_ENV ONLY. Every npm script and every EAS profile sets it.
    //
    // NODE_ENV (and the bare APP_ENV) are deliberately NOT consulted. Expo sets
    // NODE_ENV itself -- `development` for the dev server, `production` for an
    // export -- so a bare `npx expo start` (no npm script, so no
    // EXPO_PUBLIC_APP_ENV) resolved to configEnvDev and talked to the dev API on
    // the server. With it unset, the default branch below picks `code`, which is
    // what running the bundler by hand should mean.
    const appEnv = process.env.EXPO_PUBLIC_APP_ENV;

    console.log('EXPO_PUBLIC_APP_ENV:', process.env.EXPO_PUBLIC_APP_ENV);

    // The names are localApi.ts' profileOf (app.config.js' variants: unset or unknown is `code`), WRITTEN OUT HERE AS
    // LITERALS, NOT A CALL: Expo inlines EXPO_PUBLIC_APP_ENV, so an export folds these comparisons and drops the two
    // configs this build is not, and a bundle carries only its own hosts (scripts/postWebExport.js refuses a web bundle
    // that carries another's). Through profileOf(appEnv) every bundle carried all three (2026-12-18, ORDERTODO §37
    // item 3). environment/__tests__/configEnv.test.ts holds both lists to profileOf's, word for word.
    if (appEnv === 'production' || appEnv === 'prod') {
        console.log('====> configEnvProd');
        resolved = configEnvProd;
    } else if (appEnv === 'development' || appEnv === 'dev') {
        console.log('====> configEnvDev');
        resolved = configEnvDev;
    } else {
        console.log(appEnv === 'coding' || appEnv === 'code' ? '====> configEnvCode' : '====> configEnvCode (default)');
        resolved = configEnvCode;
    }

    return resolved;
}
