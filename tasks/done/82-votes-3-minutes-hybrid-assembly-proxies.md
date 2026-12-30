---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: e391e473-5a4c-4aca-a79e-953289690a8c
---
# 82 · Votes 3: minutes, the hybrid assembly and proxies

Needs `votes-2-binding-votes` in `tasks/done/`. If it is not there, stop and say so. PLAN §7 Phase 3, §11 row "Minutes, hybrid assembly, proxies".

Read first: the plan's sections by votes 1 and 2; `docs/RESEARCH.md` §4.6 and §5.2–5.4.

What to do:
1. **The assembly**: the agenda, the invitation with its notice period, who is present in the room or online (by the member's QR card, if that task is done, or by
   hand). The quorum is counted live, for each item.
2. **Rounds in the room**: the chair opens an item for a few minutes; those present vote on their phones. Someone without a phone gets a paper ballot, entered by
   two people. For a secret item only the paper totals are entered.
3. **Nobody votes twice**: one person has one vote per item, by phone, paper or proxy. The server decides.
4. **Proxies**, only if the statute allows: who for whom, for which assembly, the limit per person, the signed paper as a file. The member can withdraw it before
   the item opens.
5. **A tie or no quorum**: the statute's rule, a repeated round, the postponed assembly.
6. **The minutes as a PDF**: the time and place, the chair, the recorder and verifiers, who was present in numbers with the list as an attachment, each item with
   its text, result and decision. Drafted by the app, edited by the recorder, signed by hand; the scan is kept. Then locked.
7. **What must go to the county office** after an election or a statute change (Zakon o udrugama), as a list with deadlines and the article. The app sends nothing.

Done when:
- `cd ~/_mycode/naTerenu/api && npm run build && pnpm test`, the app's `npm test` and `npm run typecheck`, the console's build,
  `bash app/bin/CheckI18nKeys.sh --all`, and in `api/`: `bin/CheckEraseCoverage.sh`, `bin/CheckDataRights.sh`,
  `bin/CheckSensitiveProcs.sh` and `bin/CheckMemberResponses.sh` pass
- `bash api/bin/rehearsal.sh` passes with this task's flow in it and in `docs/REHEARSAL.md`
- the app's fingerprint is the same before and after

Rules:
- `docs/PLAN.md` is the spec, and this task updates it: the flow's own §4 section, §6, §7 and §11. Open questions (§9) use the plan's
  recommendation. A missing outside step (§10) never stops the task: build on a sample or a draft and say so.
- **Never rebuild or re-seed `naTerenu_code`** (the owner's own test accounts live in it). Database work runs on a throwaway MySQL only
  (`api/bin/withScratchDb.sh`, the `*.db.spec.ts`, the rehearsal). Changes go in the next DB version by
  `api/mysql/transform/README.md`, folded back into `api/mysql/tables/`; the transform for the owner goes into `ORDERTODO.md`.
- The dev server already runs this app: nothing is deployed here, and an older app must keep working against the new API.
- New personal data goes into `UserDataExportGet`, `AdminUserErase` and `api/docs/DATA-rights.md` in the same task.
- A proc that writes a club's data calls `ClubWriteCheck` after its role check; anything sent in a club's name calls `ClubSendCheck`.
- An API the task starts runs through `api/bin/withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`. No emoji in MySQL routines.
- No new native module. If one is truly needed, stop with a question.
- App screens follow `docs/LAYOUT-ONE-HAND.md`: the app's own blocks, one question per screen, asking on the page (no `Alert.alert`),
  the logic in a `utils/*View.ts` with tests. Texts in hr and en.
- Phone checks go into `UPUTE.md` §6 in Croatian, newest on top. The work goes into `CHANGELOG.md` `[Unreleased]` and `HRCHANGES.md`
  `Neobjavljeno`. What the owner must do goes into `ORDERTODO.md` › *Waiting for you, per task*.
- Never commit, tag or deploy. No real e-mail, payment or tax service. Buy, register and contact nothing. pnpm only. Sibling projects
  are read-only. Never overwrite `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No background agents or commands: finish in the foreground before the STATUS line. Keep the `CLAUDE.md` files short.

## Run 2026-12-27 23:08 · DONE
- session: `e391e473-5a4c-4aca-a79e-953289690a8c` → VS Code Past Conversations ("task: 82-votes-3-minutes-hybrid-assembly-proxies") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume e391e473-5a4c-4aca-a79e-953289690a8c`
- log: `tasks/watch.sh 20261227-193539-82-votes-3-minutes-hybrid-assembly-proxies.jsonl`
- time: 12732s · cost: $68.75

Task 82 is built and every check passes. The rehearsal ends with **651 passed, 0 failed**, and the new session story is R34 in both the script and `docs/REHEARSAL.md`.

**What it does**
- **The call:** the board calls a session with its agenda (Glasanja › Sazovi sjednicu). The statute sets the notice period. Members can join online only where the statute's article allows it, and only with an https meeting link.
- **The officers:** the chair, the recorder and two verifiers, four different people. The chair and the recorder run the desk from their own accounts; the treasurer can only read.
- **Presence:** by the member's QR card, by hand, or by the member joining online in the app. The quorum is counted live (in the room, online and by proxy).
- **No quorum:** where the statute has a wait, the session waits, then decides with the statute's lower quorum. Otherwise it is postponed and can be called again.
- **Rounds:** each agenda item is voted in a timed round, which is a vote of its own. Who may vote in a round is fixed when it opens. Members vote by phone, through their proxy holder, or on paper.
- **Paper:** in a public round a ballot counts only when two people at the desk type the same choice. In a secret round only the box's totals are typed, also twice.
- **One vote per member per item:** the server enforces it.
- **A tie:** the statute's rule applies — not adopted, a repeated round (at most three), or the chair decides in a public round.
- **Proxies:** only where the statute allows them, with its limit per holder and the signed paper as a file. The member can withdraw a proxy in the app; it stops counting from the next round.
- **The minutes:** the app drafts them, the recorder edits them, and the PDF is signed by hand. The scan is kept, then the minutes are locked.
- **The county office list:** made at the lock, with the article and the deadline. The app sends nothing anywhere.
- **Database:** DB version 32.

**Fixed in this pass** (the first full rehearsal run found three bugs, 4 failures in R34):
- The chair could also be named a verifier. Now all four must be different people.
- Joining online well before the start was refused as "session ended". It now says "not open yet".
- The member's rounds list returned one count (`Done`) as text instead of a number. Fixed in the proc, and a database test now covers all three.
- Since 2020 (NN 98/19) the law sends the minutes to the county's office that keeps the register of associations, not the "ured državne uprave". I corrected the Croatian texts, including task 25's older obligation line.

**Checks, all passing:**
- The API build and `pnpm test`: 1407 tests in 97 suites.
- The app's 1483 tests and typecheck.
- The console's typecheck and both builds.
- The i18n check.
- The erase, data-rights, sensitive-procs, error-code, S3 and timezone checks.
- The contact-details check on a throwaway database.
- The app's fingerprint is unchanged (iOS `1a68b1d9…`, Android `3ff16135…`), so this can go over the air after the API.

**Waiting for you** (`ORDERTODO.md` item 72):
1. **Your local database** needs the v32 transform, then `saveProceduresInDB.sh`, after items 67–71.
2. **For the lawyer** (PLAN §9 question 34): is a session partly online, counted by the app, valid under a statute that only says "sjednica"? Is a scanned proxy enough, and how long are the proxy papers and presence records kept?

**Defaults I picked** (all listed in item 72, easy to change):
- Rounds last 1–30 minutes, 3 by default; one round open at a time; at most 3 rounds per item.
- The quorum wait is 0–240 minutes, once per session.
- Filings are due 60 days after the session.
- The console's desk page refreshes every 5 seconds.
- At the desk, the card's code is typed or scanned into a field; the console has no camera.
- A repeated session's agenda is typed anew.
- A session is binding whatever the statute says about electronic voting, because it is the body's own meeting.
- NK Primjer's demo has a session called, numbered 2 of its year.

**Files changed**
- **Spec and records:** `docs/PLAN.md` (new §4.27, plus §6, §7, §9 question 34, §11 row 39), `docs/REHEARSAL.md` (R34, and "Na kraju" is now R35), `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 82" (the phone checks).
- **Owner's steps and notes:** `ORDERTODO.md` item 72, `api/ORDERTODO.md`, the three `CLAUDE.md` files.
- **Database:** `ver31_to_ver32.sql`, tables 372–380, 28 procs in `mysql/proc/Assemblies/`, 15 changed procs in `Votes/`, the export and erase.
- **API:** `assemblies.controller.ts` / `.service.ts`, `voteSession.ts`, `minutesPdf.ts`.
- **Console:** `SessionNewScreen.tsx` and `SessionScreen.tsx`.
- **App:** `utils/sessionView.ts` with its tests, and the session part of `VoteScreen`.
- **Rehearsal:** `api/bin/rehearsal.sh`.

The task file is still in `tasks/inprogress/` for the runner to move. Nothing I started is still running.

STATUS: DONE
