---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 5c3f300b-6be1-439f-8fd3-c051d1fa2197
---
# 33 · API tests as weAndMe's: the throwaway MySQL in `pnpm test` (the 15 DB specs on it), `test:platform`

Needs: 31 (in `tasks/done/`): the scripts the throwaway MySQL runs. If it is missing, stop and ask.

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16).
- In weAndMe, eventDrawMe, tempoLab and myMails, `pnpm test` starts a temporary MySQL (socket only, in `/tmp`, with the
  real tables and procedures). So the procedure tests run every time.
- Na Terenu has 15 `*.db.spec.ts` files.
- It also has an `e2eTaskNN.sh` per task, run through `bin/withLocalServers.sh`, and `bin/rehearsal.sh` on its own
  throwaway MySQL.
- It has no `test:platform`.

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code` (no rebuild, no re-seed), `PUSH_SEND=0
JOBS=0`, and the rehearsal still passes.

weAndMe (`~/_mycode/weAndMe`), eventDrawMe and myMails are **read-only sources**.

Sources:
- `~/_mycode/weAndMe/tasks/done/31-platform-test-against-db.md`;
- `~/_mycode/eventDrawMe/tasks/done/21-api-tests-as-tempolab.md`;
- `~/_mycode/myMails/tasks/done/03-tests-throwaway-mysql-platform-erase-tags.md`, with its result (four procedures left a
  transaction open);
- `~/_mycode/weAndMe/api/src/common/testing/throwawayMysql.helperspec.ts`, `test/platformAgainstDb.mjs` and `package.json`.

Local MySQL: Claude has no root access. The temporary mysqld is the way.

What to do, in `api/`:
1. **The throwaway MySQL helper** at `src/common/testing/throwawayMysql.helperspec.ts`, the same file as weAndMe's apart
   from names. Compare it with how `bin/rehearsal.sh` starts its MySQL. If they can share one way of starting it, do so;
   say what you chose.
2. **The DB specs on it**: check how each of the 15 gets its database today. Make them run in every `pnpm test`; without
   a mysqld they skip and say why in the title. Add myMails 03's **static spec**: every procedure that starts a
   transaction rolls it back on each refusal. Fees, payments and the books depend on it.
3. **`npm run test:platform`**: weAndMe's `test/platformAgainstDb.mjs`, for the platform parts Na Terenu has:
   - `/check` and `/health`;
   - sign-up, sign-in, renewal, sign-out, password reset, erase;
   - an invitation claimed by a guardian.

   It runs against a built API on the code profile and a throwaway MySQL, and deletes everything at the end. **Nothing
   goes out**: mail only logged, `PUSH_SEND=0`, `JOBS=0`. If something would really send, stop and ask. List what you
   left out of weAndMe's checks and why. The `e2eTaskNN.sh` scripts and the rehearsal stay as they are.
4. **`test:e2e`** (`test/app.e2e-spec.ts`, `test/jest-e2e.json`): say what it checks. If it is Nest's starter or is
   covered by `test:platform`, delete it with the script. Otherwise keep it and say why.
5. **`api/CLAUDE.md`**, the test section:
   - `pnpm test` with the temporary database, `test:platform`, the per-task e2e scripts and the rehearsal, and which is
     for what;
   - "an exported environment variable wins over `.env`".

   Put `test:platform` in the pre-ship step of `api/ORDERTODO.md`.

Checks: `pnpm test` (with the temporary database) is green and runs every DB spec; `npm run build && npm run
test:platform` passes; `bash bin/rehearsal.sh` still passes. Add an `[Unreleased]` section to `CHANGELOG.md`. Don't
commit.

Done when `pnpm test` runs every DB spec on a temporary MySQL, `test:platform` exists and passes with nothing sent, and
`api/CLAUDE.md` says how to test.

## Run 2026-11-20 13:45 · DONE
- session: `5c3f300b-6be1-439f-8fd3-c051d1fa2197` → VS Code Past Conversations ("task: 33-api-tests-throwaway-mysql-platform") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 5c3f300b-6be1-439f-8fd3-c051d1fa2197`
- log: `tasks/watch.sh 20261120-123831-33-api-tests-throwaway-mysql-platform.jsonl`
- time: 3993s · cost: $17.39

I've done all five parts of task 33, and every check passes. `naTerenu_code` was not touched, nothing was sent, and nothing was committed.

**Results**
- **`pnpm test`:** 69 suites, 1005 tests, 0 failed, 0 skipped, about 1.5 minutes (it was 40 s with the database specs skipped). All 16 DB specs ran, each on a temporary MySQL of its own.
- **`npm run build && npm run test:platform`:** 133 passed, 0 failed, about 20 s. I ran it three times.
- **`RECORD=1 bash bin/rehearsal.sh`:** 219 passed, 0 failed, recorded in `docs/REHEARSAL.md`.
- No temporary MySQL or `/tmp` folder was left behind.

**1. The temporary MySQL helper.** It is weAndMe's file, `api/src/common/testing/throwawayMysql.helperspec.ts`, with Na Terenu's names. My additions are marked in it: the time-zone tables (the procedures use Zagreb time), the treasury types, and an option that loads the demo using `bin/seedDemo.sh` itself.
- **One build per test run.** When all 15 specs built their own server at once, the run took 2:55 and two specs timed out. So the first spec now builds the server once, and every other spec starts on a copy of it (about 1 s each).
- **The rehearsal keeps its own way of starting MySQL; I chose not to share code with it.** Both start the server the same way, but the rehearsal deliberately runs the real server scripts over TCP with a user and password. The tests need a socket and speed instead.

**2. The DB specs.** All 15 now run in every `pnpm test`, and the `…_DB_SPEC=1` flags are gone. Without a mysqld, or with `DB_TESTS=0`, they skip and say why in the title.
- Fourteen passed on a fresh demo unchanged. `chat.db` relied on accounts that old e2e runs had left in `naTerenu_code`; it now makes its own.
- The demo's encrypted parts are now built from the source code, so no `npm run build` is needed first (three seed scripts gained a `SEED_FROM_SRC=1` option).

**Transaction check (myMails 03's static spec).** It found two procedures that refused while leaving their transaction open: `UserSendVerification` and `UserVerifyEmailToken`, behind the public e-mail verification routes. The next request on that database connection could run inside the open transaction, and a token row stayed locked. A new spec showed the bug on a real MySQL; both procedures now roll back and the spec passes.

**3. `test:platform`** (`api/test/platformAgainstDb.mjs`) covers `/health`, `/check`, the version gate, sign-up, verify, sign-in, renewal, sign-out, the socket, password reset, a guardian invitation (new address and existing account), and the erase behind the password check.
- **Nothing goes out.** Every key in `api/.env` is overridden, mail is only logged, `PUSH_SEND=0`, `JOBS=0`, and there are no AWS keys.
- The run stops at the first mail that was not only logged. I checked this with sending switched on against a dead local port: it stopped there.
- **Left out of weAndMe's checks, because Na Terenu doesn't have them:** modules, households, store billing, a plan given by hand, the admin dashboard, and the before/after row counts (the database is thrown away).

**4. `test:e2e`** was Nest's starter cut down to "GET /check answers 200", which `test:platform` covers. I deleted it and its two files.

**5. Docs.** `api/CLAUDE.md` has a new "Tests" section covering the four kinds of test, which is for what, and that an exported variable wins over `.env`. `test:platform` is in `api/ORDERTODO.md`'s pre-deploy checks; I also updated the root `ORDERTODO.md` §3 and the runbook. I added a `CHANGELOG.md` `[Unreleased]` section and one Croatian line in `HRCHANGES.md`. `UPUTE.md` is unchanged because the app didn't change.

**What you need to do** (`ORDERTODO.md` › *Waiting for you*, 34):
- Load the two fixed procedures into your local database, with the local API stopped: `cd api && bash bin/saveProceduresInDB.sh`.
- weAndMe's copies of the same two procedures still have the bug. I didn't change weAndMe because it is read-only here; say if it should get the fix.

The DB specs still have 18 old lint findings, which I left alone.

To check it yourself: `cd ~/_mycode/naTerenu/api && pnpm test`, then `npm run build && npm run test:platform` (port 5190 must be free).

STATUS: DONE
