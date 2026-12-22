---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: ac17c385-5874-4d2b-82db-530d60d57c6e
---
# 71 · Court prices on the member's account

Why: a tennis club charges for its courts: often free or cheaper for members, more for guests, dearer in the evening and
under the lights. Card payment is not built (the plan's Phase 2), so **a booking with a price becomes a charge on the
member's account** and is paid the way fees already are: with the HUB-3A slip, or in cash at the club. Task 70 built the
bookings; this one builds the `courtPrices` feature.

Read first:
- `docs/PLAN.md`: §4.3 (fee plans and charges, income types), §4.4 (slips), §4.5 (statements and cash), §4.6 (reminders),
  §4.14 (the treasury), §4.18 (task 70), §3.1 step 2 (what the tax profile switches, the fiscal notice).
- `api/CLAUDE.md` (charges and the charge run, cash, debtors, `taxSwitches`); `app/CLAUDE.md` (Članarine, Uplatnica,
  Naplata u gotovini).
- `docs/ACCOUNTANT-questions.md` (D and F: the income types, membership fee or service).

What to do:

1. **Price rules** (srv, the president or the treasurer): for all courts or one, the weekdays, a time window, a period
   (summer, winter), **the member's price per hour** (it may be 0) and **the guest's price** (per hour when a guest plays),
   and an optional lights surcharge per hour. The rules never overlap (the API refuses, saying which rule it meets). A
   booking with no rule is free.
2. **The price is worked out in one place** (a function with the library's twin and a proc, held together by a spec) and
   **frozen on the booking**: shown on the booking's summary before **Rezerviraj**, and on its page.
3. **How it is billed** (a club setting): a charge per booking, due in N days; or **once a month**, the month's bookings of
   a member summed into one charge by the charge run ("Tereni, studeni 2026: 6 h"). The charge has a new income type
   `court` (appended to the enum; the treasury type Najam, or Najam terena if the treasury's list wants it apart), its
   reference, and gets its slip and its reminders the way every charge does.
4. **Cancelling and not coming**: cancelled in time, the charge (or its part of the month) goes; cancelled late, the club's
   rule (no charge, half, all); a no-show marked by staff keeps it and may add a no-show fee. Cancelling and writing off
   keep their reason, as for fees.
5. **Cash at the club**: staff take the money in Naplata u gotovini (the confirmation PDF, the treasury entry), and a guest
   who pays in cash is booked on the member who brought them.
6. **An optional stop**: no new booking while the member has overdue charges above an amount (a club setting, off by
   default); the booking page says why, in words.
7. **The tax profile**: a club that is in VAT, a profit-tax payer or not an udruga sees the fiscal notice on the price
   screens, as on the other money screens. **The accountant**: a new section in `docs/ACCOUNTANT-questions.md` (Croatian,
   the file's own form): court fees from members and from guests, whether renting courts to guests is the club's economic
   activity (gospodarska djelatnost) for profit tax, and whether a guest who pays in cash needs an invoice or a fiscal
   receipt. Name it in `ORDERTODO.md` › *Waiting for you* and in `docs/GO-LIVE.md` A5 (the accountant).
8. The feature's `task` goes to 0; Članarine i uplate and the member card show court charges with what they are for.
9. **The plan**: §4.18 (prices, billing, cancelling), §4.3 (the income type), §6 (PriceRule, the booking's price).

Checks:
- api: `npm run build`, `pnpm test` (the price over windows, periods, guests and lights against the twin on random input,
  rules that overlap refused, per booking and monthly billing over two runs (idempotent), cancelling in time and late, the
  no-show, the overdue stop), `bin/CheckEraseCoverage.sh`.
- app: `npm test`, `npm run typecheck`; srv builds.
- With the local API on a throwaway database (TK Primjer): members free in the day and 8 € an hour after 18:00, guests
  12 €; a member with a guest books 19–20 and sees 12 €; the monthly run makes one charge with its slip; a late cancel keeps
  the charge.
- The rehearsal passes, with a priced booking paid by its slip in its story.

Done when:
- the checks pass and the fingerprint has not changed
- `UPUTE.md` §6 has the phone checks; the accountant's new questions are written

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

## Run 2026-12-21 20:45 · DONE
- session: `ac17c385-5874-4d2b-82db-530d60d57c6e` → VS Code Past Conversations ("task: 71-court-prices-on-the-members-account") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume ac17c385-5874-4d2b-82db-530d60d57c6e`
- log: `tasks/watch.sh 20261221-191242-71-court-prices-on-the-members-account.jsonl`
- time: 5541s · cost: $38.05

Task 71 is finished: a court booking can now have a price, and that price becomes a charge on the member's account. It is paid by HUB-3A slip, by a bank statement (matched automatically), or in cash at the club. Every check passed, the app fingerprint is unchanged and nothing is still running. Nothing was committed, and `naTerenu_code` was not touched: all database work ran on throwaway MySQL. The task file stays in `tasks/inprogress/`, because the runner moves it.

**What was built**
- **Database, version 23:** two new tables (price rules and the club's billing settings), price fields on `Bookings`, and a new income type `court` ("Najam terena"). The schema change is in `ver22_to_ver23.sql`; running it twice gives the same result as a fresh build.
- **API:** 15 procedures in `mysql/proc/CourtPrices/`, plus changes to the existing booking procedures.
  - The price is worked out in one place, and the app has a twin of that calculation held to it by a test. It is fixed on the booking, so a later price change doesn't affect it.
  - Charges can be per booking or one a month ("Tereni, studeni 2026: 6 h"). Running the monthly charge twice adds nothing.
  - Late cancels and no-shows follow the club's rule, and there is an optional stop for members with overdue debt.
  - New routes, error codes 118077–118082, and the new tables in the data-rights list, the personal-data export and the account erase.
- **App:** the booking summary shows Cijena, Plaćanje and Obračun before **Rezerviraj**. The booking's page shows its charge, and staff get **Nije došao** and **Otkazati kasno?** (Odustani · Otkaži bez naplate · Otkaži, član plaća …).
- **Console:** Tereni now has Cijene terena, Naplata terena, Obračun terena and Zaduženja za terene. Rezervacije has a Cijena column. Court charges appear under their own name everywhere a charge is listed.
- **Docs:** PLAN §4.18 steps 11–16 (plus §4.3, §6, §7, §11), a new section H in `ACCOUNTANT-questions.md` (questions 23–28, in Croatian), `ORDERTODO.md` › 62, GO-LIVE A5, `UPUTE.md` §6 "Zadatak 71" (phone checks), the CHANGELOG and HRCHANGES entries, the three CLAUDE.md files, and the rehearsal's new step R25 ("Na kraju" is now R26).

**Checks**

| Check | Result |
|---|---|
| API `pnpm test` | 1111 of 1111 |
| API check scripts, including erase coverage (90 handled, 0 gaps) | all pass |
| `e2eTask71.sh` (TK Primjer scenario, throwaway database) | 54 of 54 |
| `RECORD=1 bash api/bin/rehearsal.sh` (recorded at DB version 23) | 272 passed, 0 failed |
| App `npm test` and typecheck | 1210 of 1210 |
| Translation key check, console typecheck and build | pass |
| App fingerprint | iOS `8cb621c3…`, Android `41cf9a0b…`, unchanged |

To try it: follow `ORDERTODO.md` › 62 (bring your database to version 23), then the phone checks in `UPUTE.md` §6 "Zadatak 71". To rerun the flow through the API: `cd api && bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask71.sh`.

**Choices I made (all listed in `ORDERTODO.md` › 62.6):**
- Court prices are on by default for racket clubs; with no price rule, booking stays free. No prices were added to the demo data.
- Defaults: one charge per booking, due in 8 days; a late cancel owes the whole price; no no-show fee; the overdue stop is off.
- Only staff can cancel late. A cancel the club makes for its own training or block never costs the member anything.
- If any player is a guest, the whole booking is at the guest price. A booking staff make for a non-member is priced but charged to nobody.
- The no-show fee is a separate charge. Court charges use plan numbers 9000–9999, so fee plans now stop at 8999.
- The fiscal notice is shown to staff only.

STATUS: DONE
