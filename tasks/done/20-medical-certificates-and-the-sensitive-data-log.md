---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: fbc45666-7e62-41e2-a365-55554cc5bc24
---
# 20 · Medical certificates and the sensitive-data log

Why: a club is fined €700–3,000 for a missing medical certificate, and no competitor tracks
them (PLAN §4.11). Only dates are stored, and every look at them by staff is logged by the
procedure itself (PLAN §5.8).

Read first:
- `docs/PLAN.md`: §2.1 (who sees it), §4.0, §4.11 (all), §5.8, §5.11, §6 (`MedicalCheck`,
  `SensitiveAccessLog`, `Section`), §9 question 16, §10 step 3(f); `api/CLAUDE.md`.
- `docs/RESEARCH.md` §4.1 (Zakon o sportu čl. 15, 116; the intervals) and §4.7.

What to do:

1. **`SensitiveAccessLog`** first (append-only): who (user and the role at that moment),
   the club, whose data, the kind (`medical` / `background`), the action (list / view /
   create / change / delete / export), when, from which app. **Written by the procedures
   themselves**: every proc that returns or changes a `MedicalChecks` row for someone other
   than the caller and the caller's own children writes the row in the same call. A roster's
   icons are logged once per list opened.
2. **`api/bin/CheckSensitiveProcs.sh`**: fails when a proc touches `MedicalChecks` (and, from
   task 21, `BackgroundChecks`) and does not call the log. Runs with the other checks.
3. **The interval** from the member's section (24 or 12 months, or the club's shorter one);
   **a new member** has one month from the joining date ("potrebna do …").
4. **Recording a check** (secretary, president, the group's coaches): the exam date; "fit
   until" worked out, can be shortened; for a minor, the tick that the guardian's consent
   form was handed in. **No diagnosis, no text, no scan: the table has no such column.** A
   guardian (full) can enter it too: "unio roditelj" until staff confirm from the paper.
5. **Status** per member: valid / runs out within 30 days / expired / missing: the icon on
   the roster, the RSVP list and the attendance sheet (replacing the placeholders of tasks
   08, 16 and 17) for the group's coaches, the secretary and the president; dates on the
   child's page for guardians. **Not** for the treasurer, team managers or helpers.
6. **Reminders** (a step of the daily job): to the guardians 30 and 7 days before and on the
   day; a weekly digest to the secretary and each coach. A warning only: nothing is blocked.
7. **The list** (srv "Uprava → Liječničke svjedodžbe"): per group, with export (logged as
   `export`); an Uprava feature through `ClubEffectivePlanGet`.
8. **Who reads the log:** the president (the whole club; srv), each person ("who looked at
   mine", in the app), our admin (counts only). It is in the user's export and survives an
   erase as an anonymised row. Our admin's routes and the accountant's exports never touch
   these tables.

Checks:
- build, jest (the interval and the grace month, the statuses on boundary days, who may see
  what, a log row for every staff read and none for a guardian's own child),
  `bin/CheckSensitiveProcs.sh`, `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: the secretary records a check and the coach's roster shows the icon;
  both looks are in the log with the right role; the treasurer and the grandmother get
  nothing; the mother enters a date and it shows "unio roditelj" until confirmed; a proc you
  break on purpose makes the check script fail (then restore it).

Done when:
- the checks pass and `api/CLAUDE.md` has a Sensitive data section (the rule every later
  task must follow)
- the result lists what the lawyer must confirm (question 16)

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

## Run 2026-11-13 04:31 · DONE
- session: `fbc45666-7e62-41e2-a365-55554cc5bc24` → VS Code Past Conversations ("task: 20-medical-certificates-and-the-sensitive-data-log") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume fbc45666-7e62-41e2-a365-55554cc5bc24`
- log: `tasks/watch.sh 20261113-031610-20-medical-certificates-and-the-sensitive-data-log.jsonl`
- time: 4491s · cost: $33.31

Task 20 is built: medical certificates and the sensitive-data log work across the API, the app and the console, and every check the task asks for passes.

**What a club gets**
- **Only dates are stored:** the exam day, "fit until" and, for a minor, a tick that the guardian's consent form was handed in. The table has no column for a diagnosis, a note or a scan, and the check script fails if one is ever added.
- **The interval** comes from the member's sport (12 or 24 months, or a shorter one the club sets). "Fit until" is worked out from the exam day and can be shortened but never lengthened. A new member has one month from joining ("potrebna do …").
- **Who records an exam:** the secretary, the president or the group's coach. A parent can enter the date too; it shows "unio roditelj" until staff confirm it from the paper.
- **The 🩺 icon** shows on the roster, the RSVP list and the attendance sheet for the coaches, the secretary and the president. The treasurer, team managers and helpers (baka, djed) see nothing. Parents see the dates on the child's page, and Početna warns when a certificate is running out or missing.
- **Reminders** (a new daily step at 07:00): to the parents 30 and 7 days before and on the day, plus a weekly count to the secretary and each coach. Nothing is blocked, and nothing is sent while the club is in setup.
- **The list** is in the console under Uprava → Liječničke svjedodžbe, with an Excel export (logged and audited), and in the app under ☰ › Liječničke svjedodžbe.
- **The sensitive-data log** is written by the database procedures themselves, so data can't be read without a trace. The president reads it in the console, parents see "Tko je gledao" for their child, and our admin sees counts only. Our admin's copy of an account's data export carries no health data. Erasing an account keeps that user's log rows but removes their name.

**Checks run**
- API: build, `tsc`, all jest tests (645 pass), the database test over several random seeds, the error-code, erase-coverage, S3 and time-zone checks.
- `bin/CheckSensitiveProcs.sh` passes. The end-to-end script also removes a log call from a procedure on purpose, confirms the check fails, and restores the file.
- `bin/e2eTask20.sh` (new): 99 of 99 pass, including the secretary recording and the coach's icon with both looks logged under the right role and app, the treasurer and grandmother getting nothing, and the mother's entry showing "unio roditelj" until confirmed.
- `bin/e2eTask20ui.sh` (new, headless Chrome): 10 of 10 pass. The contact-details check finds no leak on the new routes.
- App and console typecheck, both builds and the iOS bundle succeed, and `CheckI18nKeys` passes for hr and en.
- Re-runs of older suites: tasks 05, 16 UI and 17 pass. Two older UI checks fail for reasons that come from earlier tasks:
  - `e2eTask17ui`: one check only passes after about 15:00, because ☰ › Evidencija lists a session only from 2 hours before its 17:00 start.
  - `e2eTask12ui`: one check counts the 403 that task 17's attendance block gets for the treasurer as a console error.
  - Neither is a product bug. I left both scripts as they are; say if you want them adjusted.

**Where the spec or other tasks changed**
- PLAN mentions a club setting to let team managers see the medical status. I built none and followed §4.11 ("team managers do not see it").
- The attendance sheet's empty `Medical` placeholder column is gone; the icon comes from its own call instead.
- The data-export procedure now takes a second parameter for our admin's copy. Older e2e scripts that call it directly were updated, and `e2eTask05` no longer expects the "zadatak 20" placeholder.

**For the lawyer (question 16, written out in `ORDERTODO.md` §22)**
1. Are dates alone (plus the consent tick and who entered or confirmed them) health data handled correctly, and on which legal basis?
2. May a parent's own entry count before the club has seen the paper?
3. Is the consent tick the right thing for the club to record, or must the club keep the form?
4. May the log show parents the names of the staff who looked?
5. May the reminders put the child's name and the certificate date on a lock screen and in an e-mail?
6. How long should old exams and the log be kept (question 19)?
7. Does the data processing agreement cover health data?

My defaults are listed in §22 for you to confirm: the shortest interval wins, "fit until" is the exam day plus the interval minus one day, a parent's entry counts while unconfirmed, the medical block on a member's page opens only on "Prikaži", and reminders don't go to helpers.

**Files**
- New: `api/mysql/transform/ver14_to_ver15.sql`, four table files, `api/mysql/proc/Medical/` (20 procedures), `api/src/modules/core/medical/`, `api/bin/CheckSensitiveProcs.sh`, `e2eTask20.sh`, `e2eTask20ui.sh`, `mysql/defaultData/demoMedical.sql`, the library's `medicalService`, app and console screens and components.
- Updated: the export and erase procedures, mail-link config, i18n, the docs (`api/CLAUDE.md` has the new "Sensitive data" section with the rule task 21 must follow), `CHANGELOG.md`, `HRCHANGES.md` and `ORDERTODO.md` §22.
- The local database was migrated to version 15 in place and the demo data was loaded. Nothing was committed or deployed.

**To look at it:** in the console, Uprava as `tajnik@naterenu.test`, and Evidencija uvida as `predsjednik@`; in the app, U11's roster as `trener1@`, and Luka's membership as `mama.horvat@`.

STATUS: DONE
