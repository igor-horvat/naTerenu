---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 50e84bc6-389f-44e7-8928-83a9f3c1ea79
---
# 74 · Club tournaments

Why: a tennis club runs its own tournaments (a club championship, a junior cup, mixed doubles at the end of the season),
today on paper or in another program. This task builds the `tournaments` feature: entries, the draw, the order of play on
the club's courts, results and the bracket in the app. It reuses the courts (task 70), the money on the account (task 71)
and the result's form (task 73).

Read first:
- `docs/PLAN.md`: §4.7 (events), §4.18 (courts and prices), §4.20 (the ladder and `MatchResult`), §4.9 (the safeguarding
  rules); `docs/IDEA-v2.md` §7 (internal tournaments, the club's own tournament).
- `api/CLAUDE.md` (bookings, blocks, charges, the ladder); `app/CLAUDE.md`.
- `docs/LAYOUT-ONE-HAND.md` §1–§2.

What to do:

1. **A tournament** (srv, the board): a name, the dates, the sport, and its **events** ("Muški singl", "Mješoviti parovi",
   "Juniori do 12"): singles or doubles, who may enter (every member, chosen groups, an age limit by date of birth), the
   largest field, the entry deadline, and an **entry fee** (a charge on the account, income type `event_fee`, kotizacija; or
   none).
2. **Entries**: a member enters (a guardian for their child; a doubles entry names the partner, who confirms); the board can
   add a guest by name. The board sees the list and can withdraw an entry with a reason.
3. **The draw**: a knockout with seeds (from the ladder of task 73 or by hand) and byes to the next power of two; or round
   robin groups; or groups and then a knockout. The draw is made when entries close, the random part from a seed kept with
   it (so it can be shown how it was made), and it can be made again until the first match is played.
4. **The order of play**: the board puts each match on a court and a time, or "ne prije 10:00". **A match on a court blocks
   it** through task 70's blocks; a court already booked is refused or its bookings offered for cancelling, as an event's
   clash is. The players get an alert and a push when their match is set.
5. **Results** in task 73's form (sets, walkover, retired), entered by a player and confirmed by the other, or by the board.
   The winner goes on in the bracket by itself; a group's table counts wins, then sets, then games.
6. **The app, "Moje"** (☰ › Turniri): the club's tournaments, entering, my next match (on Početna too, on the day), the draw
   **as a list, round by round** (not a wide bracket: one hand, a narrow screen), results. **"Klub"**: the day's order of
   play per court and results from the court side. **srv**: the whole tournament, and a PDF of the draw and of the order of
   play for the club's notice board.
7. Names in a draw are shown only to the club's members in the app, never on the site.
8. The feature's `task` goes to 0; the entries carry `feature: 'tournaments'`.
9. **The plan**: a new §4.21 "Club tournaments", §6 (Tournament, TournamentEvent, Entry, Draw, TournamentMatch), and in §7 /
   §11 the racket block marked built, with what is still later (the public draw, Americano for padel, results from
   tournamentsoftware for HTS, card payment, the public booking link).

Checks:
- api: `npm run build`, `pnpm test` (seeds and byes for every field size from 2 to 64, round robin for 3 to 8 players,
  groups into a knockout, the draw made again only before the first match, a doubles partner confirming, the courts blocked,
  results moving the bracket and the table's order), `bin/CheckEraseCoverage.sh`, `bin/CheckMemberResponses.sh`.
- app: `npm test`, `npm run typecheck`; srv builds.
- With the local API on a throwaway database (TK Primjer): a singles event with 6 entries and 2 seeds; the draw gives the
  seeds byes; the first round is set on courts 1 and 2 on Saturday at 9 and blocks them; results confirmed fill the
  semi-finals; the PDF of the draw opens.
- The rehearsal passes, with a small tournament in its story.

Done when:
- the checks pass and the fingerprint has not changed
- `UPUTE.md` §6 has the phone checks (enter, see the draw, my match, a result)
- the result says what is left for racket clubs after tasks 69–74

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

## Run 2026-12-22 03:14 · DONE
- session: `50e84bc6-389f-44e7-8928-83a9f3c1ea79` → VS Code Past Conversations ("task: 74-club-tournaments") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 50e84bc6-389f-44e7-8928-83a9f3c1ea79`
- log: `tasks/watch.sh 20261222-005209-74-club-tournaments.jsonl`
- time: 8538s · cost: $54.4

Task 74 is finished: racket clubs can now run their own tournaments, and every check the task asked for passed.

**What it does**
- **Setting up (console › Turniri):** the board makes a tournament (name, days, sport) and its events. Each event is singles or doubles and has:
  - the format: knockout, everyone plays everyone, or groups then knockout;
  - who may enter: all members, chosen groups, or an age limit;
  - the largest field, the entry deadline, and an optional entry fee.
- **Entries:** members enter in the app (Moje › Izbornik › Turniri), and a guardian can enter a child. In doubles the partner confirms with **Igram u paru · Ne mogu**. The board can add a guest by name and withdraw an entry with a reason. The fee goes on the member's account as an `event_fee` charge, with a payment slip.
- **The draw:** seeds are set by hand or taken from the ladder, and the top seeds get the byes. The random number behind the draw is kept. The draw can be made again until the first match has a result.
- **Order of play:** each match gets a court and a time, or "ne prije". A scheduled match blocks its court the same way the board's court blocks do.
  - A court already taken by a club event, a lesson or another block is refused.
  - Members' bookings in the way are listed, and the board can cancel them with the fee waived.
  - Both players get an alert and a push.
- **Results:** the same form as the ladder. One side enters the score and the other confirms within 48 hours (with no answer it counts as confirmed). A result from the board or a coach counts at once.
  - The winner moves to the next round by itself.
  - A group's table orders by wins, then sets, then games.
- **Where it shows:**
  - Moje: the draw round by round, the match page, and a "Meč danas" tile on Početna on the match day.
  - Klub: the day's order of play per court, where the board or a coach enters results.
  - Console: the whole tournament, plus a PDF of the draw and of the order of play.
- **Privacy:** names in a draw are shown only to club members in the app, never on the website.

**Checks (all green)**
- **API:** build OK; `pnpm test` 1197 of 1197, with the new tournament tests 35 of 35. All the bin checks named in the task pass, including the erase coverage and the contact-details check (194 routes).
- **The task's own run** (`e2eTask74.sh`, 52 of 52, on a throwaway database): 6 entries with 2 seeds, the seeds get byes, the first round on courts 1 and 2 on Saturday at 9 blocks them, confirmed results fill the semi-finals, and the draw PDF opens.
- **Database change:** it is a transform to version 26. On a throwaway MySQL, running it twice gives the same tables as a fresh build.
- **Rehearsal:** 339 passed, 0 failed, with a new small-tournament step (R28); the results are in `docs/REHEARSAL.md`.
- **App:** `npm test` 1279 of 1279, typecheck clean, the i18n check OK. The console builds cleanly.
- **Fingerprint unchanged** (iOS `8cb621c3…`, Android `41cf9a0b…`), so this can go out as an over-the-air update.
- Nothing I started is still running.

**Choices I made where the task left it open** (also in `ORDERTODO.md` § 65)
- The board is the president and the secretary. A coach can also enter results from the court side.
- The fee is charged per member player, due in 8 days; guests are not charged.
- Withdrawing returns the fee while entries are open; after that only if the board ticks "Vrati kotizaciju". After the draw nobody withdraws; the board records a walkover instead.
- At most half the field can be seeded, and ladder seeds are for singles only.
- When groups are finished, the board presses a button to make the knockout draw.
- The PDFs are in Croatian and only in the console. The app's Klub › Turniri only shows the order of play and takes results.

**Files changed**
- **API:** tables 340–345 plus edits to 29, 320 and 337; the transform `ver25_to_ver26.sql`; 27 new procedures; the `tournaments/` module; the demo data; `e2eTask74.sh`; the rehearsal.
- **App:** the tournaments service, `tournamentView.ts` and its test, three new screens, the "Meč danas" tile, and the menu and alert wiring.
- **Console:** `TournamentsScreen.tsx`, `tournamentsFileService.ts`, the menu entry and the route; Croatian and English texts in both.
- **Docs:** `docs/PLAN.md` (§4.21, §6, §7, §11), `docs/REHEARSAL.md`, `UPUTE.md` (§6 Zadatak 74), `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` § 65, `api/ORDERTODO.md`, the runbook, and the three CLAUDE.md files. In `api/CLAUDE.md` I also fixed the count of DB test files, which had fallen behind (now 23).

**Waiting for you (`ORDERTODO.md` § 65)**
1. Move `naTerenu_code` to version 26: run `ver25_to_ver26.sql`, then `saveProceduresInDB.sh`. I added no tournament to it; make one in the console under Turniri.
2. Do the phone checks in `UPUTE.md` §6, Zadatak 74: entering, the draw, my match, a result, plus "Meč danas", the order of play and the PDFs.
3. Deploy to dev together with tasks 69–73; none of the six is on dev yet.

**Still to do for racket clubs after tasks 69–74:** a public draw page, Americano/Mexicano for padel, importing results from tournamentsoftware for HTS, card payment, a public booking link, doubles on the ladder, and tournaments across several clubs.

STATUS: DONE
