---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 82c12c82-23dc-497b-b240-018d0e4d98f8
---
# 75 · The club's console on its own address, klub.naterenu.app

Why (owner, 2026-12-23): a club's board signs in to our admin console (`admin.naterenu.app`, `/club/...`). It gets an address of its
own, **`klub.naterenu.app`** (dev: `klub.dev.naterenu.app`); admin stays ours only. Prod is not deployed, so no club has the old address yet;
dev is live since 2026-12-18. This task is the code, task 76 the release scripts and the server's documents.

**The way: a second build of `app/src/naTerenuSrv`, not a second project** (gFactorScore and mojaRunda do the same: their tasks 50 and 60;
if they are done, read how, read only). `VITE_CONSOLE=staff | klub`, unset = staff, read in one place under `src/environment/`.

What to do:
- **Scripts** (`naTerenuSrv/package.json`): `dev:klub` on **5975**, `build:klub`, `build:klub:code|dev|prod` into `dist-klub/`, `preview:klub` on
  **4976** (4975 is the app's web preview; both reserved in `~/_mycode/_docs/PORTS.txt`). Today's scripts, ports and `dist/` stay.
  `dist-klub/` is ignored where `dist/` is, but not through a `.gitignore` that is hashed into the phone app's fingerprint.
- **Two route tables** (`src/router.tsx`, `src/navigation/menu.ts`): klub = login, forgotten password, `/app-only` and the audience `club`
  with its roles and features exactly as today; staff = login, forgotten password, `ourAdmin` and `platform`. The other build's screens
  must not be in the bundle at all: check `dist-klub/assets` for texts only a staff screen has, and `dist/` for the club's screens. The menu, the
  header search and `landingPath` follow the build. **Paths stay** (`/club/...`).
- **What our admin keeps**: the read-only, audited support view (`/admin/clubs/:id/support`), the onboarding checklist, the club's closing. They
  use `screens/club/ChecklistPanel` and `clubUi`: move what both builds use to `components/`.
- **Look**: klub says Na Terenu for clubs in the title, the brand line and the login; staff's login says it is ours (HR and EN).
- **Who gets in** (`providers/AuthProvider.tsx`, `ClubProvider.tsx`, `components/RequireAdmin.tsx`). The API stays the real boundary.
  | account | klub | admin |
  |---|---|---|
  | president, treasurer, secretary | in | refused, the new session revoked, with a link to klub |
  | coach, team manager (no board role) | `/app-only`, as today | refused, the same page or its words |
  | ours (Role ≤ 1), on no board | refused, with a link to admin | in |
  | ours and on a board | in, only their own clubs | in, without the club menu |
  | parent, player | refused, today's words | refused, today's words |
- **Old paths on admin**: `/club/...` and `/app-only` go to the same path and query on klub (`location.replace`). Test phones that are not
  updated yet open admin from "Otvori konzolu", so admin's login must also show the way to klub.
- **The API**: a new host `klub` in `api/src/configs/hosts.ts` (prod, dev, local 5975 / 4976) with its line in the header comment; the CORS
  origins of all three profiles; `fixLinks.srvLink`: the mail "club request approved" (`clubMail.template.ts`, `clubsNotify.service.ts`) goes to
  klub; `background.step.ts` uses the same link, so look who receives that mail, and split the setting in two if one of them is for us.
  Follow the specs, `hosts.spec.ts` too.
- **The phone app**: `web.srvUrl` (`environment/configEnv.{code,dev,prod}.ts`, its test) → klub. It feeds "Otvori konzolu" (Klub ☰ and today) and
  the links in Obveze (`fix.path`): check that each of those paths exists in the klub build. The app keeps calling it "konzola"; only
  "Administratorska konzola" in the list of signed-in devices becomes "Konzola", since a president sees it.
- **AppName stays `srv`** for both builds: one source, one version, the same 8 hours. No schema change; write it down in `appVersion.ts`.
- `docs/PLAN.md` (§1.2 parts, §1.5 hosts, §2.2, §2.5), `app/CLAUDE.md` "The console", `api/CLAUDE.md`, `CHANGELOG.md` `[Unreleased]`; what to check
  on the Mac into `UPUTE.md`, in Croatian.

Not in this task: any deploy; new club features; a commit.

Done when:
- typecheck and all builds of both variants pass; the API's tests, the app's `npm test` and the i18n checks pass;
- the `e2eTask*ui.sh` scripts that open the console on 5973 / 4973 for a club's screens use klub's port, and those touched were run;
- in headless Chrome with a throwaway database (`withScratchDb.sh` / `withLocalServers.sh`, `PUSH_SEND=0`; never the local one rebuilt), every
  cell of the table above is checked, plus: the treasurer opens Članarine and Blagajna on 4976, an old admin `/club/members` arrives on klub,
  our admin opens a club and its support view on 4973;
- the phone app's `development` fingerprints are the same before and after, so this can go as an update; if not, say why.

## Run 2026-12-23 18:55 · DONE
- session: `82c12c82-23dc-497b-b240-018d0e4d98f8` → VS Code Past Conversations ("task: 75-club-area-as-its-own-console-build") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 82c12c82-23dc-497b-b240-018d0e4d98f8`
- log: `tasks/watch.sh 20261223-170449-75-club-area-as-its-own-console-build.jsonl`
- time: 6655s · cost: $27.76

Task 75 is done: the console now builds twice, **klub** for a club's board (`klub.naterenu.app`, dev `klub.dev.naterenu.app`, locally 5975 / 4976) and **admin** for us only (5973 / 4973). Every check the task asks for passes. Two older UI scripts fail on their own, for reasons that aren't this task (below). Nothing is committed or deployed; the server side is task 76.

**Checks**
- **Typecheck and builds:** all six console builds pass (code, dev and prod for each variant). No `react-native` in either bundle, and both have `.htaccess`.
- **Each bundle carries only its own screens:** `dist-klub` has none of admin's routes, texts or screen ids. `dist` has none of the club screens' ids except one text key, `background-person` (admin keeps the whole text file for Prijevodi).
- **Tests:** the app's `npm test` passes all 1290 (11 of them new, in `__tests__/consoleBuilds.test.ts`). The API's `pnpm test` passes (85 suites, 1201 tests). The i18n and legal checks pass.
- **Rehearsal:** 339 passed, 0 failed; the results are recorded in `docs/REHEARSAL.md`.
- **Fingerprints:** the app's `development` fingerprints are the same before and after (iOS `1a68b1d9…`, Android `3ff16135…`). So this can go as an update over the air.
- **The new headless check, `api/bin/e2eTask75ui.sh`** (throwaway database only): 36 passed, 0 failed. It covers every cell of the "who gets in" table on both consoles, and that each refused sign-in's session is revoked. It also checks:
  - the treasurer opens Članarine and Blagajna on 4976;
  - an old admin `/club/members?q=Horvat` and `/app-only` land on klub;
  - a board's old session on admin is signed out;
  - our admin opens a club and its support view on 4973, and that opening is in the audit.

**The 17 UI scripts I touched** (on a throwaway database, all moved to klub's port): 14 pass completely; the other three:
- **24 (polls) and 15 (reminders):** each failed once on a step that read the page before it had loaded; both pass on a rerun.
- **12 (fees):** fails whenever it runs between the 16th and the end of a month. It makes a fee due on the 15th and expects it not to be overdue yet; today is the 23rd. A copy with the due day moved to the 28th passes 15 of 15. I left the script unchanged.

**What changed**
- **Console** (`app/src/naTerenuSrv`): `VITE_CONSOLE` is read only in `src/environment/console.ts`. The two route tables, menus and searches are separate. What both builds use moved to `components/`. Old `/club/...` and `/app-only` addresses on admin forward to klub (`ToKlub.tsx`). Each build has its own title, brand line and login. The login gate follows the task's table.
- **API:** the `klub` host and CORS in all three profiles. `fixLinks.srvLink` is now `fixLinks.klubLink`, which also fixes an old `…app//club/…` double slash. `withLocalServers.sh --klub` starts klub's preview.
- **Phone app:** "Otvori konzolu" now opens klub, and "Administratorska konzola" in the signed-in devices list is now "Konzola". The console sends a browser description, so that label only shows for a console session without one.
- **Docs:** PLAN §1.1–§1.5, §2.2, §2.5; the three CLAUDE.md files; `CHANGELOG.md` `[Unreleased]`, plus a `Neobjavljeno` block in `HRCHANGES.md`; `docs/GO-LIVE.md`; `UPUTE.md` §3, §5 and §6, with what to check on the Mac and the phone, in Croatian.

**Choices I made**
- **`klubLink` is one setting, not split:** every receiver of those mails is a club's board.
- **Extra script:** `dev:klub:lan`, so a phone on the Code build can open klub on the Mac.
- **Three fixes to keep admin's code out of klub's bundle:** the translations screen (Prijevodi) is no longer lazy-loaded, and its language count is now a function. The password step-up moved into `services/reauthService.ts`.
- **One leftover:** klub's bundle still holds one admin URL string, from a shared library service. It never calls it.
- **Untouched scripts:** `e2eTask18ui.sh` is our admin's only, so I left it alone.
- **Git index:** I unstaged the two renames my `git mv` had staged, so the index matches HEAD again. The files stay in their new place.

**Not touched:** `ORDERTODO.md` and `api/ORDERTODO.md` (your own uncommitted edits), and `~/_mycode/_docs/PORTS.txt`, which still lists 5975 / 4976 as "reserved". The export scripts' admin hosts are left for task 76.

To check it yourself: `cd api && bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask75ui.sh`, or follow `UPUTE.md` §6 "Zadatak 75". The logs and screenshots are in `/tmp/nt75/`.

STATUS: DONE
