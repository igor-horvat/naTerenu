---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 943dc868-f1bb-4ef7-a615-dd94839a19bc
---
# 81 · Votes 2: binding votes

Needs `votes-1-decision-types-and-the-roll` in `tasks/done/`. If it is not there, stop and say so. PLAN §7 Phase 3, §11 row "Binding votes".

Read first: the plan's section written by votes 1; `docs/RESEARCH.md` §4.6 and §5.2–5.4; `docs/IDEA-v2.md` §5 and §7.

What to do:
1. **The call**: the text of each proposal, attachments, the start and end, the notice period from the statute. When the vote opens, the text is locked with a
   fingerprint of its content. A mistake means cancelling and calling again.
2. **The ballot**: for, against, abstain; one of several; an election of N people. The member confirms once and gets a receipt.
3. **Public votes** record who voted how. **Secret votes** keep who voted apart from what was chosen: no shared key, no matching times or order, nothing in the log,
   the backup notes or an error report. The receipt proves that the vote was counted, not what was chosen. Groups too small for secrecy get a warning.
4. **The chain**: every event has the fingerprint of the one before. A script checks a vote from start to end and finds a changed, removed or added row.
5. **The result**: turnout, quorum and majority by the frozen rules, with both ways of counting where the statute differs (of those present, of all members). No
   partial results before the end, for anybody.
6. **The decision** goes into the existing register of decisions. A vote without the statute clause goes in as a consultation.
7. **Reminders** to those who have not voted say nothing about how others voted.

Tests: two taps at once, a vote in the last second, a member removed during the vote, a tampered row, and a search of the whole database for a link between a
person and a secret choice. Write the limits (what the server's administrator could still do) honestly in the plan.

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

## Run 2026-12-27 19:35 · DONE
- session: `943dc868-f1bb-4ef7-a615-dd94839a19bc` → VS Code Past Conversations ("task: 81-votes-2-binding-votes") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 943dc868-f1bb-4ef7-a615-dd94839a19bc`
- log: `tasks/watch.sh 20261227-172118-81-votes-2-binding-votes.jsonl`
- time: 8045s · cost: $48.65

Task 81 (binding votes) is finished and every done-when check passes: the rehearsal runs 555 checks with 0 failures, the new R33 included. Nothing is committed or deployed, and nothing I started is still running.

**What it does**
- **The call:** proposals of three kinds (for / against / abstain, one of several, an election of N), attachments, a start and an end. The start must respect the statute's notice period, which the president types per body with its article. At the opening the texts, files and roll are locked under one fingerprint; a mistake means cancelling and calling again.
- **The ballot:** in the app, Glasaj shows one proposal per screen, then "Poslati glas?", then Pošalji glas, which casts the vote once. The member gets a receipt that proves the vote was counted, not what was chosen.
- **Concurrency:** two taps at once wait for each other. The last second still counts and the next does not. A member who leaves during the vote can no longer cast.
- **Secret votes:** the choices go into a box with a random key and no member, user, time or order. Nothing of a choice is logged. Fewer than 5 voters gets a small-group warning.
- **The chain:** every event carries the hash of the one before. The console's "Provjeri lanac" and `api/bin/CheckVoteChain.js` find a changed, removed or added row.
- **The result** appears only after the end, for everyone including the board: turnout, quorum and majority by the frozen rules, counted both ways.
- **The register:** "Upiši u knjigu odluka" writes the result with the close's hash; a vote without the statute clause goes in as a consultation.
- **Reminders** go only to those who have not voted and say nothing about others.

**Fixed along the way**
- **Notice period never saved:** the statute's save route dropped it before it reached the database, so a call 3 days ahead was accepted despite the 8-day rule. Fixed, and a test now holds the route to it.
- **Erased account in the rehearsal:** R33 first used the father's account, which an earlier section (R22) erases, so Tomo now signs up again.
- **Wrong expectation:** R33 expected the wrong finding name for a tampered box row. The check itself was right.
- **Chain script on the server:** `CheckVoteChain.js` would not have found the database settings there. It now does, and it ships in the API archive.
- **Overstated secrecy text:** the app's explanation said not even the app's administrator could link a voter to a choice. It now says only what holds: the app does not store them together and nobody in the club can link them.

**Checks:** the API build and 1373 tests in 95 suites (none skipped), the app's 1464 tests and typecheck, the console's typecheck and both builds, the i18n check, and the erase, data-rights, sensitive-procs, error-code and S3 checks. The contact-details check also passed on a throwaway database. The app's fingerprint is unchanged (iOS `1a68b1d9…`, Android `3ff16135…`), so this can go over the air after the API.

**Decisions for you** (all in `ORDERTODO.md` item 71):
1. **MySQL's binary log on the server.** It is on by default in MySQL 8 and kept 30 days. In it a secret cast and its box rows sit in one transaction, so anyone with root on the server could link them while it lasts. Keep it, shorten it, or switch it off; switching it off costs the other apps their point-in-time recovery. The read-only check is in `api/docs/RUNBOOK-environments.md` §6.
2. **For the lawyer** (PLAN §9 question 33): is this level of secrecy enough for a statute's "tajno glasanje"?
3. **Your local database** needs the v31 transform, after the earlier items 67–70.

The other limits on what a server administrator could still do are written in PLAN §4.26 "The limits". The rehearsal itself shows one of them: it moves a vote's clock by rewriting the whole chain, which only a hash kept outside the chain can catch.

Defaults I picked, all easy to change and listed in item 71:
- The small-group threshold is 5 voters.
- The board can send a reminder at most once in 6 hours, plus one automatic reminder near the end.
- The end is at most 30 days after the start, and the notice period is 0–90 days.
- At most 10 files, added only before the opening.

The first, failed rehearsal run left its work directory at `/tmp/naterenu-rehearsal.mLTMb7`; it is safe to delete.

**Files changed**
- **Spec and records:** `docs/PLAN.md` (new §4.26, plus §5.11, §6, §7, §9 q.33, §11), `docs/REHEARSAL.md`, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 81" (the phone checks).
- **Owner's steps:** `ORDERTODO.md` item 71, `api/ORDERTODO.md`, `api/docs/RUNBOOK-environments.md`.
- **Notes:** the three `CLAUDE.md` files.
- **Code fixed in this pass:** `api/bin/rehearsal.sh`, `votes.controller.ts`, `votes2.spec.ts`, `CheckVoteChain.js`, `exportVersionToAWSgen.sh`, the app's HR/EN texts.

STATUS: DONE
