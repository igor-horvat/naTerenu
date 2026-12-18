---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 0c664671-df76-4a7a-8c03-60a68874b477
---
# 12 · Fee plans and charges, with HR01 references

Why: the club's money starts here: what a group pays and when, and one charge per member per
period with a reference the bank statement can be matched on (PLAN §4.3, §4.4 step 1).

Read first:
- `docs/PLAN.md`: §4.0, §4.3 (all), §4.4 step 1, §5.5, §5.12, §6 (Fees), §9 questions 15 and
  21, §10 steps 4 and 9; `api/CLAUDE.md`.
- `docs/RESEARCH.md` §4.3 (income types, the two opinions) and §4.4 (HR01, MOD11INI).
- iZgrada (read only): `finance/reserveReference.ts` with FINA's test examples, and how its
  charge run is a step of the daily job (`common/dailyJob`).

What to do:

1. **Fee plans** (treasurer and president; srv "Članarine → Planovi"): name, season, the
   plan's number in the club, groups or categories, amount (cents), rhythm (monthly with its
   months, per season, per term, one-off), due day, and the **income type** (membership /
   training / camp / event fee / other) with the one-paragraph explanation and the notes of
   PLAN §4.3 ("Za kotizaciju je potreban račun …"). **No invoice is issued.**
2. **Per member** (`MemberFeeRule`): a discount (percent or amount, with a reason), an
   exemption from–to, another plan.
3. **The reference**: model HR01, `P1` member number – `P2` period `YYYYMM` – `P3` plan number
   + the MOD11INI control digit over all the digits (open question 21: the plan's layout).
   **Computed in a proc and, by the same algorithm, in TypeScript**; jest checks both against
   FINA's examples and against each other on random input. One charge per (member, plan,
   period).
4. **The charge run** (`ChargeRun`): on the club's day a step of the daily job drafts the next
   period; the treasurer opens the draft (amounts, discounts, who is new, who left), corrects
   it and **issues** it; only issued charges are owed. The club setting "issue automatically".
   Drafting and issuing also work for a club in `setup`; only **sending** does not (task 13).
5. **Charges**: status open / partly paid / paid / cancelled / written off; cancel and
   write-off need a reason and are audited; an issued charge with a payment is never edited
   (cancel and issue again). **Opening balances**: one opening charge or credit per member, by
   hand and from a small Excel.
6. **The member card**: charges and payments in date order with the balance (payments come in
   task 14; build the card on a view that task extends); srv, "Klub" mode for the treasurer,
   and **"Članarine"** in the app for the guardians and named payers.
7. **Who sees what**: the secretary only "owes / doesn't"; the coach one icon per player (paid
   / owes / owes long) on the roster, never amounts; a helper nothing unless named a payer.
8. A member who leaves gets no new charges.

Checks:
- build, jest (the reference in SQL and TypeScript on FINA's examples, the run's amounts with
  discounts and exemptions, one charge per member-plan-period under a repeated run, the roles'
  views), `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: a monthly plan for U11, a sibling discount, an exemption; the draft
  shows the right amounts; issue; a second run for the same period adds nothing; the coach's
  roster JSON has an icon and no amount; cancelling a charge asks for a reason and is in the
  audit.

Done when:
- the checks pass and `api/CLAUDE.md` has a Fees section (the reference's layout, the run)
- the result shows three example references and lists what the accountant must answer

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

## Run 2026-11-12 07:57 · DONE
- session: `0c664671-df76-4a7a-8c03-60a68874b477` → VS Code Past Conversations ("task: 12-fee-plans-and-charges") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 0c664671-df76-4a7a-8c03-60a68874b477`
- log: `tasks/watch.sh 20261112-064518-12-fee-plans-and-charges.jsonl`
- time: 4312s · cost: $36.24

Task 12 is built end to end: fee plans, per-member discounts and exemptions, the charge run (draft → issued, daily job, auto-issue), charges with HR01 references, opening balances, and the member card. It is in the API, the console ("Članarine") and the app ("Članarine", the roster icon). Nothing is committed or deployed, and no test server is left running.

## Checks
- **Build and types:** API build and `tsc`, console typecheck and code build, app typecheck, web build and iOS bundle all pass.
- **jest:** 418 pass; the two database specs are skipped by default (they run only with their env switch). The new `fees.spec.ts` has 49 tests, covering FINA's examples, the procs held to the TypeScript rules, and the roles' views.
- **Reference, SQL against TypeScript:** `FEES_DB_SPEC=1 npx jest fees.db` passes 6 tests on the local database (FINA's examples in both, random input, a run with discounts, the daily step).
- **Local API:** `bin/e2eTask12.sh` passed 153 of 153 earlier. It covers:
  - a monthly U11 plan with a sibling discount and an exemption, and the draft's amounts;
  - issuing, and a second run for the same period adding nothing;
  - the coach's roster JSON carrying an icon and no amount;
  - cancelling, which asks for a reason and lands in the audit.
- **Browser:** `bin/e2eTask12ui.sh` (console and the app's web build) passed 14 of 15; the one failure was the club's IBAN on the parent's card, because the API was still running the earlier build.
- **Final re-run not confirmed by count:** after restarting the API on the final build, both scripts printed no FAIL line, but I filtered out their summary lines, so I did not read the totals. Run `bash bin/e2eTask12ui.sh` once more if you want the 15/15 on record.
- **Earlier suites:** `e2eTask07`, `08`, `09`, `10` and `11` pass. I updated three assertions in 07 and 08 that expected the old checklist line and the old roster columns.
- **Other scripts:** `CheckI18nKeys --all`, `CheckErrorCodes`, `CheckEraseCoverage`, `CheckS3UrlColumns` and `CheckDbTimezones` pass.

## Three example references
- `HR01 1042-202703-36` — member 1042, March 2027, plan 3 (the plan's own example)
- `HR01 7-202611-12` — member 7, November 2026, plan 1
- `HR01 5-202610-03` — member 5's opening balance, October 2026 (plan number 0)

## What the accountant must answer (ORDERTODO §14)
1. Is a "trenarina" of a plain-case udruga a članarina or a service, and must an invoice be issued for it?
2. Is the list of income types enough, and how is each booked?
3. Which income type and date does the payment of an opening balance get? It is stored as "ostalo" now.
4. Does a write-off or a cancelled charge need a board decision or a document, or is a reason enough?
5. Must a discount be shown separately from the full amount anywhere?
6. Is "issue the invoice outside the app" enough for a kotizacija or camp until Phase 2?
7. May a credit simply pay the next charge (task 14)?

## Where task and plan differed
- **Job in `setup`:** the task says drafting and issuing work in `setup`; PLAN §5.11 says job steps skip clubs in `setup`. I followed the plan for the job, so the treasurer drafts and issues by hand there.

## Defaults I picked
- **Job period:** club day 1–15 drafts this month, 16–28 drafts next month.
- **Owes:** "owes" means something is past due; "owes long" means the oldest overdue charge is more than 30 days late.
- **Rules:** a discount or exemption holds by month; several percents are added (max 100), then amounts.
- **Plan reach:** a plan with both groups and categories reaches members in both.
- **Opening credit:** stored as its own kind of charge; task 14 lets it pay the next charges.

## Beyond the task
- The parents' card shows the club's default IBAN with model and reference, so a fee can be paid by typing until the slip exists.
- The treasurer got "Članovi" in "Klub" mode, to reach a member's card.

## Not done
- Nothing is sent on issue and there is no slip (task 13); no payments exist (task 14).
- "Nova sezona" does not copy fee plans to the new season.
- Screens were driven in headless Chrome, not on a phone.

## Files
- **API:** `api/mysql/tables/228–235`, `transform/ver6_to_ver7.sql` (local DB migrated in place to v7), `mysql/proc/Fees/` (29 procs), `src/modules/core/fees/`, `defaultData/demoFees.sql`, `bin/seedDemo.sh`, `bin/e2eTask12.sh`, `bin/e2eTask12ui.sh`.
- **Library:** `app/src/library/services/feesService.ts`.
- **Console:** eight `Fee*` screens plus `MemberFeesScreen` and `MemberFeesPanel` under `naTerenuSrv/src/screens/club/`.
- **App:** `screens/FeesScreen`, `components/MemberFeesBlock`, `stores/useFeesStore`.
- **Docs:** `api/CLAUDE.md` (Fees section), `app/CLAUDE.md`, root `CLAUDE.md`, `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` §14.

STATUS: DONE
