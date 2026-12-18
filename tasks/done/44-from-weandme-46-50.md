---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 5026b210-33f9-4f5f-bf95-48d033091ccb
---
# 44 · From weAndMe's tasks 46, 47, 49, 50: VoiceOver and Reduce Motion, the update check, guard tests and the bundle's packages (the parts this app needs)

Needs: weAndMe's tasks 46, 47, 49, 50 in `~/_mycode/weAndMe/tasks/done/`, each with `STATUS: DONE`. If one isn't, change
nothing and stop with a question saying which.

Why: the owner, 2026-11-23: what weAndMe takes from tempoLab goes on to every other project that needs it
(`~/_mycode/_docs/SYNC-PLAN.md` D-S1). weAndMe's tasks 46–49 took four things from tempoLab, and its task 50 made its
own files follow its rules (two of its items reach other apps). Which parts this app needs
was checked on 2026-11-23 from its code (`~/_mycode/tempoLab/docs/LEVEL-UP-weAndMe.md` §5, "After weAndMe"), and only
those are here. weAndMe and tempoLab are read only.

For each part:
1. **Read weAndMe's task:** its text says what and why; its result says what changed, file by file.
2. **Make the same change here,** in this app's own files. Where this app's file differs from weAndMe's, port the
   change, not the file.
3. **Skip a part** that turns out to be done here already, or not to fit, and say why.

## The parts

- **weAndMe 46** (`46-voiceover-reduce-motion-stack-headers-from-tempolab.md`):
  - A1, VoiceOver's way back (`onAccessibilityEscape` on the top pushed layer);
  - A2, Reduce Motion for the stack's slide;
  - A3, the tab hidden from VoiceOver under a pushed screen;
  - A5, the footer's items as tabs (`components/AppFooterNav`);
  - A6, `ScreenHeader`'s word that is a switch.

  A4 is left out: this app's `AppHeaderNav` has the role and the label already.

- **weAndMe 47** (`47-ota-check-no-connection-not-counted-from-tempolab.md`): O1, a check that found no connection doesn't hold the next one off.
  - **Here:** the rules are pure in `utils/otaCheck.ts` (`createOtaChecker`), so O1 goes into its `catch`, with weAndMe's `noConnection` and its cases.
  - **Checked 2026-11-23:** it sets `lastCheckAt` before it asks, and its `catch` keeps it.

- **weAndMe 49** (`49-guard-tests-from-tempolab.md`): the guard tests.
  - **G1 is left out.** 29 of its 50 screens import the navigation store, so this app first needs the work tempoLab's tasks 89–90 did (screens get their navigation as props). That is a larger task of its own, for the owner to decide: say so in the result.
  - **G2, no store imports another.** `stores/useSavingStore.ts` imports `./useAttendanceOutboxStore` today. Read why. If it is needed, the test names it as the one exception, with its reason. If not, stop with a question rather than change the store.
  - **G3, the palette holds its values:** this app's palette file, as weAndMe 49 did with `stylesheets/shared.ts`.

- **weAndMe 50** (`50-own-rules-props-styles-pins-parts-tsconfig.md`):
  - **Item 4, `tsconfig.json`'s four package paths** (`i18next`, `react-i18next`, `socket.io-client`, `react-native-svg` → `./node_modules/…`), which make Metro bundle their CommonJS builds.
    - This app has the same four lines (checked 2026-11-23).
    - **What weAndMe 50 did:** it kept the four entries but points each at a `.jsx` file that doesn't exist (`./node_modules/i18next/index.jsx` …). `tsc` reads it as the package's declarations, while Metro and tsx (`npm test`) find nothing there and resolve the package as usual. Pointing at the `.d.ts` files instead breaks tsx. Take its `tsconfig.json` entries and their comment.
    - **And the library line:** `app/src/library/providers/AuthProvider.tsx` loads i18next with `require('i18next')` (this app's has it too, checked 2026-11-23). Once the bundle has i18next's ESM build, that `require` gets the CommonJS one, a second i18next that nobody set up, so the sign-in's "update soon" alert would show raw keys. Make it a top-level `import`, as weAndMe 50 did.
    - **The rest:** weAndMe's `__tests__/tsconfigPaths.test.ts` as it fits this app; the iOS export's module count before and after; the phone check (the app starts, its texts follow the language, a message arrives at once if the app has a socket).

## Checks

- **Tests and builds:** this app's tests (the new cases pass, nothing else changes), its typecheck, and the console's build
  if it has one.
- **The fingerprint**, if the app has `expo-updates`: the same before and after, with both hashes in the CHANGELOG. JavaScript
  only.
- **Written down** where this project keeps them:
  - the changelog's `[Unreleased]`;
  - the phone checks of weAndMe's tasks for the parts done here, with this app's own labels (in Croatian if its
    `UPUTE.md` is).

Follow this project's `CLAUDE.md`. Never deploy, never build on EAS, stop what you started. Don't commit.

## Run 2026-11-23 17:29 · QUESTIONS
- session: `5026b210-33f9-4f5f-bf95-48d033091ccb` → VS Code Past Conversations ("task: 44-from-weandme-46-50") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 5026b210-33f9-4f5f-bf95-48d033091ccb`
- log: `tasks/watch.sh 20261123-171101-44-from-weandme-46-50.jsonl`
- time: 1094s · cost: $8.68

I ported weAndMe's tasks 46, 47, 49 (G2, G3) and the `AuthProvider` line from task 50. Two things didn't go as planned: one item needs your decision (question 1 below), and I didn't port the `tsconfig.json` part of task 50 because it would have broken this app. All four weAndMe tasks were done before I started, and nothing was tried on a phone. All 383 tests pass (341 before, 42 new) and the typechecks are clean. The console and the site build, and the rehearsal passed (226 / 226). The fingerprint is the same before and after in all six environment × platform pairs (dev iOS `a01a46a7…`, Android `b1903217…`), so this is JavaScript only.

**Done:**
- **VoiceOver and Reduce Motion (weAndMe 46: A1–A3, A5, A6):**
  - The two-finger Z now does what the top screen's Natrag does. With nothing under the sign-in screen, it does nothing.
  - With Reduce Motion on, screens no longer slide; they still follow your finger.
  - The tab screen under a pushed screen is hidden from VoiceOver.
  - The footer is now read as tabs (Početna, Raspored, Poruke, Izbornik; Danas, Grupe in Klub mode).
  - `ScreenHeader`'s word button can take a VoiceOver label and a "selected" state; no screen uses them yet.
  - A4 was left out, as the task said. weAndMe's two extras there (the title read as a heading, 🔔 read with its count) are not here either.
- **The update check (weAndMe 47):** a launch with no connection at all no longer counts as the check, so the first return to the app once online asks at once.
  - On Android, the no-network messages ("Unable to resolve host") still count as a check. That is weAndMe's and tempoLab's rule, kept as is.
- **Guard tests (weAndMe 49):** a test that no store imports another (G2), and a palette test (G3) over a JSON of today's 56 colours × 2 modes, which a one-digit colour change fails.
- **`AuthProvider`:** i18next is now imported at the top instead of `require()`d. Nothing changes in the bundle today (still one i18next).
- **Checked against changes:** I took out 11 of the accessibility lines and the no-connection line one at a time. Each removal failed at least one test, and each was put back.

**Not ported: the four `tsconfig.json` package paths (weAndMe 50, item 4).** This app's library has its own copies of i18next, react-i18next, socket.io-client and react-native-svg; weAndMe's doesn't. I tried weAndMe's entries temporarily:
- The iOS export went from 1271 to 1588 modules, with three i18next copies.
- The library's copy is never started, so its texts would show raw keys.
- `npm test` still passed; only the export showed it.

So the four lines stay, as weAndMe 50 says to do when the change has a cost. `tsconfig.json` now has a comment saying why, and `__tests__/tsconfigPaths.test.ts` holds it. The export after the task has 1272 modules (+1 for the new `utils/reduceMotion.ts`).

**Written down:** the `[Unreleased]` entry in `CHANGELOG.md` (both fingerprint tables, file by file), a line in `HRCHANGES.md`, the phone checks in `UPUTE.md` §6 "Zadatak 44", `app/CLAUDE.md`, and `ORDERTODO.md` › *Waiting for you* › 45.

**To check:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` should end with `# pass 383`. Then the `UPUTE.md` §6 checks on Na Terenu Code; the update-bar check waits for the first Dev build.

Nothing was committed or deployed, `naTerenu_code` wasn't touched, and nothing is still running.

**Questions:**
1. **G2, the one store that imports another.** `stores/useSavingStore.ts` imports `./useAttendanceOutboxStore` so that Restart waits while attendance taps are still on the phone. It only reads it, and the outbox doesn't import anything back. But it doesn't have to be in a store: by weAndMe's rule, the two functions that read both stores belong in a hook. As the task said, I didn't change the store; the new test lists it as an allowed exception, marked as waiting for you. Which do you want?
   - (a) Keep it as the named exception.
   - (b) Move `restartHoldNow` and `useRestartHold` into `hooks/useRestartHold.ts`, with no change in behaviour, so the exception goes. I recommend (b): it's a small JavaScript-only follow-up.
2. **G1 (screens navigate by props):** 29 screens import the navigation store, so this needs tempoLab's tasks 89–90 work first. Do you want it queued as its own larger task? Dropping `renderNavScreen`'s `default` is part of G1, so it isn't done either.
3. **The four `tsconfig.json` paths, later:** weAndMe's version could come once `app/src/library/package.json` no longer lists those four packages as dev dependencies. The library's own typecheck would then need them some other way. Do you want that, or keep things as they are?

STATUS: QUESTIONS

## Your answers
<!-- Write answers here, then move this file back to todo/. The same session continues. -->

1. **(b): move `restartHoldNow` and `useRestartHold` into `hooks/useRestartHold.ts`** (the owner, 2026-11-24), no change in behaviour, so no store imports another and the exception goes.
2. **G1: queued as its own task**, `tasks/todo/45-screens-navigation-props-as-weandme.md` (the owner, 2026-11-24). It does tempoLab 89–90's work, then G1 and the `default`. Leave G1 out of this run and say so.
3. **The four `tsconfig.json` lines: keep them as they are** (the owner, 2026-11-24). The library lists those packages as its own dev dependencies, so weAndMe 50's entries don't fit here. Write that reason beside them (`app/CLAUDE.md`, `__tests__/tsconfigPaths.test.ts` if you took it).

## Run 2026-11-24 11:10 · DONE
- session: `5026b210-33f9-4f5f-bf95-48d033091ccb` → VS Code Past Conversations ("task: 44-from-weandme-46-50") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 5026b210-33f9-4f5f-bf95-48d033091ccb`
- log: `tasks/watch.sh 20261124-110248-44-from-weandme-46-50.jsonl`
- time: 467s · cost: $14.34

I did all three answers. Task 44 is finished and nothing is waiting for you except trying it on a phone.

1. **The store that imported another:** `restartHoldNow` and `useRestartHold` moved unchanged into `hooks/useRestartHold.ts`, and their three callers now import them from there. `useSavingStore` imports no other store, and the store test has no exceptions left. If the import is put back, the test fails.
2. **G1:** left out of this run and pointed to `tasks/todo/45-screens-navigation-props-as-weandme.md`. Dropping `renderNavScreen`'s `default` goes with it.
3. **The four `tsconfig.json` lines:** kept as they are. Your reason (the library lists those packages as its own dev dependencies) is written beside them: in `tsconfig.json`'s comment, in `app/CLAUDE.md`, and in `__tests__/tsconfigPaths.test.ts`. That test fails if the library's copies ever go, so the reason gets looked at again before anyone changes the lines.

**Checks after the move:**
- All 383 tests pass and the typecheck is clean.
- The iOS export builds (1273 modules, the new hook included).
- The rehearsal passed, 226 / 226.
- The development and production fingerprints are the same as before.

**One thing that looked wrong but isn't:** both coding fingerprints changed since yesterday (iOS `8edf7654…` → `3589f086…`). The code didn't cause it. The coding variant puts the Mac's network address into its app config, the fingerprint includes that config, and the address changed overnight. I checked this by faking a different address: the coding fingerprint changed with it, the development one didn't. Coding builds don't get over-the-air updates, so this blocks nothing. I noted it in `CHANGELOG.md` and `ORDERTODO.md`, and saved it to memory, because the other apps build their coding config the same way.

**Updated:** `CHANGELOG.md`, `ORDERTODO.md` › *Waiting for you* › 45 (your answers as done), `UPUTE.md` §6 and `app/CLAUDE.md`. Point 5 in `UPUTE.md` now also checks that "Ponovno pokreni" still waits for unsent attendance. That check needs the first Dev build.

**To check:** run `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`; it should end with `# pass 383`. Then do `UPUTE.md` §6 "Zadatak 44" on a phone.

Nothing was committed or deployed, and nothing I started is still running.

STATUS: DONE
