---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: cbf9197f-9086-4dd0-98bb-4f41fcea5586
---
# 26 · Data rights and the club's exit

Why: a person may take their data and leave; a club may take its data and leave; and the
club's statutory record of a member must survive both (PLAN §3.1 "When a club leaves", §5.1).
This task checks every table built since task 02 against those rules.

Read first:
- `docs/PLAN.md`: §2.1 (our admin), §2.5, §3.1 (the last paragraph), §5.1 (the export /
  erase rule), §5.8, §5.12, §6 (all), §9 question 19, §10 step 3(g); `api/CLAUDE.md`.
- `docs/RESEARCH.md` §4.7.
- iZgrada (read only): `buildingExport/` (the export ZIP).

What to do:

1. **A table-by-table list** (`api/docs/DATA-rights.md`): every table, whether it holds a
   UserID, a person or an address, what the user's export contains from it, and what an erase
   does to it (deleted, anonymised, kept and why). A check script fails when a table is not
   on the list.
2. **`UserDataExportGet`** complete: my account, my person, my children and guardian links,
   their member records as I may see them, consents I signed, charges and payments for my
   children, RSVPs I gave, my messages, announcements seen, polls answered, the
   sensitive-data log's "who looked at mine".
3. **`AdminUserErase`** by case, each with a jest test:
   - **a guardian:** the links end; a child with other guardians stays; a child with none
     goes back to "not claimed" and a person no club points at is erased; consents they
     signed stay as rows with the signer anonymised;
   - **an adult member:** the account and the person go; **the club's statutory record
     stays** (the members list is a legal obligation) until the club deletes it;
   - **a person with a club role:** the role ends; what they entered keeps "a former user";
   - **the last president** of an active club cannot be erased until another is named;
   - messages: the text goes, the line "poruka obrisana" stays; the 90-day safeguarding copy
     and a reported message are kept to their term;
   - payments, treasury entries, decisions and attendance stay with the name removed where
     it is not the club's record.
4. **Nothing is deleted automatically** (retention is the lawyer's: question 19); write the
   three retention questions in `ORDERTODO.md`.
5. **The club's export** (president; srv "Postavke kluba → Izvoz"): one ZIP as CSV, Excel
   and PDF: the members list, charges and payments, statements' lines, treasury entries and
   the books, decisions with files, attendance, events, announcements. **Not** chat texts,
   and health and criminal-record data only for the president, logged as `export`. Built as
   a job of the API's worker, with a download link sent as an alert.
6. **Closing a club** (the president asks, step-up; our admin confirms): the export is made,
   the status becomes `closed`, parents keep their accounts and lose that club, nothing more
   is sent.
7. **Our admin's support view** of a club (srv): read-only, every opening audited, and
   **without** health data, criminal-record data, chat texts and OIBs (the API does not send
   them).

Checks:
- build, jest (each erase case, the export's completeness against the table list, the
  support view's JSON carries none of the hidden fields), the table-list check,
  `bin/CheckSensitiveProcs.sh`, `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: export the mother's data and find Luka's consents in it; erase the
  father and Luka still has the mother; erase a parent alone with a child and the member is
  "not claimed" again, the members list unchanged; the club's ZIP opens; a closed club
  refuses a write; the support view is in the audit.

Done when:
- the checks pass and `api/docs/DATA-rights.md` is written
- the result lists every table whose rule is my guess and needs the lawyer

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

## Run 2026-11-13 13:32 · DONE
- session: `cbf9197f-9086-4dd0-98bb-4f41fcea5586` → VS Code Past Conversations ("task: 26-data-rights-and-the-clubs-exit") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume cbf9197f-9086-4dd0-98bb-4f41fcea5586`
- log: `tasks/watch.sh 20261113-121934-26-data-rights-and-the-clubs-exit.jsonl`
- time: 4360s · cost: $35.58

Task 26 is built and every check passes. Nothing is left running, and nothing was committed or deployed.

**What was built**
- **The table list** (`api/docs/DATA-rights.md`): one row for each of the 129 tables and 4 views. Each row says what it holds about a person, what the person's own export gives from it, and what an erase does to it and why. 25 rows are marked **L**, meaning the rule is my guess and needs the lawyer. A new check, `api/bin/CheckDataRights.sh`, fails when a table is missing from the list or the list names an export section that doesn't exist.
- **The personal export** now also carries the children's charges and payments (for a full guardian or the named payer), plus any club exports or closing requests the person made.
- **The erase, case by case:**
  - **Guardian:** their links end. A child with another guardian stays with them. A child with none is "not claimed" again (kept while a club's record points at it). A child no club knows is erased. Consents they signed stay, with the signer shown as "Bivši korisnik".
  - **Adult member:** the account and the person go; the club's statutory record stays.
  - **Club staff:** the role ends. What they entered stays with the name "Bivši korisnik", except where the name is itself the club's record (listed in the decisions below).
  - **Last president:** refused until another president is named.
  - **Messages:** the text goes and the line reads "Poruka je obrisana". In chats with minors a 90-day copy is kept for the safeguarding contact first, so an erase can't be used to get around that rule.
- **The club's export:** the president asks in the console (Postavke kluba › Izvoz i zatvaranje). The API's background worker builds one ZIP with CSV and Excel parts plus PDFs: the statutory members list, the books per year, the decisions register, the treasury with attachments, and the decisions' files. There are no chat texts. Health and criminal-record data go in only when the president ticks a box; that look is logged, and only that president can download such a ZIP. An alert says when it's ready, and it can be downloaded for 7 days.
- **Closing a club:** the president asks, with a reason and their password. The closing export is made at once, and our admin can confirm only once it's ready. The club then becomes closed for good: its board can still read and export it, parents and members no longer see it, and everything waiting to be sent is cancelled. Nothing is deleted.
- **Our admin's support view** of a club: read-only, every opening is logged in the audit, and the API never sends health or criminal-record data, chat texts, OIBs or members' contacts.
- This needed database version 20 (two new tables). The local database was upgraded in place and the demo seed extended.

**Checks that pass**
- API build, `tsc`, full jest (826 tests).
- A new database test that runs every erase case on the real demo data and rolls back: 9 cases, demo unchanged afterwards.
- `bin/e2eTask26.sh` (86 checks) covers what the task asked:
  - the mother's export contains Luka's consents;
  - erasing the father leaves Luka with the mother;
  - erasing a parent alone leaves the member "not claimed" with the members list unchanged;
  - both ZIPs open;
  - a closed club refuses a write;
  - the support view is in the audit.
- `bin/e2eTask26ui.sh`: 13 checks in a headless browser.
- 12 earlier end-to-end scripts, 8 earlier database specs and the contact-details check still pass.
- All the static checks (sensitive data, erase coverage, error codes, S3, i18n) pass.

**Where I differed from the plan or the old behaviour (my calls)**
- **Consents:** PLAN §5.12 says a consent row is never edited. The erase now changes only the signer's name and device and nothing else on the row, as the task asked.
- **Names "Bivši korisnik":** written in Croatian, so English screens show it in Croatian too. Names that stay as the club's record: the cashier on a numbered cash document, who received cash, the payer the bank names, the coach marked present, and the person a coach profile, criminal-record check or ban is about.
- **Parents losing a closed club:** before this task they could still see a closed club. That changed in 19 procedures, and in the chat, announcements and polls for anyone not on its staff.
- **The old status switch:** our admin can still close a club directly from the status switch (an existing test uses it). It now also makes the club's export.

**Tables whose rule is my guess and needs the lawyer**
- **Retention (question 19):**
  - (a) How long a former member's record stays: `ClubMembers`, `MemberGroups`, `MemberChanges`, `MemberConsents`, `Attendance`.
  - (b) How long we keep a closed club's data.
  - (c) How long the sensitive-data log stays: `SensitiveAccessLog`.
- **Kept or anonymised after an erase:**
  - Consents with the signer anonymised: `MemberConsents`, `SignupRequests`.
  - Names kept as the club's record: `TreasuryEntries`, `Payments`, `BankTransactions`, `PayerHints`, `Attendance`, `CoachProfiles`, `BackgroundChecks`, `ChildWorkBans`.
  - Contacts the club typed in: `MemberContacts`.
  - Health dates: `MedicalChecks`.
  - Chat copies, reports and concerns: `Messages`, `MessageKept`, `MessageReports`, `ConcernReports`.
  - The decisions register: `Decisions`.
  - Charges and bank statements: `Charges`, `BankStatements`.
  - Evidence of the deletion request and accepted terms: `DataDeletionRequests`, `UserConsents`.
  - How long the export ZIP is kept: `ClubExports`.

The three retention questions are in `ORDERTODO.md` §28. Until the lawyer answers, nothing is deleted automatically.

**Worth knowing**
- The demo now has an open request from KK Primjer's president to close the club. Confirming it in the console closes KK Primjer for good.
- **To see it:** in the console, Postavke kluba › Izvoz i zatvaranje as the president; Klubovi › a club › "Pregled za podršku" as our admin.
- **Main files:**
  - `api/src/modules/core/clubExit/`
  - `api/mysql/proc/ClubExit/`
  - `api/mysql/proc/Users/AdminUserErase.sql`
  - `api/mysql/transform/ver19_to_ver20.sql`
  - the console's `ClubExportScreen.tsx`, `ClubExitPanel.tsx`, `ClubSupportScreen.tsx`
- The CHANGELOG, HRCHANGES and all three CLAUDE.md files are updated.

STATUS: DONE
