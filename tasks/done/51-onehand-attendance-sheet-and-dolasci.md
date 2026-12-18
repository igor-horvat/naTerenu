---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 66938f04-64f4-4b97-8dd3-1486068c4d99
---
# 51 · One-hand layout, step 6 of 21: the attendance sheet and Dolasci (the field)

Needs: `tasks/done/50-onehand-today-and-events-list.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Attendance in the app (task 17)" (**how the unsent sheet is kept**: the outbox, its runner, the
  cache, `useHoldRestart`, the sign-out's count), "Medical certificates in the app (task 20)", "The stack" (the outbox runner is
  App-level), "Tests" (`attendanceOutbox.test.ts` against the API's `applyMarks`), and task 50's result. PLAN §4.8: "attendance
  taken by the coach on the field in two taps".
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "The attendance sheet and Dolasci" and **"The coach on the field,
  counted"**, §3's sheet and Dolasci lines, §6 question 11, §7.1 found 2, and Appendix A.7 (items 83–95) and A.8 (items
  96–101).
- **Today, measured** (`screens/AttendanceSheetScreen/index.tsx`, `screens/KlubAttendanceScreen/index.tsx`, the shared card
  sheet): "✓ Svi prisutni ({{n}})" 38.8 pt at the top of the scroll; each player ≈ 123 pt with four status buttons ✓ Tu ·
  Kasni · Ispričan · ✗ Nema (`statusButton`: paddingVertical 10 + 13 pt + borders ≈ 37.6 pt, ≈ 78 pt wide at 390, **6 pt
  apart**); the 🩺 `MedicalDot` colour only (read once per opening, a logged look); the excused reason a 38 pt field with a
  38.8 Spremi; "+ Gost iz druge grupe" a 28.8 pt link opening an inline form; the coaches' ☐ 40 pt; "Ostali treneri" a 28.8
  link; the banner's Pošalji sada / Odbaci 38.8 (**Odbaci discards the refused taps unasked**); Dolasci' unsent sheets as
  text links with a red "Odbaci" text (unasked), the last 7 days as ≈ 85 pt cards, the numbers with 31.6 pt chips.
  `utils/attendance.ts` holds the words (`STATUS_BUTTONS`, `STATUS_KEY`, `STATUS_SHORT_KEY` "✓ Tu" / "Kasni" / "Ispričan" /
  "✗ Nema", `WRITE_CODE_KEY`).
- Who: the API's `my.CanWrite` / `WriteCode` (the board once the day came; a coach of its groups for 7 days; a team manager
  when the club allows); Dolasci PR SE C TM (`KLUB_MENU`), its rows the API's (`ClubAttendanceStats`: the board every group,
  a coach their own). The medical dots: grey for a role that does not see them, and offline.
- **Nothing about how a tap is kept, sent, resent or refused changes**: this step changes only the screen around it.

## What to do
1. **The sheet** as §2: the answer (the occurrence, the counts line), the read-only and "until" lines as `Facts`, the offline
   notice; the unsent banner with **Pošalji sada** and **Odbaci** at 50 pt, **Odbaci asking on the page** (`Ask`: "Odbaciti
   neposlane dodire?" · "Dodiri koje poslužitelj nije primio brišu se s ovog telefona." · Odustani · Odbaci); each player:
   the name, the RSVP, "nije na popisu", the guest, **the 🩺 dot with its word** (the same read, once per opening: say in the
   result that the number of logged looks did not change), the status in its tone with its word; **the four status buttons
   as `inCard` buttons ≥ 50 pt high and ≥ 10 pt apart, one tap each** (two rows of two where four labels do not fit: decide
   it in a pure **`utils/sheetView.ts`** with its test from the width and the size step, as the counts, the shown status and
   the "Svi prisutni" count are); the excused reason field and Spremi at 50 pt; **✓ Svi prisutni ({{n}}) the page's bottom
   button** while anyone is unmarked; **＋ Gost iz druge grupe** a row → its page (an inner level: the search autofocused,
   Traži, the hits as rows); the coaches as switch rows, **Ostali treneri kluba** a row; **Više › Promjene evidencije** →
   its page with the first-saved line; **Što je ovo?** with the foot.
2. Keep every testID on the element that does the same thing: `attendance-screen`, `attendance-all`, `attendance-counts`,
   `attendance-unsent`, `attendance-send-now`, `attendance-discard`, `attendance-failed`, `attendance-player-<m>` and its
   `-<status>`, `-status`, `-medical-<icon>`, `-reason`, `-reason-save`, `attendance-guest-*`, `attendance-coach-<u>`,
   `attendance-changes` (`e2eTask17ui`, `e2eTask20ui` drive them; a confirm step added to Odbaci goes into the script).
3. **Dolasci** as §2: the answer, Nije poslano (rows → the sheet; Pošalji sada its bottom button; a refused one's Odbaci on the
   sheet, asking), Zadnjih 7 dana as rows (`klub-attendance-sheet-<e>-<d>` kept), **Više › Brojke dolazaka** → its page (Ovaj
   mjesec · Sezona a `Segment`, Grupa: row → Koja grupa?, `Facts` per group and kind, players as rows → the member, the
   coaches' lines; `klub-attendance-period-*`, `-groups`, `-player-<m>` kept), Što je ovo?.
4. **Count before and after** in the web build as `trener1@` with today's training, from the Danas tab (§2's table): the whole
   group present (2 → 2), one child absent (2 → 2), the whole group then one absent (3 → 3), one late (2 → 2), an excused
   reason (4 → 4), Pošalji sada (2 → 2), through ☰ › Dolasci (3 → 3), a guest (3 → 3), a coach present (1 → 1). **A tap more on
   marking the whole group present or one child absent is a bug.** Also try it offline in the browser (the network off):
   "nije poslano", then on: sent once (`e2eTask17ui` does it).
5. `utils/__tests__/attendanceOutbox.test.ts` and `coveredScreens.test.ts` keep passing unchanged; `updateRun.test.ts`' hold of
   the open sheet stays.

## Must not be lost
Appendix A.7 items 83–95 and A.8 items 96–101, each with who sees it: writing only with `CanWrite` (the read-only reason
otherwise), the medical dots as the API answers them (grey where the role may not see them) and read once per opening,
"Svi prisutni" only while anyone is unmarked, the guests, the coaches of the group and the others, the change log, the
first-saved line, the unsent banner and its refusal, the offline copy, the restart's hold, Dolasci' numbers per role.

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
  - the UI scripts of the step's screens, `e2eTask17ui.sh`, `e2eTask20ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (in "Klub" as `trener1@` (a training today), `predsjednik@` (an older sheet), and a role that may not write (read only); offline in the browser). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 51:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 51: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 51): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 51: Jednom rukom, korak 6 od 21: evidencija dolazaka i Dolasci (<datum>.)`)
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, na dan treninga. **Danas** → pločica **Evidencija**: gore naslov i
  brojke („Prisutni 0 · … · neoznačeni 14”), na dnu velika tipka **✓ Svi prisutni (14)** — pod palcem.
- [ ] Tapni **✓ Svi prisutni**: svi su „✓ Prisutan”, a oni koji su javili „Ne dolazim” „Ispričan” s razlogom. Tipka nestane. Dva
  tapa od Danas, kao prije.
- [ ] Kod jednog igrača tapni **✗ Nema**: red postane „✗ Odsutan”, tipka je popunjena crveno i piše Nema. Tipke **✓ Tu · Kasni
  · Ispričan · ✗ Nema** su velike i razmaknute; u jednom potezu palcem ne pogodiš susjednu.
- [ ] 🩺 uz igrača ima i riječ („vrijedi”, „istekla” …), ne samo boju.
- [ ] **Ispričan**: ispod je polje za razlog i **Spremi**, oboje veliko.
- [ ] **＋ Gost iz druge grupe** otvara stranicu s pretragom; pronađeni igrač tapom dođe na popis kao gost.
- [ ] Treneri su redovi s prekidačem („Prisutan”); tap na cijeli red.
- [ ] Isključi Wi-Fi i mobilne podatke, tapni nekoga: „⏳ Nije poslano: 1” i **Pošalji sada**. Uključi mrežu: pošalje se jednom.
  Ako poslužitelj odbije dodir, **Odbaci** sada pita „Odbaciti neposlane dodire?”.
- [ ] **Izbornik → Dolasci**: gore „Nije poslano …” ili „Zadnjih 7 dana: …”; termini su redovi; **Više → Brojke dolazaka** ima
  mjesec i sezonu, grupe, igrače i trenere kao prije.
- [ ] Na Androidu: tipka za natrag zatvara pitanje pa evidenciju.
- [ ] U pregledniku: evidencija isto; Esc vraća s pitanja.
- [ ] Jednom rukom, palcem, s loptom u drugoj ruci (ONE-HAND-DESIGN §4): Svi prisutni, pa jedan odsutan, bez promjene stiska.

## Run 2026-12-08 18:10 · DONE
- session: `66938f04-64f4-4b97-8dd3-1486068c4d99` → VS Code Past Conversations ("task: 51-onehand-attendance-sheet-and-dolasci") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 66938f04-64f4-4b97-8dd3-1486068c4d99`
- log: `tasks/watch.sh 20261208-170854-51-onehand-attendance-sheet-and-dolasci.jsonl`
- time: 3698s · cost: $21.96

I rebuilt the attendance sheet and Dolasci for one hand, and every required check passes except the two date-dependent rehearsal checks that also failed in tasks 46–50. I only looked at it in the web build, not on a phone.

Nothing about how a tap is saved, sent, resent or refused changed. Who sees what is unchanged, there is no new API call, and the number of logged medical looks did not change: the sheet still reads the medical dots once when it opens, never on a pull, a refresh event or a timer, and Dolasci reads none.

**What changed**
- **The sheet:**
  - At the top: the training, the day and time, and the counts line. "Otkazano", the read-only reason and "Možete mijenjati do" are lines to read.
  - Each player shows the name, the RSVP, the 🩺 dot **with its word** ("Vrijedi", "Istekla" …) and the status in its colour with its word.
  - The statuses **✓ Tu · Kasni · Ispričan · ✗ Nema** are 50 pt buttons 10 pt apart, one tap each.
  - **✓ Svi prisutni (n)** is the big button at the bottom.
  - The reason field and Spremi are 50 pt.
  - **＋ Dodaj gosta iz druge grupe** opens its own page: the search is already active, Traži is at the bottom, and the results are rows.
  - Coaches are switch rows ("Prisutan"); **Ostali treneri kluba** is a row.
  - **Više › Promjene evidencije** opens the change log, with the first-saved line.
  - **Odbaci now asks first** ("Odbaciti neposlane dodire?"); before, it discarded the taps without asking.
- **Dolasci:**
  - Unsent sheets and the last 7 days are rows that open the sheet. The red "Odbaci" that discarded without asking is gone: a refused sheet is discarded on the sheet itself, where it asks.
  - **Pošalji sada** is the button at the bottom.
  - The numbers moved to **Više › Brojke dolazaka**: Ovaj mjesec · Sezona, Grupa → Koja grupa?, and the groups, players and coaches as before.
- The rules are in the new `utils/sheetView.ts` with its test.
- One line of `api/bin/e2eTask17ui.sh` changed: it now opens Brojke dolazaka before choosing the period, and waits for the last-7-days row first.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 569 | 602, `# fail 0` |
| typecheck, i18n keys | clean | clean |
| iOS bundle | — | builds (1 313 modules) |
| `build:web` | stops at the open host check (ORDERTODO § 37, item 3) | same place, nowhere else |
| six fingerprints | recorded | identical (same LAN address, 192.168.18.31) |
| rehearsal | — | 224/226: only R13.6 and R13.8, which fail before the 12th |
| e2eTask17ui / e2eTask20ui | 10 / 10 | 10 / 10 |

A first rehearsal run alongside my web build also failed R9.4–R9.9 (a "sign in again" error under load). Run on its own it passed them.

**Taps, before → after** (web build, as trener1, from Danas), none more:

| To … | Before → after |
|---|---|
| Whole group present | 2 → 2 |
| One child absent | 2 → 2 |
| Whole group, then one absent | 3 → 3 |
| One late | 2 → 2 |
| Excused with a reason | 4 → 4 |
| Pošalji sada | 2 → 2 |
| The sheet via ☰ › Dolasci | 3 → 3 |
| A guest (from the sheet) | 3 → 3 |
| A coach present | 1 → 1 |

Offline in the browser: "Nije poslano: 1", then sent once when the network came back. I also tried a refusal the API really sends: Odbaci asked, Odustani kept the taps, Odbaci removed them.

I looked at it at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, Croatian and English, as trener1, as predsjednik (yesterday's sheet, still editable) and on a sheet past its 7 days (read only).

**Appendix A, one by one** (who sees each is as before)
- **83:** the header, the club bar, and the restart that waits while the sheet is open.
- **84:** the spinner; a failed load is now a "Pokušajte ponovno" row; the offline line is in its colour.
- **85:** the banner with Pošalji sada and Odbaci at 50 pt; Odbaci asks.
- **86, 88:** the training and the counts at the top; the facts as lines to read.
- **87:** Svi prisutni is the bottom button, only for someone who may write and only while anyone is unmarked.
- **89:** each player's card, the 🩺 dot with its word (grey and wordless where the role may not see it).
- **90:** the four status buttons.
- **91:** the reason field and Spremi.
- **92:** the guest's page.
- **93:** coaches as switch rows (lines to read on a read-only sheet); Ostali treneri kluba as a row.
- **94, 95:** the change log under Više; the first-saved line, the footnote and two new hints in Što je ovo?; pull to refresh still sends.
- **96–101:** Dolasci as above, still for president, secretary, coach and team manager, with each one's own groups from the API.

**Decisions for you** (easy to change; listed in `ORDERTODO.md` § 52):
1. **On every phone the four status buttons are two rows of two, not one row.** I measured the labels: "✗ Nema" and "Ispričan" are 61 pt and "Excused" 64 pt at 16 pt, so four buttons need about 400 pt, and a 393 pt phone has 337. Only the wide browser window shows them in one row. It's still one tap each, but a player's card is about 205 pt instead of 123, so there is more scrolling. The alternatives are smaller button text (below the 16 pt rule) or shorter labels.
2. Dolasci's screen title stays "Evidencija" (the app's own text wins over the layout doc); the ☰ row still says "Dolasci".

**Worth knowing:**
- In the old Dolasci, picking a group made the group chips disappear, leaving no way back to "Sve grupe" without leaving the screen. The Grupa row now stays.
- "Svi prisutni" marks only the coach who taps it as present, not the group's other coaches. The new hint says so.

**Docs updated:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§7.4 row, and a note in §2 on the button measurement), `docs/PLAN.md` §4.8, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 51" (older checks it changes are marked "od zadatka 51") and `ORDERTODO.md` § 52. `docs/REHEARSAL.md` needed no change; its labels still match.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 51" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
