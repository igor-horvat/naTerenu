---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 8fb38c1b-3d91-4256-a18f-92f47c965559
---
# 79 · Matches, squads, lineups and statistics

PLAN §7 Phase 3, §11 row "Matches, lineups and stats". Results by hand; COMET stays for later.

Read first: PLAN §4.7, §4.8, §4.9, §4.11, §4.17; the match results of the racket clubs (tasks 73, 74), so the two do not mix.

What to do:
1. **A match** is an event of a team: opponent, home or away, place, gathering time, competition, result. A season's fixtures can be imported from CSV.
2. **The squad**: the coach picks from those who answered "Dolazim". Who has no valid medical certificate is **blocked where the sport's rule asks for it** and the
   coach sees only what the certificate rules allow. Players and parents get the call with the gathering time.
3. **The lineup** by sport (football, futsal, handball, basketball, volleyball, water polo; others a plain list): positions, shirt numbers, the bench. The coach
   decides when players see it.
4. **During the match**: one person taps goals, cards, substitutions and periods, with undo; it works without a signal. Members see the result live.
5. **Statistics**: appearances, minutes, goals and cards per player and season. **For younger children no rankings and no public goals per child** (propose under 12, as an
   open question in PLAN §9); a club can only make the limit stricter.
6. **Privacy**: a child's name on anything public needs the existing consent. Without it, only the shirt number.
7. A cancelled or moved match tells everyone who was called. The season's record for the coach, with CSV.

Sports without a team lineup do not see this. `utils/*View.ts` holds the rules by sport, with tests for each.

Done when:
- `cd ~/_mycode/naTerenu/api && npm run build && pnpm test`, the app's `npm test` and `npm run typecheck`, the console's build,
  `bash app/bin/CheckI18nKeys.sh --all`, and in `api/`: `bin/CheckEraseCoverage.sh`, `bin/CheckDataRights.sh`,
  `bin/CheckSensitiveProcs.sh` and `bin/CheckMemberResponses.sh` pass
- `bash api/bin/rehearsal.sh` passes with this task's flow in it and in `docs/REHEARSAL.md`
- the app's fingerprint is the same before and after

Rules:
- `docs/PLAN.md` is the spec, and this task updates it: the flow's own §4 section, §6, §7 and §11. Open questions (§9) use the plan's
  recommendation. A missing outside step (§10) never stops the task: build on a sample or a draft and say so.
- **Never rebuild or re-seed `naTerenu_code`** (the owner's own test accounts live in it). Database work runs on a throwaway MySQL only
  (`api/bin/withScratchDb.sh`, the `*.db.spec.ts`, the rehearsal). Changes go in the next DB version by
  `api/mysql/transform/README.md`, folded back into `api/mysql/tables/`; the transform for the owner goes into `ORDERTODO.md`.
- The dev server already runs this app: nothing is deployed here, and an older app must keep working against the new API.
- New personal data goes into `UserDataExportGet`, `AdminUserErase` and `api/docs/DATA-rights.md` in the same task.
- A proc that writes a club's data calls `ClubWriteCheck` after its role check; anything sent in a club's name calls `ClubSendCheck`.
- An API the task starts runs through `api/bin/withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`. No emoji in MySQL routines.
- No new native module. If one is truly needed, stop with a question.
- App screens follow `docs/LAYOUT-ONE-HAND.md`: the app's own blocks, one question per screen, asking on the page (no `Alert.alert`),
  the logic in a `utils/*View.ts` with tests. Texts in hr and en.
- Phone checks go into `UPUTE.md` §6 in Croatian, newest on top. The work goes into `CHANGELOG.md` `[Unreleased]` and `HRCHANGES.md`
  `Neobjavljeno`. What the owner must do goes into `ORDERTODO.md` › *Waiting for you, per task*.
- Never commit, tag or deploy. No real e-mail, payment or tax service. Buy, register and contact nothing. pnpm only. Sibling projects
  are read-only. Never overwrite `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No background agents or commands: finish in the foreground before the STATUS line. Keep the `CLAUDE.md` files short.

## Run 2026-12-27 14:49 · DONE (the runner had marked it FAILED; the work and its checks were finished, moved 2026-12-28)
- session: `8fb38c1b-3d91-4256-a18f-92f47c965559` → VS Code Past Conversations ("task: 79-matches-squads-lineups-stats") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 8fb38c1b-3d91-4256-a18f-92f47c965559`
- log: `tasks/watch.sh 20261227-115241-79-matches-squads-lineups-stats.jsonl`
- time: 10593s · cost: $54.2

Task 79 is built and every check in the task's "done when" list passes. Nothing is committed, deployed or still running.

**What it does**
- **Termin › Utakmica:** the coach sets home/away, the competition and the periods, then picks the squad from those who answered "Dolazim". A player without a valid medical certificate can't be picked, and that look is logged.
- **Pošalji poziv:** each player's adults are told once, with the gathering time.
- **Postava:** positions and shirt numbers for football, futsal, handball, basketball, volleyball and water polo; any other team sport gets a plain list. The coach decides when players see it.
- **Zapisnik uživo:** one person taps goals, cards, substitutions and periods, with undo. It works with no signal: a batch sent twice counts once. Members see the score live, and the end is told to the squad's families once.
- **Rezultat rukom** and **Podijeli izvještaj:** the report names a child only with the parents' consent, otherwise only the shirt number.
- **Statistics:** the season by player and a CSV, in "Klub" › Utakmice and the console's **Utakmice**. Under 12 there are no rankings and no goals by name; a club can only raise that limit. The console also imports a season's fixtures from CSV.
- A cancelled or moved match tells everyone who was called. Clubs without a team sport see none of this.
- **Database version 29** (`api/mysql/transform/ver28_to_ver29.sql`): it only adds tables and columns. There are 18 new procedures in `api/mysql/proc/TeamMatches/`.

**Found and fixed this session:** the app and the console checked for a hand-entered result with the value `'manual'`, but the API sends `'hand'`, so "upisan rukom" would never have shown. Both now use the API's values, and a test ties them to the database table.

**Checks**
- API: `npm run build` OK. `pnpm test`: all 91 suites pass (1292 tests). The other projects' test databases and OCR jobs on this Mac kept filling the disk (down to about 400 MB free). Run all at once, the suite failed on "no space left on device". So I ran it in two parts: 65 suites (1087 tests) that need no database, then the 26 database suites (205 tests) one at a time. I deleted nothing that wasn't mine.
- `CheckErrorCodes`, `CheckEraseCoverage`, `CheckDataRights`, `CheckSensitiveProcs` OK. `CheckMemberResponses` OK on a throwaway database: 216 routes, no contact details leaked.
- App: `npm test` 1423 of 1423 pass; `npm run typecheck` clean. Console: typecheck clean, both builds (admin and klub) fine. `CheckI18nKeys.sh --all` OK.
- Rehearsal: **472 passed, 0 failed**, with the new section R31 also written into `docs/REHEARSAL.md`.
- Fingerprints are unchanged (iOS `1a68b1d9…`, Android `3ff16135…`), so the app part can go over the air after the API.

**Decisions I made (easy to change, listed in `ORDERTODO.md` item 69)**
- The age limit is 12, as PLAN §9 question 31 recommends.
- The medical block applies to every team sport, including the plain-list ones; I corrected PLAN §4.24 to say so.
- Only one person can tap at a time; another phone must use "Preuzmi zapisnik" to take over.

**What's left for you:** in `ORDERTODO.md` item 69:
- bring `naTerenu_code` up through transforms 27 → 28 → 29, then reload the procedures;
- put lawyer question 10 to the lawyer (`api/docs/DATA-rights.md`);
- the phone checks are in `UPUTE.md` §6 "Zadatak 79".

**Docs updated:** `CHANGELOG.md` and `HRCHANGES.md`, `UPUTE.md` §6, `ORDERTODO.md` item 69, the migration ladder in `api/ORDERTODO.md`, and the three `CLAUDE.md` files. In `docs/PLAN.md` I only corrected the medical-block wording; the rest of the plan update was done earlier in this task.

STATUS: DONE
