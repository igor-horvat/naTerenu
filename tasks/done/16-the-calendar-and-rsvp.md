---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 17d0f520-2e1b-4563-8ceb-c06c00237c29
---
# 16 · The calendar and RSVP

Why: the team's week: trainings and matches as series, who is coming, and "training
cancelled" reaching everyone with one tap (PLAN §4.7).

Read first:
- `docs/PLAN.md`: §2.3, §4.0, §4.7 (all), §5.1 (the calendar row), §5.6, §5.11, §6 (`Event`,
  `EventGroup`, `EventException`, `EventReply`); `api/CLAUDE.md`, `app/CLAUDE.md`.
- `api/docs/reference/` and `~/_mycode/weAndMe/api/` (read only): the calendar module, its
  recurrence expanded in one place (`EventOccurrencesFill`), and the app's calendar screens.
  weAndMe hangs events on the household: here they hang on the club and its groups.

What to do:

1. **Port the calendar** onto clubs: `Event` (kind: training / match / tournament / camp /
   meeting / other; title; one or more groups; the place from the club's list or typed; start
   and end; the meeting time; a note; the opponent as text for a match), **series** (weekly
   on chosen days until a date) on weAndMe's recurrence, expanded in one place.
2. **Who writes:** a coach (and a team manager, by the club's setting) for own groups; the
   secretary and the president for all. Guardians, helpers and players read their groups'.
3. **Changes:** one occurrence or "this and the following" (`EventException`); a changed
   time or place, and **cancel with one tap** with a reason, reach the group at once by push,
   and by e-mail for those without the app. Not in `setup`.
4. **RSVP** per event or series: on or off, the deadline (hours before), a reason needed or
   not. A guardian, **a helper** or the player answers **Dolazim / Ne dolazim** per child
   (`EventReply`, with who answered); the coach can answer for someone who phoned. A reminder
   to those who have not answered, 48 hours before and at the deadline (push; e-mail if no
   app), as an hourly step of the job through the reminder queue.
5. **The clash warning:** an event that overlaps another at the same place warns, never
   blocks.
6. **The app and its web build:** "Raspored" in "Moje" mode (all my people in all clubs, a
   colour per person; week and list; RSVP buttons in place, also on Home); "Danas" in "Klub"
   mode (today's and this week's events of my groups; an event opens the RSVP list with who
   answered what and who has not); new event, edit, cancel.
7. **srv:** a month view per club and per place.
8. A member who left or moved group drops out of the future events' lists; history stays.

Checks:
- build, jest (the recurrence and its exceptions across a daylight-saving change in
  Europe/Zagreb, "this and the following", who may answer for whom, the reminder's timing,
  the clash), `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: a coach makes a weekly series for U11; the mother answers for Luka, the
  grandmother (helper) for Ema; the coach sees both; cancelling one training sends a push
  record and a mail to the right people only; a coach of another group gets 403; the parent's
  "Raspored" shows two clubs.

Done when:
- the checks pass and both `CLAUDE.md` files have a Calendar section
- the result lists what was taken from weAndMe and what was rewritten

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

## Run 2026-11-12 22:41 · DONE
- session: `17d0f520-2e1b-4563-8ceb-c06c00237c29` → VS Code Past Conversations ("task: 16-the-calendar-and-rsvp") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 17d0f520-2e1b-4563-8ceb-c06c00237c29`
- log: `tasks/watch.sh 20261112-211856-16-the-calendar-and-rsvp.jsonl`
- time: 4973s · cost: $35.73

Task 16 is built and every check the task asked for passes: build, jest (530 passed, 34 skipped), the database spec, `tsc`, `CheckI18nKeys`, and the local-API scenario. The coach makes a weekly U11 series. The mother answers for Luka and the grandmother (as a helper) for Ema, and the coach sees both answers with who gave them. Cancelling one training sends alerts to U11's adults only: a push record for the one with the app, a mail to the three without. The U13 coach gets 403. The mother's Raspored shows two clubs.

**What exists now**
- **Database (version 11):** five new tables (events, their groups, changed occurrences, answers, reminders owed) plus a club setting letting team managers write events. The local database was migrated in place, not rebuilt.
- **API:**
  - Weekly series on chosen days.
  - Changes to one occurrence, "this and the following", or all.
  - Cancel with one tap and a reason, take a cancellation back, delete only while nobody has answered.
  - The clash warning (it never blocks).
  - Answers by the member, a guardian, a helper, or the coach for someone who phoned.
  - An hourly job that reminds anyone who hasn't answered, by push or by e-mail without the app.
- **App:** the Raspored tab (a colour per person, week or list, answer buttons in place), the next events on Početna, Danas and ☰ › Termini for coaches, the event page, the event form, and the RSVP icon on the roster.
- **Console:** a read-only Kalendar showing the month per group and per place.
- **Demo data** (`demoEvents.sql`), `CHANGELOG.md`, `HRCHANGES.md`, ORDERTODO §18, and Calendar sections in both CLAUDE.md files.

**Event times are stored as Zagreb wall-clock time, not UTC.** This is deliberate (a 17:00 training stays at 17:00 when the clocks change), and it means the server needs MySQL's time-zone tables loaded. Without them no event has a time. That step is in ORDERTODO §18.

**Defaults I chose, for you to confirm (ORDERTODO §18)**
1. The reminder "at the deadline" goes in the deadline's last hour, so it can still be answered. With no deadline, that is an hour before the start.
2. The deadline closes parents' answers; the coach can answer until the training ends.
3. Team managers write events by default, as the plan says ("as coach"). The task said "by the club's setting", so the setting exists and is on.
4. A coach can edit only events whose groups are all theirs. A joint U11 + U13 training belongs to the secretary.
5. The notice and reminder texts are my drafts, in Croatian and English.

**Other changes**
- Jobs can now run at an interval (used for the hourly reminders).
- The reminder queue now actually mails its e-mail channel.
- `PUSH_SEND=0` makes the API log a push instead of calling Expo; I used it for test runs with made-up phones. Never set it on a server.
- The earlier e2e scripts 05 and 06 were checking for the placeholders this task replaces, so I updated them. I also fixed three checks in 06 that were still looking for task 12's old fees placeholder. All earlier suites I re-ran still pass (02, 03, 05, 06, 08, 09, 10, 12, 15).

**Taken from weAndMe:** one place that turns a series into dates (`EventOccurrencesFill`), nothing stored per occurrence, answers for children without an account, and reminders through the one queue with a re-check when they fire.

**Rewritten:** events hang on clubs and groups instead of the household, times are wall-clock, series repeat on chosen weekdays, plus everything weAndMe didn't have: changed occurrences, "this and the following", RSVP, who may write, notices, clashes.

**To check it yourself**
- `PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh -- bash api/bin/e2eTask16.sh` (79 checks)
- `PUSH_SEND=0 JOBS=0 bash api/bin/withLocalServers.sh --app --srv -- bash api/bin/e2eTask16ui.sh` (12 checks in headless Chrome)
- `CALENDAR_DB_SPEC=1 npx jest calendar.db` in `api/`

The screens were checked in headless Chrome, not on a phone.

STATUS: DONE
