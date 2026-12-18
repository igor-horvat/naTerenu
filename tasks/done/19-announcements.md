---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 00ddc843-37f6-4e46-aef2-104a6a0a6b95
---
# 19 · Announcements, and a check that contact details stay hidden

Why: one-way news from the board or a coach, with push, mail and "seen by" (PLAN §4.10).
This is also the task that checks, across everything built so far, that members' contact
details never leak to each other.

Read first:
- `docs/PLAN.md`: §4.0, §4.9 rule 5, §4.10, §5.6, §5.12, §6 (`Announcement`,
  `AnnouncementFile`, `AnnouncementSeen`); `api/CLAUDE.md`, `app/CLAUDE.md`.
- iZgrada (read only): `notices/` (app and e-mail settings per person).

What to do:

1. **Write** (president and secretary to anyone; a coach to own groups): title, text,
   attachments (S3, disk in code), the audience (the club, sections, groups; guardians,
   players, coaches, board), "important" (it stays on top of Home until opened).
2. **Send:** an in-app alert and push; e-mail to everyone in the audience with an address who
   has not switched announcements' mail off (important ones always go by mail). **Helpers get
   the announcements of their child's groups.** Not in `setup`. This is the club's
   `Announcement`, apart from the platform's own announcements to all users.
3. **Per-person settings** (☰ → settings → alerts): push and mail for announcements, per club.
4. **"Seen by":** the sender sees who opened it in the app; for the others "poslano e-poštom".
5. **Corrected and withdrawn:** a correction is marked "ispravljeno" with the time; a
   withdrawn one says so; never silently changed.
6. **Screens:** in "Poruke" beside the chats (both modes), on Home; srv "Obavijesti" with the
   list, the audience picker and the seen-by table.
7. **The contact-details check:** a script (`api/bin/CheckMemberResponses.sh` or a jest
   suite) that calls every member-facing route as a parent and as a coach against the demo
   seed and fails if a response carries another person's e-mail, phone, address or OIB beyond
   what PLAN §2.1 and §5.12 allow. Fix what it finds.

Checks:
- build, jest (the audience's resolution, the mail rule for important ones, seen-by, who may
  write to whom), the contact-details check, `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: the secretary writes to U11's guardians; the mail log has the right
  receivers and not the other group's; the mother opens it and the secretary sees her in
  "seen by"; a coach cannot write to another group; a corrected announcement shows the mark.

Done when:
- the checks pass
- the result lists every leak the contact-details check found and fixed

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

## Run 2026-11-13 03:16 · DONE
- session: `00ddc843-37f6-4e46-aef2-104a6a0a6b95` → VS Code Past Conversations ("task: 19-announcements") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 00ddc843-37f6-4e46-aef2-104a6a0a6b95`
- log: `tasks/watch.sh 20261113-015703-19-announcements.jsonl`
- time: 4743s · cost: $33.57

Task 19 is built and every check passes. The contact-details check found one leak, which is fixed. Nothing was committed or deployed, no real e-mail went out, and nothing is left running.

## The contact-details check (`api/bin/CheckMemberResponses.sh`)
It calls every member-facing route (120 routes, about 4,700 calls, ~25 s) as six demo people: two parents, a grandmother (pratnja), two coaches and Dino (16). It uses every record id of the demo clubs, theirs and everybody else's. It reads JSON, text, PDF text and Excel files, and fails if an answer shows another person's e-mail, phone, address or OIB beyond what PLAN §2.1 / §5.12 allow. Pictures (e.g. the slip barcode PNG) are not read.

- **Leaks found and fixed: one.** The old platform route `GET /user/:UserID` (from weAndMe, no screen calls it) returned any account's e-mail, phone, name and role to anyone signed in. Only a bug in its input check stopped it from answering, so fixing that bug alone would have opened the leak. It now answers only your own account, or our admin.
- **Everything else:** no leaks.
- **Does the check really catch leaks?** Yes: a test run as the secretary, who sees contacts because of her role, reports them all as findings.
- **How it signs in:** the demo passwords are stored nowhere, so it creates 15-minute sign-in tokens for those accounts. It does this only on this Mac (local profile) and writes nothing.

## Announcements (DB v14)
- **Who can write:** the president and the secretary to anyone; a coach or team manager only to their own groups, never to the board.
- **Not in setup:** a club in setup sends nothing, to anyone.
- **Who receives:** guardians and pratnja of the chosen groups, players with their own account, coaches, the board. Never the author.
- **How it arrives:** an alert, a push, and an e-mail. Each person can switch push and e-mail off per club in ☰ → Postavke → Obavijesti klubova. An important one always goes by e-mail and stays on top of Početna until opened.
- **Seen by:** the author, president and secretary see who opened it and when, with names only.
- **Corrections and withdrawals:** a correction shows "ispravljeno" with the time, keeps the old text, and alerts only those who had already opened it. A withdrawn one shows recipients that it was withdrawn, without the text or files.
- **Where it is:** Poruke in the app ("Razgovori | Obavijesti"), Početna, and Obavijesti in the console.

**Choices for you to confirm** (all listed in ORDERTODO §21):
- **Contacts without an account:** "parents" also includes the contacts the club typed on a member's record who have no account. They get it by e-mail, once per address, so a club reaches every parent before they install the app.
- **Attachments:** the app takes pictures only; PDFs are added in the console. A PDF picker would need a new phone module and a rebuild of the development app.
- **E-mails carry no files:** they list the file names and link to the app, so a contact without an account gets the text but not the files.
- **People who join later** don't receive older announcements.

Where the task and the plan differ, I followed the plan:
- The plan's "AnnouncementSeen" table is a column (the time it was opened) on each recipient's row.
- Team managers write like coaches, as §2.1 says.

## Tests
- **API tests (jest):** 618 pass, 18 of them new: who gets it, the e-mail rule for important ones, seen-by, who may write to whom.
- **Database test** `ANNOUNCEMENTS_DB_SPEC=1 npx jest announcements.db`: passes. It compares the database's audience with the code's on 120 random audiences.
- **`bin/e2eTask19.sh`:** 74/74. The mail log has exactly U11's receivers, not U13's; the mother opens it and the secretary sees her in "seen by"; a coach cannot write to another group (403); a corrected one shows the mark.
- **`bin/e2eTask19ui.sh`** (headless Chrome): 8/8. This run caught a bug that froze the app's web build on Poruke; it is fixed.
- **Type checks, builds and i18n:** TypeScript checks pass in all parts, the API, console, site and app builds succeed (web and iOS bundle), and every i18n key exists in hr and en. The API's own check scripts (error codes, export/erase coverage, S3 columns) pass.
- **Earlier runs:** tasks 02, 03, 05, 06 and the task 18 UI run pass. In 05 and 06 I updated checks that still expected the "zadatak 19" placeholders. Task 06 needs `SITE=http://localhost:4974` when run with the built site.

The demo seed adds four announcements to NK Primjer. The local database was migrated in place, not rebuilt. I updated CHANGELOG.md, HRCHANGES.md, ORDERTODO.md §21 and all three CLAUDE.md files. To try it: ORDERTODO §21, or `bash api/bin/withLocalServers.sh -- bash api/bin/CheckMemberResponses.sh`.

STATUS: DONE
