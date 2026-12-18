---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 97100311-5daf-4e82-b481-69207979ecb8
---
# 47 · One-hand layout, step 2 of 21: the frame (headers, tab bar, club bar, a wide window)

Needs: `tasks/done/46-onehand-building-blocks-and-size.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Na Terenu's app, `app/src/naTerenuApp/`. Read `CLAUDE.md` and `app/CLAUDE.md` first ("Navigation", "The stack", "Over-the-air
  updates in the app", "The app on the web" with its get-the-app bar, "Tests") and task 46's result (the blocks, `useSizes`,
  `headerRoundAt`, `tabBarHeightAt`).
- The layout: `docs/LAYOUT-ONE-HAND.md`. Read §7 first (**7.3**), then §1 (the headers, the club bar, the tab bar), §2 "The
  frame" and **"A wide window"**, §3's Everywhere and Web lines, §6 questions 1, 2 and 20, §7.1 found 5, 6 and 7, and
  Appendix A.1 (items 1–23).
- **The model is weAndMe's task 52** (`~/_mycode/weAndMe/tasks/done/52-onehand-headers-bottom-bar-update-bar.md`: its text
  and its result — the title without its pill, the places sized by their label, the darker grey labels, Restart on the
  right, `useHeaderSizes()`, the webShot taps by label), read only; Moja Runda's task 44 and naRedu's task 41
  (`~/_mycode/mojaRunda/tasks/…/44-…`, `~/_mycode/naRedu/tasks/…/41-onehand-frame-headers-tab-bar-web-column.md`) for the
  web's centred column, `utils/wideLayout.ts` and Esc, read only.
- **Measured from the code**: `components/AppHeaderNav` buttons 38 pt (min 62 wide, no slop, 6 apart), 20 pt icons, 10 pt
  labels, the title an 11 pt `screenTitle` pill (a button that does nothing), the 🔔 badge 16 pt with 9 pt digits; its
  default action set and `activeActionKey` are used by no caller. `AppFooterNav` ≈ 48.6 pt places, 18 pt glyphs, 9 pt labels
  (two lines possible), "Klub" mode in `primary` with white labels, offline `dangerFill` with a 28 pt, 0.22-alpha OFFLINE
  watermark, bottom padding inset × 1.5. `ScreenHeader` ‹ Natrag 38 pt (slop to 50), `text` 38 shrinking to 11.25 pt,
  round 38, `add` / `save` 42, 8 apart, no testIDs on the actions. `UpdateReadyBar` 14 pt words ≈ 32.8 pt with slop, 2 pt
  between their hit areas. `HelpLink` 13 pt ≈ 43.6 with slop (three: Moja djeca, Postavke' offline card, Obriši račun).
  `GetAppBar` ✕ 24 pt (slop 44), Preuzmi ≈ 29.6. `KlubBar` ≈ 55.6 with a 12 pt roles line, a target only with several clubs
  but looking the same with one. `ListRow` min 44, 6 apart, a 12 pt muted cell.
- Callers of `AppHeaderNav`: `HomeScreen`, `ScheduleScreen`, `MessagesScreen`, `YouScreen`, `KlubTodayScreen` (variant
  `today`), `GroupsTabScreen`, `SoonTabScreen`. `__tests__/accessibility.test.ts` reads `AppHeaderNav`, `AppFooterNav` and
  `ScreenHeader` (the roles, the labels, the footer's tab names): change it with them, keeping what it guards.
  `stores/__tests__/navigationProps.test.ts` lets `AppHeaderNav` read the unread count.
- **No screen's content changes in this step**: only the frame around it. Početna's, Izbornik's and Poruke' own parts are
  their tasks' (48, 54).

## What to do
1. **A tab root's header** (`components/AppHeaderNav`), weAndMe's task 52: the title as a large heading on the left (no pill;
   Početna's says "Na Terenu"), the actions as 44 pt `RoundButton`s on the right, 10 pt apart (52 at Veća, 44 under 375 pt:
   `headerRoundAt`), the 🔔's count as a badge at 11 pt or more and in words for VoiceOver ("Obavijesti, 3 nepročitane", new
   text in HR and EN); every button keeps its `accessibilityRole`, label and `header-<key>` testID. The default action set
   and `activeActionKey` go (nothing uses them). The 👤 on Izbornik stays until task 48 replaces it with the account tile;
   ✏️ on Poruke stays as it works today until task 54.
2. **The tab bar** (`components/AppFooterNav`): 52 pt places, 24 pt glyphs, 12 pt labels on one line in the words they have
   (never under 11 at Manja; a place sized by its label where equal widths would cut one, as weAndMe's), the bottom padding
   the inset (not × 1.5; check the home indicator on a Face ID phone); the open tab by its background and bold words; "Klub"
   mode keeps the primary colour with labels at 4.5 : 1 or more (check light and dark; `shared.test.ts`' `CHANGED` if a value
   must change); offline stays red with the word **OFFLINE** readable at 4.5 : 1 (today a faint watermark). It stays a
   `tablist` of `tab`s; `footer-<key>` stays.
3. **The club bar** (`components/KlubBar`): a 56 pt `Row` — "Klub: {{club}}" (16), my roles and the club's state in words as
   its 15 pt second line; with roles in several clubs the whole row is one target with "Promijeni ›" (opening Moji klubovi
   as today); with one club it is text, not a target, and does not look like one; `klub-bar` stays.
4. **A pushed screen's top bar** (`components/ScreenHeader`): ‹ Natrag a 44 pt target, the title at its size (shrinking before
   it is cut, never under 11 pt), `add`, `settings`, `icon` 44 pt round buttons, `save` and `text` at least 44 pt high (the
   `text` kind never under 11 pt at Manja), 10 pt apart, each action with a testID `header-action-<key>` (none has one
   today); the right-hand words stay until each page's step moves them.
5. **"Ispravak je spreman."** (`components/UpdateReadyBar`): its three lines as today, Kasnije and Ponovno pokreni as 44 pt
   buttons (Ponovno pokreni on the right, greyed while held as today, 10 pt apart); the buttons go under the line when it is
   long; its testIDs stay.
6. **HelpLink** becomes a full-width `Row` ("Kako: {{title}}", the summary as its second line where it fits), as weAndMe's
   task 52 made it; it still draws nothing without `onOpenHelp` (the guard test reads that line).
7. **The get-the-app bar** (`components/GetAppBar`): ✕ a 44 pt `RoundButton` ("Sakrij na jedan dan"), Preuzmi at least 44 pt
   high, both with testIDs (`get-app-hide`, `get-app-download`); its words and its day's hiding as today; never in front of a
   form.
8. **ListRow** (`components/ListRow`, used by screens not rebuilt yet): rows at least 56 pt and 10 pt apart, the muted cell
   at 12.5 (task 46 lifted it); its API unchanged. Check the screens that use it still fit (Početna, Poruke, Moja djeca,
   Obavijesti, the roster, Članovi, Obavijesti kluba, Ankete, Odluke, Zaštita djece).
9. **A wide window** (§2 "A wide window"): a pure `utils/wideLayout.ts` with its test decides, from the window's width,
   whether the app is the phone layout (up to about 700 pt) or one centred column of at most 600 pt; App.tsx applies it
   around the tab layer and the stack's layers (the header, the club bar, the page, the bottom buttons and the tab bar inside
   the column; the app's background outside). Postavke' own 680 px column (`styles.content`, Postavke, its pages, About,
   NOVOSTI) gives way to it. Measure on the web build at 1 024 and 1 280 pt, and say what a native iPad shows (the same rule
   by width).
10. **Esc on the web** is Natrag, in Back's order (an inner level, a pop; nothing on a tab), through AppContent's
    `accessibilityBack`, web only; `__tests__/accessibility.test.ts` holds it. Tab moves through the same targets in their
    order.
11. The help articles that name the frame ("Donja traka mijenja se u Danas · Grupe · Poruke · Izbornik, a ispod zaglavlja piše
    u kojem ste klubu i s kojom ulogom.", "Donja traka postaje crvena i piše OFFLINE.") are still true: check them in HR and
    EN.
12. `app/CLAUDE.md`: the frame's sizes, the wide window's rule (`utils/wideLayout.ts`), Esc, the new testIDs, the webShot taps
    by label (`@Pomoć`, `@Obavijesti, 3 nepročitane`) in "Looking at a screen".

## Must not be lost
Appendix A items 1–23: the start spinner, maintenance, the version gate, the sign-out question with the unsent count, the
permission ask, offline mode, what each push opens, the app links, the mode guard, signed out, Back's order, the re-reads,
the tab bars of both modes, the headers, the top bar's kinds, the ready bar's lines and its greying, the get-the-app bar,
the help links, ListRow, the inner levels, the club bar and its switcher, the web's dialogs, accessibility. Who sees what:
"Moje" and "Klub", the club bar only in "Klub", the switcher only with several clubs, the web, a phone's browser, offline.

## Rules
- Everything in `docs/LAYOUT-ONE-HAND.md` §7.3: sizes from the blocks only; nothing lost (every Appendix A item of the
  step's screens keeps a home); **who sees what unchanged** (every moved row, tile and page shows to exactly the people it
  showed to; the API's `View` and `my.Can…`, a guardian's `Level` and `navigation/appTabs.ts`' `roles` decide, never a new
  rule in a screen); **the logged reads of medical and criminal-record data exactly as today** (when and how many; never on
  a socket event, a timer or a focus refresh); questions asked on the page; one question per screen; navigation by props
  (`NavScreen`, `renderNavScreen`, `onOpenX` from AppContent; a page that lives on a screen's data an inner level); a page's
  rule in a pure `utils/` module with its test; texts in HR and EN ("vi", the app's buttons); colour with a word; testIDs
  kept or moved together with the e2e script that drives them; the web kept working; JavaScript only.
- **No git**: Na Terenu has no repository; a git command reaches the parent `~/_mycode`. Never run git, never commit,
  never revert or delete a file that is not this step's.
- Read only, never changed: `~/_mycode/weAndMe`, `~/_mycode/mojaRunda`, `~/_mycode/naRedu`, `~/_mycode/tempoLab` and every
  other repo. In this repo nothing in `app/src/library/`, `app/src/naTerenuSrv/`, `app/src/naTerenuWeb/`, `api/` (except the
  lines of an `api/bin/e2eTask*ui.sh` script that name a testID this step moved), the shared `app/src/assets/i18n/{HR,EN}.json`
  (the `translation` set and `errorcode`) or the database changes. Never rebuild or re-seed `naTerenu_code`.
- pnpm only, never `npm install` or `npm ci`; no package with native code; no change to `app.json`, `app.config.js`,
  `eas.json`, `fingerprint.config.js`, `appLinks.js` or `plugins/`; never `eas`, never a deploy.
- Stop every API, Metro, Chrome and MySQL you started, and delete what you made in `/tmp`.

## Done when
- Every target of the frame is ≥ 44 pt at Manja, Srednja and Veća, and no text of it is under 11 pt at Manja (the result
  lists them with their sizes at the three steps).
- `utils/wideLayout.ts`' test covers the phone width, a 768 pt iPad, 1 024 and 1 280 pt, a pushed screen on top.
- The checks of `docs/LAYOUT-ONE-HAND.md` §7.3 pass:
  - `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` ends with `# fail 0` (the count before → after in the
    result), and `npm run typecheck` is clean;
  - `cd ~/_mycode/naTerenu/app && bash bin/CheckI18nKeys.sh --all` passes;
  - `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run bundle:ios && rm -rf /tmp/naterenu-ios-bundle` bundles;
  - `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run build:web` exports, and its `scripts/postWebExport.js` check passes
    or stops exactly where it stopped before the first edit (the open host check, `ORDERTODO.md` › *Waiting for you* › 37,
    item 3) and nowhere else: say which;
  - the six fingerprints (`cd ~/_mycode/naTerenu/app/src/naTerenuApp && EXPO_PUBLIC_APP_ENV=<coding|development|production>
    npx expo-updates fingerprint:generate --platform <ios|android>`) are the same before the first edit and after the last
    (coding's follows this Mac's LAN address: say so if it differs, as task 44 did);
  - `bash ~/_mycode/naTerenu/api/bin/rehearsal.sh` passes (226 checks today);
  - the UI scripts of the step's screens, `e2eTask16ui.sh`, `e2eTask17ui.sh`, `e2eTask18ui.sh`, `e2eTask25ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (signed in as `mama.horvat@`, as `trener1@` and `predsjednik@` in "Klub", offline, and the get-the-app bar with a phone's user agent). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 47:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 47: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 47): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 47: Jednom rukom, korak 2 od 21: zaglavlja, donja traka, traka kluba, široki prozor (<datum>.)`)
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Početna**: naslov „Na Terenu” velik lijevo (nije više tipka u okviru),
  desno okrugle tipke **❓** i **🔔** veličine prsta; s nepročitanim obavijestima na zvonu je broj. VoiceOver: „Obavijesti, 3
  nepročitane”.
- [ ] Donja traka: **Početna · Raspored · Poruke · Izbornik** u jednom retku, veće ikone; otvorena kartica ima pozadinu i
  podebljane riječi. Uz **Veća** ništa nije odrezano.
- [ ] Bilo koji otvoreni zaslon (npr. **Izbornik → Pomoć**): **‹ Natrag** gore lijevo je velik.
- [ ] **Izbornik → Moja djeca**: ispod popisa je redak „Kako: Dodajte dijete i pozovite drugu odraslu osobu” preko cijele
  širine; tap otvara članak.
- [ ] **Postavke → Izvanmrežni način** uključen: donja traka crvena s riječju **OFFLINE** koja se dobro čita; isključi ga.
- [ ] Prijavi se kao `trener1@naterenu.test`, **Klub: NK Primjer**: donja traka **Danas · Grupe · Poruke · Izbornik** plava;
  ispod zaglavlja redak **Klub: NK Primjer** s ulogom u drugom retku. S jednim klubom tap na njega ne radi ništa; kao
  `tata.kovac@naterenu.test` (dva kluba) piše **Promijeni ›** i otvara Moji klubovi.
- [ ] Na mobitelu s ažuriranjem koje čeka (kad postoji Na Terenu Dev): traka „Ispravak je spreman.” ima **Kasnije** i **Ponovno
  pokreni** kao prave tipke.
- [ ] U pregledniku na računalu (http://localhost:8095, široki prozor): cijela aplikacija je u stupcu u sredini (zaglavlje,
  stranica i donja traka). **Esc** radi kao Natrag.
- [ ] U pregledniku na mobitelu: traka „Aplikacija Na Terenu” ima veliki ✕ i **Preuzmi**.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): zaglavlje, traka kluba i donja traka, u oba načina.

## Run 2026-12-08 11:37 · DONE
- session: `97100311-5daf-4e82-b481-69207979ecb8` → VS Code Past Conversations ("task: 47-onehand-frame-headers-tab-bar-klub-bar-wide-window") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 97100311-5daf-4e82-b481-69207979ecb8`
- log: `tasks/watch.sh 20261208-095626-47-onehand-frame-headers-tab-bar-klub-bar-wide-window.jsonl`
- time: 6039s · cost: $26.7

Task 47 (the one-hand frame) is built and all the required checks pass. It has been looked at and measured in the web build, but not yet on a phone. Only the frame around the pages changed; no page's own content did.

**What changed**
- **A tab's header:** the title is a large heading on the left ("Na Terenu" on Početna), with no pill in the middle. On the right are round buttons: ❓ 🔔 (✏️ ❓ 🔔 on Poruke; 👤 ❓ ⚙️ on Izbornik, where 👤 stays until task 48). VoiceOver reads the bell as "Obavijesti, nepročitano: 3".
- **The tab bar:** bigger icons, labels on one line, and the open tab has a background and bold words. The bottom padding is now the home indicator's inset (it was × 1.5). In "Klub" mode every word is white. Offline, the bar says OFFLINE in white, where it used to be a faint watermark.
- **The club bar:** a 56 pt row with the roles underneath. It is a button ("Promijeni ›" → Moji klubovi) only when you have roles in several clubs; with one club it is plain text.
- **Pushed screens:** ‹ Natrag and every right-hand button are 44 pt, and each action has a testID `header-action-<id>`.
- **Other parts of the frame:**
  - The "Ispravak je spreman." bar has Kasnije and Ponovno pokreni as 44 pt buttons, with Ponovno pokreni on the right.
  - The three "Kako: …" links are full-width rows with the article's summary underneath.
  - In a phone's browser, the get-the-app bar's ✕ and Preuzmi are 44 pt.
  - Rows in the older lists are taller and further apart.
- **Wide window:** above 700 pt the whole app is one centred column of at most 600 pt (rule in `utils/wideLayout.ts`). A native iPad follows the same rule by its width.
- **Keyboard on the web:** Esc works as Natrag (an inner level first, then the screen; nothing on a tab). I also fixed something I found: Tab used to go through the hidden tab's buttons underneath a pushed screen before reaching ‹ Natrag. Those hidden layers are now skipped.

**Sizes at Manja · Srednja · Veća** (measured in the web build)

| Part | Target | Text |
|---|---|---|
| Header buttons, Natrag, top-bar actions | 44 · 44 · 52 | title 17.5 · 20 · 23.5; badge 11 · 12.5 · 15 |
| Tab bar places | 46 · 52 · 61 | labels 11 · 12 · 14 |
| Club bar | 50 · 56 · 66 | 14 · 16 · 19 |
| ListRow | 49 · 56 · 66 | at least 11 |

Nothing in the frame is under 44 pt or under 11 pt at any size.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 452 | 484, `# fail 0` |
| typecheck, `CheckI18nKeys.sh --all` | clean | clean |
| iOS bundle | 1291 modules (task 46) | 1293 modules |
| `npm run build:web` | stops at the open host check (`ORDERTODO.md` › 37, item 3) | stops at exactly the same place |
| six fingerprints | — | all identical (same LAN address) |
| rehearsal | 224 / 226 (task 46) | 224 / 226: R13.6 and R13.8 fail on today's date (before the 12th), no file in `api/` changed |
| UI scripts, throwaway MySQL | 16ui 12/12 · 17ui 9/10 · 18ui 15/15 · 25ui 11/11 | identical |

17ui's one failure is the before-15:00 hour check. As extras, e2eTask05 passed 35/35. e2eTask06 passed 32/35: one check needs a `robots.txt` the stopped web build never writes, and two need the site's dev server on 5974, which wasn't running. All its frame checks passed.

I took screenshots at 393, 375, 320, 1 024 and 1 280 pt, in light and dark, at all three sizes, in Croatian and English. They cover the demo mother, trener1 and predsjednik in Klub mode, tata.kovac, offline mode and an iPhone's browser. The update-ready bar never appears on the web, so I forced it on with a temporary edit and restored the file byte for byte afterwards. To install and build the console and the site for the UI scripts, I ran `pnpm install --frozen-lockfile` in both; the lockfiles are unchanged.

**Appendix A, items 1–23** (who sees what is unchanged)
- **1–5, 7–10, 12** (spinner, maintenance, version gate, sign-out question with the unsent count, permission, pushes, links, mode guard, signed out, re-reads): unchanged. On a wide screen they show inside the column. Esc does nothing during the spinner, maintenance, the version gate and the sign-out question.
- **6** (offline): red bar with a readable OFFLINE, for everyone.
- **11** (Back's order): unchanged; Esc on the web uses the same order.
- **13–15** (tab bars of both modes, tab headers, top-bar kinds): new sizes as above. Every button opens what it did, and every testID is kept.
- **16** (ready bar): the same three lines and the same greying. Phones with over-the-air updates only.
- **17** (get-the-app bar): phone browsers only, as before.
- **18** (help links): the same three places, now as rows.
- **19** (ListRow): same API, taller rows.
- **20** (inner levels): unchanged; Esc goes up one level.
- **21** (club bar and switcher): "Klub" mode only; the switcher only with several clubs.
- **22** (web dialogs): over the whole window; Esc does nothing while one is open.
- **23** (accessibility): kept.

**Decisions for you** (also in `ORDERTODO.md` › 48)
1. The bell's Croatian wording is "nepročitano: 3", not "3 nepročitane". The latter is only correct for 2–4, and the app uses one form for every number.
2. A native iPad gets the 600 pt column too, as the task asked. Its edge swipe starts at the column's edge, not the screen's.
3. The club bar keeps its own full-width light-blue look rather than the card-style `Row`.
4. The light-mode grey tab labels are darker (#646b7a, as weAndMe did).
5. Ponovno pokreni now sits to the right of Kasnije.
6. Izbornik's title is "Izbornik" instead of "IZBORNIK", and the help's "Počinje na:" now says "Početna" / "Izbornik", matching the tab bar.

**Found, not changed here:**
- No demo account has roles in two clubs (tata.kovac is only KK Primjer's treasurer). I saw "Promijeni ›" on a throwaway database with a role added, and adjusted that phone check to explain how to set it up.
- Danas' event card has the "📋 Evidencija" button inside another button (task 50 rebuilds Danas).
- At Veća on a 375 pt phone, "Označi sve pročitanim" leaves the Obavijesti title little room (task 64).

**Docs updated:** `app/CLAUDE.md` (new section "The frame", the Tests table, webShot labels such as `@Pomoć` and `@Obavijesti, nepročitano: 3`), `docs/LAYOUT-ONE-HAND.md` §7.4, `docs/PLAN.md` §2.3–2.4, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 47" (with notes on three older checks), and `ORDERTODO.md` › 48. New files: `utils/wideLayout.ts` with its test, and `__tests__/frame.test.ts`.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 47" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
