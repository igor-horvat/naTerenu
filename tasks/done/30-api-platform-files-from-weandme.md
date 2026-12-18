---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 140fdc9d-d41f-4305-a3c3-7fb3e128ad07
---
# 30 · API from weAndMe: the version at runtime, the validation pipe at any depth, `API_PORT`, `configEnv.spec`, `dotenv`, a public `/health`

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16). Na Terenu's API was ported from weAndMe on 2026-11-11, and weAndMe has
improved these files since (tasks 30, 34, 37). weAndMe (`~/_mycode/weAndMe`) is a **read-only source**: `diff` its file
with Na Terenu's, port the fix, and keep Na Terenu's names, codes and extras:
- clubs, members and guardians;
- fees and slips, statements, the treasury and the books;
- the calendar, attendance, the chat, polls.

**naTerenu's rules** are the same as in task 29:
- the plan is updated where a task changes something it names;
- no git;
- never rebuild or re-seed `naTerenu_code`, and database work on a throwaway MySQL only;
- an API through `withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`;
- the rehearsal still passes.

Sources:
- `~/_mycode/weAndMe/tasks/done/30-api-scripts-and-tidy-ups.md`, `34-api-and-scripts-from-mytasks.md` and
  `37-api-from-tempolab-log-redaction-config-kinds-api-port.md`, with their results;
- in `~/_mycode/weAndMe/api/`:
  - `src/_globals/globals.controller.ts` (`apiPackageVersion`);
  - `src/_globals/validationPipe.ts` + its spec;
  - `src/configs/configEnv.code.ts` (`API_PORT`) and `configEnv.spec.ts`;
  - `src/modules/core/health/`;
  - `package.json`.

What to do, in `api/`:
1. **The version read at runtime, not written into the code.**
   - Swagger and `/health` read `api/package.json` through `apiPackageVersion()`.
   - Remove `codeTargets` from `bin/syncVersion.js` and the file it writes; fix the specs and docs that name it.
   - The path must work from `dist/` and from the server's layout. Say how you checked.
2. **`src/_globals/validationPipe.ts`**: weAndMe's, which finds the DTO's code at any depth, with its spec. Today the
   pipe is inline in `globals.controller.ts`.
3. **`API_PORT`** moves only the code profile's port (5190), for a second local API next to the first. Check how
   `bin/withLocalServers.sh` and `bin/rehearsal.sh` pick a port; if they already do this some other way, use one way.
4. **`src/configs/configEnv.spec.ts`**, as weAndMe's:
   - the ports 5190 / 5191 / 5192, and `API_PORT`;
   - loopback on the server;
   - the docs never open in prod, and closed on a server without `DOCS_USER` / `DOCS_PASSWORD`;
   - `.env.example` lists every key the configs read, `FIELD_ENCRYPTION_KEY` as a name only.
5. **Declare `dotenv`** in `api/package.json`.
6. **A public `GET /api/v1/health`**, as weAndMe's `modules/core/health/`: copy what it shows and what it never shows.
   `/check` stays.

Checks: `pnpm test`, `npm run build`, `bash bin/CheckErrorCodes.sh`, the lint baseline, and `bash bin/rehearsal.sh`. `node
bin/syncVersion.js` must edit no code. Add an `[Unreleased]` section to `CHANGELOG.md`: API only. Don't commit.

Done when items 1–6 are done with their specs, `pnpm test` and the rehearsal are green, and a grep for `codeTargets` finds
only history.

## Run 2026-11-20 11:03 · DONE
- session: `140fdc9d-d41f-4305-a3c3-7fb3e128ad07` → VS Code Past Conversations ("task: 30-api-platform-files-from-weandme") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 140fdc9d-d41f-4305-a3c3-7fb3e128ad07`
- log: `tasks/watch.sh 20261120-104204-30-api-platform-files-from-weandme.jsonl`
- time: 1141s · cost: $8.26

Waiting for the run to finish.
