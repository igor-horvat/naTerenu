---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: b82747cc-b242-4687-82c5-13c566d4cf6a
---
# 43 · The two session fixes from weAndMe (its task 45)

Needs: `~/_mycode/weAndMe/tasks/done/45-session-fixes-from-tempolab.md` with `STATUS: DONE`. If it isn't there,
change nothing and stop with a question saying so.

Why: the owner, 2026-11-22: what weAndMe takes from tempoLab goes on to every other project that needs it
(`~/_mycode/_docs/SYNC-PLAN.md` D-S1). weAndMe's task 45 took two session fixes from tempoLab, and this project's
`app/src/library/` has the same `AuthProvider`, `ApiClientProvider` and `utils/sessionRenewal.ts`. weAndMe and
tempoLab are read only.

The fixes, in short (weAndMe's task file and its result say exactly what changed):
- **F1. A 401 on any call ends the session.** `ApiConfig` gets an optional `onUnauthorized(code, token)`.
  `AuthProvider` ends the session if that token is still the stored one. The app's `App.tsx` passes it. Today a
  phone stays "signed in" with failing calls until its next renewal.
- **F2. A renewal that answers after a sign-out is dropped.** The renewed token is saved only if the stored one is
  still the one it renewed. Today a sign-out made offline comes back at the next cold start.
- **F3.** Both decisions are pure functions in `library/utils/sessionRenewal.ts`, with their tests.

## What to do

1. **Does this project need it?**
   - Diff this project's `app/src/library/providers/AuthProvider.tsx`, `ApiClientProvider.tsx`, `types/` and
     `utils/sessionRenewal.ts` against weAndMe's from before its task 45 (weAndMe's git history, or its result's
     file list).
   - If this project already has F1 and F2, or its phone app has no sign-in, change nothing, say so, and finish
     with DONE.
2. **Take weAndMe's change:**
   - **A file that was weAndMe's byte for byte before the fix:** copy weAndMe's file as it is now.
   - **A file that differs elsewhere:** port only the fix's lines, and say what differs and why.
   - **The app's `App.tsx`:** passes `onUnauthorized` as weAndMe's does.
   - **The tests:** copy the new cases of weAndMe's `__tests__/sessionRenewal.test.ts`.
3. **The console and the site** deep-import `ApiClientProvider`, and the new field is optional, so they must still
   build.

## Checks

- **Tests and builds:** the phone app's tests (the new cases pass, nothing else changes), its typecheck, and the
  console's and the site's build, if they exist.
- **The fingerprint**, if the app has `expo-updates`: the same before and after, both hashes in the CHANGELOG. JS
  only.
- **Written down** where this project keeps them (its `CLAUDE.md`, `ORDERTODO.md`):
  - the changelog's `[Unreleased]`;
  - its phone checks, in Croatian if its `UPUTE.md` is:
    - "Sign out everywhere" in the console signs the phone out at the next tap that loads data;
    - a sign-out in Airplane mode is still a sign-out after a cold start online.

Follow this project's `CLAUDE.md`. Never deploy, never build on EAS, stop what you started. Don't commit.

## Run 2026-11-23 12:08 · DONE
- session: `b82747cc-b242-4687-82c5-13c566d4cf6a` → VS Code Past Conversations ("task: 43-session-fixes-from-weandme") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume b82747cc-b242-4687-82c5-13c566d4cf6a`
- log: `tasks/watch.sh 20261123-115335-43-session-fixes-from-weandme.jsonl`
- time: 888s · cost: $4.98

I ported both session fixes from weAndMe's task 45 into Na Terenu. The prerequisite was met: weAndMe's task file ends with `STATUS: DONE`. All tests, typechecks and builds pass and the fingerprint is unchanged; it hasn't been tried on a phone yet.

**Did Na Terenu need it?** Yes. It had neither fix: only a refused renewal ended the session, and a renewed token was always saved. The phone app has sign-in, so the port went ahead.

- **F1 (any 401 ends the session):** a 4001 / 4002 answer to any call now sends the app to the sign-in, but only if the token that call carried is still the stored one. Before, it stayed "signed in" with failing calls until the next renewal, up to about 1 h 15 min.
- **F2 (late renewal dropped):** a renewed token is saved only if the stored login is still the one it renewed. Before, a sign-out made while a renewal was in flight came back at the next cold start.
- **F3 (pure functions):** both decisions are `endsSession` and `keepsRenewal` in `library/utils/sessionRenewal.ts`, and `AuthProvider` calls them.

**What I changed.** All five library files differed from weAndMe's elsewhere (earlier Na Terenu tasks changed comments, the web build, the push-token sign-out and the error mapping), so I ported only the fix's lines and copied no file whole:
- `sessionRenewal.ts`, `types/index.ts` (the optional `onUnauthorized`), `providers/index.ts`, `AuthProvider.tsx` and `naTerenuApp/App.tsx`: as in weAndMe.
- `ApiClientProvider.tsx` has one line that differs. Na Terenu turns an answer into the error the caller sees in `apiErrors.ts`, so the error code comes from that result (`result.errorCode`) rather than being read inline.

**Tests**
- I copied weAndMe's 20 new cases with only the file paths, the task number and that one line adjusted. `npm test` gives 341 passed (321 before), 0 failed.
- Two existing checks read the source text and had to follow the new code: one in `sessionRenewal.test.ts`, one in `apiErrors.test.ts`. No test of behaviour changed.
- I removed the `App.tsx` line and the `keepsRenewal` check on purpose: 2 tests failed. Both files were then restored byte for byte.

**Builds and checks on the Mac**
- The app's typecheck and the library's own `tsc` are clean.
- The console and the site both typecheck and build (to `/tmp`), with no `react-native` in either bundle.
- The iOS bundle (`npm run bundle:ios`) exports with the new code in it.
- The i18n key check passes.
- `bash api/bin/rehearsal.sh`: 226 passed, 0 failed.
- The fingerprint is identical before and after in all six variants (dev iOS `a01a46a7…`, Android `b1903217…`; all six are in the CHANGELOG). It's JavaScript only: it goes into the first store build, and on Na Terenu Code it comes from Metro now.

**Docs updated**
- `CHANGELOG.md` `[Unreleased]`: task 43, with the file-by-file list and the hashes.
- `HRCHANGES.md`: one Croatian line.
- `UPUTE.md` §6 "Zadatak 43", in Croatian: "Odjavi sa svih uređaja" in the console signs the phone out at the next tap that loads data, and a sign-out in Airplane mode is still a sign-out after a cold start online. Use a test account for the first check, because doing it on your own account also signs out your console.
- `app/CLAUDE.md` (the sessions note and the test table), `api/CLAUDE.md` "Sessions", `ORDERTODO.md` *Waiting for you* › 44, and the task ranges (02–43).

Nothing was deployed or committed, no `eas` command was run, and `naTerenu_code` was not touched. Nothing I started is still running.

STATUS: DONE
