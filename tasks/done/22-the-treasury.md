---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 01c5a423-6da7-468b-a925-6a34a5e7f703
---
# 22 · The treasury (Blagajna): entries with types, cash documents, storno, month closing

Why: every euro in and out gets an entry with a type, because the type decides the tax
treatment; cash gets numbered documents with no gaps (PLAN §4.14 steps 1–5). The books of task
23 are generated from these entries.

Read first:
- `docs/PLAN.md`: §3.1 step 2 (the tax profile), §4.0, §4.14 (steps 1–5, 7), §5.9, §5.12, §6
  (Blagajna), §10 step 4; `api/CLAUDE.md`.
- `docs/RESEARCH.md` §4.2 and §4.3 (the books of a non-profit, income types).
- iZgrada (read only): `register/registerNumbering.ts` (the locked counter row); mojaRunda's
  receipt counter. What task 14 left: lines marked "not a fee", outgoing lines, the cash hook.

What to do:

1. **Accounts** (`TreasuryAccount`): the cash box and each bank account, with an opening
   balance and date.
2. **An entry** (`TreasuryEntry`): date, in / out / transfer, amount (cents), the account,
   the **type**, a description, the partner (name; OIB encrypted), the document's number, a
   photo or PDF (`TreasuryFile`; S3, disk in code; from the phone's camera too), the member
   (for fees), the funding-source column (unused). **Income types** as PLAN §4.14; **expense
   types** as a short list in one seed file the accountant can change (outside step 4);
   **a transfer** between cash and bank is its own kind: neither a receipt nor an expenditure.
3. **Where entries come from:** every matched bank line (task 14) makes its entry with the
   fee plan's income type, and undoing the match reverses it; "not a fee" lines become income
   entries with the chosen type; outgoing lines become **suggested** expense entries the
   treasurer completes; cash fee payments (task 14's hook) make a cash entry; and by hand.
   A bank entry is never typed twice. Run this once over what task 14 already imported.
4. **Cash documents:** each cash entry gets the next **uplatnica** or **isplatnica** number
   of the year from a locked counter row (`CashCounter`): no gaps, also under parallel
   requests; a printable PDF. **A cash entry is never deleted**: a mistake is a storno entry
   that names it.
5. **Closing a month** (`MonthClosing`; treasurer): after it, that month's entries change
   only by storno. **The cash balance may never go below zero on any day**: the app warns.
6. **The tax profile:** a club outside the plain case sees the notice of PLAN §3.1 on every
   money screen (task 07's function).
7. **srv "Blagajna"**: the entries with filters (account, type, period), the cash box's
   running balance, new entry, storno, month closing; "Klub" mode for the treasurer: the cash
   balance and a quick cash entry with a photo of the bill.
8. **For the accountant:** all entries as CSV and Excel for a period, with the attachments
   in a ZIP. An Uprava feature through `ClubEffectivePlanGet`.

Checks:
- build, jest (the counter under parallel inserts, storno, a closed month, the negative-cash
  warning, the entry made and reversed with a match, transfers in neither total),
  `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: the demo's matched lines have their entries; a cash bill with a photo
  gets isplatnica 1 and its PDF; a storno keeps both rows; closing October refuses an edit;
  the ZIP opens with the attachments.

Done when:
- the checks pass and `api/CLAUDE.md` has a Treasury section
- the result lists the expense types used and every question for the accountant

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

## Run 2026-11-13 08:29 · DONE
- session: `01c5a423-6da7-468b-a925-6a34a5e7f703` → VS Code Past Conversations ("task: 22-the-treasury") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 01c5a423-6da7-468b-a925-6a34a5e7f703`
- log: `tasks/watch.sh 20261113-082101-22-the-treasury.jsonl`
- time: 502s · cost: $34.06

The treasury (Blagajna) for Na Terenu is built and all the task's checks pass. `api/CLAUDE.md` has a Treasury section, and every question for the accountant is listed below and in `ORDERTODO.md` §24.

**What the checks showed**
- **Build and types:** the API, the console and the app all build and typecheck. In `api/`, plain `npx tsc --noEmit` stops on `test/`; run it as `-p tsconfig.build.json`, as `api/CLAUDE.md` already says.
- **jest:** 694 passed. The local-database tests also pass (treasury 8, statements 9). They cover the counter under five parallel connections, storno, a closed month, the below-zero warning, the entry made and reversed with a match, and transfers in neither total.
- **Other checks:** `CheckI18nKeys --all` and `CheckErrorCodes` pass.
- **With the local API:** `e2eTask22.sh` passed 75 of 75. The demo's matched lines have their entries. A cash bill with a photo gets isplatnica 1 and its PDF. A storno keeps both rows. Closing a month refuses an edit. The ZIP opens with the attachments. `e2eTask14.sh` still passes 63 of 63.
- **In the browser:** `e2eTask22ui.sh` passed 9 of 9 in the console and the app's web build. It was not tried on a real phone, so the camera path is untested.

**What was built**
- **Database version 17:** five new tables for accounts, entries, attachments, types and closed months. The local database was migrated in place, not rebuilt. On a server the transform runs twice; the second run fills in the entries for what task 14 had already recorded.
- **One place writes every entry:** hand entries, payments, statement lines and stornos all go through it.
- **Where entries come from:** a matched or cash fee payment gets an entry with its fee plan's type, and undoing the payment stornos it. "Not a fee" lines become income of the chosen type. Outgoing lines become suggested expenses for the treasurer to type. A bank entry is never typed twice.
- **Cash documents:** each cash entry takes the next uplatnica or isplatnica number of the year from task 14's locked counter row, and gets a PDF marked "NACRT" (draft).
- **Corrections:** a mistake is a storno, never a delete.
- **Closing a month:** after it, that month changes only by storno.
- **Below zero:** a cash box below zero on any day gets a warning, never a refusal.
- **Fiscal notice:** it appears on every money screen.
- **Screens:**
  - **Console:** the Blagajna screens.
  - **App:** "Klub" › Blagajna has a quick cash entry with a photo of the bill.
- **Accountant's export:** CSV, Excel, and a ZIP with the attachments.
- **Demo data:** the seed gives NK Primjer its entries. October of the cash box is closed, and the electricity bill is left untyped.
- **Also updated:** `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` §24, both `CLAUDE.md` files, the root `CLAUDE.md`, and my memory note.

**Expense types used** (a draft in `api/mysql/defaultData/treasuryTypes.sql`, the one file the accountant's answer changes):
- Najam dvorane i terena
- Oprema
- Suci i natjecanja
- Putni troškovi
- Naknade trenerima
- Bankovne naknade
- Ostali izdaci

Income types:
- **From the fee plans:** Članarina, Trenarina, Kamp i pripreme, Kotizacija
- **For other bank lines:** Ulaznice, Šank, Najam, Sponzorstvo, Donacija, Potpora, Ostali primici

**Questions for the accountant**
1. Which expense types to add, split or rename, and how each maps to the knjiga primitaka i izdataka.
2. Should "potpora" (grants) be split by who gives it?
3. A member's old debt paid later is typed "Ostali primici". Is that right, or should it take the fee's own type?
4. Money paid beyond the open charges is typed like the biggest part of the payment. Is that right, or is a prepayment its own kind? How is a refund of that money recorded? (Refunds are not built.)
5. Is the uplatnica / isplatnica numbering (labels like `I-1/2026`), the PDF's form and its signatures right?
6. A cash fee payment now gets both task 14's payment confirmation and an uplatnica number. Should they be one document?
7. A storno is a new entry with a minus amount, dated today, with the next number of its kind. Is that how the cash book should show it?
8. A transfer between cash and bank is numbered as an isplatnica or uplatnica and counted in neither total. Is that right?
9. Months are closed per account and never reopened, and a late bank line is dated the first open day. Is that acceptable?
10. Are the export's columns and the attachment names enough?

**Where I followed the plan over the task**
- **Who uses it:** the plan marks the whole treasury as Uprava, so all of Blagajna is behind that plan, not only the export. Only the treasurer and the president can use it.
- **The export:** the plan puts the accountant's export in task 23, but this task asked for it, so it is built here.
- **Stornos:** a storno is dated today, not on the original's day, because the plan says a closed month changes only by storno.

**Not built:** transfers between two bank accounts, refunds of a member's extra payment, reopening a closed month. The demo has no attachments, because a file needs the running API.

**To check it yourself**
```
cd api && npx jest && TREASURY_DB_SPEC=1 npx jest treasury.db
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask22.sh
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --srv -- bash bin/e2eTask22ui.sh
```
Then open the console as the treasurer › Blagajna. `ORDERTODO.md` §24 has a short walk-through.

STATUS: DONE
