---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 41b50c26-2034-4d95-b3e4-11c4d33659e0
---
# 15 · Reminders and debtors

Why: a reminder to a parent who has paid is worse than no reminder. The steps are gentle
first, firm later, and they stop when the statement is too old to trust (PLAN §4.6).

Read first:
- `docs/PLAN.md`: §4.0, §4.6 (all), §5.5, §5.11, §6 (`DunningStep`, `DunningSent`,
  `DunningPause`), §9 question 22; `api/CLAUDE.md`.
- iZgrada (read only): `dunning/` (the step of the daily job) and `notices/` (mail settings
  per person); `~/_mycode/iZgrada/tasks/done/29-reserve-extra-services-manager-fee-dunning.md`.

What to do:

1. **The steps** as club settings with the plan's defaults (3 days before: push and in-app; 7
   days after: push and e-mail with the slip; 21 days after: "opomena" by e-mail with the slip
   and the member card; then monthly), each switchable; the texts are the club's, from our
   templates (hr and en, in the receiver's language).
2. **The daily step** (one job with a lock): finds the charges at each step and sends once per
   step (`DunningSent`). **Its stops:** a club in `setup`; a charge that got a payment that
   day; **the last statement import older than 10 days** (srv then asks the treasurer to
   import first); a paused member; a cancelled or written-off charge.
3. **Pause** per member, with an end date and a reason only the treasurer and president see.
4. **To whom:** the payers. Never the child, never a group chat.
5. **Debtors** (srv "Dužnici i opomene", and "Klub" mode for the treasurer): who owes what,
   since when, the last reminder, per group; Excel export. The secretary sees "owes /
   doesn't"; the coach the icon ("owes long" from the club's step).
6. A preview of what would go out today, for the treasurer, and the list of what went out.

Checks:
- build, jest (each stop, once per step under two runs of the job, the language, who
  receives), `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API and a clock you can move (the job's date as a parameter in code
  profile): charges 3 days before, 8 and 22 days after due get the right step once; after
  marking the statement old the job sends nothing and srv says why; a paused member gets
  nothing; the debtors export opens in Excel with cells starting with `=` escaped.

Done when:
- the checks pass and `api/CLAUDE.md` has a short Reminders section
- the result lists the default texts for me to read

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

## Run 2026-11-12 21:18 · DONE
- session: `41b50c26-2034-4d95-b3e4-11c4d33659e0` → VS Code Past Conversations ("task: 15-reminders-and-debtors") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 41b50c26-2034-4d95-b3e4-11c4d33659e0`
- log: `tasks/watch.sh 20261112-201344-15-reminders-and-debtors.jsonl`
- time: 3904s · cost: $30.55

Task 15 is built and every check passes. The API sends reminders by the club's steps with all the plan's stops; the console has a new "Dužnici i opomene" section and the app has a Dužnici list for the treasurer. The database is now at version 10, applied in place to your local database (not rebuilt).

## What it does
- **The steps** are club settings, each one can be switched off, and the days, channels and texts can be changed:
  - 3 days before the due date: a push and an in-app alert.
  - 7 days after: a push and an e-mail with the slip.
  - 21 days after: an "opomena" by e-mail with the slip and the member card.
  - Then every 30 days.
  - Each step has our text in Croatian and English, which the club can replace. Every payer gets it in their own language.
- **The daily step** runs at 09:00 and sends each step once per charge. It sends nothing when:
  - the club is in setup (or paused or closed);
  - the member is paused;
  - the charge got a payment that day;
  - the charge is cancelled, written off or paid;
  - the last statement import is more than 10 days old. The console then says why and links to Izvadci i uplate.
- **Who receives:** only the member's payers (guardians, a named payer, or an adult member). Never the child, never a chat. A member with two charges at a step gets one message.
- **Pause:** per member, with an end date and a reason that only the treasurer and president see. The reason is not in the Excel.
- **Debtors:** who owes what, since when, the last reminder, by group, with an Excel export. The secretary sees names only and a coach sees the icon. "Owes long" now follows the club's opomena step (21 days) instead of task 12's fixed 30.
- **Preview and history:** "Danas" shows what would go out today and why the rest won't. "Poslano" lists what went out.

## Checks
- API build, `npx tsc --noEmit`, all 496 unit tests (18 of them new for this task).
- The new database tests: 12 tests covering each stop, once per step over two runs, who receives and the language. They need `DUNNING_DB_SPEC=1 npx jest dunning.db`.
- `CheckI18nKeys --all`, `CheckErrorCodes`, `CheckEraseCoverage`, `CheckS3UrlColumns`, `CheckDbTimezones`, and the transform run twice.
- **`bin/e2eTask15.sh`: 58/58.** It runs through the local API with the job's date as a parameter:
  - charges 3 days before, 8 and 22 days after due get the right step once;
  - after marking the statement old, the job sends nothing and the console says why;
  - a paused member gets nothing;
  - the Excel opens, with a name starting with `=` escaped.
- **`bin/e2eTask15ui.sh`: 9/9** in headless Chrome, covering the console screens and the app.
- Earlier suites still pass: tasks 03, 05, 08, 12, 14 and the 12/14 browser runs. In `e2eTask05.sh` I fixed one stale check that had been failing since task 12.
- One thing not done: a fresh build of `tables/` on a scratch database, because the app's DB user may not create databases. The transform contains the same table definitions and ran cleanly on your database.
- No servers are left running.

## Default texts for you to read (drafts)
These are also in `ORDERTODO.md` §17, with the English versions. `{{member}}` becomes "Luka H.".
- **Before:** "Podsjetnik iz kluba {{club}}: članarina za {{member}} ({{amount}}) dospijeva {{due}}. Ako ste već platili, zanemarite ovu poruku. Hvala!"
- **After:** "Podsjetnik iz kluba {{club}}: članarina za {{member}} ({{amount}}) dospjela je {{due}}, a uplatu još nismo zaprimili. Ako ste platili u posljednjih nekoliko dana, zanemarite ovu poruku."
- **Opomena:** "Opomena kluba {{club}}: za člana {{member}} dospjelo je i nije plaćeno {{amount}} (najstarije dospijeće {{due}}). Molimo vas da uplatu izvršite što prije. Ako je riječ o pogrešci ili trebate dogovor o plaćanju, javite se blagajniku kluba."
- **Monthly:** "Ponovljena opomena kluba {{club}}: za člana {{member}} i dalje je otvoreno {{amount}} (najstarije dospijeće {{due}}). Ako je riječ o pogrešci ili trebate dogovor o plaćanju, javite se blagajniku kluba."

## Where I followed the plan, and defaults to check
- The steps live in a `DunningSteps` table, as PLAN §6 says, so I dropped the unused `Clubs.ReminderSteps` column from task 02.
- "Statement older than 10 days" counts from the import day, as the plan says. A club with no bank account is never stopped by it. A club with an account and no statement yet is stopped.
- A step whose mail failed is not resent; the next step comes in its time.
- A charge that is already far overdue when reminders start gets only the highest step it has reached.
- The full list is in `ORDERTODO.md` §17.

## Demo data and your local database
- On your local database the seed queued the 12.11. reminders and paused Dino Marić until 31.12.2026.
- On a fresh build the step stops, because the demo club has no statement yet.
- My first API test run also queued one demo reminder dated 21.11. I deleted it and changed the script so it can't happen again.

## Also changed
- `app/bin/webPage.mjs` can now fill a textarea.
- `.env.example` documents `DUNNING_HOUR` (default 9).

**Docs:** `api/CLAUDE.md` (new Reminders section), `app/CLAUDE.md`, `CLAUDE.md`, `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` §17. To try it, follow `ORDERTODO.md` §17.

STATUS: DONE
