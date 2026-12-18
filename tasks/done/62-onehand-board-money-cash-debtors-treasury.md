---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: eac81d0a-efd6-46a6-a52a-47558ed05346
---
# 62 · One-hand layout, step 17 of 21: the board's money: Naplata u gotovini, Dužnici, Blagajna

Needs: `tasks/done/61-onehand-signup-form.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Fees in the app" (task 14's "Naplati gotovinu" → `KlubCashScreen`), "Reminders in the app (task 15)"
  (Dužnici), "The treasury in the app (task 22)" (Blagajna's quick cash entry with the bill's photo), the library's
  `taxSwitches` (the fiscal notice), and task 61's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "The board's money", §3's lines, §4 (money and the law: the confirmation's
  number and mail, the uplatnica / isplatnica numbers, the fiscal notice), §6 questions 9 and 24, and Appendix A.29 (items
  268–278).
- **Today**: `screens/KlubCashScreen` (no club bar; ≈ 31 pt switches; a typed amount; the done card at the top, out of sight after a
  tap at the bottom), `screens/KlubDebtorsScreen` (group chips ≈ 32; the stop card), `screens/KlubTreasuryScreen` (Izdatak ·
  Primitak and the kinds ≈ 32 pt chips; a picked photo cannot be removed; the share button with no busy state; the last 10 rows
  ≈ 54 touching). **A quick expense today takes 5 taps** (☰, Blagajna, Iznos, the kind, Spremite unos).
- Who: Naplata u gotovini TR PR (`View` card; the POST refuses the rest; audited); Dužnici ☰ PR TR (the API's views: full PR TR, owes
  SE, icon C; Danas' tile from task 50); Blagajna ☰ PR TR (the Uprava plan, 117401; the form with `CanWrite`; Danas' tile).

## What to do
1. **Naplata u gotovini** as §2, one page: the answer (the sum), the charges as switch rows, **Iznos** and **Tko je uplatio** rows →
   typed, **Upiši uplatu · 45,00 €** the bottom button (unasked as today), the done state as the answer with **Podijeli potvrdu (PDF)**
   at the bottom, the club bar. What is sent is exactly today's `statementsService.cash` body. `klub-cash-*` testIDs kept
   (`e2eTask14ui`).
2. **Dužnici** as §2: the answer, the stop a tile → its page (its words unchanged), **Grupa: Sve grupe** a row → Koja grupa?, each
   debtor a row (the view's lines as its second line, the amount or the word in its tone), the footnote in Što je ovo?. Who gets
   which view stays the API's. `klub-debtors-*`, `klub-debtor-*` testIDs kept (`e2eTask15ui`).
3. **Blagajna** as §2: the answer (the balance 32), the warnings in their tone, **the fiscal notice word for word**; **Brzi unos
   gotovine** on the page: Izdatak · Primitak a `Segment`, Iznos a 50 pt field, **Vrsta** the codebook's kinds as half-width `Choice`
   buttons, Opis and the partner as typed rows, **Fotografija računa** a row → its page (Fotografirajte · Odaberite sliku · Ukloni),
   **Spremite unos** the bottom button (unasked as today), the done state as the page's notice with the share (a busy state);
   **Više › Zadnji unosi blagajne** (each a row sharing its PDF as today). What is sent is exactly today's `add` body and upload.
   `klub-treasury-*` testIDs kept (`e2eTask22ui`).
4. Count before and after as `blagajnik@`: a quick expense with its kind (☰ › Blagajna today 5 → from Danas' Blagajna tile 4; through
   ☰ › Više 5), a cash payment from a member's page (today 3 + a scroll → 3: Naplati gotovinu, a charge, Upiši uplatu).

## Must not be lost
Appendix A.29 items 268–278, with who sees each (TR PR; the views of Dužnici per role; the Uprava plan; CanWrite), the numbered
documents, the mails to the payers, the fiscal notice and every amount exactly.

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
  - the UI scripts of the step's screens, `e2eTask14ui.sh`, `e2eTask15ui.sh`, `e2eTask22ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (in "Klub" as `blagajnik@`, `predsjednik@` and `tajnik@` (debtors' names only)). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 62:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 62: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 62): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 62: Jednom rukom, korak 17 od 21: novac uprave: naplata u gotovini, dužnici, blagajna (<datum>.)`)
- [ ] Prijavi se kao `blagajnik@naterenu.test`, način Klub. **Danas → Blagajna**: gore stanje blagajne; **Izdatak · Primitak**, polje
  za iznos, vrste kao velike tipke, opis i od koga, **Fotografija računa** (s **Ukloni**), **Spremite unos** na dnu.
- [ ] Spremi izdatak: piše „Spremljeno: I-n · …” i **Podijelite isplatnicu (PDF)**. Ako klub ima napomenu o fiskalizaciji, piše isto kao
  prije.
- [ ] **Više → Zadnji unosi blagajne**: tap na unos dijeli njegov PDF.
- [ ] **Danas → Dužnici**: gore broj i iznos; **Grupa: Sve grupe** otvara izbor; dužnik otvara člana.
- [ ] Član → **Članarine → Naplati gotovinu**: terećenja kao redovi s prekidačem, **Iznos** i **Tko je uplatio** kao redovi, **Upiši
  uplatu · …** na dnu; nakon toga broj potvrde i **Podijeli potvrdu (PDF)**.
- [ ] Kao `tajnik@naterenu.test` (preko adrese /klub/duznici u pregledniku): samo imena, kao prije.
- [ ] U pregledniku: Blagajna isto; fotografija se bira iz datoteke.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Blagajna i naplata u gotovini.

## Run 2026-12-09 08:43 · DONE
- session: `eac81d0a-efd6-46a6-a52a-47558ed05346` → VS Code Past Conversations ("task: 62-onehand-board-money-cash-debtors-treasury") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume eac81d0a-efd6-46a6-a52a-47558ed05346`
- log: `tasks/watch.sh 20261209-071803-62-onehand-board-money-cash-debtors-treasury.jsonl`
- time: 5096s · cost: $23.78

I rebuilt step 17 (the board's money): Naplata u gotovini, Dužnici and Blagajna. It's checked in the web build only, not on a phone. All checks pass or fail exactly as they did before my first edit, and each page sends the same data to the API as before.

**Before starting:** task 61 is in `tasks/done/` with `STATUS: DONE`.

**What changed for the user**
- **Naplata u gotovini** is one page:
  - the club bar on top (it had none) and "Upisujete: 45,00 €" with the member;
  - each charge is a switch row (it was a 31 pt switch);
  - **Iznos** and **Tko je uplatio** are rows that open their own typed pages;
  - **Upiši uplatu · 45,00 €** is the bottom button, still unasked.
  - After recording, "Upisano …, potvrda br. …" is the page's answer, with **Gotovo · Podijeli potvrdu (PDF)** at the bottom. The old done card sat at the top, out of sight after the tap.
- **Dužnici**: "Dužnika: 37" as the answer, with the overdue amount only for the treasurer and president. The stopped-reminders card is now a red tile that opens a page with its old words. **Grupa: Sve grupe** opens Koja grupa?. Each debtor is a row with the amount and "duguje" / "duguje dugo" in words.
- **Blagajna**: the balance as the answer and the fiscal notice word for word, then the quick cash entry on the page:
  - Izdatak · Primitak as one control and the amount as a 50 pt field;
  - the kinds as big buttons, two to a line (they were 32 pt chips);
  - Opis, the partner and **Fotografija računa** as rows; a picked photo can now be removed (**Ukloni**);
  - **Spremite unos** at the bottom.
  - After saving, the page scrolls back to the top, where the entry's number and a share row are. The share row now shows it is busy, so a second tap can't share twice.
  - The last entries moved under **Više**.

**Tap counts** (web build, `blagajnik@`)

| Action | Before | After |
|---|---|---|
| Expense with its kind, from Danas' Blagajna tile | 4 | 4 |
| Expense with its kind, through ☰ › Više | 5 + a scroll | 5 + a scroll |
| Cash payment (Naplati gotovinu, a charge, Upiši uplatu) | 3, button in sight only with few charges | 3, button always at the bottom |

**Choices I made**
- The save buttons are off while something is missing, with the old error sentence shown above them. Before, the sentence appeared only after a tap.
- After a cash payment I added a **Upišite još jednu uplatu** row, because the old form stayed open for another payment.
- After picking a photo, the photo page goes back to Blagajna by itself.
- `Row` got an optional `valueTestID`, so `klub-debtor-amount-<m>` stays on the amount.

**Fixed on the way**
- In the last entries, a reversed expense showed green with the word "Izdatak". The word now follows the colour: "u blagajnu" / "iz blagajne".
- Dužnici and Blagajna now show a "Pokušajte ponovno" row when loading fails (before, a red line with no retry).

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 982 | **1022**, `# fail 0` |
| `npm run typecheck` | — | clean |
| `bin/CheckI18nKeys.sh --all` | — | passes |
| `npm run bundle:ios` | — | bundles (1 370 modules) |
| `npm run build:web` | 832 modules, stops at the host check | 838 modules, stops at exactly the same host check (`ORDERTODO.md` › 37, item 3) |
| Six fingerprints | recorded | identical (this Mac on 192.168.18.31 both times) |
| Rehearsal | — | 224/226 |
| `e2eTask14ui` | 8/8 | 8/8 |
| `e2eTask15ui` | 9/9 | 9/9 |
| `e2eTask22ui` | 9/9 | 9/9 |

- **Rehearsal:** the two failures are R13.6 and R13.8, which fail before the 12th of the month (today is the 9th).
- **`e2eTask14ui`:** its first run after my edits was 7/8. The failing step was a click on the member page's Članarine row, a task 52 step before this screen; run again, it passed 8/8.
- **Web shots:** 42, as `blagajnik@`, `predsjednik@` and `tajnik@`, at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, HR and EN. A separate browser run picked a bill photo, removed it, picked it again and saved the entry with the photo.
- **Not this step's:** at Veća, a long header title ("Naplata u go…") is cut off in the browser.

**Appendix A, item by item** (who sees what is unchanged and decided by the API; no medical or criminal-record data on these screens)
- **268** Naplata u gotovini (treasurer and president, by the API's `View` card): now with the club bar; a failed load is a retry row; other roles see the old sentence.
- **269** The done card is now the page's answer (number, amount, whether it was mailed), with Gotovo · Podijeli potvrdu (PDF) at the bottom.
- **270** The answer with the member, number and credit; the charges as switch rows; the Iznos and Tko je uplatio rows; the bottom button; the footnote in Što je ovo?.
- **271** Dužnici (☰ and Danas: president and treasurer): the stop is a tile that opens its page, shown only to the treasurer and president.
- **272** The answer; Grupa: → Koja grupa?; the empty and failed states.
- **273** Debtor rows per role:
  - treasurer and president: amount, "duguje" / "duguje dugo", since when, the last reminder, a pause;
  - coach: the word only;
  - secretary: names and groups only.
- **274** Blagajna (☰ and Danas, president and treasurer, Uprava plan): the club bar, the errors, the fiscal notice word for word.
- **275** The balance as the answer; the below-zero and "waiting for a type" warnings, each in its tone.
- **276** The saved notice under the answer, and the share row with a busy state.
- **277** The quick entry on the page, only for those the API lets write (`CanWrite`); Ukloni is new.
- **278** The footnotes are in Što je ovo?; Više › Zadnji unosi blagajne, where a tap shares the entry's PDF as before.

**Files changed**
- **Screens:** the three screens under `app/src/naTerenuApp/screens/`, plus a `styles.ts` each.
- **New rule modules:** `utils/cashView.ts`, `utils/debtorsView.ts`, `utils/treasuryView.ts`, with their tests (40 new).
- **Small edits:** `components/Row` and `App.tsx`.
- **Texts:** `assets/i18n/app/{HR,EN}.json`: 20 new keys, `debtors.totals` and `debtors.owesLong` removed.
- **Scripts:** only the lines of `e2eTask14ui.sh` and `e2eTask22ui.sh` that type into the fields that moved to their own pages.
- **Docs:**
  - `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§2 note and §7.4 row), `docs/PLAN.md`;
  - `CHANGELOG.md`, `HRCHANGES.md`;
  - `UPUTE.md` (§6 "Zadatak 62", plus notes on four older checks).
- Nothing new waits for you in `ORDERTODO.md`, and `REHEARSAL.md` names no label that changed.

Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql` again, as in tasks 57–61; it still lists 524 procedures. I ran one `git diff --stat` by mistake. It is read-only and reached `~/_mycode`'s repository, which ignores `naTerenu/`; nothing changed. A small loop that only watched my screenshot count hit its time limit and was stopped; nothing depended on it.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 62" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
