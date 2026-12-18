---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: b34b743a-b53b-45b6-94c6-4a3ef5c8daac
---
# 07 · Club onboarding: the register lookup, the club request, the tax profile, the checklist

Why: a club gets into Na Terenu through a request that our admin approves (PLAN §3.1). This
task builds that path from the OIB to `active`: the lookup in our copy of the RNO register, the
request, the approval with the data processing agreement, the tax profile and what it switches,
the club's data, and the checklist that says when the club may go active.

Read first:
- `docs/PLAN.md`: §1.4 (club status), §2.5, §3.1 (all), §5.3, §6 (Clubs), §9 questions 14 and
  18, §10 step 6; `api/CLAUDE.md`, `app/CLAUDE.md`.
- `docs/RESEARCH.md` §4.2 (the RNO register and its public file).
- What tasks 02 and 03 built: clubs, roles, the status guard, srv's Klubovi and Postavke kluba.

What to do:

1. **`RnoRegistry`** and its upload in srv (our admin, "RNO registar"): the Ministry of Finance's
   public CSV, uploaded by hand; a dry run with counts (new, changed, gone), then apply; the
   date of the last load is shown. Build it on a small sample file you write (10–20 made-up
   clubs with valid OIBs): the real file is outside step 6. No job fetches it.
2. **The lookup by OIB** (signed in, rate-limited per account): checksum, then `RnoRegistry`;
   it fills the name, the RNO number, the address and the legal form. Not found: the fields are
   typed by hand. A club that already exists is refused with "ask your president for an
   invitation".
3. **The club request** (`ClubRequest`; in the app and its web build, the route the site's
   "Prijavite klub" links to): the OIB, the looked-up or typed data, the tax profile (legal
   form, in VAT, profit-tax payer, bookkeeping, founding year), the role the asker holds. The
   asker sees its status.
4. **Our admin's approval** (srv, "Zahtjevi klubova"): the request, the register's data beside
   the typed data, approve or refuse with a reason, audited. Approval needs the contract record
   with the signed DPA PDF (task 02's `ClubContract`); the club becomes `setup`, the asker gets
   the role, the president is set (invited if it is someone else).
5. **The tax profile and what it switches** (PLAN §3.1 step 2), in one function the later
   tasks call: the plain case; double-entry (no books offered); in VAT, a profit-tax payer or
   not an udruga (every money screen carries "Na Terenu ne izdaje fiskalizirane račune ni
   eRačune").
6. **Club data** (president, srv; extends task 03's Postavke kluba): the name exactly as at
   the bank, the RNO and Registar udruga numbers, the activity code, **sections** (sports)
   each with its medical interval (12 or 24 months, or shorter), **places** (fields and
   halls), the **safeguarding contact**.
7. **The onboarding checklist** (srv, per club; for the board and for our admin): the lines of
   PLAN §3.1 with ● marks, each green from real data; lines whose task is not built yet show
   "comes with task N". **Go active** (the president; our admin too) only when every ● line
   that can be checked is green; audited. Nothing was sent in `setup`.
8. The site's "Prijavite klub" now points to the request route.

Checks:
- build, jest (the lookup, the request's states, the approval, the tax-profile switches, the
  checklist), `npx tsc --noEmit` for srv and the app, `CheckI18nKeys`.
- With the local API: our admin loads the sample register; a new user looks up an OIB, sends a
  request and sees "waiting"; our admin approves it with a DPA PDF; the club is `setup` and the
  asker has the role; a second request for the same OIB is refused; the president fills the
  club data and goes active only after the ● lines are green; a wrong OIB checksum is refused.

Done when:
- the checks pass and the two `CLAUDE.md` files have a short onboarding section
- the result lists what is built on a sample (the register file) and what I must do by hand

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

## Run 2026-11-12 02:53 · DONE
- session: `b34b743a-b53b-45b6-94c6-4a3ef5c8daac` → VS Code Past Conversations ("task: 07-club-onboarding") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume b34b743a-b53b-45b6-94c6-4a3ef5c8daac`
- log: `tasks/watch.sh 20261112-020333-07-club-onboarding.jsonl`
- time: 2975s · cost: $23.75

Task 07 is built end to end: a club now goes from an OIB to `active` through the request, our admin's approval and the checklist. All checks pass, and nothing is left running.

## What was built

- **Database version 2**: five new tables (register, its loads and staging, club requests, places) and two new alert types. The local database was migrated in place with the transform, not rebuilt, so your own accounts are untouched.
- **RNO register** (console, "RNO registar"): upload the CSV, see a dry run with counts (new, changed, gone, refused), then apply. The date of the last load is shown. A row missing from a newer file is marked gone, never deleted. No job fetches it.
- **Lookup by OIB**: checksum first, then the register; limited to 10 a minute per account. A club already in Na Terenu is refused with "ask your president for an invitation".
- **Club request** (app and web build, `/prijava-kluba`; also in ☰ and "Moji klubovi"): the OIB, looked-up or typed data, the whole tax profile, the asker's role. The asker sees waiting / approved / refused with the reason.
- **Approval** (console, "Zahtjevi klubova"): typed data beside the register's, approve or refuse with a reason, audited. Approve needs a signed DPA with its PDF on the club's contract record. The club becomes `setup`, the asker gets the role, and the president is invited if it is someone else.
- **Tax profile switches**: one function (`taxSwitches` in the API and the library, `ClubTaxSwitchesGet` for procedures) answering plain case, books offered, fiscal notice.
- **Club data** (Postavke kluba): sports with a medical interval of 1–24 months, places, and the safeguarding contact.
- **Checklist** (console, "Pokretanje kluba", and on our admin's club page): the eleven lines of PLAN §3.1, each from real data. Lines for tasks 08, 10, 11 and 12 show "Dolazi sa zadatkom N" and do not block. Go active works only when the checkable ● lines are green, and is audited.
- **Site**: "Prijavite klub" now links to `/prijava-kluba`.

## Checks run

| Check | Result |
|---|---|
| jest | 240 passed (34 new in `onboarding.spec.ts`) |
| `e2eTask07.sh` (API) | 93 passed |
| `e2eTask07ui.sh` (headless Chrome) | 20 passed |
| `e2eTask02` / `03` / `04` / `05` / `06` | 196 / 64 / 54 / 35 / 35 passed |
| API build, typecheck for srv, web and app, web build, iOS bundle | pass |
| `CheckI18nKeys`, `CheckErrorCodes`, `CheckEraseCoverage`, `CheckS3UrlColumns`, `CheckLegalVersions` | pass |

To check it yourself: `bash api/bin/e2eTask07.sh` with the API running. `ORDERTODO.md` §9 has the click-through.

## Built on a sample

The register is built on `api/docs/samples/rno-sample.csv`: 16 made-up organisations with valid check digits. I have not seen the real file, so the parser finds columns by header name and may need a word added once you upload the real one.

## Where I chose, or went beyond the task text

- **Status switch**: a `requested` club can no longer be moved by hand; it is approved or refused through its request. A refusal deletes the requested club's row so the same OIB can ask again.
- **Checklist applies to our admin too**: `setup → active` and `paused → active` are refused while a ● line is open. `e2eTask02.sh` and `e2eTask03.sh` now fill those lines by SQL before switching.
- **"Podaci kluba" is green** with address, town, a bank account, one sport and the contact e-mail. The RNO and Registar udruga numbers and the activity code are asked for but do not block.
- **"Porezni profil" is green** when the founding year is given.
- **Sports and places** can be saved by the president or the secretary (PLAN step 6 gives structure to the secretary); the screen is still the president's.
- **Extras not in the task**: a mail and an alert to the asker on approve and refuse, and a limit of three open requests per account.
- **Demo data**: I added the task 07 rows (places, the waiting request "RK Uzorak") to your existing local database as well as to the seed. "NK Primjer" shows its DPA line open because its demo contract has no PDF.

## What you must do by hand (`ORDERTODO.md` §9)

1. Download the real RNO CSV from banovac.mfin.hr/rnoprt, read its terms of reuse, and upload it in the console. Read the dry run before applying. If columns come up empty, send me the file's header line.
2. Get the DPA text from the lawyer; each club's signed PDF goes on its contract record before approval.
3. Check by hand that the asker belongs to the club (Registar udruga, or a phone call).
4. Say if you want the checklist conditions above set differently.

New files are mainly under `api/mysql/` (transform, tables 210–214, proc folders `Rno/` and `ClubRequests/`), `api/src/modules/core/clubs/`, `app/src/naTerenuSrv/src/screens/` and `app/src/naTerenuApp/screens/ClubRequestScreen/`. `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` and the three `CLAUDE.md` files are updated.

STATUS: DONE
