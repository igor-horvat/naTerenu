---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 4ecd4c2d-bf5f-4e29-87d5-58a4129c5541
---
# 13 · HUB-3A slips: the PDF417 barcode, the PDF, the mail, "Plati" in the app and the slip by link

Why: every Croatian parent knows the uplatnica, and every banking app scans it. A slip that
scans wrong is the fastest way to lose a club's trust, so the barcode is built to HUB's
specification and tested on its example (PLAN §4.4).

Read first:
- `docs/PLAN.md`: §1.5 (`/u/<token>`), §1.6, §4.0, §4.4 (all), §5.5, §6 (`Slip`); `api/CLAUDE.md`,
  `app/CLAUDE.md`.
- `docs/RESEARCH.md` §4.4 (HUB-3A v6, the field lengths, Verification of Payee).
- iZgrada (read only): `slips/` (the HUB3 payload and the slip PDF) and the PDF417 encoder in
  `common/pdf/`; the task that built them:
  `~/_mycode/iZgrada/tasks/done/13-hub3a-slips-delivery-personal-link-my-card-scan.md`.

What to do:

1. **The payload** (HUB-3A, PDF417): `HRVHUB30`, `EUR`, the amount padded to 15, payer (name
   30, street 27, place 27), recipient (the club's name exactly as at the bank, cut to 25;
   address), IBAN (21), model, reference (22), purpose code (4: check the ISO 20022 list;
   the plan proposes `OTHR`), description (35: "Članarina 03/2027 Luka H."). Only the allowed
   characters; longer texts are cut, never wrapped.
2. **The barcode**, tested on the specification's worked example (the encoder's output for
   the example's fields equals the example), and decoded back in a test.
3. **The slip PDF**: the HUB-3A form with the barcode, one per charge and payer; a **batch
   PDF** for printing (srv).
4. **Sending** when charges are issued: each payer with an e-mail gets one mail per child with
   the PDF attached and the link `/u/<token>`; an alert and push in the app. **Not in
   `setup`** (the board sees a sample instead), never to a child's own address.
5. **"Plati"** in the app and its web build: the amount, the due date, the barcode large on
   the screen (the API renders the symbol, the app shows the image), **Copy** buttons (IBAN,
   model and reference, amount, description), **Share** of the image or PDF.
6. **`/u/<token>`** on the site, with no account: the same page. The token is random, per
   charge and payer, `noindex`; it dies when the charge is paid or cancelled, and the page
   says so. A cancelled-and-reissued charge gets a new slip; the old link says "Zamijenjeno".
7. A club with no default IBAN cannot issue slips: srv says what is missing.

Checks:
- build, jest (the payload's lengths and cuts, the specification's example, the token's
  life), `npx tsc --noEmit` for the three front ends, `CheckI18nKeys`.
- With the local API: issue the demo run; the mail in the log has the PDF and the link; the
  PDF prints č ć đ š ž; decode the barcode from the PDF with a decoder you can run locally
  and compare every field; `/u/<token>` cold-loads signed out; after cancelling the charge it
  says so.

Done when:
- the checks pass and `api/CLAUDE.md` has a Slips section
- the result says how the barcode was checked, which purpose code is used and why, and asks me
  to scan one slip with a real banking app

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

## Run 2026-11-12 13:03 · DONE
- session: `4ecd4c2d-bf5f-4e29-87d5-58a4129c5541` → VS Code Past Conversations ("task: 13-hub-3a-slips") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 4ecd4c2d-bf5f-4e29-87d5-58a4129c5541`
- log: `tasks/watch.sh 20261112-115019-13-hub-3a-slips.jsonl`
- time: 4402s · cost: $32.9

All seven parts of task 13 are built and every check passes. One thing is left that only you can do: scan a slip with a real banking app.

**Please scan one slip.** Open `/tmp/nt13-e2e/demo-december.pdf`, or "Primjer PDF-a" in the console under Članarine → Uplatnice. In your bank's app use "Plaćanje skeniranjem" (PBZ, Zaba, Erste, OTP…) and look at what it fills in: recipient, IBAN, HR01 and the reference, amount, description, purpose code. Don't confirm the payment, because the demo IBAN is made up. If you can, also scan the barcode off a phone screen ("Plati") with a second phone. Tell me which bank and what it showed. Steps are in `ORDERTODO.md` §15.

**How the barcode was checked**
- **HUB's own example:** the payload built from the example's fields in HUB's specification (v6, September 2022) is the example text, byte for byte. Our barcode of that text matches the barcode image printed in the specification module for module (checked by its fingerprint).
- **Decoded back with two independent readers:** in jest, zxing decodes symbols and whole slip PDFs. In the e2e, a new script (`api/bin/decodeSlipPdf.swift`) renders each PDF page with macOS's own PDF renderer and reads it with Apple's Vision, the barcode reader iPhones use, so it shares no code with ours. Every slip PDF it read — Plati, the link, the batch, the sample and a demo slip — gave the expected 14 fields, Croatian letters included.

**Purpose code: OTHR ("Other").** The ISO 20022 list has no code for membership, a club or sport. The nearest are SCVE (sale of services), STDY/EDUC (tuition) and FEES (in practice bank charges). Using a service code would state on every slip that a članarina pays for a service, and that is the tax question already waiting for the accountant. HUB's own list has OTHR as "Ostalo". Sources: [the ISO purpose code list](https://cdn.jsdelivr.net/npm/@taprsvp/iso20022_external_codes@1.0.1/dist/Purpose.d.ts), [HUB's list of purpose codes](https://www.hub.hr/sites/default/files/inline-files/sifre_namjene_ver_sijecanj_2012_0.pdf), [the HUB-3A specification](https://www.hub.hr/sites/default/files/inline-files/2DBK_EUR_Uputa_1.pdf).

**What you get**
- **Database version 8:** a new `Slips` table (one row per charge and payer, storing only a hash of the link's token) and a view that says what a slip prints and whether it can still be paid. I migrated the local database in place; I did not rebuild it.
- **Sending:** issuing charges makes the slips. A worker then sends one e-mail per payer and child, with the PDF attached and a `/u/<token>` link for each slip, plus an alert and a push. Nothing is sent while a club is in setup; the board sees a sample instead. A slip never goes to a child's own address.
- **"Plati" in the app and its web build:** amount, due date, a large barcode, Kopiraj buttons and sharing of the PDF or the barcode picture.
- **`/u/<token>` on the site:** works with no account. It says "plaćeno", "otkazano" or "otpisano" when the charge is closed, and "Zamijenjeno" when the charge was cancelled and issued again or its amount changed.
- **Console, Članarine → Uplatnice:** what is missing (no account, or the club is in setup), "Pošaljite neposlane", a PDF of all open slips for printing, and the sample. Each charge also has its own slip PDF. Sending and printing are recorded in the audit log.
- **Demo data:** the 19 November slips were mailed, and I issued the demo's December draft, which sent 6 more. Locally mail is only written to the log.

**Checks**
- 455 unit tests pass, including the 37 new slip tests.
- Task 13's API e2e passes 101/101, and its browser e2e 10/10 (site, app web build, console).
- I re-ran the older suites I touched: task 12's API 153/153, task 12's browser 15/15, and the site's e2e 54/54 after updating its `/u` check.
- Typecheck passes for the app, console and site; the i18n, legal, error-code, erase-coverage and S3 checks all pass. The iOS bundle and all web builds build.
- Two eslint errors remain in task 12's files; I left them as they were.

**Decisions to check** (my defaults; all listed in ORDERTODO §15)
- **PDF in the mail:** attached, as the plan says (iZgrada sends a link only). The link has no expiry date; it stops working only when the charge is paid, cancelled, written off or replaced.
- **Charges issued in setup:** they are not mailed automatically when the club goes active. The treasurer presses "Pošaljite neposlane".
- **No default IBAN:** charges are still issued, but no slip is made, and the console says why.
- **Batch PDF:** one slip per charge, not per payer, because paper goes home with the child. The payer is the club's payer contact, with no address.
- **Addresses:** a helper (pratnja) named as payer never gets the child's address on the slip.

**What you need to do**
- The app's dev client needs a native rebuild (`npm run ios`). I added `expo-clipboard`, `expo-sharing` and `expo-file-system`. Copy and Share were tested only in the browser, not on a phone.
- On the server, run `ver7_to_ver8.sql` later with the other transforms.

I also added `api/bin/withLocalServers.sh`: it starts the local API and previews, runs a check, and stops everything again. `api/CLAUDE.md` now has a Slips section; `app/CLAUDE.md`, `CHANGELOG.md` and `HRCHANGES.md` are updated, and ORDERTODO has a new §15. Nothing is committed, and no server is left running.

STATUS: DONE
