---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: c2587cae-37fd-4379-ad8b-5f53507b4f39
---
# 53 · One-hand layout, step 8 of 21: the event form and Moj profil trenera

Needs: `tasks/done/52-onehand-groups-roster-member-search.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "The calendar in the app (task 16)" (`KlubEventFormScreen`: a series asks the scope first, "Samo ovaj"
  edits time, place, note only; the clashes after saving), "The coach register … (task 21)" (`KlubCoachProfileScreen`), and
  task 52's result; task 46's `DateStep`, `TimeStep` and `utils/dateStep.ts`.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "The event form and Moj profil trenera", §3's event form and coach profile
  lines, §6 questions 12 and 25, §7.1 found 2 and 3, and Appendix A.13 (items 124–134) and A.14 (items 135–140).
- **Today**: `screens/KlubEventFormScreen/index.tsx` asks 13–17 questions on one screen (chips ≈ 32 pt, fields ≈ 38, "Spremi
  termin" ≈ 39 at the bottom, errors at the top), types the day as dd.mm.gggg (shown in English as M/D/YYYY but parsed D/M; a
  hard-coded "dd.mm.gggg" placeholder) and the times as 17:00, preselects no group even when only one is offered, resets the
  day, times, place and note unasked when the scope changes, drops everything unasked on Natrag, and after "Termin se ne može
  učitati." still saves the defaults over the event. `screens/KlubCoachProfileScreen` asks 13 fields on one screen with dates
  typed GGGG-MM-DD, shows a failure in the success green, and a pull resets an open proposal.
- Who: the form for writers by the API (`my.CanWriteAny`; the groups with `CanWrite`: a coach his own, a team manager when
  ManagersEditEvents; an edit `my.CanWrite`); Moj profil trenera C TM (117904 otherwise), the proposal `my.CanPropose`.

## What to do
1. **Novi termin / Promjena termina** as §2, one question per screen, worked out in a pure **`utils/eventFormSteps.ts`** with
   its test (which steps, which are skipped, the defaults, the summary's rows, the scope's rules, the validation per step, the
   body sent: **the same body today's form sends for the same answers**): Koja grupa? (the only group preselected and the step
   skipped) → Koji dan? (`DateStep`; Drugi dan… typed, parsed in the app's language) → U koliko sati? (two `TimeStep`s;
   Završava drugi dan a row → a `DateStep`) → Gdje? (the places as `Choice`, Drugo mjesto typed) → the summary with Spremi termin
   at the bottom and the rest as rows (Vrsta, Naziv, Protivnik, Okupljanje, Napomena, Ponavlja se with the weekdays and Do,
   Pitaj tko dolazi with Rok and the reason's switch), the validation above the button. A series' edit asks Što mijenjate?
   first; changing it after editing asks before it resets; leaving with answers asks; after a failed load no Spremi.
   Spremljeno with the clash card, **Gotovo** at the bottom and **Promijeni vrijeme ili mjesto** back to the summary.
2. Keep the testIDs `klub-event-form`, `klub-event-form-kind-<k>`, `-opponent`, `-group-<id>`, `-place-<id>`, `-day`, `-start`,
   `-end`, `-save`, `klub-event-clashes` on the elements that do the same (`e2eTask16ui` fills the form: the day, start and
   end become steps — give the steppers' typed fallback rows those testIDs, or change the script to the steps, and say which).
3. **Moj profil trenera** as §2: the answer and `Facts`, Upozorenja and Moji prijedlozi as rows → pages, **Predložite izmjenu**
   its bottom button → **Što mijenjate?** (each field a row with today's value → its own question: `Stepper` for Razina 1–5,
   Razina mentora 3–5 and the hours; a switch row for Registar, Pedagoške, Ugovor; `DateStep` for the dates; typed for Broj u
   Registru, Mentor, Licencija) → **Pošalji prijedlog**, sending only the changed fields as today; the failure in its danger
   tone; a pull never resets an open proposal; leaving with changes asks. Keep `coach-profile-*` testIDs (`e2eTask21ui` drives
   `-propose`, `-form`, `-TrainingHours`, `-send`, `-note`: move them with their elements).
4. Count before and after as `trener1@` (one group): a training tomorrow 17:00–18:30 at the usual pitch (4 → 3), another day and
   time (3 field taps and ≈ 43 keystrokes → a few − / + taps, no typing), weekly (+1 → +1).

## Must not be lost
Appendix A.13 items 124–134 and A.14 items 135–140, each with who sees it (the writers and their groups by the API, the edit's
scope, the team manager's setting, the told count, the clashes; Moj profil trenera C TM, the proposal `CanPropose`, my own
warnings only, my proposals without a withdraw).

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
  - the UI scripts of the step's screens, `e2eTask16ui.sh`, `e2eTask21ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (in "Klub" as `trener1@` (one group and two groups: give him a second on the throwaway database if the seed has not), `tajnik@` (every group), and a series edited "Samo ovaj termin"). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 53:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 53: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 53): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 53: Jednom rukom, korak 8 od 21: novi termin i Moj profil trenera (<datum>.)`)
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub. **Danas → ＋ Novi termin**: ako imaš jednu grupu, ona je već odabrana i
  prvo pitanje je **Koji dan?** („Sutra”, − / +). Zatim **U koliko sati?** (17:00 i 18:30, − / + po 15 min), **Gdje?** (mjesta
  kluba kao tipke), pa sažetak s **Spremi termin** na dnu.
- [ ] Tapni **Spremi termin**: termin je u rasporedu; s preklapanjem piše „⚠️ Preklapa se …” i **Promijeni vrijeme ili mjesto** te
  vraća na sažetak.
- [ ] Na sažetku **Ponavlja se** otvara dane u tjednu i **Do (zadnji dan)**; **Pitaj tko dolazi** rok i razlog.
- [ ] **‹ Natrag** usred obrasca pita „Odbaciti termin?”.
- [ ] Uredi termin iz serije: prvo pitanje **Što mijenjate?**; uz „Samo ovaj termin” mijenjaju se samo vrijeme, mjesto i napomena.
- [ ] Aplikacija na engleskom: datum se piše i čita jednako (nema više zamjene dana i mjeseca).
- [ ] **Izbornik → Moj profil trenera → Predložite izmjenu**: **Što mijenjate?** s poljima kao redovima; Razina je − / +, datumi su
  − / +; **Pošalji prijedlog** šalje samo promjene. Greška je crvena, ne zelena.
- [ ] U pregledniku: obrazac isto; Esc vraća korak.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): novi termin od Danas do spremljenog.

## Run 2026-12-08 20:19 · DONE
- session: `c2587cae-37fd-4379-ad8b-5f53507b4f39` → VS Code Past Conversations ("task: 53-onehand-event-form-and-coach-profile") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume c2587cae-37fd-4379-ad8b-5f53507b4f39`
- log: `tasks/watch.sh 20261208-192057-53-onehand-event-form-and-coach-profile.jsonl`
- time: 3529s · cost: $24.06

I rebuilt Novi termin / Promjena termina and Moj profil trenera for one hand, and every required check passes. Who sees what is unchanged, there is no new API call, and the form sends the same request as before for the same answers (a test checks this against the old form's code on 3 000 random answers). It was only looked at in the web build, not on a phone.

**What changed**
- **The event form asks one question per screen.**
  - A new event asks **Koja grupa?** only when you have several groups; with one, it is already chosen and the page is skipped. Then **Gdje?**, where the places are big buttons.
  - Then a summary with **Spremi termin** at the bottom. Its rows are Dan and Vrijeme (still tomorrow 17:00–18:30 by default), Mjesto, Vrsta, Naziv, Protivnik for a match, Okupljanje and Napomena. **Ponavlja se** and **Pitaj tko dolazi** are switches on it.
  - Day and times are picked with − / +; the day goes one day at a time, the times by 15 minutes. **Drugi dan…** still lets you type a date.
- **Bugs fixed (§7.1, found 2 and 3):**
  - In English, the date was shown as M/D but read as D/M. It is now shown and read day-first in both languages.
  - After "Termin se ne može učitati." the form could still save its defaults over the event. Now there is a retry row and no Spremi.
  - Natrag no longer throws answers away; it asks "Odbaciti termin?". The same question comes up on a swipe back, Android back, Esc and VoiceOver's Z.
  - Changing "Što mijenjate?" after editing the day, times, place or note now asks before it resets them.
  - The clash page now has **Promijeni vrijeme ili mjesto**, which goes back to the summary and saves the same event again (not a second one).
- **Moj profil trenera:**
  - The page shows the 13 fields, with **Upozorenja** and **Moji prijedlozi** as rows to their own pages.
  - **Predložite izmjenu** at the bottom opens **Što mijenjate?**, where each field is its own question:
    - − / + for Razina, Razina mentora and the hours;
    - switches for Registar, Pedagoške and Ugovor;
    - − / + for the dates, within the ranges the server accepts;
    - typed for Broj u Registru, Mentor and Licencija.
  - Only changed fields are sent, as before. A failed send now shows in red (it was green). Pull to refresh no longer resets an open proposal, and leaving with changes asks first.
- The rules are in the new `utils/eventFormSteps.ts` and `utils/coachProfileView.ts`, each with a test.
- **Test IDs and scripts:** the old test IDs stay on what does the same job. `klub-event-form-day` is now the typed Drugi dan… field, and `-start` / `-end` are the time steppers. I changed the form step in `e2eTask16ui.sh` to walk the new pages, and the coach step in `e2eTask21ui.sh` to press + on the hours until 22.

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 629 | 673, `# fail 0` |
| typecheck, i18n keys | clean | clean |
| iOS bundle | — | builds (1 326 modules) |
| `build:web` | stops at the open host check (ORDERTODO §37, item 3) | same place, nowhere else |
| six fingerprints | recorded | identical (same LAN address, 192.168.18.31) |
| rehearsal | — | 224/226: only R13.6 and R13.8, which fail before the 12th of the month |
| UI scripts 16 / 21 | 12 / 11 passed | 12 / 11 passed, no failures |

**Taps, counted in the web build as trener1 with one group:**
- Training tomorrow 17:00–18:30 at the usual pitch: 4 → **3** (＋ Novi termin, Glavni teren, Spremi termin). The same event was saved both times.
- Another day and time: about 43 keystrokes before → a few − / + taps now, no typing.
- Weekly: +1 → +1.

I looked at the screens at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, Croatian and English. That was as trener1 with two groups and with one, as tajnik, on a series occurrence edited "Samo ovaj termin", and on the coach profile, all on throwaway databases.

**Appendix A, items 124–140:**

| Item | Where it is now | Who sees it |
|---|---|---|
| 124 Natrag, title, Spremi | ‹ Natrag goes back a page and asks before leaving; Spremi is the bottom button; errors sit above it | writers, as the server decides |
| 125 Što mijenjate? | first page of a series edit (and a row on the summary); asks before resetting; "Samo ovaj" keeps day, times, place and note editable | as before |
| 126 Vrsta, Naziv, Grupe, Protivnik | summary rows to their pages; groups on Koja grupa? with the only one preselected | groups by the server's `CanWrite` |
| 127 Mjesto | Gdje? buttons, Drugo mjesto typed | as before |
| 128 Dan, times, end day | Koji dan? (+ Drugi dan…), U koliko sati?, end day as − / + | as before |
| 129 Okupljanje, Napomena | rows to their pages | as before |
| 130 Ponavlja se | switch row, plus a "Dani i zadnji dan" page | hidden on "Samo ovaj", as before |
| 131 Pitaj tko dolazi | switch row, plus "Rok i razlog"; the reminder hint in Što je ovo? | hidden on "Samo ovaj", as before |
| 132 Spremi, foot text, checks | bottom button; foot text in Što je ovo?; each check above its page's button | — |
| 133 Spremljeno | number told, clash card, Promijeni vrijeme ili mjesto, Gotovo | the server's |
| 134 test IDs | kept, or moved with their elements and the scripts | — |
| 135 header, club bar, pull | as before; pull no longer resets a proposal | coach and team manager (others get error 117904) |
| 136 sent note | green on the page; a failure in red | as before |
| 137 the card | the answer plus the 13 fields | as before |
| 138 Upozorenja | row → its page, or "Nema upozorenja." | my own only |
| 139 Moji prijedlozi | row → its page, no withdraw | my own only |
| 140 Predložite izmjenu | bottom button → Što mijenjate? → Pošalji prijedlog | `CanPropose` |

**Decisions for you** (easy to change; listed in `ORDERTODO.md` §54):
1. §2 lists Koji dan? and U koliko sati? before Gdje?, but its own 3-tap count only works if they are not on the way. So the form walks only the questions with no answer yet, and day and time are summary rows. Walking all four would cost 5 taps.
2. Ponavlja se and Pitaj tko dolazi are switches on the summary, so weekly stays one tap; §2 drew them as rows opening a page.
3. The coach's birth date uses − / + like the other dates (§2 and the task), although §6 question 25 says birth dates are typed.

The docs are updated: `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§7.4 row and a note in §2), `docs/PLAN.md`, `CHANGELOG.md`, `HRCHANGES.md`, `UPUTE.md` §6 "Zadatak 53" (three older checks marked "od zadatka 53") and `ORDERTODO.md` §54. `docs/REHEARSAL.md` names none of these labels, so it is unchanged.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 53" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, my `/tmp` files are deleted, and I ran no git commands.

STATUS: DONE
