---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 88f79452-4b9d-46ff-972f-e9476950c1ee
---
# 73 · The ladder and challenges (rang-lista)

Why: a tennis club keeps its adults playing with an internal ladder: players challenge those a few places above, play,
and the winner moves up (`docs/IDEA-v2.md` §7: ladders, internal leagues). This task builds the `ladder` feature. Booking
the match's court is task 70's flow.

Read first:
- `docs/PLAN.md`: §2.1 (who sees what), §4.2 (the members' view of the list), §4.9 (the safeguarding rules), §4.18
  (booking); `docs/IDEA-v2.md` §7.
- `api/CLAUDE.md` (the features, bookings, alerts and push); `app/CLAUDE.md` ("Moje" ☰, Poruke, Obavijesti).
- `docs/LAYOUT-ONE-HAND.md` §1–§2 (what each tab answers, the frame).

What to do:

1. **Ladders** (srv and "Klub", the board): a name ("Muški singl", "Juniori do 14"), the sport (a racket section), who may
   join (every member, or chosen groups), singles only in this task, and the rules with defaults: how many places up a
   player may challenge (3), the days to answer (7), the days to play (14), what an unanswered challenge counts as (a loss,
   or nothing), and how long a player who defended is safe from the same challenger (7 days). An optional drop for
   inactivity (N places after N days without a match), off by default.
2. **Joining**: a member joins (a guardian for their child; never a helper) and goes to the bottom. **The join page says it
   plainly**: the name, the position and the results are shown to the club's members on this ladder. Leaving takes the
   player off; the history stays.
3. **A challenge**: a player challenges someone within the range; the challenged gets an alert and a push and answers
   **Prihvaćam** with up to three proposed times, or **Odbijam**; the deadlines run by themselves (a step of the daily job,
   idempotent). From an accepted challenge, **Rezerviraj teren** opens task 70's booking with both players filled in.
   **A challenge has no chat**: its times and answers are fields, so no private conversation opens between an adult and a
   minor (PLAN §4.9 rule 1); for a child, the guardians act and see everything.
4. **The result**: sets as tennis writes them (6:4 3:6 10:8, a super tie-break as the third), or a walkover, or retired. One
   player enters it, the other confirms within 48 hours (no answer = confirmed); a dispute goes to the board, who decides.
   One rule moves the positions: the challenger who wins takes the challenged's place and everyone between moves down one.
   Every move is logged (who, why, the match); the board can move a player by hand, with a reason, audited.
5. **The app, "Moje"** (☰ › Rang-lista): the ladder with my place on top of the page, the players I may challenge, my
   challenges with what each waits for, a player's results. **"Klub"**: the ladders, disputes to decide, the moves by hand.
   Push and alerts: challenged, accepted, a deadline near, a result to confirm.
6. The feature's `task` goes to 0; the entries carry `feature: 'ladder'`.
7. **The plan**: a new §4.20 "The ladder", §6 (Ladder, LadderPlayer, Challenge, MatchResult, LadderMove). The result's form
   (`MatchResult`, sets) is what task 74's tournaments reuse: keep it apart from the ladder.

Checks:
- api: `npm run build`, `pnpm test` (the range, the deadlines over two runs of the daily step, the safe days, the move rule
  on random ladders (no lost or doubled place), a disputed result, the hand move audited, who sees a ladder, a minor's
  guardians acting, no conversation made by a challenge), `bin/CheckEraseCoverage.sh` (an erased player leaves the ladder,
  their results anonymised), `bin/CheckMemberResponses.sh`.
- app: `npm test`, `npm run typecheck`; srv builds.
- With the local API on a throwaway database (TK Primjer): a ladder of six; the 5th challenges the 3rd, who accepts; a
  court is booked from the challenge; the result 6:4 6:3 confirmed puts the 5th in 3rd place and moves the 3rd and 4th
  down one.
- The rehearsal passes, with a challenge in its story.

Done when:
- the checks pass and the fingerprint has not changed
- `UPUTE.md` §6 has the phone checks (join, challenge, accept, result, confirm)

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

## Run 2026-12-22 00:52 · DONE
- session: `88f79452-4b9d-46ff-972f-e9476950c1ee` → VS Code Past Conversations ("task: 73-the-ladder-and-challenges") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 88f79452-4b9d-46ff-972f-e9476950c1ee`
- log: `tasks/watch.sh 20261221-224415-73-the-ladder-and-challenges.jsonl`
- time: 7669s · cost: $48.92

Task 73 is built: ladders and challenges for racket clubs, across the API, the console and the app. Everything the task asks to check passes, and nothing is committed. DB version 25 is not yet on `naTerenu_code` or dev, because the transform is your step.

**Checks (all passed):**
- **API:** `npm run build` is clean. `pnpm test` passes 1160 of 1160. The ladder tests alone pass 29 of 29: the range, the deadlines over two runs, the safe days, the one move rule on random ladders, a dispute, the audited hand move, who sees a ladder, a minor's guardians, no conversation, an erased player.
- **API scripts:** `CheckEraseCoverage`, `CheckDataRights`, `CheckErrorCodes`, `CheckS3UrlColumns`, `CheckDbTimezones` and `CheckSensitiveProcs` are clean. `CheckMemberResponses` (on a throwaway database with the local API) found no leaked contact details across 187 routes.
- **The task's story:** `e2eTask73.sh` (on a throwaway database) passes 36 of 36. On TK Primjer's ladder of six, the 5th challenges the 3rd, accepts with times, books the court from the challenge with both players, enters 6:4 6:3, and the result is confirmed and moves the players.
- **Rehearsal:** `bash api/bin/rehearsal.sh` passes 314 of 314 with the challenge in its story, recorded in `docs/REHEARSAL.md`.
- **Transform:** I loaded DB 24, ran `ver24_to_ver25.sql` twice, and got the same database as a fresh build.
- **App and console:** app `npm test` passes 1258 of 1258. Both typechecks are clean, the console builds, and `CheckI18nKeys.sh --all` passes.
- **Fingerprints:** unchanged on iOS (`8cb621c3…`) and Android (`41cf9a0b…`), so no new native module.
- Nothing I started is still running.

**What was built:**
- **Data:** six new tables, numbered 334–339. `MatchResults` is kept apart from the ladder for task 74's tournaments.
- **Server logic:** 25 procedures for the ladder and one score check. A daily step (`ladder`, 07:00) runs the deadlines and an hourly job (`ladder-confirm`) confirms results after 48 hours.
- **Alerts and audit:** seven alert types, each with a push. The board's actions are audited.
- **Console:** a Rang-liste screen with disputes and the decision, the ladders and their rules form, the standings with "Pomakni ručno", and the moves.
- **App:**
  - "Moje" › Rang-lista: my place, whom I may challenge, my challenges with what each waits for, results.
  - A challenge's page: Prihvaćam with up to three times, Odbijam, Rezerviraj teren, the result, Potvrđujem or a dispute.
  - "Klub" › Rang-liste.
  - All of it is in hr and en, and the rules sit in `utils/ladderView.ts` with tests that compare them against the API's own rule files.
- **Docs:** the plan has a new §4.20 and updated §4.17, §5.11, §6, §7 and §11. Also updated: `api/CLAUDE.md`, `app/CLAUDE.md`, the root `CLAUDE.md`, `CHANGELOG.md` `[Unreleased]`, `HRCHANGES.md`, `UPUTE.md` §6 (Zadatak 73), `ORDERTODO.md` §64, the migration ladder in `api/ORDERTODO.md`, and `RUNBOOK-environments.md`.
- **Demo data:** the demo has a new file for TK Primjer's ladder (`demoLadder.sql`), which adds one withdrawn challenge so the contact-details check has a challenge to call.

**Where I followed the plan over the task, and choices I made:**
- **Helpers:** a helper sees nothing of a child's ladder, following PLAN §2.1. The task said the guardians act for a child; the full guardians do.
- **Declining:** Odbijam counts the same way as no answer, by the ladder's "unanswered" setting (a loss or nothing).
- **Time:** the answer and play deadlines are Zagreb days, the last day included. The challenger picks one of the offered times; if only one is offered it is picked automatically.
- **Live challenges:** a player has at most one live challenge at a time. The challenger can withdraw until the challenge is answered.
- **Booking:** either player can book the court. The booking check now lets the opponent be the second player.
- **Scores:** a result is entered from the challenger's side.
- **Disputes:** they go to the president and the secretary.
- **Who manages ladders:** in "Klub" › Rang-liste the president and the secretary manage and the coach only reads. In the console the menu shows for the president, the treasurer and the secretary.
- **Adding members:** the board cannot put a member on a ladder; members join themselves, or a guardian joins for a child.
- **An erased account:** their live challenges are voided, they show as "Bivši korisnik", and the reasons of their disputes are blanked.

**Waiting for you (`ORDERTODO.md` §64):**
1. Move `naTerenu_code` to version 25 with `ver24_to_ver25.sql`, then `saveProceduresInDB.sh`.
2. No ladder is added to `naTerenu_code`; to try it, make one from the console's Rang-liste.
3. Do the phone checks in `UPUTE.md` §6, Zadatak 73.
4. Deploy to dev later, together with tasks 69–72. None of the five is on dev yet.

STATUS: DONE
