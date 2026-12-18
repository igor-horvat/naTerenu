---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 73c20735-084f-4be2-a20d-956916b62d19
---
# 40 · A list keeps its place when you come back from an item (as weAndMe 41)

Needs: weAndMe task 41 (`~/_mycode/weAndMe/tasks/done/41-stack-screens-stay-mounted-list-keeps-its-place.md`).
If it is not in weAndMe's `tasks/done/` yet, change nothing and stop with a question (`STATUS: QUESTIONS`)
saying so.

Why: the owner, 2026-11-20, found it in myMails. "When I click a mail in the list it opens, but when I swipe
back the list is at the top again, not where I scrolled to." It should be checked in every project
(`~/_mycode/_docs/SYNC-PLAN.md` X3). weAndMe, the reference, fixes it first; this app ports it. weAndMe and
tempoLab are read only.

**The cause**, in the apps that have myLife's stack (`useAppNavigationStore` `navStack` + `App.tsx`):
- `App.tsx` draws the top screen and a fresh copy of the screen below it (the reveal layer for the swipe-back).
- When a screen is pushed, the one that was on top moves into the reveal layer. React unmounts it and mounts it
  again, so its scroll offset, the pages loaded by scrolling, a typed search and a chosen filter are lost, and
  it loads again.
- A screen two below the top is not drawn at all.

What to do:
1. **Check this app.** Which stack screens hold a list, or other state worth keeping? Do they lose it on Back
   and on the edge swipe? Show it with `app/bin/webShot.mjs` if this app has one; otherwise from the code, and
   say so. If this app's stack is not drawn like that (it already keeps the screens below mounted, or it has no
   stack screens), say what it does, and change only what keeps it the same as weAndMe's.
2. **Port weAndMe 41**: copy its layer helper and its test unchanged, and adapt `App.tsx` the way its result
   says. Keep this app's own stack rules (the root or tab layer, `replaceTop`, the swipe's pinned destination,
   what a tapped push does).
3. **Look at what stays mounted now**: say whether a screen below the top does something it shouldn't while it
   is covered (a timer, a sound, a camera, a video, a location watch).
4. **Check again** the same screens as in 1: after Back and after the edge swipe, the list is where it was, with
   its loaded rows and no loading spinner.

Follow this project's `CLAUDE.md` and its rules for tasks:
- What you may run, never deploy, and stop every server and Metro you started.
- `CHANGELOG.md` `[Unreleased]`: JavaScript only, so say how it ships under this app's rules.
- The phone checks where this project keeps them (`UPUTE.md` §6, in Croatian, if it has one).
- `app/CLAUDE.md`: the stack's layers.

Checks: this app's `npm test` and `npm run typecheck`, its i18n check if it has one, and `npx expo export -p ios`
into `/tmp` (delete it after).

Don't commit.

## Run 2026-11-21 00:35 · DONE
- session: `73c20735-084f-4be2-a20d-956916b62d19` → VS Code Past Conversations ("task: 40-list-keeps-its-place-on-back-as-weandme") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 73c20735-084f-4be2-a20d-956916b62d19`
- log: `tasks/watch.sh 20261120-235440-40-list-keeps-its-place-on-back-as-weandme.jsonl`
- time: 2430s · cost: $9.46

A list now keeps its place when you come back from an item. Back or the edge swipe returns it to where you left it, with its rows, a half-typed search and the chosen filters, and it does not load again. I ported weAndMe task 41 (it is in weAndMe's `tasks/done/`). Nothing was committed or deployed, and `naTerenu_code` was not touched: every run used a throwaway MySQL.

**1. The bug, shown with `webShot.mjs`** (the president, before the change):
- ☰ › Članovi scrolled to Lucija Žagar → the member → Natrag or the swipe: the list was back at the top.
- A search with "Lu" typed (4 results) → a result → back: the field was empty and all 37 members showed again.
- Postavke scrolled to O aplikaciji Na Terenu → back: Postavke was at the top.
- Every pushed screen that opens another lost its place the same way, and each push and pop loaded the screen under it again. The cause is the one in the task: `App.tsx` drew a fresh copy of the screen under the top. Tab screens were always mounted, so they were fine.

**2. The port**
- `utils/navLayers.ts` and its test are copied from weAndMe. The test has one line changed: this app draws `visibleStack` (signed out, a private screen waiting for sign-in is not drawn), not `navStack`.
- `components/SwipeBackWrapper` is weAndMe's again, byte for byte.
- `App.tsx` now draws one layer per stack entry; the copy below is gone. This app's own rules are unchanged: the tab layer and its swipe, the pinned swipe target (`null` over the tab), the sign-in screen's Natrag.
- A push now closes the keyboard, as in weAndMe.

**3. What a covered screen does now**
- No screen runs a repeating timer, sound, video or location watch.
- The camera is only the claim's QR scanner, a full-screen window. It now closes if something is pushed over it, for example a tapped notification.
- Four screens used to refresh only because they were rebuilt on the way back. They now quietly read again when they are on top again (rows stay, no spinner), through a small new hook, `hooks/useOnTopAgain.ts`:
  - **Obavijesti**, as weAndMe does.
  - **Privole**: the "missing" count after a person's consents.
  - **Liječničke svjedodžbe**: after "Upiši pregled". Each return logs one look in the sensitive-data log; before, each visit logged two.
  - **Moji klubovi**: a sign-up request sent from a club's form.
- **Obveze kluba** does not read again on Back. Each read is logged, and its rule is "on open, pull or Osvježite only". This was my call; it is in `ORDERTODO.md` §41 if you want it otherwise.
- Screens that re-read on live events keep doing so while covered. That is harmless, and none of those reads is logged.

**4. Checked again:** after both Natrag and the swipe, Članovi and Postavke come back pixel-identical to how they were left. The search comes back the same except the field's focus outline, because the push let go of the focus. No spinner anywhere.

**Checks, all passing:**

| check | result |
|---|---|
| `npm test` | 310 of 310 (281 + 19 copied + 10 in a new `coveredScreens.test.ts`) |
| `npm run typecheck`, `bin/CheckI18nKeys.sh --all` | pass |
| `npx expo export -p ios` into `/tmp` | built, then deleted |
| `e2eTask05.sh` on a throwaway DB | 35 of 35 |
| `bash api/bin/rehearsal.sh` | 226 of 226 |
| fingerprint | unchanged (iOS `44db58d1…`, Android `bedb5637…`) |

**How it ships:** JavaScript only, so it can go over the air once the EAS projects exist, or with the next build. On Na Terenu Code it comes from Metro. Everything was checked in the browser build only: the swipe and the keyboard still need a phone (`UPUTE.md` §6, "Zadatak 40", 12 checks). I deleted the before and after screenshots along with my other temporary files.

**Files**
- New: `utils/navLayers.ts`, `utils/__tests__/navLayers.test.ts`, `utils/__tests__/coveredScreens.test.ts`, `hooks/useOnTopAgain.ts`.
- Changed in the app: `App.tsx`, `components/SwipeBackWrapper/index.tsx`, and the screens Alerts, Consents, KlubMedical, Clubs and Claim.
- Docs: `CHANGELOG.md` (Unreleased), `HRCHANGES.md`, `UPUTE.md` §6, `ORDERTODO.md` §41, `app/CLAUDE.md` (a new section "The stack: every screen stays mounted", plus the tests table), and the root `CLAUDE.md` (the task range).

You still need to tick "naTerenu 40" under X3 in `~/_mycode/_docs/SYNC-PLAN.md` once the phone checks pass; I left that file alone because it is outside this folder.

STATUS: DONE
