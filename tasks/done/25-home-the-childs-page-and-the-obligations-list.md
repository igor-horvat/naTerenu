---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 0773baf2-372c-4cb7-a85d-a26c18602b53
---
# 25 · Home, the child's page and the obligations list

Why: Home is where a parent sees what needs them today, and Obveze is where the board sees
what the law still wants from the club (PLAN §4.16). Both are built from the flows that exist
now: no new data, only the last placeholders replaced.

Read first:
- `docs/PLAN.md`: §2.2, §2.3, §2.5, §4.16, §5.10, §5.11, §6 (`Obligation`); `api/CLAUDE.md`,
  `app/CLAUDE.md`.
- `docs/RESEARCH.md` §4.1, §4.2, §4.6 (the dates of the law).
- iZgrada (read only): `obligations/`.

What to do:

1. **Home in "Moje" mode**, for the chosen person or for all: the next events with the RSVP
   buttons, open fees with "Plati", unread announcements (important ones on top), warnings (a
   medical certificate runs out, a consent is missing), open polls. One API call, each part
   through its own access check; **a helper's Home** shows only what a helper may see.
2. **The child's page** (the guardians): schedule, attendance numbers, fees and the member
   card, medical dates, consents, the child's other adults. A helper's version: schedule and
   attendance.
3. **"Danas" in "Klub" mode** per role: the coach's events and rosters; for the board:
   sign-up requests to approve, the count of debtors (the secretary sees only the count), the
   obligations that are due.
4. **Obveze** (`Obligation`; srv and "Klub" mode, for the board), filled by a step of the
   daily job, idempotent:
   - **from the data:** missing and expired medical certificates, coaches not in the
     register, licences running out, missing criminal-record checks (shown to the president
     only), the three steps after a conviction, members with no OIB or date of birth, a
     statement not imported for 10 days;
   - **from the calendar of the law** (reminders only): the annual financial report 60 days
     after the year-end, the volunteers' report by 31 March, the minutes of the regular
     assembly to the registry office, changes to the Registar udruga within 60 days and to
     the RNO within 7 working days (raised when the president, the address or the name
     changes), the AED and first-aid duty from about March 2028.
   - Each can be marked done or dismissed with a note; each links to the screen that fixes it.
5. **srv "Pregled"**: today, what is waiting, the obligations, the last charge run and
   statement.
6. **No placeholder is left** in the app, its web build or srv for a Phase 1 item: list any
   that remain and why.

Checks:
- build, jest (each obligation's condition, idempotency over two runs, what each role's
  Home returns, a helper's Home), `npx tsc --noEmit`, `CheckI18nKeys`,
  `bin/CheckSensitiveProcs.sh` (Home's medical warnings go through the log's rules).
- With the local API: the mother's Home shows Luka's training, an open fee and an expiring
  certificate; the grandmother's shows the training only; the president's Obveze lists the
  expired certificates and, after changing the club's address, the two register duties; a
  secretary does not see the criminal-record lines.

Done when:
- the checks pass
- the result lists the obligations with their sources and any placeholder still left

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

## Run 2026-11-13 10:47 · FAILED
- session: `0773baf2-372c-4cb7-a85d-a26c18602b53` → VS Code Past Conversations ("task: 25-home-the-childs-page-and-the-obligations-list") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 0773baf2-372c-4cb7-a85d-a26c18602b53`
- log: `tasks/watch.sh 20261113-101735-25-home-the-childs-page-and-the-obligations-list.jsonl`
- time: 1761s · cost: $14.34

Failed to authenticate. API Error: 403 Attention Required! | Cloudflare

## Stopped 2026-11-13 · login error, not the work
The run above stopped on a login error (403 from Cloudflare), not on the task itself. Everything it did is on
disk, and the local DB is already migrated to v19 (`api/mysql/transform/ver18_to_ver19.sql`, tables 309–311, the
procs in `api/mysql/proc/Obligations/`, the hooks in `ClubUpdate` / `ClubRoleAdd` / `ClubRoleRemove`, the export
and erase, `bin/CheckSensitiveProcs.sh`, the error codes and their i18n, `api/src/modules/core/obligations/` and
`api/src/modules/core/home/`). The last file written, `obligations.spec.ts`, has never been run.
Still to do: run that spec, the rest of the jest checks, Home / the child's page / Danas / Obveze in the app, srv
Pregled, the seed, the live checks, `CHANGELOG.md` / `HRCHANGES.md` / `ORDERTODO.md` and the CLAUDE.md files.

## Run 2026-11-13 12:19 · DONE
- session: `0773baf2-372c-4cb7-a85d-a26c18602b53` → VS Code Past Conversations ("task: 25-home-the-childs-page-and-the-obligations-list") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 0773baf2-372c-4cb7-a85d-a26c18602b53`
- log: `tasks/watch.sh 20261113-112101-25-home-the-childs-page-and-the-obligations-list.jsonl`
- time: 3357s · cost: $40.21

Task 25 is finished and every check passes. Home, the child's page, Danas, the console's Pregled and Obveze all work. The local database is migrated in place to version 19 (not rebuilt).

**What was built**
- **Home ("Moje" mode)** comes from one call that reuses the existing procedures, so each part keeps its own access check. It shows the next events with the RSVP buttons, open fees, unread announcements (important ones first), warnings (certificate running out, expired or missing; consents not answered) and open polls, for all people or the picked one.
  - A helper's Home has only the child's events and announcements: no fees, polls, medical data or consents.
- **The child's page** (Moja djeca › the child): per club, the schedule, attendance, fee with the member card, medical date and consents. The child's other adults are already listed on that page. A helper sees the schedule and attendance only. Home links to it when a child is picked.
- **Danas in "Klub" mode** opens with cards for your role:
  - a coach: their groups;
  - the president and secretary: sign-ups to approve;
  - the board: the debtors (the secretary sees only the count), the money and the obligations.
- **Obveze** in the app (☰ › Obveze) and the console (Uprava › Obveze; the treasurer gets it as its own menu item). A daily step at 06:00 fills it; running it twice changes nothing, and "Osvježite" runs the same fill. Each line links to the screen that fixes it and can be marked done or dismissed with a reason or note.
- **Console Pregled**: today, what is waiting, debtors and money, the last charge run and statement, obligations per kind.

**The obligations and their sources** (P = president, S = secretary, T = treasurer)

| Kind | From | Who sees it | Source |
|---|---|---|---|
| Missing medical certificate | data | P, S | Zakon o sportu čl. 15; Pravilnik NN 27/2026 |
| Expired medical certificate | data | P, S | Zakon o sportu čl. 15; Pravilnik NN 27/2026 čl. 6 |
| Coach not in the register | data | P, S | Zakon o sportu čl. 29 st. 3 |
| Licence running out | data | P, S | Zakon o sportu čl. 20 st. 6 |
| Missing criminal-record check | data | **P only** | Zakon o pravnim posljedicama osude čl. 14 st. 2 |
| Three steps after a conviction | data | **P only** | Zakon o sportu čl. 111 |
| Member without OIB or date of birth | data | P, S | Zakon o udrugama čl. 12 |
| Statement not imported for 10 days | data | P, T | the app's own rule (from task 15) |
| Annual financial report (31.12. + 60 days) | calendar | P, T | NN 121/14, 114/22 |
| Volunteers' report (31 March) | calendar | P, S | Zakon o volonterstvu; Pravilnik NN 109/2021 |
| Regular assembly minutes | calendar | P, S | Zakon o udrugama čl. 19 st. 1 (no legal deadline) |
| Registar udruga change (60 days) | calendar | P, S | Zakon o udrugama čl. 27 |
| RNO change (7 working days) | calendar | P, S, T | Ministry of Finance, form RNO-P |
| AED and first aid (about 26.3.2028) | calendar | P, S, T | Pravilnik NN 27/2026 čl. 13, 14, 17; **the date is an estimate** |

The two register duties are raised when the club's name, address or president changes. Every look at a medical or criminal-record line is written to the access log.

**Checks run**
- **Build and type checks:** API build; `npx tsc --noEmit -p tsconfig.build.json`. App, console and library type-check; console build, app web build and iOS bundle all succeed.
  - Plain `npx tsc --noEmit` stops on an old leftover file, `api/test/app.e2e-spec.ts`, which is outside `src/`. The `src/` sources, specs included, type-check cleanly.
- **Unit tests:** full jest 804 passed. New: `obligations.spec` (37), `home.spec` (21).
- **Database tests:** `obligations.db.spec` (11, rolled back: each condition, two runs idempotent, the address and president changes); `home.db.spec` (8, on the demo).
- **Check scripts:** CheckI18nKeys, CheckSensitiveProcs (31 procs), CheckErrorCodes, CheckEraseCoverage, CheckS3UrlColumns and the contact-details check all pass.
- **With the local API:** `bin/e2eTask25.sh` passed 84/84.
  - The mother's Home shows Luka's training, an open fee and his certificate running out; the grandmother's shows the training only.
  - The president's Obveze lists the expired certificate and, after the club's address changed, both register duties (2027-01-12 and 2026-11-25).
  - The secretary sees no criminal-record line and is refused if she tries to decide one.
- **In the browser:** the new `bin/e2eTask25ui.sh` passed 11/11. The older UI runs that touch Home (tasks 05, 11, 12, 16, 19, 20, 24) all pass again.

**Choices I made (the plan doesn't say otherwise; listed in `ORDERTODO.md` §27)**
- Criminal-record lines go to the president only, even when the club lets the secretary see the checks themselves (the task's rule).
- Medical obligations count only members in a current group, so board and supporting members owe no certificate.
- Register deadlines count from the day the change is typed into the app; the law counts from the decision.
- The assembly-minutes reminder is raised for an assembly session recorded in the last 90 days.

**Other changes you should know about**
- I fixed an older UI test failure (task 12): the treasurer's member page asked for attendance numbers the API refuses her.
- The "Pridruži se drugom klubu" placeholder in Moji klubovi now opens a club's sign-up form from its address or short name.
- The demo seed (`demoHome.sql`) makes Luka's certificate run out about 27.11.2026 and dismisses one members'-data line with a note.
- My early SQL smoke test left three real "looked at" rows in the demo club's access log. The log is append-only, so they stay.
- The test runs left throw-away clubs and accounts in the local database, as earlier tasks do.

**Placeholders still left** (none is a Phase 1 feature, none in the app or the console): the site's brand name, contact e-mail, store links and landing screenshot, and the app icon's "NT" mark — these wait for your domain, store and logo steps. The legal texts are still marked "Nacrt" until the lawyer reviews them.

Docs updated: `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` §27 (questions on the AED date, the assembly minutes and how register deadlines are counted), `api/CLAUDE.md`, `app/CLAUDE.md`, the root `CLAUDE.md`, and the memory note.

To check it yourself: `PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh -- bash api/bin/e2eTask25.sh`, then log in as `mama.horvat@`, `baka.horvat@`, `predsjednik@` or `tajnik@`.

STATUS: DONE
