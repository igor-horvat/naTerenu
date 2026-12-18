---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 0d9c2c64-3cb6-44f6-b38d-838761423cbc
---
# 34 · App config before the first store build: `index.ts`, `eas.json` environments, the update guard's name, the owner, bundle id `com.staronaut.naterenu`

Why: the build scheme for every app (owner, 2026-11-19, `~/_mycode/_docs/BUILD-SCHEMA.md` §4 and §6). Na Terenu has no EAS
project, no store build, and nothing registered at Apple or Google:
- `eas.json`'s `ascAppId` is empty;
- `EAS_PROJECTS` has `owner: null` and empty `projectId`s.

So this is the cheap moment. After the first store build, any change to these files cuts installed builds off from
updates (the `fingerprint` hashes `package.json` scripts, `eas.json` and the app config), and the bundle id can never
change.

**The owner's rules** (D-S5, BUILD-SCHEMA §4):
- every app with no App Store Connect record moves to `com.staronaut.<app>`, so `hr.naterenu.app` →
  **`com.staronaut.naterenu`**, with `.code` / `.dev` and the same Android package;
- public apps live under the Expo team **`staronauts-team`**.

`docs/PLAN.md` recommends `hr.naterenu.app` (§1 ~line 85, §9 question 20) and a personal Expo account (§10 row 14).
**These two are the owner's newer decisions (2026-11-19), and they replace the plan's recommendation.** So `CLAUDE.md`'s
rule that the plan is the spec does not stop this task: update the plan to say what was decided, when and why (§1, §8
Decisions, §9 question 20, §10 row 14).

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code`.

eventDrawMe went through exactly this. eventDrawMe (`~/_mycode/eventDrawMe`) and weAndMe (`~/_mycode/weAndMe`) are
**read-only sources**.

Sources:
- `~/_mycode/eventDrawMe/tasks/done/16-app-config-before-first-store-build.md` and its task 28;
- `~/_mycode/eventDrawMe/app/src/eventDrawMeApp/`:
  - `index.ts`, `app.json` (`"owner"`), `eas.json`;
  - `package.json` (`update:*`), `scripts/require-eas-update.js`.

What to do, in `app/src/naTerenuApp/` unless noted:
1. **Entry point**: an `index.ts` with `registerRootComponent(App)` and `"main": "index.ts"` (today
   `node_modules/expo/AppEntry.js`). Check that iOS, Android and web still bundle: `npx expo export` for each, output in
   `/tmp`. The web build must still run `scripts/postWebExport.js` and open `/k/*`, `/p/*` and `/invite/*`.
2. **`eas.json`**: an explicit `"environment"` on every profile, with `update:dev` / `update:prod` passing the same one
   (they keep `--input-dir dist-update` if that is still needed; say why).
3. **The update guard under the shared name**: `scripts/requireOtaProject.js` (task 28) becomes
   `scripts/require-eas-update.js`.
   - Compare the two and keep whichever checks more.
   - Put `--message` last, so `npm run update:dev -- "text"` works.
   - Fix the docs (`PUBLISHNEWdev.md` from task 29, `app/CLAUDE.md`).
4. **The owner**: `"owner": "staronauts-team"` in `app.json` and in `EAS_PROJECTS` (today `owner: null`), before anyone
   runs `eas init`.
5. **The bundle id**: `baseId` in `app.config.js` (~line 75).
   - Grep `hr\.naterenu` outside `node_modules`, `tasks/` and a generated `ios/` / `android/`, and update:
     - the universal-link files of the site and the web app (`/k/*`, `/p/*`);
     - the API configs that name it;
     - the docs (`docs/PLAN.md`, `docs/GO-LIVE.md`, `app/CLAUDE.md`, `api/CLAUDE.md`, the runbook).
   - **Leave alone** the domains (`naterenu.hr`, still to be checked) and the EAS slugs.
6. **Expo patches**: keep them on the newest patch, never below weAndMe's (when this runs).

Checks:
- `npx expo config --type public` for each variant shows the new id, the owner and the update settings;
- the three `expo export`s;
- `npm run typecheck`;
- `pnpm test` in `api/` if the API changed.

The fingerprint changes, and no installed build exists: say so. Add an `[Unreleased]` section to `CHANGELOG.md`. Don't
commit; no EAS build, init or update.

Done when:
- `main` is `index.ts`;
- every `eas.json` profile has its `environment`;
- the guard is `require-eas-update.js`, and the owner is set;
- every variant has the new bundle id, and the plan says so;
- a grep for `hr.naterenu.app` finds only history.

## Run 2026-11-20 14:42 · DONE
- session: `0d9c2c64-3cb6-44f6-b38d-838761423cbc` → VS Code Past Conversations ("task: 34-app-config-and-bundle-id-before-first-store-build") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 0d9c2c64-3cb6-44f6-b38d-838761423cbc`
- log: `tasks/watch.sh 20261120-141334-34-app-config-and-bundle-id-before-first-store-build.jsonl`
- time: 1741s · cost: $8.86

I finished task 34 and every "Done when" item holds. I committed nothing, ran no `eas init`, `eas build` or `eas update`, created nothing on expo.dev, and nothing I started is still running.

**What changed, in `app/src/naTerenuApp/` unless noted**
1. **Entry point:** a new `index.ts`, and `"main": "index.ts"` (it was `node_modules/expo/AppEntry.js`). `metro.config.js` had the old path written into its web fix in five places, so it now reads `main` from `package.json`.
2. **`eas.json`:** every profile now names its EAS environment. `coding` is `development`; the dev and prod store profiles are both `production`. I checked eas-cli 23.2.0's own code: it builds every store profile with `production`. So both update scripts now pass `--environment production` (until now `update:dev` passed `development`, which no store build used).
3. **The guard:** `scripts/requireOtaProject.js` is now `scripts/require-eas-update.js`, keeping the checks of both and adding two: the update URL must belong to that variant's own EAS project, and an owner must be set. The update scripts run sync-version, then the guard, then `eas update … --message`, so it is now `npm run update:dev -- "text"`.
   - **`--input-dir dist-update` is still needed:** `expo export` empties its output folder first, and the default `dist/` is where the web build goes.
   - `--clear-cache` stays too, until task 36 fixes Metro's cache.
4. **The owner:** `"owner": "staronauts-team"` in `app.json` and in both `EAS_PROJECTS` rows. `app.config.js` stops if the two ever differ.
5. **Bundle id `com.staronaut.naterenu`** (`.dev`, `.code`; the Android package is the same). It changed in:
   - `app.config.js` and `appLinks.js`;
   - the Play link in `utils/getTheApp.ts`;
   - the site's `vite.config.ts` (the files that let `/invite/*` links open the app);
   - the API's `api/src/configs/hosts.ts`.

   The domains, the scheme and the EAS slugs are unchanged. `docs/PLAN.md` now records the decision, its date and why: §1.2, a new §8 decision 13, §9 question 20 and §10 step 14.
6. **Expo patches:** already the newest and the same as weAndMe's, so unchanged. The library's peer versions were stale and now match the app's (expo 57.0.33, expo-constants 57.0.24).

**Not asked for, but fixed or added**
- **`eas.json` was not valid.** Empty `appleId` / `ascAppId` / `appleTeamId` strings made eas-cli reject the whole file, so the first `eas build` would have stopped at once. Those blocks are now `{}`.
- **A new spec, `api/src/configs/hosts.spec.ts`,** checks that the five copies of the bundle id agree. It fails if any of them still has the old id.

**Checks (all passed)**
- `npx expo config --type public` for each variant shows the new id, the owner `staronauts-team`, and updates off.
- `expo export` bundled iOS, Android and web from `index.ts` (output in `/tmp`), and the Metro dev server on port 8095 serves `index.ts` for all three.
- The web build still runs `postWebExport.js`; its link files name the new ids, and no bundle has the old one.
- In headless Chrome against the local API, `/k/nk-primjer/upis` opens the club's form and `/p/<code>` goes to sign-in. The site's `/invite/<token>` page loads, and its link files carry the new ids.
- The guard stops dev and prod (exit 1) and stops without an argument (exit 2). It lets through a throwaway copy with a made-up project id, and `npm run update:dev -- "…"` stops at it.
- `npm run typecheck` is clean for the app, the library and the site. `pnpm test` in `api/` passed 1010 of 1010 tests, and `bash api/bin/rehearsal.sh` passed 219 of 219 (I didn't write those results into `docs/REHEARSAL.md`, since no flow changed).
- A grep for `hr.naterenu.app` finds only history lines, the step that uninstalls the old app, and the new spec's own check.

**The fingerprint changes** for every variant (dev iOS `f41f9d63…` → `8df08e15…`, because `eas.json`, the app config and the scripts all changed). No store build exists, so no phone loses an update.

**Docs:**
- `PUBLISHNEWdev.md` parts B and C, `ORDERTODO.md` (with a new "Waiting for you" item 35), `UPUTE.md` (§6 *Zadatak 34*, in Croatian);
- `app/CLAUDE.md` (a new *Before the first store build* part), `api/CLAUDE.md`, the runbook, `docs/GO-LIVE.md`, the root `CLAUDE.md`'s task range;
- a new `[Unreleased]` section in `CHANGELOG.md`. I left `HRCHANGES.md` alone, because users see no change.

**What you need to do**
1. If a Na Terenu Code is on your phone, delete it first (Android: `adb uninstall hr.naterenu.app.code`). The new id makes the next cable build a separate app, so you'll sign in again.
2. Before `eas init`, your Expo login must be a member of `staronauts-team`.
3. Before the first store build, put `ascAppId` and `appleTeamId` into `eas.json` › `submit.*.ios`. Changing `eas.json` later would cut that build off from updates.
4. `~/_mycode/_docs/BUILD-SCHEMA.md` is outside this repo, so I didn't touch it. Mark naTerenu's task 34 rows done in §5 and §6.

Copies of every file as it was before the task are in `/tmp/task34-orig/`. I also installed `node_modules` in the app, the library and the site, which had been cleaned out.

STATUS: DONE
