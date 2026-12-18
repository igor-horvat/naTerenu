---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 596a0cad-28ed-4d6f-9cb4-fe69b0caae61
---
# 41 · Server scripts: the `b2b` names become `gen`, the import prints the database version

From `~/_mycode/_docs/TODO4future.md`, "Server deploy and store build, the same way everywhere", items 1 and 2.
The owner decided on 2026-11-22: **every** `…ToAWSb2b.sh` / `…FromAWSb2b.sh` script is renamed `…gen`, not only the API export.
The same task runs in all 15 projects with an API (weAndMe 42, eventDrawMe 31, gFactorScore 33, heyVik 39, iZgrada 66, kenoLogic 12, mojaRunda 39, myBooks 51, myMails 09, myTasks 40, naRedu 36, sudokuXspace 48, tempoLab 82, wickLogic 35). It needs no other project's task: everything it needs is written here, so every copy comes out the same. The other projects are read only.

Why:
- `b2b` is the old work server (`~/_mycode/_docs/MIGRATION-PLAN.md`, "Old: b2b (work)"). Since 2026-11-02 the
  scripts upload to the new box, but their names still say b2b. All of them run on the Mac (they build, pack and
  `scp`), so no server cron calls them.
- `importInDBFromFile.sh` says "done" after a transform, but not which version the database is at now, so the next
  transform has to be found with `connectToDB.sh` and `SELECT MAX(Version)` by hand. kenoLogic's `applyTransform.sh`
  prints it; every copy takes that one extra.

What to do:
1. **Rename** with plain `mv` (this project has no git yet). Only `b2b` → `gen` in the name changes:
   - `api/bin/downloadDBExportsFromAWSb2b.sh` → `downloadDBExportsFromAWSgen.sh`
   - `api/bin/exportVersionToAWSb2b.sh` → `exportVersionToAWSgen.sh`
   - `api/bin/sendDBExportsToAWSb2b.sh` → `sendDBExportsToAWSgen.sh`
   - `app/bin/exportAppWebToAWSb2b.sh` → `exportAppWebToAWSgen.sh`
   - `app/bin/exportSrvToAWSb2b.sh` → `exportSrvToAWSgen.sh`
   - `app/bin/exportWebToAWSb2b.sh` → `exportWebToAWSgen.sh`
2. **Every place that names them.** Grep the whole project for `AWSb2b` (skip `node_modules`, `exports/`,
   `export/`, a generated `ios/` or `android/`): the scripts themselves (their usage lines and messages), the other
   scripts' comments (`basicExports.sh`, the `deploy*Version.sh` and `basic*Exports.sh` of each site, `getPrepareScript.sh`),
   `CLAUDE.md` files, `ORDERTODO.md`, `api/ORDERTODO.md`, `PUBLISHNEW*.md`, `UPUTE.md`, `api/docs/RUNBOOK-environments.md`,
   `docs/`, code comments and tests (`configEnv.example.ts`, `configEnv.spec.ts`, ...), drafts in `tasks/tbd/`.
   - **History stays as written:** released sections of `CHANGELOG.md`, `HRCHANGES.md` and the app's `changelog.json`,
     `tasks/done/`, `tasks/failed/`, dated logs.
   - Afterwards `grep -r AWSb2b` finds only history.
   - **The phone app's tree:** its `package.json` scripts are hashed into the fingerprint, so a script there that names
     one must not change without saying so. None did on 2026-11-22; if one does now, leave it and ask.
   - Outside this repo: if `~/_mycode/bin`, `~/_mycode/_docs/PORTS.txt` or `~/_cron` names one of this project's
     scripts, say which line in the result. Don't edit `~/_cron`.
3. **`importInDBFromFile.sh` prints the database version** after a successful import. Add this block right
   after its `echo "done"`, as written, in every project, so the copies stay the same:

   ```bash
   echo "done"
   # The version the database is at now, so the next transform is the one after it
   # (kenoLogic's applyTransform.sh did this; TODO4future item 1, 2026-11-22). A failed
   # read only warns: the import itself has worked.
   mysql --default-character-set=utf8mb4 -h ${HOSTNAME} -u ${USER} --password="${PASSWORD}" ${DATABASE} -N \
       -e "SELECT CONCAT('database version now ', MAX(Version)) FROM VersionDB;" \
       || echo "WARNING: could not read MAX(Version) from VersionDB." >&2
   ```

   Where the docs list the transform steps, say that each import prints "database version now N". Keep the
   `connectToDB.sh` / `SELECT MAX(Version)` step before the first transform: that is how you know where to start.
4. **Checks**, on the Mac only:
   - `bash -n` on every changed script.
   - `DRY_RUN=1 bash api/bin/exportVersionToAWSgen.sh`: everything builds and packs, nothing is uploaded. `tar tjf` the
     API archive: its `bin/` has the new names, and the sites' deploy scripts it had before.
     Delete the dry-run archives afterwards.
   - `importInDBFromFile.sh` against the local `naTerenu_code` database, with throwaway files in `/tmp` (nothing changes in
     the database): a file with `SELECT 1;` ends "done" and "database version now N" (N = the local `MAX(Version)`),
     exit 0; a missing file is refused, exit 1; a file with `SELEC 1;` ends "FAILED", exit 1, and prints no version.
   - The API's `npm test` if a test names one of the scripts.
5. **Write it down** as this project's `CLAUDE.md` says: `CHANGELOG.md` `[Unreleased]` (scripts and docs only, nothing for
   the phones; the server's `bin/` gets the new names with the next API archive), and the plan file if it lists the
   scripts. Say in the result how many files changed and anything you left as it was.

Follow this project's `CLAUDE.md` and its rules for tasks: never deploy, `ssh` or `scp` to the server, stop every
server you started.

Don't commit.

## Run 2026-11-22 02:47 · DONE
- session: `596a0cad-28ed-4d6f-9cb4-fe69b0caae61` → VS Code Past Conversations ("task: 41-server-scripts-gen-names-import-prints-version") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 596a0cad-28ed-4d6f-9cb4-fe69b0caae61`
- log: `tasks/watch.sh 20261122-022947-41-server-scripts-gen-names-import-prints-version.jsonl`
- time: 1049s · cost: $6.24

I renamed all six `…AWSb2b.sh` scripts to `…AWSgen.sh`, and `importInDBFromFile.sh` now ends a good import with "database version now N". All checks passed except one dry-run step, the app's web build; that refusal is older than this task and still needs your choice. Nothing was deployed, sent to the server or committed. `naTerenu_code` was only read.

**What changed: 29 files**
- **Renames** with plain `mv`, in `api/bin/` (3) and `app/bin/` (3).
- **New names in 25 files:** the scripts' own comments, the other scripts' comments, the sites' "Rebuild with:" lines, both `CLAUDE.md` files, `ORDERTODO.md`, `api/ORDERTODO.md`, `PUBLISHNEWdev.md`, the runbook, `docs/GO-LIVE.md`, code comments and the earlier unreleased changelog sections for tasks 04 and 06. Nothing has been released, so 0.0.1 ships with the new names. 20 of the 25 differ from my backups only by the rename.
- **The version block** is in `importInDBFromFile.sh` exactly as written, byte for byte the same as weAndMe's and naRedu's. The transform steps in `ORDERTODO.md` §5, the migration ladder in `api/ORDERTODO.md`, the runbook and `api/CLAUDE.md` now say each import ends "database version now N". The `SELECT MAX(Version)` step before the first transform stays.
- **Written down:** a `CHANGELOG.md` `[Unreleased]` entry for task 41, and §42 "what you do" in `ORDERTODO.md`. The root `CLAUDE.md` now says tasks 02–41. Nothing went into `HRCHANGES.md`, `changelog.json` or `UPUTE.md` §6, because nothing a user sees changed. `docs/PLAN.md` doesn't list these scripts.

**Checks**
- **`bash -n`:** all 15 changed scripts pass.
- **Dry-run export:** the API, the console and the site built and packed, and nothing was uploaded.
  - The app's web build is refused by `postWebExport.js` ("the development bundle talks to the production API"). This was already open as `ORDERTODO.md` §37, item 3.
  - With `SKIP_APPWEB=1` the whole run ends with exit 0.
  - The API archive's `bin/` has the same 22 files as before, and the sites' deploy scripts in it carry the new names. None of the archives contains the old name.
  - I deleted the archives and their `export/` folders.
- **Import against `naTerenu_code`:** `SELECT 1;` ended "done" and "database version now 20", exit 0; 20 is the local `MAX(Version)`. A missing file was refused with exit 1. `SELEC 1;` ended "FAILED", exit 1, with no version printed.
- **API `npm test`:** 1030 of 1030 passed, including `configEnv.spec.ts`, which names the export script.
- **Rehearsal:** 226 passed, 0 failed.
- **Afterwards `grep -r AWSb2b`** finds only history: `tasks/done/04` and `06`, `tasks/logs/`, this task's file, and the rename list in the new changelog entry.

**Decision for you: the fingerprint.** No `package.json` script names any of these scripts. But the app's `.gitignore` has a comment naming the web export script, and the fingerprint hashes that file. All four fingerprints changed because of it, and nothing else moved (before and after values are in the changelog). No store build or EAS project exists, so no phone is affected. To keep the old fingerprints, change that one comment back to `b2b`.

**Worth knowing**
- **A slip of mine, fixed:** my first replace also edited `tasks/done/04`, `tasks/done/06` and this task's own file. I restored all three from copies I had taken just before, and they match the originals.
- **Front-end builds:** the dry run left dev-profile builds in the console's, the site's and the app's `dist/`. A UI e2e run needs `npm run build:code` first.

**Outside the repo:** `~/_mycode/_docs/PORTS.txt` and `~/_cron` don't name any of this project's scripts. `~/_mycode/bin/checkplatform` mentions both name forms only in its generic `scripts-gen` check (lines 124–136, 278), which this project now passes.

**Left as it was:** an old rehearsal folder from 20 November (`/tmp/naterenu-rehearsal.S8Plg3`, not mine), and my pre-change copies of every edited file in `/tmp/nt41/backup`.

STATUS: DONE
