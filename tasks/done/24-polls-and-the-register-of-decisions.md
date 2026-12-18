---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: deeb7d94-484b-439e-a33f-ccfc0e820a7e
---
# 24 · Polls and the register of decisions (Glas kluba, first step)

Why: quick polls, always marked advisory, and a numbered register of the club's decisions
(PLAN §4.15). Binding votes come in Phase 3; this task leaves room for them and builds none.

Read first:
- `docs/PLAN.md`: §4.0, §4.15 (all), §5.10, §6 (Glas kluba, first step), §9 question 27;
  `api/CLAUDE.md`, `app/CLAUDE.md`.
- `docs/RESEARCH.md` §5.2 (why a vote without a statute clause is a consultation).
- iZgrada (read only): `register/registerNumbering.ts`; its `votes/` only to see what Phase 3
  will need, not to port.

What to do:

1. **Polls to an audience** (`Poll`, `PollOption`, `PollAnswer`): staff in their groups; the
   president and the secretary to the club. Question, up to 10 options, one or several
   answers, named or anonymous, the closing time, results after answering or after closing.
   **One answer per account** (a guardian answers as themself, not once per child; helpers do
   not get polls). In a chat it stays weAndMe's message poll (task 18).
2. **Every poll says "Anketa: savjetodavno, nije odluka kluba"**, on the poll, in its alert
   and in its results. An anonymous poll stores no link an admin could read back.
3. **The register of decisions** (`Decision`; secretary or president): the body (skupština,
   upravni odbor, predsjednik), the date and the session, the title, the text, attachments
   (the signed minutes as a scan), an optional link to the poll that advised it, visibility
   (the board; all members).
4. **Numbering:** entering it into the register gives the next number of the year
   (`7/2027`) from a locked counter (`DecisionCounter`), with no gaps. After that it is
   **never edited**: a correction or a repeal is a new decision that names the old one, and
   the old one shows "zamijenjena odlukom 9/2027".
5. **Members read** the published decisions in the app (☰ → Klub → Odluke); the board sees
   all.
6. **Exports:** the register as PDF and Excel (an Uprava feature through
   `ClubEffectivePlanGet`); a poll's results as Excel.
7. **Screens:** polls on Home and in "Poruke"; srv "Ankete i odluke".

Checks:
- build, jest (one answer per account, anonymity in the tables, the counter under parallel
  inserts, a decision cannot be updated, visibility), `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: the secretary asks the club a poll; the mother with two children
  answers once; results show after closing; the president enters decision 1/2027 with a PDF
  and a member sees it; an edit is refused and the replacing decision links both ways.

Done when:
- the checks pass and `api/CLAUDE.md` has a short Glas kluba section
- the result says what Phase 3 can build on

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

## Run 2026-11-13 10:17 · DONE
- session: `deeb7d94-484b-439e-a33f-ccfc0e820a7e` → VS Code Past Conversations ("task: 24-polls-and-the-register-of-decisions") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume deeb7d94-484b-439e-a33f-ccfc0e820a7e`
- log: `tasks/watch.sh 20261113-091506-24-polls-and-the-register-of-decisions.jsonl`
- time: 3737s · cost: $32.03

Task 24 is built: polls and the numbered register of decisions are in the API, the console and the app. Every check the task lists passes, plus two extra end-to-end runs.

**Polls**
- The president and the secretary can ask the whole club; coaches can ask only their own groups (in the app). Who can ask and who gets the poll follow the same rules as announcements. Helpers (grandparents and other pratnja) and contacts without an account don't get polls. Nothing can be asked while the club is in setup.
- **One answer per account.** A mother with two children gets the poll once and answers once, for herself. A second answer is refused, also when five answers arrive at the same moment.
- **Every poll says "Anketa: savjetodavno, nije odluka kluba"**: on the poll, first in its alert, in its results, in its Excel, and now also on chat polls.
- **Anonymous polls store no link between a person and their answer**, only the totals and who has answered. Nobody sees names, not even the person's own choice, and the asker isn't told who answered.
- Results show after answering or after closing, as the asker chose. The asker, the president and the secretary see counts all along, and names only on named polls.

**Register of decisions**
- The president or the secretary enters a decision with its body, date, session, title, text, scans of the signed minutes, an optional advising poll, and who may see it.
- Each decision gets the next number of its year (e.g. 7/2026) from a locked counter, with no gaps. Five parallel connections entering 15 decisions got exactly 1–15; refused and rolled-back entries took no number.
- **Decisions are never edited.** No database procedure changes or deletes one (a test scans all of them), and an edit through the API is refused and logged. A correction or repeal is a new decision naming the old one; the old one then shows "zamijenjena odlukom 2/2026", and the two link both ways.
- Members, members' parents and coaches read the decisions published to everyone (☰ › Odluke kluba in the app); the board (president, treasurer, secretary) sees all. The register exports as PDF and Excel; poll results export as Excel.

**Where the plan and the task differ, and my choices**
- The task's example "1/2027": the register's year is the year of the decision's date, and today is 2026, so the first decision is 1/2026. Same rule.
- I couldn't add a database trigger to block edits: with binary logging on it needs a privilege the database user doesn't have. The no-edit rule is held by the procedures and the test scan instead.
- Defaults I picked, all listed in ORDERTODO §26 for you to confirm:
  - answers are final;
  - the asker isn't asked their own poll;
  - polls go out as an alert and push only, no e-mail;
  - the treasurer can export the register.
- ORDERTODO §26 also has the questions for the lawyer.

**What Phase 3 can build on** (also in `api/CLAUDE.md`):
- Decisions can later get a decision type (binding / advisory, quorum, majority) without changing what exists.
- The fixed one-row-per-person recipient list is the shape of a frozen voter roll.
- The anonymous tally is where secret ballots start; receipts and an audit chain would sit beside it.
- The counter, the no-edit rule and the replacement links stay as they are.

**Checks run**
- **API tests:** 746 jest tests pass. The new database spec (`GLAS_DB_SPEC=1 npx jest glas.db`) passes 7 of 7 on two different seeds.
- **Flow runs:** `bin/e2eTask24.sh` passes 90 of 90 and covers the task's live checks. The browser run `bin/e2eTask24ui.sh` passes 10 of 10.
- **Repo checks:** typechecks, the i18n key check, the error-code check, erase/export coverage and the contact-details check all pass. The contact-details check also walked the new routes.
- **Builds:** the console build, the app's web build and the iOS bundle all succeed.
- **Re-runs:** I updated `e2eTask05.sh`, because the polls placeholder on Home is gone and ☰ › Odluke kluba is new. It now passes 35 of 35. `e2eTask06.sh` (35) and `e2eTask19ui.sh` (8) also pass.

Your local database is migrated to version 18 in place, not rebuilt, with demo data: three polls (one closed with results, one anonymous and still open for Luka's mother, one from a coach) and decisions 1–4/2026, where 4 corrects 2. To try it, run `PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --app --srv -- …`, then sign in to the console as `tajnik@naterenu.test` and to the app as `mama.horvat@naterenu.test`. On a server it will need the `ver17_to_ver18.sql` transform, then `saveProceduresInDB.sh`.

Nothing was committed, deployed or sent, and no servers are left running. The docs are updated: `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` §26, the root `CLAUDE.md`, `api/CLAUDE.md` (new "Glas kluba" section) and `app/CLAUDE.md`.

STATUS: DONE
