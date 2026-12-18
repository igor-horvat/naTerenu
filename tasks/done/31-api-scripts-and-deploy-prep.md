---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 06a5248e-0ede-4ca5-a972-724ac93a62c8
---
# 31 · API scripts and first-deploy prep as weAndMe's: shebangs, drop lists, script fixes, the pm2 name, the VersionDB seed

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16). Na Terenu has never been deployed, so names and steps can still change at
no cost. Its deploy scripts already point at the Staronaut box. weAndMe (`~/_mycode/weAndMe`) and eventDrawMe are
**read-only sources**.

**naTerenu's rules** are the same as in task 29:
- no git;
- **never rebuild or re-seed `naTerenu_code`**: `createTablesInDB.sh` and `seedDemo.sh` only on a throwaway MySQL;
- the rehearsal still passes.

Sources:
- `~/_mycode/weAndMe/tasks/done/30-api-scripts-and-tidy-ups.md` (items 1–3) and `34-api-and-scripts-from-mytasks.md`
  (item 6);
- `~/_mycode/eventDrawMe/tasks/done/22-api-deploy-prep-as-tempolab.md`;
- their `api/bin/` scripts.

What to do, in `api/`:
1. **Shebangs**: 16 scripts in `bin/` start with `#/bin/bash` (no `!`). Fix them, and run `bash -n` on each.
2. **The drop lists through a temp file** (`bin/createTablesInDB.sh`, `bin/saveProceduresInDB.sh`), as weAndMe's. The
   real list is replaced only when the `CALL` worked and listed something, and the temp file goes even on a failure.
3. **The script fixes from weAndMe 34**: check each one first, since Na Terenu was ported after some of them.
   - `saveProceduresInDB.sh` counts the procedures that failed and exits 1;
   - `createTablesInDB.sh` stops when the seed fails;
   - the import script checks that the file exists and uses `pipefail`;
   - `CheckErrorCodes.sh` also scans `HttpException('NNNN')` in the controllers.
4. **The dev pm2 process is `naTerenuApiDev`**, as in every app. Today it is `naTerenuApi`.
   - Change it in `bin/basicExports.sh`, `bin/ensureSecrets.sh`, the runbook, `api/ORDERTODO.md`, `docs/GO-LIVE.md`, the
     deploy scripts, and the "Names" line of the root `CLAUDE.md`.
   - Change it in Na Terenu's lines of `~/_mycode/_docs/PORTS.txt`, and only those lines. They still say "reserved, not
     built": make them say what is built, as the other apps' lines do.
5. **One VersionDB seed form for every app**: `VALUES (1),(2),…,(20)` in `mysql/tables/`, as eventDrawMe's after its task
   22. A fresh database then equals a migrated one. `bin/tagVersion.sh --check` needs git, which comes later; read the
   script and check it would read the highest number.

Checks:
- `pnpm test`;
- `bash -n` on every changed script;
- a failing `CALL` (a wrong password on the throwaway MySQL) leaves the drop lists as they were and exits non-zero;
- `bash bin/rehearsal.sh` still passes;
- a grep finds no `#/bin/bash` and no bare `naTerenuApi` process name.

Add an `[Unreleased]` section to `CHANGELOG.md`. Don't commit and don't deploy.

Done when items 1–5 are done and the checks pass.

## Run 2026-11-20 11:22 · DONE
- session: `06a5248e-0ede-4ca5-a972-724ac93a62c8` → VS Code Past Conversations ("task: 31-api-scripts-and-deploy-prep") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 06a5248e-0ede-4ca5-a972-724ac93a62c8`
- log: `tasks/watch.sh 20261120-110319-31-api-scripts-and-deploy-prep.jsonl`
- time: 1152s · cost: $6.35

I did all five items and every check passes. Nothing is committed or deployed. Your `naTerenu_code` was only read once: it already has VersionDB rows 1 to 20, so it needs nothing.

**What changed, in `api/`**
1. **Shebangs:** the 16 scripts that started `#/bin/bash` now start `#!/bin/bash`, and `bash -n` passes on every `api/bin/*.sh`.
2. **Drop lists:** both scripts now work like weAndMe's. The list goes to a temp file, which is deleted on every exit. The real file is only replaced when the `CALL` worked and listed something. `createTablesInDB.sh` already had most of this; `saveProceduresInDB.sh` was missing the cleanup on exit.
3. **The four script fixes from weAndMe 34:** none of them was in Na Terenu yet.
   - `saveProceduresInDB.sh` names and counts the procedures that fail and exits 1.
   - `createTablesInDB.sh` stops when the seed fails. It also stops when Na Terenu's extra seed steps fail: `treasuryTypes.sql` and the demo seed.
   - `importInDBFromFile.sh` refuses a missing file, and with `pipefail` an import that stops half-way ends "FAILED" with exit 1.
   - `CheckErrorCodes.sh` now also reads codes thrown in code (`HttpException('NNNN')` and weAndMe's other forms). It finds 713 codes instead of 631, and none is missing a text. A made-up thrown code makes it fail.
4. **pm2 name:** the dev process is now `naTerenuApiDev` in every file the task named, plus `uptimeCheck.sh`, a comment in `configEnv.dev.ts` and `docs/PLAN.md` §1.2. The plan names the process, so it changed in the same task. `docs/GO-LIVE.md` never named the process, so I added both names to its server steps. In `~/_mycode/_docs/PORTS.txt` I changed only Na Terenu's lines: they now say built (tasks 02–06) and not deployed.
5. **VersionDB seed:** it is now `VALUES (1), (2), …, (20)`. It lives in `mysql/defaultData/exportDefaultData.sql`, not `mysql/tables/` as the task said, because that is where the seed is.
   - The old `bin/tagVersion.sh` only understood a single `VALUES (20)`, so I replaced it with eventDrawMe's. It keeps Na Terenu's check that refuses to run without a repository of its own.
   - `import.spec.ts` now also checks the 1-to-N form, so `pnpm test` guards it before git exists.

The docs (`api/CLAUDE.md`, the transform README, `ORDERTODO.md` §9) and the `[Unreleased]` section in `CHANGELOG.md` are updated. `ORDERTODO.md` › *Waiting for you* has a new item 32 for you.

**Checks**
- `pnpm test`: 47 suites, 860 tests pass.
- I tested the database scripts on a throwaway MySQL on port 3396, now deleted. It held a copy of the scripts and a database and user that exist only there; all 42 checks passed:
  - A wrong password makes both scripts exit 1 and leaves both drop lists as they were, whether they held the old or the freshly generated lists.
  - A fresh build gets VersionDB rows 1 to 20.
  - A broken procedure file, a broken seed and a half-finished import each stop with exit 1.
  - The project's own drop lists were not touched.
- `bin/tagVersion.sh --check` refuses here ("No repository of its own yet"). In a copy with a fake `git` that acts like a clean, committed repository, it passes on the new seed. It refuses the old `(20)`, a missing row, a wrong top number and a version file out of step.
- `bash bin/rehearsal.sh`: 207 passed, 0 failed. Its first try stopped at once because mojaRunda's rehearsal held port 3399. I waited for that run to finish rather than stop it.
- The greps find no `#/bin/bash` in `api/` and no dev process named `naTerenuApi` (only this task's changelog lines mention the old name).

**Left alone, for you to decide**
- 10 scripts in `app/` still start with `#/bin/bash`, as weAndMe's `app/` does. They were outside this task's scope (`api/`).
- The saved `mysql/db/dropAllTables.sql` still lists the 38 tables from 2026-11-11; the schema now has 133 tables and views. Nothing reads that file. The next run of `createTablesInDB.sh` on a database that already has tables rewrites it (never run that on `naTerenu_code`).
- With a wrong password, `createTablesInDB.sh` still asks "ARE YOU SURE…" before it fails, as weAndMe's does. Checking the connection before that question would help every app.

To re-run the checks: `cd ~/_mycode/naTerenu/api && pnpm test && bash bin/CheckErrorCodes.sh && bash bin/rehearsal.sh`. The database-script test is at `/tmp/nt31-scripts/dbScriptsTest.sh`.

STATUS: DONE
