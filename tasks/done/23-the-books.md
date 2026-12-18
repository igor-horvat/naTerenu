---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: b4ebb851-14ab-48ae-ba99-72936c0d55b7
---
# 23 · The books: knjiga blagajne and knjiga primitaka i izdataka

Why: the two books every single-entry club must keep, generated from the entries instead of
written by hand (PLAN §4.14 step 6). Until the accountant confirms the columns, they say
"Nacrt".

Read first:
- `docs/PLAN.md`: §3.1 step 2, §4.14 (step 6, "Moved to Phase 2"), §5.9, §10 step 4;
  `api/CLAUDE.md`.
- `docs/RESEARCH.md` §4.2 (ZFPRNO, Pravilnik o neprofitnom računovodstvu čl. 54, the books'
  minimum content).
- iZgrada's `common/pdf/` (as copied in task 02).

What to do:

1. **Knjiga blagajne** for a year or a period: the cash entries in date order with the
   uplatnica / isplatnica numbers, in, out and the running balance; the opening balance
   carried in.
2. **Knjiga primitaka i izdataka**: every receipt and expenditure, cash and bank, on the cash
   basis, by type; transfers between cash and bank are in neither total.
3. **Both as PDF** (pdfkit, Noto Sans): the header the law asks (the club's name, OIB, RNO
   number, activity code, the period), the minimum columns of čl. 54 as the research gives
   them, page numbers, **the balance carried over each page**, totals; **"Nacrt"** on every
   page until a setting our admin switches when the accountant has confirmed the columns.
   And **as Excel**.
4. **Only for single-entry clubs**: a club with double-entry bookkeeping is offered the
   entries' export instead, with one sentence why.
5. **Checks the books do before printing**: a month not closed, a cash day below zero, an
   entry with no type, a statement gap; shown as a list, never blocking.
6. **The columns in one place** (a definition file per book), so the accountant's answer is
   a small change. Write the questions for the accountant in `docs/ACCOUNTANT-questions.md`
   (Croatian, ready to send): the columns and header of both books, cash-document numbering,
   the expense types, transfers, članarina or service.
7. srv "Blagajna → Knjige". Uprava features through `ClubEffectivePlanGet`.

Checks:
- build, jest (the running balance over a page break, totals equal the entries' sums,
  transfers left out, a storno pair nets to zero, the single-entry gate), `npx tsc --noEmit`,
  `CheckI18nKeys`.
- With the local API and the demo's entries: both PDFs open, print č ć đ š ž, carry the
  balance from page 1 to page 2 and say "Nacrt"; the Excel's totals equal the PDF's; a
  double-entry club gets the export, not the books.

Done when:
- the checks pass and `docs/ACCOUNTANT-questions.md` is written
- the result says which columns each book has now and what is my guess from the research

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

## Run 2026-11-13 09:15 · DONE
- session: `b4ebb851-14ab-48ae-ba99-72936c0d55b7` → VS Code Past Conversations ("task: 23-the-books") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume b4ebb851-14ab-48ae-ba99-72936c0d55b7`
- log: `tasks/watch.sh 20261113-082934-23-the-books.jsonl`
- time: 2725s · cost: $20.54

I've built both books from the treasury entries. Knjiga blagajne and knjiga primitaka i izdataka now come as PDF and Excel for a year or a period, with "NACRT" on every page until the accountant confirms the columns. All checks pass: jest 716/716, `tsc` for the API, console and library, `CheckI18nKeys`, the five API check scripts, the new end-to-end run (85/85) and its browser run (7/7). Task 22's run (75/75) also still passes.

**What a club gets**
- **Knjiga blagajne:** the cash entries in date order with their uplatnica/isplatnica numbers, in, out and the running balance. The opening balance is carried in. Deposits to and withdrawals from the bank are in this book.
- **Knjiga primitaka i izdataka:** every receipt and expenditure, cash and bank, on the cash basis, with its type. Transfers are in neither total. A storno pair nets to zero. It ends with višak/manjak primitaka and a summary by type.
- **The PDF:** the header the law asks, page numbers, "Prijenos" at the foot of each page and the same numbers as "Donos" on the next, totals, and two signature lines.
- **The Excel** is built from the same numbers, so its totals equal the PDF's.
- **Double-entry clubs** don't get the books. They get one sentence why and the entries' export.
- **Checks before printing,** shown as a list that never blocks: a month not closed, a cash day below zero, an entry with no type, a missing or short bank statement, an incomplete header, entries before the opening.
- **Where:** in the console under Blagajna → Knjige, for the treasurer and the president (Uprava plan). Our admin removes "NACRT" in Sustav → "Knjige: potvrda knjigovođe" (password required, audited).
- **The columns are one file per book** in `api/src/modules/core/books/definitions/`, each with a version. If those columns change later, the book becomes a draft again until re-confirmed.

**Columns now, and my guess.** The research only said the Pravilnik sets minimum columns, so I read čl. 54 in the official text.
- **Knjiga blagajne:** Rbr. · Datum · Isprava · Opis · Vrsta · Uplata · Isplata · Saldo. The law asks for one amount column; I split it into in and out, and added the balance (the task asks for it) and the type.
- **Knjiga primitaka i izdataka:** Rbr. · Datum · Isprava (naziv i broj) · Opis · Vrsta · Plaćanje (gotovina/banka) · Primitak · Izdatak. The type and cash/bank columns are my additions; an accountant may want a column per type instead.
- **Header of both:** naziv, adresa, OIB, RNO broj, šifra djelatnosti (čl. 54 st. 6). Which activity code to use is an open question; the demo uses 93.12.

**Decisions I made (say if you want them otherwise)**
- A book's period stays within one calendar year, and rows keep the year's numbers.
- An untyped outgoing bank line is in the receipts book, marked "bez vrste".
- The confirmation is one switch per book for all clubs.
- There is no DB version change: two new procs only, so a server needs just `saveProceduresInDB.sh`.
- I fixed `api/bin/pdfText.js`: it misread the "fi" ligature and garbled the rest of the page.

**Demo:** NK Primjer got a made-up RNO number and the activity code 93.12, plus 32 November cash entries with a storno pair; both 2026 books run past one page. In the demo the uplatnica numbers are not in date order, because task 22's entries were typed first. That is question 4 for the accountant.

**For you:** send `docs/ACCOUNTANT-questions.md` (Croatian, ready to send; it also carries task 22's open questions). Try it and see my defaults in `ORDERTODO.md` section 25. The notes are in `CHANGELOG.md`, `HRCHANGES.md` and the three `CLAUDE.md` files.

Main files:
- `api/src/modules/core/books/`
- `api/mysql/proc/Treasury/ClubTreasuryBooksGet.sql`
- `api/mysql/proc/Admin/AdminBooksConfirmSet.sql`
- `api/mysql/defaultData/demoBooks.sql`
- `api/bin/e2eTask23.sh`, `api/bin/e2eTask23ui.sh`
- `app/src/naTerenuSrv/src/screens/club/TreasuryBooksScreen.tsx`

Sources:
- [Pravilnik o neprofitnom računovodstvu i računskom planu, NN 1/2015](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2015_01_1_14.html)
- [Pročišćeni tekst (zakon.hr)](https://www.zakon.hr/c/podzakonski-propis/35101/pravilnik-o-neprofitnom-ra%C4%8Dunovodstvu-i-ra%C4%8Dunskom-planu-%E2%80%93-pro%C4%8Di%C5%A1%C4%87eni-tekst-v2-2018)

STATUS: DONE
