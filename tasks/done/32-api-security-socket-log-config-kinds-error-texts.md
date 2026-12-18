---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 3e11061b-1d8b-48b0-9162-9a03788f6052
---
# 32 · API security: the socket sign-in, no secret in a log, config key kinds, the password before grants of money or sensitive data, the Croatian error texts

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16). After Na Terenu was ported, weAndMe (tasks 25, 37) and eventDrawMe (task
20) made the socket sign-in as strict as the HTTP sign-in, and tempoLab added URL redaction and config key kinds. The
owner, 2026-11-19, on staff grants: "same thing ask for pass". **Every app asks for the password again (step-up) before
staff give something or change a price.**

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code`, an API through `withLocalServers.sh` with
`PUSH_SEND=0 JOBS=0`, and the rehearsal still passes.

weAndMe (`~/_mycode/weAndMe`), eventDrawMe and tempoLab are **read-only sources**.

Sources:
- `~/_mycode/weAndMe/tasks/done/25-fixes-found-in-tempolab.md` (item 2) and `37-…`;
- `~/_mycode/eventDrawMe/tasks/done/20-api-realtime-logs-validation-as-tempolab.md`;
- `~/_mycode/weAndMe/api/src/common/realtime/realtime.gateway.ts` + `realtime.gateway.spec.ts`;
- `~/_mycode/weAndMe/api/src/common/errors/httpException.filter.ts`;
- `~/_mycode/tempoLab/api/src/modules/core/audit/configKeys.ts`.

What to do, in `api/`:
1. **The socket handshake, as weAndMe's** (`src/common/realtime/realtime.gateway.ts`):
   - **never accept `?token=`**: today it still reads `handshake.query.token` (~line 222), and a URL ends up in Apache's
     log;
   - accept `auth.token` and the `Authorization` header;
   - refuse erased accounts and signed-out sessions.

   Port the gateway spec. First check that every client sends `auth.token` and none uses `?token=`: the app (both
   modes), its web build, and the console.
2. **No secret in a log.** Redact the URL in the "UNHANDLED" error log: `redactLocationParams` in
   `src/common/errors/httpException.filter.ts`, as weAndMe's, with a spec. Then check what the request log, the error
   answers and the mail log keep for each of these:
   - the slip link `/u/<token>`, invitations `/invite/<token>`, the claim codes `/p/<code>`;
   - the reset and verify links;
   - an OIB, a medical certificate or a criminal-record certificate (they are encrypted; their plain text never in a
     log).

   A working secret must never stay readable. Fix it, or say why it is safe.
3. **Config key kinds**: `src/modules/core/audit/configKeys.ts`, as tempoLab's / weAndMe's: the kinds (`flag`, `count`,
   `usd`) and `needsStepUp()`. Use the kinds Na Terenu's keys need.
4. **The password before grants of money or sensitive data.** List:
   - every write in **our** admin's console that approves a club or switches something on for it;
   - every write of a **club board** that gives a role opening money (the treasurer, the books) or sensitive data
     (medical certificates, the coach register, the members' OIBs).

   Each one must carry `@RequireReauth`, as weAndMe's plan grant does. Add what is missing, with tests. Say which you
   added and which you left, and why. If PLAN §2 names the roles' rules, keep to them.
5. **Error texts.** Na Terenu is Croatian first, so check the Croatian platform texts; tempoLab fixed seven (for example
   100901 "već", 101003 "E-mail"). Copy the fixes for the platform codes Na Terenu shares. The app's own ranges mean
   different things in each app: compare the meaning first.
6. **`api/CLAUDE.md`**: the realtime rule (never `?token=`), the step-up rule, and the rule that a link's secret and a
   decrypted sensitive field never reach a log. If `docs/PLAN.md` §5 names any of this, update it.

Checks: `pnpm test` with the ported specs, `bash bin/CheckErrorCodes.sh`, the typecheck of every client that changed, and
`bash bin/rehearsal.sh`. Add an `[Unreleased]` section to `CHANGELOG.md`: the API first, no app update unless a client
changed. Don't commit.

Done when:
- the socket refuses `?token=`, signed-out and erased users;
- no URL or log keeps a link's secret or a sensitive field;
- every grant of money or sensitive data asks for the password again;
- `pnpm test` and the rehearsal are green.

## Run 2026-11-20 12:10 · DONE
- session: `3e11061b-1d8b-48b0-9162-9a03788f6052` → VS Code Past Conversations ("task: 32-api-security-socket-log-config-kinds-error-texts") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 3e11061b-1d8b-48b0-9162-9a03788f6052`
- log: `tasks/watch.sh 20261120-112242-32-api-security-socket-log-config-kinds-error-texts.jsonl`
- time: 2864s · cost: $19.94

Task 32 is done: all six items are built, and `pnpm test` and the rehearsal are green. Nothing is committed or deployed, and `naTerenu_code` was not written to (the e2e runs used a throwaway MySQL). Deploy the API first; the console goes with it.

**1. Socket sign-in.** The socket now refuses `?token=`, a signed-out session and an erased account. It accepts `auth.token` or an `Authorization: Bearer` header, and the club and conversation rooms still work. Every client already sent `auth.token` through the shared `RealtimeProvider` (the app, its web build, the console and the site), so no client needed a change. I ported the gateway spec (14 tests). A new `api/bin/socketCheck.js` lets the rehearsal test this from outside, and the token never appeared in the API log.

**2. No secret in a log.** I added weAndMe's redaction to the error log, plus four leaks I found here:
- **A malformed JSON body was logged word for word.** The local log held `"{"GroupIDs":[,]}" is not valid JSON`, so a sign-in body with a typo would have logged its password. Nest's `Cannot GET <url>` also named a link's token. Both are now cut, in the log and in the error answer.
- **The error answer's `path`** carried the token; it is now redacted too.
- The maintenance refusal line and the refresh route's cookie line are redacted.
- **Apache's access log**, in the runbook's vhost template (not set up yet): no query string, no Referer, and the secret link paths are not logged at all. One leftover is noted there: when the API fails mid-request, Apache's error log can still name the path.
- Already safe: the mail log strips linked and bare tokens, the database keeps only hashes, and OIBs and chat texts are decrypted only into an allowed caller's answer.

**3. Config key kinds.** `needsStepUp()` now decides when a config change asks for the password, and it trims the key first. Na Terenu only needs the kinds `version`, `date`, `url` and `instant`. It has no `flag`, `count` or `usd` key, because the switches use `PUT /admin/flags`.

**4. Password before grants.**
- **Added, our admin:** creating a club, approving a club request, every status switch, and the plan.
- **Added, a club board:** giving the treasurer's or the secretary's role (the president's already asked), and naming the safeguarding contact. That person reads reported messages, kept copies of deleted messages and concerns about a child.
- **Left without it:**
  - A coach's or team manager's role and their groups. They see one paid/unpaid icon and one medical status dot, never an amount, a certificate or an OIB, and the secretary hands them out every season.
  - Removing a role, revoking an invitation, refusing a request, the contract record and the RNO register: none of them gives anyone access.
  - The president's own "go active": the checklist must be green, and our admin's status switch asks.
  - Claim invitations: not a role. They give one child's data to that child's own adult.
  - The club's other switches and its fee prices: no money or sensitive data is opened.

  A new `grantsStepUp.spec.ts` holds both lists and fails if a new admin write is in neither.

**5. Error texts.** Six of tempoLab's seven fixes apply (100901, 102501, 102502, 102601, 102701, 102702). 101003 is not a Na Terenu code. The app's `HR.json` had the same typos and is fixed too; it goes out with the next build.

**6. Docs.** `api/CLAUDE.md` has the realtime rule, the step-up rule with both lists, and the rule that a link's secret or a decrypted field never reaches a log. Also updated: `docs/PLAN.md` §2.5 and §5.1, `app/CLAUDE.md`, the changelogs, `UPUTE.md` §6 ("Zadatak 32") and `ORDERTODO.md` part 33.

**Console:** every gated button now asks for the password and sends it on, with new Croatian and English texts saying what each role opens.

**Checks**
- `pnpm test`: 51 suites, 896 tests passed.
- `CheckErrorCodes.sh`, the API typecheck, eslint on the changed files, the console's typecheck and `build:dev`, the library typecheck and `CheckI18nKeys.sh --all` all pass.
- Rehearsal: 219 passed, 0 failed (207 before), results recorded in `docs/REHEARSAL.md`.
- E2E scripts: 40 now send the password where the API asks. On a throwaway MySQL, e2eTask03 passed 70/70, e2eTask07 100/100, e2eTask18 118/118 and e2eTask02 195/196. The one e2eTask02 failure comes from my throwaway setup: that check looks for the uploaded file in `api/uploads/`, which the throwaway run deliberately does not use.

**Not run:** the UI e2e scripts (`e2eTask07ui.sh` now types the password) and the Expo app's typecheck. The app's own code didn't change, and the shared library typechecks clean. I removed the `node_modules` and `dist/` I had installed for the console and library checks, since they weren't there before.

To check it yourself: `cd ~/_mycode/naTerenu/api && pnpm test && bash bin/rehearsal.sh`, then the console clicks in `UPUTE.md` §6 "Zadatak 32".

STATUS: DONE
