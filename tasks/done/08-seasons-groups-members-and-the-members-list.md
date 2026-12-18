---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: b32555d5-b0bb-4cba-b8e1-113c4b77cc93
---
# 08 · Seasons, groups, members and the statutory members list

Why: the member record is the club's own record of a person, and everything later hangs on
it: fees, the calendar, the chats, the medical dates (PLAN §4.0–4.2). This task builds the
club's structure and its members, and the list the law requires.

Read first:
- `docs/PLAN.md`: §2.1, §2.2, §4.0, §4.1 (steps 1–2, 7; who), §4.2, §5.4, §5.7, §5.12, §6
  (Clubs: Season, Section, Group; Members), §9 question 11; `api/CLAUDE.md`, `app/CLAUDE.md`.
- `api/docs/reference/` (weAndMe's `school`: one row per year tied by a group key, "new
  year"); iZgrada's PDF and Excel writers (the `common/pdf/` task 02 copied, and the writer in
  its `buildings/import/`).

What to do:

1. **Structure** (secretary and president; srv "Grupe i sezone"): seasons (one current),
   sections, groups (name, born from–to, place, takes new members, coaches main / assistant).
   **"Nova sezona"** copies last season's groups by the group key and, on request, moves
   members up by age (a preview first). Task 02 made the tables; finish their procedures.
2. **`ClubMember`** (PLAN §6): the statutory fields, sex, address, joining date, category,
   the member number (the club's own counter: next free, never reused), groups with history
   (`MemberGroup`), the guardians' names and contacts as the club has them, a note; left +
   reason (the row stays). **OIB encrypted with the keyed hash** (task 02's helper): the hash
   finds duplicates; the OIB is returned only to the president and the secretary.
3. **`MemberChange`**: every change of a statutory field is logged (field, old, new, by, at).
4. **srv "Članovi"**: the list with search and filters (group, category, status, what is
   missing), a member's page, add, edit, move between groups, mark as left. What is missing is
   shown ("12 članova bez OIB-a") and blocks nothing.
5. **Who sees what** (PLAN §4.1 "Who", §5.12), in the procedures: coaches read their groups
   with no OIB and no address; the treasurer reads names, groups and payer contacts; the API
   does not send what the screen does not show.
6. **"Klub" mode in the app** (and its web build): Grupe with the roster (status icons are
   placeholders until tasks 12, 16 and 20) and the member's page per role; member search for
   the secretary.
7. **The members list** (PLAN §4.2): exactly the čl. 12 fields; PDF (header: the club's name,
   OIB, address, the date; numbered pages) and Excel, for a date ("stanje na dan"), with or
   without former members; every export audited. Goes through `ClubEffectivePlanGet` as an
   Uprava feature (free now).
8. **For members:** the club setting "members see the list" (default off): on, a member of
   full age sees names and categories of the members of full age; off, "Popis članova dostupan
   je na uvid kod tajnika".
9. **The seed:** member records for the demo persons of task 02 (linked) and thirty more
   without a person, in the three groups, some with data missing.

Checks:
- build, jest (the member number counter under two parallel inserts, the OIB hash duplicate
  check, who may read which field, "new season", the list for a date), `npx tsc --noEmit`,
  `CheckI18nKeys`.
- With the local API: the secretary adds a member and moves them between groups (history
  kept); a coach's roster response carries no OIB and no address (check the JSON); the list
  for a past date leaves out a member who joined later; the PDF prints č ć đ š ž; the export
  is in the audit.

Done when:
- the checks pass and `api/CLAUDE.md` has a Members section
- the result lists the fields of the member record and what the lawyer must confirm (question 11)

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

## Run 2026-11-12 03:55 · DONE
- session: `b32555d5-b0bb-4cba-b8e1-113c4b77cc93` → VS Code Past Conversations ("task: 08-seasons-groups-members-and-the-members-list") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume b32555d5-b0bb-4cba-b8e1-113c4b77cc93`
- log: `tasks/watch.sh 20261112-025312-08-seasons-groups-members-and-the-members-list.jsonl`
- time: 3752s · cost: $35.6

Task 08 is built end to end: structure, member records, the statutory list, the console screens and the app screens. Every check passes and nothing is left running.

## What was checked

| Check | Result |
|---|---|
| API build, `npx jest` | 271 passed (31 new in `members.spec.ts`), 3 skipped |
| `MEMBERS_DB_SPEC=1 npx jest members.db` | 3 passed: 8 parallel inserts on the real database get numbers 1–8 |
| `bash api/bin/e2eTask08.sh` | 157 passed |
| `e2eTask02` / `03` / `07` / `07ui` / `05` / `06` | 196 / 64 / 98 / 21 / 35 / 35 passed |
| `tsc` (API with `-p tsconfig.build.json`, library, srv, app), `CheckI18nKeys --all`, `CheckErrorCodes`, `CheckEraseCoverage` | pass |
| srv `build:dev`, app `bundle:ios` and `build:web` | pass |

The task's five local-API checks are all in `e2eTask08.sh`:
- **Add and move:** the secretary adds a member and moves them between groups; the history keeps the ended stays.
- **Coach's JSON:** a coach's roster and member page carry no OIB and no address, checked on the JSON keys and the raw body.
- **Past date:** the list for a past day leaves out a member who joined later.
- **Croatian letters:** the PDF's font maps č ć đ š ž; I also rendered the PDF and looked at it.
- **Audit:** every export is in the audit, refusals included.

## The member record's fields

- **Statutory (čl. 12, logged on every change):** name, surname, OIB, date of birth, joining date, category (redovni / podupirući / počasni / član tijela), end date.
- **Other:** member number, sex, address, postal code, city, reason for leaving, note, the link to a person (the claim, task 10).
- **Beside it:** groups with from–to dates, contacts as the club has them (name, relation, e-mail, phone, payer), and the change log (field, old, new, who, when).
- **OIB:** stored only as ciphertext plus a keyed hash per club; returned only to the president and the secretary.

## What the lawyer must confirm (question 11)

Built as the plan recommends: off by default; when on, a member of full age sees the names and categories of members of full age; never on the site. The questions are in `ORDERTODO.md` section 10:
1. Is showing names and categories to other adult members covered by čl. 12(5), or does it need each member's consent?
2. May minors' names be in it at all? Now they never are.
3. What may a guardian of a minor member see? Now nothing of the list.
4. Does "open to all members" oblige the club to show more than name and category on request?

## Where I differed from the task, and defaults I picked

- **Demo seed:** I did not rebuild the local database, because that would wipe your own test accounts. `bash api/bin/seedDemo.sh` now adds the 39 demo members to an existing demo database. A fresh `createTablesInDB.sh` build was therefore not run; the new table files are the same text the transform ran.
- **Member-number jest test:** it needs a database, so it runs only with `MEMBERS_DB_SPEC=1`; plain `npx jest` stays database-free.
- **Printed list:** it has a row number, not the member number (not a čl. 12 field), is sorted by surname, and is always in Croatian. The category on a past day's list is today's.
- **"Nova sezona":** it moves members on the day it is applied. Age limits always shift with the season; the checkbox only decides whether members are re-sorted.
- **Group place:** a group now points at one of the club's places; the old free-text place was matched by name and dropped.
- **Coach roles:** a role's groups are now the current season's; old seasons keep their coaches as history.
- **Onboarding checklist:** the structure and members lines now block "go active"; I updated the older e2e scripts for that.
- **Member tied to a person:** when the last guardian leaves, the person is kept and the record is "not claimed" again, as PLAN §3.2 says.
- **Console counts:** they read "Bez OIB-a: 13" rather than "13 članova bez OIB-a", because of the no-plural rule.
- **Treasurer:** no "Članovi" entry in the console menu; the API already answers the treasurer's shape for the money screens.
- **New dependency:** `write-excel-file` 4.1.1 in the API (the one iZgrada uses).
- **Front ends:** the console and app screens were built by two sub-agents in parallel; I reran their checks and looked at the screenshots.
- **Local API:** I started it for the e2e runs and stopped it.

## Known gaps

- The export's download does not refresh an expired token (same as the other private-file downloads in the console).
- The app's closed-list sentence was checked by code and by the API response, not on screen.
- A coach who types `/klub/clanovi` gets the search over their own groups' members; the menu row stays president / secretary only.
- The e2e runs left test accounts `e2e8-…` and clubs "E8 …" in the local database.

## Files

- **API:** `api/src/modules/core/members/`, `api/mysql/proc/Members/` and `Structure/`, tables 206 and 215–219, `transform/ver2_to_ver3.sql`, `defaultData/demoMembers.sql`, `bin/seedDemoOibs.js`, `bin/e2eTask08.sh`.
- **Library:** `app/src/library/services/membersService.ts`.
- **Console:** `MembersScreen`, `MemberScreen`, `MemberForm`, `StructureScreen` under `naTerenuSrv/src/screens/club/`.
- **App:** `GroupsTabScreen`, `RosterScreen`, `MemberScreen`, `MemberSearchScreen`, `MembershipScreen`, `MembersListScreen`, `components/RosterStatusIcons`.
- **Docs:** `api/CLAUDE.md` (new Members section), `app/CLAUDE.md`, root `CLAUDE.md`, `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` section 10.

To try it: start the API, run `bash api/bin/seedDemo.sh`, then open Članovi and Grupe i sezone in the console as a president or secretary. The last run's PDF and Excel are in `/tmp/nt08-e2e/`.

STATUS: DONE
