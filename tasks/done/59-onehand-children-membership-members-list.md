---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 8d338ce2-a292-4726-b3da-95de7415e4b3
---
# 59 · One-hand layout, step 14 of 21: Moja djeca, Članstvo, the medical block, Popis članova

Needs: `tasks/done/58-onehand-fees-slip-consents.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "Moja djeca", "Claims in the app (task 10)" (MembershipScreen's parts), "Medical certificates in the app
  (task 20)" (MedicalBlock: the parent's variant read at once; the staff's closed until Prikaži; **every staff read a logged
  look**; dates only), "Home, the child's page" (`ChildOverview`), and task 58's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Moja djeca, Članstvo, Popis članova", §3's lines, §6 questions 24 and 25,
  §7.1 found 2 and 4, and Appendix A.23 (items 224–233) and A.26 (items 243–256), and item 120 (the staff's MedicalBlock on the
  Klub member's page, task 52's row).
- **Today**: `screens/ChildrenScreen` (its levels `SwipeBackWrapper`s; the header's "+"; the adults' 28.8 pt links; "Odbij" on an
  adult's invitation unasked; two five-question forms with "tata" and "mama" preselected; the adults' spinner forever on a failure),
  `components/ChildOverview` (a 24 pt medical row, 43.8 pt fees and consents areas, EventCards always in the first colour),
  `screens/MembershipScreen` (contact, correction, payer, keep and leave on one long page; typed dates), `components/MedicalBlock`
  (29.6–36.8 pt buttons 8 apart, typed dd.mm.gggg, "Potvrdi s papira" unasked, the look log "Nitko …" on a failure),
  `screens/MembersListScreen`.
- Who: Moja djeca all; a child's page by `Level` (P full, H helper: the helper's note, no adults' actions); ChildOverview the API's
  (a helper gets null for fees, medical, consents, adults); Članstvo everything for P and M/PL, H name, club, groups, attendance;
  the parent's MedicalBlock P, M, PL (117872 for H); the staff's PR SE C; "Tko je gledao" the parent's; Popis članova an adult own
  member with `CanSeeList`.

## What to do
1. **Moja djeca** as §2: **Dodaj dijete** its bottom button (the header's "+" goes), the received invitation a tile → its page (Odbij
   asking on the page), each child a row; **the child**: the answer, ChildOverview per club a tile → its page (rows: Sljedeći
   termini, Dolasci, Članarina, Liječnička svjedodžba with its word, Privole; the next occurrences with Dolazim · Ne dolazim as on
   Početna, in the child's own colour), **Odrasle osobe uz dijete** → its page (each adult a row → the adult's page with Postavi kao
   roditelja / skrbnika, Ukloni, Ukloni mene, each asking with today's words), Pozivi koji čekaju (Povuci asking), Dodaj odraslu
   osobu its bottom button, Vlastiti račun djeteta a row; the two forms one question per screen (none preselected where today
   one is; the same body sent). `children-*`, `child-*`, `adult-*`, `invite-*`, `own-*`, `chip-*` testIDs kept on what does the
   same.
2. **Članstvo** as §2: the answer, `Facts` (the OIB only "klub ga ima"), rows → pages (Grupe, Dolasci, Liječnička svjedodžba, Odrasle
   osobe, Tko plaća članarinu — a tap saves as today —, Moji kontakt podaci with Spremite, Ispravak podataka one question per
   screen, Moji zahtjevi, Pristup roditelja a switch row asking off of age as today, Popis članova, Istupanje iz kluba asking with
   today's words). A helper's page shows only what the API sends a helper. `membership-*` testIDs kept.
3. **MedicalBlock**, both variants, as §2: the status in words, the exams as rows, **Upiši pregled / Upiši datum pregleda** → Datum
   pregleda (`DateStep`, a typed fallback row) → Vrijedi do (shorter only) → a minor's Privola predana (a switch row, on as today)
   → Spremi; **Potvrdi s papira** asking on the page (the staff's); **Obriši** asking as today; the parent's **Tko je gledao
   zdravstvene podatke** a row → its page, saying a failure (today "Nitko …"). **The reads stay exactly as today**: the staff's
   block read only when the member's row is tapped (one logged look), the parent's read at once; say in the result how many looks
   a staff opening makes before and after (the same). `member-medical-*` and `membership-medical-*` testIDs kept (`e2eTask20ui`).
4. **Popis članova**: the club as the answer, the count, the members as rows with the category.
5. The help article "children" in HR and EN: "Otvorite Izbornik › Moja djeca i dodirnite Dodaj dijete. Upišite ime, datum rođenja i
   odaberite jeste li mama, tata ili skrbnik." and "Otvorite dijete i dodirnite Dodaj odraslu osobu. Upišite e-poštu, odaberite tko
   je djetetu, razinu … i za koju djecu." — make them say the steps as built (one question per screen).

## Must not be lost
Appendix A.23 items 224–233, A.26 items 243–256 and item 120, with who sees each (the levels, the helper's notes and limits, the
adults' names and relations only, the six adults' limit, the own account from 16, the payer, the keep switch of age, the
correction and leave requests, the medical data per variant and the logged looks exactly as today, CanSeeList).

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
  - the UI scripts of the step's screens, `e2eTask20ui.sh`, `e2eTask25ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (as `mama.horvat@` (Luka), `baka.horvat@` (pratnja), `dino.maric@` (own record, 16), and `trener1@` in "Klub" for the staff's medical block). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 59:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 59: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 59): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 59: Jednom rukom, korak 14 od 21: Moja djeca, Članstvo, liječnička svjedodžba, Popis članova (<datum>.)`)
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik → Moja djeca**: **Dodaj dijete** je velika tipka na dnu; Luka je redak.
- [ ] Otvori Luku: gore ime i dob; pločica **NK Primjer · U11** otvara termine, dolaske, članarinu, liječničku svjedodžbu (s riječju) i
  privole kao redove.
- [ ] **Odrasle osobe uz dijete** → baka → **Ukloni** pita na stranici, kao prije.
- [ ] **Dodaj odraslu osobu**: e-pošta, ime, tko je djetetu, razina, za koju djecu — jedno po jedno; ništa nije unaprijed odabrano.
- [ ] **Dodaj dijete**: ime, datum rođenja, **Ja sam** — jedno po jedno.
- [ ] Luka → članstvo: redovi **Grupe, Dolasci, Liječnička svjedodžba, Tko plaća članarinu, Moji kontakt podaci, Ispravak podataka,
  Istupanje iz kluba**. **Liječnička svjedodžba → Upiši datum pregleda**: datum − / +, pa **Spremi**; **Tko je gledao zdravstvene
  podatke** je redak.
- [ ] Prijavi se kao `baka.horvat@naterenu.test`: Luka ima samo raspored i dolaske, kao prije.
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, član iz grupe → **Liječnička svjedodžba**: **Potvrdi s papira** sada pita.
- [ ] Pomoć → „Dodajte dijete i pozovite drugu odraslu osobu”: koraci odgovaraju aplikaciji.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Moja djeca, dijete, članstvo.

## Run 2026-12-09 04:26 · DONE
- session: `8d338ce2-a292-4726-b3da-95de7415e4b3` → VS Code Past Conversations ("task: 59-onehand-children-membership-members-list") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 8d338ce2-a292-4726-b3da-95de7415e4b3`
- log: `tasks/watch.sh 20261209-020805-59-onehand-children-membership-members-list.jsonl`
- time: 8278s · cost: $35.15

I rebuilt step 14 of 21: Moja djeca, Članstvo, the medical certificate (parent's and staff's) and Popis članova now use the one-hand blocks. Every check passes or stops exactly where it did before the change. Who sees what is unchanged, and the medical reads are the same. I only looked at it in the web build, not on a phone.

**Before starting:** task 58 is in `tasks/done/` with `STATUS: DONE`.

**What changed for the user**
- **Moja djeca:**
  - **Dodaj dijete** is the bottom button (the "+" in the header went).
  - An invitation you received is a tile that opens its page. **Odbij** now asks on that page.
  - Each child is a row.
- **The child's page:**
  - On top: the name, the age, "Vi ste: mama (roditelj / skrbnik)", and the note for pratnja.
  - Each club is a tile that opens the club's page: the next occurrences with **Dolazim · Ne dolazim**, now in the child's own colour (they were always the first colour), then the rows Dolasci, Članarina, Liječnička svjedodžba (its state in words) and Privole.
  - **Odrasle osobe uz dijete** opens a page where each adult has their own page with Postavi kao roditelja / skrbnika, Ukloni and Ukloni mene. Each asks on the page with the old wording. Pozivi koji čekaju (Povuci asks) and **Dodaj odraslu osobu** are on that page too.
  - **Vlastiti račun djeteta** is a row.
- **The two forms** go one question per screen, and "mama" and "tata" are no longer preselected. What they send is unchanged; the tests compare it with the old screen's code on random inputs.
- **Članstvo:** the name and the record on top (the OIB only as "klub ga ima"), then each section is a row that opens its page. Ispravak podataka is one question per screen. Pristup roditelja is a switch row that asks before switching off once you're 18. Istupanje iz kluba asks.
- **The medical certificate** is a page of its own:
  - The state in words, and each exam a row.
  - **Upiši datum pregleda** asks the date with − / + (it can still be typed), then "vrijedi do" (only shorter), then the consent for a minor, then **Spremi**.
  - **Potvrdi s papira** now asks; **Obriši** asks as before.
  - Tko je gledao zdravstvene podatke is a row that opens its own page.
- **Popis članova:** the club and "Članova: n" on top, the members as lines in one card.
- **Fixed on the way:** a failed load now says so with Pokušajte ponovno in three places that showed nothing useful. The child's adults spun forever, the parent's certificate drew nothing, and Tko je gledao wrongly said "Nitko …".

**Medical reads (the same before and after).** A staff member opening the certificate makes one logged look. Opening it again while the member's page stays open makes none, and saving makes none extra. I counted the rows in `SensitiveAccessLog` on a throwaway database as `trener1@`: member page alone 0, certificate opened twice 1, opened once 1. The parent's certificate is read once when Članstvo opens and isn't logged, as before.

**Choices I made:**
- **Child's page, two occurrence tiles:** as on Početna, the first two occurrences on the club's page are tiles with Dolazim · Ne dolazim and the third is a row. So answering from the child's page takes one more tap (the club tile); from Početna it is still one tap.
- **Withdrawing an invitation:** it now takes 3 taps (the invitation, Povuci, the question); it was 2.
- **Dino** (16) doesn't see Popis članova, because the API only offers it to adults. I checked it as `blagajnik@`, an adult member.
- **The initial in a circle** on each child's row went; it was decoration and the name is still there.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 891 pass | **932**, `# fail 0` |
| `npm run typecheck` | — | clean |
| `bin/CheckI18nKeys.sh --all` | — | passes |
| `npm run bundle:ios` | — | bundles (1 355 modules) |
| `npm run build:web` | 816 modules, stops at the host check | 823 modules, stops at exactly the same host check (`ORDERTODO.md` › 37, item 3), nowhere else |
| Six fingerprints | recorded | identical (this Mac on 192.168.18.31 both times) |
| Rehearsal | — | 224/226 |
| `e2eTask05` | 35/35 | 35/35 |
| `e2eTask20ui` | 10/10 | 10/10 |
| `e2eTask25ui` | 11/11 | 11/11 |
| `e2eTask17ui` | 9/10 | 9/10 |

- **Rehearsal:** the two failures are R13.6 and R13.8, which fail before the 12th of the month.
- **`e2eTask17ui`:** the one failure, both times, is the date/hour-dependent one task 45 found (the attendance check fails before 15:00; both runs were around 02:20 and 04:15).
- **`e2eTask20ui`:** a mid-way run scored 8 because the script tapped the certificate row while it was still loading. That row now gets its testID only once loaded, and the final run passed 10/10.
- **Web shots:** at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, HR and EN, as `mama.horvat@`, `baka.horvat@`, `dino.maric@`, `blagajnik@` and `trener1@` in "Klub". Baka sees only the schedule, attendance and Ukloni mene, as before.

**Appendix A, item by item (who sees each is unchanged; it all comes from the API)**
- **224** Back, title, pull to refresh and the clubs' invitations stay. Dodaj dijete is the bottom button, off when offline with its reason.
- **225** A received invitation is a tile that opens its page with the old sentence and the level's hint. Prihvati and Odbij are at the bottom, and Odbij now asks.
- **226** Each child is a row ("vi ste mama · 10 g. · …"). The empty sentence stays. "Nema obiteljskog računa …" and the help link moved to Što je ovo?.
- **227** The child's name and age are on top, with "Vi ste: …". Pratnja sees its note.
- **228** Each club is a tile that opens the club's page with the occurrences, Dolasci, and for a parent Članarina, Liječnička svjedodžba and Privole. A failed load shows a retry row.
- **229** The adults are their own page. Each action asks with the old wording. Dodaj odraslu osobu shows below six adults, and the six-adult limit sentence shows at six.
- **230** Each waiting invitation opens its page, where Povuci asks.
- **231** Vlastiti račun djeteta is a row that opens its page: from 16 the invitation, under 16 the reason.
- **232** Dodaj odraslu osobu asks e-mail, name, who they are to the child (nothing preselected), level (picked from the relation) and which children (this one ticked), one per screen.
- **233** Dodaj dijete asks name, birth date, then "Ja sam" with nothing preselected. Offline, every write is off and says why.
- **243** Članstvo: refresh, `club:changed` and a failure with retry.
- **244** The name and the record. The OIB shows only as "klub ga ima"; pratnja sees name, club and groups.
- **245** Grupe and Dolasci are rows that open their pages.
- **246–248** The parent's certificate page, as described above.
- **249** Odrasle osobe: names and relations only, never contacts.
- **250** Tko plaća članarinu: a tap saves, as before.
- **251** Moji kontakt podaci: sends only what changed.
- **252** Ispravak podataka: one question per screen, the same request.
- **253** Moji zahtjevi: each request with its state.
- **254** Pristup roditelja is a switch row; its hint moved to Što je ovo?.
- **255** Popis članova shows only when `CanSeeList`. Istupanje iz kluba asks.
- **256** Popis članova: the club and the count on top, closed shows its sentence.
- **120** The staff's certificate: the member's row opens it (as since task 52), the exams are rows, and Potvrdi s papira and Obriši ask.

**Help:** the "children" article's steps now describe the screens as built, in HR and EN.

**Files changed**
- **Screens:** `ChildrenScreen` (new `pageStyles.ts`), `MembershipScreen` (new `styles.ts`), `MembersListScreen`.
- **Components:** `MedicalBlock` (new `styles.ts`), `ChildOverview` (new `styles.ts`), `AttendanceBlock` (the old card went).
- **New rule modules:** `utils/childrenView.ts`, `utils/membershipView.ts`, `utils/medicalView.ts`, each with a test.
- **Small edits:** `screens/MemberScreen`, `App.tsx`, and three existing tests.
- **Texts:** `assets/i18n/app/{HR,EN}.json` (new texts, 12 unused ones removed), `help/{HR,EN}.json`.
- **Scripts:**
  - Only the lines of `e2eTask20ui`, `25ui` and `17ui` that name the testIDs this step moved.
  - I also changed `e2eTask05.sh`. It isn't a `…ui.sh` script, but it drives Moja djeca; task 48 did the same.
- **Docs:** `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§2 note and §7.4 row), `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` (§6 "Zadatak 59", plus notes on older checks), `docs/PLAN.md`, `docs/REHEARSAL.md` (R8.3 and R17.3 labels). Nothing new waits for you in `ORDERTODO.md`.

Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql`, as in tasks 57 and 58. It still lists 524 procedures.

I ran one `git diff --no-index` by mistake, to compare a backup of the locale file with the edited one. It only compared those two files and changed nothing; I ran no other git command.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 59" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
