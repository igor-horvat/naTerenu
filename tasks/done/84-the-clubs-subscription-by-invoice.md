---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: e921e27d-a6d7-4c48-9d73-e005c6c55b85
---
# 84 · The club's subscription: by invoice, outside the app, switched off

Why: the first paying clubs are planned from 1.9.2027. The plan gate exists (`ClubPlans`, `ClubEffectivePlanGet`, `ClubPlanCheck`), but nothing knows a club's price,
trial, period or whether it has paid. The owner asked for this on 28.12.2026.

Read first:
- `docs/PLAN.md` §3.1, §5.1, §9 question 4 and §11 row 36 (The "Uprava" plan); `api/CLAUDE.md` "The plan gate"; `ClubContracts`.
- **The model, only read**: `~/_mycode/crkvaNaDlanu/tasks/done/23-*.md` with `api/src/modules/subscriptions/` and `api/mysql/proc/Subscriptions/`: the same thing for parishes,
  simple and by hand. heyVik's orders (`~/_mycode/heyVik/docs/PLAN.md` §4.17) are bigger than needed here: take only what the list below asks for.
- `~/_mycode/_toResearch/convertingToPayable.md`, the naTerenu part. **Its prices are proposals, not decisions.**

What to do:
1. **Prices are data**: Uprava by the number of active members (proposed 19 € to 100, 29 € to 250, 49 € above) and the add-on **Tereni** (proposed 10 € per court);
   a year is 10 months. Our staff change them in the admin console behind the step-up. A changed price counts from the next period, and an agreed price stays with its club.
2. **Tereni as an add-on**: courts, booking, lessons, the ladder and tournaments belong to no plan today. Put them behind the same one gate, open while `beta_all_free` is on.
   List in the plan which feature belongs to which plan, the ones built after task 74 included (votes, matches, volunteers, family payment, cards).
3. **Per club**: plan, add-on, agreed price, monthly or yearly, free until (60 days by default), paid until, notes. The pilot club is free for its first year, with an end date.
   The member count for a period is taken on its first day and kept.
4. **Our admin › Pretplate**: who is free, paid, due soon, late; a payment recorded by hand and cancelled with a reason; the periods to invoice as CSV. **No invoice is issued
   here and nothing is charged**: invoices are made in another program.
5. **Klub console, the president and the treasurer only**: the plan, until when it is paid, the amount and a slip to our IBAN when it is set (empty now). One mail before and one
   after the date.
6. **A club that does not pay, once the switch is off**: the free core works on. Uprava and Tereni become read-only: everything can be seen and exported, nothing new is entered. Nothing
   is deleted. Check every proc behind the gate: reads and exports must pass, also health and criminal-record data with their own access rules. What a law obliges the club to keep
   (the members list) must stay exportable.
7. **`beta_all_free` stays on.** Before it can be turned off, the admin shows which clubs would lose what, and those clubs must have been told at least 30 days before.
8. **The phone app sells nothing**: no price, no "buy" and no link to one. A read-only feature says "Uređuje se u konzoli kluba" or a sentence as neutral. A test searches the app's texts.

Checks: tests for periods, month ends, the member count at 100/101 and 250/251, a changed price, the pilot's end, late then paid; a coach and a parent get 403; with the flag off on a throwaway
database, every gated feature reads and exports but does not write.

Done when:
- `cd ~/_mycode/naTerenu/api && npm run build && pnpm test`, the app's `npm test` and `npm run typecheck`, both console builds, `bash app/bin/CheckI18nKeys.sh --all`, and in `api/`:
  `bin/CheckEraseCoverage.sh`, `bin/CheckDataRights.sh`, `bin/CheckSensitiveProcs.sh` and `bin/CheckMemberResponses.sh` pass
- `bash api/bin/rehearsal.sh` passes with a club's trial, payment and late period in it and in `docs/REHEARSAL.md`. R13.6 and R13.8 are known to fail before about the 12th of a month
- the app's fingerprint is the same before and after

Rules:
- `docs/PLAN.md` is the spec, and this task updates it (§5.1, §6, §7, §11 row 36). What is still the owner's to decide goes into §9 with a recommendation; it never stops the task.
- **Never rebuild or re-seed `naTerenu_code`.** Database work runs on a throwaway MySQL only. Changes go in the next DB version by `api/mysql/transform/README.md`, folded back into
  `api/mysql/tables/`; the owner's step goes into `ORDERTODO.md`. No emoji in MySQL routines.
- An older app must keep working against the new API. No new native module. Texts in hr and en.
- Phone and console checks go into `UPUTE.md` §6 in Croatian. `CHANGELOG.md` `[Unreleased]`, `HRCHANGES.md` `Neobjavljeno`, `ORDERTODO.md` › *Waiting for you, per task*.
- Never commit, tag or deploy. No real mail. Buy, register and contact nothing. pnpm only. Sibling projects are read-only.
- No background agents or commands: finish in the foreground before the STATUS line. Keep the `CLAUDE.md` files short.

## Run 2026-12-28 11:48 · DONE
- session: `e921e27d-a6d7-4c48-9d73-e005c6c55b85` → VS Code Past Conversations ("task: 84-the-clubs-subscription-by-invoice") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume e921e27d-a6d7-4c48-9d73-e005c6c55b85`
- log: `tasks/watch.sh 20261228-094102-84-the-clubs-subscription-by-invoice.jsonl`
- time: 7621s · cost: $21.48

Task 84 is finished: the club's subscription is built and switched off. `beta_all_free` stays on, so nothing changes for any club. Nothing was committed or deployed, and no mail was sent.

**What there is now**
- **Our admin › Pretplate:**
  - who is free, paid, due soon or late
  - each club's agreement: plan, Tereni add-on, agreed price, pilot with an end date
  - payments recorded by hand and cancelled with a reason, and a CSV of the periods to invoice
  - prices and settings, and who would lose what when the free period ends
- **Clubs' console › Paket kluba:** only the president and the treasurer see it. The payment slip appears once our IBAN is typed in.
- **A club that hasn't paid, once the free period is off:** the free core works on. Uprava and Tereni can be read and exported, but take no new entries. The members list always exports.
- **Ending the free period:** the switch is refused until every club that would lose something was told at least 30 days before.
- **Phone app:** one neutral sentence on 12 screens, with no price and no link. A test searches all its texts and code.

The database goes to version 34. The spec is PLAN §4.29, and what is left for you is `ORDERTODO.md` item 74.

**Checks**

| Check | Result |
|---|---|
| Rehearsal, recorded, with the new part R36 | 745 passed, 0 failed |
| API tests | 1,472 passed |
| App tests | 1,507 passed |
| New browser check, `api/bin/e2eTask84ui.sh` | 14 of 14 |
| Type checks, both console builds, all the listed check scripts | passed |
| App fingerprints | unchanged |

To try it yourself, follow `UPUTE.md` §6 "Zadatak 84".

**Choices I made**
- **Free core:** matches, the membership card and family payments are in it. Votes and volunteers belong to Uprava.
- **Who counts:** only active and executive members count towards the price.
- **Timing:** nobody is charged before 1.9.2027, and there are 14 days of patience after the last covered day.
- **What still works when read-only:** withdrawing or cancelling, and finishing a vote or session already called.
- **Demo clubs:** they have no invented payments.

**Yours before the first club pays**
- **Prices, who counts and where matches belong:** PLAN §9, questions 4 and 36.
- **Setup:** type in our IBAN and mark the pilot club with its last free day.
- **Outside help:** the invoice and VAT with the accountant, the contract with the lawyer.

**Found, not changed:** on a phone-wide window, the header of the clubs' console (club picker, language, tools) is wider than the screen on every page. It was like that before this task.

STATUS: DONE
