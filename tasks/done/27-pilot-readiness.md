---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: c19e0687-fda5-4299-98a4-dd68c21d9c61
---
# 27 · Pilot readiness: the runbook, the legal drafts, the rehearsal

Why: before a real club's parents get a mail, everything is rehearsed from start to end on
the demo data, and the steps I must do on the server are written down, not run (PLAN §7
"Done when", §11 task 27).

Read first:
- `docs/PLAN.md`: §1.4, §1.5, §3 (all), §4 (all), §7 (Phase 1 "Done when"), §9, §10 (all);
  every `CLAUDE.md`; `ORDERTODO.md`.
- mojaRunda (read only): `tasks/done/25-*` (task and result), `docs/REHEARSAL.md`,
  `docs/GO-LIVE.md`, `api/bin/rehearsal.sh`, `api/docs/RUNBOOK-environments.md`.
- My memory of how I like server steps written (prompts answered in advance, full names, a
  read-only check table at the end of each round), if you have it.

What to do:

1. **The runbook** (`api/docs/RUNBOOK-environments.md`, written, **not run**): DNS, Apache
   vhosts for the four hosts (`AllowOverride All`, the SPA fallback, the API proxy to 5191 /
   5192), certbot, the databases and their user, pm2, the `.env` of dev and prod with
   `bin/ensureSecrets.sh`, **the field-encryption key and where its copy is kept**, S3
   buckets and IAM, SES with production access, the daily job, daily database backups also
   off the box, restoring one. Each round ends with a read-only check. Check `pm2 ls` for
   5191 and 5192 first.
2. **Deploy and export scripts** for the API, srv, the site and the app's web build
   (`TARGET=dev` default), checked with a dry run flag. **Don't run them against the server.**
3. **A health check**: `GET /api/v1/check` says the database answers and when the daily job
   last finished; a small script for an uptime check that mails when it fails (written, not
   installed).
4. **The legal drafts in place**: terms, privacy, cookies, the DPA's public summary and the
   consent texts, all marked "Nacrt", versions consistent (`CheckLegalVersions`); a DPA
   template for a club (`docs/legal/DPA-nacrt.md`, Croatian) with every `[…]` to fill.
5. **The rehearsal** (`api/bin/rehearsal.sh` and `docs/REHEARSAL.md`): one script that walks
   §3 and §4 on a fresh database with the local API and mail only logged, and records each
   step's result: a club request and approval; the tax profile; the board invited; the
   season, groups and coaches; the Excel import; invitations and claim codes, a mother, a
   father and a grandmother on one child; the sign-up form with consents; a fee plan, the
   charge run, the slips; a statement imported and matched; a cash payment; reminders with
   their stops; a week of trainings with RSVP and attendance; the chat's safeguarding rules;
   an announcement; medical certificates and the log; a coach's warnings and a ban; treasury
   entries and both books; a poll and a decision; the obligations; a user's export and
   erase; the club's export. `docs/REHEARSAL.md` is also **the written script the pilot
   club's board repeats** in `setup`, in Croatian where they read it.
6. **`docs/GO-LIVE.md`**: in order, everything left before the pilot goes live: the outside
   steps of PLAN §10 with their state, the open questions of §9 that still need my answer,
   what was built on a sample or a draft (the RNO file, the Excel, the camt.053, the books'
   columns, the legal texts), and what I should try by hand (scan a slip with a banking app,
   the app on a real phone).
7. **A last sweep:** every check script passes together; no placeholder, no "TODO" that
   matters, no `console.log` of a body; the root `CLAUDE.md` and `ORDERTODO.md` say the
   first version is built and not deployed.

Checks:
- build and jest for the API; `npx tsc --noEmit` and the builds of srv, the site, the app's
  web build and the iOS bundle; every check script (`CheckErrorCodes`, `CheckI18nKeys`,
  `CheckLegalVersions`, `CheckSensitiveProcs`, the member-responses check, the table-list
  check).
- `api/bin/rehearsal.sh` runs from a fresh `naTerenu_code` to the end; every step's result is
  in `docs/REHEARSAL.md`; a failed step is fixed or listed with its reason.

Done when:
- the checks pass; the runbook, `docs/REHEARSAL.md` and `docs/GO-LIVE.md` are written
- the result lists, numbered: what failed in the rehearsal and how it was fixed, what is
  still built on a sample or a draft, and what I must do before the pilot club goes active

Rules:
- `docs/PLAN.md` is the spec. Where this task and the plan differ, follow the plan and say so in
  the result. Open questions (§9) use the plan's recommendation; a missing outside step (§10)
  never stops the task: build on a sample or a draft and say so.
- "Guardian" means the full level (mama, tata, skrbnik); a helper (baka, djed) can do only what
  PLAN §2.1 lists. Every parent-side procedure goes through `MemberAccessCheck`.
- weAndMe, mojaRunda, iZgrada and naRedu are read-only: copy from them, never change them.
- Write nothing outside `naTerenu/` (also not `_docs/PORTS.txt`). Never overwrite
  `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No `git init` and no commits (PLAN §8 decision 6). No deploy, no real e-mail.
- New tables and columns go in the next DB version, by the rules in
  `api/mysql/transform/README.md`. Every new table with a UserID, a person or an address goes
  into `UserDataExportGet` and `AdminUserErase` in the same task.
- Nothing is sent to parents while the club is in `setup`; no request bodies in logs.
- Extend the demo seed (`api/bin/seedDemo.sh`) with this task's data, and add the work to
  `CHANGELOG.md`, `HRCHANGES.md` (Croatian) and, for what I must do by hand, `ORDERTODO.md`.
- User-facing text in hr and en; `CheckI18nKeys` passes.
- pnpm only. Never copy another project's secrets, SES or S3 keys.
- Run no background agents or background commands. Finish everything in the foreground before
  the STATUS line.
- Register, sign up for and buy nothing; contact nobody.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-11-13 14:35 · DONE
- session: `c19e0687-fda5-4299-98a4-dd68c21d9c61` → VS Code Past Conversations ("task: 27-pilot-readiness") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume c19e0687-fda5-4299-98a4-dd68c21d9c61`
- log: `tasks/watch.sh 20261113-133223-27-pilot-readiness.jsonl`
- time: 3790s · cost: $23.83

Task 27 is done. The first version is built but not deployed: nothing was deployed, sent, registered or committed, and nothing is left running. The rehearsal ran from a fresh database to the end: **201 checks passed, 0 failed**. The results are recorded at the end of `docs/REHEARSAL.md`.

**What was delivered**
- **The rehearsal** (`api/bin/rehearsal.sh`). It walks PLAN §3 and §4 as one story: a new club, "NK Proba", goes from its request to its export, covering every step the task lists.
  - It runs on its own throwaway MySQL with a fresh `naTerenu_code` plus the demo seed. Your local database and `api/uploads/` are not touched.
  - Mail is only logged. Run it yourself with `cd api && RECORD=1 bash bin/rehearsal.sh` (about 4 minutes; port 5190 must be free).
- **`docs/REHEARSAL.md`**: the same 25 sections as a Croatian, screen-by-screen script for the pilot club's board, plus the recorded results.
- **The runbook** (`api/docs/RUNBOOK-environments.md`), revised, not run. New: the daily job, restoring a backup step by step, the uptime script with its cron lines, DB version 20, and a broken heading fixed.
- **The export scripts**: all four were run with `DRY_RUN=1` for both dev and prod. All eight archives were built and nothing was uploaded; I deleted the archives afterwards.
- **The health check**: `GET /api/v1/check` now says whether the database answers and which daily step finished last, and when. `/check/health` answers 503 when the daily steps are late or failing.
- **The uptime script** (`api/bin/uptimeCheck.sh`), written, not installed. It mails once when the health check fails twice in a row and once when it is back. Tested locally in dry-run mode.
- **The legal drafts**, all marked "Nacrt":
  - `docs/legal/DPA-nacrt.md`: the club's data processing agreement, in Croatian, with 45 places `[…]` to fill, 8 of them for the lawyer.
  - The cookie page now lists every key the apps keep.
  - The DPA's public summary is updated.
  - `CheckLegalVersions` now also requires the template's version to equal the summary's.
- **`docs/GO-LIVE.md`**: everything left before the pilot, in order.
- **Checks**: jest (828 passed), all check scripts, type checks and builds of the console, site, app web build and iOS bundle, and the site's browser check (54/54) all pass.
- **Your local database**: I loaded one new procedure into it; there is no DB version change.

**1. What failed in the rehearsal, and how it was fixed**
1. The rehearsal found no bug in the app. Its failures while I wrote it were mistakes in the script itself: wrong response field names, the batch inviting both parents, and checks that ran while a mail worker was still sending. The script now waits for the database to show each worker is done.
2. Testing the uptime script showed that a missing health procedure was reported as "database down". It now reports the database as fine and the daily steps as "unknown" (still a 503).
3. The contact-details check ignored the throwaway database's port, so I fixed `checkMemberResponses.js`. The site check expected a `[…]` on the cookie page, which is now complete, so I updated that assertion.

**2. Still built on a sample or a draft**
1. The RNO register file (made-up sample).
2. The members' Excel (made-up sample).
3. The camt.053 and CSV statements (hand-made).
4. The books' columns and the treasury expense types (wait for the accountant).
5. The cash document forms (uplatnica, isplatnica, potvrda o uplati).
6. All legal texts, consent texts and the DPA.
7. The reminder and notice texts.
8. The AED date in the obligations list.
9. The domain, bundle id, app-link ids, store links, brand and icon (placeholders).
10. The slip barcode was never scanned by a real banking app.

**3. What you must do before the pilot club goes active** (details in `docs/GO-LIVE.md`)
1. Check the name and register the domains.
2. Decide the company form, which gives our OIB for the DPA.
3. Get the lawyer to finish the DPA, the legal texts, the consents and the retention periods. The DPA must be signed before our admin can approve the club.
4. Find the pilot club and get its real Excel, a bank statement sample and its accountant.
5. Send `docs/ACCOUNTANT-questions.md` to the accountant.
6. Set up AWS (SES with production access, the buckets).
7. Run the runbook rounds §0–§7 on the box, dev first. Copy prod's field-encryption key into your password manager right after it is made.
8. Get liability insurance.
9. Try by hand: scan a slip with real banking apps first, then the app on a real phone, real mail, and the club's real files on dev.
10. Do the hand rehearsal with the board in setup, then go active.

Defaults I chose, all listed in `ORDERTODO.md` §29:
- The daily steps count as "late" after 26 hours without a finished step.
- The uptime script mails after two failures in a row, once per outage, and runs alongside Route 53's check.
- Privacy and terms are unchanged; bumping their dates would ask every account to accept again.

STATUS: DONE
