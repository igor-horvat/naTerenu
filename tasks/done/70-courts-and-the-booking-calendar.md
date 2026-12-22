---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 5d08c8dc-69e6-4b30-83d2-a0577d6d28f8
---
# 70 · Courts and the booking calendar (members book a court)

Why: in a tennis club most adults come to play, and they book a court. Today a court can only be a place of kind "field"
with no hours and no booking; the club takes bookings by phone or in another app (Sliceer, SportyPlus, Playtomic:
`docs/RESEARCH.md` §3.1). This task lets a member book a court in Na Terenu, with the club's training blocking its own
slots. **No money yet**: prices come with task 71. Task 69 built the sports list and the features; this one builds
`courts` and `booking` (both on only for a club with a racket sport).

Read first:
- `docs/PLAN.md`: §4.7 (the calendar, events and series, the clash warning), §4.17 (task 69: what a sport switches), §6
  (Place, Event; Phase 5: Resource, Booking), §7 Phase 5; `docs/IDEA-v2.md` §12 (court and hall booking).
- `api/CLAUDE.md` (the calendar of task 16, the features of task 69, the status guard); `app/CLAUDE.md` (Raspored, Danas,
  the event form, "Klub" ☰).
- `docs/LAYOUT-ONE-HAND.md` "Raspored and Termin", "Danas and Termini", "The event form" (the day by `DateStep byDay`,
  times by `TimeStep minuteStep={15}`).

What to do:

1. **Courts.** A place of the new kind `court` (appended to `Places.Kind`), with the sports it serves (from the club's
   sections), the surface (zemlja, tvrda, trava, umjetna trava, tepih, ostalo), indoor or outdoor, lights, and whether it
   can be booked. **Opening hours** per weekday for the club, in periods (a summer and a winter season, a balloon over the
   courts), with an override per court. Set in srv (Tereni, the president or the secretary).
2. **The rules** (club settings, with defaults): slot length (30 or 60 minutes), the shortest and longest booking, how many
   days ahead, how many open bookings a member may hold, until when a member may cancel (hours before), and whether
   members see who booked a court (**off** by default: members see "zauzeto", staff see names).
3. **Blocks.** An event of the club on a court (a training series, a match, a tournament) blocks its time by itself; the
   board can add blocks of its own (maintenance, a closed court), one-off or recurring. An event saved over existing
   bookings shows them in the clash warning, and the board may cancel them with a reason (the bookers get an alert and a
   push).
4. **A booking**: the court, the start and the end, who booked (the account), **for whom** (the booker's own member record,
   or a child they are a guardian of; a helper cannot book), the other players (a member of the club, or a guest by name
   only), the source (a member, or staff on someone's behalf), and the status (booked, cancelled with who and why). **Never
   two bookings on one court at one time**: the proc locks the court and refuses an overlap with a booking, an event or a
   block, with a test of parallel bookings for the same slot.
5. **Who may book**: a member with an account whose membership is active, a guardian for their child, and staff (the
   board, a coach) on anyone's behalf, only when the club is `active`, the feature is on and the court can be booked.
   Picking another player follows the members' view of the list (task 08's switch); otherwise a typed name. No phone or
   e-mail of another member is shown anywhere.
6. **The app, "Moje"**: **Rezerviraj teren**: which day (`DateStep byDay`), the free times of the courts as Rows, the
   length, the players, a summary, **Rezerviraj**. My bookings show in Raspored beside the events, each with its page and
   **Otkaži rezervaciju** until the rule's time (after it: the club's contact). A Početna tile while a booking is today.
7. **The app, "Klub"** (☰ › Tereni, the board and coaches): the day's sheet per court (who, from–to, the blocks), book for
   somebody, cancel with a reason, add a block. **srv**: Tereni (courts, hours, rules, blocks) and Rezervacije (a day and
   week grid, the list, a CSV export).
8. Both features' `task` goes to 0 in `CLUB_FEATURES`, and the new entries carry `feature: 'booking'` (task 69's mechanism).
9. **The plan**: a new §4.18 "Courts and booking", §6 (Place of kind court, CourtHours, CourtBlock, Booking), §7 (what of
   Phase 5 is now built: booking by members of the club; still later: the public link, payment by card, the court-owner
   edition, lights and doors).

Checks:
- api: `npm run build`, `pnpm test` (the overlap rule including parallel calls on a throwaway MySQL, hours and periods,
  blocks from events and series, the cancel window, who may book for whom, the switch off, `setup` and `paused`, what a
  member sees of other bookings), `bin/CheckEraseCoverage.sh`, `bin/CheckDataRights.sh`, `bin/CheckMemberResponses.sh`.
- app: `npm test`, `npm run typecheck`; srv builds.
- With the local API on a throwaway database (TK Primjer): an adult member books court 1 tomorrow 18–19; the same slot is
  refused to the next; a training series on court 2 hides its slots; the coach's new event over a booking shows it in the
  clash warning; NK Primjer has no Tereni anywhere.
- The rehearsal passes, with a booking in its story.

Done when:
- the checks pass and the fingerprint has not changed
- `UPUTE.md` §6 has the phone checks (book, see it in Raspored, cancel; staff's sheet and a block)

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

## Run 2026-12-21 19:12 · DONE
- session: `5d08c8dc-69e6-4b30-83d2-a0577d6d28f8` → VS Code Past Conversations ("task: 70-courts-and-the-booking-calendar") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 5d08c8dc-69e6-4b30-83d2-a0577d6d28f8`
- log: `tasks/watch.sh 20261221-171721-70-courts-and-the-booking-calendar.jsonl`
- time: 6910s · cost: $46.69

Task 70 is finished: members can book a court in racket clubs, and every required check passes. Nothing is committed, nothing went to dev or prod, and none of it has been tried on the phone yet.

**What was built (no money; court prices are task 71)**
- **Database version 22:** a court is a new kind of place, with its sports, surface, indoor or outdoor, lights and whether it can be booked. New tables hold the opening hours per weekday in periods, the club's booking rules, the board's blocks, the bookings and the other players. There are 21 new procedures in `api/mysql/proc/Courts/`.
- **Double bookings:** `BookingCreate` locks the court's row before it checks for an overlap, so two people can never get one court at one time. A test with parallel calls for the same slot confirms that exactly one wins.
- **Clashes:** a club event or a series blocks courts by itself. The clash warning now lists the bookings under an event. The board can cancel them with a reason, and the bookers get an alert and a push.
- **App "Moje":** ☰ › Rezerviraj teren, the bookings in Raspored, a booking page with Otkaži rezervaciju, and Početna's "Teren danas" tile.
- **App "Klub":** ☰ › Tereni.
- **Console:** Tereni (courts, Radno vrijeme, Pravila rezervacija, Blokade) and Rezervacije (day and week grid, list, CSV).
- **Who can book:** an active member with an account, a guardian for a child, or staff for anyone; never a helper. Other players follow `Clubs.MembersSeeList`. Nobody sees another member's phone or e-mail anywhere.
- **Features:** `courts` and `booking` are built (task 0) and switch on only for a club with a racket sport. NK Primjer has no Tereni.
- **Demo and docs:** TK Primjer gets three courts and two bookings in the demo data, written only to throwaway databases. The data-rights table, export and erase cover the new tables. PLAN §4.18 is new, with §1.7, §6, §7 and §11 updated.

**Checks**
- **API:** build OK; `pnpm test` 1089/1089, including 18 new courts tests and 11 on a throwaway MySQL. All the `Check*` scripts pass. The contact-details check passes for 9 personas on 170 routes.
- **`e2eTask70.sh` on a throwaway database, 24/24:**
  - an adult books court 1 tomorrow 18–19;
  - the same slot is refused to the next person;
  - the U10 series on court 2 hides its slots;
  - the coach's event over a booking shows the clash;
  - NK Primjer has no Tereni.
- **Rehearsal:** a new story section R24 "Tereni i rezervacije" goes before "Na kraju", which is now R25. It passed 253/0 and the results are recorded in `docs/REHEARSAL.md` at DB version 22.
- **App:** `npm test` 1202/1202, typecheck and the i18n check pass. The console typechecks and builds.
- **Fingerprint unchanged:** iOS `8cb621c3…`, Android `41cf9a0b…`, so no new build is needed.
- **Migration:** I ran the v21→v22 transform twice on a throwaway MySQL, and the result matches a fresh build of the tables exactly.

**Choices I made (all listed in `ORDERTODO.md` § 61)**
- **One deviation from the task:** the console's Tereni entry carries `feature: 'courts'`, not `booking`, because it is where the courts are set up. Rezervacije and both app entries use `booking`.
- **Default rules:** 60-minute slots, bookings of 60–120 minutes, 7 days ahead, 2 open bookings, cancel up to 24 h before, names hidden.
- **Staff:** staff aren't held to the days-ahead, open-bookings or longest-booking limits. The treasurer may add blocks.
- **Players and lifespan:** up to 3 other players per booking. A booking stays until someone cancels it, and cancelling works even with the feature switched off.
- **Places:** courts are left out of the console's Mjesta panel because they're managed in Tereni.
- **Menus:** Rezerviraj teren sits after Moji klubovi, and Tereni after Dolasci.
- **Rehearsal:** Filip's father plays the person refused the hour.

**What's waiting for you**
- Run the transform on `naTerenu_code` (`ORDERTODO.md` step 5, now up to 22).
- Do the phone checks in `UPUTE.md` §6, "Zadatak 70".
- Deploy to dev, which needs DB versions 21 and 22.

The changes are in `CHANGELOG.md` ([Unreleased], task 70) and `HRCHANGES.md`. To check it yourself, run `cd api && bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask70.sh` and `bash api/bin/rehearsal.sh`.

STATUS: DONE
