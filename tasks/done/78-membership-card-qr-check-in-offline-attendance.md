---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: da84c2e6-b45f-476e-8fe2-1ba82e2b39cf
---
# 78 · The membership card, QR check-in and attendance without a signal

PLAN §7 Phase 2, §11 row "Membership card, QR check-in, offline attendance".

Read first: PLAN §4.8, §4.9, §4.11; `utils/attendanceOutbox.ts` (part of the offline attendance exists: write down what is missing first); the camera the app has.

What to do:
1. **The card** in the app: name, photo if there is consent, club, category, season, QR code. A parent has the children's cards. It opens without a signal and says
   when it was last refreshed.
2. **The code** is signed, changes, and holds no name, OIB or health data. A screenshot stops working after a short time; a card opened offline is accepted with a
   mark. Write the choice and its limits in the plan.
3. **For a child without a phone**: a printed card with a code that opens nothing about the child to a stranger. It can be cancelled and printed again.
4. **Check-in**: the coach scans one after another without tapping, each with a sound and a clear yes or no. The result fills the attendance sheet. The coach can
   still tick by hand. The medical certificate shows only as the sheet shows it today, never the detail.
5. **Is membership valid**: whether the fee is paid is shown only to those who may see it now, never aloud to the whole hall.
6. **Offline**: the sheet, the scan and the changes work with no signal and are sent once. When two coaches changed the same child, the later one wins and both
   are in the log.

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

## Run 2026-12-27 11:52 · DONE
- session: `da84c2e6-b45f-476e-8fe2-1ba82e2b39cf` → VS Code Past Conversations ("task: 78-membership-card-qr-check-in-offline-attendance") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume da84c2e6-b45f-476e-8fe2-1ba82e2b39cf`
- log: `tasks/watch.sh 20261227-095805-78-membership-card-qr-check-in-offline-attendance.jsonl`
- time: 6870s · cost: $35.27

Task 78 is done end to end and nothing is left running. Every check the task asked for passes, and the app's fingerprint is unchanged. The one gap: the scan gives no sound, only vibration and words, because a sound needs a new native module (item 1 below).

**What was built** (the spec is the new `docs/PLAN.md` §4.23; DB version 28 via `api/mysql/transform/ver27_to_ver28.sql`):
- **The card in the app** (Izbornik › Članska iskaznica): name, club, groups, season, category and a QR code that changes every 30 seconds. A parent sees their children's cards. It opens with no signal and says when it was last refreshed.
- **The code** holds only the card's random reference, so no name, OIB or health data. A screenshot stops working after about 2½ minutes. A card opened with no signal is accepted with the mark "iskaznica bez signala".
- **The printed card** for a child without a phone shows "Luka P.", the club and a fixed code. Printing again cancels the old one. It can be printed from the app or from the console's member page, which also shows each card's history.
- **Check-in**: the sheet has Skeniraj iskaznice. The coach scans card after card without tapping. Each gets a big yes or no with a vibration and counts as a normal tap, so ticking by hand still works.
  - The fee shows only as a small word for roles that already see it on the roster, never in the answer.
  - The medical status shows only as the sheet's usual dot.
- **No signal**: when Danas is opened with a signal, it saves today's sheets and their card lists on the phone. Marks wait and are sent once when the signal returns. When two coaches mark the same child, the later mark wins and both appear in the change log with both names.

**Checks (all pass)**
- API: `npm run build`, and `pnpm test` with 1259 tests.
- App: `npm test` with 1372 tests, and `npm run typecheck`.
- Console: typecheck and both builds.
- `CheckI18nKeys --all`, and in `api/`: CheckEraseCoverage, CheckDataRights, CheckSensitiveProcs, CheckErrorCodes. CheckMemberResponses called 210 routes on a throwaway database and found no leak.
- The rehearsal has a new R30 for this flow ("Na kraju" is now R31): **435 passed, 0 failed**, recorded in `docs/REHEARSAL.md`.
- Fingerprint is the same before and after (iOS `1a68b1d9…`, Android `3ff16135…`), so this can go out as an update over the air.

**Choices I made**
- No scanner on the web build; ticking by hand works there.
- The card photo stays on the holder's phone only and is never sent, so no new consent purpose is needed (PLAN §9 question 30).
- The fee on the check-in list follows the roster's rules for each role.
- The code check uses a key per card rather than a public-key signature. Its known limits are in §4.23: a code can be replayed within its window, and a card cancelled after the coach's list was loaded still passes until the list is refreshed.
- In the rehearsal, the secretary plays the second coach, at an extra training made today, because the rehearsal's members only join today.
- `CheckMemberResponses` now opens the cards before it runs.

**Waiting for you** (`ORDERTODO.md` item 68):
1. **Sound at check-in**: decide whether you want it. It needs `expo-audio` and a new store build; the steps are in the item.
2. **The transform** on `naTerenu_code`: `ver27_to_ver28.sql`, then `saveProceduresInDB.sh`. Do item 67 (version 27) first if it isn't done.
3. **Camera permission text**: at the next store build, it could mention scanning membership cards. It isn't changed now because that would change the fingerprint.

**To check it**: the phone checks are in `UPUTE.md` §6 "Zadatak 78". You need two devices, the parent's card on one and the coach's phone scanning it. To rerun the story: `cd ~/_mycode/naTerenu/api && bash bin/rehearsal.sh`.

Other files updated: `CHANGELOG.md` and `HRCHANGES.md`, the API's migration list in `api/ORDERTODO.md`, and the three `CLAUDE.md` files.

STATUS: DONE
