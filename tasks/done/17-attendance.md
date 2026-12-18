---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: d39ed5e4-d160-4423-b9eb-c239c3ee2d85
---
# 17 · Attendance: the sheet in two taps

Why: the coach takes attendance on the field with cold fingers: "all present", then a tap on
each who is missing (PLAN §4.8). The sheets are also the later proof for grants, so they are
corrected, never deleted.

Read first:
- `docs/PLAN.md`: §4.0, §4.8 (all), §5.6, §5.12, §6 (`Attendance`, `AttendanceChange`);
  `api/CLAUDE.md`, `app/CLAUDE.md`.

What to do:

1. **The sheet** for an occurrence, opened from "Danas": the roster with each player's RSVP
   and the medical icon (a placeholder until task 20); **"Svi prisutni"**, then a tap per
   player: absent / excused (pre-filled from "Ne dolazim" with its reason) / late. A player
   from another group of the club as a **guest**. **The coaches present** are ticked too.
2. **Saved per tap.** With no connection the sheet stays on the phone and is sent when the
   connection is back, with a visible "nije poslano"; sending twice changes nothing.
3. **Who:** coaches for own groups; team managers if the club allows; the secretary and the
   president for all. The coach can change a sheet for 7 days, after that the secretary. Every
   change after the first save goes to `AttendanceChange`; a sheet is never deleted.
4. **Numbers:** per player (this month, the season, percent), per group, per event kind; for
   the child's adults in the app (own child only); in "Klub" mode and srv for staff.
5. **Export** to Excel per group and period (the players by the dates).

Checks:
- build, jest (the 7-day rule, the change log, an idempotent resend, the percent with
  excused and guests, who may read whose numbers), `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: a coach marks a training in two taps; turns the network off in the
  browser, marks another, sees "nije poslano", turns it on and it is sent once; the mother
  sees Luka's numbers and gets "not found" for another child; the export opens in Excel.

Done when:
- the checks pass and `app/CLAUDE.md` says how the unsent sheet is kept
- the result says what "offline" does and does not cover in this version

Rules:
- `docs/PLAN.md` is the spec. Where this task and the plan differ, follow the plan and say so in
  the result. Open questions (§9) use the plan's recommendation; a missing outside step (§10)
  never stops the task: build on a sample or a draft and say so.
- "Guardian" means the full level (mama, tata, skrbnik); a helper (baka, djed) can do only what
  PLAN §2.1 lists. Every parent-side procedure goes through `MemberAccessCheck`.
- weAndMe, mojaRunda, iZgrada and naRedu are read-only: copy from them, never change them.
- Write nothing outside `naTerenu/` (also not `_docs/PORTS.txt`). Never overwrite
  `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No `git init` and no commits (PLAN §8 decision 6). No deploy, no real e-mail.
- New tables and columns go in the next DB version, by the rules in
  `api/mysql/transform/README.md`. Every new table with a UserID, a person or an address goes
  into `UserDataExportGet` and `AdminUserErase` in the same task.
- Nothing is sent to parents while the club is in `setup`; no request bodies in logs.
- Extend the demo seed (`api/bin/seedDemo.sh`) with this task's data, and add the work to
  `CHANGELOG.md`, `HRCHANGES.md` (Croatian) and, for what I must do by hand, `ORDERTODO.md`.
- User-facing text in hr and en; `CheckI18nKeys` passes.
- pnpm only. Never copy another project's secrets, SES or S3 keys.
- Run no background agents or background commands. Finish everything in the foreground before
  the STATUS line.
- Register, sign up for and buy nothing; contact nobody.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-11-12 23:54 · DONE
- session: `d39ed5e4-d160-4423-b9eb-c239c3ee2d85` → VS Code Past Conversations ("task: 17-attendance") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume d39ed5e4-d160-4423-b9eb-c239c3ee2d85`
- log: `tasks/watch.sh 20261112-224200-17-attendance.jsonl`
- time: 4318s · cost: $28.3

Task 17 (attendance) is built and every check passes. The local database is migrated to version 12 in place (not rebuilt), and the demo data now includes attendance. Nothing was committed and nothing is left running.

**What it does**
- **The sheet**: a coach opens today's training from Danas ("📋 Evidencija"). One tap on "Svi prisutni" marks everyone present. A player who answered "Ne dolazim" becomes excused with their reason, and the coach who tapped is ticked as present. Then one tap per player who is missing: late, excused or absent. A player from another group can be added as a guest, the other coaches can be ticked, and every row has a grey medical icon until task 20.
- **Saved per tap, and safe to send twice**: each tap carries the moment it was tapped. The same taps sent again change nothing, and an older tap from an offline phone never overwrites a newer one.
- **Who can change it**: the coach for 7 days after the training, then only the secretary or the president. A team manager can take attendance only if the club switches that on. Every change after the first save is logged with who, when and old → new. A sheet is never deleted, and an event that has one can only be cancelled, not deleted.
- **Numbers**: per player (this month, the season, percent), per group, per kind of event, and coaches' sessions and hours. Coaches see their own groups and the board sees all, in the app (☰ › Evidencija) and in the console (Evidencija dolazaka). A parent or grandparent sees only their own child, on the child's membership page. The console can correct any sheet and export a group's attendance for a period to Excel; each export is audited.

**What "offline" covers in this version**
- A sheet opened once while online stays on the phone (the last 20), so it can be reopened without a connection.
- Taps made offline are kept and marked "nije poslano" on the row and in a banner. They are retried every 15 s, when the browser says it is online, when the app comes back to the foreground, and when the live connection reconnects.
- If the club refuses a tap (for example the 7 days ran out meanwhile), the reason stays on screen until the coach dismisses it; nothing is dropped silently.
- **Not covered**: opening a sheet never opened online, the Danas list and other lists, searching for a guest, and the numbers. Signing out wipes unsent taps, and the sign-out question says how many are waiting. `app/CLAUDE.md` describes how the unsent sheet is kept.

**Choices I made where the plan left room** (all in `ORDERTODO.md` §19 for you to confirm)
- **Percent** = present and late out of present, late and absent. Excused never counts against a player, and a guest appearance is shown separately and is in no one's percent.
- **Joint trainings** (e.g. U11 + U13): a coach of either group can take the whole sheet.
- **Every change is logged**, including the taps on the field right after "Svi prisutni".
- **Coaches present**: the plan says "coach role"; I record the coach's account and name instead, because deleting an account removes its role rows and the sheet must keep the name.

**Checks**
- Builds and type checks pass for the API, library, app, console and site; the iOS bundle builds; the i18n, error-code, export/erase-coverage and legal-version checks pass.
- jest: 560 tests pass, including 30 new ones for the 7-day rule, the change log, a resend changing nothing, the percent with excused players and guests, and who may read whose numbers. A new database test (3 tests, run with 7 random seeds) holds the stored procedures to the same rules.
- `bin/e2eTask17.sh`: 77/77 through the API. Here the mother sees Luka's numbers and gets "not found" for another child, and the Excel export is a valid file that opens.
- `bin/e2eTask17ui.sh`: 10/10 in headless Chrome. A coach marks a training in two taps, turns the network off, taps again and sees "Nije poslano"; on reconnect it is sent exactly once.
- Re-run after my changes: task 16 (79/79 and 12/12), task 05 (35/35), task 06 (35/35, updated because ☰ › Evidencija is no longer a placeholder).

**Things I fixed and you should know about**
- My first smoke test wrote 14 rows into the demo club's U11 training of 11.11. I had wrapped it in a transaction meant to roll back, but the save procedure commits on its own, so the rows stayed. I deleted exactly those rows.
- The debtors Excel from task 15 had the same bug I hit here: the console's notice always showed 0 rows because the browser could not read the row count. One-line fix in the debtors export.

To try it, follow `ORDERTODO.md` §19 (trener1 in Danas, mama.horvat for Luka's numbers, tajnik in the console). Before deploying, run `api/mysql/transform/ver11_to_ver12.sql` on dev and prod.

STATUS: DONE
