---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 2aa1d9cf-a3c1-4418-90e7-33a419820895
---
# 35 · App: one `npm test` with tests for the plumbing, and `webShot`

Needs: 34 (in `tasks/done/`). If it is missing, stop and ask.

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16).
- weAndMe (task 26), eventDrawMe (task 17), tempoLab and myMails have **one** `npm test` in the phone app:
  `node --import tsx --test …` over typechecked `__tests__/*.test.ts` files.
- Na Terenu's app has `npm run typecheck` but no `test` script, and no test file. Its screens are checked through the
  `e2eTaskNNui.sh` scripts in headless Chrome.

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code`.

weAndMe (`~/_mycode/weAndMe`), eventDrawMe and myMails are **read-only sources**.

Sources:
- `~/_mycode/weAndMe/tasks/done/26-app-tests-one-npm-test.md`;
- `~/_mycode/eventDrawMe/tasks/done/17-app-npm-test-and-plumbing-tests.md`;
- `~/_mycode/myMails/app/src/myMailsApp/package.json` (`test`, which picks up the library's tests too);
- `~/_mycode/weAndMe/app/bin/webShot.mjs`.

What to do:
1. **One `npm test`** in `app/src/naTerenuApp/`, as myMails':
   - `tsx` as a dev dependency, `esbuild` in `allowBuilds`, and `@types/node` so the tests are typechecked;
   - one command runs the app's tests **and** the library's, skipping `ios/`, `android/`, `dist/`, `dist-update/` and
     every `node_modules/`.
2. **Tests for the plumbing.** Where the logic sits inside a hook or a screen, first move it into a small pure module.
   Cover:
   - the version gate, and the API URL per variant and on the web;
   - the client's error mapping;
   - `assets/changelog.json` (the version equals `APPVERSION.txt`);
   - HR and EN with the same keys and `{{variables}}`, for the app and the console;
   - `utils/deviceLanguage.ts`;
   - the update check's timing rules (`useOtaUpdateCheck`);
   - the links the app opens: `/k/<slug>`, `/k/<slug>/upis`, `/p/<code>`, `/invite/<token>`;
   - the "Moje" / "Klub" mode and the active club;
   - the offline attendance queue: a batch sent twice changes nothing.
3. **`app/bin/webShot.mjs`**: weAndMe's headless-Chrome screenshots of the web build, with `SHOT_URL` on Na Terenu's web
   port (8095). Say how it sits next to the `e2eTaskNNui.sh` scripts, and whether one can use the other. Add one
   paragraph in `app/CLAUDE.md` on how to run it on a throwaway MySQL, never `naTerenu_code`.
4. **Docs**: `app/CLAUDE.md` (the commands), and the checks step in `ORDERTODO.md` / `PUBLISHNEWcode.md` (task 29).

This is JavaScript and dev tooling only. Check that the fingerprint doesn't change, or say why it does.

Checks: `npm test` (every test, the library's included), `npm run typecheck`, and one `webShot.mjs` run. Break one key and
one link on purpose: each must make a test fail. Then put them back. Add an `[Unreleased]` section to `CHANGELOG.md`.
Don't commit.

Done when one `npm test` runs every app and library test and passes, the plumbing has tests, and `webShot.mjs` works.

## Run 2026-11-20 15:25 · DONE
- session: `2aa1d9cf-a3c1-4418-90e7-33a419820895` → VS Code Past Conversations ("task: 35-app-npm-test-plumbing-webshot") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 2aa1d9cf-a3c1-4418-90e7-33a419820895`
- log: `tasks/watch.sh 20261120-144243-35-app-npm-test-plumbing-webshot.jsonl`
- time: 2560s · cost: $18.91

Task 35 is done: the app has one `npm test`, the plumbing has tests, and `webShot.mjs` works. All checks pass. Nothing is committed, and `naTerenu_code` was not touched.

**`npm test`** in `app/src/naTerenuApp` runs every app and library test: 149 tests in 10 files, about 5 seconds, all passing. It works as in myMails: `tsx` and `@types/node` are new dev dependencies (weAndMe's versions), `esbuild` is allowed to build, and `types: ["node"]` means `npm run typecheck` checks the tests too. The globs skip `ios/`, `android/`, `dist/`, `dist-update/` and every `node_modules/`; I tried that in a scratch folder first.

**Tests for the plumbing.** Where the logic sat in a hook, store or screen, I first moved it unchanged into a small module that runs without React Native, and the original now calls it. Each test also reads the caller's source to make sure it still calls the module and has no copy of its own. They cover:
- **Version gate:** comparing versions, the minimum version, what an answer from the server changes and what a failed check leaves alone, the stored block lifted after an update, the hourly re-check, and when Home's update card shows.
- **API address:** each variant (dev and prod are held to the API's `hosts.ts`), and the local one on the web and on a phone.
- **Error messages:** the client's mapping, now in `library/utils/apiErrors.ts` (myMails' module plus Na Terenu's maintenance, error parameters and browser wordings). Nothing technical reaches the screen, and every request that got no answer is marked as such.
- **Changelogs:** the app's and the console's `changelog.json` top entry equals `APPVERSION.txt`, entries are unique and newest first.
- **Translations:** HR and EN have the same keys and `{{variables}}` for the app, the console, help, the site and the permission texts, and `CheckI18nKeys.sh --all` runs as part of the test.
- **`deviceLanguage.ts`:** written against the rule itself, so task 36's switch to `expo-localization` can keep the same tests.
- **Update check timing** (`useOtaUpdateCheck`).
- **Links:** `/k/<slug>`, `/k/<slug>/upis`, `/p/<code>` and `<scheme>://invite/<token>`, plus the universal-link files, the schemes, the site and the API's letters all agreeing.
- **"Moje" / "Klub" and the active club:** the "which club opens" decision, which was written twice, now lives in one place.
- **Offline attendance queue:** the fake server in this test is the API's own `applyMarks`, the twin of `AttendanceSave`. When the answer is lost and the same batch is sent again, nothing changes on the server and no change is logged.

Breaking one HR key failed 2 tests, and renaming the `/p/:code` route failed 6. Both files were put back byte for byte.

**`webShot.mjs`** is `app/bin/webShot.mjs`, defaulting to port 8095 and Croatian. To run it without touching `naTerenu_code` I added two things:
- `api/bin/withScratchDb.sh`, ported from myBooks: it builds a throwaway database with the demo data on a free port from 3410, not the shared 3399, and deletes it afterwards.
- `withLocalServers.sh --metro`: it starts Metro without `--web`, because `--web` opens a browser window.

In one run of 118 seconds, the demo mother signed in and Početna was captured. Nothing was left running. `app/CLAUDE.md` has the one command, plus how it differs from the `e2eTaskNNui.sh` scripts: those check flows through `webPage.mjs` and write into `naTerenu_code`; `webShot` only takes a picture. Neither should call the other.

**Fingerprint:** it changes for every variant (dev iOS `a8bf0ae6…` → `3986b152…`), and only because of the new `test` script. Taking that one line out gives the old hash back. No store build exists, so no phone loses an update.

**Decision for you:** from the first store build on, any `package.json` script edit will cut that build off from updates. weAndMe noted the same thing and left it open. Adding `SourceSkips.PackageJsonScriptsAll` to `fingerprint.config.js` before the first store build would stop that. Say if you want it.

**Other checks:** typecheck is clean for the app, the library, the console and the site. `bundle:ios` and the console and site builds pass with no React Native in them. `bash api/bin/rehearsal.sh` passed 219 of 219. I also reinstalled the console's missing `node_modules` from its lockfile. In the app, `pnpm install --frozen-lockfile` removed 35 packages that weren't in the lockfile.

**Docs:** `app/CLAUDE.md` (Commands, a new "Tests" section and "Looking at a screen"), `api/CLAUDE.md`, `ORDERTODO.md` §3 and new part 36, `PUBLISHNEWcode.md`, `PUBLISHNEWdev.md` B, `UPUTE.md` (§2, and §6 "Zadatak 35"), the root `CLAUDE.md`, and `[Unreleased]` in `CHANGELOG.md`. I didn't touch `~/_mycode/_docs` (SYNC-PLAN, BUILD-SCHEMA); mark task 35 done there.

To check: `cd app/src/naTerenuApp && npm test && npm run typecheck`. Copies of the original files and the screenshots are in `/tmp/task35/`.

STATUS: DONE
