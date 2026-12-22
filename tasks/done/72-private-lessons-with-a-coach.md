---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: a1e1eba0-5557-4279-be72-09ccc2ea05bc
---
# 72 · Private lessons with a coach

Why: a tennis club lives on private lessons as much as on its school groups: a coach and one to four players on a court,
booked one at a time or as a pack. Today the app knows only groups and their sessions. This task builds the `lessons`
feature, on courts (task 70) and with the money on the member's account (task 71).

Read first:
- `docs/PLAN.md`: §4.7 (events), §4.8 (attendance), §4.9 (the safeguarding rules, above all 1 and 2), §4.11 (medical
  certificates), §4.12 and §4.13 (the coach register, criminal-record certificates and the ban), §4.18 (courts, booking
  and prices: tasks 70, 71).
- `api/CLAUDE.md` (the coach register, the ban's removal from minors' groups, `MemberAccessCheck`, bookings and prices);
  `app/CLAUDE.md` (Moj profil trenera, the attendance sheet, Raspored).
- `docs/LAYOUT-ONE-HAND.md` "The event form and Moj profil trenera", "The attendance sheet and Dolasci".

What to do:

1. **Who gives lessons**: a coach of the club whom the president or the secretary marks **Daje privatne sate**. The API
   refuses lessons with a minor to a coach who is banned or whose criminal-record check is missing or out of date (the rules
   of tasks 21 and 25), and the coach's profile says why.
2. **Lesson types** (the coach, or the board for them): a name ("Privatni sat 60 min", "Sat u paru"), the length, how many
   players (1–4), the price per player (or 0), and **packs** (for example 5 or 10 lessons, the price, valid for N weeks).
3. **Free times**: the coach opens slots one-off or weekly over a period, on a court or without one. **A slot on a court
   holds the court** through task 70's rules, so nobody books it under the lesson; a slot whose court is taken is refused.
4. **Booking a lesson** (the app, "Moje" › Privatni sati): the coach, the type, a free time, for whom (myself, or my child as
   a guardian; never a helper), the summary with the price (or "iz paketa, ostalo 4"), **Rezerviraj**. The coach gets an
   alert and a push; the lesson shows in both Rasporeds, and for a child in every guardian's. The member cancels until the
   club's time; the coach can cancel any time, with a reason, and the players get an alert.
5. **Money**: a single lesson is a charge on the member's account (income type `training`; the club's setting: at booking,
   or after it took place); a pack is one charge when bought, and every lesson uses one (the count left on the member's page
   and on the booking). Late cancels and no-shows follow the club's rule, as for courts.
6. **After the lesson** the coach marks it **Održan** or **Nije došao** in one tap (as the attendance sheet does; the medical
   certificate's warning shows there too). **Coach hours**: the lessons per coach and month, for the coach and the board,
   with a CSV export (the payouts of the plan's later phase will read it).
7. **The safeguarding rules hold**: no lesson opens a private chat between an adult and a minor (rule 1). A message about a
   lesson with a minor goes to the coach and every guardian of the child (rule 2); the lesson page offers the existing
   "Poruka igraču i roditeljima" and nothing else.
8. **srv**: Privatni sati (types, packs, which coaches give them, the list of lessons, coach hours). The feature's `task`
   goes to 0; the entries carry `feature: 'lessons'`.
9. **The plan**: a new §4.19 "Private lessons", §6 (LessonType, LessonPack, LessonSlot, Lesson), and the accountant's
   question 21 widened to lessons and packs in `docs/ACCOUNTANT-questions.md`.

Checks:
- api: `npm run build`, `pnpm test` (the coach's checks with a minor, a slot holding its court and the court refusing a
  slot, booking for my child and not as a helper, packs counted down and expired, late cancel and no-show, the guardians on
  every message about a lesson with a minor), `bin/CheckEraseCoverage.sh`, `bin/CheckSensitiveProcs.sh` (the
  criminal-record check is read through the log's rules), `bin/CheckMemberResponses.sh`.
- app: `npm test`, `npm run typecheck`; srv builds.
- With the local API on a throwaway database (TK Primjer): the coach opens Tuesdays 17–18 on court 3; a mother books it
  for her son from a pack of 5; court 3 is not free then for anyone else; the coach marks it Održan and the pack shows 4.
- The rehearsal passes, with a lesson in its story.

Done when:
- the checks pass and the fingerprint has not changed
- `UPUTE.md` §6 has the phone checks (the coach's slots, a parent's booking, Održan)

Rules:
- `docs/PLAN.md` is the spec. This task changes it (the owner, 2026-12-21: racket clubs get their own features now,
  ahead of the plan's Phase 3 and Phase 5), so it **updates the plan in the same task**: the flow's own §4 section, §6 (the
  data model), §7 and §11 where they name this work. Where the task and the plan differ otherwise, follow the plan and say so
  in the result. Open questions (§9) use the plan's recommendation; a missing outside step (§10) never stops the task:
  build on a sample or a draft and say so.
- **Never rebuild or re-seed `naTerenu_code`** (the owner's own test accounts live in it). Database work happens on a
  throwaway MySQL only (`api/bin/withScratchDb.sh`, the `*.db.spec.ts`, `api/bin/rehearsal.sh`). New tables and columns go in
  the next DB version by `api/mysql/transform/README.md`, folded back into `api/mysql/tables/`; the transform reaches
  `naTerenu_code` only by the owner's `ORDERTODO.md` step 5: write it there and in `api/ORDERTODO.md`'s migration ladder.
- Every new table with a UserID, a person, a name or an e-mail goes into `UserDataExportGet`, `AdminUserErase` and
  `api/docs/DATA-rights.md` in the same task (`bin/CheckEraseCoverage.sh`, `bin/CheckDataRights.sh`).
- Every proc that writes a club's data calls `ClubWriteCheck` after its role check; anything sent in a club's name calls
  `ClubSendCheck` (nothing reaches members or parents while the club is in `setup`). A grant of money keeps the step-up rule
  of `api/CLAUDE.md` "The step-up".
- An API the task starts runs through `api/bin/withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`, mail only logged; nothing it
  started outlives the command.
- **No new native module**: the app's fingerprint (`cd app/src/naTerenuApp && EXPO_PUBLIC_APP_ENV=development npx
  expo-updates runtimeversion:resolve --platform ios`, and `--platform android`) is the same before and after, so the work
  can go out as an update over the air. If one is truly needed, stop with a question instead.
- App screens follow `docs/LAYOUT-ONE-HAND.md` and `~/_mycode/_docs/ONE-HAND-DESIGN.md`, built from the app's own components
  (Page, Row, Tile, Choice, BottomButton, PageAnswer, Facts, DateStep, TimeStep, Ask, MoreGroup, WhatIsRow): one question per
  screen in a form, asking on the page (no `Alert.alert`), the rules in a `utils/*View.ts` with its jest test.
- User-facing text in hr and en; `bash app/bin/CheckI18nKeys.sh --all` passes.
- `bash api/bin/rehearsal.sh` still passes at the end, with this task's flow added to it and to `docs/REHEARSAL.md`.
- A finished task that changes the app writes its phone checks into `UPUTE.md` §6, in Croatian, newest on top, as
  `### Zadatak NN · …` with the app's own labels. The work goes under `[Unreleased]` in `CHANGELOG.md` and in the
  `Neobjavljeno` block of `HRCHANGES.md`; what the owner must do by hand goes into `ORDERTODO.md` › *Waiting for you, per task*.
- Never commit or tag (the owner does). No deploy, no real e-mail, nothing to a production payment or tax service.
  Register, sign up for and buy nothing; contact nobody.
- pnpm only (`pnpm install`, `pnpm add`), never `npm install`. weAndMe, eventDrawMe, mojaRunda, iZgrada and naRedu are
  read-only: copy from them, never change them, never copy their secrets.
- Never overwrite `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- Run no background agents or background commands. Finish everything in the foreground before the STATUS line.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-12-21 22:44 · DONE
- session: `a1e1eba0-5557-4279-be72-09ccc2ea05bc` → VS Code Past Conversations ("task: 72-private-lessons-with-a-coach") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume a1e1eba0-5557-4279-be72-09ccc2ea05bc`
- log: `tasks/watch.sh 20261221-204509-72-private-lessons-with-a-coach.jsonl`
- time: 7141s · cost: $47.64

I built task 72, private lessons with a coach, end to end, and every check the task names passes. The app fingerprint is unchanged, so the app part can go out over the air, but only after the API is on 24. Nothing was committed or deployed. `naTerenu_code` is untouched: all database work ran on throwaway MySQL, and nothing I started is still running.

**What was built**
- **Database, version 24:** nine new lesson tables and one view, plus `api/mysql/transform/ver23_to_ver24.sql` for your existing databases. Running it twice on a DB 23 schema gives exactly a fresh build. A free time placed on a court holds that court: a court booking over it is refused with code 118083.
- **API:** 23 new procedures and a new `lessons` module. The minors rule needs the coach's criminal-record check on file and goes through the sensitive-data log; the refusal never says why. Every lesson table is covered by the data export, the erase and `api/docs/DATA-rights.md`. A pack is one charge with income type `training`.
- **App:** "Moje" › Privatni sati lets a member book for themselves or their child as a guardian, never as a helper. The summary shows the price or "Iz paketa, ostalo 4". There is a lesson page (cancel, Održan / Nije došao, "Poruka igraču i roditeljima") and "Klub" › Privatni sati for coaches. Lessons also show in both Raspored screens and in the alerts. The rules are in `utils/lessonView.ts`, with 34 new tests.
- **Console:** a Privatni sati page with panels for coaches, types and packs, billing, lessons, coach hours (with a CSV download) and packs bought.
- **Docs:**
  - `docs/PLAN.md`: a new §4.19, plus §6, §7 and §11.
  - `docs/ACCOUNTANT-questions.md`: question 21 now covers lessons and packs.
  - `ORDERTODO.md` › 63 (what you do), the migration ladder in `api/ORDERTODO.md`, and the runbook.
  - `UPUTE.md` §6 "Zadatak 72", `CHANGELOG.md` `[Unreleased]`, `HRCHANGES.md`.
  - `api/CLAUDE.md`, `app/CLAUDE.md`, the root `CLAUDE.md` and `docs/REHEARSAL.md`.

**Results**

| check | result |
|---|---|
| API `npm run build`, `pnpm test` | build OK; 1131 of 1131 tests (81 suites, DB specs included) |
| API check scripts | CheckErrorCodes and CheckDataRights (154 rows) OK; CheckEraseCoverage: 88 tables handled, 0 gaps; CheckSensitiveProcs: 34 procedures; CheckMemberResponses: 181 routes |
| TK Primjer story (`e2eTask72.sh`, throwaway DB) | 34 of 34: Toni opens Tuesdays 17–18 on Teren 3, the court is then refused to everyone else, the mother books from a pack of 5, Održan, the pack shows 4 |
| Earlier court tests, rerun | `e2eTask70` 24 of 24, `e2eTask71` 54 of 54 |
| Rehearsal | 289 passed, 0 failed, with a lesson in the story |
| App `npm test`, `npm run typecheck`, i18n check | 1244 of 1244 tests; typecheck OK; `CheckI18nKeys.sh --all` passes |
| Console | typecheck OK; `build:dev` OK, with no React Native code in the bundle and `.htaccess` present |
| Fingerprint | iOS `8cb621c3…` and Android `41cf9a0b…`, the same as before |

**To try it:** follow `ORDERTODO.md` › 63. Step 1 brings `naTerenu_code` to 24 (first 21–23 if it isn't there yet). Then go through `UPUTE.md` §6 "Zadatak 72". The API story alone runs with: `cd ~/_mycode/naTerenu/api && bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask72.sh`.

**Choices I made** (all are in `ORDERTODO.md` › 63.6 and easy to change):
- **On by default:** the `lessons` feature is on for clubs with a racket sport, like the court features.
- **Defaults:** a lesson is charged at booking and due in 8 days. Members can cancel until 24 hours before. A late cancel owes the full price, and missing a lesson costs nothing.
- **Slots:** one free time is one lesson; a lesson for 2–4 players fills the same slot. Weekly repeats are limited to 14 weeks and 180 days ahead.
- **Packs:** a pack can only be bought as part of a booking.
- **Who counts as a minor:** under 18 on the lesson's day, or no birth date on the member's record.
- **In the app**, the club's lesson types can be viewed but not edited; the board edits them in the console.
- **Helpers** never book and never see lessons.
- **Demo data:** the task says "a mother books for her son"; the demo child is Mia, a girl, so the story uses her daughter.
  - The demo coach Toni has no criminal-record check on file, so the first booking for Mia is refused. That shows the minors rule; the test then records a check and books again.
  - Toni's demo free times are on Thursdays 10–12 with no court; the Tuesday slots on Teren 3 are created by the test.
- **Not done:** an event added later over a lesson's court time is not shown on the event form's clash card. Court bookings over a lesson are refused.

STATUS: DONE
