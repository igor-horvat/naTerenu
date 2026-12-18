---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 62384f41-e1b5-4b1c-8601-d8b85a5fb347
---
# 06 · Platform: the same app on the web (routes, cold loads, requireAccount, get-the-app bar)

Why: a parent signs a child up, answers an invitation or opens a slip in the browser without
installing anything, and a coach or treasurer works on a laptop (PLAN §1.1, §2.4). The web app
**is** the Expo app from task 05, built with react-native-web, as naRedu and mojaRunda did it.
This task makes it a real web app: addresses, cold loads, the back button, sign-in that comes
back to the same route, and a get-the-app bar that never blocks.

Read first:
- `docs/PLAN.md`: §1.5, §2.4, §3.3 (what the sign-up form will need from this task);
  `app/CLAUDE.md`.
- `~/_mycode/mojaRunda/tasks/done/08-platform-the-same-app-on-the-web.md` and
  `~/_mycode/naRedu/tasks/done/05-platform-the-same-app-on-the-web.md` (tasks and results),
  `~/_mycode/naRedu/app/src/naReduApp/navigation/webRoutes.ts` and its `components/GetAppBar`.
- Web gotchas: `~/_mycode/kenoLogic/app/CLAUDE.md`.

What to do:

1. **Web build:** `npm run build:web` → `dist/` with the SPA fallback (`.htaccess`);
   `npm run preview:web` on **4975**.
2. **Routes** in one table (PLAN §2.4): `/k/<slug>/upis`, `/p/<code>`, `/raspored`, `/poruke`,
   `/clanarine`, `/klub/...` (the "Klub" mode screens), `/prijava`, `/registracija`, and the
   "Moja djeca" and settings screens of task 05. Screens built later show the placeholder that names
   their task. The browser's back button is the app's back.
3. **`requireAccount`** (as naRedu): **nothing works signed out except reading the sign-up
   form.** When an action needs an account, sign-in or sign-up opens and then comes back to the
   same route, **with what was typed kept**. Build it with a small test form on the
   `/k/<slug>/upis` placeholder, so task 11 only has to put the real form in. There are **no
   guest sessions** in Na Terenu (unlike mojaRunda): don't port them.
4. **Get-the-app bar** (naRedu's `GetAppBar`): phone browsers only, closable for a day, store
   links from the API's config (placeholders). **Never blocks a form.** Never shown inside the
   native app.
5. **Open in the app:** `apple-app-site-association` and `assetlinks.json` from the app host
   for `/k/*` and `/p/*`; `associatedDomains` and intent filters in the app config. Team ID and
   fingerprints are placeholders.
6. **Web details:** no `Alert.alert` (the app's own dialog), token storage on the web, the
   camera scanner hidden on the web, no push on the web (the socket covers an open page), Metro
   `--clear`.
7. The export script for the app's web build (`TARGET=dev` default). **Don't run it.**
8. `app/CLAUDE.md`: a Web section (build, preview, routes, `requireAccount`, the bar, universal
   links, gotchas).
9. Add the work to `CHANGELOG.md`, `HRCHANGES.md` and `ORDERTODO.md`, and update the root
   `CLAUDE.md`: the platform (tasks 02–06) is built.

Checks:
- `npx tsc --noEmit`, `npm run build:web`, and the iOS bundle still builds.
- In the preview with the local API and the demo seed: each route cold-loads; sign-up and the
  mailed links work; the back button walks back; signed out, `/klub/...` and `/raspored` go to
  sign-in and come back; the test form on `/k/<slug>/upis` keeps its text through sign-up; a
  coach works "Klub" mode on a desktop width; the get-the-app bar shows with a phone user agent
  and not on desktop.

Done when:
- the checks pass and `app/CLAUDE.md` has the Web section
- the result lists what I must fill in (Team ID, fingerprints, store links) and the
  `~/_mycode/_docs/PORTS.txt` row I should change to built

Rules:
- `docs/PLAN.md` is the spec. Where this task and the plan differ, follow the plan and say so in
  the result. Open questions (§9) use the plan's recommendation.
- weAndMe, mojaRunda, iZgrada and naRedu are read-only: copy from them, never change them.
- Write nothing outside `naTerenu/` (also not `_docs/PORTS.txt`). Never overwrite
  `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No `git init` and no commits (PLAN §8 decision 6). No deploy, no real e-mail.
- New tables and columns go in the next DB version, by the rules in
  `api/mysql/transform/README.md`.
- pnpm only. Never copy another project's secrets, SES or S3 keys.
- Run no background agents or background commands. Finish everything in the foreground before
  the STATUS line.
- Register, sign up for and buy nothing; contact nobody.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-11-12 02:03 · DONE
- session: `62384f41-e1b5-4b1c-8601-d8b85a5fb347` → VS Code Past Conversations ("task: 06-platform-the-same-app-on-the-web") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 62384f41-e1b5-4b1c-8601-d8b85a5fb347`
- log: `tasks/watch.sh 20261112-014016-06-platform-the-same-app-on-the-web.jsonl`
- time: 1386s · cost: $10.18

Task 06 is done: the app now works as a real web app on the preview (port 4975), and every check in the task passes against your local database. Nothing was committed or deployed, the export script was not run, and no server is left running.

## Checks
- **Build:** the app, console and site typecheck; `npm run build:web` works; the iOS bundle still builds; the i18n check passes.
- **Headless Chrome on the preview, `api/bin/e2eTask06.sh`: 35 of 35.**
  - **Cold loads:** every route opens when typed in fresh, signed out and signed in.
  - **Signed out:** `/raspored`, `/clanarine`, `/klub/grupe` and `/p/<code>` go to sign-in and come back to the same address.
  - **Test form:** the text on `/k/<slug>/upis` survives sign-up, the mailed link confirmed on the site, and the sign-in after it. It also survives a reload.
  - **Back button:** it walks back and forward, and the app's own Natrag adds no browser history.
  - **Coach on a desktop width:** `/klub` opens Danas in the club, and ☰ shows the coach's rows.
  - **Get-the-app bar:** it shows with iPhone and Android user agents, sits above the form, hides for a day, and never shows on desktop.
- **Task 05's run against the built app: 35 of 35**, after I fixed a timing race in that test (it read the people row before the children arrived).
- **Dev export** (to a temp folder): the two universal-link files come out for `app.dev.naterenu.hr` with `/k/*` and `/p/*`.

The demo logins are stored nowhere, so the run made its own accounts. It left test rows in `naTerenu_code`: accounts `e2e6-<run>-*@example.com` and clubs "E6 <run>". The command in `ORDERTODO.md` section 2 clears them. Screenshots are in `/tmp/nt06/shots/`.

**Not tested:** the links opening the phone app (needs real ids and a device build), and the server deploy script, which I only syntax-checked.

## Decisions you may want to check
- **Signed out is the same on a phone and on the web:** sign-in everywhere, except the club's sign-up form. No guest sessions.
- **Mailed links stay on the site**, as PLAN §1.5 says, so the app has no `/verifyemail` or `/newpassword` route. The task and the plan agree otherwise.
- **Extra addresses beyond the task's list:** `/izbornik`, `/djeca`, `/djeca/<id>`, `/klubovi`, `/privole`, `/profil`, `/postavke`, `/pomoc`, `/obavijesti`, and one per "Klub" menu row (`/klub/dogadaji` … `/klub/obveze`). `/k/<slug>` on the app host opens the form too.
- **`/klub/…` with no active club:** your only club is set on the server and the screen stays. With several clubs you land in "Moje" with the club switcher open. Before, it always dropped to "Moje".
- **`/p/<code>` needs an account**, and its code shape is my guess (letters, digits, dashes, 4–40) until task 10 defines it.
- **Search engines:** the production build lets crawlers into `/k/` only; dev and local builds are fully noindex.
- **Sign-out in a browser** now keeps the browser's device ID and the bar's "hidden" setting. It used to wipe all of the browser's storage for the app.
- **Additions you did not ask for:** `api/bin/e2eTask06.sh`, `ua` and `size` steps in `app/bin/webPage.mjs`, and test ids on the library's registration form and the header's back button.

## What you must fill in (also `ORDERTODO.md` section 8)
1. **Apple Team ID and Android SHA-256 fingerprints:** in `app/src/naTerenuWeb/appLinks.json`, the same file as for the site, now used by both. Then turn on Associated Domains for `hr.naterenu.app` and `hr.naterenu.app.dev`, and make new app builds and a new web export. Until then `/k/…` and `/p/…` open the web app, which works.
2. **Store links:** set `store_url_ios_naterenu` and `store_url_android_naterenu` in the console once the listings exist. Until then the bar opens the App Store's front page and the Play page for `hr.naterenu.app`.
3. **`~/_mycode/_docs/PORTS.txt`:** change the naTerenu row **4975** (the app's web build preview) from reserved to built.
4. **Later, with the domain:** DNS, vhosts and certificates for `app.dev.naterenu.hr` and `app.naterenu.hr`, then `bash app/bin/exportAppWebToAWSb2b.sh`. Print letters with a claim code only after the app host is live.

To try it: start the API (`npm run start:dev` in `api/`), the site (`npm run dev` in `app/src/naTerenuWeb`), then `npm run build:web && npm run preview:web` in `app/src/naTerenuApp`, and open http://localhost:4975/k/nk-primjer/upis.

Also updated: `app/CLAUDE.md` (the new Web section), the root `CLAUDE.md`, `api/CLAUDE.md`, `CHANGELOG.md`, `HRCHANGES.md` and `ORDERTODO.md`.

STATUS: DONE
