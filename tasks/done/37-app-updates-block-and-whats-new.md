---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 31304a40-8ae2-4472-a534-dd3a0c773391
---
# 37 · App: the updates block (which code runs, Check for updates, Restart) and What's new with "update N", as weAndMe's

Needs: 35 (in `tasks/done/`). If it is missing, stop and ask.

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16).
- Na Terenu downloads an over-the-air fix in the background (task 28, `useOtaUpdateCheck`), and starts it only at the
  next cold start. Settings shows the update's id next to the version, but there is no Check or Restart.
- weAndMe built the screen for this in its task 28.
- In its task 27, weAndMe gave each update its own What's new entry ("update N"), at the owner's request: "for each update
  create separate changelogs … this should be done through all projects".

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code`.

weAndMe (`~/_mycode/weAndMe`) is a **read-only source**.

Sources:
- `~/_mycode/weAndMe/tasks/done/27-changelog-each-update-own-entry.md` and `28-ota-update-status-and-restart.md`, with their
  results;
- in `~/_mycode/weAndMe/app/src/`:
  - `weAndMeApp/hooks/useAppUpdates.ts`;
  - `weAndMeApp/utils/updateStatus.ts` + its test;
  - `weAndMeApp/components/UpdateReadyBar/`;
  - the About page's updates block;
  - `library/utils/changelogView.ts` + its test.

What to do, in `app/src/naTerenuApp/`:
1. **The updates block** in Settings (task 39 moves it to About):
   - which code runs: built-in, the emergency fallback, or the update id with its date;
   - the channel;
   - **Check for updates**, with time limits of 30 s / 3 min;
   - **Restart to use it**.

   The texts come from a pure `updateStatus.ts` with weAndMe's tests. Load `expo-updates` only when its native module is
   in the build.
2. **The UpdateReadyBar**: "Ispravak je spreman · Ponovno pokreni · Kasnije" over the tab bar, with no modal. Later hides
   it until the next start.
   - The app never restarts on its own.
   - Restart never interrupts an attendance sheet being marked (the offline queue must be sent first), a payment, a form
     or a message being typed.
   - Keep the check timing (`useOtaUpdateCheck`).
   - Nothing of this shows on the web: the web app gets a new version with the next deploy.
3. **What's new with "update N"**: weAndMe's `changelogView.ts` (`releaseLabel`, `releaseKey`, `currentRelease`).
   - Labels like "v0.1.0 ažuriranje 2", a key per entry, and "Ova verzija" only on the first entry with the app's
     version.
   - `assets/changelog.json` gets the `"update": N` field where `/changes` writes it.
   - Do the same for the console's What's new if it has one.
4. **Texts** in HR and EN. Light and dark, large text.

This is JavaScript only. Check that the fingerprint doesn't change.

Checks: `npm test` with the new tests, `npm run typecheck`, `app/bin/CheckI18nKeys.sh`. Write the phone checks into
`UPUTE.md` §6. Add an `[Unreleased]` section to `CHANGELOG.md`. Don't commit.

Done when:
- Settings shows which code runs, with Check for updates and Restart;
- the ready bar appears when a fix is waiting, and never interrupts an attendance sheet or a payment;
- What's new shows "update N" entries;
- the tests pass.

## Run 2026-11-20 16:40 · DONE
- session: `31304a40-8ae2-4472-a534-dd3a0c773391` → VS Code Past Conversations ("task: 37-app-updates-block-and-whats-new") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 31304a40-8ae2-4472-a534-dd3a0c773391`
- log: `tasks/watch.sh 20261120-160258-37-app-updates-block-and-whats-new.jsonl`
- time: 2259s · cost: $11.57

Task 37 is built and every check passes: 228 of 228 tests, typecheck, the i18n check and the rehearsal (219 of 219). The real phone flow (an actual update, a real restart) can't be tried yet, because no build has over-the-air updates switched on. Nothing was committed, published or deployed, and `naTerenu_code` was not touched.

**What it does now**
- **Postavke › Verzija** shows, under the label, which code is running: the built-in code, the emergency fallback, or "Ažuriranje 1a2b3c4d · date · kanal development". Under that are **Provjeri ažuriranja** (gives up after 30 s for the check, 3 min for the download) and then **Ponovno pokreni za ažuriranje**. In offline mode it doesn't check and says so. Where updates are off, as in every build today, it just says "Ažuriranja preko zraka isključena su u ovom izdanju" with no button. `expo-updates` is now loaded only when the build has it, and never on the web.
- **The ready bar** sits in its own row just above the tab bar on every tab screen: "Ispravak je spreman. · Ponovno pokreni · Kasnije". There is no pop-up, and Kasnije hides it until the next start.
- **The app never restarts by itself.** Ponovno pokreni is greyed out, with the reason shown, while any of these is true:
  - attendance taps made offline are still waiting to be sent;
  - something is being saved or sent (a payment recorded, a message, a photo, any save);
  - an attendance sheet is open, or a message is being typed.
- **The automatic check's timing is unchanged.** It and the button now share one check, so tapping during an automatic check waits for that one instead of asking twice. Nothing of this shows on the web.
- **NOVOSTI** uses weAndMe's `changelogView.ts`: "v0.0.1, ažuriranje 2" (in English "v0.0.1 update 2"), and "Ova verzija" only on the newest entry for the app's version. The console has no What's new screen, so nothing changed there.

**Checks**
- **New tests:** `updateStatus.test.ts`, `updateRun.test.ts`, `changelogView.test.ts`; the changelog and otaCheck tests were updated. I broke a Croatian text and removed the composer's restart guard on purpose: both made tests fail, and both were put back.
- **Fingerprint unchanged:** dev iOS `44db58d1…`, Android `bedb5637…`, before and after. The iOS bundle export builds and contains the new code.
- **Screenshots:** I looked at the web build in light and dark, normal and large text. A temporary patch made it act like a phone with an update waiting, and two temporary "update N" entries were added. Everything was restored and compared byte for byte. The screenshots showed two layout problems in the bar and in NOVOSTI; both are fixed.

**Choices I made**
- I kept the Croatian label as "v0.0.1, ažuriranje 2" (with a comma), the same as weAndMe and `HRCHANGES.md`. The task wrote it without the comma; it's one key, `settings.changelogUpdate`, if you want it changed.
- I left out weAndMe's `whileSaving` (for a job of several requests), because the app has no such job.

**To check it yourself**
- `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`
- On the phone: `UPUTE.md` §6 "Zadatak 37". Points 1–5 work on today's Code build; points 6–10 need the dev EAS project, a dev store build and a published fix.

**Files**
- **New:**
  - `library/utils/changelogView.ts`
  - `naTerenuApp/hooks/useAppUpdates.ts`
  - `naTerenuApp/utils/updateStatus.ts`, `naTerenuApp/utils/updateRun.ts`
  - `naTerenuApp/stores/useSavingStore.ts`
  - `naTerenuApp/components/UpdateReadyBar/`
  - `naTerenuApp/screens/SettingsScreen/UpdatesRow.tsx`
  - three test files
- **Changed:**
  - library: `ApiClientProvider.tsx`, `types/index.ts`
  - app: `useOtaUpdateCheck.ts`, `otaCheck.ts`, `attendanceOutbox.ts`, `AttendanceOutboxRunner.tsx`, `AppFooterNav`, `SettingsScreen` (and its styles), `App.tsx`, `AttendanceSheetScreen`, `Composer.tsx`
  - texts: the app's HR/EN files
- **Docs:** `CHANGELOG.md` (`[Unreleased]` task 37), `HRCHANGES.md`, `UPUTE.md` §6, `PUBLISHNEWdev.md` §6, `ORDERTODO.md` (the "When it arrives on a phone" paragraph and a new *Waiting for you* part 38), `app/CLAUDE.md`, `CLAUDE.md`.

STATUS: DONE
