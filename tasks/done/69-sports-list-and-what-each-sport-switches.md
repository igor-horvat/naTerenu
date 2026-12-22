---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: b51640fb-4bd9-48e6-876d-84613e5aad7e
---
# 69 · The sports list, and what each sport switches on

Why: the owner wants Na Terenu for tennis clubs too (2026-12-21), and **the club's sport decides what it is offered**: a
tennis club gets courts and booking, private lessons, a ladder and club tournaments; a football club does not see them.
Today a section's sport is free text (`Sections.Sport`, `ClubSectionSave`), nothing in the code knows what a sport is, and
the club request never asks for one. The owner chose **per sport, from a list** over one type per club: a club with
football and tennis sections gets both sets of features.

This is the first of six tasks (69–74) for racket clubs: 70 courts and booking, 71 court prices on the member's account,
72 private lessons with a coach, 73 the ladder and challenges, 74 club tournaments. This one builds the list and the
switch; the features come with their tasks.

Read first:
- `docs/PLAN.md`: §1.7 (Section), §2.4–§2.6 (the app, srv and the site), §3.1 (onboarding), §4.11 (the medical interval),
  §6 (Section, Place), §7 Phase 3 and Phase 5, §11; `docs/IDEA-v2.md` §7 and §12 (what racket clubs need).
- `api/CLAUDE.md` "Club onboarding" (above all items 5–7: `taxSwitches` / `ClubTaxSwitchesGet` is the pattern to copy, and
  the checklist's `Task` column is the pattern for a feature that is not built yet); `app/CLAUDE.md` (srv's menu and its
  audiences, Prijava kluba, the "Klub" and "Moje" ☰ in `navigation/appTabs.ts`: `KLUB_MENU`, `MOJE_MENU`).
- `docs/LAYOUT-ONE-HAND.md` "Moji klubovi, Kod za povezivanje, Prijava kluba" (task 60): the request's one question per screen.

What to do:

1. **The list of sports** (`Sports`, a seeded reference table): a code, the name in hr and en, a **kind** (`team`,
   `racket`, `individual`, `other`), the default medical interval in months, the order, active. Seed at least: Nogomet,
   Futsal, Rukomet, Košarka, Odbojka, Vaterpolo (team); Tenis, Padel, Stolni tenis, Badminton, Squash (racket); Atletika,
   Plivanje, Gimnastika, Judo, Karate (individual); Ostalo (other, the club types its own name). Our admin can add a sport and
   change the names in the console (Referentni podaci, or its own screen beside it). **The default interval** comes from the
   Pravilnik's classes (NN 27/2026, čl. 6, PLAN §4.11): read the Pravilnik for each sport in the list and put the source in the
   seed's comments; where the class cannot be confirmed, 12 months (the stricter) and say so in the result.
2. **A section points at a sport**: `Sections.SportID`, with the typed name kept for Ostalo. The transform maps today's rows
   by the folded name (`foldText`: "Nogomet" → nogomet) and puts anything else under Ostalo with its text. `ClubSectionSave`
   takes a SportID (plus the name for Ostalo), the medical months prefilled from the sport and still editable (1–24). One
   active section per sport and club stays the rule (117028).
3. **What a sport switches**: one function, `clubFeatures()` (`clubRules.ts`, with the library's twin, held together by a
   spec as `taxSwitches` is) and the proc **`ClubFeaturesGet(ClubID)`**. A list `CLUB_FEATURES` names each feature, the
   kinds that offer it and the task that builds it: `courts` (racket, task 70), `booking` (racket, 70), `courtPrices`
   (racket, 71), `lessons` (racket, 72), `ladder` (racket, 73), `tournaments` (racket, 74). A feature is **offered** when the
   club has an active section of a kind that offers it; it is **on** when offered, built (`task` 0) and not switched off by
   the president. A later task that builds a feature sets its `task` to 0 and adds its screens; nothing else changes. A
   team-only feature (the plan's matches and lineups) is added the same way when its task is written.
4. **The club's switch**: in srv's Postavke kluba, a **Moduli** panel lists the offered features, each on by default, with
   one line on what it does ("dolazi sa zadatkom N" while it is not built). Only the president switches; audited. `GET
   /clubs/:id` and `ClubsMine` carry the features, so a screen asks one place.
5. **Asked when the club opens**:
   - **Prijava kluba** (the app and its web build) gets a step **Koji sport?** after Godina osnivanja: the list as chosen
     Rows (one or more), Ostalo opens a typed name, and under it the live line of what the choice switches on, as the tax
     steps have ("Tenis: tereni i rezervacije, privatni sati, rang-lista i turniri"). `ClubRequestCreate` stores the sports;
     the approval makes the sections (with the sports' default intervals). Our admin sees the sports on the request.
   - **Our admin's new club** in srv (Klubovi, "Stvori klub i pozovi predsjednika") asks the same.
   - The onboarding checklist's club-data line already asks for an active section (`ClubChecklistState`): it stays.
6. **Menus follow the features**: srv's `MENU` (`navigation/menu.ts`) and the app's `KLUB_MENU` / `MOJE_MENU` entries take an optional
   `feature`; an entry shows only when its feature is on for the active club (in "Moje": for a club of the person). The
   guards do the same, so a typed address cannot open a feature that is off. No entry uses it yet (tasks 70–74 add them).
7. **Shown where sports are shown**: the club's page on the site (`/k/<slug>`), Moji klubovi, our admin's Klubovi (a filter
   by sport) and the club page, in the language of the reader.
8. **The demo seed** (throwaway databases only) gets a tennis club, **TK Primjer**, in `active`, with a Tenis section, a
   president, a coach, two groups (a tennis school U10 and adults), members and a guardian, so tasks 70–74 have it.
9. **The plan**: §1.7 and §6 (Sport, Section.SportID, the features), §3.1 step 1 (Koji sport?), §4.11 (the interval's
   default from the sport), a new §4.17 "Sports and what they switch", and §7 / §11: a block **Racket clubs (tasks 69–74)**
   with one line per task, and a note that the numbers in the later-phase tables (28–62) are the plan's own, not task numbers
   (the queue used 28–68 for other work).

Checks:
- api: `npm run build`, `pnpm test` (`clubFeatures()` against the proc for every mix of kinds and switches, the twin, the
  transform's mapping of free-text sports, `ClubSectionSave` with a sport and with Ostalo, the request with sports through
  approval); `bin/CheckErrorCodes.sh`.
- app: `npm test`, `npm run typecheck`; srv and the site build.
- With the local API on a throwaway database: a request with Tenis shows the line and, approved, makes the Tenis section with
  its interval; TK Primjer's Moduli lists the six features as "dolazi sa zadatkom N"; NK Primjer (Nogomet) lists none.
- The rehearsal passes, with the request's sports in its story.

Done when:
- the checks pass and the fingerprint has not changed
- the result lists the sports with their kinds and intervals (and which intervals were confirmed in the Pravilnik), and the
  features with their tasks

Rules:
- `docs/PLAN.md` is the spec. This task changes it (the owner, 2026-12-21: racket clubs get their own features now,
  ahead of the plan's Phase 3 and Phase 5), so it **updates the plan in the same task**: the flow's own §4 section, §6 (the
  data model), §7 and §11 where they name this work. Where the task and the plan differ otherwise, follow the plan and say so
  in the result. Open questions (§9) use the plan's recommendation; a missing outside step (§10) never stops the task:
  build on a sample or a draft and say so.
- **Never rebuild or re-seed `naTerenu_code`** (the owner's own test accounts live in it). Database work happens on a
  throwaway MySQL only (`api/bin/withScratchDb.sh`, the `*.db.spec.ts`, `api/bin/rehearsal.sh`). New tables and columns go in
  the next DB version by `api/mysql/transform/README.md`, folded back into `api/mysql/tables/`; the transform reaches
  `naTerenu_code` only by the owner's `ORDERTODO.md` step 5: write it there and in `api/ORDERTODO.md`'s migration ladder.
- Every new table with a UserID, a person, a name or an e-mail goes into `UserDataExportGet`, `AdminUserErase` and
  `api/docs/DATA-rights.md` in the same task (`bin/CheckEraseCoverage.sh`, `bin/CheckDataRights.sh`).
- Every proc that writes a club's data calls `ClubWriteCheck` after its role check; anything sent in a club's name calls
  `ClubSendCheck` (nothing reaches members or parents while the club is in `setup`). A grant of money keeps the step-up rule
  of `api/CLAUDE.md` "The step-up".
- An API the task starts runs through `api/bin/withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`, mail only logged; nothing it
  started outlives the command.
- **No new native module**: the app's fingerprint (`cd app/src/naTerenuApp && EXPO_PUBLIC_APP_ENV=development npx
  expo-updates runtimeversion:resolve --platform ios`, and `--platform android`) is the same before and after, so the work
  can go out as an update over the air. If one is truly needed, stop with a question instead.
- App screens follow `docs/LAYOUT-ONE-HAND.md` and `~/_mycode/_docs/ONE-HAND-DESIGN.md`, built from the app's own components
  (Page, Row, Tile, Choice, BottomButton, PageAnswer, Facts, DateStep, TimeStep, Ask, MoreGroup, WhatIsRow): one question per
  screen in a form, asking on the page (no `Alert.alert`), the rules in a `utils/*View.ts` with its jest test.
- User-facing text in hr and en; `bash app/bin/CheckI18nKeys.sh --all` passes.
- `bash api/bin/rehearsal.sh` still passes at the end, with this task's flow added to it and to `docs/REHEARSAL.md`.
- A finished task that changes the app writes its phone checks into `UPUTE.md` §6, in Croatian, newest on top, as
  `### Zadatak NN · …` with the app's own labels. The work goes under `[Unreleased]` in `CHANGELOG.md` and in the
  `Neobjavljeno` block of `HRCHANGES.md`; what the owner must do by hand goes into `ORDERTODO.md` › *Waiting for you, per task*.
- Never commit or tag (the owner does). No deploy, no real e-mail, nothing to a production payment or tax service.
  Register, sign up for and buy nothing; contact nobody.
- pnpm only (`pnpm install`, `pnpm add`), never `npm install`. weAndMe, eventDrawMe, mojaRunda, iZgrada and naRedu are
  read-only: copy from them, never change them, never copy their secrets.
- Never overwrite `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- Run no background agents or background commands. Finish everything in the foreground before the STATUS line.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-12-21 17:17 · DONE
- session: `b51640fb-4bd9-48e6-876d-84613e5aad7e` → VS Code Past Conversations ("task: 69-sports-list-and-what-each-sport-switches") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume b51640fb-4bd9-48e6-876d-84613e5aad7e`
- log: `tasks/watch.sh 20261221-154102-69-sports-list-and-what-each-sport-switches.jsonl`
- time: 5768s · cost: $38.52

Task 69 is finished. The sports list, sections by sport, the six racket features with the Moduli panel and "Koji sport?" in the club request are built. Every check passes, and the app's fingerprint is unchanged.

**Check results**
- **API:** the build passes and `pnpm test` passes 1057 of 1057 tests, including all 18 database specs. There are two new specs: `clubFeatures.spec.ts` and `sports.db.spec.ts`. The four check scripts (error codes, erase coverage, data rights, sensitive procs) all pass.
- **Rehearsal:** 231 of 231 pass, with the request's sport now part of the story. The results are recorded in `docs/REHEARSAL.md`.
- **App, console and site:** the app's `npm test` passes 1178 of 1178 and the typecheck passes. The console and the site typecheck and build. The console bundle has no react-native in it. The i18n key check passes.
- **Local API on a throwaway database:**
  - A Tenis request, once approved, makes a Tenis section with 12 months.
  - TK Primjer's Moduli lists six features, each marked "dolazi sa zadatkom 70–74". NK Primjer's lists none.
  - Two checks in my own script came out as fails, but the script was wrong, not the API: the switch route returns one feature row, and its body showed the switch going off and back on.
  - `e2eTask07ui.sh` in headless Chrome passes 21 of 21.
- **Fingerprint:** iOS `8cb621c3…` and Android `41cf9a0b…`, the same before and after.

**The sports (from the Pravilnik, NN 27/2026, Prilog I)**

None of these sports is class IA (the 24-month class), so every one defaults to 12 months.

| Kind | Sports and their classes |
|---|---|
| team | Nogomet IIC, **Futsal (not confirmed)**, Rukomet IIC, Košarka IIC, Odbojka IB, Vaterpolo IIC |
| racket | Tenis IIC, Padel IB, Stolni tenis IB, Badminton IC, Squash IC |
| individual | Atletika IIC, Plivanje IIC, Gimnastika IIIB, Judo IIIB, Karate IIB |
| other | **Ostalo (not confirmed)** |

The Pravilnik doesn't name Futsal (or "mali nogomet"), and Ostalo is whatever sport the club types in, so both use the stricter 12 months.

**The features**, all offered only to clubs with a racket sport: `courts` and `booking` (task 70), `courtPrices` (71), `lessons` (72), `ladder` (73), `tournaments` (74).

**Two bugs fixed on the way**
- Saving a sport in the console's Postavke kluba reloaded the club list with a full-screen spinner, which closed any open form. It now reloads quietly (`ClubProvider.refresh`).
- One check in `e2eTask07ui.sh` had been failing since tasks 10–12 made fees, the sign-up form and the preview real checklist lines. It now expects them.

**Choices I made (easy to change)**
- Only our admin (Role 0) edits the sports list, at console › Sportovi.
- The live line under "Koji sport?" groups the features into three phrases: "tereni i rezervacije", "privatni sati", "rang-lista i turniri".
- The app asks for at least one sport. Our admin's form and the API also accept none, and at most 10.
- A section's interval can be set anywhere from 1 to 24 months, as the task said, so the API also accepts one longer than the sport's default.
- Older clients that send only a typed sport name still work: the name is matched to the list.
- Error 117028 now reads "Taj sport ili taj naziv već je upisan za klub." because it covers both sections and places.

**Waiting for you**
- Bring `naTerenu_code` to DB version 21 with the local API stopped. This is in `ORDERTODO.md` › 60:
  ```
  cd ~/_mycode/naTerenu/api
  bash bin/importInDBFromFile.sh -f mysql/transform/ver20_to_ver21.sql
  bash bin/saveProceduresInDB.sh
  ```
  Then look at Postavke kluba › Sportovi in your test clubs: any typed sport the transform didn't recognise is now Ostalo, with its text kept.
- TK Primjer, the demo tennis club, only exists in fresh demo databases (adding it to `naTerenu_code` would be a re-seed). To see Moduli in your own database, add a Tenis section to one of your test clubs.
- The dev server needs the same transform at the next deploy, and the API must go out before the app update. The line is in `api/ORDERTODO.md`'s migration ladder.
- If the futsal federation gives a class for Futsal, change its interval in console › Sportovi.

**Where things are**
- **Database:** tables `199_Sports.sql`, `205_Sections.sql`, `314_ClubFeatureSwitches.sql`, `315_ClubRequestSports.sql`; the transform `ver20_to_ver21.sql`; the new procs are in `mysql/proc/Sports/` and `Clubs/ClubFeature*`; eleven existing procs changed; the demo is `demoTennis.sql`.
- **API code:** `clubRules.ts`, the clubs DTOs, controllers and service, and the error codes.
- **App, console and site:** the console's Postavke kluba panels and Sportovi screen, its admin club and request screens, its menu and `ClubProvider`; the app's request screen, menu feature gate and Moji klubovi; the site's club page; i18n in hr and en.
- **Docs:** `docs/PLAN.md` (§1.7, §2.5, §3.1, §4.11, the new §4.17, §6, and the "Racket clubs" block in §7 and §11 with the numbering note), `docs/REHEARSAL.md`, `CHANGELOG.md` (`[Unreleased]`), `HRCHANGES.md`, `UPUTE.md` (§6 "Zadatak 69"), both `ORDERTODO.md` files, the three `CLAUDE.md` files and the runbook.

STATUS: DONE
