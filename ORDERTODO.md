# Na Terenu — publish a new version

Top to bottom. Every command is copy-paste; each block starts with its own `cd`.
One version for everything, typed in `APPVERSION.txt`: the API (`api/`, its server steps in
`api/ORDERTODO.md`), the console (`app/src/naTerenuSrv`), the site (`app/src/naTerenuWeb`) and the
app (`app/src/naTerenuApp`: parents, players, coaches and the board on iOS and Android, and the same
Expo app built for the browser, where a parent lands from a club's sign-up link or a letter's claim
code). This is the long version, with every reason. The short lists:
- `PUBLISHNEWcode.md`: a new version on your phone, by cable;
- `PUBLISHNEWdev.md`: A, the same version to TestFlight and Play internal testing, with the API, the
  console, the site and the web app on the dev server first (`api/ORDERTODO.md`); B, a fix to the
  app's JS, translations or images over the air, with no new version; C, creating the EAS projects;
- `UPUTE.md`: running the app and checking it, in Croatian, with every task's phone checks (§6).

The order is every app's (`~/_mycode/_docs/BUILD-SCHEMA.md` §3). What only you can do, task by
task, is the last part: *Waiting for you, per task*. What stands between the first version and a
live pilot club (the name and the domain, the company, the lawyer, the accountant, a bank statement
sample, AWS, the server) is `docs/GO-LIVE.md`; the rehearsal of every flow is `docs/REHEARSAL.md`.

The app has three variants (`app/CLAUDE.md` › *The app*), picked by `EXPO_PUBLIC_APP_ENV`:

| variant | the app | how it reaches a phone | its API |
|---|---|---|---|
| `coding` | Na Terenu Code, `com.staronaut.naterenu.code` | your phone, by cable (step 7); the web app from Metro, `http://localhost:8095` | the Mac, `<Metro host>:5190` |
| `development` | Na Terenu Dev, `com.staronaut.naterenu.dev`, channel `development` | TestFlight, Play internal testing (step 7 A); the web app on `app.dev.naterenu.app` | `api.dev.naterenu.app` |
| `production` | Na Terenu, `com.staronaut.naterenu`, channel `production` | the App Store, Google Play (later); the web app on `app.naterenu.app`, the host printed on the clubs' letters | `api.naterenu.app` |

**Where it stands (2026-12-23):** released to **dev**, not to prod. **0.0.1** went out on 2026-12-18: the API, the
console, the site and the web app on the Staronaut box (`api.dev`, `admin.dev`, `dev` and `app.dev.naterenu.app`),
and Na Terenu Dev 0.0.1 (3) on TestFlight, checked on the phone. **0.0.2** (2026-12-23) needed a new build (the icon):
the dev home runs API 0.0.2 on DB version 26, and Na Terenu Dev 0.0.2 (4) is built for TestFlight (`PUBLISHNEWdev.md`
B lists the builds). Git started with `HI: 0.0.1`; the tags are `v0.0.1`, `db-20`, `v0.0.2`, `db-26`.

**Not yet: prod.** Its home, `.env`, database, DNS, vhosts and certificate are ready since 2026-12-18
(`api/docs/RUNBOOK-environments.md` §1–§4), but nothing is deployed there: it waits for the box's resize to
`t3.medium` (`docs/GO-LIVE.md` B). The prod EAS project and App Store record don't exist, and Android is deferred
(owner, 2026-12-17). So today a release is steps 1–9 with **dev** in steps 6 and 7.

---

## 1. Set the version — the only place it is typed

```
cd ~/_mycode/naTerenu
cat APPVERSION.txt                   # the version now
echo 0.0.3 > APPVERSION.txt          # the next one: 0.0.3, 0.1.0 ... (/changes raises it itself when an update is not possible)
node bin/syncVersion.js              # copies it into api/package.json, the app's package.json and app.json, the console's and the site's package.json
```

Every prebuild, EAS build, console or site build and API build also runs `syncVersion.js` by
itself, so forgetting this step is safe. The iOS build number and the Android `versionCode` are not
yours to set: EAS raises them on every store build (`eas.json` `autoIncrement`; with
`appVersionSource: local` it writes the new number into `app.json`: commit it with the release). The
fingerprint leaves the version and the build numbers out (`fingerprint.config.js`), so a raised
version alone does not start a new runtime.

## 2. Write what changed

Ask Claude:
> /changes

It fills the files below for the version in `APPVERSION.txt`, from the work since the last `HI:`
commit (the last one is `HI: 0.0.2`, 2026-12-23). If `APPVERSION.txt` is still the last `HI:` commit's version, the work is an update of it when one is possible:

| `APPVERSION.txt` | last commit | written as | commit message |
|---|---|---|---|
| 0.0.1 (the first) | none | version 0.0.1, the `[Unreleased]` work becomes its entry | `HI: 0.0.1` |
| 0.0.2 (raised) | `HI: 0.0.1` | version 0.0.2, a new entry | `HI: 0.0.2` |
| 0.0.1 (the same) | `HI: 0.0.1` | 0.0.1 update 1, its own entry on top (not inside 0.0.1's) | `HI: 0.0.1 update 1` |
| 0.0.1 (the same) | `HI: 0.0.1 update 1` | 0.0.1 update 2, its own entry on top | `HI: 0.0.1 update 2` |
| 0.0.1 (the same), no update possible | `HI: 0.0.1` or `HI: 0.0.1 update N` | raised to 0.0.2 by `/changes`: version 0.0.2, a new entry | `HI: 0.0.2` |

**An update first, a new version only when it must be** (owner, 2026-11-30; `~/_mycode/_docs/BUILD-SCHEMA.md` §3).
While an update can reach the installed build, the release is an update and `APPVERSION.txt` stays. When it
can't (the fingerprint is not the installed build's, or another limit in these documents), `/changes` raises
`APPVERSION.txt` itself (the last number + 1) and writes a new version, which needs a new build
(`PUBLISHNEWdev.md` A).

`/changes 0.0.2` first raises `APPVERSION.txt` to 0.0.2. Claude ends with the commit line for
step 9; it does not commit. An update is what goes over the air (*A fix over the air* below): JS
only. If the work since the last `HI:` touches anything native, it is a new version.

It fills:

| file | language | who reads it |
|---|---|---|
| `CHANGELOG.md` | English | developers; the full technical log (`[Unreleased]` until the first release) |
| `HRCHANGES.md` | Croatian | you, to send to the clubs; newest version on top |
| `app/src/naTerenuApp/assets/changelog.json` | Croatian and English (`changes.hr`, `.en`) | the app and the web app: Izbornik › Postavke › O aplikaciji Na Terenu › Verzija › NOVOSTI (also Postavke › Novosti) |
| `app/src/naTerenuSrv/assets/changelog.json` | one line each, Croatian / English | our own notes on the console |

And any other `assets/changelog.json` outside `node_modules` (none today: the site has none;
`find . -name changelog.json -not -path '*/node_modules/*'` lists them). Both changelog.json files
already hold a `0.0.1` entry dated 2026-11-11 (tasks 03 and 05), written before the schedule,
messages and fees existed ("Raspored, poruke i članarine dolaze u sljedećim verzijama"): the first
`/changes` rewrites that entry for everything 0.0.1 holds, it does not add a second `0.0.1`.

The `version` in the app's changelog.json must be exactly the one in `APPVERSION.txt`: that is how
NOVOSTI marks it "Ova verzija" (the first entry with the app's version). An update keeps
`"version"` and adds `"update": N` (`{ "version": "0.0.1", "update": 1, … }`); NOVOSTI titles it
"v0.0.1, ažuriranje 1" (`settings.changelogUpdate`, `screens/SettingsScreen` reads `update`
already). Only what a parent, a player, a coach or the board can see goes into the app's
changelog.json and `HRCHANGES.md`.

## 3. Checks

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm test                                      # every app and library test (task 35): the plumbing, the locales, the changelogs (~5 s)
npm run typecheck                             # the app (phones and web), with ../library and the tests
npm run bundle:ios                            # the iOS JS bundle (expo export): "it builds"
npm run build:web                             # the web app: export + scripts/postWebExport.js
```

```
cd ~/_mycode/naTerenu/app/src/naTerenuSrv
npm run build:dev                             # our admin's console: typecheck + the build that ships (dist/)
npm run build:klub:dev                        # the clubs' console, the same source (dist-klub/, task 75)
grep -c react-native dist/assets/*.js dist-klub/assets/*.js; ls dist/.htaccess dist-klub/.htaccess   # 0 on every line, both files there
bash bin/checkSrvBundle.sh dist dev staff && bash bin/checkSrvBundle.sh dist-klub dev klub   # each build's API, mark and routes (task 76)
```

```
cd ~/_mycode/naTerenu/app/src/naTerenuWeb
npm run build:dev                             # the site: typecheck + the build that ships
```

```
cd ~/_mycode/naTerenu/app
bash bin/CheckI18nKeys.sh --all               # hr, en; shared, app, help, srv, the site's; and the keys the code asks for
bash bin/CheckLegalVersions.sh                # the legal versions: API = library = the site; the consent texts; the DPA draft = /dpa
```

```
cd ~/_mycode/naTerenu/api
pnpm test                                     # every API spec (jest), the 17 *.db specs on a throwaway MySQL each (~1.5 min)
npm run build && npm run test:platform        # the platform end to end, the built API on its own throwaway MySQL, nothing sent
bash bin/CheckErrorCodes.sh                   # the error registry = the i18n files' errorcode block
bash bin/CheckS3UrlColumns.sh
bash bin/CheckEraseCoverage.sh                # export / erase cover every user column; reads naTerenu_code, changes nothing
bash bin/CheckDataRights.sh --db              # every table (of mysql/tables/ and of naTerenu_code) is a row of api/docs/DATA-rights.md
bash bin/CheckDbTimezones.sh                  # MySQL's time-zone tables (Zagreb's wall-clock time in the calendar and the daily steps)
bash bin/CheckSensitiveProcs.sh               # every proc that touches health or criminal-record data writes the sensitive-data log
npm run build && PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/CheckMemberResponses.sh   # the API from dist/: no member-facing route leaks a contact; port 5190 free
bash bin/rehearsal.sh                         # every flow, its own throwaway MySQL (port 3399); port 5190 free (or API_PORT=5199); "0 failed"
```

Every one must end without an error (the rehearsal: exit 0, "0 failed"). Fix, then run again. A
missing `node_modules` (after a clean): `pnpm install --frozen-lockfile` in that folder, or
`npm run install:all` in `app/src/naTerenuApp` for all of them. The app's `npm test` (task 35, as weAndMe's)
runs every `__tests__/*.test.ts` of the app and of `../library` with Node's own runner: the version gate, the API
address per variant, the client's error mapping, `changelog.json` = `APPVERSION.txt`, HR = EN (keys and `{{variables}}`,
then `bin/CheckI18nKeys.sh --all`), the phone's language, the update check's timing, the links, "Moje" / "Klub", the
offline attendance queue (`app/CLAUDE.md` › "Tests"). `npm run test:platform` (task 33) is the API's platform end to end: `/health`, sign-up to
erase, a guardian's invitation, the socket, on its own MySQL with every key of `api/.env` overridden;
it stops at the first mail that was not only logged. Which API test is for what: `api/CLAUDE.md` › "Tests".

**The rehearsal** (`api/bin/rehearsal.sh`, `docs/REHEARSAL.md`) is Na Terenu's own: PLAN §3 and §4
as one story, a new club "NK Proba" from its request to its export (R0–R26), through the API with
mail only logged. It builds the API, starts its own MySQL (port 3399; `naTerenu_code` and
`api/uploads/` are not touched), loads the schema, the default data and the demo seed there, starts
the API from `dist/` on 5190 with the jobs worker's timer off (it runs each job by hand when the
story needs it), and stops everything at the end; stop your local API first, or let the run take
another port beside it (`API_PORT=5199 bash bin/rehearsal.sh`, task 30). About 3–5 minutes
(2026-12-21, task 71: 272 passed, 0 failed, 217 s). `RECORD=1` writes the run into the end of
`docs/REHEARSAL.md` (last recorded: 21.12.2026, 272 checks, 0 failed); `SKIP_BUILD=1` uses `dist/`
as it is. A task that adds or changes a flow changes its step there.

**The rest of the API's checks** are the e2e scripts of each task (`api/bin/e2eTaskNN.sh` and their
`…ui.sh` twins in headless Chrome, `api/CLAUDE.md` › Commands). They run against `naTerenu_code`
and leave test rows there (accounts `e2e*-<run>-*@example.com`, clubs "E… <run>"), so they are not
part of a release: the rehearsal is the end to end that counts.

## 4. A build check without the phone

When something native changed (a package, `app.json`, `app.config.js`, `appLinks.js`, `plugins/`,
`eas.json`, the Expo SDK), and before a store build. It builds the phone app the way the cable does,
with no phone, no signing and no upload, and prints the whole error in the terminal
(`npm run ios:device` hides most of it). The Code variant, `EXPO_PUBLIC_APP_ENV=coding`, as step 7.

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp
EXPO_PUBLIC_APP_ENV=coding npx expo export --platform ios --clear --output-dir /tmp/naterenu-bundle-ios
EXPO_PUBLIC_APP_ENV=coding npx expo export --platform android --clear --output-dir /tmp/naterenu-bundle-android
npm run build:web                             # the web app: export + scripts/postWebExport.js
LANG=en_US.UTF-8 npm run prebuild:code        # ios/ and android/ from app.config.js, pod install included
```

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp/ios
ls                                            # the workspace prebuild made: NaTerenuCode.xcworkspace (from "Na Terenu Code")
xcodebuild -workspace NaTerenuCode.xcworkspace -scheme NaTerenuCode \
  -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
```

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp/android
ANDROID_HOME=$HOME/Library/Android/sdk ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
```

- **The two exports** are the JS bundles, as Metro and EAS make them: a syntax error, a missing
  import or a bad asset fails here. `--clear`: until task 36 Metro's cache key leaves the
  `EXPO_PUBLIC_*` values out, so an export right after another variant's could come from the cache.
- **`npm run build:web`** is the web app's own export (`expo export --platform web --clear`), then
  `scripts/postWebExport.js`, which writes `.htaccess` and the universal-link files and refuses a
  bundle that holds another environment's API host. `npm run preview:web` serves it on 4975.
- **`LANG=en_US.UTF-8`** in front of `prebuild`: without a UTF-8 locale CocoaPods' `pod install`
  fails silently and `ios/` is left without its pods (seen in tempoLab).
- **iOS:** `CODE_SIGNING_ALLOWED=NO` builds without a team or a profile, for a real iPhone (arm64),
  Debug as on the cable; the result cannot be installed. It goes to
  `~/Library/Developer/Xcode/DerivedData/NaTerenuCode-*`, which the next `npm run ios:device` reuses.
  If `ls` shows another workspace name, use that one.
- **Android:** `assembleDebug` is what `npm run android:device` builds, without the install.
  `arm64-v8a` is the code every current phone runs (the default builds four architectures).
  `ANDROID_HOME`: prebuild writes no `local.properties`, so Gradle finds the SDK only through it.
- **A store variant's config** can be checked without building:
  `EXPO_PUBLIC_APP_ENV=development npx expo config --type public` (`updates`, `runtimeVersion`,
  the bundle id).
- **Not run in Na Terenu yet** (written 2026-11-20 from weAndMe's task 33). There, on the 8 GB Mac,
  the first full run took about 9 minutes for `xcodebuild` and 14 for Gradle, and 9 GB of disk:
  keep about 10 GB free. Afterwards `rm -rf ios android /tmp/naterenu-bundle-*` gives most of it
  back (`npm run prebuild` writes the folders again).

## 5. Local database — only if `api/mysql` changed: migrated in place, never rebuilt

**`naTerenu_code` is never rebuilt or re-seeded.** Your own test accounts live in it, and the demo
logins' passwords were printed once and are stored nowhere. A schema change reaches it the way it
reaches a server: the missing transforms, in order, then the procedures.

```
cd ~/_mycode/naTerenu/api
cat mysql/currentDBversion.txt                     # what the code needs (now 34)
echo "SELECT MAX(Version) FROM VersionDB;" | bash bin/connectToDB.sh   # what naTerenu_code has
bash bin/importInDBFromFile.sh -f mysql/transform/verN_to_verN+1.sql   # each missing one, in order, the local API stopped
#   each import ends "done", then "database version now N": the next one is verN_to_verN+1 of that N
bash bin/saveProceduresInDB.sh                     # always, after any transform or proc change
bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
```

The API and the procedures must be of the same version: stop the local API across the two steps.
Each transform is guarded and idempotent (run twice, it changes nothing; `mysql/transform/README.md`).
The `connectToDB.sh` line says where to start; after that each import prints "database version now N"
(task 41), so the next transform needs no lookup. A "WARNING: could not read MAX(Version)" after "done"
means the import worked and only the read did not: ask `connectToDB.sh` again before the next one.
The Mac's MySQL needs its time-zone tables loaded, once per MySQL server (`UPUTE.md` §1); without
them `CheckDbTimezones.sh` fails and Zagreb's times come out wrong. A run that needs a fresh
database (the rehearsal, a task's DB spec) brings its own throwaway MySQL; `createTablesInDB.sh`
(it drops everything) is for a server home's first deploy, or for a new Mac that has no
`naTerenu_code` yet (`UPUTE.md` §1).

## 6. The server: the API first, then the console, the site and the web app

The order is fixed. **The API first** (its procedures, then its code): the console's admin routes
and the CORS origins of the static builds (both consoles since task 75) travel in the API, and an app build or update that
needs something new from the API fails on that call until the API is there. **A new legal version**
(privacy, terms, cookies or the DPA summary changed): the site first, then the API, or the app asks
people to accept a text the site does not show yet (`app/bin/CheckLegalVersions.sh`). One command
ships the five archives, in that order, to the dev home:

```
cd ~/_mycode/naTerenu/api
bash bin/exportVersionToAWSgen.sh                                # -> DEV  (~/naTerenu_dev/exports): api_, srv_, klub_, web_, appweb_ archives
printf 'prod\n' | TARGET=prod bash bin/exportVersionToAWSgen.sh  # -> PROD (~/naTerenu_prod/exports); 'prod' typed for you
```

`DRY_RUN=1` builds and packs without uploading (checked for dev and prod on 2026-11-13, task 27);
`API_ONLY=1`, `SKIP_SRV=1`, `SKIP_KLUB=1`, `SKIP_WEB=1`, `SKIP_APPWEB=1` leave parts out (task 76 checked the five for dev
and prod with `DRY_RUN=1`, 2026-12-23). A front end alone:

```
cd ~/_mycode/naTerenu/app
TARGET=dev bash bin/exportSrvToAWSgen.sh           # our admin's console -> admin.dev.naterenu.app
TARGET=dev bash bin/exportSrvToAWSgen.sh --klub    # the clubs' console  -> klub.dev.naterenu.app (task 76)
TARGET=dev bash bin/exportWebToAWSgen.sh           # the site     -> dev.naterenu.app
TARGET=dev bash bin/exportAppWebToAWSgen.sh        # the web app  -> app.dev.naterenu.app
```

On the server, in that home: `api/ORDERTODO.md` (prepare, secrets, a transform
`ver<N>_to_ver<N+1>.sql` before the procedures, procedures, run), then the front ends, in
this order (both consoles with the same script: `--klub` deploys only into klub's docroot, and each refuses the other's archive):

```
cd ~/naTerenu_dev                                  # ~/naTerenu_prod for production: prod_ in the names below
bash bin/deploySrvVersion.sh "$(ls -t exports/srv_dev_*.tar.bz2 | head -1)"
bash bin/deploySrvVersion.sh --klub "$(ls -t exports/klub_dev_*.tar.bz2 | head -1)"
bash bin/deployWebVersion.sh "$(ls -t exports/web_dev_*.tar.bz2 | head -1)"
bash bin/deployAppWebVersion.sh "$(ls -t exports/appweb_dev_*.tar.bz2 | head -1)"
```

Check: `https://api.dev.naterenu.app/api/v1/check/health` says
`{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}`; the site's `/` and a club's `/k/<slug>`; the web
app's `/k/<slug>/upis` on a phone; sign in to both consoles (a president at `klub.dev.naterenu.app`, our admin at
`admin.dev.naterenu.app`). **klub's first time on this box** (task 76): `api/docs/RUNBOOK-environments.md` §4b, before
the release that ships it (DNS, vhosts, the certificate, klub's first deploy, then the release, the phone last). The first time (dev done 2026-12-18, prod still to come):
`api/docs/RUNBOOK-environments.md` (§0 room on the box, §1 DNS, §2 SES and the buckets, §3 the
homes, their `.env` and the field-encryption key, §4 vhosts and certificates (§4b klub on a running box), §5 the first deploy,
§6 cron and backups, §7 the uptime check), then `docs/GO-LIVE.md` B. Dev first, always; prod after
the same checks. **Never print claim-code letters from dev, or before the domain and the app host
are live**: the app host is printed on them (PLAN §1.5).

## 7. The phone

Three ways, by what changed:

- **By cable** (Na Terenu Code, every version): `PUBLISHNEWcode.md` steps 5–6, `UPUTE.md` §3. The
  Code build talks to the API on the Mac (`cd ~/_mycode/naTerenu/api && npm run start:dev`, port
  5190), the phone on the same Wi-Fi. The web app from the same Metro: `npm run web` (`UPUTE.md` §4).
- **A. A new build to TestFlight / Play internal** (a native change, or a new version for the
  testers): `PUBLISHNEWdev.md` A, after the API is on the dev server (step 6). For iOS everything it needs exists
  since 2026-12-18 (the bundle id, the dev EAS project, the App Store Connect record); Android is deferred.
- **B. An update over the air** (JS, translations, images only; `APPVERSION.txt` not raised): *A
  fix over the air* below, the short list `PUBLISHNEWdev.md` B.

The web app is never updated over the air: browsers get a new version with step 6's `appweb_`
archive.

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run ios:device                                         # by cable: prebuild + build + install
rm -rf node_modules && pnpm install --frozen-lockfile      # before a store build: PUBLISHNEWdev.md B, "Clean install first"
npm run build:dev:ios && npm run submit:dev:ios            # Na Terenu Dev on TestFlight
npm run build:dev:android && npm run submit:dev:android    # Na Terenu Dev on Play internal testing
```

Both platforms at once: `build:dev:all` / `submit:dev:all`. The submit scripts set
`EXPO_PUBLIC_APP_ENV` (`eas submit` reads the shell's env, not the profile's); never a bare
`eas build` / `eas submit`. Google Play: the first AAB of a new app is uploaded by hand in Play
Console; later ones go with `submit`, as a **draft** release (`eas.json` `releaseStatus`): roll it
out in Play Console. **A production build waits for its own EAS project** (`EAS_PROJECTS.prod` in
`app.config.js`): one made before that has updates off and can never get an update.

The texts: in App Store Connect paste this version's lines from the app's changelog.json into
TestFlight's "What to Test" and, for the store, "What's New in This Version" (HR and EN), and from
`HRCHANGES.md` (HR); in Play Console the same into the release notes (`<hr>`, `<en-US>`).

When a store release is live in **both** stores: the console's **Izdanja i postavke**, set the
released version (`app_version_naterenu`). Older installs then offer the update. Raise the minimum
(`min_required_version_naterenu`) only when old builds must stop working;
`store_url_ios_naterenu` / `store_url_android_naterenu` once the listings exist (*Waiting for you*
› 8, item 2).

## 8. Check on the phone

- Izbornik (☰) › Postavke, card Račun › **Verzija** shows the new number; tapping it opens
  **NOVOSTI** with this version's changes on top, marked "Ova verzija".
- As a parent (Luka's mother, `mama.horvat@naterenu.test`): **Početna · Raspored · Poruke ·
  Izbornik**; ☰ › **Moja djeca**, **Članarine i uplate** › **Plati**; Raspored › **Dolazim**.
- As a coach (`trener1@naterenu.test`): **Klub: NK Primjer** → **Danas · Grupe · Poruke ·
  Izbornik**; Danas › a training › **📋 Evidencija**.
- The checks of the tasks in this release: `UPUTE.md` §6 (*Što provjeriti na mobitelu*), every
  task since the last `HI:` commit, newest on top. Each finished task that changes the app writes its
  own there. What it marks "na store buildu" or "na serveru" waits for step 7 A or step 6.
- The web app the same way, in a phone's browser (`UPUTE.md` §4).
- The console: sign in, Pregled loads, **Baza podataka** says the DB version is right. The site:
  `http://localhost:5974`.

Not on a Code build: EAS Update (`coding` never gets updates), push unless built with `PUSH=1` and a
paid team (*Waiting for you* › 7, item 3), universal links (the Android fingerprints are
placeholders, the Team ID is in since 2026-12-09: *Waiting for you* › 8, item 1), a real bank scanning a slip's barcode (`docs/GO-LIVE.md`
F) and real mail (locally every mail is only logged in the API's terminal).

## 9. Save it in git

**After the store builds and the phone checks, never before**
(`~/_mycode/_docs/BUILD-SCHEMA.md` §3, "When the commit comes"): `eas build` writes the raised build numbers
(`buildNumber`, `versionCode`) into `app/src/naTerenuApp/app.json` (`appVersionSource: "local"`), and they go
into this commit, so `git diff` on that file shows only them. `APPVERSION.txt` was raised before the builds.
An update is the other way round: its commit comes first, then it is published from the clean tree.

**Na Terenu has its own repository** since `HI: 0.0.1` (before that, git here answered for `~/_mycode`'s). Only you
commit. `bin/tagVersion.sh` still refuses unless git's top level is this folder.

Every release:

```
cd ~/_mycode/naTerenu
git status                                   # nothing that holds a secret: .env, *.p12, *.pem, *.p8, google-service-account*.json, google-services.json
git add -A
git commit -m "HI: $(cat APPVERSION.txt)"    # an update: the line /changes gave, "HI: 0.0.1 update 1"
bin/tagVersion.sh --check && bin/tagVersion.sh   # a new version only: v<version> and, for a new schema, db-<N>
```

`bin/tagVersion.sh` refuses a folder without its own repository, a tree with changes, a version
whose tag marks another commit, a DB version its files disagree on (`currentDBversion.txt`, the
VersionDB seed's highest row, the newest transform, the "is at **N**" line in `api/CLAUDE.md`), a seed
that is not one row per version, `VALUES (1), (2), …, (N)`, and a file `bin/syncVersion.js` writes
that does not say `APPVERSION.txt` (eventDrawMe's script, task 31). An update keeps
its version's tag. It never pushes: a remote (a private GitHub repository, as the other apps') and
`git push origin main --tags` are yours. From the first commit on, `/changes` also tags the last
release if it has no tag yet.

---

# A fix over the air (EAS Update) — JS only, no new build

A change only to the app's JS, translations or images can go to the phones in minutes: no new
build, no TestFlight / Play review, nobody installing anything. Built in task 28 (2026-11-13),
ported from busLine 0.4.6 by way of weAndMe (task 24); the owner's rule (2026-11-12): every app that
goes through Expo and the stores does it this same way (`~/_mycode/_docs/BUILD-SCHEMA.md` §1). The
short list is `PUBLISHNEWdev.md` part B; creating the EAS projects is part C.

**One EAS project per environment** (`app/src/naTerenuApp/app.config.js` › `EAS_PROJECTS`), never
one for both: a prod phone must never load a dev bundle (it would talk to the dev API).

| variant | bundle id | EAS project (`EAS_PROJECTS`) | channel | updates |
|---|---|---|---|---|
| `development` (Na Terenu Dev, TestFlight / internal testing) | `com.staronaut.naterenu.dev` | `dev`, slug `naterenu-app-dev` | `development` | once `dev.projectId` is filled in |
| `production` (Na Terenu, the stores) | `com.staronaut.naterenu` | `prod`, slug `naterenu-app` | `production` | once `prod.projectId` is filled in; **never** the dev project's URL |
| `coding` (the local dev client; also an unset or unknown env) | `com.staronaut.naterenu.code` | `dev` (push, `eas build --profile coding`) | — | never |

Both projects belong to the Expo team **`staronauts-team`** (`app.json` `"owner"` and
`EAS_PROJECTS.<env>.owner`, the same value; `app.config.js` stops if they differ). Task 34 set the
owner and the bundle ids before any project exists, because `eas init` creates the project under
that owner and a bundle id never changes after the first store build; the slugs and channels stayed.

**Which phones: none yet.** A store build gets updates only when its variant's project exists, i.e.
its id is filled in in `EAS_PROJECTS` before the build is made (eas-cli needs the projectId to make
a store build at all). Today both ids are empty, so every variant is built with updates off and no
update URL, and `npm run update:dev` / `update:prod` stop at once in the guard
`scripts/require-eas-update.js` (every public app's name; until task 34 `requireOtaProject.js`),
before eas-cli is even started. **A build made before its project's id is filled in can never
receive an update.** `expo-updates` went into the app (task 28) before any store build, so the
**first store build of each variant can receive updates** from day one. The `coding` variant (the
Mac's dev client) never gets updates.

**Not the web.** The app's web build (`npm run build:dev:web` / `build:prod:web`,
`app/bin/exportAppWebToAWSgen.sh`) is the same JS, but EAS Update does not serve it: a fix that must
reach browsers too needs the web build deployed as well (step 6). The console and the site are
separate.

## What may go over the air, and what needs a store build

Over the air:
- TypeScript in `app/src/naTerenuApp/` and `app/src/library/`;
- the translations in `app/src/assets/i18n/` (the shared set, `app/`, the `help` articles);
- images and other files the JS imports (`assets/`), `assets/changelog.json`.

A **store build** (`npm run build:dev:*`, later `build:prod:*`, step 7 A), never over the air:
- a new or upgraded native package, the Expo SDK, `npx expo install` of anything native;
- `app.json` / `app.config.js` / `appLinks.js` (plugins, permissions, icons, splash, universal
  links, bundle ids, the `EAS_PROJECTS` table) — except the version itself; also the site's
  `app/src/naTerenuWeb/appLinks.json`, which `appLinks.js` reads (the Apple Team ID, the Android
  SHA-256 fingerprints);
- `plugins/*.js`, `fingerprint.config.js`;
- `eas.json`, the app's `.gitignore`, and **any script in `package.json`**: the fingerprint hashes
  the whole `scripts` block (checked in `@expo/fingerprint`'s source, 2026-11-20: only `ios` /
  `android` scripts without `run` are left out, and Na Terenu's say `run`), so even a new `test`
  script starts a new runtime. Keep script edits for the next store build. (Task 28's runbook said
  "the `ios` / `android` scripts"; `fingerprint.config.js`'s comment still says so.)
- the permission texts in `locales/*.json`. Those are native strings and they are **not** in the
  fingerprint (only the file's path is): an update after such a change goes out without
  complaint, but the new text reaches a phone only with the next store build.

The rest does not have to be remembered. The runtime version is the **fingerprint** of the native
side (`fingerprint.config.js`: the default sources minus the version strings). An update made after a
native change has another fingerprint and reaches no phone (eas-cli may warn that no build has that
runtime; do not count on it). Changing a file back to exactly what it was gives the old fingerprint
back.

## The version is NOT raised

`APPVERSION.txt` is ONE version for the API, the app, the console and the site
(`bin/syncVersion.js` writes it into the app's `app.json`), and the app reads its version from the
`app.json` **inside its JS bundle**: Postavke › O aplikaciji › Verzija, NOVOSTI, `GET /check/version` (the
update-required gate, `hooks/useVersionGate.ts`), the version recorded at sign-in. An update
published from a tree whose `app.json` already carries a newer version makes every old store build
say it is that version: the gate would let it through and the server would record the wrong one.

- Publish only when `app.json` › `expo.version` is the version of the store build on the phones
  (expo.dev › Builds). `update:*` prints it before eas-cli starts ("The update will say it is
  version …"). No `npm run sync-version` or prebuild in between: they write `APPVERSION.txt` into
  `app.json`.
- If `APPVERSION.txt` has already moved on (an API, console or site release), do not publish from
  that tree: check out the store build's commit (`git checkout v<version>`, the tag step 9 made; or
  expo.dev › the project › Builds › the build › *Commit*) and branch from there. (0.0.1 (3) was built before git: its commit is `v0.0.1`. 0.0.2 (4) shows
  `HI: 0.0.1` on expo.dev, but its commit is `v0.0.2`: `PUBLISHNEWdev.md` B.)
- Write the update as **"0.0.1 update 1"** (`/changes`, step 2): `CHANGELOG.md`
  `## [0.0.1 update 1]`, the app's `assets/changelog.json` its own entry on top
  (`"version": "0.0.1", "update": 1`; NOVOSTI titles it "v0.0.1, ažuriranje 1" and keeps "Ova
  verzija" on the newest entry of the build's version), and `HRCHANGES.md`
  `Verzija 0.0.1, ažuriranje 1` only when a user can see the change. The commit is
  `HI: 0.0.1 update 1`; it gets no tag. (Task 28's runbook wrote it `"version": "0.0.2 · update 1"`:
  the app reads `update` since then, and `/changes` writes this form.)
- The console's `app_version_*` / `min_required_version_*` (Izdanja i postavke) are not touched:
  they are about store builds, and an update does not change the build.

## API first, stricter than usual

An update reaches every phone of that channel within hours. When it needs something new from the
API (a field, an endpoint, an error code), the API goes to the server **before** the update, or
every phone that took it fails on that call: on an attendance sheet, a slip, a message. A new legal
version: the site first, then the API, as for any release (step 6).

## Publishing

From a clean tree at the state you mean (`eas update` bundles what is on the disk, unsaved changes
included), with a clean `node_modules` (`PUBLISHNEWdev.md` B, *Clean install first*), signed in to
an Expo account that is a member of `staronauts-team`, the projects' owner (`eas whoami`; on
2026-11-13 this Mac's eas-cli was signed in to the CWS work account):

```
cd ~/_mycode/naTerenu
git add -A && git commit -m "HI: $(cat APPVERSION.txt) update 1"     # once git exists (step 9); update 2, 3 … for the next ones
```

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp
rm -rf node_modules && pnpm install --frozen-lockfile
npm test && npm run typecheck && npm run bundle:ios
npm run update:dev -- "0.0.1 update 1: what, in a few words"
# tested on a dev build, then the same state, once prod has its project:
npm run update:prod -- "0.0.1 update 1: what, in a few words"
```

What `update:dev` does (task 34, the scripts every public app shares; `update:prod` the same with
`production`):
1. `npm run sync-version`, so `app.json` holds `APPVERSION.txt` -- which must still be the store
   build's version: the app reads its version from the bundle's `app.json`, so a bumped one would make
   every phone that takes the update claim a version it does not have;
2. the guard `scripts/require-eas-update.js development`: it reads the variant's config through
   `expo/config` exactly as eas-cli will, and stops (exit 1, nothing bundled or sent) unless the
   variant has a project id, updates on, its OWN project's URL, the `fingerprint` runtime and an
   owner; then it prints the bundle id, `@staronauts-team/<slug>`, the URL and the version. Called
   without `development` / `production` it exits 2;
3. `EXPO_PUBLIC_APP_ENV=development eas update --channel development --environment production
   --platform all --clear-cache --input-dir dist-update --message "<the text after -->"`.

Why: the message is LAST, so `npm run update:dev -- "text"` works (and `-- "text"
--rollout-percentage 20`); until task 34 it was `-- -m "…"`. `--environment production` for both
channels, because it must be the EAS environment the build used, and a store profile builds with
`production` (eas-cli 23.2.0; `eas.json` names it on every profile since task 34: `coding`
`development`, the two store profiles `production`). `--clear-cache` because Metro's cache can keep
another profile's inlined API host (every web export passes `--clear` for the same reason).
`--input-dir dist-update` because `expo export` empties its output folder first and the default is
`dist/`, the web build's (`build:*:web`, `preview:web`, the web app's deploy archive): an update must
never wipe it. `--platform all`: one update for both platforms.

**Today both stop there:**

```text
✖ development: this variant has no EAS Update -- EAS_PROJECTS.dev.projectId in app.config.js is empty (the dev EAS project does not exist yet).
```

That is on purpose. Without it, eas-cli 23.2 with an empty projectId does not just refuse: it offers
to **create** a project under whatever account it is signed in to. A project is made only with
`eas init` (`PUBLISHNEWdev.md` C). Do not "fix" the stop by giving a variant a URL some other way.

**Never a bare `eas update`**, and **never `eas update:configure`** (it writes ONE static
`updates.url` into `app.json`, for every variant: prod would then load dev's bundles). Without
`EXPO_PUBLIC_APP_ENV`, `app.config.js` resolves `coding`, which has no update URL, and eas-cli
stops (it tries to write the URL into the dynamic config and cannot). The same goes for
`eas update:rollback`, `update:republish`, `update:edit` and every other `eas update:*`: put
`EXPO_PUBLIC_APP_ENV=development` (or `production`) in front. And while a project's id is empty,
any eas command that needs a project (`eas build`, `eas credentials`, a bare `eas update`) OFFERS
TO CREATE ONE under the signed-in account: answer **no**. Projects are made only as
`PUBLISHNEWdev.md` C says.

## When it arrives on a phone

The app asks at launch and on every return to the foreground (at most every 30 minutes;
`hooks/useOtaUpdateCheck.ts`) and downloads the update in the background. It starts at the **next
cold start**, or when the person taps **Ponovno pokreni** — **never on its own**, never with a reload
in the middle of a form, an attendance sheet or a message (task 37). In offline mode it asks
nothing; a failed check is silent.

For a tester: **Postavke › O aplikaciji Na Terenu › Verzija** (task 39; in Postavke › Račun before) says which code
runs (**Ugrađeni kod · kanal development**, or **Ažuriranje 1a2b3c4d · <date> · kanal development**; the number
reads `0.0.1 · 1a2b3c4d`, the first 8 characters of the update's ID as expo.dev › the project › Updates shows
it). **Provjeri ažuriranja** → **Ponovno pokreni za ažuriranje** starts the update at once. When the app
downloaded a fix by itself, the tab screens show **Ispravak je spreman. · Ponovno pokreni · Kasnije** right
above the tab bar.

**A coach's phone at training** may stay open for hours: the bar appears there too, and its
**Ponovno pokreni** waits (greyed, "Prvo se mora poslati evidencija dolazaka") until the attendance
taps made without a connection are sent; nothing restarts unless somebody taps it.

If an update crashes at start, `expo-updates` goes back to the previous bundle by itself.

## Rollback and rollout

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp
EXPO_PUBLIC_APP_ENV=development npx eas update:rollback
```

Pick the group: it publishes the previous update again or, when there is none, sends the phones
back to the build's own bundle. Phones take it like any update: at the next check, running it from
the cold start after.

For caution an update can go to part of the phones first:

```
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run update:dev -- "0.0.1 update 1: …" --rollout-percentage 20
EXPO_PUBLIC_APP_ENV=development npx eas update:edit                    # raise it later
EXPO_PUBLIC_APP_ENV=development npx eas update:revert-update-rollout   # or take it back
```

## Before the first update

Once per platform and project, and before the first update to each new store build, check that the
Mac's fingerprint is the build's: `PUBLISHNEWdev.md` B, *Before the first update*
(`npx expo-updates runtimeversion:resolve` against the build's *Runtime version* on expo.dev). While
a variant's project id is empty the command answers `"runtimeVersion": null` (no runtime, no
updates), so the check only means something once the id is in.

---

# Waiting for you, per task

What you do by hand, task by task (02–28, then 30–44), newest needs at the bottom. Until task 29 (2026-11-20)
this was the whole of `ORDERTODO.md`; it is kept here as it was (task 29 changed only its three
pointers to the old root release runbook, which is now `PUBLISHNEWdev.md` B and C). Tick and
delete what is done; a task that needs something from you adds its own part at the bottom. The
outside steps live in `docs/PLAN.md` §10 and, in the order to do them, `docs/GO-LIVE.md`; the server
deploy in `api/docs/RUNBOOK-environments.md` (dev done 2026-12-18, prod not). The release steps are the agenda
above (1–9).

**State 2026-12-23: the first version (PLAN Phase 1, tasks 02–27) is RELEASED TO DEV (2026-12-18), NOT TO PROD.** It was rehearsed
end to end on the Mac from a fresh database (`docs/REHEARSAL.md`). **Everything left before the pilot club goes live, in
order, is `docs/GO-LIVE.md`**; the server's steps are `api/docs/RUNBOOK-environments.md` (dev done, prod not); section 29
below is task 27's own list.

**Its numbers are its own.** A "section 2", "§7" or "(§28)" inside this part, and the
"`ORDERTODO.md` §28"-style pointers elsewhere (`docs/GO-LIVE.md`, `api/CLAUDE.md`, comments in the
code, `CHANGELOG.md`, `HRCHANGES.md`), mean this part's 2, 7 or 28, not the agenda's steps above.

**Read with the newer rules:**
- the commands in 2, 5 and the tasks' "Section 2's command clears them" **rebuild `naTerenu_code`**
  (`createTablesInDB.sh` drops everything): your own test accounts would go, and the demo passwords
  are stored nowhere. Since 2026-11-19 the local database is only migrated in place (step 5 above);
  the e2e runs' test rows stay;
- the EAS projects go under the Expo team `staronauts-team`, and the bundle ids are
  `com.staronaut.naterenu[.code|.dev]` (owner, 2026-11-19, `~/_mycode/_docs/BUILD-SCHEMA.md` §4; in
  the code and the plan since task 34, 2026-11-20: items 7, 8 and 30 now say so, and 35 is that task's);
- `npm run update:dev -- "…"` takes the message without `-m` since task 34.

## 1. The name and the domain — the domain DONE (2026-12-09)

**The domain is `naterenu.app`**: you registered it at Namecheap on 2026-12-09 and gave it a Route 53 zone
(`api/docs/RUNBOOK-environments.md` §1, done); every host in the code and the documents says it since that day
(`docs/PLAN.md` §1.5). `naterenu.hr` and `naterenu.eu` were still free that day; `naterenu.com` is somebody else's.
Still open: "Na Terenu" checked the way the other names were in `docs/IDEA-v2.md`: the App Store and Google Play,
the handles, and trademarks in TMview.

## 2. The local database `naTerenu_code` — DONE (2026-11-11)

Created by you with `api/bin/createDBAndUser.sh`; task 02's checks and `api/bin/e2eTask02.sh`
(196 checks) passed on it. The run left its test rows there (accounts `e2e-<run>-*@example.com`,
two clubs "E2E <run> A / B", a small contract PDF under `api/uploads/`), beside the demo data. For
a clean database: `cd api && printf 'YES\n' | bash bin/createTablesInDB.sh && bash
bin/saveProceduresInDB.sh` (it prints new demo logins).

## 3. `~/_mycode/_docs/PORTS.txt` — DONE (2026-12-23)

Every naTerenu row says built, dev says deployed (2026-12-18) and prod not deployed.

## 4. On the server — dev DONE (2026-12-18), prod still to deploy (`api/docs/RUNBOOK-environments.md`)

Left for prod: the box's resize to `t3.medium`, SES production access, the first deploy, cron and the uptime check
(`docs/GO-LIVE.md` B). The list as it was written:

- The domain first (section 1 above), then DNS, SES for it (production access for prod: slips and
  reminders go to any parent), the buckets `staronaut-naterenu` and `staronaut-naterenu-dev` with
  one IAM user each, the two homes with their `.env`, the databases `naTerenu_dev` /
  `naTerenu_prod` with a user each, Apache, cron, the uptime check.
- **The field-encryption key**: `bin/ensureSecrets.sh` makes one per home. Right after it runs on
  prod, copy `FIELD_ENCRYPTION_KEY` into your password manager: losing it loses every OIB and chat
  text (the runbook's "The field-encryption key: where it is kept").
- Before the first deploy check `pm2 ls` on the box that 5191 and 5192 are free.

## 5. Try the console (task 03)

```bash
cd ~/_mycode/naTerenu/api && npm run start:dev              # the API on 5190
cd ~/_mycode/naTerenu/app/src/naTerenuSrv && npm run dev    # the console on http://localhost:5973
```

Sign in with the demo logins `createTablesInDB.sh` printed (lost them? the command in section 2
makes a clean database and prints new ones):
- `admin@naterenu.test`: Klubovi, a club's page (status, plan, contract with the PDF), Ugovori i
  paketi, Korisnici (a user's club roles, children and guardian links);
- `predsjednik@naterenu.test`: every club item; Postavke kluba (a bank account asks for your
  password), Uloge;
- `tajnik@naterenu.test`: Uloge offers only trener and voditelj ekipe, per group; no Postavke kluba;
- `blagajnik@naterenu.test`: the money items only, no Uloge;
- `trener1@naterenu.test`: the "console is for the board" page.

The checks left test rows in the local database beside the demo data: accounts
`e2e3-<run>-*@example.com` and `e2e3b-<run>-*@example.com` (one per run was made our admin by
SQL), clubs "E3 <run>" and "E3B <run>", more "E2E <run> A / B", small files under `api/uploads/`.
The command in section 2 clears all of it.

After a later change to a stored procedure: `cd api && bash bin/saveProceduresInDB.sh` (task 03
changed `ClubRoleRemove`; it is already imported into `naTerenu_code`).

## 6. The site (task 04): what you fill in

What is still a placeholder below is live on dev as it is (the site is on `dev.naterenu.app` since 2026-12-18); fill it
in before prod.

1. **The name and the contact e-mail**: `app/src/naTerenuWeb/src/site.ts`. `BRAND_NAME` ("Na
   Terenu", not checked: section 1), `CONTACT_EMAIL` (`info@naterenu.app`: an inbox in myMails
   since 2026-12-18, RUNBOOK §2d; "Prijavite klub" is a mailto to it until task 07).
   Changing the name there changes every page, the titles and `index.html`.
2. **The store links**: `STORES` in the same file, once the app is listed. Until then the two
   buttons show disabled with "uskoro".
3. **The Apple Team ID and the Android SHA-256 fingerprints** (prod, dev, code):
   `app/src/naTerenuWeb/appLinks.json`. **The Team ID is in** (NXRVYNS26A, 2026-12-09); the fingerprints wait for the
   first Android store build. Until then `/invite/*` opens in the browser on Android, not the app.
4. **The legal texts**: the lawyer's versions of terms, privacy, cookies and the DPA summary go
   into `app/src/naTerenuWeb/src/locales/hr.json` and `en.json` (`web.terms`, `web.privacy`,
   `web.cookies`, `web.dpa`). Every `[…]` is yours or the lawyer's: the company name, OIB, address,
   the e-mail, the data protection officer, the retention periods, the transfer basis, the
   consumer disputes body, who signs consents at 16–17, the basis for health and criminal-record
   data, deleted chat messages. Then remove `draft` from the four screens in `src/screens/legal/`
   and bump the dates in `app/src/library/legal/legalVersions.ts` and
   `api/src/common/legal/legalVersions.ts` together (`bash app/bin/CheckLegalVersions.sh`).
5. **The hosts** (naterenu.app since 2026-12-09), if they ever move: `app/src/naTerenuWeb/src/environment/configEnv.{dev,prod}.ts`
   (with `api/src/configs/hosts.ts` and the console's config).

To try it:

```bash
cd ~/_mycode/naTerenu/api && npm run start:dev               # the API on 5190
cd ~/_mycode/naTerenu/app/src/naTerenuWeb && npm run dev     # the site on http://localhost:5974
```

Invite somebody in the console (Uloge) or from the API; the link is in the API's log
(`api/logs/<YYYYMM>/<day>.log`, the line with `links:`), already pointing at :5974.
`bash api/bin/e2eTask04.sh` runs all of it in headless Chrome (it needs `npm run build:code &&
npm run preview` in the site's folder, or `WEB=http://localhost:5974`). It left more test rows in
the local database: accounts `e2e4-<run>-*@example.com`, clubs "E4 <run>". Section 2's command
clears them.

## 7. The app (task 05): try it, and the Apple / Google / Expo steps

To try it in a browser:

```bash
cd ~/_mycode/naTerenu/api && npm run start:dev               # the API on 5190
cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run web     # the app on http://localhost:8095
```

Sign in with the demo logins (section 2 makes new ones):
- a parent (Luka's mother): Home's row "Svi · Luka · Ja", ☰ › Moja djeca (add a child, "Dodaj
  odraslu osobu", the pending invitations), no "Klub" switch;
- Luka's grandmother (a helper): one child, the "what I can see" note, no invite button;
- `trener1@naterenu.test`: "Klub: NK Primjer" on Home and in ☰, then Danas · Grupe · Poruke · ☰;
- `predsjednik@naterenu.test`: the same, with "Otvori konzolu" in ☰;
- the Kovač father (treasurer of KK Primjer): his children in "Moje", and "Klub: KK Primjer".

`bash api/bin/e2eTask05.sh` runs it all in headless Chrome (both servers running). It left test
rows in the local database: accounts `e2e5-<run>-*@example.com`, clubs "E5 <run> A / B", three
children per run. Section 2's command clears them.

On a phone (the dev client): `npm run ios` or `npm run android` in the same folder, with the
phone on the Mac's network.

What only you can do (PLAN §10 step 14; all placeholders today):
1. **Expo** (rewritten by task 28; the owner by task 34): ONE EAS PROJECT PER ENVIRONMENT -- dev
   first, prod when development is finished, both under the Expo team `staronauts-team`. In
   `app/src/naTerenuApp`, signed in as a member of that team (`eas whoami`),
   `EXPO_PUBLIC_APP_ENV=development npx eas init`: it creates the project and then cannot write its
   id into the dynamic config, so you copy the id into `app.config.js` `EAS_PROJECTS.dev.projectId`.
   Push tokens, EAS builds and EAS Update need it. Step by step: `PUBLISHNEWdev.md` C, "When the
   dev / prod EAS project is created".
2. **Bundle ids** (task 34): App Store Connect and Play Console app records for
   `com.staronaut.naterenu` and `com.staronaut.naterenu.dev`. They no longer wait for the name
   check (section 1): the id is the company's namespace, and only the store listing's name follows
   the check. Then `iosAppId` in `app.config.js` and `eas.json` › `submit.<profile>.ios` (`ascAppId`,
   `appleTeamId` NXRVYNS26A is in since 2026-12-09; dev's `ascAppId` 6848823202 and `iosAppId` since 2026-12-17 (the record "Na Terenu Dev",
   SKU `naterenu-dev`), prod's still to come; never an empty string: eas-cli refuses the whole file) --
   **before the first store build**, because the fingerprint hashes `eas.json`; and the Play
   service-account JSON files.
3. **Push credentials**: iOS, the APNs key through `eas credentials`; Android, a Firebase project
   with `google-services.json` and the FCM V1 key. A local `.code` build gets push only with
   `PUSH=1` and a paid Apple team (`APPLE_TEAM_ID`).
4. **The icon**: one court of four sports since 2026-12-22 (football, tennis, basketball, a pool; the owner's choice; "NT" on
   green until then), drawn by `app/bin/GenerateIcons.swift` (`bash app/bin/GenerateIcons.sh`), then `npm run prebuild`.
   `icon.png` and `splash.png` are in the fingerprint: a new icon needs a new build.
5. **`~/_mycode/_docs/PORTS.txt`**: the naTerenu App row **8095** to built (section 3).

## 8. The app on the web (task 06): try it, and what you fill in

To try it:

```bash
cd ~/_mycode/naTerenu/api && npm run start:dev                       # the API on 5190
cd ~/_mycode/naTerenu/app/src/naTerenuWeb && npm run dev             # the site on 5974 (the mailed links)
cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run build:web && npm run preview:web   # http://localhost:4975
```

- Signed out, open http://localhost:4975/k/nk-primjer/upis : the test form. Type a name, "Prijavite
  se i pošaljite", sign in (or sign up): you are back on the form with the name still there.
- Signed out, open `/raspored` or `/klub/grupe`: sign-in, then that screen.
- With a coach's login open `/klub` in a wide window; use the browser's back button.
- The bar: Chrome's device toolbar with an iPhone or Android phone, then reload.

`bash api/bin/e2eTask06.sh` runs it all in headless Chrome (the three servers running; 35
checks). It left test rows in the local database: accounts `e2e6-<run>-*@example.com`, clubs
"E6 <run>". Section 2's command clears them.

What only you can do (all placeholders today):
1. **Apple Team ID and Android SHA-256 fingerprints**: in `app/src/naTerenuWeb/appLinks.json`, the
   same file as for the site (section 6), now read by the app too (`naTerenuApp/appLinks.js`). **The Team ID is in**
   (NXRVYNS26A, 2026-12-09); the SHA-256 fingerprints are still placeholders.
   Then turn on Associated Domains for `com.staronaut.naterenu` and `com.staronaut.naterenu.dev`, and make new
   app builds and a new web export. Until then `/k/…` and `/p/…` open the web app, which works.
2. **Store links**: when the listings exist, set `store_url_ios_naterenu` and
   `store_url_android_naterenu` in the console (Izdanja i postavke). Until then the bar opens the
   App Store's front page and the Play page of `com.staronaut.naterenu` (it works the day the app is
   published).
3. **`~/_mycode/_docs/PORTS.txt`**: change the naTerenu row **4975** (the app's web build preview)
   from reserved to built.
4. **Later, with the domain**: DNS, vhost (`AllowOverride All`, `mod_rewrite`, `mod_headers`) and
   certificate for `app.dev.naterenu.app` and `app.naterenu.app`; `/.well-known/` served straight
   from the docroot. Then `bash app/bin/exportAppWebToAWSgen.sh` (dev by default) and, on the
   server, `bash bin/deployAppWebVersion.sh exports/<archive>`. **Print letters with a claim code
   only after the app host is live** (PLAN §1.5).

## 9. Club onboarding (task 07): try it, and what you do by hand

**The local database needs version 2** (done on this Mac on 2026-11-12: the transform was run and
the procedures re-imported). On another copy:
`bash bin/importInDBFromFile.sh -f mysql/transform/ver1_to_ver2.sql && bash bin/saveProceduresInDB.sh`.

To try it (the API, the console and the app's web build):

```bash
cd ~/_mycode/naTerenu/api && npm run start:dev                                           # 5190
cd ~/_mycode/naTerenu/app/src/naTerenuSrv && npm run dev                                 # the console, 5973
cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run build:web && npm run preview:web    # the app, 4975
```

- **The request**: with any account open http://localhost:4975/prijava-kluba (also ☰ › Prijava
  kluba). OIB `99000001003` is in the sample register (the name and address fill in); any other
  valid OIB is "not in the register" and is typed by hand. Send it: the status is "Čeka odobrenje".
- **Our admin** (console): *RNO registar* (upload `api/docs/samples/rno-sample.csv`: the dry run,
  then "Primijeni"); *Zahtjevi klubova* → the request → "Otvori stranicu kluba" → add the contract
  (DPA, signed, with a date) and upload any PDF → back in the request "Odobri zahtjev". The demo
  data has one waiting request, "RK Uzorak".
- **The president** (console): *Pokretanje kluba* shows what is missing; fill it in *Postavke
  kluba* (a sport with its medical interval, a place, the bank account, the contact e-mail, the
  safeguarding contact); "Aktiviraj klub" works only when the ● lines are green. "KK Primjer" in
  the demo data is in setup and good for this.

`bash api/bin/e2eTask07.sh` (the API running; 93 checks) and `bash api/bin/e2eTask07ui.sh` (also
the console's code build on 4973, the app's web build on 4975 and the site on 4974; 20 checks,
screenshots in `/tmp/nt07/shots/`). They leave test rows: accounts `e2e7-…` / `e2e7u-…`, clubs
"E7 …", and register rows of earlier runs marked gone.

What only you can do:
1. **The real RNO file** (PLAN §10 outside step 6): download the public CSV from
   banovac.mfin.hr/rnoprt, **read its terms of reuse**, and upload it in the console's *RNO
   registar*. Read the dry run first. The parser was built on a made-up sample: if the dry run
   says the file is not the register's CSV, or the address / RNO number columns come up empty,
   tell me the file's header line (the fix is one word per column in
   `api/src/modules/core/clubs/rnoCsv.ts`, `HEADERS`). Repeat about once a month; no job fetches it.
2. **The data processing agreement** (outside step 3): the lawyer's text, signed with each club;
   the signed PDF goes on the club's contract record before you approve its request. Until the
   text exists nothing real can be approved.
3. **Checking the asker** is by hand: the public Registar udruga names who may represent the
   club; phone the club otherwise. The console only reminds you.
4. **Decide** (the plan left these to the build; say if you want them otherwise):
   - a club's checklist line "Podaci kluba" needs the address, the town, a bank account, one
     sport and the contact e-mail; the RNO / Registar udruga numbers and the activity code are
     asked for but do not block going active;
   - "Porezni profil" is green when the founding year is given (the other four always have a value);
   - the demo club "NK Primjer" is active with a DPA record that has no PDF, so its checklist
     shows that line open. Upload any PDF on its page to see it green.

## 10. Members and the members list (task 08): try it, and what you do by hand

Try it (the API on 5190, the console, the app): `bash api/bin/seedDemo.sh` adds 39 demo members to
"NK Primjer" (it prints "demo members: 39 records, 12 without an OIB"; it does not touch your
accounts). Then in the console as a president or a secretary: *Članovi* (the counts of what is
missing, a member's page, move between groups, "Popis članova" as PDF and Excel) and *Grupe i
sezone* ("Nova sezona" shows a preview before anything changes). In the app: "Klub" mode › Grupe.

`bash api/bin/e2eTask08.sh` (the API running; 157 checks; it leaves accounts `e2e8-…` and clubs
"E8 …"; the PDF and Excel of the last run are in `/tmp/nt08-e2e/`).

What only you can do:
1. **The lawyer confirms the members' view of the list** (PLAN §9 question 11, outside step 3(d)).
   Built as the plan recommends: off by default; when the president switches it on, a member of
   full age sees the names and categories of the members of full age; never on the site. Ask:
   (a) is showing names and categories to other adult members in the app covered by čl. 12(5), or
   does it need each member's consent (AZOP); (b) may minors' names be in it at all (now: never);
   (c) what a guardian of a minor member may see (now: nothing of the list); (d) does "open to
   all members" oblige the club to show MORE than name and category on request (the secretary
   shows the full list by hand).
2. **The lawyer also looks at the member record's fields** (the list below is what a club stores)
   and at keeping a former member's row for good (the law asks for the end date; how long after
   leaving the rest may be kept is a retention question for the DPA and the privacy text).
3. **Keep `FIELD_ENCRYPTION_KEY` safe** (the password manager): from now on real data depends on
   it. Losing it loses every member's OIB (the hashes too). `api/docs/RUNBOOK-environments.md`.
4. **Decide** (my defaults; say if you want them otherwise):
   - the printed list has a row number, not the member number (it is not a čl. 12 field), is
     sorted by surname, and is always in Croatian;
   - the category on a list for a past day is today's category;
   - "Nova sezona" moves members on the day it is applied (run it when the season starts);
   - a coach sees the guardians' contacts of their players (to reach a parent), the treasurer only
     the contact marked as payer;
   - the treasurer has no "Članovi" in the console's menu (members reach the treasurer through
     the money screens of tasks 12–15); the API already answers the treasurer's shape;
   - a member with no birth date counts as not of full age for the members' list.

## 11. Import of members (task 09): try it, and what you do by hand

**The local database is at version 4** (done on this Mac on 2026-11-12: the transform was run
twice, the procs re-imported, and `demoImport.sql` loaded; nothing was rebuilt). On another copy:
`bash bin/importInDBFromFile.sh -f mysql/transform/ver3_to_ver4.sql && bash bin/saveProceduresInDB.sh`.
Later, on the server: the same transform is one more step of section 4.

Try it (the API on 5190, the console): as a president or a secretary, *Članovi → Uvoz iz Excela*,
choose `api/docs/samples/clanovi-primjer.xlsx`. In the demo club "NK Primjer" every column shows
"zapamćeno"; the check says 19 new, 2 duplicates, 3 wrong (one is the group U15: make it from the
check), 2 with a warning. Apply, then upload the same file again: nothing to import.
`bash api/bin/e2eTask09.sh` (88 checks; leaves accounts `e2e9-…` and clubs "E9 …"; files in
`/tmp/nt09-e2e/`) and `bash api/bin/e2eTask09ui.sh` (the screen in headless Chrome).

What only you can do:
1. **Get the pilot club's real Excel** (PLAN §10 step 2) and upload it into a club in `setup`.
   Read the dry run before applying, and send me the headers it did not recognise (the check
   lists them as "Stupci koji se ne uvoze") and the rows it refused that look right to you.
2. **Decide** (my defaults; say if you want them otherwise):
   - an empty cell never clears a value, and a member's number is never changed by an import;
   - when the file has a group for an existing member, the member's groups BECOME the file's
     (a group the file does not name is ended today);
   - a member recorded as former is refused, not brought back;
   - a bad e-mail or phone, a bare birth year ("godište") and an unknown sex or category word do
     not refuse the row: the value is left out and the row is listed with a warning;
   - a parent's e-mail or phone with no name is stored under the name "Roditelj" (for a member of
     full age: as the member's own contact); the first contact of a new member is the payer;
   - the same person = the same OIB; without an OIB the same name with the same date of birth,
     or with the date missing on one side when only one member has that name;
   - the uploaded file is kept 90 days after the import (7 days when never applied), then deleted.
3. **The lawyer** (with section 10's retention question): is keeping the uploaded file for 90
   days fine under the DPA, or should it go at once after the import (then the refused rows
   could not be downloaded later).

## 12. Guardians, invitations and claims (task 10): try it, and what you do by hand

**The local database is at version 5** (done on this Mac on 2026-11-12: the transform was run, the
procs re-imported, `demoClaims.sql` loaded; nothing was rebuilt). On another copy:
`bash bin/importInDBFromFile.sh -f mysql/transform/ver4_to_ver5.sql && bash bin/saveProceduresInDB.sh`.
Later, on the server: one more step of section 4.

Try it (the API on 5190): `bash api/bin/e2eTask10.sh` (168 checks; leaves accounts `e2e10-…` and a
club "E10 …"; the letters' PDF in `/tmp/nt10-e2e/pisma.pdf`: open it and look). In the console as a
secretary: *Članovi → Pozivnice* and *Zahtjevi*, and a member's page. In the app: ☰ → Moji klubovi →
"Imam kod za povezivanje", or open `/p/<code>`. The demo club has four invitations and three
requests; `bash api/bin/seedDemo.sh` printed one demo claim code once (a new letter from the
console gives you another).

**Not tried by me:** the new screens of the console, the app and the site in a browser or on a
phone (they pass the type check and the builds). Click through them before you show anybody.

What only you can do:
1. **Rebuild the dev client** (`cd app/src/naTerenuApp && npm run ios`): `expo-camera` is a native
   module; the QR scanner does not work until then (typing the code does).
2. **Do not print letters yet.** The QR and the link on a letter carry the app's address
   (`claimLink` in `api/src/configs/configEnv.*.ts`: `https://app.naterenu.app/p/` is a
   placeholder). Print only once the domain is registered and the app host is live (section 1).
3. **Decide** (my defaults; say if you want them otherwise):
   - a claim code lives 90 days; 5 wrong codes an hour per account and 20 per address;
   - the batch invites every parent's e-mail on the record (mother, father, legal guardian), the
     first "other" contact when there is none, and an adult member's own e-mail; never a
     grandparent; a 16–17-year-old's own account is invited one by one from the member's page;
   - "this is me" (an adult member, an own account) needs a birth date on the record that says 16
     or more; a record with no birth date can be claimed only by a guardian;
   - printing a letter always makes a new code and kills the old one;
   - the secretary can end only a guardian's link (a helper is a guardian's to remove);
   - a refused request needs a reason of at least 3 characters.
4. **The lawyer must confirm** (PLAN §9 question 10, outside step 3):
   - **at 18 the guardians' access ends unless the member keeps them on**, with a notice 30 days
     before; and that a member with no account of their own simply loses the link (the club then
     invites the member);
   - from 16 an own account while the guardians keep full access, sign the consents and get the
     slips until 18 (who signs which consent at 16–17 is task 11's question);
   - that a club may tie a parent to a child's record on the strength of an e-mail the club has on
     file, or of a letter handed out by the club (the code shows the child's name and date of
     birth to whoever holds it), and whether the letter needs a sentence on that;
   - the secretary ending a guardian's link "on a written request": what the club must keep as
     proof (the app stores the reason, who and when; no document);
   - question 9 again: a helper named a payer sees that child's fees.

## 13. The sign-up form and consents (task 11): try it, and what you do by hand

**The local database is at version 6** (done on this Mac on 2026-11-12: the transform was run, the
procs re-imported, `demoSignup.sql` loaded; nothing was rebuilt). On another copy:
`bash bin/importInDBFromFile.sh -f mysql/transform/ver5_to_ver6.sql && bash bin/saveProceduresInDB.sh`.
Later, on the server: one more step of section 4.

Try it: `bash api/bin/e2eTask11.sh` (161 checks through the API; leaves accounts `e2e11-…` and a
club "E11 …"; files in `/tmp/nt11-e2e/`), and with the three previews running (4973, 4974, 4975)
`bash api/bin/e2eTask11ui.sh` (23 checks in headless Chrome; screenshots in `/tmp/nt11/shots/`).
By hand, with the demo club: the site's `/k/nk-primjer`, the app's `/k/nk-primjer/upis` signed
out, then signed in; the console as the secretary: *Upisi*, *Upisi → Obrazac*, *Upisi → Privole*,
and a member's page (Luka Horvat: "social media" given and revoked, two rows); the app as the
Babić mother: Početna shows "Privole za: Nika", ☰ → Privole, and *Moji klubovi* shows her two
requests (one with the club's question to answer).

**Tried in headless Chrome, not on a phone.** The form, Privole and "Klub" → Upisi were driven in
the web build; look at them once in the iOS app (the switches and the long form).

What only you can do:
1. **Give the lawyer the consent drafts** (outside step 3(b); the texts are in
   `api/src/common/legal/consentTexts.ts`, hr and en, version 2026-11-12, all marked "Nacrt"):
   - the legal-basis notice (membership data: Zakon o udrugama čl. 12, GDPR čl. 6(1)(c) and (b));
   - photos inside the club (the group's messages and announcements);
   - the club's public website;
   - the club's social media;
   - live stream of matches;
   - recording archive;
   - results and statistics with the name and surname.
   When the lawyer's texts are in: replace the texts, bump each version to the day they are
   published, set `CONSENT_TEXTS_DRAFT = false`. Every guardian is then asked to confirm again
   (a row signed under an older version shows as "missing").
2. **Questions for the lawyer** (PLAN §9 questions 9, 10; §10 step 3(b), (h)):
   - who signs at 16–17: now only the guardian signs, also when the child has an own account
     (the child sees the states and cannot switch). Should the child co-sign, or sign alone for
     some purposes?
   - is a logged-in, typed confirmation (the account, the time, the device, the text's version)
     a valid signature for a consent, and is it "written" enough for the membership of a child
     under 14 (Zakon o udrugama čl. 12(2))?
   - one parent signs: is the consent of one guardian enough for publishing a child's photo, or
     must both agree? What if the second guardian revokes what the first gave (now: the newest
     row wins, whoever signed it)?
   - a helper (baka, djed) cannot sign and cannot read consents: confirm;
   - a "no" is recorded like a "yes" (a switch left off on the form is a "no" on record): fine?
   - a new version of a text: now the old consent keeps holding (`MemberConsentCheck` says yes)
     while the guardian is asked to confirm the new text. Must a changed text stop the old
     consent at once?
   - the club's rules: the form records "accepted" with the rules' version; is that enough?
   - the notice names the club as the controller and us as the processor: check the wording
     against the DPA; and whether the public club page needs its own notice;
   - retention: a refused or withdrawn request keeps the child's name, date of birth, address
     and the contacts (the OIB is cleared at once). How long may the club keep it? (Nothing
     prunes it yet.) And how long consent rows are kept after a member leaves;
   - an approved request makes the sender the child's guardian on their own word ("I am mama");
     the club approves the request but checks no document. Enough?
3. **Decide** (my defaults; say if you want them otherwise):
   - only a person of full age signs themself up; a 16–17-year-old is signed up by a guardian;
   - the group wanted is optional ("the club decides"); the secretary may approve into any active
     group, also one for another year of birth (the list marks it);
   - the secretary and the president may also switch the public page on (in *Upisi → Obrazac*);
   - the form can be read by anybody while it is open, also when the public page is off (the link
     may be on a poster); a club in `setup` shows neither;
   - at most 20 questions, 20 options per choice, 3 other guardians, 10 open requests per account;
   - the rules' PDF: one file, at most 5 MB;
   - the overview and its export are the secretary's and the president's (not the treasurer's, not
     a coach's). Task 18 will tell a coach only "photo allowed / not" for their own group.
4. **Optional, by MySQL's root:** triggers that refuse UPDATE and DELETE on `MemberConsents`. The
   app's database user cannot create them while binary logging is on; today the guarantee is the
   procedures and `signup.spec.ts`. Say if you want the two triggers written as a root-run file.
5. **In the app's Privole on a phone, the rules' PDF opens only while the club's form is open**
   (the public address); with the form closed it opens in the web build, and the phone says "ask
   the club". A proper in-app viewer needs a native file module: say if you want it.

## 14. Fee plans and charges (task 12): try it, and what you do by hand

**Try it** (the API on 5190; the console; the app). The demo club NK Primjer has five plans, three
rules, three opening balances, the November 2026 run issued and a December draft.
- Console as `blagajnik@naterenu.test` → *Članarine*: Planovi (open "Novi plan" and switch the
  income type to Kotizacija: the invoice warning), Obračun (open the December draft, correct a
  line, "Izdajte"), Terećenja (cancel one: it asks for a reason), Kartice članova (Luka Horvat:
  the card), Početna stanja (download the Excel, fill two amounts, upload, "Upišite").
- Console as `tajnik@naterenu.test` → *Članovi*: the column "Članarina" says only "duguje".
- App as `trener1@…` → "Klub" → Grupe → U11: one fees icon per player, no amount.
- App as `mama.horvat@…` → ☰ → Članarine; as `baka.horvat@…` the list is empty (a helper).

1. **The reference is now on charges: decide before any slip is printed** (PLAN §9 question 21).
   Built as the plan recommends: `HR01 <member number>-<YYYYMM>-<plan number><check digit>`, e.g.
   `HR01 1042-202703-36`; an opening balance uses plan number 0 (`HR01 5-202610-03`). Changing the
   layout later means every printed slip stops matching. Say now if you want it otherwise.
2. **Ask the accountant** (PLAN §10 step 4; through them Porezna, step 9):
   - a "trenarina" of a plain-case udruga (outside VAT, no profit tax): is it a članarina or a
     service, and **must an invoice be issued for it**? (The form says "not researched: ask your
     accountant"; the app issues no invoice either way.)
   - is the list of income types enough (članarina, trenarina / škola sporta, kamp, kotizacija,
     ostalo), and how is each booked in knjiga primitaka i izdataka?
   - **an opening balance** (a debt or a credit a member brings in): which income type does its
     payment get, and from which date? (Stored as "ostalo" now.)
   - **a write-off** and **a cancelled charge**: does either need a board decision or a document,
     and is a note with a reason enough?
   - a discount (sibling, social, scholarship): is the lower amount simply the amount, or must
     the full amount and the discount be shown separately anywhere?
   - a kotizacija / camp: the app only warns "issue an invoice outside the app". Is that enough
     until the invoice books (Phase 2)?
   - a credit (overpayment, opening credit): may it simply pay the next charge (task 14)?
3. **Decide** (my defaults; say if you want them otherwise):
   - the daily job drafts **this month** when the club's day is the 1st–15th and **next month**
     when it is the 16th–28th (the plan says "next period" without the cut);
   - the job skips a club in `setup` (PLAN §5.11); its treasurer drafts and issues by hand there;
   - "owes" = something is past its due date; "owes long" = the oldest such charge is more than
     **30 days** late; a charge not yet due is not a debt on the roster's icon;
   - a rule holds by **month** (from the month of "od" to the month of "do");
   - several discounts of one member: the percents are added (at most 100), then the amounts;
   - a plan with groups **and** categories reaches members who are in both;
   - a due day is 1–28; a charge issued after its due day is overdue at once (the treasurer can
     move the due date in the draft or on the unpaid charge);
   - the treasurer got *Članovi* in "Klub" mode (to reach a member's card in the app);
   - the parents' card shows the club's default IBAN with the model and the reference, so a fee
     can be paid by typing until the slip (task 13) exists.
4. **Not built, on purpose or for later:** "Nova sezona" does not copy fee plans (make them
   again for the new season, or say if you want a copy); no instalments, no one payment for
   several children, no automatic sibling discount (PLAN §4.3 "Not in v1").

## 15. HUB-3A slips (task 13): try it, and what you do by hand

**Try it** (the API on 5190 — `bash api/bin/withLocalServers.sh --site --app --srv -- <cmd>` starts and stops
everything; the console; the app; the site). The demo database now has NK Primjer's November slips (19, mailed) and
the **December run issued** (6 more slips, mailed); locally mail is only logged, the links are in the API's log
(`grep "kind=slip links:" api/logs/<YYYYMM>/<date>.log`).
- Console as `blagajnik@naterenu.test` → *Članarine → Uplatnice*: what went out, "Što će platitelji dobiti" (the sample
  slip and the mail), "PDF za ispis". *Terećenja*: "Uplatnica (PDF)" on a charge.
- App as `tata.horvat@naterenu.test` (Luka's named payer) → ☰ → Članarine → Luka → **Plati**.
- Site: open a link from the log (`http://localhost:5974/u/<token>`) in a private window: no account needed.
  Cancel that charge in the console and reload: it says so.

1. **SCAN ONE SLIP WITH A REAL BANKING APP — please.** Everything was checked by machines: our barcode of the
   specification's own example is HUB's barcode image module for module, and every slip PDF decodes back to all 14
   fields with two independent readers (zxing in jest, Apple's Vision on the rendered page). What no machine here can
   tell is how a Croatian bank's app reads it. Print or open one of the PDFs in `/tmp/nt13-e2e/` (e.g.
   `demo-december.pdf`, or "Primjer PDF-a" in Uplatnice), open *Plaćanje skeniranjem* in your bank's app (PBZ, Zaba,
   Erste, OTP …) and check what it fills in: the recipient, the IBAN, HR01 and the reference, the amount, the
   description, the purpose code. **Do not confirm the payment** (the demo IBAN is made up). Also try the barcode on
   the phone's screen ("Plati", scanned from a second phone) and, if your bank's app reads a slip from a picture,
   "Podijeli sliku barkoda". Tell me which bank and what it showed.
2. **The phone app needs a native rebuild** (`cd app/src/naTerenuApp && npm run ios`): three native modules were added
   (`expo-clipboard`, `expo-sharing`, `expo-file-system`). Until then the dev client on your phone has no Copy / Share.
3. **Decide** (my defaults; say if you want them otherwise):
   - **purpose code `OTHR`** (ISO 20022 has no membership code; `SCVE` "services" or `STDY` "tuition" would state on
     every slip that a članarina pays for a service — the accountant's question in §14). Ask the accountant whether
     the club wants another code;
   - **the PDF is attached to the mail** (PLAN §4.4 step 4 says so; iZgrada chose the opposite — link only — because a
     slip shows a personal debt). The link itself has no extra code and no expiry: it dies only when the charge is
     paid, cancelled, written off or replaced;
   - **one mail per payer and child**: two charges of one child issued together are one mail with a two-page PDF;
   - **charges issued while the club was in setup are not mailed automatically at "go active"**: the treasurer
     presses "Pošaljite neposlane" (Uplatnice) when the club is active;
   - **a club with no default account**: issuing still works (the charges are owed), but no slip is made and the
     console says why; "Pošaljite neposlane" sends them once the president adds the account;
   - a **changed amount** sends a new slip (the old link says "Zamijenjeno"); a changed **due date** only shows on the
     link and in the app, nothing is sent again;
   - on the slip the **payer** is: in "Plati" whoever opens it, on the link / in the mail the payer it went to, in the
     batch PDF the club's payer contact; the payer's **address** is the member's — never for a helper (pratnja) who is
     the named payer, and never in the batch (the treasurer does not see addresses);
   - the **description** is always Croatian ("Trenarina U11 11/2026 Luka H."): it reaches the club's bank statement;
     the letter part of the PDF and the mail are in the payer's language;
   - the board's sample uses a made-up member (Luka H., member number 0), so its reference matches no real charge.
4. **Before the first real slip goes out** (outside steps, PLAN §10): the domain (the links are `<site>/u/<token>`;
   printed and mailed links must keep their host), SES with production access (slips go to any parent), and each
   club's default account with the holder's name **exactly as the bank has it** (Verification of Payee).
5. **On the server**: run `api/mysql/transform/ver7_to_ver8.sql` (then `bin/saveProceduresInDB.sh`) on dev and prod
   with the other transforms (section 4).

## 16. Bank statements, matching and cash (task 14): try it, and what you do by hand

**Try it** (`bash api/bin/withLocalServers.sh --app --srv -- <cmd>` starts and stops the API and the previews; or run them
yourself). The demo database already holds what `api/bin/e2eTask14demo.sh` did once on 12.11.2026: the hand-made camt.053
sample (statement 45) and the CSV sample imported into NK Primjer, Ivana Marić's suggestion accepted, one exact match
(Petar Jurić's) undone, and cash confirmations 1 and 2. On a fresh demo database: import the two files yourself.
- Console as `blagajnik@naterenu.test` → **Izvadci i uplate**: the statements with the balance check; open statement 45:
  the lines by status, *Prihvatite* on a suggestion, *Uparite ručno*, *Nije članarina* (the grant, the sponsor, the
  donation), *Zanemarite*, *Poništite* on a matched line; *Uplate*: every payment, the cash confirmation's PDF.
  *Uvezite izvadak* with `api/docs/samples/izvadak-primjer.xml` again: "već uvezena", nothing added.
- Console → Članarine → Kartice članova → a member → **Uplate i gotovina**: record cash, open the confirmation (PDF).
- App as `tata.horvat@naterenu.test` → ☰ → Članarine → Luka: his November training is paid ("plaćeno"), the payments.
  App as the treasurer in "Klub" mode → ☰ → Članovi → a member → **Naplati gotovinu**.

1. **A REAL STATEMENT FROM THE PILOT CLUB'S BANK — please (PLAN §10 step 5).** Everything was built on hand-made files
   (`api/bin/makeStatementSample.js` says what each line is for). From the club's internet banking: **one camt.053 (XML)
   and one CSV / Excel export** of the club's account for a few days, the payers' names blacked out if you like (keep the
   amounts, the references and the descriptions as they are). Put them in `api/docs/samples/` (not under git yet) and ask
   me to run them through. Also ask the treasurer which formats the bank offers at all. **What a real file may still
   break** (my guesses, in order of likelihood):
   - the CSV's **column names** (a new bank = one word in `statementCsv.ts CSV_SYNONYMS`, or the treasurer maps the columns
     once in the console), its **date format**, a **Windows-1250** file with an odd separator, or totals lines the reader
     does not recognise as such;
   - where the bank puts **our reference** in a camt.053 (`CdtrRefInf/Ref` as "HR01 5-202611-27", as "HR015-202611-27",
     model in `Tp/Prtry`, or only in `Ustrd`) — all four are read; another place (`EndToEndId`, `AddtlTxInf` only) is not;
   - the **bank's own reference** (`AcctSvcrRef`) missing or the same on every line: the lines then get a hash key, which
     is still idempotent for the same file but would make the same payment from a camt.053 and from a CSV two lines;
   - **balances**: a bank that sends PRCD/CLAV instead of OPBD/CLBD, several `Stmt` per file (several days: read as one
     statement), or a statement number that is not numeric (the gap check then compares balances only);
   - a **batch entry** (several payments booked as one `Ntry`) without amounts per transaction: imported as one line;
   - payer names in capitals with the surname first ("HORVAT ANA") are handled; initials or company names of a parent's
     employer are not matched by name (only by the IBAN hint after one accepted match).
2. **The accountant (PLAN §10 step 4)**, with the questions of §14: **the confirmation of a cash payment** ("potvrda o
   uplati"): its form (the PDF says "NACRT" until then), and **whether its number should be the blagajnička uplatnica's**
   (task 22 numbers uplatnice in the same counter table; today the confirmation has its own sequence per year); and the
   income types offered for a line that is "not a fee" (ulaznice, šank, najam, sponzorstvo, donacija, potpora, ostalo).
3. **Decide** (my defaults; say if you want them otherwise):
   - only the **exact** reference with the **exact open amount** is paid without a click; everything else waits for a
     click, including a payment of the right reference for more or less money, and a payer remembered from before;
   - a **suggestion pays the named charge first, then the member's oldest open charges, the rest is a credit**, and a
     **credit pays the next charge issued by itself** (before its slip: a charge paid in full that way gets no slip);
   - **only the treasurer and the president record cash** (§9 question 13); the confirmation is mailed to the member's
     payers (not in setup) and the parent can open it in the app;
   - a line whose match was **undone** (or that was reopened) is never paid automatically again, only suggested;
   - the **statement file is kept for good** (`statements/` is never swept) as the bank's proof; downloading it is audited.
4. **On the server**: run `api/mysql/transform/ver8_to_ver9.sql` (then `bin/saveProceduresInDB.sh`) on dev and prod with
   the other transforms (section 4).

## 17. Reminders and debtors (task 15): try it, read the texts, and what you do by hand

**Try it** (`JOBS=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). On the local demo
database the seed ran the daily step as of 12.11.2026: the "3 days before" reminders of the November fees (due 15.11.)
and the "7 days after" of Luka Horvat's opening debt are queued, and Dino Marić is paused until 31.12.2026.
- Console as `blagajnik@naterenu.test` → **Dužnici i opomene**: who owes what, since when, the last reminder, the pause
  with its reason; *Pauzirajte* on a row (an end day and a reason); *Izvoz u Excel*. **Danas**: what the 09:00 job would
  send today and why the rest does not (already sent, paused, paid today, nobody with an account). **Poslano**: what went
  out. **Koraci i tekstovi**: the four steps, each switchable, the club's own text per language, "Što će platitelji dobiti".
- Console → Članarine → Kartice članova → a member → **Podsjetnici**: the pause and what was sent to that member's payers.
- The stop: in Sustav → Dnevni posao run `dunning` "as of" a day more than 10 days after the last statement import —
  nothing goes, and Dužnici says "Podsjetnici danas ne idu … Uvezite izvadak".
- App as the treasurer in "Klub" mode → ☰ → **Dužnici**; app as `tata.horvat@naterenu.test` → Obavijesti: the reminder.

1. **READ THE DEFAULT TEXTS — they are drafts (mine)** (`api/src/modules/core/dunning/dunningRules.ts DUNNING_TEXTS`; a
   club can replace each with its own in the console). `{{club}}`, `{{member}}` ("Luka H."), `{{amount}}` (what is open on
   the charges in that message) and `{{due}}` (the oldest due date among them) are filled in:
   - **Podsjetnik prije dospijeća** (3 days before; push only): "Podsjetnik iz kluba {{club}}: članarina za {{member}}
     ({{amount}}) dospijeva {{due}}. Ako ste već platili, zanemarite ovu poruku. Hvala!" — en: "A reminder from {{club}}:
     the fee for {{member}} ({{amount}}) is due on {{due}}. If you have already paid, please ignore this message. Thank you!"
   - **Podsjetnik** (7 days after; push + e-mail with the slip): "Podsjetnik iz kluba {{club}}: članarina za {{member}}
     ({{amount}}) dospjela je {{due}}, a uplatu još nismo zaprimili. Ako ste platili u posljednjih nekoliko dana,
     zanemarite ovu poruku." — en: "A reminder from {{club}}: the fee for {{member}} ({{amount}}) was due on {{due}} and we
     have not received the payment yet. If you paid in the last few days, please ignore this message."
   - **Opomena** (21 days after; e-mail with the slip and the member card): "Opomena kluba {{club}}: za člana {{member}}
     dospjelo je i nije plaćeno {{amount}} (najstarije dospijeće {{due}}). Molimo vas da uplatu izvršite što prije. Ako je
     riječ o pogrešci ili trebate dogovor o plaćanju, javite se blagajniku kluba." — en: "Overdue notice from {{club}}:
     {{amount}} for {{member}} is overdue and unpaid (the oldest since {{due}}). Please pay as soon as you can. If this is
     a mistake or you need to agree on a payment plan, please contact the club's treasurer."
   - **Ponovljena opomena** (every 30 days after the opomena): "Ponovljena opomena kluba {{club}}: za člana {{member}} i
     dalje je otvoreno {{amount}} (najstarije dospijeće {{due}}). Ako je riječ o pogrešci ili trebate dogovor o plaćanju,
     javite se blagajniku kluba." — en: "Repeated overdue notice from {{club}}: {{amount}} for {{member}} is still open (the
     oldest since {{due}}). If this is a mistake or you need to agree on a payment plan, please contact the club's
     treasurer."
   The mail adds what is attached ("U privitku (PDF): uplatnica i kartica člana …") and where the same is in the app. The
   subjects: "Podsjetnik: NK Primjer · Luka H. · 55,00 €" / "Opomena: …" (en "Reminder" / "Overdue notice"). No text
   threatens a lawsuit or interest: an "opomena pred tužbu" would be the club's own letter (ask the lawyer if a club wants one).
2. **Decide** (my defaults; say if you want them otherwise):
   - **"the last statement import older than 10 days"** is counted from the day of the import (`ImportedAt`), as the plan
     says — not from the last day the statement covers. Importing an old statement today makes the club "fresh". A club
     **with no bank account** is never stopped by this (cash only: nothing to import); one with an account and **no
     statement ever** is stopped ("noStatement").
   - **"a payment that day"**: a payment dated that day or recorded that day stops only that charge's reminder that day.
   - **once per step**: a step that went (or whose mail failed, or that was dropped because the charge was paid / the
     member paused before the mail went) is not sent again for that charge; the next step comes in its time. A reminder
     waiting for its mail is re-checked and dropped if the charge was paid, cancelled, written off or the member paused.
   - the **"before" step** is skipped for a charge issued inside its window (its slip has just arrived).
   - a charge that is far overdue when reminders start gets only **the highest step it has reached** (e.g. an opomena),
     not every earlier step.
   - **one message per payer, child and day**: a member with two charges at a step gets one alert and one mail.
   - **"owes long"** (the coach's icon, task 12) is now **the club's opomena step** (21 days by default) instead of a fixed 30.
   - the **pause's reason** is seen by the treasurer and the president only and is **not** in the Excel export.
   - the step runs at **09:00 Zagreb** (`DUNNING_HOUR` in `.env` changes it).
3. **SES production access** (section 4) is what lets reminders reach any parent on prod.
4. **On the server**: run `api/mysql/transform/ver9_to_ver10.sql` (then `bin/saveProceduresInDB.sh`) on dev and prod with
   the other transforms (section 4). It drops the unused `Clubs.ReminderSteps` column.

## 18. The calendar and RSVP (task 16): try it, decide, and what you do by hand

**Try it** (`PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The demo seed
(`mysql/defaultData/demoEvents.sql`) made NK Primjer's season: U9 Tue + Thu 16:30, U11 Mon + Wed + Fri 17:00, U13 Mon + Wed
18:30, a U11 away match, a parents' meeting, a U13 tournament; the next Friday's U11 training is cancelled, one U13 training
moved, and a few answers are in. **Its days are counted from the day it runs** (it ran on 12.11.2026 locally).
- App as `mama.horvat@naterenu.test` → **Raspored**: Luka's trainings, "Dolazim / Ne dolazim" in place; Početna's
  "Sljedeći termini". As `mama.kovac@naterenu.test`: Ema and Filip, a colour each. As `baka.horvat@naterenu.test` (pratnja):
  Luka's schedule, she may answer.
- App as `trener1@naterenu.test` → "Klub" mode → **Danas**: the week's trainings with ✓ / ✗ / ? ; an event → who answered
  what, answer for someone, **Otkaži termin** (a reason), Vrati termin; ☰ → **Termini** → "+ Novi termin" (a series, a match).
- Console as `tajnik@naterenu.test` → **Kalendar**: the month per group and per place. Postavke kluba (the president):
  "Voditelji ekipa upisuju termine".

1. **Decide** (my defaults where the plan or the task left a choice; say if you want them otherwise):
   - **The second reminder "at the deadline"** goes in the deadline's **last hour** (start − deadline − 60 min), so it can
     still be answered; with no deadline (0) that is an hour before the start. A 48-hour reminder that would come within 2
     hours of it is not sent (one is enough). The hourly job sends each step once per occurrence and adult.
   - **The deadline closes the parents' answers**; after it "Rok za odgovor je prošao: javite se treneru". The coach can still
     answer for anybody until the training ends.
   - **Team managers write events by default** (the plan, §2.1: "as coach"; the task: "by the club's setting") -- the new
     club setting `ManagersEditEvents` is ON; a club switches it off in Postavke kluba.
   - **A coach writes only an event whose every group is theirs**: a joint training of U11 and U13 is the secretary's (or a
     coach of both groups). The treasurer writes none, but reads the calendar.
   - **Who is told** about a changed time or place or a cancellation: the adults (own account, guardians, helpers) of the
     members on that occurrence's list and the groups' coaches and team managers -- never the one who made the change; only
     for occurrences still to come. **A new event tells nobody** (it appears in Raspored). "**Without the app**" (= gets
     the e-mail) means no push token: the web build, or a phone that never allowed notifications.
   - **Delete** only while nobody has answered (else cancel it, so the parents see why).
   - **Times are Zagreb's wall clock** everywhere (a family abroad sees Zagreb times).
2. **READ THE TEXTS — drafts (mine)**, made in the adult's language (`api/mysql/proc/Events/EventNotify.sql`,
   `EventRsvpRemindersFeed.sql`; the mails `api/src/modules/core/calendar/templates/eventMail.template.ts` and
   `reminders/templates/reminderMail.template.ts`):
   - cancelled: "Otkazano: Trening U11, pon 16.11. 17:00 (Teren pod vodom)"; a series from a day: "Otkazano od pon 16.11.
     17:00: Trening U11 (…)" — en "Cancelled: Trening U11, Mon 16 Nov 17:00 (…)" / "Cancelled from …".
   - changed: "Promjena: Trening U11, čet 26.11. 19:00, Pomoćni teren"; "Promjena od pon 23.11. 18:00: Trening U11, Glavni
     teren" — en "Changed: …" / "Changed from …". Restored: "Ipak se održava: Trening U11, pon 16.11. 17:00" — en "On again: …".
   - the RSVP reminder: "Dolazi li Luka: Trening U11, pon 16.11. 17:00? Odgovorite do pon 16.11. 15:00." — en "Is Luka
     coming: …? Please answer by …". The mail adds a button "Otvorite raspored" / "Odgovorite u rasporedu".
   - an empty title becomes the kind and the group(s): "Trening U11", "Utakmica U11 – NK Varaždin" (in Croatian).
3. **On the server**: run `api/mysql/transform/ver10_to_ver11.sql` (then `bin/saveProceduresInDB.sh`) on dev and prod with the
   other transforms (section 4). **MySQL's time-zone tables must be loaded there** (`api/bin/CheckDbTimezones.sh`; the fix is
   in its message): without them `CONVERT_TZ` answers NULL and no occurrence has a time. Never set `PUSH_SEND=0` on a server.
4. Push to phones needs `eas init` and the store credentials (section 7); until then the app on the web gets the e-mails.

## 19. Attendance (task 17): try it, decide, and what you do by hand

**Try it** (`PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The demo seed
(`mysql/defaultData/demoAttendance.sql`) took the sheets of NK Primjer's U9 / U11 / U13 trainings of the **last 21 days counted
from the day it runs** (12.11.2026 locally): the coaches' for the last 7 days, the secretary's before, a U9 player as a guest at
the last U11 training, one correction by the secretary (Luka, "Bolest, javila mama").
- App as `trener1@naterenu.test` → "Klub" mode → **Danas** → a training of today → **📋 Evidencija** → "Svi prisutni", then a
  tap on whoever is missing. Switch the network off (a phone in flight mode, or the browser's DevTools → Network → Offline),
  tap again: "Nije poslano"; switch it on: it goes by itself. ☰ → **Evidencija**: the last 7 days and the numbers.
- App as `mama.horvat@naterenu.test` → Moji klubovi → Luka's membership → **Dolasci**.
- Console as `tajnik@naterenu.test` → **Evidencija dolazaka**: the numbers, a sheet with its changes, a correction, Excel per group.

1. **Decide** (my defaults where the plan or the task left a choice; say if you want them otherwise):
   - **The percent** = (present + late) / (present + late + absent): **excused never counts against a player**, a late
     player came. **A guest's appearance** (a player at another group's session) is shown apart and is in nobody's percent.
     A sheet of a training cancelled afterwards stays but counts for nobody. A player not marked on a sheet counts for nothing.
   - **The 7 days** run to the end of the 7th day after the day the training was held (Zagreb's day); the sheet opens on that
     day (not before). The secretary and the president may correct any sheet any time after.
   - **A joint training** (U11 + U13): a coach of EITHER group may take the whole sheet (they stand on the same field). For
     writing events it is the other way (task 16: every group must be theirs).
   - **Team managers** read their groups' sheets and numbers always, write only with "Voditelji ekipa vode prisutnost"
     (Postavke kluba; off by default, PLAN §2.1).
   - **Every change after the first save is logged** -- also the taps on the field after "Svi prisutni" (present → absent).
     That is the sheet's whole story; the console marks a correction made after the 7 days.
   - **"Svi prisutni"** also ticks the coach who taps it as present. Coaches are present or not (no "excused").
   - **The treasurer** sees no attendance (not a money matter); a parent and a helper see only their own child's.
   - **What "offline" covers in this version** (PLAN §4.8 step 2; real offline work is Phase 2, task 34): a sheet OPENED WHILE
     ONLINE stays on the phone (the last 20), its taps are kept and sent when the connection is back -- tried at once, every
     15 s while something waits, on the return to the app and when the browser says it is online -- and a refusal (the 7 days
     over meanwhile, the training cancelled) is kept with its reason until the coach discards it. **Not covered**: opening a
     sheet never opened online, Danas and the lists offline, adding a guest offline (the search needs the server), the numbers.
     **Signing out wipes unsent taps** (the question says how many).
2. **READ**: the Excel's legend and heading (`api/src/modules/core/attendance/attendanceExport.ts`): P prisutan, K kasni,
   I ispričan, O odsutan, G gost iz druge grupe; "Postotak = (P + K) / (P + K + O); ispričani se ne broje". If a grant body
   (the city's sports association) wants its own form, send me one: the grid can follow it.
3. **On the server**: run `api/mysql/transform/ver11_to_ver12.sql` (then `bin/saveProceduresInDB.sh`) on dev and prod with the
   other transforms (section 4).

## 20. The chat with the safeguarding rules (task 18): try it, decide, ask the lawyer, and what you do by hand

**Try it** (`PUSH_SEND=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The demo seed
(`mysql/defaultData/demoChat.sql` + `api/bin/seedDemoChat.js`, loaded into the local database on 13.11.2026) gave NK Primjer
9 conversations and a week of made-up messages:
- App as `mama.horvat@naterenu.test` → **Poruke**: U11 (the coaches and the mothers and fathers of the U11 children, NOT the
  grandmother), U11 roditelji, a private chat with the U11 coach. As `baka.horvat@naterenu.test` (pratnja): Poruke is empty.
- App as `trener2@naterenu.test` → "Klub" mode → Poruke → ✏️ "Nova poruka" → Dino Marić (16, "maloljetan"): the private chat
  is REFUSED and "Poruka igraču i roditeljima" is offered (Tina, Dino, his mother). Also: a member's page in "Klub" mode →
  "Poruka igraču i roditeljima"; a group's roster → its conversations and the "Razgovor roditelja" switch.
- App as `tajnik@naterenu.test` (the safeguarding contact) → "Klub" ☰ → **Zaštita djece**: Petra Kovač's report of Ivan
  Horvat's message, Marko Kovač's message deleted for everyone (its 90-day copy opens only after you type a reason; the
  opening is logged), Sanja Babić's concern. As `predsjednik@` the same screen shows the reports and the log, not the copy.
- App as anyone → ☰ → **Prijavi zabrinutost** (both modes).
- Console as `admin@naterenu.test` → Klubovi → NK Primjer → "Poruke": counts only, no text.
- Club settings that change the chat (console → Postavke kluba, the president): "Razgovori roditelj–roditelj" (parent ↔
  parent, off by default) and "Fotografije u razgovorima s maloljetnicima" (off by default).

1. **Decide** (my defaults where the plan or the task left a choice; say if you want them otherwise):
   - **Who is in which conversation**: a GROUP's = its coaches and team managers, its players with an own account from 16 (by
     the club's record of the birth date), the full guardians of its minors; **a member with no birth date counts as a
     minor**. PARENTS (optional per group, off until the board or one of the group's coaches switches it on) = the coaches
     and the guardians of the minors. STAFF = every club role; BOARD = president, treasurer, secretary. Somebody who joins
     sees what is said from then on (not the history). **Pratnja (helpers) are in no conversation and have no private
     chat** (they read the schedule and answer RSVP, PLAN §2.1).
   - **Private chats**: staff ↔ an adult (a parent or a player of full age) of the club; parent ↔ parent only with the club's
     switch AND a current group in common; a helper none; a minor none (a minor's own guardians are the exception only in a
     conversation staff make or the three-way). The pair is checked again on every message: a private chat that stops fitting
     (the role taken away, the child left, the club's switch off) stays readable and takes no new message.
   - **Rule 2 everywhere**: a minor with an own account in ANY conversation with an adult who is not their guardian brings
     their guardians in (auto, not removable, cannot leave, can mute) -- also the STAFF conversation, should a 16- or
     17-year-old hold a club role (an assistant coach). Say if a minor with a role should rather be kept out of the staff
     conversation.
   - **Delete for everyone**: the sender only, within 24 hours (as weAndMe). Nobody deletes another's message; a report is the
     way. **Reactions** are new (weAndMe had none): one per person per message, eight emojis.
   - **Reports** go to the safeguarding contact and every president; **concerns** to the contact, or the presidents when the
     club named none; **the 90-day copy opens for the contact only** -- with no contact named, nobody can open it (the
     checklist's safeguarding line asks for one). A report keeps the message's text and pictures for as long as the report
     exists (no time limit yet: see 2c).
   - **Push text**: sender's name + the first words of the message, as Viber does (a lock screen shows it). Say if you want
     "Nova poruka u U11" with no text instead (one line in `chatNotify.service.ts`).
   - **Setup**: in a club in `setup` staff talk among themselves; nothing reaches parents (117009) until "go active".
   - **Not ported from weAndMe**: message reminders ("podsjeti me"), a group's own photo and emoji, the monthly message quota
     (plans), the household. The app keeps no chat offline (the list and the thread are read again when opened).
2. **Ask the lawyer** (PLAN §10 step 3e, §9 question 12; built as the plan recommends):
   - (a) the **90-day copy** of a message deleted for everyone in a conversation with a minor, opened by the safeguarding
     contact only through a logged request with a reason: is it lawful, are 90 days right, and **must members be told** (now
     nobody is told in the app; a sentence in the privacy policy is my guess);
   - (b) whether the **president** (not only the contact) may receive reports with the message's text (PLAN rule 7 says yes);
   - (c) **how long reports and concerns are kept** (now: until the club's data is deleted; question 19's retention);
   - (d) the **push preview** (a message's text on a lock screen in a conversation with minors);
   - (e) the **concern form's text** (`app/src/assets/i18n/app/HR.json` → `concern.*`: police 192, "Zakon o sportu, čl. 29.
     st. 2.", "ne zamjenjuje prijavu policiji ili centru za socijalnu skrb");
   - (f) the **account export**: it holds the texts I wrote (decrypted) and the reports about my messages (without the
     reporter's name), never another's text.
3. **On the server** (with the other transforms, section 4): run `api/mysql/transform/ver12_to_ver13.sql`, then
   `bin/saveProceduresInDB.sh`, then **once** `CALL ChatRosterSyncAll();` (makes every club's conversations). The texts are
   encrypted with `FIELD_ENCRYPTION_KEY`: **without that key (and its backup) the chat cannot be read** -- keep it as the
   runbook says.
4. **Push** to phones needs `eas init` and the Apple / Google steps (section 7); until then the socket covers an open app
   and the alerts (Obavijesti) hold reports and concerns.

## 21. A club's announcements and the contact-details check (task 19): try it, decide, and what you do by hand

**Try it** (`PUSH_SEND=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The demo seed
(`mysql/defaultData/demoAnnouncements.sql`, loaded into the local database on 13.11.2026) gave NK Primjer four announcements:
- App as `mama.horvat@naterenu.test` → **Početna**: the unopened ones, the secretary's IMPORTANT "Roditeljski sastanak U11"
  would sit on top (she has already opened it in the seed: open the others). **Poruke → "Obavijesti"**: all four, the
  corrected U13 one says "ispravljeno", the withdrawn U9 one says "povučeno" with no text.
- App as `baka.horvat@naterenu.test` (pratnja): she has U11's announcements too (helpers get their child's groups').
- Console as `tajnik@naterenu.test` → **Obavijesti** → "Roditeljski sastanak U11" → **Tko je pročitao**: Ana Horvat opened it,
  the others "poslano e-poštom" once the API's minute job has mailed them (logged only). **Nova obavijest**: the audience
  picker with the live count.
- App as `trener2@naterenu.test` → "Klub" → Poruke → Obavijesti → "Nova obavijest": only U11 and U13, never "Uprava".
- App → ☰ → Postavke → **Obavijesti klubova**: push / e-mail per club (`tata.horvat@` has NK Primjer's e-mail off).
- `bash api/bin/withLocalServers.sh -- bash api/bin/CheckMemberResponses.sh` -- the contact-details check (≈ 25 s); add
  `--as tajnik@naterenu.test` to see what it reports when somebody DOES see contacts (the secretary, by role).

1. **Decide** (my defaults where the plan or the task left a choice; say if you want them otherwise):
   - **The club's typed contacts without an account get the mail** ("Roditelji i pratnja" includes them; once per address;
     a contact whose address belongs to an account is that account's). So a club can reach every parent from day one, before
     they have the app. They cannot switch it off in the app (they have none); the mail says why they get it.
   - **Push and e-mail are ON until switched off**, per club; "important" overrides the e-mail switch only (as the plan says),
     not the push switch.
   - **A team manager writes like a coach** (own groups only), as PLAN §2.1 says "as coach".
   - **Not in setup at all** -- also not to coaches or the board (the task: "Not in `setup`"). Chat covers staff in setup.
   - **A correction** re-alerts (alert + push, no mail) only those who had already opened it; the others read the corrected
     text when they open it. **A withdrawal** hides the text and files from the recipients (they see that it was withdrawn,
     by whom, when, why); the author and the board still read it.
   - **Who joins later** (a parent who claims a child next week) does not get the older announcements: who an announcement
     reached is fixed when it is sent ("seen by" stays true).
   - **Attachments**: in the console PDFs and pictures (5, 10 MB each); in the app pictures only (a PDF picker would be a new
     native module and a dev-client rebuild). The mail lists the files and links to the app; **it attaches nothing** (one
     mail per recipient with PDFs attached would be heavy). A contact without an account therefore gets the text, not the files.
2. **The contact-details check found one leak, fixed**: the platform's `GET /user/:UserID` (from weAndMe; unused by our
   front ends) answered any account's e-mail, phone, name and role to anyone signed in -- blocked until now only by a broken
   parameter conversion. It now answers only the caller's own account (or our admin). Nothing else leaked (six personas, 120
   routes, 4,700 answers, PDFs and Excel files included). **Run the check again after every task that adds a member-facing
   route** (task 27's rehearsal should include it).
3. **On the server** (with the other transforms, section 4): run `api/mysql/transform/ver13_to_ver14.sql`, then
   `bin/saveProceduresInDB.sh`. Nothing else: the S3 prefix `announcements/` lives under the same bucket.
4. **Push** to phones needs `eas init` and the Apple / Google steps (section 7); until then the alert (and the socket for an
   open app) and the e-mail carry announcements. Real e-mail needs SES (section 7): locally every mail is only logged.

## 22. Medical certificates and the sensitive-data log (task 20): try it, decide, ask the lawyer, and what you do by hand

**Try it** (`PUSH_SEND=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The demo seed
(`mysql/defaultData/demoMedical.sql`, loaded into the local database on 13.11.2026) gave NK Primjer 22 players' exams:
- Console as `tajnik@naterenu.test` → **Uprava → Liječničke svjedodžbe**: the counts, the filters (Istekla: Noa Blažević, Ivan Vidović;
  Uskoro istječe: Ema Kovač, Petar Jurić; Unio roditelj: Luka Horvat), a row opens the member's exams ("Potvrdite s papira" on Luka's),
  "Izvoz u Excel". Every opening is a row in the log.
- Console as `predsjednik@naterenu.test` → **Uprava → Evidencija uvida**: who looked, as what, when, whose, from where.
- App as `trener1@naterenu.test` → "Klub" → Grupe → U11: the 🩺 by each player; Danas → a training → the list and 📋 Evidencija carry it too;
  ☰ → Liječničke svjedodžbe.
- App as `mama.horvat@naterenu.test` → Moji klubovi → Luka's membership: the dates, her own entry "unio roditelj", **Tko je gledao
  zdravstvene podatke**; Početna shows a warning for a child whose certificate runs out (Ema's mother `mama.kovac@`).
- App as `baka.horvat@naterenu.test` (pratnja): no medical block anywhere.
- `bash api/bin/CheckSensitiveProcs.sh` -- and break a proc on purpose (delete the `CALL SensitiveAccessLogAdd` line of
  `api/mysql/proc/Medical/MedicalGroupStatus.sql`) to see it fail; `bin/e2eTask20.sh` does exactly that and restores the file.

1. **Decide** (my defaults where the plan or the task left a choice; say if you want them otherwise):
   - **Which interval**: the SHORTEST of the member's current sections (a player in futsal and football gets the stricter one); a
     member in no group: the club's shortest active section; no section at all: 12 months. "Fit until" = the exam day + the interval
     **- 1 day** (an exam on 15.3.2026 is valid until 14.3.2027; the safe side for the club). A section's interval is the club's own
     setting (Postavke kluba → Sportovi), so "the club's shorter one" is set there.
   - **Statuses**: "runs out" = 0..30 days left (the last valid day included); a new member is "missing" but orange until the day
     joining + 1 month, red after it; a member with no joining day is red at once.
   - **A guardian's entry COUNTS** for the status (with "unio roditelj" on it) until staff confirm or delete it. The member of full
     age (or a 16-17-year-old with an own account) may enter their own too ("unio član"). A parent changes or deletes only their own
     entry, and only until it is confirmed.
   - **The team manager never sees it** (PLAN §4.11 "the treasurer and team managers do not see it"; §2.1 mentions a club setting:
     I built none -- say if a club should be able to switch it on). A coach sees the members **now in his groups** -- not a joint
     training's other group, not a guest from another group.
   - **Reminders** go to the member's own account and the FULL guardians (not pratnja), also for a new member's first certificate
     (30 days before the joining day + 1 month is roughly the joining day itself). The **digest** goes to the secretaries, or the
     presidents when a club has none, and to each coach for his groups -- once a week (the first run of the ISO week), counts only,
     and only when something is not fine. Deleting an exam recorded by mistake is allowed (the log keeps that it happened).
   - **The member's page in "Klub" mode and in the console opens the medical block only on "Prikaži"**, so looking up an address
     is not a look at health data. The roster's icons are one log row per opening (and per pull to refresh).
2. **Ask the lawyer (PLAN §9 question 16, outside step 3(f))** -- built on the plan's recommendation, nothing blocks on it:
   - Are **dates only** (the exam day, "fit until", the interval) plus the consent tick and who entered / confirmed them health data
     handled correctly, and on which basis (GDPR čl. 9(2): (b)/(g)/(h) with ZoS čl. 15 and Pravilnik NN 27/2026 as the legal
     obligation)? Does the club need the member's consent for any of it?
   - May a **guardian enter the date** themselves (self-reported, "unio roditelj"), and may it count before the club sees the paper?
   - Is the **consent tick** (čl. 9: the guardian's consent form for a minor's exam was handed in) the right thing for the club to
     record, or must the club keep the form itself?
   - **The sensitive-data log shown to parents** names the club's staff who looked (name, role, when, which list). Fine for the
     staff's own data? And the president reading the whole log?
   - **The reminders' texts** carry the child's name and "liječnička svjedodžba vrijedi do …" on a lock screen and in a mail: acceptable,
     or should the push say less ("Provjerite liječničku svjedodžbu u aplikaciji")?
   - **Retention** (question 19): how long to keep old exams and the log after a member leaves; nothing is deleted automatically yet.
   - That the DPA (outside step 3(a)) covers health data as a processor's (our admin sees counts only; our copy of an account's
     export carries no health data).
3. **On the server** (with the other transforms, section 4): run `api/mysql/transform/ver14_to_ver15.sql`, then
   `bin/saveProceduresInDB.sh`. The daily step `medical` starts by itself at 07:00 Zagreb with the jobs worker.
4. **Two older UI checks fail for reasons outside this task** (noticed while re-running them): `e2eTask17ui.sh`'s "Evidencija: today's
   sheet" only passes after about 15:00 (☰ › Evidencija lists a session from 2 hours before its 17:00 start; the script's training is
   at 17:00), and `e2eTask12ui.sh`'s "the treasurer on the member's page" counts the 403 of task 17's attendance block (the treasurer
   is not staff for attendance) as a console error. Neither is a product bug; the scripts need adjusting (ask, and I will).

## 23. The coach register and criminal-record certificates (task 21): try it, decide, ask the lawyer, and what you do by hand

**Try it** (`PUSH_SEND=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The demo seed
(`mysql/defaultData/demoBackground.sql`, loaded into the local database on 13.11.2026) gave NK Primjer:
- Console as `tajnik@naterenu.test` → **Uprava → Treneri**: 7 warnings -- Tomislav Trenerić (level 1) ALONE on U9; Tina Jurić's register not
  entered, her licence running out in 45 days, no criminal-record certificate (U11, U13). Tina's open proposal (her register number):
  "Prihvati". A row opens a coach's profile to edit. **Uprava → Posebna uvjerenja** says "Nije pronađeno": the switch is off.
- Console as `predsjednik@naterenu.test` → **Uprava → Posebna uvjerenja**: Tomislav "uskoro novo" (issued 345 days ago), Tina "nema ga",
  Ivan Horvat (Luka's father) added as a **driver**, "zatraženo". A row opens the person's panel: record a certificate, a ban ("Upiši zabranu
  rada s djecom"), the steps, the lift -- **each asks for your password**. **Postavke kluba**: "Tajnik vidi posebna uvjerenja" (also behind the
  password) and "Novo posebno uvjerenje svakih (mjeseci)". **Evidencija uvida** now shows the criminal-record looks too.
- App as `trener2@naterenu.test` → "Klub" → ☰ → **Moj profil trenera** (her warnings, "Predložite izmjenu"); "Moje" → ☰ → **Posebno uvjerenje**
  as `trener1@` (his certificate and who looked at it). As the president, "Klub" → Grupe → U9: the coach register's warnings on top.
- A ban is shown end to end (out of U11 / U13 and their chats at once, the three dates) by `api/bin/e2eTask21.sh` on a club of its own; try
  one on the demo only if you are ready to put the coach back by hand (Grupe i sezone) after lifting it.

1. **Decide** (my defaults where the plan or the task left a choice; say if you want them otherwise):
   - **Who needs a certificate**: every COACH and TEAM MANAGER of a group with minors, plus whoever the president adds. **Not the board by
     its office** (the president, the secretary and the treasurer see minors' data but are not listed unless the president adds them: the
     kind "uprava" exists for that). "A group with minors" = somebody now in it is under 18 (no birth date counts as a minor) OR its birth
     years admit one (a new U11 with nobody in it counts).
   - **A volunteer or driver must have an account the club knows** (a role, a guardian or helper of a member, an adult member). Somebody
     with no account cannot be added yet -- say if the club should be able to type a name only.
   - **Only a "clear" certificate is recorded**; one that is not clear is recorded as a BAN. A certificate the person brings themselves can
     be recorded with only "izdano" (no consent / request dates). The next check = issued + the club's interval (12 months by default, 1–36),
     shortened only.
   - **The secretary with the switch** sees the list and the bans and records certificates; **only the president** records, steps and
     lifts bans and adds people to the list. The switch itself needs the president's password.
   - **The coach register is not criminal-record data**: its four warnings are seen by the president and the secretary (console, the group's
     page in the app) and the coach (his own); the fourth ("nema posebnog uvjerenja") says only yes / no and is NOT logged as a look. The
     warnings never block anything, as the plan says. "Not in the register" also warns when nothing is entered yet ("nije upisano").
   - **A ban** removes the person from every CURRENT group with minors (earlier seasons keep the history) and every conversation with minors
     as staff; their own children's conversations as a parent stay. Nobody can put them back while it is open (Grupe i sezone answers "ask
     the president"); a minor joining a group they coach later takes them out again. **Lifting it does not give the groups back** (the
     secretary assigns them again). The contract step starts "open" for a coach / team manager or a contract on the profile, the office
     step for a board role; the president can mark either "ne odnosi se".
   - **Reminders** go to the presidents only (weekly counts; a step's day two days before and on the day) and the coach register's weekly
     count to the secretaries -- **counts only, never a name** (a lock screen). Nothing is sent to parents.
   - **An erased account**: the club keeps its profile, certificates and bans with the person's name (the club must show it checked and
     acted); the account's proposals, its place on the list and its reminders go.
2. **Ask the lawyer (PLAN §9 question 17, outside step 3(f))** -- built on the plan's recommendation, nothing blocks on it:
   - The **basis for keeping even dates and "uredno"** of a posebno uvjerenje (GDPR čl. 10: processing "under the control of official
     authority or when authorised by Union or Member State law"; ZPPOKER čl. 14(2) obliges the request, does it authorise keeping the
     result?). Is keeping it for a **volunteer or a driver** (not named in the law) allowed, and on what basis?
   - May we keep the **ban** at all (a pending case or a conviction -- the kind, "od", the steps' dates) without the offence, and how long?
     May the person's **name stay after their account is erased**?
   - Is the **re-check every 12 months** (the law sets none) a reasonable club rule, and must the person consent to each request (the app
     stores the consent's day)?
   - May the **secretary** see them when the president allows it (a club setting), and may the **person see who looked** (names of the
     president / secretary)?
   - Is the coach register's warning "no certificate on file" (yes / no, to the secretary and on the group's page) itself criminal-record data
     that needs a logged look?
   - How long to keep the certificates, the bans and the log (question 19), and does the data processing agreement cover criminal-record data?
3. **By hand**: nothing to register or buy. When the pilot club starts: the president switches "Tajnik vidi posebna uvjerenja" only if the
   secretary handles the paperwork, and sets the interval if the club's rule differs from 12 months.

## 24. The treasury (Blagajna) (task 22): try it, ask the accountant, decide, and what you do by hand

**Try it** (`PUSH_SEND=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The local database was migrated to
version 17 on 13.11.2026 (the transform, `saveProceduresInDB.sh`, the transform again: **the second run filled the entries of what task 14
had recorded**) and the demo seed (`mysql/defaultData/demoTreasury.sql`) gave NK Primjer:
- Console as `blagajnik@naterenu.test` (or the president) → **Blagajna**: the cash box 121,10 € (opened with 250,00 on 1.10.2026), the bank
  account; 13 entries -- the matched statement lines and the cash fees with the fee plans' types (Petar Jurić's cash = uplatnice 1 and 2),
  the hall rent and the bank fee typed, **the electricity bill (45,10) "predloženo"**: open it and give it a type. October's isplatnica 1
  (balls and cones) is 🔒: October of the cash box is CLOSED -- try to change it (refused), then "Stornirajte" (a new row dated today; both
  stay). "Novi unos": a cash bill with its photo or PDF → its isplatnica number and the PDF ("NACRT"). The 100,00 deposit of 12.11. waits
  for its bank line ("Nije članarina" → "Polog gotovine iz blagajne" on that line links it). **Računi, zaključavanje i izvoz**: the cash
  box's opening, "Provjerite" then close a month, the export as CSV, Excel and the ZIP with the attachments.
- App as `blagajnik@naterenu.test` → "Klub" → ☰ → **Blagajna**: the balance, a quick cash entry with a photo of the bill (camera on a
  phone, a file in the browser), "Podijelite isplatnicu (PDF)".
- A club outside the plain case (Postavke kluba → the tax profile) sees the fiscal notice on Članarine, Izvadci, Dužnici and Blagajna.

1. **Ask the accountant (PLAN §10 step 4)** -- built on drafts, nothing blocks on it; the answers change one seed file
   (`api/mysql/defaultData/treasuryTypes.sql`) and the PDF's texts. **Since task 23 these questions are part of
   `docs/ACCOUNTANT-questions.md`** (Croatian, ready to send; section 25 below):
   - **The expense types** (the draft list from PLAN §4.14): Najam dvorane i terena, Oprema, Suci i natjecanja, Putni troškovi,
     Naknade trenerima, Bankovne naknade, Ostali izdaci. Which to add, split or rename (e.g. utilities, insurance, medical checks, office,
     travel vs. per diems, contracts vs. volunteers' costs), and the mapping of each to the knjiga primitaka i izdataka's columns.
   - **The income types**: Članarina, Trenarina, Kamp i pripreme, Kotizacija (from the fee plans), Ulaznice, Šank, Najam, Sponzorstvo,
     Donacija, Potpora (proračun, zajednica), Ostali primici. Is "potpora" one type or split by the giver (state / county / city / the sport's
     federation)? Is a member's **opening debt** paid later "ostali primici" (the app uses `other`) or the fee's own type?
   - **What a payment that leaves a credit is**: the rest of a payment beyond the open charges is typed like its largest part (else the
     member's last fee, else membership) -- or is a prepayment a separate kind? A **refund of a credit** is not built (it would be an
     expense entry by hand).
   - **The cash documents**: the uplatnica / isplatnica numbering (one sequence per kind and year from 1; the label `U-3/2026` /
     `I-1/2026`), the PDF's form and texts (marked "NACRT"; signatures of the treasurer and the receiver / payer), and whether a **cash
     fee payment's confirmation** (task 14, its own sequence) should be the uplatnica itself -- today it gets both.
   - **A storno**: a new entry with the amount negative, dated the day it is made, with the next number of its kind (the storno of
     isplatnica 1 takes the next isplatnica number and names I-1/2026). Is that how the knjiga blagajne should show it, or a red / minus line with the
     original's number?
   - **A transfer between cash and bank** (a deposit, a withdrawal): its own kind, in neither total, numbered as an isplatnica when cash
     leaves and an uplatnica when it comes in. Is that right, or should a transfer have no cash document / its own?
   - **The month closing**: per account, closed by the treasurer or the president, never reopened (a mistake is a storno dated in the
     next open month). Is a month's closing needed per account, and must a closed month ever be reopened (e.g. a bank statement that
     arrives late)? Today a late line is dated the first open day.
   - **The export**: are the CSV / Excel columns enough (day, account, kind, type, amount, description, partner and OIB, document,
     the cash document, member, source, storno links, funding source), and how does the accountant want the attachments named?
2. **Decide** (my defaults; say if you want them otherwise):
   - **The whole treasury is Uprava** (PLAN §4.14 marks it so): a club on the free plan sees no Blagajna. **Only the treasurer and the
     president** work it (not the secretary).
   - **A bank entry is never typed**: by hand only the cash box and the transfers; a bank account's entries come from the statement (a
     matched fee, "not a fee", an outgoing line as a suggestion to type). A bank account's opening balance stays in Postavke kluba.
   - **A storno is dated today** (Zagreb), also for an entry of a closed month; a fee payment's entry is storno'd only by undoing the
     payment (Izvadci i uplate).
   - **A month cannot be closed while an outgoing bank line is untyped**; cash below zero, a missing statement or a deposit without its
     bank line only warn.
   - **Not built**: transfers between two bank accounts, a credit refund, reopening a month, a cash box per section.
3. **By hand**: nothing to register or buy. **On a server** (dev, prod; not now): run `ver16_to_ver17.sql`, then
   `saveProceduresInDB.sh`, then `ver16_to_ver17.sql` AGAIN (the second run fills the entries of what was recorded before). When the
   pilot club starts: the treasurer enters the cash box's opening balance and day (Računi, zaključavanje i izvoz) and each bank account's in
   Postavke kluba.

## 25. The books (task 23): try it, ask the accountant, decide, and what you do by hand

**Try it** (`PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --srv -- <cmd>`, or start them yourself). The local database got the new
procs (`saveProceduresInDB.sh`) and the demo's books data (`mysql/defaultData/demoBooks.sql`) on 13.11.2026 -- **no DB version change**:
- Console as `blagajnik@naterenu.test` (or the president) → **Blagajna → Knjige**: 2026; "Nacrt"; the checks (for the demo: the electricity
  bill without a type); knjiga blagajne (38 rows, 250,00 carried in, two pages) and knjiga primitaka i izdataka (cash and bank, four
  pages with the recapitulation by type) as **PDF** and **Excel**. Look at page 2's "Donos" against page 1's "Prijenos", the storno pair
  (golmanske rukavice) and the deposit of 12.11. (in the cash book, not in the receipts book).
- Postavke kluba → the tax profile → **dvojno knjigovodstvo**: Knjige then says why and offers the entries' export. Set it back.
- Console as `admin@naterenu.test` → **Sustav → "Knjige: potvrda knjigovođe"**: the two books, their columns and version. "Knjigovođa je
  potvrdio stupce" asks your password and takes "NACRT" off that book for every club; "Vrati na nacrt" puts it back. **Leave both as
  "nacrt" until the accountant has answered.**
- The demo's uplatnica numbers are not in date order in the books (task 22's entries were typed first, task 23's dated earlier): that is
  question 4 for the accountant.

1. **Send `docs/ACCOUNTANT-questions.md` to the accountant** (the pilot club's, or one for non-profits; PLAN §10 step 4), with the demo's
   two books as PDF and Excel. It holds task 22's open questions too (types, cash documents, storno, transfers, closing, export) and
   question 15 of the plan (članarina or service). **When the answer comes**, the change is small: the columns and header of each book are
   one file (`api/src/modules/core/books/definitions/knjigaBlagajne.ts`, `knjigaPrimitakaIzdataka.ts`; raise `version` there), the types
   one seed file (`api/mysql/defaultData/treasuryTypes.sql`); then record the confirmation in Sustav. Ask a task for it, or do it yourself.
2. **What the books are now, and what is my guess** (Pravilnik o neprofitnom računovodstvu i računskom planu, NN 1/15 … 134/22, čl. 54 --
   read in the official text on 13.11.2026; `docs/RESEARCH.md` §4.2 only said "minimum columns, not a form"):
   - **Knjiga blagajne** (čl. 54 st. 1: redni broj, datum, broj i oznaka isprave, opis, iznos): Rbr. · Datum · Isprava (U-/I-) · Opis
     poslovne promjene · Vrsta · Uplata · Isplata · Saldo. **My guess**: the law's single amount split into in and out, plus the running
     balance (the task asks it) and the type (ours).
   - **Knjiga primitaka i izdataka** (čl. 54 st. 2: redni broj, datum / razdoblje, broj i naziv isprave, opis, iznos primitka, iznos
     izdatka): Rbr. · Datum · Isprava (naziv i broj) · Opis poslovne promjene · Vrsta primitka / izdatka · Plaćanje (gotovina / banka) ·
     Primitak · Izdatak, then višak / manjak primitaka (čl. 57) and a recapitulation by type. **My guess**: the type and cash / bank are
     ours (the task's "by type"; the law's "gotovinskim i negotovinskim"); a classic form might want a column per type instead (question 8).
   - **Header of both** (čl. 54 st. 6): naziv, adresa, OIB, RNO broj, šifra djelatnosti, the period (+ the cash box's opening). **Which
     activity code** (NKD 93.12 or the RNO's) is question 2; the demo says 93.12.
3. **Decide** (my defaults; say if you want them otherwise):
   - A book's period is **within one calendar year**; the row numbers are the year's book's.
   - **An outgoing bank line not yet typed IS in the receipts book** (the money left), marked "bez vrste"; the checks list it.
   - **The checks never block** printing (the task says so); a month not closed is only listed.
   - **Confirming is global**: one switch per book for every club (the columns are the same for all), not per club.
   - The books are Uprava, for the treasurer and the president (as Blagajna). Not in the phone app (the console only).
   - **Not built**: the year lock with an electronically signed PDF, the invoice books, the list of long-term assets, G-PR-IZ-NPF
     (PLAN §4.14: Phase 2).
4. **By hand**: nothing to register or buy. **On a server** (dev, prod; not now): only `saveProceduresInDB.sh` (no transform).

## 26. Polls and the register of decisions (task 24): try it, decide, ask the lawyer, and what you do by hand

**Try it** (`PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The local database got DB
version 18 (`api/mysql/transform/ver17_to_ver18.sql`), the procs and the demo's data (`mysql/defaultData/demoGlas.sql`) on 13.11.2026:
- Console as `tajnik@naterenu.test` → **Ankete i odluke**: the closed poll "Koji dan … za godišnju skupštinu?" with its results and who chose
  what (Ema and Filip's mother is ONE answer), the president's anonymous poll (counts, no names), the U11 coach's open one; **Nova anketa** (the
  count under the audience says how many ACCOUNTS: a parent of two is one; pratnja is left out). **Knjiga odluka**: 1–4/2026, 2/2026 marked
  "zamijenjena odlukom 4/2026"; open one, "Ispravite" makes a new decision; PDF and Excel. An edit does not exist anywhere (the API answers 117979).
- App as `mama.horvat@naterenu.test` → **Početna**: the president's open poll (she has not answered); **Poruke › Ankete** → answer once (a second
  try is refused); **☰ › Odluke kluba**: the published decisions (not 1/2026, the board's), 2/2026 with the link to 4/2026.
- Every poll screen, alert and result says **"Anketa: savjetodavno, nije odluka kluba"**.

1. **Decide** (my defaults, taken from PLAN §4.15 and question 27; say if you want them otherwise):
   - **The register's year is the year of the decision's day** (the session), not of the day it was entered: a December decision entered in
     January is still N/<December's year>. The task's example "1/2027" is the same rule a year on (today, the first is 1/2026).
   - **An answer is final** in every poll (no change, no withdrawal) -- the same for named and anonymous polls, so the two behave alike.
   - **The asker is not asked** (as an announcement's author); the asker, the president and the secretary see the counts all along; the
     people asked see counts only (never names), after answering or after closing as the poll says.
   - **Anonymous = not even who answered is shown** (with the counts it would tell who chose what in a small group); a named poll shows its
     asker who chose what (names only).
   - **No e-mail for a poll**: the in-app alert and the push (by the person's switch for that club's announcements). A parent who uses only
     the web app sees it on Početna and in Poruke. Say if polls should be mailed like announcements.
   - **Who reads the register**: the board (president, treasurer, secretary) every decision; coaches, members with their own account and
     members' parents (full guardians, not pratnja) the ones published to all members; only the president and the secretary enter. The
     treasurer may export the register (board).
   - **A scan may be added after the decision is entered** (the minutes are signed later), never removed. A decision may be dated up to 30
     years back (entering an old register).
2. **Ask the lawyer** (with PLAN §9 question 27): (a) is a register kept this way -- numbered per year, never edited, corrections as new
   decisions, the signed minutes as a scan -- an acceptable "knjiga odluka" for a udruga; (b) may decisions be shown to members' parents
   (they act for minor members) and to coaches who are not members; (c) the poll's wording "Anketa: savjetodavno, nije odluka kluba" -- and,
   for Phase 3, the statute clause that would make a vote in the app binding (PLAN §10 step 3(i)).
3. **By hand**: nothing to register or buy. **On a server** (dev, prod; not now): `bash bin/importInDBFromFile.sh -f
   mysql/transform/ver17_to_ver18.sql`, then `bash bin/saveProceduresInDB.sh` (one run is enough: the transform needs no new proc).

## 27. Home, the child's page, Danas, Pregled and the obligations list (task 25): try it, decide, ask the lawyer / accountant, and what you do by hand

**Try it** (`PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --app --srv -- <cmd>`, or start them yourself). The local database got DB
version 19 (`api/mysql/transform/ver18_to_ver19.sql`), the procs and the demo's data (`mysql/defaultData/demoHome.sql`) on 13.11.2026:
- App as `mama.horvat@naterenu.test` → **Početna**: Luka's trainings with "Dolazim / Ne dolazim", the open fee, "Liječnička svjedodžba: istječe
  za … dana" (her own entry, "unio roditelj"), an open poll; pick Luka → **Stranica djeteta**. As `baka.horvat@naterenu.test`: the trainings only.
- App as `predsjednik@naterenu.test` in "Klub" mode → **Danas** (the board's cards) → **☰ › Obveze** (every kind, the criminal-record checks too).
- Console as `tajnik@naterenu.test` → **Pregled**, **Uprava › Obveze** (no criminal-record line; one members'-data line dismissed with a note);
  as `blagajnik@naterenu.test` → **Obveze** in the menu (the money's kinds).

1. **Decide** (my defaults, from PLAN §4.16 and RESEARCH §4.1, §4.2, §4.6; say if you want them otherwise):
   - **Who sees which kind** (the codebook `api/mysql/tables/309_ObligationKinds.sql`, one column): the president every kind; the secretary the
     certificates, the coach register, licences, members' data, the volunteers, the assembly, both registers, the AED; the treasurer the
     statement, the annual report, the RNO, the AED. **Criminal-record lines (missing checks, the steps after a conviction) the PRESIDENT ONLY**,
     also when the club lets the secretary see the checks themselves (the task says so; a list of who has no check is the president's).
   - **Medical obligations only for members who train** (an open stay in a current group): a board member or a supporting member owes no
     certificate. The medical LIST (task 20) still shows every current member.
   - **Lead days**: the annual report and the volunteers' report are raised 120 days before their day, the AED duty 540 days before; a yearly
     duty that fell due before the club joined the platform is not raised. **The register duties count from the day the change was made in
     the app**, not from the assembly's decision (the law counts from the decision: the board marks a line done or dismissed when it differs).
   - **Nothing is sent**: the list is shown in Obveze, Danas and Pregled; the medical and background reminders already go to the people.
   - **A decision**: done, or dismissed with a reason (on paper / left the club / not the club's / other) or a note; a medical or criminal-record
     line takes a reason and no note. A line the data no longer shows closes by itself ("riješeno u podacima").
2. **Ask** (a lawyer or the accountant; the dates are in the codebook with their source, the uncertain one marked "Confirmed 0"):
   (a) **the AED and first-aid duty**: the date "about 26.3.2028" is an estimate from Pravilnik NN 27/2026's two-year transition -- the exact
   day and which clubs / facilities it binds; (b) **the regular assembly's minutes**: the Zakon o udrugama sets no deadline for sending them
   (čl. 19 st. 1) -- is there a practice the app should remind of (e.g. 60 days); (c) **the registers' 60 days / 7 working days** counted from
   the decision vs. from the day the change is typed in the app; (d) **the volunteers' report** applies to every organiser of volunteering --
   should the app raise it only when the club says it has volunteers.
3. **By hand**: nothing to register or buy. **On a server** (dev, prod; not now): `bash bin/importInDBFromFile.sh -f
   mysql/transform/ver18_to_ver19.sql`, then `bash bin/saveProceduresInDB.sh`; the daily step `obligations` runs at 06:00 by itself (or `POST
   /admin/jobs/run { Step: 'obligations' }` once after the deploy).
4. **Placeholders that remain** (none is a Phase 1 feature): the site's brand name, contact e-mail, store links and the landing's screenshot
   (`app/src/naTerenuWeb/src/site.ts`, §1 and §6 above: the domain, the stores and the real mark are yours); the app icon's "NT" mark; the legal texts'
   "Nacrt" (the lawyer's). The placeholder machinery (`SoonScreen`, the console's `PlaceholderScreen`) stays for the later phases with no entry.

## 28. Data rights and the club's exit (task 26): try it, decide, ask the lawyer, and what you do by hand

**Try it** (`PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --srv -- <cmd>`, or start them yourself; with `JOBS=0` the export is still
built: asking for one starts the worker at once). The local database got DB version 20 (`api/mysql/transform/ver19_to_ver20.sql`), the procs
and the demo's data (`mysql/defaultData/demoDataRights.sql`) on 13.11.2026:
- Console as `predsjednik@naterenu.test` → **Postavke kluba › Izvoz i zatvaranje** → "Izvezite podatke kluba" → "Preuzmite": one ZIP
  (`PROCITAJ-ME.txt` says what is in it and what is not). Tick "S liječničkim svjedodžbama i podacima iz kaznene evidencije" for those parts
  (then **Uprava › Evidencija uvida** shows the 'export' look). The app shows the alert "Izvoz kluba je spreman".
- Console as `admin@naterenu.test` → **Klubovi › KK Primjer**: the panel "Zatvaranje i izvozi kluba" (its president asked to close it: the demo)
  → "Potvrdite zatvaranje" once the closing export is ready (the password). **Don't confirm on the demo unless you want KK Primjer closed: it
  is final.** "Pregled za podršku" on any club's page: the read-only support view (every opening is in **Revizijski zapisnik**).
- A person's own export: the app's ☰ › Postavke › "Pošalji mi moje podatke" (a JSON file by mail; locally the mail is only logged) or `GET
  /user/export/me`: as `mama.horvat@` it carries Luka's
  record, the consents she signed, his charges and payments, her RSVPs, messages, announcements, polls and "who looked at" their health data.
- The erase cases are run without touching the demo: `npx jest dataRights.db` (in `api/`; since task 33 on a throwaway MySQL with the demo, in
  every `pnpm test`; one rolled-back transaction).

1. **Decide** (my defaults; say if you want them otherwise):
   - **"Bivši korisnik"** replaces an erased person's name on what they entered as a club's staff (who typed, decided, imported, wrote an
     announcement or a poll, entered a decision) -- stored in Croatian, so the English screens show it in Croatian too (the club's records
     are Croatian, like the books). **Names that are the club's record stay**: the cashier on a numbered uplatnica / isplatnica, who received
     cash on a confirmation, the payer the bank names, the coach ticked present, the person a coach profile / check / ban is about.
   - **An erased person's messages**: the text goes, the line stays "Poruka je obrisana"; in a chat with minors a 90-day copy is kept for the
     safeguarding contact -- for EVERY such message, also older than the 24 hours in which a person may delete one themself (an erase must
     not be a way around rule 8).
   - **A closed club**: its board keeps reading it and exporting it; parents and members lose it in the app (Moji članovi, Poruke,
     Obavijesti, Ankete, Raspored); their own export still carries their records of it. Our admin's old status switch to "closed" still
     works for a club that never asks -- it queues the club's export for its president too.
   - **The club's export** is the president's only, kept 7 days, then the ZIP copy is deleted (the data stays); one with health and
     criminal-record data downloads only for the president who asked.
2. **Ask the lawyer** -- PLAN §9 question 19 and §10 step 3(g) (**nothing is deleted automatically until they answer**); the full list of the
   tables whose rule is my guess is the end of `api/docs/DATA-rights.md` (25 rows marked L):
   (a) **How long a member's record stays after the member leaves** (the members list keeps the end date: the record, its groups, the log of
   its statutory fields, its consents, its attendance) -- the cash book's 7 years and the grant rules' 7 years are the floor I assumed for
   finance and attendance;
   (b) **How long we keep a CLOSED club's data** (it got its export at closing; today nothing is deleted);
   (c) **How long the sensitive-data log is kept** (who looked at health and criminal-record data; it survives an erase anonymised).
   And: (d) is a consent row with the signer anonymised ("Bivši korisnik") still proof enough under GDPR čl. 7(1)? (e) is "the club's legal
   duty" the right basis for keeping the names listed in 1. above after an erase? (f) the term of a chat report / concern kept with the names.
3. **By hand**: nothing to register or buy. **On a server** (dev, prod; not now): `bash bin/importInDBFromFile.sh -f
   mysql/transform/ver19_to_ver20.sql`, then `bash bin/saveProceduresInDB.sh`; the S3 bucket needs no change (the ZIPs go under
   `club-exports/<ClubID>/`, swept by the orphan sweep like the other prefixes).

## 29. Pilot readiness (task 27): the rehearsal, the runbook, the legal drafts — what you do

Nothing was deployed, sent or registered. The local database got one new procedure (`JobRunsHealthGet`, loaded with
`bin/saveProceduresInDB.sh`); no DB version change, nothing else in it was touched (the rehearsal runs on its own
throwaway MySQL).

1. **Read `docs/GO-LIVE.md`** — the order of everything left: the outside steps (A), the server (B), the questions (C),
   what is still a sample or a draft (D), what to try by hand (F; first of all **scan a slip with real banking apps**),
   and the pilot going active (G).
2. **Run the rehearsal yourself once** (~4 minutes; port 5190 free, i.e. no `npm run start:dev`):
   `cd ~/_mycode/naTerenu/api && RECORD=1 bash bin/rehearsal.sh` — it prints each step and writes the results into
   `docs/REHEARSAL.md`. Your local `naTerenu_code` and `api/uploads/` are not touched.
3. **The lawyer gets four things together** (PLAN §10 step 3): `docs/legal/DPA-nacrt.md` (the club's DPA, Croatian, 45
   places `[…]` to fill, 8 of them marked for the lawyer), the site's terms / privacy / cookies / DPA summary (`naterenu.app/terms`
   … or `app/src/naTerenuWeb/src/locales/hr.json` `web.*`), the consent texts (`api/src/common/legal/consentTexts.ts`)
   and the open questions of sections 10–28. Our name and OIB in all of them wait for the company form (PLAN §9 question 24).
4. **The board's script**: `docs/REHEARSAL.md` "Proba s upravom kluba" is in Croatian for the pilot club's board; read it
   once and say if a step names a screen differently from how you would explain it.
5. **On the server, later** (RUNBOOK): each home's `.env` now also takes `UPTIME_MAIL_TO` (your address: who
   `bin/uptimeCheck.sh` mails), and §7 adds its cron lines next to Route 53's check; §6 has "Restoring one", to do once.
6. **Decide** (my defaults; say if you want them otherwise):
   - the health check calls the daily steps **late after 26 hours** without a finished step (a fresh process gets 26 hours
     first), and **failing** when a step's latest run of today / yesterday failed and no later day is done;
   - `GET /api/v1/check` is public and names the last daily step and when (no counts, no club, no person);
   - the uptime script **mails after 2 failed checks in a row** (5-minute cron: an outage of 5–10 minutes; a pm2 restart
     does not mail), **once per outage, and once when it is back**; it runs on the box **beside** Route 53's check (which
     sees the box from outside), mailing through SES with the home's own SMTP credentials;
   - the cookie notice now lists every key the app, its web build and the console keep, and the DPA summary says what the
     export, the closing and the backups do: both are notices (never accepted), so their dates moved to 2026-11-13 and
     nobody is asked again; privacy and terms are unchanged (bumping them would ask every account again).

## 30. EAS Update, ready for JS fixes without a store build (task 28): what you do

`expo-updates` is in the app before its first store build, so every store build can later get JS, translation and
image fixes over the air in minutes (busLine's and weAndMe's way). **The dev project exists since 2026-12-11** (item 1
done: `@staronauts-team/naterenu-app-dev`, its id in `app.config.js`), so the `development` variant has updates ON; the
prod id is still empty, so `production` has them OFF. Filling in a project's id is what turns them on. Nothing was created on expo.dev, built, uploaded or
published; the version is still 0.0.1. The runbook is **`PUBLISHNEWdev.md`** B and C (task 29 moved it there from the
root runbook task 28 wrote), with the reasons in this file's *A fix over the air*.

1. **Create the dev EAS project** when you want TestFlight / internal testing: `PUBLISHNEWdev.md` C, "When the dev /
   prod EAS project is created", steps 1–5. Note: on 2026-11-13 this Mac's eas-cli was signed in to the **CWS work
   account** (`eas whoami`): sign in first with an account that is a member of `staronauts-team` (task 34). Then the id goes into `app.config.js`
   `EAS_PROJECTS.dev.projectId` -- the one line; `app.json` must stay unchanged.
2. **The first store build with `expo-updates`**: `npm run build:dev:ios` / `build:dev:android` from a clean
   `pnpm install --frozen-lockfile` (with §7's credentials and app records). Before the first update, check
   `EXPO_PUBLIC_APP_ENV=development npx expo-updates runtimeversion:resolve --platform ios` (and `android`) against the
   build's *Runtime version* on expo.dev.
3. **The first update on a phone**: `npm run update:dev -- "…"` (the message without `-m` since task 34). On the phone: close the app, open it with the
   network on, wait a few seconds, close and open it again: **Postavke › O aplikaciji › Verzija** shows `0.0.x · <8 characters>`, the
   update's ID on expo.dev › Updates. Just `0.0.x` = still the build's own bundle.
4. **Later, the prod project** (when development is finished): the same steps with `production`; `update:prod` and
   `submit:prod:*` then work as written. A prod build never takes the dev project's id or update URL.
5. **The store privacy forms**: App Store Connect *App Privacy* and Play Console *Data safety* (dev app first, the prod
   app when it exists) get EAS Update's data: the IP address, a random installation id, the app's version details and
   the error message when an update fails to start.
6. **Decide** (my defaults; say if you want them otherwise):
   - **the privacy policy's date stays 2026-11-11**: its Expo entry now says Expo also delivers the app's updates and
     what it receives (busLine's wording), but the policy is a DRAFT -- the project's rule is that the drafts keep their
     date until the lawyer's text, and a bump would ask every account (the demo seed's too) to accept a draft again.
     If you want the bump anyway: both `legalVersions.ts` to the day, `api/mysql/defaultData/demoData.sql` too;
   - the cookie notice (already dated 2026-11-13) got a line for the phone's update files and the EAS installation id
     (`expo.eas-client-id`), and its "a sign-out clears everything except …" names them;
   - the DPA template and the `/dpa` summary still name Expo for push only: update checks carry no club data. **For the
     lawyer** (with §29 item 3): should Expo's update delivery be in the DPA's sub-processors (Prilog 3) too?
   - the project slugs are `naterenu-app-dev` (dev) and `naterenu-app` (prod), set before `eas init` creates them;
   - eight Expo packages went up one patch (`npx expo install --fix`) so that `expo-doctor` passes; they go out with the
     first store build anyway.

## 31. The API's platform files from weAndMe (task 30): what you do

API only: the app, the console and the site are unchanged, so no app update. Nothing was deployed, and
`naTerenu_code` was not touched (the work ran on the rehearsal's throwaway MySQL).

1. **Load the new procedure into `naTerenu_code`** the next time you run the local API: `VersionDBGet` (the
   public `GET /health` calls it). Until then `http://localhost:5190/api/v1/health` answers `"db":false`; nothing
   else changes. It is agenda step 5's "always" line (no transform: still DB version 20):

   ```
   cd ~/_mycode/naTerenu/api
   bash bin/saveProceduresInDB.sh                      # re-imports every procedure; tables and data stay as they are
   curl -s http://localhost:5190/api/v1/health; echo   # with the API running: "db":true,"schema":20
   ```
2. **A second local API**, when a test wants one beside `npm run start:dev`: `API_PORT=5199` on the command (the
   code profile only; dev 5191 and prod 5192 are fixed). `bin/rehearsal.sh` and `bin/withLocalServers.sh` take it
   too. 5199 is only my example: it is not reserved in `~/_mycode/_docs/PORTS.txt`, so pick any free port.
3. **On the server** (with the first deploy): `curl -s http://127.0.0.1:5191/api/v1/health` after
   `runWorkingToRunning.sh` names the version just shipped and the schema (`api/ORDERTODO.md`, RUNBOOK §5's table).

## 32. The API's scripts and the first deploy's prep (task 31): what you do

Scripts, the VersionDB seed and docs only: no app, console or site update, and nothing to load into `naTerenu_code`. It
already holds VersionDB 1–20, the rows a fresh database now gets too. That was read once; nothing was changed.

1. **The database scripts now stop on an error.** The next `bash bin/saveProceduresInDB.sh` (item 31, step 1) ends with
   `ERROR: N procedure file(s) failed` and exit 1 if a procedure does not load; before, it ended 0. `createTablesInDB.sh`
   (never on `naTerenu_code`) and `importInDBFromFile.sh` (a transform) stop the same way. On the server, read an exit 1 as
   "stop the deploy here".
2. **On the server** (with the first deploy) the dev process is **`naTerenuApiDev`** and prod's is `naTerenuApiProd`
   (`runWorkingToRunning.sh` starts them under those names). Nothing needs renaming: nothing was ever deployed.
3. **A new transform adds its number to the VersionDB seed** (`VALUES (1), …, (N)` in
   `api/mysql/defaultData/exportDefaultData.sql`). After `git init`, `bin/tagVersion.sh --check` refuses any other form.

## 33. API security as weAndMe's (task 32): what you do

The API and the console go together (deploy the API first); no procedure, table or transform, nothing to load into
`naTerenu_code`. The phone app's code did not change (its `HR.json` has six corrected texts for the next build).

1. **The console asks for your password more often**, five minutes at a time: our admin when a club is created, a
   request approved, a status or a plan switched; a president when a treasurer, a secretary or the safeguarding contact
   is named. `UPUTE.md` §6 "Zadatak 32" has the clicks. Say if a prompt is in the wrong place, or missing.
2. **When the server's vhosts are made** (`api/docs/RUNBOOK-environments.md` §4): the vhost template now logs `%U`
   (no query string), no Referer, and not the secret links' paths at all. Its round-4 check opens a made-up slip link once
   and greps the access log: `0` expected.
3. **The UI e2e scripts were not run** (they need the builds and the local database): `e2eTask07ui.sh` now types the
   password at the approval and at the safeguarding contact. Run it when you next run the UI suites.

## 34. API tests as weAndMe's (task 33): what you do

`pnpm test` now runs the real procedures every time, `npm run test:platform` is new, and two platform procedures roll back
when they refuse. No route, table or transform (still DB version 20); nothing for the app, the console or the site. Nothing
was loaded into `naTerenu_code`: every run of the task used a throwaway MySQL.

1. **Load the two fixed procedures into `naTerenu_code`** (the local API stopped): `cd ~/_mycode/naTerenu/api && bash
   bin/saveProceduresInDB.sh`. `UserSendVerification` and `UserVerifyEmailToken` (sending the verification mail again,
   confirming an address) used to refuse with their transaction still open; now they roll back. A server gets them with its
   first deploy.
2. **`pnpm test` takes about a minute and a half and needs the MySQL binaries** (`/usr/local/mysql/bin`): the 16 DB specs
   each start a MySQL of their own in `/tmp` (a socket only, no port), cloned from one built per run, and delete it.
   `DB_TESTS=0 pnpm test` is the quick unit run (~40 s). They no longer read `naTerenu_code` or need a flag.
3. **Before a deploy** (`api/ORDERTODO.md`, the checks): `npm run build && npm run test:platform`, "135 passed, 0 failed"
   (133 until task 38).
   It needs port 5190 free (or `API_PORT=5198`).
4. **Found in weAndMe, not changed there** (it is read only here): its `UserSendVerification` and `UserVerifyEmailToken` still
   leave the transaction open on a refusal, as Na Terenu's did. Say if a weAndMe task should take the same fix.

## 35. App config and the bundle id before the first store build (task 34): what you do

The app's identity and its EAS plumbing, set while no EAS project, store build or Apple / Google record exists (owner,
2026-11-19, `~/_mycode/_docs/BUILD-SCHEMA.md` §4 and §6; `docs/PLAN.md` §8 decision 13). The bundle id is now
**`com.staronaut.naterenu`** (`.dev`, `.code`; the same Android package), the EAS projects' owner the Expo team
**`staronauts-team`**, the entry point `index.ts`, every `eas.json` profile names its EAS environment, and the update guard
is `scripts/require-eas-update.js` (`npm run update:dev -- "text"`). The domains, the URL scheme `naterenu` and the EAS slugs
did not change. Nothing was created on expo.dev, built, submitted or published, and `naTerenu_code` was not touched. **The
fingerprint changed** for every variant (dev iOS `f41f9d63…` → `8df08e15…`: `eas.json`, the app config, the `package.json`
scripts); no store build exists, so no phone loses an update.

1. **A Na Terenu Code already on your phone** (the cable dev client, `hr.naterenu.app.code`): the new id makes the next
   cable build a SEPARATE app beside it. Delete the old one first (iPhone: hold the icon → Remove App; Android:
   `adb uninstall hr.naterenu.app.code`), then `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run ios:device` (or
   `android:device`) and sign in again: the session and the device's settings stayed with the old app. Xcode makes a new
   provisioning profile for the new id by itself (a free Personal Team may register 10 app ids a week). `UPUTE.md` §6
   "Zadatak 34" has the checks.
2. **Before `eas init`**: your Expo login must be a member of the team `staronauts-team` (`eas whoami`), because both
   projects are created there (`PUBLISHNEWdev.md` C step 1).
3. **Before the first store build**: `eas.json` › `submit.<profile>.ios` was `{}` on purpose (since 2026-12-09 it holds `appleTeamId` NXRVYNS26A). Its three empty strings made
   eas-cli refuse the whole file ("is not allowed to be empty"), so `eas build` would have stopped at once. Put in `ascAppId`
   (the App Store Connect record of `com.staronaut.naterenu.dev`) and `appleTeamId` (NXRVYNS26A) **before** the first store
   build: the fingerprint hashes `eas.json`, so a later edit cuts that build off from every update. Never an empty string.
   **Dev's DONE 2026-12-17**: `ascAppId` 6848823202 (and `iosAppId` in `app.config.js`); prod's comes with its record.
4. **Nothing to deploy for it today**: the API's `APP_IDS` (`api/src/configs/hosts.ts`) is a constant no route reads yet, and
   the site's and the web app's `.well-known` files carry the new ids since the first deploy (dev, 2026-12-18). The
   placeholders in `app/src/naTerenuWeb/appLinks.json` (Team ID, SHA-256) are unchanged: item 8's item 1.
5. **Outside this folder, not changed** (the tasks write only in `naTerenu/`): `~/_mycode/_docs/BUILD-SCHEMA.md` §5 and §6 still
   say "`hr.naterenu.app` → `com.staronaut.naterenu` (task 34)" and "guard's name + `environment`: task 34": mark them done.

## 36. The app's `npm test` and `webShot.mjs` (task 35): what you do

The phone app has one `npm test` now, as weAndMe's (task 26) and myMails': `node --import tsx --test` over the typechecked
`__tests__/*.test.ts` of the app AND of `../library` (149 tests, ~5 s), in the checks of `ORDERTODO.md` §3,
`PUBLISHNEWcode.md` 4 and `PUBLISHNEWdev.md` B 3. The plumbing it holds was moved out of hooks and screens into small pure
modules first, behaviour unchanged (`app/CLAUDE.md` › "Tests"). `app/bin/webShot.mjs` takes a picture of a screen of the
app's web build; `api/bin/withScratchDb.sh` runs it (or anything) against a throwaway `naTerenu_code`. Nothing for the API's
routes or the database (still DB version 20); `naTerenu_code` was not touched.

1. **Nothing to do on the phone.** No screen changed; `UPUTE.md` §6 "Zadatak 35" lists a short look that the moved code
   still behaves (a wrong password, offline attendance), if you want one.
2. **The fingerprint changed** for every variant (dev iOS `a8bf0ae6…` → `3986b152…`), and only because `package.json` got
   the `test` script: the fingerprint hashes every script (`packageJson:scripts`), and without that line the hash is the old
   one again. `tsx` and `@types/node` are dev dependencies with nothing native. No store build exists, so no phone loses an
   update. From the first store build on, **any `package.json` script edit cuts that build off from later updates**; weAndMe
   noted the same and left the choice open: `SourceSkips.PackageJsonScriptsAll` in `fingerprint.config.js` would stop
   that, before the first store build only, and would differ from busLine's and weAndMe's setup. Say if you want it.
3. **To look at a screen without a Simulator**: `app/CLAUDE.md` › "Looking at a screen: bin/webShot.mjs" (the one command, on
   a throwaway MySQL with the demo seed; port 5190 free).
4. **Outside this folder, not changed**: `~/_mycode/_docs/SYNC-PLAN.md` §16 / `BUILD-SCHEMA.md` rows for naTerenu's task 35
   (one `npm test`, the plumbing tests, `webShot`): mark them done.

## 37. The login in the keychain, the phone's language, Metro's cache (task 36): what you do

The login on a phone now lives in the keychain (`expo-secure-store`), not in AsyncStorage as plain text; `react-native-keychain`
is gone; the phone's language comes through `expo-localization` with Na Terenu's rule unchanged (hr / en, the browser's list on
the web, the account's language after sign-in); Metro's cache key holds the `EXPO_PUBLIC_*` values. Nothing for the API, the
database (still version 20), the console or the site; `naTerenu_code` was not touched. What changed and why: `CHANGELOG.md`
› "Task 36"; the code: `app/CLAUDE.md` › "The login on the phone (task 36)".

1. **A new dev client by cable** before a phone runs this code: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run
   ios:device` (Android: `npm run android:device`), installed OVER the Na Terenu Code you have (do not delete it first:
   the old login is in its AsyncStorage, and the first start moves it into the keychain). `UPUTE.md` §6 "Zadatak 36" has
   the checks: still signed in after the update, a phone in English starts in English.
2. **The fingerprint changed** (dev iOS `3986b152…` → `44db58d1…`, Android `99ba546e…` → `bedb5637…`) because of the two
   native modules only: `react-native-keychain` out, `expo-localization` in (its native folder, its plugin and the plugin's
   line in `app.json`). No store build exists, so no phone loses an update.
3. **`npm run build:web` stops in `scripts/postWebExport.js`** ("the coding bundle talks to the development API"); so do
   `build:dev:web` and `build:prod:web`. Found here, not caused here: since task 35 `environment/configEnv.ts` asks
   `profileOf(appEnv)` (`environment/localApi.ts`) for the profile, a function call Metro's constant folding cannot remove,
   so all three `configEnv.*.ts` and their hosts are in every bundle (the iOS one too); before, the inlined
   `EXPO_PUBLIC_APP_ENV` compared to a literal let Metro drop the other two (weAndMe's `configEnv.ts` still does; tried in
   task 36 on the side, then put back byte for byte: with the literal comparisons the coding web export passes
   `postWebExport.js` and holds no dev host). The app still picks the right API at run time
   and the export itself completes; only the check refuses it, so no web build can be released until it is decided. Two
   ways, your choice: (a) `configEnv.ts` compares `process.env.EXPO_PUBLIC_APP_ENV` to the literals again (the rule then
   lives twice, and task 35's `configEnv.test.ts` line "configEnv.ts asks profileOf and nothing else" changes with it), or
   (b) `postWebExport.js` checks the bundle's inlined `EXPO_PUBLIC_APP_ENV` instead of the absence of the other hosts (the
   hosts are public names; every bundle then carries all three). Not changed in task 36, which does not own either file.
   **DECIDED AND DONE 2026-12-18: (a)** (the owner, in an interactive session; `CHANGELOG.md` › "2026-12-18"). `configEnv.ts`
   compares to the literals again, and `configEnv.test.ts` holds its two name lists to `profileOf`'s word for word (it fails
   on a dropped name and on a `profileOf` call: both tried). The three web builds pass `postWebExport.js`, each bundle with
   its own hosts only (the iOS dev export too: `api.dev` and no prod host), and `DRY_RUN=1 bash
   bin/exportVersionToAWSgen.sh` packs all four archives, so **the first dev deploy needs no `SKIP_APPWEB=1`**. (weAndMe's
   `configEnv.ts` calls `profileOf` since its task 49 too, but weAndMe has no `postWebExport.js`: its bundles carry all three.)
4. **On an iPhone the old copy** `react-native-keychain` wrote (service `auth_tokens`) stays in the keychain, unread: an
   expired dev-build token. Deleting the app does not remove it (the iOS keychain outlives an app); nothing reads it.
5. **A sign-out logs three `HTTP 401`s** in the browser's console (the app's requests that reach the server after the
   session's revoke: Settings mounting again when the question closes, and the polling). Older than task 36 and harmless;
   say if a sign-out should hold the app's other requests while it runs.
6. **Outside this folder, not changed**: `~/_mycode/_docs/SYNC-PLAN.md` §16 / `BUILD-SCHEMA.md` rows for naTerenu's task 36
   (token store, `expo-localization`, Metro's cache key): mark them done.

## 38. The updates block, the ready bar and What's new with "update N" (task 37): what you do

Postavke › Verzija (Postavke › O aplikaciji Na Terenu › Verzija since task 39) now says which code runs (built-in, the
emergency fallback, or the update with its id and date, and the channel), with **Provjeri ažuriranja** → **Ponovno pokreni za ažuriranje** under it; the tab screens show **Ispravak je
spreman · Ponovno pokreni · Kasnije** above the tab bar when a fix is downloaded; the app never restarts on its own, and
Restart waits for the attendance queue, a write in flight, an open attendance sheet or a message being typed. NOVOSTI reads
through `library/utils/changelogView.ts` (weAndMe's). Nothing for the API, the database (still version 20), the console or
the site; `naTerenu_code` was not touched. What changed and why: `CHANGELOG.md` › "Task 37"; the code: `app/CLAUDE.md` ›
"Over-the-air updates in the app (task 37)".

1. **Nothing native, no new build**: the fingerprint is the same before and after (dev iOS `44db58d1…`, Android
   `bedb5637…`). On today's Na Terenu Code (Metro) Verzija says "Ažuriranja preko zraka isključena su u ovom izdanju" and
   has no button, and the bar never shows: `UPUTE.md` §6 "Zadatak 37" points 1–5. Points 6–10 (a real check, the bar, a
   restart, the attendance queue holding it) wait for the dev EAS project (`PUBLISHNEWdev.md` C), a dev store build (A)
   and a published fix (B).
2. **The Croatian title of an update stays "v0.0.1, ažuriranje 2"** (with the comma: weAndMe's, and `HRCHANGES.md`'s
   `Verzija V, ažuriranje N`), not the task's "v0.1.0 ažuriranje 2". One key, `settings.changelogUpdate` in
   `app/src/assets/i18n/app/HR.json`, if you want it without the comma.
3. **The console has no What's new screen**, so nothing was added there (its `assets/changelog.json` is only tested).
   weAndMe's `whileSaving` (a job of several requests the restart waits for) was left out: the app has no such job; every
   save is one request and is counted.
4. **Outside this folder, not changed**: `~/_mycode/_docs/SYNC-PLAN.md` §16 / `BUILD-SCHEMA.md` rows for naTerenu's task 37
   (the updates block, the ready bar, changelogView): mark them done.

## 39. The app stays signed in while it is opened once in 30 days (task 38): what you do

The app (parents, players, coaches and the board, on a phone AND in a browser: `AppName` `naterenu`) now gets a 30-day sign-in
and renews it at every open; the console keeps its 8 hours (4 on this Mac) and its 30 minutes idle; the site has no sign-in.
Sign-out, "Odjavi sve ostale uređaje", a password change (the phone that made it stays signed in), a reset, our admin's "sign
out everywhere" and an erase still end a session at once; a club role the board takes away ends at once whatever the token.
eventDrawMe's task 23, ported with its values ("the same in every app"). What changed and why: `CHANGELOG.md` › "Task 38"; the
rules: `api/CLAUDE.md` › "Sessions"; the app: `app/CLAUDE.md` › "The login on the phone".

1. **Load the two changed procedures into `naTerenu_code`** before the local API runs this code (the API stopped): `cd
   ~/_mycode/naTerenu/api && bash bin/saveProceduresInDB.sh`. `UserTokenClaimsGet` takes a second parameter now, so until
   then every renewal fails its re-read and keeps the presented claims (it logs "claims NOT re-read") -- nobody is signed out,
   but a changed password or an inactive account is not caught at renewal. Not done by the task (`naTerenu_code` is yours);
   no table changed, no transform, still DB version 20.
2. **The deploy order: the API first, with `bin/saveProceduresInDB.sh` in the same step; then the app** (over the air:
   `npm run update:dev`, or in the next build) **and the web build** with its next deploy. Nothing for the console or the
   site. JavaScript only: the fingerprint is the same before and after (dev iOS `44db58d1…`, Android `bedb5637…`). Tokens
   signed before the API deploy carry no `app` claim and stay 8-hour until the next sign-in.
3. **The web build gets the 30 days too**, because it is the same app and sends the same AppName (PLAN §1). Its token is in
   the browser's localStorage (`auth_tokens`, task 36): signing out clears it and ends the session on the server, but a
   browser left signed in -- a shared or public computer -- stays signed in for up to 30 days of not being opened, unless that
   person signs it out from another device (☰ › Profil › Prijavljeni uređaji). Your call if that is too long for a browser:
   giving the web build its own AppName (and so 8 hours) is a small change in `App.tsx` and `appVersion.ts`, but it splits
   the version gate's `naterenu` row and is not what PLAN §1 says. Left as the task asked.
4. **The cookie page's line** (the site's `/cookies`, "da ostanete prijavljeni dok se ne odjavite" / "so you stay signed in
   until you sign out") names no length and was not changed (no legal version moved). It was never exact (8 hours before, 30
   days unopened now); worth a word in the lawyer's pass over the drafts.
5. **What you can check now**: `UPUTE.md` §6 "Zadatak 38" (signed in the next day, a sign-out and a password change from the
   other device, a coach's role taken away, offline mode, the console as before). The real 30 days only show in time; the
   API's `npx jest sessions.db` moves the clock instead (29 days in, 31 out).
6. **Outside this folder, not changed**: `~/_mycode/_docs/SYNC-PLAN.md` X1 / §16 and `BUILD-SCHEMA.md` rows for naTerenu's
   task 38 (the login lifetime): mark them done.

## 40. Postavke in weAndMe's order: the account on top, O aplikaciji as its own page (task 39): what you do

Postavke now starts with an account card and ends with **O aplikaciji Na Terenu**, a page of its own. The card shows the
name and the e-mail, the active club with your roles there, the clubs you play for, and your children (and the ones you
accompany). A tap opens Profil. Then come Profil, How to, Jezik, Prikaz, Obavijesti, Obavijesti klubova, Dopuštenja,
Izvanmrežni način, Privatnost (Vaši podaci, **Privole**, **Pošalji mi moje podatke**), Račun, Odjava, and last O aplikaciji
(the version, Novosti). The About page has Verzija, which opens NOVOSTI, with task 37's updates block under it, unchanged.
Then Pravno (Pravila privatnosti, Uvjeti korištenja, **Obrada podataka za klubove**), then Kontakt. weAndMe's task 38,
ported. Nothing for the API, the database (still version 20), the console or the site; `naTerenu_code` was not touched.
What changed and where each item went: `CHANGELOG.md` › "Task 39". The code: `app/CLAUDE.md` › "Postavke and O
aplikaciji (task 39)".

1. **Nothing native, no new build**: the fingerprint is the same before and after (dev iOS `44db58d1…`, Android
   `bedb5637…`), so this goes with the next update over the air or the next build. Check it on Na Terenu Code (Metro) or
   the web app: `UPUTE.md` §6 "Zadatak 39".
2. **Choices to look at** (each is a line in `app/src/naTerenuApp/utils/settingsView.ts`):
   - **"Pošalji mi moje podatke" is its own row** under Privatnost, with the text that was on the Vaši podaci page as its
     question. The button is no longer inside Vaši podaci. The delete page still offers it first. The help article's
     path changed with it.
   - **Privole and Profil are new links** in Postavke: the same screens as ☰ › Privole and ☰ › Profil (the signed-in
     devices are on Profil, PLAN §2.3's "sessions"). ☰ keeps both rows.
   - **O aplikaciji › Pravno links the site's /dpa** ("Obrada podataka za klubove", as the site's footer names it), for
     everybody, as the task asked. The cookie page is not linked from the app.
   - **The card names the children you accompany too** ("Pratnja: …"), not only the ones you are a parent of. With several
     clubs and none chosen on the server it names none and says how many clubs you have roles in.
3. **The web app in a wide window**: Postavke, O aplikaciji and NOVOSTI are now a column of at most 680 px, centred. On a
   phone nothing changes. They have their own addresses: `/postavke/o-aplikaciji`, `/postavke/novosti`.
4. **Outside this folder, not changed**: `~/_mycode/_docs/SYNC-PLAN.md` §16 / `BUILD-SCHEMA.md` rows for naTerenu's task 39
   (Settings: the account on top, About as its own page): mark them done.

## 41. A list keeps its place when you come back from an item (task 40): what you do

A screen you opened another screen from now stays as you left it: Back (the button, the edge swipe, Android's back)
finds it at the same place, with the rows it loaded, a half-typed search and the chips you chose, and it does not load
again. Until now the app built the screen under the top again on every push and pop. weAndMe's task 41, ported: every
entry of the stack is its own layer, the top five stay mounted (`utils/navLayers.ts`, copied unchanged with its test),
only the top takes touches, a push closes the keyboard. Nothing for the API, the database (still version 20), the
console or the site; `naTerenu_code` was not touched (looked at on a throwaway MySQL). What changed: `CHANGELOG.md` ›
"Task 40". The code: `app/CLAUDE.md` › "The stack: every screen stays mounted (task 40)".

1. **Nothing native, no new build**: the fingerprint is the same before and after (dev iOS `44db58d1…`, Android
   `bedb5637…`), so this goes with the next update over the air or the next build. Check it on Na Terenu Code (Metro) or
   the web app: `UPUTE.md` §6 "Zadatak 40". It was looked at in the web build only; the edge swipe and the keyboard want
   a phone.
2. **Choices to look at** (each is a few lines in its screen):
   - **Four screens read again, quietly, when they are on top again** (`hooks/useOnTopAgain.ts`), because a screen opened
     from them changes what they show and no socket event tells them: **Obavijesti** (as weAndMe), **Privole** (what is
     missing, after a person's consents), **Liječničke svjedodžbe** (after "Upiši pregled" on a member's page; one logged
     look per return, where the old rebuild logged two per visit) and **Moji klubovi** (my sign-up requests, after the
     club's form). The rest re-read on the socket's events as before.
   - **Obveze kluba does not read again on Back**: it stays read on open, on a pull and on "Osvježite" only (each read
     is a logged look), so a change made on a member's page shows after "Osvježite", as a day's fill does anyway.
   - **The QR scanner of "Imam kod za povezivanje" closes when something is pushed over it** (a tapped push, an app
     link): before, that screen was rebuilt with the scanner closed; now it stays, so it closes itself.
3. **Outside this folder, not changed**: `~/_mycode/_docs/SYNC-PLAN.md` X3 lists "naTerenu 40" among the ports: tick it
   when the phone checks pass.

## 42. The server scripts' `b2b` names become `gen`, the import prints the database version (task 41): what you do

The six upload scripts are called `…ToAWSgen.sh` / `…FromAWSgen.sh` now (`b2b` was the old work server). Every
document and comment says the new name: in §6 above, `bash bin/exportVersionToAWSgen.sh` is the release's upload, and
`app/bin/export{Srv,Web,AppWeb}ToAWSgen.sh` upload one front end alone. `api/bin/importInDBFromFile.sh` ends a good
import with "database version now N", so the next transform is `verN_to_verN+1.sql` with no lookup in between (§5,
`api/ORDERTODO.md`'s ladder). Scripts and docs only: nothing for the API's code, the database (still version 20), the
console, the site or the phones. What changed: `CHANGELOG.md` › "Task 41".

1. **Nothing to do on the server now.** The new names reach its `bin/` with the next API archive. Only the sites'
   deploy scripts name them there, in their "Rebuild with:" line; the six renamed scripts run on the Mac and never
   travel. No server cron called them, so no crontab line changes.
2. **A choice: the fingerprint moved** (dev iOS `44db58d1…` → `a01a46a7…`, Android `bedb5637…` → `b1903217…`; prod
   iOS `4f5d87f7…` → `41ee81c6…`, Android `adba87ce…` → `68ada3a4…`). The only cause is the comment in
   `app/src/naTerenuApp/.gitignore` that names `bin/exportAppWebToAWSgen.sh`: the fingerprint hashes that file. No
   store build or EAS project exists, so no phone is affected, and the next store build starts from these values. If
   you would rather keep the old ones, change that one comment's `gen` back to `b2b` (then a search for the old
   name finds that line besides the history).
3. ~~**Still open from §37, item 3**: the dry-run export stops at the app's web build (`postWebExport.js`, "the
   development bundle talks to the production API"); the API, the console and the site pack fine (checked again here,
   `DRY_RUN=1`, and `SKIP_APPWEB=1` ends with exit 0).~~ **Done 2026-12-18** (§37 item 3, (a)): the dry run packs all four.
4. **Outside this folder, not changed**: `~/_mycode/_docs/SYNC-PLAN.md` §21 lists "naTerenu 41": tick it.
   `~/_mycode/_docs/PORTS.txt` and `~/_cron` name none of this project's scripts.

## 43. File uploads from the phone through XMLHttpRequest (task 42): what you do

gFactorScore's first TestFlight build (0.1.1, 2026-11-22) showed it: on iOS and Android Expo 57's global `fetch`
(`expo/fetch`) cannot send React Native's file part `{ uri, name, type }` and throws "Unsupported FormDataPart
implementation" before anything leaves the phone. Na Terenu had the same client on the same Expo, so **every file the
phone app sent failed**: the profile photo, a treasury bill's photo (Blagajna), an announcement's pictures (Nova obavijest)
and the chat's photos (Poruke). The screen said "Nešto je pošlo po zlu" (Blagajna: "fotografija računa nije"), and
nothing reached the API. The web app, the console and the site were never affected (a browser's FormData). gFactorScore's
fix, ported: `makeRequest` sends React Native's FormData through React Native's own XMLHttpRequest
(`app/src/library/utils/xhrRequest.ts`, with its test). App JavaScript only: nothing for the API, the database (still
version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 42".

1. **Nothing native, no new build**: the fingerprint is the same before and after, in all three profiles and both
   platforms (dev iOS `a01a46a7…`, Android `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`). No store build and no
   EAS project exist, so this simply goes into the first store build; on Na Terenu Code it comes from Metro now.
2. **Try it on a phone, not in a browser** (the bug was in every native build, Na Terenu Code too): `UPUTE.md` §6
   "Zadatak 42", the four uploads, Console.app and Metro without `Unsupported FormDataPart implementation`. It was
   checked here by tests and an iOS export only: no phone was at hand.
3. **On the first Na Terenu Dev build** (TestFlight / Play internal): the same four uploads once more against the dev
   server, before the pilot club gets the app.
4. **Outside this folder, not changed**: weAndMe has the same `upload()` on the same Expo 57.0.33 (gFactorScore's
   CHANGELOG says so). gFactorScore was only read.

## 44. A 401 on any call ends the session, a renewal after a sign-out is dropped (task 43): what you do

weAndMe's task 45 took two session fixes from tempoLab; Na Terenu's `app/src/library/` has the same `AuthProvider`,
`ApiClientProvider` and `sessionRenewal.ts`, so they are ported (the owner, 2026-11-22: `~/_mycode/_docs/SYNC-PLAN.md`
D-S1). **F1**: a 4001 / 4002 to ANY call now sends the phone to the sign-in at once (if that call's token is still the
login); until now it stayed "signed in" with every call failing until its next renewal, up to about 1 h 15 min. **F2**: a
renewal that answers after a sign-out is dropped; until now a sign-out made while one was on its way (e.g. offline, the
revoke never arrived) came back at the next cold start. Both rules are pure functions in
`app/src/library/utils/sessionRenewal.ts` (`endsSession`, `keepsRenewal`) with weAndMe's 20 new test cases. App JavaScript
only: nothing for the API, the database (still version 20), the console or the site. What changed: `CHANGELOG.md` ›
"Task 43".

1. **Nothing native, no new build**: the fingerprint is the same before and after, in all three profiles and both
   platforms (dev iOS `a01a46a7…`, Android `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`). No store build and no
   EAS project exist, so this goes into the first store build; on Na Terenu Code it comes from Metro now.
2. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 43" -- the console's "Odjavi sa svih uređaja" (Korisnici › a TEST
   account › Sesije) signs the phone out at its next tap that loads data; a sign-out in Airplane mode is still a sign-out
   after a cold start online. Checked here by tests, typechecks, the console's and the site's builds and an iOS export
   only: no phone was at hand.
3. **Use a test account for item 2's first check**: "Odjavi sa svih uređaja" on your own account also ends your console
   session.
4. **Worth knowing**: a session ended this way does what a refused renewal always did -- back to the sign-in, the login and
   the cached user gone, nothing else (unsent attendance taps wait for the next sign-in). Only Odjava clears the app's data.
   It now happens at the first failing call instead of at the next open.

## 45. VoiceOver, Reduce Motion, the update check without a connection, guard tests (task 44): what you do

weAndMe's tasks 46, 47, 49 and 50 (from tempoLab), the parts this app needs (`~/_mycode/tempoLab/docs/LEVEL-UP-weAndMe.md`
§5, "After weAndMe"). In: VoiceOver's two-finger Z on the top screen, Reduce Motion for every slide, the tab hidden from
VoiceOver under a pushed screen, the footer as tabs, `ScreenHeader`'s word with a label and `selected` (46); a check that
found no connection at all does not count (47); the palette test and the store test (49 G3, G2); `AuthProvider` imports
i18next (50). App JavaScript only: nothing for the API, the database (still version 20), the console or the site. What
changed: `CHANGELOG.md` › "Task 44".

Your three answers of 2026-11-24, as done:
- **G2 (b)**: `restartHoldNow` and `useRestartHold` moved, unchanged, from `stores/useSavingStore.ts` to
  `hooks/useRestartHold.ts`; no store imports another, and `stores/__tests__/storeAreas.test.ts` has no exception.
- **G1**: left out of task 44; it is `tasks/todo/45-screens-navigation-props-as-weandme.md` (with `renderNavScreen`'s
  `default`).
- **The four `tsconfig.json` package paths: kept as they are**, because the library lists i18next, react-i18next,
  socket.io-client and react-native-svg as its own devDependencies (with weAndMe 50's entries the bundle took the library's
  copies too: 1271 -> 1588 modules, three i18next). The reason is written beside them: `tsconfig.json`'s comment,
  `app/CLAUDE.md` › "Tests", `app/src/naTerenuApp/__tests__/tsconfigPaths.test.ts`.

1. **Try it on a phone** (VoiceOver and Reduce Motion are phone-only): `UPUTE.md` §6 "Zadatak 44", points 1–4 and 6 on
   Na Terenu Code; point 5 (the update bar after a launch without a connection, and Restart still waiting for unsent
   attendance) waits for the first Na Terenu Dev build with its EAS project. Checked here by tests, typechecks, the
   console's and the site's builds and an iOS export only.
2. **Nothing native, no new build**: the dev and prod fingerprints are the same before and after (dev iOS `a01a46a7…`,
   Android `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`). The coding ones moved between the two runs
   (`8edf7654…` -> `3589f086…` iOS) only because the coding variant hashes this Mac's LAN IP (`extra.devApiHost`), which
   changed overnight; the coding build has no over-the-air updates, so nothing waits on it.
3. **Outside this folder, not changed**: `~/_mycode/tempoLab/docs/LEVEL-UP-weAndMe.md` §5 lists naTerenu for 46, 47, 49, 50
   ("G2 (one exception to look at)", "T4"): mark 46, 47, 49 G2 / G3 as done there, G1 as task 45, and item 4 as kept by
   your choice (the library's own devDependencies).

## 46. Screens take their navigation as props, as weAndMe; then G1 (task 45): what you do

Your answer of 2026-11-24 (task 44, question 2), done. Every screen now gets what it may open from `App.tsx`'s AppContent as
named callbacks (`onClose`, `onOpenMember`, `onOpenSlip` …; a tab the same `ScreenNavigationProps`), as weAndMe's do; until now
they got one general opener (`onOpenScreen`) and built the stack entry themselves. ChatLinks' `openConversation` and the mode
switch's reset (`hooks/useClubs`) moved into AppContent too. Then G1: weAndMe 49's test, fitted to this app
(`app/src/naTerenuApp/stores/__tests__/navigationProps.test.ts`), and `renderNavScreen` without its `default` (a screen
forgotten in the switch is now a type error). Nothing for the user, the API, the database (still version 20), the console or
the site. What changed: `CHANGELOG.md` › "Task 45"; the rule: `app/CLAUDE.md` › "Navigation: only AppContent moves" and "Add a
screen".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 45": every tab and the screens it opens, there and back with Natrag and the
   edge swipe (on Android also the back button), in both modes. Checked here by tests, typechecks, the console's and the
   site's builds, an iOS export and the UI scripts in headless Chrome on a throwaway MySQL; the swipe itself wants a phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (dev iOS `a01a46a7…`, Android
   `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`; coding iOS `3589f086…`).
3. **The allowed exceptions, each with its reason in the test** (weAndMe's, for the same reasons): YouScreen's ☰ grid
   (`pushScreen` of the row's screen) and the unread count (AlertsScreen sets it, the 🔔 and ☰'s Obavijesti row read it, the
   alerts' poll sets it); sign-out's reset (`utils/clearAllAppData`); and this app's own, `navigation/webHistory.ts`: on the
   web the browser's back button and address bar set the stack from a history entry, so it is navigation itself, like
   AppContent. Say if you want any of them otherwise.
4. **Choices to look at**: every callback of `ScreenNavigationProps` is required (tempoLab's choice; weAndMe's are optional),
   so the type checker sees AppContent pass each one; `renderTabScreen` keeps its `default` (the placeholder tab), the task
   named only `renderNavScreen`'s.
5. **Two UI scripts are stale, not changed** (found on the throwaway run; neither is about a screen opening):
   - `api/bin/e2eTask07ui.sh`'s check "every ● line that can be checked is green" (the console's Pokretanje kluba) still
     expects only "Aktiviraj klub" open; the checklist has had Članarine, Upisnica and Pregled lines since tasks 11–13
     (the script last passed in task 07);
   - `api/bin/e2eTask12ui.sh` makes the month's training fee due on the 15th and expects only the 20,00 opening debt to be
     overdue, so 5 of its checks pass only from the 1st to the 15th of a month (on the 24th: 55,00 overdue).
   Say if a task should bring them up to date.
6. **Outside this folder, not changed**: the "W-4 G1 (navigation by props)" row of
   `~/_mycode/tempoLab/docs/LEVEL-UP-weAndMe.md` §5 counts naTerenu's 29 screens as first needing tempoLab 89/90's work:
   mark it done (task 45). The 29 were what `grep -l useAppNavigationStore screens/` finds; 27 of them imported only the
   `NavScreen` type (and built the entry for the general opener), so for the other apps that grep overcounts.

## 47. The one-hand building blocks and Veličina (task 46): what you do

The first step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §7.4, PLAN §8 decision 14), weAndMe's task 51 ported. No
screen is rebuilt yet: the blocks every later step uses are in `app/src/naTerenuApp/components/` (Tile, Row, BottomButton,
RoundButton, Segment, Stepper, DateStep, TimeStep, Choice, MoreGroup, Facts, PageAnswer, WhatIsRow, Ask, Page), with
`stylesheets/sizes.ts`; Postavke › Prikaz › **Veličina** replaces Veličina teksta (the same storage on the account, the same
factors, Srednja after a sign-out); the word colours read at 4.5 : 1. App JavaScript only: nothing for the API, the database
(still version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 46"; the rules: `app/CLAUDE.md` › "The
one-hand blocks and the sizes".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 46" on Na Terenu Code (Metro and a reload; no new build). Checked here by
   tests, the typecheck, an iOS export and the web build in headless Chrome on a throwaway MySQL; the phone's own text size,
   the safe areas and the one-hand check want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (dev iOS `a01a46a7…`, Android
   `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`; coding iOS `8edf7654…`, Android `5d0b2f45…`).
3. **Choices made for you, easy to change** (say so before task 47 runs):
   - **The blue words across the app, now** (weAndMe's choice in its task 51): 40 word styles in 26 files that drew words in
     `primary` / `primaryBright` take `linkColor` (light `primary`, dark `primaryBright`). In light, the bright-blue words
     (HelpLink's "Kako: …", Profil's photo hint, the outlined buttons' words, the ready bar's "Ponovno pokreni") are a shade
     darker; in dark, the blue words that were too dark (links, ✓, "Promijeni", "Kopiraj") are lighter. The fills ("Klub"
     mode's tab bar, the Klub card, the buttons) are unchanged.
   - **DateStep and TimeStep have Na Terenu's own kinds** beside weAndMe's day / month / year steppers: `byDay` (− 1 dan ·
     + 1 dan, "Danas" / "Sutra" / the date in words, as §2's event form asks) and the clock by 15 minutes (the hour carries).
     Task 53 picks which the event form uses.
   - **Što je ovo? is public** (the sign-up form will have one) but a help article opened from it signed out waits under the
     sign-in, as Pomoć always has (it is not public). Task 61 decides whether the sign-up form's articles need opening
     signed out.
   - **Tema stays on the Postavke page** as a Segment in its own card (the task named only Veličina's page); weAndMe's later
     step made Tema a question page too (task 65 here, if you want it).
4. **Still under 4.5 : 1, each for its step**: grey `textMuted` words on white (47–65), the tab bar's grey labels (47),
   white on the update card's orange "Ažuriraj" button on Početna (48). `utils/__tests__/tone.test.ts` lists them and fails
   when a step fixes one without taking it off.

## 48. The one-hand frame: headers, the tab bar, the club bar, a wide window, Esc (task 47): what you do

The second step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §1, §2 "The frame" and "A wide window"), weAndMe's task
52 ported: every page's frame -- a tab's header, a pushed screen's top bar, the tab bar, the club bar, "Ispravak je
spreman.", the "Kako: …" links, the get-the-app bar, the old lists' rows -- on the blocks' sizes: every target 44 pt or more
and 10 pt apart, no text under 11 pt, at Manja, Srednja and Veća. No page's content changed. The web app in a window wider
than about 700 pt is one centred 600 pt column, and Esc is Natrag. App JavaScript only: nothing for the API, the database
(still version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 47"; the rules: `app/CLAUDE.md` › "The
frame".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 47" on Na Terenu Code (Metro and a reload; no new build). Checked here by
   tests, the typecheck, an iOS export and the web build in headless Chrome on throwaway MySQLs (sizes measured at the three
   steps); the home indicator under the tab bar on a Face ID iPhone (the bottom padding is now the inset, it was × 1.5),
   VoiceOver's "Obavijesti, nepročitano: 3", the largest iOS text size and the one-hand check want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (dev iOS `a01a46a7…`, Android
   `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`; coding iOS `8edf7654…`, Android `5d0b2f45…`, this Mac on
   192.168.18.31 both times).
3. **Choices made for you, easy to change** (say so before task 48 runs):
   - **The 🔔's words are "nepročitano: 3"** (EN "3 unread"), so VoiceOver says "Obavijesti, nepročitano: 3". The task's
     example "Obavijesti, 3 nepročitane" is right only for 2–4 (1 nepročitana, 5 nepročitanih), and the app's rule is one
     form for every count (no plural suffixes); weAndMe's Croatian says "Nepročitano: 3" too.
   - **A native iPad follows the web's rule by its width**: from 744 / 768 pt (every iPad in portrait, the app's only
     orientation) it shows the phone's layout in the 600 pt column with the background beside it, as the task asked. Its
     edge swipe starts at the column's left edge, not the screen's.
   - **Izbornik's title says "Izbornik"** (it said "IZBORNIK"; EN "Menu"), and the help's "Počinje na:" says "Početna" /
     "Izbornik" (it said POČETNA / IZBORNIK), the tab bar's words.
   - **The club bar keeps its own full-width bar** (the light blue under the header) at a row's height and type, rather than
     the `Row` card: with one club it is plain text, with several clubs it is one button ending in "Promijeni ›".
   - **"Klub" mode's tab bar has all its words in white** (the unselected ones were 85 % white, 4.2 : 1 in dark), the open
     place a darker blue; offline's red bar the same, with OFFLINE in white over the places.
   - **Ponovno pokreni is on the right of Kasnije** in the ready bar (weAndMe's), filled blue; greyed while it waits.
   - **The tab bar's grey labels are darker in light** (`headerTextMuted` #8a91a1 → #646b7a, weAndMe's, 5.4 : 1).
   - **A plain ListRow inside a card keeps touching the next** (with its divider, as a list in a card); card rows are 10 pt
     apart.
4. **To see "Promijeni ›" on a phone you need roles in two clubs**: no demo account has them (`tata.kovac@` is only KK
   Primjer's treasurer). In the console, as `predsjednik@` › Uloge, invite `tata.kovac@` as a coach, and accept the invitation
   through the link the API prints (code profile); the web check used a throwaway database with the role added.
5. **Found and fixed here**: on the web, Tab went through the covered tab's header and tab bar before a pushed screen's
   ‹ Natrag; a covered layer is now `inert` on the web (App.tsx).
6. **Found, for later steps** (nothing changed here): Danas' event card holds the "📋 Evidencija" chip, a button inside a
   button that React warns about in a dev build (task 50 rebuilds Danas); at Veća on a 375 pt phone the Obavijesti top bar's
   "Označi sve pročitanim" leaves its title little room (task 64 moves the word to the bottom); Poruke' three segments
   still stack (task 54).

## 49. One-hand Početna and Izbornik (task 48): what you do

The third step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Početna" and "Izbornik", §6 questions 2–7): Početna
answers the parent's "is training on today, and is my child signed up?" with its first tile, Dolazim · Ne dolazim right under
it; Izbornik is rows, each role's everyday ones first and the paperwork under Više. Who sees what did not change (the API and
`navigation/appTabs.ts` decide; `utils/__tests__/menuView.test.ts` holds every role to its rows). App JavaScript only: nothing for
the API, the database (still version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 48"; the rules:
`app/CLAUDE.md` › "The app (naTerenuApp, task 05)".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 48" on Na Terenu Code (Metro and a reload; no new build). Checked here by
   tests, the typecheck, an iOS export, the UI scripts and the web build in headless Chrome on throwaway MySQLs; the thumb's
   reach, VoiceOver's "Obavijesti, …, Nepročitano: 3" and the largest iOS text size want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (dev iOS `a01a46a7…`, Android
   `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`; coding iOS `8edf7654…`, Android `5d0b2f45…`, this Mac on
   192.168.18.31 both times).
3. **Choices made for you, easy to change** (say so before task 49 runs):
   - **No Za koga without a child** (§2: "only with children"): "Svi" and "Ja" show the same then. The task's line "a Segment
     with exactly three choices, else a Row" would have given a lone "Svi · Ja" row.
   - **The Za koga row says "Za: Svi" with "Osoba: 3"** (the people besides Svi; one form for every number).
   - **A member with nothing open gets no Za platiti tile** (§2): "Sve je podmireno." is in Izbornik › Članarine i uplate.
   - **Početna's third next event is a row**, without its own Dolazim · Ne dolazim (§2); it is answered in Termin, one tap more
     than before for that one. The first two answer in one tap, as before.
   - **Treba vas** is amber while every certificate only runs out, red when one ran out or is missing; with one warning the
     tile opens its place (the membership or that member's Privole) itself.
   - **The Klub tile and Izbornik's mode tile keep the old card's label** "Način rada: Moje" / "Način rada: Klub" above "Klub: NK
     Primjer" / "Natrag u Moje".
   - **Izbornik's Što je ovo? is only there with a club role** (the mode's hint and Kako: Način „Klub”); a parent without one has
     nothing to explain there.
   - **"Obavijesti kluba" renames the club's list too** (its title reads the same text as the row).
   - **Početna's announcement rows say "Važno" or "Novo"** on the right (every one there is unopened), the polls "Novo" with
     "čeka vaš odgovor" in the line.
4. **The UI scripts changed with the screens** (only the lines naming what moved): `api/bin/e2eTask05.sh` (sign-in waits for
   `home-greeting`; the mother's people on Za koga?; no Za koga without a child; English reads the greeting; the father's
   "no contact" check leaves out his own e-mail, which Izbornik's account tile shows), `e2eTask06.sh` (Početna's waits),
   `e2eTask11ui.sh` and `e2eTask25ui.sh` (Treba vas' page when it holds several warnings), `e2eTask12ui.sh` (the Za platiti
   tile's words). `e2eTask05.sh` and `e2eTask06.sh` are not `*ui.sh` scripts, but they drive the same testIDs, so they changed
   with them.
5. **Found, for later steps** (nothing to do now): Raspored drew Početna's old person chips from Početna's styles; they moved
   into Raspored unchanged (task 49 rebuilds it). Poruke' announcements and polls are still the old rows (tasks 55, 56). The
   Poziv kluba page still shows the old card (task 60).

## 50. One-hand Raspored, Termin and the RSVP (task 49): what you do

The fourth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Raspored and Termin", §6 questions 7 and 8): Raspored's
week and its occurrences are blocks with the person's name always beside the colour; Dolazim · Ne dolazim are 50 pt everywhere
and a reason is its own page, Zašto ne dolazi?; Termin's list is behind the Tko dolazi tile and the writer's actions are under
Više, each asking on the page. Who sees what did not change (the API's `my.Can…` decide; `utils/__tests__/eventView.test.ts`), and
the medical dots on the list are read once when Termin opens, as before. App JavaScript only: nothing for the API, the database
(still version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 49"; the rules: `app/CLAUDE.md` › "The calendar
in the app (task 16)".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 49" on Na Terenu Code (Metro and a reload; no new build). Checked here by tests,
   the typecheck, an iOS export, the UI scripts and the web build in headless Chrome on throwaway MySQLs; the thumb's reach,
   VoiceOver's words and the largest iOS text size want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (dev iOS `a01a46a7…`, Android
   `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`; coding iOS `8edf7654…`, Android `5d0b2f45…`, this Mac on
   192.168.18.31 both times).
3. **Choices made for you, easy to change** (say so before task 50 runs):
   - **Zašto ne dolazi?'s Drugi razlog is a field on the same page** (no step of its own), Pošalji: ne dolazi at the bottom, off
     with "Upišite razlog: barem 2 znaka." until it has two characters. A typed reason is 3 taps and typing, as before; a quick one 2.
   - **Otkaži termin's Zašto? goes on with Dalje for a typed reason** (a quick reason goes on at once); on the question **Odustani
     goes back to Termin** (the whole cancellation), ‹ Natrag one step back to Zašto?.
   - **The staff's answer-for buttons say "Dolazi · Ne dolazi"** (§2; they said "Dolazim · Ne dolazim"); with a reason needed they
     open the same Zašto ne dolazi? page.
   - **The medical dot keeps its own small picture**, with its word beside it in its tone (Vrijedi, Uskoro istječe, Istekla, Nema
     svjedodžbe); task 51 rebuilds the dot with the sheet.
   - **The occurrence tile's label is "LUKA · NK PRIMJER"** (the name and the club), the time its value; where no day heading says
     the day (Termin's Sljedeći termini, the child's page) the day is in the label too.
   - **Raspored's empty schedule sentence** is in Što je ovo? (§2); the week shows "—" per day, Popis keeps its empty state's words.
   - **The middle "Ovaj tjedan" is off (pale) while on this week**; the answer above says "Ovaj tjedan" with the dates.
   - **Vrati termin's question is new text** ("Vratiti termin?" · "Termin se ipak održava. Roditelji, pratnja i treneri grupe
     dobit će obavijest odmah …" · Odustani · Vrati termin); the alert never asked, so there were no words to keep.
   - **Tko dolazi's answers are coloured with their words** (Dolazi green, Ne dolazi red, Bez odgovora amber), each group with its
     count in the heading.
4. **The UI script changed with the screen** (only the line naming what moved): `api/bin/e2eTask16ui.sh` step 4 opens the Tko
   dolazi tile, reads the counts and the two answers on its page, leaves it with Esc, then Više › Otkaži termin → the typed reason
   → Dalje → Što otkazujete → Samo ovaj termin → Otkaži i obavijesti.
5. **Found, for later steps** (nothing to do now): Danas' event cards still hold the 📋 chip, a button inside a button that a dev
   build reports (task 50); the medical dot's own size waits for task 51; the event form is still one long screen (task 53).

## 51. One-hand Danas and Termini (task 50): what you do

The fifth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Danas and Termini", "The coach on the field, counted", §6
questions 9 and 10): Danas starts with the answer ("Danas: 1 termin" and the next one), then at most five tiles -- **Evidencija**
per today's sheet (the old 📋 chip's job: the sheet in one tap), Sljedeći termin, the role's counts (Upisi, Dužnici, Blagajna,
Obveze kluba) --, the week as rows, ＋ Novi termin a row after it, Moje grupe, and the rest of the old cards under **Više › Što čeka
upravu**; Termini has Grupa: → Koja grupa? and ＋ Novi termin at the bottom. Who sees what did not change (the API's parts and
`AttCanWrite` / `AttMarked` / `CanWriteAny`, KLUB_MENU for Blagajna; `utils/__tests__/todayView.test.ts`); Danas reads no medical
data and makes no new API call. App JavaScript only: nothing for the API, the database (still version 20), the console or the site.
What changed: `CHANGELOG.md` › "Task 50"; the rules: `app/CLAUDE.md` › "The calendar in the app (task 16)".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 50" on Na Terenu Code (Metro and a reload; no new build). Checked here by tests,
   the typecheck, an iOS export, the UI scripts, the taps counted and the web build in headless Chrome on throwaway MySQLs; the
   thumb's reach, VoiceOver's words and the largest iOS text size want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (dev iOS `a01a46a7…`, Android
   `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`; coding iOS `8edf7654…`, Android `5d0b2f45…`, this Mac on
   192.168.18.31 both times).
3. **Choices made for you, easy to change** (say so before task 51 runs):
   - **A count of 0 is no tile** (§2: "each only when it has something"): "Upisi za odobrenje: 0", "Dužnika: 0 · …" and "Nema
     otvorenih obveza." keep their lines on Više › Što čeka upravu, still opening Upisi, Dužnici and Obveze kluba.
   - **The president's Obveze kluba is a row under Više on a day with a sheet** (six tiles: Evidencija, Sljedeći termin, Upisi,
     Dužnici, Blagajna, Obveze; R1 allows five, §2's order puts Obveze last). Still one tap, after a scroll. The other way: drop
     Sljedeći termin for the board.
   - **Sljedeći termin is the next occurrence to start without an Evidencija tile** (so it is not the same training twice), with
     its counts.
   - **Moje grupe is a group of its own under the week** (titled MOJE GRUPE, as the old card), not rows inside Više: for a coach
     the groups are the only rows there. The roster stays one tap from Danas, after a scroll.
   - **Termini also shows today's Evidencija tiles** (the chip was on Termini's cards too), so the sheet stays one tap there.
   - **The statement's line says "Treba uvesti" in red** when it was red before (no statement yet, or older than 10 days);
     **the last charge run** is a line to read ("Zadnji obračun · 202612 · nacrt"), as it was no target.
   - **Obveze kluba's tile** says "Kasni: 9" in red with overdue items, else "Otvoreno: 3"; the old line is its second line.
   - **The answer counts today's occurrences that are not cancelled** ("Danas: 1 termin" / "Danas: 2 termina" / "Danas nema
     termina"), with the next one's time and title under it ("Sljedeći: Sutra 17:00 · …" when today's are over).
   - **Što je ovo?'s foot now says "pločica Evidencija"** where it said "📋 Evidencija".
   - **A pull on Danas re-reads both the occurrences and the role's counts** (the counts were read only on open and on the
     socket's bump; they are counts, no logged look).
4. **The UI scripts changed with the screen** (only the lines naming what moved): `api/bin/e2eTask16ui.sh` step 4 reads the counts
   from the occurrence's row (`klub-event-<e>-<d>`; `…-counts` went); `api/bin/e2eTask25ui.sh` step 3 waits for and clicks the
   Obveze kluba tile (`klub-today-obligations-open`) and reads the whole tab (`tab-today`) for "Obveze kluba" and "Dužni…".
5. **Found, for later steps** (nothing to do now): the button inside a button on Danas is gone with the chip; the sheet itself
   (its 38.8 pt Svi prisutni, the statuses) is task 51's; the treasurer's Danas lists no occurrences (`Mine=1` gives the board's
   all only to the president and the secretary: the API's, unchanged).

## 52. One-hand attendance sheet and Dolasci (task 51): what you do

The sixth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "The attendance sheet and Dolasci", "The coach on the
field, counted", §6 question 11): the sheet starts with the answer (the occurrence, the counts), **✓ Svi prisutni** is the
page's bottom button, each player's **✓ Tu · Kasni · Ispričan · ✗ Nema** are 50 pt buttons 10 pt apart, one tap each, the 🩺 dot
has its word, the guest is found on its own page, the coaches are switch rows, the change log is under Više, and **Odbaci asks
on the page**; Dolasci has its unsent and recent sheets as rows, Pošalji sada at the bottom and the numbers under **Više ›
Brojke dolazaka**. **How a tap is kept, sent, resent and refused did not change**; who sees what did not change; the medical
icons are read once per opening as before (the logged looks are the same). App JavaScript only: nothing for the API, the
database (still version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 51"; the rules: `app/CLAUDE.md` ›
"Attendance in the app (task 17)".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 51" on Na Terenu Code (Metro and a reload; no new build), on a training day
   as `trener1@naterenu.test`. Checked here by tests, the typecheck, an iOS export, the UI scripts, the taps counted (none more)
   and the web build in headless Chrome on throwaway MySQLs; the thumb on the pitch, VoiceOver's words and the largest iOS text
   want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (dev iOS `a01a46a7…`, Android
   `b1903217…`; prod iOS `41ee81c6…`, Android `68ada3a4…`; coding iOS `8edf7654…`, Android `5d0b2f45…`, this Mac on
   192.168.18.31 both times).
3. **Choices made for you, easy to change** (say so before task 52 runs):
   - **Two rows of two status buttons on every phone.** §6, 11 chose one row of four "where four labels fit"; measured, they
     never fit a phone: "✗ Nema" and "Ispričan" are 61 pt at 16 pt, "Excused" 64, so four 50 pt buttons with the block's
     padding and 10 pt gaps need about 400 pt, and a 393 pt phone's card has 337. So a phone shows ✓ Tu · Kasni over Ispričan ·
     ✗ Nema (a player's card ≈ 205 pt instead of ≈ 123: more scrolling, the same one tap); the wide window (a laptop, a tablet)
     shows one row of four. The other ways: smaller words on the buttons (under R4's 16 pt body), or shorter labels.
   - **Dolasci keeps its title "Evidencija"** (the ☰ row says "Dolasci", §2 drew "Dolasci"; the app's own text won, as §7.3
     says). One key, `attendance.listTitle`, if you want it to match.
   - **The answer of Dolasci** is "Zadnjih 7 dana: 6 termina" over the list headed "ZADNJIH 7 DANA" (§2's words); "Nije poslano:
     n" in orange while anything waits.
   - **Spremi stands beside the reason field** (half the width), only once the reason was changed, as before.
   - **A read-only sheet's coaches are lines to read** ("Tomislav Trenerić · Prisutan"), not switch rows that do nothing.
   - **The guest's page keeps the sheet's title** "Evidencija dolazaka" with the question "Gost iz druge grupe kluba" under it.
   - **Promjene evidencije is under Više once the sheet was first saved**, also with no change yet ("Promjene evidencije (0)",
     the first-saved line under it), so the first-saved line keeps its place.
   - **Two new hints in Što je ovo?** (the guest's, the coaches': "„Svi prisutni” označi prisutnim i vas, ako ste trener te
     grupe." -- the API marks only the coach who taps it, not the group's other coaches).
4. **The UI script changed with the screen** (only the line naming what moved): `api/bin/e2eTask17ui.sh` step 2 waits for the
   last 7 days' row, opens Više › Brojke dolazaka (`klub-attendance-numbers`) and then the period's Segment.
5. **Found, for later steps** (nothing to do now): a level covered by an inner page is frozen, so what loads under it draws on
   the way back (fine for a person, a script must wait first); the pushed screens' title is cut on a 393 pt phone with ‹ Natrag
   ("Evidencija dolaza…", the frame's, task 47, as before); the shared `MedicalDot` keeps a 10 pt ✎ (§7.1 found 6).

## 53. One-hand Grupe, the roster, the member and Članovi (task 52): what you do

The seventh step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Grupe, the roster, the member, Članovi", §6 questions 18
and 19): Grupe are rows ("neaktivna" in words); the roster starts with the group, **Sljedeći termin** a tile, the group's chats as
rows, the board's coach-register warnings a row to their page, and **each member a row whose line says in words what needs
attention** ("🩺 istekla · 💶 duguje", "sve u redu") beside the three dots, VoiceOver reading each dot with its own words; the
parents' chat switch is under **Više** and **asks before it closes**; the member's page has the record as lines and rows to
**Članarine** (Naplati gotovinu at its bottom), **Dolasci**, **Liječnička svjedodžba** (the row is "Prikaži") and **Nazovi /
Pošalji e-poštu**; Članovi has a 50 pt field and rows. Who sees what did not change, no new API call; the medical reads are as
before. App JavaScript only: nothing for the API, the database (still version 20), the console or the site. What changed:
`CHANGELOG.md` › "Task 52"; the rules: `app/CLAUDE.md` › "Members and groups in the app (task 08)".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 52" on Na Terenu Code (Metro and a reload; no new build), as `trener1@`,
   `tajnik@`, `blagajnik@` and `predsjednik@naterenu.test`. Checked here by tests, the typecheck, an iOS export, the UI scripts
   and the web build in headless Chrome on throwaway MySQLs; VoiceOver's words on a member's row, the largest iOS text, a real
   call and mail from the contact rows want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (`CHANGELOG.md` › "Task 52" › Tested).
3. **Choices made for you, easy to change** (say so before task 53 runs):
   - **The member's medical certificate is read once per opening of the member's page.** The row **Liječnička svjedodžba** is
     today's "Prikaži": its page reads the certificate (one logged look), and what it read is kept on the member's page, so
     ‹ Natrag and the row again show it **without a second look** -- as the open block stayed open before. Leaving the member and
     opening them again is a new look, as before. The other way: a look every time the page opens (one line, `kept`).
   - **"📅 bez odgovora" is on the row's line** for everybody who has not answered the next event: the legend says orange "needs
     attention", so it is one of the words (in orange; red only for "ne dolazi", an expired or missing certificate, "duguje
     dugo"). Before the deadline most rows of a group will say it. The other way: only red things on the line.
   - **A refusal still draws nothing, a failure is said.** When the API refuses the fees or the attendance (a coach of another
     group: its code), the row is not there, as the block drew nothing before; when nothing comes back (offline, a server
     error), the row says so with "Pokušajte ponovno" (`utils/rosterView.ts` `answerState`).
   - **Grupe and Povijest grupa are rows under Više** (their own pages), so a coach sees a member's groups one tap deeper; the
     row's line names the current groups ("U11"). The contacts stay on the page (Nazovi / Pošalji e-poštu).
   - **The warnings' row is the API's**: the coach register's warnings come to the president and the secretary (`my.CanSee`, as
     before); the treasurer and the coaches have no row (the task said "the board", the API's rule is unchanged).
4. **The UI scripts changed with the screen** (only the lines naming what moved): `api/bin/e2eTask12ui.sh` (three steps),
   `e2eTask14ui.sh` and `e2eTask15ui.sh` open the member's **Članarine** row (`member-fees-open`) before they read its card or
   press Naplati gotovinu.
5. **Found, for later steps** (nothing to do now): `e2eTask15ui`'s check of Dužnici's stop (`klub-debtors-stop-statementOld`)
   failed in the run before this step's first edit and passed in the run after it (Dužnici is untouched here, task 62's): it
   comes and goes, worth a look when task 62 rebuilds Dužnici; the medical page draws MedicalBlock's old staff
   variant (its 30 pt Potvrdi / Obriši, the date fields) until task 59 rebuilds it; "Moje" mode's membership page draws the
   attendance numbers at the new 16 / 15 pt until task 59.

## 54. One-hand event form and Moj profil trenera (task 53): what you do

The eighth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "The event form and Moj profil trenera", §6 questions 12
and 25): **Novi termin / Promjena termina asks one question per screen** -- Koja grupa? (the only group preselected and skipped),
Gdje?, then the summary with **Spremi termin** at the bottom, the day and the times by − / + (no typing), "Ponavlja se" and "Pitaj
tko dolazi" switch rows; a series' edit asks Što mijenjate? first; leaving with answers asks; Spremljeno has "Promijeni vrijeme ili
mjesto". **Moj profil trenera**: the warnings and proposals as rows to their pages, Predložite izmjenu → Što mijenjate? with each
field its own question, only the changes sent. Who sees what did not change, no new API call, the body sent is the old form's for
the same answers. App JavaScript only: nothing for the API, the database (still version 20), the console or the site. What
changed: `CHANGELOG.md` › "Task 53"; the rules: `app/CLAUDE.md` › "The calendar in the app (task 16)" and "The coach register …
(task 21)".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 53" on Na Terenu Code (Metro and a reload; no new build), as `trener1@` (two
   groups in the demo: U9 and U11) and `tajnik@naterenu.test`. Checked here by tests, the typecheck, an iOS export, the UI scripts
   and the web build in headless Chrome on throwaway MySQLs; the steppers held down, the keyboard over the typed pages, the edge
   swipe on the first question (it should show Danas under it, then ask when something was chosen) want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (`CHANGELOG.md` › "Task 53" › Tested).
3. **Choices made for you, easy to change** (say so before task 54 runs):
   - **The walk asks only what has no answer.** §2 lists Koja grupa? · Koji dan? · U koliko sati? · Gdje? · the summary, and counts
     a usual training at 3 taps; walking all four would be 5. So a new event asks Koja grupa? (only with several groups) and
     Gdje?, and **the day and the times (tomorrow 17:00–18:30, as before) are the summary's first rows**, each opening its step.
     The other way: Koji dan? and U koliko sati? on the way, with Dalje (2 taps more for every event). `utils/eventFormSteps.ts`
     `walkOf`.
   - **"Ponavlja se svaki tjedan" and "Pitaj tko dolazi" are switch rows on the summary** (weekly stays one tap, as before), their
     details behind "Dani i zadnji dan" and "Rok i razlog". §2 drew them as rows to a page.
   - **Datum rođenja in the coach's proposal is a DateStep** (day, month, year − / +, starting 30 years back when empty), as §2 and
     the task say "a DateStep for the dates"; §6, 25 would type birth dates. The other way: typed, as Broj u Registru.
   - **Spremljeno's "Promijeni vrijeme ili mjesto" edits the event just saved**: a new one becomes "Promjena termina" of that event,
     "Ovaj i sljedeći" the new split series, "Samo ovaj termin" the same occurrence. "Promijeni vrijeme ili mjesto" shows only with
     a clash (the hint asks for it there); with only "Grupa je obaviještena (n)." the page has Gotovo.
   - **A date's or a stepper's "Nije upisano"** empties that field in the proposal (sent as an empty value, as clearing the typed
     field did).
4. **The UI scripts changed with the screens** (only the lines naming what moved): `api/bin/e2eTask16ui.sh`'s form step walks Gdje?,
   the summary's Vrsta / Protivnik rows, Dan › Drugi dan… (the typed day kept `klub-event-form-day`) and Vrijeme (the TimeSteps' +
   twice each: 17:30–19:00); `api/bin/e2eTask21ui.sh` opens the warnings' page when there is one (and Esc back), then Predložite
   izmjenu › Sati usavršavanja and presses + until 22.
5. **Found** (nothing to do now): the summary's answer shows the title, or with Naziv empty the kind and the groups as the API
   names them ("⚽ Trening U11", a match "🏆 Utakmica U11 – NK Zrinski"); the icon is the app's, the API's title has none.

## 55. One-hand Poruke: the list, a conversation, the message's page, the composer (task 54): what you do

The ninth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Poruke", §6 questions 14–16): **Razgovori · Obavijesti ·
Ankete one segmented control** (they stacked), each conversation a row (bold with its count while unread, "🔕 utišan" and "🔒 samo
čitanje" in words), Klub: → Koji klub? with several clubs; **a tap on a message opens its page** (Reakcija, Odgovori, Kopiraj, Zatvori
anketu, Prijavi poruku → the reason → "Prijaviti poruku?", Obriši za mene / za sve asking; the long press opens the same page); the
reactions as text under the message; a chat poll's options as rows; the system lines in words; "… piše" goes; ＋ and ↑ 44 pt, the
field 50 pt, ＋ a page of three rows, leaving with a draft asks. Who sees what did not change (each row of the message's page by the
old sheet's rules), no new API call. App JavaScript only: nothing for the API, the database (still version 20), the console or the
site. What changed: `CHANGELOG.md` › "Task 54"; the rules: `app/CLAUDE.md` › "Chat in the app".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 54" on Na Terenu Code (Metro and a reload; no new build), as `mama.horvat@`,
   `dino.maric@` (Turnir Poreč's system line), `baka.horvat@`, `trener1@` and `tajnik@naterenu.test`. Checked here by tests, the
   typecheck, an iOS export, the UI scripts and the web build in headless Chrome on throwaway MySQLs; the long press, the keyboard over
   the composer, the edge swipe with a draft (it should ask), VoiceOver's Z on the message's page, the camera and the gallery want the
   phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (`CHANGELOG.md` › "Task 54" › Tested).
3. **Choices made for you, easy to change** (say so before task 55 runs):
   - **Zatvori anketu is on the message's page only**: the poll's own small button inside the bubble went (one home), so closing
     your poll is a tap more (the poll, Zatvori anketu, then the question). The other way: a Zatvori anketu row on the poll too.
   - **The report's "Poruka je prijavljena"** (who received it) **is a green line on the conversation** until you tap it, in place of
     the alert's OK, so reporting stays 4 taps (the message, Prijavi poruku, the reason, Prijavi). The other way: a page with Gotovo
     (a 5th tap).
   - **Odgovori, Kopiraj and a reaction act at once** and return to the conversation (no question; they lose nothing).
   - **The reactions are offered as before** also while the conversation's details have not loaded (the old sheet did so, like the
     composer); Odgovori only once they did (the old rule). A chat poll's options are offered only while the poll is open and the
     conversation may be written.
   - **✏️ always opens Nova poruka** and switches the list to Razgovori; ＋ Nova obavijest / ＋ Nova anketa stay in their segments
     (task 55 makes them their segments' bottom buttons).
   - **A push that opens another conversation starts it with an empty composer** (until now a draft carried over into the other
     conversation). Leaving a conversation yourself asks.
4. **The UI script changed with the screen** (only the lines that drove what moved): `api/bin/e2eTask18ui.sh`'s step 5 taps the
   mother's message (no dispatched hold), then Prijavi poruku, Neprimjeren sadržaj, the question's Prijavi (`chat-report-send`), and
   reads the told line (`chat-reported`) in place of the alert. The ⓘ keeps its label "O razgovoru", which step 1 and 3 press.
5. **Found** (nothing to do now): the demo's U11 conversation has no system line (the roster adds people without one); the custom
   "Turnir Poreč" and the "… i roditelji" conversations have "… otvara razgovor". On the web a multi-line field shows two lines high
   (react-native-web's textarea), as before; on a phone it starts at one line, 50 pt. In English "Announcements (1)" broke inside the
   word in three equal parts, so Poruke' segments are now as wide as their words (`Segment fit="words"`; the other segments of the
   app keep equal parts).

## 56. One-hand Poruke: O razgovoru, Nova poruka, the chat's poll form, the photo viewer, Obavijesti and Ankete (task 55): what you do

The tenth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Poruke"): **O razgovoru** as rows (U razgovoru: n → the members →
a member's page with **Ukloni iz razgovora** asking; **Dodajte osobe** → **Dodaj odabrane** asking "Dodati odabrane osobe (n)?"; Utišaj
razgovor a switch row; Naziv razgovora with Spremi at the bottom; Izađi and Obriši razgovor kod mene asking on the page); **Nova poruka**
(the people as rows with why, staff's Nova poruka · Novi razgovor a segmented control, the three-way offer a page with **Odustani · Poruka
igraču i roditeljima**, a minor's tap on staff a page, no spinner forever with no club); **the chat's poll** one question per screen
(asking before a typed draft is lost); **the photo viewer**'s ✕ and ‹ Prethodna · Sljedeća ›; **Obavijesti and Ankete** with their
＋ buttons at the bottom, their rows in words, a failed read said. Who sees what did not change (O razgovoru's rows by the old panel's
rules, held in a test case by case). App JavaScript only: nothing for the API, the database (still version 20), the console or the site.
What changed: `CHANGELOG.md` › "Task 55"; the rules: `app/CLAUDE.md` › "Chat in the app".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 55" on Na Terenu Code (Metro and a reload; no new build), as `trener1@` (Klub),
   `dino.maric@`, `mama.horvat@` and `predsjednik@naterenu.test`. Checked here by tests, the typecheck, an iOS export, the UI scripts
   and the web build in headless Chrome on throwaway MySQLs; the keyboard on the poll's steps (Return to the next answer), the
   photo viewer with real photos (the web build cannot load them: 5 below), the edge swipe on O razgovoru's pages and the poll's
   steps, VoiceOver's Z, and the failed read of Obavijesti with the phone offline want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (`CHANGELOG.md` › "Task 55" › Tested).
3. **Choices made for you, easy to change** (say so before task 56 runs):
   - **A minor who taps a staff member**: the API lets only staff start "Poruka igraču i roditeljima", so the page offers the minor
     a conversation with that person and their parents only where one is already on their list, else **the API's 117806 sentence**
     ("Privatni razgovor odrasle osobe i maloljetnika nije dopušten: pošaljite poruku igraču i roditeljima."), which speaks to an adult.
     The other way: an app sentence of its own for the minor (for example "Trener vam piše u razgovoru u kojem su i vaši roditelji;
     pitanje možete postaviti i u razgovoru grupe."): say the words.
   - **Every member's row opens the member's page** (a name and why, rule 2's 🔒 explained); **Ukloni** is on it only where the old ✕
     was. The other way: rows without a page for those who cannot remove (then a row that does nothing on a tap).
   - **Dodajte osobe shows to whoever manages the conversation also when nobody is left to add** (its page says "Svi koje možete
     dodati već su u razgovoru."); the old section hid itself then, and a failed read of the people showed nothing.
   - **The poll in a conversation is one question per screen**, so it is a tap more (counted below); the first field of each step
     takes the keyboard by itself and Return goes from one answer to the next.
   - **The 72 pt picture on O razgovoru went** (decoration: the title says the conversation); a withdrawn announcement and a closed
     poll are no longer drawn faint ("povučeno", "zatvorena" say it, and a faint row takes no tap).
4. **The UI script changed with the screen** (only the lines that drove what moved): `api/bin/e2eTask18ui.sh` step 1 reads the minors'
   card on O razgovoru, then taps **U razgovoru** (`chat-members`) for the members; step 3 the same for the father; step 2 waits for the
   offer's page (`chat-minor-ask`) and taps **Poruka igraču i roditeljima** (`chat-minor-yes`) in place of the dialog's
   `dialog-button-1`.
5. **Found** (nothing to do now): **on the web the chat's photos do not load** (react-native-web sends no `Authorization` header with
   an image, so the API refuses: the thumbnails were blank before this step too); the viewer now says "Fotografija se nije učitala." there
   instead of a black page. A fix would load them through the API client (a blob) on the web: a task of its own. The thread's poll rows
   use `chat-poll-option-<option>` already, so the new form's answers are `chat-poll-answer-<i>` (one script fill hit a bubble first).

## 57. One-hand Profil, Obavijesti, Pomoć (task 64): what you do

The nineteenth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Profil, Obavijesti, Pomoć"): **Profil** (the photo a tile →
its page with Odustani and **Ukloni fotografiju** asking; Ime i prezime and Telefon each a row → its question with Spremi; Jezik in words;
Više › Prijavljeni uređaji with each device's question and Odjavi sve ostale uređaje; the notice green, a failure red), **Obavijesti**
(each alert a row with "Novo" in words → its page with **Otvori**, Označi kao pročitano and Više › Obriši asking; Označi sve pročitanim at
the bottom; the swipe a shortcut; a failed read said, the badge left as it was) and **Pomoć** (a big search, the articles as rows,
numbered steps, Ne · Da). Where an alert opens is one table now (`app/src/naTerenuApp/utils/alertTarget.ts`) for a tapped push and the
list's Otvori. Who sees what did not change. App JavaScript only: nothing for the API, the database (still version 20), the console or
the site. What changed: `CHANGELOG.md` › "Task 64".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 64" on Na Terenu Code (Metro and a reload; no new build), as `mama.horvat@` and
   `predsjednik@naterenu.test`. Checked here by tests, the typecheck, an iOS export, the UI script and the web build in headless Chrome
   on throwaway MySQLs; the photo's camera and library pickers (and Android's page with Odustani), the swipe on a row, the keyboard on
   the name, phone and password pages, VoiceOver's Z and the failed read with the phone offline want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (`CHANGELOG.md` › "Task 64" › Tested).
3. **Decide: may a phone number be removed?** The task asked for it, but **the API cannot do it**: `UserUpdateProfile`
   (`api/mysql/proc/Users/UserUpdateProfile.sql`) keeps the stored number when it gets `NULL` or `''`
   (`` `Phone` = IF(_Phone IS NOT NULL AND _Phone != '', _Phone, `Phone`) ``), and `PUT /user/profile/me` sends an absent phone as
   `NULL`. The step changes nothing in the API, so **an empty field still means "unchanged"**, as before, and the Telefon page now says
   so ("Prazno polje ne briše broj: +385… ostaje upisan."). To allow it: an API task that lets `''` clear the column (the procedure,
   a migration with the procedures' new version, the DTO's `@IsPhone` accepting an empty string), then
   the app sends `''` for an empty field (`utils/profileView.ts` `oldFormBody`; `utils/__tests__/profileView.test.ts` reads the
   procedure's line and fails the day it changes, as a reminder). Say "yes" (and whether removing it needs anything more) or "no".
4. **Choices made for you, easy to change** (say so before task 65 runs):
   - **Telefon is the row's value** ("Nije upisan" without one), not also a fact beside E-pošta (§2 listed both).
   - **Opening an alert's page does not mark it read**; Otvori does (as a tap did), and so do Označi kao pročitano and the swipe.
   - **The swipe's Obriši asks too** (the same question as Više › Obriši; it deleted at once). Pročitano from the swipe is at once.
   - **A device's page is its question** (the device, when it signed in, "Odjaviti ovaj uređaj? …", Odustani · Odjavi): one page,
     not a page with an Odjavi button that then asks.
   - **Pomoć's title is "Pomoć"** (as its Izbornik row and the ❓; it was "KAKO", the `help` texts' `title` "Kako"), also over an article, whose
     title is now the page's heading (in the bar it was upper case, and a long one was cut). Pomoć has a Što je ovo? of its own (its lead and the offline note).
   - **A failed read of the devices is a retry row** under Više (the section hid itself).
5. **Gone with its last screens**: `components/ListRow` (task 47's row for the screens not rebuilt yet) had no user left after this step,
   so it went (`docs/LAYOUT-ONE-HAND.md` §7.3 "Old code"); `__tests__/frame.test.ts` holds that no file names it.
6. **Noticed** (nothing to do now): a medical digest's **Otvori** opens Liječničke svjedodžbe, which logs a look, exactly as the push
   and Izbornik do (the staff get that alert; the API decides whom).

## 58. One-hand Postavke, O aplikaciji, Novosti, Obriši račun (task 65): what you do

The twentieth step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §2 "Postavke, O aplikaciji, Obriši račun"): **Postavke** (the
account a tile, every row a row in the same sections and order, the push, the clubs' and the offline switches as switch rows that go
back and say a failed save, Jezik with big buttons, Dopuštenja with each state in words and no dead button on the web, every question on
the page -- offline on, Pošalji mi moje podatke, **Obriši podatke aplikacije now saying the unsent attendance it loses**, the deletion
and its withdrawal --, Odjava a red row), **Obriši račun** one question per screen (what happens, why you leave, OBRIŠI, "Obrisati
račun?"; the same request as before; Povuci zahtjev asks), **O aplikaciji** (rows, the legal pages and contact ↗, Ponovno pokreni za
ažuriranje the bottom button while a fix waits) and **Novosti**. Who sees what did not change. App JavaScript only: nothing for the API,
the database (still version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 65".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 65" on Na Terenu Code (Metro and a reload; no new build), as `mama.horvat@` and
   `trener1@naterenu.test` (the unsent attendance in the clear-data question). Checked here by tests, the typecheck, an iOS export, the
   UI script and the web build in headless Chrome on throwaway MySQLs; **the push rows** (Push obavijesti, Zvukovi upozorenja) show only
   on a build with push, which does not exist yet (the web and Na Terenu Code have none), so they are checked by the tests only;
   Dopuštenja' rows opening the phone's settings, the keyboard on the deletion's pages, the swipe and Android's back through the steps,
   VoiceOver's Z and a failed switch save with the phone offline want the phone.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (`CHANGELOG.md` › "Task 65" › Tested).
3. **Choices made for you, easy to change** (say so before task 66 runs):
   - **The titles in plain case**: "Postavke", "O aplikaciji", "Novosti", "Dopuštenja" (they were "POSTAVKE", "O APLIKACIJI",
     "NOVOSTI", "DOPUŠTENJA"), as task 64 wrote Profil's and Obavijesti'.
   - **A push or club switch whose save fails goes back** to what the account keeps, and the words say "Nije spremljeno. Pokušajte
     ponovno." (§2 asked only for the words; a switch showing "Isključeno" while the server still sends would be untrue). The theme,
     the language and the size still change on the phone at once and save quietly, as before.
   - **Obavijesti klubova after a failed read** is a row "Obavijesti klubova nisu učitane. Dodirnite za ponovni pokušaj." -- also in
     offline mode, where the read is refused (the section was missing in both cases).
   - **On a phone Dopuštenja' two rows open the phone's settings** (↗), as the button at the bottom does; on the web they are lines to
     read ("Ne koristi se" for both: a browser gives neither permission) and there is no button.
   - **Jezik's choices keep "HR" / "EN"** as their second line (the code box beside the language's name went from the row).
   - **Obriši račun's first page asks "Što se događa?"** (new words), and **Povuci zahtjev's question** is new: "Povući zahtjev za
     brisanje računa?" · "Račun ostaje i ništa se ne briše. Brisanje možete ponovno zatražiti kad god želite." · Odustani · Povuci
     zahtjev (in the danger look, as §7.3 asks for a withdrawal). After it, back to Postavke and "Zahtjev povučen" as before.
   - **Vaši podaci' "Ispravak"** now names Profil › Ime i prezime and Profil › Telefon (task 64's rows; it said "Profil › Uredi",
     which went with task 64).
4. **Gone with its last page**: `components/HelpLink` (task 47's "Kako: …" row) had no user left once Postavke' two links became Što
   je ovo? rows, so it went (`docs/LAYOUT-ONE-HAND.md` §7.3 "Old code"); `__tests__/frame.test.ts` holds that no file names it.

## 59. One-hand tidying and the texts outside the app (task 66): what you do

The last step of the one-hand redesign (`docs/LAYOUT-ONE-HAND.md` §5 step 10): **tasks 46–66 are all built now, and none is checked on
a phone yet.** This step removed what the earlier steps left unused (the "Uskoro" placeholder screens no row reached, `ScreenHeader`'s
kinds nothing drew, two old style sheets and dead styles, five unused helpers, thirteen texts nothing names), listed every size of its
own that is left with its reason (R4), walked §3 and all 333 items of Appendix A through the code (every one has a home and shows to
the same people as on 2026-11-29: `docs/LAYOUT-ONE-HAND.md` Appendix B), checked who sees what and the logged medical reads once more,
and brought the texts outside the app in line: the help articles, `UPUTE.md` (its older checks), `docs/REHEARSAL.md` (the board's
script), `docs/PLAN.md` §2.3 / §4.8 / decision 14, `docs/GO-LIVE.md`, `app/CLAUDE.md`. App JavaScript and docs only: nothing for the
API, the database (still version 20), the console or the site. What changed: `CHANGELOG.md` › "Task 66".

1. **Try it on a phone**: `UPUTE.md` §6 "Zadatak 66" on Na Terenu Code (Metro and a reload; no new build): walk `docs/REHEARSAL.md`'s
   board script, read the four help articles, and take every demo account through every tab in both modes at **Veća**. Then the
   phone checks of tasks 46–65 (`UPUTE.md` §6, "Zadatak 46" to "Zadatak 65"), which wait for the same phone. Checked here by tests,
   the typecheck, an iOS export, the 17 UI scripts and the web build in headless Chrome on throwaway MySQLs.
2. **Nothing native, no new build**: all six fingerprints are the same before and after (`CHANGELOG.md` › "Task 66" › Tested).
3. **Choices made for you, easy to change**:
   - **The one visible change**: the chat's red error line under the messages (a tap hides it) is now at least as high as a round
     button (R4: no target under 44 pt); it was the height of its 13 pt line.
   - **The chat thread keeps its own sizes** (task 54's: the bubbles, their time and ticks, the day lines; none under 12.5 pt, all
     following Veličina): a bubble is not a block. `__tests__/sizesLeft.test.ts` lists them with every other size left and why.
   - **Four screen titles are still in capitals**: MOJA DJECA, MOJI KLUBOVI, KOD ZA POVEZIVANJE, PRIJAVA KLUBA (and their English),
     while tasks 64 and 65 wrote Profil, Obavijesti, Postavke, O aplikaciji and Novosti in plain case. This step changes no behaviour,
     and `api/bin/e2eTask07ui.sh` reads "PRIJAVA KLUBA", so they stay; say the word and a small task writes them like the others (with
     that script's line).
   - **`docs/REHEARSAL.md` R14.1** now switches on **Za „Ne dolazim” treba razlog** in the new training's summary (it is off by default,
     and R14.2's answer "with a reason" needs it; the automated rehearsal sets it).
4. **Found, not changed** (outside this step's rule "change no behaviour"):
   - **An open Uplatnica does not turn "Plaćeno" by itself** when the payment lands: `screens/SlipScreen` re-reads on `club:changed`
     only, while Članarine i uplate also hears `fees:changed`. The rehearsal's R11.2 now looks at Članarine i uplate. Say if the slip
     should follow `fees:changed` too.
   - **An invitation opened from a link** (`<scheme>://invite/<token>`, `hooks/useAppLinks.ts`) still asks through the app's dialog
     (`appAlert`), not a page like the rest since task 60 (the hook is not a screen, so no step rebuilt it). Say if it should become
     the invitation's page (`components/ClubInvites`).
   - **Three UI scripts check too early** and so fail now and then, nothing of this step: `e2eTask15ui` looks for Dužnici' stop tile
     right after the debtor rows appear, but the screen reads the stop with a second request after them (as since task 62; one pass
     in four runs here, its own screenshot a moment later shows the tile); `e2eTask06` looks for "Moji zahtjevi" on the sent page
     right after sending; `e2eTask14ui` counts the console's payment rows right after the cash entry. A task may make the scripts
     wait for those elements (this step could change only the lines of a testID it moved). The known ones stay as task 45 found
     them: `e2eTask07ui`'s old checklist check, `e2eTask17ui`'s before-15:00 check, `e2eTask06`'s `noindex`.

## 60. The sports list, and what each sport switches on (task 69): what you do

The first of six tasks for racket clubs (69–74; `docs/PLAN.md` §4.17, §7 and §11 "Racket clubs"). The club's sport now
decides what it is offered, per sport, from a list: `Sports` (17 sports with their kind and the Pravilnik's interval),
`Sections.SportID`, the features (`clubRules.ts` `CLUB_FEATURES`: six for the racket kind, each "dolazi sa zadatkom N" until
tasks 70–74 build it) and the president's Moduli panel; Koji sport? in Prijava kluba and in our admin's new club, the
approval makes the sections. **DB version 21** (`api/mysql/transform/ver20_to_ver21.sql`). What changed: `CHANGELOG.md` ›
"Task 69".

1. **Bring `naTerenu_code` to 21** (agenda step 5; the local API stopped across the two steps: the new `ClubSectionSave`
   needs `SportID`):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver20_to_ver21.sql    # -> "database version now 21"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   The transform maps each section's typed sport to the list (`foldText`: "nogomet", "NOGOMET", "Košarka" / "kosarka";
   also "mali nogomet" = Futsal, "ping pong" = Stolni tenis, the English names) and puts anything else under **Ostalo with
   its text**. Afterwards look at Postavke kluba › Sportovi of your own test clubs: a section that should have been a sport
   of the list and became Ostalo is changed there (Uredi › the sport). Run twice, it changes nothing (tried on a throwaway
   MySQL: `sports.db.spec.ts`).
2. **TK Primjer (the demo tennis club) is NOT added to `naTerenu_code`**: that would be a re-seed. It is in every fresh demo
   database (the rehearsal's, `withScratchDb.sh`, the DB specs), with Tea Tenisić (predsjednik.tk@), Toni Reketić
   (trener.tk@), Lana Servić (mama.servic@, Mia's mother) and Boris Lobić (igrac.tk@). To see Moduli in your own database,
   give one of your test clubs a Tenis section (Postavke kluba › Sportovi › Dodaj sport › Tenis).
3. **Try it**: `UPUTE.md` §6 "Zadatak 69": the request's Koji sport? in the app (and its web build), our admin's Zahtjevi
   klubova and Klubovi (the sports, the filter), Sportovi (our admin's list), Postavke kluba › Sportovi and Moduli. The
   app's part is JavaScript only (the fingerprints are the same as before): it can go over the air, **after the API** (the
   app's request sends `Sports`, which the old API refuses as an unknown property).
4. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped
   (`api/ORDERTODO.md`'s ladder has the line).
5. **The medical intervals: check them once** (the seed's comments in `api/mysql/tables/199_Sports.sql`; read in the
   Pravilnik, NN 27/2026, Prilog I, on 2026-12-21). Every seeded sport is **12 months** (none is class IA, the 24-month one):
   Nogomet IIC, Rukomet IIC, Košarka IIC, Odbojka IB, Vaterpolo IIC; Tenis IIC, Padel IB, Stolni tenis IB, Badminton IC,
   Squash IC; Atletika IIC, Plivanje IIC, Gimnastika IIIB, Judo IIIB, Karate IIB. **Not confirmed: Futsal** (Prilog I does not
   name it, nor "mali nogomet") **and Ostalo** (the club's own sport): 12, the stricter. If the futsal federation says
   otherwise, change it in the console's Sportovi (and in the seed for new databases).
6. **Choices made for you, easy to change**:
   - **The sports list is our admin's only** (Role 0: console › Sportovi, `/clubs/admin/sports`); a sport is switched off,
     never deleted, and Ostalo stays Ostalo.
   - **The live line groups the six features in three phrases**: courts, booking and court prices = "tereni i
     rezervacije"; lessons = "privatni sati"; ladder and tournaments = "rang-lista i turniri". A team or individual sport
     says "članovi, članarine, raspored i dolasci".
   - **A request may have no sport** (the app asks for one; our admin's form and the API accept none: the sections can be
     added later), at most 10.
   - **The months stay editable 1–24** as the task said (the text says the Pravilnik's default and that it may be changed);
     the API does not refuse a longer interval than the sport's.
   - **Old clients still work**: a section sent with only its typed `Sport` name is mapped to the list the same way.
   - **117028's text** is now "Taj sport ili taj naziv već je upisan za klub." (it serves sections and places).
   - **The console's Postavke kluba re-reads the club list quietly** after a sport or a module changes (no spinner, the
     screen stays with its forms; `ClubProvider.refresh`).
7. **Found and fixed on the way**: `api/bin/e2eTask07ui.sh`'s old checklist check (task 45 listed it as failing: the
   fees, sign-up form and preview lines are built since tasks 10–12) now expects them, so the script passes 21 of 21.

## 61. Courts and the booking calendar (task 70): what you do

The second of the racket tasks (`docs/PLAN.md` §4.18, new; §6, §7, §11). Members book a court (no money yet: prices are task
71): courts with their hours in periods, the club's rules, the board's blocks, a club event blocking its court by itself, the
clash warning's bookings cancelled with a reason (the bookers told), never two bookings at one time. The app's ☰ › Rezerviraj
teren, the booking in Raspored and on its page, Klub › Tereni; the console's Tereni and Rezervacije. **DB version 22**
(`api/mysql/transform/ver21_to_ver22.sql`). What changed: `CHANGELOG.md` › "Task 70".

1. **Bring `naTerenu_code` to 22** (agenda step 5; first 21, item 60.1, if it is not there yet; the local API stopped across
   the two steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver21_to_ver22.sql    # -> "database version now 22"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   Nothing existing changes meaning: every place keeps its kind, the new columns take their defaults. Tried on a throwaway
   MySQL: HEAD's tables (DB 20), then 21, then 22 twice = a fresh build of today's `tables/` (every column, index and foreign
   key the same), the old field still a field.
2. **TK Primjer's courts are NOT added to `naTerenu_code`** (that would be a re-seed). They are in every fresh demo database
   (`mysql/defaultData/demoCourts.sql`: Teren 1–3, Zima / Ljeto, U10's training on Teren 2, a block on Teren 3, two bookings).
   In your own database: give a test club a Tenis section (item 60.2), then console › **Tereni**: a court, Radno vrijeme
   (without a period every court is closed), Pravila rezervacija (or keep the defaults).
3. **Try it**: `UPUTE.md` §6 "Zadatak 70" (book, see it in Raspored, cancel; the staff's sheet and a block; the clash warning).
   The app's part is JavaScript only (the fingerprints are the same as before): it can go over the air, **after the API**.
   Through the API on a throwaway database: `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash
   bin/e2eTask70.sh` (24 checks; it refuses to run on `naTerenu_code`).
4. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped
   (`api/ORDERTODO.md`'s ladder has the line).
5. **Choices made for you, easy to change**:
   - **The console's Tereni names the feature `courts`, Rezervacije and the app's two rows `booking`** (the task said every new
     entry carries `booking`): Tereni's procs ask `courts`, so a president who switches booking off keeps the courts, the hours
     and the blocks (the club's own training still uses them) while nobody can book. Say if Tereni should follow `booking` too.
   - **The rules' defaults** (no row = these): a 60-minute slot, 60 to 120 minutes, 7 days ahead, 2 open bookings per member, cancel
     in the app until 24 h before, members see "zauzeto" (names off).
   - **Who**: settings (courts, hours, rules) the president and the secretary; blocks the president, the treasurer and the
     secretary; booking for anyone and cancelling with a reason the club's staff = those three and a coach (not a team manager).
     Staff are not held to the days ahead, the open bookings or the longest booking (up to 4 hours in the app).
   - **A member books for their own record, a guardian for a child; a helper (pratnja) never**; up to three other players.
     Without `Clubs.MembersSeeList` a member types the other players' names (staff always pick from the members).
   - **A booking an event or a block lands on stays** until the board cancels it from the clash warning (the save is never
     refused, as the event clash); cancelling needs a reason of 3 to 200 characters and tells the booker and the member's own
     account (alert + push), only in an active club.
   - **Cancelling needs no feature**: what was booked can be cancelled after the president switches booking off.
   - **The places panel** (Postavke kluba › Mjesta) leaves courts out; a court is kept only in Tereni (the API refuses it there,
     117019). The calendar's Gdje? offers courts like any place.
   - **The menus**: Rezerviraj teren comes after Moji klubovi in "Moje"; Tereni after Dolasci in "Klub" (for the treasurer, who has
     no Dolasci, it is the first row, before Članovi).
   - **The rehearsal**: the new step is R24 "Tereni i rezervacije" (NK Proba adds Tenis), before "Na kraju", which became R25;
     the father was erased in R22, so Filip's father is the "next person" refused the hour.
6. **Not done, as the plan says** (§7 Phase 5): the public booking link, card payment, the court-owner edition, lights and
   doors; prices on the member's account are task 71.

## 62. Court prices on the member's account (task 71): what you do

The third of the racket tasks (`docs/PLAN.md` §4.18 steps 11–16, new; §4.3, §6, §7, §11). Card payment is not built, so a
booking with a price becomes **a charge on the member's account**, paid by its HUB-3A slip or in cash at the club: the console's
Tereni › **Cijene terena** (price rules for members and guests, the lights, never overlapping), **Naplata terena** (a charge per
booking or one a month, the late cancel's rule, the no-show fee, the overdue stop), **Obračun terena** and the court charges; the
app's summary shows the price before **Rezerviraj**, the booking's page its price and charge, staff's "Nije došao" and the late
cancel's three answers. **DB version 23** (`api/mysql/transform/ver22_to_ver23.sql`). What changed: `CHANGELOG.md` › "Task 71".

1. **Bring `naTerenu_code` to 23** (agenda step 5; first 21 and 22, items 60.1 and 61.1, if it is not there yet; the local API
   stopped across the two steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver22_to_ver23.sql    # -> "database version now 23"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   Nothing existing changes meaning: every booking made before is free (`Priced` 0), every charge keeps its income type, the
   treasury gets the income type `court` (Najam terena). Tried on a throwaway MySQL: a fresh v23 taken back to v22, then the
   transform twice = a fresh build of today's `tables/` (every column, index, foreign key and the treasury's row the same).
2. **No prices are added to `naTerenu_code` or the demo** (TK Primjer stays free until somebody sets a price). To try it in your
   own database: a club with a Tenis section and a court (items 60.2, 61.2), then console › **Tereni** › Cijene terena as its
   president or treasurer, e.g. "Dan" every day 07:00–18:00 members 0 €, guests 12 €, and "Večer" 18:00–24:00 members 8 €,
   guests 12 €. **Slips need the club's default bank account** (Postavke kluba › Žiro računi, behind the password).
3. **Try it**: `UPUTE.md` §6 "Zadatak 71" (the price on the summary, the charge in Članarine i uplate, a late cancel, "Nije
   došao", the monthly run, the overdue stop). The app's part is JavaScript only (**the fingerprints are the same as before**:
   iOS `8cb621c3…`, Android `41cf9a0b…`): it can go over the air, **after the API**. Through the API on a throwaway database:
   `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask71.sh` (54 checks; it refuses to run on
   `naTerenu_code`).
4. **The accountant**: `docs/ACCOUNTANT-questions.md` has a new section **H. Najam terena** (questions 23–28: the income type
   for members and guests, whether renting courts to guests is gospodarska djelatnost for profit tax, whether a guest paying
   cash needs an invoice or a fiscal receipt, late cancels and no-shows, the monthly charge as a document, the fiscal notice).
   Send it with the rest (`docs/GO-LIVE.md` A5). Their answer changes texts and the codebook only (`treasuryTypes.sql`'s
   `court` row; the fiscal notice follows the club's tax profile).
5. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped
   (`api/ORDERTODO.md`'s ladder has the line). The daily step `charge-run` now also makes the month's court charges.
6. **Choices made for you, easy to change**:
   - **The feature `courtPrices` is on by default** for a club with a racket sport (as `courts` and `booking`); with no rule
     everything stays free. The president switches it off in Postavke kluba › Moduli.
   - **Who**: prices, billing and Obračunaj terene the president and the treasurer (the money); a late cancel and "Nije
     došao" the club's staff (the president, the treasurer, the secretary, a coach); the overdue stop holds members and
     guardians, never staff booking for them.
   - **The defaults** (no row = these): a charge per booking due in 8 days, a late cancel owes the whole price, no no-show
     fee, the overdue stop off.
   - **A late cancel is the staff's only** (a member is refused after the window, as since task 70); staff are asked on the
     booking's page: Odustani · Otkaži bez naplate · Otkaži, član plaća 8,00 € (the club's rule). A booking the club cancels for its own event or
     block (the clash card, the console's list) never owes.
   - **A guest's price is the whole booking's** when any player is a guest; staff booking for a typed name (not a member) is
     priced at the guest's price and charged to nobody (paid at the club: Naplata u gotovini needs a member).
   - **The no-show fee is its own charge** ("Nedolazak: Teren 1, 12.11. 19:00"), with either billing; taking "Nije došao" back
     cancels it.
   - **The month's run** goes on the club's charge-run day (Postavke kluba, as the fees'), for finished months only; the
     console's Obračunaj terene runs it at once. Plan numbers 9000–9999 are the courts' (the month's is 9000), so a fee plan's
     number now stops at 8999 (117604's text says so).
   - **A court charge is shown by its own name** ("Teren 1, 12.11. 19:00-20:00", "Tereni, studeni 2026: 6 h") without the
     period after it, in the app and the console (`chargeName`).
   - **The fiscal notice** on the price screens is the staff's (Cijene terena; the app's summary for staff), from the club's
     tax profile; members see none.
   - **The rehearsal**: the new step is R25 "Cijene terena na računu člana" (the treasurer's prices, the mother's booking paid
     by its slip through a second statement, a late cancel), before "Na kraju", which became R26.
7. **Not done, as the plan says** (§7 Phase 5): card payment, the public booking link, the waitlist, the court-owner edition,
   lights and doors. A refund of a court payment made before a cancel stays the member's credit (task 14's rule).

## 63. Private lessons with a coach (task 72): what you do

The fourth of the racket tasks (`docs/PLAN.md` §4.19, new; §4.17 step 6, §6, §7, §11). A coach whom the president or the
secretary marks **Daje privatne sate** opens free times (once or weekly, on a court or without one: **a slot on a court holds the
court**), members book them in the app ("Moje" › Izbornik › **Privatni sati**: for themselves, or their child as a full guardian,
never a helper), one lesson at a time or **from a pack**; the money goes on the member's account as task 71's (income type
`training`); the coach marks **Održan / Nije došao**; the board has srv › **Privatni sati** (the coaches, the types and packs,
the billing, the lessons, the coach hours with a CSV, the packs bought). **DB version 24**
(`api/mysql/transform/ver23_to_ver24.sql`). What changed: `CHANGELOG.md` › "Task 72".

1. **Bring `naTerenu_code` to 24** (agenda step 5; first 21–23, items 60.1, 61.1 and 62.1, if it is not there yet; the local API
   stopped across the two steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver23_to_ver24.sql    # -> "database version now 24"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   Nine new tables (`LessonCoaches` … `LessonSettings`) and the view `LessonSlotsHolding`; two enums widened (the alerts
   `lesson_booked` / `lesson_cancelled`, the sensitive-data log's context `lesson`). Nothing existing changes. Tried on a
   throwaway MySQL: today's `tables/` without the lessons (the DB 23 schema), then the transform twice = a fresh build of today's
   `tables/` (149 tables and the views, every column and index the same).
2. **No lessons are added to `naTerenu_code`** (the demo's lessons come only with a fresh demo seed: TK Primjer's Toni gives
   lessons on Thursdays 10–12 without a court). To try it in your own database: a club with a Tenis section and a court
   (items 60.2, 61.2) and a coach with an account; then console › **Privatni sati** › Treneri › **Uključi** (the president or
   the secretary) and a type with a pack (Vrste sati i paketi › Nova vrsta sata). **A lesson for a child needs the coach's
   criminal-record check on file** (Uprava › Posebna uvjerenja, the president, behind the password): until then the parent
   reads "Rezervacija sata za maloljetnika kod ovog trenera trenutno nije moguća: javite se klubu." and the coach's own page
   says why.
3. **Try it**: `UPUTE.md` §6 "Zadatak 72" (the coach's free times, a parent's booking from a pack of 5 -- "Iz paketa, ostalo 4"
   --, the court then taken for others, Održan, the coach hours). The app's part is JavaScript only (**the fingerprints are the
   same as before**: iOS `8cb621c3…`, Android `41cf9a0b…`): it can go over the air, **after the API**. Through the API on a
   throwaway database: `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask72.sh` (34 checks; it refuses
   to run on `naTerenu_code`).
4. **The accountant**: `docs/ACCOUNTANT-questions.md` question **21** now asks the same for private lessons and packs (the income
   type, an invoice, late cancels and no-shows, a pack not used up). Send it with the rest (`docs/GO-LIVE.md` A5); the answer
   changes the income type and texts only.
5. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped
   (`api/ORDERTODO.md`'s ladder has the line).
6. **Choices made for you, easy to change**:
   - **The feature `lessons` is on by default** for a club with a racket sport (as `courts`, `booking` and `courtPrices`); the
     president switches it off in Postavke kluba › Moduli. A coach sees "Klub" › Izbornik › **Privatni sati** only with it on;
     the board marks coaches and keeps the club's types in the console (the app shows the club's types read only).
   - **One free time is one lesson**: a type for 2–4 players fills the same slot with players of the same type until it is
     full, each paying their own; repeats go at most 14 weeks on, 200 slots at a time, 180 days ahead.
   - **A minor**: under 18 on the lesson's day, **or no birth date on the record**. The refusal never names the reason; the board
     sees Da / Ne only, the coach the reason on their page.
   - **Who**: the coach's own types, slots, cancels and marks; the board (the president, the treasurer, the secretary) any
     coach's types and the club's, and cancels any lesson; marking Održan / Nije došao the coach, the president or the
     secretary; the coach switch the president or the secretary; the billing and cancelling a pack the president or the
     treasurer. **A helper (pratnja) never books and never sees lessons.**
   - **The defaults** (no row = these): a lesson is charged **at booking**, due in 8 days, the member cancels until 24 h before,
     a late cancel owes the whole price, no no-show fee. A late cancel is the staff's only (as for courts); a lesson the coach or
     the board cancels never owes. The demo bills "after it took place".
   - **A pack is bought only within a booking** (Kako plaćate? › Kupite paket …): its one charge "Paket 5 × Privatni sat 60 min",
     this lesson taken from it. A pack lesson cancelled in time comes back. The president or the treasurer cancel a pack while
     none of its lessons was used.
   - **The lesson's message** is the player's existing three-way conversation (the coach, a player 16+ and every guardian):
     Poruka igraču i roditeljima, for the coach and the board only. No private chat with a minor anywhere.
   - **On an erase** the club's lessons, players and packs stay (the club's record; who booked, cancelled or marked becomes
     "Bivši korisnik"), and **the coach's name stays on the lessons they gave** (the coach hours, as the coach present at a
     session). An erased coach gives no more lessons: the mark goes, their future free times are removed, their types are no
     longer offered. A person's lessons and packs are in their data export.
   - **The rehearsal**: the new step is R26 "Privatni sati s trenerom" (the secretary marks Toni, his type and pack, Tuesdays on
     Teren 1, the court refused to another parent, the grandmother refused, the mother books from a new pack of 5 → 4 left, the
     pack's charge, Održan, the coach hours), before "Na kraju", which became R27.
7. **Not done, as the plan says**: paying a lesson by card (Phase 2), a lesson booked by the coach for a group at once, a club
   event placed later over a lesson slot does not list the lesson on its clash card (the event's save is not refused either: the
   coach sees both on the court).

## 64. The ladder and challenges (task 73): what you do

The fifth of the racket tasks (`docs/PLAN.md` §4.20, new; §4.17 step 6, §5.11, §6, §7, §11). The president or the secretary make a
ladder (console › **Rang-liste**, or the app's "Klub" › Izbornik › **Rang-liste**): a name, a racket section, who may join, the rules
(3 places up, 7 days to answer, 14 to play, no answer = a loss, 7 safe days, the drop for inactivity off). Members join in the app
("Moje" › Izbornik › **Rang-lista**: themselves, or their child as a full guardian, never a helper; at the bottom), challenge up to
three places above, answer **Prihvaćam** with up to three times or **Odbijam**, book the court from the challenge (**Rezerviraj
teren**, both players filled in), enter the result in tennis sets, and the other side confirms within 48 hours or disputes it to the
board. The winner takes the place, everyone between moves down one; every move is logged; the board can move a player by hand with a
reason. **A challenge has no chat.** **DB version 25** (`api/mysql/transform/ver24_to_ver25.sql`). What changed: `CHANGELOG.md` ›
"Task 73".

1. **Bring `naTerenu_code` to 25** (agenda step 5; first 21–24, items 60.1–63.1, if it is not there yet; the local API stopped across
   the two steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver24_to_ver25.sql    # -> "database version now 25"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   Six new tables (`Ladders`, `LadderGroups`, `LadderPlayers`, `MatchResults`, `LadderChallenges`, `LadderMoves`) and one enum
   widened (the seven alerts `ladder_*`). Nothing existing changes; `BookingCreate` (a procedure) lets an accepted challenge's opponent
   be the booking's player. Tried on a throwaway MySQL: today's `tables/` without the ladder (the DB 24 schema), then the transform
   twice = a fresh build of today's `tables/` (160 tables and views, `mysqldump --no-data` the same).
2. **No ladder is added to `naTerenu_code`** (the demo's comes only with a fresh demo seed: TK Primjer's "Seniori - singl" of six,
   Tea 3rd and Boris 5th, one withdrawn challenge). To try it in your own database: a club with a Tenis section (item 60.2) and two
   members with accounts; console › **Rang-liste** › **Nova rang-lista**.
3. **Try it**: `UPUTE.md` §6 "Zadatak 73" (join, challenge, accept, the court, the result, confirm, a dispute and the board's move).
   The app's part is JavaScript only (**the fingerprints are the same as before**: iOS `8cb621c3…`, Android `41cf9a0b…`): it can go
   over the air, **after the API**. Through the API on a throwaway database: `bash bin/withScratchDb.sh -- bash
   bin/withLocalServers.sh -- bash bin/e2eTask73.sh` (36 checks; it refuses to run on `naTerenu_code`).
4. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped (`api/ORDERTODO.md`'s
   ladder has the line). The daily step `ladder` (07:00) and the hourly `ladder-confirm` start by themselves with the jobs worker.
5. **Choices made for you, easy to change**:
   - **The feature `ladder` is on by default** for a club with a racket sport (as the other four); the president switches it off in
     Postavke kluba › Moduli.
   - **A decline counts as no answer** (the ladder's rule: with "a loss" the challenger takes the place at once). The task named only
     an unanswered challenge; a player who could always decline would never have to defend.
   - **Who sees a ladder**: anyone with a club role, and whoever acts for a current member (their own record, a player 16+, a child's as
     a full guardian). **A helper (pratnja) sees no ladder and acts for nobody on it** (PLAN §2.1 gives pratnja the schedule, RSVP,
     attendance and announcements). The task's "for a child, the guardians act and see everything": both full guardians do, the
     first to act wins.
   - **One live challenge per player** (as challenger or challenged), so the order cannot change under an open challenge.
   - **The days** are Zagreb's, the last one inclusive: a challenge made on the 22nd with 7 days to answer may be answered until the
     29th; it expires at the daily step of the 30th. The 48 hours of a result are checked every hour.
   - **The times**: Prihvaćam needs one to three times, later than now and by the last day to play; the challenger picks one (with a
     single time it is picked). Either side may then book the court, and **the opponent is let onto the booking** even when the club's
     list is closed or the opponent is another family's child (only for that challenge).
   - **The result** is typed from the challenger's side (6:4 6:3 = the challenger won); either side, or the board, enters it, the
     OTHER side confirms. A dispute goes to the president and the secretary (alert and push), who decide: the result stands, a
     corrected result, or the match is void. The coach reads the ladders in "Klub" and the console but decides nothing.
   - **The board cannot put a member on a ladder** (a member joins themselves, a guardian a child); the demo's four players without
     an account were put on in SQL.
   - **On an erase**: the player becomes "Bivši korisnik" and comes off the places (the rest move up one, logged as `erase`), their
     live challenges are void (nobody moves), a dispute's reason they wrote is blanked; the names of who entered, confirmed, decided
     or moved become "Bivši korisnik". A person's places, challenges, results and moves are in their data export.
   - **The rehearsal**: the new step is R27 "Rang-lista i izazovi" (NK Proba's "Juniori do 14" for U11, Luka and Filip, the
     challenge, two times, the court, 6:4 6:3 confirmed, the moves, a hand move audited, no conversation), before "Na kraju", now R28.
6. **Not done, as the plan says**: doubles, a ladder across clubs, points, tournaments (task 74 reads `MatchResults`).

## 65. Club tournaments (task 74): what you do

The last of the racket tasks (`docs/PLAN.md` §4.21, new; §4.17 step 6, §4.20, §6, §7, §11). The president or the secretary run a
tournament in the console (› **Turniri**): a name, a racket section, the days, a match's minutes on the court; its events (singles or
doubles, who may enter by groups and the date of birth, the largest field, the entry deadline, the entry fee or none, a knockout, a
round robin, or groups then a knockout); **Objavi turnir**. Members enter in the app ("Moje" › Izbornik › **Turniri** › **Prijavi
se**: themselves, or their child as a full guardian, never a helper; a doubles partner confirms), the board adds members and guests
by name, seeds them from the ladder or by hand, closes the entries and makes **the draw** (the API's, with its random seed kept; again
until the first result), puts each match on **a court and a time** (the match holds the court; members' bookings in the way are
offered for cancelling), and the results go in with task 73's form: one side enters, the other confirms within 48 hours or disputes
it; the board or a coach enters one from the court side ("Klub" › Izbornik › **Turniri**) that holds at once. The winner moves on by
itself, a group's table counts wins, then sets, then games. **The PDFs of the draw and of the order of play** are in the console.
**Names only in the app and the console, never on the site; no chat.** **DB version 26** (`api/mysql/transform/ver25_to_ver26.sql`).
What changed: `CHANGELOG.md` › "Task 74".

1. **Bring `naTerenu_code` to 26** (agenda step 5; first 21–25, items 60.1–64.1, if it is not there yet; the local API stopped across
   the two steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver25_to_ver26.sql    # -> "database version now 26"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   Six new tables (`Tournaments`, `TournamentEvents`, `TournamentEventGroups`, `TournamentEntries`, `TournamentDraws`,
   `TournamentMatches`), one column (`CourtBlocks.TournamentMatchID`, the block a match holds) and two enums widened
   (`MatchResults.Context` 'tournament', the six alerts `tournament_*`). Nothing existing changes. Tried on a throwaway MySQL: today's
   `tables/` without the tournaments (the DB 25 schema, 160 tables and views), then the transform twice = a fresh build of today's
   `tables/` (166, `mysqldump --no-data` the same; the second run changed nothing).
2. **No tournament is added to `naTerenu_code`** (the demo's comes only with a fresh demo seed: TK Primjer's "Zimski klupski turnir"
   at least 9 days ahead, "Muški singl" drawn -- Ivan and Marko seeded from the ladder, Petar and Boris -- with its first round on
   Teren 3 and one result entered by the coach, and "Juniori do 12" open for Mia, 5,00 EUR). To try it in your own database: a club
   with a Tenis section (item 60.2) and a few members; console › **Turniri** › **Novi turnir**.
3. **Try it**: `UPUTE.md` §6 "Zadatak 74" (enter, see the draw, my match, a result). The app's part is JavaScript only (**the
   fingerprints are the same as before**: iOS `8cb621c3…`, Android `41cf9a0b…`): it can go over the air, **after the API**. Through
   the API on a throwaway database: `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask74.sh` (52 checks:
   6 entries and 2 seeds, the seeds' byes, the first round on Teren 1 and 2 on Saturday at 9 holding them, the confirmed results
   filling the semi-finals, the draw's PDF read back; it refuses to run on `naTerenu_code`).
4. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped (`api/ORDERTODO.md`'s
   ladder has the line). The hourly step `tournament-confirm` (a side's result confirms itself after 48 hours) starts by itself
   with the jobs worker.
5. **Choices made for you, easy to change**:
   - **The feature `tournaments` is on by default** for a club with a racket sport (as the other five); the president switches it
     off in Postavke kluba › Moduli.
   - **Who runs it**: the president and the secretary (the tournament, its events, entries, seeds, the draw, the order of play, a
     disputed result). **The court side** -- the board or a coach -- enters a result that holds at once (and replaces a waiting or a
     disputed one). The treasurer reads it in the console. "Klub" › Turniri in the app shows the day's order of play per court and
     enters results; the setup, the draw and the order of play are the console's.
   - **The entry fee** is one charge per member player (in doubles each partner pays it), income type `event_fee`, its slip, due in
     8 days; **a guest pays nothing through the app** (no account, no charge). A fee changed later holds for new entries only.
   - **Withdrawing**: a player's adult while the entries are open (the fee goes back); the board with a reason until the draw (the fee
     back while the entries are open, after that only with "Vrati kotizaciju"); **after the draw nobody withdraws**: the board enters a
     walkover, so the bracket stays as drawn.
   - **The doubles partner**: from the member's own family, or any adult who may play while the club shows its members' list
     (Postavke kluba, task 08); the partner's adults confirm (Igram u paru · Ne mogu). A pair the board enters, a guest partner, or a
     parent entering two of their own children is entered at once.
   - **Seeds**: at most half the field; from a ladder only for singles (the entered members in the ladder's order); placed as the ITF
     places them (1 and 2 at the ends, 3–4 in the other quarters, 5–8 in the eighths, each tier drawn among its places); **the byes go
     to the top seeds**. "Muški singl" or "Juniori do 12" check only the groups and the date of birth: **the app does not check a
     player's sex** (the name is the board's promise; tell me if it should).
   - **Groups then a knockout**: the entries spread over the groups (the seeds first, one to a group); **Ždrijeb završnice** is the
     board's button once every group match is played (a group's first against another group's second). A table orders by wins, then
     the set difference, then the game difference, then the draw's order (no head-to-head).
   - **A booking in the way**: cancelled only when the board says so, with the reason "Teren je potreban za meč turnira kluba.", the
     court fee waived, the booker told. A club event, a lesson or another block on the court refuses the time.
   - **The PDFs** are in Croatian (for the notice board), downloaded in the console; the API lets any member who sees the event read
     them, the app does not offer them.
   - **On an erase**: the draw and its results stay the club's (who played whom), the erased player's entries become "Bivši korisnik"
     without the member record; a doubles entry waiting for them as the partner is declined; what they entered, drew or scheduled for
     others keeps "Bivši korisnik". A person's entries and matches are in their data export.
   - **The rehearsal**: the new step is R28 "Turnir kluba" (NK Proba's "Proljetni turnir" with "Juniori do 12": Luka seeded from R27's
     ladder with the bye, Filip against a guest on Teren 1, the coach's result from the court side, the final entered by the mother and
     confirmed by Filip's father, the draw's PDF, no name on the site, no conversation), before "Na kraju", now R29.
6. **Not done, as the plan says** (what is left for racket clubs after tasks 69–74): the public draw on the site, Americano and
   Mexicano for padel, results from tournamentsoftware for HTS tournaments, the entry fee and court prices paid by card (Phase 2),
   the public booking link (Phase 5), doubles on the ladder, a ladder or a tournament across clubs.

## 66. The clubs' console on its own address: the server's side (tasks 75, 76): what you do

Task 75 split the console into two builds of one source: **klub** (`klub.naterenu.app`, dev `klub.dev.naterenu.app`) for a
club's board and **admin** (`admin.naterenu.app`) for us. Task 76 wrote the server's side and the site's link; **none of it is
on the box yet**. What changed: `CHANGELOG.md` › "Task 76" and "Task 75".

1. **On the box, in this order**: `api/docs/RUNBOOK-environments.md` **§4b "Adding klub to a running box"**, every step a block
   to paste with its expected output: (1) the two A records in Route 53 (CloudShell), (2) the two vhosts (`noindex`, an existing
   file never overwritten), (3) the certificate `naterenu.app` expanded to eleven names, the nine old ones checked first, (4)
   klub's first dev deploy (`TARGET=dev bash bin/exportSrvToAWSgen.sh --klub` on the laptop, the three scripts lifted out of the
   archive on the box, `bash bin/deploySrvVersion.sh --klub …`), (5) the release (the API with klub's CORS and links, both
   consoles, the site, the web app; since tasks 77–84 with the transforms 27–34), (6) the read-only check and its table, (7) last the phone's update
   (`PUBLISHNEWdev.md` B). Until (5) the board works at `admin.dev.naterenu.app` as today.
2. **The archives**: `api/bin/exportVersionToAWSgen.sh` ships five (`api_`, `srv_`, `klub_`, `web_`, `appweb_`; `SKIP_KLUB=1`
   leaves klub out). `app/bin/exportSrvToAWSgen.sh --klub` builds and ships klub alone. Every console archive carries `TARGET` and
   `CONSOLE` (staff | klub) and `bin/checkSrvBundle.sh`, which the export AND the deploy run on the bundle: its own environment's
   API and no other's, its build's mark (`naterenu-console:klub` / `:staff` in the bundle, `data-console` on the page) and, for
   klub, none of our admin's routes. The deploy refuses the other console's archive, a docroot of the other console, the other
   environment's archive, and an archive made before task 76 (no `CONSOLE`); rollbacks are unaffected (each console has its own
   backups, `srvbackups/` and `klubbackups/`).
3. **The site**: "Prijava za upravu kluba" in the header and the footer opens klub (dev's site → `klub.dev.naterenu.app`, prod's →
   `klub.naterenu.app`; locally the klub console on 5975, from the preview 4976). No link to our admin's console anywhere public.
4. **Choices made for you, easy to change**: one deploy script with `--klub` (not a copy); both consoles `noindex`; the
   certificate stays ONE lineage with eleven names (not a second certificate); prod's klub vhost and certificate come now, its
   first deploy with prod's first deploy; `api/bin/uptimeCheck.sh` unchanged (it watches the API and the web app, no console);
   `docs/legal/` unchanged (the DPA draft names no console address), so no legal version was raised.

## 67. One payment for several children, instalments and credits (task 77): what you do

PLAN §7 Phase 2's first money task, built before card payments (`docs/PLAN.md` §4.22, new; notes in §4.3, §4.5, §4.14; §6, §7,
§11): **slips, the bank and cash only, no card**. A parent makes **one slip for open charges of several children** in one club
(the app's Članarine › **Zajednička uplatnica**: one amount, one reference `HR01 0-<YYYYMM>-<No><K>`, one barcode; each charge keeps
its own reference). The statement's line with that reference **closes its charges with no click** when the amount is exact; a smaller
amount is spread oldest due first, a larger one leaves a credit, and the treasurer sees the split per child before **Prihvati
obiteljsku uplatu**. The treasurer or the president **splits a charge into 2–12 instalments** with dates that add up to the cent
(reminders and debts follow the parts); a payer may **ask for instalments** (Članarine › child › Više › **Plaćanje na rate**), the club
decides. **Credits**: from an overpayment or a charge cancelled into the credit (**Otkaži u pretplatu**); used on the next charge,
**paid back** (cash = an isplatnica in Blagajna; bank = the order prepared with its barcode, **never sent**: paid when the
statement's outgoing line arrives) or **moved to a brother or sister** only with a common payer's agreement (who, how, when: logged
and audited). **Family cash** (Klub › member › Naplati gotovinu › **Naplata za cijelu obitelj**, and the console's card): one entry,
one confirmation. **DB version 27** (`api/mysql/transform/ver26_to_ver27.sql`). What changed: `CHANGELOG.md` › "Task 77".

1. **Bring `naTerenu_code` to 27** (agenda step 5; first 21–26, items 60.1–65.1, if it is not there yet; the local API stopped
   across the two steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver26_to_ver27.sql    # -> "database version now 27"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   Six new tables (`FamilySlips`, `FamilySlipCharges`, `PaymentGroups`, `InstalmentRequests`, `CreditRefunds`, `CreditTransfers`),
   the charges' instalment columns and kinds `refund` / `transfer_out` / `transfer_in`, `Payments.GroupID` (the transaction's unique
   key now also by member), the statement lines' family columns, `TreasuryEntries.Source` `refund`, the treasury type `out` `refund`
   ("Povrat preplate članu"), the alerts `instalment_asked` / `instalment_decided`, and the views `MemberCredits`, `MemberLedger`,
   `SlipCharges` replaced. Nothing existing changes meaning. Tried on a throwaway MySQL (2026-12-27): HEAD's `tables/` (DB 26, 166
   tables and views), then the transform twice = a fresh build of today's `tables/` (172, `mysqldump --no-data` the same; the second
   run changed nothing).
2. **Nothing is added to `naTerenu_code`** (no demo data for this task). To try it: a parent of **two children in one club** with
   open charges that have a reference (in the console add a second child with the same parent's contact as the payer, issue a charge
   to both: Članarine › Obračun or the card's Novo terećenje), and the club's bank account (Postavke kluba › Žiro računi).
3. **Try it**: `UPUTE.md` §6 "Zadatak 77". The app's part is JavaScript only (**the fingerprints are the same as before**: iOS
   `1a68b1d9…`, Android `3ff16135…`): it can go over the air, **after the API** (an older app keeps working on the new API: it simply
   has no family row). The whole story runs in the rehearsal's new **R29** "Obitelj: zajednička uplatnica, rate, pretplata"
   (`bash api/bin/rehearsal.sh`; "Na kraju" is now R30).
4. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped (`api/ORDERTODO.md`'s
   ladder has the line). Then the API, both consoles (the screens are new in klub's: Članarine › **Zahtjevi za rate**, **Pretplate**, the
   card's **Plaćanje na rate**, **Otkaži u pretplatu**, **Povrat pretplate**, **Prijenos pretplate bratu ili sestri**, **Naplata za
   cijelu obitelj**; Izvadci › **Prihvati obiteljsku uplatu**, the outgoing line's **Povrat pretplate…**), the web app, last the phone's
   update (`PUBLISHNEWdev.md` B).
5. **Ask the accountant**: `docs/ACCOUNTANT-questions.md` **section I** (questions 29–33: a refund as an expense or less income, the
   isplatnica as its document, the transfer between siblings, one entry for a family payment, a credit of a member who left). Until
   the answer the refund is the expense type **"Povrat preplate članu"** (`api/mysql/defaultData/treasuryTypes.sql`, row `refund`): the
   answer changes only that row (and the books' column it falls in).
6. **Choices made for you, easy to change**:
   - **The family slip** takes 2–30 open charges with a reference, of one club, that the asker pays for (own, a full guardian, a named
     payer); its reference is member number 0 (never a member) with the slip's number from 10000 in the club. A charge paid, changed or
     cancelled alone makes the slip "changed": the app says which and offers **Napravi novu uplatnicu**. Two charges of one child may
     share a slip too. The row shows on Članarine only when one club has two or more open charges on the list.
   - **The order of spreading** a smaller amount: the oldest due date first, then the charge's number. **The credit of a larger
     amount** goes to the member the treasurer picks, by default the one of the slip's oldest charge.
   - **Instalments add up to the charge's full amount**; what was already paid moves onto the first parts; the split charge is closed
     as "Podijeljeno na N rata"; parts are plan numbers 9000–9999 of their period. Only a plan's fee or an opening debt is split (not a
     court, a lesson or an entry fee, nor a part again). A payer's request sits under the child's Članarine › Više › Plaćanje na rate;
     its alert `instalment_asked` (to the treasurer and the president) opens nothing in the app (they decide in the console).
   - **Cancel into the credit**: what was paid of the charge (or of all its parts) becomes the member's credit; the parts are cancelled
     with it.
   - **A bank refund** is linked to the statement's outgoing line by itself when exactly one prepared refund has the same amount (and
     the same IBAN, when both have one); otherwise **Povrat pretplate…** on the outgoing line in Izvadci. A cash refund is an
     isplatnica at once. Never more than the credit.
   - **A transfer to a sibling**: the same club and a common payer; who agreed (a common payer), how (osobno, telefonom, e-poštom,
     porukom) and when are kept and audited.
   - **The family cash confirmation** (and the family payment's PDF) is for **a payer of every child on it**, and its mail goes only to
     them: a parent who pays for one child only sees each child's own payment line, not the family's confirmation.
   - **The word**: "pretplata" in the app and the console (the word they already used for a credit), "preplata" only in the treasury type's
     name, which the accountant's answer may change.
   - **The club's export** has two new files at its end (`povrati-preplata`, `prijenosi-preplata`), so no earlier file's number moved.
7. **Not done, as the plan says**: card payments and refunds by card (Phase 2, tasks 28–29 of PLAN §11), sending money from the
   app (never), automatic sibling discounts, a credit moved between clubs, interest or a fee on instalments.

## 68. The membership card, QR check-in and attendance with no signal (task 78): what you do

PLAN §7 Phase 2's "QR membership card, QR check-in, real offline attendance" (`docs/PLAN.md` §4.23, new; notes in §1.6, §4.8, §6, §7, §9
question 30, §11 row 34). A member and a parent have ☰ › **Članska iskaznica** in the app: the card with a QR code that changes every
30 seconds (a screenshot stops working in about two and a half minutes; the code names only the card's random ref: no name, no OIB, no
health data), opening with no signal ("Osvježeno prije N min"). For a child without a phone a **printed card** ("Luka P.", the club, a
fixed code; printing again cancels the old one), from the app or the console's member page. The coach's sheet has **Skeniraj
iskaznice**: card after card without a tap, a big yes / no with a vibration, each yes a tap on the sheet; the fee only as a small word
for those who see it on the roster. **Danas keeps today's sheets and their card lists on the phone**, so the sheet and the scan work with
no signal and are sent once; when two coaches mark one child the later mark wins and both are in the log. **DB version 28**
(`api/mysql/transform/ver27_to_ver28.sql`). What changed: `CHANGELOG.md` › "Task 78".

1. **Bring `naTerenu_code` to 28** (agenda step 5; first 27, item 67.1, if it is not there yet; the local API stopped across the two
   steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver27_to_ver28.sql    # -> "database version now 28"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   One new table (`MemberCards`), `Attendance.Via` / `ScanMark`, `AttendanceChanges.Outcome` / `Via` / `PrevByUserID` / `PrevByName` /
   `PrevMarkedAt`, each with a default that is what every older row was (a tap, changed). Nothing existing changes meaning. The cards
   need the field key (`FIELD_ENCRYPTION_KEY` in `api/.env`, which the code profile has since task 02): without it the API answers
   117516 and makes no card.
2. **Nothing is added to `naTerenu_code`** (no demo data: a card is made the first time its holder opens Članska iskaznica).
3. **Try it**: `UPUTE.md` §6 "Zadatak 78" (two devices: the parent's card on one, the coach's phone scanning). The app's part is
   JavaScript only, with two pure-JS packages (`qrcode`, `@noble/hashes`): **the fingerprints are the same as before** (iOS `1a68b1d9…`,
   Android `3ff16135…`), so it can go over the air, **after the API** (an older app keeps working: it sends no `Via` and reads none).
   The whole story runs in the rehearsal's new **R30** "Članska iskaznica i dolazak skeniranjem" (`bash api/bin/rehearsal.sh`; "Na
   kraju" is now R31).
4. **The dev server**: the same transform at the next deploy, before the procedures and with the API stopped (`api/ORDERTODO.md`'s
   ladder has the line). Then the API, both consoles (klub's member page has the new **Članska iskaznica** panel), the web app, last
   the phone's update (`PUBLISHNEWdev.md` B).
5. **Decide: a sound at check-in.** The task asked for "a sound"; there is none, because a sound needs a native module (`expo-audio`)
   and so a new store build (the fingerprint changes; the task allowed no new native module). Until then the yes / no is a vibration
   (short, two short, long) and the big words, which VoiceOver / TalkBack read at once. If you want the sound: `pnpm add expo-audio` in
   `app/src/naTerenuApp`, two short sounds in `assets/`, `signal()` in `components/CardScanner.tsx` plays them, then a new version and
   build (`~/_mycode/_docs/BUILD-SCHEMA.md` §3). PLAN §9 question 30.
6. **At the next store build** (not before: it changes the fingerprint), the camera's permission text in `app/src/naTerenuApp/app.json`
   (both `cameraPermission` lines) could name the cards too: today it says "…za skeniranje QR koda s pisma kluba i kada sami snimate
   sliku profila." Suggested: "Na Terenu koristi kameru za skeniranje QR koda s pisma kluba i članskih iskaznica na treningu te kada
   sami snimate sliku." The app's own page before the camera already says it ("Kamera se koristi za skeniranje članskih iskaznica na
   treningu.").
7. **Choices made for you, easy to change**:
   - **The code's window**: 30 seconds; a code is taken from four windows back to two ahead (`api/src/modules/core/cards/cardRules.ts`
     `PAST_WINDOWS`, `FUTURE_WINDOWS`, the app's twin `utils/cardCode.ts`). Shorter makes a screenshot die sooner but punishes a
     coach's phone whose clock is off.
   - **A MAC with the card's own key, not a public-key signature**: the check is the coach's alone and the QR stays small. The
     coach's phone gets the keys of the sheet's members only (the list it may take), the holder's phone its own cards' keys.
   - **The photo stays on the holder's phone** (never sent, the club keeps none): so no consent purpose and no storage.
   - **The fee on the check-in list** is the roster's: a coach the state of their own groups' members, the president and the
     secretary "duguje / ne duguje"; never an amount, never in the big answer or the vibration.
   - **Offline**: Danas, opened with a signal, keeps today's sheets (up to six) and their card lists; a list opened 4 hours ago is
     still used (it says how old it is). A card cancelled after the coach's list was read is still taken until the list is read again.
   - **Two coaches**: the later tap wins by when it was tapped (not when it arrived); the one that lost is in Promjene evidencije, once,
     with both names. In the rehearsal the "second coach" is the secretary (the board may take any sheet).
   - **A printed card** names "Luka P." (first name, surname's first letter), the club, the groups, the season and its number; it is
     printed by own / full guardians and the board, never by a helper. A member who left gets no new card (118188).
   - **No scanner on the web build** (the sheet is ticked by hand there); no screen brightness while the code shows.
8. **Not done, as the plan says**: the sound (5), tickets and gates (Phase 4), a card shown at another club, the keys in the keychain.

## 69. Matches, squads, lineups and statistics (task 79): what you do

PLAN §7 Phase 3's "Matches: fixtures and results, squads and lineups with the medical block, live score, player stats" (`docs/PLAN.md`
§4.24, new; notes in §4.7, §4.11, §4.17, §6, §7, §9 question 31, §11 row 45). In a club with a team sport (football, futsal, handball,
basketball, volleyball, water polo, or another team sport as a plain list) an event of the kind Utakmica has **Termin › Utakmica**:
- home / away, the competition and the periods;
- **Sastav** from those who answered "Dolazim", with no place for a player whose certificate is expired or missing on the day;
- **Pošalji poziv** with the gathering time;
- **Postava** by sport, shown to the players when the coach says;
- **Zapisnik uživo** (goals, cards, substitutions, periods, Poništi; one person at a time; it works with no signal);
- Rezultat rukom and **Podijeli izvještaj** (a child named only with the `results_names` consent, else the shirt number).

"Klub" ☰ › **Utakmice** and the console's **Utakmice** have the season (appearances, minutes, goals, cards; for children under 12 no
ranking and no goals by name), the CSV, the season's fixtures from a CSV, and the age limit. Results are entered by hand; COMET comes
later. **DB version 29** (`api/mysql/transform/ver28_to_ver29.sql`). What changed: `CHANGELOG.md` › "Task 79".

1. **Bring `naTerenu_code` to 29** (agenda step 5; first 27 and 28, items 67.1 and 68.1, if they are not there yet; the local API
   stopped across the steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver28_to_ver29.sql    # -> "database version now 29"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   It only adds:
   - three tables (`TeamMatches`, `TeamMatchPlayers`, `TeamMatchEvents`);
   - `Clubs.MatchStatsMinAge` (12);
   - the alert types `match_called` and `match_result`;
   - the sensitive-data log's context `squad`.

   Nothing existing changes meaning: an old match stays a plain event until a coach opens its Utakmica.
2. **Nothing is added to `naTerenu_code`.** The demo's two U11 matches (`mysql/defaultData/demoMatches.sql`) come only with a fresh
   seed on a throwaway database, and `naTerenu_code` is never re-seeded. To try it on your own accounts, a coach makes an event of the
   kind Utakmica (`UPUTE.md` §6 "Zadatak 79" says how).
3. **Try it**: `UPUTE.md` §6 "Zadatak 79" (the coach's phone for the squad and the taps, a parent's phone or the web app for the live
   score, the console for the import and the season). The app's part is JavaScript only, with no new package: **the fingerprints are
   the same as before** (iOS `1a68b1d9…`, Android `3ff16135…`), so it can go over the air, **after the API** (an older app sees a match
   as the plain event it was). The whole story runs in the rehearsal's new **R31** "Utakmica momčadi" (`bash api/bin/rehearsal.sh`; "Na
   kraju" is now R32).
4. **The dev server**: the same transform at the next deploy, before the procedures (`api/ORDERTODO.md`'s ladder has the line). Then
   the API, both consoles (klub's menu has the new **Utakmice**), the web app, and last the phone's update (`PUBLISHNEWdev.md` B).
5. **Decide: the age limit** (PLAN §9 question 31). Built as the plan recommends:
   - under **12** no ranking and no goals per child shown to other families or published;
   - a club can only raise the limit (12–18, Utakmice › Dobna granica in the console, the president or the secretary);
   - a family always sees its own child's goals.

   To change the default: `STATS_MIN_AGE_DEFAULT` in `api/src/modules/core/teamMatches/teamMatchRules.ts`, the default of
   `Clubs.MatchStatsMinAge` (a transform), and the texts that say "12".
6. **Ask the lawyer**: `api/docs/DATA-rights.md` question 10 asks whether a match squad's rows may stay with the club's season record
   after the member left and the guardian erased their account, and for how long. Also: is the `results_names` consent the right
   basis for naming a child in the shared report?
7. **Choices made for you, easy to change**:
   - **The medical block on every team sport** (`medicalBlock` in `teamMatchRules.ts`: the six and the plain list): a certificate
     expired or missing on the match day keeps the player out of the squad; one running out is still valid.
   - **Who picks**: the president, the secretary and a coach of the event's groups. **Who taps**: those, plus a team manager of the
     group. **One scorer at a time**: the first tap claims the match, another phone is refused until it takes over (Preuzmi zapisnik).
   - **The sizes by sport**:
     - the squad: football 23, futsal 14, handball 16, basketball 12, volleyball 14, water polo 15;
     - the starters and the positions: PLAN §4.24 step 3;
     - the shirt numbers: 1–99 (basketball from 0, water polo 1–15).
   - **The lineup's visibility**: by hand, at once, at the gathering time or at the start. A lineup shown before it is whole is refused.
   - **The call** goes as a push, or as a mail to whoever has no phone with the app. A player taken off after the call gets
     "Promjena sastava".
   - **A result typed by hand** (in the app or the console) wins over the taps until it is cleared ("Vrati na zapisnik").
   - **The fixtures CSV**:
     - the headers: Datum, Vrijeme, Protivnik, Domaćin (D / G / N), Mjesto, Natjecanje, Okupljanje, Trajanje, in Croatian or English,
       `;` or `,`, at most 200 lines;
     - a file with one wrong line makes nothing;
     - a line already in the calendar is skipped.
   - **The console's list** shows the last 180 and the next 220 days.
   - **Nothing of a match is on the site.**
8. **Not done, as the plan says**:
   - COMET (§11 row 46);
   - a player's own season page;
   - the lineup drawn on a pitch;
   - a match report PDF;
   - the federation's match sheet;
   - minutes from the substitutions in sports without a running clock.

## 70. Votes 1: the statute's rules, decision types and the voter roll (task 80): what you do

PLAN §7 Phase 3's first step, the §11 row 37 "Decision types and the voter roll" (`docs/PLAN.md` §4.25, new; notes in §2.3, §4.15,
§6, §7, §9 question 32). In the console, **Glasanja**:
- **Statut**: the president types the statute's voting rules (the bodies, who votes, the quorum, the majority per kind of decision,
  proxies, electronic votes, secret ballots, minors aged 14+, the fee rule), each rule with its article. Another board member
  confirms them or sends them back with a note. The bodies' members (the board, the supervisory board) are kept there too.
- **Raspiši glasanje**: Pregled shows the roll as it would freeze, writing nothing. Raspiši gives the vote its number in the year
  (1/2026), copies the rules, **freezes the roll** (every member with the right or the reason without it) and tells the members and
  the full guardians of minors.
- **One vote**: the roll's PDF, a correction per row with a reason (kept in the log), the members' objections (Prihvati / Odbij), and
  Otkaži glasanje with a reason.

Without the statute's article on electronic voting for that body, every screen, alert and paper says **"Savjetovanje, nije odluka
kluba"**. In the app, ☰ › Više › **Glasanja** shows, per member, "Imaš pravo glasa" or why not, **Prigovor na popis**, and **Privola za
glasanje** for a child aged 14–17 when the statute allows minors to vote. No ballots or count yet (row 38). The simple polls are as
they were. **DB version 30** (`api/mysql/transform/ver29_to_ver30.sql`). What changed: `CHANGELOG.md` › "Task 80".

1. **Bring `naTerenu_code` to 30** (agenda step 5; first 27, 28 and 29, items 67.1, 68.1 and 69.1, if they are not there yet; the
   local API stopped across the steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver29_to_ver30.sql    # -> "database version now 30"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   It only adds:
   - nine tables (`ClubStatutes`, `StatuteBodies`, `StatuteDecisionTypes`, `ClubBodyMembers`, `Votes`, `VoteCounters`, `VoteRoll`,
     `VoteRollChanges`, `VoteObjections`);
   - the alert types `vote_called`, `vote_objection`, `vote_objection_decided`, `vote_cancelled`;
   - the consent purpose `minor_vote`.

   Nothing existing changes meaning: a club has no statute rules and no votes until its president types them.
2. **Nothing is added to `naTerenu_code`.** The demo's statute and vote 1/<year> (`mysql/defaultData/demoVotes.sql`, NK Primjer) come
   only with a fresh seed on a throwaway database, and `naTerenu_code` is never re-seeded. To try it on your own accounts, a president
   types the rules (`UPUTE.md` §6 "Zadatak 80" says how).
3. **Try it**: `UPUTE.md` §6 "Zadatak 80" (the console for the statute, the call, the corrections and the objections; a parent's phone
   for Glasanja, the objection and the consent). The app's part is JavaScript only, with no new package: **the fingerprints are the
   same as before** (iOS `1a68b1d9…`, Android `3ff16135…`), so it can go over the air, **after the API** (an older app shows the four new
   alerts with the general words and opens nothing new). The whole story runs in the rehearsal's new **R32** "Glasanja" (`bash
   api/bin/rehearsal.sh`, 507 checks; "Na kraju" is now R33).
4. **The dev server**: the same transform at the next deploy, before the procedures (`api/ORDERTODO.md`'s ladder has the line). Then
   the API, both consoles (klub's menu has the new **Glasanja**), the web app, and last the phone's update (`PUBLISHNEWdev.md` B).
5. **Get the pilot club's statute.** No real statute has been seen: the demo's rules are made up, and the defaults are the app's
   proposals with their sources (Zakon o udrugama for the assembly's acts; HAVK Mladost's statute for the majorities; the secret
   ballot for an election), shown as "prijedlog aplikacije" wherever no article is typed. The pilot club's president types its own.
6. **Ask the lawyer** (PLAN §9 question 32, `api/docs/DATA-rights.md` question 11):
   - is a parent's tap on **Pristajem** (kept as a consent row, with its version and time, like every other consent) the "pisana
     suglasnost" a minor of 14+ needs to vote (Zakon o udrugama čl. 17(4))? Until the answer, the app says the consent text is a draft;
   - the consent text itself (`assets/i18n/app/*.json` `votes.consentLine` and the API's `minor_vote` text): a draft;
   - how long a frozen roll, its corrections and the objections stay with the club after a member left or a guardian erased the
     account (the erase clears the ids; the club's records keep the names).
7. **Choices made for you, easy to change**:
   - **Who does what**: the president types the rules; any other board member (the secretary, the treasurer) confirms or sends them
     back; the president or the secretary set the bodies' members, call, correct, decide objections and cancel; every board role
     reads. The console's Glasanja is in the menu for every board role (🏛).
   - **The roll's rules**: a member is on the roll of the assembly if their category is one the statute names, they are 18 (or 14–17
     with the statute's rule and a parent's consent on the call day; a parent votes for a child under 14 only where the statute says
     so), and the fee rule holds on the call day (`none`; `membership`: no membership fee due before that day still open; `any`: the
     member owes nothing due). A member who joined on the call day is on it. A board or a
     supervisory board vote's roll is that body's members.
   - **Objections and corrections**: until the vote starts; an objection is the member's own or, as a full guardian, for a minor;
     pratnja never.
   - **The menu**: the app's Glasanja sits in ☰ › Više beside Odluke (🗳️).
8. **Not done, as the plan says**: ballots, receipts, the count against the quorum and the majority and the result (§11 row 38);
   minutes, hybrid sessions, proxies' use and paper ballots (row 39); the statute clause generator (row 40).

## 71. Votes 2: binding votes -- the ballot, secrecy, the chain, the count, the register (task 81): what you do

PLAN §7 Phase 3's second step, the §11 row 38 "Binding votes" (`docs/PLAN.md` §4.26, new, with **"The limits"**; notes in §5.11, §6,
§7, §9 question 33). In the console, **Glasanja**: Raspiši now has **the proposals** (za / protiv / suzdržan, one of several, an
election of N), **the end** and the statute's **notice period** (Statut: "Rok za sazivanje" per body, with its article); a vote's page
has the **Glasanje** panel (files before the opening, the content's fingerprint, **Podsjeti**, after the end the result, who voted,
**Provjeri lanac zapisa**, **Upiši u knjigu odluka**). In the app, the vote's page has **Glasaj** (one proposal per screen, **Pošalji
glas** once, the receipt), and the result after the end. **DB version 31** (`api/mysql/transform/ver30_to_ver31.sql`). What changed:
`CHANGELOG.md` › "Task 81".

1. **Bring `naTerenu_code` to 31** (agenda step 5; first 27–30, items 67.1–70.1, if they are not there yet; the local API stopped
   across the steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver30_to_ver31.sql    # -> "database version now 31"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   It only adds:
   - seven tables (`VoteProposals`, `VoteOptions`, `VoteFiles`, `VoteCasts`, `VoteBallots`, `VoteSecretBallots`, `VoteChain`);
   - columns on `Votes` (the end, the notice, the opening and its fingerprint, the count, the reminders, the decision),
     `StatuteBodies` (the notice period) and `Decisions` (the vote, a consultation);
   - the alert types `vote_reminder`, `vote_result`.

   Nothing existing changes meaning: a vote called before (task 80) has no end and no proposals, keeps working as it did and takes no
   ballot (118263); a statute's notice period is 0 until the president types one.
2. **Nothing is added to `naTerenu_code`** (no demo rows: the rehearsal's R33 and `votes2.db.spec.ts` make their own on throwaway
   databases).
3. **Try it**: `UPUTE.md` §6 "Zadatak 81" (the console for the call, the files, Podsjeti, the chain and the register; two adult members'
   phones for Glasaj). The app's part is JavaScript only, with no new package: **the fingerprints are the same as before** (iOS
   `1a68b1d9…`, Android `3ff16135…`), so it can go over the air, **after the API** (an older app shows the two new alerts with the general
   words). The whole story runs in the rehearsal's new **R33** "Obvezujuće glasanje" (`bash api/bin/rehearsal.sh`, 555
   checks; "Na kraju" is now R34).
4. **The dev server**: the same transform at the next deploy, before the procedures (`api/ORDERTODO.md`'s ladder has the line). Then
   the API (it brings the minute job `votes-tick` and `bin/CheckVoteChain.js`), both consoles, the web app, and last the phone's update.
   On the box: `cd ~/naTerenu_dev && node running/bin/CheckVoteChain.js --all` checks every vote with a chain (exit 0 = clean; it
   reads the home's `.env`).
5. **Decide: MySQL's binary log on the box** (PLAN §4.26 "The limits", `api/docs/RUNBOOK-environments.md` §6). MySQL 8 keeps it by
   default for 30 days, and in it a secret vote's cast and its box rows are one transaction: whoever has root on the box could match
   them while it lasts. Read what the box has (the runbook's command), then choose: leave it (and say so to the clubs: the app says
   "aplikacija ih ne sprema zajedno i nitko u klubu ne može ih povezati", never more), shorten `binlog_expire_logs_seconds`, or switch
   it off (`skip-log-bin`: the other apps on the box lose a recovery to a point in time). Nothing in the code waits for it.
6. **Ask the lawyer** (PLAN §9 question 33, `api/docs/DATA-rights.md` question 12): is a secret vote kept this way (the box apart from
   who voted, the server's administrator trusted) enough for a statute's "tajno glasanje", or should a club keep secret elections on
   paper (row 39)? How long do `VoteCasts`, a public vote's `VoteBallots` and the chain stay after a member left or erased the account
   (the erase clears the ids; the names stay)?
7. **Choices made for you, easy to change**:
   - **Times**: the end more than an hour after the start and at most 30 days after it; the notice period 0–90 days per body (0 = none
     until the president types the statute's); the files (PDF or pictures, ≤ 10) only before the opening.
   - **Secrecy**: the type's rule from the statute decides; **fewer than 5** with the right to vote is warned as a small group
     (`MIN_SECRET`, `voteRules.ts`); a secret vote shows who voted (names) after the end, never what.
   - **Reminders**: the president or the secretary, at most once in 6 hours; one automatic reminder in the last 24 hours once half the
     time has gone; only to those with the right who have not voted.
   - **The register**: the president or the secretary, by hand after the count (Upiši u knjigu odluka), never by itself.
   - **The receipt**: 12 hex characters, shown once on the phone and kept on the vote's page; the counted receipts are listed after the
     end.
8. **Not done, as the plan says**: minutes, hybrid sessions, proxies, paper ballots and a re-ballot (row 39: task 82, item 72); the
   statute clause generator (row 40).

## 72. Votes 3: the session in the room and online, rounds, paper, proxies, the minutes (task 82): what you do

PLAN §7 Phase 3's third step, the §11 row 39 "Minutes, hybrid assembly, proxies" (`docs/PLAN.md` §4.27, new; notes in §6, §7, §9
question 34). In the console, **Glasanja › Sazovi sjednicu** (the agenda, online only where the statute allows it) and **the session's
desk**: the officers, Otvori sjednicu, presence by the card's code or by hand, proxies with the signed paper, the quorum live, Čekaj
sniženi kvorum, Odgodi sjednicu, Otvori glasanje (and the repeat for a tie), the paper (a ballot typed by two people, a secret round's
totals), Papir je gotov, Završi sjednicu, Zapisnik (the draft, the PDF, the scan, Zaključaj) and what goes to the county office with
Predano. The statute's screen takes each body's online rule, tie rule and wait. In the app, the session's page (Glasanja › the
session): the agenda, Pridruži se na daljinu, the rounds' Glasaj, Povuci punomoć. **DB version 32**
(`api/mysql/transform/ver31_to_ver32.sql`). What changed: `CHANGELOG.md` › "Task 82".

1. **Bring `naTerenu_code` to 32** (agenda step 5; first 27–31, items 67.1–71.1, if they are not there yet; the local API stopped
   across the steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver31_to_ver32.sql    # -> "database version now 32"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   It only adds:
   - nine tables (`Assemblies`, `AssemblyItems`, `AssemblyAttendance`, `AssemblyProxies`, `AssemblyRounds`, `AssemblyRoundVoters`,
     `AssemblyPaperEntries`, `AssemblyMinutes`, `AssemblyFilings`);
   - columns on `Votes` (`Mode`, `ParentVoteID`, `ItemSeq`, `RoundNo`; the status `postponed`), `VoteCasts.CastAs` (+ `proxy`, `paper`)
     and `StatuteBodies` (online, the tie rule, the wait, each with its article);
   - the alert type `session_round`.

   Nothing existing changes meaning: every vote so far is `Mode 'vote'` and works as before; a statute's body takes no part online,
   repeats no tie and waits for no quorum until the president types it and another board member confirms.
2. **Nothing is added to `naTerenu_code` by the transform.** A fresh demo database (`bin/seedDemo.sh`, never on `naTerenu_code`) has NK
   Primjer's session 2/<year> (`defaultData/demoAssemblies.sql`); the rehearsal's R34 and `assemblies.db.spec.ts` make their own on
   throwaway databases.
3. **Try it**: `UPUTE.md` §6 "Zadatak 82" (the console for the call and the desk; your phone as a member present by the card, a proxy's
   holder and online; a second member's phone for the proxy given and withdrawn). The app's part is JavaScript only, with no new package:
   **the fingerprints are the same as before** (iOS `1a68b1d9…`, Android `3ff16135…`), so it can go over the air, **after the API** (an
   older app shows a session and its rounds as votes, and the alert `session_round` with the general words). The whole story runs in the
   rehearsal's new **R34** "Sjednica skupštine" (`bash api/bin/rehearsal.sh`, 651 checks; "Na kraju" is now R35).
4. **The dev server**: the same transform at the next deploy, before the procedures (`api/ORDERTODO.md`'s ladder has the line). Then the
   API, both consoles, the web app, and last the phone's update. `node running/bin/CheckVoteChain.js --all` checks the sessions and their
   rounds too.
5. **Ask the lawyer** (PLAN §9 question 34, `api/docs/DATA-rights.md` question 13): is a session partly online, with the votes counted
   by the app, valid for a statute that only says "sjednica" (or must its article name it, as the app asks)? Is a scanned signed proxy
   enough, and may a member's own tap withdraw it? How long are the proxies' papers, the presence and the paper entries kept, and may the
   minutes' list of those present carry member numbers? Until then the app keeps everything with the club's record (the erase clears the
   ids, the names stay).
6. **Read the county office's list** (PLAN §4.27 step 10): the regular assembly's minutes go to the county's office that keeps the
   register of associations (Zakon o udrugama čl. 19. st. 1. podst. 4., no deadline in the law); a change of the statute and of the
   persons authorised to represent within 60 days (čl. 27). The app sends nothing; the board marks each one handed in.
7. **Choices made for you, easy to change** (`api/src/modules/core/votes/voteSession.ts`, the procs in `mysql/proc/Assemblies/`):
   - **Rounds**: 1–30 minutes (3 by default), one open at a time, **at most 3 rounds** of an item (`MAX_ROUNDS`); the voters of a round
     frozen at its opening (someone who comes in during it votes from the next one).
   - **The tie**: the statute's rule (not adopted, repeated, or the chair's vote in a public round; a secret one is repeated instead).
   - **The wait for a quorum**: 0–240 minutes with the statute's lower quorum, once per session; a session that voted is ended, not
     postponed; a repeated session's agenda is typed anew.
   - **Paper**: a public round's ballot and a secret round's totals each need a second person of the desk; a secret round's paper is never
     typed ballot by ballot.
   - **The desk**: the president, the secretary, the session's chair and recorder; the treasurer reads. The console reads the desk's page
     every 5 s while it is open.
   - **The card at the desk**: the console takes the code typed or from a scanner into the field (no camera in the console).
   - **The filings**: 60 days from the session's day (`FILING_DAYS`).
   - **The session's notice**: "Glasanje na sjednici: … odlučuje na sjednici; prisutni glasaju na mobitelu ili na papiru." (a session is
     the body's own meeting, so it is binding whatever the statute says of electronic voting).
8. **Not done, as the plan says**: a fully virtual session with video and identification, the statute clause generator (row 40), filings
   sent electronically, a proxy for some items only.

## 73. Volunteers: actions, the age rule, the contract, hours, costs, the confirmation, the yearly report (task 83): what you do

PLAN §7 Phase 3's "volunteers", the §11 row 43 (`docs/PLAN.md` §4.28, new; notes in §2.3, §2.5, §4.13, §4.14, §4.16, §6, §7, §9
question 35). In the console, **Volonteri**: the actions (Nova akcija with what the law asks of each: long-term, with children, abroad,
higher risk, educational), the people (accept or decline, a person from outside, the parent's paper consent), the contract's PDF and the
signed scan, the hours (entered, or confirmed on the club's paper), a cost paid back from Blagajna, the confirmations, and **Godišnje
izvješće** (the numbers to copy into the ministry's form and a CSV). In the app, **☰ › Više › Volontiranje**: the open actions,
Prijavi se (for me or my child), Privola za volontiranje (a minor's parent), Točno / Nije točno on the hours, Trebam potvrdu; the
action's leader accepts and enters hours on the action's page. **DB version 33** (`api/mysql/transform/ver32_to_ver33.sql`). What
changed: `CHANGELOG.md` › "Task 83".

1. **Bring `naTerenu_code` to 33** (agenda step 5; first 27–32, items 67.1–72.1, if they are not there yet; the local API stopped
   across the steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver32_to_ver33.sql    # -> "database version now 33"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   It only adds: seven tables (`VolunteerActions`, `Volunteers`, `VolunteerSignups`, `VolunteerHours`, `VolunteerCosts`,
   `VolunteerConfirmations`, `VolunteerReminders`), six alert types (`volunteer_signup`, `volunteer_decided`, `volunteer_hours`,
   `volunteer_confirmation`, `volunteer_report`, `volunteer_cancelled`), the consent purpose `volunteering` and the treasury's expense
   type `volunteer` (Naknada troškova volontera). Nothing existing changes meaning; a club has no volunteers until its board makes an
   action. Three procs changed (`BackgroundStatusFill`: the president's list says "volunteer" for someone on an action with children;
   `ChildWorkBanCreate`: a ban takes them off such actions; `MemberConsentSet`: the new purpose).
2. **Nothing is added to `naTerenu_code` by the transform.** A fresh demo database (`bin/seedDemo.sh`, never on `naTerenu_code`) has NK
   Primjer's two actions with Dino's and Ana Horvat's hours (`defaultData/demoVolunteers.sql`); the rehearsal's R35 and
   `volunteers.db.spec.ts` make their own on throwaway databases.
3. **Try it**: `UPUTE.md` §6 "Zadatak 83" (the console for the actions, the people and the report; your phone as a parent signing a child
   up and as the action's leader). The app's part is JavaScript only, with no new package: **the fingerprints are the same as before**
   (iOS `1a68b1d9…`, Android `3ff16135…`), so it can go over the air, **after the API** (an older app has no Volontiranje row; its
   alerts list shows the six new kinds with the general words and opens nothing). The whole story runs in the rehearsal's new **R35**
   "Volonteri" (`bash api/bin/rehearsal.sh`, 698 checks; "Na kraju" is now R36).
4. **The dev server**: the same transform at the next deploy, before the procedures (`api/ORDERTODO.md`'s ladder has the line). Then the
   API (its archive carries the new S3 prefix `volunteer-contracts/`, swept like the others), both consoles, the web app, and last the
   phone's update.
5. **Ask the lawyer** (PLAN §9 question 35, `api/docs/DATA-rights.md` question 14):
   - the **contract's** and the **confirmation's** wording (`api/src/modules/core/volunteers/volunteerPdf.ts`; both PDFs say NACRT until
     then) and the **consent text** (`api/src/common/legal/consentTexts.ts` `volunteering`, version 2026-12-27, a DRAFT like the others):
     is a parent's tap in the app the "pisana suglasnost" of čl. 12(1) and 13(2)?
   - the club's rule: every volunteer of an action with children needs a clear posebno uvjerenje before acceptance, short-term too
     (stricter than čl. 10(5) and 27(2)); so a person from outside without an account cannot work with children;
   - how long a volunteer's row, the hours and the signed contract are kept after an erase (the app keeps them with the club's record,
     the name kept, the account's id cleared).
6. **The ministry's form** (Pravilnik NN 109/2021, the ministry's own system: the app sends nothing): check that the report page's lines
   (`api/src/modules/core/volunteers/volunteerRules.ts` `REPORT_LABELS`) are the form's; the 2021 form asks the costs "u kunama" (the app
   gives euros); how a one-day volunteer is counted (the app: a person counts once a year with confirmed hours, by the age on their first
   confirmed day; long-term by an action marked so). A field the form has that the app does not count is typed by hand.
7. **Choices made for you, easy to change** (`api/src/modules/core/volunteers/volunteerRules.ts`, the procs in `mysql/proc/Volunteers/`):
   - **Hours**: one entry per volunteer, day and time span, 15 minutes to 16 hours, on a day of the action and not in the future; no
     overlap the same day; a confirmed entry never changes; over 38 hours in a week is a warning, not a refusal (čl. 11(2)).
   - **A dispute** needs a reason of 3–300 characters; the corrected entry is asked again.
   - **The contract** is required (and said why) for long-term, with children, abroad, higher risk, a foreign citizen, or when the
     volunteer asks (čl. 26(3)); an unsigned one blocks nothing, the pages say "Ugovor nije potpisan"; the signed scan up to 10 MB.
   - **The confirmation**: asked by the volunteer (or a child's full guardian) for everything so far, one open request at a time; the
     board may issue one unasked for a period.
   - **Costs**: travel, lodging, food, training, other; from the cash box an isplatnica, by bank a Blagajna expense of type `volunteer`
     linked to the volunteer; the president and the treasurer only.
   - **The reminder**: the daily step `volunteers` at 07:00 alerts the secretaries (the presidents when none) from 1 March and again 7
     days before the due day (31 March, the next working day when it falls on a weekend or holiday) unless Obveze has the line done,
     only for a club with volunteering in the year before.
8. **Not done, as the plan says**: the potvrda o stečenim kompetencijama (čl. 34.a), volunteering of EU programmes, sending the report,
   an e-signature on the contract.

## 74. The club's subscription: by invoice, outside the app, switched off (task 84): what you do

`docs/PLAN.md` §4.29 (new; §5.1, §9 questions 4 and 36, §11 row 36). Our admin › **Pretplate** keeps who is free, who has paid and what to
invoice; the club's president and treasurer see **Paket kluba** in their console; the phone app says nothing about money we ask for.
**`beta_all_free` stays on, so nothing changes for any club.** What changed: `CHANGELOG.md` › "Task 84".

1. **Bring `naTerenu_code` to 34** (agenda step 5; first 27–33, items 67.1–73.1, if they are not there yet; the local API stopped
   across the steps):
   ```
   cd ~/_mycode/naTerenu/api
   bash bin/importInDBFromFile.sh -f mysql/transform/ver33_to_ver34.sql    # -> "database version now 34"
   bash bin/saveProceduresInDB.sh
   bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh
   ```
   It only adds: six tables (`PlanFeatures`, `ClubSubscriptions`, `SubscriptionPrices`, `SubscriptionCounts`, `SubscriptionPayments`,
   `SubscriptionNotices`), the view `ClubCover`, the `subscription_*` rows of `AppConfig`, and a subscription row for every club that is
   active already. **The procedures must follow at once**: about 95 of them changed their gate.
2. **Try it**: `UPUTE.md` §6 "Zadatak 84". Turn the beta off only on your local database, and on again. The whole story runs in the
   rehearsal's **R36**.
3. **The dev server**: the same transform at the next deploy, before the procedures (`api/ORDERTODO.md`'s ladder has the line); the
   API, both consoles, the web app, then the phone's update (over the air: the fingerprint is the same).
4. **Before the first club pays (planned 1.9.2027), you decide or type in**, all in our admin › Pretplate, no release needed:
   - **the prices** (PLAN §9 question 4): 19 / 29 / 49 € by active members up to 100 / 250 / more, 10 € per court, a year = 10 months are
     **proposals**; and which members count, where matches belong (question 36);
   - **our IBAN**, the holder and the address (**Cijene i postavke**): until then no club sees a slip. Scan one with your bank's app first;
   - **the pilot club**: mark it **pilot** with its last free day (a year at most), as its written agreement says;
   - **Naplata počinje** (1.9.2027), the free days, the days of patience and the two mails.
5. **Turning the beta off** (Pretplate › **Kraj uvodnog razdoblja**): pick the day, look at who would lose what, tell them (a mail, or a note how
   else), wait 30 days; the switch refuses before that. **On the dev or prod server the mail is real.**
6. **Ask the accountant** what the invoice and its VAT look like and which columns your invoicing program wants (the CSV: `subscriptionRules.ts`
   `DUE_COLUMNS`), and **the lawyer** for the contract's words on the price, a price rise and what read-only means.
7. **Choices made for you, easy to change**: a club that never got a mail about the date still becomes read-only 14 days after it (the
   mails are a courtesy, the state is on its page); only the last payment can be cancelled; the reminders are mails only, never a
   notification on the phone; the demo clubs have no invented payments. A vote or a session already called runs to its end, and
   withdrawing always works; a ladder's deadlines that pass meanwhile expire as usual.
