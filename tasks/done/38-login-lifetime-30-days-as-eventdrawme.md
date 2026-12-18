---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: c54002bf-dc88-4371-ba1e-065bd1cc2735
---
# 38 · Login lifetime: the app stays signed in for 30 days, as eventDrawMe

**Needs:** Na Terenu task 36, and eventDrawMe task 23:
`~/_mycode/eventDrawMe/tasks/done/23-login-lifetime-same-in-all-apps.md`. **If either is missing, change nothing.** Stop
with a question (`STATUS: QUESTIONS`) saying which one isn't done yet; the owner moves this task back to `todo/` once it is.

Why: the owner decided on 2026-11-19 that every app has one login lifetime: "yes same value". The app stays signed in as
long as it is opened at least once in 30 days. The console (our admin and the club boards) and the site keep their
current sessions. See `~/_mycode/_docs/SYNC-PLAN.md` X1; every other app gets the same. eventDrawMe
(`~/_mycode/eventDrawMe`) is a **read-only source**.

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code`, `withLocalServers.sh` with `PUSH_SEND=0
JOBS=0`, and the rehearsal still passes.

What to do: **port eventDrawMe 23's solution**, so every app has the same mechanism and values:
- the API mechanism, and the values in `src/configs/configEnv.{code,dev,prod,example}.ts` and the interface;
- the app, for parents, players and coaches alike;
- **the web app is the same app** (PLAN §1), so it gets the 30 days too.
  - Say how: which app name it sends.
  - Say what it means that its token is in the browser's storage (task 36).
  - If that turns out not to be possible cleanly, say so and leave the web as it is.
- its tests: renewing, expiry, sign-out, a password change, signing out other devices, erasing the account, and a role
  taken away by the board. Each of these still ends the session at once, or the role at once;
- the "Sessions" section in `api/CLAUDE.md`, naming the values as "the same in every app";
- the help, privacy and terms texts that name a session length (`docs/legal/`, the site), with the legal versions
  (`CheckLegalVersions.sh`) if a legal text changes. If `docs/PLAN.md` names a session length, update it.

Checks: `pnpm test`, `npm run build && npm run test:platform`, `bash bin/rehearsal.sh`, the app's `npm test` and
`npm run typecheck`. Write the phone checks into `UPUTE.md` §6 if the app changed. Add an `[Unreleased]` section to
`CHANGELOG.md`, with the deploy order: API first. Don't commit.

Done when:
- a phone that opens the app once every 29 days stays signed in, and one that doesn't open it for 31 days must sign in
  again;
- a role taken away ends at once;
- the console and the site behave as before;
- the values match eventDrawMe's.

## Run 2026-11-20 17:20 · DONE
- session: `c54002bf-dc88-4371-ba1e-065bd1cc2735` → VS Code Past Conversations ("task: 38-login-lifetime-30-days-as-eventdrawme") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume c54002bf-dc88-4371-ba1e-065bd1cc2735`
- log: `tasks/watch.sh 20261120-164202-38-login-lifetime-30-days-as-eventdrawme.jsonl`
- time: 2324s · cost: $11.54

I've ported eventDrawMe 23: the app now stays signed in as long as it is opened at least once in 30 days, on phones and in the browser. The console keeps its 8 hours and its 30-minute idle sign-out, and the site still has no sign-in. Both prerequisites, Na Terenu 36 and eventDrawMe 23, were done. All the checks pass, but nothing was tried on a real phone or a deployed server.

**Before you run the local API:** load the procedures into `naTerenu_code` with `cd ~/_mycode/naTerenu/api && bash bin/saveProceduresInDB.sh`. I didn't touch that database. Until you do, renewals still work, but they don't catch a changed password or an inactive account.

**How it works (API).** There is still one token per sign-in. The login writes the app name into the token and every renewal copies it. A token from the app (`naterenu`) lasts 30 days; anything else stays at 8 hours. I used eventDrawMe's code and values; only the app name differs (theirs is `app`). Nothing changed in the tables (still DB version 20). Two procedures changed:
- **Password change:** the phone that made the change stays signed in; every other device is signed out at once.
- **Erased accounts:** after a restart the server now reloads accounts erased in the last 31 days (was 1), so their 30-day tokens stay refused.
- **Two fallbacks:** if the session record can't be written, the app gets an 8-hour token. If a renewal can't extend the record, the app gets its own token back.

**A role taken away by the board ends at once.** No club role is in the token, so the coach's very next request is refused for that club. The account itself stays signed in.

**The app.** It now renews at every start, every return to the foreground and every 15 minutes in use, once the token is an hour old. If a renewal is refused because the session was ended elsewhere, it goes to the sign-in screen; offline, offline mode or a server error change nothing. Only the login is cleared, so unsent attendance taps still go out after the next sign-in. This is JavaScript only and the fingerprint is unchanged, so it **can go over the air**.

**The web app** sends the same app name as the phone, so it gets the 30 days too. Its token sits in the browser's local storage (since task 36). Signing out clears it and ends the session on the server. A browser left signed in, say on a shared computer, stays signed in for up to 30 days unopened, unless it is signed out from another device (☰ › Profil › Prijavljeni uređaji).

**Texts.** No help, privacy, terms or cookie text names a session length, so none changed and no legal version moved. `docs/PLAN.md` didn't name one either; I added one clause to §5.1 to record your decision.

**Checks:**
- **`pnpm test`:** 72 suites, 1030 tests pass. That includes a new database test with 15 cases: opened every 29 days stays in, 31 days is out, the console's 8 hours, sign-out, signing out other devices, password change, reset, our admin's "sign out everywhere", erase after a restart, a coach's role taken away, and both fallbacks. I also broke each fix on purpose and a test failed every time.
- **`npm run build && npm run test:platform`:** 135 passed (two new lifetime checks).
- **`bash bin/rehearsal.sh`:** the recorded run is 226 passed, 0 failed, with seven new checks for the 30 days and the role taken away. The run before it failed one step (R10.13, the slip barcode read back by macOS); this task didn't touch slips, and it passed on the re-run.
- **App:** `npm test` 239 pass (11 new) and `npm run typecheck` is clean. Lint shows no new findings in the changed files, and the i18n and legal-version checks pass.

**Deploy order** (in the new `[Unreleased]` section of `CHANGELOG.md`): the API first, with `bin/saveProceduresInDB.sh` in the same step; then the app over the air and the web build with its next deploy. Nothing for the console or the site. Tokens issued before the API deploy stay 8-hour until the next sign-in.

**Decisions for you** (`ORDERTODO.md` › Waiting for you › 39):
- **The web app's 30 days:** if that's too long for a browser, giving it its own app name would bring back 8 hours, but it splits the version gate and goes against PLAN §1. I left it as the task asked.
- **The cookie page:** it says "da ostanete prijavljeni dok se ne odjavite" ("so you stay signed in until you sign out"). That names no length so I left it, but it has never been exact; worth a word in the lawyer's pass.

**Files:**
- **API:**
  - New: `src/common/auth/sessionLifetime.ts`, `sessionLifetime.spec.ts`, `sessions.db.spec.ts`.
  - Changed: the four `configEnv.*.ts` profiles and the interface, `customJWT.service.ts`, `login.controller.ts`, `refresh.controller.ts`, `user.service.ts`, the procs `UserTokenClaimsGet.sql` and `UsersRecentlyErasedGet.sql`, `test/platformAgainstDb.mjs`, `bin/rehearsal.sh`.
  - Comments only: the guard, the denylist, the erased-accounts list and `98_UserSessions.sql`.
- **App:** new `library/utils/sessionRenewal.ts` and its test; changed `library/providers/AuthProvider.tsx`.
- **Docs:** `api/CLAUDE.md` (a new "Sessions" section naming the values as the same in every app), `app/CLAUDE.md`, `CLAUDE.md`, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 38" (the phone checks), `ORDERTODO.md`, `docs/REHEARSAL.md`, `docs/PLAN.md`.

Nothing is committed or deployed, and nothing is left running.

STATUS: DONE
