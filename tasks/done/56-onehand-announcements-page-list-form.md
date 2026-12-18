---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 7e93195f-1585-40eb-8f61-01fac58638e9
---
# 56 · One-hand layout, step 11 of 21: announcements: the page, Obavijesti kluba, the form (the quick announcement)

Needs: `tasks/done/55-onehand-messages-info-new-chat-poll-photos-segments.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Announcements in the app (task 19)" (`AnnouncementScreen` calls `seen` on opening; "Tko je pročitao",
  Ispravi, Povuci; the form's audience from `options`, the live `preview`, pictures only, sent with `uploadFiles`; the
  correction never silent), and task 55's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Announcements" and **"The coach on the field, counted"** (the quick
  announcement's row), §3's Obavijest and Nova obavijest lines, §6 questions 13 and 24, and Appendix A.18 (items 172–182).
- **Today, measured**: `screens/AnnouncementScreen` (the body an inline 16 pt that does not follow the size; files 42 pt 8 apart;
  "✎ Ispravi" and "Povuci obavijest" 42 pt 8 apart; the withdraw an inline panel with no cancel and a white spinner on pale
  red), `screens/KlubAnnouncementsScreen` (no club bar; the pull spinner on every load; at most 100 rows), and
  **`screens/KlubAnnouncementFormScreen`** (the message sheet): Naslov 38 pt, Tekst ≥ 140, 🖼 Slike 42, a 12 pt "remove all"
  text, Važno a 31 pt switch, the audience's chips ≈ 32 and switches ≈ 31, the preview, the blocked reason (12) and Pošalji
  45 pt at the end of the scroll. A coach with one group has it preselected and Roditelji i pratnja on. **The quick
  announcement today takes 6 taps + typing** (Poruke, Obavijesti 31.6, ＋ Nova obavijest 42, Naslov, Tekst, Pošalji).
- Who: an announcement's recipients (P, H, PL, C, TM, B as targeted), the author, PR and SE; `my.CanSeeSeen` and
  `my.CanManage` (the author, PR, SE); the form's writers PR SE C TM (`access.CanWrite`; a coach only his groups; Uprava with
  `MayBoard`); a withdrawn one's text hidden from its recipients.

## What to do
1. **Obavijest** as §2: the answer (❗ and the title, the author line), the corrected and withdrawn lines in their tone, the body
   following Veličina, the files as rows, `Facts` (Za, Dobili ste je kao); **Više**: Prije ispravka (n) → its page, Tko je pročitao
   → its page, Ispravi → the correction, **Povuci obavijest** → its page (the hint, Razlog typed, **Odustani · Povuci obavijest**).
   Opening it still calls `seen` once. Keep `announcement-*` testIDs (`announcement-seen-toggle` becomes the Tko je pročitao
   row: keep the id on it).
2. **Obavijesti kluba** (☰): the rows, **＋ Nova obavijest** the bottom button (`klub-announcements-new` kept), the setup note as the
   answer's line, the club bar, the spinner only on the first load.
3. **Nova obavijest** as §2: **Naslov** (autofocused) and **Tekst** on the page as one question, **Pošalji** the bottom button
   above the keyboard with the blocked reason above it; **Kome** a row with today's prefilled audience and the preview as its
   value → **Kome?** (the scope `Segment` where offered, the sections or groups as chosen rows, the audiences as switch rows with
   their hints, Uprava with `MayBoard`, the preview, Gotovo); **Više**: Slike (0 od 5) → its page (Odaberite slike; each picture
   a row with Ukloni), Važno a switch row; the correction the same page with Naslov and Tekst only and Spremi ispravak; leaving
   with a title or a text asks. What is sent is exactly today's form fields (`announcementFormFields`, `uploadFiles`, the
   120 s timeout). Keep `klub-announcement-*` testIDs (`e2eTask19ui` drives the coach's picker and the send: change its steps
   where the audience is one tap deeper).
4. **Count before and after** in the web build as `trener1@` (one group, parents): the quick announcement from the Danas tab
   (6 → 5: Poruke, Obavijesti, ＋ Nova obavijest, Tekst, Pošalji, with Naslov autofocused); as `predsjednik@`: the whole club
   (today 6: the default scope → 5). **A tap more on the quick announcement is a bug.** Changing the audience takes the Kome row
   and Gotovo more (§2 says so).

## Must not be lost
Appendix A.18 items 172–182, with who sees each (the recipients, the author, PR, SE; CanSeeSeen never a contact; CanManage;
a withdrawn one's text hidden; the writers and their scopes; the preview's counts and channels), and "seen" counted once.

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
  - the UI scripts of the step's screens, `e2eTask19ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (as `mama.horvat@` (a recipient), `baka.horvat@` (pratnja), `trener1@` and `predsjednik@` in "Klub"). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 56:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 56: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 56): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 56: Jednom rukom, korak 11 od 21: obavijesti kluba: obavijest, popis i nova obavijest (<datum>.)`)
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub. **Poruke → Obavijesti → ＋ Nova obavijest**: kursor je već u **Naslov**;
  upiši naslov, tapni **Tekst**, upiši, **Pošalji** je na dnu iznad tipkovnice. Pet tapova od Danas (prije šest).
- [ ] Redak **Kome** pokazuje „U11 · roditelji · 14 osoba”; tap otvara izbor (grupe, roditelji, igrači, treneri) i **Gotovo**.
- [ ] **Više → Slike** dodaje do 5 slika, svaka s **Ukloni**; **Važno** je prekidač.
- [ ] Poslana obavijest se otvori: tekst prati Veličinu (Postavke › Prikaz › Veličina → Veća). **Više → Tko je pročitao** pokazuje
  „Otvorilo n od m” i popis bez kontakata.
- [ ] **Više → Povuci obavijest**: stranica s razlogom i **Odustani · Povuci obavijest**.
- [ ] Prijavi se kao `mama.horvat@naterenu.test`: obavijest je na Početnoj; otvaranje je broji kao pročitanu, jednom.
- [ ] Kao `predsjednik@naterenu.test`: **Izbornik → Obavijesti kluba** ima ＋ Nova obavijest na dnu; Kome nudi cijeli klub.
- [ ] U pregledniku: obrazac isto; Pošalji ostaje vidljiv iznad tipkovnice.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): nova obavijest od Danas do poslane.

## Run 2026-12-08 23:36 · DONE
- session: `7e93195f-1585-40eb-8f61-01fac58638e9` → VS Code Past Conversations ("task: 56-onehand-announcements-page-list-form") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 7e93195f-1585-40eb-8f61-01fac58638e9`
- log: `tasks/watch.sh 20261208-223631-56-onehand-announcements-page-list-form.jsonl`
- time: 3621s · cost: $16.47

I rebuilt step 11 of 21: Obavijest, Obavijesti kluba and Nova obavijest are now on the one-hand blocks. The quick announcement from Danas takes 5 taps instead of 6, and who sees what is unchanged. I only checked this in the web build, not on a phone.

**Before starting:** task 55 is in `tasks/done/` with `STATUS: DONE`.

**What changed for the user**
- **Nova obavijest**: the cursor is already in **Naslov** when the form opens. **Tekst** is on the same page, and **Pošalji** is the bottom button above the keyboard, with the reason above it while it can't send yet. **Kome** is a row showing the audience, prefilled as before, and the head count ("U11 · roditelji · 14 osoba"). It opens **Kome?**. **Slike** and **Važna obavijest** are under Više. Leaving with something typed now asks "Odbaciti obavijest?"; before, it threw the text away.
- **Obavijest**: the title and author are at the top, the text now grows with Veličina, and attachments are rows. Prije ispravka, Tko je pročitao, Ispravi and Povuci obavijest are under Više. Povuci obavijest now asks on its own page with **Odustani · Povuci obavijest**; before, it had no way to cancel.
- **Obavijesti kluba**: it has the club bar, a row per announcement and **＋ Nova obavijest** at the bottom. The spinner shows only on the first load, and a failed load offers Pokušajte ponovno.

**Taps counted in the web build**

| Who | Before | After |
|---|---|---|
| `trener1@`, one group | 6 | 5 (Naslov measured as focused on opening) |
| `predsjednik@`, whole club | 6 | 5 |
| `trener1@` as seeded, with U9 and U11 | 7 | 8 |

- **One group:** the demo `trener1@` coaches both U9 and U11, so for the one-group count I took U9 off him on the throwaway database, as task 53 did.
- **Two groups:** the extra tap is the Kome row plus Gotovo. Changing the audience costs those two taps, which §2 allows.

**Found and fixed:** in the web build, the app's "a push dismisses the keyboard" step was unfocusing Naslov right after it focused. The form now focuses Naslov again once it has opened.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 787 pass | **814**, `# fail 0` |
| `npm run typecheck` | — | clean |
| `bin/CheckI18nKeys.sh --all` | — | passes |
| `npm run bundle:ios` | — | bundles (1 335 modules) |
| `npm run build:web` | 800 modules, stops at the host check | 803 modules, stops at exactly the same host check (`ORDERTODO.md` › 37, item 3), nowhere else |
| Six fingerprints | recorded | identical (this Mac on 192.168.18.31 both times) |
| `e2eTask19ui` | 8/8 | 8/8 |
| Rehearsal | — | 224/226 |

- **Rehearsal:** the two failures are R13.6 and R13.8, which fail before the 12th of the month, as they did for tasks 46–55.
- **`e2eTask19ui`:** its coach step now taps the Kome row before checking the groups.
- **Web shots:** all three screens at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, HR and EN, signed in as `trener1@`, `predsjednik@`, `mama.horvat@` and `baka.horvat@`.
- **Esc:** on a form with a title typed, Esc asks first, and Odustani keeps the title.

**Appendix A.18, item by item (who sees each is unchanged)**
- **172** Opening an announcement still counts it as read once, for a recipient's first open. Two recipients opened it, one of them twice, and the author's page said "Otvorilo 2 od 14". A failed load is now a retry row. Seen by the targeted recipients, the author, the president and the secretary.
- **173** The title with ❗ and the author line are the page's top. The withdrawn line is red, the corrected line amber. The text grows with Veličina. A recipient of a withdrawn announcement sees only "Obavijest je povučena…".
- **174** Attachments are rows. "Za" and "Dobili ste je kao" are a facts block; "Dobili ste je kao" shows only to a recipient, as before.
- **175** Prije ispravka is a row under Više with its own page, shown only when the API sends the edits.
- **176** Tko je pročitao is a row under Više ("Otvorilo n od m") with its own page. It shows only to those the API allows (`my.CanSeeSeen`) and never shows an e-mail or phone.
- **177** Ispravi and Povuci obavijest are rows under Više, for the author, the president and the secretary (`my.CanManage`). Povuci obavijest asks on its own page.
- **178** Obavijesti kluba: the president and secretary see every announcement, coaches and team managers their own. ＋ Nova obavijest needs the API's write permission (`CanWrite`); otherwise the "Klub je u pripremi" note shows. Still at most 100 rows.
- **179** Leaving the form asks. The correction note and the setup note are lines on the page.
- **180** Naslov and Tekst are on the page. Slike moved to its own page with Ukloni per picture. The PDF note is in Što je ovo?. Važna obavijest is a switch row.
- **181** Kome?: a coach sees only their groups, and Uprava only for those the API lets write to the board. The live head count is on that page.
- **182** The blocked reason and the send error sit above Pošalji. Exactly the same fields are sent as before.

**Files changed**
- **Screens and code:** `AnnouncementScreen`, `KlubAnnouncementsScreen`, `KlubAnnouncementFormScreen` (each with its own styles); new `utils/announcementView.ts` with `utils/__tests__/announcementView.test.ts`; small edits to `utils/announcements.ts`, `MessagesScreen/styles.ts` (two styles only the old withdraw panel used) and the form's case in `App.tsx`.
- **Texts:** `assets/i18n/app/{HR,EN}.json`.
- **Script:** `api/bin/e2eTask19ui.sh`, step 4 only.
- **Docs:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§2 note and §7.4 row), `docs/PLAN.md`, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` (§6 "Zadatak 56", plus a note on task 42's photo check). `docs/REHEARSAL.md` and `ORDERTODO.md` needed no change; nothing new waits for you.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 56" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, my `/tmp` files are deleted, and I ran no git commands.

STATUS: DONE
