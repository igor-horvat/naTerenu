---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 5340cf63-82b5-4e30-8a4d-4ca91b50fca3
---
# 21 · The coach register and criminal-record certificates (posebno uvjerenje)

Why: only a coach in the Registar stručnih kadrova may run training, and nobody works with
children without a posebno uvjerenje (PLAN §4.12, §4.13). The app stores dates and "clear",
never a document, and a ban takes a person out of children's groups at once.

Read first:
- `docs/PLAN.md`: §2.1, §2.5 (step-up), §4.0, §4.12, §4.13, §5.8, §6 (`CoachProfile`,
  `BackgroundCheck`, `ChildWorkBan`), §9 question 17, §10 step 3(f); `api/CLAUDE.md`.
- `docs/RESEARCH.md` §4.1 (Zakon o sportu čl. 17–20, 29, 111) and §4.7.
- Task 20's log and `bin/CheckSensitiveProcs.sh`; task 03's step-up.

What to do:

1. **A coach's profile** (secretary or president; the coach sees their own and proposes
   changes): the level (1–5), in the Registar stručnih kadrova (yes / no, the number),
   pedagogical competences, a mentor of level 3 or higher, the federation's licence (number,
   valid until), training hours in the current 3 years, a contract with the club (from when),
   date of birth.
2. **The four warnings** (on the group's page, to the secretary, and kept for the
   obligations list of task 25): a coach not in the register assigned to a group; a level 1
   coach as the only coach of a group with under-16s, with no pedagogical competences and no
   mentor; a licence that runs out within 60 days or has run out; no criminal-record check
   for a coach of a group with minors. **Warnings never block** in this version.
3. **Background checks** (`BackgroundCheck`): for every person with a club role in a group
   that has minors, and anyone the president adds (a volunteer, a driver). Stored: the
   person's consent to the request (date), requested on, issued on, **clear: yes**, the next
   check (the club's interval, default 12 months). **No document, no content: no such
   column.**
4. **A pending case or a conviction** (`ChildWorkBan`; president only, **step-up**): "ne
   smije raditi s djecom od <date>". In the same call the person leaves every group with
   minors and its conversations (task 18's proc). For a conviction, three dated steps:
   removed within 3 days, the contract ended within 8 days, or the office left within 30
   days; the app stores the dates and "done", never the offence. Lifting a ban is audited.
5. **Who sees it:** the president; the secretary only by the club's switch; the person sees
   their own record and who looked at it. **Every look and change in the sensitive-data
   log**; `CheckSensitiveProcs.sh` now covers `BackgroundChecks` and `ChildWorkBans`.
6. **Reminders** to the president: a missing check, a check due again, a step's date.
7. **srv "Uprava"**: Treneri, and Posebna uvjerenja (president). Uprava features through
   `ClubEffectivePlanGet`.

Checks:
- build, jest (each warning's condition, the ban's removals in one transaction, the three
  dates, who may read, a log row per look), `bin/CheckSensitiveProcs.sh`, `npx tsc --noEmit`,
  `CheckI18nKeys`.
- With the local API: a level 1 coach alone on U11 raises the warning; the president records
  a check after step-up; the secretary gets "not found" until the switch is on; a ban removes
  the coach from U11 and its chats at once and opens the three dates; the coach sees who
  looked at their record; our admin sees none of it.

Done when:
- the checks pass and `api/CLAUDE.md` extends the Sensitive data section
- the result lists what the lawyer must confirm (question 17)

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

## Run 2026-11-13 05:55 · DONE
- session: `5340cf63-82b5-4e30-8a4d-4ca91b50fca3` → VS Code Past Conversations ("task: 21-the-coach-register-and-criminal-record-certificates") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 5340cf63-82b5-4e30-8a4d-4ca91b50fca3`
- log: `tasks/watch.sh 20261113-043111-21-the-coach-register-and-criminal-record-certificates.jsonl`
- time: 5028s · cost: $34.76

Task 21 is built: the coach register and criminal-record certificates now work in the API, the console and the app. Every check the task lists passes, and nothing was committed or deployed.

**The coach register**
- **Profiles:** the president or the secretary enters each coach's level, whether they are in the Registar stručnih kadrova (and the number), pedagogical competences, a mentor, the licence, training hours, the contract and the date of birth. A coach sees their own profile in the app and can propose changes; the board accepts or refuses them in the console.
- **The four warnings:** a coach not in the register, a level 1 coach alone with under-16s (no pedagogical competences, no mentor of level 3+), a licence running out within 60 days or expired, and no criminal-record certificate for a coach or team manager of a group with minors.
  - None of them blocks anything.
  - They show in Uprava › Treneri, on a group's page in the app (board only), and to the coach for their own profile. The secretary also gets a weekly count.
  - They are worked out in one place, which task 25's obligations list can read.

**Criminal-record certificates**
- **What is stored:** only dates and "uredno" — the person's consent, the request, the issue date, and the next check (12 months by default; the club can change this). A certificate that isn't clear is recorded as a ban instead.
- **Who sees them:** the president. The secretary gets "Nije pronađeno" until the president turns on the club setting, and turning it on needs the password. Our admin sees none of it.
- **Every write needs the password again** (certificates, bans, ban steps, lifting a ban). Every look and change goes into the sensitive-data log, written by the database itself. The person sees their own record and who looked at it in the app (☰ › Posebno uvjerenje).
- **A ban** (pending case or conviction, president only): in one step the person leaves every group with minors and all conversations with minors, and nobody can put them back while it stands. For a conviction, three dated steps open: removed within 3 days, contract ended within 8, office left within 30. The offence is never stored. Lifting a ban is logged, and the groups are not given back automatically.
- **Volunteers and drivers:** the president can add anyone the club knows to the list of people who need a certificate.
- **Reminders** go to the president: a weekly count, plus a step's deadline. They carry counts only, never names.

**Checks run, all passing**
- API: build, `tsc`, jest (678 tests), the new database test on 10 random seeds, `CheckSensitiveProcs.sh` (now also covers bans and rejects free-text columns), and the error-code and erase checks.
- Task 21 end to end: `bin/e2eTask21.sh` 111/111 and the headless-Chrome `bin/e2eTask21ui.sh` 11/11. These cover every scenario the task lists, from the level 1 warning on U11 to our admin seeing nothing.
- Re-runs of the older suites I could have affected all pass (tasks 02, 03, 05, 06, 08, 10, 18, 19, 20, 20-ui), as does the contact-details check, which now also checks the new person routes.
- App, console and library typecheck; both front-end builds and the iOS bundle succeed; `CheckI18nKeys` passes for hr and en.

**Where I chose or changed something** (all listed in `ORDERTODO.md` §23 for you to confirm)
- The president's list of extra people is the table `BackgroundAdded`, not `BackgroundPeople`: an existing test forbids "People" in table names.
- A volunteer must have an account the club knows. Someone without an account can't be added yet.
- Board members don't need a certificate by their office unless the president adds them.
- The fourth warning only says yes/no, so it isn't logged as a look at criminal-record data. The lawyer should confirm that.
- An erased account keeps the club's records under the person's name.
- Our admin sees nothing; the PLAN didn't set this behind its own switch, so there is none.

**For the lawyer (question 17, written out in `ORDERTODO.md` §23)**
1. On what legal basis may the club keep even dates and "uredno" (GDPR Art. 10, ZPPOKER Art. 14(2)), and also for volunteers?
2. May the club keep the ban and its dates without the offence, and keep the person's name after their account is erased?
3. Is a re-check every 12 months a fair club rule, and is consent needed for each request?
4. May the secretary see them by a club setting, and may the person see the names of who looked?
5. Is the "no certificate on file" warning itself criminal-record data that should be logged?
6. How long should certificates, bans and the log be kept, and does the data processing agreement cover them?

**Files:** new `api/mysql/transform/ver15_to_ver16.sql`, six table files, `api/mysql/proc/Coaches/` (10) and `Background/` (18), `api/src/modules/core/background/`, `bin/e2eTask21.sh`, `bin/e2eTask21ui.sh`, `mysql/defaultData/demoBackground.sql`, the library's `backgroundService.ts`, the console's Treneri and Posebna uvjerenja screens, and the app's two new screens. Updated the log, chat roster, assignment, club, export and erase procs, `CheckSensitiveProcs.sh`, i18n, all three `CLAUDE.md` files, `CHANGELOG.md`, `HRCHANGES.md` and `ORDERTODO.md`. The local database was migrated to version 16 in place and the demo data added.

**To look at it:** in the console, Uprava › Treneri as `tajnik@` and Uprava › Posebna uvjerenja as `predsjednik@`. In the app, ☰ › Moj profil trenera as `trener2@` and ☰ › Posebno uvjerenje as `trener1@`.

STATUS: DONE
