---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: bc818cda-bd9f-4b7e-ab14-adfb2990dde6
---
# 77 · One payment for several children, instalments and credits

PLAN §7 Phase 2, §11 row "One payment for several children, instalments, refunds". No card payments here: slips, bank and cash.

Read first: PLAN §4.3, §4.4, §4.5, §4.6, §4.14; the matcher and its tests; `docs/ACCOUNTANT-questions.md`.

What to do:
1. **One slip for the family**: a parent picks open charges of several children in the same club and gets one amount, one reference and one QR code. The charges
   keep their own references. If one is paid separately, the family slip says so and is made again.
2. **Matching**: a payment with the family reference closes its charges. A smaller amount goes by a written order (the oldest due first), a larger one becomes a
   credit. The treasurer sees the split before confirming whenever it is not exact.
3. **Instalments**: the treasurer splits a charge into N parts with dates; the parts add up to the cent. Reminders and debts follow the instalments, not the
   whole charge. A parent can ask for instalments; the club decides.
4. **Credits**: overpaid or written back, kept per member, used on the next charge or paid back. A credit moves to a brother or sister only when the payer
   agrees, and this is logged.
5. **Paying back**: by bank or cash, entered in Blagajna. The app prepares the data; it never sends money.
6. **Two parents**: each sees what is open and who has paid, as today's rules allow. No private data of the other guardian.
7. Cash in the hand works for a family in one entry, with one confirmation.

Tests: a family of three with one partial payment, the same payment imported twice, a charge cancelled after an instalment was paid, a member who leaves with a
credit.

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

## Run 2026-12-27 09:58 · DONE
- session: `bc818cda-bd9f-4b7e-ab14-adfb2990dde6` → VS Code Past Conversations ("task: 77-family-payment-instalments-and-credits") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume bc818cda-bd9f-4b7e-ab14-adfb2990dde6`
- log: `tasks/watch.sh 20261227-070044-77-family-payment-instalments-and-credits.jsonl`
- time: 10633s · cost: $61.51

I've built task 77 end to end. Everything the task asked for passes, the app's fingerprint is unchanged, and nothing was committed, deployed or sent.

**What it adds**
- **One slip for a family:** a parent picks open charges of several children in one club and gets one amount, one reference and one barcode. Each charge keeps its own reference, and if one is paid separately the family slip says so and can be made again.
- **Matching:** an exact payment on that reference closes all its charges with no click. A smaller amount is spread oldest due date first and a larger one leaves a credit; both wait for the treasurer, who sees the split per child before confirming.
- **Instalments:** the treasurer or president splits a charge into 2–12 dated parts that add up to the cent. Reminders and debts follow the parts. A parent can ask for instalments, and the club decides.
- **Credits:**
  - They are used on the next charge.
  - They can be paid back in cash, which makes an isplatnica in Blagajna.
  - They can be paid back by bank: the app only prepares the order with a barcode and never sends money.
  - They can move to a sibling only with a payer's recorded agreement.
- **Family cash** is one entry in Blagajna with one confirmation. The database goes to version 27.

**Checks (all run at the end)**
- **API:** build OK; `pnpm test` 87 suites, 1237 tests pass. The four required tests are in `familyFees.db.spec.ts`: a family of three with one partial payment, the same payment imported twice, a charge cancelled after an instalment was paid, and a member who leaves with a credit.
- **API checks:** `CheckEraseCoverage`, `CheckDataRights`, `CheckSensitiveProcs`, `CheckMemberResponses` and `CheckErrorCodes` all pass, on a throwaway database where one was needed.
- **App:** `npm test` 1340 pass, typecheck OK. `CheckI18nKeys --all` OK.
- **Console:** both builds OK.
- **Rehearsal:** 398 passed, 0 failed, recorded in `docs/REHEARSAL.md`. The new step R29 runs the whole story; the old "Na kraju" is now R30.
- **Transform:** I also ran `ver26_to_ver27.sql` on a throwaway MySQL (the task didn't ask for this). Applied twice to the version-26 tables, it matches a fresh build exactly.

**Problems I found and fixed**
- The fee card routes dropped the instalment requests and refunds, so the app and console would have shown none.
- The two new club-export files were first placed mid-list, which renumbered later files and broke the rehearsal's R23. They are now at the end.
- The rehearsal's reminder step R13 failed on some days of the month; its due day is now relative to today.
- Ten error texts said "preplata"; they now say "pretplata", like the app. The treasury type keeps the accountant's "Povrat preplate članu".

**Choices I made (easy to change, listed in `ORDERTODO.md` item 67)**
- The parts add up to the charge's full amount; what was already paid moves onto the first parts.
- A credit from overpaying goes to a member the treasurer picks, by default the one with the slip's oldest charge.
- The family-cash confirmation goes only to payers common to every child on it.
- A bank refund links to the statement's outgoing line by itself only when exactly one prepared refund matches.

**Waiting for you**
- **Local database:** bring `naTerenu_code` to 27 by running the transform and then `saveProceduresInDB.sh`. The commands are in `ORDERTODO.md` item 67.
- **Dev deploy:** the transform's line is in `api/ORDERTODO.md`, before the procedures.
- **The accountant:** send section I of `docs/ACCOUNTANT-questions.md` (questions 29–33). Until it is answered, a refund is booked as the expense type "Povrat preplate članu".
- **Phone checks:** in Croatian, in `UPUTE.md` §6, "Zadatak 77".

**Files**
- New: `api/mysql/proc/FamilyFees/` (37 procedures), `api/src/modules/core/familyFees/`, tables 346–351 and `ver26_to_ver27.sql`.
- App: `FamilySlipScreen`, `KlubCashFamilyScreen` and three `utils/*View.ts` files with tests.
- Console: `MemberFamilyFeesPanel.tsx` and `FeeFamilyScreens.tsx`.
- Docs: `docs/PLAN.md` §4.22, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md`, both `ORDERTODO.md` files, `docs/REHEARSAL.md`, `docs/GO-LIVE.md`, `docs/ACCOUNTANT-questions.md` and the three `CLAUDE.md` files.

STATUS: DONE
