---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: cc555d0a-ef35-497d-a77a-466b3060ef38
---
# 46 · One-hand layout, step 1 of 21: the building blocks and the Size setting

Needs: nothing new. Tasks 01–45 are in `tasks/done/`. This is the first step of the redesign.

## Context
- Na Terenu's app, `app/src/naTerenuApp/` (Expo 57, React Native, also built for the web), both modes ("Moje" and "Klub").
  Read `CLAUDE.md` and `app/CLAUDE.md` first: "The app (naTerenuApp, task 05)", "Tests", "Looking at a screen:
  `bin/webShot.mjs`", "Postavke and O aplikaciji", "Navigation: only AppContent moves", "Add a screen", "The stack", "i18n".
- The one-hand layout was decided on 2026-11-29 without a mockup (the owner: "straight to tasks"): `docs/LAYOUT-ONE-HAND.md`.
  Read its §7 first: 7.1 (decided; found 5, 6 and 7 touch this step; chosen: the blocks in the app, `BottomButton`'s
  `inCard`, DateStep and TimeStep), **7.2 the Size setting**, **7.3 the rules for every step**, 7.4 the order. Then §2's
  opening (the page's shape, the shared rules) and "What is this?", §6 questions 25, 27, 29 and 30, and Appendix A items
  296–300 (Postavke' top, Prikaz, Obavijesti). The rules for every app: `~/_mycode/_docs/ONE-HAND-DESIGN.md`, R3, R4, R5, R7, R9, R10, R11, R12 and §3.
- Tasks 46–66 build the layout in this order, and each leaves the app working on a phone and on the web. **No screen is
  rebuilt yet**: this step makes the parts every later step uses, turns Veličina teksta into Veličina, darkens the word
  colours and lifts the shared small texts.
- **The model is weAndMe's task 51**, because Na Terenu's app is weAndMe's port (read only: never change anything in
  `~/_mycode/weAndMe`):
  - `~/_mycode/weAndMe/tasks/done/51-onehand-building-blocks-and-size.md`, its text and its result (what was really built,
    and why: the `FONT_SCALES` comment line other repos' tests read, the Stepper that never moves a value the wrong way, the
    blue words, the date and time steps);
  - its files in `~/_mycode/weAndMe/app/src/weAndMeApp/`: `stylesheets/sizes.ts` and its test, `hooks/useSizes.ts`,
    `components/{Tile,Row,BottomButton,RoundButton,Segment,Stepper,DateStep,TimeStep,Choice,MoreGroup,Facts,WhatIsRow,Ask,Page}/`,
    `utils/{tone,stepper,dateStep,whatIsView}.ts` with their tests in `utils/__tests__/`, `screens/SizeScreen/`,
    `screens/WhatIsScreen/`, and how its `providers/ThemeProvider.tsx` takes `FONT_SCALES` from `stylesheets/sizes.ts`;
  - `PageAnswer` is TempoLab's (`~/_mycode/tempoLab/app/src/tempoLabApp/components/PageAnswer/`, its task 111), read only;
  - Moja Runda's task 43 (`~/_mycode/mojaRunda/tasks/todo/43-onehand-building-blocks-and-size.md`, or in `done/`) ports the
    same into Na Terenu's parent port, with `BottomButton`'s `inCard` placement: read it for the shape of the port, read
    only.
- **What is here** (checked 2026-11-29):
  - **Two languages**: the blocks' words (Više, Što je ovo?, Uključeno, Isključeno, Odustani, Dalje, Spremi, the Size page)
    go in `app/src/assets/i18n/app/{HR,EN}.json` (namespace `app`); never the shared `assets/i18n/{HR,EN}.json` (the console
    and the site read it).
  - **Text size exists, saved on the account**: `FONT_SCALES` 0.88 · 1 · 1.18 in `providers/ThemeProvider.tsx` (line 23),
    `FontSizeID` in `stores/useUserSettingsStore.ts` (default 1, persisted as `user-settings`, reset to 1 by
    `clearSettings` at a sign-out), saved by `services/settingsService.ts` `saveFontSize` (`PUT
    /api/v1/user/settings/me/font-size`), read back at every sign-in and start. Postavke draws it in
    `screens/SettingsScreen/index.tsx` `case 'textSize'` (≈ lines 492–511) as three ≈ 37.5 pt buttons under Tema (`case
    'theme'`, the same look); `utils/settingsView.ts` has the row `textSize` in the `display` section. Postavke opens only
    signed in. Keep the storage, the route, the reset and the factors (§7.2; §6, 27).
  - **`errorcode.115664`** ("Veličina teksta mora biti mala, normalna ili velika.") is the API's registry text and never
    shows: it stays (§6, 30).
  - **The palette** (`stylesheets/shared.ts`) is the library's `ThemeColors` (56 names) with weAndMe's values **before** its
    task 51: light `warning` #e65100, `notice` #f57f17, `accentOrange` #c2610a, `primaryBright` #2f7ff7, `primary` #1565c0;
    dark `primary` #2563eb, `primaryBright` #7aabff. `stylesheets/__tests__/shared.test.ts` holds every value to
    `palettesBefore.json` (never edited); a colour changed on purpose goes in the test's `CHANGED`, in the same change.
  - **The shared small texts** under 12.5 pt (under 11 at Manja): `screens/ChildrenScreen/styles.ts` (`fieldLabel` 12,
    `fieldHint` 12, `footnote` 12; used by 23 screens and components), `screens/MessagesScreen/styles.ts` (`hint`,
    `sectionTitle`, `fieldLabel`, `cardMeta`, `sheetTitle`, `typing`, `systemText`, `senderName`, `quoteName`, `adminTag`,
    `badgeText` 12; `bubbleTime` 10, `tick` 11, `dayLineText` 11, `pollVoters` 11; used by 10 screens),
    `components/ListRow` (`cellMuted` 12), `screens/HomeScreen/styles.ts` (one 12). The header and the tab bar are task 47's.
  - **No ⓘ, no formulas.** Na Terenu's explanations are lead texts, hints and footnotes (i18n keys) and three `HelpLink`s to
    four help articles (`assets/helpContent.ts`, `HelpArticleID`: children, klubMode, offline, deleteAccount).
  - **Dates and times are typed today** (the event form, the medical exam, the coach's proposal): weAndMe's `DateStep`,
    `TimeStep` and `utils/dateStep.ts` are ported now so task 53 can use them.
  - Screens and components are folders (`screens/<Name>Screen/index.tsx`, `components/<Name>/index.tsx`). `NavScreen` is in
    `stores/useAppNavigationStore.ts`; `PUBLIC_SCREENS` (today only `signup`) says what opens signed out;
    `stores/__tests__/navigationProps.test.ts` counts the screens and reads `App.tsx`'s `renderNavScreen` (no `default`).

## What to do
1. **The sizes**, a pure module `stylesheets/sizes.ts` (no React Native: it runs under Node), weAndMe's: tile 76, row 56,
   bottom button 50, round button 44, segment 44, choice 58, stepper 50, tab place 52; gap 10; a tile's value 24 bold, a
   page's 32; body and row titles 16, a second line 15, a tile's label 13 semibold upper case, the tab labels 12, the tab
   icons 24; the question 23, a Choice's label 17, a Stepper's value 28.
   - `FONT_SCALES` moves here with `SizeStep`, `toSizeStep` (anything but 0, 1, 2 is Srednja) and `fontScaleOf`;
     `providers/ThemeProvider.tsx` imports and re-exports it, so nothing that imports it from the provider breaks. Grep the
     other repos' tests for a line read from Na Terenu's provider (`grep -rn "naTerenuApp/providers/ThemeProvider"
     ~/_mycode/*/app/src/*/__tests__ ~/_mycode/*/app/src/*/stylesheets/__tests__`); if one reads it, keep that line as a
     comment as weAndMe kept its own, with a test that holds the comment equal to the values.
   - `sizesAt(factor)`, `heightAt`, `gapAt`, `fontAt` with the floors of §7.2 (44 pt for every target, 11 pt for text),
     `headerRoundAt(factor, width)` and `tabBarHeightAt`, as weAndMe's.
   - Its test `stylesheets/__tests__/sizes.test.ts`: R4's table at 1; the floors at 0.88 and 1.18; §7.2's table (a tile 67 ·
     76 · 90, a row 49 · 56 · 66, the bottom button 44 · 50 · 59, a round button and a segment 44 · 44 · 52, a Choice 51 · 58
     · 68, a Stepper 44 · 50 · 59, a tab place 46 · 52 · 61); `toSizeStep` on 0, 1, 2, undefined, 3, '1'.
   - `hooks/useSizes.ts` gives them at `useTheme().fontScale`.
2. **The building blocks**, one folder each in `components/`, ported from weAndMe's with its props: **Tile** (a label, one
   value, at most one line, an optional slot that takes no touch, a tone with its word; the tones `good`, `warn`, `bad`, and
   the whole-tile `alert` and `notice`; full or half width; a stripe colour for a person, always with the person's name in
   the tile's words; one target; a busy and a disabled look, for a tile that does something); **Row** (title, second line,
   a value, a chevron, ↗ for a link out, a `danger` look, a `chosen` state, **the switch kind** `toggle={{ on, onChange }}`
   where the whole row toggles and the value says "Uključeno" / "Isključeno"); **BottomButton** (primary, secondary,
   danger; two side by side; busy, off with its reason above it; above the home indicator, the tab bar and the keyboard)
   **with a placement `inCard`**: the same height, looks and pair rule, drawn in the flow of a tile or a card instead of the
   page's bottom (Početna's and Raspored's Dolazim · Ne dolazim, the attendance sheet's statuses; as Moja Runda's task 43);
   **RoundButton** (44 pt, a glyph or a spinner, a badge with its count in words); **Segment** (2 or 3 parts only, typed as
   a tuple, 44 pt, 16 pt words, `selected`); **Stepper** (`utils/stepper.ts` with weAndMe's rules: min, max, step, an
   off-grid value kept until − or + moves it, never the wrong way); **DateStep** and **TimeStep** (`utils/dateStep.ts`,
   weAndMe's: ± a day with "Danas" / "Sutra" / the date in words, ± 15 min, the month's end handled); **Choice**;
   **MoreGroup** (the label "Više" / "More"); **Facts**; **PageAnswer** (TempoLab's: the large value or word, one line, an
   optional tone); **WhatIsRow** and **screens/WhatIsScreen** (`utils/whatIsView.ts`: a page's texts as i18n keys with
   their variables, in order, each once, plus `HelpArticleID`s; with no text and one article the row opens the article; a
   `NavScreen` member `whatIs` with small JSON-safe params (the page's id), a `case` in `renderNavScreen`, `onOpenWhatIs`
   from AppContent, the article opening through AppContent's `onOpenHelp`; on `PUBLIC_SCREENS`, because the sign-up form
   has one); **Ask** (weAndMe's: a page's content turns into the question, what happens, and two big buttons, the action in
   its danger look; a component, not a `NavScreen` member, because a callback cannot travel in JSON params; VoiceOver's Z,
   Android back, the swipe and Esc are its Odustani); **Page** (a page's frame: the scrolling content with an optional pull
   to refresh, and a fixed bottom area for its BottomButtons above the home indicator, the tab bar and the keyboard).
   - Fonts in the blocks' `makeStyles` at their Srednja sizes (`useThemedStyles` scales them); heights and gaps from
     `useSizes()`; **never scale a font twice**; a text that must stay ≥ 11 pt at Manja takes its size from the sizes
     module outside `makeStyles`.
   - No block animates unless it reads `reduceMotion()` (`__tests__/accessibility.test.ts`). Each block is one target with
     an `accessibilityRole` and one label VoiceOver reads as one.
   - No page uses them yet: try them once from a scratch row in the web build, then take the scratch row out.
3. **The word colours** (R10; §7.1, found 7): port weAndMe's task 51 point 3 exactly, because the values are the same here:
   light `warning` #e65100 → #a33c00 (`warningFill` stays #e65100), `notice` #f57f17 → #965500, `accentOrange` #c2610a →
   #9c4f09; the blue words as weAndMe decided (where `primary` / `primaryBright` are words, the light words take `primary`
   and the dark ones `primaryBright`; a fill keeps its value; no name added or removed). First grep where each is used for
   words and where as a fill ("Klub" mode's tab bar and the Klub card on Početna are `primary` fills with white words: they
   stay); say in the result what changed where. `utils/tone.ts` and its test check every tone's words at 4.5 : 1 or more on
   what they are drawn on, in light and dark. **The slip's barcode keeps its fixed black on white.**
4. **The small shared texts**: in the sheets named in Context, every text under 12.5 pt gets 12.5, so it stays ≥ 11 at Manja
   (myMails' task 12 and Moja Runda's 43 did the same); list them in the result. The rebuilt screens drop most of them later;
   task 66 checks none is left under the floor.
5. **The Size setting**, as `docs/LAYOUT-ONE-HAND.md` §7.2:
   - Postavke › Prikaz keeps Tema, now a `Segment` (three parts, 44 pt), and draws **Veličina** in place of the three
     buttons: a `Row` (`app:settings.textSize`) with the step as its value, opening `screens/SizeScreen/` (a `NavScreen`
     member `size`, `onOpenSize` from AppContent to `SettingsScreen`).
   - SizeScreen asks "Koliko veliko?" (EN "How big?") with three `Choice` buttons Manja · Srednja · Veća (EN Small · Medium ·
     Large); a tap does what the buttons did: `setSingleSetting('FontSizeID', id)` and `saveFontSize(id)`; one line under
     them (it changes the text, the tiles, the rows and the buttons of the whole app; Srednja is the default; the phone's
     own text size adds to it). Offline the phone keeps the step and the save is refused quietly as today: say what the page
     shows then.
   - The words: `settings.textSize` "Veličina" / "Size", `textSmall` "Manja" / "Small", `textNormal` "Srednja" / "Medium",
     `textLarge` "Veća" / "Large"; new keys for the question, the line, "Više", "Što je ovo?", "Uključeno", "Isključeno",
     "Dalje" (reuse a key that says exactly that). `errorcode.115664` stays (§6, 30).
   - `utils/settingsView.ts` keeps the row in the `display` section (the section titles are the help's paths); its test
     follows, every old row still in exactly one place.
   - No help article names "Veličina teksta" today (checked 2026-11-29); if one does by then, it says "Veličina", in both
     languages.
   - If `app/bin/CheckI18nCodeKeys.sh` takes a route or a storage key for a text key, add it to its `ALLOW` with a comment.
   - **List the parts whose sizes do not follow the factor** (inline `fontSize` / `height` in screens' JSX — the decision's
     and the announcement's 16 pt text, `components/ChatLinks.tsx`' plain sheet, the chat avatars, the rows' 20 pt leading
     emoji, `ClubAnnouncementPrefs`' 13 pt note, `CodeScanner`'s sheet, the Moji klubovi join field, the red text buttons
     with no `fontSize` —, the slip's barcode, the scanner's frame, the library's forms' heights, iOS's alerts and sheets),
     each with the step that rebuilds it; make none of them follow it here.
6. **The docs of the code:** `app/CLAUDE.md` gets a section on the one-hand blocks and the sizes (where they are, the floors,
   "never scale a font twice", the switch row, `inCard`, Ask, What is this?, DateStep and TimeStep, the blocks stay in the
   app, what does not follow the factor), the two new screens in the tree, the new tests in the "Tests" table, and "Veličina"
   where it names the setting ("Postavke and O aplikaciji"). `docs/PLAN.md` §8 gets decision 14 of 2026-11-29 (the one-hand
   redesign, no mockup, its source `docs/LAYOUT-ONE-HAND.md` §6 and §7) and §2.3's Settings line says "size".

## Must not be lost
Appendix A item 299 (Tema and Veličina teksta: the three steps, applied at once, saved on the account, kept after a
restart, back at the next sign-in, Srednja again after a sign-out) and the Postavke rows around it (296–298, 300). Nothing else of
Postavke changes in this step. Who sees it: anyone signed in, as today (Postavke opens only signed in).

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
- The blocks exist, with tests where they hold logic (`sizes`, `tone`, `stepper`, `dateStep`, `whatIsView`); the sizes test
  passes at the three factors.
- Postavke › Prikaz › Veličina switches the whole app's text at once, kept after a restart, saved on the account (a second
  sign-in brings it back), Srednja after a sign-out.
- Every tone's words read at 4.5 : 1 or more, in light and dark.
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
  - the UI scripts of the step's screens, `e2eTask05.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (signed in as the demo mother `mama.horvat@naterenu.test` and as `trener1@naterenu.test` in "Klub"). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 46:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 46: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 46): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 46: Jednom rukom, korak 1 od 21: gradivni blokovi i Veličina (<datum>.)`)
Novo je samo JavaScript: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje).
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik** → **Postavke** → **Prikaz**: **Tema** su tri dijela visine
  prsta (Sustav · Svijetlo · Tamno); ispod je redak **Veličina** s vrijednošću **Srednja**. Tapni ga: otvori se **Koliko
  veliko?** s tri velike tipke **Manja · Srednja · Veća** i rečenicom ispod njih.
- [ ] **Veća**: tekst cijele aplikacije odmah naraste (Postavke, pa **Početna**, **Raspored**, **Poruke**). **Manja**: odmah se
  smanji, ništa nije odrezano. Vrati **Srednja**.
- [ ] Zatvori aplikaciju do kraja i otvori je: veličina ostaje. Odjavi se i prijavi istim računom: veličina je ona koju si
  odabrao (sprema se na računu). Nakon odjave obrazac za prijavu je opet **Srednja**.
- [ ] Narančaste riječi (npr. „Promijenjeno vrijeme ili mjesto” na terminu, „⚠ Ažurirajte uskoro”) tamnije su i dobro se
  čitaju na bijelom; u načinu **Klub** (`trener1@naterenu.test`) donja traka i dalje je plava s bijelim slovima.
- [ ] Najveći tekst na iPhoneu (**Postavke › Pristupačnost › Zaslon i veličina teksta › Veći tekst**) uz **Veća**: na stranici
  Koliko veliko? ništa nije odrezano. Tamni način: čitljivo.
- [ ] U pregledniku (`npm run web`, http://localhost:8095, prijavljen): **Postavke › Prikaz › Veličina** radi jednako i ostaje
  nakon osvježavanja stranice.
- [ ] Jednom rukom, samo palcem (ONE-HAND-DESIGN §4): stranica Koliko veliko?.

## Run 2026-12-08 09:56 · DONE
- session: `cc555d0a-ef35-497d-a77a-466b3060ef38` → VS Code Past Conversations ("task: 46-onehand-building-blocks-and-size") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume cc555d0a-ef35-497d-a77a-466b3060ef38`
- log: `tasks/watch.sh 20261208-084102-46-onehand-building-blocks-and-size.jsonl`
- time: 4513s · cost: $28.29

Task 46 is built and checked in the web build, but not yet on a phone. One required check fell short: the rehearsal passed 224 of 226, not 226. The two failures come from today's date, not from this task.

**Why the rehearsal failed:** R13.6 and R13.8 test a fee reminder that is only due a week after the 15th. The rehearsal checks it "as of today + 10 days", so before about the 12th of a month it can't pass yet. Nothing in `api/` changed. The last recorded full pass was on 20 November.

**What changed for the user**
- **Postavke › Prikaz:** Tema is now one bar with three parts (Sustav · Svijetlo · Tamno). Veličina teksta's three small buttons are replaced by a **Veličina** row, which opens "Koliko veliko?" with three big buttons, **Manja · Srednja · Veća**, and one line of text under them.
  - A tap works as before: the whole app resizes at once and the choice is saved on the account. It comes back at the next sign-in, and after a sign-out it is Srednja again. I checked all three in the web build.
  - Offline, the phone switches at once and nothing is said; the account keeps the old size until a save gets through.
- **Darker words:** light-theme orange warning words are darker (#e65100 → #a33c00, with weAndMe's two other darker shades). The orange stripe and border that are fills keep their colour.
- **Blue words:** 40 styles in 26 files now use one link colour that reads well in light and dark. "Klub" mode's tab bar and the Klub card stay blue with white words.
- **Small shared text:** 21 styles in Moja djeca, the forms, Poruke and lists went from 10–12 pt up to 12.5.

**Built for the later steps (no screen uses most of them yet):** 15 building blocks in `components/` (Tile, Row with a switch kind, BottomButton with `inCard`, Stepper, DateStep, TimeStep, Ask, Page and the rest), `stylesheets/sizes.ts`, and the Što je ovo? screen. I tried every block once from a temporary gallery on Postavke and took it out again.

**Checks**

| Check | Result |
|---|---|
| `npm test` | 394 → 452 tests, `# fail 0` |
| `npm run typecheck` | clean |
| `CheckI18nKeys.sh --all` | passes |
| iOS bundle | builds (1291 modules); output folder deleted |
| `npm run build:web` | exports, then stops at the same open host check as before (`ORDERTODO.md` › 37, item 3), nowhere else |
| Six fingerprints | all identical before and after (the Mac's LAN address didn't change) |
| `e2eTask05` on a throwaway MySQL | 35 / 35, before and after |
| Rehearsal | 224 / 226 (the two date failures above) |

The web shots were taken on throwaway databases as the demo mother and as `trener1` in "Klub" mode: 393 and 1280 pt, light and dark, all three sizes, Croatian and English. I deleted the shots with the rest of `/tmp`.

**Appendix A**
- **296–298** (the account card, Profil and Kako, Jezik): unchanged, in the same places.
- **299** (Tema and Veličina teksta): Tema is now the three-part bar and Veličina the row with its page described above; nothing else of 299 changed.
- **300** (Obavijesti): unchanged, still only on phones with push.

Postavke still opens only when signed in, so everyone who saw these before sees them now.

**Choices I made — say if you want any changed before task 47 runs** (also in `ORDERTODO.md` › 47)
1. The blue-word fix covers the whole app now, as weAndMe did, rather than waiting for each screen's own step.
2. DateStep and TimeStep also have the shapes the event form in §2 asks for: one − 1 dan / + 1 dan stepper showing "Danas" / "Sutra" / the date in words, and one time stepper in 15-minute steps.
3. Što je ovo? works signed out (the sign-up form will have one). A help article opened from it signed out still waits for a sign-in, as help always has.
4. Tema stays a bar on the Postavke page rather than a page of its own.

**Also worth knowing**
- I listed every part that doesn't follow Veličina yet, each with the step that rebuilds it, in `app/CLAUDE.md` and `CHANGELOG.md`.
- To run the API locally I had to `pnpm install` and `npm run build` in `api/` (`node_modules` and `dist/` were missing).
- The test databases' procedure load rewrote `api/mysql/db/dropAllProcedures.sql`; it lists the same 524 procedures as before.

**Docs updated:** `app/CLAUDE.md`, `docs/PLAN.md` (decision 14 and the Settings line), `docs/LAYOUT-ONE-HAND.md` §7.4, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 (with notes on three older checks), and `ORDERTODO.md` › 47.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 46" on Na Terenu Code from Metro; no new build is needed.

STATUS: DONE
