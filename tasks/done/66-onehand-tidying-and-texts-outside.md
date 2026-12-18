---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 83435ba4-40e1-4d1c-87c1-7a596c445409
---
# 66 · One-hand layout, step 21 of 21: tidying and the texts outside the app

Needs: `tasks/done/65-onehand-settings-about-delete-account.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Tasks 46–65 rebuilt the app. Read every one's result in `tasks/done/46-…` to `65-…` (what each left for later), `docs/LAYOUT-ONE-HAND.md`
  §3, §4, §7.1, §7.4 (each row's "where things went") and Appendix A (all 333 items), and `app/CLAUDE.md` as the steps left it.
- What is known to be left: `screens/SoonScreen`, `screens/SoonTabScreen`, `components/ComingSoon` and the empty `app:soon` (unreachable);
  `AppHeaderNav`'s default action set (if task 47 left it); `ScreenHeader`'s kinds nothing uses any more; `components/ListRow` and
  `components/HelpLink` if no screen uses them; the old styles of the shared card sheet (`screens/ChildrenScreen/styles.ts`) and the
  message sheet (`screens/MessagesScreen/styles.ts`) no screen reads; locale keys no code names; the dead styles of
  `MessagesScreen/styles.ts` (`lockCard`, `emojiInput`, `stepper*`, `whenSummary`, `photoButtons`).
- Texts outside the app that name screens (§4): the help articles (`app/src/assets/i18n/help/{HR,EN}.json`), `UPUTE.md` (§6's older
  checks, "Put do postavki", the "Prije prvog izdanja" walk-through), `docs/REHEARSAL.md` (the board's Croatian script: "Danas › trening:
  „Svi prisutni“, pa dodir na onoga tko nije došao", "Raspored: „Dolazim“"…), the `api/bin/e2eTask*ui.sh` scripts, `docs/PLAN.md` §2.3
  (the navigation) and §4.8 (two taps), `docs/GO-LIVE.md` where it names a screen, `app/CLAUDE.md`.

## What to do
1. **The code**: remove what the steps replaced and nothing uses (the list above, and what the results name), each with its tests changed
   to match; `stores/__tests__/navigationProps.test.ts`' counts and lists follow. Change no behaviour.
2. **R4 in the code**: no literal height or font size left in a rebuilt screen (grep `fontSize:` and `height:` in `screens/` and
   `components/` outside the blocks; each one left is a picture or says why); no text under 12.5 pt in a sheet, no target under 44 pt;
   say what is left and why (the library's, §6, 26).
3. **§3 and Appendix A walked through in the code**: every row of §3 and every one of the 333 items, with where it is now and who sees it;
   a missing one gets its home by R14 here and is written into §7.4.
4. **Who sees what, checked once more**: `utils/menuView.ts`' test, `settingsView.test.ts`, the role lists, the logged reads (a grep that no
   medical or background read is called from an effect on a socket event, a timer or a focus), the chat's rules.
5. **The texts outside**: the help articles in HR and EN quote the real labels and paths; `UPUTE.md`'s older checks that the steps made
   wrong are corrected or noted, "Put do postavki" says Postavke › Prikaz › Veličina; `docs/REHEARSAL.md`'s script says what to tap now;
   the e2e scripts all pass as before on a throwaway MySQL (run every `e2eTask*ui.sh` that drives the app, as task 45 did, and list
   them); `docs/PLAN.md` §2.3 describes the one-hand navigation (both modes' first screens, Više, the paperwork's place) and §8 decision 14
   says the redesign is built; `app/CLAUDE.md` describes the app as it is.

## Must not be lost
Every Appendix A item (1–333) and every §3 row has its home, and each shows to the people it showed to on 2026-11-29.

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
  - the UI scripts of the step's screens, `e2eTask07ui.sh`, `e2eTask11ui.sh`, `e2eTask12ui.sh`, `e2eTask13ui.sh`, `e2eTask14ui.sh`, `e2eTask15ui.sh`, `e2eTask16ui.sh`, `e2eTask17ui.sh`, `e2eTask18ui.sh`, `e2eTask19ui.sh`, `e2eTask20ui.sh`, `e2eTask21ui.sh`, `e2eTask22ui.sh`, `e2eTask24ui.sh`, `e2eTask25ui.sh`, `e2eTask05.sh`, `e2eTask06.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (every role of `UPUTE.md` §1's demo accounts, once through each tab). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 66:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 66: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 66): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 66: Jednom rukom, korak 21 od 21: pospremanje i tekstovi izvan aplikacije (<datum>.)`)
- [ ] Na Macu: `npm test` (`# fail 0`), pa proba (`bash api/bin/rehearsal.sh`) prolazi.
- [ ] Prođi `docs/REHEARSAL.md` (skriptu uprave) na Na Terenu Code: svaki korak kaže što tapnuti i to radi.
- [ ] Pomoć: sva četiri članka opisuju ekrane kakvi su sada.
- [ ] Jednom rukom, svaki demo račun (`mama.horvat@`, `baka.horvat@`, `dino.maric@`, `trener1@`, `predsjednik@`, `tajnik@`,
  `blagajnik@` `naterenu.test`) jednom kroz sve kartice, u oba načina (ONE-HAND-DESIGN §4): ništa ispod veličine prsta, ništa odrezano uz **Veća**,
  ništa što si prije vidio nije nestalo.

## Run 2026-12-09 13:57 · DONE
- session: `83435ba4-40e1-4d1c-87c1-7a596c445409` → VS Code Past Conversations ("task: 66-onehand-tidying-and-texts-outside") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 83435ba4-40e1-4d1c-87c1-7a596c445409`
- log: `tasks/watch.sh 20261209-120102-66-onehand-tidying-and-texts-outside.jsonl`
- time: 6990s · cost: $61.93

I finished the last step of the one-hand redesign. All 333 Appendix A items and all 92 §3 rows still have a home, and each shows to the same people as on 2026-11-29. Nothing a user sees changed except one thing: the chat's error line is now big enough to tap. I only looked at the screens in the web build; none of tasks 46–66 has been checked on a phone yet.

**The code: removed what nothing used**
- The "Uskoro" placeholder screens (`SoonScreen`, `SoonTabScreen`, `ComingSoon`) and everything around them. No row had reached them since task 25.
- `renderTabScreen` has no fallback case now, so a tab with no case is a type error, the same as for pushed screens.
- `ScreenHeader` keeps only the round glyph button (the chat's ⓘ). The +, Save, ⚙️ and word buttons were drawn by nothing.
- Two old style sheets nothing imported (`ChildrenScreen/styles.ts`, `stylesheets/screenStyles.ts`), 33 dead styles, 5 unused helpers, and 13 texts no code names (HR and EN).
- **The size rule (R4):** a new test, `__tests__/sizesLeft.test.ts`, lists every hard-coded size left in screens and components with its reason (the chat thread's text, pictures, the frame) and fails on a new one. The chat's error line was the one tap target under 44 pt; it is now at least a round button high.
- **Who sees what:** the menu and settings tests pass unchanged, and the role lists are untouched. The logged medical reads happen only on opening, a filter, a pull, or the return to Liječničke svjedodžbe — never on a socket event, a timer or a focus.

**The texts outside the app** (helpers did the reading; I checked their results)
- **Help:** 4 corrections in HR and EN. Withdrawing an invitation now asks first, the child's own account is a row, "Klub: …" is a tile, and turning offline mode on asks.
- **`UPUTE.md`:** "Put do postavki" rewritten, and 43 older checks corrected or marked "(od zadatka NN: …)".
- **`docs/REHEARSAL.md`:** the board's script R0–R24 now says what to tap, with a short legend on top.
- **`docs/PLAN.md`:** §2.3 describes the one-hand navigation (with Izbornik's rows per role), plus §4.8, and decision 14 now says the redesign is built.
- `docs/GO-LIVE.md` and `app/CLAUDE.md` (29 statements) are updated too.

**Checks (before my first edit → after my last)**

| Check | Result |
|---|---|
| `npm test` | 1162 → **1166**, `# fail 0` |
| Typecheck, `CheckI18nKeys.sh --all` | both pass |
| `bundle:ios` | bundles (1379 modules) |
| `build:web` | 849 → 845 modules; stops at exactly the same host check (`ORDERTODO.md` › 37, item 3) |
| Six fingerprints | identical (this Mac stayed on 192.168.18.24) |
| Rehearsal | 224/226: R13.6 and R13.8 fail before the 12th of the month (today is the 9th) |
| 17 UI scripts on throwaway databases | 248 → 247 of 252 |

About the UI scripts:
- The known failures are unchanged: `e2eTask07ui` (its old checklist check), `e2eTask17ui` (before 15:00) and `e2eTask06`'s `noindex`.
- The one-check difference comes from three checks in the scripts that look too early (each has passed on another run):
  - `e2eTask15ui`: the Dužnici stop tile. It failed 3 of 4 runs after my edits, but that screen's files are byte-identical to before, and the script's own screenshot a moment later shows the tile.
  - `e2eTask06`: the sent page's "Moji zahtjevi" list; it passed on a re-run.
  - `e2eTask14ui`: the console's payment rows; it failed before my edits, passed after.
- No script line changed.

**Web shots (71):** all seven demo accounts through every tab in both modes, plus dark, Veća, Manja, English and the 1280 pt window. Nothing was missing or cut off.

**Appendix A, section by section.** Item by item, with where each one is and who sees it, it is in `docs/LAYOUT-ONE-HAND.md` Appendix B.
- 1–23, everywhere: the frame from task 47; the old help links became Što je ovo? rows.
- 24–30, Izbornik: the account tile, the mode tile, rows per role and Više, each role seeing exactly the rows it saw before.
- 31–49, Početna: at most five tiles, then rows and Više.
- 50–59, Raspored: Dolazim · Ne dolazim for whoever may answer.
- 60–71, Termin: the Tko dolazi tile for whoever may see replies; Više for those who may edit.
- 72–82, Danas and Termini: tiles per role, then Više › Što čeka upravu.
- 83–101, the attendance sheet and Dolasci: president, secretary, coaches, team managers.
- 102–123, Grupe, the roster, the member page, Članovi: as the role lists say; amounts by what the API sends each role.
- 124–140, the event form and Moj profil trenera: one question per screen.
- 141–171, Poruke: message actions and O razgovoru for exactly the people the old sheet and panel showed them to.
- 172–195, announcements and Glas kluba. In "Klub" mode Odluke now lists the active club only (decided in §7.1).
- 196–213, Članarine, Uplatnica, Privole: Privole is under Više.
- 214–242, Upis u klub, Moja djeca, Moji klubovi, Kod za povezivanje: one question per screen.
- 243–267, Članstvo, the medical block, Prijava kluba, Posebno uvjerenje, Prijavi zabrinutost.
- 268–295, the board's money and records: under Više for the same roles.
- 296–329, Postavke, O aplikaciji, Pomoć, Obavijesti, Profil. Obavijesti › Otvori now opens three more alert kinds, for the same recipient a push already opened them for (decided in §7.1).
- 330–333, signed out: as before. The placeholders nobody could reach (333) went.

**Waiting for you** (`ORDERTODO.md` › 59):
1. Phone checks: `UPUTE.md` §6 "Zadatak 66" (walk the board's script, read the four help articles, take every demo account through every tab at Veća), then the checks of tasks 46–65.
2. Four screen titles are still in capitals: MOJA DJECA, MOJI KLUBOVI, KOD ZA POVEZIVANJE, PRIJAVA KLUBA. I left them because this step changes no behaviour and `e2eTask07ui` reads "PRIJAVA KLUBA". Say if they should match Profil and Postavke.
3. Things I found and did not change:
   - An open Uplatnica does not switch to "Plaćeno" by itself when a payment lands.
   - An invitation opened from a link still asks in a dialog rather than on a page.
   - The three scripts that check too early (above) should wait for those elements.
4. One addition in the rehearsal script: R14.1 now has you switch on "Za „Ne dolazim” treba razlog" when creating the training, because R14.2's answer with a reason needs it.

The changes are under `[Unreleased] — Task 66` in `CHANGELOG.md`, with one line in `HRCHANGES.md`. Everything is JavaScript only, so it goes out as an update, with no new build. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
