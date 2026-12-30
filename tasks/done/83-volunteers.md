---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: f6a50f5a-ce3e-431c-8829-b454e8726da6
---
# 83 · Volunteers

PLAN §7 Phase 3, §11 row "Volunteers".

Read first: PLAN §4.9, §4.12, §4.13; `docs/RESEARCH.md` on volunteering; the current Zakon o volonterstvu and the Pravilnik NN 109/2021 on the report: check every
article named here in the text in force and write the source.

What to do:
1. **Actions**: what, when, where, how many people, what is expected. Members and parents sign up in the app; the board can add a person from outside.
2. **The contract**: the app says when it must be written (long-term work, work with children, abroad, higher risk; čl. 26) and prepares the PDF for signing. The
   signed copy is kept with the member.
3. **Age**: 15–18 only with a parent's written consent (čl. 12). Under 15 only the educational kind, with the law's limits, never 23–06 (čl. 13). The API refuses
   the rest.
4. **Work with children** needs the same criminal-record check as coaches (PLAN §4.13), with the same access rules.
5. **Hours**: entered by the leader of the action, confirmed by the volunteer. Costs paid back are entered in Blagajna and are never a reward.
6. **The confirmation** of volunteering as a PDF, on request.
7. **The yearly report** due on 31 March: the numbers the form asks for (people, sex, age groups, hours, costs) with a page to copy from and a CSV. A reminder to
   the secretary from 1 March. The app does not send it.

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

## Run 2026-12-28 01:51 · DONE
- session: `f6a50f5a-ce3e-431c-8829-b454e8726da6` → VS Code Past Conversations ("task: 83-volunteers") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume f6a50f5a-ce3e-431c-8829-b454e8726da6`
- log: `tasks/watch.sh 20261227-230810-83-volunteers.jsonl`
- time: 9795s · cost: $57.18

Task 83 (volunteers) is finished and every check the task names passes. The full rehearsal ran clean on its second run: 698 passed, 0 failed, recorded in `docs/REHEARSAL.md`. The first run had 2 failures; both were wrong expectations in my new rehearsal steps, not bugs in the feature.

**What it does now**
- **Actions:** the board makes an action in the console's new **Volonteri** screens (klub console only), with what the law asks about it (long-term, with children, abroad, higher risk, educational).
- **Signing up:** members and parents sign up in the app under ☰ › Više › **Volontiranje**. The board can add a person from outside the club.
- **Age:** the API refuses what the law forbids. Ages 15–17 need a parent's written consent (čl. 12); under 15 only an educational action, never 23–06 (čl. 13).
- **Work with children:** acceptance needs the same criminal-record check as coaches.
- **Contract:** the app says when one must be written (čl. 26(3)) and makes the PDF to sign. The signed scan is kept with the sign-up.
- **Hours:** the action's leader enters them; the volunteer (or a parent) answers Točno or Nije točno.
- **Costs and confirmation:** a cost paid back is a Blagajna expense of a new type `volunteer`. The confirmation is a PDF on request.
- **Yearly report:** the form's numbers on a page to copy from and as a CSV. The secretary gets a reminder from 1 March; the app never sends the report.
- **Database:** this is DB version 33. The app change is JavaScript only and the fingerprints are unchanged (iOS `1a68b1d9…`, Android `3ff16135…`), so it can go out as an update.

**Checks run**
- **API:** `npm run build && pnpm test` passes (99 suites, 1439 tests).
- **API scripts:**
  - `CheckErrorCodes`, `CheckSensitiveProcs` and `CheckS3UrlColumns` pass.
  - On a throwaway database, `CheckEraseCoverage`, `CheckDataRights --db`, `CheckDbTimezones` and `CheckMemberResponses` pass (240 routes, no leaks).
- **App:** `npm test` passes (1495) and `npm run typecheck` is clean.
- **Console:** typecheck, `build:dev` and `build:klub:dev` pass, with no `react-native` in either bundle. I rebuilt `dist/` and `dist-klub/` as code builds afterwards, so your local e2e previews still work.
- **Texts:** `CheckI18nKeys.sh --all` and `CheckLegalVersions.sh` pass.

**Things to know**
- **Port clash:** the console screens were built by a parallel agent. Its screen walk ran into my rehearsal's API on port 5190 and sent one wrong-password login there. It was refused and nothing was written. I reran the rehearsal afterwards and it passed. I saved a note so this doesn't happen again.
- **Bug fixed along the way:** the library had no `cancelled` state for a sign-up, so a sign-up on a cancelled action showed a raw text key in the app. I added the state, the words in HR and EN, and its test.
- **Defaults I picked** (all listed in `ORDERTODO.md` item 73 with where to change them):
  - Hours: 15 minutes to 16 hours per entry; more than 38 hours in a week is a warning, not a refusal.
  - A dispute needs a reason of 3–300 characters.
  - Every volunteer with children needs the check, even short-term, which is stricter than the law. So a person from outside without an account cannot work with children.
  - The report counts each person once a year, only with confirmed hours, by their age on their first confirmed day, with costs in euros.
  - The reminder runs at 07:00, from 1 March and again 7 days before 31 March.
  - The contract, the confirmation and the consent texts are drafts marked NACRT.

**Where things are**
- **API:** seven tables (381–387), the transform `ver32_to_ver33.sql`, 37 procs in `mysql/proc/Volunteers/`, `src/modules/core/volunteers/`, and the demo data `demoVolunteers.sql`.
- **App:** `VolunteeringScreen`, `VolunteerActionScreen`, `components/VolunteerConsent`, `utils/volunteerView.ts` with its test, and `library/services/volunteersService.ts`.
- **Console:** five screens in `naTerenuSrv/src/screens/club/Volunteer*`.
- **Rehearsal:** new section R35 in `api/bin/rehearsal.sh` and `docs/REHEARSAL.md`; "Na kraju" is now R36.
- **Docs:** updated `docs/PLAN.md` §4.28 (with §2.3, §2.5, §4.13, §4.14, §4.16, §6, §7, §9 and §11), `api/docs/DATA-rights.md`, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 83", `ORDERTODO.md` item 73, `api/ORDERTODO.md` (migration line 33), and the three `CLAUDE.md` files.

**What you do** (`ORDERTODO.md` item 73)
1. Bring `naTerenu_code` to 33 with the transform and then `saveProceduresInDB.sh`, after items 67–72.
2. Try it on your phone with `UPUTE.md` §6 "Zadatak 83".
3. Ask the lawyer PLAN question 35 and DATA-rights question 14: the contract's and the confirmation's wording, whether a tap in the app counts as written consent, and how long the records are kept.
4. Compare the report page's lines with the ministry's form.

STATUS: DONE
