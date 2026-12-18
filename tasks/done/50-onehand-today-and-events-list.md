---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: ff9418cc-f161-4a8c-8fb4-04dba1c7e598
---
# 50 · One-hand layout, step 5 of 21: Danas and Termini (the coach's day)

Needs: `tasks/done/49-onehand-schedule-event-rsvp.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "The calendar in the app (task 16)", "Attendance in the app (task 17)" (Danas' chip), the "Klub" mode
  bullet (task 25's `KlubTodayCards`), and task 49's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Danas and Termini" and **"The coach on the field, counted"**, §3's
  Danas and Termini lines, §6 questions 9 and 10, and Appendix A.6 (items 72–82).
- **Today, measured** (`screens/KlubTodayScreen/index.tsx` with the shared card sheet, `components/KlubTodayCards`): each
  occurrence a card (≈ 85 pt, the whole card → Termin) holding **the attendance chip "📋 Evidencija" / "📋 12 od 14" ·
  "nije poslano"** (paddingVertical 5 + 13 pt + a border ≈ 27.6 pt, a target inside a target; shown when `AttCanWrite` or
  `AttMarked`, which the API sets for today's occurrences once their day came: `ClubEventsList.sql`); "＋ Novi termin" a
  38.8 pt button above the list (`my.CanWriteAny`); KlubTodayCards' lines ≈ 31 pt (Moje grupe for C TM; Čeka vas for PR SE;
  Novac for the board, the secretary's debtor count not a target; Obveze for the board; counts only, no logged look);
  Termini's group chips 31.6 pt. Danas reads `clubList` (Mine 1) and `homeService.today`: no new call is added.
- Who: Danas every club role (the API's rows: a coach's and a team manager's groups, the board's all); each card's part only
  when the API sends it; Blagajna's tile for PR and TR (the roles `KLUB_MENU` gives Blagajna).

## What to do
1. **Danas** as §2: the answer from a pure **`utils/todayView.ts`** with its test (today's count and the next one; which tiles,
   in which order, at most 5: Evidencija per today's sheet I may take or that has marks — the chip's rule, `AttCanWrite` or
   `AttMarked` —, Sljedeći termin, Upisi, Dužnici, Blagajna, Obveze; the secretary's debtor count a `Facts` line); **the
   Evidencija tile opens the sheet at once** and carries the chip's testID `klub-event-<e>-<d>-attendance` (`e2eTask17ui`
   taps it); the week's occurrences as `Row`s (no target inside a row; the counts as the value; Otkazano and Promijenjeno in
   their tone with their words; `klub-event-<e>-<d>` kept); **＋ Novi termin** a row after the week (`klub-event-new` kept);
   **Više**: Moje grupe (each group a row → the roster), Što čeka upravu (the board: every other line of KlubTodayCards as a
   row, the console's ↗); **Što je ovo?** with the foot; a failure row.
2. **Termini** (variant `list`): the same rows for four weeks, **Grupa: Sve grupe** a row → **Koja grupa?** (`Choice`; a
   `NavScreen` member or an inner level, as §6, 29 says), ＋ Novi termin its bottom button.
3. KlubTodayCards' testIDs (`klub-today-*`) move with their lines onto the tiles and rows; `e2eTask25ui` reads them: change
   its steps where a line moved under Više.
4. **Count before and after** in the web build, as `trener1@` with today's training (§2's table): open today's sheet (1 → 1),
   open the occurrence (1 → 1), ＋ Novi termin (1 → 1), a group's roster from Danas (1 → 1 + a scroll); as `predsjednik@`: Upisi
   (1 → 1), Obveze (1 → 1); as `blagajnik@`: Dužnici (1 → 1). **A tap more on the coach's day is a bug.**

## Must not be lost
Appendix A.6 items 72–82, each with who sees it: the attendance's entry for whom the API sets `AttCanWrite` or `AttMarked`;
＋ Novi termin `CanWriteAny`; Moje grupe C TM; Čeka vas PR SE; the money's lines the board (the secretary the count only, no
target); Obveze the board; the console's lines; Termini's group filter; the foot; cancelled and changed occurrences.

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
  - the UI scripts of the step's screens, `e2eTask16ui.sh`, `e2eTask17ui.sh`, `e2eTask25ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (in "Klub" as `trener1@` (with an occurrence today: seed or make one through the API on the throwaway database), `predsjednik@`, `tajnik@`, `blagajnik@`). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 50:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 50: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 50): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 50: Jednom rukom, korak 5 od 21: Danas i Termini (<datum>.)`)
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, na dan treninga. **Danas**: gore piše koliko je danas termina; prva
  velika pločica je **Evidencija · Trening U11 · 17:00 · 0 od 14**. Tap otvara evidenciju odmah (kao prije mali „📋 Evidencija”
  u kartici).
- [ ] Ispod je pločica **Sljedeći termin**, pa tjedan: svaki termin je jedan redak (vrijeme, naslov, mjesto, ✓ · ✗ · ?); tap
  otvara Termin. U retku nema druge tipke.
- [ ] **＋ Novi termin** je redak nakon tjedna; **Više → Moje grupe** ima tvoje grupe, svaka otvara popis grupe.
- [ ] Kao `predsjednik@naterenu.test`: pločice **Upisi** i **Obveze** otvaraju svoje popise jednim tapom; **Više → Što čeka upravu**
  ima zahtjeve roditelja, izvatke i obračun (konzola ↗).
- [ ] Kao `blagajnik@naterenu.test`: pločice **Dužnici** i **Blagajna**; kao `tajnik@naterenu.test` broj dužnika je samo redak
  teksta, kao prije.
- [ ] **Izbornik → Termini**: **Grupa: Sve grupe** otvara izbor grupe; **＋ Novi termin** je velika tipka na dnu.
- [ ] U pregledniku: Danas isto; na širokom prozoru u stupcu.
- [ ] Jednom rukom, palcem (ONE-HAND-DESIGN §4): Danas — od otvaranja aplikacije do evidencije jedan tap.

## Run 2026-12-08 17:08 · DONE
- session: `ff9418cc-f161-4a8c-8fb4-04dba1c7e598` → VS Code Past Conversations ("task: 50-onehand-today-and-events-list") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume ff9418cc-f161-4a8c-8fb4-04dba1c7e598`
- log: `tasks/watch.sh 20261208-161136-50-onehand-today-and-events-list.jsonl`
- time: 3431s · cost: $16.94

I rebuilt Danas and Termini for one hand. All the required checks pass, except the same two date-dependent rehearsal checks as in tasks 46–49. I've looked at it in the web build only, not on a phone. Who sees what is unchanged, Danas makes no new API call, and it reads no medical data.

**What changed**
- **Danas**:
  - At the top it says how many trainings are on today and which is next ("Danas: 1 termin · 16:30 · Trening U9").
  - Below come up to five big tiles: **Evidencija** for each of today's trainings, then **Sljedeći termin**, then your role's counts (**Upisi**, **Dužnici**, **Blagajna** "Brzi unos", **Obveze kluba**). A sixth tile becomes a row under **Više**.
  - Evidencija opens the attendance sheet in one tap. It replaces the small "📋 Evidencija" chip, which was a button inside a button.
  - The week is a list of rows with no button inside a row, followed by **＋ Novi termin**, then **Moje grupe** (each group opens its roster).
  - The board's other lines (parents' requests, the bank statement, the last charge run, obligations) are under **Više › Što čeka upravu**.
  - The secretary's debtor count is still plain text with no tap, as before.
  - A failed load now shows **Pokušajte ponovno**.
- **Termini**: **Grupa: Sve grupe** opens a **Koja grupa?** page with big buttons, and **＋ Novi termin** is the big button at the bottom.
- The old card component (`KlubTodayCards`) is deleted. Two lines in the UI scripts changed because the elements they read moved: `e2eTask16ui` now reads the counts from the row, and `e2eTask25ui` clicks the Obveze kluba tile.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 542 | 569, `# fail 0` |
| typecheck, i18n keys | clean | clean |
| iOS bundle | — | builds |
| `build:web` | stops at the open host check (ORDERTODO §37, item 3) | same place, nowhere else |
| six fingerprints | recorded | identical (same LAN address, so coding's didn't move) |
| rehearsal | — | 224/226: R13.6 and R13.8 fail before the 12th; no API change |
| e2eTask16ui / 17ui / 25ui | 12 / 10 / 11 | 12 / 10 / 11 |
| Taps from Danas (sheet, Termin, ＋ Novi termin, a roster, Upisi, Obveze, Dužnici) | 1 each | 1 each |

I looked at the screens at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, Croatian and English, as trener1, predsjednik, tajnik and blagajnik.

**Appendix A, one by one** (who sees each is as before)
- **72:** the header and club bar are unchanged.
- **73:** Moje grupe is rows (coach, team manager).
- **74:** Upisi is a tile (president, secretary). Requests and proposals are on Što čeka upravu, opening the console.
- **75:** Dužnici is a tile (president, treasurer). The money lines are on Što čeka upravu. The secretary still sees the count only, as text.
- **76:** Obveze kluba is a tile (the board), and its full line is also on Što čeka upravu.
- **77:** ＋ Novi termin is a row on Danas and the bottom button on Termini (whoever may add events, `CanWriteAny`).
- **78:** Termini's group filter is the Grupa row and the Koja grupa? page.
- **79:** the spinner and the empty texts stay; a failure now has a retry row.
- **80:** each occurrence is one row; cancelled ones say "Otkazano: …" and changed ones "Promijenjeno vrijeme ili mjesto".
- **81:** the chip is now the Evidencija tile, with the same rule and testID; Termini shows it too.
- **82:** the foot is in Što je ovo?; pull to refresh and the live re-reads stay.

**Choices made for you** (easy to change; listed in `ORDERTODO.md` § 51):
1. A count of 0 gets no tile; its old line stays on Što čeka upravu.
2. On a day with a training the president has six tiles, so Obveze kluba becomes a row under Više. It's still one tap, after a scroll.
3. Sljedeći termin skips a training that already has an Evidencija tile, so the same training doesn't show twice.
4. Moje grupe is its own section under the week rather than inside Više.
5. Pulling down on Danas now also re-reads the role's counts (they're counts only, nothing sensitive).

**Worth knowing:** the treasurer's Danas lists no trainings, because the API treats only the president and secretary as "the board" for the calendar. That was already so and I didn't change it.

**Docs updated:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` §7.4, `docs/PLAN.md`, `docs/REHEARSAL.md` (one line), `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 50" (older checks it changes are marked "od zadatka 50"), and `ORDERTODO.md` § 51.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 50" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted (the 600 older `ntweb-*` folders are untouched).

STATUS: DONE
