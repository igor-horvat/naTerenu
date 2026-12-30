# CLAUDE.md — Na Terenu front ends

The library, the shared assets, the console (srv; task 03), the site (web; task 04), the app
(task 05) and its web build (task 06), ported from weAndMe on 2026-11-11 by way of mojaRunda's
port: without the family organiser, store billing, plans and modules, with the club screens on
top. The spec is `../docs/PLAN.md`; the API is `../api/`
(`../api/CLAUDE.md`). User-facing text says **Na Terenu**, Croatian first; identifiers say
`naTerenu`, packages `naterenu-*`.

```
app/
  bin/        CheckI18nKeys.sh (+ CheckI18nCodeKeys.sh), CheckLegalVersions.sh, GenerateIcons.sh (+ .swift),
              SwaggerTypes.mjs, webShot.mjs (task 35: a screen of the app's web build as a PNG, taps by their text; "Looking at a screen"), webPage.mjs (one page in headless Chrome; `shot` = a PNG, `ua`, `size`, `upload` = files into a file input; `fill` takes an input or a textarea; `network` offline | online), export{Srv,Web,AppWeb}ToAWSgen.sh (written, not run; `exportSrvToAWSgen.sh --klub` = the clubs' console, task 76),
              Package*.sh, WcLines.sh, basicExports.sh
  src/
    library/        shared providers, forms, services, types (package @naterenu/library)
    assets/i18n/    HR EN .json (shared) · help/ (How to) · srv/ (the console's) · app/ (the app's)
    naTerenuSrv/    the console: Vite + React, react-router, react-i18next (package naterenu-srv)
    naTerenuWeb/    the site: Vite + React, its own locales (package naterenu-web)
    naTerenuApp/    the app: Expo (React Native), also run in a browser (package naterenu-app)
```

## Commands

**pnpm only** (`pnpm install`, `pnpm add`); never `npm install` / `npm ci`. `npm run` is fine.

```bash
cd src/library && pnpm install && npx tsc --noEmit -p tsconfig.json   # the library alone (RN types as devDependencies)
cd src/naTerenuSrv && pnpm install
npm run dev            # admin's build (ours) on 5973 (API on 5190)        npm run dev:lan   same, on every interface
npm run dev:klub       # klub's build (the clubs' console, task 75) on 5975  npm run dev:klub:lan   same, on every interface
npm run typecheck      # tsc on both tsconfigs
npm run build:dev      # the profile that ships (VITE_APP_ENV=development) -> dist/  (build:code, build:prod)
npm run build:klub:dev # klub's, the same profiles -> dist-klub/  (build:klub = build:klub:code, build:klub:prod)
npm run preview        # dist/ on 4973        npm run preview:klub   dist-klub/ on 4976

cd src/naTerenuWeb && pnpm install     # the site: the same scripts (dev on 5974, preview on 4974, typecheck, build:dev …)

cd src/naTerenuApp
npm test                            # EVERY app and library test (task 35, "Tests" below): 1495 in ~20 s (task 83); includes the next line
npm run typecheck                   # the app with ../library and every test file (types: node)

bash bin/CheckI18nKeys.sh --all     # shared, help, app, srv, the site's + the code scan; must pass
bash bin/CheckLegalVersions.sh      # the legal versions: API = library, the site's four pages read the shared dates; the consent purposes and texts (task 11); the club's DPA template ../docs/legal/DPA-nacrt.md = the /dpa summary's date (task 27)
node bin/SwaggerTypes.mjs           # regenerate library/services/swaggerTypes.ts from the running API (request DTOs)
bash bin/GenerateIcons.sh           # the icons, drawn in code: one court of four sports, football · tennis · basketball · a pool (2026-12-22; "NT" until then)
bash ../api/bin/e2eTask03.sh        # what the console does, through the API (63 checks; the API running locally)
bash ../api/bin/e2eTask04.sh        # the site in headless Chrome (54 checks; the API and `npm run build:code && npm run preview`)
bash ../api/bin/withLocalServers.sh --site --app --srv --klub -- bash ../api/bin/e2eTask07ui.sh   # club onboarding in headless Chrome: the app's request, our admin's screens on 4973, the president's on klub's 4976 (21 checks)
bash ../api/bin/withLocalServers.sh --site --app --klub -- bash ../api/bin/e2eTask11ui.sh   # the sign-up form and consents in headless Chrome: the site's club page, the console's Upisi, the app's form and Privole (23 checks; since task 58 a text through Više › Tekstovi privola, the switch row a click, the missing purpose answered with Pristajem then Spremite odgovore; since task 61 the form walked one question per screen: `signup-next-<step>`, each purpose `signup-purpose-<p>-yes|no`, the summary's rows `signup-sum-<step>`, a request's status on its page)
bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask12ui.sh   # fees in headless Chrome: the console's Članarine, the app's roster icon, member card (the member's Članarine row first since task 52) and Članarine (15 checks; klub's code build on 4976 + 4975; since task 58 the charge's row opens the Uplatnica, where the IBAN and the reference are read)
bash ../api/bin/withLocalServers.sh --site --app --klub -- bash ../api/bin/e2eTask13ui.sh   # slips: /u/<token>, the charge's row (it was Plati), Uplatnice (10 checks; the three code builds)
bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask14ui.sh          # statements: the console's import, accept, not a fee, cash; the app's Članarine (since task 58 Više › Ostala terećenja and Uplate, each its page) and "Naplati gotovinu" (the member's Članarine row, then its bottom button since task 52; 8 checks; since task 62 Naplata u gotovini's Iznos and Tko je uplatio are rows to their typed pages: `klub-cash-amount-row` → `klub-cash-amount` → `klub-cash-amount-done`, the same for `-payer`)
JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask15ui.sh   # reminders: Dužnici (a pause set in the page), Danas, Poslano, the club's text, the stop; the app's Klub › Dužnici, the mother's alert (9 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask16ui.sh   # the calendar: Raspored (the mother, the grandmother), Početna, Danas + cancel, the form's clash (since task 53 through its pages: Gdje?, the summary's Vrsta / Protivnik / Dan › Drugi dan… / Vrijeme rows), the roster's icon, the console's Kalendar (12 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --srv -- bash ../api/bin/e2eTask18ui.sh   # the chat: a fresh browser per person -- the mother's U11 (not the grandmother), the coach's refused private chat -> the three-way, the father the club added, a photo refused, the safeguarding contact's report + 90-day copy behind a reason, our admin's counts (15 checks; since task 54 the report from a tap on the message: Prijavi poruku, the reason, the question's Prijavi, the told line `chat-reported`)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask19ui.sh   # announcements: the console's Nova obavijest (the picker, the count) -> Tko je pročitao; the mother's Poruke › Obavijesti; the coach's picker (since task 56 behind the form's Kome row: `klub-announcement-audience` → Kome?); Početna's important one (8 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask20ui.sh   # medical: the console's Uprava (list, a member's panel, an exam recorded), the president's Evidencija uvida, the coach's 🩺, the mother's page ("unio roditelj", "Tko je gledao"; since task 59 through Članstvo's row Liječnička svjedodžba, the date typed in its row, Dalje, Dalje, Spremi), the grandmother's nothing (10 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask21ui.sh   # the coach register and criminal-record certificates: the console's Treneri (the warning goes), Posebna uvjerenja (the secretary's "Nije pronađeno"; the president's check through the password prompt), Evidencija uvida; the app's Moj profil trenera (since task 53: the warnings' page, Predložite izmjenu › Što mijenjate? › the hours' Stepper) and Posebno uvjerenje (11 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask22ui.sh   # the treasury: the console's Blagajna (a cash bill with its photo -> isplatnica I-1 + its PDF, the running balance, the closing check, the fiscal notice), the app's Klub › Blagajna (a quick expense -> I-2), the secretary without it (9 checks; since task 62 Opis typed on its page: `klub-treasury-description-row` → `klub-treasury-description` → `-done`)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --srv --klub -- bash ../api/bin/e2eTask23ui.sh         # the books: Blagajna › Knjige (the checks, NACRT, a PDF downloaded), a double-entry club's export, our admin's Sustav panel (7 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask24ui.sh   # Glas kluba: the console's Nova anketa (the count: the mother once) -> results -> close; the mother's Početna, Poruke › Ankete, one answer; Nova odluka with a PDF -> 1/<year> -> Ispravite -> 2/<year>; the mother's ☰ › Odluke "zamijenjena odlukom" (10 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask25ui.sh   # Home, the child's page, Danas, Obveze, Pregled: the mother's Početna (training, fee, warning) and Luka's page (since task 59 its club's tile first), the grandmother's (training only), Danas' Obveze kluba tile (task 50) -> ☰ › Obveze, the console's Pregled / Obveze per role, a dismissal with a note (11 checks)
PUSH_SEND=0 JOBS=0 bash ../api/bin/withLocalServers.sh --app --klub -- bash ../api/bin/e2eTask17ui.sh   # attendance: Danas -> the sheet in two taps, the network off / on in the browser ("Nije poslano", sent once), ☰ › Dolasci (› Više › Brojke dolazaka since task 51), the mother's Dolasci (Članstvo's row since task 59), the console's Evidencija dolazaka (10 checks)
cd ../api && bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask75ui.sh   # task 75, ON A THROWAWAY DATABASE ONLY: the two consoles' logins (HR, EN, the tab's title), every cell of "who gets in" on klub (4976) and admin (4973), the refused sessions revoked, the treasurer's Članarine and Blagajna, an old admin /club/members?q= and /app-only arriving on klub, a board's session stored on admin signed out, our admin's club and support view in the audit (36 checks)
```

Checks after a console change: `npm run typecheck`, `npm run build:dev` AND `npm run build:klub:dev`, `grep -c react-native
dist/assets/*.js dist-klub/assets/*.js` must be 0, `dist/.htaccess` and `dist-klub/.htaccess` must exist, `bin/CheckI18nKeys.sh --all`
(the console's builds: "The console" below). The API's
`bin/CheckErrorCodes.sh` checks `assets/i18n/*.json`'s `errorcode` block against its registry.

## Tests (task 35, as weAndMe's task 26, eventDrawMe's 17 and myMails')

**One `npm test` in `src/naTerenuApp`**: `node --import tsx --test` over every typechecked `*.test.ts` in a `__tests__/` folder
of the app AND of `../library` -- the four globs of its `package.json` script, so a test file is never named in it:
`__tests__/*.test.ts`, `!(node_modules|ios|android|dist|dist-update)/**/__tests__/*.test.ts`, `../library/__tests__/*.test.ts`,
`../library/!(node_modules)/**/__tests__/*.test.ts` (Node's runner also skips every nested `node_modules` by itself; tried in a
scratch folder, task 35). **A new test goes in `<dir>/__tests__/<name>.test.ts`** next to what it tests: `node:test` +
`node:assert/strict`, nothing else to install. `tsx` (4.23.15) and `@types/node` (22.20.5) are dev dependencies (`esbuild` in
`pnpm-workspace.yaml` `allowBuilds`), `tsconfig.json` has `types: ["node"]`, so `npm run typecheck` checks the tests too; the
library's own `tsconfig.json` leaves `**/__tests__` out (it has no Node types: the app's typecheck covers them). tsx reads the
app's `tsconfig.json` `paths`, so `@library/*` and `i18next` resolve as in the app (one i18next for the app and the library).
**The four package entries there (i18next, react-i18next, socket.io-client, react-native-svg) are for Metro and tsx too, not
only the type checker** (task 44): `../library/node_modules` has its own copies (the library's devDependencies), and the
entries send the library's imports of them to the app's copy. weAndMe's task 50 points them at a `.jsx` that does not exist
so that Metro takes the ESM builds; here that bundled the library's copies as well (1271 -> 1588 modules, three i18next,
two react-i18next; `npm test` still passed). **The owner, 2026-11-24: keep the four entries as they are**, because the
library lists those packages as its own devDependencies, so weAndMe 50's entries don't fit here. **Import the four, never
`require()` them.** `__tests__/tsconfigPaths.test.ts` holds both (its third case fails if the library's copies ever go: ask
the owner before changing the entries then).
One file alone: `node --import tsx --test utils/__tests__/appLinks.test.ts`. `bin/CheckI18nCodeKeys.sh` skips `__tests__/`
(tests name made-up keys on purpose).

**Mocking = passing data.** React Native does not load under Node, so a rule that sat in a hook, a store or a screen was first
moved, unchanged, into a small pure module that takes what it needs as arguments; the hook / store / screen now calls it, and a
test also reads the caller as text to hold it to that (`assert.match` on the call). What is covered (1166 tests, 2026-12-09, task 66):

| test | the pure module (callers) | what it holds |
|---|---|---|
| `utils/__tests__/versionGate.test.ts` | `utils/versionGate.ts` (useVersionGate, useVersionCheckStore's `merge`, UpdateAvailableCard; `utils/appUpdate.ts` re-exports the compare) + `utils/updateDeadline.ts` | versions as the API compares them, the floor, an answer of `/check/version` (and a non-answer changes nothing), the stored gate lifted at hydration, the hourly foreground re-check, the deadline's tiers in local days, Home's update card |
| `environment/__tests__/configEnv.test.ts` | `environment/localApi.ts` (`profileOf`, the rule configEnv.ts' pick is held to; configEnv.code.ts' address) | EXPO_PUBLIC_APP_ENV -> the same variant as app.config.js; **configEnv.ts compares to profileOf's names word for word, as literals, never a call** (2026-12-18: an export folds the literals, so a bundle keeps only its own config and `postWebExport.js` passes); dev / prod = the API's `hosts.ts` on a phone and in a browser; `web.srvUrl` = the API's `hosts.klub` in every profile, never `admin.` (task 75: the code profile's `KLUB_PORT` 5975 = `LOCAL.klub`); the code profile: the page's host on the web, Metro's on a phone (no loopback on Android), the LAN IP, localhost |
| `library/utils/__tests__/apiErrors.test.ts` | `library/utils/apiErrors.ts` (ApiClientProvider, ErrorHandlerProvider; `errorMessages.ts` gives it the texts: `appErrorTexts`) | a code -> its HR / EN text with its `params`, a 4xx's presentable text, a 5xx never the server's, maintenance's 503, timeout / network (RN's and the browsers' wordings) / offline, nothing technical on screen, every no-answer `unreachable` |
| `__tests__/changelog.test.ts` | -- | the app's and the console's `assets/changelog.json`: the top entry = `APPVERSION.txt`, `"version"` X.Y.Z exactly, each version / "update N" once (task 37: `releaseKey`), an update right above the one before it (update 1 right above its version), newest first, real days, HR and EN; `app.json` and the synced packages = `APPVERSION.txt` |
| `library/utils/__tests__/changelogView.test.ts` | `library/utils/changelogView.ts` (task 37, weAndMe's: `releaseLabel`, `releaseKey`, `currentRelease`, `appChangesIn`; NOVOSTI, `screens/AboutScreen/WhatsNewScreen.tsx` since task 39) | "v0.1.0, ažuriranje 2" / "0.1.0 update 2" from `settings.changelogUpdate`, a key per entry (`0.1.0-2`), "Ova verzija" only on the first entry with the app's version, the lines in hr / en; WhatsNewScreen reads through it |
| `i18n/__tests__/locales.test.ts` | -- | HR = EN keys and `{{variables}}` in shared, app, help, srv, the site's and the permission texts; no empty text; then `bin/CheckI18nKeys.sh --all` |
| `utils/__tests__/deviceLanguage.test.ts` | `utils/deviceLanguage.ts` (`appLangOf`, `pickDeviceLanguage`; no RN import: the web build is the one with a `document`) | hr / bs / sr / sh / cnr -> hr, else en; the browser's list first on the web, the device's locale on a phone; `LANG_ID_OF` = the API's `LANG` and `LANG_CODE_MAP` (written against the rule: task 36's expo-localization kept it, the file unchanged) |
| `utils/__tests__/phoneLocales.test.ts` | `utils/deviceLanguage.ts` `phoneLanguageTags(localization)` (task 36; `utils/phoneLocales.native.ts` passes expo-localization, `phoneLocales.ts` -- the web's and Node's -- null) | expo-localization's `getLocales()` through task 35's rule: a phone in English starts in English, hr / bs / sr / cnr in Croatian, only the first language counts, a missing or throwing module = Intl's default; the native side loads the module only when `ExpoLocalization` is in the binary (never a static import), nothing else loads it, it is a dependency with its plugin |
| `library/utils/__tests__/xhrRequest.test.ts` | `library/utils/xhrRequest.ts` (task 42, gFactorScore's: `isNativeFormData`, `xhrRequest`, `parseResponseHeaders`; `providers/ApiClientProvider.tsx` `makeRequest`) | over a fake XMLHttpRequest: only React Native's FormData goes that way; what is sent (no Content-Type added); a 200 and a 406 as fetch's; no connection = NetworkError, the client's timeout = TimeoutError (a late answer ignored), an aborted signal sends nothing; the sources: `makeRequest` routes it with its timeout's signal, no react-native import, the four phone uploads through `upload` / `uploadFiles` and no FormData or fetch with a body of the app's own, and Expo still installing `expo/fetch` and refusing a `{ uri }` part |
| `library/utils/__tests__/tokenStore.test.ts` | `library/utils/tokenStore.ts` (`createTokenStore({ web, secure, storage })`; `appTokenStore.ts` passes the real stores; AuthProvider, deviceInfo, clearAllAppData) | task 36 ("The login on the phone" below), over a fake SecureStore and a fake AsyncStorage: the keychain with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, NOTHING WRITTEN TO ASYNCSTORAGE ON A PHONE, an old AsyncStorage login moved at the first start (also when a sign-in comes first), a refusing keychain / a build without the module (the login lasts the run), the web build's AsyncStorage under the old keys (the site's privacy page names them), the device id made once; the sources: only the store names `auth_tokens` or loads expo-secure-store, AuthProvider imports no AsyncStorage, `RealtimeProvider` takes `token` from App.tsx's login state, react-native-keychain gone from code, packages and lockfiles |
| `library/utils/__tests__/sessionRenewal.test.ts` | `library/utils/sessionRenewal.ts` (task 38, eventDrawMe's 23: `renewalDue`, `sessionEndedBy`, `decodeJwtPayload`; task 43, weAndMe's 45: `endsSession`, `keepsRenewal`; AuthProvider, ApiClientProvider) | the 30-day token renewed at the first open once an hour old: opened every 29 days for a year stays in, left 31 days is out; a short (8-hour) token as before; only 4001 / 4002 end the session (offline, a 5xx, 117001 do not); **task 43: a 401 on ANY call ends it, only for the stored login (an old call's 401 after a new sign-in does not), and a renewal answering after a sign-out is dropped (also at the next cold start)** -- tempoLab's "keepFresh" cases over AuthProvider's steps; the source: AuthProvider renews at a cold start, on `AppState` 'active' and every 15 min through `renewalDue`, one renewal at a time, ends the session through `endsSession` (renewal or `reportUnauthorized`), saves a renewed token only after `keepsRenewal`; the client reports a 401 with the token it SENT; `ApiConfig.onUnauthorized` optional, App.tsx passes `reportUnauthorized` and sends `naterenu`, the API's `LONG_SESSION_APP` |
| `__tests__/metroCache.test.ts` | `metro.config.js` (task 36: `cacheVersion` + a hash of the `EXPO_PUBLIC_*` values), loaded in one child Node per set of values | the same values the same key, another profile or any other `EXPO_PUBLIC_` value another key, `EXPO_PUBLIC_PROJECT_ROOT` and the rest of the environment ignored, no value in it |
| `utils/__tests__/otaCheck.test.ts` | `utils/otaCheck.ts` (useOtaUpdateCheck: `createOtaChecker`, `autoChecksRun`; task 37: the check itself is `checkAndFetch`, the shared run) | at launch, then at most every 30 min, one at a time; never offline (not counted as a check), never before the offline store is read; a failure silent and counted, **but one that found no connection at all (iOS' "…appears to be offline.", "…connection was lost.", the Croatian ones) is not a check: the next foreground asks at once** (task 44, weAndMe's 47, tempoLab's rule; a timeout, a host not found, Android's "Unable to resolve host" still count); downloaded, never applied; nothing on web / `__DEV__` / without updates; `checkAndFetchNow` rejects, so the checker sees the message, and Settings' tap does not go through it |
| `utils/__tests__/updateStatus.test.ts` | `utils/updateStatus.ts` (task 37, weAndMe's: Settings' UpdatesRow, the UpdateReadyBar) | which code runs (built-in, the emergency fallback, "Ažuriranje 1a2b3c4d · date", the channel, off), each phase of "Provjeri ažuriranja", "offline" read from iOS' (en / hr) and Android's messages, **`noConnection`: which of them mean the phone has no connection at all (task 44)**, a downloaded fix shown as ready, why Restart waits (the bar's and the button's line); HR = EN keys and placeholders, none left in English |
| `utils/__tests__/updateRun.test.ts` | `utils/updateRun.ts` (task 37: hooks/useAppUpdates' `createUpdateRunner`, `manualCheck`, `readyPatch`; hooks/useRestartHold's `restartHold` since task 44) | ONE RUN IN FLIGHT shared by the automatic check and the button, a fix downloaded never applied, a rollback counted, a failure rejected and the next run fresh; the button's phases, 30 s / 3 min, offline mode asks nothing; RESTART WAITS for the attendance outbox (the queue's own rules), a write in flight, a screen's hold; the sources: expo-updates loaded in one place, only with its native module, never on the web; `reloadAsync` only in `restart()` after the hold; the bar only in AppFooterNav (the tab screens), the block only on the About page (task 39); every write counted by the API client |
| `utils/__tests__/settingsView.test.ts` | `utils/settingsView.ts` (task 39, weAndMe's task 38: `settingsSections`, `ABOUT_SECTIONS`, `accountCardView`, `aboutRowView`, `whatsNewHint`; SettingsScreen, AccountCard, AboutScreen) | EVERY ROW OF THE OLD POSTAVKE IN EXACTLY ONE PLACE (Postavke or O aplikaciji) for a guardian, a player, a coach and a board member, online / offline / without push; the order (PLAN §2.3), the old section titles (the help paths), what offline and no push hide; the card per person (children, the club played for, the active club with its roles, the other clubs); the contact and the legal paths = the site's; the screens' sources (the card first, a `case` per row, nothing of About left in Postavke), App.tsx's pushes, `/postavke/o-aplikaciji` and `/postavke/novosti`; the new texts in HR and EN; **task 46**: Prikaz's Tema a `Segment` (Sustav · Svijetlo · Tamno, `themeOptions`), Veličina a `Row` with `sizeValue`, opening Koliko veliko? (`sizeChoices`; a tap = `setSingleSetting` + `saveFontSize`), the row still in exactly one place; **task 65**: the levels and Back (`settingsBack`), Obriši račun's three steps and its pages (`deletePage`, `openRequestOf`, `deleteWordOk` in any case and only with its letters), **the clear-data question's unsent count = App.tsx's sign-out count** (`unsentTaps`, a refused sheet too; `clearDataBody`), a failed switch put back (`afterSwitchSave`), the offline row's line, Dopuštenja' words (the web "Ne koristi se" twice and no button), Jezik's choices, Vaši podaci' five texts (the correction naming Profil's rows); the sources: the blocks only, every question an `Ask` with Odustani and each call once from its own button, `appAlert` only to report, the switch rows and Obavijesti klubova' failures, the testIDs, About's restart the bottom button with the hold's words, NOVOSTI's word; the help article's steps as built, the new texts in HR and EN |
| `utils/__tests__/appLinks.test.ts` | `utils/appLinks.ts` (`parseAppLink(text, appUrl)`: useAppLinks passes `configEnv().web.appUrl`) | `/k/<slug>/upis`, `/k/<slug>`, `/p/<code>` (the letters' alphabet), `<scheme>://invite/<uuid>`; only this environment's https app host (code: any host on 8095); the site's `/invite` never; appLinks.js, app.config.js' schemes, the site's `appScheme`, the API's `claimLink` and webRoutes agree |
| `utils/__tests__/clubMode.test.ts` | `utils/clubMode.ts` (useClubsStore re-exports `klubClubs` / `activeClubOf` / `rolesOf`; `klubEntry` = useClubs.enterKlub AND App.tsx's correction) | the clubs "Klub" may open, the server's active club only while usable, open / set the only one / the switcher / none, leaving "Klub" clears nothing on the server, each mode's tabs and addresses, "Klub" ☰ by role |
| `utils/__tests__/attendanceOutbox.test.ts` | `utils/attendanceOutbox.ts` (useAttendanceOutboxStore's reducers, useAttendanceOutbox's `createOutboxFlush`) | **against the API's own `attendanceRules.ts` applyMarks** (AttendanceSave's twin): A BATCH SENT TWICE CHANGES NOTHING (the answer lost, the same taps again: 'same', no change logged), no answer keeps the taps, a tap made meanwhile goes right after, an older offline tap 'stale', a refusal kept until "Odbaci" |
| `utils/__tests__/navLayers.test.ts` | `utils/navLayers.ts` (task 40, weAndMe's task 41, both files copied unchanged but for the one `App.tsx` line: `visibleStack`; App.tsx draws the stack through it) | one layer per stack entry keyed `<index>:<entry as JSON>`: a push, a pop and a replaced top keep the keys under it; exactly one layer live (the top, drawn last); the top and the one under it visible; the top five mounted; the swipe's pinned destination revealed and landed on in place; no import and no screen name of this app's store in the file; App.tsx's call, `key`, `live`, `pointerEvents`, no `prevNavScreen` |
| `__tests__/accessibility.test.ts` | `utils/reduceMotion.ts` (task 44, weAndMe's 46: `watchReduceMotion`, `reduceMotion`; App.tsx, SwipeBackWrapper) + the sources of App.tsx, AppHeaderNav, AppFooterNav, ScreenHeader | Reduce Motion over a fake `AccessibilityInfo` (off until answered, follows the setting, a change before the answer wins, nothing after the cleanup, a failed ask = off); App.tsx subscribes once, every swipe finish goes through `settle()`, the push slides only without it, NO OTHER `Animated.timing` / `spring` in App.tsx (a new one must read it), SwipeBackWrapper both ways; the top layer only has `onAccessibilityEscape` (an inner level first, never the lone sign-in screen); covered layers and the tab under a pushed screen hidden from VoiceOver; **A9 (task 48)**: a tab root's inner level (Početna's pages) has its own `onAccessibilityEscape`, App.tsx still one; the header's buttons have role and name; the footer a `tablist` of `tab`s with `selected`, every label in HR and EN; `ScreenHeader`'s `text` took `accessibilityLabel` / `selected` (since task 66 the glyph `icon` is its only kind, Back and it each a button with a name); **task 46 (A7)**: no block animates; each block's target one Pressable with its role and one label, its state in `aria-*`, nothing inside it a second target; the Stepper one adjustable value; Ask's way out is VoiceOver's Z; **task 47**: the header's buttons are `RoundButton`s (`header-<key>`), ScreenHeader's actions have `header-action-<id>`; **A8: Esc on the web** (one keydown listener, web only; a library sub-modal, then `accessibilityBack`; nothing on a tab; nothing while the app's dialog, the sign-out question, maintenance or the gate is up), and a covered layer (the tab under a pushed screen, a stack layer under the top) `inert` on the web; **task 54**: Poruke' levels (a thread, the message's page and what is over it, Nova poruka, Koji klub?) carry the Z (one `onAccessibilityEscape`, `goUpSwipeBackLevel`), ScreenHeader's `icon` may keep its own testID (`chat-info`) |
| `stores/__tests__/storeAreas.test.ts` | -- (task 44, weAndMe's 49 G2, tempoLab's 97: every file in `stores/`, with the TypeScript compiler) | NO STORE IMPORTS ANOTHER, in any form (`import`, `import type`, `export from`, `import()`, `require`, `import = require`), no exception; what reads two stores is a hook or a util: the restart's hold (`restartHoldNow`, `useRestartHold`: the saving store and the attendance outbox) is `hooks/useRestartHold.ts` (moved out of `useSavingStore` by the owner's choice, 2026-11-24) |
| `stores/__tests__/navigationProps.test.ts` | -- (task 45, weAndMe's 49 G1, tempoLab's 89 and 90: the sources of every screen, its parts, every component, the hooks, utils and stores, App.tsx) | ONLY APPCONTENT MOVES ("Navigation: only AppContent moves" below): no screen, part or component pushes, pops, switches a tab or reads the navigation store but where its list says (YouScreen's rows' `pushScreen`, the unread count), nor names `NavScreen`, builds `{ screen: '…' }` or takes `onOpenScreen`; the rest likewise (sign-out's reset, the poll's count; `navigation/webHistory.ts` the one other writer); the tabs' `screenProps` typed and complete; one `renderNavScreen` case per member, no `default`, each `onClose={popScreen}`; every `<WhatIsRow` with `onOpenWhatIs` and `onOpenHelp` (every `<HelpLink` with `onOpenHelp` until task 65); **task 46**: 53 screens, 48 members (`size`, `whatIs`); **task 48**: 54, 49 (`personPick`); **task 66**: 52, 48 (`SoonScreen`, `SoonTabScreen` and `soon` went), `renderTabScreen` one case per tab and no `default`; **task 70**: 55, 51 (`bookCourt`, `booking`, `klubCourts`); **task 72**: 58, 54 (`lessons`, `lesson`, `klubLessons`), 53 pushed; **task 73**: 61, 57 (`ladder`, `challenge`, `klubLadder`), 56 pushed; **task 74**: 64, 60 (`tournaments`, `tournamentMatch`, `klubTournaments`), 59 pushed; **task 77**: 66, 62 (`familySlip`, `klubCashFamily`), 61 pushed; **task 78**: 67, 63 (`cards`), 62 pushed; **task 79**: 69, 65 (`teamMatch`, `klubMatches`), 64 pushed; **task 80**: 71, 67 (`votes`, `vote`), 66 pushed; **task 83**: 73, 69 (`volunteering`, `volunteerAction`), 68 pushed; `WAITING`: the blocks no screen draws yet are read as the screens' own, and one a step draws comes off the list (RoundButton in task 47; Tile, MoreGroup, WhatIsRow in task 48; Ask, Facts, PageAnswer in task 49; **DateStep and TimeStep in task 53**, the event form and Moj profil trenera: the list is empty now) |
| `stylesheets/__tests__/shared.test.ts` | `stylesheets/shared.ts` + `palettesBefore.json` (task 44, weAndMe's 49 G3, tempoLab's 94) | every colour of both palettes keeps its 2026-11-23 value (56 names × 2), no colour comes or goes, the names are the library's `ThemeColors`; `appColors` = light + `primarySoft`. A colour changed on purpose goes in the test's `CHANGED`, a rename in `RENAMED`; the JSON is never edited; **task 46's `CHANGED`**: light `warning` #a33c00, `notice` #965500, `accentOrange` #9c4f09 (weAndMe's task 51); **task 47's**: light `headerTextMuted` #646b7a (the tab bar's grey labels, 5.4 : 1; weAndMe's task 52) |
| `__tests__/tsconfigPaths.test.ts` | `tsconfig.json` `paths` (task 44, weAndMe's 50 item 4, NOT ported, the owner's choice: see the paragraph above the table) | the four package entries name the app's package folders; tsc resolves them to the app's declarations from the app and from the library; why they stay (the library imports the four and has its own copies: the day those go, weAndMe's `.jsx` entries can come); nothing in the app or the library `require()`s the four, AuthProvider imports i18next at the top |
| `utils/__tests__/coveredScreens.test.ts` | -- (task 40: the sources of the screens, `hooks/useOnTopAgain.ts`, App.tsx) | what a covered screen may do: no repeating timer in a screen or component but App's outbox runner, no sound / video / location module, the camera only in CodeScanner and closed while the claim screen is covered (**task 78**: and in CardScanner, closed unless the sheet's scan page is open and `live`; the card's one-shot refresh timer); `useOnTopAgain` only on the way back, used by Obavijesti, Privole, Liječničke svjedodžbe, Moji klubovi, not by Obveze kluba; a push dismisses the keyboard; **task 46**: a held Stepper button is the one other repeating timer (it stops when the finger lets go, at the range's end and on unmount); **task 54**: Poruke' "… piše" goes by one one-shot `setTimeout` for the next typer's end, set only while the screen is `live` |
| `stylesheets/__tests__/sizes.test.ts` | `stylesheets/sizes.ts` (task 46, weAndMe's 51: `sizesAt`, `heightAt`, `gapAt`, `fontAt`, `FONT_SCALES`, `toSizeStep`, `fontScaleOf`, `headerSizesAt`, `tabBarHeightAt`; `hooks/useSizes.ts`, `providers/ThemeProvider.tsx`) | R4's table at Srednja; §7.2's steps (a tile 67 · 76 · 90, a row 49 · 56 · 66, the bottom button 44 · 50 · 59, a round button and a segment 44 · 44 · 52, a Choice 51 · 58 · 68, a Stepper 44 · 50 · 59, a tab place 46 · 52 · 61, the gap 9 · 10 · 12, body 14 · 16 · 19); the floors (44 pt, 11 pt) at Manja and Veća, only the tab labels need theirs; rounding as the library's `scaleFonts`; `toSizeStep` on 0, 1, 2, undefined, 3, '1'; the provider imports and re-exports `FONT_SCALES` and holds no copy (no other repo reads its line) |
| `utils/__tests__/tone.test.ts` | `utils/tone.ts` (task 46: `toneColors`, `toneOf`, `linkColor`, `warningFillOf`, `personLabel`; the blocks, the swept styles) | EVERY TONE'S WORDS AT 4.5 : 1 OR MORE on what they are drawn on, light and dark; the words' colours on their surfaces; the three darker light shades and the fill that keeps its (the clash card's border; the update card's stripe went with the card in task 48); what is still under 4.5 and whose step it is (task 47 took the tab bar's grey labels off it, task 48 white on `warningFill`: no background is filled with it now); no screen or component draws words in `primary` / `primaryBright` (they take `linkColor`, the sheet gets `mode`); a person's colour comes with the name; the slip's barcode black on white |
| `utils/__tests__/stepper.test.ts` | `utils/stepper.ts` (weAndMe's, unchanged: components/Stepper) | one step inside the range, an off-grid value kept until − or + moves it to the grid line on its side, never the wrong way, the off end ("Bez") |
| `utils/__tests__/dateStep.test.ts` | `utils/dateStep.ts` (weAndMe's + Na Terenu's day and clock: components/DateStep, components/TimeStep) | weAndMe's cases (parts with no carry, the month's end kept, min / max, the year unknown, the quick picks, the weekday and the month in hr / en); **the day at a time** across the month's and the year's end, held in min / max, "Danas" / "Sutra" / "Jučer" / the date in words; **the clock by 15 minutes** with the hour carrying, 00:00–23:45, off-grid kept |
| `utils/__tests__/whatIsView.test.ts` | `utils/whatIsView.ts` (task 46: components/WhatIsRow, screens/WhatIsScreen) | a page's texts in order, each once, JSON-safe params; the row's line; with no text and one article the row opens the article; the paragraphs in HR and EN; App.tsx's push and case, `whatIs` public, no web address |
| `__tests__/frame.test.ts` | -- (task 47, weAndMe's task 52: the sources of AppHeaderNav, ScreenHeader, AppFooterNav, UpdateReadyBar, KlubBar, GetAppBar; ListRow until task 64 and HelpLink until task 65, when each went: no folder, no file names it; the three pages that had a HelpLink end in Što je ovo?) | F1 every height from `useSizes()` / `useHeaderSizes()`, no literal height under 44 but a drawing (‹, +, the app's icon); F2 at Manja · Srednja · Veća and 320 / 375 / 393 pt every target 44 pt or more and 10 apart, no text under 11 (the titles, the tab labels, a word on the right shrink to 11 at the least; the badge 12.5), the tab labels one line ×1.2 at most, the glyphs not grown; F3 the frame's words at 4.5 : 1 light and dark (the tab bar's grey, white on the "Klub" and the red bar and on their open place, OFFLINE, the ready bar, the club bar, the get-the-app bar); F4 the title a heading on the left and no pill, the 🔔's words ("Obavijesti, nepročitano: 3"), Izbornik's title and the help's "Počinje na:" in the tabs' words, the bottom padding the inset, the club bar a target only with several clubs, the get-the-app bar's testIDs |
| `__tests__/sizesLeft.test.ts` | -- (task 66, R4: the sources of `screens/` and `components/` outside the blocks) | **EVERY LITERAL SIZE LEFT IS LISTED WITH ITS REASON** -- every `fontSize`, `height`, `minHeight`, `maxHeight`, `width`, `minWidth`, `maxWidth` written as a number (0 aside): the chat thread's reading text (task 54's sizes), the pictures (the chat's photos and thumbnails, the medical dot, the roster's glyphs, the scanner's frame, the app's icon), the frame's titles and words, the ready bar's 44 pt floor; a new one fails until it is a block's size or says why there, and a listed one that went comes off the list; no text under 12.5 pt and no height under 44 pt but a picture's or the ‹ drawing; the old sheets gone (`ChildrenScreen/styles.ts`, `stylesheets/screenStyles.ts`, the placeholders, the chat sheet's dead styles); the chat's error line a target of the round button's height |
| `utils/__tests__/wideLayout.test.ts` | `utils/wideLayout.ts` (task 47: `wideModeOf`, `appMaxWidthOf`, `appWidthAt`; App.tsx `AppColumn`, screens/SlipScreen) | the phone's layout to 700 pt, a 768 pt iPad (native or its browser), 1 024 and 1 280: the centred 600 column; a window not measured yet the phone's; a pushed screen changes nothing (the width alone); App.tsx: one tree at every width, the get-the-app bar and AppContent (the tab layer and every stack layer) in the column, the dialog over the window; no 680 / 720 column left; the slip's barcode by the app's width, only it, SwipeBackWrapper and the photo viewer (a Modal) read the window |
| `utils/__tests__/homeTiles.test.ts` | `utils/homeTiles.ts` (task 48: `homeTiles`, `nextOccurrences`, `hasOpenFees`, `personPickView`, `pickChoices`, `pickNoteKey`, `occurrenceState`, `dayWord`, `clockOf`, `warningsView`; screens/HomeScreen, screens/PersonPickScreen) | Početna's tiles: the notices first (one Poziv kluba per invitation), the next occurrence (at most two tiles, a third a row), Za platiti per member with something open, Treba vas, Klub, Imam kod; AT MOST FIVE, an occurrence that does not fit a row of the occurrences, the rest under Više; the next occurrences not over, three at most; Za koga: nothing without a child, a Segment with three choices, else a row; the note per pick; the occurrence's state words, the day word across a month's and a year's end, the clock; Treba vas' words and what one or more open; HomeScreen's source: ONE answer (`forPick` on each part, no service but Consents and Announcements), the testIDs the e2e scripts drive, the inner levels with VoiceOver's way back |
| `utils/__tests__/menuView.test.ts` | `utils/menuView.ts` (task 48: `menuItems`, `menuView`, `menuRowValue`, `modeTileView`; screens/YouScreen) | EVERY ROLE SEES EXACTLY TODAY'S ROWS: each club role and eleven mixes (and "Moje" for everybody) against the rows written out as they were on 2026-12-08, each in exactly one place (the account tile, first, Više), in the lists' order; Prijavi zabrinutost first-level in both modes, Zaštita djece for every club role under Više; every row of both lists placed, a later one never dropped; the values in words ("Nepročitano: 3", "99+", "Poziva: 1") in HR and EN, "Obavijesti kluba"; the mode tile (only with a club role, off offline; Natrag u Moje, Promijeni klub with several clubs, Otvori konzolu for the board); YouScreen's source (no list of its own, `pushScreen(menuScreen(item))`, no 👤, the testIDs) |
| `utils/__tests__/rsvpView.test.ts` | `utils/rsvpView.ts` (task 49: `rsvpButtonsShow`, `noTapAction`, `reasonReady`, `answerLine`, `deadlineState`, `replyWord`, `replyGroups`, `NO_REASON_IDS`; components/RsvpButtons, components/EventCard, screens/EventScreen) | Dolazim · Ne dolazim: the buttons only while the API lets me answer (`CanAnswer`), the RSVP is on and nothing is cancelled; Ne dolazim sends at once without a reason, opens Zašto ne dolazi? with one (only where the event asks, as before); a typed reason from two characters; the answer line before and after the deadline ("Odgovorite do …" / "Rok za odgovor je prošao: javite se treneru.", an answer the same both sides); Termin's deadline fact; the staff's list in its order (Bez odgovora, Ne dolaze, Dolaze) and "nazovite" only where the API says nobody can answer; the sources: RsvpButtons one 50 pt `inCard` pair, no old box, the page's Choices send at once; EventCard's buttons and line by the rules, the name always in words; Početna, Raspored, Termin and Moja djeca each host the page as their inner level |
| `utils/__tests__/eventView.test.ts` | `utils/eventView.ts` (task 49: `eventView`, `cancelAsksScope`, `cancelDefaultScope`, `cancelsWholeSeries`, `cancelCall`, `restoreCall`, `restoresWholeSeries`; screens/EventScreen) | Termin's parts each for whom it showed before: Dolazi li? (my members, with a day), Sljedeći termini (without one), the Tko dolazi tile (the counts: `CanSeeReplies` with a day), the sheet's tile (the day came, never cancelled), Više for `CanWrite` only (Uredi, Otkaži / Vrati, Obriši with a day and nobody answered), Što je ovo?'s texts; the cancel's scope (a series with a day asks, Samo ovaj termin preselected; without a day the whole series, and the question says so), what POST cancel / restore get, as before; the screen's source: ONE medical read when Termin opens with the list, keyed by the occurrence (never on `bump`), the questions on the page (`Ask`, no appAlert), the testIDs `e2eTask16ui` drives (and the script names them) |
| `utils/__tests__/todayView.test.ts` | `utils/todayView.ts` (task 50: `todayTiles`, `listTiles`, `todayAnswer`, `answerKey`, `waitingLines`, `treasuryFor`, `sheetShown`, `sheetValue`, `rsvpCounts`, `shownRows`, `daysOf`, `debtorsFact`, `obligationCounts`; screens/KlubTodayScreen) | Danas' tiles in §2's order for each role -- the coach's Evidencija tile FIRST (the old chip's rule: `AttCanWrite` or `AttMarked`, never on a cancelled one) and Sljedeći termin (the next one to start without a sheet tile); the president's six with Obveze a row under Više (at most five); the treasurer's Dužnici, Blagajna, Obveze; the secretary none of the money (her debtor count a line to read); a count of 0 no tile and its line kept on Što čeka upravu; Blagajna exactly for KLUB_MENU's roles; Što čeka upravu's lines per role in the old cards' order (the statement's three states, late after 10 days); the answer (today's not cancelled, the next one, "1 termin" / "2 termina"); the week's rows and counts as before; Termini's Evidencija tiles; the screen's source: the same two reads (the today answer on Danas only, both on the bump), no medical read, the chip's testID on the tile, `klub-event-new` twice (Danas' row, Termini's bottom button), an occurrence ONE row with no target inside, KlubTodayCards gone with its testIDs moved (`e2eTask25ui` names `klub-today-obligations-open`) |
| `utils/__tests__/sheetView.test.ts` | `utils/sheetView.ts` (task 51: `overlay` (task 17's, moved unchanged), `sheetCounts`, `allPresentShown`, `statusShown`, `statusButtons`, `labelWidth`, `statusColumns`, `statusRows`, `bannerView`, `sheetFacts`, `coachGroups`, `changesRowShown`, `guestQueryReady`, `waitingSheets`, `dolasciAnswer`, `recentKey`, `recentRows`, `recentValue`, `periodFrom`, `groupRowShown`, `statsNumbers`, `coachHours`; screens/AttendanceSheetScreen, screens/KlubAttendanceScreen) | the sheet over the outbox (a waiting tap wins, "Svi prisutni" waiting fills the unmarked, a guest tapped here, the coaches); the counts; **"Svi prisutni" only for a writer while anyone is unmarked**; each status's word, icon and tone; the four buttons in the coach's order, the chosen one filled (Nema in red); **the buttons' rows**: the label estimate never narrower than the labels measured in Chrome (SF Pro and Roboto, 600 at 16 px), a 320 / 375 / 393 pt phone two rows of two at every Size step, the 600 pt column one row of four; the banner (Pošalji sada, "Šaljem…", a refusal's Odbaci); the facts (cancelled, read only in the app's words for each `WriteCode`, a coach's "until", the board none); the coaches of the group and the others; Dolasci' answer, waiting sheets, last 7 days, row values, periods, numbers; THE SOURCES: the same taps into the same outbox (`add` + `flush`, `useHoldRestart(true)`), ONE `useMedicalIcons` per opening and never a reload, Odbaci only through its `Ask`, Svi prisutni the bottom button, no `TouchableOpacity` or literal size, the inner levels, the testIDs the UI scripts drive (and `e2eTask17ui`'s Brojke step), AppContent's props, the new texts in HR and EN |
| `utils/__tests__/rosterView.test.ts` | `utils/rosterView.ts` (task 52: `DOTS`, `DOT_WORD_KEY`, `dotWordKey`, `dotSaid`, `rsvpStatus`, `feesStatus`, `medicalStatus`, `MEDICAL_WORD_KEY`, `memberAttention`, `attentionLine`, `memberRowSaid`, `warningsRowShown`, `parentsSwitchStep`, `listState`, `groupsEmptyKey`, `coachesOf`, `ATTENDANCE_ROLES`, `MEDICAL_ROLES`, `memberBlocksFor`, `chatRowShown`, `answerState`, `feesRowView`, `cashShown`, `attendanceRowValue`, `memberFacts`, `contactActions`, `memberGroups`, `memberWhatIs`, `searchCountKey`; screens/RosterScreen, screens/MemberScreen, screens/MemberSearchScreen, components/GroupsList, RosterStatusIcons, MemberFeesBlock, AttendanceBlock, ChatLinks) | the roster's three dots as before (task 16's RSVP, task 12's FeeState / Owes, task 20's icon) and **EACH DOT'S OWN WORDS** (the RSVP "dolazi / bez odgovora / ne dolazi", never the fee's: §7.1 found 3); **the row's line in words** ("🩺 istekla · 💶 duguje", "sve u redu"; nothing for what the role does not get, none of the three = no line; red wins the tone); VoiceOver's row label; the warnings' row only for `my.CanSee`; **the parents' switch: on at once, off asks**; Grupe's empty texts; **the member page's blocks by the app's own role lists, unchanged** (Dolasci PR SE C TM, the certificate PR SE C), the chat row for a current member; **a refusal draws nothing, a failure is said**; Članarine's value per `View` (an amount only on the card), Naplati gotovinu on the card only; Dolasci' month; the record's lines a field at a time (each role's columns) with the old lines' testIDs; the contacts' rows; Što je ovo?'s texts; THE SOURCES: the roster's medical icons ONE `useMedicalIcons` per opening and on a pull, never on `club:changed`; **the member's certificate only on its row's tap, its page's MedicalBlock `opened` with what it read `kept`** (no second look while the member's page stays open); the fees and the attendance read at the same times as before; the switch's `Ask`; the blocks, no TouchableOpacity or literal size; the testIDs the UI scripts drive and the three scripts' new Članarine step; AppContent's props; the new texts in HR and EN |
| `utils/__tests__/eventFormSteps.test.ts` | `utils/eventFormSteps.ts` (task 53: `newEventForm`, `offeredGroups`, `onlyGroup`, `groupRowOff`, `toggleGroup`, `formFromEvent`, `scopedFields`, `withScope`, `scopeChoices`, `asksScope`, `initialScope`, `scopeChangeAsks`, `onlyOneOf`, `walkOf`, `afterAnswer`, `backFrom`, `formDirty`, `summaryRows`, `dayTitleKey`, `timeValue`, `repeatSwitched`, `toggleDay`, `weekdayLong`, `eventBody`, `stepProblem`, `typedDayOf`, `parseTypedDay`, `saveCall`, `afterSave`, `targetAfterSave`, `clashLines`, `summaryWhatIs`; screens/KlubEventFormScreen) | **THE BODY SENT = the old form's `build()` (copied into the test) for the same answers, on 3 000 random ones** (errors in the same order and words); a new event's first answers (tomorrow 17:00-18:30, RSVP 2 h, **the only group preselected**); the groups offered and off by `CanWrite`; **the walk**: one group = Gdje?, then the summary (3 taps), more groups Koja grupa? first, an edit Što mijenjate? (a series with a day) or the summary; a question from the summary back to it; Natrag at the first page = leave, asking only when an answer changed; the summary's rows in §2's order and **"Samo ovaj termin" (only the day, times, place, note; the series' and RSVP's rows hidden)**; each page's check; "Ponavlja se" fills the weekday and Do + 90 as before; **Drugi dan… shows and reads D.M.YYYY in both languages (§7.1 found 3)**; the scopes' fields as before, another scope asks only after those were edited; the save's call, Spremljeno, "Promijeni vrijeme ili mjesto" saving the same event (a new one's id, the split series); the clash card's 8 lines; THE SOURCES: DateStep `byDay` and two TimeSteps by 15, no TouchableOpacity / Switch / appAlert / literal size, the testIDs `e2eTask16ui` drives and the script's new steps, no Spremi after a failed load, the leave level and the asking pages, App.tsx's props |
| `utils/__tests__/coachProfileView.test.ts` | `utils/coachProfileView.ts` (task 53: `FIELD_KEY`, `valueText`, `warningText`, `proposalLines`, `profileFacts`, `profileView`, `PROFILE_WHAT_IS`, `formOf`, `fieldsOf`, `proposalChanges`, `proposalChanged`, `FIELD_EDITOR`, `proposalRows`, `rowValue`, `dateBounds`, `dateStart`, `stepperOf`, `stepperText`; screens/KlubCoachProfileScreen) | the 13 fields as Facts in their order (yes / no, dates, '—'); the rows (Upozorenja, Moji prijedlozi) and **Predložite izmjenu only with the API's `my.CanPropose`**; a warning and a proposal in words; **each field's editor as §2 says** (Stepper Razina 1-5, Razina mentora 3-5, the hours 0-2000; switch rows; DateSteps; typed); **ONLY THE CHANGED FIELDS ARE SENT, as before** (null empties, the contract's day only with the contract); the steppers' ends and **the dates' ranges against the API's own `profileValuesCode` (imported)**; THE SOURCES: the Stepper's "Nije upisano" end, no typed date / Switch / literal size, **a send's failure in the danger tone, the note in the success tone**, a pull never resets an open proposal (the load sets the page only), leaving it with changes asks, the testIDs `e2eTask21ui` drives and the script's new steps, App.tsx's props |
| `utils/__tests__/chatView.test.ts` | `utils/chatView.ts` (task 54: `SYSTEM_KEYS`, `SYSTEM_VARS`, `systemText`, `previewText`, `messageText`, `lastLine`, `conversationRow`, `unreadChats`, `listState`, `clubChoices`, `clubRowTitle`, `reactionsLine`, `typingNow`, `typingEndsIn`; screens/MessagesScreen) | **EVERY KEY systemText BUILDS IS IN HR AND EN** with only the variables it is handed (the `chat.sys*` lines showed raw keys until task 54), "mine" says "vi", the first colon splits; a conversation's row: the title as before, "🔕 utišan" / "🔒 samo čitanje" in words, the club only in "Moje" over every club, the last line ("Vi: …", a system line in words), bold and a badge with its words while unread, grey when muted; Razgovori (n) as before; a failed read a retry row, never "Još nema razgovora."; Koji klub?'s choices (`chat-filter-<club>`); ✏️ always Nova poruka; the reactions as text ("👍 3 · ❤️ 1 · i vi"); "… piše" only while its 4 s last |
| `utils/__tests__/messageActions.test.ts` | `utils/messageActions.ts` (task 54: `MESSAGE_ACTIONS`, `messageActions`, `mayReact`, `mayReply`, `ACTION_ROW`, `reactionChoices`, `reactionAfter`, `pollOffered`, `stepOf`, `stepBack`, `levelsOf`, `REPORT_CHOICES`, `askOf`, `draftWaiting`, `threadBack`; screens/MessagesScreen, MessageBubble, Composer, `api/bin/e2eTask18ui.sh`) | **EACH ROW OF THE MESSAGE'S PAGE FOR EXACTLY WHOM THE LONG-PRESS SHEET SHOWED IT** (16 messages written out from its code: mine / somebody's, read only, no view yet, deleted, unreadable, photos, polls open / closed / past their time, a system line), in §2's order, the sheet's `sheet-<key>` testIDs; the reactions and a chat poll's votes only while the conversation may be written; Reakcija's eight with mine chosen and taken back; the questions with the alerts' words (the 90-day sentence where minors are), the report's "Prijaviti poruku?" and the draft's "Odbaciti poruku?"; one level back at a time; the bubble opens the page on a tap AND the long press; the composer's 44 pt RoundButtons and its field at the bottom button's height; rule 6's check before the picker; e2eTask18ui's taps |
| `utils/__tests__/chatInfoView.test.ts` | `utils/chatInfoView.ts` (task 55: `INFO_ROWS`, `infoRows`, `mayManage`, `ROSTER_HINT_KEYS`, `infoBack`, `infoLevels`, `rowStep`, `isAutoGuardian`, `memberRow`, `mayRemove`, `addCandidates`, `addPersonLine`, `togglePick`, `renameState`; screens/MessagesScreen/ChatInfoPanel) | **O RAZGOVORU'S ROWS FOR EXACTLY WHOM THE OLD PANEL SHOWED THEM** (84 cases: every kind × my source × `CanManage` × `CanLeave` against its code): Dodajte osobe and Naziv razgovora `CanManage`, Izađi `CanLeave`, Obriši kod mene direct / custom / player and not an auto guardian, in §2's order; the roster's rule texts in HR and EN; one level back at a time; a member's row ("mama · Luka · 🔒 dodan sam", never a contact) and **Ukloni only where the old ✕ was** (I manage, not me, not rule 2's guardian); the people to add and why; Spremi only for a new name of 2+ characters; the panel's source: no appAlert, the questions on the page (`chat-member-remove-ask`, `chat-add-ask`, `chat-leave-ask`, `chat-hide-ask`), the testIDs e2eTask18ui drives |
| `utils/__tests__/newChatView.test.ts` | `utils/newChatView.ts` (task 55: `peopleState`, `fold`, `peopleShown`, `personWhy`, `mayStartCustom`, `directHintKey`, `directRefusal`, `playerConversations`, `customNameReason`, `customPeopleReason`; screens/MessagesScreen/NewChatPanel, MessagesScreen's `openDirect`) | no club = its sentence (it spun forever), loading, a failed read a retry row, none, the list; the search by name, child and group without accents; why each person is offered (rule 5); Novi razgovor for `me.Staff` only; **117806 on a minor player = the three-way offer, for a minor who tapped staff their own page, every other refusal a line**; only that club's player conversations on the minor's own list; Novi razgovor's Dalje and Otvori with their reasons; the panel's source: `chat-minor-ask` / `chat-minor-yes` (the dialog went), the kept testIDs |
| `utils/__tests__/chatPollForm.test.ts` | `utils/chatPollForm.ts` (task 55: `POLL_STEPS`, `CLOSE_CHOICES`, `emptyPoll`, `stepReason`, `nextStep`, `pollDirty`, `pollBack`, `pollLevels`, `addOption`, `removeOption`, `pollInput`; screens/MessagesScreen/PollForm) | the four questions in order, each step's reason above its button (Pošalji was greyed with no word), Back a step at a time and "Odbaciti anketu?" before a typed draft goes, 2 to 10 answers; **WHAT IS SENT = THE OLD FORM'S BODY** for every closing choice, one or several; the form's testIDs (`chat-poll-*`, the answers `chat-poll-answer-<i>`: the thread's poll rows already use `chat-poll-option-<option>`), the thread's Back handed to the form |
| `utils/__tests__/messagesSegments.test.ts` | `utils/messagesSegments.ts` (task 55: `ANNOUNCE_ROLES`, `mayAnnounce`, `segmentAction`, `announcementRow`, `pollRow`; screens/MessagesScreen, components/AnnouncementRows, components/PollRows) | ＋ Nova obavijest / ＋ Nova anketa each segment's bottom button for exactly the old writers ("Klub" and PR SE C TM); an announcement's row in words ("Novo", "❗ Važno", 📎, ispravljeno, povučeno, "otvorilo 12/14" on mine, no excerpt once withdrawn) and a poll's ("čeka vaš odgovor", the state, "odgovorilo 9 od 14" on mine, "savjetodavno" always); the screen's source: the segments' loading and failure states (the stores' `loading` / `failed`, cleared by the next good read and at a sign-out), the poll notice the Ankete segment's line, Row blocks with the kept `ann-row-<id>` / `poll-row-<id>` |
| `utils/__tests__/photoViewer.test.ts` | `utils/photoViewer.ts` (task 55: `photoStep`, `photoButtons`, `photoCounter`, `pageAt`; screens/MessagesScreen/PhotoViewer) | ‹ Prethodna and Sljedeća › one page each, off at their ends, shown with two photos or more; "2 / 5"; the page a swipe lands on; ✕ a 44 pt RoundButton, a failed photo said, a tap on the photo still closes |
| `utils/__tests__/announcementView.test.ts` | `utils/announcementView.ts` (task 56: `AUDIENCES`, `ANN_AUDIENCE_SHORT_KEY`, `levelBack`, `announcementAnswer`, `withdrawnLine`, `correctedLine`, `announcementFacts`, `announcementMore`, `seenValue`, `seenPerson`, `clubListAnswer`, `clubAnnouncementRow`, `emptyAudience`, `prefillAudience`, `scopesOf`, `shownAudiences`, `toggleID`, `scopeEmpty`, `nobody`, `audienceOf`, `previewWanted`, `blockedReason`, `komeValue`, `previewLines`, `photosValue`, `withPicked`, `photosLeft`, `withoutPhoto`, `leaveAsks`, `formWhatIs`, `audienceWhatIs`; screens/AnnouncementScreen, screens/KlubAnnouncementsScreen, screens/KlubAnnouncementFormScreen) | **OBAVIJEST'S VIŠE FOR EXACTLY WHOM THE OLD CARDS SHOWED THEM** (every mix of edits, counts, `CanManage`, a recipient and a withdrawn one against the old code); the answer, the withdrawn and corrected lines, Za and Dobili ste je kao as the old lines; a person on Tko je pročitao in words, never a contact; Obavijesti kluba's answer (＋ Nova obavijest only with `CanWrite`, else the setup note) and rows (the state's words first, ❗ Važno in the danger tone); **the form's audience prefilled as the old form** (the whole club where offered, else a coach's only group); **WHAT IS SENT = the old form's fields** and **why Pošalji is off = the old chain** (3 000 random answers each, copied from the old screen); the Kome row "U11 · roditelji · 14 osoba"; Slike at most five; leaving asks with a title, a text or a picture; THE SOURCES: `seen` once per opening, the body with no inline size, the withdraw page's Odustani · Povuci obavijest, appAlert only reporting, the club bar and the spinner only on the first load, Naslov autofocused with Return to Tekst, the same `uploadFiles` call, the testIDs `e2eTask19ui` drives and its Kome step, App.tsx's Što je ovo? |
| `utils/__tests__/pollView.test.ts` | `utils/pollView.ts` (task 57: `pollHeadline`, `pollKinds`, `pollState`, `youAsLine`, `answerPart`, `answeredText`, `pickTitle`, `optionsKind`, `togglePick`, `answerBody`, `pickedLabels`, `pollResults`, `peopleRows`, `anonSentenceShown`, `pollMore`, `clubPollsAnswer`, `clubPollRow`; screens/PollScreen, screens/KlubPollsScreen, components/PollNotice) | **ANKETA'S PARTS FOR EXACTLY WHOM THE OLD CARD SHOWED THEM** (which part of the answer: none for a manager not asked, answered, the options, the API's refusal; Zatvorite anketu a manager's while open; the anonymous sentence; every mix against the old code); a pick as before (one replaces, several toggle in the order tapped) and the body sent = the pick; the answered words (an anonymous poll names nothing); Rezultati hidden until the API says, then the counts, ✓ on mine and the shares; Tko je što odabrao only what the API sent (a NAMED poll's manager); Ankete' answer (the notice as its line, the setup note without `CanAsk`) and rows (the state first); THE SOURCES: `svc.answer(pollID, body)` ONCE, from the answer's own asking page (Odustani · Pošalji odgovor), Zatvorite anketu asking, THE NOTICE on the page and on each of its four pages (and the form's first step and summary), the blocks only, the testIDs `e2eTask24ui` drives and its Rezultati tap |
| `utils/__tests__/pollFormSteps.test.ts` | `utils/pollFormSteps.ts` (task 57: `AUDIENCES`, `POLL_AUDIENCE_KEY`, `POLL_AUDIENCE_HINT`, `DURATIONS`, `RESULTS_WHEN`, `FORM_STEPS`, `emptyDraft`, `prefillDraft`, `scopesOf`, `shownAudiences`, `toggleID`, `scopeEmpty`, `nobody`, `audienceOf`, `previewWanted`, `filledOptions`, `optionsValid`, `addOption`, `removeOption`, `oneLine`, `stepReason`, `nextStep`, `stackAfter`, `fromSummary`, `openFromSummary`, `draftDirty`, `stackBack`, `pollCreateInput`, `optionsLine`, `audienceLine`, `howLine`, `previewLines`; screens/KlubPollFormScreen) | **the first state and the prefill = the old form's**; **WHAT IS SENT = the old `create` body and audience** (500 random drafts, the closing time at the full hour); **why it cannot be sent = the old chain** (600 random drafts and previews) but "Odaberite sekcije." for Sekcije; each step asks only what it holds; the walk Pitanje → Odgovori → Kome? → Kako? → the summary, a summary row's step and its Gotovo, Natrag a step at a time, leaving with a draft asks; the summary's and the preview's lines; "Roditelji i skrbnici" on the poll form, the announcements' "Roditelji i pratnja" kept; THE SOURCE: `svc.create` once, a page per step, the testIDs the old form had |
| `utils/__tests__/decisionView.test.ts` | `utils/decisionView.ts` (task 57: `shownClub`, `decisionsShown`, `clubRowShown`, `clubRowTitle`, `clubChoices`, `decisionRow`, `decisionsEmpty`, `DECISIONS_WHAT_IS`, `decisionHeadline`, `replacedByLink`, `replacesLink`, `enteredLine`, `pollLink`, `DECISION_WHAT_IS`; screens/DecisionsScreen, screens/DecisionScreen) | **"Klub" ☰ › Odluke the ACTIVE club's** (KLUB_MENU's `activeClub`, App.tsx hands the id) and "Moje" every club's or the one picked on Koji klub?; the rows' words (the club only when every club shows, a replaced one not dimmed); the links both ways (a row, or the words and WHY it does not open: no grey); the advising poll with the notice (a row only with `CanOpen`); READ ONLY: no edit and no write anywhere in the two screens; the testIDs `e2eTask24ui` drives |
| `utils/__tests__/feesView.test.ts` | `utils/feesView.ts` (task 58: `FEE_TONE`, `FEE_STATE_WORD`, `memberLine`, `memberRowView`, `memberAnswer`, `openCharges`, `otherCharges`, `leftCents`, `chargeOpens`, `chargeRow`, `feesMore`, `payDataRows`, `otherChargeLine`, `paymentView`, `ledgerLineView`, `FEES_WHAT_IS`, `FEES_MEMBER_WHAT_IS`, `SLIP_STATE_KEY`, `slipShownState`, `slipDeadAnswer`, `slipAnswer`, `slipCopyRows`, `COPIED_MS`, `slipFileName`, `SLIP_WHAT_IS`; screens/FeesScreen, screens/SlipScreen, components/CopyRow) | **held against the old screens' code (copied into the test)**: the list's words per member (open and overdue in its tone, on time, settled, in credit, "ja" / "vi ste platitelj"); the member's answer and the state's word; what is open and what is not; **a charge with a reference opens its Uplatnica (it was Plati), one without its Podaci za uplatu**; Više where the old sections showed (Kartica always); the pay box's values as copy rows with its testIDs (the IBAN shown in groups, copied raw); the payments' and the card's lines in words; **THE SLIP'S FIVE VALUES EXACTLY AS THE OLD COPY BUTTONS HAD THEM**, a dead slip's words, the answer, the file's name; the hints in Što je ovo? (the card's stale one corrected, "Plati" no longer named) and the footnote "Novac ide izravno na račun kluba" ON the page (§4); THE SOURCES: the same reads (opening, a pull, `club:changed` fees, `fees:changed`), the barcode by SlipBarcode as wide as the app, the clipboard, both files, the blocks only, Podijeli PDF the bottom button and Podijeli sliku barkoda a row under Više, the levels' nesting, App's Što je ovo?, the testIDs `e2eTask12ui` / `13ui` / `14ui` drive and their new steps |
| `utils/__tests__/consentsView.test.ts` | `utils/consentsView.ts` (task 58: `isRequired`, `purposeTitle`, `consentMemberRow`, `listWhatIs`, `readOnlyNote`, `readOnlyKey`, `stateLine`, `stateTone`, `purposeRowKind`, `asksShown`, `answerChoices`, `askStepLine`, `afterAnswer`, `answerWord`, `saveReason`, `missingItems`, `askText`, `readText`, `versionLine`, `textsList`, `historyLine`, `memberWhatIs`; screens/ConsentsScreen) | the list's words; **who may sign is the API's `CanSign`**, a reader's reason in the old words; Čeka vaš odgovor only with `CanSign` and something missing; **one purpose per screen** (Potvrđujem for the notice and the rules, Pristajem · Ne pristajem else; the next, then Spremite odgovore: two missing = 3 taps); **WHAT SPREMITE ODGOVORE SENDS = THE OLD CALL item for item** (3 000 random cases; an optional "ne" is chosen: Spremite waits while one is unanswered, where the old card saved it as "ne"); a switch row exactly where the old switch could be used (optional and `CanSign`); the states and texts with their versions as before; Povijest; Što je ovo?; THE SOURCES: the same two writes (`svc.set` a switch's one item, Spremite's `missingItems`), the same reads (`useOnTopAgain` on the list), no system Switch / TouchableOpacity, the levels' nesting, the testIDs `e2eTask11ui` drives and its per-purpose steps |
| `utils/__tests__/childrenView.test.ts` | `utils/childrenView.ts` (task 59: `childRow`, `receivedTile`, `receivedPage`, `childParts`, `childAnswer`, `myLinkLine`, `adultName`, `adultLine`, `adultsRow`, `adultActions`, `adultAsk`, `pendingRow`, `ownState`, `ownLine`, `cameOf`, `clubTotals`, `guardianRowsShown`, `feesValue`, `consentsValue`, `clubTile`, `personOrderOf`, the two forms' steps, reasons and bodies; screens/ChildrenScreen, components/ChildOverview) | **against the old screen's rules, copied in**: each part of the child's page for a guardian and a helper at every number of adults, each adult's actions and the old alerts' words, the own account's state; **Dodaj dijete and Dodaj odraslu osobu send the old bodies** (2 000 random drafts each) with nothing preselected; the club's values; the sources: the asking pages, the overview read as before, the child's colour, the testIDs e2eTask05 / 25ui drive |
| `utils/__tests__/membershipView.test.ts` | `utils/membershipView.ts` (task 59: `membershipRows`, `answerLine`, `recordFacts`, `payableAdults`, `namedPayer`, `payerValue`, `contactDraftOf`, `contactPatch`, `typedDay`, `correctionDraftOf`, `toggleField`, `correctionSteps`, `correctionReason`, `correctionsOf`, `requestTone`, `leaveWaiting`, `keepOffAsks`, `canSeeList`, `membershipWhatIs`, `membersListAnswer`; screens/MembershipScreen, screens/MembersListScreen) | **every row for exactly whom its section showed** (3 000 random members against the old conditions), the facts (never an OIB), **Moji kontakt podaci and the correction send the old calls** (2 000 / 3 000 random drafts), the correction one question per screen, the keep switch asking where the alert asked; the sources: the certificate read at once for own / full only |
| `utils/__tests__/medicalView.test.ts` | `utils/medicalView.ts` (task 59: `statusTone`, `examActions`, `mayWrite`, `isMinor`, `examSteps`, `examBounds`, `fitBounds`, `emptyExam`, `withExam`, `typedExam`, `fitShown`, `examInput`, `examRow`, `medicalWhatIs`; components/MedicalBlock) | the exams' two actions for exactly whom they showed (every view, right and entry), the bounds = **the API's own range** (read from `medicalRules.ts`), **Spremi sends the old body** (3 000 random exams); the sources: **ONE read (`svc.member(`) once per opening, kept, never on a socket event, a timer or a focus refresh**, Potvrdi s papira and Obriši asking, the testIDs e2eTask20ui drives |
| `utils/__tests__/clubsView.test.ts` | `utils/clubsView.ts` (task 60: `clubTile`, `clubsOffReasons`, `membershipsByClub`, `membershipRow`, `clubInviteTile`, `inviteRelation`, `inviteAcceptReason`, `inviteDecision`, `inviteOutcome`, `signupAsked`, `signupAnswered`, `signupNeedsAnswer`, `signupTone`, `signupDay`, `signupRequestRow`, `signupActions`, `joinSlug`, `clubsWhatIs`; screens/ClubsScreen, components/ClubInvites, components/MySignupRequests, Početna's Poziv kluba tile) | **against the old code, copied in**: a club tile off exactly when the card was (3 000 random clubs), "✓ Odabran" and the status in words, the memberships' grouping and words, **the invitation sends the old call** with the old preselection and refusals (4 000 random answers), the requests' answer / open / withdraw for exactly the requests the card offered them on (3 000), the join rule word for word; the sources: tiles and rows, one page per invitation with its own testIDs, Odbijte and Povucite zahtjev asking, the testIDs e2eTask05 and 11ui drive |
| `utils/__tests__/claimView.test.ts` | `utils/claimView.ts` (task 60: `presetAs`, `mayGoOn`, `claimSteps`, `nextClaimStep`, `claimReason`, `claimCall`, `memberNoteKey`, `showClaimed`, `claimAsk`, `CLAIM_WHAT_IS`; screens/ClaimScreen, components/CodeScanner) | the ways the API allows and what was preselected (now: "Tko ste?" skipped), the notes, against the old screen (3 000 random checks); **every walk ends in the question and sends the old call** (3 000 walks, 5 000 random answers); the sources: `api.claim(` once, only from Poveži se (`claim-confirm`), the claim-* testIDs, the scanner's sheet and heights from the blocks |
| `utils/__tests__/clubRequestView.test.ts` | `utils/clubRequestView.ts` (task 60: `emptyCrForm`, `crSteps`, `nextCrStep`, `crStepReason`, `crBlocked`, `createBody`, `switchNote`, `crTone`, `crStatusHint`, `crWaiting`, `crWhatIs`; screens/ClubRequestScreen) | **Pošalji zahtjev sends the old body**, refused where the old send refused and on the step that says it (5 000 random forms), no role preselected, the live note = `taxSwitches`; the sources: one `svc.create(`, the cr-* testIDs e2eTask07ui drives (the script's steps too); **task 69**: Koji sport? after Godina osnivanja (one or more, Ostalo's typed name), its live line (`sportsLines`), the body's `Sports`, and **the library's `CLUB_FEATURES` = the API's `clubRules.ts`** |
| `utils/__tests__/featureGate.test.ts` | `utils/featureGate.ts` (task 69: `featureOnIn`, `menuItemShown`, `noFeatureRows`, `featureOfScreen`, `screenBlocked`; utils/menuView.ts, App.tsx's screen guard) | a ☰ row with a `feature` shows, and its screen opens, only while that feature is ON -- in "Klub" for the active club, in "Moje" for a club of the person; a row without one as before; **task 70's two rows name `booking`** (Rezerviraj teren, Klub › Tereni: `featureOfScreen` by the row's exact screen, the booking's own page none), NK Primjer's blocked; **task 72's two** name `lessons` (Privatni sati in "Moje", Klub › Privatni sati for coaches); **task 73's two** name `ladder` (Rang-lista in "Moje", Klub › Rang-liste for the president, the secretary and the coach); **task 74's two** name `tournaments` (Turniri in "Moje", Klub › Turniri for the president, the secretary and the coach); **task 79's one** names `matches` (Klub › Utakmice; a match's own page none) |
| `utils/__tests__/bookingView.test.ts` | `utils/bookingView.ts` (task 70: the free times, the lengths, the walk of Rezerviraj teren, whom and the players, the body, the summary; the booking's page, its facts and the club's contact; the staff's day sheet, a block's body and reason, the clash card's lines; screens/BookCourtScreen, BookingScreen, KlubCourtsScreen, components/BookingClashes) | **THE TWIN against the API's own `courts/bookingRules.ts`** (imported): `bookingRefusal`, `freeStarts`, `lengthChoices`, `cancelOpen` agree on 3 000 random asks; the error codes in HR and EN; TK Primjer's day (Teren 1's and 2's free starts, the lengths a member and staff may pick, 23:00–24:00); who may be booked for (never a helper) and the players by `MembersSeeList`; the body sent and why Rezerviraj is off; "zauzeto" for a member, names for staff; Otkaži rezervaciju until the window, the contact after; the block's and the clash's reasons; THE SOURCES: no appAlert / Alert.alert / TouchableOpacity / `<Switch`, each write once, the testIDs, Raspored's, Početna's and the event form's parts, App.tsx's cases; **no type of `bookingsService` carries a phone, an e-mail or an OIB** and the players' search answers names only; **task 71: THE PRICE THE SUMMARY SHOWS IS THE API'S** -- the library's `courtPrice` against the API's own `courtPriceRules.ts` on 3 000 random asks (`draftPrice`, the defaults equal), the task's prices (12 € with a guest, 8 € alone after 18:00), the summary's words in HR / EN (`priceRow`: per booking / monthly / at the club), the overdue stop's sentence (`stopOf`), the money facts and charge lines, Nije došao (`noShowAction`) and the late cancel's three answers (`lateCancelAsk`), `chargeName` |
| `utils/__tests__/lessonView.test.ts` | `utils/lessonView.ts` (task 72: the wall clock, the API's four rules copied -- `slotPieces`, `typeRefusal`, `packUsable`, `cancelOwes` --, the walk of Rezerviraj sat (`lessonClubs`, `lessonCoaches`, `lessonTypes`, `lessonWhom`, `payChoices`, `lessonSteps`, `lessonBookBody`, `lessonBookReason`, `payWords`, `priceLine`, `freeSlotRow`), my lessons (`lessonRow`, `lessonPicked`, `packRow`), a lesson's page (`lessonPage`, `lessonFacts`, `playerLine`, `markShown`, `markNext`, `cancelReasonOk`, `messageShown`), the coach's side (`minorsLine`, `monthLine`, `coachSlotRow`, the slot form `slotNext` / `slotBody` / `slotCount` / `slotLengths`, the type form `typeNext` / `typeBody` / `typeReason` / `eurCents`); screens/LessonsScreen, LessonScreen, KlubLessonsScreen, ScheduleScreen) | **THE TWIN against the API's own `lessons/lessonRules.ts`** (imported): `slotPieces`, `typeRefusal`, `packUsable` and `cancelOwes` agree on 3 000 random asks each, the ranges are the API's; a lesson's court refused to a booking as `bookingRules.ts` refuses it (118083 after the event); every lesson code in HR and EN; who may be booked for (never a helper) and the coach's and the club's types; Kako plaćate? (a usable pack first, then a single lesson, then the pack to buy) and **"Iz paketa, ostalo 4"** on the summary; the walk skips a question with one answer; the body sent and why Rezerviraj sat is off; Raspored's Za koga; the page: the member cancels until the window, the coach and the board any time with a reason, Održan / Nije došao once it started (the same tap takes it back), **the message the coach's and the board's only**; the coach's minors line per reason; Otvori termine (Tuesdays 17–18 weekly for four weeks = 5), the type form and its reasons; the charges named as the API names them; THE SOURCES: no appAlert / Alert.alert / TouchableOpacity / `<Switch`, each write once (`svc.book(lessonBookBody(`, `svc.cancel(`, `svc.mark(`, `svc.slotsOpen(clubID, slotBody(`, `svc.typeSave(…typeBody(`), the asks on the page, ONE `useMedicalIcons({ lessonID })`, the message through `ChatMemberButton` (no direct chat), the testIDs, Raspored's and App.tsx's cases, **no type of `lessonsService` carries a phone, an e-mail or an OIB**, the menu rows' `feature: 'lessons'` |
| `utils/__tests__/ladderView.test.ts` | `utils/ladderView.ts` (task 73: the API's ladder and score rules copied -- `DEFAULT_LADDER_RULES`, `LADDER_RANGES`, `ladderRefusal`, `inRange`, `challengeRefusal`, `timesRefusal`, `waitsFor`, `scoreCheck` and its helpers, `parseSets` --, the ladder's page (`ladderAnswer`, `playerRow`, `challengeTargets` / `targetLine`, `challengeRow`, `activeMine`, `waitsWords`, `resultRow`, `moveRow`, `rulesFacts`, `joinChoices`), a challenge's page (`challengeAnswer`, `challengeFacts`, `challengeActions`, `proposedTimes`, `agreedTime`, `challengeBookingPreset`, the times' `nextTime` / `timesReason`), the result's walk (`resultSteps`, `resultCheck`, `resultBody`, `resultSummary`, `disputeReasonOk`), "Klub"'s list and form (`clubLaddersAnswer`, `ladderFormSteps`, `ladderBody`, `ladderStepReason`, `RULE_STEPPERS`, `movePlaces`, `moveReasonOk`); screens/LadderScreen, ChallengeScreen, KlubLadderScreen, BookCourtScreen) | **THE TWINS against the API's own `ladder/ladderRules.ts` and `matchResults/matchResultRules.ts`** (imported) on random ladders, challenges, times and scores (the score's OK floor > 250 of 3 000); whom I may challenge and why not (in a challenge, safe until, out of range) in words; what each challenge waits for, per side; the page's actions for exactly the API's `my.Can*`, in their order (answer, confirm, decide, pick, book, enter, withdraw); **Rezerviraj teren's preset from an accepted challenge** (the club, for whom, the opponent as the player, the picked day); the times (1–3, later than now, by the last day to play); the result body (sets from the challenger's side, w.o., retired) and the form's body; every ladder code and key in HR and EN with the same variables; the seven alerts' targets and words; THE SOURCES: no appAlert / Alert.alert / TouchableOpacity / `<Switch`, **no chat import in the three screens**, each write once, App.tsx's cases, the ☰ rows' `feature: 'ladder'`, **no type of `ladderService` carries an e-mail, a phone, an OIB or an address** |
| `utils/__tests__/tournamentView.test.ts` | `utils/tournamentView.ts` (task 74: the API's names copied -- `roundsOf`, `roundKey`, `groupLetter`, `entryLabel` --, the sides (`sideText`, `sidesLine`: the seed, "slobodan prolaz", "A1 (čeka)"), the draw as sections round by round and the groups' tables, a match's row and words, the event's answer and facts, Za koga? and the partner, Povuci prijavu, who enters, confirms and referees a result, the day's order of play per court and its days, Početna's Meč danas tile, the alerts; screens/TournamentsScreen, TournamentMatchScreen, KlubTournamentsScreen, HomeScreen) | **the names against the API's own `tournaments/tournamentRules.ts`** (imported) on every size and round, the Croatian round names = the PDF's; **THE TASK'S DRAW** (six entries, two seeds: 8 lines, the seeds' byes, Četvrtfinale · Polufinale · Finale) and every knockout 2–64 (one section a round, size − 1 matches), the round robin and groups then knockout; a match's state in words; a group's row (the API works the table out); the event's answer (open with the count, closed, drawn, the winner, cancelled); Za koga? only my people the event takes and only with `CanEnter`; Povuci prijavu only mine while open; **a side enters, the OTHER side confirms or disputes, the referee (the board, a coach) enters from the court side**; the order of play per court by name, each by its time; the days and the first shown; the one tile; the six alerts' targets; every key in HR and EN with the same variables; THE SOURCES: the blocks only, every question on the page, each write once, no chat, the ☰ rows' `feature: 'tournaments'`, App.tsx's cases; **no type of `tournamentsService` carries an e-mail, a phone, an OIB or an address** |
| `utils/__tests__/familySlipView.test.ts` | `utils/familySlipView.ts` (task 77: `familyClubs`, `familyRowShown`, `pickStart`, `pickedOf`, `makeReason`, `makeLabel`, `pickRow`, `slipRowView`, `FAMILY_STATE_KEY`, `familyShownState`, `familyAnswer`, `familyChargeLines`, `remakeShown`, `familyFileName`, `FAMILY_SLIP_WHAT_IS`; screens/FamilySlipScreen, FeesScreen's row) | Zajednička uplatnica: only clubs with two or more open charges with a reference, Članarine's row by the same rule; the picked sum, **Napravi uplatnicu off with its reason under two and over thirty**; a charge's row; the API's five states with their words and tones, an open slip without its data shown as unavailable; **a charge paid separately said on its line**, Napravi novu uplatnicu only with two still open; the file's name; THE SOURCES: one make and one remake call, no appAlert asks, the blocks, the testIDs |
| `utils/__tests__/instalmentRequestView.test.ts` | `utils/instalmentRequestView.ts` (task 77: `askableCharges`, `instalmentsShown`, `REQUEST_STATE_KEY`, `partsWord`, `requestRow`, `requestAnswer`, `askBody`, `partHint`, `INSTALMENTS_WHAT_IS`; screens/FeesScreen's Plaćanje na rate) | the charges a payer may ask for = **the API's `mayAskInstalments`** on the card; the Stepper 2–12; the body (the parts kept in range, the note trimmed at 300); the per-part hint; **the library's `evenParts` / `addMonths` / `partsProblem` against the API's own `familyFeesRules.ts`** (imported; 3 000 random splits); the request's row and page in words; THE SOURCES: Više › Plaćanje na rate, one question a page, ONE ask and ONE withdraw call from its asking page |
| `utils/__tests__/familyCashView.test.ts` | `utils/familyCashView.ts` (task 77: `familyGroups`, `hasSiblings`, `familyPickedSum`, `familyCashCents`, `familySplit`, `familyCashBody`, `familySendReason`, `familyMemberLine`, `creditMemberName`, `familyDoneAnswer`, `familyCashFileName`, `FAMILY_CASH_WHAT_IS`; screens/KlubCashFamilyScreen, KlubCashScreen's row) | Naplata za cijelu obitelj: this member first, a sibling only with something open; the body (the rest a credit of the member picked, sent only when there is one); the refusals and Upiši uplatu off with the same sentence; **THE SPLIT = the API's `splitFamily`** (imported); ONE confirmation's words; THE SOURCES: one `svc.cashFamily` call from the bottom button, no appAlert but the share's, the testIDs |
| `utils/__tests__/cardView.test.ts` + `cardCode.test.ts` | `utils/cardView.ts`, `utils/cardCode.ts` (task 78: `cardState`, `cardRow`, `cardsAnswer`, `cardFacts`, `cardCodeAt`, `refreshedLine`, `cardMore`, `cardDay`, `cardPdfName`; the code made and drawn on the phone: `appCode`, `printCode`, `verifyCode`, `qrPath`; screens/CardsScreen) | **the app's code = the API's own `cardRules.ts`** (imported: the same code for the same ref, key and instant, verified both ways); a helper's card without the number and the category, Ispiši iskaznicu only for own / full; Osvježeno … in words; the photo on the phone only; THE SOURCES: the blocks, every question on the page, App.tsx's case and `/iskaznica`, the ☰ row |
| `utils/__tests__/checkinView.test.ts` | `utils/checkinView.ts` (task 78: `rememberList`, `scanStep`, `scanWords`, `feedbackOf`, `FEEDBACK`, `scanMark`, `feeWord`, `viaWordKey`, `changeLine`, `listLine`; screens/AttendanceSheetScreen's scan page, components/CardScanner) | **each verdict as the API's `verifyCode` gives it** (imported) on the kept list: yes, already (the same card again within `DEBOUNCE_MS` reads nothing), no with its words; a yes is ONE mark into the outbox (`add` + `flush`, Via scan, offline marked); the fee a small word only where the role sees it, never in the answer; a lost mark's line with both names; the list's age; THE SOURCES: the camera `active` only on the scan page while `live` |
| `utils/__tests__/teamMatchView.test.ts` | `utils/teamMatchView.ts` (task 79: the API's rules copied -- `TEAM_MATCH_SPORTS`, `sportRulesOf`, the periods and `minuteAt`, `medicalBlocks`, `squadRefusal`, `lineupRefusal`, `lineupComplete`, `liveTaps`, `scoreOf`, `publicName` --, the match's page (`matchAnswer`, `matchFacts`, `matchActions`, `scorerState`), Sastav and Postava (`candidateRow`, `squadReason`, the lineup's lines), Zapisnik uživo (`periodNow`, `nextPeriod`, `makeTap`, `mergedTaps`, `tapWords`), `resultBody`, Klub › Utakmice and the season (`clubMatchesSplit`, `clubMatchRow`, `statRow`), `matchRowShown`; screens/TeamMatchScreen, KlubMatchesScreen, EventScreen's tile) | **THE TWINS against the API's own `teamMatches/teamMatchRules.ts`** (imported) on 3 000 random squads, lineups, taps and periods each; one case per sport (positions, the squad's size, the medical block, a whole lineup, the tap buttons); a hidden scorer's words; **`ScoreSource` = the table's enum** and every page compares to its values; every code in HR and EN; THE SOURCES: no Alert.alert / appAlert / TouchableOpacity / `<Switch`, the four Asks, each write once (`svc.result` twice: set and clear), the taps only through the outbox, `useHoldRestart(inLive)`, ONE `useMedicalIcons` gated on the squad's page, the ☰ row, App.tsx's cases, `/utakmica/:id/:date`, **no type of `teamMatchesService` carries an e-mail, a phone, an OIB, an address or a birth date** |
| `utils/__tests__/teamMatchOutbox.test.ts` | `utils/teamMatchOutbox.ts` (task 79: the taps' queue reducers, `tapsBody`, `BATCH_MAX`, the flush; stores/useTeamMatchOutboxStore, hooks/useTeamMatchOutbox, AttendanceOutboxRunner) | over a fake API: **A BATCH SENT TWICE CHANGES NOTHING**, no answer keeps the taps, a refusal kept until Odbaci, an undo in the same batch, Preuzmi zapisnik, a late tap and BATCH_MAX + 3 in two requests; the restart waits while taps wait; the cache's size; THE SOURCES: the store's name, cleared with the app's data, the runner `flushSheets` then `flushTaps`, the sign-out count |
| `utils/__tests__/voteView.test.ts` | `utils/voteView.ts` (task 80: `reasonKey`, `voteDay`, `voteWhen`, `voteLabel`, `voteTitle`, `articleText`, `rightWords`, `rightLine`, `voteGroups`, `voteState`, `voteRow`, `votesEmpty`, `consentRow`, `consentFacts`, `voteAnswer`, `myRollFacts`, `ruleFacts`, `changeLine`, `objectionRow`, `withdrawShown`, `objectionMembers`, `objectionReason`, `namesOf`, `VOTES_WHAT_IS`, `VOTE_WHAT_IS`; screens/VotesScreen, screens/VoteScreen) | **the words are the API's own `votes/voteRules.ts`** (imported: every roll reason, body, kind, majority and quorum in HR and EN, the label, the article, the objection's limits); Glasanja's rows (one per vote, the right in words for me and a child, binding or a consultation, the state, Zagreb's day and clock); a minor's consent row and facts; one vote: the answer, my frozen rows, the rules with their articles (a kind with none the app's proposal), objections offered only while the vote has not opened; the texts and wiring (the ☰ row under Više beside Odluke, `/glasanja`, `/glasanje/:id`, App.tsx's cases, where the alerts open); THE SOURCES: THE NOTICE FIRST on the vote's page, the blocks only, each write once from its own button, the questions on the page; **no type of `votesService` carries an e-mail, a phone, an OIB, an address or a birth date** |
| `utils/__tests__/sessionView.test.ts` | `utils/sessionView.ts` (task 82: `isSession`, `isRound`, `sessionLive`, `sessionAnswer`, `sessionFacts`, `agendaLines`, `presenceWord`, `presenceFacts`, `joinActions`, `sessionNames`, `roundRows`, `roundWaiting`, `givenRow`, `heldLine`; screens/VoteScreen's session part) | a session's and a round's words (HR, EN), the phase and the answer, the facts in order, the agenda, my presence; **Pridruži se na daljinu only where the session is online and open**, Napusti once in; the rounds in order with what waits for me ("Glasajte: 2"), the open one the bottom Glasaj; a proxy withdrawn only while active and mine; THE SOURCES: one `svc.sessionMine(`, one `svc.sessionJoin(`, one `svc.proxyWithdraw(` from its `Ask`, no appAlert, the round opened through `onOpenVote`, the meeting's link https only, the testIDs |
| `utils/__tests__/volunteerView.test.ts` | `utils/volunteerView.ts` (task 83: `ageRule`, `hoursProblem`, `contractReasons` and the codes copied, `ageCodeOn`, `consentMissing`, the words of a sign-up, an hours entry and the free places, the list's rows, `actionFacts`, `personView`, `signSteps`, `signUpBody`, the leader's rows, the hours' span; screens/VolunteeringScreen, screens/VolunteerActionScreen, components/VolunteerConsent) | **the age rule, the hours' check and the contract's reasons = the API's own `volunteers/volunteerRules.ts`** (imported) on 400 random cases each, every code in HR and EN; a person's row and action for each state (sign up, withdraw, the consent first); the sign-up asks only what the club does not know and sends the API's body; the leader's rows; the ☰ row under Više after Glasanja, `/volontiranje`, `/volontiranje/:id`, App.tsx's cases, where the six alerts open; THE SOURCES: the blocks only, every question on the page, each write once; **no type of `volunteersService` a member reads carries an e-mail, a phone, an OIB or an address** |
| `utils/__tests__/ballotView.test.ts` | `utils/ballotView.ts` (task 81: `castable`, `answerChoices`, `tapChoice`, `choiceDone`, `stepReason`, `summaryLines`, `castAskBody`, `ballotLine`, `smallGroupLine`, `receiptLine`, `castFacts`, `myBallotLines`, `fileRow`, `resultLines`, `ballotParts`, `BALLOT_WHAT_IS`; screens/VoteScreen's Glasaj) | **who may cast = `VoteCast`'s rule and a done ballot = its WHERE**, both read from the SQL (> 2 000 combinations); the seat cap; the pages' words, the receipt and the small group (`MIN_SECRET` = the API's); the result only after the end; THE SOURCES: `svc.cast(` ONCE from Pošalji glas, no appAlert, the files through the API with the headers, the testIDs |
| `library/utils/__tests__/voteCall.test.ts` | `library/utils/voteCall.ts` (task 81: `proposalsBody`, `proposalsProblem`, `callTimesProblem`, `CALL_LIMITS`; the console's Raspiši) | **the console's refusals = the API's** `proposalsRefusal` and `callTimesRefusal` (imported) on 3 000 random forms and 5 000 random times; the body's shapes; the console's sources call them, and `svc.remind(`, `svc.decision(`, `svc.chain(`, `files.addFiles(` |
| `utils/__tests__/signupSteps.test.ts` | `utils/signupSteps.ts` (task 61: the draft's shape `SignupDraft`, `EMPTY_SIGNUP_DRAFT`, `SIGNUP_DRAFT_VERSION`, `migrateSignupDrafts`, `childrenToPick`, `pickedChild`, `birthOf`, `groupChoices`, `groupLabel`, `groupsHintKey`, `signupSteps`, `liveStack`, `stackAfter`, `stackBack`, `fromSummary`, `stepNumber`, `stepProblem`, `contactProblem`, `contactBlank`, `firstProblem`, `signupBody`, `summaryRows`, `answerText`, `stepTitle`, the contacts' and the answers' changes; screens/SignupScreen, stores/useSignupDraftStore) | **THE BODY SENT = the old screen's `send()` (copied into the test) for the same answers, on 3 000 random forms**, sendable exactly when the old form was (but "Ja" with contacts left from "Moje dijete": the old one refused on fields it did not show, Fixed), **the old first problem said, word for word, on one of the steps walked**, and one problem alone on the step it belongs to; who first (nothing preselected), a new contact's relation chosen, each optional purpose answered; **which steps show** for "Moje dijete" / "Ja", a picked (my FULL-LEVEL children only, signed in) or a typed child, the club's questions one per step, the consents; the groups by the birth year (the API's own filter); the walk, a step opened from the summary going back there, Natrag one step at a time, the stored path shown only as far as the answers have it; at most three contacts, a blank one leaving with its page; **version 3 keeps a version-2 draft's answers**; the summary's rows in the walk's order with their words or problems; THE SOURCES: the blocks only (no TouchableOpacity, Switch, tick, appAlert, literal size or colour), `svc.send(` once with `signupBody`, the sign-in only through `onNeedAccount`, the step path in the store, my requests read only signed in, the testIDs and the two UI scripts' steps, the new words in HR and EN |
| `utils/__tests__/cashView.test.ts` | `utils/cashView.ts` (task 62: `cashOpenCharges`, `cashLeft`, `cashPickedSum`, `cashCents`, `cashValid`, `cashBody`, `cashAnswer`, `cashMemberLine`, `cashChargeLine`, `cashAmountRow`, `cashPayerValue`, `cashSendLabel`, `cashSendReason`, `cashConfirmationNo`, `cashDoneAnswer`, `cashFileName`, `CASH_WHAT_IS`; screens/KlubCashScreen) | **THE BODY SENT = the old screen's `record()` (copied into the test) on 3 000 random forms**, refused exactly where it refused and with its sentence, and Upiši uplatu off exactly then; the charges offered (open or partly paid, never the opening credit); a blank amount = the picked sum, a typed one wins; the answer, the member's line, a charge's line, the Iznos and Tko je uplatio rows, "Upiši uplatu · 45,00 €", the done state's words and the file's name as before; THE SOURCES: one page with the club bar, switch rows, the typed pages as levels, ONE `svc.cash(memberID, b.body)` unasked, the done state as the answer with Gotovo · Podijeli potvrdu (PDF) busy while it shares, no TouchableOpacity / Switch / literal size, the testIDs `e2eTask14ui` drives and its new steps |
| `utils/__tests__/debtorsView.test.ts` | `utils/debtorsView.ts` (task 62: `DEBTOR_STEP_KEY`, `debtorsAnswer`, `STOP_WORD`, `stopShown`, `stopSentence`, `debtorsGroupRowShown`, `debtorsGroupName`, `debtorRow`, `debtorsWhatIs`; screens/KlubDebtorsScreen) | **EVERY WORD OF A ROW IN EACH OF THE API'S VIEWS as the old screen drew it** (2 000 random rows per view: `full` the amount, since when, the last reminder, the pause; `owes` names only; `icon` the word), "dugo duguje" now the amount's word "duguje dugo" in its tone; the totals' old words; **the stop only for `full`**, its sentence word for word; Grupa: where the chips showed; the footnote for `full` only; THE SOURCES: the same reads (the stop's `svc.get` only for `full`, the bump), the blocks, the testIDs `e2eTask15ui` and `e2eTask05` read ("nije aktivan" on the stop's tile) |
| `utils/__tests__/treasuryView.test.ts` | `utils/treasuryView.ts` (task 62: `cashBoxOf`, `quickEntryShown`, `fiscalNoticeShown`, `quickTypes`, `inPairs`, `treasuryTypeName`, `zagrebDay`, `treasuryReason`, `treasuryBody`, `partnerKey`, `typedValue`, `treasuryAnswer`, `negativeLine`, `suggestedLine`, `photoLine`, `treasuryDone`, `treasuryFileName`, `lastEntries`, `entryRow`, `TREASURY_WHAT_IS`; screens/KlubTreasuryScreen) | **THE ENTRY SENT = the old screen's `save()` (copied in) on 3 000 random forms**, refused with its two sentences in their order and Spremite unos off exactly then; the day in Zagreb (midnight there); the codebook's active kinds two to a line; **the fiscal notice word for word where `club.FiscalNotice`**, the form only with `CanWrite`; the warnings', the done notice's and the last entries' words as before, the movement's word following its colour ("u blagajnu" / "iz blagajne"); THE SOURCES: ONE `svc.add` with `treasuryBody` then the photo to that entry, the reads on opening and the bump, Segment, the 50 pt field, half Choices, the photo's page with Ukloni, the share busy, Više, the testIDs `e2eTask22ui` drives and its Opis step |
| `utils/__tests__/medicalListView.test.ts` | `utils/medicalListView.ts` (task 63: `MEDICAL_FILTERS`, `MEDICAL_FILTER_KEY`, `medicalStatusTestID`, `MEDICAL_ICON_TONE`, `medicalListAnswer`, `medicalStatusRowTitle`, `medicalGroupRowShown`, `medicalGroupName`, `medicalChoiceReads`, `medicalMemberRow`, `MEDICAL_LIST_WHAT_IS`; screens/KlubMedicalScreen) | the answer and its line = the old counts' line word for word (HR, EN); the six statuses in the chips' order with their testIDs; **a choice reads only when it changes the filter** (one look per choice, as a chip tap); every word of the old card on 2 000 random rows, the status as the dot's word in its tone; THE SOURCES: **the logged looks as before** -- one read on opening and per filter change, one per pull, one per return and none from Što je ovo? / the help (`quietRef`), no socket / timer / focus --, the blocks only, the testIDs, AppContent's props |
| `utils/__tests__/obligationsView.test.ts` | `utils/obligationsView.ts` (task 63: `OBLIGATION_FILTERS`, the key maps, `obligationsAnswer`, `obligationsByKind`, `obligationKindHeading`, `obligationRegulation`, `obligationSentence`, `obligationState`, `obligationMeta`, `obligationRow`, `obligationSensitive`, `obligationFix`, `obligationDecide`, `obligationDecideBody`, `obligationReopens`, `OBLIGATIONS_WHAT_IS`; screens/KlubObligationsScreen) | the counts' numbers in the old words; a line's meta = the old line on 3 000 random lines, its state in words and tone; **the buttons off exactly when the old ones were** (every combination) and saying why; **WHAT IS SENT = the old call's**; where a line is put right for every kind as the old panel; THE SOURCES: the reads as before (opening, filter, pull, Osvježite, after a decision; no socket, no return), Segment, Choice reasons, the bottom pair, the testIDs `e2eTask25ui` reads |
| `utils/__tests__/safeguardingView.test.ts` | `utils/safeguardingView.ts` (task 63: `safeguardingState`, `safeguardingAnswer`, `safeguardingLists`, `safeguardingReportRow`, `safeguardingConcernRow`, `safeguardingKeptRow`, `safeguardingOpenRow`, `safeguardingHandleReason`, `safeguardingKeptReason`, `safeguardingStartLevels`; screens/KlubSafeguardingScreen) | **the kept copies' list the contact's only**, the openings' log when it has a row; the info sentence; every word of the old rows with the state in words (🔴 / ✓ stood alone), no text on a kept copy's row; the API's minimums (3, 10); an alert opens the list then the item; THE SOURCES: the reads (opening, bump), the copy opened only by Otvori kopiju with the typed reason, **Označi kao riješeno asking on the page**, no spinner forever, the root testID, the testIDs `e2eTask18ui` drives |
| `utils/__tests__/signupsView.test.ts` | `utils/signupsView.ts` (task 63: `signupsScopeOptions`, `signupStatusWords`, `signupListRow`, `signupsEmpty`, `signupFacts`, `signupContacts`, `signupAnswers`, `signupConsents`, `signupQuestion`, `signupGroupChoice`, `signupGroupValue`, `signupApproveReason`, `signupTextError`, `signupActions`, `SIGNUPS_WHAT_IS`; screens/KlubSignupsScreen) | the scope's words; every word of a request's card; **the page's Facts = the old "X: …" lines word for word** (born, OIB, address, group, message, reason, the parents, the answers, what was signed, the question); a group's chip label with its ⚠ now in words; the old checks before a decision; THE SOURCES: the same reads and **the same `svc.decide` call**, Odobrite upis asking on the page with the old alert's words (no appAlert), Više › Postavite pitanje / Odbijte zahtjev (danger) → Odustani · Odbijte, the testIDs `e2eTask11ui` reads |
| `utils/__tests__/backgroundMineView.test.ts` | `utils/backgroundMineView.ts` (task 63: `bgDay`, `bgAt`, the key maps, `bgNothing`, `bgAnswer`, `bgCheckLines`, `bgBanLines`, `bgLook`, `bgRows`, `BACKGROUND_MINE_WHAT_IS`; screens/BackgroundMineScreen) | the clubs' lists as the answer; a check's, a ban's and a look's lines as the old cards'; **FIXED: a look's day and hour both the phone's** (the old took the day from UTC: a look just after midnight in Zagreb showed yesterday); the rows only when there is something; THE SOURCES: one read (own data, not logged), the blocks, the testIDs `e2eTask21ui` drives |
| `utils/__tests__/concernView.test.ts` | `utils/concernView.ts` (task 63: `concernFirstClub`, `concernLoadState`, `concernPicksClub`, `concernReceiver`, `concernSendReason`, `concernSentLine`, `CONCERN_WHAT_IS`; screens/ConcernScreen) | the active club preselected as before; **a failed load says so** (it said "none"); the receiver's words; **Pošalji prijavu off exactly when it was** and its minimum said; the police's line and the duty word for word; THE SOURCES: the police's row first, dialling 192 on a phone only, the same call unasked, the blocks only, AppContent's props |
| `utils/__tests__/alertTarget.test.ts` | `utils/alertTarget.ts` (task 64: `alertTarget`, `AlertTarget`; App.tsx `onPushOpened` and `openAlertTarget`, screens/AlertsScreen's Otvori) | **WHERE AN ALERT OPENS IS ONE TABLE**: a tapped push opens exactly what App.tsx's old handler opened (every kind with and without an id, a chat message's conversation, Obavijesti for the rest; copied into the test); **the list opens what its old tap opened** and now also club_request_refused, medical_digest and coach_proposal_decided (§7.1 found 9), nothing more; the kinds answered elsewhere open nothing; THE SOURCES: the push through `alertTarget` + `openAlertTarget` with no `type ===` of its own, AlertsScreen with no table and no `onOpenX` per kind |
| `utils/__tests__/alertsView.test.ts` | `utils/alertsView.ts` (task 64: `ALERT_TYPE_KEY`, `alertTypeKey`, `alertAge`, `isUnread`, `alertRow`, `alertsState`, `unreadCountOf`, `readAllReason`, `alertAnswer`, `withRead`, `withAllRead`, `without`, `alertLevelsBack`, `afterDelete`, `swipeButtonWidth`, `swipeRevealWidth`; screens/AlertsScreen) | every kind's words as the old `typeLabel` (the 36 = the service's union; `booking_cancelled` since task 70), the age as the old row for every minute of two days, **"Novo" in words** (a blue dot), the alert's page's answer; **a failed read a retry, never "Još nema obavijesti.", and the badge set only from a read list** (it went to 0); Označi sve pročitanim off with its reason; the list after a read, a read-all, a delete as before; the levels; the swipe's buttons a row high and wider; THE SOURCES: the blocks only (no ListRow, FlatList, appAlert, header words), a row → the page, Otvori, Označi kao pročitano, Više › Obriši asking (ONE `deleteNotification(`, from the question), the swipe's shortcuts, Reduce Motion read, the testIDs |
| `utils/__tests__/profileView.test.ts` | `utils/profileView.ts` (task 64: `profileName`, `profileInitial`, `avatarOf`, `profileAnswer`, `photoValue`, `photoOff`, `photoRows`, `languageWord`, `accountNumber`, `profileFacts`, `clubFacts`, `phoneValue`, `editsOff`, `oldFormBody`, `nameBody`, `phoneBody`, `saveProblem`, `phoneKeptShown`, `passwordProblem`, `goodNotice` / `badNotice`, `deviceName`, `isThisDevice`, `deviceLine`, `devicesSplit`, `signOutOthersShown`, `devicesRow`, `profileBack`, `afterSave`, `afterSignOut`, `PROFILE_WHAT_IS`; screens/ProfileScreen) | **WHAT SPREMI SENDS = THE OLD FORM'S BODY** on each page (3 000 random answers each, the other answer as it was prefilled; the old check first); **the phone still cannot be removed** (the API's `UserUpdateProfile.sql` line read: the day it can, this test fails) and the page says so; the password's checks in their order; the answer, **Jezik in words** (Postavke's `LANG_MAP`), the facts in the old order, my roles per club; who may change what (offline, no profile); the photo's rows (Ukloni only with a photo); the notice's tone; the devices' names, lines, this device a fact, the others rows, Odjavi sve ostale with two or more, the Više row's states (a failed read a retry); the levels; THE SOURCES: the blocks only (no ListRow, appAlert, Uredi pill), every question on the page, each call once, the testIDs, App's Što je ovo? |
| `utils/__tests__/helpView.test.ts` | `utils/helpView.ts` (task 64: `SUPPORT_EMAIL`, `normaliseHelp`, `helpMatches`, `helpSearchLine`, `helpRow`, `stepLines`, `seeAlsoOf`, `feedbackState`, `feedbackMailUrl`, `HELP_WHAT_IS`; screens/HelpScreen) | **the same articles found for the same words as the old search** (every word of every article, HR and EN; "đ" kept, as before), the search's line, **"Pročitano" in words**, where an article starts, the numbered steps, Pogledajte i, Je li ovo pomoglo? once, the mail as before, the lead and the offline note in Što je ovo?, "Pomoć" the title; THE SOURCES: a 50 pt search with a RoundButton ✕, rows, Ne · Da as `Choice half`, the mail an external row, no TouchableOpacity / card / badge / literal size, the read marks as before, the testIDs |
| `__tests__/consoleBuilds.test.ts` | -- (task 75: the console's sources, `naTerenuSrv/src/`, and its text files) | **THE TWO CONSOLE BUILDS**: `VITE_CONSOLE` read only in `environment/console.ts` (and declared in `vite-env.d.ts`); klub's texts (`klubHR` / `klubEN` in `i18n.ts`) parse, are the same sections in HR and EN, and every section of `srv/HR.json` is klub's or on `STAFF_ONLY`, never a reserved word; every section a non-staff file names is klub's; `srv: IS_KLUB ? klubHR : srvHR`; no top-level `new Set(` in I18nScreen and no `lazy` / `import()` in the router (each kept the other build's code); the two route tables (klub: sign-in, forgotten password, `/app-only`, the club; admin: ours and the platform, `/club`, `/club/*`, `/app-only` to `ToKlub`); ToKlub's target (path, query, hash) and its `location.replace`; the menus' audiences; **every path Obveze' `fix.path` opens (`OBLIGATION_FIX`) and `/club/overview` is a klub route**; the gate's and the provider's rules |
| `__tests__/klubRelease.test.ts` | -- (task 76: `naTerenuSrv/bin/checkSrvBundle.sh`, `deploySrvVersion.sh`, `basicSrvExports.sh`, `app/bin/exportSrvToAWSgen.sh`, `api/bin/exportVersionToAWSgen.sh`, the console's `console.ts` / `main.tsx` / `configEnv`, the site's `configEnv`, `links.ts`, header, footer and locales) | **THE CLUBS' CONSOLE'S RELEASE**: the bundle check's APIs and hosts per environment = the console's configEnv = the API's `hosts.ts`, the other environment's four hosts refused, the build's own mark looked for and the other's refused, klub without `/api/v1/admin/`, only `assets/*.js`; `CONSOLE_MARK` one literal per build, put on the page by `main.tsx`, written nowhere else; the export's `--klub` (`build:klub:<target>`, `dist-klub/`, `klub_`), its check after the build and before the packing, `TARGET` + `CONSOLE` + the three scripts; the API export's klub archive between admin's and the site's, `SKIP_KLUB` (and `API_ONLY`), the scripts in the API archive; the deploy's hosts = `hosts.ts`, `klubbackups/`, klub's docroot only, every refusal before the backup; **the site's "Prijava za upravu kluba"** = `https://<hosts.klub>` per profile (the code profile klub's local ports), header and footer through `klubLink()`, HR and EN, and **no admin host or port anywhere in the site** |

A test may import a pure API file (`api/src/configs/hosts.ts`, `common/misc/languages.ts`, `attendanceRules.ts`): one truth, no
copy. The checks of a release (`../ORDERTODO.md` §3, `../PUBLISHNEWcode.md` 4, `../PUBLISHNEWdev.md` B 3) run `npm test`. **A task
that adds a rule to the plumbing adds its test here; a task that changes one changes its test in the same change.** Breaking one
key (HR `logout.title`) or one printed link (`/p/:code` in webRoutes) fails it (task 35 tried both).

## Looking at a screen: `bin/webShot.mjs` (task 35, weAndMe's)

This Mac's Xcode 27 has no Simulator, so a screen is LOOKED AT in the app's web build (react-native-web) at iPhone size (393 ×
852 at 2×) in headless Chrome: `node bin/webShot.mjs <out.png> [theme 0|1|2] [tap …]` drives it with real mouse presses
(react-native-web ignores a scripted `click()`) and writes a PNG. Taps, in order: the exact text of a leaf (`"Prijava"`,
`"Izbornik"`), a field's placeholder (focuses it), `@label` = an `accessibilityLabel`, `+text` types, `~ms` waits, `^px` scrolls,
`=@label:dy` drags, `>dx` swipes back; a tap that finds nothing prints `not on screen: …` and the run goes on. appAlert's questions
are the app's own dialog on the web: tap their buttons by text. **Since task 47 the headers' round buttons are glyphs, so
tap them by their label**: `@Pomoć`, `@Postavke`, `@Nova poruka`, `@Obavijesti` (with unread alerts
`@Obavijesti, nepročitano: 3`; EN `@Help`, `@Alerts, 3 unread`), a pushed screen's `@Natrag` (EN `@Back`); the tab bar by its
words (`"Izbornik"`, `"Raspored"`, `"Danas"`); an exact text that is also a tab root's title ("Izbornik" on Izbornik) takes
the last match. `SHOT_URL` (default `http://localhost:8095/`, Metro; the built
preview is 4975; an address such as `/prijava` or `/klub` opens that screen), `SHOT_LANG` (default `hr`: the app starts in the
browser's language), `SHOT_H`, `SHOT_W` (task 39: default 393; above 600 a desktop window at 1x; above 700 the app is the wide window's centred 600 pt column, task 47), `SHOT_WAIT` (Metro's first bundle: up to 120 s), `CHROME`. Each run is a new Chrome profile (so it
signs in every time) and leaves nothing running; the theme argument loses to an account's own Theme once signed in.

**On a throwaway MySQL, never `naTerenu_code`** (the owner's test accounts live there and the demo passwords are stored nowhere):
`../api/bin/withScratchDb.sh` builds a fresh `naTerenu_code` with the demo seed in ITS OWN mysqld (a free port from 3410, checked to
be that server by its datadir before anything is created), exports `DB_HOST` / `DB_PORT`, `UPLOADS_DIR`, `MAIL_SEND=0 PUSH_SEND=0
JOBS=0` and `SCRATCH_SEED` (this run's demo logins), runs the command, and deletes it all; `withLocalServers.sh --metro` starts the
API from `dist/` (against that database: an exported variable wins over `.env`) and Metro on 8095 (`npm run web` without its
`--web`, which would open a browser), and stops both after. Port 5190 must be free (`npm run build` in `api/` first if `dist/` is
old). About two minutes; task 35's run (the demo mother's Početna) took 118 s:

```bash
cd ~/_mycode/naTerenu/api && bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '
  PW=$(awk "\$1==\"mama.horvat@naterenu.test\" {print \$2}" "$SCRATCH_SEED")
  cd ../app && SHOT_URL=http://localhost:8095/prijava node bin/webShot.mjs /tmp/pocetna.png 2 \
    "Unesite e-mail" "+mama.horvat@naterenu.test" "Unesite lozinku" "+$PW" "Prijava" "~6000"'
```

The sign-in screen alone needs no account (`SHOT_URL=…/prijava`, no taps); against the built preview use `--app` and
`SHOT_URL=http://localhost:4975/…` (after `npm run build:web`). A web shot is not an iOS check: safe areas, fonts, native pickers,
the camera and push differ.

**Next to the `e2eTaskNNui.sh` scripts** (`../api/bin/`): those CHECK a flow -- they drive `bin/webPage.mjs` by CSS selectors and
`testID`s, read texts back as JSON, count PASS / FAIL, make their own accounts and clubs through the API, and run against
`naTerenu_code` (leaving `e2e*` rows there). `webShot.mjs` only TAKES A PICTURE for a person to look at: taps by visible text, no
selectors, no output to check, no data of its own. They share the technique (Chrome's DevTools protocol over Node's own
WebSocket, no packages), not code, and neither should call the other: a script that must check something uses `webPage.mjs`
(whose `shot` step already writes a PNG at phone size), a person who must see a screen uses `webShot.mjs`. Not tried in task 35: a
UI script should run on a throwaway database the same way (`withScratchDb.sh -- withLocalServers.sh --app --srv -- bash
bin/e2eTaskNNui.sh`), since its bin/ helpers honour `DB_HOST` / `DB_PORT`; the release checks do not need that (the rehearsal is
the end to end that counts).

## The login on the phone (task 36, weAndMe's task 36 and eventDrawMe's 18)

**One token store, `library/utils/tokenStore.ts`** (pure: `createTokenStore({ web, secure, storage })`, tested over fakes) with
`library/utils/appTokenStore.ts` passing the real stores: **on iOS and Android the keychain** (`expo-secure-store`,
`keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; loaded only when the binary has `ExpoSecureStore`), **on the web
build AsyncStorage** = the browser's localStorage, under the keys it always had: the login `auth_tokens` (AuthTokens as JSON)
and the device id `naterenu_device_id` (the site's privacy page names both). Nothing else reads or writes them:
- `AuthProvider` keeps the login through `tokenStore.load()` / `save(tokens)` / `save(null)` and exposes **`accessToken`**
  (null signed out) -- the login state; `ApiClientProvider` gets the token from it (a ref) and never reads storage;
- **`RealtimeProvider` takes `token`**, App.tsx passes `isAuthenticated && !isOffline ? accessToken : null`: connected while there
  is one, the handshake reads it from a ref at every (re)connect (a renewed token goes with the next one), Na Terenu's back-off and
  the retry after a server close as before; it never reads storage;
- `utils/deviceInfo.ts` keeps the device id through `tokenStore.deviceId(make)` (the vendor id / Android ID, else a UUIDv4);
- `naTerenuApp/utils/clearAllAppData.ts` takes `TOKEN_KEY` / `DEVICE_ID_KEY` from the store (the sweep never sees the keychain).

**How long it lasts (task 38, eventDrawMe's task 23; the API's `../api/CLAUDE.md` "Sessions": the same values in every app).**
The app -- on a phone AND its web build, both `AppName 'naterenu'` -- gets a **30-day** token, and stays signed in while it is
opened at least once in 30 days; the console keeps its 8 hours and 30 minutes idle (its own AuthProvider, unchanged), the site has
no sign-in. `AuthProvider` renews through **`library/utils/sessionRenewal.ts`** (pure, tested): at a cold start
(`checkAuthStatus`, after the user is restored), on every `AppState` change to `active` (react-native-web: the tab shown again; a
reload is a cold start) and on the 15-minute timer, once the token is an hour old (`renewalDue`), one renewal at a time
(`renewing` ref). **A 4001 / 4002 to ANY call** (task 43, weAndMe's 45; until then only a renewal's: signed out elsewhere, our
admin's "Odjavi sa svih uređaja", the password changed, an erase) and a token found expired by the timer go to the sign-in
(`endSession`: the login and the cached user only -- not `clearAllAppData`, so unsent attendance taps wait for the next sign-in,
as after an expired token); offline, offline mode, a timeout or a 5xx change nothing. The client (`ApiClientProvider`) records the
token each request was SENT with and hands a 401's code and that token to `ApiConfig.onUnauthorized` (optional: the console and
the site pass none); App.tsx passes AuthProvider's exported `reportUnauthorized` (the client sits above AuthProvider in
AllProviders, so a module-level handler the mounted AuthProvider registers), which ends the session only if `endsSession`: that
token is still the stored login (an old call answering after a new sign-in leaves it). **A renewal is saved only if
`keepsRenewal`**: the token it renewed is still the stored one, so a sign-out made while it was on its way (offline: the revoke
never arrived) is not undone at the next cold start. JavaScript only: it can go over the air. A club role the board takes away ends at once whatever the token (no role is in
it: the API's procs). On the web the 30-day token sits in localStorage (`auth_tokens`): signing out clears it and ends the session
on the server; a browser left signed in stays so for up to 30 days unopened.

**Until task 36** a phone kept the login in AsyncStorage as plain text plus a copy in `react-native-keychain` (gone, with
`StorageProvider`'s never-used `encryption` path). The first `load` on a phone moves an AsyncStorage login into the keychain and
deletes it there, so whoever was signed in stays signed in; a keychain that refuses leaves it for the next start and this run
uses it. weAndMe's store also has `peek()` for its background task; Na Terenu has none, so it is left out. The console and the
site have their own AuthProvider / StorageProvider / deviceInfo and never load these.

## Over-the-air updates in the app (task 37, weAndMe's tasks 27 and 28)

**Postavke › O aplikaciji Na Terenu › Verzija** (Postavke › Račun › Verzija until task 39) shows `<version>` (` · 1a2b3c4d` while an update runs) and, under the label, WHICH CODE RUNS:
"Ugrađeni kod · kanal development", "Ugrađeni kod (ažuriranje se nije pokrenulo)" (the emergency fallback), "Ažuriranje
1a2b3c4d · <date> · kanal development", or "Ažuriranja preko zraka isključena su u ovom izdanju" (the coding build, Metro,
every build until its EAS project exists -- today every build). Under it **Provjeri ažuriranja** → **Ponovno pokreni za
ažuriranje** (`screens/AboutScreen/UpdatesRow.tsx`; nothing where updates are off; moved with the Version row to the
About page by task 39, unchanged; **since task 65** Provjeri ažuriranja is a `Row` with its status as the second line, also
while a fix waits, and Ponovno pokreni za ažuriranje the About page's bottom button, `UpdatesRestart`, shown while
`useRestartWaiting()`, greyed with the hold's words above it). **The ready bar** (`components/UpdateReadyBar`, drawn by `AppFooterNav`, so on every tab screen right above the tab
bar, its own row, no modal): "Ispravak je spreman. · Ponovno pokreni · Kasnije"; Kasnije hides it until the next start.
**Nothing of this on the web** (the web app gets a new version with the next deploy).
- **expo-updates is loaded in ONE place**, `hooks/useAppUpdates.ts`, and only when the binary has `ExpoUpdates`
  (`requireOptionalNativeModule`, never on the web: its web stub says "enabled"); `updatesOn` = `utils/otaCheck.ts`
  `autoChecksRun`. Settings and useOtaUpdateCheck no longer import it.
- **One check → download** (`utils/updateRun.ts` `createUpdateRunner`, pure): the automatic check (useOtaUpdateCheck, its
  timing unchanged in otaCheck.ts: launch, foreground, 30 min, never offline; since task 44 a check that found no
  connection at all does not count) and the button share the run in flight; a
  tap waits at most 30 s for the check and 3 min for the download (`manualCheck`). A rollback counts as a fix. What either
  downloads sets `downloaded`; expo-updates' `isUpdatePending` (a fix the native side fetched after a failed start) too.
- **THE APP NEVER RESTARTS ON ITS OWN**: `reloadAsync` only in `restart()`, called only by the two buttons. **Restart
  waits** (greyed, with why) while `restartHold` (updateRun.ts) is not null: attendance taps still in the outbox
  (`waitingToSend`: the offline queue is sent first; a refused sheet does not hold it, it is persisted), a write in flight
  (the library's `ApiConfig.onWriteChange`: `ApiClientProvider` counts every post / put / patch / delete / upload until
  its answer is read; `App.tsx` passes `countWrite` -- a payment recorded, a message, a photo, a save), or a screen's
  `useHoldRestart` (the open `AttendanceSheetScreen`; the chat `Composer` with text or pictures in it). The state:
  `stores/useSavingStore.ts`; what reads it with the outbox (`restartHoldNow`, `useRestartHold`) is
  `hooks/useRestartHold.ts` since task 44 (no store imports another). Structurally, the bar is only on the tab screens and the block only on the About page
  (opened from ☰ › Postavke): a pushed screen covers the tab bar, and a screen under the top one is drawn anew without its input -- the
  test `updateRun.test.ts` holds these places.
- **What's new**: `library/utils/changelogView.ts` (`releaseLabel`, `releaseKey`, `currentRelease`, `appChangesIn`; not in
  the utils barrel) is what NOVOSTI (`screens/AboutScreen/WhatsNewScreen.tsx` since task 39) reads: "v0.0.1, ažuriranje 2" (`settings.changelogUpdate`), a key per entry,
  "Ova verzija" only on the first entry with the app's version. `assets/changelog.json` carries `"update": N` where
  `/changes` writes it (`ORDERTODO.md` §2). The console has no What's new screen (its changelog.json is only tested).
- Texts: `settings.updates.*` in `assets/i18n/app/` (HR, EN), the words in `utils/updateStatus.ts` (pure). The manual
  check sends the request the automatic one sends: the privacy policy and the cookie page already name EAS Update
  (`library/legal/legalVersions.ts`), no legal version raised.

## Postavke and O aplikaciji (task 39, weAndMe's task 38)

**The order and the rules are `utils/settingsView.ts`** (pure, tested by `utils/__tests__/settingsView.test.ts`); the screens draw
each row and decide nothing else. **Task 65 rebuilt Postavke, its pages, O aplikaciji and Novosti for one hand**
(`../docs/LAYOUT-ONE-HAND.md` §2 "Postavke, O aplikaciji, Obriši račun", Appendix A.32 and A.33): on a `Page`, every row a `Row`
(a card of its own, a gap apart; the 46 pt rows touching in cards went), the section titles above them as before, and every
question on the page. Postavke (`screens/SettingsScreen/index.tsx`, `settings-screen`), top to bottom:
- **the account tile** (`AccountCard.tsx`, `accountCardView`; a `Tile` since task 65, as Izbornik's): the photo or the initial, the
  name its value, the e-mail its context; in its slot only what has something -- **Klub** (the server's active club, else the
  only club with a role; my roles; a status other than active), **Uloge i u drugim klubovima** (a count), **Član kluba** (my own
  member records, Level `own`, not left), **Djeca** (Level `full`), **Pratnja** (Level `helper`). Read from `useClubsStore` /
  `useMembershipsStore` / `usePersonsStore` with plain selectors (no request, no new array in a selector). A tap opens Profil.
- `settingsSections({ offline, push })`: Profil (☰'s Profile screen: the sessions are under its Više since task 64) · How to · Jezik
  (→ its page, Hrvatski · English as `Choice`s) · Prikaz (Tema a `Segment`, **Veličina** a `Row` → Koliko veliko?: task 46, "The
  one-hand blocks" below) · Obavijesti (push, sounds: only with `pushAvailable()`; **switch rows**, saved at once, **a failed save
  goes back and says so**, `afterSwitchSave`, `settings-alerts-error`) · Obavijesti klubova (`components/ClubAnnouncementPrefs`
  draws its own title and switch rows, a failed save going back and said, **a failed load a retry row**, and nothing when no club
  reaches me) · Dopuštenja (→ its page: each permission's state in words, `permissionLines`; **on the web "Ne koristi se" and no
  button**, which did nothing there) · Izvanmrežni način (a switch row, `offlineLine`: since when and the warning as its second
  line while on; **on asks on the page**, off at once) · Privatnost (Vaši podaci → its page: the five texts as cards to read, Pišite nam ↗, Privole →
  ☰'s ConsentsScreen, **Pošalji mi moje podatke**: its own row, **asking on the page** with the export's text; hidden offline like
  Obriši račun) · Račun (Obriši podatke aplikacije **asking on the page, with the unsent attendance count when taps wait** --
  `unsentTaps`, THE SIGN-OUT QUESTION'S COUNT --, Obriši račun → its steps) · Odjava (**a danger row**; App.tsx's DialogScreen
  asks) · O aplikaciji (**O aplikaciji Na Terenu** with `aboutRowView`: the version, "Ispravak je spreman." while a fix waits;
  **Novosti** with `whatsNewHint`: the newest entry) · Što je ovo? (`settings-what-is`: the offline card's "Kako: Koristite
  aplikaciju bez mreže", which was a HelpLink).
- **The levels over Postavke** (`SettingsLevel`, `settingsBack`; each a `SwipeBackWrapper` level, nested, so Back, the swipe,
  Android's back, Esc and VoiceOver's Z go back one at a time): Jezik, Dopuštenja, Vaši podaci; the `Ask`s (offline on, the export,
  clear data, the request, the withdrawal); and **Obriši račun one question per screen**: what happens (`settings-delete-page`:
  "Što se događa?", the lead and the four lines, Želite li najprije kopiju? with **Pošalji mi moje podatke** asking as the
  Privatnost row does, Što je ovo? with the foot note and the article, Dalje) → **Zašto odlazite? (neobavezno)** (typed, 500) →
  **Upišite OBRIŠI za potvrdu** (Zatraži brisanje računa off until the word, `deleteWordOk`) → "Obrisati račun?" · Odustani ·
  Zatraži brisanje. What is sent is today's request (`requestDeletion(deleteReason)`). An open request (`deletePage`): "Brisanje je
  zatraženo" with its dates (`inSentence`: no "2026..") and **Povuci zahtjev** at the bottom, asking on the page; our admin's account its text only. **About and
  NOVOSTI are pushed screens** (NavScreen `about` / `whatsnew`, `/postavke/o-aplikaciji` / `/postavke/novosti`; `App.tsx` passes
  `onOpenProfile`, `onOpenConsents`, `onOpenAbout`, `onOpenWhatsNew`, and since task 65 `onOpenWhatIs`).
- **O aplikaciji Na Terenu** (`screens/AboutScreen/index.tsx`, `ABOUT_SECTIONS`, on a `Page`): Verzija a `Row` (`versionValue`, which
  code runs in its slot; a tap opens NOVOSTI) with task 37's `UpdatesRow` under it (Provjeri ažuriranja, its status the second line)
  · Pravno (Pravila privatnosti, Uvjeti korištenja, Obrada podataka za klubove ↗: the site's `LEGAL_PATHS`) · Kontakt (Pišite nam ↗,
  `CONTACT_EMAIL` = the site's `site.ts`) · "Na Terenu 0.0.1"; **Ponovno pokreni za ažuriranje its bottom button while a fix
  waits**. **NOVOSTI** (`WhatsNewScreen.tsx`): a list to read, "Ova verzija" in words (a pill until task 65).
- **A new setting is a row in `SETTINGS_SECTIONS`** (and, when a state hides it, a line in `shown`), its `case` in
  `renderRow`, and its place in the test's lists. A moved one keeps its old section title, so the help articles' paths
  ("Postavke › Privatnost › …", "Postavke › Račun › Obriši račun") stay true.
- The web app's width: since task 47 the whole app is the wide window's 600 pt column (`utils/wideLayout.ts`, "The frame" below);
  Postavke, its pages, About and NOVOSTI lost their own 680 px column (task 39) to it.
- The titles since task 65 as the rebuilt pages write theirs: "Postavke", "O aplikaciji", "Novosti", "Dopuštenja" (in capitals
  until then).
- testIDs: `settings-account-card` (`settings-account-<club|otherClubs|member|children|helping>`), `settings-section-<section>`,
  `settings-theme-<0|2|1>` and `settings-size` (task 46; on Koliko veliko? `size-<0|1|2>`),
  `settings-profile`, `settings-consents`, `settings-export`, `settings-logout`, `settings-about`, `settings-whatsnew`; **task 65
  added** `settings-screen`, `settings-help`, `settings-language` (its page `settings-language-page`, `settings-language-<hr|en>`),
  `settings-push`, `settings-sounds`, `settings-alerts-error`, `settings-permissions` (`settings-permissions-page`,
  `settings-perm-<notifications|camera>`, `settings-phone-settings`), `settings-offline` (`settings-offline-ask` / `-ok` / `-no`),
  `settings-your-data` (`settings-your-data-page`, `settings-your-data-<yourDataWhat|…|yourDataContact>`, `settings-your-data-write`), `settings-export-ask` / `-ok` / `-no`,
  `settings-clear-data` (`settings-clear-ask` / `-ok` / `-no`), `settings-delete-account` (`settings-delete-page`,
  `settings-delete-pending`, `settings-delete-blocked`, `settings-delete-export`, `settings-delete-next`,
  `settings-delete-reason-page` / `settings-delete-reason` / `-reason-next`, `settings-delete-word-page` / `settings-delete-word`,
  `settings-delete-request`, `settings-delete-ask` / `-ok` / `-no`, `settings-delete-withdraw`, `settings-withdraw-ask` / `-ok` /
  `-no`, `settings-delete-what-is`), `settings-what-is`; Obavijesti klubova `settings-announcements`, `settings-ann-push-<club>`,
  `settings-ann-email-<club>` (kept), `settings-announcements-failed`, `settings-announcements-error`; on About `about-screen`,
  `settings-version`, `settings-update-running`, `settings-update-check` / `-restart` (kept from task 37),
  `about-<privacyPolicy|terms|dpa>`, `about-contact`; NOVOSTI `whatsnew-screen`, `changelog-<key>`.

## The one-hand blocks and the sizes (task 46, weAndMe's task 51; `../docs/LAYOUT-ONE-HAND.md` §7)

The redesign (PLAN §8 decision 14, tasks 46–66) builds every page from **the blocks in `components/`**, one folder each, ported
from weAndMe's task 51 with its props (Na Terenu's additions said below). **They stay in the app**, not the library (§7.1:
the library is weAndMe's and copied byte for byte). No page used them in task 46 but Postavke (Tema's `Segment`, Veličina's
`Row`) and its two new screens; `stores/__tests__/navigationProps.test.ts`' `WAITING` lists the ones no screen draws yet. **Task 48**: Početna, Izbornik and Za koga? draw
Tile, Row, Segment, Choice, BottomButton (`placement="inCard"` under Početna's occurrence tile), MoreGroup and WhatIsRow on a
`Page` (`inTab`). **Task 49**: Raspored (Segment, PageAnswer, RoundButton, the occurrences' Tiles), Zašto ne dolazi? (Choice),
Termin (PageAnswer, Facts, Tile, MoreGroup, Ask for Vrati and Obriši, Choice for the cancel's steps) and `components/RsvpButtons`
(BottomButton `inCard` everywhere, Početna's, Raspored's, Termin's, the staff's and the child's page's). **Task 50**: Danas (PageAnswer, Tile, Row, Facts, MoreGroup, WhatIsRow) and Termini (Tile, Row, BottomButton, Choice for Koja grupa?). **Task 51**: the attendance sheet (PageAnswer, Facts, the statuses as `BottomButton placement="inCard"` pairs, Svi prisutni the page's `BottomButton`, Row's switch kind with its own `words` for the coaches, MoreGroup, WhatIsRow, `Ask` for Odbaci) and Dolasci (PageAnswer, Row with a slot, Segment, Choice for Koja grupa?, Facts). **Task 52**: Grupe and Popis grupe (`components/GroupsList` on a `Page`, Row), the roster (PageAnswer, Tile, Row with a slot for the dots, Row's switch kind, `Ask` for the parents' chat, MoreGroup, Facts, WhatIsRow), the member (PageAnswer, Facts -- whose items take an optional fourth element, the line's testID --, Row, BottomButton, MoreGroup, WhatIsRow) and Članovi (Row). **Task 53**: Novi termin / Promjena termina (Page, Choice, Row with its chosen and switch kinds, **DateStep `byDay`** and **TimeStep `minuteStep={15}`** -- their first form --, PageAnswer, Facts, BottomButton with its reason, WhatIsRow, `Ask` for leaving and for another scope) and Moj profil trenera (PageAnswer, Facts, Row, **Stepper** with its off end, **DateStep**, switch rows, BottomButton, WhatIsRow, `Ask` for leaving a proposal); `WAITING` is empty. **Task 54**: Poruke (a `Page` in the tab, the `Segment` of three, **Row with its new `badge`** for the unread count, Koji klub? and Reakcija's eight and the report's reasons as `Choice`s, the chat poll's options as chosen `Row`s, the message's page with `PageAnswer` and rows, `Ask` for the report's question, the deletes, Zatvori anketu and "Odbaciti poruku?", **RoundButton with its new `filled` look** for the composer's ↑, its ＋ and the ✕s). **Task 56**: Obavijest (PageAnswer, the files as `Row`s ↗, Facts, MoreGroup, the withdraw page with a `BottomButton` pair Odustani · Povuci obavijest around a typed reason), Obavijesti kluba (KlubBar, PageAnswer, Row, BottomButton) and Nova obavijest (a `Page` whose BottomButton Pošalji sits above the keyboard, Row with its value, chosen and switch kinds, Segment, MoreGroup, WhatIsRow, `Ask` for leaving). **Task 57**: Anketa (PollNotice, PageAnswer, `Choice`s or chosen `Row`s, BottomButton, MoreGroup; the answer's and Zatvorite anketu's asking pages as `BottomButton` pairs), Ankete (KlubBar, PageAnswer, Row, BottomButton), Nova anketa (a page per step: Row with its switch and chosen kinds, RoundButton ✕, Segment, `Choice half`, `Ask` for leaving), Odluke kluba and Odluka (Row, Choice for Koji klub?, PageAnswer, WhatIsRow). **Task 58**: Članarine i uplate (Row, PageAnswer, MoreGroup, WhatIsRow, its levels as `SwipeBackWrapper` pages), Uplatnica (PageAnswer, the barcode, **`components/CopyRow`** -- a Row with the value in its slot --, BottomButton, MoreGroup, WhatIsRow) and Privole (PageAnswer, `Choice half` for Pristajem · Ne pristajem, Row's switch kind with the state in its slot, Facts for the answers, BottomButton, MoreGroup, WhatIsRow). **Task 59**: Moja djeca (Tile for a received invitation and for each club, Row, BottomButton Dodaj dijete, PageAnswer, `Ask` for Odbij, Povuci, Ukloni, Ukloni mene and Postavi kao roditelja / skrbnika, the two forms a page per question with `Choice`s and chosen `Row`s), the club's page (EventCard × 2 with `RsvpButtons inCard`, a third a Row, Row, Facts), Članstvo (PageAnswer, Facts, Row, Row's switch kind for Pristup roditelja, `Choice` for Tko plaća, the correction a page per question, `Ask` for the keep switch and Istupanje), the medical block (a page of its own: PageAnswer in the status's tone, Row, **DateStep** for Datum pregleda and Vrijedi do, Row's switch kind for the consent, BottomButton, `Ask` for Potvrdi s papira and Obriši, WhatIsRow) and Popis članova (PageAnswer, one card of lines). **Task 60**: Moji klubovi (Tile for each invitation and for each club with a role -- `busy` and `disabled` on a tile that switches --, Row for the memberships and my sign-up requests, MoreGroup, WhatIsRow, the join page with its BottomButton), the invitation's page (`components/ClubInvites`: PageAnswer, `Choice` for Ja sam and `Choice half` for Da · Ne, the BottomButton pair Odbijte · Prihvatite, `Ask` for Odbijte as its own level), a sign-up request's page (`components/MySignupRequests` `SignupRequestPage`: PageAnswer, a typed answer, BottomButton, a danger Row and `Ask` for Povucite zahtjev), Kod za povezivanje (a page per question: `Choice`s, PageAnswer, Row for the scanner, `Ask` for Poveži se, the done page's BottomButton and Rows), `CodeScanner` (the round button's and the bottom button's heights, FONTS) and Prijava kluba (a page per question: `Choice` and `Choice half`, the data's Rows → a typed page each, BottomButton Dalje with its reason, PageAnswer, Row for Moji zahtjevi). **Task 61**: Upis u klub (a page per question: PageAnswer for the club, `Choice`s and `Choice half` pairs, typed fields, Rows for the contacts → each one's page with a danger Row, the consents' texts on their pages, BottomButton Dalje / Gotovo with its reason, the summary's Rows, WhatIsRow; the sent page; `components/ConsentTextBlock` and the old request card went). **Task 62**: Naplata u gotovini (KlubBar, PageAnswer -- the done state's in the good tone --, Row's switch kind for each charge, Rows → the typed amount's and payer's pages, BottomButton with its reason and a Gotovo · Podijeli potvrdu (PDF) pair, WhatIsRow), Dužnici (KlubBar, PageAnswer, the stop a `Tile` in the `alert` tone → its page, Grupa: a Row → Koja grupa? `Choice`s, a Row per debtor with the view's lines in its slot, WhatIsRow) and Blagajna (KlubBar, PageAnswer, `Segment` Izdatak · Primitak, a 50 pt field, `Choice half` pairs for Vrsta, Rows → the typed pages and the photo's page with a danger Ukloni, BottomButton Spremite unos with its reason, the done notice with its share Row, MoreGroup › Zadnji unosi blagajne, WhatIsRow); **Row got `valueTestID`** (the value's own testID: Dužnici' `klub-debtor-amount-<m>`). **Task 64**: Profil (PageAnswer, a `Tile` with the photo as its picture → the photo's page of Rows with `Ask` for Ukloni fotografiju and a secondary BottomButton Odustani, Facts, Rows → each question's page with BottomButton Spremi, MoreGroup › Prijavljeni uređaji with `Ask` per device and for the others, WhatIsRow), Obavijesti (a `Row` per alert with "Novo" as its `valueLine` and `strong`, the swipe's two buttons behind it a row high, the alert's page with PageAnswer, BottomButton Otvori, MoreGroup › Obriši and `Ask`, BottomButton Označi sve pročitanim with its reason) and Pomoć (a 50 pt search with a `RoundButton` ✕, `Row`s with a slot for "Počnite na:", `Choice half` Ne · Da, an external Row); **components/ListRow went** (no user left). **Task 65**: Postavke (the account `Tile` with the photo as its picture and the facts in its slot, `Row`s with icons, values and lines, **Row's switch kind** for Push obavijesti, Zvukovi upozorenja, Izvanmrežni način and Obavijesti klubova' two per club, the Tema `Segment` of task 46, danger `Row`s for Obriši račun (with its ›) and Odjava, WhatIsRow), Jezik (`Choice`s), Dopuštenja (PageAnswer, external Rows with the state as the value, or `Facts` on the web, a secondary BottomButton), Vaši podaci (PageAnswer, the five texts as cards to read, an external Row), the `Ask`s (offline, the export, clear data, the request, the withdrawal), Obriši račun's three pages (the question, a Row for the export, WhatIsRow, BottomButton Dalje / a danger Zatraži brisanje računa; PageAnswer in the `warn` tone for an open request with a danger BottomButton Povuci zahtjev), O aplikaciji (Rows, external Rows ↗, the restart a BottomButton with its `reason`) and NOVOSTI (cards to read on a `Page`); **components/HelpLink went** (no user left).

- **The sizes: `stylesheets/sizes.ts`** (pure, `stylesheets/__tests__/sizes.test.ts`): R4's heights at Srednja (tile 76, row
  56, bottom button 50, round button 44, segment 44, choice 58, stepper 50, tab place 52), the gap 10, the type scale (a
  tile's value 24, a page's 32, body 16, a second line 15, a tile's label 13, tab labels 12, the question 23, a Choice 17, a
  Stepper's value 28). **`FONT_SCALES` 0.88 · 1 · 1.18 lives here** (`toSizeStep`: anything but 0, 1, 2 is Srednja;
  `fontScaleOf`); `providers/ThemeProvider.tsx` imports `fontScaleOf` and re-exports `FONT_SCALES` (no other repo's test reads
  its line, checked 2026-12-08, so no comment copy is kept). `hooks/useSizes.ts` gives `sizesAt(useTheme().fontScale)`.
- **The floors, at every step: no target under 44 pt, no text under 11 pt.** `heightAt` floors the heights; the library's
  `scaleFonts` has no floor, so a text that would go under 11 at Manja (only the tab labels, 12 → 10.5) takes `fontAt`'s
  size outside `makeStyles`. A shared small text is 12.5 at least (11 at Manja).
- **Never scale a font twice.** A block writes its fonts in its `makeStyles` at their Srednja size (`FONTS`), and
  `useThemedStyles` scales them; its heights and gaps come from `useSizes()` inline (never a height in a sheet). A font from
  `useSizes().fonts` is already scaled: inline only.
- **Colour with a word: `utils/tone.ts`** (`utils/__tests__/tone.test.ts`): a tone is a kind and its word (`good`, `warn`, `bad`,
  the whole-tile `alert` and `notice`), every word 4.5 : 1 or more, light and dark. **Blue words take `linkColor(c, mode)`**
  (light `primary`, dark `primaryBright`; both names keep their values as fills: "Klub" mode's tab bar and Početna's Klub
  card stay primary with white words), and a sheet with one takes `(c: AppColors, mode: ThemeMode)`; the test fails on a
  `color: c.primary`. `warning` as a fill is `warningFillOf(c, mode)` (light `warningFill` #e65100); light `warning`,
  `notice`, `accentOrange` are darker words since task 46 (#a33c00, #965500, #9c4f09). A person's stripe on a Tile always
  comes with the name (`personLabel`). The slip's barcode stays black on white.
- **The blocks** (each one target, an `accessibilityRole` and one label; their state in `aria-*`, which the web build
  reads, not `accessibilityState`; none animates: `__tests__/accessibility.test.ts` A7):
  - **Tile** (label, one value, one line, a slot, a tone; `half`; `person` = a stripe in the person's colour with the name;
    `busy` and `disabled` for a tile that does something); **PageAnswer** (TempoLab's: the large value or word, one line, a
    tone); **Facts** (lines to read, no target).
  - **Row**: title, second line, value (+ `valueLine`, `valueTone`; **`badge`** since task 54: a count under the value, white on
    primary or grey when `muted`, its words in the row's label: Poruke' "nepročitano: 3"), ›, `external` (↗, role link), `danger`, `chosen` (✓,
    "Odabrano"), and **the switch kind `toggle={{ on, onChange, busy? }}`**: the whole row flips it, the value says
    "Uključeno" / "Isključeno" beside a drawn switch (no system `Switch`), role switch; its own `words: [on, off]` where those would not say
    it (task 51: a coach on the sheet "Prisutan" / "Bez oznake"), read to VoiceOver too.
  - **BottomButton**: primary, secondary, danger; `beside` (two side by side, the way out first); `busy`; `disabled` with
    its `reason` above it; **`placement="inCard"`**: the same height, looks and pair rule in the flow of a tile or a card
    (Početna's and Raspored's Dolazim · Ne dolazim, the sheet's statuses: tasks 48, 49, 51), the secondary look on the muted
    surface. In a page it goes in **Page**'s `bottom` (above the home indicator, or with `inTab` the tab bar, and the
    keyboard on iOS; in a wide window the app's 600 pt column, task 47).
  - **RoundButton** (44 pt, a glyph or `busy`'s spinner, a badge and a dot with their words; **`filled`** since task 54: white on
    primary, the composer's ↑ Pošalji), **Segment** (2 or 3 parts, a
    tuple: a fourth is a type error; 44 pt, 16 pt words; a tablist of tabs with `selected`; `testID-<value>`; **`fit="words"`** since task 54: each part as wide as its words, so a long word is never broken inside -- Poruke' segments; the default stays equal parts), **Choice**
    (58 pt, full or half, `chosen`), **MoreGroup** ("Više" / "More" and its rows).
  - **Stepper** (`utils/stepper.ts`: min, max, step, an off-grid value kept until − or + moves it, never the wrong way, an
    optional off end; one adjustable value for VoiceOver; held, it repeats: the one repeating timer in a component,
    `utils/__tests__/coveredScreens.test.ts`). **DateStep** and **TimeStep** (`utils/dateStep.ts`): weAndMe's day, month and
    year Steppers with quick picks and the weekday, and the hour and minute by 1 or 5; **Na Terenu's own for the event form
    (task 53)**: `DateStep byDay` (one Stepper, − 1 dan · + 1 dan across the month's and year's end, "Danas" / "Sutra" /
    "Jučer" / "16. prosinca", the whole date under it) and `TimeStep minuteStep={15}` (one Stepper, ± 15 min, the hour
    carrying, 00:00–23:45). JavaScript only, no native picker.
  - **Ask** (an asking page: the question, what happens, two or three big buttons, the action in its danger look): a
    component drawn as a `SwipeBackWrapper` level or a pushed page's body, **never a `NavScreen` member** (a callback cannot
    travel in JSON params); the level's Back, the swipe and Android back are its Odustani, VoiceOver's Z its way out
    (`onAccessibilityEscape`), and the web's Esc (task 47: AppContent's `accessibilityBack` goes up its level). It replaces an `appAlert` that asks, step by step; the sign-out
    question stays App.tsx's `DialogScreen`.
  - **WhatIsRow** + **`screens/WhatIsScreen`** (`utils/whatIsView.ts`): a page's lead texts, hints and footnotes as i18n
    keys with their variables (JSON-safe params, in order, each once) and its `HelpArticleID`s; the page shows them as
    paragraphs and a "Kako: …" row per article (through AppContent's `onOpenHelp`), Gotovo at the bottom. **With no text
    and one article the row opens the article itself.** `NavScreen` `whatIs` (`{ screen: 'whatIs' } & WhatIsParams`),
    `onOpenWhatIs` in `ScreenNavigationProps` (a push, not `requireAccount`), **on `PUBLIC_SCREENS`** (the sign-up form will
    have one; a help article opened from it signed out waits under the sign-in, as help is not public). No web address.
- **Postavke › Prikaz › Veličina** (§7.2): Tema is a `Segment` (Sustav · Svijetlo · Tamno, `settings-theme-<id>`) in its
  own padded card; **Veličina** a `Row` (`settings-size`) with the step's word (`sizeValue`) → **`screens/SizeScreen`**
  (`size`, `onOpenSize`; no web address): "Koliko veliko?", three `Choice`s Manja · Srednja · Veća (`size-0|1|2`), a tap
  `setSingleSetting('FontSizeID', step)` + `saveFontSize(step)` exactly as the three buttons did, one line under them. The
  storage, the route, the reset to Srednja at a sign-out (`clearSettings`) and the factors are unchanged; offline the step
  changes on the phone and the save fails quietly (the account keeps the old step until a save gets through).
  `errorcode.115664` keeps its words (the API's registry; it never shows).
- **What keeps a size of its own** (task 66, R4: `__tests__/sizesLeft.test.ts` lists each literal size left in `screens/` and
  `components/` outside the blocks, with its reason, and fails on a new one): the chat thread's reading text (task 54's sizes in
  `screens/MessagesScreen/styles.ts`: the bubbles, their sender, time, ticks, quotes and reactions, the day and system lines, the
  notices under the thread; none under 12.5 pt; scaled by the Size through `useThemedStyles` like every font written in a sheet);
  the pictures (the chat's photos, the composer's thumbnails and their "+N", the medical dot 🩺 / ✎, the roster's glyphs, the
  scanner's frame, the app's icon on the get-the-app bar); the frame's titles and words (`__tests__/frame.test.ts`); the ready bar's
  44 pt floor. The poll's result bars are `STRIPE_WIDTH` high (a drawing; the numbers above them say it). **Never**: the slip's
  barcode, the scanner's frame, the chat's photos, iOS's alerts and sheets, the library's forms' heights (their fonts follow;
  weAndMe's library redesign, §6 26). Until task 66 this paragraph listed what each step still had to rebuild (the rows' emoji, the
  unread dots, O razgovoru's avatar and title, the red text buttons): tasks 48–65 rebuilt them all.

## The frame: headers, the tab bar, the club bar, a wide window, Esc (task 47, weAndMe's task 52; `../docs/LAYOUT-ONE-HAND.md` §1, §2)

What every page is drawn in, on the blocks' sizes (`hooks/useSizes.ts`: `useSizes()`, and `useHeaderSizes()` for the headers'
narrow-phone rule). **At Manja, Srednja and Veća every target is 44 pt or more and 10 pt from the next, and no text is under
11 pt** (`__tests__/frame.test.ts` holds it from the sources). The pages inside are the later steps' (48–66).
- **A tab root's header** (`components/AppHeaderNav`: `title`, `actions` of `{ key, label, icon }`, `onActionPress`): the title
  on the left, 20 pt 800, `accessibilityRole="header"`, shrinking to 0.65 before it is cut (11.4 pt at Manja), at most ×1.3 with
  the phone's text; Početna's is "Na Terenu", the others the tab's name (`menu.title` is "Izbornik" / "Menu" since task 47). On
  the right the actions as `RoundButton`s of 44 pt (52 at Veća, 44 under 375 pt wide: `headerRoundAt`), `BUTTON_GAP` 10 apart,
  each with its label and **`header-<key>`**: ❓ `help` · 🔔 `alerts` on Početna, Raspored, Danas, Grupe; ✏️ `new` · ❓ · 🔔 on
  Poruke (✏️ always Nova poruka since task 54: it opened a writer's form on Obavijesti / Ankete and sent anybody else back to Razgovori); ❓ ·
  ⚙️ `settings` on Izbornik (task 48 took 👤 `me` off: Profil is Izbornik's account tile). The 🔔's count is the RoundButton's badge (12.5 pt, 11 at Manja; "99+") and its
  words, `home.headerAlertsUnread` ("nepročitano: {{n}}" / "{{n}} unread": one form for every count), so VoiceOver and
  webShot's `@label` read "Obavijesti, nepročitano: 3". The old centre pill (`screenTitle`), the default action set and
  `activeActionKey` are gone. Only the unread count is read from the navigation store.
- **The tab bar** (`components/AppFooterNav`): places of `heights.tabItem` (46 · 52 · 61), sized by their label (`flexGrow 1`,
  `flexBasis auto`, `minWidth` 44, weAndMe's), 24 pt glyphs that never grow with the phone's text, 12 pt labels from
  `sizes.fonts.tabLabel` (11 at Manja, the floor) on ONE line, shrinking to 11 before they are cut, ×1.2 at most with the
  phone's text; the open tab its background (`headerActive`; on a coloured bar `rgba(0,0,0,0.22)`) and bold words. "Moje": grey
  labels `headerTextMuted` (light #646b7a since task 47, 5.4 : 1). "Klub" mode (`barKlub`): the bar `primary`, EVERY word white
  (5.7 : 1 light, 5.2 dark; the 0.85-alpha white went). Offline (`barOffline`): red (`dangerFill`), every word white, and
  **OFFLINE** written in white over the places (`footer-offline`; it was a 0.22-alpha watermark). The bottom padding is the
  home indicator's inset (`insets.bottom`, at least 5; it was × 1.5). A `tablist` of `tab`s with `selected` (+ `aria-selected`
  for the web), `footer-<key>`.
- **The club bar** (`components/KlubBar`, `klub-bar`): a row of `heights.row` (49 · 56 · 66), "Klub: {{club}}" (16) and my roles
  with the club's state in words as its 15 pt second line; with roles in several clubs ONE `Pressable` (a button) with
  "Promijeni ›" → `onOpenClubs` (Moji klubovi); with one club a plain `View`: no ›, no press, not a target.
- **A pushed screen's top bar** (`components/ScreenHeader`): the bar is `useHeaderSizes().bar` + the inset (it was 52);
  ‹ Natrag (`header-back`) a pill of `round` height; the title 17 pt shrinking to 0.8 (12 at Manja); on the right **one kind since
  task 66, a glyph** (`{ kind: 'icon', icon, accessibilityLabel, onPress, id?, testID? }`): a `RoundButton` of `round`, `GROUP_GAP`
  10 apart, its testID `header-action-<id>` (`id`, else `icon`) or its own `testID` (a conversation's ⓘ `chat-info`, task 54) --
  today the only one drawn. Tasks 48–65 moved every other right-hand action to its page (R5): `header-action-add` (Moja djeca: its
  Dodaj dijete bottom button), `-save` (the event form, the chat's name, Profil), `-edit` (Termin's Više › Uredi termin; Profil's
  rows), `-readAll` (Obavijesti' bottom button `alerts-read-all`), `-send` (the chat's poll), `-create` (Novi razgovor); task 66
  took out the kinds nothing drew any more (`add` the filled +, `save`, `settings` ⚙️, `text` a word pill with `WORD_MIN_SCALE`).
- **"Ispravak je spreman."** (`components/UpdateReadyBar`): at least 50 pt (`heights.bottomButton`), the line 15 pt never cut,
  **Kasnije** (`update-ready-later`) then **Ponovno pokreni** (`update-ready-restart`, filled, on the right; greyed with
  `aria-disabled` while `useRestartHold` holds) as 44 pt targets 10 apart, going under the line when it is long. Still only in
  AppFooterNav (`utils/__tests__/updateRun.test.ts`); nothing on the web.
- **HelpLink** (`components/HelpLink`, task 47: a full-width `Row`, "Kako: {{title}}" with the article's summary) went in task 65
  with its last page: Moja djeca's moved into its Što je ovo? in task 59, Postavke' two (the offline card, Obriši račun) in task 65.
- **The get-the-app bar** (`components/GetAppBar`, a phone's browser): ✕ a 44 pt `RoundButton` "Sakrij na jedan dan"
  (`get-app-hide`, the bar's first `[role=button]`: `api/bin/e2eTask06.sh` presses that), **Preuzmi** a link at least 44 pt
  high (`get-app-download`); the body 13 pt; its words, its day's hiding and its own row as before.
- **ListRow** (`components/ListRow`, for the screens not rebuilt yet: a row at least `heights.row`, `max(10, gap)` apart) **went in
  task 64** with its last two screens, Obavijesti and Profil (§7.3 "Old code"); `__tests__/frame.test.ts` holds that no file names it.
- **A wide window: `utils/wideLayout.ts`** (pure, `utils/__tests__/wideLayout.test.ts`): `wideModeOf(width)` is `'phone'` up
  to 700 and `'column'` above; `appMaxWidthOf` 600 for the column. **App.tsx's `AppColumn`** (in App.tsx, not a component)
  draws the get-the-app bar and AppContent -- the tab layer and every stack layer: the header, the club bar, the page, the
  bottom buttons, the tab bar -- in one centred column of at most 600 pt with a hairline at its edges and `appBackground`
  outside; the same tree at every width (a window made wider or narrower keeps every screen), `overflow: 'hidden'` keeps a
  sliding layer inside it; `AppDialogHost` stays over the whole window. **The same rule on a native iPad by its width**
  (`supportsTablet`, portrait only): from 744 / 768 pt the phone's layout in the 600 pt column with the background beside it
  (the edge swipe starts at the column's edge, not the screen's). What is sized from the window takes `appWidthAt(width)`
  (the slip's barcode); SwipeBackWrapper's slide and the photo viewer (a full-screen `Modal`) keep the window's. Postavke'
  and the blocks' `Page` 680 px columns went.
- **Esc on the web is Natrag** (App.tsx, one `keydown` listener on `document`, `Platform.OS === 'web'` only): Escape with no
  modifier goes back in Back's order -- a library `SwipeBackView` sub-modal, then `accessibilityBack` (an open inner level up
  one level, else the top screen pops, never the lone sign-in screen); **nothing on a tab** (no `tabPrev`, unlike Android's
  back and the swipe); nothing while the app's own dialog (`subscribeAppDialogs`), the sign-out question, maintenance, the
  version gate or the start's spinner is up (`escBlockedRef`). **Tab moves through what is drawn**: react-native-web makes a
  `Pressable` / `TouchableOpacity` focusable, and App.tsx's `inertOnWeb` sets the DOM's `inert` (react-native-web does not
  pass it) on a covered layer -- the tab under a pushed screen, a stack layer under the top -- from its ref, so Tab no longer
  walks through the hidden tab's header and tab bar before a pushed screen's ‹ Natrag; nothing works by hover only.

## Navigation: only AppContent moves (task 45, weAndMe's task 49 G1, tempoLab's 89 and 90)

Not expo-router (weAndMe's, PLAN §2.3): `stores/useAppNavigationStore` holds the `activeTab` and the `navStack` of pushed
`NavScreen`s, and `App.tsx`'s `AppContent` draws them (`renderTabScreen`, `renderNavScreen`; the layers: "The stack" below).
Two footers (`navigation/appTabs.ts`, `useAppModeStore`): "Moje" Početna · Raspored · Poruke · ☰, "Klub" Danas · Grupe · Poruke · ☰.

- **Who moves: `AppContent` alone.** It pushes, pops and switches tabs; a screen gets what it may open as callbacks:
  - every tab root (Početna, Raspored, Poruke, ☰; Danas, Grupe) the same `screenProps`
    (`ScreenNavigationProps`, `navigation/types.ts`: 25 callbacks such as `onOpenAlerts`, `onOpenClubs`,
    `onOpenEvent(eventID, date?)`, `onOpenMode`), **every one required**, and `screenProps` is typed, so one left out is a
    type error; drawn `<HomeScreen {...screenProps} activeTab={tab} />` (Danas adds `variant="today"`). The tabs' opens go
    through `requireAccount`, as their one `onOpenScreen` did (a tab is drawn only signed in, so that is a push);
  - every pushed screen its own, in its `renderNavScreen` case: `onClose={popScreen}` (the sign-in screen's only with
    something under it), an `onOpenX` per link, its params, declared in `interface <Name>ScreenProps`;
  - a part or a component that opens something gets the callback from its screen (`ChildOverview`,
    `ChatMemberButton` / `GroupChatRows` `onOpenConversation`, `GroupsList`, `PollRows`, `AnnouncementRows`, `KlubBar`,
    `WhatIsRow` `onOpenWhatIs` / `onOpenHelp` …), as props, no context.
  **No screen or component builds a stack entry or names `NavScreen`.** Until task 45 they got one general opener,
  `onOpenScreen(NavScreen)`, and built the entry themselves; it is gone.
- **What AppContent does beyond a push or a pop:** `openMode(mode)` (that footer's first tab, nothing pushed) is
  `ScreenNavigationProps.onOpenMode` and ClubsScreen's: `hooks/useClubs`' `enterKlub(open)`, `switchClub(id, open)` and
  `leaveKlub(open)` set the mode and then call the `OpenMode` they are handed. `openConversation(id)` (the chat store's
  `openLater`, the stack emptied, the mode's Poruke) serves a tapped `chat_message` push, a member's page and a roster.
  "Imam kod za povezivanje" is `openClaimScreen(open)` (`stores/useClaimDraftStore`: the claim's draft cleared first). A
  tapped push (`onPushOpened`) and an app link (`hooks/useAppLinks`, handed `requireAccount`) push from App.tsx too; **where a push opens
  is `utils/alertTarget.ts`** (task 64), the one table Obavijesti' Otvori reads too: AppContent's `openAlertTarget` (a `pushScreen`, or
  `openConversation` for a chat message) serves both, handed to AlertsScreen as `onOpenAlertTarget`.
- **The exceptions**, each named in `stores/__tests__/navigationProps.test.ts` with its reason (weAndMe's, for the same
  reasons): **YouScreen**'s rows (its grid until task 48) push the screen their row names (`menuScreen(item)`: `MOJE_MENU` / `KLUB_MENU`'s `screen`)
  with the store's `pushScreen`, as weAndMe's Menu grid does. **The unread count is not navigation**: AlertsScreen sets it,
  `AppHeaderNav` (🔔) and YouScreen (its Obavijesti row) read it, `hooks/useNotificationPolling` sets it.
  `utils/clearAllAppData` resets to Početna at sign-out. **`navigation/webHistory.ts` is navigation itself** (the browser's
  back button and address bar set the stack from a history entry: `setState`, `subscribe`): it and App.tsx are the only
  files that write the store or listen to it.
- **A callback with an optional param** (`onOpenChildren(childID?)`, `onOpenConsents(memberID?)`, `onOpenFees(memberID?)`)
  is never given to `onPress` as it is: the press event would become the param, and the layer's key. Wrap it:
  `onPress={() => onOpenChildren()}` (tempoLab's rule).
- **`renderNavScreen` and `renderTabScreen` have no `default`** and say what they return (`React.ReactElement | null`): a
  `NavScreen` member or a `TabName` with no case is a type error (TS2366), not a screen that opens blank. (`renderTabScreen` kept
  a `default` drawing `SoonTabScreen` for a tab in `TAB_PLACEHOLDERS` until task 66, which took out the placeholders: `SoonScreen`,
  `SoonTabScreen`, `components/ComingSoon`, the `soon` member, `MenuItemDef.tasks` and `app:soon` / `app:placeholder`; no row had
  reached them since task 25. A ☰ row's `screen` is required.)
- A screen's own back step (a list → an item → a form) is an inner level, `components/SwipeBackWrapper` (weAndMe's): the
  swipe, Android's back and VoiceOver's Z go up one level first, like its Natrag.
- **What the test holds** (10 tests): every screen (71 since task 80, 69 from task 79, 67 from task 78, 66 from task 77: 66 folders and `AboutScreen/WhatsNewScreen.tsx`; 64 from task 74, 61 from task 73, 58 from task 72, 55 from task 70, 52 from task 66, 54 from task 48), its parts and the
  components only screens use (found from the imports; a component is a folder or a file, `ChatLinks.tsx`) neither moves
  nor uses the store but where its list says; nor does the rest (hooks, utils, stores, services, providers, navigation …);
  no screen, part or component names `NavScreen`, builds `{ screen: '…' }` or takes `onOpenScreen`; each store action is
  named moving or not; the tabs take `screenProps` and every callback of it is given, one case per tab and no `default` (task 66);
  one case per member (67 since task 80, 65 from task 79, 63 from task 78, 62 from task 77, 60 from task 74, 57 from task 73, 54 from task 72, 51 from task 70, 48 from task 66, 49 from task 48), each drawing its screen (66 pushed screens; `OTHER_NAME` says which when the names differ: `klubGroup` draws RosterScreen) with
  `onClose={popScreen}`; every `<WhatIsRow` has its `onOpenWhatIs` and `onOpenHelp` (every `<HelpLink` its `onOpenHelp` until
  task 65, when the last went). Task 45 broke it eleven ways, one at a time: each made it
  fail (the typecheck too for a missing case, a member nobody draws and a callback left out of `screenProps`).

## Add a screen (task 45; tempoLab's list with this app's names)

1. A member of `NavScreen` in `stores/useAppNavigationStore.ts`, with its params and a comment: what it is, which task,
   who opens it. With an address on the web, a row in `navigation/webRoutes.ts` (and `PUBLIC_SCREENS` only if anybody may
   open it signed out).
2. The screen in its own folder, `screens/<Name>Screen/index.tsx`, a default export; what only it uses beside it (a part
   a second screen uses goes to `components/<Name>/index.tsx`). Its props in `interface <Name>ScreenProps` (`onClose`, an
   `onOpenX` per link, its params); its top bar `ScreenHeader` with `back={{ label: t('common.back'), onPress: onClose }}`;
   styles through `useThemedStyles`; every text `t('…')`, in HR and EN ("i18n" below).
3. A `case` in `renderNavScreen` (App.tsx's AppContent): `onClose={popScreen}`, each `onOpenX={(id) => pushScreen({ screen:
   '…', id })}`, its params from `s`. The typecheck fails until it is there. If the member's name is not the screen's
   (`klubMember` draws MemberScreen), a line in the test's `OTHER_NAME`.
4. Open it from AppContent too: an `onOpenX` in the case of the screen that links to it, or in `ScreenNavigationProps` and
   `screenProps` when a tab opens it, handed on to the part that does. No screen or component calls `pushScreen` or builds
   the entry (☰'s rows are data: a row's `screen` in `appTabs.ts`).
5. It stays mounted when covered ("The stack" below): a timer, a camera, a `Modal` or a read that marks something as
   seen waits for `useSwipeBackLive()`; the screen under it, if it changes that screen's data, may need `useOnTopAgain`.
6. Its rules in a pure `utils/<name>.ts` with `utils/__tests__/<name>.test.ts` ("Tests" above).
7. `npm test`, `npm run typecheck`, `bin/CheckI18nKeys.sh --all`; a look with `bin/webShot.mjs` on a throwaway MySQL.
8. Its phone checks in `../UPUTE.md` §6 (Croatian, newest on top), `[Unreleased]` in `../CHANGELOG.md`.

A new tab also touches `TabName` (`navigation/types.ts`), `appTabs.ts`, `renderTabScreen` and the test's `TAB_ROOTS`.

## The stack: every screen stays mounted (task 40, weAndMe's task 41)

**`App.tsx` draws the stack as one layer per entry** of `visibleStack` (the stack as shown: signed out, a private screen waiting
for a sign-in is not drawn), through **`utils/navLayers.ts`** (weAndMe's, copied unchanged with its test: no React, no screen
names). Above the tab layer, which is as before (always mounted; `SwipeBackScope live={!currentScreen}`; its swipe pre-renders the
tab on its left):
- **The key is `<index>:<the entry as JSON>`**: a push, a pop and a replaced top leave the keys under it alone, so React keeps those
  screens: Back finds a screen as it was left (its scroll, the rows it loaded, a typed search, a chosen chip), with no reload.
  **The top five entries are mounted** (`MOUNTED`); a deeper one is built again when it comes back into the five.
- **Only the top is live**: it takes the touches (`pointerEvents`), is `live` for `SwipeBackScope` (a covered screen's open
  `SwipeBackWrapper` level stops taking the swipe) and every layer slides on its own value (below). The one under it is drawn (the swipe reveals
  it); deeper ones are `opacity: 0` and out of the accessibility tree. A covered layer is wrapped in **`Freeze`** (exported by
  `components/SwipeBackWrapper`): App's re-renders skip it; its own state, stores and contexts still update it.
- **The swipe**: `navSwipeTarget` (the entry under the top, captured at the grant; null when the swipe ends on the tab) is passed
  only while `isNavSwiping`. The pop at its end lands on the layer already shown, which stays in place (its own value never left 0),
  and the swipe is cleared. The tab swipe is untouched.
- **Every stack layer slides on its own value** (task 67, myMails 0.3.3, 2026-12-07): `layerX` keeps an `Animated.Value`
  per layer key (`xOf`; a pushed top starts at `SCREEN_WIDTH`), `topX()` is the top's, the swipe drags it (`swipeXRef`,
  taken at the grant), a covered layer's stays at 0, and a key that leaves the stack drops its value. One shared
  `swipeX` failed on the iPhone (seen in myMails 0.3.2): a push set it to `SCREEN_WIDTH` before the covered screen had
  let go of it, the native driver moved that screen's view, and under Fabric a view that lets go of a value stays where
  it was put (`RCTPropsAnimatedNode.restoreDefaultValues` does nothing there), so a swipe back showed the page under the
  stack and nothing took a tap. Never share one native-driven value between views that come and go, and never switch a
  mounted view's transform between a value and none. `navLayers`' `slides` is no longer drawn. The web build has no
  native driver, so it can't show this; `__tests__/accessibility.test.ts` pins the rule.
- **A push dismisses the keyboard** (`useLayoutEffect` on `visibleStack.length`, before the pushed screen's autoFocus).
- **What a covered screen keeps doing**: its effects and subscriptions. No screen or component runs a repeating timer, a sound, a
  video or a location watch (the repeating timers are App-level: the attendance outbox runner, the notification poll, the
  library's session renewal). The camera is the claim's `CodeScanner` (a full-screen `Modal`): `ClaimScreen` closes it while
  covered (`useSwipeBackLive`). Screens that re-read on socket events (`bumpCounter`, `club:changed`, a store's `revision`) keep
  doing it while covered; none of those reads is a logged look.
- **On top again** (`hooks/useOnTopAgain(run)`: once per return, not at the first mount): a screen whose data a pushed screen
  changes, and which hears no socket event for it, reads again QUIETLY (keep the rows, no spinner, ignore a failure). Today:
  Obavijesti (`AlertsScreen`), Privole's list (`ConsentsScreen`), Liječničke svjedodžbe (`KlubMedicalScreen`: one logged look
  per return -- since task 63 none from Što je ovo? or the help, `quietRef`) and Moji klubovi (`ClubsScreen` → `useMySignupRequests(backCount)` since task 60). **Obveze kluba does not** (read on open, a pull
  and "Osvježite" only). A new pushed screen that changes what the screen under it shows: check that screen hears a socket event
  for it, or give it `useOnTopAgain`.
- **A new screen** needs nothing for this: its `case` in `renderNavScreen` is drawn in its own layer. It must not assume it
  is unmounted when covered: a timer, a camera, a `Modal` or a read that marks something as seen waits for `useSwipeBackLive()`.
- `utils/__tests__/coveredScreens.test.ts` holds this app's part (the timers, the camera, the four screens, Obveze kluba, the
  keyboard); `navLayers.test.ts` holds the layers and `App.tsx`'s call.
- **VoiceOver and Reduce Motion (task 44, weAndMe's 46).** The top layer, and only it, has `onAccessibilityEscape`
  (`accessibilityBack`: VoiceOver's two-finger Z does what the screen's Back does -- an open `SwipeBackWrapper` level goes up
  one level, else the screen pops, never the lone sign-in screen; a tab screen has none). The tab's own view is hidden from
  VoiceOver / TalkBack while a screen is pushed, like a covered layer. **Every slide reads `utils/reduceMotion.ts`**: App.tsx
  subscribes once (`watchReduceMotion(AccessibilityInfo)`), a swipe's finish goes through `settle()` (at once with Reduce
  Motion, the same hand-off), a push slides in only without it, and SwipeBackWrapper's level does the same; a new
  `Animated.timing` / `spring` in App.tsx must too (`__tests__/accessibility.test.ts` counts them). The footer is a
  `tablist` and every item a `tab` with `selected` (no pinned shortcuts here); `ScreenHeader`'s `text` action took an
  optional `accessibilityLabel` and `selected` (no caller ever used them; the kind went in task 66).

## The library (rules that are easy to break)

1. **The Vite apps deep-import only**: `@library/providers/ApiClientProvider`,
   `@library/providers/ErrorHandlerProvider`, `@library/types`, `@library/services/<x>Service`,
   `@library/utils/errorMessages`. **Never** the barrels (`@library`, `@library/providers`,
   `@library/services`): they re-export React Native and drag it into a browser bundle.
2. `react`, `react-dom`, `i18next`, `react-i18next` are aliased and deduped to each app's own
   `node_modules` in its `vite.config.ts` (the library has its own React for the RN app).
3. `AuthProvider` and `StorageProvider` are **local copies in each Vite app**; the library's are
   native-only (the app uses them). So is the token store (`utils/tokenStore.ts` + `appTokenStore.ts`, task 36): never
   imported by the Vite apps.
4. A service is `useXService()` over `useApiClient()` returning `Promise<ApiResponse<T>>`, pure
   fetch, usable by the app and the Vite apps. The platform's (login, refresh, user, defaults,
   check, pushToken) plus:
   - **`clubsService`**: my clubs with my roles, the active club, one club (`get`: data, tax
     profile, settings, bank accounts, seasons, sections, groups), `update` (a patch), `plan`,
     bank accounts (the step-up proof as the last argument), the club's people, `roleInvite`,
     `roleGroups`, `roleRemove`, `inviteRevoke`. Its helpers say what the API's `clubRules.ts`
     says: `CLUB_ROLES`, `BOARD_ROLES`, `canGiveRole`, `needsGroups`, `isBoardOf`, `isPlainCase`,
     `parseRoles` / `parseIds` (the API sends `'coach,treasurer'` and `'3,7'`), `formatIban`.
     Task 07: `checklist`, `goActive`, `sectionSave`, `placeSave`, `safeguardingSet`, and
     **`taxSwitches(club)` → `{ plainCase, offersBooks, fiscalNotice }`: the one function a money
     screen asks** (show the fiscal notice (`srv:clubSettings.tax.fiscalNotice`; the API's `FISCAL_NOTICE`) when `fiscalNotice`; offer the books only when
     `offersBooks`).
   - **`membersService`** (task 08): seasons, groups with coaches, "Nova sezona" (preview / apply),
     the members list and a roster (`list`, with `GroupID`), a member's page, add / change / move /
     left, `membersExportPath` (the statutory list's file: each front end downloads it itself), and
     the members' side (`mine`, `mineGet`, `forMembers`). **The API sends each role only its own
     columns, so the types' role-bound fields are optional: a screen shows what arrived.** Helpers:
     `MEMBER_CATEGORIES`, `CONTACT_RELATIONS`, `MISSING_KINDS`, `parseGroupIds`, `bornLabel`.
     `clubsService.get`'s `groups` are every season's, with `IsCurrent`.
     **Task 10 (claims)**, the club's side: `inviteBatch`, `invitesList`, `invitePreview`, `inviteOne`, `inviteRevoke`,
     `guardianEnd`, `requestsList`, `requestDecide`, `claimLettersPath` (a POST each front end downloads itself); the
     parents' side: `invitesReceived`, `inviteDecide`, `claimCheck`, `claim`, `payerSet`, `contactMineSet`,
     `correctionRequest`, `leaveRequest`, `keepGuardians`. Helpers: `CLAIM_RELATIONS`, `INVITE_RELATIONS`,
     `CORRECTION_FIELDS`, `isClaimCode`, `formatClaimCode`. `mineGet` also returns `adults`, `myContact`, `requests`.
   - **`signupService`** (task 11): with no account `publicPage(slug)` (the site), `publicForm(slug, lang)` (the app;
     it carries the consent texts with versions and `Draft`); the sender's `send`, `mine`, `withdraw`, `answer`; the
     club's `formGet / formSave`, `requestsList`, `requestGet`, `decide`. Helpers: `groupFitsBirth` / `groupsForBirth`
     (the API's age filter), `clubPublicLogoPath`, `clubPublicRulesPath`, `signupRulesFilePath`.
     **`consentsService`** (task 11): `mine` (everybody I sign for, with `Missing`), `mineGet`, `set` (every switch is a
     new row), the club's `overview`, `memberRows`, `consentsExportPath`. **`legal/consentPurposes.ts`** is the list of
     purposes only: the texts and versions are the API's, no front end carries one.
   - **`feesService`** (task 12): the club's side (`plans`, `planAdd / planChange`, `rules`, `ruleAdd / ruleEnd`, `runs`, `runDraft`,
     `runGet`, `runLineSet`, `runIssue`, `runDiscard`, `charges`, `chargeIssue / chargeEdit / chargeCancel / chargeWriteOff`, `openingSet`),
     **`memberFees(memberID)` → `View: 'card' | 'owes' | 'icon'`** (what my club role got: a screen shows what arrived) and the parents'
     `mine`, `mineGet` (with `payee`: the club's IBAN). Helpers only format: `formatEur`, `parseEurToCents`, `periodLabel`,
     `formatReference`, `openingsTemplatePath / openingsImportPath`; **`chargeName(planName, period)`** (task 71: a court charge --
     "Teren 1, 12.11. 19:00-20:00", "Tereni, studeni 2026: 6 h", "Nedolazak: …" -- by its own name, any other with its period; every
     charge title in the app and the console goes through it). Amounts are integer cents. `MemberRow` carries `Owes` / `FeeState` /
     `BalanceCents` by role. `runIssue` / `chargeIssue` answer `Slips` and `SlipsHeld` ('setup' | 'noAccount': why no slip went).
   - **`slipsService`** (task 13): `mine(chargeID)` ("Plati"), `publicGet(token)` (the site, no account), the club's `list`, `send`,
     `sample`; the file paths `slipMinePdfPath / slipMinePngPath`, `slipPublicPdfPath / slipPublicPngPath`, `slipsBatchPath`,
     `slipSamplePdfPath` (each front end fetches files its own way). **A `SlipView` = `slip` (with `State`) + `copy` (exactly what the
     barcode carries) + `barcode` (the API's SVG path: draw it in `slipViewBox(barcode)`, black on white; `slipAspect`)**; `copy` and
     `barcode` are null unless `State === 'open'`. `SLIP_STATES`: open, replaced, cancelled, paid, written_off, unavailable, noAccount, none.
   - **`statementsService`** (task 14): `list` (accounts, statements with `BalanceOk` / `GapBefore`, the counts, the remembered CSV
     mappings), `get` (the lines with `allocations` and `candidates`), `rematch`, the line's `accept / assign / notFee / ignore / reopen`,
     `payments`, `payment`, `undo`, **`cash(memberID, …)` → the confirmation's number and `Mailed`**. The upload is each front end's own
     (`statementsImportPath`: `file`, `BankAccountID`, `Mapping` JSON, `HeaderRow`; the answer may be `NeedsMapping`), and the files
     (`statementFilePath`, `paymentConfirmationPath`, the parents' `paymentMineConfirmationPath`). `feesService`'s card now carries
     `payments`, `allocations`, `state.CreditCents`; a ledger line with `EntryKind 'payment'` has the method in `PlanName`.
   - **`dunningService`** (task 15): `get(clubID, day?)` (the steps with our templates and defaults, THE STOP -- `notActive` | `noStatement`
     | `statementOld` --, the counts, the PREVIEW of what the daily step sends that day and why each other charge does not, the pauses;
     another day only when `notes.DayAllowed`), `stepsSave`, `sample` (one step's text and mail), `sent` (one row per message), **`debtors`
     → `View: 'full' | 'owes' | 'icon'`** (show what arrived), `pauseSet` / `pauseEnd`, `debtorsExportPath` (each front end downloads it).
     `feesService.memberFees`'s card also carries `dunningPause`, `dunningSent`, `OwesLongDays`.
   - **`eventsService`** (task 16): the club's `clubList(clubID, from, to, { Mine, GroupID, PlaceID })` (≤ 100 days; per row `CanWrite`,
     `CanSeeReplies` and the counts `Listed / Yes / No` as the API decided), `create`, `update(eventID, scope, date, data)` (scope one |
     following | all), `cancel` (a reason), `restore`, `remove`, `groupNext` (the roster's icon); `get(eventID, date)` (the event, the
     occurrence, `mine` = my members with `CanAnswer`, and `replies` + `counts` for the board / the group's coaches); `reply`; the parents'
     `mine(from, to)` (Raspored: one row per occurrence and member, all clubs). **`StartLocal` / `EndLocal` are Zagreb's wall clock
     ('YYYY-MM-DD HH:MM': show them as they are), `StartUtc` / `DeadlineUtc` ISO instants.** Helpers only compute: `daysToMask` /
     `maskToDays` (Monday = bit 0), `addDays`, `mondayOf`, `timeRange`, `meetTime`, `isPast`.
   - **`attendanceService`** (task 17): `sheet(eventID, date)` (the roster with `Rsvp` / `Suggest`, the marks, the coaches, the counts, the
     change log, `my.CanWrite` / `WriteCode` -- why not), `save(eventID, { Date, AllPresentAt?, Marks })` (each mark with its `TappedAt`, the
     phone's ISO instant: `tapNow()`; the answer has `results` per mark -- new | changed | same | stale | refused -- and the fresh `sheet`),
     `guests(eventID, date, q)`, `clubStats(clubID, from, to, groupID)`, `member(memberID)` (staff or the player's own adults: `View`),
     `attendanceExportPath`. **THE SAME SAVE SENT TWICE CHANGES NOTHING** (the API's 'same' / 'stale'): that is what makes a resend safe.
     `ClubEventRow` got `AttMarked` / `AttCanWrite` (Danas' chip; its Evidencija tile since task 50). **`ApiResponse.unreachable`** (the API client, task 17): true when no answer
     came (no connection, a timeout, offline mode; browsers' "Failed to fetch" is now "no connection") -- only a call that is safe to send again
     may be retried on it.
   - **`chatService`** (task 18): `conversations(clubID?)`, `conversation`, `messages` (pages, newest first), `send`, `photoCheck` (the
     upload is each front end's: `services/chatPhotos.ts` in the app), `pollCreate` / `vote` / `pollClose`, `react`, `remove(id, forEveryone)`,
     `reportMessage`, `read`, `mute`, `hide`, `leave`, `members`, `rename`, `people(clubID)`, `direct`, `custom`, `forMember(memberID)`,
     `parentsChat(groupID, on)`; the safeguarding side (`safeguarding`, `report` / `reportHandle`, `keptOpen(id, reason)`, `concernClubs`,
     `concern`, `concernGet` / `concernHandle`) and our admin's `adminCounts`. `CHAT_LIMITS` mirror the API's. Texts arrive opened.
   - **`clubAnnouncementsService`** (task 19; NOT `announcementsService`, the platform's to all users): `mine(clubID?)` (what reached me and what I
     wrote, `Via` = through which child, `unread`), `get` (`Hidden` for a recipient of a withdrawn one, `edits`, `my.CanManage / CanSeeSeen`), `seen`
     (opening it is what "seen by" counts), `seenBy` (names, kinds, children, SeenAt, mail state -- never a contact), `correct`, `withdraw`, the club's
     `clubList`, `options` (what I may pick), `preview` (who it would reach + `SendCode`), `prefs` / `prefsSave` (push / e-mail per club). The SEND is
     each front end's multipart upload: `clubAnnouncementsSendPath` + `announcementFormFields`; files through `clubAnnouncementFilePath` with the
     session's headers. Helpers `recipientKinds`, `isUnreadAnnouncement`, `ANNOUNCEMENT_LIMITS`.
   - **`medicalService`** (task 20): the icons `group(groupID)` / `event(eventID, date)` (`my.CanSee 0` = grey), one member's `member` /
     `add` / `change` / `confirm` / `remove` (dates and the consent tick only), `mine` (my own record and children: Početna), the board's
     `clubList` and `medicalExportPath`, the logs `clubLog` (the president) / `memberLog` ("who looked at mine"), our admin's `adminCounts`;
     `fitUntilFor` / `addMonthsDay` only to show what the API will work out. **EVERY STAFF READ IS A LOOK THE API LOGS: read medical data
     when somebody opens it -- never on a socket event, a timer or a focus refresh** (`../api/CLAUDE.md` "Sensitive data").
   - **`treasuryService`** (task 22): `get` (accounts with balances, types, counts, closings, the cash box's days below zero), `entries`
     (filters; with one account picked `MovementCents` / `BalanceCents` = the running balance), `entry` (+ files, the storno pair, the line, the payment), `add` / `correct` (answer `cash`:
     the warning), `storno`, `fileRemove`, `opening`, `close(club, month, apply, account?)`; `typeName`, `monthLabel`; the file paths
     `treasuryFileUploadPath`, `treasuryFilePath`, `treasuryDocumentPath` (the uplatnica / isplatnica PDF), `treasuryExportPath` -- the upload
     and the blobs are each front end's. **Task 23: `books(club, from, to)`** (the two books' sums, `Confirmed` per book, the checks; one
     calendar year; 117951 for a double-entry club -- `get`'s `club.OffersBooks` says so first) and `treasuryBookPath(club, 'cash' |
     'receipts', 'pdf' | 'xlsx', from, to, lang)`. `statementsService.notFee(id, type, note, linkEntryID?)` takes `transfer` (a deposit from the cash box).
   - **`glasService`** (task 24, Glas kluba): POLLS -- `mine(clubID?)` (asked of me / by me, `unread.Open`), `get` (options with `Votes` null until the
     results are visible, `my` with `CanAnswer` / `AnswerCode` / `ResultsVisible` / `MyOptionIDs` -- '' for an anonymous poll: not stored --, and
     `people` for a manager of a NAMED poll only), `answer(id, optionIDs)` (ONCE, final), `close`, the club's `clubList`, `options`, `preview` (one per
     account, `HelpersLeftOut`), `create`; THE REGISTER -- `decisionsMine` (☰ › Odluke), `decisions(club, year, q)`, `decision(id)` (`replaces` /
     `replacedBy` both ways, the advising `poll`), `decisionEnter` (JSON, no files); the multipart entry is each front end's (`decisionsCreatePath` +
     `decisionFormFields`, a later scan `decisionFilesPath`), files `decisionFilePath`, exports `decisionsExportPath` / `pollExportPath`.
     **`POLL_NOTICE` ("Anketa: savjetodavno, nije odluka kluba") is on every screen that shows a poll, its alert or its results** (the texts
     `srv:glas.notice`, `app:polls.notice`; `glas.spec.ts` checks they exist). A decision is NEVER edited: no front end offers an edit, only "a new
     decision that corrects / repeals it".
   - **`homeService`** (task 25): `mine()` (Početna in ONE call: people, memberships, events with the RSVP state, open fees, unread
     announcements, open polls, WARNINGS -- medical and consents --; every row has `PersonIDs`: filter with **`forPick(rows, pick, myPersonID)`**),
     `child(personID)` (the child's page; a helper gets `fees` / `medical` / `consents` / `adults` null), `today(clubID, withEvents)` (Danas /
     Pregled: a part my roles do not get is ABSENT). **`obligationsService`** (task 25): `list(club, 'open'|'closed'|'all')` (A LOGGED LOOK when
     it holds medical / criminal-record lines: read on open and "Osvježite" only), `decide(id, status, reason, note)` (a sensitive line: a reason,
     no note), `refresh`; `OBLIGATION_FIX` (where each kind is put right: a console path, an app screen, or outside the app),
     `obligationText(o)` (the line's i18n key under `obligations.` + its values), `OBLIGATION_REASONS`.
   - **`clubExitService`** (task 26; the president): `list(club)` (the exports with `CanDownload` / `Mine`, the closing request), `request(club,
     withSensitive)`, `closeAsk(club, reason, withSensitive, proof)` (the step-up), `closeWithdraw`; `clubExportFilePath` (each front end downloads
     the ZIP itself with the token), `exportBusy` (look again while one is made), `formatBytes`, `CLOSE_REASON_MAX`.
   - **`clubRequestsService`** (task 07): `lookup(oib)`, `create`, `mine`, and `isValidOib`.
   - **`personsService`** ("Moja djeca"): my person and my children with my link to each, one
     child with its adults and pending invitations, `childAdd`, `invite` (an adult, or the child's
     own account), `inviteDecide`, `inviteRevoke`, `guardianLevel`, `guardianRemove`. Helpers as
     the API's `personRules.ts`: `RELATIONS`, `GUARDIAN_RELATIONS`, `defaultLevel`,
     `MAX_ADULTS_PER_CHILD`, `OWN_ACCOUNT_MIN_AGE`.
   - **`invitesService`**: an invitation by its token (club role, **a club's claim invitation: `Kind 'member'`**, guardian link, a child's own
     account; `accept(token, { Relation, PersonID })` for a claim): read and sign up with no session, accept signed in. Tasks 04 and 05 use it.
   Uploads and private files are each front end's own (a browser `File` vs a phone URI): the
   console's are in `naTerenuSrv/src/services/clubsAdminService.ts`.
5. `AppName` (version gate, `types/index.ts`): `'naterenu' | 'srv' | 'web'`.
6. Response types are hand-written next to each service; request DTOs are generated
   (`bin/SwaggerTypes.mjs`).
7. `legal/legalVersions.ts`: `LEGAL_VERSIONS` (privacy, terms: what an account accepts) must equal
   the API's; `NOTICE_VERSIONS` (cookies, dpa) are shown only. All are the **drafts'** dates
   (privacy, terms 2026-11-11; cookies, dpa 2026-11-13, task 27); the lawyer's texts bump them (`bin/CheckLegalVersions.sh`).
8. **A file from the phone goes through the client's `upload` / `uploadFiles`, never a `fetch` of its own** (task 42,
   gFactorScore's 0.1.1 update 1). On iOS and Android Expo 57 replaces the global `fetch` with `expo/fetch`, which throws
   "Unsupported FormDataPart implementation" for React Native's file part `{ uri, name, type }` before sending anything
   (`expo/src/winter/runtime.native.ts`, `fetch/convertFormData.ts`). `makeRequest` (`providers/ApiClientProvider.tsx`)
   sends React Native's FormData (`isNativeFormData`: it has `getParts`) through React Native's XMLHttpRequest
   (`utils/xhrRequest.ts`: the answer shaped like fetch's, no connection / the timeout as before) and everything else,
   a browser's FormData included, through fetch. Neither file imports react-native. Only the web build turns a picked
   `blob:` URI into a `File` (the three upload screens' `toWebFile`): that is a GET. The phone's uploads are the profile
   photo, a treasury bill, an announcement's and the chat's pictures; `library/utils/__tests__/xhrRequest.test.ts`
   holds them to the client and fails when Expo stops doing this (then check whether the XMLHttpRequest way is still
   needed). The bug shows only in a native build (Na Terenu Code too): the e2e scripts run in a browser.

## i18n

| set | where | who reads it | languages |
|---|---|---|---|
| shared (`translation`) | `assets/i18n/{HR,EN}.json` | library (auth, errors), **`errorcode.*`** for every client | hr, en |
| `help` | `assets/i18n/help/` | the app's How to (`naTerenuApp/assets/helpContent.ts` lists the articles) | hr, en |
| `app` | `assets/i18n/app/` | the app's screens, both modes (kept out of the console and the site) | hr, en |
| `srv` | `assets/i18n/srv/` | the console's screens only (kept out of the phone bundle) | hr, en |
| the site's | `naTerenuWeb/src/locales/{hr,en}.json` (`web.*`) | the site only; it merges the shared `errorcode` at run time | hr, en |

- **`errorcode`** = exactly the API's registry: HR is the registry's Croatian text, EN the
  translation. A new API code needs both (the API's `CheckErrorCodes.sh` fails otherwise).
- In the console: `const { t } = useTranslation('srv')` and `t('section.key')`; outside a
  component `i18n.t('srv:section.key')` at call time (never at module load). `common.*` holds the
  shared words (save, cancel, loading, yes, no…). No plural suffixes: phrase texts so one form
  works, and pass a number as `{{n}}`, not `count`.
- Dates and numbers through `dateLocale()` (`hr-HR` / `en-GB`) from `src/i18n.ts`; CSV uses `;`
  in Croatian. The console's language is per browser (`naterenusrv_lang`, HR | EN in the header),
  Croatian by default.
- `bin/CheckI18nKeys.sh --all` compares the key sets and scans the code (`CheckI18nCodeKeys.sh`,
  TypeScript AST): every key the code names must exist in both languages. A key built at run time
  (``t(`roles.role.${r}`)``) is not seen by the scan: add both languages by hand.
- Croatian is standard Croatian, and **the club's board is addressed with "vi"** (upišite,
  vaša lozinka). Words: klub, uprava, predsjednik, blagajnik, tajnik, trener, voditelj ekipe,
  roditelj / skrbnik, pratnja (helper), žiro račun, članarina, uplatnica, paket (plan), ugovor o
  obradi podataka (DPA), objava (our announcement), obavijest (alert; the club's announcement).

## The console (naTerenuSrv)

### Two builds: klub and admin (task 75, the owner 2026-12-23; PLAN §2.5)

One project, **built twice** (as gFactorScore's and mojaRunda's consoles): **klub** (`VITE_CONSOLE=klub`, the clubs' console:
`klub.naterenu.app`, dev `klub.dev.naterenu.app`, locally 5975 / 4976, `dist-klub/`) for the board, and **admin** (`staff`, the
default when unset: `admin.naterenu.app`, 5973 / 4973, `dist/`) for us. **`src/environment/console.ts` is the one reader of
`VITE_CONSOLE`** (`IS_KLUB`, `CONSOLE`, `OTHER_CONSOLE`; `vite-env.d.ts` declares it); every other file asks `IS_KLUB`, and
`config.consoles.{staff,klub}` (the profile's `configEnv.*.ts`; code: `localConsoleUrl(kind)` from `CONSOLE_PORTS`, the page's host
with the build's port: Vite's or the preview's) gives the other console's address. `__tests__/consoleBuilds.test.ts` in the app
(`npm test`) holds the rules below.

- **Each build carries only its own screens.** Vite inlines `import.meta.env.VITE_CONSOLE`, so `IS_KLUB` is a constant and the other
  table's static imports are dropped. `router.tsx`: `klubRoutes()` (sign-in, forgotten password, `/app-only`, the audience `club`) or
  `staffRoutes()` (sign-in, forgotten password, `ourAdmin`, `platform`, and `/club`, `/club/*`, `/app-only` → `components/ToKlub.tsx`);
  `menu.ts`: `MENU = IS_KLUB ? KLUB_MENU : STAFF_MENU`; the header search (`AppShell/staffSearch.ts` is admin's only); `landingPath`.
  **Three things kept a bundle whole, found by grepping `dist-klub/assets`**: (1) a `lazy(() => import(…))` behind a condition on an
  imported constant still emits its chunk (Rolldown drops it only for an inline `import.meta.env` test) -- so the router has no
  `lazy` / `import()`; (2) a module-level impure call (`new Set(...)` in I18nScreen) survives tree-shaking with every JSON it reads --
  so it is a function; (3) a shared component importing a staff service (ActionButton's step-up from `adminService`) -- so
  `services/reauthService.ts`. The texts: `i18n.ts` gives klub `klubHR` / `klubEN` (the sections klub's screens name, `x: hr.x`; a
  reserved-word key has no named export, hence `membersImport`), admin the whole srv file (Prijevodi shows every text).
  `consoleBuilds.test.ts` lists every section as klub's or `STAFF_ONLY`. **A new club section in `srv/HR.json` goes on klub's list
  there and in `i18n.ts`.** The checks: in `dist-klub/assets` no `/api/v1/admin/`, no staff screen's text (RNO registar, Baza podataka,
  Prijevodi, `staffBrand`), none of the 75 staff-only testids; in `dist/assets` none of the club screens' testids (only
  `background-person`, a text key of the whole file). One string stays in both: the library's `medicalService` names
  `/api/v1/medical/admin/clubs/…` (its `adminCounts`, shared, harmless).
- **Paths stay** (`/club/...`). **Old paths on admin** (a bookmark, an app not updated yet): `ToKlub` sends `/club/...` and `/app-only`
  with their query and hash on to klub (`location.replace`), "Konzola za klubove ima svoju adresu" with a link while it goes.
- **What both use lives in `components/`**: `ChecklistPanel` (the club's Pokretanje kluba and our admin's club page),
  `PlaceholderScreen`, `clubParts.tsx` (StatusBadge, personLabel, dayOf; `screens/club/clubUi.tsx` re-exports them); the club's
  logo through `services/clubLogoService.ts`. Our admin keeps the read-only, audited support view (`/admin/clubs/:id/support`), the
  onboarding checklist and the club's closing.
- **The look**: klub "Na Terenu za klubove" / "Na Terenu for clubs" (`klubBrand.*`), admin "Na Terenu · administracija" (`staffBrand.*`) in
  the tab's title (`App.tsx` `ConsoleTitle`), the sidebar's brand line (`brand-line`) and the login (`login-klub` / `login-staff`;
  admin's login always shows the way to klub, `login-klub-way` / `login-klub-link`).
- **Both send `AppName 'srv'`** (one version gate, the 8 hours; the API's `appVersion.ts` says so). The maintenance flag: klub reads
  `/check/version` only (`/admin/flags` is ours).
- Scripts: `dev:klub` (5975), `dev:klub:lan`, `build:klub` (= `:code`), `build:klub:code|dev|prod` → `dist-klub/`, `preview:klub` (4976).
  `dist-klub/` is in the console's own `.gitignore` (the phone app's fingerprint hashes none of the console's files). The server's side
  is task 76 ("Deploy" below): the `klub_` archive, `deploySrvVersion.sh --klub`, the bundle's check, RUNBOOK §4b.
- **The build mark** (task 76): `console.ts` `CONSOLE_MARK` = `IS_KLUB ? 'naterenu-console:klub' : 'naterenu-console:staff'`, folded
  so each bundle holds only its own; `main.tsx` puts it on the page (`<html data-console="…">`). `bin/checkSrvBundle.sh` reads it to
  tell the two builds apart. Nothing else writes the words (`__tests__/klubRelease.test.ts`).

**Who signs in** (PLAN §2.5; `providers/AuthProvider.tsx`, after `/clubs` right after the login; a refusal revokes the new session at
once, `sessions/current/revoke`, and stores nothing):

| account | klub | admin |
|---|---|---|
| president, treasurer, secretary | in | refused, `staffBrand.boardGoKlub` with a link to klub (`login-goto-klub`) |
| coach, team manager (no board role) | `/app-only` (`screens/club/AppOnlyScreen.tsx`) | refused with `appOnly.body` |
| ours (`Users.Role` ≤ 1), on no board | refused, `klubBrand.oursGoAdmin` with a link to admin | in (Role 1: the platform part only) |
| ours and on a board | in, only their own clubs | in, without the club menu |
| parent, player | refused, `shell.notAllowed` | refused, `shell.notAllowed` |

A board's session stored on admin from before the split is signed out at the next start, `staffBrand.onlyOurs`. **No role is in the
token**: the console asks the API, and the API's procs check every call again. Hiding a menu item or a whole build is a convenience,
never the boundary.

**`providers/ClubProvider.tsx`**: the clubs where I hold a **board role** (president, treasurer,
secretary) and the one picked in the header's **club switcher** (`naterenusrv_club` per browser).
It answers `access` for the menu (`club` only on klub; `ourAdmin` and `platform` only on admin), and `appOnly` (club roles, none on a board).

**The menu is `src/navigation/menu.ts`**: one list per build (`KLUB_MENU`, `STAFF_MENU`; `MENU` is the build's), which the sidebar, the
header search's commands and the router's placeholders read. The staff entries' labels are `staffMenu.*` (top-level since task 75).

| audience | who | entries (`task` = a placeholder naming that task) |
|---|---|---|
| `club`, by role | all three | **Pregled** (task 25: today, what waits, debtors and money, the last run and statement, the obligations) |
| | president, secretary | **Članovi**, **Grupe i sezone**, **Upisi**, **Uprava** (tasks 20, 21 and 25: Liječničke svjedodžbe, Treneri, Posebna uvjerenja, Evidencija uvida, Obveze), **Obavijesti**, **Ankete i odluke** (task 24), **Uloge** |
| | president, treasurer | **Članarine**, **Izvadci i uplate**, **Dužnici i opomene**, **Blagajna** (task 22; its Knjige: task 23) |
| | all three | **Kalendar** (task 16, read only) |
| | president, secretary | **Evidencija dolazaka** (task 17) |
| | all three | **Pokretanje kluba** (the onboarding checklist) |
| | all three, **a feature's** | **Tereni** (task 70, `feature: 'courts'`: the courts, Radno vrijeme, Pravila rezervacija, Blokade; `screens/club/CourtsScreen.tsx`) and **Rezervacije** (`feature: 'booking'`: a day and a week grid, the list with its CSV, cancel with a reason; `screens/club/BookingsScreen.tsx`, the clash card `bookingsUi.tsx`); **Privatni sati** (task 72, `feature: 'lessons'`: Treneri, Vrste sati i paketi, Naplata, Satovi, Sati trenera with the API's CSV, Kupljeni paketi; `screens/club/LessonsScreen.tsx`, `services/lessonsFileService.ts`) |
| | president | **Postavke kluba** (task 26: its sub-navigation **Izvoz i zatvaranje**, the entry `clubExport` with `sub: 'settings'`; task 69: **Sportovi** and **Moduli**, `screens/club/ClubStructurePanels.tsx`) |
| `ourAdmin` | Users.Role 0 | **Klubovi** (task 69: the sports, a filter by sport), **Zahtjevi klubova**, **RNO registar**, **Ugovori i paketi**, **Sportovi** (task 69: the sports list, `screens/admin/SportsScreen.tsx`) |
| `platform` | Users.Role ≤ 1 | Pregled sustava, Korisnici, Obavijesti korisnicima, Zapisnik e-pošte, Zahtjevi za brisanje, Objave, Revizijski zapisnik, Sustav, Izdanja i postavke, Referentni podaci, Prijevodi, Čišćenje S3, Baza podataka, Zapisnik zahtjeva |

**No Phase 1 entry carries `task` since task 25.** An entry with `sub: '<parent key>'` (task 25's Obveze, `/club/board/obligations`, placed BEFORE
its parent: the guard takes the first matching path) is guarded by ITS OWN roles and listed in the sidebar only for whom cannot see the parent
(the treasurer); the others reach it through the parent's sub-navigation. **A later task that builds an item**: give it a screen, add its route in `router.tsx` (inside the
matching `RequireAudience` group), remove `task` from its `MENU` entry and its text from
`srv:placeholder.what`. Narrow or widen who sees it with the entry's `roles`. **An entry of a feature** (task 69, `../docs/PLAN.md` §4.17)
names it: `feature: 'courts'` -- `canSee` shows it, and its route lets in, only while `access.features` (the picked club's features that are
ON, from `ClubProvider`) has it; task 70's Tereni (`courts`) and Rezervacije (`booking`) are the first, task 72's Privatni sati (`lessons`) the next. After a change that moves the menu without moving a role, a screen calls
`ClubProvider`'s quiet `refresh()` (no spinner: `reload()` shows the guard's and unmounts the screen with its forms). Routes are guarded
per audience and, for a club entry, per role (`components/RequireAdmin.tsx`: `RequireConsole`,
`RequireAudience`, `LandingRedirect`); a person lands on their own first screen (`landingPath`).

```
src/
  i18n.ts  router.tsx  main.tsx  App.tsx  environment/ (console.ts: THE build, task 75; code: API on the page's host :5190, the
               consoles by CONSOLE_PORTS; dev/prod hosts)
  navigation/menu.ts
  providers/   AuthProvider (the gate, idle sign-out), ClubProvider, StorageProvider, AllProviders
  components/  AppShell/ (Sidebar, Header: club switcher + HR|EN, GlobalSearch, staffSearch, banners), ActionButton,
               DataTable (+ CSV), ui.tsx, JobsPanel, AuditTable, Health/Backup/TrendPanel, ChecklistPanel, PlaceholderScreen,
               clubParts, ToKlub, …
  screens/     the platform screens (from weAndMe) · club/ (Roles, ClubSettings, ClubStructurePanels, Onboarding,
               AppOnly, clubUi) · admin/ (Clubs, ClubDetail, ContractsPlans, Rno, ClubRequests, ClubSupport) · auth/
  services/    adminService (platform routes, guardian links), clubsAdminService (our admin's /clubs/admin, uploads, blobs),
               reauthService (the step-up, both builds), clubLogoService (the club's logo, klub)
  hooks/ utils/ (reauth: the step-up proof; readOnly) theme/ (global.css, palette)
```

- **Writes go through `ActionButton`** when they need a confirmation (`confirm`), a typed word
  (`confirmWord`) or **the password step-up** (`reauth`). See the next section.
- **A grant of money or sensitive data is `ActionButton reauth`** (task 32, the API's rule: `api/CLAUDE.md` "The step-up"):
  our admin's "Stvori klub i pozovi predsjednika" (the form's button), the status buttons, "Prebaci na" (the plan), our
  admin's "Aktiviraj klub" (`ChecklistPanel goActiveReauth`; the president's own needs none), "Odobri zahtjev"; the
  president's invitation and role change to the president, the treasurer or the secretary (`roleNeedsPassword` in the
  library's `clubsService.ts` = `BOARD_ROLES`; a coach / team manager never asks); the safeguarding contact's "Spremi"
  when it names somebody. Each `run` passes the proof on to the service (`(_w, proof) => svc.x(..., proof)`): a button
  without `reauth` that meets a 46901 asks for the password and repeats only if its `run` forwards the proof.
- **Private files** (the logo, a contract's PDF) are fetched as blobs with the session's token
  (`clubsAdminService.logoUrl / contractFileUrl`) and shown through object URLs; an `<img src>` to
  the API would carry no token. Uploads are multipart `file`.
- The board's screens: **Uloge** (`screens/club/RolesScreen.tsx`: invite by e-mail with a role
  and, for a coach or team manager, the groups as chips; change the groups with a click; change
  the role = the new one by e-mail, then the old one away; remove; revoke an invitation; the
  screen offers only what `canGiveRole` allows), **Postavke kluba**
  (`screens/club/ClubSettingsScreen.tsx`, the president: the data, the tax profile with what it
  switches, bank accounts, contact, logo, the settings of PLAN §6 with their defaults; each panel
  sends only the changed fields). A closed or paused club is read-only.
- Our admin's: **Klubovi** (search, status filter, a new club with the OIB's check digit and the
  first president's e-mail), the **club page** (the status switch behind a confirmation, closing
  behind the typed name, audited as `club.status`; the plan; the contract record with the signed
  PDF; the board and its invitations; the onboarding checklist; **the chat's counts only** -- task 18,
  `screens/admin/ChatCountsPanel.tsx`: never a text, PLAN §4.9 rule 9), **Ugovori i paketi** (every
  club with its plan and whether a signed DPA is on record).
- **The club's exit (task 26)**. The president: **Postavke kluba › Izvoz i zatvaranje** (`screens/club/ClubExportScreen.tsx`, `/club/settings/export`;
  `SettingsNav` on both settings pages): "Izvezite podatke kluba" (a box for the health and criminal-record data: logged, and only the asker
  downloads it), the list (looks again every 3 s while one is made; "Preuzmite" = `services/clubExportFileService.ts`, a blob with the token),
  "Zatražite zatvaranje kluba" (a reason, the club's name typed, `ActionButton reauth`) / "Povucite zahtjev". Our admin: the club page's
  **Zatvaranje i izvozi kluba** (`screens/admin/ClubExitPanel.tsx`: the request, the exports -- never the file --, "Potvrdite zatvaranje" with the
  password, off until the closing export is ready) and **Pregled za podršku** (`screens/admin/ClubSupportScreen.tsx`, `/admin/clubs/:id/support`:
  read-only tables, no download; the API audits every opening and sends no health / criminal-record data, chat text, OIB or member's contact).
  `clubsAdminService.clubExit / clubCloseConfirm / clubSupport`. The alert types `club_export_ready`, `club_export_failed`, `club_close_asked`,
  `club_closed` are in the app's Obavijesti and the console's NotificationsScreen.
- **Club onboarding (task 07)**. Our admin: **RNO registar** (`screens/admin/RnoScreen.tsx`: the
  last load, upload → dry run with counts and a sample → "Primijeni", a search) and **Zahtjevi
  klubova** (`ClubRequestsScreen.tsx`: the list, and one request with the typed data beside the
  register's; "Odobri" is off until the club's page carries the signed DPA with its PDF; refuse
  with a reason). The board: **Pokretanje kluba** (`OnboardingScreen` → **`ChecklistPanel`**, also
  on our admin's club page): ✓ done, ○ to do with what is missing, "Dolazi sa zadatkom N" for a
  line whose task is not built; "Aktiviraj klub" for the president / our admin only when the API
  says nothing blocks. **A task that builds a line changes nothing here**: the API's
  `ClubChecklistState` decides; add a `checklist.missing.<key>` text if it reports a new one.
  Postavke kluba got **Sportovi** (medical interval), **Mjesta** and **Osoba za zaštitu djece**
  (`ClubStructurePanels.tsx`), and the tax panel shows the fiscal notice from `taxSwitches`.
  New audit actions, alert types and mail kinds must be added to `AuditTable.tsx`
  (`KNOWN_ACTIONS`, `AUDIT_TARGET_TYPES`), `NotificationsScreen.tsx` and `MailLogScreen.tsx`.
- **Članovi and Grupe i sezone (task 08; the president and the secretary).** `screens/club/MembersScreen.tsx`
  (`/club/members`): the list with search and filters, WHAT IS MISSING as clickable counts (`members-missing-<kind>`;
  it only sets the filter), "Dodaj člana" (`MemberForm.tsx`, shared with the edit; the OIB's check digit before the
  call; the OIB and the contacts are sent on a change only when touched) and the statutory "Popis članova" panel
  (day, with former members, PDF / Excel through `services/membersFileService.ts`: a blob with the session's token;
  no CSV button on this table on purpose, the audited export is the only way out). `MemberScreen.tsx`
  (`/club/members/:memberID`): the record, groups as chips + "Spremi grupe" (`groupsSet`) over the history of
  stays, contacts, mark as left / back in the club (`ActionButton`), the log of changes.
- **Članovi → Uvoz (task 09)**: `screens/club/MembersImportScreen.tsx` (`/club/members/import`, the "Uvoz iz Excela"
  button on Članovi; `services/membersImportService.ts`: the upload, the blobs, `IMPORT_FIELDS`). File → the columns
  table (a select per column, "zapamćeno" on a remembered one) → "Provjerite datoteku" (the dry run: counts, filter
  chips, a row's changes / reasons, "Preskoči" re-runs the check, a missing group is made with `groupAdd`) →
  "Primijenite uvoz" (`ActionButton`; sends the fingerprint, never rows) → the log with "Odbijeni retci". Reason and
  field keys are spelled out in maps (`REASON_KEY`, `FIELD_KEY`): a new reason key of the API needs its text in
  `srv:import.reason.*`. `testid`s `import-*` are what `api/bin/e2eTask09ui.sh` drives.
- **Claims (task 10; the president and the secretary; `screens/club/claimsUi.tsx` holds the key maps, `ClaimBadge` and the
  shared `RequestsTable`).** Članovi got the column "Povezanost" (`ClaimState` + the guardians), the `Claim` filter and the
  buttons "Pozivnice" and "Zahtjevi (n)". **`MemberInvitesScreen.tsx`** (`/club/members/invites`): pick current members →
  "Pošaljite pozivnice e-poštom" (`inviteBatch`; the result says who was skipped and why; in `setup` "pripremljeno") or
  "Ispišite pisma s kodom (PDF)" (`membersFileService.claimLetters`: new codes, the old die); "Što će roditelji dobiti" (the
  mail in a sandboxed iframe; it turns the checklist's preview line green); the invitations with "Povucite".
  **`MemberRequestsScreen.tsx`** (`/club/members/requests`): the guardians' corrections and "leave" requests, accept /
  refuse. The member's page (`MemberClaimsPanels.tsx`): the guardians with "Prekinite vezu" (a required reason), the
  member's invitations, "Pozovite" on a contact with an e-mail, a letter for one member, the member's open requests.
  `testid`s `invites-*`, `requests-*`, `member-guardian-*`, `members-claim-*`.
- **Upisi (task 11; the president and the secretary; `screens/club/signupUi.tsx` holds the key maps, `ConsentCell`, `DraftMark`).**
  `SignupsScreen.tsx` (`/club/signups`): the requests (open / all) → `SignupRequestScreen.tsx` (`/club/signups/:requestID`): what the form
  carried, the OIB, what was signed, and Odobrite (into a group) / Postavite pitanje / Odbijte (a reason). `SignupFormScreen.tsx`
  (`/club/signups/form`): open, intro, the open groups as chips, the questions editor, the purposes with the text each switch shows, the
  rules (text + PDF through `services/signupFileService.ts`), the public page's switches; one "Spremite". `ConsentsScreen.tsx`
  (`/club/signups/consents`): per group who has which consent, what is missing, the Excel export. A member's page got
  `MemberConsentsPanel.tsx` (every row, the current one marked). `testid`s `signups-*`, `signup-*`, `signup-form-*`, `consents-*`,
  `member-consent-*` are what `api/bin/e2eTask11ui.sh` drives. **Sub-paths of a menu entry follow its roles** (`RequireAudience`).
- **Članarine (task 12; the treasurer and the president; `screens/club/feesUi.tsx` holds the key maps, `FeesNav`, `money`, the badges).**
  `FeePlansScreen` (`/club/fees`: the plans and the form; the income type's paragraph, the invoice warning and the opinions' links come
  from the API's `notes`), `FeeRunsScreen` (`/club/fees/runs`: draft a period; RunID 0 = "nothing new"), `FeeRunScreen`
  (`/club/fees/runs/:runID`: the lines, correct / leave out / undo, Osvježite, Odbacite, **Izdajte**), `FeeChargesScreen`
  (`/club/fees/charges`), **`FeeSlipsScreen` (`/club/fees/slips`, task 13: what is missing — no default account / setup —, the counts,
  "Pošaljite neposlane", the batch PDF for printing by period, "Što će platitelji dobiti" = the sample with its barcode and the mail
  in a sandboxed frame, the slips that went out)**, `FeeCardsScreen` (`/club/fees/members`: the members with their state) → **`MemberFeesScreen`**
  (`/club/fees/members/:memberID`: the card, a charge by hand, the rules, an opening balance), `FeeRulesScreen`, `FeeOpeningsScreen`
  (the Excel: check → "Upišite"; `services/feesFileService.ts`). `FeeChargeActions` = the slip's PDF (`fees-charge-slip-<id>`,
  `services/slipsFileService.ts`) / edit / cancel / write off one charge (the reason field blocks OK through `confirmBlocked`); after
  "Izdajte" the run says how many slips went or why none. Članovi got the column "Članarina" (`Owes`), a member's page `MemberFeesPanel` (what the
  role got). **Task 14: the card's `MemberPaymentsPanel` (payments with undo and the cash confirmation's PDF, the credit, and CASH:
  open charges to tick, amount, who paid, day → the confirmation's number).** `testid`s `fees-*`, `member-fees-*`, `members-owes-*`, `fees-slips-*`
  are what `api/bin/e2eTask12ui.sh` / `e2eTask13ui.sh` drive. A header tool has no testid: select it as `.header__tools button[title="…"]`.
- **Izvadci i uplate (task 14; the treasurer and the president; `screens/club/statementsUi.tsx` holds the key maps, `StatementsNav`,
  `LineStatusBadge`; `services/statementsFileService.ts` the upload and the blobs).** `StatementsScreen` (`/club/statements`: the totals,
  "Uvezite izvadak" = the account + the file → the answer (paid with no click / suggested / unmatched), or **the CSV's columns to
  confirm** (header row, a select per column, the guess pre-filled; sent again with `Mapping`); the statements with the balance check and
  the gap badge; the accounts), `StatementScreen` (`/club/statements/:statementID`: the lines by status chips; Prihvatite, Uparite ručno
  (`AssignForm`: a member search + amounts per open charge, none = the default rule), Nije članarina (a type), Zanemarite (a reason),
  Vratite, Poništite (a reason); "Ponovno uparite"; the file as a download), `PaymentsScreen` (`/club/statements/payments`: bank and cash,
  filters, the confirmation's PDF, undo). The API's `Why` keys are spelled in `WHY_KEY`: a new one needs `statements.why.*`. `testid`s
  `statements-*`, `statement-*`, `payments-*`, `payment-*`, `fees-card-cash-*` are what `api/bin/e2eTask14ui.sh` drives.
- **Dužnici i opomene (task 15; the treasurer and the president; `screens/club/dunningUi.tsx` holds the key maps, `DebtorsNav`,
  `StopNotice` -- why nothing goes today, with the link to Izvadci i uplate --, `CandidateBadge` and `PauseButtons`: an end day and a reason
  asked in the confirmation).** `DebtorsScreen` (`/club/debtors`: who owes what, since when, "owes long", the last reminder, the pause with its
  reason, a group filter, the Excel through `services/dunningFileService.ts`), `DunningTodayScreen` (`/club/debtors/today`: the preview of the
  daily step, why each other charge does not go; a day picker only in the code profile), `DunningSentScreen` (`/club/debtors/sent`),
  `DunningSettingsScreen` (`/club/debtors/settings`: the four steps -- on, days, channels, the club's text hr / en with ours as the placeholder,
  one "Spremi" -- and "what payers will get": the alert and the mail in a sandboxed frame). The member card got `MemberDunningPanel` (the pause,
  the reminders that went). `testid`s `debtors-*`, `dunning-*`, `member-dunning-*` are what `api/bin/e2eTask15ui.sh` drives.
- **Blagajna (task 22; the treasurer and the president, Uprava; `screens/club/treasuryUi.tsx` holds the key maps, `TreasuryNav`, `EntryBadges`;
  `services/treasuryFileService.ts` the uploads and blobs).** `TreasuryScreen` (`/club/treasury`: the balances, the below-zero warning, "Novi unos"
  in the header -- cash in / out with a type, or a transfer, with the bill's file --, filters, the table with the running balance),
  `TreasuryEntryScreen` (`/club/treasury/:entryID`: the correction while the month is open, typing a suggested bank expense, storno with a
  reason, the uplatnica / isplatnica PDF, attachments), `TreasuryAccountsScreen` (`/club/treasury/accounts`: the cash box's opening, closing
  a month -- the check, then close --, the closed months, the export CSV / Excel / ZIP), **`TreasuryBooksScreen` (`/club/treasury/books`, task
  23): the year or a period, "Nacrt" while a book's columns are unconfirmed, THE CHECKS (each with a link to where it is put right; never
  blocking), both books' sums and columns, PDF / Excel (`treasuryFileService.bookFile`); a double-entry club gets the sentence why and the
  export buttons.** Our admin's **Sustav** has "Knjige: potvrda knjigovođe" (`adminService.books` / `bookConfirm`, the step-up to confirm). **`components/FiscalNotice`** (the club's
  `tax.FiscalNotice`, PLAN §3.1) sits under every money screen's sub-navigation (Članarine, Izvadci, Dužnici, Blagajna). A statement line
  with its entry links to it. `testid`s `treasury-*` are what `api/bin/e2eTask22ui.sh` drives (`treasury-books-*`, `system-books-*`: `e2eTask23ui.sh`).
- **Kalendar (task 16; the board; `screens/club/CalendarScreen.tsx`, `/club/calendar`)**: the club's month (six weeks, Monday first) from
  `eventsService.clubList`, filtered by group and BY PLACE (when a field is taken); cancelled struck through, a changed occurrence marked *;
  a click opens the occurrence below the month (when, where, the series, the answers from `get`). READ ONLY: events are made in the app.
  Colours are the theme's `--c-*` variables (a literal fallback is unreadable in dark mode). `testid`s `calendar-*` are what
  `api/bin/e2eTask16ui.sh` drives. Postavke kluba got the switch `ManagersEditEvents` (default ON: a team manager writes events as a coach).
- **Evidencija dolazaka (task 17; the president and the secretary; `screens/club/AttendanceScreen.tsx`, `/club/attendance`)**: the period (dates and
  presets: this month, last month, the season) and a group; the numbers per group / kind / player / coach (sessions, hours); the sheets of the
  period; a sheet opened below with its change log and, while the API says `CanWrite`, A CORRECTION PER ROW (status + reason → `save`; the
  secretary's after the coach's 7 days, marked "ispravak nakon 7 dana"); "Izvoz u Excel" (a group needed; `services/attendanceFileService.ts`,
  audited). Sheets are TAKEN in the app. `testid`s `attendance-*` are what `api/bin/e2eTask17ui.sh` drives.
- **Obavijesti (task 19; the president and the secretary; `screens/club/announcementsUi.tsx` holds the key maps, `ViaText`, `AnnouncementMarks`).**
  `ClubAnnouncementsScreen` (`/club/announcements`: every one with opened / recipients / mailed; NOT the platform's `AnnouncementsScreen` at `/announcements`),
  `AnnouncementFormScreen` (`/club/announcements/new`: title, text, files (`services/announcementsFileService.ts`: the multipart send, a file opened
  through an object URL), the audience picker from `options` -- scope chips, sections / groups, the four audiences --, the API's live `preview` (count,
  channels, `SendCode`: why it cannot go), "važno"; `ActionButton` confirms), `AnnouncementScreen` (`/club/announcements/:announcementID`: the marks,
  the old texts, files, **Tko je pročitao** with filters, Ispravite (inline) / Povucite (a reason in the confirmation)). `testid`s `announcements-*`,
  `announcement-*`, `announcement-form-*` are what `api/bin/e2eTask19ui.sh` drives.
- **Uprava (task 20; the president and the secretary; `screens/club/medicalUi.tsx` holds the key maps, `UpravaNav` -- Liječničke svjedodžbe,
  Treneri and Posebna uvjerenja (task 21), Evidencija uvida for the president, Obveze (task 25) --, `MedicalBadge`, `medicalLine` and `MemberMedicalPanel`).**
  `MedicalScreen` (`/club/board`: group and status filters, the counts, the members with the status / exam / due day / "unio roditelj" / no consent,
  the Excel through `services/medicalFileService.ts`; a row opens `MemberMedicalPanel` below: the exams, "Upišite pregled" (date inputs, the
  consent tick for a minor), "Potvrdite s papira", "Obrišite"). `SensitiveLogScreen` (`/club/board/sensitive-log`: the PRESIDENT's log -- the
  people, the rows with what / whose (a name filters by that member) / from where). The member's page has `MemberMedicalPanel closed` ("Prikaži":
  opening it is a logged look). Our admin's club page has `screens/admin/SensitiveCountsPanel.tsx` (counts only). EVERY READ IS LOGGED BY THE
  API: these screens read when somebody asks, never by themselves. `testid`s `medical-*`, `member-medical-*`, `sensitive-log-*`, `uprava-nav-*`
  are what `api/bin/e2eTask20ui.sh` drives.
- **Uprava › Treneri and › Posebna uvjerenja (task 21; `screens/club/coachesUi.tsx`: the key maps, `warningText`, `CoachProfileForm` (only changed
  fields, null empties), `CoachProfilePanel`; `screens/club/backgroundUi.tsx`: `BackgroundBadge`, `backgroundLine`, `BanSummary`,
  `BackgroundPersonPanel`).** `CoachesScreen` (`/club/board/coaches`, the president and the secretary): the counts, THE FOUR WARNINGS per group
  (they block nothing), the coaches' open proposals (Prihvati / Odbij), the coaches table, the groups with minors; a row opens the coach's panel.
  `BackgroundScreen` (`/club/board/background`): **the secretary sees the entry too and gets "Nije pronađeno" + why until the president switches
  it on** (`background-error`, `background-secretary-hint`); the president: counts, the active bans, who needs a check, "Dodajte osobu" (search
  the club's accounts, a kind), a row opens `BackgroundPersonPanel` -- the checks (consent / requested / issued + "uredno" / an earlier next check;
  delete), the bans with their steps (done / n/a / reopen) and the lift (a reason from the list), "Upiši zabranu rada s djecom" (the president;
  a confirmation): **EVERY WRITE IS `ActionButton reauth`** (the API's step-up). `UpravaNav` has both. Postavke kluba: `BackgroundMonths`, and
  the settings panel saves through `ActionButton reauth` when `SecretarySeesBackground` changed (`clubsService.update`'s proof). The president's
  Evidencija uvida words background rows (`BG_ACTION_KEY`, `BG_CONTEXT_KEY`) and shows a person subject as plain text (MemberID null). `testid`s
  `coaches-*`, `coach-panel*`, `coach-form-*`, `background-*` are what `api/bin/e2eTask21ui.sh` drives.
- **Ankete i odluke (task 24; the president and the secretary; `screens/club/glasUi.tsx` holds the key maps, `GlasNav` -- Ankete | Knjiga odluka --,
  `PollNotice` (THE ADVISORY NOTICE), `PollStateBadge`, `replacedWords` / `replacesWords`; `services/glasFileService.ts` the multipart entry, a scan
  added, the blobs and the downloads).** `PollsScreen` (`/club/polls`: every poll of the club with "answered n / m"), `PollFormScreen` (`/club/polls/new`:
  the question, 2..10 options, one / several, named / anonymous, results after answering / closing, the closing time, the announcements' audience
  picker and the API's `preview` -- one per account, pratnja left out), `PollScreen` (`/club/polls/:pollID`: the results with bars, who chose what for a
  named poll, Zatvorite anketu, the Excel, "Upišite odluku" with this poll), `DecisionsScreen` (`/club/polls/decisions`: year chips, search, the register
  with "zamijenjena odlukom …", PDF / Excel), `DecisionFormScreen` (`/club/polls/decisions/new[?replaces=&kind=][?poll=]`: body, day, session, title,
  text, who sees it, the advising poll, scans; with `replaces` the correction / repeal), `DecisionScreen` (`/club/polls/decisions/:decisionID`: both
  links, the scans, "Dodajte sken", Ispravite / Stavite izvan snage -- never an edit). `testid`s `polls-*`, `poll-*`, `poll-form-*`, `decisions-*`,
  `decision-*`, `decision-form-*`, `glas-nav-*` are what `api/bin/e2eTask24ui.sh` drives.
- **Glasanja (task 80, `../docs/PLAN.md` §4.25; every board role reads, the API decides who acts; `screens/club/votesUi.tsx` holds the key
  maps, `VotesNav` -- Glasanja | Statut --, `VoteNoticeBox` (THE NOTICE: binding or "Savjetovanje, nije odluka kluba"); `services/votesFileService.ts`
  the roll's PDF).** `VotesScreen` (`/club/votes`: the list, Raspiši glasanje with Pregled then Raspiši asking with the roll's counts), `StatuteScreen`
  (`/club/votes/statute`: the rules in force, the draft with Potvrdi / Vrati, the president's form with every rule's article, the bodies' members, the
  versions), `VoteScreen` (`/club/votes/:voteID`: the notice first, the rules, Popis birača (PDF), the roll with Oduzmi pravo / Daj pravo per row, an
  `AddedLater` row marked, the objections with Prihvati / Odbij, the corrections' log, Otkaži glasanje). `testid`s `votes-*`, `vote-*`.
  **Task 82 (§4.27)**: `SessionNewScreen` (`/club/votes/sessions/new`, `?repeatOf=`: Sazovi sjednicu -- the body, the agenda's editor, Pregled
  with the statute's rules, Sazovi asking) and `SessionScreen` (`/club/votes/sessions/:voteID`, THE DESK, read every 5 s while open: the
  officers, Otvori sjednicu, Prisutnost i kvorum, the card's code, attendance by hand, Punomoći with the paper, Čekaj sniženi kvorum, Odgodi,
  Otvori glasanje / the repeat, the paper -- a ballot by two people or a secret round's totals --, Papir je gotov, Završi, Zapisnik with the
  draft, the PDF, the scan, Zaključaj, the county office's list with Predano); a session's row in Glasanja opens it. `testid`s `session-*`.
- **Volonteri (task 83, `../docs/PLAN.md` §4.28; klub only, the president, the secretary and the treasurer; `screens/club/volunteersUi.tsx` the
  tabs Akcije i volonteri | Godišnje izvješće, the badges, the contract's and the age rule's notes; `services/volunteersFileService.ts` the contract's
  PDF, its upload and opening, the confirmation's PDF, the report's CSV).** `VolunteersScreen` (`/club/volunteers`: the year, the actions, Zahtjevi za
  potvrdu, the people, Dodaj volontera -- a member, an account, a person from outside), `VolunteerActionFormScreen` (`/club/volunteers/actions/new`,
  `…/:actionID/edit`: Što zakon traži, why Stvori akciju is off), `VolunteerActionScreen` (`/club/volunteers/actions/:actionID`: Zatvori / Ponovno
  otvori / Otkaži with a reason; Prijave with Dob i uvjerenje, Ugovor -- Preuzmi ugovor (PDF), Učitaj potpisani ugovor --, Prihvati / Odbij / Ukloni
  s akcije; Dodaj na akciju; Sati with the 38-hour warning; costs), `VolunteerScreen` (`/club/volunteers/people/:volunteerID`: the data, a minor's
  paper consent, Naknade troškova -- Isplati trošak iz blagajne, Poveži a bank expense; the money roles only --, Potvrde o volontiranju) and
  `VolunteersReportScreen` (`/club/volunteers/report`: Kopiraj per line, Kopiraj sve, Preuzmi CSV, "Aplikacija izvješće ne šalje", what was not
  counted). `testid`s `volunteers-*`, `volunteer-*`.
- **Pregled and Obveze (task 25).** `OverviewScreen` (`/club/overview`, the board's landing): `homeService.today(club, true)` -- the parts my roles
  got (a part not sent is not drawn), links to where each is handled; read on open. `ObligationsScreen` (`/club/board/obligations`; `UpravaNav` for
  the president / secretary): filter chips, "Osvježite", one `Panel` per kind with the law's link, each line with its due day ("kasni"), where it
  is put right (`OBLIGATION_FIX`), Obavljeno / Odbacite (`ActionButton` confirm with the reason select and the note -- hidden for a sensitive
  line; `confirmBlocked` until there is a why) / Vratite. READ ON OPEN AND "Osvježite" ONLY (a logged look). `testid`s `overview-*`,
  `obligations-*`, `obligation-*`, `uprava-nav-obligations` are what `api/bin/e2eTask25ui.sh` drives.
- `StructureScreen.tsx` (`/club/groups`): the season chips, add / edit / make current, the season's groups table
  with add / edit and the coaches editor (the club's coach / team-manager roles, main | assistant; a new coach is
  invited on Uloge), and "Nova sezona": form -> `seasonNewPreview` (groups with shifted years, members from -> to,
  why somebody stays) -> confirmed `seasonNew`. Shared bits are in `membersUi.tsx` (key maps, `formatDay`: use it
  for birth dates, `formatDate` hides years up to 1970). Groups offered anywhere = `IsCurrent === 1 && Active === 1`.
- `ActionButton` takes `testid` (the OK button is `<testid>-ok`); `.formstack` spaces a form's blocks.
- **Korisnici → a user's page** shows the club roles, the children (name and birth year) and, on
  request, every adult of those children with "remove link" (step-up, audited).
- Read-only mode (sidebar) makes every write button inert, for a demo. Idle sign-out after 30 min.
- Gotchas: `Spinner`/`Notice`/`Panel`/`KV`/`Badge`/`Field` are in `components/ui.tsx`;
  `useHeaderTools` publishes the header title and buttons (call it every render, list deps).
  Maintenance is read from `/admin/flags` by Role ≤ 1 and from the public `/check/version` by a
  club's board. The bundle is ~700 kB (both languages are bundled); the I18n screen is the one
  lazy chunk. The club list (`/clubs/admin/list`) is not paged: at most 500 rows.

## The site (naTerenuWeb)

For information; nobody signs in (PLAN §2.6). No `AuthProvider`: the few API calls carry a token
from the URL. Deep-imports from the library only, as the console.

| route | what |
|---|---|
| `/` | the landing for club boards: features, how a club starts, questions, **"Prijavite klub"** |
| `/terms`, `/privacy`, `/cookies`, `/dpa` | the legal **drafts** (`LegalPage` with `draft`: "Nacrt"); `/dpa` is the DPA's public summary of **`../docs/legal/DPA-nacrt.md`** (the club signs that one; the same version date, `NOTICE_VERSIONS.dpa`); `/cookies` names every key the app, its web build and the console keep (task 27: a new persisted store or `localStorage` key gets a line there) |
| `/verifyemail/<uuid>`, `/newpassword/<uuid>` | the mailed account links |
| `/invite/<token>` | an invitation (`invitesService`): club role, **a club's claim invitation (`Kind 'member'`: "Klub … vas je povezao s članom Luka H."; a new account says mama / tata / skrbnik when the club's record does not)**, guardian link, a child's own account |
| `/k/<slug>` | **a club's public page** (task 11; `screens/club/ClubPageScreen.tsx`): only what the club switched on, "Upiši se" → the form in the app's web build; off / unknown = "not found" (noindex); never a person |
| `/u/<token>` | **the slip by link** (task 13; `screens/slip/SlipScreen.tsx`): no account; the amount, the due day, the barcode (an inline `<svg>` of the API's path), Kopiraj per value (`navigator.clipboard`), the PDF link, "Podijeli sliku barkoda" (the share sheet with the PNG where the browser can, else a download); a dead link (`slip-state-<state>`) says paid / otkazana / Zamijenjeno / otpisano with the club's name only; unknown = `slip-not-found`; a no-referrer meta |

- **`src/site.ts` holds the name** (`BRAND_NAME`, `BRAND_MARK`), `CONTACT_EMAIL`, `STORES` and
  `CLUB_REQUEST_PATH`, all placeholders, and **has no imports** (`vite.config.ts` reads it). Texts
  say **`{{brand}}`**, never the name (`i18n.ts` `defaultVariables`); phrase Croatian so the name
  is not declined ("u aplikaciji {{brand}}"). `index.html` says `%BRAND%` and `%SITE_URL%`. What
  needs the config is `src/links.ts` (`deepLink`, `appWebLink`, `clubRequestLink`).
- "Prijavite klub" (hero and contact) links to **`/prijava-kluba` in the app's web build**
  (`CLUB_REQUEST_PATH`, task 07); null would make it a mailto again.
- **"Prijava za upravu kluba"** (task 76; EN "Club board sign-in", `web.nav.klubLogin`) is the header's last link
  (`site-klub-login`, outlined) and a line of the footer's "Za klubove" (`site-footer-klub-login`): `klubLink()` =
  `config.klubUrl`, the clubs' console of the profile (dev's site → `klub.dev.naterenu.app`; the code profile the page's host
  with klub's port, 5975, or 4976 when the site is its own preview on 4974). **The site never links our admin's console**
  (`__tests__/klubRelease.test.ts` fails on an admin host or its ports in the site's sources and texts).
- Club pages are public but not in the sitemap (`vite.config.ts` has a fixed list). `/u/<token>` (task 13) is a token path
  everywhere (noindex); its texts are `web.slip.*` (the states under `web.slip.state.<state>`).
- **A new token path** goes in three places: `TOKEN_PATHS` and `robots.txt` in `vite.config.ts`,
  the `RewriteRule` in `public/.htaccess`, and `useSiteMeta(..., { noindex: true })` on the page
  (with a title that names no club, child or person).
- `/invite/<token>`: `InvitePublic.Kind` decides what is shown; unknown, used, revoked and expired
  are one state (117101); `Blocked` / 117003 / 117004 is "the club can't take it now";
  `EmailHasAccount` shows "sign in" with no form. Keys for roles, relations and levels are spelled
  out in maps so the code scan sees them.
- Legal texts are `web.<doc>.<section>.{h, body, points[]}`; a screen's `SECTIONS` must match the
  keys. hr is bundled, en is a chunk; the language is `?lang=`, then the saved choice
  (`naterenuweb_lang`), then the browser's.
- Checks after a change: `npm run typecheck`, `npm run build:dev` (no `react-native` in
  `dist/assets`, `dist/.htaccess`, `dist/.well-known/`), `bin/CheckI18nKeys.sh --all`,
  `bin/CheckLegalVersions.sh`, `../api/bin/e2eTask04.sh`. In the code profile the API client logs
  an expected refusal (`[ApiClient] HTTP 406`) to the console: not an error.
- `appLinks.json`: the Team ID NXRVYNS26A (2026-12-09) and placeholder fingerprints for `/invite/*`; the app reads the same
  ids for the app host's `/k/*` and `/p/*` (`naTerenuApp/appLinks.js`, PLAN §1.5).

## The app (naTerenuApp, task 05)

weAndMe's Expo app by way of mojaRunda's port: without the family organiser, the modules, plans,
store billing (`expo-iap`) and weAndMe's calendar (messages came back in task 18, on the club); with push as naRedu restored it, two modes
and "Moja djeca" (PLAN §2.3, §3.2). **Navigation (Zustand, not expo-router), providers,
`ScreenHeader`, `SwipeBackWrapper`, the version gate, maintenance and offline mode are weAndMe's,
unchanged** (`ScreenHeader` until task 47: since then weAndMe's task 52's, and since task 66 with only the glyph kind,
"The frame"). Signed out the app is the sign-in screen, except the club's sign-up form (see The
app on the web).

```bash
cd src/naTerenuApp && pnpm install      # Expo packages: npx expo install <pkg>
npm run start          # dev client, coding profile, Metro on 8095 (start:dev / start:prod)
npm run web            # the same app in a browser on 8095 (Metro, hot reload)
npm run build:web      # the web BUILD, coding profile -> dist/ (build:dev:web, build:prod:web)
npm run preview:web    # dist/ on 4975, served like Apache will (preview:web:lan for a phone)
npm run typecheck      # tsc (also checks ../library)
npm run bundle:ios     # the iOS JS bundle (expo export) -> /tmp/naterenu-ios-bundle: the "it builds" check
npm run ios            # prebuild + run (native; the dev client needs a rebuild after a native package)
EXPO_PUBLIC_APP_ENV=development npx expo config --json   # what a profile resolves to
npm run update:dev -- "…"      # EAS Update to the dev channel (update:prod), the message last: stops at once in scripts/require-eas-update.js while the project's id is empty
node scripts/require-eas-update.js development   # the guard alone: exit 1 + why (no project), 0 + the project, URL and version; 2 without an env
EXPO_PUBLIC_APP_ENV=development npx expo-updates runtimeversion:resolve --platform ios   # the fingerprint (null while no project)
bash ../../../api/bin/e2eTask05.sh   # the app in headless Chrome (35 checks; the API and `npm run web` running)
bash ../../../api/bin/e2eTask06.sh   # the web build in headless Chrome (35 checks; the API, the site's `npm run dev` and the preview running)
```

| profile (`EXPO_PUBLIC_APP_ENV`) | name | bundle id / package | scheme | API | push |
|---|---|---|---|---|---|
| `coding` (default) | Na Terenu Code | `com.staronaut.naterenu.code` | `naterenucode` | the Mac, :5190 (LAN host worked out) | only with `PUSH=1` (opt-in; the team NXRVYNS26A is paid, so it can sign it) |
| `development` | Na Terenu Dev | `com.staronaut.naterenu.dev` | `naterenudev` | `api.dev.naterenu.app` | yes |
| `production` | Na Terenu | `com.staronaut.naterenu` | `naterenu` | `api.naterenu.app` | yes |

**EAS (task 28): one EAS project per environment, in `app.config.js` `EAS_PROJECTS`** (`dev` slug `naterenu-app-dev`,
`prod` slug `naterenu-app`; the project follows the bundle id: `.dev` and `.code` = dev). **Both ids are EMPTY** -- creating
them is the owner's (`EXPO_PUBLIC_APP_ENV=<env> npx eas init`, then the id into the table by hand: eas-cli cannot write a
dynamic config; `../PUBLISHNEWdev.md` C) -- so today no variant has a projectId (no push token) or EAS Update. **EAS
Update** (`expo-updates`): a variant gets the fingerprint runtime and `https://u.expo.dev/<its id>` ONLY under the exact env
names development / dev / production / prod AND with its id filled in; everything else `updates.enabled false`, no URL;
prod never the dev project. `fingerprint.config.js` = the defaults minus the version strings (it also hashes every
`package.json` script: task 35's `test` moved it). `hooks/useOtaUpdateCheck` (App.tsx; its timing rules `utils/otaCheck.ts`) checks at launch / foreground (30 min), downloads, and the update runs at the next cold start; never on web, in
`__DEV__`, in offline mode or before its flag is read. Postavke › O aplikaciji › Verzija shows `<version> · <8 characters of
the update id>`. **Task 37 (weAndMe's tasks 27 and 28): the updates block and the ready bar** -- see "Over-the-air updates in the app"
below. Never `eas update:configure`, never a bare `eas update` / `eas submit` (the scripts set `EXPO_PUBLIC_APP_ENV`); an
update never carries a bumped version (the app reads it from the bundle's `app.json`). The version gate's `AppName` is
`naterenu` (native and web).

**Before the first store build (task 34, 2026-11-20; `~/_mycode/_docs/BUILD-SCHEMA.md` §4 and §6, `../docs/PLAN.md` §8
decision 13).** Every one of these is free now and costs a store build (or is impossible) after it, because the
`fingerprint` hashes `eas.json`, the `package.json` scripts and the evaluated app config, and a bundle id never changes:
- **The bundle id is `com.staronaut.naterenu`** (`.dev`, `.code`; the Android package the same string; it was
  `hr.naterenu.app`): `app.config.js` `baseId`, `appLinks.js`, `utils/getTheApp.ts` (the Play link), the site's
  `vite.config.ts` and the API's `hosts.ts` `APP_IDS` -- `../api/src/configs/hosts.spec.ts` holds the five together. The
  domains, the scheme and the EAS slugs did not change.
- **The owner is the Expo team `staronauts-team`**: `app.json` `"owner"` and `EAS_PROJECTS.<env>.owner`, ONE value in two
  places (`app.config.js` throws when they differ), set before `eas init` creates the projects there.
- **The entry point is `index.ts`** (`registerRootComponent(App)`; `"main"` was `node_modules/expo/AppEntry.js`).
  `metro.config.js`'s web fix reads `main` from `package.json`.
- **Every `eas.json` profile names its EAS environment**: `coding` `development`, `development` and `production` both
  **`production`**. That is what eas-cli picks anyway (23.2.0, `resolveSuggestedEnvironmentForBuildProfileConfiguration`:
  `distribution: "store"` → production, a dev client → development, else preview), and an update must be bundled with
  the build's environment: so `update:dev` passes `--environment production` too (it passed `development` until task 34,
  which no store build used). `submit.<profile>.ios` holds only `appleTeamId` NXRVYNS26A (the paid team, 2026-12-09): never
  an empty string there, eas-cli refuses the whole file for one. `ascAppId` goes in, once App Store Connect has the record,
  before the first store build (`../PUBLISHNEWdev.md` C step 6).
- **The iOS store profiles pin the build image** (2026-12-09, the parked draft `tasks/tbd/ios-build-with-xcode-27-sdk.md`, done;
  `~/_mycode/_docs/BUILD-SCHEMA.md` §6, eventDrawMe's task 53): `development` and `production` › `ios` › `"image":
  "macos-tahoe-26.6-xcode-27.2"` (the newest Xcode 27 image on Expo's list that day). Without it EAS's `auto` for SDK 57 is
  Xcode 26.6, and App Store Connect warns ITMS-90725 (the iOS 27 SDK required from April 2027). A fixed name, never
  `latest` (it moves); not `coding` (the simulator). **The scene life cycle** the iOS 27 SDK needs is `plugins/withSceneLifecycle`
  (in every variant's `plugins`); never `expo-build-properties` › `ios.enableSceneSupport` as well: both rewrite the same
  AppDelegate. **With Expo SDK 58 drop the `image` lines** (its `auto` is an Xcode 27 image) and the plugin may go.
- **The update scripts** (`update:dev` / `update:prod`) are every public app's: `sync-version`, the guard
  **`scripts/require-eas-update.js <development|production>`** (the shared name; it was `scripts/requireOtaProject.js`,
  and keeps the checks of both: the variant as the argument, the config read through `expo/config` as eas-cli reads it, a
  project id, updates on, THAT project's URL, the fingerprint runtime, an owner; it prints the version the update carries),
  then `eas update --channel <c> --environment production --platform all --clear-cache --input-dir dist-update --message`
  -- the message LAST, so `npm run update:dev -- "text"`. `--input-dir dist-update` stays: `expo export` empties its output
  folder first and the default `dist/` is the web build's.
- Expo packages: on the newest SDK 57 patch and equal to weAndMe's (expo 57.0.33, expo-updates 57.0.28, expo-constants
  57.0.24; `npx expo install --check` clean); the library's `peerDependencies` are the app's versions.

```
index.ts                the entry point (package.json "main"; task 34): registerRootComponent(App)
App.tsx                 providers, the gesture, renderTabScreen / renderNavScreen, sign-in loads, socket events
navigation/appTabs.ts   MOJE_TABS, KLUB_TABS, MOJE_MENU, KLUB_MENU (+ menuFor roles, menuScreen)  <- one row per tab / ☰ row, with its `path` and `screen` (utils/menuView.ts places the rows); an optional `feature` (task 69: utils/featureGate.ts)
navigation/webRoutes.ts THE route table; webHistory.ts keeps the address bar and the browser's history in step
navigation/types.ts     TabName ("Moje" home|schedule|messages|you; "Klub" today|groups|clubMessages|you); ScreenNavigationProps (task 45: what AppContent hands every tab)
stores/                 useAppNavigationStore (NavScreen, PUBLIC_SCREENS, authView), useSignupDraftStore, useAppModeStore (moje|klub, this device), useClubsStore (GET /clubs,
                        `cache-clubs`), usePersonsStore (me, children, received invitations, Home's pick; `cache-persons`), …
hooks/                  useClubs (loadMine, enterKlub(open), switchClub(id, open), leaveKlub(open): the mode here, AppContent's openMode the rest), usePersons (loadPersons), useFooterTabs,
                        useAppLinks, usePushTokenRegistration, useNotificationPolling, useVersionGate, useOtaUpdateCheck (task 28),
                        useAppUpdates (task 37: expo-updates' one loader, the check / restart state), useOnTopAgain (task 40: a quiet re-read on the way back),
                        useSizes (task 46: the blocks' heights, gap and floored fonts at the Size step; useHeaderSizes: the headers', task 47)
screens/                Home (Početna), You (☰ Izbornik, both modes), Children ("Moja djeca"),
                        Clubs (my clubs = the switcher; task 25: "Pridruži se drugom klubu" = a club's /k/<slug> or slug -> its form),
                        Alerts, Profile, Settings (+ AccountCard),
                        About (O aplikaciji Na Terenu + WhatsNewScreen = NOVOSTI + UpdatesRow, task 39), Help,
                        Size (Postavke › Prikaz › Veličina: Koliko veliko?, task 46), WhatIs (Što je ovo?, task 46, public),
                        PersonPick (Početna's Za koga?, task 48),
                        SignIn (the `auth` screen), Signup (/k/<slug>/upis: Upis u klub, one question per screen, task 61), Claim (/p/<code>: the claim by code, task 10)
components/             KlubBar (the active club under the header), ScreenHeader, SwipeBackWrapper, GetAppBar,
                        UpdateReadyBar (task 37, drawn by AppFooterNav), …;
                        the one-hand blocks (task 46): Tile, Row, BottomButton, RoundButton, Segment, Stepper, DateStep, TimeStep,
                        Choice, MoreGroup, Facts, PageAnswer, WhatIsRow, Ask, Page; PollNotice (task 57: the poll's notice, word for word);
                        CopyRow (task 58: a value to copy, the whole row copies: Uplatnica's five, Podaci za uplatu's)
utils/                  labels (the i18n keys of roles, relations, levels, club statuses), birthDate, appLinks, getTheApp, clearAllAppData;
                        the pure plumbing with its tests (task 35, "Tests"): versionGate, otaCheck, clubMode, attendanceOutbox, deviceLanguage (+ phoneLocales{.native,}.ts, task 36),
                        updateStatus + updateRun (task 37), settingsView (task 39: Postavke' and About's order, the account card;
                        task 65: the levels over Postavke, Obriši račun's steps, the unsent count, Dopuštenja' words),
                        navLayers (task 40, weAndMe's: the stack's layers, "The stack: every screen stays mounted"),
                        tone, stepper, dateStep, whatIsView (task 46: the blocks' rules), wideLayout (task 47: the wide window's column),
                        homeTiles (task 48: Početna's tiles and Za koga), menuView (task 48: Izbornik's rows per role),
                        rsvpView (task 49: Dolazim · Ne dolazim, the answer line), eventView (task 49: Termin's parts, the cancel's scope),
                        todayView (task 50: Danas' answer, tiles and Što čeka upravu; Termini's tiles),
                        sheetView (task 51: the attendance sheet's rows, counts, statuses, buttons' rows, banner, facts; Dolasci' answer, rows, numbers),
                        rosterView (task 52: the roster's dots and their words, the member's rows, Grupe's and Članovi' words),
                        pollView, pollFormSteps, decisionView (task 57: Anketa and Ankete, Nova anketa's steps and what it sends, Odluke and Odluka),
                        feesView, consentsView (task 58: Članarine i uplate, Uplatnica; Privole, its questions and what Spremite odgovore sends),
                        childrenView, membershipView, medicalView (task 59: Moja djeca and its two forms' bodies; Članstvo's rows, its correction and
                        Popis članova; the medical block's actions, its steps and what Spremi sends)
                        clubsView, claimView, clubRequestView (task 60: Moji klubovi' tiles and rows, the invitation's page and its call, my
                        sign-up requests; the claim's steps and its call; Prijava kluba's steps and what Pošalji zahtjev sends)
                        signupSteps (task 61: Upis u klub's steps, each step's problem, the summary, the draft's shape and migration, what is sent)
                        cashView, debtorsView, treasuryView (task 62: Naplata u gotovini's words and what Upiši uplatu sends; Dužnici' answer,
                        stop and rows per view; Blagajna's answer, quick entry and what Spremite unos sends, the last entries)
                        medicalListView, obligationsView, safeguardingView, signupsView, backgroundMineView, concernView (task 63: the
                        board's records -- Liječničke svjedodžbe's filters and rows and when a choice reads; Obveze' lines, a line's page,
                        the buttons' conditions and what is sent; Zaštita djece's lists per person and the decisions' minimums; Upisi'
                        rows, a request's Facts, its groups and checks; Posebno uvjerenje's lines and the local look time; the concern's
                        club, receiver and minimum)
                        alertTarget, alertsView, profileView, helpView (task 64: where an alert opens -- one table for a push and
                        Obavijesti' Otvori --; Obavijesti' rows, states, badge and levels; Profil's answer, facts, what each Spremi
                        sends, the devices; Pomoć's search, rows and the article's parts)
stylesheets/            shared.ts (the palettes, held by palettesBefore.json), sizes.ts (task 46: the one-hand sizes, FONT_SCALES; screenStyles.ts went in task 66)
environment/            configEnv.{code,dev,prod}.ts, configEnv.ts (the pick), localApi.ts (the pick's rule + the code profile's API address, pure)
appLinks.js  public/ (index.html, .htaccess)  scripts/ (postWebExport, previewWeb, require-eas-update, sync-version)  bin/ (the server-side deploy of the web build)
```

- **"Moje" mode** (everyone): **Početna · Raspored · Poruke · ☰ Izbornik**. **Početna since task 48** (`screens/HomeScreen`,
  docs/LAYOUT-ONE-HAND.md §2 "Početna"; one hand: the blocks of task 46 on a `Page`): the greeting (`home-greeting`, always there:
  the e2e scripts' "Početna is here"), then **Za koga** -- the pick of people ("Svi · Luka · Ja": my children as a guardian or a
  helper, and me; the pick is `usePersonsStore.selected`, which tasks 12, 16, 19, 20 and 24 filter by): a `Segment` with exactly
  three choices (one child; `home-people` around it, its parts `person-chip-<all|PersonID|me>`, the note "Prikazano: …" under it
  `home-for`), a `Row` "Za: Svi · Osoba: 3" (`home-people`, inside `home-for`) opening **`screens/PersonPickScreen`** (NavScreen
  `personPick`, Za koga?: `Choice`s `person-chip-*` in `person-pick-choices`, a tap picks and pops; no web address) with more,
  nothing without a child (`utils/homeTiles.ts` `personPickView`). Then **at most five tiles** (`homeTiles`): the notices while
  needed -- **Uvjeti** (`home-consent`), **Obavijest** (`home-platform-announcement`), **Nova verzija** (`home-update`, phones:
  `UpdateAvailableCard.tsx`' `useUpdateView`, `UpdateTile`, `UpdatePage`), **Poziv kluba** (`home-club-invite-<id>`, one per
  invitation; since task 60 its page is the invitation's own, `components/ClubInvites` `ClubInvitePage`), **Čeka vas poziv** (`home-invites` -> Moja djeca) --, each
  opening its page as an **inner level** of Početna (`SwipeBackWrapper` around the whole tab; the level's view has
  `onAccessibilityEscape`); then THE NEXT OCCURRENCE (16; `home-events` around the occurrence tiles, at most two:
  `event-<E>-<D>-<M>` with its tile `…-open` -> Termin, the day "DANAS" / "SUTRA" / the weekday, the time, "⚽ Trening U11 ·
  Luka: dolazi" and the person's stripe, **Dolazim · Ne dolazim** under it: `components/RsvpButtons placement="inCard"`,
  `…-rsvp-yes` / `-no`, Ne dolazim with a needed reason opens **Zašto ne dolazi?**, a page of Početna (task 49); a third occurrence a row, then
  **Cijeli raspored** `home-events-all`), **Za platiti** per member with something open (12; `home-fees-<m>` -> that member's
  Članarine; "Sve je podmireno." is no tile), **Treba vas** (20, 25: the warnings, medical and consents, own / full guardian only:
  one warning's tile opens its place and carries `home-medical-<m>` / `home-consents-<m>`, more open a page of rows with those
  testIDs, the tile `home-warnings`), **Klub** ("Klub: NK Primjer", `home-klub-switch`, enterKlub; a spinner, off offline with its
  line), **Imam kod** (`home-claim`, the pick has no club); what does not fit is a row (an occurrence among the occurrences, the
  rest under Više). Then the rows: the unopened announcements (19, below; `home-announcements`, `home-ann-<id>`, an important one
  first with "Važno", at most four; `home-announcements-all`) and the OPEN POLLS (24, below; `home-polls`, the notice, `home-poll-<id>`,
  at most three; `home-polls-all`); **Više**: Klubovi i članstva (`home-clubs` -> its page of `home-membership-<id>`), Sve o
  djetetu: Luka (`home-child-page` -> Moja djeca › the child, which starts with **`components/ChildOverview`**: `GET
  /persons/:id/overview`, per club the next events with RSVP, the attendance, and for a guardian the fee / card, the medical date,
  the consents; a helper's says what pratnja sees; since task 59 a tile per club `child-overview-<member>-open` → the club's page
  `child-overview-<member>`, "Moja djeca" below), Moja djeca with no child (`home-open-children`);
  **Što je ovo?** (`home-what-is`: the pick's note, the no-child text, the helper's note). For a child I only help with, fees,
  warnings and polls are not listed (the API sends none). **Since task 25 these parts are ONE CALL** (`GET /home/mine` ->
  `stores/useHomeStore` via `hooks/useHome`: with the memberships at sign-in / foreground, on the socket's events / fees /
  announcements / polls / persons changes and `club:changed` for them, after an RSVP on Početna; filtered by `forPick`): task 48
  added no call and no medical read. **Raspored is built (task 16, below)**; **Poruke is built (task 18, "Chat in the app"
  below)**. ☰ Izbornik since task 48 (`screens/YouScreen`, `utils/menuView.ts`): the account tile (`menu-profile` -> Profil; the
  header's 👤 went, ❓ ⚙️ stay), the mode tile with a club role (below), the rows Moja djeca ("Poziva: n"), Moji klubovi,
  **Članarine i uplate** (task 12), Obavijesti ("Nepročitano: n"), Pomoć, Postavke, **Prijavi zabrinutost** (task 18), and under
  **Više** **Privole**, **Odluke kluba** (task 24), **Posebno uvjerenje**, **Prijava kluba**; each row `menu-<key>`. "Moje" never has
  an active club.
- **Profil, Obavijesti, Pomoć (task 64, one hand; `docs/LAYOUT-ONE-HAND.md` §2, A.34–A.36; everyone signed in, Pomoć offline too).**
  **Profil** (`screens/ProfileScreen`, `profile`, `/profil`; its rules `utils/profileView.ts`, every page an inner level, nested): the
  answer (`profile-answer`: the name, "Djeca: 2"), the photo a `Tile` (`profile-photo`, off offline and before the profile is read) →
  Fotografija profila (`profile-photo-page`: `profile-photo-take`, `-choose`, `-remove` → `profile-photo-remove-ask` / `-ok` / `-no`,
  Odustani `profile-photo-cancel` at the bottom), the notice in its tone (`profile-notice`), `Facts` (`profile-facts`: E-pošta, Član od,
  Broj računa, Jezik in Postavke' words; `profile-fact-*`), my roles per club (`profile-clubs`, `profile-club-<id>`; `profile-clubs-none`),
  rows Ime i prezime (`profile-name-row` → `profile-name-page`: `profile-name`, `profile-surname`, `profile-name-save`, `profile-name-error`)
  and Telefon (`profile-phone-row` → `profile-phone-page`: `profile-phone`, `profile-phone-save`, `profile-phone-kept`, `-error`), both
  off offline; Promijeni lozinku (`profile-password-row` → `profile-password-page`: `profile-password-current|new|again`, `-save`, `-error`;
  off offline with `profile-offline`); Više › Prijavljeni uređaji (n) (`profile-devices-row`, not offline; a failed read its retry) →
  `profile-devices-page` (this device a fact `profile-device-this`, another a row `profile-device-<id>` → `profile-device-ask` / `-ok` /
  `-no`; `profile-devices-others` → `profile-others-ask` / `-ok` / `-no`); Što je ovo? (`profile-what-is`). **Each Spremi sends the old
  form's body** (`nameBody`, `phoneBody`); **an empty phone still means "unchanged"**: the API's `UserUpdateProfile` keeps the number
  (`../ORDERTODO.md` › 57), and the page says so. **Obavijesti** (`screens/AlertsScreen`, `alerts`, `/obavijesti`; `utils/alertsView.ts`):
  `alerts-screen`; each alert a `Row` (`alert-row-<id>`, "Novo" in words) with the swipe's shortcuts behind it (`alert-swipe-read-<id>`,
  `alert-swipe-delete-<id>`: Pročitano at once, Obriši to the question; the slide reads Reduce Motion) → the alert's page
  (`alert-page-<id>`: `alert-answer`, `alert-text`, Otvori `alert-open` -- **`utils/alertTarget.ts`, the push's own table**, handed in as
  `onOpenAlertTarget` --, `alert-mark-read`, Više › `alert-delete` → `alert-delete-ask` / `-ok` / `-no`); Označi sve pročitanim
  `alerts-read-all` at the bottom; `alerts-error` (a retry; the unread count is set only from a read list), `alerts-empty`.
  **Pomoć** (`screens/HelpScreen`, `help`, `/pomoc`; `utils/helpView.ts`): the index `help-screen` (`help-search` 50 pt with
  `help-search-clear`, `help-search-line`, `help-group-<g>`, `help-article-<id>` rows with "Pročitano", `help-what-is`) and an article
  `help-page-<id>` ("Pomoć" in the bar, its title on the page `help-article-title`; `help-steps`, `help-tips`, `help-see-also-<id>`, `help-feedback-no|yes` as `Choice half`, `help-feedback-thanks`,
  `help-feedback-sorry`, `help-feedback-email` ↗); the read marks and answers stay `stores/useHelpStore` (this phone's).
- **Prijava kluba** (`screens/ClubRequestScreen`, `/prijava-kluba`, task 07; PLAN §3.1 steps 1–3):
  the OIB (check digit checked before the call) → the lookup fills the name, address, RNO number
  and legal form, or says "not in the register: type it" → the tax profile with what it switches
  (`taxSwitches`) → my role (the president's e-mail when I am not) → "Pošalji zahtjev"; under it
  my requests with their status and the refusal's reason. It needs an account (not a public
  screen), so its form is component state. The alert `club_request_approved` opens my clubs,
  `club_request_refused` this screen. `testID`s `cr-*` are what `e2eTask07ui.sh` drives. **Task 60 rebuilt it for one hand**
  (A.27 items 257–262; its rules **`utils/clubRequestView.ts`**, every step an inner level over the first screen, nested): the first
  screen (`club-request-screen`) asks **OIB kluba** (`cr-oib`, the hint under it, **Potraži** `cr-find` the bottom button, a refusal
  `cr-error`, after a send `cr-sent`) and lists **Moji zahtjevi** as Rows (`cr-request-<id>`, the status in words in its tone: refused
  bad, approved good; `cr-requests-none`; **a failed read a retry row** `cr-requests-error`: it said "none") → the request's page
  (`cr-request-page`: `cr-status-<id>`, the hint, Razlog; **Otvori Moje klubove** `cr-open-clubs-<id>` its bottom button on an approved
  one); the lead and the waiting note in Što je ovo? (`cr-what-is`). Then ONE QUESTION PER SCREEN (`cr-step-<step>`, **Dalje**
  `cr-next-<step>` off with the step's old refusal as its reason): **the data** (`cr-form`: the register's answer `cr-found`, the legal
  name as the answer, each field a Row `cr-row-<field>` → its typed page `cr-field-<field>` with the input `cr-<field>` and Gotovo
  `cr-field-done-<field>`; **Točno** `cr-next-data`, the name and the postal code checked here) → **Pravni oblik** (`cr-form-<f>`) →
  **U sustavu PDV-a?** (`cr-vat-no|yes`) → **Obveznik poreza na dobit?** (`cr-profit-no|yes`) → **Knjigovodstvo** (`cr-books-<b>`),
  preselected as before, a tap picks without going on, "Porezni profil" over each and **the live note under each** (`cr-switches-<step>`,
  on Knjigovodstvo's `cr-switches`) → **Godina osnivanja** (`cr-founded`, "Obavezno: četiri znamenke" under it: it was required and
  unmarked) → **Vaša uloga u klubu** (`cr-role-<r>`, NONE PRESELECTED: Predsjednik was; a tap goes on) → not the president **Tko je
  predsjednik kluba?** (`cr-presidentEmail`, `cr-presidentName`) → **Napomena** (`cr-note`, "Ne učitavate nikakve dokumente …",
  **Pošalji zahtjev** `cr-send`, a refusal `cr-send-error`). **It sends the old body** (`createBody`; `utils/__tests__/clubRequestView.test.ts`
  holds it to the old screen's on 5 000 random forms).
- **"Klub" mode** (only with a club role in a club that is not closed): the switch **"Klub: NK Primjer"** -- Početna's Klub
  tile and Izbornik's mode tile (`menu-klub-switch` in `mode-card-moje`; since task 48 both tiles, "Način rada: Moje", a spinner
  while it switches, off offline with its line). Footer **Danas · Grupe · Poruke · ☰** in the primary colour, with
  `KlubBar` (the club, my roles, its status when not active) under every header; **Danas is built (task 16; task 25 added what waits for my
  roles, one call GET /clubs/:id/today; task 17 the attendance sheet from Danas; **task 50 rebuilt it for one hand**, "The calendar in the
  app" below: the Evidencija tile opens the sheet at once, the roles' counts are tiles, Moje grupe and Što čeka upravu under Više;
  `components/KlubTodayCards` went)**, **Poruke is built (task 18)**; ☰ also has **Zaštita djece** and
  **Prijavi zabrinutost** (task 18); Grupe is built (below). ☰ lists what my roles there allow (`KLUB_MENU` with
  `roles`, PLAN §2.2) -- since task 25 none is a placeholder: **Obveze** is `screens/KlubObligationsScreen` (`klubObligations`, `/klub/obveze`;
  the board; read on open / pull / "Osvježite" only: a logged look; `klub-obligations-*`, `klub-obligation-<id>-*`) **Task 63 rebuilt it for one hand** (`utils/obligationsView.ts`): Otvorene · Zatvorene · Sve a `Segment` (`klub-obligations-filter-<f>`), the counts the answer (`klub-obligations-counts`), each kind a heading with its source and Propis row (`klub-obligations-kind-<code>`), each line a Row (`klub-obligation-<id>-toggle`) → its page (`-panel`: Facts, Otvorite gdje se to rješava `-fix`, Razlog as Choice `-reason-<r>`, Bilješka a row `-note-row` → typed `-note`, **Odbacite · Obavljeno** at the bottom `-dismiss` / `-done`, off as before and now saying why, Vratite na otvorene `-reopen`), Više › Osvježite (`klub-obligations-refresh`), the intro and the footnote in Što je ovo? --, then Profil, Postavke, Pomoć,
  Obavijesti. **Since task 48** (`utils/menuView.ts`, its test holds every role and mix to today's rows): the account tile, the
  mode tile **Natrag u Moje** ("Način rada: Klub", the club and my roles; `klub-leave` in `mode-card-klub`; works offline), with
  several clubs the row **Promijeni klub** (`klub-change`, off offline), for the board **Otvori konzolu ↗** (`klub-console`,
  `configEnv().web.srvUrl`: the clubs' console, klub, since task 75 -- the code profile the Mac's 5975, `KLUB_PORT` --; the console's line under it); then the team's week first -- Termini, Dolasci, Popis grupe, **Obavijesti
  kluba** (the row "📣 Obavijesti" until task 48, `klubMenu.announce`; KlubAnnouncementsScreen's title too), Ankete, Upisi, Članovi,
  Moj profil trenera --, Obavijesti, Pomoć, Postavke, Prijavi zabrinutost; under **Više** Dužnici, Blagajna, Liječničke
  svjedodžbe, Obveze kluba, Odluke, Zaštita djece; each for exactly its roles, `menu-<key>`. Što je ovo? holds the mode's hint
  and Kako: Način „Klub”.
- **The sign-up form and consents in the app (task 11).** `screens/SignupScreen` (`/k/<slug>/upis`, the one public screen with an address; Što je ovo? over it is public too): the club's
  form from the API with no token; every typed value is in `stores/useSignupDraftStore` (per slug, persisted), `send()` checks
  the form, asks for an account (`onNeedAccount`), sends and clears the draft. A child I am a guardian of is picked; the groups are
  `groupsForBirth`. **Task 61 rebuilt it for one hand** (`docs/LAYOUT-ONE-HAND.md` §2 "Upis u klub", A.22; its rules
  **`utils/signupSteps.ts`**): **one question per screen**, every step an inner level over the first screen, nested, and **THE STEP PATH
  IN THE DRAFT** (`stack`, the steps walked; **the store's version 3**, migrating through `migrateSignupDrafts`: a version-2 draft keeps
  its answers and starts at the first step), so the sign-in that sending opens comes back to the summary with everything kept (the screen
  shows the stored path only as far as the answers have it: `liveStack`). The first screen (`signup-step-who`): the club as the answer
  (`signup-club`: the name, its town), the intro (`signup-intro`), "Niste prijavljeni …" (`signup-signedout`), **Tko se upisuje?** Moje
  dijete · Ja (`signup-who-child|self`, **nothing preselected**: "Moje dijete" was), signed in my requests to this club as Rows
  (`signup-requests`, `signup-request-<id>` → `SignupRequestPage`), Što je ovo? (the lead; `signup-what-is`). Then, as §2: Koje dijete?
  (my full-level children + Drugo dijete, `signup-children`, `signup-child-<id>`, `signup-child-other`, the picked note `signup-picked`) →
  Ime i prezime (`signup-name`, `signup-surname`) → Datum rođenja (`signup-birthDate`; "Ja"'s hint) → Spol (muški · ženski · bez odgovora,
  `signup-sex-m|f|none`) → OIB (`signup-oib`, its hint) → Adresa (`signup-address`, `signup-postalCode`, `signup-city`) → a typed child's
  Djetetu sam (`signup-rel-<r>`) → Željena grupa (`signup-groups`, `signup-group-<id>`, `signup-group-0`, `signup-groups-hint`) → Moj
  telefon (`signup-phone`) → a child's **Drugi roditelj ili skrbnik?** (`signup-contacts`: a Row each `signup-contact-<i>` → its page
  `signup-step-contact-<i>` with `signup-contact-name|email|phone-<i>`, the six relations `signup-contact-rel-<i>-<r>` **with nothing
  chosen** ("tata" was), **Uklonite ovu osobu** a danger Row `signup-contact-remove-<i>`, Gotovo `signup-contact-done-<i>`; a page left
  with nothing typed takes its contact away; **Dodajte drugog roditelja ili skrbnika** a Row `signup-contact-add`, at most three) → each
  of the club's questions (`signup-q-<id>`, `signup-q-<id>-<option>`, `-yes|-no`; a choice tapped again is taken back, as the chip) →
  the notice (`signup-draft` while the texts are drafts, the text `signup-text-notice`, **Potvrđujem** the bottom button
  `signup-notice` -- under the thumb after the text to read --; once confirmed a chosen Row `signup-notice-given` takes it back, as
  the tick did, and the bottom is Dalje) → the rules (the file a Row ↗ `signup-rules-file`, `signup-text-rules`, **Potvrđujem**
  `signup-rules`, `signup-rules-given`) → each optional purpose (its text `signup-text-<p>`, **Ne pristajem · Pristajem** the bottom
  pair `signup-purpose-<p>-no|-yes`, the answer in words `signup-purpose-<p>-answer`: answered, not assumed, as Privole; the switch
  `signup-purpose-<p>` went) → Poruka klubu (`signup-note`) → **the summary** (`signup-summary`: a Row per step `signup-sum-<step>`
  opening it -- its button then says Gotovo and comes back --, a problem in words with "provjerite", "Slanjem potvrđujete …"
  `signup-sign-note`, **Pošaljite zahtjev za upis** / **Prijavite se i pošaljite** `signup-send` at the bottom, a send's failure
  `signup-error`). Every step is `signup-step-<step>` (`q:12` → `q-12`), its Dalje `signup-next-<step>`, **off with the step's problem
  above it** (the old screen said only the first problem, by the button); a Choice goes on by itself. **It sends the old body**
  (`signupBody`). The closed form (`signup-closed`) and the failed load (`signup-failed`, **Pokušajte ponovno** `signup-retry` at the
  bottom) are the answer; the sent page (`signup-sent`; the requests under it, **Upišite još nekoga** `signup-another`, Gotovo
  `signup-done`). `e2eTask11ui.sh` and `e2eTask06.sh` walk the steps. `components/MySignupRequests` (in Moji klubovi and on the form):
  status, the club's question with an answer box, withdraw. **Since task 60 Moji klubovi draws them as Rows** (`signup-request-<id>`: the name, "NK Primjer · U11", the status in words in
  its tone with its day; "klub vas nešto pita" while a question waits for me; `useMySignupRequests`: the same read on open, on top again and
  on the socket's bump, **a failed read a retry row** `signup-requests-load-error`: the card was silent) → **each request's page**
  (`SignupRequestPage`, `signup-request-page-<id>`: the status `signup-request-status-<id>`, Klub još nije odgovorio, the reason
  `signup-request-reason-<id>`, the question `signup-request-question-<id>`, **Vaš odgovor klubu** `signup-request-answer-<id>` with
  **Pošaljite odgovor** `signup-request-answer-send-<id>` at the bottom, **Otvorite članstvo** `signup-request-open-<id>` at the bottom on an
  approved one, **Povucite zahtjev** a danger Row `signup-request-withdraw-<id>` → asking on the page, `-ask` / `-ok` / `-no`); **since task
  61 the form draws them the same way** (the old card went; `useMySignupRequests(reloadKey, enabled)`: the form reads them only signed in,
  as the card was drawn). `e2eTask11ui.sh` opens the father's row before it reads the status and the reason. `screens/ConsentsScreen` (☰ › Više › **Privole**, `/privole`, `/privole/<member>`): the list with what is missing; one member: a switch
  per purpose (sent at once, a new row each time), the texts, the history, and "what is missing" answered; `CanSign` is the API's. **Task 58
  rebuilt it for one hand** (`utils/consentsView.ts`): the list's rows (`consents-member-<m>`, "Nedostaje odgovora: 2" in its tone); a member's
  answer is the name (`consents-member-name`), the read-only reason a card on the page (`consents-cannot-sign`); **Čeka vaš odgovor**
  (`consents-missing`, `CanSign` and something missing) asks **one purpose per screen** -- the first on the page, each next on its own level
  (`consents-ask-page`) --: "Pitanje 1 od 2", the purpose, its text to read (`consents-text-<p>`), **Pristajem · Ne pristajem** as `Choice`s
  (the notice and the rules **Potvrđujem**; `consents-pending-<p>` the question, `consents-pending-<p>-yes|-no` the answers: the switches
  `consents-pending-<p>` went), then the last step (`consents-save-page`: Vaši odgovori as Facts `consents-answers`, **Spremite odgovore**
  `consents-save-missing` at the bottom, off offline and until every purpose is answered, `consents-save-error`) -- it sends **today's call**
  (`missingItems`), an optional "ne" now chosen, never assumed; **Sve privole** (`consents-states`, each `consents-row-<p>`): an optional purpose
  a **switch row** with `CanSign` (`consents-switch-<p>`: the whole row flips it, sent at once; a click in a browser test, no `input` any
  more), every other one a row to its text page (`consents-open-<p>` → `consents-purpose-<p>`), the state in words under the title
  (`consents-state-<p>`); **Više**: Tekstovi privola (`consents-texts` → `consents-texts-page`, a row per text `consents-text-<p>-read` → its page,
  the text `consents-text-<p>-read-body`), Povijest (`consents-history-toggle` → `consents-history`, `consents-history-<p>`), Pravila kluba ↗
  (`consents-rules-file`; on a phone with the form closed its line says why); the lead, the hints and the drafts' note in Što je ovo?
  (`consents-what-is`). `components/ConsentTextBlock` went with task 61 (each consent's text is on its own step of the sign-up form). `stores/useConsentsStore` (whose consents are missing; read with the memberships) feeds the claim's
  success state (and fed Početna's card until task 25: Početna's Treba vas reads `GET /home/mine`'s warnings). `screens/KlubSignupsScreen` ("Klub" ☰ › **Upisi**, `/klub/upisi`, `/klub/upisi/<id>`): the active club's
  requests, approve / ask / refuse. **Task 63 rebuilt it for one hand** (`utils/signupsView.ts`): the list (`klub-signups-screen`):
  Čekaju odluku (n) · Svi a `Segment` (`klub-signups-scope-open|all`), a Row per request (`klub-signup-<id>`), the footnote in Što je ovo?; a
  request (`klub-signup-screen`): the name the answer (`klub-signup-name`), the status in its tone (`klub-signup-status`), `Facts`
  (`klub-signup-facts`, `-contacts`, `-answers`, `klub-signup-consents`, the question with `klub-signup-answer`), for an open one
  (`klub-signup-decide`) **Grupa** a row (`klub-signup-group`) → its Choices (`klub-signup-group-<id>`, "⚠ drugo godište" in words),
  **Odobrite upis** at the bottom (`klub-signup-approve`, off with its reason) asking on the page with the old alert's words
  (`klub-signup-approve-ask`, `-ok`, `-no`), **Više**: Postavite pitanje (`klub-signup-question`) and **Odbijte zahtjev** (`klub-signup-refuse`,
  danger) → the text (`klub-signup-text`) with Odustani · Pošaljite pitanje / Odbijte (`klub-signup-text-cancel`, `klub-signup-text-send`;
  a short text says the old error `klub-signup-error`); an approved one's **Otvorite člana** at the bottom (`klub-signup-member`); the note
  `klub-signup-note`. `e2eTask11ui` reads what was signed as Facts (a purpose and its answer run together in the text). A switch in a browser test is a click on its row (Row's switch kind: `role="switch"`, its state in
  `aria-checked`; the app has no system `Switch` left, whose `[data-testid=X] input` the scripts read until the one-hand steps); a
  multiline field is a `<textarea>`.
- **Fees in the app (task 12).** `screens/FeesScreen` (☰ › **Članarine**, `/clanarine`, `/clanarine/<member>`): the members whose fees I
  may see (`stores/useFeesStore`, read with the memberships in `hooks/useMemberships` and on `club:changed` 'fees') and one member's card:
  what is open with THE DATA TO PAY (the club's name and IBAN, model and reference; selectable text, no copy button yet), the other
  charges, the ledger. **Task 58 rebuilt both for one hand** (`utils/feesView.ts`; ☰ › **Članarine i uplate**, the screen's title too): the
  list a row per member (`fees-member-<m>`: "Otvoreno: 55,00 €" with "dospjelo 20,00 €" in its tone; `fees-open-<m>` / `fees-due-<m>` went
  into the row), the footnote on the page (`fees-footnote`), the lead in Što je ovo? (`fees-what-is`); the member's answer "Ukupno za platiti:
  …" (`fees-balance`) and the state's word (`fees-state`); **each open charge a row** (`fees-plati-<c>` on the row, inside `fees-charge-<c>`;
  `fees-charge-amount-<c>` / `-due-<c>` went into it) → its **Uplatnica** (it has a reference) or its **Podaci za uplatu** level (none:
  `fees-pay-<c>`, the values as `components/CopyRow`s `fees-payee-<c>`, `fees-iban-<c>`, `fees-reference-<c>`, `fees-amount-<c>`); **Više**:
  Ostala terećenja (`fees-earlier-open` → `fees-earlier`, `fees-earlier-<c>`), Uplate (`fees-payments-open` → `fees-payments`, `fees-payment-<p>`,
  a cash one's **Potvrda o uplati (PDF)** a row `fees-payment-pdf-<p>`), Kartica (n) (`fees-card-toggle` → `fees-card`), each a level; the
  pay, payments and card hints in Što je ovo? (the card's corrected: payments show since task 14). The Uplatnica: the answer the amount
  left with "Rok plaćanja" (`slip-amount`; `slip-due` went into it), the head (`slip-head`), the barcode as before, **Podaci za plaćanje**
  five `CopyRow`s (`slip-copy-<key>`, the value `slip-copy-<key>-value`; the whole row copies, "Kopirano" 2 s), "Šifra namjene" and the
  footnote on the page, **Podijeli PDF** the bottom button (`slip-share-pdf`), **Više › Podijeli sliku barkoda** (`slip-share-png`), a dead
  slip's state as the answer (`slip-state-<state>`), the barcode's hint in Što je ovo? (`slip-what-is`). **The slip (task 13; "Plati" until task 58)**: an open charge with a reference (`fees-plati-<charge>`) pushes `screens/SlipScreen`
  (NavScreen `slip`, `/clanarine/<member>/uplatnica/<charge>`): the amount, the due day, `components/SlipBarcode` (react-native-svg, black
  on white, as wide as the app: `appWidthAt`, task 47), Kopiraj per value (`expo-clipboard`; since task 58 the whole `CopyRow`), "Podijeli PDF" / "Podijeli sliku barkoda" (`utils/slipFiles.ts`: the file
  fetched with the session's token into the cache, then `expo-sharing`; `.web.ts`: the share sheet or a download); a dead slip shows its
  state (`slip-state-<state>`). The alert / push `slip_new` (RefID = the member) opens that member's Članarine. Početna shows a **Za platiti**
  tile per member of the pick with something open (task 48; `home-fees-<member>`). "Klub" mode: the roster passes `fees` to `RosterStatusIcons` from the row's `FeeState`
  (or `Owes`); an icon's testID is `roster-icons-<member>-<fees|rsvp|medical>-<ok|warn|bad|none|later>`; the member's page has
  `components/MemberFeesBlock` (the card | Duguje / Ne duguje | one word: what `memberFees` answered); ☰ › Članovi is open to the
  treasurer too. **Task 52**: the member's page reads it (`useMemberFees`, on opening and on `club:changed` 'fees', as before) and shows
  a **Članarine** row with the state's word (`member-fees-open`; the card's balance under it) → the fees' page (an inner level) with the
  block (`member-fees`, `-state`, `-owes`, `-balance`, `-overdue`, `-line-<id>`); a refusal still draws nothing, a failure is a row
  (`member-fees-error`); the hints are the fees page's foot (`member-fees-hint`) and in the member's Što je ovo?. Words and money: `utils/fees.ts`. **Task 14**: the card lists the payments (`fees-payments`, a cash one's
  "Potvrda o uplati (PDF)" through `paymentMineConfirmationPath` + `utils/slipFiles`) and the credit; the API's **`fees:changed`** (my
  own room) re-reads the open card and the memberships ("Plaćeno" at once). "Klub" mode: `MemberFeesBlock` (the card) has **"Naplati
  gotovinu"** (`member-fees-cash`; since task 52 the fees page's bottom button, on the card only: `cashShown`) → `screens/KlubCashScreen` (NavScreen `klubCash`,
  `/klub/clanovi/<id>/gotovina`: open charges as switches, the amount, who paid → the confirmation's number, "Podijeli potvrdu (PDF)"). **Task 62 rebuilt Naplata u gotovini for one hand** (`utils/cashView.ts`): one page with the club bar, the answer "Upisujete: 45,00 €" with the member (`klub-cash-member`), each charge a switch row (`klub-cash-charge-<c>`), **Iznos** a row (`klub-cash-amount-row`; blank = the picked sum) → "Koliko je uplaćeno?" (`klub-cash-amount`, Spremi `klub-cash-amount-done`), **Tko je uplatio** a row (`klub-cash-payer-row`) → typed (`klub-cash-payer`, `klub-cash-payer-done`), **Upiši uplatu · 45,00 €** the bottom button (`klub-cash-send`; off with "Upišite iznos veći od nule …" above it), a send's failure `klub-cash-error`, a failed read a retry row (`klub-cash-load-error`); the done state is the answer (`klub-cash-done`, the good tone) with Gotovo (`klub-cash-close`) · **Podijeli potvrdu (PDF)** (`klub-cash-share`, busy while it shares) and **Upišite još jednu uplatu** (`klub-cash-again`); the footnote in Što je ovo?. The body is the old one.
- **Reminders in the app (task 15).** "Klub" mode ☰ › Više › **Dužnici** (`screens/KlubDebtorsScreen`, NavScreen `klubDebtors`, `/klub/duznici`; the
  treasurer and the president): the API's `debtors` for my role (full: overdue, since, the last reminder, a pause; owes / icon otherwise), the stop
  on top for the board, a group filter; a row opens the member's page. The alert / push **`fee_reminder`** (RefID = the member) opens that member's
  Članarine, as `slip_new` does. The steps, the pauses and the Excel are the console's. **Task 62 rebuilt Dužnici for one hand** (`utils/debtorsView.ts`): the club bar, the answer "Dužnika: 37" with "dospjelo i neplaćeno …" (`klub-debtors-totals`; the line `full` only), **the stop a tile in the problem tone** (`klub-debtors-stop-<stop>`: "Podsjetnici ne idu" · "Nema izvatka") → its page with the old sentence (`klub-debtors-stop-text`), **Grupa: Sve grupe** a row (`klub-debtors-group`, shown where the chips showed) → Koja grupa? (`klub-debtors-group-<id>`, `-0` Sve grupe), each debtor a row (`klub-debtor-<m>`: the groups, the amount `klub-debtor-amount-<m>` in its tone with "duguje" / "duguje dugo", the `full` view's since / last reminder `klub-debtor-last-<m>` / pause lines in its slot; a coach the word, the secretary the names), the footnote in Što je ovo? (`full` only), a failed read a retry row (`klub-debtors-error`). The reads as before.
- **The treasury in the app (task 22).** "Klub" mode ☰ › Više › **Blagajna** (`screens/KlubTreasuryScreen`, NavScreen `klubTreasury`, `/klub/blagajna`;
  the treasurer and the president): the cash box's balance, the below-zero warning, the fiscal notice, A QUICK CASH ENTRY (in / out, the amount,
  a type chip, the description, **the bill's photo** -- `pickPhoto` camera or library, `api.upload` --) -> its uplatnica / isplatnica number
  and "Podijeli (PDF)" (`shareSlipFile`), the last 10 entries. Storno, closing and the export are the console's. **Task 62 rebuilt Blagajna for one hand** (`utils/treasuryView.ts`): the club bar, the balance as the answer (`klub-treasury-balance`), the warnings in their tones (`klub-treasury-negative`, `-suggested`), the fiscal notice word for word (`klub-treasury-fiscal`), **Brzi unos gotovine on the page** (`CanWrite`): Izdatak · Primitak a `Segment` (`klub-treasury-kind-out|in`), Iznos (€) a 50 pt field (`klub-treasury-amount`), Vrsta the active kinds as `Choice half` pairs (`klub-treasury-type-<code>`), Opis and the partner rows (`klub-treasury-description-row`, `-partner-row`) → typed (`klub-treasury-description`, `-partner`, Spremi `-description-done`, `-partner-done`), **Fotografija računa** a row (`klub-treasury-photo-row`) → its page (`klub-treasury-camera`, `-library`, **Ukloni** `-photo-remove`, the picked bill `-photo`; a pick goes back by itself), **Spremite unos** the bottom button (`klub-treasury-save`; off with the old sentence above it; a save's failure `klub-treasury-error`, a failed read `klub-treasury-load-error`); the done state the page's notice (`klub-treasury-done`, scrolled into view) with the share a row busy while it works (`klub-treasury-share`); **Više › Zadnji unosi blagajne** (`klub-treasury-last` → `klub-treasury-rows`, each `klub-treasury-row-<id>` sharing its PDF; the movement's word "u blagajnu" / "iz blagajne"); the footnotes in Što je ovo?. The body and the upload are the old ones; from Danas' Blagajna tile an expense with its kind is 4 taps.
- **The calendar in the app (task 16).** `stores/useScheduleStore` + `hooks/useSchedule` (GET /events/mine, yesterday .. +28 days: at
  sign-in with the memberships, on `events:changed` and `club:changed` 'events'; cleared at a sign-out). **Raspored** (`screens/ScheduleScreen`,
  the tab, `/raspored`; **task 49 rebuilt it for one hand**): Za koga as Početna's (a `Segment` `schedule-person-<key>` with one child,
  a row `schedule-people` → Za koga? with more), **Tjedan · Popis** a `Segment` (`schedule-view-week|list`), Tjedan's answer "Ovaj tjedan" /
  "14.12. – 20.12." (`schedule-week`) and **‹ · Ovaj tjedan · ›** (`schedule-prev`, `schedule-this-week`, `schedule-next`; a week outside the
  store's window is read on demand), the days (`schedule-day-<d>`, "Srijeda, 9. prosinca · danas", an empty day "—"), a failed first read
  (`schedule-failed`) and a failed outside week (`schedule-week-failed`) as "Pokušajte ponovno" rows, Popis (four weeks; its empty state's
  words `schedule-empty`), Što je ovo? (`schedule-what-is`). A COLOUR PER PERSON (`utils/events.ts personColor`, by the person's place among
  mine) ALWAYS WITH THE PERSON'S NAME: **`components/EventCard`** = one occurrence for one person, a `Tile` (`event-<E>-<D>-<M>-open` →
  Termin: "LUKA · NK PRIMJER", the time, "⚽ Trening U11 · Glavni teren · okupljanje u 16:45", the stripe; cancelled the alert tile
  "Otkazano: …" in `…-cancelled`; "Promijenjeno vrijeme ili mjesto" in its tone; the answer line `utils/rsvpView.ts answerLine`, `…-answer`
  once answered; `withDay` puts the day in the label where no heading says it) and under it **`components/RsvpButtons`** (task 49: always
  BottomButton's `inCard` pair, 50 pt, `…-rsvp-yes` / `-no`, `staff` = "Dolazi · Ne dolazi"; Ne dolazim sends at once, or with a reason
  needed opens **Zašto ne dolazi?** (`RsvpReasonPage`, an inner level of the screen it is on: `useRsvpReason()` or the screen's own page
  state; Bolest · Škola · Putujemo `Choice`s that send at once, `…-rsvp-reason-<ill|school|away>`; Drugi razlog typed `…-rsvp-reason`,
  Pošalji: ne dolazi `…-rsvp-send`; the API's sentence on the page). Početna's next occurrences (`home-events`: since task 48 at most two tiles with RsvpButtons'
  pair under each, a third a row). **Danas** (`screens/KlubTodayScreen`
  variant `today`, the "Klub" tab, `/klub`: today .. Sunday, `Mine=1`) and ☰ › **Termini** (variant `list`, `/klub/dogadaji`: four weeks, a
  group filter); **task 50 rebuilt both for one hand** (`utils/todayView.ts`): Danas' answer "Danas: 1 termin" / "Danas nema termina" with
  the next one (`klub-today-answer`); the tiles, at most five, in this order -- **Evidencija** per occurrence whose sheet I may take or that
  has marks (the old chip's rule, `AttCanWrite` / `AttMarked`; "0 od 10", "12 od 14 · nije poslano" in its tone; **the chip's testID
  `klub-event-<e>-<d>-attendance` is on the tile**, one tap to the sheet), **Sljedeći termin** (`klub-today-next`), **Upisi**
  (`klub-today-signups`, PR SE), **Dužnici** (`klub-today-debtors`, PR TR), **Blagajna** "Brzi unos" (`klub-today-treasury`, the roles
  KLUB_MENU gives Blagajna: `onOpenTreasury`), **Obveze kluba** (`klub-today-obligations-open`, the board) -- in `klub-today-cards`, the
  sixth on a row under Više with the same testID; the secretary's debtor count a `Facts` line (`klub-today-debtors`, no target, as before);
  the week's days (`klub-events-day-<d>`) each occurrence ONE `Row` (`klub-event-<e>-<d>`: the time, "⚽ Trening U11 · U11 · Glavni teren",
  "Promijenjeno vrijeme ili mjesto" its line, the counts ✓ · ✗ · ? its value -- `…-counts` went: `e2eTask16ui` reads the row --, "Otkazano: …"
  in its tone); **＋ Novi termin** a row after the week (`klub-event-new`, `my.CanWriteAny`); **Moje grupe** (`klub-today-groups`, C TM:
  `klub-today-group-<g>` "U11 · članova: 12" → the roster); **Više › Što čeka upravu** (`klub-today-waiting` → its page
  `klub-today-waiting-page`, an inner level: `klub-today-requests`, `-proposals`, `-statement` ↗ the console, `-lines`, `-run` (text),
  `klub-today-waiting-obligations`, and a count whose tile did not show because it was 0, with its tile's testID); Što je ovo?
  (`klub-today-what-is`: `events.todayFoot`); a failed read `klub-events-error` as a "Pokušajte ponovno" row; empty `klub-events-empty`.
  Termini: **Grupa: Sve grupe** (`klub-events-group`, more than one group) → **Koja grupa?** (an inner level `klub-events-groups`,
  `Choice`s `klub-events-group-<g>`), the Evidencija tiles of its rows (`klub-events-sheets`), the rows, **＋ Novi termin** the bottom
  button (`klub-event-new`). The same two reads as before (GET /clubs/:id/events; on Danas GET /clubs/:id/today, both on the bump and a
  pull). **`screens/EventScreen`** (`event`, `/termin/<id>/<day>`; without a
  day: the event and my next occurrences of it -- where an alert opens; **task 49 rebuilt it for one hand**, its parts `utils/eventView.ts`):
  the answer (`event-card`, cancelled `event-cancelled`: "Otkazano: …") and `Facts` (`event-facts`: the change, the place, okupljanje,
  Protivnik, the groups, Ponavlja se, "Odgovorite do …" / "Rok za odgovor je prošao", the note), `event-done` the outcome of a write;
  **Dolazi li?** (`event-mine`, `event-mine-<m>-rsvp-*`); Sljedeći termini (`event-upcoming`); for the staff the **Tko dolazi** tile
  (`event-replies-open`) → its page (`event-replies`, `event-counts`, the groups `event-replies-<pending|no|yes>`, `event-reply-<m>` with
  the 🩺 dot and its word, "answer for" `event-staff-<m>-*`); the **Evidencija dolazaka** tile (`event-attendance`); **Više** for a writer:
  Uredi termin (`event-edit`), Otkaži termin (`event-cancel` → Zašto? `event-cancel-form`: `event-cancel-why-<rain|field|coach>` go on,
  Drugi razlog `event-cancel-reason` + Dalje `event-cancel-next` → the question `event-cancel-ask` with Što otkazujete `event-cancel-scope` →
  `event-cancel-scope-<one|following|all>`, Odustani `event-cancel-no`, Otkaži i obavijesti `event-cancel-ok`), Vrati termin (`event-restore`
  → `event-restore-ask`, `-ok` / `-no`), Obriši termin (`event-delete` → `event-delete-ask`, `-ok` / `-no`); Što je ovo? (`event-what-is`).
  Its steps nest as `SwipeBackWrapper` levels (Natrag, the swipe, Android's back, Esc, VoiceOver's Z go back one). **`screens/KlubEventFormScreen`** (`klubEventForm`, `/klub/dogadaji/novi`,
  `/klub/dogadaji/<id>[/<day>]/uredi`): a series asks the scope first ("Samo ovaj" edits time, place, note only); after saving it shows the
  CLASHES (or how many were told) before going back. **Task 53 rebuilt it one question per screen** (`../docs/LAYOUT-ONE-HAND.md` §2
  "The event form and Moj profil trenera"; its rules **`utils/eventFormSteps.ts`**, the body sent = the old form's for the same answers):
  the pages are nested `SwipeBackWrapper` levels; **the walk asks only what has no answer** -- Koja grupa? (`klub-event-form-groups`: the
  groups as chosen rows `klub-event-form-group-<g>`, Dalje `-groups-next`; **skipped with the only group I may write, preselected**),
  Gdje? (`klub-event-form-places`: `Choice`s `klub-event-form-place-<p>` that go on, Drugo mjesto `-place-0` → typed `-place-text`, `-place-ok`)
  -- then **the summary** (`klub-event-form-summary`: the answer `-answer`; rows `-scope-row` (a series' edit), `-groups-row`, `-day-row`,
  `-time-row`, `-place-row`, `-kind-row`, `-title-row`, `-opponent-row` (a match), `-meet-row`, `-note-row`, the switch rows `-repeat`
  and `-rsvp` with `-repeat-days` and `-rsvp-details`; Što je ovo? `-what-is` (the foot, the reminders' hint); **Spremi termin
  `klub-event-form-save` the bottom button**, its check's sentence above it, a failed save `-error` right above it). The summary's
  pages: **Koji dan?** (`DateStep byDay`, `-day-step-minus|plus`, Gotovo `-day-next`; **Drugi dan…** `-day-other` → the typed field
  **`klub-event-form-day`** (D.M.YYYY, the app's placeholder; `-day-ok`)), **U koliko sati?** (two `TimeStep`s by 15 minutes,
  **`klub-event-form-start-minus|plus`, `-end-minus|plus`**, Završava drugi dan `-end-day` → a DateStep `-end-day-step` with Završava isti
  dan `-end-same`, `-end-day-ok`; Gotovo `-time-next`), Vrsta (`-kind-<k>` go back), Naziv (`-title`, `-title-ok`), Protivnik
  (**`klub-event-form-opponent`**, `-opponent-ok`), Okupljanje (`-meet-<m>`), Napomena (`-note`, `-note-ok`), the weekdays (switch rows
  `-wd-<d>`, Do `-until` → `-until-step`, `-until-ok`; `-repeat-ok`), Rok i razlog (`-deadline-<h>`, `-reason-needed`, `-rsvp-ok`). A
  series' edit opens on **Što mijenjate?** (`klub-event-form-scope`, `-scope-<one|following|all>`); another scope after the day / times /
  place / note were edited asks (`Ask` `-scope-ask`, `-scope-ask-ok|no`). **Leaving with answers asks**: the form is a level over an
  empty one (`SwipeBackWrapper parent={null}`; the screen's root paints no background, so the swipe shows the screen under it), whose
  back is `leave` → "Odbaciti termin?" (`Ask` `klub-event-form-leave-ask`, `-leave-no`, `-leave-ok`). A failed load is a retry row
  (`klub-event-form-error`) and **no Spremi**. **Spremljeno** (`klub-event-form-saved`: the answer, the clash card **`klub-event-clashes`**,
  **Promijeni vrijeme ili mjesto** `-change` back to the summary saving the same event; Gotovo `klub-event-form-done`). The top bar's
  Spremi went (its bottom button). `e2eTask16ui` walks these pages (Gdje?, Vrsta, Protivnik, Dan › Drugi dan…, the TimeSteps' +). The roster's `rsvp` icon is fed (`eventsService.groupNext`: ok / bad / warn, grey = not
  on the next event's list); medical is fed by task 20 (below). Alerts `event_cancelled`, `event_changed`,
  `rsvp_reminder` (RefID = the event) open `EventScreen`. Words: `utils/events.ts` (kinds, scopes, who answered, weekdays, quick reasons).
  `testID`s `event-*`, `klub-event-*`, `schedule-*`, `home-events` are what `e2eTask16ui.sh` drives.
- **Attendance in the app (task 17).** **The sheet** (`screens/AttendanceSheetScreen`, NavScreen `attendance`, `/klub/evidencija/<event>/<day>`;
  from Danas' Evidencija tile (task 50; the chip until then) -- shown when `AttCanWrite` or `AttMarked` --, Termini's, the event's Evidencija dolazaka tile on its day (task 49; `event-attendance`), ☰ › Dolasci' rows): the roster with
  each player's RSVP, the 🩺 dot (task 20: read once per opening), **"Svi prisutni"**, then ONE TAP per player (Tu / Kasni / Ispričan / Nema), a reason under an excused
  one, "+ Gost iz druge grupe" (`guests`), the coaches present (☑, the club's other coaches behind a link), the counts, the change log; read only
  with the API's reason when `CanWrite` is 0. **☰ › Evidencija** (the row "Dolasci" today; `screens/KlubAttendanceScreen`, `klubAttendance`, `/klub/evidencija`; the
  president, the secretary and the coaches / team managers, not the treasurer): what is still unsent, the last 7 days' sheets of my groups, the numbers (this month | the season; group chips;
  per group, kind, player -- a player opens their page --, coach). **Task 51 rebuilt both for one hand** (`../docs/LAYOUT-ONE-HAND.md` §2 "The
  attendance sheet and Dolasci"; their rules in **`utils/sheetView.ts`**, pure, `utils/__tests__/sheetView.test.ts`; the outbox, its runner, the
  cache, `useHoldRestart` and the sign-out's count UNCHANGED): **the sheet** on a `Page` -- the answer (`attendance-occurrence`: "⚽ Trening U9" ·
  "Utorak, 8. prosinca · 16:30–17:45 · U9 · Pomoćni teren") with the counts as its line (`attendance-counts`), `Facts` for "Otkazano"
  (`attendance-cancelled`), the read-only reason (`attendance-readonly`) and a coach's "Možete mijenjati do" (`attendance-until`), the offline notice
  (`attendance-offline`), a failed read a retry row (`attendance-error`); the unsent banner (`attendance-unsent`) with **Pošalji sada**
  (`attendance-send-now`) or, on a refusal (`attendance-failed`), **Odbaci** (`attendance-discard`) as 50 pt `inCard` buttons -- **Odbaci asks on
  the page** (an `Ask` level `attendance-discard-ask`: "Odbaciti neposlane dodire?", Odustani `attendance-discard-no` · Odbaci
  `attendance-discard-ok`; it discarded unasked until task 51); each player a card (`attendance-player-<m>`): the name, the RSVP, "više nije na
  popisu", the guest's group, **the 🩺 dot WITH ITS WORD** (`-medical-<icon>`; grey and wordless where the role sees none; the same one read per
  opening), the status in its tone with its word (`-status`, the text exactly as before: "✗ Odsutan", "⏱ Kasni · nije poslano"), then **✓ Tu ·
  Kasni · Ispričan · ✗ Nema** as `BottomButton placement="inCard"` pairs, 50 pt, `gap` apart, one tap each (`-<status>`), **one row of four
  where the four labels fit, else two rows of two** (`statusColumns`: the list's measured width (`onLayout`) inside the card's padding, the Size
  step's factor, the gap, the labels' widths estimated from the system font's glyphs -- a phone is two rows, the wide window's 600 pt column one);
  Ispričan's reason a 50 pt field (`-reason`) with Spremi beside it (`-reason-save`); **✓ Svi prisutni (n) the page's bottom button**
  (`attendance-all`) while anyone is unmarked; **＋ Dodaj gosta iz druge grupe** a row (`attendance-guest-add`) → its inner level
  (`attendance-guest-form`: the search autofocused `attendance-guest-q`, Traži at the bottom `attendance-guest-find`, the hits as rows
  `attendance-guest-<m>`, a tap adds the guest present and goes back; `attendance-guest-msg`); Treneri prisutni (`attendance-coaches`): each
  coach a switch `Row` ("Prisutan" / "Bez oznake" / "Odsutan": the switch kind's `words`; `attendance-coach-<u>`), a read-only sheet's coaches as
  `Facts` (`attendance-coaches-read`), **Ostali treneri kluba (n)** a row (`attendance-coaches-more`); **Više › Promjene evidencije (n)**
  (`attendance-changes-open`, the first-saved line its second line) → its inner level (`attendance-changes-page`; the log as `Facts`,
  `attendance-changes`); Što je ovo? (`attendance-what-is`: the foot, the guest's and the coaches' hints). **Dolasci** (☰ › Dolasci, the title
  still "Evidencija"): the answer (`klub-attendance-answer`: "Nije poslano: n" in its tone, else "Zadnjih 7 dana: n termina"); Nije poslano
  (`klub-attendance-unsent`): each waiting sheet a row (`klub-attendance-unsent-<e>-<d>`; a refused one "Odbijeno") → the sheet, where Odbaci asks
  (Dolasci' red "Odbaci" that discarded unasked went); **Pošalji sada the bottom button** (`klub-attendance-send-now`); Zadnjih 7 dana
  (`klub-attendance-recent`): rows (`klub-attendance-sheet-<e>-<d>`) with "Evidentirano: n od m" / "Evidencija još nije vođena" in its tone on its
  own line under the words; **Više › Brojke dolazaka** (`klub-attendance-numbers`) → its inner level (`klub-attendance-numbers-page`): Ovaj mjesec ·
  Sezona a `Segment` (`klub-attendance-period-<month|season>`), **Grupa: Sve grupe** (`klub-attendance-group`, also while a group is picked) →
  **Koja grupa?** (a nested level, `Choice`s `klub-attendance-group-<g>`), per group and per kind as `Facts` (`klub-attendance-groups`), each player a
  row (`klub-attendance-player-<m>`) → the member, the coaches as `Facts` (`klub-attendance-coaches`); Što je ovo? (`klub-attendance-what-is`).
  A level a page covers is frozen (SwipeBackWrapper): rows that load under Brojke dolazaka draw on the way back (`e2eTask17ui` waits for the
  last 7 days' row before opening it). Both get `onOpenWhatIs` / `onOpenHelp` from AppContent. **`components/AttendanceBlock`**: a player's numbers (this month, the season,
  per kind, the last rows) on the member's page in "Klub" mode (`member-attendance`) and on the membership in "Moje" mode (`membership-attendance`,
  own / guardian / helper: the API answers 117501 for anybody else and the block draws nothing). Task 52: the read is
  `useMemberAttendance` (on opening and on the bump, as before) and the numbers `AttendanceNumbers` (since task 59 the membership draws them
  on its Dolasci page too, `membership-row-attendance` → `membership-attendance`; the card `AttendanceBlock` went); the member's page shows a **Dolasci**
  row (`member-attendance-open`) → its page (`member-attendance`); a refusal still draws nothing, A FAILURE IS A "Pokušajte ponovno" ROW
  (`member-attendance-error`, `membership-attendance-error`).
  **HOW THE UNSENT SHEET IS KEPT** (PLAN §4.8 step 2): every tap goes FIRST into **`stores/useAttendanceOutboxStore`** (persisted:
  AsyncStorage on a phone, localStorage on the web) as a mark with its own `TappedAt` -- one per person per sheet, the newest replaces the
  older waiting one; "Svi prisutni" waits as `allPresentAt` -- and is sent at once by **`hooks/useAttendanceOutbox`** (the rules of both:
  `utils/attendanceOutbox.ts`, tested against the API's applyMarks since task 35) (one request per sheet,
  the marks in tap order, one send at a time app-wide). What the API took leaves the queue (exactly those taps: one made meanwhile stays); a
  request with NO ANSWER (`unreachable`) keeps everything for the next try; a REFUSAL (or a refused mark) stays as `failed` with the sentence
  until the coach taps "Odbaci" -- never dropped silently. **`components/AttendanceOutboxRunner`** (mounted in `App.tsx` while signed in)
  tries again every 15 s while taps wait, on the browser's `online` event, on the return to the foreground, when the socket reconnects and
  when offline mode is switched off. The screen lays the waiting taps over the API's sheet ("nije poslano" on the row, the banner "⏳ Nije
  poslano: n" with "Pošalji sada"). The store's `cache` keeps the last 20 sheets read, so a sheet opened online opens again offline. Resending
  is safe because the API's writer answers 'same' / 'stale' (a tap older than one saved since loses). The store is wiped at a sign-out
  (`clearAllAppData`), so the logout question says how many taps are unsent. Not offline: Danas, the lists, guests, the numbers (Phase 2).
- **Announcements in the app (task 19).** `stores/useClubAnnouncementsStore` (in memory; `rows`, `unread`, `revision`, Poruke's `segment`) + `hooks/
  useClubAnnouncements` (GET /club-announcements/mine: with the memberships at sign-in / foreground, on `announcements:changed` and `club:changed`
  'announcements'). **Poruke** (both modes) has the segments "Razgovori · Obavijesti (n)" (one `Segment` since task 54; `messages-segment-*`; in "Klub" mode the active club's, and
  "＋ Nova obavijest" for a writer, since task 55 the segment's bottom button; the rows `Row`s since task 55, "Novo" / "❗ Važno" in words, `ann-row-<id>`;
  a spinner while the read runs and a retry row when it failed: the store's `loading` / `failed`); **Početna** lists the pick's unopened ones (by `Via[].PersonID`; "Ja" = own record, coach, board), an important one on
  top until opened (`components/AnnouncementRows` sorts and draws Poruke'; since task 48 Početna draws `Row`s in its `sortAnnouncements` order). `screens/AnnouncementScreen` (NavScreen `announcement`, `/obavijest/<id>`; the
  mail links here): opening it calls `seen` (ONCE per opening, a recipient's first open); files through `utils/slipFiles` (`shareSlipFile` now takes any mime); for the author / board "Tko je
  pročitao", Ispravi, Povuci. `screens/KlubAnnouncementFormScreen` (`klubAnnouncementForm`, `/klub/obavijesti/nova`; with an id the correction,
  `/obavijest/<id>/ispravak`): the audience from `options`, the live `preview`, PICTURES only (`pickPhotos`; a PDF picker would be a new native module:
  PDFs are the console's), sent with `uploadFiles`. "Klub" ☰ › **Obavijesti kluba** (`screens/KlubAnnouncementsScreen`, `/klub/obavijesti`: `clubList`).
  **Since task 56 (one hand, `docs/LAYOUT-ONE-HAND.md` §2 "Announcements"; its rules `utils/announcementView.ts`)**: **Obavijest** on a `Page`:
  the answer (`announcement-title`: "❗" and the title, the club · author · when), "Obavijest je povukao/la …" (`announcement-withdrawn`) and
  "✎ Ispravljeno …" (`announcement-corrected`) in their tones, the body a card that follows Veličina (`announcement-body`; a recipient of a
  withdrawn one reads `ann.hiddenText`), the files as `Row`s ↗ (`announcement-file-<id>`, "Otvara se…" while shared), `Facts` Za and
  Dobili ste je kao (`announcement-facts`), a failed read a retry row (`announcement-error`); **Više** (`announcementMore`, exactly the old
  cards' rules): **Prije ispravka (n)** (`announcement-edits-toggle`) → its page (`announcement-edits`, `announcement-edit-<id>`), **Tko je
  pročitao** · "Otvorilo 12 od 14" (the row kept `announcement-seen-toggle`; only when the API sends `counts`, i.e. `my.CanSeeSeen`) → its
  page (`announcement-seen-card`: the answer `announcement-seen-counts` with "E-poštom poslano: n", each person a card `announcement-seen-<id>`,
  names and relations, never a contact; a failed read a retry row `announcement-seen-failed`), **Ispravi** (`announcement-correct`) and
  **Povuci obavijest** (`announcement-withdraw`, `my.CanManage`) → its page asking ("Povući obavijest?", the old hint, Razlog (nije obavezno)
  typed `announcement-withdraw-reason`, **Odustani · Povuci obavijest** `announcement-withdraw-no` / `-ok`, a failure on the page
  `announcement-withdraw-error`). **Obavijesti kluba**: the club bar, the answer "Obavijesti: n" (`klub-announcements-answer`) with "Klub je u
  pripremi: …" as its line where `access.CanWrite` ≠ 1, each one a `Row` (`klub-announcements-row-<id>`: the state's words first, "❗ Važno"
  on the right; no longer dimmed), **＋ Nova obavijest** the bottom button (`klub-announcements-new`, `CanWrite`), the spinner only on the
  first load, a failure a retry row (`klub-announcements-error`). **Nova obavijest**: Naslov (`klub-announcement-title`, autofocused -- and
  focused again from the form's mount effect: on the web App's "a push dismisses the keyboard" blurs a pushed screen's `autoFocus` --, Return
  → Tekst) and Tekst (`klub-announcement-body`) on the page, **Pošalji** / **Spremi ispravak** the bottom button (`klub-announcement-send`)
  with why it is off above it (`klub-announcement-blocked`, the old chain) and a failed send (`klub-announcement-error`); **Kome** a row
  (`klub-announcement-audience`, "U11 · roditelji · 14 osoba") → **Kome?** (`klub-announcement-audience-page`: the scopes a `Segment`
  `klub-announcement-scope-<s>`, the sections and groups chosen rows `klub-announcement-section-<id>` / `-group-<id>`, the audiences switch
  rows `klub-announcement-<To…>` with their hints, Uprava with `MayBoard`, the preview `klub-announcement-preview`, **Gotovo**
  `klub-announcement-audience-done`); **Više**: **Slike** "0 od 5" (`klub-announcement-photos-row`) → its page (**Odaberite slike** the bottom
  button kept `klub-announcement-photos`, each picture a row with Ukloni `klub-announcement-photo-<i>`), **Važna obavijest** a switch row
  (`klub-announcement-important`); Što je ovo? ("PDF privitke dodajte u konzoli"; Kome?'s holds the audience's hint); a correction is the
  same page with Naslov and Tekst only and its note; **leaving with something typed or a picture asks** ("Odbaciti obavijest?" /
  "Odbaciti ispravak?", `klub-announcement-leave-ask`; the swipe, Android's back, Esc and VoiceOver's Z too: the form is a level over an
  empty one, as the event form). The prefill (the whole club where offered, else a coach's only group; Roditelji i pratnja) and what is
  sent (`announcementFormFields`, `uploadFiles`, 120 s) are the old form's (`utils/__tests__/announcementView.test.ts`).
  ☰ › Postavke › **Obavijesti klubova** (`components/ClubAnnouncementPrefs`). Alerts / pushes `announcement`, `announcement_corrected` open the
  announcement. Words: `utils/announcements.ts`. `testID`s `ann-row-*`, `home-ann-*`, `announcement-*`, `klub-announcement-*`, `settings-ann-*`.
- **Glas kluba in the app (task 24; `@library/services/glasService`).** `stores/usePollsStore` (in memory) + `hooks/usePolls` (GET /polls/mine: with the
  memberships at sign-in / foreground, on `polls:changed` and `club:changed` 'polls'). **Poruke** has a third chip, **Ankete (n)** (the `Segment`'s third part since task 54; `messages-segment-polls`;
  `components/PollRows`: open-and-unanswered first, "savjetodavno" on every row, `Row`s since task 55 with "čeka vaš odgovor" in words; "＋ Nova anketa" for
  those who ask, since task 55 the segment's bottom button; the notice the segment's line; loading and failure states as Obavijesti's); **Početna** lists the pick's open
  polls (`home-polls`, by `Via[].PersonID` as announcements; never through a child I only help with). `screens/PollScreen` (NavScreen `poll`,
  `/anketa/<id>`; the alert / push `poll` opens it; **one hand since task 57**, its rules `utils/pollView.ts`): THE NOTICE on top
  (`components/PollNotice`, `poll-notice`, both sentences) and on each of its pages; the question as the page's answer (`poll-question`), the kinds,
  the state (`poll-state`), "Pitani ste kao …"; one option as `Choice`s or several as chosen `Row`s (`poll-pick-<option>`) -> **Pošaljite odgovor**
  the bottom button (`poll-send`, off with "Odaberite …" above it) -> **the answer's own asking page** ("Poslati odgovor?", the chosen answers, "Odgovor
  se šalje jednom …", **Odustani · Pošalji odgovor**: `poll-send-no`, `poll-send-ok`) -> sent ONCE (`glasService.answer(id, picked)`); answered
  "Odgovorili ste …" (`poll-answered`); the refusal as the page's notice (`poll-cannot`); **Rezultati** a row (`poll-results`) -> its page
  (`poll-result-<option>`) when the API says so, else the line (`poll-results-hidden`); **Tko je što odabrao (n)** a row (`poll-people-toggle`) -> its
  page (`poll-people`) for a NAMED poll's manager; **Više**: Zatvorite anketu (`poll-close`) asking on its page ("Zatvoriti anketu?", Odustani ·
  Zatvori anketu: `poll-close-no`, `poll-close-ok`), Ova anketa je savjetovala odluku kluba (`poll-decisions`). "Klub" ☰ › **Ankete**
  (`screens/KlubPollsScreen`, `/klub/ankete`: the club bar, "Ankete: n" with the notice as its line, rows, **＋ Nova anketa** the bottom button
  `klub-polls-new`) and `screens/KlubPollFormScreen` (`/klub/ankete/nova`, one question per screen since task 57, its rules `utils/pollFormSteps.ts`:
  Pitanje → Odgovori → Kome? → Kako? → the summary with the preview and **Postavite anketu** `klub-poll-send`; each step's Dalje
  `klub-poll-<step>-next`; a summary row reopens its step, Gotovo back; leaving with a draft asks `klub-poll-leave-ask`; a coach gets own groups only;
  the parents' audience "Roditelji i skrbnici", `polls.form.parents`). ☰ › Više › **Odluke kluba** (`screens/DecisionsScreen`, NavScreen `decisions`,
  `/odluke`; "Klub" ☰ › Više › Odluke `/klub/odluke` is `{ screen: 'decisions', activeClub: true }`: since task 57 AppContent hands it THE ACTIVE CLUB's id and
  its club bar (it listed every club's); "Moje" with several clubs **Klub: Svi klubovi** a row `decisions-club` → Koji klub? `decisions-club-<id>`;
  the lead in Što je ovo?) and `screens/DecisionScreen` (`decision`, `/odluka/<id>`): read only, "zamijenjena odlukom …" on top as a row to the newer
  one, "ispravlja odluku …" a row -- a link I may not read says "Tu odluku vidi samo uprava." in words --, the text following Veličina, the scans as
  rows through `shareSlipFile`, the advising poll a row (with the notice), the footnote in Što je ovo?. Words: `utils/decisions.ts`, their rules
  `utils/decisionView.ts`. The chat's poll bubble says the notice too (`chat-poll-notice`).
- **Members and groups in the app (task 08)**, over the library's `membersService`; every screen SHOWS WHAT ARRIVED (the API sends each
  role its own columns) and decides no role. "Klub" mode: the tab **Grupe** (`screens/GroupsTabScreen` → `components/GroupsList`, also ☰ ›
  Popis grupe `/klub/popis`) → a group's **roster** (`screens/RosterScreen`, `/klub/grupe/<id>`) → the **member's page**
  (`screens/MemberScreen`, `/klub/clanovi/<id>`, read only, contacts tap-to-call / tap-to-mail, "edit in the console" when `my.CanEdit`);
  ☰ › **Članovi** (`screens/MemberSearchScreen`, `/klub/clanovi`: name, member number or whole OIB, debounced). All are pushed NavScreens
  (`klubGroups`, `klubGroup`, `klubMembers`, `klubMember`), and re-read on the socket's `club:changed`.
  **Task 52 rebuilt them for one hand** (`../docs/LAYOUT-ONE-HAND.md` §2 "Grupe, the roster, the member, Članovi", §6 questions 18
  and 19; their rules in **`utils/rosterView.ts`**, pure, `utils/__tests__/rosterView.test.ts`; who sees what, the calls and when
  they run UNCHANGED): **Grupe / Popis grupe** (`GroupsList` draws the whole `Page`, the screen hands it its header; `groups-screen`):
  "Sezona 2026./2027." (`groups-season`), each group a `Row` (`group-row-<id>`: the name, the sport, born years, place and the coaches
  as its line, "Članova: 14" its value, **"neaktivna" in words** under it where only the opacity said it), the empty texts
  (`groups-empty`), a failed read a "Pokušajte ponovno" row (`groups-error`). **The roster** (`roster-screen`): the answer
  (`roster-group`: the group, its facts); **Sljedeći termin** a `Tile` (`roster-next-event`, "Sutra 17:00" · "⚽ Trening U11") → Termin
  (`onOpenEvent`); Razgovor grupe / roditelja as rows (`components/ChatLinks.tsx` `GroupChatRows`, `roster-chats`, `roster-chat-group`,
  `roster-chat-parents`); the board's **Upozorenja registra trenera: n** a row (`roster-coach-warnings`, the API's `my.CanSee`) → its
  inner level (`roster-coach-warnings-page`, the lines as `Facts`, `roster-coach-warning-<kind>-<user>`); each member a `Row`
  (`roster-row-<id>`: the name, the birth line) whose slot holds the three dots (`roster-icons-<m>-<kind>-<state>`) and **what needs
  attention in words, in its tone** (`roster-attention-<m>`: "🩺 istekla · 💶 duguje", "sve u redu"; nothing for what the role does not
  get), VoiceOver reading each dot with its own words; a failed read a retry row (`roster-error`), `roster-empty`; **Više**: the parents'
  chat as a switch `Row` (`roster-parents-switch`, shown to all, the API decides: 117841) -- **turning it off asks on the page** (an `Ask`
  level `roster-parents-ask`: "Zatvoriti razgovor roditelja?", Odustani `roster-parents-no` · Zatvori `roster-parents-ok`; it closed
  unasked until task 52) --, "Članova u grupi: n" (`roster-count`); **Što je ovo?** (`roster-what-is`: the legend; the legend's own
  `roster-icons` went). **The member** (`member-screen`): the answer (the name, "Članski broj 12 · bivši član") and `Facts` for each
  field that arrived (`member-record`; the lines keep `member-category`, `-birth`, `-oib`, `-address` through Facts' fourth element);
  rows: **Poruka igraču i roditeljima** (`member-chat`, a current member), **Članarine** with the state's word (`member-fees-open`; a
  failure `member-fees-error`) → its page (MemberFeesBlock `member-fees`, **Naplati gotovinu its bottom button** `member-fees-cash`),
  **Dolasci** "Ovaj mjesec: 7 od 8" (`member-attendance-open`; `member-attendance-error`) → its page (`member-attendance`),
  **Liječnička svjedodžba** (`member-medical-open`, PR SE C) → its page (MedicalBlock `member-medical`, the whole page since task 59: the row is Prikaži),
  **Nazovi: …** / **Pošalji e-poštu** per contact (`member-contacts`, `member-contact-<i>`, `member-contact-call-<i>` /
  `member-contact-mail-<i>`, ↗); **Više**: Grupe (`member-groups-open` → `member-groups`), Povijest grupa (PR SE; `member-history-open`
  → `member-history`); **Što je ovo?** (`member-what-is`: the console's note, the fees' hint, the chat's hint). Each page is an inner level
  (`member-page-<fees|attendance|medical|groups|history>`). **Članovi** (`member-search`): the field 50 pt (`member-search-input`),
  "Sadašnjih članova: n" / "Pronađeno: n" under it (`member-search-count`), each member a `Row` (`member-search-row-<id>`), a failure a
  retry row (`member-search-error`), `member-search-empty`.
- "Moje" mode: **Moji klubovi › Klubovi vas i vaše djece** (task 08's "Članstva"; `stores/useMembershipsStore` + `hooks/useMemberships`: GET /members/mine with the clubs, at
  sign-in / foreground / `club:changed` members) → `screens/MembershipScreen` (`/klubovi/clanstvo/<id>`; never an OIB, only `HasOib`; a
  helper sees name, club, groups) → with `CanSeeList` **Popis članova** (`screens/MembersListScreen`, `/klubovi/<club>/popis-clanova`:
  `Open` 1 the names with categories, `Open` 0 the sentence `membersList.closed`).
- **The roster's status icons were placeholders in ONE component** (until tasks 12, 16 and 20 fed them), `components/RosterStatusIcons` (props `rsvp`, `medical`, `fees`:
  `'ok' | 'warn' | 'bad' | 'none'`, absent = grey). Task 16 (rsvp), task 20 (medical) and task 12 (fees) each: get their status per member
  for the group (their own call, or new columns on the roster rows), pass the prop where `RosterScreen` draws `<RosterStatusIcons />` in a
  row's `trailing` (since task 52 in the member `Row`'s slot, beside the words). **All three are fed** (fees 12, rsvp 16, medical 20); each icon has its own words (`roster.medicalStatus.*`); the legend
  explains the colours; absent = grey ("ne prikazuje se"). **Task 52**: the RSVP's own words too (`roster.rsvpStatus.*`: "dolazi / bez
  odgovora / ne dolazi"; it read the fee's words to VoiceOver until then), every label through `utils/rosterView.ts` `dotSaid`; the dots
  follow the Size setting; the legend is the roster's Što je ovo?; the row's slot says what needs attention in words (`memberAttention`).
- **Medical certificates in the app (task 20).** `hooks/useMedicalIcons` reads the icons of a roster (`{ groupID }`) or an occurrence
  (`{ eventID, date }`) ONCE PER OPENING (and on a pull to refresh) -- never on `club:changed` or `bump`: each read is a look the API logs.
  `components/MedicalDot` draws one (✎ = a parent's unconfirmed entry): the RSVP list (`EventScreen`; since task 49 Termin's Tko dolazi page, the dot with its word, READ WHEN TERMIN OPENS as before, `event-reply-<m>-medical-<icon>`) and the
  attendance sheet (`attendance-player-<m>-medical-<icon>`; with its word since task 51, read once per opening as before); the roster passes it to `RosterStatusIcons`. **`components/MedicalBlock`**: on the
  member's page in "Klub" mode (`member-medical`, only for the president / secretary / a coach; CLOSED until "Prikaži"; since task 52 the
  member's row **Liječnička svjedodžba** (`member-medical-open`) is the Prikaži: its page draws the block `opened`, and what it read is
  `kept` on the member's page, so opening the page again reads nothing while the member's page stays open -- one logged look, as before) and on "Moje" mode's
  membership (`membership-medical`, own / full; never a helper): the status, the exams, "Upiši pregled" / "Upiši datum pregleda" (dd.mm.gggg,
  "vrijedi do" only when shorter, the consent switch for a minor) -> "unio roditelj" until confirmed, "Potvrdi s papira", "Obriši"; and for the
  parent "Tko je gledao zdravstvene podatke" (`memberLog`). **Task 59: the block is a page of its own, both variants** (its rules
  **`utils/medicalView.ts`**; `MedicalBlock` takes `title`, `onBack`, `name`, `kept`, `onOpenWhatIs`, `onOpenHelp`; its levels nested in it):
  the status IN WORDS as the answer in its tone (`<id>-status-<Status>` around it, `<id>-line`), `<id>-unconfirmed`, `<id>-consent-missing`;
  each exam a Row `<id>-check-<CheckID>` → its page `<id>-exam-<CheckID>` with **Potvrdi s papira** `<id>-confirm-<CheckID>` (now asking:
  `<id>-confirm-ask`, `-ok` / `-no`) and **Obriši** `<id>-delete-<CheckID>` (asking: `<id>-delete-ask`), each for whom it showed; **Upiši pregled
  / Upiši datum pregleda** the bottom button `<id>-add` → Datum pregleda (`<id>-form`: a **DateStep** `<id>-exam-date-…` in the API's range,
  today back five years; the typed dd.mm.gggg behind the row `<id>-exam-type` → `<id>-exam`; `<id>-next-exam`) → Vrijedi do (`<id>-form-fit`: a
  DateStep `<id>-fit-…` from the exam to the worked-out day, shorter only; the worked-out day sends no FitUntil, as the empty field did) → for a
  minor Privola predana (`<id>-form-consent`: a switch row `<id>-consent`, on) → **Spremi** `<id>-save` (a failure `<id>-save-error`); the
  parent's **Tko je gledao zdravstvene podatke** a Row `<id>-log-open` → its page (`<id>-log-page`, `<id>-log`, `<id>-log-empty`; read on
  opening as the toggle read it; a failure `<id>-log-error` with its retry: it said "Nitko …"); Što je ovo? `<id>-what-is`. **The reads as
  before**: `useMemberMedical(memberID, on, kept)` is the one `svc.member(` -- the staff's page reads ONCE on the member's row tap (one
  logged look) and the member's page keeps it; Članstvo reads the parent's at once (`on` = own / full) and hands it to the page as `kept`;
  never on a socket event, a timer or a focus refresh. "Klub" ☰ › Više › **Liječničke svjedodžbe** (`screens/KlubMedicalScreen`, `klubMedical`,
  `/klub/lijecnicki`; the president, the secretary and coaches): status and group chips, a row opens the member. **Task 63 rebuilt it for one hand**
  (`utils/medicalListView.ts`): the club bar, the counts as the answer (`klub-medical-counts`), **Stanje: Svi** a row (`klub-medical-status`) →
  Koje stanje? (`klub-medical-status-<f|all>` Choices: the chips' testIDs), **Grupa: Sve grupe** a row (`klub-medical-group`) → Koja grupa?
  (`klub-medical-group-<id>`, `-0`), each member a Row with the dot and its word (`klub-medical-<m>`), the footnote in Što je ovo?
  (`klub-medical-what-is`), a failed read a retry row (`klub-medical-error`). **THE LOOKS AS BEFORE**: one on opening, ONE PER CHOICE THAT
  CHANGES THE FILTER (the same one again reads nothing, as the chip did), one per pull, one per return (none from Što je ovo? or the help:
  `quietRef`); never the socket. Alerts / pushes `medical_reminder` open the
  membership, `medical_digest` the list. Words: `utils/medical.ts`.
- **The coach register and criminal-record certificates in the app (task 21; `@library/services/backgroundService`).** "Klub" ☰ › **Moj profil
  trenera** (`screens/KlubCoachProfileScreen`, `klubCoachProfile`, `/klub/profil-trenera`; coach / team manager): what the club entered, the
  groups, MY warnings, my proposals, "Predložite izmjenu" (only the changed fields) -> the board decides in the console;
  the alert `coach_proposal_decided` opens it. **Task 53 rebuilt it for one hand** (its rules **`utils/coachProfileView.ts`**): the answer
  (`coach-profile-answer`: the name, my groups), the 13 fields as `Facts` (**`coach-profile-card`**), "Nema upozorenja." (`-nowarnings`) or
  **Upozorenja** a row (`-warnings`) → its page (`-warnings-page`, **`coach-profile-warning-<kind>`**), **Moji prijedlozi** a row (`-proposals`)
  → its page (`coach-profile-proposal-<id>`, no withdraw), Što je ovo? (`-what-is`: the warnings' footnote, what a proposal does), the sent
  note (**`coach-profile-note`**, the success tone), pull to refresh; **Predložite izmjenu the bottom button** (**`coach-profile-propose`**,
  `my.CanPropose`) → **Što mijenjate?** (**`coach-profile-form`**: each field a row `coach-profile-row-<Key>` with its value and, when changed,
  "U profilu: …"; Registar, Pedagoške, Ugovor switch rows `coach-profile-<Key>`) → each field's page (`coach-profile-field-<Key>`, Gotovo
  `coach-profile-field-done`): a `Stepper` with its "Nije upisano" end (**`coach-profile-TrainingHours-minus|plus|value`**, `-Level-…`,
  `-MentorLevel-…`), a `DateStep` in the API's range (`coach-profile-<Key>-day|month|year-…`, `-<Key>-none`, an empty one `-<Key>-set`),
  typed (`coach-profile-RegisterNumber`, `-MentorName`, `-LicenceNumber`); **Pošalji prijedlog** (**`coach-profile-send`**, off until something
  changed); a failure in the danger tone (`coach-profile-send-error`; it was green); **a pull never resets an open proposal** (the draft
  apart from the page); leaving it with changes asks (`Ask` `coach-profile-leave-ask`, `-leave-no|ok`). `e2eTask21ui` opens the
  warnings' page when there is one and presses the hours' + to 22. "Moje" ☰ › Više › **Posebno uvjerenje** (`screens/BackgroundMineScreen`, `backgroundMine`,
  `/posebno-uvjerenje`; everybody, "Nijedan klub nema zapis o vašem posebnom uvjerenju." when none): my checks (dates, "uredno"), a ban, the clubs' lists I am on, **Tko je gledao**
  (`looks`). **Task 63 rebuilt it for one hand** (`utils/backgroundMineView.ts`): the clubs' lists as the answer (`background-mine-answer`; nothing
  at all: `background-mine-empty`), **Što je klub upisao** / **Zabrana rada s djecom** / **Tko je gledao** rows (`background-mine-checks`, `-bans`,
  `-looks`, only when there is something) → their pages (`background-mine-<…>-page`, each item `background-mine-check-<id>`, `-ban-<id>`,
  `-look-<id>`), the footnote in Što je ovo?, a failed read a retry row (`background-mine-error`); a look's day and hour both local (the day was
  UTC's). `e2eTask21ui` opens the checks' page, Esc, then Tko je gledao. **The group's page (`RosterScreen`) shows the coach register's warnings to the board** (`groupWarnings`: `CanSee 0` for the rest;
  `roster-coach-warnings`). Recording checks and bans is the console's only.
- **Claims in the app (task 10).** `screens/ClaimScreen` (`/p/<code>`, also "Imam kod za povezivanje" on Početna and in Moji
  klubovi): the code (checked at once when it came with the address; `stores/useClaimDraftStore`, in memory only) →
  the club, the member's name and date of birth → "Ovo je moje dijete" (mama / tata / skrbnik; "isto dijete?" when the
  API offers a match) or "To sam ja" → `claim`. `components/CodeScanner` (expo-camera, QR; `.web.tsx` renders nothing).
  **`components/ClubInvites`** is a club's invitation ("NK Primjer vas je povezao s članom Luka H."); the list is
  `usePersonsStore.clubInvites`, loaded with the persons. **Task 60 rebuilt the claim for one hand** (A.25 items 238–242, §6 24; its rules
  **`utils/claimView.ts`**, each step an inner level over the code, nested): **the code** (`claim-code`, 50 pt, the hint "… Vrijedi jednom."
  under it, a refusal `claim-error`, **Skenirajte QR kod** a Row on a phone `claim-scan`, **Provjerite kod** `claim-check` the bottom button;
  the lead and the footnote in Što je ovo? `claim-what-is`; the address' code checked at once) → **Član iz pisma** (`claim-member`: the name
  and the club as the answer `claim-member-name`, `claim-member-birth`, the check note or `claim-mine` with **Otvorite „Moji klubovi”**
  `claim-open-clubs`, `claim-claimed`, `claim-nobody`; **Dalje** `claim-next-member`) → **Tko ste ovom članu?** (`claim-choice`,
  `claim-as-guardian` / `claim-as-self`; SKIPPED when the API allows one way: it was preselected) → a guardian's **Ja sam:** (`claim-relation`,
  `claim-rel-<r>`) → **Je li to isto dijete …?** (`claim-matches`, `claim-same-<PersonID>` / `claim-same-no`; only with a match) → **THE
  QUESTION ON THE PAGE** (`claim-ask`): "Povezati se s članom Luka Horvat (NK Primjer)?", the hint and "Kod vrijedi jednom; vezu može ukinuti
  tajnik kluba.", **Odustani** `claim-ask-no` · **Poveži se** `claim-confirm` ("Potvrdite" tied at once, for good) → the old call
  (`claimCall`), then the done page as before (`claim-done`: **Potvrdite privole** `claim-open-consents` or **Otvorite članstvo**
  `claim-open-membership` at the bottom, `claim-another` a row). A choice goes on by itself; Dalje (`claim-next-<step>`) is for coming back.
  `CodeScanner` follows Veličina since task 60 (a themed sheet with FONTS, ✕ the round button's height, Dopustite kameru
  `code-scanner-allow` / Otvorite postavke `code-scanner-settings` the bottom button's; always dark). **The invitation since task 60**: a
  Tile per invitation (`ClubInviteTiles`, `club-invite-<id>`; Početna's own tile `home-club-invite-<id>` has the same words,
  `utils/clubsView.ts` `clubInviteTile`) → **the invitation's page** (`ClubInvitePage`, an inner level of Početna, Moji klubovi and Moja
  djeca): the club and the sentence as the answer, the hint and "Pozivnica vrijedi do …", **Ja sam** `Choice`s (the club's word preselected
  when it is one of the three, as before), **Je li to isto dijete?** Da · Ne (with a match), **Odbijte · Prihvatite** at the bottom
  (Prihvatite off with the old refusal as its reason), **Odbijte asking on the page** with the old words (its own level); after an answer
  the old sentence on the page and Gotovo. ONE PAGE PER INVITATION, SO ITS testIDs ARE UNIQUE: `club-invite-<id>-page`, `-rel-<r>`,
  `-same-yes|no`, `-accept`, `-decline` → `-decline-ask`, `-decline-ok|no`, `-error`, `-done`, `-close` (the old card's `club-invite-accept`
  etc. were the same on every card). **No UI script drives the invitation's page** (none drove the card either): it is checked by
  `utils/__tests__/clubsView.test.ts` (the old card's call on 4 000 random answers) and the phone checks.
  `MembershipScreen` (own / full): the adults and "Tko plaća članarinu", "Moji kontakt podaci" (at once), "Ispravak
  podataka" (a request), my requests with the secretary's answer, "Istupanje iz kluba" (a request), and for my own record
  the switch "Roditelji zadržavaju pristup i nakon moje 18. godine"; a helper sees none of them. **Task 59 rebuilt it for one hand**
  (A.26 items 243–256; its rules **`utils/membershipView.ts`**): the answer and `Facts` (`membership-record`; the OIB only "klub ga ima",
  `membership-oib`; a helper's notes `membership-helper-note`, `membership-helper-payer`), then rows → pages (inner levels), each for whom its
  section showed: **Grupe** `membership-row-groups`, **Dolasci** `membership-row-attendance` → `membership-attendance` (a failure
  `membership-attendance-error`), **Liječnička svjedodžba** `membership-row-medical` (own / full; READ AT ONCE by the screen through
  `useMemberMedical`, as the block on the page was; its word in the row; off and `membership-row-medical-loading` until it is read, so
  the page never reads a second time; a failure `membership-medical-error`) → the medical block's page
  (`membership-medical`), **Odrasle osobe** `membership-row-adults` → `membership-adults` (`membership-adult-<i>`), **Tko plaća članarinu**
  `membership-row-payer` → `membership-payer` (`Choice`s `membership-payer-0` / `-<GuardianID>`: a tap saves), **Moji kontakt podaci**
  `membership-row-contact` → `membership-contact` (the five fields as before, `membership-contact-save`), **Ispravak podataka**
  `membership-correction-open` → ONE QUESTION PER SCREEN (`membership-fix-field-<Field>` chosen rows → each value `membership-fix-name|surname|
  oib|birth` → `membership-fix-note` → `membership-correction-send`; only the changed fields, the old call), **Moji zahtjevi**
  `membership-row-requests` → `membership-requests`, **Pristup roditelja** a switch row `membership-keep-switch` (off of age → `Ask`
  `membership-keep-ask`), **Popis članova** `membership-list`, **Istupanje iz kluba** `membership-row-leave` → `membership-leave`
  (`membership-leave-note`, `membership-leave-send` → `Ask` `membership-leave-ask`; waiting `membership-leave-open`); a write's sentence
  `membership-<section>-ok|error`; Što je ovo? `membership-what-is`. **Popis članova** (`screens/MembersListScreen`): the club and "Članova:
  214" as the answer (`members-list-open`; closed: its sentence, `members-list-closed`), the members lines in one card (`members-list-rows`;
  no target, as before), a failure `members-list-error` with its retry. Početna lists the
  picked person's clubs and groups; Moji klubovi groups the memberships by club. Alerts: `member_invite`,
  `guardian_age18`, `guardian_removed` open Moja djeca, `member_request_decided` that membership.
- Words of the API are spelled in `utils/labels.ts` (`CATEGORY_KEY`, `CONTACT_RELATION_KEY`, `COACH_KIND_KEY`, `MEMBERSHIP_LEVEL_KEY`).
- **The active club is the server's, the mode is the device's**: `UserSettings.ActiveClubID`
  (`PUT /clubs/active`) is what a second device opens; moje / klub is `useAppModeStore`
  (persisted). "Natrag u Moje" never clears the server's club. With no active club: the only one is
  set, with several the switcher (Moji klubovi) opens. `clubs:changed` (a role given or taken, a
  switch on another device) re-reads `GET /clubs`, as do sign-in and the foreground (once a
  minute). A fresh read with no active club: see "Klub" mode from an address, below.
- **Moji klubovi for one hand (task 60;** `screens/ClubsScreen`, `../docs/LAYOUT-ONE-HAND.md` §2, A.24 items 234–237; its rules
  **`utils/clubsView.ts`**, every page an inner level): on a `Page` (`clubs-screen`), the reads as before (GET /clubs, the memberships, my
  people with the invitations: on open and a pull; **a failed read a retry row** `clubs-load-error`: it was silent), the invitations as
  Tiles (`club-invite-<id>` → the invitation's page, "Claims in the app" below), **each club with a role a Tile that acts**
  (`club-<ClubID>`, as before: a tap is `switchClub` → "Klub" mode; the value the club, the context "Predsjednik · Trener · Zagreb", the
  label **"✓ Odabran"** on the server's active club and the status in words "U pripremi" / "Pauziran: samo čitanje" / "Zatvoren" -- it was
  a ✓ and a 2 pt border --; `busy` while it switches; off exactly when it was, busy, offline or closed, **with its reason above the tiles**
  `clubs-off`: `klub.offline`, "Zatvoreni klub ne otvara se u načinu „Klub”." -- it was silently off --; a failed switch `clubs-error`),
  **Klubovi vas i vaše djece** (`memberships`: per club `member-club-<ClubID>` its name and a Row per membership `membership-row-<MemberID>`,
  "Luka (U11)" · "članstvo vašeg djeteta", "bivši član" its value; `memberships-empty`), **Moji zahtjevi za upis** (`signup-requests`, a Row
  each → its page, "The sign-up form and consents" above), **Više**: Imam kod za povezivanje (`clubs-claimCode` → the claim), Pridruži se
  drugom klubu (`clubs-joinClub` → its page `clubs-join-page`: "Koji klub?", the field `clubs-join-input` following Veličina -- it was 34.8 pt,
  fixed --, `clubs-join-error`, **Otvorite obrazac za upis** `clubs-join-open` the bottom button; the old rule `joinSlug`), Prijavite klub
  (`clubs-clubRequest`); Što je ovo? (`clubs-what-is`): the lead (or "Nemate ulogu …"), the foot, the memberships' hint. `e2eTask05.sh`
  presses `club-<id>` from Početna's Klub tile and from Promijeni klub, as before.
- **No placeholders are left** (task 66 took out `SoonScreen`, `SoonTabScreen`, `components/ComingSoon`, `TAB_PLACEHOLDERS`,
  `MenuItemDef.tasks` and `app:soon` / `app:placeholder`): a new tab is a case in `App.tsx` `renderTabScreen` ("Add a screen"
  above), a new ☰ row a `screen` in `appTabs.ts` and its place in `utils/menuView.ts`' lists. A row's address (`path`) stays as it is.
- **"Moja djeca"** (`screens/ChildrenScreen`, weAndMe's people screen as the base: list → child →
  form, each a `SwipeBackWrapper` level; the library's `personsService`). **No family screen: each
  adult is tied to each child separately.** The list: my children with my relation, the
  invitations I received (who, which children, as what; Prihvati / Odbij → `POST
  /persons/invites/:id/decide`), "Dodaj dijete" (name, date of birth as dd.mm.gggg, I am mama /
  tata / skrbnik). A child's page: its adults **by name and relation only**; a **guardian**
  (`Level full`) has "Dodaj odraslu osobu" (e-mail, relation, guardian or helper, which of my
  children), the pending invitations with "Povuci", "Postavi kao roditelja / skrbnika" and "Ukloni"
  on a helper, and the child's own account (from 16: the invitation; under 16 the reason); a
  **helper** (`Level helper`, pratnja) has the "what I can see" note and none of those; both have
  "Ukloni mene". The API decides every one of these again; the screen shows its sentence.
  **Task 59 rebuilt it for one hand** (`../docs/LAYOUT-ONE-HAND.md` §2 "Moja djeca, Članstvo, Popis članova", A.23 items 224–233; its rules
  **`utils/childrenView.ts`**, every page an inner level nested in `levels`): the list (`children-screen`) on a `Page`, **Dodaj dijete the
  bottom button** (`children-add`; the header's "+" went), each received invitation a **Tile** (`received-invite`) → its page (`received-page`:
  the old card's sentence, **Prihvati** `received-accept` · **Odbij** `received-refuse`, which now asks on the page: `received-refuse-ask`,
  `-ok` / `-no`), each child a Row (`child-row-<PersonID>`), the clubs' invitations (since task 60 a Tile each, `club-invite-<id>` → the invitation's
  page, an inner level: `ClubInviteTiles`, `ClubInvitePage` of `components/ClubInvites`) and Što je ovo?
  (`children-what-is`: "Nema obiteljskog računa …", Kako: Dodajte dijete …; the HelpLink went). **The child** (`child-page`): the answer, "Vi
  ste: mama (roditelj / skrbnik)" (`child-my-link`), a helper's note (`helper-note`), "Pregled po klubovima": **a Tile per club**
  (`child-overview-<MemberID>-open`, "Sljedeći: …") → **the club's page** (`child-overview-<MemberID>`: as Početna, the first two occurrences
  EventCards with Dolazim · Ne dolazim **in the child's own colour** (it was always the first), a third a Row; **Dolasci** `…-attendance` → its
  page (the overview's month / season / kinds, `…-att-month`, `…-att-season`), for a guardian **Članarina** `…-fees` → Članarine,
  **Liječnička svjedodžba** with its word `…-medical` → Članstvo, **Privole** `…-consents` → Privole; a helper's note `child-overview-helper`);
  **Odrasle osobe uz dijete** a Row (`child-adults-open`: the count, the names; a failed read `child-adults-error` with its retry -- it spun
  forever) → its page (`child-adults`: each adult `adult-<i>` → the adult's page `adult-page-<i>` with **Postavi kao roditelja / skrbnika**
  `adult-make-guardian-<i>`, **Ukloni** `adult-remove-<i>`, **Ukloni mene** `adult-remove-me`, each → `Ask` `adult-ask` (`-ok` / `-no`) with
  the old alert's words; **Pozivi koji čekaju** `child-pending`, each `child-pending-<i>` → its page, **Povuci** `invite-revoke-<i>` →
  `invite-revoke-ask`; **Dodaj odraslu osobu** the bottom button `child-invite`, below six adults; "Dijete već ima 6 …" `child-adults-full`);
  for a guardian **Vlastiti račun djeteta** a Row (`child-own`, the state its line) → its page (`child-own-under16` or `child-own-state`;
  from 16 **Pozovi dijete na vlastiti račun** `child-own-invite` → `own-form`, `own-email`, `own-send`). **The two forms, one question per
  screen** (each step a level, `child-form` / `invite-form` around each, `…-form-<step>` the page): Dodaj dijete -- `child-name` +
  `child-surname` (`child-next-name`) → `child-birth` dd.mm.gggg (`child-next-birth`) → Ja sam `chip-iam-<relation>`, **none preselected**
  (it was mama) → `child-save`; Dodaj odraslu osobu -- `invite-email` (`invite-next-email`) → `invite-name` (`invite-next-name`) → Tko je
  djetetu? `chip-rel-<relation>`, **none preselected** (it was tata; a tap goes on) → Razina `chip-level-<level>`, preselected by the relation
  as before (`invite-next-level`) → Za koju djecu chosen rows `chip-for-<PersonID>`, this child preselected → `invite-send`. **They send the old
  bodies** (`addChildBody`, `inviteBody`; `childrenView.test.ts` holds them to the old screen's). A write's sentence `children-notice` /
  `children-error` on the page on top. `components/ChildOverview` is `useChildOverview` (the same read at the same times: the child opening,
  Početna's answer read again, an answer given) + `ChildClubTiles`, `ChildClubPage`, `ChildClubAttendance`.
- **Links** (`utils/appLinks.ts` -- `parseAppLink(text, appUrl)`, pure --, `hooks/useAppLinks.ts`): `naterenu[dev|code]://invite/<token>`
  (the site's "Otvori aplikaciju": a club role, a guardian link, an own account) → read,
  "Prihvati" → `POST /invites/:t/accept`; and the app host's `/k/<slug>/upis` and `/p/<code>`
  (https through universal links, or the scheme) → that screen through `requireAccount`.
- **Push** (naRedu's): `services/pushNotifications.ts` is the one file that talks to
  `expo-notifications` (`.web.ts`: none). The token is registered after sign-in (`POST
  /notifications/register-token`) and dropped by the library's `AuthProvider.logout` **before** the
  session goes (`utils/unregisterPushToken.ts`). Android channel `naterenualerts` (= the API's). A
  tapped `club_role_added` opens my clubs, a `guardian_*` one "Moja djeca". Needs the variant's EAS
  project (`EAS_PROJECTS` projectId, task 28) and the store credentials to deliver anything.
- **Languages**: hr and en (`i18n/i18n.ts`): default namespace `app` (`assets/i18n/app/`, both
  modes), `fallbackNS: 'translation'` (so the library's `t('auth.x')` works unchanged), `help` by
  name. Before an account's setting arrives the phone's language (`utils/deviceLanguage.ts`: hr /
  bs / sr → hr, else en; the first language only): on a phone through `expo-localization`'s `getLocales()`
  (`utils/phoneLocales.native.ts`, task 36; on iOS the app's own language from Settings › Na Terenu comes first), on the web
  `navigator.languages` (`phoneLocales.ts` has no module); after sign-in the account's `LangID` (5 hr, 1 en). In a lookup list write
  keys with their namespace (`'app:nav.tabHome'`): the code scan checks those. Parents are
  addressed with "vi" too.
- **Gotchas**: a new store holding an account's data goes into `utils/clearAllAppData.ts`. **A zustand selector must not build a new array or object**
  (`useClubsStore((s) => rolesOf(…))` re-rendered forever: React error #185 in the web build) -- select a primitive or a stored object and derive after. Never
  `Alert.alert`: `appAlert` from `@library/utils/appAlert` (a dialog in a browser:
  `AppDialogHost`, buttons `dialog-button-<i>`). A covered `SwipeBackWrapper` level is frozen, so
  its old DOM stays in a browser: a test waits for the form to go, not for the notice to appear. **So does a covered stack screen**
  (task 40: the top five stay mounted, hidden): a browser test that pushes a screen of the same kind twice, or reads a testID
  both screens have, must pick the live one (the last in the DOM).
  `testID`s (`data-testid` on the web) are what `e2eTask05.sh` drives: keep them when a screen
  changes. The API sorts children by name. Colours: the app is blue like the console; the green is
  the icon's only.
- **Native modules added in task 13: `expo-clipboard`, `expo-sharing`, `expo-file-system`** (`npx expo install`): the dev client needs a
  rebuild (`npm run ios`) before "Plati"'s (since task 58 the Uplatnica's) copy and share work on a phone. **Task 28: `expo-updates`** (off in the dev client: `coding`
  never has updates). `expo-sharing`'s config plugin (a share EXTENSION, for
  receiving) is deliberately not added. **Task 36: `expo-localization` in (with its plugin in `app.json`), `react-native-keychain`
  out** (the login is in `expo-secure-store`: "The login on the phone"): a new dev client (`npm run ios:device`). Metro's cache
  key holds a hash of the `EXPO_PUBLIC_*` values (`metro.config.js`, weAndMe's), so an export never takes another profile's
  code from the cache; the scripts keep their `--clear`.
- **Checks** after an app change: `npm run typecheck`, `npm run bundle:ios`,
  `bash ../../bin/CheckI18nKeys.sh --all`, and `../../../api/bin/e2eTask05.sh`.

## Courts and booking (task 70, `../docs/PLAN.md` §4.18)

**The rules are `utils/bookingView.ts`** (pure; its test holds it to the API's `courts/bookingRules.ts`, imported); the service is
`library/services/bookingsService.ts` (the day, the options, mine, a booking, book, cancel, the club's courts and settings, blocks, the
list, the players' search: names only). Both rows name the feature `booking` (`utils/featureGate.ts`), so nothing shows for a club without
a racket sport.
- **"Moje" › ☰ › Rezerviraj teren** (`screens/BookCourtScreen`, `bookCourt`, `/rezervacija`; after Moji klubovi): one question per screen --
  Koji klub? (several), Za koga je teren? (my own record, my children: never a helper), Kada? (`DateStep byDay` within the club's days
  ahead), the free times per court as Rows (`freeStarts` over the day's `busy`), Koliko dugo?, Tko još igra? (members by name only where
  the club's members' list is open, else a guest's typed name), the summary, **Rezerviraj** (one `svc.book`). The answer's page offers
  Pogledaj rezervaciju.
- **The booking's page** (`screens/BookingScreen`, `booking`, `/rezervacija/:id`; opened from Raspored, Početna's tile **Teren danas**,
  the alert `booking_cancelled`): Facts, **Otkaži rezervaciju** until the cancel window (asking on the page, a reason for staff), the
  club's contact after it. Raspored lists my bookings beside the events (`/bookings/mine`).
- **"Klub" › ☰ › Tereni** (`screens/KlubCourtsScreen`, `klubCourts`, `/klub/tereni`; the president, the treasurer -- its first row --, the
  secretary and a coach, after Dolasci): the day's sheet per court (names for staff), **Rezerviraj za nekoga** (the same walk, a typed name
  allowed), a booking's cancel with a reason, **Dodaj blokadu** (`CanBlock`: the board). **The event form's clash card**
  (`components/BookingClashes`, after a save that answers `bookingClashes`): the bookings under the new event, **Otkaži rezervacije** with
  a reason (`cancelMany`).
- **The console**: Tereni and Rezervacije ("The console" above); the places panel leaves courts out (`ClubStructurePanels.tsx`).
- **Prices (task 71, the feature `courtPrices`)**: the day carries the club's `priceRules`, so the summary works the price out with the
  library's `courtPrice` (THE API'S RULE, its test compares) -- Facts `book-price-facts` with the pieces, "na vašem računu" / "mjesečno" /
  "plaća se u klubu" (`priceRow`), the fiscal notice for staff (`book-fiscal`); the overdue stop says why on the day's page and turns
  Rezerviraj off with its reason (`stopOf`, `book-stopped`). The booking's page: its price and charges (`booking-money`, `chargeLine`),
  staff's **Nije došao** asking on the page (`booking-no-show`), and a late cancel's three answers (Odustani · Otkaži bez naplate · Otkaži,
  član plaća …: `lateCancelAsk`, `svc.cancel(id, reason, waive)`). Court charges are titled by `chargeName` in Članarine i uplate. The
  console: Tereni › Cijene terena, Naplata terena, Obračun terena and the court charges (`screens/club/CourtPricesPanel.tsx`, the president
  and the treasurer), and Rezervacije › Popis's Cijena column.

## Private lessons (task 72, `../docs/PLAN.md` §4.19)

**The rules are `utils/lessonView.ts`** (pure; its test holds four of them to the API's `lessons/lessonRules.ts`, imported); the service is
`library/services/lessonsService.ts` (options, mine, the free times, book, a lesson, cancel, mark, its medical dot; the coach's page, slots,
types; the board's club page, list, hours, the coach switch, settings, a pack's cancel; `lessonsHoursCsvPath`). Both ☰ rows name the
feature `lessons` (`utils/featureGate.ts`).
- **"Moje" › ☰ › Privatni sati** (`screens/LessonsScreen`, `lessons`, `/privatni-sati`; after Rezerviraj teren): my upcoming lessons (Rows
  `lessons-row-<id>`), my packs (Facts), **Rezerviraj sat** (`lessons-book`) → one question per page: Koji klub?, Kod koga?, Koji sat?, Za
  koga? (my own record and my children as a FULL guardian: never a helper), Kada? (the next four weeks, `lessons-slot-<id>`), Kako plaćate?
  (`lessons-pay-single | pack-N | offer-N`); a question with one answer is skipped and preselected; the summary (`lessons-sum-<step>`) with
  the price or "Iz paketa, ostalo 4", **Rezerviraj sat** (`lessons-send`, one `svc.book`), the done page (`lessons-done`, Otvori sat).
- **A lesson's page** (`screens/LessonScreen`, `lesson`, `/privatni-sati/:id`; from Raspored, the list, the alerts `lesson_booked` /
  `lesson_cancelled`): Facts, the players in cards with the 🩺 dot for the coach and the board (`useMedicalIcons({ lessonID })`: ONE logged
  look per opening), **✓ Održan · ✗ Nije došao** `inCard` (`lesson-held-<m>`, `lesson-no-show-<m>`), **Poruka igraču i roditeljima**
  (`ChatMemberButton`: the player's three-way conversation, `lesson-chat-<m>`; never a direct chat), **Otkaži sat** asking on the page (a
  reason first for the coach and the board), the club's contact after the window.
- **"Klub" › ☰ › Privatni sati** (`screens/KlubLessonsScreen`, `klubLessons`, roles `['coach']`; after Dolasci): the minors line
  (`klub-lessons-minors`: why not, in words), "not marked yet" (`klub-lessons-not-giving`), my month, my free times (a free one asks to be
  removed, with its series), my types (the club's read only), **Otvori termine** (`klub-lessons-open`, only when marked) one question per
  page (`DateStep byDay`, `TimeStep minuteStep={15}`, Choices; `klub-slot-open`) and the type form (`klub-type-save`).
- **Raspored** reads `lessonsSvc.mine` with the bookings (`lessonPicked` for Za koga; `schedule-lesson-<id>`, 🧑‍🏫). The board marks
  coaches and keeps the club's types in the console's Privatni sati ("The console" above).

## The ladder and challenges (task 73, `../docs/PLAN.md` §4.20)

**The rules are `utils/ladderView.ts`** (pure; its test holds the copies to the API's `ladder/ladderRules.ts` and
`matchResults/matchResultRules.ts`, imported); the service is `library/services/ladderService.ts` (mine, a ladder, join, leave, a player,
challenge, a challenge's page, answer, pick, withdraw, booking, result, confirm, dispute, decide; the board's club page, save, moves,
move). Both ☰ rows name the feature `ladder` (`utils/featureGate.ts`). **A challenge has no chat**: none of the three screens imports one.
- **"Moje" › ☰ › Rang-lista** (`screens/LadderScreen`, `ladder` with an optional `ladderID`, `/rang-lista/:id`; after Privatni sati): my
  ladders (one opens at once), the ladder with **my place on top** (`ladder-answer`), **Koga možete izazvati** (`ladder-target-<p>`, a line
  for why not), my challenges with what each waits for (`ladder-challenge-<id>`), the order (`ladder-player-<p>` → the player's page and
  results), **Pridruži se** the bottom button (`ladder-join`; Za koga? `ladder-join-whom-<m>` with children) asking on the page with **the
  plain notice** (`ladder-join-ask`: the name, the place and the results are shown to the club's members on this ladder), Izazovi asking
  (`ladder-challenge-ask`), Napusti rang-listu (`ladder-leave-<p>`), Više › Pomaci; the board (`ladder.CanEdit`) **Pomakni ručno**
  (`ladder-move-hand`: a Stepper, then the reason).
- **A challenge's page** (`screens/ChallengeScreen`, `challenge`, `/izazov/:id`; from the ladder and the six challenge alerts): Facts, the
  bottom button its first action -- **Prihvaćam · Odbijam** (`challenge-accept`: Kada možete igrati? up to three times, DateStep and TimeStep,
  then Pošalji; Odbijam asks), **Odaberite termin**, **Rezerviraj teren** (`challenge-book` → `bookCourt` with `challengeID`: the club, for
  whom, the opponent as the player and the day preset by `challengeBookingPreset`; after Rezerviraj, `ladderSvc.booking`), **Upiši
  rezultat** (`challenge-enter`: Kako je završilo? Odigran meč / Predaja bez igre (w.o.) / Odustajanje tijekom meča, the score typed from the challenger's side, who won or gave up,
  the summary, Spremi), **Potvrđujem · Ne slažem se** (the reason's page), the board's **Odluči** (stands / corrected / void and a note),
  Povuci izazov asking.
- **"Klub" › ☰ › Rang-liste** (`screens/KlubLadderScreen`, `klubLadder`, roles president, secretary, coach -- the coach reads; after Tereni):
  KlubBar, the disputes (`klub-ladders-dispute-<id>` → the challenge's page), the ladders (`klub-ladders-row-<id>` → the ladder),
  Više › Uredi, **Nova rang-lista** (`klub-ladders-new`) one question per page: the name, the sport (racket sections), who may join (and
  the groups), the summary with each rule a row → a Stepper page, the unanswered rule's Choices and the open / closed switch, Spremi.
- The console's **Rang-liste** (`screens/club/LaddersScreen.tsx`, `/club/ladders`, `feature: 'ladder'`): the disputes with Odluči, the
  ladders with the form, a ladder's order with Pomakni (a place and a reason) and its moves.

## Tournaments (task 74, `../docs/PLAN.md` §4.21)

**The rules are `utils/tournamentView.ts`** (pure; its test imports the API's `tournaments/tournamentRules.ts` for the names); the service
is `library/services/tournamentsService.ts` (mine, a tournament, an event, enter, answer, withdraw, a match, result, confirm, dispute; the
board's club list, save, an event's save and status, seeds, draw, knockout, schedule; `tournamentDrawPdfPath`, `tournamentOrderPdfPath`).
Both ☰ rows name the feature `tournaments` (`utils/featureGate.ts`). **The names in a draw are the club's members' only**: no web page of
the site shows a tournament, and the service's types carry names only.
- **"Moje" › ☰ › Turniri** (`screens/TournamentsScreen`, `tournaments` with an optional `tournamentID` / `eventID`, `/turniri`,
  `/turniri/:id`, `/turniri/disciplina/:id`; after Rang-lista): the clubs' tournaments (`tournaments-row-<id>`), Čeka vas (a partner's
  question `tournaments-partner-<entry>` → **Igram u paru · Ne mogu**; a result to confirm `tournaments-confirm-<match>`), my matches
  (`tournaments-match-<id>`); a tournament's events (`tournament-event-<id>`); an event's page: the answer, the facts, **Prijavi se** the
  bottom button (`tournament-enter`: Koga prijavljujete? `tournament-whom-<m>`, Tko je partner? `tournament-partner-<m>`, the asking page
  `tournament-enter-ask` with the fee), my entries with Povuci prijavu (`tournament-withdraw-<entry>`, asking), **the draw as a list round
  by round** (`tournament-draw-<key>`, the byes `tournament-byes-<key>`, the groups' tables `tournament-table-<letter>`, a match a row →
  its page).
- **A match's page** (`screens/TournamentMatchScreen`, `tournamentMatch`, `/turnir-mec/:id`; from the draw, Početna and the six alerts):
  the answer, Facts, **Upiši rezultat** (`tournament-match-enter`: task 73's walk -- Kako je završilo?, the sets from side 1's view, who
  won or gave up, the summary, Spremi), **Potvrđujem · Ne slažem se** (`tournament-match-confirm`, the reason's page), the referee's
  line "Rezultat s terena vrijedi odmah", Ždrijeb discipline.
- **Početna's "Meč danas"** (`homeTiles.ts` tile `match`, `home-tournament-match`): the day's matches of my people (the API's
  `tournamentMatches`), the hour or "ne prije", the sides, the court.
- **"Klub" › ☰ › Turniri** (`screens/KlubTournamentsScreen`, `klubTournaments`, roles president, secretary, coach; after Rang-liste):
  KlubBar, the tournaments (`klub-tournaments-row-<id>`), **the day's order of play per court** (`klub-tournament-court-<name>`, Dan →
  Koji dan? `klub-tournament-day-<day>`), a match (`klub-tournament-match-<id>`) → its page, where the referee enters the result at once.
  Everything else (the tournament, events, entries, seeds, the draw, the order of play, the PDFs) is the console's.
- The console's **Turniri** (`screens/club/TournamentsScreen.tsx`, `/club/tournaments`, `feature: 'tournaments'`): the tournaments and
  their events, the entries (Dodaj prijavu: a member or a guest), the seeds (Uzmi s rang-liste), Ždrijeb / Novi ždrijeb / Ždrijeb
  završnice, the groups' tables, the matches (Raspored with the bookings in the way and "Otkaži rezervacije (n) i stavi meč", Rezultat,
  Potvrdi, Upiši točan), Raspored mečeva per day, PDF ždrijeba and PDF rasporeda (`services/tournamentsFileService.ts`).

## Team matches (task 79, `../docs/PLAN.md` §4.24)

**The rules are `utils/teamMatchView.ts`** (pure; its test imports the API's `teamMatches/teamMatchRules.ts` and holds every copy to
it); the service is `library/services/teamMatchesService.ts`. Only a club with the feature `matches` (a team section) sees any of it.
- **Termin › Utakmica** (`screens/TeamMatchScreen`, `teamMatch` with `eventID` + `date` or `teamMatchID`, `/utakmica/:id/:date`,
  `/utakmica/:id`; EventScreen's tile `event-match` by `matchRowShown`): the answer, the facts, and by the API's `my`: Podaci o utakmici,
  **Sastav** (the 🩺 icons from ONE `useMedicalIcons`, only once the squad's page opens), **Postava** with Kad igrači vide postavu?,
  **Pošalji poziv**, **Zapisnik uživo**, Rezultat rukom, Podijeli izvještaj. Every question is an `Ask` on the page.
- **The taps go through their own outbox** (`utils/teamMatchOutbox.ts`, `stores/useTeamMatchOutboxStore` 'team-match-outbox',
  `hooks/useTeamMatchOutbox`), flushed by the attendance runner after the sheets. A batch is idempotent by each tap's `ClientID`.
  The restart waits while taps wait (`restartHold`), and the sign-out question counts them (`match.logoutUnsent`).
- **"Klub" › ☰ › Utakmice** (`screens/KlubMatchesScreen`, `klubMatches`, `/klub/utakmice`; the president, the secretary, the coach,
  the team manager): Sljedeće · Odigrane by group, Sezona momčadi. The import, the age limit and the CSV are the console's
  (`screens/club/MatchesScreen.tsx`, `/club/matches`, `feature: 'matches'`; `services/teamMatchesFileService.ts`).

## Votes (task 80, `../docs/PLAN.md` §4.25)

**The rules are `utils/voteView.ts`** (pure; its test imports the API's `votes/voteRules.ts` for every word); the service is
`library/services/votesService.ts`. The polls of task 24 are untouched.
- **☰ › Više › Glasanja** (`screens/VotesScreen`, `votes`, `/glasanja`; "Moje", beside Odluke): the minors' consents waiting first (**Privola za
  glasanje: <name>** → the text, Pristajem · Ne pristajem: `MemberConsentSet` purpose `minor_vote`, 14–17 only), then each vote with "Imaš pravo
  glasa" or why not per member.
- **One vote** (`screens/VoteScreen`, `vote`, `/glasanje/:id`; where `vote_called`, `vote_cancelled`, `vote_objection_decided` open): the notice
  first, my rows on the frozen roll, "Popis birača zaključan <day>", the board's changes, my objections (Povuci prigovor asking), the rules with their
  articles; **Prigovor na popis** (Za koga je prigovor? with several, the text 5–500, Pošalji prigovor), only while the vote has not started. A
  helper (pratnja) sees no vote.

## Volunteers (task 83, `../docs/PLAN.md` §4.28)

**The rules are `utils/volunteerView.ts`** (pure; its test imports the API's `volunteers/volunteerRules.ts` and holds the age rule, the
hours' check and the contract's reasons to it on 400 random cases); the service is `library/services/volunteersService.ts` (no type a
member reads carries an e-mail, a phone, an OIB or an address).
- **☰ › Više › Volontiranje** (`screens/VolunteeringScreen`, `volunteering`, `/volontiranje`; "Moje", after Glasanja): a minor's
  **Privola za volontiranje** waiting first (`components/VolunteerConsent`: the text, Pristajem · Ne pristajem = `MemberConsentSet`
  purpose `volunteering`), hours to answer (**Točno** · **Nije točno** with a reason), the open actions, the actions I lead, my sign-ups,
  my confirmations (an issued one opens its PDF) and **Trebam potvrdu** (asking on the page).
- **One action** (`screens/VolunteerActionScreen`, `volunteerAction`, `/volontiranje/:id`; where `volunteer_signup`, `_decided`, `_hours`,
  `_cancelled` open): the facts, the contract's line (why it must be written), a row per person of mine (Prijavi se, Odustani od akcije, the consent first);
  **Prijavi se** walks Za koga? → only what the club does not know (the birth date, the sex, the citizenship) → Želite li pisani ugovor?
  → the summary. **The leader** sees the action's volunteers (names only): Prihvati · Odbij, Upiši sate (DateStep `byDay`, two TimeSteps
  by 15), a correction or Obriši while not confirmed.

## The club's plan: the console's, never the phone's (task 84, `../docs/PLAN.md` §4.29)

- **The phone app sells nothing**: no price, plan, trial, "buy" or link to one, in any text or source of the app and the library
  (`naTerenuApp/__tests__/neutralPlan.test.ts` searches them; so the console's services for it live in `naTerenuSrv/src/services/`).
- A page of a gated feature draws `<ReadOnlyNote feature="…" clubID?>` first (`utils/readOnlyNote.ts`, over `GET /clubs` `readOnly` in
  `useClubsStore`): "Uređuje se u konzoli kluba" for the board, a neutral sentence for the others. Buttons stay; the API refuses.
- **The console**: `/admin/subscriptions` (+ `/prices`, `/switch`, `/:clubID`; admin's build only, texts `subscriptionsAdmin`), `/club/plan`
  (the president and the treasurer, texts `clubPlan`), `components/AppShell/PlanBar` on a page whose menu entry's feature is read-only
  (`planFeatureOf` in `navigation/menu.ts`).

## Chat in the app: Poruke with the ten safeguarding rules (task 18, PLAN §4.9)

weAndMe's chat screens ported onto the club (`screens/MessagesScreen/`: `index.tsx` the screen in both modes, `MessageBubble`, `Composer`,
`ChatInfoPanel`, `NewChatPanel`, `PollForm`, `PhotoViewer`, `ChatAvatar`, `messagesModel.ts`, `format.ts`, `styles.ts`; `ActionSheet` went in task 54) over the
library's **`chatService`** (`CHAT_LIMITS` = the API's `chatRules.ts` constants). **Every rule is the API's; the app decides none** -- it shows
what arrived and the API's sentence on a refusal.

- **Poruke** is the tab in both modes (`/poruke`, `/klub/poruke`): "Moje" = every club, with several clubs **Klub: Svi klubovi** a row
  (`chat-filter`) → **Koji klub?** (`Choice`s, `chat-filter-<club>`; task 54, the 31.6 pt chips went), "Klub" = the active club's.
  **Since task 54 (one hand, `docs/LAYOUT-ONE-HAND.md` §2 "Poruke")** the list is a `Page` in the tab: **Razgovori · Obavijesti (n) ·
  Ankete (n)** one `Segment` (`messages-segment-*`; they stacked), each conversation a `Row` (`chat-conv-<id>`; `utils/chatView.ts`
  `conversationRow`: the title, "🔕 utišan" / "🔒 samo čitanje" in words, the club, the last line with a system line in words, the time,
  **bold and a `badge` "nepročitano: n" while unread**, grey when muted), a failed read a "Pokušajte ponovno" row (`chat-list-error`),
  the empty text as before. ✏️ **always opens Nova poruka**; since task 55 the writers' **＋ Nova obavijest** / **＋ Nova anketa** are the
  Obavijesti / Ankete segment's bottom button (`messages-announcement-new`, `messages-poll-new`; `utils/messagesSegments.ts` `mayAnnounce`,
  the old rule), each segment has a spinner while its read runs and a "Pokušajte ponovno" row when it failed
  (`messages-announcements-failed`, `messages-polls-failed`; the stores' `loading` / `failed`), and "Anketa: savjetodavno, nije odluka
  kluba" is the Ankete segment's line (`messages-polls-notice`). The list → the thread (`SwipeBackWrapper` level; ⓘ O razgovoru a 44 pt round button `chat-info`, pressed before the view came it opens once the view does;
  **Starije poruke** a row `chat-load-earlier`; the day lines and the system lines at 13 pt in words; "… piše" goes after 4 s by one
  one-shot timer while `live`, `chat-typing`): replies, reactions (eight; **under the bubble as text** "👍 3 · ❤️ 1 · i vi",
  `chat-reactions-<id>`), photos (`services/chatPhotos.ts`, `utils/pickAttachment.ts pickPhotos`, the picker run by the thread after
  rule 6's check; a tap opens **the photo viewer**, `PhotoViewer`, task 55: ✕ a 44 pt RoundButton `chat-photo-close`, "2 / 5"
  `chat-photo-count`, **‹ Prethodna · Sljedeća ›** `chat-photo-prev` / `chat-photo-next` with two or more, the swipe kept, a picture that
  cannot be loaded says so `chat-photo-failed-<id>`; `utils/photoViewer.ts`), polls (**each option a chosen `Row`**, `chat-poll-option-<o>`, offered only while open and writable), read marks,
  typing. **A tap on a bubble opens the message's page** (`chat-bubble-<id>`; the 350 ms long press opens the same page; an inner
  level, `chat-message-page`): the sender and time its answer, the message in full, then the rows `utils/messageActions.ts` gives
  (**exactly the old sheet's rules**): **Reakcija** (`sheet-react`) → the eight as `Choice`s (`chat-react-<emoji>`, mine chosen and
  said), Odgovori (`sheet-reply`), Kopiraj (`sheet-copy`), Zatvori anketu (`sheet-closePoll`, asking `chat-close-poll-ask`), **Prijavi
  poruku** (`sheet-report`) → **Zašto prijavljujete poruku?** (`sheet-<reason>`) → **"Prijaviti poruku?"** (`chat-report-ask`,
  Odustani · **Prijavi** `chat-report-send`; the told line `chat-reported` on the thread, tapped away, replaced the alert's OK), Obriši
  za mene (`sheet-deleteMe`, `chat-delete-me-ask`), Obriši za sve (`sheet-deleteAll`, `chat-delete-all-ask`, the 90-day sentence where
  minors are). **The composer** (`Composer`, its state in the thread): ＋ Dodaj (`chat-attach`) → **a page of three rows** Kamera ·
  Galerija · Anketa (`sheet-camera|gallery|poll`), the field at the bottom button's height (`chat-input`), ↑ Pošalji (`chat-send`, a
  filled `RoundButton`), the reply bar's ✕ (`chat-reply-cancel`) and each picked photo's ✕ (`chat-photo-remove-<i>`) 44 pt, rule 6's
  notice (`chat-photo-consent`); **leaving with a draft asks** "Odbaciti poruku?" (`chat-discard-ask`; the swipe, Android's back,
  Esc and VoiceOver's Z too). Poruke' levels carry VoiceOver's Z (one `onAccessibilityEscape` → `goUpSwipeBackLevel`). **＋ → Anketa** (`PollForm`, task 55: one
  question per screen, levels nested in it) -- **Pitanje** (`chat-poll-question`) → **Odgovori** (`chat-poll-answer-<i>`, Return goes to
  the next, ✕ `chat-poll-answer-remove-<i>`, ＋ Dodaj odgovor `chat-poll-answer-add`: the thread's poll rows already use
  `chat-poll-option-<option>`) → **Jedan ili više odgovora?** (a Segment `chat-poll-multiple-one|many`) → **Anketa se zatvara**
  (`chat-poll-close-<none|h1|d1|d3|w1>` Choices, "Svi u razgovoru vide tko je što odabrao.") with **Pošalji** (`chat-poll-send`); each step's
  Dalje `chat-poll-<step>-next` says why it is off; leaving with something typed asks "Odbaciti anketu?" (`chat-poll-discard-ask`): the
  thread's Back on the form's first level goes through `pollBackRef` (the form puts its Back there); the body sent as before
  (`utils/chatPollForm.ts`). **ⓘ O razgovoru** (`ChatInfoPanel`, task 55; `utils/chatInfoView.ts` = the old panel's rules): the answer (the
  title, the club), the roster's rule and the minors' card as text (`chat-info-minors`), then rows: **U razgovoru: n** (`chat-members`) →
  the members (`chat-member-<user>`: the name and why, "🔒 dodan sam" in words -- names, standing, roles, relation, children, never a
  contact) → a member's page (`chat-member-page`; **Ukloni iz razgovora** `chat-member-remove` where the old ✕ was, asking
  `chat-member-remove-ask`); **Dodajte osobe** (`chat-add`, CanManage; the people read when the page opens, a failure a retry row) →
  chosen rows `chat-add-<user>` → **Dodaj odabrane** (`chat-add-chosen`) asking "Dodati odabrane osobe (n)?" (`chat-add-ask`); **Utišaj
  razgovor** a switch row (`chat-mute`); **Naziv razgovora** (`chat-rename`, CanManage) → typed with **Spremi** at the bottom
  (`chat-rename-save`); **Izađi iz razgovora** (`chat-leave`) and **Obriši razgovor kod mene** (`chat-hide`) asking on the page with the
  old alerts' words (`chat-leave-ask`, `chat-hide-ask`). **`stores/useChatStore` is NOT persisted** (no chat text on a disk; no
  offline chat); `revision` re-reads the list, `threadRevision` the open thread; `openLater(id)` opens a conversation when Poruke shows
  (task 45: App.tsx's `openConversation`, for a push `chat_message`, a member's page and a roster, handed to `components/ChatLinks.tsx`).
- **"Nova poruka"** (`NewChatPanel`, the header's ✏️ = `header-new`; task 55 for one hand, `utils/newChatView.ts`): staff's **Nova poruka ·
  Novi razgovor** a `Segment` (`chat-new-direct`, `chat-new-custom`), with several clubs **Klub: …** a row (`chat-new-club`) → Koji klub?
  (`chat-new-club-<id>`), rules 1 and 4's hint as text, the search (`chat-new-search`, 50 pt), the people the API offers as rows with why
  (`chat-person-<user>`; `chat.people`: names and why, a minor marked); no club = "Nema kluba u kojem možete pisati poruke."
  (`chat-new-noclub`; it spun forever), a failed read a retry row (`chat-new-failed`). A tap = a private chat; **117806 on a minor player →
  the offer asked on the page** (`chat-minor-ask`: "Privatni razgovor s maloljetnikom nije dopušten", Odustani `chat-minor-no` · **Poruka
  igraču i roditeljima** `chat-minor-yes`; the dialog `dialog-button-1` went, `e2eTask18ui` taps `chat-minor-yes`); **a minor who taps a
  staff member** gets the same page offering their conversation with that person and their parents where one is on their list ("Otvori
  razgovor s roditeljima"), else the API's sentence with Natrag; any other refusal a line (`chat-new-error`). **Novi razgovor** (staff):
  Naziv razgovora (`chat-new-title`) → Dalje (`chat-new-next`) → the people as chosen rows → **Otvori** (`chat-new-open`; a minor brings their
  guardians). "Klub" mode: `ChatMemberButton` on a member's page (`member-chat`) and
  `GroupChatRows` on a roster (the group's conversation, the parents' one) with its switch `roster-parents-switch` under the roster's Više
  (task 52: `useGroupChats` reads them; the switch is a `Row` switch, and turning it off asks on the page, `roster-parents-ask`).
- **☰ › Prijavi zabrinutost** (`screens/ConcernScreen`, `/zabrinutost` and `/klub/zabrinutost`; NavScreen `concern`): the club, who receives it,
  the text; the police (192) and the duty to report on top. **Task 63 for one hand** (`utils/concernView.ts`): the police's line a row on top
  (`concern-police`; dials 192 on a phone, text in a browser), the duty the answer's line (`concern-duty`), Klub as Choices with several
  (`concern-club-<id>`), `concern-receiver`, the text (`concern-text`), **Pošalji prijavu** at the bottom (`concern-send`) off with "Upišite barem 10
  znakova." above it, the sent state the answer (`concern-sent`, Gotovo `concern-done`, Nova prijava `concern-again`), a failed load a retry row
  (`concern-load-error`; "none" only when there is none, `concern-none`), the intro in Što je ovo?. **"Klub" ☰ › Više › Zaštita djece** (`screens/KlubSafeguardingScreen`, `/klub/zastita`;
  NavScreen `klubSafeguarding`; the contact and the presidents -- the API answers 117839 to anybody else): reports (the text, the handling
  note), the 90-day copies (the contact only: **the reason typed first, then the text**), concerns, the log of openings. The alerts
  `chat_report` / `chat_concern` open it. **Task 63 for one hand** (`utils/safeguardingView.ts`): the root `klub-safeguarding-screen`, what is open
  as the answer with the info as its line (`safeguarding-answer`), the four lists as rows (`safeguarding-list-reports|concerns|kept|opens`; kept the
  contact only, opens when there is one) → their pages (`safeguarding-<list>-page`, the items' rows `safeguarding-report-row-<id>`, `-concern-row-`,
  `-kept-row-`, `safeguarding-open-<id>`), a report / concern page (`safeguarding-report-<id>`, `-concern-<id>`: Što je učinjeno a row
  `safeguarding-note-row` → `safeguarding-note`, **Označi kao riješeno** at the bottom `safeguarding-handle` asking `safeguarding-handle-ask`,
  `-ok`, `-no`), a kept copy's page (`safeguarding-kept-<id>`: the reason `safeguarding-reason`, **Otvori kopiju (zabilježit će se)** at the bottom
  `safeguarding-open`, then `safeguarding-kept-body`); no club `safeguarding-no-club`, a failed read `safeguarding-error` (no spinner forever).
  From an alert it opens the list, then the item.
- The ten rules and where they hold (all in the API's procs; `../api/CLAUDE.md` "Chat" has the procs and codes):
  1 no private chat adult ↔ minor -- the API refuses (117806), the app offers the three-way; 2 the guardians are in, marked "auto", no remove /
  leave button (mute only); 3 under 16 the guardians instead (the roster); 4 private chats only staff ↔ adult and parent ↔ parent of a shared
  group when the club allows -- refused otherwise with the API's sentence; 5 names and roles only (the info panel, Nova poruka); 6 photos refused
  where the club has them off, checked BEFORE a file is picked (`chat.photoCheck`), and the list of who has no "internal photos" consent shown
  to the sender (`chat-photo-consent`); 7 report from a message's page (task 54: the reason, then its question); 8 delete for everyone keeps the copy (the safeguarding screen opens it
  behind a reason); 9 no screen reads a conversation the user is not in (our admin's console: counts only, `ChatCountsPanel`); 10 the concern form.
- `testID`s `chat-*` (task 55 added O razgovoru's, Nova poruka's, the poll form's and the photo viewer's, above), `sheet-*` (the message's page and the attach page since task 54), `concern-*`, `safeguarding-*`, `member-chat`, `roster-chat*`, `chat-info` (a conversation's ⓘ; `header-action-info` from task 47 to 53) and `header-<key>` (`components/AppHeaderNav`, now with an
  accessibility label) are what `api/bin/e2eTask18ui.sh` drives.

## The app on the web (task 06, PLAN §2.4)

The web app **is** naTerenuApp exported with react-native-web (naRedu's way, by way of mojaRunda).

- **Build**: `npm run build:web` → `dist/` (`build:dev:web` / `build:prod:web` for the hosts).
  `public/` holds the page template (`index.html`: Croatian title, `lang="hr"`, the `noindex`
  line the script looks for) and `.htaccess` (the SPA fallback; a missing `.well-known`, `_expo`
  or `assets` file is a 404). `scripts/postWebExport.js` then: refuses a bundle that names another
  environment's API (Metro's cache: every build passes `--clear`; from task 35 to 2026-12-18 it refused every build,
  because `configEnv.ts` called `profileOf()` and a call is not folded, so every bundle kept all three configs; **since
  2026-12-18 `configEnv.ts` compares `EXPO_PUBLIC_APP_ENV` to the names as literals**, an export folds the pick and keeps
  only its own config, and `environment/__tests__/configEnv.test.ts` holds the names to `profileOf`'s: `../ORDERTODO.md` ›
  *Waiting for you* › 37, item 3), writes `robots.txt` (prod
  allows only `/k/`), and for dev / prod `.well-known/`. `npm run preview:web` (4975,
  `scripts/previewWeb.js`) serves `dist/` by the same rules; keep the two alike.
- **Routes**: one table, `navigation/webRoutes.ts` (its header lists every address). Tabs:
  `/` (Početna, or Danas on a device in "Klub" mode), `/raspored`, `/poruke`, `/izbornik`, `/klub`,
  `/klub/grupe`, `/klub/poruke`, `/klub/izbornik`. Screens: `/k/<slug>/upis` (also `/k/<slug>`),
  `/p/<code>`, `/djeca`, `/djeca/<id>`, `/prijava`, `/registracija`, and **every ☰ row by its
  `path` in `appTabs.ts`** (`/clanarine`, `/privole`, `/klubovi`, `/profil`, `/postavke`,
  `/pomoc`, `/obavijesti`, `/prijava-kluba`, `/klub/dogadaji` (Termini), `/klub/evidencija`, `/klub/popis`, `/klub/clanovi`,
  `/klub/upisi`, `/klub/obavijesti`, `/klub/lijecnicki`, `/klub/duznici`, `/klub/blagajna`,
  `/klub/ankete`, `/klub/odluke`, `/odluke`, `/klub/obveze`, `/zabrinutost`, `/klub/zabrinutost`, `/klub/zastita`, `/posebno-uvjerenje`, `/klub/profil-trenera`); task 19: `/obavijest/<id>`, `/obavijest/<id>/ispravak`,
  `/klub/obavijesti/nova` (☰ › Obavijesti kluba is `/klub/obavijesti`); task 16: `/termin/<event>[/<day>]` (one event, either mode), `/klub/dogadaji/novi`,
  `/klub/dogadaji/<event>[/<day>]/uredi`; task 17: `/klub/evidencija/<event>/<day>` (one sheet; ☰ › Dolasci is `/klub/evidencija`); task 24: `/anketa/<id>`,
  `/klub/ankete/nova`, `/odluka/<id>`. A new address is one row there (or a row's `path`); a screen
  with no row keeps the address under it. `/p/` will be printed on letters: never rename it. The
  mailed links (`/verifyemail`, `/newpassword`, `/invite`) and `/u/<token>` are the **site's**.
- **History** (`navigation/webHistory.ts`): the stores stay the truth; every change pushes an
  entry, a change that equals the entry before is `history.back()` (so the app's Natrag is the
  browser's back), back / forward restore the entry's state. A correction (sign-in, sign-out, a
  tab the mode does not have) must call `replaceNextWebEntry()` first.
- **Signed out** (the same on a phone): sign-in is the pushed screen `auth`
  (`screens/SignInScreen`), and an effect in `App.tsx` keeps it on top unless the top is a
  **public screen** (`PUBLIC_SCREENS` in the navigation store: `signup`, and since task 46 `whatIs`, the form's Što je ovo?). No
  tab is drawn.
  A private address opened signed out waits under sign-in and shows after it, at its address.
- **`requireAccount(screen?)`** (`App.tsx`; the tabs' `screenProps` and incoming links use it): signed in
  it pushes; signed out it puts sign-in over the screen (or, with no screen, over what is there:
  the form's **Prijavite se i pošaljite**, "Pošalji" until task 61), and signing in comes back. **What was typed must live in a store, not in
  component state**: a screen is drawn again when sign-in covers and uncovers it.
  `stores/useSignupDraftStore` (per slug, persisted, wiped by a sign-out) does that for the form, **and since task 61 for its step**
  (the path walked: the sign-in comes back to the summary).
- `screens/SignupScreen` is the real form since task 11 (above). `CLAIM_CODE` in `webRoutes.ts` is the real code's shape (ten symbols, an optional dash).
- **"Klub" mode from an address** (`/klub/…`): the address sets the device's mode. With no active
  club after this session's `GET /clubs`: the only club is set on the server and the screen
  stays; with several, "Moje" with the switcher open; with none, "Moje". An address only opens a
  screen: a `/klub/…` row typed by somebody without that role must show what the API allows.
- **Get-the-app bar** (`components/GetAppBar`, `utils/getTheApp.ts`): iPhone / iPad / Android
  browsers only, its own row above the app (it never covers a form), ✕ hides it for a day
  (`naTerenuApp_getAppBarHiddenUntil`), never in the phone app. Task 47: ✕ `get-app-hide` and Preuzmi `get-app-download`, both
  44 pt; in a wide window (an iPad's browser) at the top of the app's column ("The frame" above).
- **A wide window and Esc** (task 47): above 700 pt the app is one centred 600 pt column, and Esc is Natrag ("The frame" above). Store links: `GET /check/version`
  (`store_url_ios_naterenu` / `store_url_android_naterenu`), placeholders until set.
- **Universal links / App Links**: `appLinks.js` (prefixes `/k/`, `/p/`; hosts per profile; the
  ids come from **`../naTerenuWeb/appLinks.json`**, the one file the owner fills in) feeds
  `app.config.js` (`associatedDomains`, Android `intentFilters`; dev and prod only) and the
  export's `.well-known/apple-app-site-association` and `assetlinks.json`.
- **Gotchas**: no `Alert.alert` (`appAlert`); the token and the device ID are in localStorage on
  the web (the token store's AsyncStorage side, task 36; a phone keeps both in the keychain), and `clearAllAppData` sweeps localStorage at a sign-out, keeping only `ALWAYS_KEPT`;
  no push on the web (`pushNotifications.web.ts`; the socket covers an open page); nothing
  browser-only without `Platform.OS === 'web'`; the library's sign-up form keeps the sign-in form
  mounted under it (a test must not assert it is gone); the built app is faster than Metro, so a
  test waits for the data, not for the screen.
- **Checks** after a change here: `npm run typecheck`, `npm run build:web`, `npm run bundle:ios`,
  `bin/CheckI18nKeys.sh --all`, `e2eTask06.sh`, and `APP=http://localhost:4975 e2eTask05.sh`.

## Step-up re-authentication (PLAN §2.5)

For the few writes where "signed in" is not enough: the person types their password again.

1. `ActionButton` with `reauth` asks for the password, calls `POST /user/reauth` (any signed-in
   user) and gets a **proof**: five minutes, this user, this session, kept in memory only
   (`utils/reauth.ts`).
2. `run(_, proof)` hands it to the service, which sends it as **`X-Reauth-Proof`**
   (`clubsService`: the last argument; `clubsAdminService`: `reauthHeaders(proof)`).
3. The API's `@RequireReauth` refuses without it (46901), with a bad one (46902) or an expired
   one (46903); `ActionButton` then asks again by itself. So a button that did not know its route
   was gated still works: it is asked once.

Behind it today: **a club's bank account** (add, change), **changing the president** (giving the
president's role, taking one away; for the president and for our admin alike), removing a guardian
link (our admin), erase / export, maintenance on, config floors. Giving a role is gated only when
the role is the president's; taking one away is decided by the proc (only it knows the row is a
president's), so the remove buttons set `reauth` on a president's row and rely on step 3 otherwise.
Task 21 put the criminal-record data behind it the same way: every check / ban / step / lift button in `BackgroundPersonPanel`, and the
club settings' save when `SecretarySeesBackground` changes.

## Deploy (written, not run; every export checked with `DRY_RUN=1` for dev and prod on 2026-11-13, task 27; the five on 2026-12-23, task 76)

`bin/exportSrvToAWSgen.sh` builds and packs the console with its own
`src/naTerenuSrv/bin/deploySrvVersion.sh`; `TARGET=dev` (the default) or `prod`. **Two archives since task 76**: no flag =
our admin's (`build:<target>` → `dist/` → `srv_<target>_<stamp>.tar.bz2`, admin(.dev).naterenu.app), **`--klub`** = the clubs'
(`build:klub:<target>` → `dist-klub/` → `klub_<target>_<stamp>.tar.bz2`, klub(.dev).naterenu.app). Each archive is `web/`, `bin/`
(`deploySrvVersion.sh`, `basicSrvExports.sh`, `checkSrvBundle.sh`), `TARGET` and `CONSOLE` (staff | klub). **`src/naTerenuSrv/bin/checkSrvBundle.sh
<dir> <dev|prod> <staff|klub>`** reads the bundle itself (only `assets/*.js`: the maps carry every profile's text): `index.html`,
`.htaccess`, `noindex`, no react-native, this environment's API and none of the other's hosts, this build's mark and not the other's,
and for klub no `/api/v1/admin/`; the export runs it before packing, the deploy on the staged bundle. **`deploySrvVersion.sh
[--klub]`** (one script, `basicSrvExports.sh` `SRV_CONSOLE`): `--klub` deploys only into `/var/www/klub(.dev).naterenu.app`
(`KLUB_DOCROOT_ONLY`), our admin's never into a `klub.*` docroot; it refuses the other console's archive and one without
`CONSOLE` (made before task 76); its backups and live copy are its own (`klubbackups/`, `klubrunning/`; admin's stay
`srvbackups/`, `srvrunning/`); `--list`, `--rollback` and the live check (`/` = the deployed index.html, `/club/overview` or
`/users` 200, the `X-Robots-Tag`) work for both. Tried in a temporary home (`HOMEDIR_REHEARSAL=1`, a Vite preview as Apache):
deploy, a second deploy, rollback, and every refusal. `__tests__/klubRelease.test.ts` holds the scripts to `hosts.ts`, the
console's and the site's configEnv. Nothing is
deployed: the domain `naterenu.app` exists (2026-12-09), the server homes do not (`../ORDERTODO.md`). `bin/exportWebToAWSgen.sh` does the same
for the site (`src/naTerenuWeb/bin/deployWebVersion.sh`), and refuses a bundle without
`.htaccess`, `robots.txt`, the universal-link files, or (dev) its `noindex`.
`bin/exportAppWebToAWSgen.sh` does it for the app's web build (`build:dev:web` /
`build:prod:web`, `src/naTerenuApp/bin/deployAppWebVersion.sh`): it refuses a bundle without
`.htaccess`, `robots.txt` or the universal-link files, and the server script refuses an archive
built for the other environment.
