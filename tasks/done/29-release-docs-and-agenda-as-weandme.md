---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 81699aae-025c-4c04-82e4-ea0eb7de2655
---
# 29 · Release documents and the agenda as weAndMe's: the "read first" table, `ORDERTODO`, `PUBLISHNEWcode/dev`, `UPUTE.md`, the `/changes` files

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16, round 8). Every app follows one release agenda
(`~/_mycode/_docs/BUILD-SCHEMA.md` §3). Na Terenu is a **public app**: the Expo app for parents, players, coaches and the
board (also built for the web), the console (`naTerenuSrv`), the site (`naTerenuWeb`) and the API. Its first version
(tasks 02–28) is built and rehearsed (`docs/REHEARSAL.md`), but has not been released or deployed.

**naTerenu's rules (`CLAUDE.md`) hold in every step of this task and of tasks 30–39:**
- `docs/PLAN.md` is the spec: where a task changes something the plan names, update the plan in the same task;
- **no git repository yet** ("git later", 2026-11-11): never `git init`, never commit;
- **never rebuild or re-seed `naTerenu_code`.** The owner's own test accounts live in it, and the demo passwords are
  stored nowhere;
- database work happens on a throwaway MySQL only (as `api/bin/rehearsal.sh` does);
- an API you start runs through `api/bin/withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`, mail only logged;
- never overwrite the idea and research files in `docs/`;
- `bash api/bin/rehearsal.sh` still passes at the end.

weAndMe (`~/_mycode/weAndMe`), eventDrawMe, mojaRunda and iZgrada are **read-only sources**.

Sources:
- `~/_mycode/eventDrawMe/tasks/done/15-release-0.1.0-and-release-flow-as-tempolab.md` (the closest recipe);
- `~/_mycode/weAndMe/tasks/done/29-release-runbooks-root-claude-md.md` and `33-upute-and-build-check-without-phone.md`;
- the result files in weAndMe and eventDrawMe: `CLAUDE.md`, `ORDERTODO.md`, `PUBLISHNEWcode.md`, `PUBLISHNEWdev.md`,
  `UPUTE.md`, `HRCHANGES.md`, `api/ORDERTODO.md`;
- the `/changes` skill, `~/.claude-igor.ihorvat/skills/changes/SKILL.md`, for the formats. Follow it; don't change it.

What to do:
1. **The root `CLAUDE.md`**: add weAndMe's **"What to read for what"** table:
   - `docs/PLAN.md`, `app/CLAUDE.md`, `api/CLAUDE.md`;
   - `ORDERTODO.md`, `PUBLISHNEWcode.md`, `PUBLISHNEWdev.md`, `UPUTE.md`, `api/ORDERTODO.md` with the runbook;
   - `docs/REHEARSAL.md`, `docs/GO-LIVE.md`, `docs/ACCOUNTANT-questions.md`, `docs/legal/`, `tasks/README.md`.

   Add its **"Across the repo"** rules:
   - the version only in `APPVERSION.txt`;
   - `/changes` and `[Unreleased]`;
   - **a finished task that changes the app writes its phone checks into `UPUTE.md` §6, in Croatian, newest on top**;
   - never a bare `eas update` / `eas submit`.

   Keep every rule it has. Its layout section is long (17 KB, task by task): leave the history in `CHANGELOG.md` and
   keep the section to what a new session needs.
2. **`ORDERTODO.md` in the agenda's order** (`BUILD-SCHEMA.md` §3):
   1. the version;
   2. what changed, with a table of the files `/changes` fills: `CHANGELOG.md`, `HRCHANGES.md`, and every
      `assets/changelog.json` outside `node_modules`;
   3. the checks, the rehearsal included;
   4. a build check without the phone;
   5. the local DB, migrated in place, never rebuilt;
   6. the server, API first, then the console, the site and the web app;
   7. the phone;
   8. the phone checks in `UPUTE.md` §6;
   9. git.

   Git starts "later" (PLAN §8 decision 6): then `git init`, `HI:` and `bin/tagVersion.sh`. Until then say so. After
   the agenda comes the over-the-air part.

   Today's `ORDERTODO.md` is the list of what waits for the owner, per task (02–28). Keep every open item: move it
   under a last part, **"Waiting for you, per task"**, unchanged, and drop nothing.
3. **`PUBLISHNEWcode.md`** (a new version on your phone, by cable) and **`PUBLISHNEWdev.md`** (A: a new build to
   TestFlight / Play internal; B: a fix over the air; C: when the dev / prod EAS project is created).
   - Move the content of `PUBLISHNEWVERSION.md` into them and into `ORDERTODO.md`, without losing anything, then
     delete `PUBLISHNEWVERSION.md`.
   - Fix every reference to it (grep the repo; leave `tasks/done/` alone).
4. **`api/ORDERTODO.md`**: check it against weAndMe's:
   - the pre-ship checks: `pnpm test`, the rehearsal, `CheckErrorCodes`, `CheckEraseCoverage`, `CheckDbTimezones`,
     and `test:platform` once task 33 names it;
   - the migration ladder.
5. **`HRCHANGES.md`**: today its blocks start with "Neobjavljeno — 13.11.2026.". Check them against the skill's format
   and make them the form `/changes` expects for unreleased work, keeping every line. `CHANGELOG.md` is already in the
   `[Unreleased]` form.
6. **`UPUTE.md`** in Croatian, in weAndMe's shape:
   - once; before every build; the dev build with Metro; the web app; every day; when a build fails;
   - **§6 "Što provjeriti na mobitelu"**, newest on top. It starts with one section, "Prije prvog izdanja: cijela
     aplikacija", written from the done tasks' results and `docs/REHEARSAL.md`, with the app's own labels:
     - Moje: Moja djeca, Plati, the RSVP, Svlačionica;
     - Klub: members, Danas, attendance, Dužnici, the treasury, the books, polls;
     - signing up by the club's form;
     - the web app.

     Check every label against the source, and don't invent features;
   - when something is wrong, and *Pomoćne naredbe*.

   Every command starts with its own `cd`.
7. **No release now.**

Docs only, no code. Add an `[Unreleased]` section to `CHANGELOG.md`. Don't commit, and don't `git init`.

Done when:
- `CLAUDE.md` has the table and the rules;
- `PUBLISHNEWVERSION.md` is gone and nothing refers to it;
- `ORDERTODO.md` follows the agenda and still has every open item;
- `PUBLISHNEWcode.md`, `PUBLISHNEWdev.md`, `api/ORDERTODO.md` and `UPUTE.md` follow weAndMe's shape;
- `/changes` can find every changelog from `ORDERTODO.md`;
- every command starts with its own `cd`.

## Run 2026-11-20 10:42 · DONE
- session: `81699aae-025c-4c04-82e4-ea0eb7de2655` → VS Code Past Conversations ("task: 29-release-docs-and-agenda-as-weandme") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 81699aae-025c-4c04-82e4-ea0eb7de2655`
- log: `tasks/watch.sh 20261120-101955-29-release-docs-and-agenda-as-weandme.jsonl`
- time: 1317s · cost: $11.12

I rewrote naTerenu's release documents in weAndMe's shape. Nothing was released, deployed, committed or `git init`'d, and `naTerenu_code` was not touched. `bash api/bin/rehearsal.sh` passed twice (201 passed, 0 failed), the second run after all edits.

**What changed**
- **`CLAUDE.md`**:
  - The 17 KB task-by-task layout is replaced by a short "Where it stands" plus the layout tree; the history stays in `CHANGELOG.md`.
  - Added the "What to read for what" table and the "Across the repo" rules, including the `UPUTE.md` §6 rule.
  - Every old rule is kept. I added the ones your task lists, such as never rebuilding `naTerenu_code` and keeping the rehearsal passing.
- **`ORDERTODO.md`**:
  - The nine agenda steps come first. Step 2 has the table of the four files `/changes` fills, so the skill can find them. Step 3 includes the rehearsal. Step 9 says git comes "later" and starts with `git init`.
  - Then the over-the-air part.
  - Then "Waiting for you, per task": your old list for tasks 02–28. A diff shows only its three pointers to the old runbook changed. I added a note that its § numbers are its own, and which of its items newer rules replace (the database-rebuild commands, the personal Expo account).
- **`PUBLISHNEWcode.md`** and **`PUBLISHNEWdev.md`** (new): part A is a new build, B a fix over the air, C creating the EAS projects. C keeps the old 12 steps.
- **`PUBLISHNEWVERSION.md`** is deleted, and its content moved into the files above. I fixed the pointers in `app/CLAUDE.md`, `docs/GO-LIVE.md`, two comments in `app.config.js`, and the comment and refusal message of `scripts/requireOtaProject.js` (I ran it: the message is right). The only places still naming it are this task's own file and the "Removed" line in `CHANGELOG.md`, which records the deletion.
- **`api/ORDERTODO.md`**: now has the checks before each deploy, the first release at DB 20, and the migration ladder `ver1_to_ver2` … `ver19_to_ver20`. It says `ver16_to_ver17` must run twice: the second run, after the procedures, backfills the treasury entries.
- **`HRCHANGES.md`**: the 28 "Neobjavljeno" blocks are now one `Neobjavljeno — 13.11.2026.` block. A script confirmed all 195 lines are kept, word for word and in order.
- **`UPUTE.md`** (new, Croatian): §6 starts with "Prije prvog izdanja: cijela aplikacija". A script checked every bold or italic label there against the Croatian locale files.
  - The app calls the chat "Poruke"; the word "Svlačionica" appears nowhere in the app, so §6 says "Poruke (Svlačionica)".
  - The books exist only in the console, so §6 sends you there through "Otvori konzolu".
  - None of §6 has been tried on a phone yet.
- **`CHANGELOG.md`** has a new `[Unreleased]` section for this task, and `docs/PLAN.md` §1.1 lists the new files.

**Fixed while moving the over-the-air text**
- An update is now written `"version": "0.0.1", "update": 1`, which the app's NOVOSTI screen already reads. The old text said `"0.0.2 · update 1"`.
- Any change to the `scripts` block in `package.json` changes the fingerprint, so it needs a new store build. The old text named only the `ios` / `android` scripts; I checked this in `@expo/fingerprint`'s source. The comment in `fingerprint.config.js` still has the old claim; I left it because it is code.
- The docs now say to create the EAS projects only after task 34. Task 34 changes the bundle id to `com.staronaut.naterenu` and the owner to `staronauts-team`, and the bundle id can't change after the first store build.

**Worth knowing**
- To run the rehearsal I installed the API's packages (`pnpm install --frozen-lockfile`, lockfile unchanged), so `api/node_modules` and `api/dist` now exist.
- Copies of every changed file as it was are in `/tmp/naterenu29-backup/`.

To look it over, read `ORDERTODO.md` from the top, then `UPUTE.md` §6. Then run `grep -rn PUBLISHNEWVERSION --exclude-dir=tasks .` in `naTerenu/`; it should find only the `CHANGELOG.md` line.

STATUS: DONE
