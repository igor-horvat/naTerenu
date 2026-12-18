---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 2c70a164-347f-41e7-bd49-7c30f1052971
---
# 02 · Platform: the API and the database from weAndMe, with persons, guardian links, clubs and roles

Why: Na Terenu gets weAndMe's platform (PLAN §1, §5.1), as mojaRunda, iZgrada and naRedu did:
sign-up, login, per-device sessions, consents, mails, push, realtime, alerts, export / delete /
erase, audit, flags, maintenance, the version gate, S3, the jobs worker. Unlike those ports,
**persons stay** (weAndMe's people), and each adult is tied to each child separately by a
**guardian link**; weAndMe's household is not ported (PLAN §8 decision 9). On top, this task builds what
every later task needs: clubs with the tax profile and status, roles per (user, club),
invitations to a role, the active club, the plan gate and field encryption. The product starts
in task 07.

Read first:
- `docs/PLAN.md`: the summary, §1 (all), §2.1, §3.1 (steps 3–6), §3.2 (steps 4–5), §5.1–5.3,
  §5.7, §5.12, §6 (Platform; Persons and guardians; Clubs), §8 (decision 9), §9 questions 9 and 25, §11.
- Root `CLAUDE.md`.
- Source: `~/_mycode/weAndMe/api/` and its `api/CLAUDE.md`.
- How the earlier ports went (the tasks and their results):
  `~/_mycode/mojaRunda/tasks/done/04-platform-api-and-database-from-weandme.md`,
  `~/_mycode/iZgrada/tasks/done/01-platform-api-and-database-from-weandme.md`,
  `~/_mycode/naRedu/tasks/done/02-platform-api-and-database-from-weandme.md`. Reuse their fixes,
  but copy the code from weAndMe. iZgrada's `buildings` module, its invites and its active
  building are the model for clubs, invitations and the active club; mojaRunda's venue-mode
  guard is the model for the club-status guard.

What to do:

1. **Root files exist already** (`APPVERSION.txt`, `bin/syncVersion.js`, `bin/tagVersion.sh`,
   `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md`, `.gitignore`, `CLAUDE.md`): don't recreate
   them. Check `bin/syncVersion.js` and `bin/tagVersion.sh` against the API you build, add this
   task's work to `CHANGELOG.md` and `HRCHANGES.md` (Croatian), put what I must do by hand in
   `ORDERTODO.md`, and update the root `CLAUDE.md` ("Nothing … is built yet", the pointer to
   `api/CLAUDE.md`).
2. **Copy `api/`** without `node_modules`, `dist`, `logs`, `backups`, `export`, `uploads`,
   `.env`, `TEMPPASS.md`. Rename as PLAN §1.2 says: package `naterenu-api`, pm2 names, server
   paths, Swagger title; user-facing text says **Na Terenu**.
3. **Keep** the platform of PLAN §5.1: the modules listed there, the reminder queue and its
   worker, the jobs worker with a lock (iZgrada's `common/dailyJob`, emptied of feeders), PDF
   (iZgrada's `common/pdf/`, pdfkit with Noto Sans), realtime with rooms per user and per club.
4. **Persons and guardian links** (PLAN §2.1, §3.2 step 4, §5.1 table, §6 Persons and
   guardians; decided 11.11.2026: **no family or household record**, each adult is tied to each
   child separately: mum, dad, perhaps a grandmother or grandfather):
   - `people` → **`Persons`**: one row per human, `UserID` NULL for a child without an account,
     `PersonEnsureMember`, `PersonAccountSync`. Every account has its own person.
   - **`Guardian`**: one row per (child person, adult user), with the relation (mother / father
     / legal guardian / grandmother / grandfather / other) and the level (`full` = guardian,
     `helper`; mother, father and legal guardian default to full, the others to helper). Unique
     per pair; at most 6 active per child. Whoever adds a child is its first guardian (full).
   - **`GuardianInvite`**, on the mechanics of weAndMe's household invitation: a guardian
     invites an e-mail for one or several of their children, with the relation and the level;
     `/invite/<token>` (14 days; a new one revokes the old; only the token's SHA-256 stored);
     the link attaches only on a verified e-mail. An existing account gets an alert and confirms.
   - **The rules:** two adults of one child share only that child: each sees the child's other
     adults by name and relation, never their contacts or their other children. A guardian can
     remove a helper, change a helper's level, and remove themself; a guardian cannot remove
     another guardian (our admin can, audited; the secretary's route comes in task 10). A helper
     cannot invite. When a child's last guardian goes (removed, or the account deleted), a
     person that nothing else points at is erased.
   - **`MemberAccessCheck`'s base**: one proc that answers "may this user act for this person,
     and at which level" (own person, or a guardian link). Tasks 08 and 10 put the club member
     on top of it.
   - **The household is not ported**: no owner, no roles, no join code, no hand-over rule. Its
     code goes to `api/docs/reference/`.
   - **A child's own account only from 16**: an invitation to a child's e-mail attaches the
     account to the existing person; under 16 the API refuses (PLAN §3.2 step 5).
5. **Drop** everything of PLAN §5.2, with its tables, procs, DTOs, error codes, mail templates,
   S3 prefixes, export / erase sections and specs; store billing, billing, `StoreProducts`.
   **Messages, the calendar and `school` are not ported here** (tasks 18, 16 and 08 port them):
   leave them out of the build and the database, and put their code, with households and people
   as they were, in `api/docs/reference/` so those tasks can compare. Rewrite
   `UserDataExportGet`, `AdminUserErase`, `S3ReferencedKeysGet`, the sign-up procs, the admin
   dashboard procs and `dropAllProcedures.sql` / `dropAllTables.sql` to match. Grep every proc,
   table file and TS file for each dropped table name.
6. **Clubs and roles** (PLAN §2.1, §5.3, §6 Clubs):
   - `Club` with the tax profile (legal form, in VAT, profit-tax payer, bookkeeping), the status
     (`requested` / `setup` / `active` / `paused` / `closed`), a country column (HR), the slug
     and the settings columns of §6 with the plan's defaults; `ClubBankAccount`; `ClubContract`
     (our admin only; the DPA PDF in S3, disk in code).
   - `ClubRole` (president / treasurer / secretary / coach / team manager; several rows per
     user in one club; a coach's and a team manager's role names its groups).
   - `Season`, `Section`, `Group`, `GroupCoach`: **only the tables and what roles and the seed
     need.** Their screens and procedures are task 08.
   - Every procedure takes the caller's UserID and checks the role in that club. No route trusts
     a club ID from the request without that check. No club and no role in the JWT.
   - **Invitations to a role** by e-mail, with iZgrada's rules: an existing account with that
     verified e-mail gets the role at once, with an alert and a mail; a new e-mail gets
     `/invite/<token>` (14 days; a new invitation revokes the old one; only the token's SHA-256
     is stored) and the role attaches only on a verified e-mail, never by phone. Who may give
     which role: the table in PLAN §2.1.
   - `UserSettings.ActiveClubID`: the "Klub" mode club, settable only to a club where the user
     has a club role.
   - **Our admin** (`Role 0`): create a club with its first president's e-mail, the contract
     record, the status switch, all audited. The club request and the RNO lookup are task 07.
   - **The club-status guard**, one function every writing procedure calls: `closed` takes no
     writes; `paused` is read-only; `setup` sends nothing to parents. Put the "may this club
     send?" check in one place the later tasks call (invitations to a board role still go out in
     `setup`: PLAN §3.1 step 5).
   - **`ClubPlans`** (free, uprava) and `ClubEffectivePlanGet` as the one gate, from weAndMe's
     `Plans` and `UserEffectivePlanIDGet`, with `beta_all_free` on in `AppConfig`.
   - One **OIB checksum** helper (ISO 7064, MOD 11,10; mojaRunda's), in TypeScript and in a proc.
   - **Field encryption** (PLAN §5.7): `common/crypto/` after iZgrada's `chat/chatCrypto.ts`,
     AES-256-GCM with a key from `.env` and a keyed hash (HMAC) for equality checks. Nothing
     is encrypted yet: build and test the helper; tasks 08 (OIBs) and 18 (chat texts) use it.
7. **Users:** sign-up with name, e-mail and password (phone optional). Keep weAndMe's LangID
   numbering (1 EN, 5 HR): hr is the default, en exists; mails in hr and en. Default time zone
   `Europe/Zagreb`. Signing up creates the user's own person, and nothing else.
8. **Database:** `naTerenu_code`, user `naTerenuDbUser`, **a fresh start at DB version 1**
   (`mysql/tables/` holds the final state; `mysql/transform/` holds only a README that copies
   weAndMe's rules for the next transform). Bring it up with `bin/createTablesInDB.sh` and
   `bin/saveProceduresInDB.sh`. If no MySQL login you can find may create the schema or the
   user, write `api/bin/createDBAndUser.sh` (it asks for the root password and stores nothing),
   put the exact command in your questions, and carry on with everything that doesn't need the
   database. Never touch another project's schema.
9. **Config** (PLAN §1.2–1.5):
   - Ports 5190 / 5191 / 5192. CORS lists exactly the origins of §1.3 per profile.
   - All hosts in `api/src/configs/hosts.ts` (§1.5; `naterenu.hr` is a placeholder). Bundle ids
     `hr.naterenu.app` (`.dev`, `.code`). Version gate `AppName` values `naterenu`, `srv`, `web`.
   - `.env.example` with weAndMe's key names plus the new ones (the field-encryption key, bucket
     names). A local `api/.env` for `naTerenu_code` through `bin/ensureSecrets.sh`. Files on
     disk under `api/uploads/` when no bucket is set. Mail is only logged in the code profile.
10. **Demo seed** (code profile only, `bin/seedDemo.sh`; PLAN §11 task 02): "NK Primjer" with a
    president, a treasurer, a secretary, two coaches, a season, a section and three groups;
    parents with children: a child with a mother, a father and a grandmother as helper; two
    siblings whose parents each have a link to both; a parent alone with one child; a child of
    16 with an own account; a second club ("KK Primjer") where one of those parents holds a
    role. Member records come in task 08: write the seed so that task can add them to the same
    persons. The
    script prints the passwords; they are stored nowhere else.
11. **Docs:** `api/CLAUDE.md` for Na Terenu (commands, layout, error-code ranges, the rules of
    PLAN §5.1 and §5.12, roles per club, persons and guardian links, the status guard, the plan gate), short and
    true. `api/docs/RUNBOOK-environments.md` adapted (written, not carried out; it says where
    the encryption key is kept).

Checks:
- `pnpm install`, `npm run build` and `npx jest` pass (the kept specs, plus new specs for club
  roles, invitations, the active club, the status guard, the guardian rules (levels, who removes whom, the limit of 6, what one
  adult sees of another), the under-16 refusal,
  the OIB checksum and field encryption).
- It boots on 5190: `GET /api/v1/check` gives 200 and Swagger renders.
- A curl run end to end, with no proc errors: sign-up → verify (token from the log or DB) →
  login → refresh → forgot / new password; a mother adds two children and invites the father to
  both and a grandmother to one as helper; they accept; the grandmother sees only that child and
  cannot invite; the father cannot remove the mother; our admin creates a club with the president's e-mail; the president accepts,
  invites a secretary and a coach for one group; the coach sets the active club; a coach of club
  A gets 403 on club B; a `closed` club refuses a write.
- `bin/CheckErrorCodes.sh` and the other kept checks pass.
- A grep for `santa|birthday|ModuleGuard|storeBilling|weAndMe|weandme` finds nothing outside
  `api/docs/reference/` (except a "ported from weAndMe" note).

Done when:
- every check passes and `api/CLAUDE.md` is written
- the result lists what was kept, what was dropped, what did not work locally, what I must do by
  hand (SQL to run, buckets, server), and the `~/_mycode/_docs/PORTS.txt` rows I should change
  from "reserved, not built" to built

Rules:
- `docs/PLAN.md` is the spec. Where this task and the plan differ, follow the plan and say so in
  the result. Open questions (§9) use the plan's recommendation.
- weAndMe, mojaRunda, iZgrada and naRedu are read-only: copy from them, never change them.
- Write nothing outside `naTerenu/` (also not `_docs/PORTS.txt`). Never overwrite
  `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No `git init` and no commits (PLAN §8 decision 6). No deploy, no real e-mail.
- pnpm only. Never copy another project's secrets, SES or S3 keys.
- Run no background agents or background commands. Finish everything in the foreground before
  the STATUS line.
- Register, sign up for and buy nothing; contact nobody.

## Run 2026-11-11 15:24 · QUESTIONS
- session: `2c70a164-347f-41e7-bd49-7c30f1052971` → VS Code Past Conversations ("task: 02-platform-api-and-database-from-weandme") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 2c70a164-347f-41e7-bd49-7c30f1052971`
- log: `tasks/watch.sh 20261111-141949-02-platform-api-and-database-from-weandme.jsonl`
- time: 3858s · cost: $38.58

The API is built in `~/_mycode/naTerenu/api/` and every check in the task passes, but against a throwaway MySQL, not yours. No MySQL login I could find may create `naTerenu_code`, so that one step is yours (question 1). The throwaway ran on port 3399 with its data in `/tmp` and is deleted; your MySQL on 3306 was not touched, and nothing is still running.

## Checks
- **Build and tests:** `pnpm install`, `npm run build` and eslint pass. `npx jest`: 22 suites, 205 tests, including the new specs the task lists (plus the PDF helper).
- **Boot:** the API starts on 5190, `GET /api/v1/check` gives 200, Swagger renders 123 routes.
- **Curl run:** 196 checks, all passed, no proc errors, no mail sent, no token or password in the log. It covers the whole flow in the task and is saved as `api/bin/e2eTask02.sh`. It also covers the limit of 6, an existing account confirming, paused and setup clubs, the contract PDF, the plan gate, export, erase and the reminder queue.
- **Check scripts:** `CheckErrorCodes`, `CheckEraseCoverage`, `CheckS3UrlColumns`, `CheckDbTimezones` and `PackageCheckDeprecated` pass.
- **Grep:** `santa|birthday|ModuleGuard|storeBilling|weAndMe|weandme` finds only "ported from weAndMe" notes outside `api/docs/reference/`.
- **Demo seed:** loaded and read back through the API (roles, groups, links, levels, the 16-year-old's own account, the second club).

## Kept, dropped, added
- **Kept:** the platform modules of PLAN §5.1, the reminder queue and its worker (no feeders), the jobs worker with database locks, PDF with Noto Sans, and realtime rooms per user and per club.
- **Dropped:** everything in PLAN §5.2, store billing, billing, `StoreProducts`, phone-only sign-up and weAndMe's 54 transforms. The household is not ported.
- **Not in the build, kept as reference:** households, people, messages, calendar, school, plans and reminders, as they were, in `api/docs/reference/`.
- **Added:** `Persons`, `Guardians`, `GuardianInvites`, `PersonAccessCheck`; clubs with tax profile and status, bank accounts, contracts, roles with groups, role invitations, the active club; `ClubWriteCheck` and `ClubSendCheck`; `ClubPlans` with `beta_all_free` on; the OIB checksum in TypeScript and a proc; field encryption (tested, nothing encrypted yet).
- **Database:** 38 tables and 143 procs at version 1.
- **Docs:** `api/CLAUDE.md`, the runbook (not carried out; it says where the encryption key is kept), root `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md`, `CLAUDE.md`.

## Decisions you may want to check
- **Starting point:** I copied weAndMe's `api/`, then took mojaRunda's emptied version of the platform files and rebuilt persons, plans and reminders from weAndMe.
- **Names:** tables are plural (`Persons`, `Clubs`, …). The plan's `Group` is `ClubGroups` because GROUPS is reserved in MySQL 8. One table, `GroupCoaches`, holds the groups of both coach and team-manager roles.
- **403 vs 406:** only the access refusals give 403 (not your club, role not allowed, not your person, …); every other refusal stays 406.
- **Last president:** a club's last president cannot be removed, erased or ask for deletion. This is my addition, in the spirit of weAndMe's owner rule.
- **Helper level:** a guardian can change a helper to guardian, but never another guardian's level.
- **Own account for an existing account:** refused if that account already has children or parents in the app.
- **CORS:** the code profile also allows the same ports over LAN addresses, so a phone can reach the Mac. That is not strictly "exactly §1.3".
- **Server database users:** the runbook names them `naTerenuDbUserDev` and `naTerenuDbUserProd`, so dev cannot reach prod; locally it is `naTerenuDbUser`, as in the plan.
- **`bin/tagVersion.sh`:** it would have tagged the parent `~/_mycode` repository, so it now refuses until Na Terenu has its own.
- **Left out:** no photo upload for a person yet (the column exists). Consent versions are a placeholder date until task 04 writes the drafts.

## What did not work locally
Only the real database. `tagVersion.sh` stops at "no repository of its own", as intended.

## What you do by hand
- **Now:** create the database (question 1).
- **`~/_mycode/_docs/PORTS.txt`:** change the naTerenu API row **5190** from "reserved, not built" to built. 5191 and 5192 are in the config but not deployed. The other rows stay reserved.
- **Later, on the server** (all in `api/docs/RUNBOOK-environments.md`): the domain, SES, buckets `staronaut-naterenu` and `staronaut-naterenu-dev`, the two homes and databases. On prod, copy `FIELD_ENCRYPTION_KEY` into your password manager right after `ensureSecrets.sh` makes it: losing it loses every OIB and chat text.

## Questions
1. Please create the local database. The script asks for the MySQL root password at its own prompt and stores nothing; the `naTerenuDbUser` password is already in `api/.env`.
   ```bash
   cd ~/_mycode/naTerenu/api
   bash bin/createDBAndUser.sh
   printf 'YES\n' | bash bin/createTablesInDB.sh   # prints the demo logins once: copy them
   bash bin/saveProceduresInDB.sh
   bash bin/CheckDbTimezones.sh
   ```
   Then move this task back to `todo/`, and the next run repeats the checks and `bin/e2eTask02.sh` on the real database.
2. Are the decisions above all right? The main ones are the last-president rule, 403 only for access refusals, and the LAN origins in the code profile.

STATUS: QUESTIONS

## Your answers
<!-- Write answers here, then move this file back to todo/. The same session continues. -->
db done

## Run 2026-11-11 19:13 · DONE
- session: `2c70a164-347f-41e7-bd49-7c30f1052971` → VS Code Past Conversations ("task: 02-platform-api-and-database-from-weandme") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 2c70a164-347f-41e7-bd49-7c30f1052971`
- log: `tasks/watch.sh 20261111-191101-02-platform-api-and-database-from-weandme.jsonl`
- time: 139s · cost: $51.2

The API now runs and passes every task 02 check against your real `naTerenu_code` database on 3306. Nothing is still running and port 5190 is free.

## Checks on the real database
- **Database:** 38 tables, 143 procs, version 1, with the demo data you loaded.
- **Build and tests:** `npm run build` and eslint pass. `npx jest`: 22 suites, 205 tests, all passing.
- **Boot:** the API starts on 5190, `GET /api/v1/check` gives 200, and Swagger renders.
- **Curl run (`bin/e2eTask02.sh`):** 196 passed, 0 failed, no proc errors, and nothing in the API's error log.
- **Check scripts:** `CheckErrorCodes`, `CheckEraseCoverage`, `CheckS3UrlColumns` and `CheckDbTimezones` all pass.
- **Grep:** `santa|birthday|ModuleGuard|storeBilling|weAndMe|weandme` finds only "ported from weAndMe" notes outside `api/docs/reference/`.

## What changed this run
Only the root `ORDERTODO.md`: the database step is marked done.

## Test rows left in your database
The curl run wrote its test data beside the demo data:
- accounts `e2e-<run>-*@example.com`;
- two clubs "E2E <run> A / B";
- a small contract PDF under `api/uploads/`.

For a clean database with new demo logins:
```bash
cd ~/_mycode/naTerenu/api
printf 'YES\n' | bash bin/createTablesInDB.sh
bash bin/saveProceduresInDB.sh
```

## Decisions kept
You didn't comment on question 2, so I kept all the decisions listed in the first run's result. The three I had flagged:
- A club's last president cannot be removed, erased or ask for deletion.
- Only the access refusals give 403; every other refusal stays 406.
- The code profile's CORS also allows the same ports over LAN addresses. Say if you want that removed.

## What you still do by hand
- **`~/_mycode/_docs/PORTS.txt`:** change the naTerenu API row **5190** from "reserved, not built" to built. 5191 and 5192 are in the config but not deployed; the other rows stay reserved until tasks 03–06.
- **Later, on the server** (steps in `api/docs/RUNBOOK-environments.md`):
  - the domain;
  - SES, including production access;
  - buckets `staronaut-naterenu` and `staronaut-naterenu-dev`;
  - the two homes and their databases.
- **On prod:** copy `FIELD_ENCRYPTION_KEY` into your password manager right after `ensureSecrets.sh` makes it.

To repeat the check: `cd ~/_mycode/naTerenu/api && npm run start:dev`, then in a second terminal `bash bin/e2eTask02.sh`.

STATUS: DONE
