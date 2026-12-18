---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 06e1be11-796b-40dd-85fd-b29d9511fbe7
---
# 03 · Platform: the library and srv from weAndMe, with clubs, roles and club settings

Why: the club's board and our admin do the paperwork in srv, the console (PLAN §2.2, §2.5). This
task brings weAndMe's library, assets and console over, drops what belongs to the family
organiser, and adds the first Na Terenu screens: clubs, the club's settings and its roles. Later
tasks fill the other menu items.

Read first:
- `docs/PLAN.md`: §1.1, §1.2, §2.1–2.2, §2.5, §3.1 (steps 3–5), §5.1–5.3; `api/CLAUDE.md`
  (task 02) and task 02's result in `tasks/done/`.
- Source: `~/_mycode/weAndMe/app/` (`src/library`, `src/assets`, `src/weAndMeSrv`, `bin/`).
- `~/_mycode/mojaRunda/tasks/done/05-platform-library-and-srv.md`,
  `~/_mycode/iZgrada/tasks/done/02-platform-library-and-console-srv.md` (task and result).

What to do:

1. **`app/`** as weAndMe's: the package setup, `src/library` (providers, forms, services,
   swagger types from the local API), `src/assets` (i18n, help, icons drawn in code), and
   `app/bin/` (`CheckI18nKeys`, `CheckLegalVersions`, `GenerateIcons`, export scripts), renamed
   for Na Terenu (PLAN §1.2). The Vite apps deep-import from the library only.
2. **srv** (`app/src/naTerenuSrv`, package `naterenu-srv`) on 5973 / 4973: weAndMe's console
   minus the family-organiser screens and billing / plans / store products. Keep Users,
   UserDetail (with the user's children, guardian links and club roles), DeletionRequests, Notifications, MailLog,
   Audit, System, Config, Announcements, Logs, Database, S3Sweep, Reference and I18n.
3. **New screens:**
   - **Our admin: Klubovi.** List and search; create a club (OIB checked) with the first
     president's e-mail; the status switch (`setup` → `active`, `paused`, `closed`), behind a
     confirmation and audited; the contract record with the signed DPA PDF and the plan; a
     placeholder for the onboarding checklist (task 07 fills it). Placeholders for Zahtjevi
     klubova and RNO registar (task 07).
   - **The board:** a club switcher (the clubs where I hold a board role); **Postavke kluba**
     (the president: club data, the tax profile, bank accounts, logo, contact, the settings of
     PLAN §6 with the plan's defaults); **Uloge** (invite by e-mail with a role and, for a coach
     or team manager, the groups; the list, change, revoke; who may give which role as PLAN
     §2.1).
   - **The menu per role** as PLAN §2.5 lists it. Items built later (Pregled, Članovi, Grupe i
     sezone, Upisi, Članarine, Izvadci i uplate, Dužnici i opomene, Blagajna, Uprava,
     Obavijesti, Ankete i odluke) show a placeholder that names its task (PLAN §11).
   - A coach or team manager who signs in to srv gets a clear "the console is for the board;
     open the app" page.
4. **Step-up re-authentication** (re-enter the password for a short-lived token), in the API
   and srv: for the club's IBAN and for changing the president now; later tasks use it for the
   criminal-record data (PLAN §2.5). Reuse weAndMe's or mojaRunda's.
5. **i18n:** srv in hr and en. `CheckI18nKeys` passes.
6. **`app/CLAUDE.md`:** library rules, i18n, the srv layout, the role-based menu, step-up.
7. `bin/syncVersion.js` reaches the new package; add the work to `CHANGELOG.md`,
   `HRCHANGES.md` and `ORDERTODO.md` ("try the console"), and update the root `CLAUDE.md`.

Checks:
- `npx tsc --noEmit`, the srv build and `CheckI18nKeys` pass.
- With the local API and the demo seed: our admin creates a club and the president's
  invitation; the president signs in and sees only their clubs; the president changes the IBAN
  only after step-up; the secretary invites a coach for a group; a treasurer sees no Uloge; the
  status switch is in the audit.

Done when:
- the checks pass and `app/CLAUDE.md` is written
- the result lists the screens, what is a placeholder, anything I must do by hand, and the
  `~/_mycode/_docs/PORTS.txt` rows I should change to built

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

## Run 2026-11-11 19:59 · DONE
- session: `06e1be11-796b-40dd-85fd-b29d9511fbe7` → VS Code Past Conversations ("task: 03-platform-library-and-srv") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 06e1be11-796b-40dd-85fd-b29d9511fbe7`
- log: `tasks/watch.sh 20261111-191335-03-platform-library-and-srv.jsonl`
- time: 2734s · cost: $24.6

The console (srv), the shared library and the assets are built in `~/_mycode/naTerenu/app/`, and every check in the task passes against your local database. Nothing was committed or deployed, no mail was sent, and nothing is still running.

## Checks
- **Typecheck and build:** `npx tsc --noEmit` passes for the console and the library. `npm run build:dev` passes, the bundle has no react-native in it, and `dist/.htaccess` is there.
- **Translations:** `bin/CheckI18nKeys.sh --all` passes, hr and en. All 278 API error codes have text in both languages.
- **API:** build, eslint, jest (206 tests) and the check scripts pass. Task 02's curl run still passes, 196 of 196.
- **New curl run `api/bin/e2eTask03.sh`:** 63 of 63.
- **Headless Chrome on the console:** 109 of 109, no page errors and no unexpected API failures. It covers every check in the task:
  - our admin creates a club and the president's invitation, and the status switch is in the audit;
  - the president sees only their club and changes the IBAN only after the password;
  - the secretary invites a coach for a group;
  - the treasurer has no Uloge, also by URL.

**One deviation in how I tested:** the demo logins are stored nowhere, so I could not sign in as them. The runs made their own accounts and clubs beside the demo data; the demo clubs and users were only read.

## Screens
- **Our admin:**
  - **Klubovi:** search, status filter, a new club with the OIB check and the first president's e-mail.
  - **The club's page:** the status switch behind a confirmation (closing needs the club's name typed), the plan, the contract record with the signed DPA PDF, the board and its invitations.
  - **Ugovori i paketi:** every club with its plan and whether a signed DPA is on record.
- **The board:**
  - **Club switcher:** only clubs where the person holds a board role.
  - **Postavke kluba** (president): club data, tax profile and what it switches, bank accounts, contact, logo, the settings with their defaults.
  - **Uloge** (president and secretary): invite by e-mail with a role and groups, change groups or role, remove, revoke. The secretary is offered only coach and team manager.
- **Coach or team manager:** a page saying the console is for the board and their work is in the app. An account with no club role is refused at sign-in.
- **Kept from weAndMe**, in hr and en: Users, UserDetail (with club roles, children and guardian links), DeletionRequests, Notifications, MailLog, Audit, System, Config, Announcements, Logs, Database, S3Sweep, Reference, I18n.

**Placeholders, each naming its task:**
- Pregled (25), Članovi (08), Grupe i sezone (08), Upisi (11), Članarine (12, 13), Izvadci i uplate (14), Dužnici i opomene (15), Blagajna (22, 23), Uprava (20, 21, 25), Obavijesti (19), Ankete i odluke (24).
- Zahtjevi klubova (07), RNO registar (07).
- The onboarding checklist on a club's page (07); it shows four lines that can already be checked.

## Decisions you may want to check
- **Base:** I copied mojaRunda's port of weAndMe's library and console, because it is already in hr and en and has the role-based menu, then removed everything about venues.
- **Step-up for the president:** the API already had it for the IBAN. I added it for giving the president's role and for taking one away, for the club's president and for our admin. This changed one stored procedure (`ClubRoleRemove` got a parameter); the DB version stays 1 and it is already imported.
- **Who sees which menu item:** the president all; the secretary members, structure, paperwork and Uloge; the treasurer only the money items. The plan says the treasurer sees members' names, but lists no Članovi screen for them in srv, so I left it out.
- **"Change the role"** is two calls: the new role is given, then the old one removed. If the second fails, the person shows with both and the screen says so.
- **Not in Postavke kluba yet:** sports with their medical interval and the safeguarding contact (task 07), reminder steps (task 15). The API has no routes for them.
- **Ugovori i paketi** is an overview only; the contract itself is edited on the club's page.
- **Wording:** board-facing Croatian uses "vi"; the platform screens only we see keep "ti".
- **Placeholder icon:** "NT" on green.
- **Languages:** hr and en only; mojaRunda's de and it are dropped.

## What you do by hand
1. **`~/_mycode/_docs/PORTS.txt`:** change the naTerenu srv rows **5973** and **4973** to built (and API 5190 if not done yet). 8095, 4975, 5974 and 4974 stay reserved.
2. **Try the console:** `npm run start:dev` in `api/`, `npm run dev` in `app/src/naTerenuSrv`, then open http://localhost:5973 with your demo logins. `ORDERTODO.md` section 5 says what each role should see.
3. **Test rows:** the runs left accounts `e2e3-*` and `e2e3b-*@example.com`, clubs "E3 …" and "E3B …", and more "E2E …" clubs in `naTerenu_code`. The command in `ORDERTODO.md` section 2 gives a clean database with new demo logins.

Also updated: `app/CLAUDE.md` (new), `api/CLAUDE.md`, the root `CLAUDE.md`, `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md`. `bin/syncVersion.js` already reached the new package.

STATUS: DONE
