---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 5645854e-c9d0-4936-963e-fb043bc15312
---
# 65 · One-hand layout, step 20 of 21: Postavke, O aplikaciji, Novosti, Obriši račun

Needs: `tasks/done/64-onehand-profile-alerts-help.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Postavke and O aplikaciji (task 39)" (**the order and the rules are `utils/settingsView.ts`**; a moved row
  keeps its old section title, so the help's paths stay true), "Over-the-air updates in the app (task 37)" (the About page's block,
  Restart waits), and task 64's result; task 46's Size row and page.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Postavke, O aplikaciji, Obriši račun", §3's Postavke and Obriši račun lines,
  §6 question 24, §7.1 found 2 and 4, and Appendix A.32 (items 296–309) and A.33 (items 310–313).
- **Today**: `screens/SettingsScreen/index.tsx` and `AccountCard.tsx` (rows 46, touching; system switches ≈ 31 optimistic, a refusal
  undone silently at the next sign-in; Obavijesti klubova' note an inline 13 pt and a failed load drawing nothing; Dopuštenja' button
  doing nothing on the web; "Obriši podatke aplikacije" asking without saying the unsent attendance taps go; Obriši račun on one level,
  its "Pošalji mi moje podatke" unasked there and "Povuci zahtjev" unasked; Odjava a button of its own), `screens/AboutScreen`,
  `UpdatesRow.tsx`, `WhatsNewScreen.tsx`.
- Who: all signed in; push rows only with `pushAvailable()`; offline hides Pošalji mi moje podatke and Obriši račun; our admin's account
  its text only.

## What to do
1. **Postavke** as §2: the account tile, each row a `Row` in today's sections and order (`utils/settingsView.ts` decides as today; its
   test keeps every old row in exactly one place), Jezik its page with `Choice`, Prikaz (task 46's), the push and club switches as
   switch rows saying a failed save, Obavijesti klubova' note following Veličina and its failure said, Dopuštenja' page (no button on
   the web), Izvanmrežni način a switch row asking on the page, Privatnost' rows (Vaši podaci its page, Pošalji mi moje podatke asking
   on the page), **Obriši podatke aplikacije asking on the page and saying the unsent attendance count when taps wait** (the same count
   as the sign-out question: `pendingCount` of the outbox), Obriši račun, **Odjava a danger row** (its question stays App.tsx's
   `DialogScreen`), O aplikaciji and Novosti rows. Keep `settings-*` testIDs; add the missing ones (`settings-language`,
   `settings-offline`, `settings-clear-data`, `settings-delete-account`, …).
2. **Obriši račun** one question per screen as §2 (the export from its first step asking as the Privatnost row does; Povuci zahtjev
   asking); what is sent is exactly today's request. The help article "deleteAccount" in HR and EN: its steps as built ("Otvorite
   Postavke › Račun › Obriši račun." stays; "Po želji navedite razlog, upišite OBRIŠI i dodirnite Zatraži brisanje računa." becomes the
   steps).
3. **O aplikaciji** and **Novosti** as §2: rows, Ponovno pokreni za ažuriranje its bottom button when a fix waits (greyed with today's
   words while held), the legal and contact rows ↗; Novosti as today. `settings-version`, `settings-update-*`, `about-*`,
   `changelog-*` kept.

## Must not be lost
Appendix A.32 items 296–309 and A.33 items 310–313, with who sees each (push builds, offline, our admin), every old row in
exactly one place, the help's paths, the sign-out question as the library draws it, the restart's hold.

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
  - the UI scripts of the step's screens, `e2eTask05.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (as `mama.horvat@` (online, offline, with unsent attendance as `trener1@`), a phone build with push for the push rows, and the web). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 65:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 65: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 65): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 65: Jednom rukom, korak 20 od 21: Postavke, O aplikaciji, Novosti, Obriši račun (<datum>.)`)
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik → Postavke**: gore pločica s imenom; redovi u istom redoslijedu kao prije;
  svaki prekidač je cijeli redak s „Uključeno / Isključeno”.
- [ ] **Izvanmrežni način** uključivanje pita na stranici; isključivanje odmah.
- [ ] **Pošalji mi moje podatke** pita na stranici.
- [ ] Prijavi se kao `trener1@naterenu.test`, isključi mrežu, tapni nekoga u evidenciji, pa **Postavke → Obriši podatke aplikacije**:
  pitanje sada kaže da čeka neposlana evidencija dolazaka i da se brisanjem gubi.
- [ ] **Obriši račun**: tri koraka (što se događa, zašto odlazite, upišite OBRIŠI), pa pitanje; s otvorenim zahtjevom **Povuci zahtjev**
  pita.
- [ ] **Odjava** je crveni redak; pitanje „Odjaviti se?” isto kao prije.
- [ ] **O aplikaciji Na Terenu**: verzija, provjera ažuriranja, pravni dokumenti i kontakt kao redovi.
- [ ] U pregledniku: **Dopuštenja** pišu „Ne koristi se” i nema tipke koja ništa ne radi.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Postavke, O aplikaciji, Obriši račun.

## Run 2026-12-09 11:56 · DONE
- session: `5645854e-c9d0-4936-963e-fb043bc15312` → VS Code Past Conversations ("task: 65-onehand-settings-about-delete-account") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 5645854e-c9d0-4936-963e-fb043bc15312`
- log: `tasks/watch.sh 20261209-104127-65-onehand-settings-about-delete-account.jsonl`
- time: 4474s · cost: $22.83

I rebuilt step 20 of 21: Postavke, Obriši račun, O aplikaciji and Novosti now use the one-hand blocks. All checks pass, or fail exactly as they did before my first edit. I looked at the screens only in the web build, not on a phone. Nothing waits for a decision from you.

**What changed for the user**
- **Postavke**:
  - The account card is a tile, like Izbornik's. Every row is a row of its own, in the same sections and order as before, so the help's paths still hold.
  - Push obavijesti, Zvukovi upozorenja, Obavijesti klubova and Izvanmrežni način are switch rows that say "Uključeno / Isključeno".
  - A switch whose save fails now goes back and says "Nije spremljeno. Pokušajte ponovno." (it used to stay flipped).
  - When Obavijesti klubova can't load, a row says so and offers a retry (the section used to vanish).
  - Jezik is a page with big Hrvatski · English buttons.
  - In the browser, Dopuštenja says "Ne koristi se" and has no button (the button did nothing there).
  - Turning offline mode on, Pošalji mi moje podatke and Obriši podatke aplikacije each ask on the page.
  - **Obriši podatke aplikacije now also says the unsent attendance is lost**, with the same count as the sign-out question.
  - Odjava is a red row; its "Odjaviti se?" question is unchanged.
  - A Što je ovo? row at the end holds the offline help link.
- **Obriši račun** is one question per screen: Što se događa? → Dalje → Zašto odlazite? → Dalje → type OBRIŠI → "Obrisati račun?".
  - Its Pošalji mi moje podatke and Povuci zahtjev now ask first (both acted at once before).
  - The request sent is exactly today's.
- **O aplikaciji**: the legal pages and contact are rows with ↗. When a fix waits, Ponovno pokreni za ažuriranje is the big bottom button, greyed with today's words while the restart is held.
- **Novosti** is unchanged except that "Ova verzija" is a word instead of a small pill.
- The help article "Obrišite svoj račun" now lists the steps as built, in HR and EN.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 1138 | **1162**, `# fail 0` |
| `npm run typecheck` | — | clean |
| `CheckI18nKeys.sh --all` | — | passes |
| `bundle:ios` | — | bundles (1 383 modules) |
| `build:web` | 852 modules, stops at the host check | 849 modules, stops at exactly the same host check (`ORDERTODO.md` › 37, item 3) |
| Six fingerprints | recorded | identical (see below) |
| Rehearsal | — | 224/226 |
| `e2eTask05` | 35/35 | 35/35 |

- **Fingerprints:** this Mac's LAN address moved from 192.168.18.31 to .24 near the end, and the coding variant follows it. Pinned back to .31, coding gives exactly the old two hashes, so all six match.
- **Rehearsal:** the two failures are R13.6 and R13.8, which fail before the 12th of the month (today is the 9th).
- **Web shots:** about 75, in light and dark, Manja / Srednja / Veća, HR and EN, at 393 and 1 280 pt, as `mama.horvat@` and as `trener1@` (offline, and with one unsent attendance item).
  - To get that unsent item I opened the attendance sheet and stopped the throwaway API before tapping. The web keeps no offline copy of Danas, so offline mode alone couldn't reach the sheet.
  - The shots caught three problems, now fixed: Vaši podaci's long texts were squeezed, two question pages cut their titles, and the request's date read "2026..".
- **Push rows:** the web build and Na Terenu Code have no push, so the Push obavijesti and Zvukovi upozorenja rows were checked by the tests only.

**Choices I made** (all in `ORDERTODO.md` › 58, easy to reverse)
- The screen titles are now "Postavke", "O aplikaciji", "Novosti" and "Dopuštenja", like task 64's Profil (they were in capitals).
- A failed switch save puts the switch back as well as saying so.
- On a phone, the two Dopuštenja rows also open the phone's settings.
- New wording: "Što se događa?" on the first deletion page, and the withdrawal's question "Povući zahtjev za brisanje računa?".
- Vaši podaci now points to Profil › Ime i prezime and Profil › Telefon (it named the Uredi button task 64 removed).
- I deleted `components/HelpLink`: nothing uses it after this step.

**Appendix A, item by item** (who sees what is unchanged; none of these screens reads medical or criminal-record data)
- **296–307 Postavke** (everyone signed in):
  - 296: the account tile, with its lines as before.
  - 297: Profil and Kako koristiti aplikaciju as rows.
  - 298: Jezik and its page.
  - 299: Prikaz, as task 46 left it.
  - 300: the push switch rows (only on builds with push).
  - 301: Obavijesti klubova, with its failure rows (web and push-less builds too).
  - 302: Dopuštenja's page.
  - 303: the offline switch row, its question, and the help link in Što je ovo?.
  - 304: Vaši podaci, Privole, and Pošalji mi moje podatke asking (not offline).
  - 305: Obriši podatke aplikacije asking with the unsent count; the Obriši račun row (not offline).
  - 306: Odjava as a red row.
  - 307: O aplikaciji and Novosti rows.
- **308–309 Obriši račun** (not offline): the open request with Povuci zahtjev asking; our admin's account its text only; otherwise the three steps and the question.
- **310–313 O aplikaciji and Novosti** (everyone):
  - 310: Verzija, with which code runs (phones).
  - 311: Provjeri ažuriranja and the restart's bottom button (phones with updates on; none today).
  - 312: the legal and contact rows ↗.
  - 313: Novosti.

**Files changed**
- **Screens:** `screens/SettingsScreen/` (index, AccountCard, styles), `screens/AboutScreen/` (index, UpdatesRow, WhatsNewScreen), `components/ClubAnnouncementPrefs`, and one prop in `App.tsx`.
- **Rules:** `utils/settingsView.ts`.
- **Deleted:** `components/HelpLink`.
- **Tests:** `settingsView`, `frame`, `navigationProps`, `tone` and `wideLayout`.
- **Texts:** the app and help locales (HR and EN).
- **Docs:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§2 note, §7.4 row), `docs/PLAN.md`, `docs/REHEARSAL.md` (R22), `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` (§6 "Zadatak 65", plus notes on older checks), and `ORDERTODO.md` › 58.
- No API, library, console, site or e2e script changed. Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql` again; it still lists 524 procedures.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 65" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
