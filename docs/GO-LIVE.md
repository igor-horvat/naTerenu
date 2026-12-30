# Na Terenu — what is left before the pilot club goes live

State **18.12.2026**. The first version is **built** (tasks 02–27: PLAN §3 and §4, then the platform and one-hand tasks
to 68) and **rehearsed on the Mac** from a fresh database (`docs/REHEARSAL.md`: 226 checks passed 18.12.). **0.0.1 is
released to dev**: the server home on `api.dev.naterenu.app` (B below: §0–§7 for dev done 18.12.), the first iOS build
Na Terenu Dev 0.0.1 (3) on TestFlight, installed and checked on the phone 18.12., and the `HI: 0.0.1` commit. **Prod is
not set up** (it waits for the box's resize to `t3.medium`), SES is still in its sandbox, Android is deferred, and
nobody outside has been contacted. What stands between the code and a live pilot is outside the code, in this order:

- **A** the outside steps of PLAN §10, with their state;
- **B** the server (`api/docs/RUNBOOK-environments.md`, rounds §0–§7);
- **C** the open questions of PLAN §9 that still need your answer;
- **D** what was built on a sample or a draft, and where the real thing goes;
- **E** known gaps that do not block the pilot;
- **F** what to try by hand;
- **G** the pilot club goes active (PLAN §3.1, on prod);
- **H** the first month (PLAN §7 Phase 1 "Done when").

The plan's recommendation for the first release stands (PLAN §9 question 20): **go live on the web build first**
(`app.naterenu.app`, no store review between us and the pilot); the store apps follow through TestFlight and internal
testing.

---

## A. The outside steps (PLAN §10), in the order to do them

Start 1–4 at once and in parallel: they are slow, and everything after waits on one of them.

| # | Step (PLAN §10) | State 13.11. | What it blocks | Where the answer goes |
|---|---|---|---|---|
| 1 | **The name and the domains** (§10 step 1): "Na Terenu" in TMview, the stores, the handles; the domain | **the domain DONE 9.12.**: `naterenu.app` (Namecheap, until 9.12.2027), its Route 53 zone answers, every host in the code says it. `naterenu.hr` and `.eu` were still free that day, `.com` is somebody else's. The name check: not started | the name check: the printed claim letters (the app host `app.naterenu.app` is printed on them) | `api/src/configs/hosts.ts`, the front ends' `configEnv.{dev,prod}.ts`, `app/src/naTerenuWeb/src/site.ts` (`ORDERTODO.md` §1, §6) |
| 2 | **Our company form and OIB** (§10 step 7, question 24) | not decided (`staronaut/COMPANY-FORM.md`) | the DPA (our name and OIB are in it), the terms and privacy texts | `docs/legal/DPA-nacrt.md`, the site's `web.*` legal texts |
| 3 | **The lawyer** (§10 step 3): (a) the **DPA** (`docs/legal/DPA-nacrt.md`: 45 places to fill, 8 marked for the lawyer); (b) the consent texts for children and who signs at 16–17; (c) terms, privacy, cookies; (d) the members' view of the list; (e) the chat's 90-day copy; (f) health and criminal-record data: dates only, the basis; (g) **retention** (nothing is deleted automatically until then); (h) the form's logged-in confirmation as a "written" signature for an under-14 | not contacted | **(a) signed with the pilot club before it goes active** (our admin cannot approve a club without it); the rest replaces drafts | (a) `docs/legal/`, (b) `api/src/common/legal/consentTexts.ts`, (c) the site's locales; the open lawyer questions per task: `ORDERTODO.md` §10, §12, §13, §20, §22, §23, §26, §27, §28 |
| 4 | **A pilot club** (§10 step 2, question 14): a plain-case udruga, 100–300 members, youth groups; its statute, **its members' Excel as it is**, its fee rules, its board, **its accountant** | not found | the real import, the real statement, the accountant's answers | — |
| 5 | **The accountant** (§10 step 4): `docs/ACCOUNTANT-questions.md` (Croatian, ready to send): the books' columns and header, uplatnica / isplatnica and the cash confirmation, the expense types, transfers, članarina or service (question 15); **since task 71 section H, court rental** (members' and guests' court fees, whether renting courts to guests is gospodarska djelatnost for profit tax, whether a guest paying cash needs an invoice or a fiscal receipt); **since task 72 question 21 also asks about private lessons and packs** (the income type `training`, an invoice, a pack not used up); **since task 77 section I, credits** (a refund as an expense or less income, the isplatnica as its document, a transfer between siblings, one entry for a family payment, a credit of a member who left) | not sent | the books lose "NACRT"; the cash documents' form; for a racket club, the court fees' and the lessons' income type and the fiscal notice's words | `api/src/modules/core/books/definitions/`, `api/mysql/defaultData/treasuryTypes.sql` (the `court` and `refund` rows), our admin's Sustav › Knjige (`ORDERTODO.md` §24, §25, §62, §63, §67) |
| 6 | **A bank statement sample** (§10 step 5): one camt.053 and one CSV from the pilot club's bank, names blacked out | not asked | the first real import may fail on an unseen format | `api/src/modules/core/statements/` (`CSV_SYNONYMS`; `ORDERTODO.md` §16) |
| 7 | **The RNO register file** (§10 step 6): download the public CSV, read the terms of reuse | not done (a made-up sample is loaded) | the lookup by OIB finds real clubs | our admin's console › RNO registar (upload); `rnoCsv.ts` `HEADERS` if the header differs (`ORDERTODO.md` §9) |
| 8 | **AWS** (§10 step 13): SES for the domain + **production access** (slips go to any parent), the two buckets and IAM users, the uptime check | **done 18.12.** (SES for the domain, both buckets and IAM users, both SMTP credentials, each checked) **but production access** (asked about a day before prod, B3) **and the uptime check** (§7, after the deploy) | the server | RUNBOOK §2, §7 |
| 9 | **The server** (§10 step 15) | **started 18.12.**: RUNBOOK §0–§4 done and §5 for dev (0.0.1 live on api.dev.naterenu.app); prod (after `t3.medium`), §6, §7 not yet | everything the club does | part B below |
| 10 | **Liability insurance** (§10 step 17, question 28) | not done | go-live | — |
| 11 | **Porezna's opinion** through the accountant (§10 step 9: training fees, invoices) | not sent | nothing in the code (texts only) | `ORDERTODO.md` §14 |
| 12 | **AZOP** (§10 step 12): may a processor keep criminal-record dates for a club | not sent | nothing (helps question 17) | `ORDERTODO.md` §23 |
| 13 | **PORTS.txt** (§10 step 16): mark the naTerenu rows built | yours (`ORDERTODO.md` §3) | nothing | `~/_mycode/_docs/PORTS.txt` |
| 14 | **Apple and Google** (§10 step 14): the bundle id `com.staronaut.naterenu` (`.dev`; decided, PLAN §8 decision 13, task 34), `eas init` under the Expo team `staronauts-team` (one EAS project per environment, dev first: the id into `app.config.js` `EAS_PROJECTS`; task 28 made the store builds ready for EAS Update), APNs, the SHA-256 for universal links (the Team ID NXRVYNS26A is in `appLinks.json` since 9.12.), Play account | **the dev EAS project DONE 11.12.** (`@staronauts-team/naterenu-app-dev`, its id in `app.config.js`); **iOS for Na Terenu Dev DONE 17.12.**: the build credentials (the team's distribution certificate), the push key `JD98M396U4`, the App Store Connect record (Apple ID 6848823202 in `eas.json` and `app.config.js`); **the first build DONE 18.12.**: Na Terenu Dev 0.0.1 (3) on TestFlight, checked on the phone; **Google Play deferred: Apple only for now** (owner, 17.12.); the prod side not done; after the pilot is fine (web first) | the store apps, push and over-the-air fixes on phones from the stores | `app/src/naTerenuWeb/appLinks.json`, `app.config.js`, `PUBLISHNEWdev.md` C (`ORDERTODO.md` §7, §8, §30, §35) |
| — | Not for the pilot: payment providers (§10 step 8, Phase 2), HNS / COMET (10), the Ministry / NISuS (11), the trademark (18) | | | |

## B. The server: `api/docs/RUNBOOK-environments.md`, once A1 and A8 are there

Each round is a block to paste with its prompts answered in advance, and ends with a read-only check and the table of
what each line should show.

1. **§0** the read-only check: `pm2 ls` — **5191 and 5192 free**, no `naTerenuApiDev` / `naTerenuApiProd` yet; memory for two more APIs (else resize the box first). **Done 18.12.**: ports free, no home, versions fine, disk 8.5 GB free; **477 MB available** (four dev APIs already on the box, swap 434 MB used): Na Terenu's API is ~150 MB (measured on the Mac), so **dev fits, prod does not: resize to `t3.medium` before prod**. The box's libcurl had no smtps (the uptime script's
   mail): swapped to the full one 18.12. (RUNBOOK §0).
2. **§1** the Route 53 zone; the registrar's name servers. **Done 9.12.** (`naterenu.app`).
3. **§2** SES (identity, DKIM, MAIL FROM, DMARC, **production access**, SMTP credentials); the buckets; the two IAM users. **Done 18.12.** (checked: identity `True SUCCESS SUCCESS`, both buckets, both users, the two MX records; `to-s3` takes every verified domain), but production access (below). 18.12.: the account is in the SES sandbox (`False None`, never asked; your 8.11. choice: sandbox until production). **Ask for production access once https://naterenu.app answers (after §5), about a day before prod**; dev tests with addresses verified in SES. **`info@` and `support@naterenu.app` are inboxes in myMails** (not `podrska@`; the API's Reply-To too) (owner, 18.12.; RUNBOOK §2d: the receipt rule `to-s3`, the apex MX, myMails' `MAIL_DOMAINS`).
4. **§3** the two homes and their `.env` (database passwords generated into them, `UPTIME_MAIL_TO`), the two databases
   and users. **Done 18.12.**: both users log in to their own database; the keys made in CloudShell went in by one printed
   line, never copied by hand (the API users' first keys were lost, so new ones were made and the old ones deleted); checked:
   each key is its own user's, reads its own bucket and NOT the other's; both SMTP credentials sent a real mail to
   `info@naterenu.app` (`UPTIME_MAIL_TO`). **The field-encryption key**: made by `bin/ensureSecrets.sh` in §5, **copied into your password manager
   right after prod's first run** — losing it loses every OIB and chat text (§3 "The field-encryption key").
5. **§4** the A records, the eight vhosts (`AllowOverride All`, the SPA fallback in each bundle's `.htaccess`, the API
   proxied to 127.0.0.1:5191 / 5192 with WebSockets), certbot for the nine names. **Done 18.12.**: the nine names on
   63.185.243.214, each host on 443 and 80 (80 redirects), one certificate until 18.3.2027 (renewed by the box's cron; the
   dry run passed), the sites `403` (empty) and the APIs `503` (not deployed), no secret link in the access log.
6. **§5** the first deploy to **dev** (`bin/exportVersionToAWSgen.sh`; the four archives then, five since task 76: API, the
   consoles, site, the app's web build; pm2 `naTerenuApiDev`), the first admin; then **prod** (pm2 `naTerenuApiProd`). **Dev done 18.12.**: 0.0.1 on
   https://api.dev.naterenu.app, DB version 20, round 5's check passed (155 MB, 358 MB left: prod waits for `t3.medium`). The
   first try stopped at the procedures: MySQL 8.4 refuses an emoji even in a proc's comment (ERROR 4089); fixed in the repo
   with `api/src/common/database/sqlCharset.spec.ts`, and the two comments made the same on the box. The daily job runs inside the API (§5 "The daily job"): `JOBS` must not be 0.
   **Since task 75 (23.12.) the console is two builds**: the board's on `klub.dev.naterenu.app` / `klub.naterenu.app`, ours on
   `admin.…`. **Task 76 (23.12.) wrote the server's side, not carried out**: the `klub_` archive (`exportSrvToAWSgen.sh --klub`,
   the fifth of `exportVersionToAWSgen.sh`), `deploySrvVersion.sh --klub`, and **RUNBOOK §4b "Adding klub to a running box"**, in
   this order: the two A records, the two vhosts, the certificate expanded to eleven names (the nine kept), klub's first dev
   deploy, then the release (the API with klub's CORS and links, both consoles, the site with "Prijava za upravu kluba", the web
   app), the read-only check, last the phone's update. Until then the board keeps working at `admin.dev.naterenu.app` with
   0.0.2 as deployed. Prod: its klub vhost and certificate come with §4b, its first klub deploy with prod's §5.
7. **§6** cron: hourly dumps, nightly log cleaning, the daily dumps to S3; **restore one into the scratch schema once**
   (§6 "Restoring one"). **Dev done 18.12.** (4 cron lines with the uptime check; the first dump restored by `--verify` and in
   the S3 bucket); prod's lines come with prod.
8. **§7** the uptime checks: Route 53 + the CloudWatch alarm (the box from outside) and `bin/uptimeCheck.sh` in cron (it
   mails once when the health check fails, once when it is back); test both mails.
9. On **dev**: the hand rehearsal yourself, once (`docs/REHEARSAL.md`, "Proba s upravom kluba").

## C. The open questions (PLAN §9) that still need your answer

None stopped a build task: each was built on the plan's recommendation (and the defaults each task listed in
`ORDERTODO.md`). These are the ones to settle **before the pilot**, because changing them afterwards costs more:

| Q | What | Built as | Why now |
|---|---|---|---|
| 21 | **The reference** `HR01 <member>-<YYYYMM>-<plan><K>` | the recommendation | printed slips must stay valid: decide before the first slip goes to a parent (`ORDERTODO.md` §14) |
| 24 | **Who we are on the DPA** (company form, OIB) | placeholders | every club signs again if it changes (A2) |
| 14 | **The pilot club** (plain case) | the plain case works fully; others get the fiscal notice | A4 |
| 19 | **Retention** (members who left, a club that left, the sensitive-data log) | nothing is deleted automatically; the club's export at exit | the lawyer (A3 g); the DPA's [rok] places |
| 4 | **The business model**: everything free until the paid launch; **the pilot free for its first year under a written agreement** | `beta_all_free` on; since task 84 the subscription is built and switched off (PLAN §4.29): mark the pilot in our admin › Pretplate with its last free day | the pilot agreement is a document to write with the DPA; the prices and our IBAN only before the first paying club |
| 20 | **First release: the web build first** | the build supports both | decides whether A14 waits |
| 22 | **The reminder steps** (3 days before, 7 and 21 after, monthly; no reminder after a 10-day-old statement) and their **texts** (drafts) | the recommendation | the pilot's parents read them (`ORDERTODO.md` §17) |
| 28 | **Liability insurance** | — | A10 |
| 9, 10, 11, 12, 16, 17, 27 | helpers' rights; the rule at 18; the members' view of the list; the chat's details; medical and criminal-record data; polls | the recommendations | the lawyer confirms (A3); each is cheap to change later |
| 15 | training fees: članarina or a service | the club picks the income type per plan; no invoice | the accountant (A5) |

## D. Built on a sample or a draft

| What | Built on | The real thing goes |
|---|---|---|
| **The RNO register** (task 07) | `api/docs/samples/rno-sample.csv`, **made up** (16 rows); the real file's header never seen | our admin uploads the Ministry's CSV in the console; a new header = `rnoCsv.ts` `HEADERS` |
| **The members' Excel** (task 09) | `api/docs/samples/clanovi-primjer.xlsx` / `.csv`, **made up** | the pilot's file through Članovi › Uvoz; a new header = one word in `importColumns.ts` `SYNONYMS` |
| **Bank statements** (task 14) | `api/docs/samples/izvadak-primjer.xml` (camt.053) / `.csv`, **hand-made** | the pilot's bank's files; a new CSV header = `CSV_SYNONYMS` (or confirmed once in the console) |
| **The books' columns** (task 23) | PNR čl. 54's minimum, read from the official text | the accountant confirms → our admin's Sustav › Knjige; "NACRT" on every page until then |
| **The treasury's expense types** (task 22) | a draft list | `api/mysql/defaultData/treasuryTypes.sql` (the accountant's answer) |
| **The cash documents** (uplatnica, isplatnica, potvrda o uplati) | our draft forms, "NACRT" | the accountant |
| **The legal texts** | drafts marked "Nacrt": terms, privacy, cookies and the DPA's public summary (the site), the consent texts (`consentTexts.ts`, `CONSENT_TEXTS_DRAFT`), **the DPA** (`docs/legal/DPA-nacrt.md`) | the lawyer; then remove `draft`, bump the versions together (`app/bin/CheckLegalVersions.sh` holds them: the DPA's version = the `/dpa` summary's) |
| **The messages' texts** | drafts: reminders (`DUNNING_TEXTS`), medical and criminal-record reminders, event notices, the concern form | you read them (`ORDERTODO.md` §17, §18, §22, §23) |
| **The obligations' dates** | the codebook (`obligationRules.ts`); the AED date an estimate (`Confirmed 0`) | the lawyer / accountant (`ORDERTODO.md` §27) |
| **The HUB-3A barcode** | HUB's spec v6 (its worked example byte for byte, its own image module for module) and read back by Apple's Vision | **never scanned by a real banking app** (F1) |
| **Names and ids** | placeholders: the SHA-256 fingerprints (`appLinks.json`; the Team ID is NXRVYNS26A since 9.12., the domain `naterenu.app`), store links, the brand and contact in `site.ts` (the icon is one court of four sports since 22.12., `app/bin/GenerateIcons.swift`) | A1, A14, your real mark |

## E. Known gaps that do not block the pilot

- **No re-encryption script** for a field-key rotation: written when one is first needed (RUNBOOK §3 says what a leaked
  key means until then).
- **Nothing is deleted automatically** (question 19): the members who left, a closed club, the log stay until the lawyer
  sets the periods; then a daily step does it.
- **Attendance offline** is the outbox only (taps kept and resent safely); real offline work is Phase 2.
- **Push on the web** does not exist (the socket covers an open page, mail the rest): parents without the app get mail.
- The demo seed is the laptop's only; dev gets the demo's *shape* typed by hand if you want one (RUNBOOK "What we end up with").

## F. Try by hand (none of this a script can do)

1. **Scan a slip with banking apps** — the most important one: the app's **Uplatnica** ("Plati" until task 58: Početna's
   Za platiti tile, or Izbornik › Članarine i uplate › the member, then the charge; its barcode on the screen, its PDF by
   Podijeli PDF at the bottom) or `/u/<token>`, scanned from the screen and from paper with the apps the pilot's parents
   use (PBZ, Zaba, Erste, OTP, RBA, Addiko, KEKS Pay). Each must fill in the IBAN, the amount, HR01 and the reference, the
   description (`ORDERTODO.md` §15). Possible on the Mac today: `api/bin/e2eTask14demo.sh` / the demo's Uplatnica.
2. **The app on a real phone**: a dev client rebuilt since tasks 10–13 and 28 (expo-camera, expo-clipboard, expo-sharing,
   expo-file-system, expo-updates are native): the claim code's QR, the Uplatnica (its Kopiraj rows, Podijeli PDF), push (a
   cancelled training), the attendance sheet with the network off (Danas' Evidencija tile).
3. **The web build on a phone's browser** (dev): `/k/<slug>/upis` signed out, `/p/<code>`, `/u/<token>`, the get-the-app bar.
4. **A real mail in a real inbox** (dev, SES sandbox: your own verified address): an invitation, a slip with its PDF, a
   reminder — how they look in Gmail and Outlook.
5. **The pilot's real files on dev**: its members' Excel (Uvoz), one real camt.053 and one CSV (Izvadci), the RNO file.
6. **The accountant reads the two books** generated from the dev data.
7. **A claim letter printed** — only once the domain is registered and the app host is live, from prod (RUNBOOK "Never").
8. **The hand rehearsal with the board** (`docs/REHEARSAL.md`), in `setup`, with their own data.

## G. The pilot club goes active (PLAN §3.1, on prod)

1. **The board asks** (§3.1 step 1): the president in the app's web build, by OIB (the RNO file loaded: A7).
2. **Our admin approves** after checking the person in the Registar udruga and with **the signed DPA's PDF** on the
   club's contract record (A3 a).
3. **The board sets the club up in `setup`** — club data and IBAN, the board and the safeguarding contact, the season,
   groups and coaches, the members' import, fee plans and openings, the sign-up form (§3.1 steps 4–9). Nothing reaches a
   parent in `setup`.
4. **The check before parents hear of it** (§3.1 step 10): "what parents will get" opened, the sample slip, the hand
   rehearsal (F8), every ● line of the checklist green.
5. **Go active** (our admin for the pilot, §3.1 step 11): the queued invitations go out by themselves; from then on
   slips, reminders and announcements are sent. The first charge run issued; **one real slip paid by a parent through
   their banking app, then the club's statement imported** — the payment matched with no click.

## H. The first month (PLAN §7 Phase 1 "Done when")

Watch, with the board: members imported and **most claimed by a guardian**; **one charge run issued** with slips;
**two statements** imported with most lines matched without a click; reminders sent to the right people only; the
calendar and attendance used by the coaches every week; the group chats in use; the medical list filled; **the two books
generated and checked by the club's accountant**. Each morning: `GET /api/v1/check` (the last daily step) and the
console's Sustav (jobs, mail log); the uptime mails (B8) say when something stops.
