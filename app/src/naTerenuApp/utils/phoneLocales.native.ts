import { requireOptionalNativeModule } from 'expo';

import type { LocalizationLike } from './deviceLanguage';

/**
 * The phone's languages through `expo-localization` (task 36; eventDrawMe's task 19 and weAndMe's
 * task 36 read them the same way): iOS and Android only -- Metro takes this file for them, and
 * `phoneLocales.ts` for the web build and for Node's tests. `getLocales()` lists the phone's
 * languages best first; on iOS the app's own language from Settings › Na Terenu › Jezik comes
 * first. The rule that turns them into hr / en is deviceLanguage.ts' (pure, tested).
 *
 * Loaded only when THIS build has the native module (eventDrawMe's pattern): a dev client built
 * before task 36 would throw at the import, so it reads Intl's default instead, as before.
 */
type LocalizationModule = typeof import('expo-localization');

let loaded: LocalizationModule | null | undefined;

export const phoneLocalization = (): LocalizationLike | null => {
    if (loaded === undefined) {
        loaded = null;
        if (requireOptionalNativeModule('ExpoLocalization')) {
            try {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                loaded = require('expo-localization') as LocalizationModule;
            } catch {
                loaded = null;
            }
        }
    }
    return loaded;
};
