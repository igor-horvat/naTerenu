---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: f3d080bb-a37f-4524-b115-0f0c4f5ffe2d
---
# 36 · App: the login token in the keychain, the phone's language through `expo-localization`, Metro's cache keyed by the env

Needs: 35 (in `tasks/done/`): these come with tests. If it is missing, stop and ask.

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16). Na Terenu's library came from weAndMe's, with the same old token code
that eventDrawMe fixed in its task 18 and weAndMe in its task 36. Its phone language already works
(`utils/deviceLanguage.ts`), but it reads it in its own way, where every other app uses `expo-localization`. No store
build exists, so the native changes cost nothing now. eventDrawMe (`~/_mycode/eventDrawMe`) and weAndMe
(`~/_mycode/weAndMe`) are **read-only sources**.

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code`.

Sources:
- `~/_mycode/eventDrawMe/tasks/done/18-app-tokens-in-secure-store.md` and `19-app-phone-language-on-first-start.md`, with
  their results;
- `~/_mycode/eventDrawMe/app/src/library/utils/tokenStore.ts` + `__tests__/tokenStore.test.ts`;
- `~/_mycode/eventDrawMe/app/src/eventDrawMeApp/i18n/deviceLanguage.ts`;
- `~/_mycode/weAndMe/app/src/weAndMeApp/metro.config.js` (weAndMe task 35, item 1).

What to do:
1. **The login token in the keychain.**
   - Today `app/src/library/providers/AuthProvider.tsx` writes it to AsyncStorage as plain text and also copies it into
     `react-native-keychain`.
   - One token store, `library/utils/tokenStore.ts`: `expo-secure-store` on native, AsyncStorage only on web. Add its
     test.
   - Every reader and writer of the token key goes through it (`AuthProvider`, `ApiClientProvider`, `RealtimeProvider`,
     anything else).
   - Move an existing login over at the first start.
   - The socket gets its token from the login state.
   - Remove `react-native-keychain`.
   - Leave the console's and the site's own providers alone (check first whether they import these).
   - The offline attendance queue must keep working, and the web app must see no change.
2. **The phone's language through `expo-localization`** (`npx expo install expo-localization`), as eventDrawMe's
   `deviceLanguage.ts`, keeping Na Terenu's rule exactly: hr and en, Croatian first, on the web `navigator.languages`, and
   after sign-in the account's setting wins. The tests from task 35 must pass unchanged.
3. **Metro's cache keyed by the `EXPO_PUBLIC_*` values**, as weAndMe's `metro.config.js`.

Compare the fingerprint before and after, and name what changed it. No installed build exists, so nothing is lost. Say
that a new dev client is needed (`npm run ios:device`).

Checks: `npm test` (with the new tests), `npm run typecheck`, `app/bin/CheckI18nKeys.sh`. Write the phone checks into
`UPUTE.md` §6 (Croatian, newest on top):
- a phone in English starts in English;
- someone signed in before the update is still signed in after it.

Add an `[Unreleased]` section to `CHANGELOG.md`. Don't commit.

Done when:
- on native no token is written to AsyncStorage, and `react-native-keychain` is gone;
- an existing login survives;
- the language comes through `expo-localization` with the same rule;
- the web app is unchanged;
- the tests pass.

## Run 2026-11-20 16:02 · DONE
- session: `f3d080bb-a37f-4524-b115-0f0c4f5ffe2d` → VS Code Past Conversations ("task: 36-app-token-keychain-language-metro-cache") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume f3d080bb-a37f-4524-b115-0f0c4f5ffe2d`
- log: `tasks/watch.sh 20261120-152536-36-app-token-keychain-language-metro-cache.jsonl`
- time: 2235s · cost: $10.82

Task 36 is done. On a phone the login is now kept in the keychain, an existing login survives the update, the phone's language comes through `expo-localization` with Na Terenu's rule unchanged, and Metro's cache is keyed by the env. Nothing was tried on a real phone, because that needs a new dev client: `npm run ios:device` (or `android:device`), installed over the current Na Terenu Code without deleting it first, or the old login is lost.

**1. The login in the keychain**
- One token store, copied from weAndMe (`library/utils/tokenStore.ts` + `appTokenStore.ts`). On a phone it uses `expo-secure-store`; on the web it uses the browser's localStorage under the same keys as before (`auth_tokens`, `naterenu_device_id`).
- `AuthProvider`, `deviceInfo` and `clearAllAppData` all go through it. `ApiClientProvider` never read storage. On a phone nothing writes the login to AsyncStorage any more.
- At the first start, a login found in AsyncStorage is moved into the keychain and deleted, so whoever was signed in stays signed in.
- The socket now gets its token from the login state (`accessToken` from `AuthProvider`, passed in by `App.tsx`). Na Terenu's reconnect back-off is unchanged.
- `react-native-keychain` is gone, along with `StorageProvider`'s unused keychain option. The console and the site only import `ApiClientProvider`, `ErrorHandlerProvider` and the types, so their own providers are untouched.
- I left out weAndMe's `peek()`, which exists only for weAndMe's background task.

**2. The phone's language:** `expo-localization` 57.0.2 is installed with its plugin in `app.json`. A phone reads it through `utils/phoneLocales.native.ts`; the web and the tests get `phoneLocales.ts`, which reads the browser as before. The rule is unchanged: hr, bs, sr, sh and cnr give Croatian, everything else English, only the first language counts, and after sign-in the account's setting wins. Task 35's language test passes unchanged.

**3. Metro's cache:** a hash of the `EXPO_PUBLIC_*` values now goes into the cache key, as in weAndMe. A `development` export straight after a `coding` one, without `--clear`, rebuilt and contained the dev API.

**Fingerprint:** dev iOS went from `3986b152…` to `44db58d1…` and Android from `99ba546e…` to `bedb5637…`. The only causes are the native modules: `react-native-keychain` removed, `expo-localization` added (its native folder, its plugin and the plugin line in `app.json`). No installed build exists, so nothing is lost.

**Checks:**
- `npm test`: 184 of 184 pass, with 35 new tests (token store, language reading, Metro cache key).
- `npm run typecheck` passes for the app, the library, the console and the site; `CheckI18nKeys.sh --all` passes.
- `bundle:ios` builds, with no keychain code in it.
- The rehearsal passes, 219 of 219.
- **The web app in headless Chrome, on a throwaway database** (`naTerenu_code` was not touched):
  - the sign-in follows the browser's language (English, Croatian, Serbian → Croatian, German → English);
  - after sign-in the login and the device id are in localStorage, and a reload keeps you signed in;
  - the socket connects, and signing out removes the login but keeps the device id;
  - `e2eTask05` passed 35 of 35 and `e2eTask17ui` (the offline attendance queue) 10 of 10.

**Problems I found but didn't cause or fix:**
- **`npm run build:web` (and the dev and prod web builds) currently fails** at its final check, "the coding bundle talks to the development API". This comes from task 35: `configEnv.ts` now picks the profile through `profileOf()`, so every bundle carries all three API hosts. The app still picks the right API when it runs. I tried a temporary copy with plain comparisons instead (weAndMe's form), and the web build then passes; the file is back as it was. It's your call between that and changing the check (`ORDERTODO.md` › Waiting for you › 37, item 3). Until then no web build can be released.
- **Signing out logs three harmless `HTTP 401`s** in the browser's console: a few requests reach the server after the session is closed. This is older than this task.

The phone checks are in `UPUTE.md` §6 "Zadatak 36": a phone in English starts in English, and someone signed in before the update is still signed in after it. Docs updated: `CHANGELOG.md` (new `[Unreleased]` section), `HRCHANGES.md`, `ORDERTODO.md` › Waiting for you › 37 and `app/CLAUDE.md`. Nothing is committed and nothing is left running.

STATUS: DONE
