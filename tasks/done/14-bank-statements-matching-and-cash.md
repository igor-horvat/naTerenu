---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 42874aec-99e0-4b79-b597-3afd7e0d766f
---
# 14 · Bank statements, matching and cash payments

Why: the treasurer imports the bank's statement and most lines find their charge without a
click (PLAN §4.5). This is what replaces an evening with a ruler on a printed statement.

Read first:
- `docs/PLAN.md`: §4.0, §4.5 (all), §5.5, §5.12, §6 (`BankStatement`, `BankTransaction`,
  `CsvMapping`, `Payment`, `PaymentAllocation`, `PayerHint`), §9 question 13, §10 step 5;
  `api/CLAUDE.md`.
- The ISO 20022 camt.053 message (`BkToCstmrStmt`). iZgrada's statement import and matching,
  if it has one (read only), and its gapless numbering (`register/registerNumbering.ts`) for
  the confirmation's number.

What to do:

1. **camt.053 import** (treasurer and president; srv "Izvadci i uplate"): a streaming XML
   parse of `BkToCstmrStmt`: the account's IBAN (it must be one of the club's), the statement
   number and dates, the opening and closing balance, each `Ntry` (amount, credit or debit,
   booking date, the bank's reference, the payer's name and IBAN, the structured creditor
   reference or the free text). **No external entities, a size limit, never rendered**; the
   file kept in S3 (disk in code).
2. **CSV import** with a mapping per bank, remembered (`CsvMapping`).
3. **Idempotent lines**: by the bank's own reference, or a hash of date, amount, payer and
   reference; the same file twice adds nothing.
4. **Matching, one proc per line** (PLAN §4.5 step 2): **exact** (model and reference, hyphens
   and spaces ignored, the control digit checked, also when typed into the description) →
   matched, no click; **member found, charge not, or the amount differs** → to the named
   charge, then the member's oldest open charges, the rest a credit → suggested; **no
   reference** → suggestions from `PayerHint` and from a member's name in the description,
   never automatic; **nothing** → unmatched.
5. **The screen**: the statement's lines by status; accept a suggestion; pick a member and
   charges by hand; mark as not a fee (the line waits for task 22 to make its treasury entry:
   keep the chosen type on the line) or ignore with a reason; **undo** a match (reverses the
   payment and its allocations, audited).
6. **Payments and credit**: a match makes a `Payment` with its `PaymentAllocation`s and updates
   the charges; an overpayment is the member's credit (a sum, never a stored balance) and pays
   the next issued charge automatically. The member card (task 12) now shows payments.
7. **The balance check**: the statement's opening and closing balance against the lines, and
   a gap between two statements is shown.
8. **Cash for a fee** (treasurer or president; srv and "Klub" mode): the member, the charges,
   the amount → a payment and a **confirmation of payment** (PDF, numbered with no gaps),
   mailed to the payer. The cash book entry comes with task 22: leave the hook.
9. The guardians see "Plaćeno" at once (the socket). Outgoing lines are kept for task 22.
10. **Sample files**: a hand-made camt.053 and a CSV with exact, wrong-digit, no-reference,
    overpaid, twice-paid and non-fee lines. The real sample is outside step 5.

Checks:
- build, jest (the parser on the sample and on a file with an external entity, idempotency,
  each matching case, undo, the credit paying the next charge), `npx tsc --noEmit`,
  `CheckI18nKeys`.
- With the local API and the demo run of task 12: import the sample; the exact lines are
  matched with no click and the charges are paid; accept a suggestion and the next import
  suggests the same payer by hint; import the file again and nothing changes; undo a match;
  record a cash payment and open its confirmation PDF.

Done when:
- the checks pass and `api/CLAUDE.md` has a Statements and matching section
- the result gives the share of sample lines matched without a click and says what a real
  bank file may still break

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

## Run 2026-11-12 20:13 · DONE
- session: `42874aec-99e0-4b79-b597-3afd7e0d766f` → VS Code Past Conversations ("task: 14-bank-statements-matching-and-cash") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 42874aec-99e0-4b79-b597-3afd7e0d766f`
- log: `tasks/watch.sh 20261112-185442-14-bank-statements-matching-and-cash.jsonl`
- time: 4728s · cost: $37.18

Task 14 is done: bank statements, matching, payments and cash work end to end, and every check passes. No real bank file has been tried yet; everything runs on hand-made sample statements.

**Share of sample lines paid with no click:** I imported both samples into the demo club once with `api/bin/e2eTask14demo.sh`. 5 of the 18 incoming lines were paid with no click: 3 of 11 in the camt.053 file and 2 of 7 in the CSV. That is every line with a correct reference and the exact open amount. The samples are made mostly of the harder cases on purpose, and all of those were sorted correctly: 9 suggested with the reason shown (wrong check digit, wrong amount, slip paid twice, a payer remembered from before, a member's name in the description, a parent's name), 4 unmatched (3 grants/donations and a line where two members are possible), 3 outgoing.

**What it does:**
- **Import:** a camt.053 file or a bank's CSV/Excel export; for a CSV, the treasurer confirms the columns once per bank and they are remembered. Importing the same file or line again adds nothing.
- **XML safety:** the XML reader refuses any DOCTYPE or entity, so a file with an external entity is rejected before anything is read. Files are limited to 5 MB and 5000 lines, kept privately as the bank's proof, and never displayed.
- **Matching:** one procedure per line. A correct reference with the open amount is paid automatically; anything else is a suggestion the treasurer accepts with one click, matches by hand, marks "not a fee" (keeping its income type for task 22), or ignores with a reason. Any match can be undone; an undone line is never paid automatically again.
- **Credit:** what is overpaid stays as the member's credit and pays the next charge by itself, before its payment slip is made. A charge paid in full that way gets no slip.
- **Balance check:** opening balance plus the lines must give the closing balance, and the console warns when a statement seems to be missing.
- **Cash:** only the treasurer and the president can record it (PLAN §9 q13), in the console or in the app's "Klub" mode. The confirmation gets a gapless number (tested with two payments at once) and its PDF is mailed to the payers, but not while the club is in setup.
- **Parents** see "Plaćeno" immediately, plus the list of payments and the cash confirmation PDF.

**Where I departed from the plan:**
- PLAN §4.5 step 5 gives cash an *uplatnica* number in the cash book. The cash book is task 22, so the confirmation has its own gapless numbering for now, in a counter table task 22 can reuse.
- The treasury entries for matches are a hook (`TreasuryPaymentHook`) that does nothing until task 22.
- Statement lines have an extra status, "outgoing", for payments out of the account.
- A payment can also be spent from an opening credit (an extra source column), so opening credits pay charges the same way overpayments do.
- Stopping reminders after a payment is task 15's.

**What a real bank file may still break:** CSV column names, date formats or Windows-1250 files I haven't guessed (each new header is one line of synonyms, or the treasurer maps it once). Our reference sitting somewhere other than the four places I read. A bank that gives no unique reference per line: re-importing still adds nothing, but the same payment from a camt.053 and from a CSV would count twice. Other balance codes or several statements in one file. Batch entries without an amount per payment.

**Tests:**
- 478 unit tests across the API pass; 23 of them are new (the samples, the external-entity file).
- New database tests (9): every matching case, re-imports, undo, credit, parallel cash numbering.
- `e2eTask14.sh` 63/63, `e2eTask14ui.sh` 8/8 in headless Chrome.
- Re-run after the changes: tasks 12 and 13 end to end (153/153, 101/101, UI 15/15 and 10/10), type-checks, i18n, error-code, erase-coverage and S3 checks, the console builds and the iOS bundle.

**Changes to your local data:** the database was migrated in place to version 9, not rebuilt. The demo club now holds the imported samples, one undone match and cash confirmations 1 and 2.

**Where things are:**
- API: `api/src/modules/core/statements/` and 26 procedures in `api/mysql/proc/Statements/`; the migration is `ver8_to_ver9.sql`.
- Samples: `api/docs/samples/izvadak-primjer.xml` and `.csv`, written by `api/bin/makeStatementSample.js`.
- Console: Izvadci i uplate, plus payments and cash on the member card. App: "Naplati gotovinu" and payments on Članarine.
- `api/CLAUDE.md` has the new "Statements and matching" section; `app/CLAUDE.md`, the root `CLAUDE.md`, `CHANGELOG.md` and `HRCHANGES.md` are updated.

`ORDERTODO.md` §16 has what's left for you: a real camt.053 and CSV export from the pilot club's bank, the accountant on the confirmation's form and numbering, my defaults to confirm, and the migration on the servers.

STATUS: DONE
