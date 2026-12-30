# Na Terenu — new version on TestFlight and Play internal testing (Na Terenu Dev)

The short list. The long version, with every reason, is `ORDERTODO.md`. Running the app and
checking it, in Croatian: `UPUTE.md`.
Part A is a new build. Part B is a JS fix over the air, with no new build.
Part C comes first, once: creating the dev EAS project (and later the prod one).

**The dev EAS project exists since 2026-12-11** (`@staronauts-team/naterenu-app-dev`, part C steps
1–5 done, its id in `app.config.js`); the prod one does not. Part A still starts with part C step 6
(the dev app's records and credentials, `ORDERTODO.md` › *Waiting for you* › 7), and part B
reaches no phone until the first Na Terenu Dev store build. **Task 34 (2026-11-20) came before part C**: the bundle ids are
`com.staronaut.naterenu[.code|.dev]` and the projects' owner is the Expo team `staronauts-team`
(`~/_mycode/_docs/BUILD-SCHEMA.md` §4); a bundle id can never change after the first store build.
The server is not set up either (`api/docs/RUNBOOK-environments.md`, `docs/GO-LIVE.md` B; the domain
`naterenu.app` exists since 2026-12-09, nothing else), and there is no git repository until you make it (`ORDERTODO.md` step 9).

The variants (`app/CLAUDE.md` › *The app*):

| variant | the app | channel | its API |
|---|---|---|---|
| `coding` | Na Terenu Code, `com.staronaut.naterenu.code`, by cable | none: JS from Metro | the Mac, `<Metro host>:5190` |
| `development` | Na Terenu Dev, `com.staronaut.naterenu.dev`, TestFlight / Play internal | `development` | `api.dev.naterenu.app` |
| `production` | Na Terenu, `com.staronaut.naterenu`, App Store / Google Play (later) | `production` | `api.naterenu.app` |

The web app (`app.dev.naterenu.app`, `app.naterenu.app`) is the same Expo app built for the browser:
it is deployed with the server (A step 2), never by EAS Update. `docs/PLAN.md` §9 question 20: the
first release may be the web build alone, with the store apps after the pilot.

---

# A. A new build to TestFlight and Play internal testing

## 1. First: the version on your phone

Do `PUBLISHNEWcode.md` steps 1–7 (version, changelogs, checks with the rehearsal, phone, git).
TestFlight and Play get the same version and the same changelogs.

## 2. The server: API first, then the two consoles, the site and the web app

Na Terenu Dev talks to `api.dev.naterenu.app`. The API goes to the server **before** the build, or
the new app fails on the new calls. One command ships all five archives to the dev home (the API,
our admin's console, the clubs' console, the site, the web app):

```bash
cd ~/_mycode/naTerenu/api
pnpm test && bash bin/CheckErrorCodes.sh && bash bin/CheckS3UrlColumns.sh && bash bin/CheckEraseCoverage.sh && bash bin/CheckDataRights.sh --db && bash bin/CheckDbTimezones.sh && bash bin/CheckSensitiveProcs.sh
bash bin/exportVersionToAWSgen.sh              # -> ~/naTerenu_dev/exports: api_, srv_, klub_, web_, appweb_ archives
```

Then on the server: `api/ORDERTODO.md` (prepare, secrets, a transform before the procedures,
procedures, run, then both consoles -- `deploySrvVersion.sh` for ours, `deploySrvVersion.sh --klub` for the clubs' --, the
site and the web app). **A new legal version** (privacy,
terms, cookies or the DPA summary changed): the site first, then the API's legal versions, or the
app asks people to accept a text the site does not show yet (`app/bin/CheckLegalVersions.sh`). The
first time: `api/docs/RUNBOOK-environments.md` (DNS, SES, the buckets, the field-encryption key,
vhosts, certificates, the homes); klub's hosts on the running box, once, before the release that ships them: its §4b.

Check: `https://api.dev.naterenu.app/api/v1/check/health`
(`{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}`), `https://dev.naterenu.app/` (the site) and a
club's `https://dev.naterenu.app/k/<slug>`, `https://app.dev.naterenu.app/k/<slug>/upis` (the web
app opens the club's form); a club's board signs in at `https://klub.dev.naterenu.app` ("Prijava za upravu kluba" on
the site goes there), our admin at `https://admin.dev.naterenu.app`.

## 3. Build and send

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
rm -rf node_modules && pnpm install --frozen-lockfile     # B, "Clean install first"
npm run build:dev:ios && npm run submit:dev:ios            # TestFlight
npm run build:dev:android && npm run submit:dev:android    # Play internal testing
```

Both at once: `npm run build:dev:all` / `submit:dev:all`. The builds run on EAS; the terminal waits
for them. EAS raises the build numbers by itself (`eas.json` `autoIncrement`, written into
`app.json`: commit them). Play: the first AAB of the app is uploaded by hand in Play Console;
`submit` sends the next ones as a **draft** release on the internal track (`eas.json`
`releaseStatus`): roll it out there. Only `build:dev:*` for now: a `build:prod:*` made before part
C's prod project has updates off and can never get an update.

The submit scripts set `EXPO_PUBLIC_APP_ENV` (`eas submit` reads the shell's env, not the build
profile's); never a bare `eas build` / `eas submit`.

**Until `git init` (no repository here yet): `EAS_NO_VCS=1` and `EAS_PROJECT_ROOT` in front of every
`build:*` and `update:*`.** eas-cli packs what git shows, and git here answers for `~/_mycode`'s repository, which
ignores `naTerenu/`: the first try (2026-12-18, build `cf9bcfbc…`) uploaded 66.5 KB of `~/_mycode` and failed at once
with "package.json does not exist in …/naTerenu/app/src/naTerenuApp" ("Unknown error … Build complete hook" in the
terminal). Without git, eas-cli copies `EAS_PROJECT_ROOT` minus what its `.gitignore` files name; `app/src` is what
the app needs (the library, the shared texts, the site's `appLinks.json`): 753 files, 7 MB, no `.env` or key
(listed with eas-cli's own ignore rules), nothing of `api/` or `docs/`.

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
export EAS_NO_VCS=1 EAS_PROJECT_ROOT="$HOME/_mycode/naTerenu/app/src"
npm run build:dev:ios && npm run submit:dev:ios
```

After `git init` (`ORDERTODO.md` step 9) drop both: git's root is then `naTerenu/`.

## 4. Ask Claude for the store texts

Paste this to Claude in `~/_mycode/naTerenu`:

> Write the TestFlight "What to Test" text and the Play internal release notes for the version in
> APPVERSION.txt, from app/src/naTerenuApp/assets/changelog.json (HR and EN) and HRCHANGES.md (HR).
> Short: What to Test at most 4000 characters, the Play notes at most 500 per language.

Paste it in App Store Connect › Na Terenu Dev › TestFlight › the new build › What to Test, and in
Play Console › the internal release › Release notes (`<hr>`, `<en-US>`).

## 5. Check on the phone

Install from the TestFlight app (iPhone) or the Play internal-testing link (Android), then:
- Izbornik › Postavke › **O aplikaciji Na Terenu** › **Verzija**: the new number (just the number = the build's own code);
  tapping it opens **NOVOSTI** with this version on top, marked "Ova verzija".
- Sign in (the dev API); Početna, Raspored, Poruke, Izbornik; a coach: **Klub: …** → Danas, Grupe.
- A club's sign-up link `https://app.dev.naterenu.app/k/<slug>/upis` and a letter's claim link
  `https://app.dev.naterenu.app/p/<code>` open the app (once `appLinks.json` is filled in:
  `ORDERTODO.md` › *Waiting for you* › 8, item 1).
- A cancelled training arrives as a push (once the push credentials exist: *Waiting for you* › 7,
  item 3).
- The checks of the tasks in this release, `UPUTE.md` §6, including what it marks "na store
  buildu".

---

# B. A fix over the air (JS only, no new build)

Only for changes to the app's JS, translations or images: TypeScript in `app/src/naTerenuApp/` and
`app/src/library/`, `app/src/assets/i18n/` (shared, `app/`, `help/`), `assets/` (images, the
changelog). A new native package, `app.json`, `app.config.js`, `appLinks.js` or the site's
`appLinks.json`, `fingerprint.config.js`, `plugins/`, `eas.json`, any `package.json` script, or the
permission texts in `locales/` need a new build: part A (the full lists: `ORDERTODO.md`, *A fix
over the air*). You do not have to remember this: the runtime version is the **fingerprint** of the
native side, and an update made after a native change has a new fingerprint and reaches no phone.

## Which builds get it

**The store builds the phones have** (an update reaches a build only when its fingerprint is that build's runtime):

| build | made | channel | runtime (fingerprint) | where |
|---|---|---|---|---|
| Na Terenu Dev **0.0.2 (4)**, iOS, EAS `fca5a1eb-ec9d-474d-b547-29e596a07ea8` | 2026-12-23 (finished 00:23 Zagreb), with git: expo.dev's *Commit* says `aaf4e8b HI: 0.0.1` (HEAD then), but the build carries the uncommitted 0.0.2 tree, which is the commit `HI: 0.0.2` (tag `v0.0.2`): branch an update from that tag, not from expo.dev's commit | `development` | `1a68b1d97da774813b4a630081808ebaaf2f8a68` (= this Mac's `runtimeversion:resolve` that day; the new icon) | TestFlight (`npm run submit:dev:ios -- --id fca5a1eb-…`). The 0.0.1 (3) build gets no update from 0.0.2's tree. |
| Na Terenu Dev **0.0.1 (3)**, iOS, EAS `12eb99fb…` | 2026-12-18, without git (`EAS_NO_VCS`, part A step 3) | `development` | `8cb621c300dca07715f681c3e1ed08e1e52fae06` (= this Mac's `runtimeversion:resolve` that day) | TestFlight (submission `879503f5…`); installed and checked on the owner's iPhone 18.12. |

No Android build (the owner, 2026-12-17) and no prod project. Since 2026-12-11 the dev project exists, so the
`development` variant has updates on with its URL and `npm run update:dev` passes its guard; the prod
id is still empty, so `production` has updates off and `npm run update:prod` stops before anything
is sent. A store build made before its variant's id is filled in can never get an
update. Once part C is done: Na Terenu Dev builds made after it (channel `development`); the store
app (channel `production`) only after its own prod project. The Code build on the cable never
checks: it loads its JS from Metro. The web app is updated by deploying it (A step 2): a fix that
should reach browsers too needs that deploy as well.

## 1. Do NOT change `APPVERSION.txt`

It stays at the version of the store build you are fixing. The fingerprint leaves the version out,
so an update from a raised version WOULD reach the old build, and the build would then say it is
the new version: Postavke › O aplikaciji › Verzija, NOVOSTI, the version gate ("Update required") and the version
sent at sign-in all read it from the JS they run. If `APPVERSION.txt` is already raised for the
next build (the API, the console and the site share it), go back to the build's commit
(`git checkout v<version>`, the tag `bin/tagVersion.sh` made) and branch from there. Before
`git init` there is no such commit: put the build's version back into `app.json` for the publish,
then `npm run sync-version` (`ORDERTODO.md`, *The version is NOT raised*).

## 2. Ask Claude to write the fix down

Ask Claude in `~/_mycode/naTerenu`:

> /changes

With `APPVERSION.txt` still at the last `HI:` commit's version, it writes the fix as
"0.0.1 update 1", its own entry on top: `CHANGELOG.md` `## [0.0.1 update 1]`, and if a user can see
it the app's `assets/changelog.json` (`"version": "0.0.1", "update": 1`; NOVOSTI titles it
"v0.0.1, ažuriranje 1") and `HRCHANGES.md` (`Verzija 0.0.1, ažuriranje 1`). It ends with the commit
line. The console's `app_version_naterenu` / `min_required_version_naterenu` stay as they are.

## 3. Checks, and try it on the cable first

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm test && npm run typecheck && npm run bundle:ios   # npm test: every app and library test (task 35)
npm start                    # the Code build on the phone, to see the fix
```

```bash
cd ~/_mycode/naTerenu/app
bash bin/CheckI18nKeys.sh --all && bash bin/CheckLegalVersions.sh
```

`npm test` (task 35) holds the plumbing an update must not break: the version gate, the API address, the error
texts, the links, "Moje" / "Klub", the offline attendance queue, the update check's timing, `changelog.json` =
`APPVERSION.txt`, HR = EN.

## 4. The API first, if it changed

Same as part A step 2. The API goes to the server **before** the update: an update reaches every
phone of that channel within hours, and every phone that took it fails on a call the server does
not know yet. A new `api/mysql/transform/ver<N>_to_ver<N+1>.sql` runs on the server before the
procedures (`api/ORDERTODO.md`). A new legal version: the site first, then the API.

## 5. Commit, then publish

From a clean tree at the state you mean (`eas update` bundles what is on the disk, uncommitted
changes too) and from a clean `node_modules` (*Clean install first* below):

```bash
cd ~/_mycode/naTerenu
git add -A
git commit -m "HI: $(cat APPVERSION.txt) update 1"      # the line /changes gave; update 2, 3 … for the next ones
```

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
eas whoami                   # an account that is a member of staronauts-team (the projects' owner)
rm -rf node_modules && pnpm install --frozen-lockfile
npm run update:dev -- "0.0.1 update 1: what, in a few words"
```

Note the update ID and the runtime version it prints. Test it on a dev build (step 6), then the
same state to prod (once prod has its project): `npm run update:prod -- "…"`. A part of the
phones first: `npm run update:dev -- "…" --rollout-percentage 20` (`ORDERTODO.md`, *Rollback and
rollout*). The message comes right after `--`, without `-m`: the script ends in `--message`
(task 34, as weAndMe's and eventDrawMe's).

`update:dev` runs, in this order (task 34, the scripts every public app shares):
1. `npm run sync-version` (`APPVERSION.txt` into `app.json`: it must already be the store build's
   version, an update never carries a new one);
2. **the guard** `scripts/require-eas-update.js development` (or `production`; the shared name, until
   task 34 `scripts/requireOtaProject.js`): it reads the variant's config through `expo/config`,
   exactly as eas-cli will, and stops (exit 1, nothing bundled, nothing sent to Expo) unless that
   variant has a project id, updates on, the update URL that project's own
   (`https://u.expo.dev/<id>`), the `fingerprint` runtime and an owner; otherwise it prints the
   bundle id, `@staronauts-team/<slug>`, the URL, the runtime and the version the update will carry;
3. `EXPO_PUBLIC_APP_ENV=development eas update --channel development --environment production
   --platform all --clear-cache --input-dir dist-update --message "<your text>"`.

**Today it stops at step 2.** That is on purpose; do not "fix" it by giving a variant a URL by hand:
eas-cli itself does not stop in that case (with an empty project id `eas update` offers to create a
project under the signed-in account, one "yes" away from a project made by the wrong command).

Why each flag:
- `--environment production` for **both** channels: it is the EAS environment whose variables the
  update is bundled with, and it must be the one the build was made with. A store profile
  (`distribution: "store"`, so `development` too) builds with `production` (eas-cli 23.2.0,
  `resolveSuggestedEnvironmentForBuildProfileConfiguration`; `eas.json` now says so on every
  profile, task 34). Until task 34 `update:dev` passed `development`, which no store build used.
  Nothing is kept in EAS's environments today: the app's own `EXPO_PUBLIC_APP_ENV` comes from the
  script, as in the build profile's `env`.
- `--clear-cache`: Metro's cache can keep another profile's inlined API host (every web export passes
  `--clear` for the same reason; task 36 gives Metro's cache a key per environment).
- `--input-dir dist-update`, still needed: `eas update` exports the bundle into a folder it first
  empties, `dist/` by default, and `dist/` is the web build's (`npm run build:web` + `postWebExport.js`,
  `npm run preview:web`, `bin/exportAppWebToAWSgen.sh` and the e2e runs on 4975 read it). An update
  must never wipe or overwrite the web export. `/dist-update` is git-ignored.
- `--platform all`: both platforms in one update, as every public app's script.

**Never a bare `eas update`, and never `eas update:configure`.** The scripts set
`EXPO_PUBLIC_APP_ENV`; without it `app.config.js` resolves the `coding` variant, which has no update
URL, so `eas update` has nowhere to publish (while no project exists at all it offers to create one:
answer **no**). `eas update:configure` would write one static `updates.url` (and `runtimeVersion`)
into `app.json` for every variant (the prod build would ask the dev project): if it ever ran, put
`app.json` back. Every other `eas update:*` command (`update:rollback`, `update:republish`,
`update:edit`) gets `EXPO_PUBLIC_APP_ENV=development` (or `production`) in front.

## 6. Check on the phone

The app asks at launch and on every return to the foreground (at most every 30 minutes,
`hooks/useOtaUpdateCheck.ts`) and downloads the update in the background. It starts at the **next
cold start**, or when the person taps **Ponovno pokreni** -- **never on its own** (task 37). When a
fix is downloaded, the tab screens show a line right above the tab bar: **Ispravak je spreman. ·
Ponovno pokreni · Kasnije** (Kasnije hides it until the next start). Restart is greyed, and says
why, while attendance taps still wait to be sent, while something is being saved or sent (a
payment recorded, a message, a photo), while an attendance sheet is open or a message is being
typed. In offline mode the app asks nothing; a failed check is silent.

On Na Terenu Dev, with the network on: **Izbornik › Postavke**, at the bottom **Verzija**. Under it
the app says which code runs: **Ugrađeni kod · kanal development** (the bundle the build came with)
or **Ažuriranje 1a2b3c4d · <date> · kanal development** (the first 8 characters of the update's ID,
as expo.dev › naterenu-app-dev › Updates shows it; the number reads `0.0.1 · 1a2b3c4d`). Tap
**Provjeri ažuriranja**: "Traži se ažuriranje…", "Preuzima se ažuriranje…", then **Ponovno pokreni za
ažuriranje** -- tap it, and the app starts again on the update. The ready bar comes up on the tab
screens too (the automatic check and the button are one check). Without a fix: "Nema ažuriranja: ovo
je najnovije." If an update crashes at start, `expo-updates` goes back to the previous bundle on its
own, and Verzija says **Ugrađeni kod (ažuriranje se nije pokrenulo)**. The coding build (Metro) says
"Ažuriranja preko zraka isključena su u ovom izdanju" and has no button; the web app shows none of
it.

## Before the first update

Once per platform and project, and before the first update to a new store build, check that the
Mac's fingerprint is the build's:

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
EXPO_PUBLIC_APP_ENV=development npx expo-updates runtimeversion:resolve --platform ios
EXPO_PUBLIC_APP_ENV=development npx expo-updates runtimeversion:resolve --platform android
```

Each `runtimeVersion` must be the hash expo.dev shows as the *Runtime version* of that platform's
build (the project › Builds). While the variant's id is empty the command answers
`"runtimeVersion": null`: no runtime, no updates, so this check only means something once the id is
in. If one differs, the build was made from another native state (another `pnpm-lock.yaml`, a
`package.json` script, an `app.json` an `eas` command changed, another `node_modules`):
`EXPO_PUBLIC_APP_ENV=development npx eas fingerprint:compare` names the source. For prod the same
with `EXPO_PUBLIC_APP_ENV=production`.

## Clean install first, before every store build and every update

`rm -rf node_modules && pnpm install --frozen-lockfile` in `app/src/naTerenuApp/`, then build or
publish. The fingerprint hashes files the config plugins load from `node_modules`, and with
`nodeLinker: hoisted` WHICH copy of a package sits at the top of `node_modules` depends on how it was
installed, not only on the lockfile. weAndMe's first iOS build with `expo-updates` failed in
*Configure expo-updates* with "Runtime version calculated on local machine not equal to runtime
version calculated during build", because a step-by-step `npx expo install` had hoisted
`@xmldom/xmldom` 0.9.12 where a clean install (and EAS) has 0.8.14. A store build at least stops; an
update published from such a `node_modules` gets a runtime no build has and reaches no phone.

## A bad update

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
EXPO_PUBLIC_APP_ENV=development npx eas update:rollback
```

Pick the group: it publishes the previous update again or, when there is none, sends the phones
back to the build's own bundle. Phones take it like any update: at the next check, running it from
the cold start after.

---

# C. When the dev / prod EAS project is created

The **dev** project first (Na Terenu Dev on TestFlight / internal testing), before the first
TestFlight / Play internal build; the **prod** project only when development is finished.
`eas init` is the owner's, once per environment, never a task's. Since task 34 (2026-11-20) the
bundle ids are `com.staronaut.naterenu[.dev|.code]` and the projects go under the Expo team
`staronauts-team` (`~/_mycode/_docs/BUILD-SCHEMA.md` §4; `docs/PLAN.md` §8 decision 13), set in
`app.json` `"owner"` and `app.config.js` `EAS_PROJECTS` before anyone runs `eas init`. The bundle id
can never change after the first store build. The same steps for each, with `development` / `dev` or
`production` / `prod`:

1. **The account.** `eas whoami` must show an account that can create projects in the owner the
   config names: `staronauts-team` (`app.json` `"owner"` = `EAS_PROJECTS.<env>.owner`;
   `app.config.js` stops if the two differ), so your Expo login must be a member of the team. On
   2026-11-13 this Mac's eas-cli was signed in to the CWS work account: `eas logout && eas login`
   first.
2. **Create it**, with the env set (eas-cli reads that variant's slug):
   ```bash
   cd ~/_mycode/naTerenu/app/src/naTerenuApp
   EXPO_PUBLIC_APP_ENV=development npx eas init        # prod: EXPO_PUBLIC_APP_ENV=production
   ```
   It creates `@staronauts-team/naterenu-app-dev` (prod: `naterenu-app`) and then stops with *"Warning:
   Your project uses dynamic app configuration, and the EAS project ID can't automatically be added
   to it"* / *"Cannot automatically write to dynamic config"*. **That is expected**: copy the
   projectId it printed. (With no env eas-cli resolves `coding`, which points at the dev project's
   slug: for prod the env is what makes it `naterenu-app`. Never link prod to `naterenu-app-dev`.)
3. **The id into `app.config.js`**: `EAS_PROJECTS.dev.projectId` (prod: `.prod.projectId`), not
   into `app.json`, even though eas-cli's message offers both. That one line turns on, for that
   environment only, `extra.eas.projectId` (push tokens), the update URL `https://u.expo.dev/<id>`
   and the fingerprint runtime.
4. **Check `app.json`**: it must be as before (`eas init` rolls its own write back when the dynamic
   config overrides it). If an `eas` command ever writes `extra` (`push`, `store`, `devApiHost`,
   `eas`), `owner`, `slug`, `updates` or `runtimeVersion` into `app.json` — weAndMe's `eas init`
   wrote `extra.devApiHost` / `healthKit` / `store` there — take them out: `app.config.js` sets them
   per variant, and a static copy would reach every variant (the Mac's LAN address the store builds
   too) and the fingerprint.
5. **Check the result**:
   ```bash
   cd ~/_mycode/naTerenu/app/src/naTerenuApp
   node scripts/require-eas-update.js development            # ✓ the bundle id, the project, the URL, the version
   EXPO_PUBLIC_APP_ENV=development npx expo config --json    # slug, extra.eas.projectId, updates.url, runtimeVersion
   npm run prebuild:dev -- --no-install                      # ios/NaTerenuDev/Supporting/Expo.plist: EXUpdatesURL,
                                                             #   file:fingerprint, ERROR_RECOVERY_ONLY; Android the same meta-data
   npm run prebuild:code -- --no-install                     # back to the local variant
   ```
   With only dev filled in, `npm run prebuild:prod -- --no-install` must still have updates off and
   no URL, and `node scripts/require-eas-update.js production` must still refuse.
6. **Credentials and store records** (per project, `ORDERTODO.md` › *Waiting for you* › 7):
   `eas credentials` with the profile (`development` / `production`; for iOS's build credentials
   `EXPO_PUBLIC_APP_ENV=development eas credentials:configure-build -p ios -e development`: a bare
   `eas credentials` offers `coding` first and Enter takes it, `~/_mycode/_docs/BUILD-SCHEMA.md` §7): the Android keystore, the iOS
   distribution certificate and the APNs key; the App Store Connect app record's Apple ID in
   `app.config.js` `iosStore` and in `eas.json` `submit.<profile>.ios`: `ascAppId` and
   `appleTeamId` (NXRVYNS26A, the paid team; `appleId` too if you want it there), for
   `com.staronaut.naterenu.dev` (prod: `com.staronaut.naterenu`); the Play service account
   `google-service-account.<dev|prod>.json`. Today `submit.development.ios` holds `ascAppId` 6848823202 (Na Terenu Dev's record, 2026-12-17)
   and `appleTeamId` (2026-12-09); `iosStore.development` / `.dev` have the same id; prod's still to come. Until task 34 it held three empty strings, which eas-cli refuses ("is not allowed to be empty"), and that made the
   whole `eas.json` invalid, `eas build` included. Never write an empty string there: leave a key out
   until it has its value. **`eas.json` › `submit` before step 9**: the fingerprint hashes the whole
   `eas.json`, so filling it in after the first store build would cut that build off from every
   update.
7. **Submit with the env set**: `eas submit` reads the shell's env, not the build profile's. Use
   `npm run submit:dev:*` / `submit:prod:*` (they set `EXPO_PUBLIC_APP_ENV`), never a bare
   `eas submit --profile production` (it would resolve the dev project and offer a dev build).
8. **Push tokens are per project**: a build's Expo push token belongs to the project baked into it.
   The dev app talks only to the dev API and the prod app only to the prod API, so one API never
   holds both projects' tokens and needs no split (busLineApi had to split, one API for both).
9. **The first store build** with `expo-updates`: `npm run build:dev:ios` / `build:dev:android`
   (prod: `build:prod:*`), the version as usual, from a clean install (part A). Then *Before the
   first update* (part B).
10. **The first update on a phone**: `npm run update:dev -- "…"`, then as part B step 6 says:
    Postavke › O aplikaciji › Verzija shows `<version> · <8 characters>` = the update's ID on expo.dev.
11. **The store privacy forms** of that app: App Store Connect *App Privacy* and Play Console *Data
    safety* get EAS Update's data (the IP address, a random installation id, the app's version
    details, the error message when an update fails to start), beside push.
12. **Prod only**: from then on every update goes to dev first, is tested on a dev build, and the same
    state goes to prod with `npm run update:prod`.
