---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 66b51eed-af6d-4a04-b845-07ca5e78bb93
---
# 49 · One-hand layout, step 4 of 21: Raspored, Termin and the RSVP

Needs: `tasks/done/48-onehand-home-and-menu.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "The calendar in the app (task 16)", "Medical certificates in the app (task 20)" (the RSVP list's dot:
  read once per opening, a logged look), and task 48's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Raspored and Termin" and "The coach on the field, counted" (its cancel
  row), §3's Raspored and Termin lines, §6 questions 7 and 8, §7.1 found 2, 3 and 4, and Appendix A.4 (items 50–59) and A.5
  (items 60–71).
- **Today**: `screens/ScheduleScreen` (Tjedan | Popis 27.6 pt touching, ‹ › ≈ 31 × 25, a hidden "Ovaj tjedan" button, a first
  failed read spinning forever), `components/EventCard` (the person's colour as a stripe, the name pill only with Svi),
  `components/RsvpButtons` (28.8 / 34.8 pt, 8 apart; the reason box with 24.4 pt chips that replace the text), and
  `screens/EventScreen` (the header's "Uredi"; the staff's list with 28.8 pt answer-for buttons; Otkaži termin's inline form
  whose label is `t('events.cancelReason')`, an object in the locales, so i18next prints "returned an object"; Vrati termin
  unasked; Obriši termin a 17 pt text; "Odgovorite do" after the deadline). `utils/events.ts` holds the words
  (`NO_REASON_KEYS`, `CANCEL_REASON_KEYS`, `personColor`).
- Who: Raspored everyone in "Moje" (P, H, PL, M: the API's rows); Termin any club role of the club and the adults of a member
  on its list (117702 otherwise); `my.CanWrite` (Uredi, Otkaži, Vrati, Obriši), `my.CanSeeReplies` (the list), `my.CanAnswer`
  / `CanAnswerStaff` (the buttons) are the API's (`EventGet.sql`, `EventsMine.sql`).

## What to do
1. **Raspored** as §2: Za koga (the same as Početna's), Tjedan · Popis a `Segment`, ‹ · Ovaj tjedan · › three 44 pt targets,
   the days, each occurrence the rebuilt `EventCard` (its head one ≥ 56 pt target → Termin; the person's name always in words
   with its colour; the answer line; **Dolazim · Ne dolazim** as `inCard` bottom buttons), the failure rows (first read, an
   out-of-window week), Što je ovo?. Keep `schedule-*` and `event-<E>-<D>-<M>…` testIDs (`e2eTask16ui`).
2. **RsvpButtons** (used by Početna, Raspored, Termin, ChildOverview): 50 pt, 10 apart; **Zašto ne dolazi?** becomes a page
   (an inner level of the screen it is on): the question, Bolest · Škola · Putujemo as `Choice` buttons that send at once,
   **Drugi razlog** typed, **Pošalji: ne dolazi** at the bottom; only when the event asks a reason, as today; the API's
   refusal as the page's notice. A rule module `utils/rsvpView.ts` with its test (when the buttons show, when a reason is
   asked, what the answer line says, before and after the deadline).
3. **Termin** as §2: the answer and `Facts` ("Rok za odgovor je prošao" after the deadline), Dolazi li? per member, Sljedeći
   termini (opened without a day), the staff's **Tko dolazi** tile → its page (the three groups as rows, the 🩺 dot with its
   word, read once per opening exactly as today, the answer-for buttons at 50 pt), **Evidencija dolazaka** a tile, **Više**
   (writers): Uredi termin, Otkaži termin, Vrati termin (asking on the page), Obriši termin (asking with today's words, naming
   the series when it is one). **Otkaži termin** one question per screen: Zašto? (the three quick reasons as `Choice`, Drugi
   razlog typed) → the question on the page with the series' scope as a summary row (Samo ovaj termin preselected, as today)
   and **Odustani · Otkaži i obavijesti**; opened without a day it says it cancels the whole series. The label's i18next bug
   goes with the form. Keep `event-*` testIDs (`event-cancel`, `event-cancel-scope-one`, `event-cancel-reason`,
   `event-cancel-ok`, `event-done`, `event-cancelled` are `e2eTask16ui`'s: move them with their elements and change the
   script's steps to the new order where it must).
4. Count before and after (§2's table): Dolazim from Raspored (today 1), Ne dolazim with a reason (today 3 → 2), cancel today's
   training for rain as `trener1@` from Danas (today 4 → 4). None may take a tap more.

## Must not be lost
Appendix A.4 items 50–59 and A.5 items 60–71, each with who sees it: Raspored's rows the API's; the reason only where the
event asks; the staff's list `CanSeeReplies`; the answer-for `CanAnswerStaff`; Uredi, Otkaži, Vrati, Obriši `CanWrite` (never
the treasurer); the medical dots read once per opening (a logged look), none more; a series' scope; the told count.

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
  - the UI scripts of the step's screens, `e2eTask16ui.sh`, `e2eTask20ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (as `mama.horvat@`, `baka.horvat@`, `dino.maric@`, and `trener1@` and `tajnik@` in "Klub"). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 49:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 49: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 49): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 49: Jednom rukom, korak 4 od 21: Raspored, Termin i javljanje dolaska (<datum>.)`)
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Raspored**: **Tjedan · Popis** je veliki dvodijelni prekidač; **‹ Ovaj
  tjedan ›** su velike tipke. Svaki termin ima ime djeteta riječima i boju; ispod su **Dolazim** i **Ne dolazim** kao velike tipke.
- [ ] Na terminu koji traži razlog tapni **Ne dolazim**: otvori se **Zašto ne dolazi?** s tipkama **Bolest · Škola · Putujemo**;
  tap na **Bolest** odmah šalje i vraća na Raspored („Ne dolazi: Bolest”). **Drugi razlog** traži da upišeš razlog.
- [ ] Termin bez razloga: **Ne dolazim** šalje odmah, kao prije.
- [ ] Tap na glavu termina otvara **Termin**: gore naslov i vrijeme, ispod **Dolazi li?** s Lukom i tipkama. Nakon roka piše „Rok
  za odgovor je prošao”.
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, otvori današnji trening: pločica **Tko dolazi** otvara popis (bez
  odgovora, ne dolaze, dolaze) s 🩺 i riječju; tipke za odgovor u ime igrača su velike.
- [ ] **Više → Otkaži termin**: **Zašto?** s tipkama **Kiša · Teren pod vodom · Trener je spriječen**; tap na **Kiša** otvara pitanje
  „Otkazati Trening U11 …?” s **Odustani · Otkaži i obavijesti**. Odustani, pa ponovi i otkaži: roditelji dobiju obavijest.
- [ ] **Više → Vrati termin** sada pita prije nego što vrati termin i obavijesti sve.
- [ ] U pregledniku: Raspored i Termin isto; Esc vraća s pitanja na Termin.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Raspored, Termin, Zašto ne dolazi?, Otkaži termin.

## Run 2026-12-08 16:11 · DONE
- session: `66b51eed-af6d-4a04-b845-07ca5e78bb93` → VS Code Past Conversations ("task: 49-onehand-schedule-event-rsvp") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 66b51eed-af6d-4a04-b845-07ca5e78bb93`
- log: `tasks/watch.sh 20261208-143215-49-onehand-schedule-event-rsvp.jsonl`
- time: 5950s · cost: $27

I rebuilt Raspored, Termin and Dolazim · Ne dolazim for one hand. All the required checks pass, except two rehearsal checks that fail on today's date, as in tasks 46–48. It has been looked at in the web build only, not on a phone. Who sees what is unchanged, and Termin's medical dots are read exactly as before: once when Termin opens, never on a socket event.

**What changed**
- **Raspored:** Tjedan · Popis and the week buttons (‹ · Ovaj tjedan · ›) are now big buttons. Each training is a tile with the child's name next to their colour, always, and big **Dolazim · Ne dolazim** under it. If the first load fails, or a later week can't be read, it now says so with a "Pokušajte ponovno" row (before, the spinner never stopped).
- **Zašto ne dolazi?** is its own page wherever the buttons are (Početna, Raspored, Termin, the child's page). Bolest · Škola · Putujemo send at once; Drugi razlog is typed. It only appears when the training asks for a reason, as before.
- **Termin:** the facts are a list, and after the deadline it says "Rok za odgovor je prošao". Dolazi li? shows your children with the buttons.
  - Staff open the reply list from a **Tko dolazi** tile. The 🩺 dot now has its word, and the answer-for buttons are big.
  - The attendance sheet is a tile.
  - Uredi, Otkaži, Vrati and Obriši are under **Više**. Cancelling asks Zašto?, then asks "Otkazati …?" on the page, with the series choice.
- **Fixed:** the "returned an object" text in the cancel form; Vrati termin acting without asking; cancelling a whole series without saying so; Obriši not saying it deletes a series; "Odgovorite do" shown after the deadline.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 515 | 542, `# fail 0` |
| typecheck, i18n keys | clean | clean |
| iOS bundle | — | builds (1 311 modules) |
| `build:web` | stops at the open host check (ORDERTODO §37, item 3) | same place, nowhere else |
| six fingerprints | recorded | identical (same LAN address, so coding's didn't move) |
| rehearsal | — | 224/226: R13.6 and R13.8 fail before the 12th; nothing in the API changed |
| e2eTask16ui / 20ui / 25ui | 12 / 10 / 11 | 12 / 10 / 11 |
| Dolazim from Raspored | 1 tap | 1 |
| Ne dolazim with a reason | 3 taps | 2 |
| trener1 cancels a training for rain from Danas | 4 taps | 4 |

The cancel was counted on Thursday's training, not today's, because the screenshot tool taps the last match on the page. It's the same path.

I looked at the screens at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, Croatian and English, as mama, baka, dino, trener1 and tajnik.

**Appendix A, one by one** (who sees each is as before)
- **50:** the header stays; the row of people is now Za koga, the same as Početna's (everyone in Moje).
- **51:** Tjedan · Popis is a big switch; ‹ › are 44 pt buttons; "Ovaj tjedan" shows the week, with a button to jump back to it.
- **52–53:** the day headings stay; the "no events" sentence moved to Što je ovo?; Popis keeps its empty text.
- **54–55:** both failures say so with a retry row; pull to refresh and the automatic re-reads stay.
- **56:** the occurrence card is a tile with the name always shown, "Otkazano" in red, and the answer line.
- **57–58:** the buttons are 50 pt; the reason box is now the Zašto ne dolazi? page (only when the training asks).
- **59:** tap counts are above.
- **60:** "Uredi" moved to Više › Uredi termin (writers only, never the treasurer).
- **61:** a failed load has a retry row; a failed action shows its error on its own page.
- **62:** the event card became the answer at the top plus the list of facts; "this event doesn't ask who's coming" moved to Što je ovo?.
- **63–64:** Dolazi li? and Sljedeći termini, with the new cards.
- **65–66:** the reply list is behind the Tko dolazi tile (CanSeeReplies); answer-for buttons for CanAnswerStaff.
- **67:** the attendance sheet tile; "opens on the day" moved to Što je ovo?, and no longer shows on a cancelled training.
- **68–70:** Otkaži, Vrati and Obriši are under Više and each asks on the page (CanWrite).
- **71:** e2eTask16ui step 4 changed to the new order (its only line in `api/` I touched).

**Choices made for you** (easy to change; listed in `ORDERTODO.md` § 50):
1. Drugi razlog is a typed field on the same page, not a separate step.
2. On Zašto? (cancelling), a typed reason goes on with a **Dalje** button.
3. On the cancel question, **Odustani** goes all the way back to Termin; ‹ Natrag goes back one step.
4. Staff's answer-for buttons say "Dolazi · Ne dolazi" (the layout doc's words) instead of "Dolazim · Ne dolazim".
5. Vrati termin's question is new text, because the old action never asked.

**Worth knowing:**
- The rehearsal rebuilds the API while it runs, which broke a UI-script run I had started beside it. The rerun on its own passed.
- Danas' cards still trip a button-inside-a-button error in dev builds. That's task 50's screen.

**Docs updated:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` §7.4, `docs/PLAN.md` (§2.3, §4.7), `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 49" (older checks it changes are marked "od zadatka 49"), `ORDERTODO.md` § 50. `docs/REHEARSAL.md` needed no change.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 49" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running. My `/tmp` files are deleted; 600 older `ntweb-*` folders from earlier days' runs are still there.

STATUS: DONE
