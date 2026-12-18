---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
---
# 67 · Swipe back to a pushed screen: every stack layer slides on its own value

Needs: none.

**The owner checked myMails 0.3.3 on the iPhone on 2026-12-07: it works.** The first fix, a 0×0 anchor that kept `swipeX` attached, went out in myMails 0.3.2 and did not help:
its diagnosis (a late `AnimatedValue.__detach` answer) was wrong.

## What the owner saw (myMails 0.3.2, on the iPhone, 2026-12-07)
Two screens deep (⚙ Settings › Profile), a swipe back from the left edge: while dragging, the page under the whole stack
showed under Profile, not Settings; after letting go nothing took a tap; a second swipe brought Settings back. Every
time, after any second screen. The web build never shows it (react-native-web's Animated has no native driver).

The same code is in this app (`app/src/naTerenuApp/App.tsx`): one shared `swipeX`; the stack's top layer draws
`layer.slides && { transform: [{ translateX: swipeX }] }`; the push effect runs `swipeX.setValue(SCREEN_WIDTH)` and an
`Animated.timing(swipeX, { toValue: 0, …, useNativeDriver: true })`. Line numbers moved; find the code by its names.

## Why (React Native 0.86.3's sources, read for myMails on 2026-12-07)
1. When a screen is pushed, the screen it covers is committed without its `swipeX` transform, but React Native lets go
   of its old animated props node only in a microtask (`node_modules/react-native/src/private/animated/
   createAnimatedPropsHook.js`, `useAnimatedPropsLifecycle`: `queueMicrotask(() => { …; node.__detach(); })`).
2. The push's effect runs before that microtask (React flushes a tap's passive effects at the end of the commit), and
   `swipeX.setValue(SCREEN_WIDTH)` is a flushed native op (`Libraries/NativeAnimation/RCTNativeAnimatedTurboModule.mm`:
   `setAnimatedNodeValue` → `queueFlushedOperationBlock` → `updateAnimations`). So the native driver writes
   `translateX: SCREEN_WIDTH` straight into the covered screen's view while it is still connected.
3. Under Fabric nothing moves it back: `RCTPropsAnimatedNode.restoreDefaultValues` returns at once for a view managed
   by Fabric, and the shadow tree never knew of the move, so a later render with no transform (or a zero one) changes
   nothing. The covered screen now sits a screen to the right, behind the top.
4. The swipe on the top therefore reveals the page under the stack. After the pop the landed screen follows `swipeX`
   again, but `connectAnimatedNodeToView` only marks the node (`setNeedsUpdate`), and nothing updates the view until the
   next flushed op: the next swipe's grant (`stopAnimation`, `setValue(0)`). That is "the second swipe brings it back".
   Its root view takes no touches while a screen is pushed, so nothing took a tap meanwhile.

## What to do
1. **Every stack layer slides on its own `Animated.Value`**, kept by the layer's key, so no view ever lets go of a value
   that moved it, and no mounted view switches its transform between a value and none. myMails' `App.tsx` has it (read
   only: `~/_mycode/myMails/app/src/myMailsApp/App.tsx`, search `layerX`):
   ```tsx
   const layerX = useRef(new Map<string, Animated.Value>()).current;
   const xOf = (key: string, start = 0): Animated.Value => { /* the key's value, made at `start` the first time */ };
   const topX = (): Animated.Value | null => { /* xOf(navLayerKey(stack.length - 1, top)), null for an empty stack */ };
   const swipeXRef = useRef(new Animated.Value(0)); // the value the swipe in flight drags, taken at its grant
   useEffect(() => { /* drop the values of keys no longer in the stack */ }, [navStack, layerX]);
   ```
   - The layer: `{ transform: [{ translateX: xOf(layer.key, layer.live && slideIn ? SCREEN_WIDTH : 0) }] }`, always,
     never behind `layer.slides` or another condition. `slideIn` is the push effect's own condition (the stack grew, not
     `skipSlideInRef`, not Reduce Motion), read in the render, so a pushed top starts off to the right from its first frame.
   - The push effect: `topX()` instead of `swipeX` (`setValue(SCREEN_WIDTH)`, the timing to 0; with Reduce Motion 0 at once).
   - The swipe: the grant takes `topX()` into `swipeXRef` (`stopAnimation`, `setValue(0)`); the move, `settle()` at the
     release and the terminate use `swipeXRef.current`.
   - `goBackNav` and `goBackTab`: there is no shared value to reset, so their `swipeX.setValue(0)` lines go. Keep the
     hand-off's order and timing (the pop or `landFooterStep` first, then the swipe is cleared) as they are.
   - The footer steps: a nav swipe that lands on a pin not in the stack draws it as `navLayers`' destination layer,
     keyed as it will be in the stack, so it keeps the same value (0) when it lands; a tab swipe that lands on a pin
     pushes it with `skipSlideInRef`, so its value starts at 0. Check that both still land in place.
   - `tabSwipeX` stays as it is: the tab's page is always mounted and always follows it.
   - `utils/navLayers.ts` stays byte for byte (every app copies it); App.tsx simply no longer draws `layer.slides`.
2. Comments: where `layerX` is declared, why, in a few lines (points 1–4); fix the comments on `goBackNav` and on the
   stack's layers that say the top "follows swipeX" or that the landed screen is pinned so it does not jump.
3. `app/CLAUDE.md`, where the stack and the swipe are described: every layer slides on its own value; never share one
   native-driven value between views that come and go, and never switch a mounted view's transform between a value
   and none.

## Test
The bug is native (the native driver on iOS), so `npm test` cannot run it. Pin the rule in the source beside the other
App.tsx checks: no `swipeX` left (`swipeXRef` aside); the layer's transform is `xOf(layer.key, …)` and behind no
condition; App.tsx does not read `layer.slides`; the grant and the push effect take `topX()`; the dropped keys. Update
the checks that pin `swipeX` (`settle()`, the push's slide-in). myMails' version: `__tests__/navStack.test.ts`, "every
layer slides on its own value", and `__tests__/accessibility.test.ts`. If this app has `bin/webShot.mjs` and a way to
serve a signed-in web build (its `app/CLAUDE.md`), check there too: two deep, swipe back (`">300"`) → the first screen
shows and takes a tap; the same screen pushed again; a short swipe (`">60"`) stays.

## Rules
- JavaScript only. This app ships over-the-air updates: the fingerprint must not change (check it before and after, as this project's `CLAUDE.md` says), so the fix can go out as an update.
- Don't change `utils/navLayers.ts`, the library, or any other app. Don't commit, deploy or build on EAS. Stop what you
  start. Follow this project's `CLAUDE.md`.
- weAndMe is the reference (`~/_mycode/_docs/SYNC-PLAN.md` D-S1): if its copy of this task is in
  `~/_mycode/weAndMe/tasks/done/` already, read its result first and match it (read only).

## Done when
- In `app/src/naTerenuApp`, `npm test` and `npm run typecheck` pass, and the iOS bundle builds (the `npx expo export -p ios`
  line of this app's `app/CLAUDE.md` or `ORDERTODO.md`, to `/tmp/naterenu-bundle`); delete that folder afterwards.
- `CHANGELOG.md` has the fix under `[Unreleased]`.
- `UPUTE.md` §6 has `### Zadatak NN · …` (this task's number) on top, in Croatian, with the owner's phone checks:
  - two screens deep, swipe back **slowly**: while dragging, the first screen shows under the top (not the tab's page);
    let go, and it takes a tap. Ten times, fast and slow, also on the heaviest screen two deep;
  - after that swipe, the same screen opened again: it slides in from the right over the first one;
  - a short swipe let go: the screen springs back and takes taps;
  - with Smanji pokret on (Postavke › Pristupačnost › Pokret): the same;
  - one deep back to the tab, ‹ Back from two deep, and the footer's pins: as before.
- The result says the fix is not checked on a phone: that check is the owner's.

## Result (2026-12-07, done by hand from a Claude Code session in myMails, not by the runner)

Done as this file says, in the working tree (nothing committed).

- `app/src/naTerenuApp/App.tsx`: every stack layer slides on its own `Animated.Value` (`layerStackRef`, `layerX`, `xOf`, `topX()`,
  `swipeXRef`, `slideIn`, the dropped keys); the grant, the move, `settle()` and the push effect use them; `layer.slides` is
  no longer drawn; `goBackNav`'s (and `goBackTab`'s pin) `swipeX.setValue(0)` went; the comments say why.
- `__tests__/accessibility.test.ts`: "Every stack layer slides on its own value"; the settle and slide-in checks read the
  new names.
- `app/CLAUDE.md` (the rule), `CHANGELOG.md` (`[Unreleased]`), `UPUTE.md` §6 (`Zadatak 67`, the phone checks).
- `npm test` 394 pass, `npm run typecheck` clean, the iOS bundle built (`EXPO_PUBLIC_APP_ENV=coding npx expo export
  --platform ios`, to a temporary folder, deleted).
- **Not checked on a phone here.** myMails 0.3.3 has the same fix, and the owner checked it on the iPhone on 2026-12-07.

STATUS: DONE
