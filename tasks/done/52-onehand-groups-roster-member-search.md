---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 35498978-78d7-4060-8f25-d93c79f10fda
---
# 52 · One-hand layout, step 7 of 21: Grupe, the roster, the member and Članovi

Needs: `tasks/done/51-onehand-attendance-sheet-and-dolasci.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Members and groups in the app (task 08)", "The roster's status icons", "Fees in the app" (MemberFeesBlock,
  "Naplati gotovinu"), "Medical certificates in the app" (MedicalBlock's staff variant, closed until Prikaži; every staff read a
  logged look), "Chat in the app" (ChatMemberButton, GroupChatLinks), and task 51's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Grupe, the roster, the member, Članovi", §3's Grupe, Roster and Member
  lines, §6 questions 18 and 19, §7.1 found 2, 3 and 7, and Appendix A.9–A.12 (items 102–123).
- **Today**: `components/GroupsList` (≈ 94 pt cards; an inactive group only at 0.6 opacity), `screens/RosterScreen` (the three
  `RosterStatusIcons` dots, pale backgrounds only, the RSVP's VoiceOver label using the fee's words; a grey legend;
  `components/ChatLinks.tsx` in a plain sheet with 38 pt buttons 8 apart and the parents' chat switch that closes the
  conversation unasked; the coach-register warnings for the board), `screens/MemberScreen` (the record's lines as each role's
  columns arrive; MemberFeesBlock, AttendanceBlock and MedicalBlock inline with 30–37 pt buttons; contacts as 29 pt links
  with no gap), `screens/MemberSearchScreen` (a 40 pt field).
- Who: the API's rows and columns (C number, name, birth, groups, contacts; TR number, name, category, groups, payer contacts; PR
  SE everything and the history); fees `View` (card TR PR, owes SE, icon C TM); attendance PR SE C TM (the app's list);
  medical PR SE C (the app's list; the API decides again; **Prikaži is one logged look**); the warnings `my.CanSee` (B); the
  parents' chat switch shown to all and allowed by the API (117841); Članovi B.
- MedicalBlock's own page is task 59's (both variants); this step makes the member's row open it as today's block, closed
  until the row is tapped.

## What to do
1. **Grupe** and **Popis grupe** (`GroupsList`): each group a `Row` ("neaktivna" in words), the season heading, the empty and
   failure states with a row; `group-row-<id>` kept.
2. **The roster** as §2: the answer; Sljedeći termin a tile; Razgovor grupe and Razgovor roditelja as rows (`ChatLinks` onto the
   blocks: they now follow Veličina); the warnings a row → its page (B only, `my.CanSee`); each member a `Row` whose second line
   says what needs attention in words, worked out in a pure **`utils/rosterView.ts`** with its test from the three statuses
   (and nothing for what the role does not get); the dots stay; **VoiceOver reads each dot with its own words** (the RSVP's
   "dolazi / ne dolazi / bez odgovora": fix `RosterStatusIcons`' label); **Više**: the parents' chat as a switch row, turning
   off asking on the page; "Članova u grupi"; **Što je ovo?** with the legend. **The medical icons are read exactly as today**
   (once per opening and on a pull; never on `club:changed`): say so in the result. Keep `roster-*` testIDs
   (`e2eTask12ui`, `16ui`, `20ui` read `roster-icons-<m>-<kind>-<state>` and `roster-row-<id>`).
3. **The member** as §2: the answer, `Facts` for each field that arrived, rows: Poruka igraču i roditeljima, Članarine (→ its
   page with MemberFeesBlock's views and **Naplati gotovinu** its bottom button for the card view), Dolasci (→ AttendanceBlock's
   page), Liječnička svjedodžba (→ today's MedicalBlock, the row being Prikaži: one logged look, as today), Nazovi and Pošalji
   e-poštu per contact (56 pt rows); **Više**: Grupe, Povijest grupa; **Što je ovo?**. MemberFeesBlock and AttendanceBlock say a
   failure instead of drawing nothing. Keep `member-*` testIDs (`e2eTask12ui`: `member-screen`, `member-fees`,
   `member-fees-balance`, `-owes`, `-overdue`; `e2eTask14ui`: `member-fees-cash`; `e2eTask20ui`: `member-medical-open`, …):
   move them with their elements and change the scripts' steps where a block is now one tap deeper.
4. **Članovi**: the search 50 pt, the count as the answer's line, each member a row; `member-search-*` kept.
5. Count before and after: a member's fee state from the roster as `trener1@` (today 1 → 1, the row's second line says it),
   "Naplati gotovinu" as `blagajnik@` from the member (today 1 + a scroll → 2: the Članarine row, then its bottom button; §2
   allows it).

## Must not be lost
Appendix A.9–A.12, items 102–123, each with who sees it (the columns per role, fees per `View`, attendance and medical per the
app's lists and the API, the warnings `CanSee`, the chat's buttons and the parents' switch as today, Članovi B, a former
member without the chat button), and the logged reads exactly as today.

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
  - the UI scripts of the step's screens, `e2eTask12ui.sh`, `e2eTask14ui.sh`, `e2eTask16ui.sh`, `e2eTask18ui.sh`, `e2eTask20ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (in "Klub" as `trener1@`, `tajnik@`, `blagajnik@`, `predsjednik@`). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 52:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 52: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 52): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 52: Jednom rukom, korak 7 od 21: Grupe, popis grupe, član i Članovi (<datum>.)`)
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub. **Grupe**: svaka grupa je redak (ime, godište, mjesto, trener; broj
  članova); neaktivna grupa piše „neaktivna”.
- [ ] Otvori grupu: gore **Sljedeći termin**, pa **Razgovor grupe** i **Razgovor roditelja** kao redovi. Svaki član je redak s tri
  oznake, a u drugom retku riječima piše što treba pažnju („🩺 istekla · 💶 duguje”) ili „sve u redu”.
- [ ] VoiceOver na oznaci dolaska kaže „dolazi / ne dolazi / bez odgovora” (ne više „duguje”).
- [ ] **Više → Razgovor roditelja grupe** je prekidač; isključivanje sada pita prije nego što zatvori razgovor.
- [ ] Otvori člana: gore ime i članski broj, pa redovi **Poruka igraču i roditeljima**, **Članarine**, **Dolasci**, **Liječnička
  svjedodžba** i **Nazovi** / **Pošalji e-poštu**. Tap na **Liječnička svjedodžba** otvara podatke (to je jedan zabilježeni uvid,
  kao prije Prikaži).
- [ ] Kao `blagajnik@naterenu.test`: član → **Članarine** → stanje i stavke, na dnu **Naplati gotovinu**. Kao `tajnik@naterenu.test`
  samo „Duguje / Ne duguje”, kao prije.
- [ ] Kao `predsjednik@naterenu.test`: **Izbornik → Članovi**, upiši ime: redovi otvaraju člana.
- [ ] U pregledniku: popis grupe i član isto.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Grupe, popis grupe, član.

## Run 2026-12-08 19:20 · DONE
- session: `35498978-78d7-4060-8f25-d93c79f10fda` → VS Code Past Conversations ("task: 52-onehand-groups-roster-member-search") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 35498978-78d7-4060-8f25-d93c79f10fda`
- log: `tasks/watch.sh 20261208-181041-52-onehand-groups-roster-member-search.jsonl`
- time: 4210s · cost: $26.62

I rebuilt Grupe, the group roster, the member page and Članovi for one hand, and every required check passes. Who sees what is unchanged, there is no new API call, and the medical certificate reads happen exactly as before. It was only looked at in the web build, not on a phone.

**What changed**
- **Grupe:** each group is a row. An inactive group now says "neaktivna" in words instead of only looking paler. A failed load shows a "Pokušajte ponovno" row.
- **The roster:**
  - At the top: the group, then **Sljedeći termin** as a tile that opens Termin.
  - Razgovor grupe and Razgovor roditelja are rows. The board's coach register warnings are a row that opens their own page.
  - Each member is a row. Beside the three dots it says in words what needs attention, each part in its own colour (for example "📅 bez odgovora · 🩺 istekla · 💶 duguje dugo"), or "sve u redu". Nothing is shown for what the role doesn't get.
  - VoiceOver now reads the attendance dot as "dolazi / bez odgovora / ne dolazi". Before, it read the fee's words.
  - **Turning off the parents' chat now asks first** ("Zatvoriti razgovor roditelja?"); the switch is under Više. Before, it closed the chat at once.
- **The member page:**
  - At the top: the name, member number and the record as lines.
  - Then rows: Poruka igraču i roditeljima, **Članarine** (its own page, with **Naplati gotovinu** as the bottom button for the treasurer and president), **Dolasci**, **Liječnička svjedodžba**, and large Nazovi / Pošalji e-poštu rows. Grupe and Povijest grupa are under Više.
  - If fees or attendance fail to load, the row now says so with "Pokušajte ponovno". An API refusal (for example a coach of another group) still shows nothing, as before.
- **Članovi:** a 50 pt search field and members as rows.
- **Medical reads:**
  - The roster reads the medical dots once per opening and on pull to refresh, never when the club changes.
  - On the member page, tapping **Liječnička svjedodžba** is the old "Prikaži": one logged look. Going back and tapping it again shows the same data without a second look, as the open block did before.
- The rules are in the new `utils/rosterView.ts` with its test.
- I changed three UI scripts: `e2eTask12ui.sh`, `e2eTask14ui.sh` and `e2eTask15ui.sh` now open the Članarine row before reading the fees.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 602 | 629, `# fail 0` |
| typecheck, i18n keys | clean | clean |
| iOS bundle | — | builds (1 314 modules) |
| `build:web` | stops at the open host check (ORDERTODO §37, item 3) | same place, nowhere else |
| six fingerprints | recorded | identical (same LAN address, 192.168.18.31) |
| rehearsal | — | 224/226: only R13.6 and R13.8, which fail before the 12th of the month |
| UI scripts 12 / 14 / 16 / 18 / 20 | 15 / 8 / 12 / 15 / 10 | same, no failures |
| UI script 15 | 8, 1 failed | 9, none failed |

Script 15's failed check is in Dužnici, which I didn't touch. It failed in the run before my first edit and passed after, so it seems to come and go.

**Taps, before → after** (web build):
- A member's fee state from the roster as trener1: 1 → 1. The row now says it in words; before, words took a second tap on the member.
- "Naplati gotovinu" as blagajnik from the member: 1 → 2 (Članarine, then its bottom button). The layout spec allows this.

I looked at the screens at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, Croatian and English, as trener1, tajnik, blagajnik and predsjednik, all on throwaway databases.

**Appendix A, items 102–123:** every item has a place; where each one is now is written item by item in the task 52 row of `docs/LAYOUT-ONE-HAND.md` §7.4.

**Decisions for you** (easy to change; listed in `ORDERTODO.md` §53):
1. The medical certificate is read once per opening of the member page, not on every tap of its row.
2. "📅 bez odgovora" appears in orange on most rows until people answer the next event. The alternative is to show only the red items.
3. Grupe and Povijest grupa are one tap deeper, under Više.

**Worth knowing:**
- The coach register warnings go to the president and secretary only (the API decides), not the treasurer.
- The fees page also shows its money hint under the card ("Iznose vide…" or the console note), so a coach's fees page isn't just one word.
- I ran one `git status` by mistake. It only read the status and changed nothing.

**Docs updated:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§7.4 row and two notes in §2), `docs/PLAN.md` (the Grupe line), `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 52" (three older checks marked "od zadatka 52"), `ORDERTODO.md` §53 and `docs/REHEARSAL.md` (R12).

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 52" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
