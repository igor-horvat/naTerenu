---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 73ca61ff-1cc8-47e1-8428-d04c9a9d67f8
---
# 28 · EAS Update (expo-updates): ready for JS fixes without a store build

Why: once this app is on TestFlight / Play, every fix, even a typo in a translation, would need
a new EAS build, store review and every tester installing it. With **EAS Update** a change to
JS, translations or images reaches the phones in minutes. Owner, 2026-11-12: use EAS Update in
every app that goes through Expo and the stores, **all the same way**. `expo-updates` is a
native module, so it has to be in the app **before the first store build**: a build without it
can never receive an update.

The same way in every app:
- **One EAS project per environment**: the **dev** project first (TestFlight / internal
  testing), the **prod** project only when development is finished. Never one project for
  both: a prod build must never load a dev bundle.
- A variant gets OTA only when **its** EAS project exists. Today **no EAS project exists for
  this app** (`app.json` `extra.eas.projectId` is empty, no `owner`), so after this task every
  variant still has updates off. Filling in the dev project id later turns OTA on for dev by
  itself, with nothing else to edit.

Sources (read-only: compare and port, never change them):
- **busLine**, done 2026-11-12 (0.4.6):
  - `~/_vscode/CWS/busLine/CHANGELOG.md`: section *EAS Update: JS fixes without a store build
    (app, 2026-11-12)*, and the *Expo* bullet under *Legal documents*.
  - `~/_vscode/CWS/busLine/PUBLISHNEWVERSION.md`: section *OTA: EAS Update (od 0.4.6)*.
  - `~/_vscode/CWS/busLine/src/busLineApp/`: `app.config.js` (`EAS_PROJECTS` ~line 45–80, the
    `ota` block ~120–166), `fingerprint.config.js`, `eas.json` (`channel`), `package.json`
    (`update:dev` / `update:prod`, `expo-updates ~57.0.27`), `hooks/useOtaUpdateCheck.ts`,
    `App.tsx`, `screens/SettingsScreen/index.tsx` (`OTA_LABEL`).
- **weAndMe** task 24 is the same change (it may be done by the time this runs):
  `~/_mycode/weAndMe/tasks/{todo,inprogress,done}/24-expo-updates-ota-js-fixes.md`. This app
  was ported from weAndMe, so if weAndMe's `app/src/weAndMeApp/hooks/useOtaUpdateCheck.ts`
  exists, it is the closer source (same stores). Don't change weAndMe either.

This app today (`app/src/naTerenuApp/`):
- No `expo-updates` (only `expo-updates-interface`, pulled in by `expo-dev-client`).
- `eas.json` profiles: `coding`, `development`, `production`; no `channel`.
- `app.config.js`: variants coding / development / production (+ short names); its EAS comment at the top says the project does not exist yet (empty `projectId`, no `owner`, no `updates.url`).
- Offline mode: `stores/useOfflineModeStore.ts` (`isOfflineStoreSettled`, `offlineStoreSettled`). In offline mode the app makes no network calls, the update check included.
- Version gate (`hooks/useVersionGate.ts`, `GET /check/version`): about **store** builds. An OTA
  update keeps the build's version, so it stays as it is. Check nothing in it breaks.
- Settings › Version: `screens/SettingsScreen/index.tsx` (the `settings.versionLabel` row).
- Privacy policy: the website's locales, `app/src/library/legal/legalVersions.ts` and the API's
  copy (see the comment in that file for the check script).

What to do:
1. `npx expo install expo-updates` in `app/src/naTerenuApp/` (pnpm project, never `npm install`).
2. `app.config.js`: an `EAS_PROJECTS` table as busLine's: `dev` and `prod`, each `{ projectId: '' }` for now (plus `slug` if eas-cli needs it to match, as busLine's comment explains), and a comment on how to fill them: `eas init` once per environment, with that env set, by the owner; the id goes into the table (`eas init` cannot write into a dynamic config).
   A variant gets `runtimeVersion: { policy: 'fingerprint' }` and `updates: { enabled: true,
   url: 'https://u.expo.dev/<its project's id>', checkAutomatically: 'ON_ERROR_RECOVERY',
   fallbackToCacheTimeout: 0 }` only when its env name is exactly `development` / `dev` /
   `production` / `prod` **and** its project id is filled in. Every other case gets `updates:
   { enabled: false }` and no URL: `coding` (also the fallback for an unset
   `EXPO_PUBLIC_APP_ENV`), an unknown name, and a variant whose project does not exist yet. A
   prod variant never falls back to the dev id. So a bare `eas update` has nowhere to publish.
   `extra.eas.projectId` follows the same table. Rewrite the EAS comment at the top of the file
   to say all this (busLine's comments are the model).
3. `fingerprint.config.js`: the default sources minus `ExpoConfigVersions`, as busLine (with the
   version in the hash, every release would cut all installed builds off from the next update).
4. `eas.json`: `channel` `development` / `production` on the store profiles.
5. `package.json`: `update:dev` / `update:prod` (set `EXPO_PUBLIC_APP_ENV`, `--channel`, `--environment`), as
   busLine. While a project id is empty they must stop by themselves (no URL → `eas update`
   refuses); check that they do, without uploading anything.
6. `hooks/useOtaUpdateCheck.ts`, mounted in `App.tsx`: check at launch and on every return to
   the foreground, at most every 30 min, download in the background; the update starts at the
   **next cold start**, never a reload mid-session. Not in `__DEV__`, not on web, not when
   `Updates.isEnabled` is false, not in offline mode, and not before the persisted offline flag has been read (`offlineStoreSettled`; busLine's `whenOfflineStoreHydrated`). A failed check is silent.
7. Settings › Version: `<version> · <first 8 characters of the update id>` when an update is
   running; just `<version>` for the bundle the build came with.
8. Privacy policy: Expo also delivers app updates and receives the IP address, a random
   installation id, the app's version details and, if an update fails to start, its error
   message (busLine's wording). If the policy already names Expo (push notifications), extend
   that entry. All locales + wherever the app shows the policy; a new privacy version date in
   both `legalVersions.ts`, and the project's legal check passes. If the policy is not
   published yet, follow the project's own rule for that and say what you did.
9. Runbook: an *OTA: EAS Update* section in this project's release runbook
   (`PUBLISHNEWVERSION.md` at the repo root; if there is none, create it with just this
   section), ported from busLine's: what may go OTA and what needs a store build, the version
   is NOT bumped for an update, API first, `update:dev` then `update:prod`, never a bare
   `eas update` and never `eas update:configure` (it writes one static `updates.url` into
   `app.json`, for every variant), rollback, rollout percentage, check the fingerprint before
   the first update. Plus a short *When the dev / prod EAS project is created* list: `eas init`
   with the env set, the id into `EAS_PROJECTS`, then check `app.json` (in weAndMe, EAS wrote
   `extra.devApiHost` / `healthKit` / `store` back into `app.json`: remove keys like that),
   `prebuild:dev` shows the URL, then the first store build.
10. `CHANGELOG.md` and the other changelogs per this project's rules. Say there that the first
    store build of this app will already carry `expo-updates`.

Do NOT: run `eas init`, `eas build`, `eas update`, `eas submit` or anything that creates a
project or uploads to Expo; commit; bump the version.

Done when:
- The project's typecheck and `npx expo-doctor` pass.
- With the ids empty, the dev, prod and code prebuilds (`prebuild:dev`, `prebuild:prod`, `prebuild:code`) all have updates off and no URL.
- With a fake dev id put in only for the check (a temporary edit, reverted right after),
  the dev prebuild writes `EXUpdatesURL`, the fingerprint runtime version and
  `ERROR_RECOVERY_ONLY` (iOS `Expo.plist`) and the same meta-data on Android, while the prod
  prebuild still has none. Revert the fake id; leave the native folders on the code prebuild.
- `EXPO_PUBLIC_APP_ENV=development npx expo-updates runtimeversion:resolve --platform ios`
  gives the same hash twice, and the same after a version-only change.
- The result lists what I still have to do by hand: create the dev EAS project and fill in its
  id, the first build with expo-updates, the first `update:dev` on a phone (how to see it
  arrived), later the prod project, the store privacy forms (App Privacy / Data safety).

## Run 2026-11-13 15:00 · DONE
- session: `73ca61ff-1cc8-47e1-8428-d04c9a9d67f8` → VS Code Past Conversations ("task: 28-expo-updates-ota-js-fixes") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 73ca61ff-1cc8-47e1-8428-d04c9a9d67f8`
- log: `tasks/watch.sh 20261113-143539-28-expo-updates-ota-js-fixes.jsonl`
- time: 1458s · cost: $8.49

The app now has `expo-updates`, so its first store build can receive EAS Update fixes. No EAS project exists yet, so every variant still has updates off. Nothing was created on expo.dev, built, uploaded or published, nothing is committed, and the version is still 0.0.1.

**What changed** (in `app/src/naTerenuApp/` unless a path says otherwise)
- **`expo-updates` 57.0.28**, installed with `npx expo install` (pnpm).
- **`app.config.js`**:
  - An `EAS_PROJECTS` table with `dev` (slug `naterenu-app-dev`) and `prod` (slug `naterenu-app`), both with an empty id.
  - The project follows the bundle id: `.dev` and `.code` use dev, the bare `hr.naterenu.app` uses prod.
  - A variant gets the fingerprint runtime and its own update URL only under the exact names `development`/`dev`/`production`/`prod` and only once its id is filled in. Everything else gets updates off and no URL. Prod never falls back to dev.
  - The comment at the top explains how to create a project: `eas init` with the env set, then copy the id into the table by hand.
- **`app.json`**: I removed the empty `extra.eas`, so the table is the only place the id lives.
- **`fingerprint.config.js`**: the default sources minus the version strings.
- **`eas.json`**: a `channel` on the `development` and `production` profiles.
- **`package.json`**:
  - New `update:dev` and `update:prod` scripts.
  - The `submit:*` scripts now set the env, because `eas submit` ignores the profile's env.
- **`hooks/useOtaUpdateCheck.ts`**, mounted in `App.tsx`: it checks at launch and on return to the foreground, at most every 30 minutes, and downloads in the background. The update starts at the next cold start. It never checks on web, in `__DEV__`, in offline mode, before the offline flag has been read, or when updates are off. A failed check is silent. The version gate is untouched.
- **Settings › Version** shows `0.0.1 · 1a2b3c4d` while an update is running, and just `0.0.1` otherwise.
- **Docs**: a new `PUBLISHNEWVERSION.md` at the repo root, with the OTA section and "When the dev / prod EAS project is created". I also updated `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` (§7 step 1 and a new §30), `docs/GO-LIVE.md`, and both `CLAUDE.md` files.

**Decisions I made on my own**
- **The update scripts stop before eas-cli even starts while the id is empty** (`scripts/requireOtaProject.js`). Without that stop, eas-cli 23.2 with an empty id offers to *create* a project under whatever account it is signed in to.
- **This Mac's eas-cli is signed in to your CWS work account (`igorcws`).** For that reason I ran no command that talks to Expo. Sign in with your personal account before `eas init`.
- **The update scripts also clear Metro's cache and export to `dist-update/`**, because `dist/` is the web build's folder. They print the version the update will carry. That matters here because `APPVERSION.txt` is one version for everything, and the app reads it from the `app.json` inside its bundle.
- **The privacy policy date stays 2026-11-11.** Its Expo entry and the transfers paragraph now carry busLine's wording, in Croatian and English. The policy is a draft, and this project's rule is that drafts keep their date until the lawyer's text arrives; a bump would ask every account to accept again. If you want the bump anyway, change both `legalVersions.ts` files and `demoData.sql`.
- **The cookie notice got a line** for the phone's update files and the installation id. It was already dated today, so its date didn't change.
- **The DPA still lists Expo for push only.** I added it to §30 as a question for the lawyer.
- **Eight Expo packages went up one patch** (`npx expo install --fix`). expo-doctor was already failing on them before this task.
- **Pods were not installed.** Only about 5.7 GB of disk is free, and `npm run ios` reinstalls them anyway.

**Checks**
- `npm run typecheck` is clean, and `npx expo-doctor` passes 21/21.
- With the ids empty, `prebuild:dev`, `prebuild:prod` and `prebuild:code` all have updates off, and no file names `u.expo.dev`. `update:dev` and `update:prod` exit with 1 without starting eas-cli.
- With a fake dev id (put in and then reverted):
  - The dev prebuild writes `EXUpdatesURL`, `file:fingerprint` and `ERROR_RECOVERY_ONLY` into `Expo.plist`, and the same meta-data on Android.
  - The prod prebuild still has none.
  - `runtimeversion:resolve` gives iOS `14740fb3…` and Android `1e139909…` twice, and the same after a version-only bump. Without `fingerprint.config.js`, that bump changes the hash.
- The native folders are left on `prebuild:code`.
- Also passing: `npm run bundle:ios`, `npm run build:web`, `CheckI18nKeys.sh --all`, `CheckLegalVersions.sh`, the API's legal tests, `e2eTask06` (35/35) and `e2eTask04` (54/54). The two e2e runs added their usual test rows to the local database.

**What you still have to do by hand** (also in `ORDERTODO.md` §30)
1. **Create the dev EAS project.** Check `eas whoami` shows your personal account, then run `EXPO_PUBLIC_APP_ENV=development npx eas init`. Copy the id it prints into `EAS_PROJECTS.dev.projectId`, and check that `app.json` is unchanged.
2. **Make the first store build with expo-updates**: `npm run build:dev:*` from a clean `pnpm install --frozen-lockfile`. Then compare `runtimeversion:resolve` with the build's Runtime version on expo.dev.
3. **Send the first update to a phone** with `npm run update:dev -- -m "…"`. To see it arrived: close the app, open it with the network on, wait a few seconds, then close and open it again. Postavke › Verzija should show `0.0.x · <8 characters>`, matching the update's ID on expo.dev.
4. **Create the prod project later**, once development is finished. The steps are the same with `production`.
5. **Fill in the store privacy forms**: App Privacy in App Store Connect and Data safety in Play Console get EAS Update's data (IP address, installation id, version details, error message).

STATUS: DONE
