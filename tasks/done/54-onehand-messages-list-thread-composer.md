---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 32e979a0-0563-45dc-9cb8-d3b166c6fa68
---
# 54 · One-hand layout, step 9 of 21: Poruke: the list, a conversation, the message's page, the composer

Needs: `tasks/done/53-onehand-event-form-and-coach-profile.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Chat in the app: Poruke with the ten safeguarding rules (task 18, PLAN §4.9)" (every rule is the API's;
  the app shows what arrived and the API's sentence), "Announcements in the app" and "Glas kluba in the app" (Poruke' segments),
  and task 53's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Poruke" (the list and a conversation), §3's Poruke and thread lines, §4's
  chat rules, §6 questions 14–16, §7.1 found 1, 2, 3 and 4, and Appendix A.15 (items 141–145) and A.16 (items 146–158).
- **Today** (`screens/MessagesScreen/`: `index.tsx`, `MessageBubble.tsx`, `ActionSheet.tsx`, `Composer.tsx`, `messagesModel.ts`,
  `format.ts`, `styles.ts`): the segments Razgovori · Obavijesti · Ankete stack vertically (the row's `filterRow` style has no
  `flexDirection`); the club filter chips 31.6 pt with the choice only a fill; conversation rows 56 pt 6 apart, the unread title
  not bold; **every message action behind a 350 ms long press** (no tap action; the web hardly has one); the reaction chips
  21.6 pt; the report's reason sends at once; the chat poll's options 34 pt, 6 apart, still tappable in a read-only
  conversation; the composer's ＋ and ↑ 40 pt, the field 38, the reply ✕ ≈ 24 × 22, the draft lost on Natrag; the system lines
  show raw keys (`chat.sysCreated`, `sysRenamed`, `sysAdded`, `sysRemoved`, `sysLeft` and their `…Me` exist in no locale);
  "… piše" never goes; the list's error has no retry. `messagesModel.ts` (pure) holds `canReply`, `canCopy`, `canReport`,
  `canDeleteForEveryone`, `pollTally`, `nextChoice`, `conversationTitle`.
- Who: the conversations the API says I am in (rule 9); a helper none; each action exactly today's model rules and
  `my.WriteCode`; the photo check before the picker (rule 6); report for everyone (rule 7); delete for everyone keeps the copy
  (rule 8).
- O razgovoru, Nova poruka, the poll form, the photo viewer and the Obavijesti / Ankete segments are task 55's.

## What to do
1. **The list** as §2: the `Segment` Razgovori · Obavijesti (n) · Ankete (n) (fixing the stacking), **Klub: Svi klubovi** a row →
   **Koji klub?** ("Moje" with several clubs), each conversation a `Row` ("🔕 utišan" and "🔒 samo čitanje" in words, bold while
   unread, the count as a badge read in words), the empty and failure states with a row; ✏️ in the header **always opens Nova
   poruka** (the writers' ＋ Nova obavijest / anketa move to the segments in task 55; until then keep them where they are).
   `chat-conv-<id>`, `chat-filter-<club>` (now on the Koji klub? choices), `messages-segment-*` kept.
2. **A conversation** as §2: ⓘ a 44 pt round button (with a testID `chat-info`, keeping its accessibility label "O razgovoru" that
   `e2eTask18ui` finds), Starije poruke a row, the day lines at 13 pt, **the system lines in words** (add the `chat.sys*` keys in
   HR and EN with their variables; a test that every key `systemText` builds exists in both), "… piše" going after 4 s (a timer
   that reads `useSwipeBackLive()`: it may run only while the thread is on top — `coveredScreens.test.ts` must allow it by name,
   or use a re-render the store already makes; say which), the reactions as text under the bubble.
3. **The message's page** (an inner level), opened by a tap on a bubble (the long press stays and opens the same page): the
   message as its answer, **Reakcija** → the eight as `Choice` buttons, Odgovori, Kopiraj, Zatvori anketu (asking), **Prijavi
   poruku** → **Zašto prijavljujete poruku?** (the four reasons as `Choice`) → the question on the page (**Odustani · Prijavi**),
   Obriši za mene, Obriši za sve (each asking with today's words, the minors' 90-day sentence as today); which rows show worked
   out in a pure **`utils/messageActions.ts`** over `messagesModel.ts`' rules, with its test (**exactly today's rules**, and the
   reactions and votes offered only while the conversation may be written). Keep `sheet-reply`, `sheet-copy`, `sheet-closePoll`,
   `sheet-report`, `sheet-deleteMe`, `sheet-deleteAll`, `sheet-<reason>`, `chat-react-<emoji>` on the rows that do the same
   (`e2eTask18ui` long-presses `chat-bubble-<id>` and taps `sheet-report`, `sheet-inappropriate`: add the new question's
   confirm to its steps).
4. **A poll in the chat**: each option a chosen `Row` (56 pt) with its count and voters, a tap votes as today (unasked, a second
   tap on my single choice takes it back), "Anketa: savjetodavno, nije odluka kluba" on it.
5. **The composer**: ＋ and ↑ 44 pt round buttons, the field ≥ 50 pt, the reply bar's ✕ and a staged photo's ✕ 44 pt, the rule-6
   notice word for word, **leaving with a draft asks on the page**, the attach sheet a page of three rows (Kamera · Galerija ·
   Anketa; `sheet-camera`, `sheet-gallery`, `sheet-poll` kept); `chat-input`, `chat-send`, `chat-attach`, `chat-photo-consent`,
   `chat-readonly`, `chat-error` kept.
6. Count before and after (§2's table) as `trener1@` in "Klub": a quick message to the group (4 → 4); as `mama.horvat@`: read the
   newest message (2 → 2); report a message from inside a thread (4 with a hold → 4 with taps: the bubble, Prijavi poruku, the
   reason, the question's Prijavi; OK on the report's alert is gone as a tap: say what replaced it).

## Must not be lost
Appendix A.15 items 141–145 and A.16 items 146–158, with who sees each (a conversation only for its members; a helper's empty
list; each action by today's model rules and `WriteCode`; the read marks only in a direct chat; the photo check before the
picker; the 90-day copy's sentence; the read-only notice's codes), and the ten rules of §4 as they are.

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
  - the UI scripts of the step's screens, `e2eTask18ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (as `mama.horvat@` (U11 group chat), `baka.horvat@` (no chats), `dino.maric@` (a minor with an own account), `trener1@` in "Klub", and `tajnik@` (the safeguarding contact) for a reported message). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 54:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 54: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 54): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 54: Jednom rukom, korak 9 od 21: Poruke: popis, razgovor, poruka i pisanje (<datum>.)`)
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Poruke**: gore **Razgovori · Obavijesti · Ankete** u jednom retku (prije su
  bili jedan ispod drugog). Razgovor s nepročitanim porukama ima podebljan naslov i broj.
- [ ] Otvori razgovor U11: sistemske poruke pišu riječima („… je dodan/a u razgovor”), ne više „chat.sysAdded”.
- [ ] **Tap** na poruku (ne dugi pritisak) otvara stranicu poruke: **Reakcija**, **Odgovori**, **Kopiraj**, **Prijavi poruku**,
  **Obriši za mene** (i **Obriši za sve** na svojoj poruci mlađoj od 24 sata). Dugi pritisak i dalje radi isto.
- [ ] **Prijavi poruku** → razlog → pitanje „Prijaviti poruku?” s **Odustani · Prijavi**; nakon prijave piše da je otišla osobi za
  zaštitu djece i predsjedniku.
- [ ] Reakcije su ispod poruke kao tekst („👍 3 · i vi”); mijenjaju se na stranici poruke.
- [ ] Polje za pisanje i tipke **＋** i **↑** su veće; s napisanom porukom **‹ Natrag** pita „Odbaciti poruku?”.
- [ ] Anketa u razgovoru: odgovori su veliki redovi; tap glasa, drugi tap na svoj odgovor ga povlači, kao prije.
- [ ] Kao `baka.horvat@naterenu.test`: „Još nema razgovora. …”, kao prije.
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub: **Poruke** → razgovor grupe → upiši → **↑**: četiri tapa, kao prije.
- [ ] U pregledniku: tap mišem na poruku otvara stranicu poruke (bez držanja).
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): popis, razgovor, stranica poruke.

## Run 2026-12-08 21:37 · DONE
- session: `32e979a0-0563-45dc-9cb8-d3b166c6fa68` → VS Code Past Conversations ("task: 54-onehand-messages-list-thread-composer") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 32e979a0-0563-45dc-9cb8-d3b166c6fa68`
- log: `tasks/watch.sh 20261208-201956-54-onehand-messages-list-thread-composer.jsonl`
- time: 3327s · cost: $24.14

Shots, then the after-runs (e2eTask18ui, 19ui, 24ui, the tap count) are running in the background; I'll continue when they report.
