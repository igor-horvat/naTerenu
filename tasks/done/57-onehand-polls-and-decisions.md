---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 831fd0d9-ec20-48ff-a6f9-2c7feb21884c
---
# 57 · One-hand layout, step 12 of 21: Glas kluba: Anketa, Ankete, Nova anketa, Odluke, Odluka

Needs: `tasks/done/56-onehand-announcements-page-list-form.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Glas kluba in the app (task 24)": **`POLL_NOTICE` ("Anketa: savjetodavno, nije odluka kluba") is on every
  screen that shows a poll, its alert or its results**; an answer is sent ONCE and is final; a decision is NEVER edited (no front
  end offers an edit, only a new decision that corrects or repeals it). Then task 56's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Glas kluba", §3's Anketa and Nova anketa lines, §4 (money and the law: the
  poll's notice, a decision never edited), §6 questions 16, 17 and 24, §7.1 found 2 and 3, and Appendix A.19 (items 183–195).
- **Today**: `screens/PollScreen` (options ≈ 32 pt 6 apart; "Pošaljite odgovor" → a 12 pt sentence and "Da, pošaljite" with no
  Odustani; "Zatvorite anketu" unasked and final), `screens/KlubPollsScreen`, `screens/KlubPollFormScreen` (≈ 11 questions on one
  screen; "Odaberite grupe." also for Sekcije; the audience "Roditelji i pratnja" while its hint says pratnja gets no polls),
  `screens/DecisionsScreen` (Klub ☰ › Odluke passes no club, so `/klub/odluke` lists every club's decisions; two spinners on the
  first load), `screens/DecisionScreen` (read only; the text an inline 16 pt; the "replaces" link blue or grey).
- Who: a poll's recipients P, PL, C, TM, B as asked, never H, never the author; its managers the author, PR, SE; a named poll's
  "who chose what" for its manager only; Ankete and Nova anketa PR SE C TM (`access.CanAsk`; a coach his groups; Uprava with
  `MayBoard`); Odluke: B every decision, members, parents and staff the "members" ones (`DecisionAccess`).

## What to do
1. **Anketa** as §2, one question per screen: the notice word for word on top; the question as the answer; the options as `Choice`
   buttons (one answer) or chosen rows (several), ≥ 56 pt; **Pošaljite odgovor** the bottom button → **its own asking page**: the
   chosen answer(s), "Odgovor se šalje jednom i ne može se promijeniti. Odgovarate u svoje ime (ne za svako dijete posebno).",
   **Odustani · Pošalji odgovor**; the answered state as the answer; the refusals as the page's notice; **Rezultati** a row → its
   page (or the hidden line), **Tko je što odabrao** a row → its page (a named poll's manager), the anonymous sentence; **Više**:
   **Zatvorite anketu** asking on the page, Ova anketa je savjetovala odluku kluba. What is sent is exactly today's
   `glasService.answer(id, optionIDs)`, once. Keep `poll-*` testIDs (`poll-send-ok` onto the asking page's Pošalji odgovor;
   `poll-close` onto Više's row with the confirm added to `e2eTask24ui` if it closes one).
2. **Ankete** (☰): the notice as the answer's line, the rows, **＋ Nova anketa** the bottom button (`klub-polls-new` kept).
3. **Nova anketa** as §2, one question per screen (Pitanje → Odgovori → Kome? → Kako? → the summary with the preview and
   **Postavite anketu**), the blocked reason above the button; the fixes: "Odaberite sekcije." for Sekcije, the audience's label
   that matches its hint (keep the key; change its words in HR and EN: "Roditelji i skrbnici"); what is sent is exactly today's
   `create` body. A pure **`utils/pollFormSteps.ts`** with its test. `klub-poll-*` testIDs kept.
4. **Odluke kluba** and **Odluka** as §2: rows, **Klub: Svi klubovi** a row with several clubs; **"Klub" ☰ › Odluke opens the active
   club's decisions** (today it passes no club: pass the active club's id to the screen's existing `fixedClub` path; who sees which
   decision stays the API's); Odluka read only as today, its text following Veličina, the links as rows (a link I may not read
   says so in words instead of grey), the files as rows.
5. Count before and after as `mama.horvat@`: answering a poll from Početna (4: the row, the option, Pošaljite odgovor, Da,
   pošaljite → 4: the row, the option, Pošaljite odgovor, the asking page's Pošalji odgovor).

## Must not be lost
Appendix A.19 items 183–195, with who sees each (recipients and managers, never a helper, the named poll's list for its
manager only, the anonymous poll's sentence, the results' visibility rule, the writers and their scopes, the decisions per
the API's access), the poll's notice on every screen that shows a poll, an answer sent once, a decision never edited.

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
  - the UI scripts of the step's screens, `e2eTask24ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (as `mama.horvat@`, `baka.horvat@` (no polls), `trener1@`, `tajnik@` and `predsjednik@` in "Klub"). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 57:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 57: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 57): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 57: Jednom rukom, korak 12 od 21: Glas kluba: ankete i odluke (<datum>.)`)
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. Otvori anketu s Početne: na vrhu „Anketa: savjetodavno, nije odluka kluba”;
  odgovori su velike tipke (ili redovi kad ih smiješ odabrati više); **Pošaljite odgovor** na dnu.
- [ ] Tap otvara stranicu „Poslati odgovor?” s tvojim odgovorom, rečenicom da se ne može promijeniti i **Odustani · Pošalji
  odgovor**. **Odustani** vraća na pitanje; pošalji: piše „Odgovorili ste …”.
- [ ] **Rezultati** su redak (ili piše kad će se vidjeti).
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub: **Izbornik → Ankete → ＋ Nova anketa**: pitanje, odgovori, kome, kako —
  jedno po jedno; na kraju „Anketu će dobiti n osoba” i **Postavite anketu**.
- [ ] Na svojoj anketi **Više → Zatvorite anketu** sada pita prije zatvaranja.
- [ ] **Izbornik → Više → Odluke** u načinu Klub pokazuje odluke aktivnog kluba (prije svih klubova); odluka se samo čita, tekst prati
  Veličinu.
- [ ] Kao `baka.horvat@naterenu.test`: anketa joj ne stiže, kao prije.
- [ ] U pregledniku: anketa isto.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): anketa od Početne do poslanog odgovora.

## Run 2026-12-09 00:45 · DONE
- session: `831fd0d9-ec20-48ff-a6f9-2c7feb21884c` → VS Code Past Conversations ("task: 57-onehand-polls-and-decisions") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 831fd0d9-ec20-48ff-a6f9-2c7feb21884c`
- log: `tasks/watch.sh 20261208-233658-57-onehand-polls-and-decisions.jsonl`
- time: 4073s · cost: $24.73

I rebuilt step 12 of 21: Anketa, Ankete, Nova anketa, Odluke kluba and Odluka now use the one-hand blocks. Who sees what is unchanged, and answering a poll from Početna takes 4 taps before and after. I only checked this in the web build, not on a phone.

**Before starting:** task 56 is in `tasks/done/` with `STATUS: DONE`.

**What changed for the user**
- **Anketa:** the notice "Anketa: savjetodavno, nije odluka kluba" is on top and on each of the poll's pages. The question is the page's big heading, and the options are big buttons (or rows with ✓ when several may be picked).
  - **Pošaljite odgovor** is at the bottom and opens its own page, "Poslati odgovor?", with your answer, the "sent once" sentence and **Odustani · Pošalji odgovor**. The answer is sent once, with the same call as before.
  - **Rezultati** and **Tko je što odabrao** are rows that open their own pages.
  - **Zatvorite anketu** is under Više and now asks first; before, it closed at once.
- **Ankete:** it has the club bar, "Ankete: n" with the notice under it, a row per poll, and **＋ Nova anketa** at the bottom.
- **Nova anketa:** one question per screen: Pitanje, Odgovori, Kome?, Kako?, then a summary with how many people it reaches and **Postavite anketu**. Each Dalje is off with its reason above it.
  - Leaving with something typed asks "Odbaciti anketu?"; before, the draft was lost.
  - Sekcije now says "Odaberite sekcije."
  - The parents' audience is called "Roditelji i skrbnici" on this form. The announcement form keeps "Roditelji i pratnja", which is right there.
  - What is sent is exactly the old body.
- **Odluke:** Izbornik › Više › Odluke in Klub mode now shows only the active club's decisions, under its club bar; before, it listed every club's. Moje mode keeps every club, with a "Klub:" row when you are in several.
- **Odluka:** still read only. The text now grows with Veličina, and the linked decisions and files are rows. A decision only the board may read now says "Tu odluku vidi samo uprava." instead of just being grey.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 814 pass | **854**, `# fail 0` |
| `npm run typecheck` | — | clean |
| `bin/CheckI18nKeys.sh --all` | — | passes |
| `npm run bundle:ios` | — | bundles (1 341 modules) |
| `npm run build:web` | 803 modules, stops at the host check | 809 modules, stops at exactly the same host check (`ORDERTODO.md` › 37, item 3), nowhere else |
| Six fingerprints | recorded | identical (this Mac on 192.168.18.31 both times) |
| `e2eTask24ui` | 10/10 | 10/10 |
| Rehearsal | — | 224/226 |

- **Rehearsal:** the two failures are R13.6 and R13.8, which fail before the 12th of the month, as they did for tasks 46–56.
- **`e2eTask24ui`:** the only change is one line in step 3, where the mother now taps the Rezultati row before reading a result.
- **Web shots:** all five screens at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, HR and EN, signed in as `mama.horvat@`, `baka.horvat@`, `trener1@`, `tajnik@` and `predsjednik@`.
- **Found and fixed on the way:** the five "open for" day buttons squeezed into one row; they are two to a row now.

**Appendix A.19, item by item (who sees each is unchanged; it all comes from the API)**
- **183** The notice is on top and on every page of the poll. Recipients are parents, players, coaches, team managers and the board as asked, never pratnja.
- **184** The question is the page's heading, with the club, author and date under it. The kinds, the open-until or closed state, and "Pitani ste kao" are lines.
- **185** The options are big buttons or rows, and Pošaljite odgovor opens its own asking page. The answer is sent once, and the answered state shows in words.
- **186** When the API refuses an answer, its reason shows as the page's notice.
- **187** Rezultati is a row that opens its page, or a line saying when results will show. The API decides when.
- **188** Tko je što odabrao is a row that opens its page, only for the manager of a named poll. The anonymous sentence stays.
- **189** Zatvorite anketu is under Više and asks first; managers are the author, the president and the secretary. The "advised a decision" link is also a row under Više.
- **190** Ankete is for the president, secretary, coaches and team managers. ＋ Nova anketa still depends on the API allowing the role to ask.
- **191–193** Nova anketa is one step per screen. A coach sees only their own groups, Uprava only for those the API allows to ask the board, and the preview shows the head count as before.
- **194** Odluke: the board sees every decision; members, parents and staff see those published to members.
- **195** Odluka is read only. It is never edited.

`bin/saveProceduresInDB.sh` rewrote `api/mysql/db/dropAllProcedures.sql` while building the throwaway databases. It still lists exactly the same 524 procedures, so nothing changed there.

**Files changed**
- **Screens:** `PollScreen`, `KlubPollsScreen`, `KlubPollFormScreen`, `DecisionsScreen`, `DecisionScreen`, plus a new shared `components/PollNotice`.
- **Rules and their tests:** new `utils/pollView.ts`, `utils/pollFormSteps.ts` and `utils/decisionView.ts`, each with its test in `utils/__tests__/`.
- **Small edits:** `utils/decisions.ts`, `utils/__tests__/tone.test.ts`, `MessagesScreen/styles.ts` (six styles only the old poll form used), `App.tsx`, `navigation/appTabs.ts`, `stores/useAppNavigationStore.ts`.
- **Texts:** `assets/i18n/app/{HR,EN}.json`.
- **Script:** `api/bin/e2eTask24ui.sh`, one line.
- **Docs:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§2 note and §7.4 row), `docs/PLAN.md`, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` (§6 "Zadatak 57", plus notes on four older checks). `docs/REHEARSAL.md` and `ORDERTODO.md` needed no change; nothing new waits for you.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 57" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, my `/tmp` files are deleted, and I ran no git commands.

STATUS: DONE
