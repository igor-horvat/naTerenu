---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 5c97c991-7477-44aa-9a30-efb4b2965c7c
---
# 64 · One-hand layout, step 19 of 21: Profil, Obavijesti, Pomoć

Needs: `tasks/done/63-onehand-board-records-medical-obligations-safeguarding-signups.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Navigation" (AlertsScreen sets the unread count; `hooks/useNotificationPolling`), "The stack" (Obavijesti
  re-reads on top again), "Postavke and O aplikaciji" (Profil holds the sessions), and task 63's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Profil, Obavijesti, Pomoć", §3's lines, §6 question 24, §7.1 found 1, 2, 3, 4,
  8 and 9, and Appendix A.34 (items 314–316), A.35 (items 317–321) and A.36 (items 322–329).
- **Today**: `screens/ProfileScreen` (the Uredi pill and its level; the photo's system sheet with four buttons — Android drops
  "Odustani" —, "Ukloni fotografiju" at once; the device ✕ 36 pt; every message in green; "Jezik" "hr"; an empty phone means
  unchanged so a phone can never be removed; no testIDs), `screens/AlertsScreen` (a blue dot for unread; **Pročitano and Izbriši only
  by a swipe**, Izbriši unasked; "Označi sve pročitanim" in the top bar; three kinds the push opens are not tappable here; a failed
  load says "Još nema obavijesti." and sets the badges to 0), `screens/HelpScreen` (a 38.8 search, 40.8 Da / Ne, 42.8 see-also
  rows, no testIDs).
- Who: all signed in; the sessions not offline; Uredi and the photo off offline.

## What to do
1. **Profil** as §2: the answer, the photo a tile → **Fotografija profila** (rows; **Ukloni fotografiju** asking on the page), `Facts`
   (Jezik in words), **Ime i prezime** and **Telefon** rows → each its question with **Spremi** (removing the phone possible: send what
   the API's user update takes for an empty phone; if the API cannot clear it, keep today's behaviour and say so in the result and in
   `ORDERTODO.md` — no API change here), **Promijeni lozinku** → its page, **Više › Prijavljeni uređaji (n)** → their page (a device →
   **Odjavi** asking; **Odjavi sve ostale uređaje** at the bottom asking), the notice in its tone. Add testIDs (`profile-*`).
2. **Obavijesti** as §2: each alert a row ("Novo" in words), → **the alert's page** (the text; **Otvori** for every kind the push
   opens — the same table as App.tsx's `onPushOpened`, moved into a pure **`utils/alertTarget.ts`** with its test that both use;
   **Označi kao pročitano**; **Više › Obriši** asking); **Označi sve pročitanim** the bottom button; the swipe stays a shortcut; a
   failed load a row with Pokušajte ponovno (the badge unchanged). Add testIDs (`alert-row-<id>`, `alert-open`, …).
3. **Pomoć** as §2: the search 50 pt with a 44 pt ✕, the articles as rows ("Pročitano" in words), an article's steps, Pogledajte i
   rows, **Ne · Da** as `Choice`, Pišite nam o ovom članku a row; testIDs (`help-*`).

## Must not be lost
Appendix A.34 items 314–316, A.35 items 317–321 and A.36 items 322–329, with who sees each (offline's disabled parts; the
sessions; this device), the unread count and its badges, the help's read marks and answers.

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
  - the UI scripts of the step's screens, `e2eTask15ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (as `mama.horvat@` (alerts of several kinds: a slip, a reminder, an announcement) and `predsjednik@`). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 64:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 64: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 64): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 64: Jednom rukom, korak 19 od 21: Profil, Obavijesti, Pomoć (<datum>.)`)
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik → (pločica s imenom) → Profil**: fotografija je pločica → stranica s
  **Fotografirajte**, **Odaberite iz fotografija**, **Ukloni fotografiju** (pita); na Androidu je **Odustani** tu.
- [ ] **Ime i prezime** i **Telefon** su redovi, svaki sa svojim pitanjem i **Spremi** na dnu. Jezik piše „Hrvatski”. Greške su crvene.
- [ ] **Više → Prijavljeni uređaji**: uređaj → **Odjavi** pita; **Odjavi sve ostale uređaje** na dnu pita.
- [ ] **Izbornik → Obavijesti**: nepročitane pišu „Novo”; tap otvara obavijest s **Otvori**, **Označi kao pročitano**, **Više → Obriši**
  (pita). **Označi sve pročitanim** je na dnu. Povlačenje ulijevo i dalje radi.
- [ ] Obavijest „Zahtjev za klub nije odobren” sada se otvara i iz popisa (kao iz push obavijesti).
- [ ] **Izbornik → Pomoć**: pretraga velika; članci redovi; **Je li ovo pomoglo?** s **Ne · Da**.
- [ ] U pregledniku: Obavijesti bez povlačenja — sve se radi tapom.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Profil, Obavijesti, Pomoć.

## Run 2026-12-09 10:41 · DONE
- session: `5c97c991-7477-44aa-9a30-efb4b2965c7c` → VS Code Past Conversations ("task: 64-onehand-profile-alerts-help") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 5c97c991-7477-44aa-9a30-efb4b2965c7c`
- log: `tasks/watch.sh 20261209-094239-64-onehand-profile-alerts-help.jsonl`
- time: 3516s · cost: $24.83

I rebuilt step 19 of 21: Profil, Obavijesti and Pomoć now use the one-hand blocks. All checks pass or fail exactly as they did before my first edit. I looked at the screens only in the web build, not on a phone.

**One thing you need to decide: the phone number still cannot be removed.** The task asked for it, but the API keeps the stored number whenever it gets an empty one (`UserUpdateProfile.sql`), and this step may not change the API. So an empty field still means "unchanged", as before. The Telefon page now says so: "Prazno polje ne briše broj: … ostaje upisan." `ORDERTODO.md` › 57 says what an API task would change if you want removal. Reply yes (and whether removal needs anything more, as §57 asks) or no.

**What changed for the user**
- **Obavijesti**:
  - Each alert is a row, and an unread one says "Novo" in words (it was a blue dot).
  - A tap opens the alert's page: the whole text, **Otvori** at the bottom, Označi kao pročitano, and Više › Obriši, which now asks first (it used to delete at once).
  - Označi sve pročitanim is the bottom button; the swipe left still works as a shortcut.
  - When loading fails it says so with "Pokušajte ponovno", and the 🔔 count stays as it was (it used to say "Još nema obavijesti." and reset the count to 0).
  - The push and the list now use one shared table for where an alert opens (`utils/alertTarget.ts`). So three alerts that opened only from a push now open from the list too: "Zahtjev za klub nije odobren", "Liječničke svjedodžbe ovaj tjedan" and "Vaš prijedlog". Opening the medical digest logs a look, exactly as opening it from the push or the menu does.
- **Profil**:
  - The photo is a tile that opens its own page: Fotografirajte, Odaberite iz fotografija, Ukloni fotografiju (which now asks first), and Odustani at the bottom (Android used to drop it).
  - Ime i prezime and Telefon are rows, each with its own page and Spremi at the bottom; each sends exactly what the old form sent.
  - Jezik says "Hrvatski" instead of "hr".
  - Under Više, Prijavljeni uređaji: each other device asks before it is signed out, and Odjavi sve ostale uređaje is at the bottom.
  - Success messages are green and errors red (everything used to be green).
- **Pomoć**: the title is "Pomoć" (it was "KAKO"). The search is a big field with a big ✕, and articles are rows that say "Pročitano". Inside an article the steps are numbered, Pogledajte i entries are rows, and "Je li ovo pomoglo?" has big Ne · Da buttons.
- Who sees what is unchanged.

**Choices I made** (listed in `ORDERTODO.md` › 57, easy to reverse)
- I deleted `components/ListRow`. No screen used it after this step, and the navigation test requires every component to be in use.
- Opening an alert's page does not mark it read; Otvori, Označi kao pročitano and the swipe do.
- The swipe's Obriši asks too, like the page's.
- The phone number appears only as its row's value, not also among the facts at the top.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 1088 | **1138**, `# fail 0` |
| `npm run typecheck` | — | clean |
| `CheckI18nKeys.sh --all` | — | passes |
| `bundle:ios` | — | bundles (1 384 modules) |
| `build:web` | 849 modules, stops at the host check | 852 modules, stops at exactly the same host check (`ORDERTODO.md` › 37, item 3) |
| Six fingerprints | recorded | identical (this Mac on 192.168.18.31 both times) |
| Rehearsal | — | 224/226 |
| `e2eTask15ui` | 9/9 | 9/9 |

- **Rehearsal:** the two failures are R13.6 and R13.8, which fail before the 12th of the month (today is the 9th).
- **Web shots:** 48, as `mama.horvat@` (alerts of several kinds) and `predsjednik@`, at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, HR and EN. They caught three things I then fixed: the swipe's red button showed at the row corners, an English date read month-first, and a long help-article title was cut off in the top bar.

**Appendix A, item by item**
- **314–316 Pomoć** (everyone, offline too):
  - 314: the search and its result line.
  - 315: the articles as rows; the lead and the offline note are in Što je ovo?.
  - 316: an article with numbered steps, Pogledajte i rows, Ne · Da and the mail row.
- **317–321 Obavijesti** (everyone signed in):
  - 317: Označi sve pročitanim at the bottom.
  - 318: rows with "Novo" in words.
  - 319: the alert's page with Otvori for every kind a push opens.
  - 320: the swipe is a shortcut; Obriši asks.
  - 321: a load failure shows a retry and leaves the badge alone.
- **322–329 Profil** (everyone signed in; the edits and the photo are off when offline, and the devices don't show offline):
  - 322: the Uredi button is gone.
  - 323: the photo's page.
  - 324: the answer at the top, and messages in their tone.
  - 325: the facts at the top (Jezik in words) and my roles per club.
  - 326: Više › Prijavljeni uređaji with each device's question.
  - 327: Promijeni lozinku.
  - 328: Ime i prezime and Telefon, each with its own page (phone limit above).
  - 329: the password page.

**Files changed**
- **Screens:** the three screens and their `styles.ts`, plus `App.tsx`.
- **New rule modules:** `utils/alertTarget.ts`, `alertsView.ts`, `profileView.ts`, `helpView.ts`, with their tests.
- **Tests updated:** `frame.test.ts`, `tone.test.ts` and a comment in `navigationProps.test.ts`.
- **Texts:** the app and help locales (HR and EN).
- **Docs:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§2 note, §7.4 row), `docs/PLAN.md`, `docs/REHEARSAL.md` (the devices path), `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` (§6 "Zadatak 64", plus notes on six older checks), and `ORDERTODO.md` › 57.
- No API, library, console, site or e2e script changed.

Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql` again; it still lists 524 procedures.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 64" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
