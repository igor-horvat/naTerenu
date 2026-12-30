---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: d381a5ee-0a83-49e1-bf8d-ef7faa726a5b
---
# 80 · Votes 1: decision types and the voter roll

PLAN §7 Phase 3, §11 row "Decision types and the voter roll".

Read first: PLAN §4.15, §9; `docs/RESEARCH.md` §4.6 and §5.2–5.4; `docs/IDEA-v2.md` §5 and §7.

What to do:
1. **The club's rules from its statute**, typed by the president and confirmed by a second board member: which bodies exist, who votes, the quorum, the majority per
   kind of decision, whether proxies, electronic votes, secret ballots and votes of minors (14+) are allowed, with the article's number for each.
2. **Without a statute clause for electronic voting, a vote is only a consultation.** The app says so on every screen and paper, and never calls it a decision.
3. **Decision types**: annual report, financial report, election, statute change, fee, other. Each has its body, majority and whether it must be secret.
   Defaults are proposals with their source, not law.
4. **The roll**: who may vote, from category, age, body and, where the statute says so, the paid fee. Each excluded member has a reason. The board can correct it
   with a reason, in the log.
5. **Frozen when the vote is called**, with its date and number. A later payment or a new member does not change it. A member sees "Imaš pravo glasa" or why not
   and can object before the vote.
6. **Minors** 14+ vote only if the statute allows, with a parent's written consent kept as the plan's other consents. A parent never votes in a child's name unless
   the statute says so.

The existing simple polls stay as they are.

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

## Run 2026-12-27 17:21 · DONE
- session: `d381a5ee-0a83-49e1-bf8d-ef7faa726a5b` → VS Code Past Conversations ("task: 80-votes-1-decision-types-and-the-roll") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume d381a5ee-0a83-49e1-bf8d-ef7faa726a5b`
- log: `tasks/watch.sh 20261227-155101-80-votes-1-decision-types-and-the-roll.jsonl`
- time: 5404s · cost: $29.56

I finished task 80 (votes, part 1: the statute's rules, decision types and the voter roll), and every check the task lists passes.

**Checks:**
- **API:** `npm run build` and `pnpm test` pass (93 suites, 1328 tests). `CheckErrorCodes`, `CheckEraseCoverage`, `CheckDataRights`, `CheckSensitiveProcs`, `CheckS3UrlColumns` and `CheckDbTimezones` all pass. `CheckMemberResponses` passed earlier on a throwaway database, and again inside the rehearsal (R33.8).
- **App:** `npm test` passes (1441 tests, 0 failed) and `npm run typecheck` is clean.
- **Console:** `typecheck`, `build:dev` and `build:klub:dev` all build.
- **Texts:** `CheckI18nKeys.sh --all` and `CheckLegalVersions.sh` pass.
- **Rehearsal:** `bash api/bin/rehearsal.sh` passed: **507 passed, 0 failed**. The new section R32 (35 checks) walks this task's flow, and "Na kraju" is now R33. The results are recorded in `docs/REHEARSAL.md`.
- **Fingerprints:** unchanged. iOS is `1a68b1d97da7…`, Android `3ff16135bf3e…`. No native module was added, so this can go to phones as an over-the-air update, after the API.

**What was built:**
- **Database (version 30):** nine new tables, four alert types and the consent purpose `minor_vote`. The transform is `ver29_to_ver30.sql`.
- **API:** 19 new procs and the votes module.
- **App:** ☰ › Više › Glasanja and the page for one vote, including the objection to the roll and a parent's consent for a 14–17-year-old.
- **Console:** Glasanja, Statut, and the page for one vote, with the voter roll as a PDF.
- **Spec:** PLAN §4.25 is new, and §2.3, §4.15, §6, §7, §9 (question 32) and §11 are updated.

**One fix outside the task:** a slower rehearsal run failed at R22 because our admin's password confirmation had expired; it only lasts five minutes. The rehearsal now asks for it again at R22, and again when a job run is refused for that reason.

**Docs written:** `CHANGELOG.md` and `HRCHANGES.md` (unreleased section), `UPUTE.md` §6 "Zadatak 80" (the phone checks, in Croatian), `ORDERTODO.md` item 70 (the transform for `naTerenu_code` and what waits for you), `api/ORDERTODO.md` (the migration list gets version 30), and the three `CLAUDE.md` files.

**Choices I made for you (all easy to change):**
- The demo statute is made up, and the consent text is a draft for the lawyer. Whether a tap on "Pristajem" counts as a parent's written consent is PLAN §9 question 32.
- The demo statute has no fee condition. The rehearsal's statute does require the membership fee, so both cases are covered.
- A member who joins on the day a vote is called is on its roll.
- In the app, Glasanja sits under ☰ › Više next to Odluke (🗳️). In the console it is in the menu for every board role (🏛); the API still decides who may act.

**To check it yourself:** first bring `naTerenu_code` to version 30 with `ORDERTODO.md` item 70 (after items 67–69). Then follow `UPUTE.md` §6 "Zadatak 80".

**Unrelated:** task 79 sits in `tasks/failed/` only because the disk filled up while its transcript was being saved. Its own result said DONE.

STATUS: DONE
