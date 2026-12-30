# CLAUDE.md

`naTerenu/api` is the NestJS + MySQL (mysql2) backend of **Na Terenu**, on port **5190** in the
`code` profile, **5191** in `dev` and **5192** in `prod` (`httpPort` in `src/configs/configEnv.*.ts`).
The platform is ported from weAndMe (task 02, 2026-11-11), by way of mojaRunda's and iZgrada's
ports: sign-up, login, per-device sessions, consents, mails, push, realtime, alerts, export /
deletion request / erase, audit, flags, maintenance, the version gate, S3, the reminder queue and
the jobs worker. On top of it: **persons and guardian links**, **clubs and roles**, invitations,
the active club, the status guard, the plan gate, the OIB checksum and field encryption. **Task 07
(2026-11-12) added club onboarding**: the RNO register and its lookup, the club request and its
approval, the tax profile's switches, sports / places / the safeguarding contact, the checklist
and "go active" (DB version 2). **Task 08 (2026-11-12) added seasons, groups, members and the
statutory members list** (DB version 3; "Members" below). **Task 09 (2026-11-12) added the import of
members from Excel and CSV** (DB version 4; "Import" below). **Task 10 (2026-11-12) added guardians,
invitations and claims** (DB version 5; "Claims" below). **Task 11 (2026-11-12) added the sign-up form
and consents** (DB version 6; "Sign-up and consents" below). **Task 12 (2026-11-12) added fee plans and charges with HR01
references** (DB version 7; "Fees" below). **Task 13 (2026-11-12) added HUB-3A slips**: the PDF417 barcode, the slip
PDF, the mail with the PDF and the link, "Plati", the slip by link (DB version 8; "Slips" below). **Task 14 (2026-11-12) added bank
statements, matching, payments and cash**: camt.053 and CSV import, one matching proc per line, payments with allocations, the
member's credit, undo, cash with a numbered confirmation (DB version 9; "Statements and matching" below). **Task 15 (2026-11-12) added
reminders and debtors**: the club's steps, the daily step with its stops, pauses, the debtors by role and their Excel (DB version 10;
"Reminders" below). **Task 16 (2026-11-12) added the calendar and RSVP**: events and weekly series in Zagreb's wall-clock time, one occurrence
or "this and the following" changed, cancel with one tap, the clash warning, "Dolazim / Ne dolazim", the hourly RSVP reminders (DB version 11;
"Calendar" below). **Task 17 (2026-11-12) added attendance**: the sheet in two taps, saved per tap and resent safely, the 7-day rule, the
change log, the numbers, the Excel (DB version 12; "Attendance" below). **Task 18 (2026-11-13) added the chat with the ten
safeguarding rules** (Svlačionica: weAndMe's messages on the club's roster, encrypted; DB version 13; "Chat" below). **Task 19
(2026-11-13) added a club's announcements** (audiences, push / mail by each person's switch, important ones always mailed, "seen by",
corrected and withdrawn, never silently; DB version 14; "Announcements" below) **and the contact-details check**
(`bin/CheckMemberResponses.sh`). **Task 20 (2026-11-13) added medical certificates and the sensitive-data log** (intervals per
sport, the grace month, exams by staff and by a guardian, the icons, reminders and the weekly digest, the list; the log WRITTEN BY THE
PROCS; DB version 15; "Sensitive data" below: THE RULE every later task follows). **Task 21 (2026-11-13) added the coach register and
criminal-record certificates** (coach profiles and the four warnings, posebna uvjerenja -- dates and "clear" only --, the child-work ban that takes
a person out of every group with minors and its chats in the same call, the three dated steps, the president's list, the daily step `background`;
DB version 16; "Coaches and criminal-record certificates" below). **Task 22 (2026-11-13) added the treasury (Blagajna)**: the cash box and the bank
accounts with their openings, entries with income / expense types, transfers in neither total, the entries of payments and statement lines made
by the procs, gapless uplatnica / isplatnica numbers with their PDF, storno, month closing, the bill's photo, the accountant's CSV / Excel / ZIP
(DB version 17; "Treasury" below). **Task 23 (2026-11-13) added the books** -- knjiga blagajne and knjiga primitaka i izdataka as PDF and
Excel for a single-entry club, "Nacrt" until our admin records the accountant's confirmation, the checks before printing (no DB version
change; "Books" below). **Task 24 (2026-11-13) added Glas kluba, first step**: polls to an audience -- always advisory, one answer per
account, named or anonymous (no link stored) -- and the register of decisions, numbered per year with no gaps and never edited (DB version
18; "Glas kluba" below). **Task 25 (2026-11-13) added Home, the child's page, Danas and the obligations list**: one call each over the existing
procs (each part through its own access check), and Obveze -- what the law still wants from the club, from its data and the calendar of the law,
filled by the daily step `obligations` (DB version 19; "Home and the obligations list" below). **Task 26 (2026-11-13) added data rights and
the club's exit**: `docs/DATA-rights.md` (every table: what the export gives, what the erase does, why; `bin/CheckDataRights.sh`), the erase case
by case ("Bivši korisnik", messages' text gone with a 90-day copy, consents kept with the signer anonymised), the club's export (one ZIP built by
the jobs worker), closing a club (the president asks, our admin confirms), our admin's read-only support view (DB version 20; "Data rights and
the club's exit" below). **Task 27 (2026-11-13), pilot readiness: THE FIRST VERSION IS BUILT AND NOT DEPLOYED** -- `bin/rehearsal.sh`
walks PLAN §3 and §4 on a fresh database in a throwaway MySQL, `GET /check` says how the database and the daily steps are,
`bin/uptimeCheck.sh` mails when the health check fails, the runbook is revised (no DB version change; "Pilot readiness" below). **Task 69
(2026-12-21), the first of six for racket clubs (69–74): the sports list and what each sport switches on** -- `Sports`, `Sections.SportID`,
the features and the president's switch, the request's sports (DB version 21; "Sports and features" below). **Task 70 (2026-12-21): courts and the booking calendar** -- a place of kind
`court`, its hours in periods, the club's rules, the board's blocks, members' bookings with the court locked against a double booking, the
clash warning's bookings (DB version 22; "Courts and booking" below). **Task 71 (2026-12-21): court prices on the member's account** -- price
rules for members and guests (+ lights), the price worked out in one place and frozen on the booking, a charge per booking or one a month
(income type `court`, its slip and reminders), late cancels and no-shows by the club's rule, the overdue stop (DB version 23; "Court prices"
below). **Task 72 (2026-12-21): private lessons with a coach** -- the coaches the board marks, types with packs, free times that hold a
court, a member's or a full guardian's booking (never a helper; a minor only with a coach with a clear current check), the lesson or the
pack as a charge (income type `training`), Održan / Nije došao, coach hours (DB version 24; "Private lessons" below). **Task 73
(2026-12-22): the ladder and challenges** -- ladders per racket section with their rules, joining at the bottom, a challenge within the
range answered with times, the deadlines by the daily step, the result in tennis sets confirmed in 48 hours or disputed to the board,
the one move rule logged, the board's move by hand, `MatchResults` kept apart for task 74 (DB version 25; "The ladder" below). **Task 74
(2026-12-22): club tournaments** -- events in singles or doubles, entries with the fee as a charge, the draw made in TypeScript and checked
by the proc (seeds and byes, round-robin, groups then knockout), the order of play holding the courts through task 70's blocks, results on
task 73's `MatchResults`, the winner moving on by itself, the draw's and the order's PDFs (DB version 26; "Tournaments" below). **Task 75 (2026-12-23): the clubs' console on its own host** -- `klub` beside `admin` in
`hosts.ts`, CORS, `fixLinks.klubLink` (no DB version change; "The console's two hosts" below). **Task 76 (2026-12-23): klub's
release** -- the `klub_` archive in `bin/exportVersionToAWSgen.sh`, `deploySrvVersion.sh --klub`, the bundle's check, the runbook's
§4b (written, not carried out; "The console's two hosts" below). **Task 77 (2026-12-27): one payment for several children, instalments
and credits** -- a payer's family slip (one HR01 reference for open charges of several members), its line matched and split oldest due
first, charges split into instalments (a payer may ask), credits cancelled into, paid back (cash or a prepared bank order, never sent)
or moved to a sibling with the payer's agreement, family cash in one entry (DB version 27; "Family payments, instalments and credits"
below). **Task 78 (2026-12-27): the membership card, QR check-in and attendance with no signal** -- a card per member (`app` with a
code that changes every 30 s, `print` with a fixed one), the coach's check-in list, a scan as a tap (`Attendance.Via` / `ScanMark`), a
mark that loses to a newer one logged as `lost` (DB version 28; "Membership cards" below). **Task 79 (2026-12-27): team matches** --
a match event's squad (from "Dolazim", the medical block), call, lineup by sport, the taps with undo and no signal, the result by
hand, the report, the season (DB version 29; "Team matches" below). **Task 80 (2026-12-27): votes 1** -- the statute's voting rules
typed by the president and confirmed by another board member, six decision types, a vote called with its roll frozen on the call day,
corrections and objections, a minor's vote by a parent's consent (DB version 30; "Votes" below). **Task 81 (2026-12-27): votes 2** --
the proposals, files, start, end and notice; the ballot with its receipt; a secret vote's box apart from who voted; the hash chain and
`bin/CheckVoteChain.js`; the count after the end; the register's entry; reminders (DB version 31; "Votes" below). **Task 82 (2026-12-27):
votes 3** -- a body's session with its agenda, presence (the card, by hand, online), the quorum live, timed rounds as votes of their own
on phones, by proxy and on paper typed by two people, the tie and no-quorum rules, the minutes signed and locked, the county office's
list (DB version 32; "Votes" below). **Task 83 (2026-12-28): volunteers** -- the board's actions with what the Zakon o
volonterstvu asks of each, sign-ups by members and parents, the age rule in the procs, the criminal-record check for work with
children, the contract's PDF and scan, hours entered by the leader and confirmed by the volunteer, costs through Blagajna, the
confirmation, the yearly report's numbers and its reminder (DB version 33; "Volunteers" below). **Task 84 (2026-12-28): the club's
subscription**, switched off: plans by feature, prices, periods, payments by hand, read-only instead of refused (DB version 34; "The plan
gate" below). The spec is
`../docs/PLAN.md`; what is left before the pilot: `../docs/GO-LIVE.md`.

Swagger: `http://localhost:5190/api/v1/docs` locally; on `dev` behind `DOCS_USER` /
`DOCS_PASSWORD`; off in `prod` (`docsAccess` in `_globals/globals.controller.ts`, every profile run through it by
`configs/configEnv.spec.ts`). Its version, and `GET /health`'s, is `api/package.json`'s, **read at runtime**
(`apiPackageVersion`: one folder up from `_globals/`, then two -- `running/package.json` on the server, `api/package.json` from
`dist/` and in jest; task 30, as weAndMe's): `../bin/syncVersion.js` writes only `"version"` fields, never code.

## Commands

**pnpm only** (`pnpm install`, `pnpm add <pkg>`); never `npm install` / `npm ci`. `npm run` is fine.

```bash
pnpm install
npm run build             # nest build (prebuild: ../bin/syncVersion.js copies APPVERSION.txt into the package.json files; no code)
npm run start:dev         # watch mode, 5190
pnpm test                 # EVERY spec (jest), the 25 *.db.spec.ts each on a throwaway MySQL of its own with the demo ("Tests" below); ~1.5 min; DB_TESTS=0 skips those
npx jest <name>           # one spec (a *.db.spec.ts brings its own throwaway MySQL too); its XXX_DB_SEED=n repeats a random run
npm run build && npm run test:platform   # THE PLATFORM END TO END (task 33): the built API on a throwaway MySQL, nothing sent ("Tests" below); port 5190 free (or API_PORT=5198)

bash bin/ensureSecrets.sh       # the 3 signing secrets + FIELD_ENCRYPTION_KEY into .env (never printed)
bash bin/createDBAndUser.sh     # once: the schema and its user from .env (asks MySQL's root password)
bash bin/createTablesInDB.sh    # DROP everything, rebuild from mysql/tables/, seed (answer YES); loads the demo data
bash bin/saveProceduresInDB.sh  # re-import every proc (after ANY proc edit)
bash bin/seedDemo.sh            # the demo data again (code profile only; prints the passwords once); also adds the demo MEMBERS to an older demo database
bash bin/e2eTask02.sh           # the end-to-end curl run against the running local API (~200 checks)
bash bin/e2eTask03.sh           # what the console does, through the API: clubs, roles, the step-up -- task 32's too: a club created, the status, the plan, a secretary's / treasurer's role (70 checks)
bash bin/e2eTask04.sh           # the site's pages in headless Chrome: routes, the invitations, verify, new password (54 checks; needs the site's preview on 4974)
bash bin/e2eTask05.sh           # the app in headless Chrome: "Moja djeca", the two levels, "Klub" mode, the active club, push (35 checks; needs the app's `npm run web` on 8095, or APP=http://localhost:4975 for the built app)
bash bin/e2eTask06.sh           # the app's WEB BUILD in headless Chrome: routes, sign-in and back, the form's text kept, back button, the bar (35 checks; needs the preview on 4975 and the site on 5974)
bash bin/e2eTask07.sh           # club onboarding through the API: register, lookup, request, approval (behind the step-up), checklist, the safeguarding contact (the step-up), go active (100 checks)
bash bin/e2eTask07ui.sh         # the same in headless Chrome: the app's /prijava-kluba, the console's screens (21 checks; needs 4973 and 4976 code builds -- our admin on admin, the president on klub, task 75 --, 4974, 4975)
bash bin/e2eTask08.sh           # seasons, groups, members, who sees what, the members list, "Nova sezona" (157 checks; files in /tmp/nt08-e2e)
bash bin/e2eTask09.sh           # the import: upload, guessing, the dry run's counts, apply, again = nothing, the log, the prune (88 checks; files in /tmp/nt09-e2e)
bash bin/e2eTask09ui.sh         # the console's Članovi -> Uvoz in headless Chrome (11 checks; needs the clubs' console's code build on 4976: `npm run build:klub:code`, task 75)
bash bin/e2eTask10.sh           # claims: the batch (prepared in setup), the mailed link, an existing account, the father, a letter's code, the throttle, payers, corrections, the rule at 18 (168 checks; spends 7 of this address's 20 wrong codes an hour; the letters in /tmp/nt10-e2e)
bash bin/e2eTask11.sh           # the sign-up form and consents through the API: the form, the public page, a request, approval, revoking, a helper refused (161 checks; files in /tmp/nt11-e2e)
bash bin/e2eTask11ui.sh         # the same in headless Chrome over the site, the console and the app's web build (23 checks; needs 4976 code build, 4974, 4975)
bash bin/e2eTask12.sh           # fee plans and charges through the API: plans, a sibling discount, an exemption, the draft, issue, again = nothing, who sees what, cancel + audit, openings, the daily step (153 checks; needs dist/; files in /tmp/nt12-e2e)
bash bin/e2eTask12ui.sh         # the same in headless Chrome over the console and the app's web build (15 checks; needs 4976 code build, 4975)
bash bin/e2eTask13.sh           # slips through the API: setup = none + the sample, the account, "Pošaljite neposlane", the mail (PDF + link), Plati, the link, the token's life, a run, no account, the batch (101 checks; macOS: decodes the PDFs with Vision)
bash bin/e2eTask13ui.sh         # the same in headless Chrome: /u/<token> cold, cancelled, replaced; Plati in the app's web build; the console's Uplatnice (10 checks; 4974, 4975, 4976 code builds)
bash bin/e2eTask14.sh           # statements through the API on a throw-away club: exact = paid with no click, every suggestion's why, the same file again, accept -> the hint on the next CSV (its columns asked once), not a fee, undo, rematch, cash + its PDF and mail, who is refused, an external entity (63 checks)
bash bin/e2eTask14ui.sh         # the same in headless Chrome: the console's import (the file picked in the page), accept, not a fee, cash on the card, Uplate; the app's Članarine and "Naplati gotovinu" (8 checks; 4976 code build, 4975)
bash bin/e2eTask15.sh           # reminders through the API, THE JOB'S DAY AS A PARAMETER (AsOf = today + 5 .. + 8; it deletes what those future days left on other clubs): each step once, the payers, the language, the stops (statement marked old, setup, a pause), debtors per role, the Excel's "=" escaped (58 checks; run it as `JOBS=0 bash bin/withLocalServers.sh -- …`)
bash bin/e2eTask15ui.sh         # the same in headless Chrome: Dužnici, a pause set in the page, Danas, Poslano, the club's text, the stop; the app's Klub › Dužnici, the mother's alert (9 checks; 4976 code build, 4975)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask16.sh   # the calendar through the API: a weekly series, the mother and the GRANDMOTHER answer, who may not (403), the clash, cancel = alerts to the right adults + a push record + mails to those without the app, "this and the following", two clubs in Raspored, setup, a member who left, the RSVP reminders (the feeder as of an instant, the queue's worker), the export (79 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask16ui.sh   # the same in headless Chrome: Raspored (the mother, the grandmother), Početna, Danas + the list + cancel, the form with a clash, the roster's icon, the console's Kalendar per place (12 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask17.sh   # attendance through the API: the sheet, two taps, the same taps again (same / stale), an offline batch twice, a guest, the coaches, who reads (403s), the team manager's switch, the 7-day rule and the secretary's correction, tomorrow / cancelled, the numbers with excused and a guest, a player's numbers (the mother, not another child, a helper, setup), the Excel (a real .xlsx, audited), "this and the following" carries the sheets, no delete (77 checks; files in /tmp/nt17-e2e)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask17ui.sh   # the same in headless Chrome: Danas -> the sheet -> two taps; the NETWORK OFF in the browser, a tap, "Nije poslano", back on -> sent once; ☰ › Evidencija; the mother's Dolasci; the console's Evidencija dolazaka with a correction and the Excel (10 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask18.sh   # the chat through the API on a throw-away club: the roster (not the grandmother), messages / reply / reaction / poll / read / mute / delete, the body ciphertext, each rule (1 refused + the three-way, 2 auto guardians, 4, 6 photos refused, 7 + 8 report and the kept copy behind a logged reason, 9 no back door, 10 a concern), the roster following join / move / leave / a father added / a link ended, setup, the export (118 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --srv -- bash bin/e2eTask18ui.sh   # the same in headless Chrome, a fresh browser per person: the mother's U11, the grandmother's nothing, the coach's refused private chat -> three-way, the added father, a photo refused, the safeguarding contact's report + kept copy, our admin's counts (15 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask19.sh   # announcements through the API on a throw-away club: setup = nothing (the preview says so before a file is stored), the picker per role, the secretary to U11's guardians with a PDF -> THE MAIL LOG has U11's receivers (the grandmother, the club's typed contact) and not U13's, the mother opens it -> "seen by", who may write to whom (403s), the mail switch vs an important one, corrected (the mark, the old text, who is told), withdrawn (74 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask19ui.sh   # the same in headless Chrome: the console's Nova obavijest -> Tko je pročitao, the mother's Poruke › Obavijesti, the coach's picker, Početna's important one (8 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask20.sh   # medical certificates and the sensitive-data log through the API on a throw-away club: the interval (12 / 24 / the club's shorter), "fit until" shortened (never longer), a new member's month, the secretary records + the coach's roster icon, both looks logged with the role and the app, the treasurer / team manager / other coach / GRANDMOTHER get nothing, the mother's entry "unio roditelj" until confirmed (nothing of hers logged), "who looked at mine", the RSVP list / sheet, the list + Excel (export logged, audited), the president's log, our admin's counts, the daily step (d30, the digest, once, nothing in setup), the exports, A PROC BROKEN ON PURPOSE fails the check (99 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask20ui.sh   # the same in headless Chrome: the console's Uprava (list, a member's panel, an exam recorded), the president's Evidencija uvida, the coach's 🩺 on the roster, the mother's page ("unio roditelj", "Tko je gledao"), the grandmother's nothing (10 checks)
bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask70.sh   # courts and booking on the demo's TK Primjer, ON A THROWAWAY DATABASE ONLY (it refuses without SCRATCH_SEED): an adult member books Teren 1 tomorrow 18-19, the same hour refused to the next person (118058; off the grid 118053), U10's series on Teren 2 takes its hours (118059), the coach's event over the bookings lists them (bookingClashes), NK Primjer has no Tereni anywhere (118036) (24 checks)
bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask71.sh   # court prices on TK Primjer, ON A THROWAWAY DATABASE ONLY (SCRATCH_SEED; gives the club a bank account by SQL): the president's rules (118078 names the rule met), per booking a member with a guest 12 EUR (the app's twin over the day sheet agrees) with its reference and slip, in time = the charge goes, late (48 h; 118066 to the member) = it stays, a no-show's fee, MONTHLY last month's two bookings -> one charge "Tereni, <mjesec>: 2 h" with its slip, twice = once, the overdue stop (118080) (54 checks)
bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask72.sh   # private lessons on TK Primjer, ON A THROWAWAY DATABASE ONLY (SCRATCH_SEED; records Toni's check, moves a lesson into the past by SQL): the president marks Toni, his type and a pack of 5, Tuesdays 17-18 on Teren 3 for four weeks, Teren 3 then busy for everybody (118083), Mia refused while Toni has no check (118094, no reason named), the check recorded, the mother books from a new pack of 5 -> 4 left (one training charge), the grandmother refused (118103), Održan, the pack shows 4, the medical look logged, the coach hours and the CSV (34 checks)
bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask73.sh   # the ladder on TK Primjer, ON A THROWAWAY DATABASE ONLY (SCRATCH_SEED): the demo's ladder of six, the 5th (Boris) challenges the 3rd (Tea) -> ladder_challenged, Prihvaćam with two times, a court booked from the challenge with both players (Rezerviraj teren), 6:4 6:3 entered and confirmed -> Boris 3rd, Tea and Petar down one, every move logged, the safe days (118115), a hand move audited, no conversation (36 checks)
bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask74.sh   # tournaments on TK Primjer, ON A THROWAWAY DATABASE ONLY (SCRATCH_SEED): an event, 6 entries and 2 seeds, the seeds get the byes, the first round on Teren 1 and 2 on Saturday at 9 holds them (a booking in the way offered and cancelled), confirmed results fill the semi-finals, the draw PDF opens (52 checks)
bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask75ui.sh   # task 75's two consoles in headless Chrome, ON A THROWAWAY DATABASE ONLY (it refuses without SCRATCH_SEED; makes a team manager and our admin on TK Primjer's board by SQL): the logins (HR, EN, the tab's title), every cell of "who gets in" on klub (4976) and admin (4973), each refused session revoked (UserSessions), the treasurer's Članarine and Blagajna, an old admin /club/members?q=Horvat and /app-only on klub, a board's stored session signed out on admin, our admin's club and support view (in AdminActions) (36 checks)
npx jest votes2        # task 81: votes2.spec (the chain finds every change, the counts, the procs read: one chain writer, a box naming nobody, no ballot in a log) and votes2.db.spec (two taps at once, the last second, a member who left, tampered rows, the whole database searched for a person next to a secret choice)
node bin/CheckVoteChain.js <VoteID> | --all [--expect <hash>] [--json]   # task 81: a vote's hash chain from start to end against the tables (exit 0 clean, 1 findings); on the box `node running/bin/CheckVoteChain.js --all`
npx jest assemblies    # task 82: assemblies.spec (the tie, the paper's totals, the filings, the draft, the session's notice, the procs read: the desk, ClubWriteCheck, one vote per member per item) and assemblies.db.spec (the call, the officers, presence and proxies, a public and a secret round, a proxy withdrawn, no quorum and the postponement, the minutes and the lock, the member's side, every chain clean)
npx jest volunteers    # task 83: volunteers.spec (the age rule, the hours, the contract's reasons, the report's counting, the procs read: role -> ClubWriteCheck, the one writers, the transform = tables) and volunteers.db.spec (the age rule through the proc on random cases, consent, the check for work with children, hours and their answers, costs in Blagajna, a confirmation, the report, the reminder once, a ban taking a volunteer off)
npx jest votes         # task 80: votes.spec (the rules, the notice, the procs read: role -> ClubWriteCheck, the one writers, the transform = tables) and votes.db.spec (the demo, the statute's confirmation, VoteRollFill = rollEntry on random members, the freeze, corrections and objections, the member's side, a body's consultation)
npx jest ladder        # task 73: ladder.spec (the rules, the score's twin, the procs read: role -> ClubWriteCheck -> feature, the one place writer, no chat proc, the transform = tables, the step's instant) and ladder.db.spec (the range, the deadlines over two runs, the safe days, the move rule on random ladders, MatchScoreCheck on random scores, a dispute, the hand move audited, who sees a ladder, a minor's guardians, no conversation, an erased player)
npx jest tournaments   # task 74: tournaments.spec (the draw's rules for every field and number of seeds, the groups, the tables, the procs read: role -> ClubWriteCheck -> feature, one place each, the transform = tables) and tournaments.db.spec (entries, partners, seeds, the task's draw, the order of play against bookings / events / blocks, results filling the bracket, a dispute, groups into a knockout, every field 2-64 through the proc, an erased player)
npx jest lessons       # task 72: lessons.spec (the twins, the procs read: role -> ClubWriteCheck -> feature, one insert of a charge, a slot holding its court, the transform = tables) and lessons.db.spec (the minors' rule, a guardian / a helper, packs, the money, every guardian on a message, the task's story)
npx jest courtPrices   # task 71: courtPrices.spec (the twin's cases, the procs read: one insert, the order of checks, the transform = tables) and courtPrices.db.spec (CourtPriceFill against courtPrice on random rules and asks, overlap refused, both billings over two runs, cancel in time / late / waived, no-show, the stop; fixed seeds, so a failure repeats)
bash bin/CheckSensitiveProcs.sh  # THE SENSITIVE-DATA CHECK (also run by medical.spec.ts): a proc touching MedicalChecks / BackgroundChecks / ChildWorkBans must call SensitiveAccessLogAdd, or say why not (`-- sensitive-source:` / `-- sensitive-exempt:` + a reason); our admin's / the accountant's procs never touch them; the log is append-only; the three tables have no free-text column (names only)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask21.sh   # the coach register and criminal-record certificates through the API on a throw-away club: a level 1 coach alone on U11 warned (and the other three warnings; they block nothing), the coach's proposal accepted, the secretary "not found" (117891) until the switch (behind the step-up), the president's check after the step-up (46901 without), the refusals, a volunteer added, A BAN (out of U11 / U13 and their chats in the same call, the three dates, 117895 to put him back), "who looked at mine", the daily step (counts only, once, a step's day), the lift, our admin nothing, the exports (111 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask21ui.sh   # the same in headless Chrome: the console's Treneri (the warning, the panel), Posebna uvjerenja (the secretary's "Nije pronađeno"; the president's check through the password prompt), Evidencija uvida; the app's Moj profil trenera (a proposal) and Posebno uvjerenje (who looked) (11 checks)
npx jest background.db   # ClubMinorGroupsFill / CoachWarningsFill / BackgroundStatusFill against their twins on random groups, rosters, profiles and checks; the ban's net and 117895; BackgroundAccess with the switch; person subjects in the log (one rolled-back transaction; BACKGROUND_DB_SEED=n repeats)
npx jest medical.db   # MedicalStatusFill against medicalStatus on random members and boundary days; who sees the roster / a member / the list and the log row of each (one rolled-back transaction; MEDICAL_DB_SEED=n repeats)
bash bin/withLocalServers.sh -- bash bin/CheckMemberResponses.sh   # THE CONTACT-DETAILS CHECK: every member-facing GET route as 9 demo personas with every demo id; fails on another person's e-mail / phone / address / OIB (JSON, text, PDF text, Excel); --as <email> = a control run (the secretary's must report findings); --persona, --route, --verbose, --dump <dir>
npx jest announcements.db   # ClubAnnouncementAudienceFill against resolveAudience on 120 random audiences with random switches; the write check for every writer and group (rolled back; ANNOUNCEMENTS_DB_SEED=n repeats)
npx jest chat.db   # ChatRosterSync against rosterWant / autoGuardians on random rosters (CHAT_DB_SEED=n repeats), join / move / leave / new / an ended link, rules 1, 2, 9 in SQL, the body ciphertext (one rolled-back transaction)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask22.sh   # the treasury through the API on a throw-away club (+ the DEMO's matched lines and cash payments have their entries): who (403s), the cash box's opening, A CASH BILL WITH A PHOTO = isplatnica 1 + its PDF (read back: "ISPLATNICA", "I-1/<year>", NACRT, č ć đ š ž), the OIB encrypted, the below-zero warning, A STORNO KEEPS BOTH ROWS, a statement (the exact reference -> the plan's type; outgoing = a suggestion typed; a grant; a deposit linked, not typed twice; undo = storno), transfers in neither total, the running balance, CLOSING LAST MONTH REFUSES AN EDIT, CSV / Excel / THE ZIP WITH THE ATTACHMENTS, audits (75 checks; files in /tmp/nt22-e2e)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask22ui.sh   # the same in headless Chrome: the console's Blagajna (Novi unos with the photo -> I-1, the list's running balance, closing's check, the export buttons, the fiscal notice), the secretary's menu, the app's Klub › Blagajna (a quick expense -> I-2) (9 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask23.sh   # the books through the API on a throw-away club: who (403s), the period (117952), 44 cash entries + a deposit + a storno pair -> the preview's sums = the entries' = Blagajna's closing; the checks; both books as PDF (header, NACRT on every page, č ć đ š ž, page 2's "Donos" = page 1's "Prijenos", totals) and Excel (THE SAME TOTALS); our admin's confirmation (step-up; put back); a double-entry club -> 117951 + the export; THE DEMO's two books (an e2e account made NK Primjer's treasurer by SQL for the run, removed after) (85 checks; files in /tmp/nt23-e2e)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask23ui.sh   # the same in headless Chrome: Blagajna › Knjige (the checks, NACRT, the closing, a PDF downloaded and audited), a double-entry club's export, our admin's Sustav panel (7 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask24.sh   # Glas kluba through the API on a throw-away club: setup = no poll (117009), the secretary asks the club (named, results after closing) -> the alert starts with the advisory notice, THE MOTHER OF TWO IS ONE RECIPIENT and answers ONCE (again 117969), the grandmother nothing (117966), results hidden until closed, who asks whom (117961 / 117962), the Excel (the notice, sheet 2 named), an anonymous poll (no PollAnswers row, no names); the president enters 1/<year> WITH A PDF, members read it, the board-only 2/<year> they do not, AN EDIT IS REFUSED (117979, audited), 3/<year> corrects 1 and THE TWO LINK BOTH WAYS, a second replacement 117981, a scan added later, the register as PDF (read back) / Excel, the mother's export (90 checks; files in /tmp/nt24-e2e)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask24ui.sh   # the same in headless Chrome: the console's Nova anketa (the count: the mother once, pratnja left out) -> the poll's page; the mother's Početna + Poruke › Ankete -> answer once; the console's results + names -> close; the mother's results; Nova odluka with the poll and a PDF -> 1/<year> -> Ispravite -> 2/<year>; the mother's ☰ › Odluke "zamijenjena odlukom 2/<year>" (10 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask25.sh   # Home / the child's page / Danas on the DEMO (tokens MINTED with the code profile's JWT_SECRET: the mother's Home = Luka's training + an open fee + his certificate running out; the grandmother's the training only) and Obveze on a throw-away club: the president's list (the expired certificate, the look LOGGED), the secretary no criminal-record line, the treasurer the money's, after an ADDRESS CHANGE the two register duties (their days from obligationRules), decisions and refusals (117993 / 117995 / 117994 / 117992), audited, "Osvježite" twice = nothing, the daily step, setup = nothing, the exports (84 checks)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --app --klub -- bash bin/e2eTask25ui.sh   # the same in headless Chrome: the mother's Početna and Luka's page, the grandmother's, Danas' cards -> ☰ › Obveze, the console's Pregled and Obveze (the secretary, the treasurer's own item), a dismissal with a note (11 checks)
npx jest obligations.db   # ObligationsFill on throw-away clubs in ONE rolled-back transaction: HrWorkdayShift = workdayShift (~500 days), EACH DATA CONDITION, two runs idempotent, resolve / reopen / a done row kept, the registers after ClubUpdate / ClubRoleAdd, the calendar on chosen days per legal form, who sees what, the log, the refusals (OBLIGATIONS_DB_SEED=n repeats)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/e2eTask26.sh   # data rights and the club's exit through the API: the demo mother's export (Luka's consents, charges, payments, RSVPs, messages, announcements, polls, "who looked"); a throw-away club's erase cases (the father -> Luka keeps the mother, the consents "Bivši korisnik"; a parent alone -> "not claimed", the list unchanged; the coach -> the text gone, the 90-day copy, his record kept; the treasurer, the secretary; the last president 115647); the club's ZIP opened and read (and with the sensitive data: logged); the demo club's ZIP; closing (46901, 118015, closed, 117003, the mother lost it, nothing queued); the support view in the audit (86 checks; files in /tmp/nt26-e2e)
PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh --srv --klub -- bash bin/e2eTask26ui.sh   # the same in headless Chrome: Postavke kluba › Izvoz i zatvaranje (the export -> Spreman -> Preuzmite, audited), the closing asked (the name typed, the password), our admin's confirmation, the support view (no OIB, the chat as counts; in the audit) (13 checks)
npx jest dataRights.db   # EVERY ERASE CASE ON THE DEMO in one rolled-back transaction (AdminUserErase with _OwnTx 0): the father, Nika's mother, the treasurer, the coach, the secretary, the last president; the mother's export; the support view's JSON; ClubExportData with / without the sensitive parts
bash bin/CheckDataRights.sh [--db]   # THE TABLE LIST: every table of mysql/tables/ (and the database's with --db) is a row of docs/DATA-rights.md; every export set it names exists
npx jest home.db   # the REAL HomeService over the procs on the DEMO (read only): each role's Home, a helper's, the child's page both ways, Danas per role
npx jest glas.db   # PollAudienceFill against pollAudience on 60 random audiences (rolled back); on a throw-away club: FIVE PARALLEL ANSWERS of one account -> one counted, the anonymous poll's tables, results after closing, THE COUNTER UNDER PARALLEL INSERTS (five connections, 15 decisions, a refusal and a rollback take no number), two racing corrections -> one, visibility per person against decisionReader (GLAS_DB_SEED=n repeats)
npx jest treasury.db   # the treasury on a throwaway MySQL: THE COUNTER UNDER PARALLEL INSERTS (five connections), storno, the negative-cash warning (its twin agrees), transfers in neither total, the entry made and reversed with a match, the statement's other lines, a closed month, the backfill once
node bin/pdfText.js <file.pdf>  # the text of a PDF we drew, one run per line (follows each run's font to its ToUnicode map)
bash bin/e2eTask14demo.sh       # ONCE on the demo club: the samples imported as its treasurer, the share matched with no click printed, the hint, an undo, cash + PDF
bash bin/withLocalServers.sh [--site] [--app] [--srv] [--klub] [--metro] -- <cmd>   # starts the API from dist/ (and the previews: --srv admin's console on 4973, --klub the clubs' console on 4976 since task 75; --metro = the app's Metro on 8095, task 35), runs <cmd>, STOPS what it started: nothing outlives it; API_PORT=<port> puts the API there instead of 5190 (the e2eTask scripts and the front ends still call 5190)
bash bin/withScratchDb.sh -- <cmd>   # task 35 (myBooks'): <cmd> against a THROWAWAY naTerenu_code with the demo seed in its own mysqld (a free port from 3410, never 3399), DB_HOST / DB_PORT / UPLOADS_DIR / MAIL_SEND=0 PUSH_SEND=0 JOBS=0 / SCRATCH_SEED (this run's demo logins) exported, all deleted after; port 5190 free. With `withLocalServers.sh --metro -- node ../app/bin/webShot.mjs …`: a screen of the app on it (../app/CLAUDE.md "Looking at a screen")
swift bin/decodeSlipPdf.swift <file.pdf> [dpi]   # every PDF417 on every page, read by macOS's PDF renderer + Vision (a decoder that shares no code with ours): JSON lines with the 14 HUB3 fields
npx jest fees.db   # the reference and the amounts, SQL against TypeScript on random input, a run, the daily step (a throwaway MySQL)
npx jest attendance.db   # AttendanceAccessCheck against sheetAccess for every day / role / switch, 400 random taps through AttendanceMarkApply against markOutcome and all of them again, the numbers against countRows (one rolled-back transaction; ATTENDANCE_DB_SEED=n repeats a run)
npx jest calendar.db   # EventOccurrencesFill against expandOccurrences on random series and exceptions across both changes of the clocks, the clash, the reminders' window (one rolled-back transaction; CALENDAR_DB_SEED=n repeats a run)
npx jest dunning.db   # reminders on a throwaway MySQL: the defaults, stepFor() against the SQL at every distance, each stop, once per step over two runs, who receives, the language, steps saved, pauses, debtors' shapes
npx jest statements.db   # matching on a throwaway MySQL: each case, the same file twice, accept + hint, the credit paying the next charge, undo, cash numbers in parallel
node bin/makeStatementSample.js # writes docs/samples/izvadak-primjer.xml (camt.053) and .csv again (HAND-MADE, the demo club's references)
node bin/pdfClaimCodes.js <file.pdf>   # the codes printed in a letters PDF (the e2e run reads the letter as a parent does)
node bin/makeImportSample.js    # writes docs/samples/clanovi-primjer.xlsx and .csv again (the MADE-UP members file)
npx jest members.db   # the member number under parallel inserts, on a throwaway MySQL
npx jest sessions.db   # task 38 ("Sessions" below): the real login, renewal, guard, user routes and club procs on the demo with the token clock moved -- 29 days in, 31 out, the console's 8 h, sign-out, others, the password (this phone stays), a reset, our admin's "everywhere", the erase + restart, A CLUB ROLE TAKEN AWAY ENDS AT ONCE, both fallbacks
npx jest procTransactions   # task 33: NO PROC LEAVEs WITH ITS TRANSACTION OPEN (every file of mysql/proc/, no MySQL), and the two it found proven on a throwaway MySQL
bash bin/CheckErrorCodes.sh; bash bin/CheckEraseCoverage.sh; bash bin/CheckDataRights.sh; bash bin/CheckS3UrlColumns.sh; bash bin/CheckDbTimezones.sh; bash bin/CheckSensitiveProcs.sh
RECORD=1 bash bin/rehearsal.sh  # THE REHEARSAL (task 27): PLAN §3-§4 as one story (NK Proba, R0-R37, 745 checks since task 84, ~20 min) on a FRESH naTerenu_code in ITS OWN MySQL (port 3399; yours and api/uploads/ untouched), the API from dist/ on 5190 (must be free; or API_PORT=5199 beside a running local API) with JOBS=0, mail logged; writes the results into ../docs/REHEARSAL.md
node bin/socketCheck.js http://localhost:5190 auth|query|none [token]   # THE SOCKET'S SIGN-IN from outside (task 32; the rehearsal's R0 / R22): Socket.IO by hand over Node's own WebSocket, prints accepted | refused | error
bash bin/uptimeCheck.sh --dry-run   # the uptime check (task 27; cron on the server, NOT installed): mails UPTIME_MAIL_TO once when the health check failed twice in a row, once when it is back; CHECKS="label=url ..." locally
DRY_RUN=1 bash bin/exportVersionToAWSgen.sh   # build and pack the five archives (API, srv = our admin's console, klub = the clubs' since task 76, site, the app's web build), upload nothing (TARGET=prod too); delete export/*.tar.bz2 after
```

**Configuration comes from `.env`, in every profile** (`.env.example` lists every key -- `FIELD_ENCRYPTION_KEY` as a name
only -- and `configs/configEnv.spec.ts` fails when src/ reads one it does not name): `DB_*`, the
three signing secrets, `FIELD_ENCRYPTION_KEY`, S3 and SMTP. No profile carries a credential (the spec checks that too, with
the ports 5190 / 5191 / 5192, loopback on the server and the docs never open there). **`API_PORT`** moves the code profile's
port only (unset or empty = 5190), for a second local API beside the first: `bin/withLocalServers.sh` and `bin/rehearsal.sh`
take the same variable. `dotenv` is a declared dependency (`src/loadEnv.ts` loads `.env` before any profile). On a
server (`NODE_ENV` production / development) the API **refuses to start** without real secrets, the
four `DB_*` or the field key (`src/loadEnv.ts`). Locally mail is only logged (`MAIL_SEND=1` sends
for a deliberate test) and files go to `api/uploads/` when no bucket is set.

## Tests (task 33, weAndMe's)

Four kinds, each for its own question:

| what | what it answers | where it runs |
|---|---|---|
| **`pnpm test`** | every rule a spec can hold: the pure twins, the routes' shapes, and **the real procedures** (the 25 `*.db.spec.ts`) | jest; each DB spec on a **throwaway MySQL** of its own; ~1.5 min |
| **`npm run build && npm run test:platform`** | the platform end to end through the built API: `/health`, `/check`, the version gate, sign-up, verify, sign-in, renewal, sign-out, the socket, a reset, a guardian's invitation claimed (a new address and an existing account), the deletion request and our admin's erase behind the step-up, the audit, Swagger, no secret in a log, the phone's 30-day sign-in (task 38) -- 135 checks, ~20 s | `test/platformAgainstDb.mjs`: its own MySQL (127.0.0.1, a free port), the API from `dist/` on 5190 (`API_PORT` beside a local one) |
| **`bash bin/rehearsal.sh`** | every flow of the first version as one story (PLAN §3-§4, ../docs/REHEARSAL.md) | its own MySQL on 3399 built by the bin/ scripts, the API from `dist/` |
| **`bin/e2eTaskNN.sh`** (and `…ui.sh`) | one task's flow in detail, kept as each task left it | against `naTerenu_code` and the local API (`PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- …`); they leave test rows there, so they are not part of a release |

- **The throwaway MySQL** is `src/common/testing/throwawayMysql.helperspec.ts` (weAndMe's file; Na Terenu's additions are marked
  in it): `mysqld --initialize-insecure` in `/tmp`, on a **socket only** (no port: `pnpm test` never meets the rehearsal's 3399),
  the time-zone tables, `mysql/tables/` in number order, the seed and the treasury's types, every proc, all through ONE mysql
  client; `{ demo: true }` adds **the demo by `bin/seedDemo.sh` itself** (as a user of its own on the socket; its OIBs, claim code
  and chat sealed from `src/` with `SEED_FROM_SRC=1`, no build, with a field key made for that server and put into the spec's
  `process.env`). **One build per run, a clone per spec**: jest's globalSetup (`throwawayMysql.setup.helperspec.ts`) gives the run
  a directory (`NT_TEST_RUN_DIR`), the first spec builds the template there once under a lock, every spec starts its own mysqld
  on an APFS clone of it (~1 s), the globalTeardown deletes it all (fifteen builds at once were three minutes and timeouts).
  The binaries: `TEST_MYSQLD` / `TEST_MYSQL`, else `/usr/local/mysql/bin`, else the PATH.
- **A new DB spec**: `describeWithMysql(title, () => { … beforeAll(async () => { server = await startThrowawayMysql(API_ROOT, { demo: true });
  conn = await createConnection({ ...server.connectOptions, … }); }); afterAll(… await server?.stop()) })`. Without a mysqld (or
  with `DB_TESTS=0`) the suite SKIPS and says why in its title; a DB suite's default timeout is 2 minutes (a parallel run is
  slower than one alone). A spec makes what it needs (a throw-away club, its own accounts) or works on the demo inside a
  rolled-back transaction. **Never `naTerenu_code`**: nothing in `pnpm test` reads `.env`'s database any more.
- **`test:platform`** refuses a `dist/` older than `src/` and a taken port. **Nothing goes out**: every key `api/.env` has is
  exported empty, then the throwaway database's, random secrets and a random field key, `MAIL_SEND=0` with no SMTP login,
  `PUSH_SEND=0` (no device registers a token), `JOBS=0`, no AWS key (files to `UPLOADS_DIR` in its temp directory). Every address
  is `@example.com`, and the run **stops at its first mail** unless MailLog says Sent 2 (suppressed) -- tried with sending
  switched on against 127.0.0.1:9: it stopped there. The code profile still writes its log into `api/logs/`; the run reads what
  it added and fails on any password or token of the run outside the "not sent" links line. Left out of weAndMe's (none of it is
  Na Terenu's platform): modules, households, store billing, a plan by hand, the admin dashboard, the before/after row counts
  (the database is thrown away). Clubs, roles, members and every flow on top are the rehearsal's and the e2e scripts'.
- **An exported environment variable wins over `.env`** (dotenv never overwrites one that is set; `src/loadEnv.ts`, and
  `resolveDbCreds` in `bin/basicExports.sh` the same way): that is how the rehearsal points the API and the bin/ scripts at its
  own MySQL (`DB_HOST` / `DB_PORT`), how `test:platform` keeps all of `.env` away from its API, and how
  `MAIL_SEND=0 PUSH_SEND=0 JOBS=0` hold whatever `.env` says.
- **A refusal after START TRANSACTION rolls back first** (`common/database/procTransactions.spec.ts`, every file of
  `mysql/proc/`): a `LEAVE MyProc` inside an open transaction sends the pooled connection back to the API inside it -- autocommit
  off for the next request on it, its writes invisible to others, a row read FOR UPDATE still locked, and the next START
  TRANSACTION commits what was left half-done. Task 33 found two (UserSendVerification, UserVerifyEmailToken; the same two
  myMails found) and `procTransactions.db.spec.ts` proves them. A proc must use no CASE statement (`END CASE`): the rule reads
  `WHEN … THEN` as an expression.
- **Lint**: `npm run lint` FIXES files (`--fix`); to look only, `npx eslint <files>`. The DB specs carry 18 older findings
  (`no-base-to-string` on `row['_set'] ?? ''` and the like), left as they are.

## Layout

```
src/
  main.ts, app.module.ts, _globals/ (globals.controller: prefix, CORS, Swagger, apiPackageVersion, docsAccess;
                   validationPipe.ts: THE GLOBAL PIPE -- an unknown property 4041 at any depth, else the DTO's own code at any
                   depth, always 406; validationPipe.spec runs bodies through it)
  configs/         configEnv.{code,dev,prod}, hosts.ts (EVERY host, bundle id and local port; `APP_IDS` = com.staronaut.naterenu
                   [.dev|.code] since task 34, held to the app's and the site's copies by hosts.spec.ts), winston
  common/
    auth/ database/ decorators/ errors/ legal/ mails/ middlewares/ misc/ runtime/ validation/ (oib, iban, phone)
    s3/            private files; diskStore.ts = api/uploads/ in the code profile
    push/ realtime/  Expo push; socket.io with rooms user:<id>, club:<id> and conv:<id> (task 18: joined through ConversationRoomCheck)
    jobs/          THE worker: minute jobs and daily steps, both locked in the database
    pdf/           pdfkit + Noto Sans + the PDF417 encoder (iZgrada's; task 13 added pdf417Png)
    crypto/        field encryption: AES-256-GCM + keyed hash
    testing/       task 33: throwawayMysql.helperspec.ts (THE THROWAWAY MySQL of the DB specs: "Tests"), its jest globalSetup /
                   globalTeardown (*.setup / *.teardown.helperspec.ts: the run's directory), throwawayMysql.spec.ts
    database/      … procTransactions.spec.ts (no proc LEAVEs inside its transaction) + procTransactions.db.spec.ts (task 33)
  modules/core/
    login/ refresh/ check/ default/ user/ notifications/ pushTokens/ storage/ audit/ announcements/
    health/        task 30 (weAndMe's): GET /health, public, open in maintenance -- `{ ok, config, version, db, schema, time }`,
                   db = `CALL VersionDBGet()` within 3 s; nothing about users or clubs. The uptime check stays `check/health`
    reminders/     the queue's worker (a minute job), no feeders yet
    persons/       my person, my children, a child's other adults, guardian invitations, levels
    clubs/         clubs, roles, role invitations, the active club, bank accounts, our admin's side, /invites/<token>;
                   onboarding (task 07): clubRequests.controller, clubsOnboardingAdmin.controller, onboardingRules, rnoCsv
    members/       task 08: structure.controller (seasons, groups, coaches, "Nova sezona"), members.controller,
                   memberRules, membersRegister (the list as PDF / Excel), members.spec, members.db.spec;
                   task 09: membersImport.controller, importFilesPrune.worker, import/ (importParse, importColumns,
                   importValues, importCheck = THE DRY RUN's rules, importFiles, import.spec);
                   task 10: claims.controller (registered FIRST), claimRules, claimLetters (the PDF with the QR),
                   memberInvite.worker (minute job), guardiansAge18.worker (daily step), templates/memberMail, claims.spec;
                   task 11: signup.controller (SignupPublicController: no login; SignupController), consents.controller,
                   signupRules, consentsExport (xlsx), templates/signupMail, signup.spec; the texts: common/legal/consentTexts.ts
    fees/          task 12: fees.controller, fees.service, feeReference (HR01 + MOD11INI), feeRules (the pure twins of the procs),
                   chargeRun.worker (daily step), openingsFile (the template), fees.spec, fees.db.spec
    slips/         task 13: hub3 (THE PAYLOAD, HUB v6), slipRules (description, copy values, slipState, tokens), slipPdf, slipViews,
                   slips.controller (the club's side, "Plati"), slipsPublic.controller (/public/slips/<token>), slipMail.worker
                   (minute job), templates/slipMail, hub3.spec (the spec's example + HUB's image + decode), slips.spec
    statements/    task 14: xmlEvents (THE SAFE XML READER: no DTD, no entities), camt053, statementCsv (a bank's CSV / Excel, the
                   mapping), statementRules (amounts, days, findFeeReference, lineKeys, lineRows), statements.controller / .service,
                   paymentConfirmation (the PDF), templates/paymentMail, statements.spec, statements.db.spec
    dunning/       task 15: dunningRules (THE TWINS of the procs + the texts, the message, the Excel cells), dunning.step (daily `dunning`),
                   dunningMessage.worker (minute job), dunningPdf (slips + the member card), templates/dunningMail, debtorsExport,
                   dunning.controller / .service, dunning.spec, dunning.db.spec
    calendar/      task 16: calendarRules (THE TWINS: expandOccurrences, splitSeries, findClashes, replyDecision, mayWriteEvent,
                   rsvpReminderTimes), calendar.controller / .service, eventNotices.service (alerts + push + mails + `events:changed`),
                   rsvpReminders.step (the HOURLY job), templates/eventMail, calendar.spec, calendar.db.spec
    attendance/    task 17: attendanceRules (THE TWINS: sheetAccess, markOutcome, applyMarks, attendancePercent, countRows, statsScope,
                   memberAttendanceView), attendance.controller / .service, attendanceExport (the Excel), attendance.spec, attendance.db.spec
    chat/          task 18: chatRules (THE TWINS + the ten rules and where each is enforced), chat.service (seal / open the texts),
                   chatNotify.service (socket rooms, push, alerts), chat.controller (/chat/...), chatSafeguarding.controller (reports,
                   kept copies, concerns, our admin's counts), chatJobs.worker, chatExport, chat.spec, chat.db.spec
    clubAnnouncements/  task 19: announcementRules (THE TWINS: mayWrite, resolveAudience, mailStateFor, announcementAccess), announcements.controller /
                   .service, announcementNotify.service (alerts + push by the switch + sockets), announcementMail.worker (minute job), templates/
                   announcementMail, announcements.spec, announcements.db.spec. NOT the platform's `announcements/` (ours, to all users)
    medical/       task 20: medicalRules (THE TWINS: the interval, "fit until", the grace month, medicalStatus, reminderStepFor, medicalStaffRole,
                   memberMedicalAccess, logSubjects), medical.controller / .service, medical.step (daily `medical`), medicalExport (the Excel),
                   templates/medicalMail, medical.spec (+ runs bin/CheckSensitiveProcs.sh), medical.db.spec
    treasury/      task 22: treasuryRules (THE TWINS: movement, periodTotals, balanceDays / negativeDays, openDayFor, closeRefusal, cashDocKind,
                   cashDocLabel, paymentEntryParts, the export's columns and csvCell), treasury.controller / .service, cashDocument (the uplatnica /
                   isplatnica PDF), treasuryExport (CSV, Excel, the ZIP with yazl), treasury.spec, treasury.db.spec
    books/         task 23: definitions/ (THE COLUMNS: one file per book -- knjigaBlagajne.ts, knjigaPrimitakaIzdataka.ts -- + bookDefinition.ts),
                   booksRules.ts (THE MODEL, pure: cashBook, receiptsBook, paginate, pageCarries, bookChecks, periodRefusal), booksModel.ts (the
                   proc's sets -> both books + checks + confirmation, once), booksPdf.ts, booksXlsx.ts, booksWords.ts, books.controller / .service,
                   books.spec
    glas/          task 24: pollRules.ts (THE TWINS: POLL_NOTICE, pollMayAsk, pollAudience, answerCode, resultsVisible, namesVisible, closesAtUtc,
                   pollAlertText), decisionRules.ts (decisionReader, decisionVisible, replacedText / replacesText, sessionDateOk, replaceOk, gapless),
                   polls.controller, decisions.controller, glas.service, glasNotify.service, glasExport (the register's PDF / Excel, a poll's Excel),
                   glas.spec, glas.db.spec
    home/          task 25: homeRules.ts (homeOf / childOf / todayOf: they only SHAPE what the procs gave, tag rows with PersonIDs, drop polls /
                   medical / consents under a child one only accompanies), home.service (HOME_PROCS / CHILD_PROCS / TODAY_PROCS: the only procs
                   these routes run), home.controller (/home/mine, /persons/:id/overview, /clubs/:id/today), home.spec, home.db.spec
    clubExit/      task 26: clubExitRules.ts (the export's values, file names, the README, SUPPORT_HIDDEN_KEY + supportHiddenFields), clubExportParts.ts
                   (THE PARTS of a club's export: one list, held to ClubExportData by clubExit.spec.ts), clubExportBuilder.ts (the ZIP: the parts + the
                   modules' own PDFs / Excel as the requester + the stored files), clubExport.worker.ts (the minute job `club-exports`), clubExit.service,
                   clubExit.controller (the president's routes + ClubExitAdminController: our admin's panel, the confirmation, the support view),
                   clubExit.spec.ts, dataRights.db.spec.ts
    obligations/   task 25: obligationRules.ts (THE TWINS: OBLIGATION_KINDS = the codebook's seed, kindVisible, the Croatian working days, the
                   calendar's due days, decideRefusal), obligations.controller / .service, obligations.step (daily `obligations`),
                   obligations.spec, obligations.db.spec
    background/    task 21: backgroundRules (THE TWINS: groupHasUnder, coachWarnings, profileValuesCode, backgroundRole, backgroundStatus,
                   checkDatesCode, nextCheckFor, banSteps, banStepDefaults, stepReminderFor), coaches.controller (the coach register),
                   background.controller (criminal-record data), background.service, background.step (daily `background`), templates/
                   backgroundMail, background.spec, background.db.spec
    ladder/        task 73: ladderRules (THE TWINS: DEFAULT_LADDER_RULES, LADDER_RANGES, ladderRefusal, inRange, challengeRefusal, timesRefusal,
                   placeSet, moveOnResult, dropBy, answerBy / playBy / safeUntil, waitsFor, expiryOutcome, lapses, confirmsByTimeout, dropDue), ladderStepRules + ladder.step (daily `ladder`,
                   hourly `ladder-confirm`), ladder.controller / .service, ladder.spec, ladder.db.spec
    matchResults/  task 73: matchResultRules (scoreCheck: sets, a super tie-break, walkover, retired; the line shown) -- apart from the
                   ladder, for task 74's tournaments; its SQL twin is MatchResults/MatchScoreCheck
    tournaments/   task 74: tournamentRules (LIMITS, makeDraw, makeKnockoutFromGroups, the round names, the tables' order, the checks),
                   tournamentViews, tournamentPdf (the draw, the order of play), tournamentStepRules + tournaments.step (hourly
                   `tournament-confirm`), tournaments.controller / .service, tournaments.spec, tournaments.db.spec
    familyFees/    task 77: familyFeesRules (THE TWINS: the family reference, splitFamily, the parts' checks, the payers' rules),
                   familyFees.controller / .service, familySlipPdf (the family slip, the bank order's barcode), familyFees.spec,
                   familyFees.db.spec
    cards/         task 78: cardRules (THE CODE: appCode, printCode, verifyCode, printedName; the app's twin utils/cardCode.ts),
                   cards.controller / .service, cardPdf (the printed card), cards.spec, cards.db.spec
    teamMatches/   task 79: teamMatchRules (THE RULES BY SPORT, the squad's / lineup's / taps' refusals, scoreOf, publicName,
                   the season, the fixtures CSV; the app's twin utils/teamMatchView.ts), teamMatches.controller / .service,
                   teamMatches.spec, teamMatches.db.spec
    votes/         task 80: voteRules (the bodies, kinds, majorities, the defaults with their sources, statuteRefusal, rollEntry = VoteRollFill's
                   twin, voteNotice), voteRollPdf (the roll's PDF), votes.controller / .service, votesNotify.service, votes.spec,
                   votes.db.spec; task 81: voteChain (THE CHAIN's check: verifyChain, chainReport, the findings in HR / EN), voteCount
                   (turnout, quorum, majority, both bases, elections, the register's text), votes.step (the minute job `votes-tick`),
                   votes2.spec, votes2.db.spec; task 82: voteSession (the session's rules: the quorum now, the tie, the paper's
                   totals, the items' results, filingsFor, minutesDraft), assemblies.controller / .service, minutesPdf, assemblies.spec,
                   assemblies.db.spec
    volunteers/    task 83: volunteerRules (THE TWINS: ageRule, hoursProblem, contractReasons, reportNumbers / reportLines / reportCsv), volunteerPdf
                   (the contract, the confirmation), volunteers.controller / .service, volunteers.step (daily `volunteers`), volunteers.spec,
                   volunteers.db.spec
mysql/
  tables/          the FINAL state (203 tables and 5 views since task 83: MemberCredits, MemberLedger, MemberFeeState, SlipCharges, LessonSlotsHolding -- the two fee views are
                   246_ / 247_ since task 14: a view loads after the tables it reads; MemberFeeState reads 234_DunningSteps); proc/ (812
                   procs; Members/, Structure/, Import/, Claims/, Signup/, Consents/, Fees/, Slips/, Statements/, Dunning/, Events/, Attendance/,
                   Chat/, ClubAnnouncements/, Medical/, Coaches/, Background/, Treasury/, Glas/, Sports/, Courts/, CourtPrices/, Lessons/,
                   Ladder/ (task 73: 25), MatchResults/, Tournaments/ (task 74: 27), FamilyFees/ (task 77: 37), Cards/ (task 78: 7), TeamMatches/ (task 79: 18), Votes/ (tasks 80, 81: 38), Assemblies/ (task 82: 28), Volunteers/ (task 83: 37));
                   defaultData/ (+ demoMembers.sql, demoImport.sql, demoClaims.sql, demoSignup.sql, demoFees.sql, demoSlips.sql, demoPayments.sql,
                   demoDunning.sql, demoEvents.sql, demoAttendance.sql, demoChat.sql, demoAnnouncements.sql, demoMedical.sql, demoBackground.sql, demoTreasury.sql, demoBooks.sql,
                   demoGlas.sql, demoHome.sql (task 25), demoDataRights.sql (task 26), demoTennis.sql (task 69: TK Primjer), demoCourts.sql (task 70: its courts and bookings),
                   demoLessons.sql (task 72), demoLadder.sql (task 73: its ladder of six), demoTournaments.sql (task 74: Zimski klupski turnir), demoMatches.sql (task 79: the U11's two matches), demoVotes.sql (task 80: NK Primjer's made-up statute and vote 1/<year>), demoAssemblies.sql (task 82: its session 2/<year>), demoVolunteers.sql (task 83: two actions, Dino's and Ana Horvat's hours);
                   treasuryTypes.sql = THE TREASURY'S TYPES, the one seed file the accountant's answer changes); db/ (drop lists)
  transform/       README + ver1_to_ver2.sql (task 07) ... ver13_to_ver14.sql (task 19), ver14_to_ver15.sql (task 20), ver15_to_ver16.sql (task 21), ver16_to_ver17.sql (task 22: run it, then saveProceduresInDB.sh, then it AGAIN -- the second run backfills), ver17_to_ver18.sql (task 24), ver18_to_ver19.sql (task 25), ver19_to_ver20.sql (task 26), ver20_to_ver21.sql (task 69), ver21_to_ver22.sql (task 70), ver22_to_ver23.sql (task 71), ver23_to_ver24.sql (task 72), ver24_to_ver25.sql (task 73), ver25_to_ver26.sql (task 74), ver26_to_ver27.sql (task 77), ver27_to_ver28.sql (task 78), ver28_to_ver29.sql (task 79), ver29_to_ver30.sql (task 80), ver30_to_ver31.sql (task 81), ver31_to_ver32.sql (task 82), ver32_to_ver33.sql (task 83), ver33_to_ver34.sql (task 84)
  currentDBversion.txt
test/              platformAgainstDb.mjs (task 33: `npm run test:platform`, "Tests"); no jest e2e config any more
docs/              DATA-rights.md (task 26: EVERY TABLE -- what it holds, the export, the erase, why, L = the lawyer's; bin/CheckDataRights.sh);
                   RUNBOOK-environments.md (written, not carried out; revised in task 27: the daily job, restoring a backup, the
                   uptime script); reference/ (code not ported from weAndMe, kept as a model);
                   samples/rno-sample.csv (a MADE-UP register file: what task 07 was built on),
                   samples/clanovi-primjer.xlsx + .csv (a MADE-UP members file: what task 09 was built on),
                   samples/izvadak-primjer.xml + .csv (HAND-MADE statements of the demo club: what task 14 was built on)
```

`mysql/currentDBversion.txt` is at **34**. A change to the schema is a guarded, idempotent
`mysql/transform/ver<N>_to_ver<N+1>.sql` **and** the same change folded back into `tables/`
(`mysql/transform/README.md`). **`VersionDB` is seeded one row per version**, `VALUES (1), (2), …, (N)` in
`defaultData/exportDefaultData.sql` (task 31, eventDrawMe's form, the same in every app), so a fresh database holds the rows a
migrated one does; a new transform adds its number there. `../bin/tagVersion.sh` and `import.spec.ts` refuse another form.

**The database scripts fail loudly** (task 31, weAndMe's): `saveProceduresInDB.sh` names every proc file that failed and exits 1;
`createTablesInDB.sh` exits 1 when a table, the seed, the treasury's types or the demo seed fails; `importInDBFromFile.sh` refuses
a missing file and ends "FAILED", exit 1, when mysql stops (`pipefail`); a good import ends "done" and then "database version now
N" (`MAX(Version)` of `VersionDB`; task 41, kenoLogic's: a failed read only warns, exit 0). Both drop lists (`mysql/db/dropAllTables.sql`,
`dropAllProcedures.sql`) are read into a temp file and replace the kept one only when the `CALL` answered with something, so a
failed `CALL` (a wrong password) or an empty schema leaves them as they were. `bin/CheckErrorCodes.sh` also reads the codes
thrown in code (`new HttpException('NNNNN'`, any `*Exception(…, 'NNNNN')`, a refusal helper's `return 'NNNNN'`, the throttler's
`errorMessage`) and a helper proc's `SET _Code = NNNNN`.

## The console's two hosts (task 75, PLAN §1.5, §2.5)

The console is two builds of `app/src/naTerenuSrv` (`../app/CLAUDE.md` "The console"): **klub** for a club's board and **admin**
for us. Both send `AppName 'srv'` (`common/misc/appVersion.ts`: one version gate, the 8 hours, nothing in the schema).
- **`configs/hosts.ts`**: `klub` = `klub.naterenu.app` / `klub.dev.naterenu.app`; locally `LOCAL.klub` (Vite, 5975) and
  `LOCAL.klubPreview` (4976) beside `LOCAL.srv` / `srvPreview` (5973 / 4973). Every profile's CORS names both consoles (the code
  profile's LAN patterns too); `hosts.spec.ts` holds the hosts, the CORS of every profile, the console's own `configEnv` blocks,
  its `CONSOLE_PORTS`, its scripts and Vite's ports (the app's `web.srvUrl` = `hosts.klub`: the app's `configEnv.test.ts`).
- **`fixLinks.klubLink`** (it was `srvLink`, pointing at admin; no trailing slash, the paths begin with `/`) is the clubs' console:
  the mail "club request approved" (`clubsNotify.service.ts` → `clubMail.template.ts` `klubUrl`) and the background step's mails
  (`background.step.ts`: the president's digest, the secretary's coach warnings). All their receivers are boards, so no second
  setting for us; our admin's mails link nowhere in the console. `hosts.spec.ts` fails if `klubLink` ever names `admin.`.
- **The API stays the boundary**: which build a person signs into decides nothing here; every proc checks again.
- `bin/withLocalServers.sh --klub` starts klub's preview on 4976 (`npm run preview:klub`, a `build:klub:code` first); the UI scripts
  that open a board's screens use `KLUB` (4976) since task 75, those for our admin `SRV` (4973); `e2eTask18ui.sh` is our admin's only.
- **Its release (task 76)**: `bin/exportVersionToAWSgen.sh` ships klub as the third of five archives (`klub_<target>_<stamp>`, through
  `../app/bin/exportSrvToAWSgen.sh --klub`, between our admin's `srv_` and the site; `SKIP_KLUB=1`, `API_ONLY=1` leaves it out) and puts the
  console's three server scripts (`deploySrvVersion.sh`, `basicSrvExports.sh`, `checkSrvBundle.sh`) in the API archive, since the API deploy
  refills `bin/`. On the box `bash bin/deploySrvVersion.sh --klub exports/klub_…` deploys into `/var/www/klub(.dev).naterenu.app` only.
  **The box gets the two hosts once by `docs/RUNBOOK-environments.md` §4b** (A records, vhosts, the certificate expanded to eleven names,
  klub's first deploy), BEFORE the release whose CORS and `klubLink` send people there; `bin/uptimeCheck.sh` names no console (unchanged).

## Pilot readiness: the health check, the rehearsal, the uptime script (task 27)

- **`GET /api/v1/check`** (public, always 200): `{ api, ok, db, jobs, daily, lastDailyStep: { step, day, finishedAt (UTC), ageSeconds } |
  null, failingSteps }`; **`GET /check/health`** (the uptime checkers' address): 200 only when `db` ok, `jobs` ok (a tick in 5 minutes) and
  `daily` ok -- `late` = no daily step finished for 26 hours while the process has been up longer (`DAILY_LATE_SECONDS`), `failing` = a step's
  latest run of today / yesterday failed with no later day done, `unknown` = the steps' record cannot be read (a missing proc). One proc,
  `JobRunsHealthGet` (ages worked out in SQL: no time-zone shift); the rules are `dailyStateOf` / `healthOf` in `check.controller.ts`.
- **`GET /api/v1/health`** (task 30, weAndMe's `modules/core/health/`): public, **always 200** while the process answers, open in
  maintenance (`MaintenanceGuard.ALWAYS_OPEN`): `{ ok: true, config, version, db, schema, time }` -- the profile, `api/package.json`'s
  version, `db` = `CALL VersionDBGet()` answered within 3 s (`DB_CHECK_MS`; the pool's `connectTimeout` is 5 s), `schema` = VersionDB
  (null with `db` false), the server's time in UTC. **Never** a user, a club, a count, a session or a secret (`health.spec.ts` checks
  the six keys). "Is it there, which version, which schema" after a deploy; the uptime checkers keep `check/health`. A database whose
  procs were not reloaded (`saveProceduresInDB.sh`) says `db: false` here.
- **`bin/rehearsal.sh`** is the walk of the first version; **`../docs/REHEARSAL.md`** its written twin (Croatian for the board) with the last
  run's results between its markers. A flow that changes a route the story uses changes a step there. Its tricks: its own `mysqld
  --initialize-insecure` on 3399 (the demo seed's logins read from the seed's output, deleted with the run), `DB_HOST` / `DB_PORT` exported
  (`resolveDbCreds` and `checkMemberResponses.js` honour them), **`UPLOADS_DIR`** (code profile only: another folder for the disk store),
  `JOBS=0` and every job run by hand (`POST /admin/jobs/run`), then **`waitFor <SQL> <value>`** -- a request KICKS its worker, which may
  still be sending when the forced run returns; the mailed links read from the API log's lines after the start.
- **`bin/uptimeCheck.sh`** ships in the API archive (`SERVER_BIN`); state per address in `logs/uptime.state`; mails through SES's SMTP by
  curl with the home's SMTP credentials in a temporary netrc. Runbook §7.

## Rules that hold everywhere (PLAN §5.1, §5.12)

- **Authorisation lives in the stored procedures.** Each takes the calling UserID from the token and
  decides; `procedureExecute` turns an exit code above 9 into a 406, or a **403** for the access
  refusals (`common/database/exitStatus.ts`). No controller carries a permission check, and **no
  route trusts a club id, a person id, a role or a level from the request**.
- **No club and no role in the JWT.** The payload is `{ userID, role, passUuid, perm, jti, deviceID, app }`
  (`role` is `Users.Role`: 0 our admin, 1 admin-area login, 2 everybody else; `app` the normalised AppName, which picks the
  token's lifetime: "Sessions" below).
- Per-device sessions (`jti` → `UserSessions`), the step-up (`POST /user/reauth` → `X-Reauth-Proof`,
  or `Password` in the body; `@RequireReauth`; what is behind it: "The step-up" below), consents (`UserConsents`, versions from
  `common/legal/legalVersions.ts`, never from the client).
- **Every admin action is audited**: wrap the WHOLE action in `AuditService.runAudited`, refusals
  included. Never a password, a token, an address or a body in a summary.
- **Nothing from a request body is logged.** Invitation, verification and slip-link tokens are masked in the
  access log (`startEnd.middleware.ts`) and stripped from the mail log (`mailLog.ts`, `MailLogAdd`).
- **A LINK'S SECRET AND A DECRYPTED SENSITIVE FIELD NEVER REACH A LOG** (task 32). The secrets: a slip's token
  (`/u/<token>`, `/public/slips/<token>`), an invitation's (`/invite/<token>`, `/invites/<token>`), the e-mail
  verification's and the reset's UUID, a claim letter's code (`/p/<code>`), a session token, a step-up proof. Where each
  is held: EVERY log line that names a URL goes through `redactLocationParams` (the access log, the exception filter's
  UNHANDLED line AND its answer's `path`, the maintenance refusal) -- a new route with a token in its path goes into
  `REDACTED_PATH`, a query param that is a key into `REDACTED_PARAMS`; the framework's own messages that quote the
  request go through `redactErrorText` (a body that is not JSON: Node QUOTES it, a sign-in with a typo carried its
  password; `Cannot GET <url>`); the mail log strips linked and bare tokens (`stripOneShotLinks` = `MailLogAdd`'s
  REGEXP_REPLACE); a claim code and a reset are bodies, never a URL; the database keeps only hashes of the tokens and
  codes. Apache's access log (`docs/RUNBOOK-environments.md` §4): `%U` (no query string), no Referer, the secret paths
  not logged at all. OIBs, the chat's texts and the treasury's partners are DECRYPTED ONLY INTO THE ANSWER of a caller the
  proc let in: never `JSON.stringify` a row, a body, a DTO or a cookie into a log (log names, ids and counts), and a
  medical or criminal-record certificate has no text to log (dates and "clear" only). Specs: `startEnd.middleware.spec`,
  `httpException.filter.spec`, `runtime.spec`, `mailLog.spec`.
- **THE SOCKET SIGNS IN AS STRICTLY AS HTTP** (task 32, weAndMe's handshake; `common/realtime/realtime.gateway.ts` +
  its spec): the token comes from `auth.token` (what the library's `RealtimeProvider` sends, for the app, its web build,
  the console and the site) or an `Authorization: Bearer` header, **never `?token=`** (a URL lands in Apache's log); an
  erased account (`ErasedAccountsRegistry`) and a signed-out session (`SessionDenylistService`, the same as AuthGuard's)
  are refused. A socket open before a sign-out stays until it reconnects. `bin/socketCheck.js` checks it from outside.
- **Private files only through the API** (S3, or the disk locally). A new column with an S3 key goes
  into `S3ReferencedKeysGet` and its prefix into `SWEPT_PREFIXES` (`bin/CheckS3UrlColumns.sh`).
- **Export / erase**: any table with a UserID, an e-mail, a phone or a name goes into
  `UserDataExportGet` and `AdminUserErase` by hand, or carries a `-- coverage-keep:` line with the
  reason (`bin/CheckEraseCoverage.sh`). The club's records are never deleted with an account.
  **EVERY new table is a row of `docs/DATA-rights.md`** in the same change (task 26; `bin/CheckDataRights.sh` fails otherwise): what it holds,
  the export set, what the erase does and why, `L` when the rule is a guess for the lawyer. Nothing is deleted automatically (question 19).
- **UTC in the database** (`ReminderQueue.FireAt`: compare with `UTC_TIMESTAMP()`); due dates and
  the jobs' day are Zagreb's (`common/jobs/zagrebDay.ts`). Amounts are integer euro cents.
- Locals in procs carry the `my` prefix (MySQL resolves names case-insensitively: a local named
  like a column shadows it). Result sets are tagged `'<name>' AS _set` and read with `pickSet` /
  `pickRow`, never by index.
- Languages: LangID 1 EN, 5 HR (the numbering ported from weAndMe; never renumber). hr is the default; mails in
  hr and en (`user/templates/mailChrome.ts`). Default time zone `Europe/Zagreb`.
- No scheduled work outside the jobs worker (`jobs.spec.ts` fails on an `@Cron`).
- **A proc that refuses after START TRANSACTION rolls back first** (`ROLLBACK;` before the `LEAVE MyProc;`, or the EXIT
  HANDLER's): `common/database/procTransactions.spec.ts` reads every proc for it ("Tests" below; task 33).
- **No 4-byte character (an emoji) in `mysql/proc/`, `tables/` or `transform/`, not even in a comment** (found 2026-12-18 at the
  first dev deploy): MySQL keeps a routine's definition in utf8mb3, and the server's MySQL 8.4 refuses one with `ERROR 4089`; its
  `mysql` client sends the comments inside a statement, while the Mac's 8.0.34 client strips them, so nothing local sees it.
  Write the emoji in words. `common/database/sqlCharset.spec.ts` reads the files for it (`defaultData/` may hold any character).
- **Health and criminal-record data: every staff look and change is logged BY THE PROC in the same call** ("Sensitive data"
  below; `bin/CheckSensitiveProcs.sh`).

## Persons and guardian links (PLAN §2.1, §3.2, §8 decision 9)

**There is no family or household.** `Persons` is one row per human: an adult with an account
(`UserID` set; every account has its own person: `PersonEnsureMember` in every proc that makes a
user, `PersonAccountSync` on a rename) or a child without one (`UserID` NULL). `Guardians` is **one
row per (child person, adult user)** with a relation (mother / father / legal_guardian /
grandmother / grandfather / other) and a level: `full` = guardian, `helper` = pratnja (mother,
father and legal guardian default to full, the others to helper).

- **`PersonAccessCheck(UserID, PersonID) → 'own' | 'full' | 'helper' | ''`** is the one rule, and
  **`MemberAccessCheck`'s base** (tasks 08 and 10 put the club's member record on top). A person
  that is not the caller's is "not found" (117301).
- **One place each**: `GuardianAttach` makes a link (unique per pair, an ended one is re-opened, at
  most **6** active per child), `GuardianEnd` ends one, `PersonEraseIfOrphan` decides whether a
  child nothing else points at is erased (when the last guardian goes, helpers' links end too).
  A child a club's member record points at is KEPT when its last guardian goes (nobody tied to it:
  the record is "not claimed" again, task 10 invites anew); only a person no club points at is erased.
- Whoever adds a child is its first guardian (`PersonChildAdd`, a guardian's relation only).
- A guardian removes a helper, changes a helper's level, and removes themself. A guardian **cannot**
  remove another guardian (117304): our admin can (`AdminGuardianRemove`, step-up, audited); the
  secretary's route is `ClubMemberGuardianEnd` ("Claims" below). A helper cannot invite (117302).
- **Two adults of one child share only that child**: `PersonGet`'s `adults` set carries the name,
  the relation and the level, never a contact, a UserID or the other children (`persons.spec.ts`
  holds the proc to the column list).
- **`GuardianInvites`** (the household invitation's mechanics, ported from weAndMe): a guardian invites an
  e-mail for one or several of their children; `<web>/invite/<token>`, 14 days, a new one revokes
  the old, only the token's SHA-256 is stored. A new e-mail sets a password on the link
  (`InviteSignUp`: the token proves the address). **An existing account gets the alert
  `guardian_invite` and confirms** (`GuardianInviteDecide`): nothing attaches unasked.
- **A child's own account only from 16** (`Kind = 'own_account'`): the account attaches to the
  existing person; under 16 (or with no birth date) the API refuses when the invitation is made and
  again when it is taken (117307).
- The household's code is in `docs/reference/` only.

## Roles per club (PLAN §2.1, §5.3)

`ClubRoles` is a role per (user, club): president, treasurer, secretary, coach, team_manager;
several rows per user in one club; a coach's and a team manager's role names its groups
(`GroupCoaches`). Being a parent or a player is not a club role.

- **`ClubAccessGet(ClubID, UserID)`** is the one place a proc learns the caller's roles. A club
  where the caller has no role is "not found" (117001, a 403).
- **Who gives which role** (`ClubRoleInvite`): the president any; the secretary a coach or a team
  manager, per group (every group must be of that club: 117007); our admin from the console
  (`_ViaConsole`, Role 0). The last president cannot go (117015; nor be erased or ask for deletion:
  115647 / 115614).
- **Changing the president needs the step-up** (PLAN §2.5, task 03; `clubs/presidentStepUp.ts`).
  Giving the role: `@RequireReauth({ …, when: givesPresident })` on both invite routes (the role is
  in the body). Taking it away: only the proc knows the row is a president's, so the route passes
  whether a step-up was done (`stepUpIfSent` → `ClubRoleRemove`'s `_StepUp`) and the proc answers
  **46901** after its access checks; the console then asks for the password and repeats the call.
  A club's first president comes with `POST /clubs/admin`, which asks for our admin's password itself (task 32).
- **Giving the treasurer's or the secretary's role needs the step-up too** (task 32, "The step-up" below): the club's money,
  its sensitive data. A coach's and a team manager's never ask.
- **Invitations to a role** (`Invites`, iZgrada's rules): a **verified** account with that e-mail
  gets the role at once (alert `club_role_added` + mail); anybody else gets `<web>/invite/<token>`
  and the role attaches only on a verified e-mail (`InvitesAttachForUser`, from
  `UserVerifyEmailToken` and `InviteSignUp`), never by phone. Signed in, only the account whose
  verified e-mail is the invitation's may accept (117103).
- **The active club** (`UserSettings.ActiveClubID`, "Klub" mode): `ClubSetActive`, only a club where
  the user has a club role and that is not closed; `ClubsMine` reads a stale one as none.
- **Our admin** (`Users.Role = 0`, `/clubs/admin`): create a club (in `setup`) with its first
  president's e-mail, the contract record with the DPA's PDF, the status switch, the plan; the club
  requests and the RNO register ("Club onboarding" below).
- `Seasons` and `ClubGroups` (the plan's `Group`; GROUPS is a reserved word): "Members" below.
  **A role's `GroupIDs` (`ClubsMine`, `ClubRolesGet`, `ClubRoleGroupsSet`) are the CURRENT season's**;
  an old season keeps its `GroupCoaches` rows as history. `GET /clubs/:id` lists every season's
  groups with `IsCurrent`: a screen that offers groups shows `IsCurrent = 1 AND Active = 1`.

## Club onboarding (PLAN §3.1, §5.3; task 07)

How a club gets from an OIB to `active`:

1. **The RNO register** (`RnoRegistry`, one row per OIB): our admin uploads the Ministry of
   Finance's public CSV by hand (`/clubs/admin/rno/dry-run` → counts new / changed / gone and a
   token → `/clubs/admin/rno/apply`). `rnoCsv.ts` parses it: separator, UTF-8 or Windows-1250,
   **columns by header** (`HEADERS`), every OIB's check digit. A missing row is marked `gone`,
   never deleted. No job fetches the file. **The real file has not been seen**: everything is
   built on `docs/samples/rno-sample.csv`.
2. **The lookup** (`GET /club-requests/lookup/:Oib`, `RnoLookup`): the checksum, then 117021 (the
   club is in: "ask your president for an invitation") / 117022 (a request waits), then the
   register (`Found` 0 = typed by hand). Limited **per account** in memory (`AccountRateLimit`,
   10 a minute, 117032 as a 429).
3. **The request** (`POST /club-requests`, `ClubRequestCreate`): makes the club's row in
   **`requested`** (nobody has a role) and a `ClubRequests` row with what was typed. At most 3
   open per account. The asker reads the status with `GET /club-requests`.
4. **The approval** (our admin, `clubsOnboardingAdmin.controller.ts`, registered BEFORE
   `ClubsAdminController`): `AdminClubRequestApprove` needs a contract record `dpa` / `signed`
   **with its PDF** (117024), makes the club `setup`, gives the asker the role (`ClubRoleAdd`);
   the API then invites the president when that is somebody else. `AdminClubRequestRefuse` keeps
   the request with its reason and **deletes the requested club's row**, so the OIB may ask again.
   A `requested` club has no step in `AdminClubStatusSet`.
5. **What the tax profile switches** is ONE function: `taxSwitches()` (`clubRules.ts`; the
   library has its twin) and the proc **`ClubTaxSwitchesGet(ClubID) → PlainCase, OffersBooks,
   FiscalNotice`**. A later proc that generates a book calls it and refuses on `OffersBooks = 0`;
   a money screen shows the fiscal notice (`srv:clubSettings.tax.fiscalNotice`; the API's `FISCAL_NOTICE`) when `GET /clubs/:id`'s `tax.FiscalNotice` is 1.
6. **Club data**: `ClubSectionSave` (a sport of the list -- `SportID`, the name for Ostalo -- and `MedicalMonths` 1–24 prefilled from
   the sport: task 69), `ClubPlaceSave` (field / hall
   / other) — the president or the secretary; `ClubSafeguardingSet` — the president, and the
   person must hold a role in that club (117027).
7. **The checklist**: **`ClubChecklistState(ClubID) → lines JSON, blocking`** is the one place the
   lines of PLAN §3.1 are worked out. Each line has `Required` (the ●) and `Task` (0 = built). A
   line whose task is not built never blocks and shows "comes with task N". **A task that builds a
   line sets its `Task` to 0 there and writes its real condition** (08 did `structure`: a current
   season with an active group, and `members`: a member who has not left; 12 did `fees`: an active fee plan; 11:
   `signupForm`; 10 did `preview`: the board opened "what parents will get", `Clubs.PreviewSeenAt`), and updates `CHECKLIST_LINES` in
   `onboardingRules.ts` (`onboarding.spec.ts` holds the two together).
8. **Go active**: `ClubGoActive` (the president, audited as `club.go-active`) and
   `AdminClubStatusSet` → `active` both ask the checklist (117025). So **a test that switches a
   club to active must fill the ● lines first** (`ready()` in `e2eTask02.sh` / `e2eTask03.sh`:
   since task 08 also a season, a group and a member).

## Members (PLAN §4.0–4.2, §5.4, §5.12; task 08)

**The club's record and the person are two things.** `ClubMembers` is the club's own record
(`PersonID` = the claim: "Claims" below); `Persons`
belongs to the guardians. Tables (DB v3): `ClubMembers`, `MemberCounters`, `MemberGroups`,
`MemberContacts`, `MemberChanges`; `ClubGroups.PlaceID` replaced the free-text place.

- **Structure** (`Structure/*.sql`, `structure.controller.ts`; the president and the secretary):
  `ClubSeasonSave` (one current season; a club's first is current by itself), `ClubGroupSave` (a
  new group is its own `GroupKey`; switched off, never deleted, and not with members in it:
  117517), `ClubGroupCoachesSet` (existing coach / team-manager roles, main | assistant),
  `ClubGroupsGet` (a season's groups with coaches and counts; a coach gets their own).
  **"Nova sezona" = `ClubSeasonNew(…, _MoveByAge, _Apply)`**: `_Apply 0` is the preview and writes
  nothing. It copies the current season's active groups by `GroupKey` (sport, place, coaches), shifts
  born-from / born-to by the years between the two starts, moves every current member (by age: to
  the group of the same sport whose new limits hold the birth date; `Reason` noBirthDate /
  noAgeGroup = stays), ends the old stays today and makes the new season current.
- **A member record** (`ClubMemberSave`): only the name is required (**missing data blocks
  nothing**; `ClubMembersList`'s `missing` set counts it). The number is **`MemberNumberNext`**:
  the counter's row is written first INSIDE the caller's transaction, so parallel inserts wait and
  get different numbers; the counter only goes up, and no proc deletes a member (a member who
  left keeps the row: `ClubMemberLeftSet`). `MemberGroups`: **a row with `ToDate` NULL is "in that
  group now"** (rosters, and every later task, read that); `ClubMemberGroupsSet` closes and opens
  rows, never deletes. `MemberContacts` = the guardians' contacts as the club typed them (`IsPayer`
  marks who gets the fees; NOT a guardian link). `MemberChanges` logs every change of a statutory
  field (Name, Surname, Oib, BirthDate, JoinedDate, Category, LeftDate): append-only.
- **The OIB**: checked and encrypted in `members.controller.ts` before the proc (context and hash
  scope `memberOibScope(clubID)` = `member-oib:<ClubID>`), stored as `OibEnc` + `OibHash`; the hash
  finds a duplicate in the club (117503, and the UNIQUE key) and serves a search by OIB. The procs
  hand `OibEnc` out in three places only, all the president's / secretary's: `ClubMemberGet`, the
  statutory list and `ClubMemberRequestsList` (a guardian's correction of the OIB). Without the key an OIB is refused (117516). The seed's OIBs come from
  `bin/seedDemoOibs.js` (it needs `dist/`).
- **Who sees what is in the procs, as three shapes of the same set** (`MEMBER_PAGE_FIELDS`,
  `MEMBER_LIST_FIELDS` in `memberRules.ts`; `members.spec.ts` compares them with the SQL): the
  president and the secretary the whole record; the treasurer number, name, category, groups and
  the PAYER contacts; a coach / team manager only members now in their groups, with the birth
  date and the contacts, no OIB, no address, no note. **A column a role may not see is absent from
  its row, not NULL.** A later task that adds a column to a member's row decides it per shape there.
- **The parents' side goes through `MemberAccessCheck(UserID, MemberID) → level, club`** (member →
  person → `PersonAccessCheck`): `MembersMine`, `MemberMineGet` (a helper gets name, club, groups;
  nobody gets the OIB or another adult's contact), `ClubMembersForMembers`. A club in `requested`
  / `setup` shows nothing to members and parents.
- **The statutory list** (`ClubMembersRegisterGet`, `membersRegister.ts`; `GET
  /clubs/:id/members/export?Format=pdf|xlsx&Date=&Former=`): exactly the čl. 12 fields, for a day
  (joined by it, not left by it; with former members also who had left), Croatian whatever the
  reader's language; `ClubPlanCheck(…, 2)` (Uprava, free now); **every export is audited** as
  `members.list-export`, refusals too. The category shown is today's (not replayed from the log).
- **For members** (PLAN §9 question 11, the plan's recommendation; the lawyer confirms):
  `Clubs.MembersSeeList` (default 0). A member of full age, for themself (level `own`, 18 by the
  record's birth date): on = names and categories of the current members of full age; off =
  `Open 0`, and the app says "Popis članova dostupan je na uvid kod tajnika". Never on the site.
- Realtime: `club:changed` with `What` `'members'` or `'structure'`.

## Claims: guardians, invitations, codes (PLAN §3.2, §4.1 steps 4–7, §9 questions 9 and 10; task 10)

A member record exists before any account. **The claim** gives it its person and the claimer their
standing. Tables (DB v5): `MemberInvites`, `MemberRequests`; columns `ClubMembers.ClaimCodeHash /
ClaimCodeExpiresAt / ClaimCodeAt / PayerUserID`, `MemberContacts.UserID`, `Guardians.EndReason`,
`Persons.KeepGuardians / Age18NoticeAt`, `Clubs.PreviewSeenAt`. Procs in `mysql/proc/Claims/`,
routes in `claims.controller.ts`, the rules as pure functions in `claimRules.ts` (`claims.spec.ts`
holds the procs to them).

- **`MemberAccessCheck(UserID, MemberID) → level, club`** is the one check for acting for a member
  (own / full = guardian / helper / ''); **every parent-side proc calls it** and a member that is
  not the caller's is 117501 (a 403). Money: **`MemberFeesAccessCheck(UserID, MemberID) → can,
  level`** (a helper only as the named payer) and **`MemberPayersGet(MemberID)`** (who gets the
  slips: the member of full age with an own account; else the payer a guardian named, who may be a
  helper; else every guardian; never a minor's own address). **Tasks 12–15 call these two.**
- **`MemberClaimApply` is the one place a record gets its person**, in four cases: a child, nobody
  claimed → a `Persons` row from the record and the claimer as guardian (full; mother / father /
  legal_guardian, 117547 otherwise); the same but matched to a child the claimer already has (same
  name and birth date, the parent said yes: `_MatchPersonID`); a record that has a person → one more
  guardian of the same person (the second parent); `'self'` → the claimer's own person, or the
  account attaches to the record's person (only from 16 **by the record's birth date**, none = no:
  117553). Only in an **active** club (`ClubSendCheck 'parents'`), not for a member who left
  (117541), a guardian not for a member of full age (117544). The link itself is `GuardianAttach`.
- **Invitations by e-mail** (`MemberInvites`): `ClubMemberInviteBatch` (the parents' e-mails on the
  record, or the adult member's own; never a grandparent) and `ClubMemberInviteOne` (the second
  parent, another address, `'self'` = an own account from 16) only **queue**
  (`MemberInviteQueue` says why it skipped: noEmail, left, noBirthDate, under16, adult, claimed,
  tied; a new one revokes the old). **`MemberInviteWorker`** (minute job `member-invites`, kicked
  after a batch) claims the queued rows **of active clubs only** — so in `setup` a batch is
  prepared and goes out by itself when the club is active — makes the token, mails
  `<web>/invite/<token>` and only then stores the token's hash (`MemberInviteMark`, 14 days); a
  verified account with that address also gets the alert `member_invite` and confirms
  (`MemberInviteDecide`, `GET /members/invites/received`). The token routes know the third kind:
  `InviteGetByToken` (`Kind 'member'`, the member as "Luka H."), `InviteAccept(…, _Relation,
  _MatchPersonID)`, `InviteSignUp(…, _Relation)`; all three end in `MemberInviteAttach`.
- **Claim codes**: ten symbols of `CLAIM_CODE_ALPHABET` printed `XXXXX-XXXXX`; only the **keyed
  hash** (`FieldCryptoService.hash`, scope `claim-code`) and an expiry (90 days) are stored. `POST
  /clubs/:id/members/claim-letters` makes NEW codes for the members picked (the old ones die) and
  answers with the PDF, a page per member with the code and the QR of `fixLinks.claimLink` +
  code (`<app>/p/<code>`): the only place a code is readable. `POST /members/claim/check` (the
  record's name and birth date, to check) and `POST /members/claim`; a used code is cleared.
  **Wrong codes are throttled in memory per account (5 an hour) and per address (20)**: only the
  answer 117548 counts, the refusal is a 429 with 117550.
- **The club's side** (the president and the secretary; audited as `members.invite-batch`,
  `members.claim-letters`, `member.guardian-end`, `member.request-decide`): `ClubMemberGuardianEnd`
  ends a guardian's link of that member with a reason (through `GuardianEnd`); the lists carry
  `ClaimState` (none / invited / letter / claimed), `Guardians` and the filter `Claim`. **`Claimed`
  now means "somebody can act for the record"** (an own account or a guardian), not "PersonID set".
- **The parents' side**: `MemberContactMineSet` (my own contact row — `MemberContacts.UserID` —
  and the member's address, at once), `MemberRequestCreate` (a correction of Name / Surname / Oib /
  BirthDate, one row per field, the OIB encrypted for the club in the controller; or `leave`) →
  the secretary's `ClubMemberRequestDecide` (an accepted correction writes the field **and a
  `MemberChanges` row**; an accepted leave marks the member as left on the club's date),
  `MemberPayerSet`. `MemberMineGet` gives own / full the sets `adults` (names, relations, who
  pays), `myContact`, `requests`; a helper's row is `HELPER_MEMBER_FIELDS` and nothing else.
- **The rule at 18** (question 10's recommendation): the daily step `guardians-age18`
  (`GuardiansAge18Run(day)`) sends the notice 30 days before (alert `guardian_age18` and a mail,
  once) and ends the links of a person of full age unless `Persons.KeepGuardians`
  (`PUT /persons/me/keep-guardians`, the member's own say).
- New alert types `member_invite`, `member_request`, `member_request_decided`, `guardian_age18`;
  mail kinds `member_invite`, `guardian_age18`.

## Sign-up and consents (PLAN §3.3, §2.6, §5.12; task 11)

Tables (DB v6): `SignupForms` (one per club), `SignupQuestions`, `SignupRequests`, `MemberConsents`. Procs in
`mysql/proc/Signup/` and `mysql/proc/Consents/`; the rules as pure functions in `signupRules.ts` (`signup.spec.ts`
holds the procs to them).

- **`MemberConsents` is APPEND-ONLY: no proc updates or deletes a row** (the spec scans every proc). One row per
  signature: purpose, `Given`, the text's version, who signed, when, the session's device, the app. Revoking adds a
  row. The only writers: `MemberConsentSet` (☰ → Privole) and `ClubSignupRequestDecide` (an approval).
- **"Has this member consent X now?" is `MemberConsentCheck(MemberID, Purpose) → Has`** (the newest row says yes;
  no row = no; internal, OUT only). **Task 18 calls it with `'photos_internal'`**; nothing else decides by reading
  the table. Its twin is `hasConsent()` in `signupRules.ts`. A row signed under an older text still holds; the
  screens report it as `Outdated` and ask again (the lawyer's question, `../ORDERTODO.md` §13).
- **Purposes**: `notice` (the legal-basis notice: not a consent) and `rules` (the club's) are required and only ever
  confirmed; six optional ones, one switch each: `photos_internal`, `public_web`, `social_media`, `live_stream`,
  `recording_archive`, `results_names`. A club's form picks which optional ones it asks (`SignupForms.ConsentPurposes`).
- **The texts and versions are `common/legal/consentTexts.ts`** (hr + en, `{{club}}`; **drafts**: `CONSENT_TEXTS_DRAFT`).
  The API serves them and stamps the version; **no DTO takes a version**. `rules` has the club's own version
  (`SignupForms.RulesVersion`, stamped whenever the text or the PDF changes). The library holds only the list of
  purposes (`app/bin/CheckLegalVersions.sh` compares).
- **Who may sign** (`MemberConsentSet`, through `MemberAccessCheck`; `maySignConsent()`): a guardian (full) of a
  minor, or the member of full age. A helper never (117302), an own account under 18 not (117573), a guardian of a
  member of full age not (117574). A helper reads no consents either. Revoking is never stopped by a club's status.
- **The public routes** (`SignupPublicController`, `/public/clubs/:Slug…`, `@Public`, throttled): the club's page
  (`ClubPublicPageGet`: only an ACTIVE club with `Clubs.PublicPage = 1`; off / not active / unknown are one **404**,
  117561; each part by its own `SignupForms.Page*` switch), its logo, the form (`SignupFormPublicGet`: an active club
  with `Open = 1`, 117562 otherwise; independent of the page's switch) and the rules' PDF. **No public proc reads a
  table that holds a person** (the spec lists them).
- **A request** (`SignupRequestCreate`): a verified account; `child` (a child the sender already has is picked —
  `PersonAccessCheck` must say `full` — or typed with mama / tata / skrbnik; under 18) or `self` (18+). The group
  wanted must take new members and **fit the date of birth** (`groupFitsBirth`; 117568 / 117569); the controller
  holds the answers to the form (`checkAnswers`) and builds what was signed (`signedOnForm`); the OIB is encrypted
  for the club (`memberOibScope`) before the proc. States: open → approved / refused / withdrawn; **a question back
  keeps it open** (`Question` / `Answer`). The OIB is cleared on refuse and withdraw.
- **An approval** (`ClubSignupRequestDecide`, the president or the secretary, audited as `signup.decide`): one
  transaction — `MemberNumberNext`, the record with today as the joining date, the contacts (the sender's own row
  first), the open stay in the group, **`MemberClaimApply`** (made or matched; the sender is the guardian), then the
  form's consents as rows dated when the form was sent. So it needs an ACTIVE club (117009 otherwise).
- The club's side: `ClubSignupFormGet / Save` (also sets `ClubGroups.TakesNewMembers` and `Clubs.PublicPage`),
  `ClubSignupRulesFileSet` (`clubs/<ClubID>/rules-<uuid>.pdf`), `ClubSignupRequestsList / Get`,
  `ClubConsentsOverview` (+ the Excel export, audited as `consents.export`), `ClubMemberConsentsGet`.
- New alert types `signup_request` (to the president and secretaries), `signup_decided`, `signup_question` (to the
  sender, with a mail: kinds `signup_decided`, `signup_question`). Realtime `club:changed` with `What` `'signups'`
  or `'consents'`. The checklist's `signupForm` line is built (the form is open).
- A JSON_TABLE text column has the connection's collation: compare it with a table column or a local as
  `j.col COLLATE utf8mb4_unicode_ci` (else "Illegal mix of collations" at run time).

## Fees: plans, the charge run, charges, HR01 (PLAN §4.3, §4.4 step 1, §5.5, §5.12; task 12)

Tables (DB v7): `FeePlans`, `FeePlanGroups`, `MemberFeeRules`, `ChargeRuns`, `ChargeRunLines`, `Charges`; views
`MemberLedger`, `MemberFeeState`. Procs in `mysql/proc/Fees/`, routes in `fees/fees.controller.ts`, the rules as pure
functions in `fees/feeRules.ts` and `fees/feeReference.ts` (`fees.spec.ts` holds the procs to them by reading the SQL;
`fees.db.spec.ts` runs both on random input). **Amounts are integer euro cents. No invoice is issued. Issuing makes the
charges owed AND queues their slips (task 13, "Slips" below)**; the fee procs themselves send nothing.

- **The reference** (question 21, the plan's recommendation): model `HR01`, `<MemberNo>-<YYYYMM>-<PlanNo><K>`, `K` =
  MOD11INI over all the digits (`FeeMod11Ini`; weights 2, 3, 4 … from the right, mod 11, remainder 0 or 1 → 0, else
  11 − remainder; FINA: 10230578901 → 6, 33444555666 → 9). `FeeReference` (proc) and `feeReference()` (TS) are the
  same; NULL / null when it does not fit (member number > 999 999 999, plan number > 9999: 22 characters at most).
  `PlanNo` is the plan's number in the club (next free under a lock on the club's row, **never changed**); **plan
  number 0 is the opening balance**. `parseFeeReference()` reads a typed one back; task 14's matching reads them with
  `statementRules.ts findFeeReference` (also a wrong digit, also typed into a description).
  Examples: `HR01 1042-202703-36`, `HR01 7-202611-12`, `HR01 5-202610-03` (an opening debt).
- **One live charge per (member, plan, period)**: `Charges.Live` is NULL for a cancelled charge and
  `UK_Charges_Live (MemberID, PlanNo, Period, Live)` refuses a second one, so "cancel and issue again" works and a
  repeated run adds nothing. A season plan: one live charge per member in ANY period.
- **A plan** (`ClubFeePlanSave`): season, income type (membership / training / camp / event_fee / other; a charge
  copies it when issued, task 14's treasury entry reads it), amount, rhythm (monthly with `Months`, term, season,
  one_off with `OneOffDate`), due day 1–28, groups (`FeePlanGroups`, of the plan's season) and / or categories.
  Switched off, never deleted. `GET /clubs/:id/fees/plans` also sends `notes` (which types warn about the invoice,
  the two opinions' links): the screens carry no copy of that rule. **"Nova sezona" does not copy plans yet.**
- **Who is charged what** is `FeeRunCandidates` (plans that run in the period × members now in the plan's groups AND
  categories, not left, joined by the period's end; `other_plan` rules swap plans; pairs with a live charge are
  dropped). **What they pay** is `FeeMemberPlanAmount` (= `chargeAmount()`): an exemption wins; else percents are
  added (max 100), taken off rounded half up, then the amounts; never below zero. A rule (`MemberFeeRules`: discount /
  exempt / other_plan, reason, from–to by month) is ended, never edited.
- **The run**: `ChargeRunDraftDo` makes or refreshes the club's one draft for a period (lines corrected by hand —
  `Edited` — stay; a draft with nothing to issue is deleted and answers RunID 0); `ChargeRunIssueDo` turns the lines
  that are not skipped / exempt / zero / of a member who left into `Charges`. Both run inside the caller's
  transaction: `ClubChargeRunDraft` / `ClubChargeRunIssue` (the treasurer, **also in `setup`**) and
  **`ChargeRunsDaily(day)`**, the daily step `charge-run` (05:00): for ACTIVE clubs only (PLAN §5.11), from the club's
  day on, once per period — club day ≤ 15: this month, later: next month (`runPeriodFor()`) — and with
  `Clubs.AutoIssueCharges` issued at once in nobody's name. A member who leaves drops out of drafts
  (`ClubMemberLeftSet`) and gets no charge by any path (117614).
- **A charge**: open / partly / paid (`PaidCents` = its active allocations: `ChargePaidRecalc`, task 14) / cancelled / written_off.
  `ClubChargeStatusSet` (cancel | write_off) needs a reason (≥ 3 characters); cancel only with nothing paid (117621);
  `ClubChargeEdit` only while `PaidCents = 0` (117611: cancel and issue again with `ClubChargeIssueOne`). No proc
  deletes a charge or changes a reference. **Audited** (`runAudited`, refusals too): `fees.run-issue`,
  `fees.charge-issue`, `fees.charge-edit`, `fees.charge-cancel`, `fees.charge-write-off`, `fees.opening`,
  `fees.openings-import` (target types `charge_run`, `charge`, `member`, `club`).
- **Opening balances** (`FeeOpeningInsert`, the one writer): one live per member; a debt is `Kind 'opening'` with a
  reference; a credit is `Kind 'opening_credit'`, no reference, `PaidCents` = how much of it was used (task 14: the credit
  rule spends it on the member's open charges; its Status stays open). By hand, or from a small Excel / CSV (member number + amount; below zero = credit):
  `POST /clubs/:id/fees/openings/import` without `Apply` is the check (`checkOpeningRows`), with `Apply=1` the same
  file is checked again and the good rows written; the file is not kept.
- **The member card is the view `MemberLedger`** (debit / credit lines; the card = the view in date order with a
  window sum). Task 14 added the payments (credit lines, EntryKind `payment`, PlanName = the method, Status active |
  undone); the card also carries `payments`, `allocations` and `state.CreditCents`. `MemberFeeState` = balance, overdue, `FeeState` ok | warn (owes:
  something overdue) | bad (owes long: the oldest overdue charge is as old as **the club's opomena step**, `OwesLongDays`, 21 by
  default -- task 15; `OWES_LONG_DAYS` is the default). Nothing else works "owes" out.
- **Who sees what** (in the procs; a column a role may not see is absent): the treasurer and the president everything
  (every `Club*` fee proc refuses the rest with 117002); `ClubMemberFeesGet` answers by role — `card` | `owes` (the
  secretary: `Owes` 0/1 only) | `icon` (a coach / team manager, for a member now in their groups: `FeeState` only).
  `ClubMembersList` rows carry `Owes` (wide), `FeeState` + `BalanceCents` (treasurer), `FeeState` (coach: the
  roster's icon, never an amount). Parents: `MemberFeesMine` / `MemberFeesMineGet` through **`MemberFeesAccessCheck`**
  (own, guardian, a helper only as the named payer: 117302 otherwise); only issued charges, never the club's reasons;
  `payee` = the club's default account (where to pay until the slip); nothing while the club is in `setup`.
- Realtime `club:changed` with `What` `'fees'`. New 403s: 117601, 117606, 117608, 117609, 117616.

## Slips: HUB-3A, PDF417, the mail, "Plati", the link (PLAN §4.4, §5.5; task 13)

Table (DB v8): `Slips` (one per charge and payer, AS SENT: who, `MailState`, the link's `TokenHash`, `ReplacedAt` /
`ReplacedBySlipID`); view **`SlipCharges`: what a slip prints except the payer, and `SlipState`** (open | replaced |
cancelled | paid | written_off | unavailable | noAccount | none). A slip's values are never stored: the PDF, the page
and "Plati" are drawn from the charge NOW (a partly paid charge asks for the rest). Procs in `mysql/proc/Slips/`, code in
`src/modules/core/slips/`.

- **The payload is `hub3.ts`** (copied from iZgrada): 14 fields, each + LF, UTF-8, lengths in CHARACTERS (`HUB3_MAX`:
  payer 30/27/27, recipient 25/25/27, IBAN 21, model 4, reference 22, purpose 4, description 35), only the allowed
  characters, a longer text CUT, the amount in cents padded to 15. Source: HUB, "UPUTA o upotrebi PDF417 2D bar koda …
  Prilog A", v6, rujan 2022. (https://www.hub.hr/sites/default/files/inline-files/2DBK_EUR_Uputa_1.pdf).
  **`hub3.spec.ts` builds the spec's worked example byte for byte, reproduces HUB's own barcode image module for module
  (its SHA-256), and decodes symbols and a whole slip PDF back** (zxing). The symbol: `common/pdf/pdf417.ts` (bwip-js
  matrix; 0,254 mm modules, rows 3:1, ECL 4, 9 columns, byte compaction), drawn as vectors in the PDF, as one SVG path for
  the screens (`pdf417SvgPath`) and as a PNG for Share (`pdf417Png`).
- **The fields** (`slipRules.ts slipHub3Fields`): the open rest; the PAYER (the caller in "Plati", the slip's payer on the
  link and in the mail, the club's payer contact in the batch); the payer's address = the member's, **never for a
  helper** (and never in the batch: the treasurer does not see addresses); the RECIPIENT = the default account's
  `HolderName` (exactly as the bank has it; '' = the club's `LegalName`) + the club's address; the default IBAN; `HR01` +
  task 12's reference; purpose **`OTHR`** (ISO 20022 has no membership code; a service code would claim a tax position:
  `hub3.ts SLIP_PURPOSE_CODE`); the description `slipDescription()` = "Trenarina U11 11/2026 Luka H." (always Croatian;
  the plan's name is cut, never the period or the child).
- **The ONE place a slip is made: `SlipsMakeForCharge(charge, replace)`** — called in the issuing transaction by
  `ChargeRunIssueDo` (via `SlipsMakeForRun`: the treasurer's "Izdajte" and the daily auto-issue), `ClubChargeIssueOne`,
  `FeeOpeningInsert` (a debt), `ClubChargeEdit` (a changed amount: `replace` 1) and `ClubSlipsSend`. One slip per payer of
  **`MemberPayersFill`** (task 10's rule moved there from `MemberPayersGet`, which now selects it: own of full age |
  named | every guardian; never a minor's own address). **Nothing in setup** (`ClubSendCheck 'parents'`), **nothing
  without a default account** (`ClubSlipAccountCheck`, 117624) — the charges are issued anyway and the answer says why
  (`Slips`, `SlipsHeld: setup | noAccount`); "Pošaljite neposlane" (`ClubSlipsSend`) makes them later. Cancelling marks
  queued mails `dropped`; a reissued charge marks the old slips replaced.
- **The mail: `SlipMailWorker`, minute job `slip-mails`** (kicked by the fee routes): `SlipMailClaim` takes queued slips of
  ACTIVE clubs with an account **by (payer, member) — one mail per payer and child** — the worker makes a UUIDv4 token
  per slip, renders the PDF (all the pair's slips; the letter in the payer's language, the HUB-3A form in Croatian),
  mails it ATTACHED (kind `slip`) with `<web>/u/<token>` per slip (`fixLinks.slipLink`), then `SlipMailDone` stores ONLY
  the hashes and writes ONE alert `slip_new` (RefID = the member; push text "Nova uplatnica: …"). No address: `noEmail`,
  the alert only. The mail log keeps the PDF's name and the link with the token stripped; the code profile's API log
  prints the links (the e2e finds a slip's token by hashing them).
- **The routes**: `GET /fees/mine/charges/:id/slip` (+ `/pdf?Lang=`, `/png`) through `MemberFeesAccessCheck`
  (`MemberSlipGet`); `GET /public/slips/:token` (+ `/pdf`, `/png`; `@Public`, throttled 30/min, noindex, the token masked
  in the access log; `SlipPublicGet`: an unknown / erased token is a 404 117625; **a dead link answers its State and the
  club's name only**; the first read stamps `LinkOpenedAt`); the club's `GET /clubs/:id/fees/slips`, `POST …/send`
  (audited `fees.slips-send`), `GET …/batch?RunID=&Period=&GroupID=&ChargeID=` (one page per open charge, ≤ 1000,
  audited `fees.slips-batch`), `GET …/sample` (+ `/pdf`; the board in ANY status: a made-up "Luka H." with member number
  0 — its reference matches nobody — the club's real recipient and account, the mail's HTML). `slipViews.ts` shapes every
  answer: `slip`, `copy` (exactly the barcode's values) and `barcode` (`Path`, `Cols`, `Rows`) only while `open`; the
  PDF / PNG of a slip that is not open: 117626 (117624 no account, 117627 club not taking payments).
- **The token's life** (`SlipState`, its twin `slipState()`): paid / cancelled / written off → dead and says so;
  cancelled and issued again (a newer live charge of the same member, plan and period) or the amount changed →
  "replaced". No time limit. `AdminUserErase` clears the payer and the hash (the club's record stays); the export lists
  `slipsSentToYou`.
- New: alert type `slip_new`, mail kind `slip`, audit actions `fees.slips-send`, `fees.slips-batch`, codes 117624–117628,
  42119. **Task 14** (payments) needs nothing here: a payment moves `PaidCents` / `Status` and every slip follows. **Task
  15** (reminders) reuses `slipPdf.ts drawSlipPage` and `MemberPayersFill` (done).

## Statements and matching: camt.053, CSV, payments, credit, cash (PLAN §4.5, §4.3 step 6, §5.5, §5.12; task 14)

Tables (DB v9): `BankStatements`, `BankTransactions`, `CsvMappings`, `Payments`, `PaymentAllocations`, `PayerHints`,
`CashCounters`; the view **`MemberCredits`** (never a stored balance). Procs in `mysql/proc/Statements/`, code in
`src/modules/core/statements/`. The treasurer and the president only (**cash too: PLAN §9 question 13**); every route audited.

- **The import** (`POST /clubs/:id/statements`, multipart `file`, ≤ 5 MB / 5000 lines): `ClubStatementCheck` asks who may and
  whether THIS FILE (its SHA-256) came before (`Known 1`: nothing added) BEFORE the file is read further. **camt.053** goes
  through `xmlEvents.ts` -- a one-pass event reader that REFUSES any `<!DOCTYPE` / `<!ENTITY` and every entity but the five
  predefined (117644: no external entity, no expansion), and anything not well formed (117643) -- then `camt053.ts` (by
  element name, any version; booked entries only, EUR only, one account per file; a batch entry with per-transaction amounts
  = one line each). **A CSV / Excel export** (`statementCsv.ts`): the header found in the first 30 rows, the columns guessed
  by `CSV_SYNONYMS` (a new bank's header = one word there), and **the mapping confirmed once per header** (`NeedsMapping 1` →
  the client sends `Mapping` + `HeaderRow`; remembered in `CsvMappings` by `headerKey`); a row with a day and no amount
  (or the reverse) answers `NeedsMapping` with `Problem { Code 117649, Row }`; "Ukupno" lines are passed over. The file is
  kept at `statements/<ClubID>/<uuid>.<ext>` (`KEPT_PREFIXES`: never swept) and never rendered (`GET /statements/:id/file`
  is an audited download).
- **The same line twice adds nothing**: `lineKeys()` -- `r:<bank ref>` when the file's reference is unique in it, else `h:` +
  SHA-256 of day | in/out | amount | IBAN or folded name | reference or description | its n-th place among identical lines
  (two equal payments of a day stay two); `UK_BankTransactions_Line (BankAccountID, LineKey)`. A line from a camt.053 and
  the same one from a CSV are one only when both carry the bank's reference.
- **Our reference** (`findFeeReference`): the structured model + reference (HR01 only; "HR011042-..." and digits run
  together are split by the month), then the description ("HR01 5-202611-27", or "5-202611-27" alone); the valid control
  digit wins, else the first whose P1 is a member number. Stored on the line (`RefFound / RefValid / RefMemberNo /
  RefPeriod / RefPlanNo`).
- **`BankLineMatch` is the one matching proc, per line**: (1) a valid reference naming one live charge, open, **amount =
  what is still open**, `AutoOff 0` → `BankLinePay` kind `exact`: **paid with no click** (DecidedBy NULL); (2) the charge
  paid / closed / another amount, or only P1 finds the member → **suggested** (`Why` amountDiffers | chargePaid |
  chargeClosed | manualOnly | wrongDigit | noCharge); (3) no reference → `PayerHints` by the IBAN's keyed hash
  (`payerIbanScope`), then by the folded name, then ONE member's full name in the text, then ONE member's payer contact →
  **suggested, never paid**; several → unmatched with `Candidates`; (4) unmatched. Outgoing lines are `outgoing` and get their suggested
  expense entry at once (task 22: `TreasuryLineEntryMake`).
  **`BankAllocationDefault` is the one "where the money goes" rule**: the named charge, then the oldest open (due date, id),
  the rest a credit -- for the stored suggestion, for Accept (worked out again NOW) and for a member picked without charges.
- **`PaymentMake` is the one place a payment is made** (`BankLinePay` for a line, `ClubCashPaymentAdd` for cash): it checks
  the allocations (each an open fee / opening debt of THIS member, ≤ what is open, together ≤ the amount: 117641), writes
  the payment, its allocations, the charges' `PaidCents` / status, drops queued slip mails of a now paid charge, runs
  **`MemberCreditApply`**, then **`TreasuryPaymentHook(payment, 'made')`** (task 22: the payment's treasury entries; on `'undone'` their
  storno -- "Treasury" below). `ChargePaidRecalc` is the one place a charge's paid amount moves after that.
- **The credit pays the next charge** (`MemberCreditApply`, oldest opening credit first, then payments' unallocated rest; on
  the oldest open charges): called by every issuing proc **before its slips** (`ChargeRunIssueDo` per charge,
  `ClubChargeIssueOne`, `FeeOpeningInsert`), by `PaymentMake` and by `ClubPaymentUndo` -- so a credit never sits beside an
  open charge. **A charge paid in full by a credit gets no slip.** A credit that existed before v9 is applied the next time
  something happens to that member (the demo seed applies the demo's).
- **The treasurer's decisions** (`/bank-lines/:id/accept | assign | not-fee | ignore | reopen`, `/statements/:id/rematch`,
  `/payments/:id/undo`): accept and assign learn the payer (`PayerHintLearn`, also on an exact match); **not a fee keeps
  `NotFeeType`** (ticket, bar, rental, sponsorship, donation, grant, other; task 22 added `transfer` = a deposit from the cash box) **and makes
  its treasury entry in the same call**; ignore needs a reason; reopen
  and **undo set `AutoOff`: that line is only ever SUGGESTED again**. **Undo** (`ClubPaymentUndo`, a reason) reverses the
  payment and EVERY allocation it made (also those the credit rule made later), reopens the charges, puts the line back to
  unmatched; nothing is deleted. `ClubChargeStatusSet`'s 117621 (cancel with a payment) is answered by undoing first.
- **Cash** (`POST /fees/members/:id/cash`; srv's member card and the app's "Klub" mode): **`CashNumberNext(club, year,
  'confirmation')`** gives the confirmation's number inside the transaction (a locked counter row: no gaps, a rollback takes
  its number back; `CashCounters` already has task 22's `uplatnica` / `isplatnica` kinds). The controller then mails the
  **confirmation PDF** (`paymentConfirmation.ts`: "NACRT", "Ova potvrda nije račun", STORNIRANO when undone; mail kind
  `payment_confirmation`) to `MemberPayersFill`'s payers -- **only when `ClubSendCheck 'parents'` passes** -- and stamps
  `ClubPaymentMailed`. `GET /payments/:id/confirmation` (the club), `GET /fees/mine/payments/:id/confirmation`
  (`MemberPaymentGet`: `MemberFeesAccessCheck`); a bank payment has none (117653).
- **The balance check** (`ClubStatementsList`): `BalanceOk` = opening + the FILE's booked lines (new and known) = closing
  (NULL for a CSV: no balances); `GapBefore` = the account's previous statement (by period) closes at another balance or
  its bank number is not one less -- "a statement is missing". Dates alone are not compared (weekends).
- **"Plaćeno" at once**: every writing proc answers `watchers` (`MemberFeeWatchersFill`: the member's own account, full
  guardians, a named payer -- only in an ACTIVE club) and the controller emits **`fees:changed { MemberID }` to each user's
  room**, plus `club:changed` 'fees' / 'statements' to the club's.
- New: error codes 42120–42126, 117631–117653 (403: 117631, 117635, 117642); audit actions `statements.import | file |
  rematch | line-accept | line-assign | line-not-fee | line-ignore | line-reopen | payment-undo | cash` (target types
  `statement`, `bank_line`, `payment`, `club`, `member`); mail kind `payment_confirmation`; export sets `paymentsOfYou`,
  `statementsImportedByYou`, `bankLinesDecidedByYou`, `csvMappingsSetByYou`, `paymentsHandledByYou`,
  `paymentAllocationsByYou`; erase clears the ids, the names stay. **Task 15** reads "the last statement import older than 10
  days" from `BankStatements.ImportedAt` per club; **task 22** filled `TreasuryPaymentHook` and gives every `not_fee` /
  `outgoing` line its entry (`TreasuryEntryID`); reopen (`ClubBankLineReopen`) now stornos a line's entry instead of refusing (117636 gone there).
- **Built on hand-made samples** (`bin/makeStatementSample.js`; PLAN §10 step 5): no real bank file has been seen.

## Reminders and debtors (PLAN §4.6, §5.5, §5.11, §9 question 22; task 15)

Tables (DB v10): `DunningSteps` (one row per club and step; **no row = the plan's default**), `DunningPauses`, `DunningSent`; the alert
type `fee_reminder`; `Clubs.ReminderSteps` (task 02's unused JSON) is gone. Procs in `mysql/proc/Dunning/`, code in
`src/modules/core/dunning/` (`dunningRules.ts` = the pure twins; `dunning.spec.ts` reads the SQL, `dunning.db.spec.ts` runs it).

- **The steps** (`DunningStepsFill` is the ONE place of the defaults in SQL, `DUNNING_DEFAULTS` its twin): `before` -3 (push), `after` 7
  (push + mail with the slip), `warning` 21 ("opomena": mail with the slip and the member card), `monthly` every 30 days after the
  warning. Each: on/off, days, Push, Email, WithSlip, WithCard, the club's text hr / en (NULL = `DUNNING_TEXTS`, placeholders
  `{{club}} {{member}} {{amount}} {{due}}`). Saved by `ClubDunningStepsSave` (treasurer / president; `checkSteps` first: 42127, the
  proc again: 117662). **The warning's days are also "owes long"** (`MemberFeeState.OwesLongDays`: the coach's icon).
- **`DunningCandidatesFill(club, day)` is THE rule** (the run and the preview both call it): the club's `Stop` -- `notActive`
  (`ClubSendCheck 'parents'`), `noStatement` (an active account, no import ever), `statementOld` (the last `BankStatements.ImportedAt`
  more than 10 days before the day; a club with no account is never stopped by this) -- then per open fee / opening debt the HIGHEST
  step reached that is on (`stepFor()`; `before` only for a charge issued before its window), and its Status in this order: `sent`
  (any `DunningSent` row of that charge, step and round: ONCE PER STEP) | `stopped` | `paused` | `paidToday` (an active allocation made
  on / after the day, or a payment dated so) | `noPayer` | `due`. The payers are **`MemberPayersFill`'s** (never the child, never the
  club's typed contacts, no chat).
- **The daily step `dunning`** (09:00; `DunningRun(day, 0)`): per ACTIVE club with open charges, one transaction under the club's row
  lock, ONE ROW PER (charge, step, round, payer) queued (`INSERT IGNORE` + NOT EXISTS + `UK_DunningSent_Once`). Nothing is sent there.
  **"As of" a day** (code profile): `POST /admin/jobs/run { Step: 'dunning', AsOf }`; one club: `DunningRun(day, ClubID)` in SQL.
- **The worker `dunning-messages`** (minute job, kicked by the step): `DunningMessageClaim` first DROPS what changed since the run
  (paid, cancelled, written off, paused, the club not active, the payer erased), then takes rows BY (payer, member, day): ONE MESSAGE
  per payer and child -- the highest step's text in the payer's language (`dunningMessage()`), the mail (kind `fee_reminder`) with ONE
  PDF (the open charges' slips + for an opomena the card, `DunningMemberCardGet`) when the step mails, and through `DunningMessageDone`
  ONE alert `fee_reminder` (RefID = the member; the push body is the text) when the step pushes or there is no address (`noEmail`).
  States: queued, sending, sent, alerted, noEmail, failed (not retried), dropped (+ `DropReason`).
- **Pause** (`ClubDunningPauseSet / End`, `/fees/members/:id/dunning-pause`, `/dunning-pauses/:id/end`): an end day (after today, ≤ a
  year), a reason ONLY the treasurer and the president see (never the export); one open pause per member.
- **Who sees what**: `ClubDunningGet` (steps, Stop, counts, the PREVIEW of a day, pauses), `ClubDunningSentList` ("Poslano") and the
  Excel are the treasurer's and the president's; **`ClubDebtorsList` answers each role its shape**: `full` (amounts, since, the last
  reminder, the pause and its reason) | `owes` (the secretary: names) | `icon` (a coach: FeeState of their groups). The card
  (`ClubMemberFeesGet`) also carries `dunningPause` and `dunningSent`. Another preview day only in the code profile (118602).
- Audited: `dunning.settings`, `dunning.pause`, `dunning.pause-end`, `dunning.debtors-export` (target types `club`, `member`,
  `dunning_pause`). Export `remindersSentToYou`, `reminderPausesByYou`, `reminderStepsSetByYou`; erase clears the ids and drops a
  queued reminder. Realtime `club:changed` 'dunning'. The default texts are DRAFTS (`../ORDERTODO.md`).

## Calendar: events, series, RSVP, reminders (PLAN §4.7, §5.6, §5.11; task 16)

Tables (DB v11): `Events`, `EventGroups`, `EventExceptions`, `EventReplies`, `EventRsvpReminders`; `Clubs.ManagersEditEvents` (default 1);
alert types `event_cancelled`, `event_changed`, `rsvp_reminder`; queue kind `rsvp`; mail kinds `event_notice`, `rsvp_reminder`. Procs in
`mysql/proc/Events/`, code in `src/modules/core/calendar/` (`calendarRules.ts` = the twins; `calendar.spec.ts` reads the SQL,
`calendar.db.spec.ts` runs both). weAndMe's calendar (docs/reference/) hung on the household; this one hangs on the club and its groups.

- **Times are ZAGREB'S WALL CLOCK** (`Events.StartLocal / EndLocal`, the one local time in the database, on purpose): "every Monday at
  17:00" stays at 17:00 across a change of the clocks; each occurrence's UTC instant is `CONVERT_TZ(…, 'Europe/Zagreb', 'UTC')` per day.
  A series is WEEKLY on chosen days (`RepeatDays`: bit 0 Monday … bit 6 Sunday = MySQL's `WEEKDAY()`) until `RepeatUntil` (≤ 366 days);
  an occurrence lasts ≤ 14 days. **`EventOccurrencesFill(club, event, from, to)` is THE ONE PLACE a series becomes occurrences**
  (`tmpEventOcc`; exceptions applied; a moved one is found by the day it now starts on) -- lists, notices, clashes and reminders read it.
- **An occurrence is (EventID, OccurDate = its ORIGINAL day)**: the key of `EventExceptions` (moved ≤ 7 days, re-placed, a note,
  cancelled + reason) and of `EventReplies`. "This and the following" ends the series the day before and makes a NEW event
  (`SplitFromEventID`); that day's and later exceptions and replies move to it (`EventUpdate` / `EventCancel` scope `following`).
  A whole event is cancelled by `Events.CancelledAt`; `EventRestore` takes a cancellation back; `EventDelete` only while nobody answered.
- **The list of an occurrence** (`EventOccMembersFill`): members whose stay in one of the event's groups covers its day (`FromDate <= day <
  ToDate` or open) and who had not left by then -- a member who moves or leaves drops out of the FUTURE lists only.
- **Who writes: `EventWriteCheck(user, club, groups)`** -- the president and the secretary any event; a coach (a team manager while
  `ManagersEditEvents`) only an event whose EVERY group (old and new) is theirs: 117701 (403). Any club role READS the club's calendar
  (`ClubEventsList`); the RSVP list (`EventGet` 'replies') is the board's and the coaches' of one of its groups. Parents read through
  `EventMyMembersFill` (MemberAccessCheck's rule on a list, as `MembersMine`; no club in requested / setup) and act through
  `MemberAccessCheck` (`EventReplySet`).
- **RSVP: `EventReplySet` is the one writer** (`replyDecision` its twin, in its order): own / guardian / HELPER until the deadline (start −
  `RsvpDeadlineHours`), a writer of the event ('staff', for someone who phoned) until the end; "no" may need a reason. One row per
  (occurrence, member), with `ByLevel`, `ByUserID`, `ByName`; never deleted.
- **The notices: `EventNotify`** (called by update / cancel / restore inside their transaction): only when `ClubSendCheck 'parents'`
  passes, only occurrences STILL TO COME, one alert per adult (own, guardians, helpers of the listed members + the groups' coaches, never
  the actor), the sentence in each adult's language; sets `alerts`, `mails` (adults WITHOUT a push token), `notice`. The controller hands
  them to `EventNoticesService` (fanOut = socket + push; the mail `event_notice`; `events:changed` to the 'watchers'; `club:changed`
  'events'). A new event and a reply notify nobody (socket only). Not audited (a team's week is not an admin action).
- **The clash warning: `EventClashesSelect`** after a create / update: the same place (id, or folded typed text), overlapping times,
  today .. +120 days; the answer carries `clashes`, the save is never refused.
- **RSVP reminders: the HOURLY job `rsvp-reminders`** (a minute job with `everySeconds: 3600`, decided in `JobLockClaim`):
  `EventRsvpRemindersFeed(now)` queues, for occurrences of ACTIVE clubs whose time falls in [now − 60 min, now + 75 min): `48h` before the
  start and `deadline` = start − deadline hours − 60 min (the deadline's last hour: "at the deadline" read so it can still be answered;
  a 48h one within 2 h of it is dropped) -- one `EventRsvpReminders` row per (occurrence, step, adult with an unanswered member: once
  per step) and a `ReminderQueue` row kind `rsvp`, channel **push** for an adult with a push token, **email** without. The `reminders`
  worker mails the email channel (`reminderMail.template.ts`) and pushes the rest; `EventRsvpReminderRecheck` (from `ReminderQueueClaim`)
  withdraws a row whose members answered, whose occurrence was cancelled / moved, or RSVP switched off. A test runs the feeder as of an
  instant in SQL: `CALL EventRsvpRemindersFeed('<UTC>')`.
- Routes: `GET /clubs/:id/events?From&To&Mine&GroupID&PlaceID` (≤ 100 days), `POST /clubs/:id/events`, `GET /events/mine?From&To`,
  `GET /events/groups/:id/next` (the roster's icon), `GET|PUT|DELETE /events/:id` (`?Date=` the occurrence; PUT `{ Scope, Date, … }`),
  `POST /events/:id/cancel | restore`, `PUT /events/:id/replies`. Times in answers: `StartLocal` 'YYYY-MM-DD HH:MM' (wall clock),
  `StartUtc` / `DeadlineUtc` ISO 'Z' -- formatted IN THE PROCS (see Gotchas).
- Export `eventsByYou`, `eventChangesByYou`, `eventRepliesByYou`, `rsvpRemindersToYou`; erase clears the ids (the club's record and the
  name stay), deletes the reminders owed. **Task 17** (below) reads `EventReplies` ("no" + reason = excused) and `tmpOccMembers` for the
  sheet; "this and the following" moves `Attendance` with the replies, `EventDelete` refuses an event with a sheet (117730),
  `ClubEventsList` answers `AttMarked` / `AttCanWrite` per occurrence.

## Attendance: the sheet, the outbox's resend, the 7 days, the numbers (PLAN §4.8, §5.6; task 17)

Tables (DB v12): `Attendance` (one row per occurrence -- `(EventID, OccurDate)`, the original day -- and player, `Kind 'member'`; and per
occurrence and coach present, `Kind 'coach'` with `CoachUserID` + `CoachName`), `AttendanceChanges` (APPEND-ONLY). No sheet header: "taken" =
it has rows. Procs in `mysql/proc/Attendance/`, code in `src/modules/core/attendance/` (`attendanceRules.ts` = the twins; `attendance.spec.ts`
reads the SQL, `attendance.db.spec.ts` runs it). **A sheet is never deleted**: no proc deletes a row, the FKs RESTRICT, `EventDelete` refuses.

- **`AttendanceAccessCheck(user, event, day)` is THE rule** (leaves `tmpEventOcc` holding the occurrence): READ the president, the secretary, a
  coach or team manager of ONE of the event's groups (117721, a 403); WRITE (`_WriteCode`): `ClubWriteCheck`, not cancelled (117722), its day
  come in Zagreb (117723), then the board any time; a coach until the 7th day after the day it was held (117725); a team manager as a coach only
  while `Clubs.ManagersTakeAttendance` (117724). Setup is fine (nothing is sent).
- **`AttendanceMarkApply` is THE ONE WRITER of a row and the only writer of `AttendanceChanges`** (internal, no transaction): no row → new;
  `TappedAt` < the row's `MarkedAt` → **stale** (an offline phone's older tap loses); same status and reason → **same** (nothing logged; a
  NEWER agreeing tap moves `MarkedAt` on); else **changed** (the log row, then the update). `MarkedAt` / `TappedAt` are the PHONE'S tap instant
  (UTC, ms, `DATETIME(3)`), clamped to the server's now. So THE SAME BATCH SENT TWICE CHANGES NOTHING.
- **`AttendanceSave(user, event, day, AllPresentAt, Marks JSON)`** (`PUT /events/:id/attendance`): the access check, the marks validated into
  `tmpAttMarks` (on the list → its group; already on the sheet → as it is; `Guest 1` → a member of the club in a group that day, 117732; else
  117726; a coach: an active coach / team-manager role or already on the sheet, 117731; a coach is present | absent, 117727), one transaction under
  the event's row lock: **"Svi prisutni" INSERTS ONLY THE MISSING ROWS** (an RSVP "no" → excused with its reason, `FromRsvp 1`; the caller as a coach
  present when a coach / team manager of its groups), then each mark in `Idx` order through the writer. Answers `results` per mark (a refused one
  carries its code), `saved`; the controller adds the fresh sheet and emits `club:changed` 'attendance'.
- **`AttendanceRowsFill(club, from, to)` is WHAT THE NUMBERS COUNT** (`tmpAttRows`): rows of occurrences by the day they START now, never a cancelled
  one. **THE PERCENT** (every `Percent`): `(200·(P+L) + n) DIV (2·n)`, n = P + L + A -- integer half up; **excused never counts against, a guest's
  appearance is `Guest`, never in a percent**; NULL when n = 0 (`attendancePercent`). `ClubAttendanceStats` (the board every group; a coach /
  team manager their own -- 117728; rows of a joint training's other group dropped, guests kept): totals, groups, kinds, players, coaches
  (sessions, minutes), sheets. `MemberAttendanceGet`: staff (the board; a coach of a group the member is NOW in) or the member's adults through
  `MemberAccessCheck` (own / full / helper; not in requested / setup) -- 117501 otherwise; the parents' `recent` has NO `ByName` column.
  `ClubAttendanceExport` + `attendanceExport.ts`: the Excel per group and period, audited `attendance.export`.
- Routes: `GET|PUT /events/:id/attendance` (`?Date=`), `GET /events/:id/attendance/guests?Date&Q`, `GET /clubs/:id/attendance?From&To&GroupID`
  (≤ 366 days), `GET /clubs/:id/attendance/export?GroupID&From&To`, `GET /members/:id/attendance`.
- The sheet carries NO medical column: the icon is task 20's `GET /medical/events/:id?Date=` (a logged look). Export sets `attendanceMarkedByYou`, `attendanceChangesByYou`,
  `attendanceAsCoach`, `attendanceOfYou`; erase clears `ByUserID` / `CoachUserID` (the names stay).

## Chat: Svlačionica with the ten safeguarding rules (PLAN §4.9, §5.6, §5.7; task 18)

Tables (DB v13): `Conversations`, `ConversationMembers`, `Messages`, `MessageHidden`, `MessagePhotos` (`chat/<ClubID>/…`), `MessagePolls`,
`MessagePollOptions`, `MessagePollVotes`, `MessageReactions`, `MessageReports`, `MessageKept`, `MessageKeptOpens`, `ConcernReports`,
`ConversationMemberLog`, `ChatExclusions`; `ClubGroups.ParentsChat`; `Clubs.ParentChats` / `PhotosInMinorsChats` (since v1, Postavke kluba). Procs
in `mysql/proc/Chat/` (52), code in `src/modules/core/chat/` (`chatRules.ts` = the twins; `chat.spec.ts` reads the SQL, `chat.db.spec.ts` runs it).
weAndMe's messages (DB 50) ported onto the club: `ConversationAccessCheck` the one membership rule, `MessageInsert` the one insert.

- **Kinds**: `group` / `parents` / `staff` / `board` are SYSTEM conversations (`SystemKey` `group:<GroupID>`, `parents:<GroupID>`, `staff`,
  `board`), made, filled, closed and reopened ONLY by **`ChatRosterSync(ClubID)`** -- THE ROSTER RULE (its header lists the 7 steps;
  twins `rosterWant` / `autoGuardians`). `custom` (staff make it, `ConversationCustomCreate`), `direct` (`direct:<low>:<high>`,
  `ConversationDirectEnsure`), `player` ("Poruka igraču i roditeljima", `player:<MemberID>:<UserID>`, `ConversationForMemberEnsure`).
- **The roster follows the club IN THE SAME CALL**: `ChatRosterSync` (internal, no transaction, idempotent) is called before the COMMIT of
  `ClubMemberSave`, `ClubMemberGroupsSet`, `ClubMemberLeftSet`, `ClubImportApply`, `ClubSeasonNew`, `ClubSignupRequestDecide`,
  `ClubMemberRequestDecide`, `ClubGroupSave`, `ClubGroupCoachesSet`, `ClubRoleAdd`, `ClubRoleRemove`, `ClubRoleGroupsSet`, `ClubGroupParentsChatSet`;
  **`ChatRosterSyncPerson(PersonID)`** (every club of that person) by `GuardianAttach`, `GuardianEnd`, `GuardianLevelSet`, `GuardianInviteAttach`,
  `MemberClaimApply`, `PersonUpdate`. **A new proc that changes groups, stays, roles, guardian links or a birth date calls one of the two**
  (`chat.spec.ts` lists them). The daily step `chat-roster` (`ChatRosterSyncAll`: birthdays at 16 / 18); every add / remove is a
  `ConversationMemberLog` row that the minute job `chat-roster-notify` turns into `conversations:changed` to those users.
- **Standing** (`ChatStandingGet`, through `ClubAccessGet`): staff = an active club role; player = an own active record, 16+ by the record;
  guardian / parent = a FULL guardian of an active member. **Helpers (pratnja) have none: no conversation, no chat (117809).**
- **`ConversationAccessCheck(user, conversation) → ClubID, Kind, HasMinors, Code, WriteCode`**: only the caller's OWN OPEN member row reads (117801,
  a 403, for anyone else -- the president and our admin included); WRITE: setup = staff only (117009), `ClubWriteCheck`, closed (117802),
  `ClubSendCheck` (parents / staff), a direct chat's pair checked again (`ChatDirectCheck`). Every message / poll / photo / reaction / report / read
  proc starts with it.
- **THE TEN RULES and where each is enforced** (also `chatRules.ts`' header; one `describe('RULE n: …')` each in `chat.spec.ts`):
  1. **No private chat adult ↔ minor**, except the minor's guardians: `ChatDirectCheck` 117806 (the app then offers the three-way),
     `ChatPickCheck` 117842, `ConversationForMemberEnsure` 117830, `ChatRosterSync` step 6 (a minor with no guardian in a made conversation goes).
  2. **Guardians are in every conversation with their child and another adult**: `ChatRosterSync` step 5 (`Source 'auto'`), not removable
     (`ConversationMembersSet` 117826), cannot leave (`ConversationLeave` 117826), can mute.
  3. **Under 16 no account, the guardians instead**: `ChatRosterSync` (a player's UserID only from 16 by the RECORD's birth date; none = minor),
     `ChatStandingGet`, `ConversationForMemberEnsure` (the guardians alone under 16).
  4. **Direct chats** staff ↔ an adult; parent ↔ parent only with `Clubs.ParentChats` and a current group in common (117807); minors none:
     `ChatDirectCheck`, on create AND on every write (`ConversationAccessCheck`).
  5. **No contact details**: `ConversationGet`, `ChatPeopleGet`, `ConversationsMine` return names, standing, roles, relation and children's
     names only (`chat.spec.ts` checks the columns).
  6. **Photos with minors only when the club allows**: `MessagePhotosSend` 117810; `ConversationPhotoCheck` lists who has no
     `photos_internal` (`MemberConsentCheck`).
  7. **Report a message**: `MessageReportCreate` copies the message's ciphertext (still `chat:<ConversationID>`) into `MessageReports.BodyEnc`
     (the notes are sealed for `chat-report:<ClubID>`), alerts `chat_report` to the safeguarding contact and the presidents; `MessageDelete`
     keeps a reported message's pictures.
  8. **Deleted for everyone with minors = kept 90 days**: `MessageDelete` (`MessageKept`, `KeptUntil`); **`ClubChatKeptOpen`** -- the
     safeguarding CONTACT only (117833), a reason 10..500 (117834), a `MessageKeptOpens` row BEFORE the text, audited `chat.kept-open`;
     `ChatKeptPurge` (daily `chat-kept-purge`) removes it after 90 days (unless a report still names the message).
  9. **No back door**: `ConversationAccessCheck` (own row only); our admin gets counts (`AdminClubChatCounts`, `GET /chat/admin/clubs/:id`); the
     admin's export of an account opens no text (`openExportedMessages(…, () => null)`).
  10. **A concern**: `ConcernReportCreate` (any standing, any club status; `ConcernReports.BodyEnc` for `concern:<ClubID>`), alert `chat_concern` to
     the contact, or the presidents when none; the app's form carries police 192 and ZoS čl. 29/2.
- **Who receives** (`ChatSafeguardingWho`): reports → the contact + presidents; kept copies → the contact only; concerns → the contact, else the
  presidents; the contact must still hold a role. `ClubChatSafeguardingGet` (the list, no text), `ClubChatReportGet` / `ClubConcernGet` (the
  text), `…Handle` (a note, encrypted; audited `chat.report-handle`, `chat.concern-handle`).
- **Encryption**: the controller seals every text before the proc and opens it after (`chat.service.ts` `sealBody` / `openBody`; 117844 without
  the key); a poll's options too. A proc never sees a plain text, no log carries one (no body in any summary or alert: an alert says the
  club's name). The push is the API's (`chatNotify.service.ts`: sender + a 140-character preview, data `conversationID`).
- **Realtime**: `message:new` (with the opened text) and `conversations:changed` go to each member's OWN room; `conversation:join` →
  `ConversationRoomCheck` → room `conv:<id>` for `message:changed`, `message:read`, `conversation:typing`; `emitToConversation` evicts a socket
  whose user is no longer a member.
- **Task 21 uses** `ChatRemoveFromMinors(ClubID, UserID, Reason, ByUserID)` (an open `ChatExclusions` row + `ChatRosterSync`: out, AS STAFF, of every
  conversation with minors, kept out) and `ChatExclusionLift` from `ChildWorkBanCreate` / `ChildWorkBanLift`. **`ChatRosterSync`'s first step is now
  `ChildWorkBanGroupsEnforce`** (a banned person leaves every current group with minors' `GroupCoaches`): chat.spec's "reviewed" list names it.
- Routes: `/chat/conversations` (+ `/:id`, `/messages`, `/photos`, `/photo-check`, `/polls`, `/read`, `/mute`, `/leave`, `/members`, `/title`,
  DELETE = hide), `/chat/people?ClubID`, `/chat/direct`, `/chat/custom`, `/chat/for-member`, `/chat/groups/:id/parents-chat`, `/chat/messages/:id`
  (DELETE `?ForEveryone`, `/reaction`, `/report`), `/chat/polls/:id/vote | close`, `/chat/photos/:id`; `/chat/safeguarding?ClubID`,
  `/chat/reports/:id` (+ `/photos/:id`, `/handle`), `/chat/kept/:id/open` (+ `/photos/:id`), `/chat/concern-clubs`, `/chat/concerns` (+ `/:id`,
  `/handle`), `/chat/admin/clubs/:id`.
- Export sets `conversationsOfYou`, `conversationChangesOfYou`, `conversationsMadeByYou`, `messagesYouSent` (opened for the owner),
  `messagesHiddenByYou`, `messageReactionsByYou`, `messagePollVotesByYou`, `messageReportsByYou`, `messageReportsOfYourMessages`,
  `messageReportsHandledByYou`, `messagesKeptOfYou`, `keptCopiesOpenedByYou`, `concernsByYou`, `concernsHandledByYou`, `chatExclusionsOfYou`;
  erase takes the account out of every conversation, keeps what it wrote (the name, no id), drops its reactions / votes / hidden marks.

## Announcements: a club's obavijesti, "seen by", and the contact-details check (PLAN §4.10, §4.0, §4.9 rule 5; task 19)

Tables (DB v14): `ClubAnnouncements`, `ClubAnnouncementTargets`, `ClubAnnouncementFiles` (`announcements/<ClubID>/…`, swept), `ClubAnnouncementRecipients`
(who it went to, FIXED WHEN SENT; `SeenAt` is the plan's `AnnouncementSeen`), `ClubAnnouncementEdits` (APPEND-ONLY), `ClubAnnouncementPrefs` (no row =
push and mail on). Procs in `mysql/proc/ClubAnnouncements/`, code in `src/modules/core/clubAnnouncements/` (`announcementRules.ts` = the twins;
`announcements.spec.ts` reads the SQL, `announcements.db.spec.ts` runs it). The platform's `Announcements` (ours, to all users) are a different thing.

- **`ClubAnnouncementWriteCheck` is WHO WRITES TO WHOM** (`mayWrite`): the president and the secretary anyone; a coach / team manager scope `groups` only,
  every group a current one they coach, never `ToBoard` (117852); the treasurer alone 117851; with `_Send` 1 also `ClubWriteCheck` and
  `ClubSendCheck 'parents'` -- **nothing in setup** (117009), for any audience. `ClubAnnouncementOptions` (the picker) offers what it allows.
- **`ClubAnnouncementAudienceFill` is WHO IT REACHES** (`resolveAudience`; temp `tmpAnnAudience`): the scope's members (club = not left; sections /
  groups = an open stay in a current active group); `ToParents` = every active guardian link (full = parent, **helper = pratnja: their child's groups**)
  + the club's `MemberContacts` (not 'self') with an e-mail NO account has, once per address; `ToPlayers` = the members' own accounts (+ 'self'
  contacts); `ToCoaches` = the scope's groups' coach / team-manager roles (the club's all for 'club'); `ToBoard` = president, treasurer, secretary; never
  the author or an erased / inactive account. `Push` = the person's switch for that club; `MailState` = queued when **important OR the mail switch is
  on**, off, or noEmail (`mailStateFor`). `ClubAnnouncementCreate(…, _Apply 0)` is the PREVIEW (counts + `SendCode`, writes nothing): the controller
  asks it BEFORE storing a file; `_Apply 1` writes it all in one transaction with an alert `announcement` per account.
- **The mail: minute job `announcement-mails`** (`AnnouncementMailWorker`, kicked after a send): `ClubAnnouncementMailClaim` re-checks at sending time
  (withdrawn / club not active = dropped, the switch turned off since = off unless important), one mail per recipient (kind `announcement`, the link
  `fixLinks.announcementLink` + id = `<app>/obavijest/<id>`; no attachment, the files' names), `ClubAnnouncementMailDone`.
- **`ClubAnnouncementAccess` is WHO SEES ONE** (`announcementAccess`): read = a recipient, its author (still holding a writer role), the president or
  the secretary (117856, a 403); manage (correct, withdraw) and "seen by" = the author or the president / secretary (117857 / 117859); a WITHDRAWN one
  shows a recipient no text, files or old versions (`Hidden 1`). `ClubAnnouncementSeenSet`: only a recipient counts, the first open kept, its alerts
  read. `ClubAnnouncementSeenBy`: names, kinds, `Via` (the children: `[{ MemberID, PersonID, Name, Relation }]`), `SeenAt`, `MailState` -- **never a
  contact** (the spec scans every announcement proc's result sets for Email / Phone / Address / OibEnc).
- **Never silently changed**: `ClubAnnouncementCorrect` writes the old text to `ClubAnnouncementEdits` first, sets `CorrectedAt`, alerts
  `announcement_corrected` only to recipients who had opened it; `ClubAnnouncementWithdraw` (twice = once) drops queued mails, marks the alerts read.
- Routes: `/club-announcements/mine?ClubID | settings (GET, PUT) | :id (GET, PUT = correct) | :id/seen | :id/seen-by | :id/files/:FileID | :id/withdraw`;
  `/clubs/:id/announcements` (GET list; POST multipart send, ≤ 5 files of `FILE_MIMES`, 10 MB) `/options`, `/preview`. Audited `announcement.send |
  correct | withdraw` (ids and counts, never a text). Realtime `announcements:changed` to each person's room, `club:changed` 'announcements'.
- Export `announcementsToYou`, `announcementsByYou`, `announcementEditsByYou`, `announcementSettings`; erase deletes the account's recipient rows and
  switches, keeps what it wrote / corrected / withdrew (the name, no id).
- **THE CONTACT-DETAILS CHECK** (`bin/CheckMemberResponses.sh` → `bin/checkMemberResponses.js`): the running API's Swagger lists the GET routes (admin
  ones skipped, token routes skipped); each is called as `mama.horvat`, `mama.kovac`, `baka.horvat` (helper), `trener1`, `trener2`, `dino.maric` (since task 70 also TK Primjer's `mama.servic`, `igrac.tk`, `trener.tk`) with
  every id of the demo clubs' records (pools from the database; pairs like announcement + file) -- **it mints a 15-minute token per persona with the
  code profile's `JWT_SECRET`** (the demo passwords are stored nowhere; code profile only). An answer fails on another person's e-mail, phone (last 8
  digits), address or OIB (decrypted with the field key) beyond what that persona may see: own data, own children's records (full guardians), the
  contacts of a coach's current groups' members (PLAN §4.9 rule 5), the clubs' public contact data. JSON, text, PDFs (text runs through the fonts'
  ToUnicode maps) and Excel (unzip) are read; pictures are not. **A new member-facing GET route is walked automatically; a new path parameter needs
  its pool** (`pools` in the script; `--verbose` prints "no ids for :X" and every route's status codes). Task 19 found ONE leak and fixed it:
  `GET /user/:UserID` (weAndMe's) answered any account's e-mail -- now `UserGetForCaller` (own account or our admin; 115674).

## Sensitive data: medical certificates and the sensitive-data log (PLAN §4.11, §5.8, §9 question 16; task 20)

Tables (DB v15): `MedicalChecks` (one row per exam: **only dates and the guardian's-consent tick** -- no diagnosis, text or scan
column; `CheckSensitiveProcs.sh` fails on one), `SensitiveAccessLog` + `SensitiveAccessSubjects` (APPEND-ONLY), `MedicalReminders`
(once per step); alert types `medical_reminder`, `medical_digest`; mail kinds the same. Procs in `mysql/proc/Medical/` (20), code in
`src/modules/core/medical/` (`medicalRules.ts` = the twins; `medical.spec.ts` reads the SQL, `medical.db.spec.ts` runs it).

**THE RULE EVERY LATER TASK FOLLOWS** (task 21's `BackgroundChecks`, a match squad's medical block, anything that shows health or
criminal-record data):
1. **A proc that RETURNS OR CHANGES such a row for someone other than the caller and the caller's own children calls
   `SensitiveAccessLogAdd(club, user, role, kind, action, context, group, event, day, _Session)` IN THE SAME CALL**, before it
   answers (inside its transaction for a write): fill `tmpSensSubjects` (`SensitiveSubjectsReset()` first) with the members whose
   data it returns. The writer drops the caller's own record and own children (full) and writes NOTHING when none is left -- so
   a parent's own child and an empty list are never logged. **One row per call**: a list opened is one row, its members its
   subjects. `_Session` is the token's `jti` (`jtiOf(res)` in the controller): the row's `App` is the session's `UserSessions.AppName`.
2. A proc that only FILLS a temp table for its callers carries `-- sensitive-source: <what>` (its callers count as touching:
   `MedicalStatusFill`, `MemberMedicalSets`); a proc that touches the tables but owes no log carries `-- sensitive-exempt: <why>`
   (own records only: `MedicalMine`, `UserDataExportGet`; counts only: `MedicalRemindersRun`'s digest; ids cleared: `AdminUserErase`).
   **`bin/CheckSensitiveProcs.sh` fails on anything else**, on an `Admin*` / accountant / books proc that touches them, and on any
   UPDATE / DELETE of the log except the erase's anonymisation. It runs in jest (`medical.spec.ts`).
3. **A front end reads such data only when somebody opens it** -- never on a socket event, a timer or a foreground refresh (each
   read is a logged look). The app's roster / sheet / RSVP list use `hooks/useMedicalIcons` (once per opening); the member pages
   open the block on "Prikaži".
4. **Our admin never reads them**: `AdminSensitiveLogCounts` (counts only), and our admin's copy of an account's export is
   `UserDataExportGet(user, _ForStaff 1)` -- no health set (`sensitiveDataWithheld`). The person's own copy (`_ForStaff 0`) carries
   `medicalChecksOfYours`, `medicalChecksEnteredByYou` (no member, no date), `medicalRemindersToYou`, `sensitiveAccessByYou` (no
   names), `sensitiveAccessToYours`. **An erase anonymises the actor's log rows** (`ByUserID` NULL, `ByName` ''), keeps the club's
   exams (the names of who entered / confirmed), deletes the account's reminders.

- **Who** (`MedicalStaffAccess` + `MedicalVisibleFill` for lists, `MedicalMemberAccess` for one member; twins `medicalStaffRole`,
  `memberMedicalAccess`): the president and the secretary every current member; a COACH the members now in their current groups
  (never a team manager, never the treasurer); the member themself and their FULL guardians (`MemberAccessCheck` own / full, club
  active / paused / closed -- not logged). A helper: 117872; a role without the right: 117871; else 117501 (all 403s). On the
  roster and an occurrence's list a role without the right gets `my.CanSee 0` and no rows (no log, no error).
- **The status** (`MedicalStatusFill(club, asOf)` over `tmpMedMembers` -> `tmpMedStatus`; THE ONE PLACE): the interval = the
  SHORTEST `Sections.MedicalMonths` of the member's current stays, else the club's shortest active section, else 12; the current
  exam = the latest `ExamDate`; DaysLeft = FitUntil - asOf: < 0 expired (bad), <= 30 expiring (warn; 0 = the last valid day), else
  valid (ok); no exam: missing with `DueBy` = JoinedDate + 1 month (warn while the day has not passed, bad after or without a
  joining date). `Unconfirmed` = a guardian's / the member's entry staff have not confirmed; `ConsentMissing` = a minor's without the tick.
- **Recording** (`MedicalCheckSave`; `POST /members/:id/medical`, `PUT …/:CheckID`): "fit until" = exam + interval - 1 day,
  shortened only (117874); the exam not in the future, at most 5 years back (117873); a minor at the exam (no birth date = a minor)
  gets the consent tick. STAFF saves are confirmed by their writer; a PARENT's (own / full, club active) are `EnteredBy` guardian /
  self until `MedicalCheckConfirm` (staff); a parent changes / deletes only their own unconfirmed entry (117876).
  `MedicalCheckDelete` removes a mistake (logged 'delete'). Each write answers the member's sets (`MemberMedicalSets`), so a write is
  not followed by a second logged read.
- **Routes**: `GET /medical/groups/:GroupID` (the roster), `GET /medical/events/:EventID?Date=` (the RSVP list and the sheet, with the
  sheet's guests), `GET|POST /members/:id/medical`, `PUT /members/:id/medical/:CheckID`, `POST /medical/checks/:id/confirm`, `DELETE
  /medical/checks/:id`, `GET /medical/mine` (Početna), `GET /clubs/:id/medical?GroupID&Status` (the list, an (Uprava) feature:
  `ClubPlanCheck 2`) and `/export` (the Excel: logged 'export' AND audited `medical.export`), `GET /clubs/:id/sensitive-log?From&To&MemberID&Kind`
  (the PRESIDENT only, 117878; ≤ 366 days), `GET /members/:id/sensitive-log` ("who looked at mine": own / full; never another
  member's name), `GET /medical/admin/clubs/:id` (our admin, counts).
- **The daily step `medical`** (07:00; `MedicalRemindersRun(day, club 0)`): ACTIVE clubs only; to the member's own account and full
  guardians (never a helper) **d30** (8..30 days left), **d7** (1..7), **d0** (the day, up to 3 days late) before FitUntil or a new
  member's DueBy; **the weekly digest** (once per ISO week, `ForDate` = its Monday) to the secretaries (else the presidents) with the
  club's counts and to each coach with their groups' -- counts only, never a name, nothing when all are 0. One alert each (the
  sentence in the receiver's language), pushed by `ClubsNotifyService.fanOut`, and a mail (`membershipLink` + member / `medicalListLink`).
  A test runs one club "as of" a day in SQL: `CALL MedicalRemindersRun('<day>', <ClubID>)`.
- Codes 42160–42164, 117871–117889 (403: 117871, 117872, 117875, 117878, 117881, 117882). **The lawyer's question 16 is open**
  (`../ORDERTODO.md` §22): dates only, the guardian's entry, the log shown to parents, the reminders' texts.
- **Task 21 extended the rule to criminal-record data** (`BackgroundChecks`, `ChildWorkBans`; "Coaches and criminal-record certificates" below):
  - **A subject is a PERSON there, not a member**: `SensitiveSubjectsReset()` makes `tmpSensPersons (PersonID)` beside `tmpSensSubjects (MemberID)`;
    fill the account's `Persons.PersonID`. `SensitiveAccessLogAdd` drops the caller's own person and writes `SensitiveAccessSubjects` rows with
    `MemberID NULL`. `Kind 'background'`; contexts `list` (Posebna uvjerenja), `person` (one person), `check`, `ban`.
  - "Who looked at mine" for a person is `BackgroundMine` (its `looks` set: `PersonID` = mine, `MemberID NULL`); the club's log names a person
    subject (`ClubSensitiveLogGet` subjects carry `PersonID`); the export's `sensitiveAccessToYourRecord`.
  - Exempt with a reason: `CoachWarningsFill` (only yes / no "a clear, current check is on file" -- the fourth warning, shown to the secretary),
    `ChildWorkBanAssignCheck` / `ChildWorkBanGroupsEnforce` (nothing read out), `BackgroundMine` (own), `BackgroundRemindersRun` (counts).
  - **The three tables have no free text**: `CheckSensitiveProcs.sh` allows only the names of people (`PersonName`, `EnteredByName`, ... ) as
    VARCHAR -- never a document, a result, an offence; a lift's reason is an enum.

## Coaches and criminal-record certificates (PLAN §4.12, §4.13, §5.8, §9 question 17; task 21)

Tables (DB v16): `CoachProfiles` (one per club and coach: level, the Registar stručnih kadrova + number, pedagogical competences, a mentor's name
and level, the licence + valid until, training hours + from, the contract + from, the date of birth), `CoachProposals` (a coach's proposed
changes, JSON, one open per coach), `BackgroundAdded` (the people the PRESIDENT adds: volunteer / driver / board / other -- not "People": the
household check forbids that word in a table name), `BackgroundChecks` (**dates and "clear" only**), `ChildWorkBans`, `BackgroundReminders`;
`Clubs.BackgroundMonths` (default 12); alert types `background_reminder`, `coach_warnings`, `coach_proposal`, `coach_proposal_decided`; mail kinds
`background_reminder`, `coach_warnings`. Procs in `mysql/proc/Coaches/` (10) and `mysql/proc/Background/` (18), code in
`src/modules/core/background/` (`backgroundRules.ts` = the twins; `background.spec.ts` reads the SQL, `background.db.spec.ts` runs it).

- **Groups with minors are ONE fill: `ClubMinorGroupsFill(club, asOf)` -> `tmpMinorGroups (GroupID, Minors, Under16)`**: every current active
  group; a member now in it under 18 / 16 (no birth date = a minor) OR age limits that admit one (`BornTo` after today - 18 / 16 years, or only
  `BornFrom`). The chat's `HasMinors` stays the members' only. Task 25 and anything that asks "a group with minors" call this.
- **THE FOUR WARNINGS are ONE fill: `CoachWarningsFill(club, asOf)` -> `tmpCoachWarnings (Kind, UserID, GroupID, DaysLeft, Unknown)`** (twin
  `coachWarnings`): `notInRegister` (a COACH whose profile does not say "in the register"; Unknown = not entered), `level1Alone` (the ONLY coach of
  a group with under-16s is level 1, no pedagogical competences, no mentor of level 3+; a team manager is no second coach), `licence` (<= 60 days or
  run out), `noCheck` (a coach OR team manager of a group with minors without a clear, issued check whose next check has not passed). **They never
  block** (no assigning proc reads them). Shown in Uprava › Treneri (`ClubCoachesList`), on the group's page for the board (`CoachGroupWarnings`;
  `CanSee 0` for the rest), the coach's own (`CoachProfileSets`), the secretary's weekly count; **task 25's obligations list reads this fill**.
- **A coach's profile**: written ONLY by `CoachProfileApply(club, coach, Changes JSON, by, dryRun, OUT code)` (only the keys sent; null empties;
  117905 / 117911 mentor < 3 / 117912 birth date) -- from `CoachProfileSave` (the president, the secretary: 117909 otherwise) and an accepted
  `CoachProposalDecide`; `CoachProposalCreate` (the coach / team manager themself: 117906) checks with a dry run, withdraws their open one, alerts
  the board. `CoachProfileGet` (the board any coach, a coach only themself: 117904). Uprava = `ClubPlanCheck 2`. Not criminal-record data: not logged.
- **WHO SEES CRIMINAL-RECORD DATA: `BackgroundAccess(user, club, OUT code, role, isPresident, writeCode)`** (twin `backgroundRole`): the president;
  the secretary only with `Clubs.SecretarySeesBackground = 1`; **everybody else with a role 117891 "not found" (a 403)**, no role 117001 (our admin
  too). Then `ClubPlanCheck 2` and `ClubWriteCheck`. **The bans, the options and the president's list are the president's (117892).**
- **Who needs a check and where each stands: `BackgroundStatusFill(club, asOf)` -> `tmpBgStatus`** (sensitive-source; twin `backgroundStatus`):
  `Why` coach / team_manager (a role on a group with minors) | added (`BackgroundAdded`) | former (a check or an open ban, not counted); the
  latest issued clear check -> `Status` valid (> 30 days to `NextCheckOn`) | due | expired | pending (a later request, while none is valid) |
  missing; an open ban. `BackgroundList` (logged list), `BackgroundPersonGet` (logged view; the person must be the club's: `ClubPeopleFill` = the
  accounts with a role, guardians / helpers of current members, adult members, 117893 otherwise), sets from `BackgroundPersonSets`.
- **A check** (`BackgroundCheckSave` / `Delete`; THE ROUTE NEEDS THE STEP-UP; logged create / change / delete; audited `background.check`): days
  not in the future, <= 10 years back (117896); the request only with the consent (117899), not before it; issued not before requested; **issued =
  "clear" (117897: a certificate that is not clear is a BAN, not a check)**; next = issued + `BackgroundMonths` months, shortened only (117898).
- **A BAN** (`ChildWorkBanCreate`; THE PRESIDENT, THE STEP-UP; audited `background.ban`): pending (a case open) or conviction; one open per
  person (117900; a pending one BECOMES the conviction, its "od" kept); days <= today, <= 1 year back (117901). **IN ONE TRANSACTION**: the row,
  `ChatRemoveFromMinors` -> `ChatRosterSync` -> **`ChildWorkBanGroupsEnforce`** (deletes their current groups-with-minors `GroupCoaches` rows) ->
  the chats without them, the log. A conviction's steps count from `ConvictionOn`: `RemovedBy` +3 (done at once: `RemovedOn`), `ContractBy` +8
  (`open` for a coach / team manager or a contract on the profile, else `na`), `OfficeBy` +30 (`open` for a board role) -- `ChildWorkBanStepSet`
  marks done / na / open. **Nobody puts them back**: `ClubRoleGroupsSet` / `ClubGroupCoachesSet` fill `tmpBanAssign` and ask
  `ChildWorkBanAssignCheck` (117895, worded "ask the president"); any other path (an invitation, "Nova sezona", a minor joining) is undone by
  `ChatRosterSync`'s first step. `ChildWorkBanLift` (a reason from a list, audited `background.ban-lift`): the chats follow the roles again
  (`ChatExclusionLift`), **the groups are assigned again by hand**. The API emits `club:changed` 'structure' and kicks the chat roster job.
- **The daily step `background`** (07:00; `BackgroundRemindersRun(day, club 0)`; ACTIVE clubs): the presidents' weekly counts (`digest`: missing,
  expired, due, pending, open steps), a step's day (`step_before` 1-2 days, `step_due` the day .. 3 late), the secretaries' weekly coach-register
  count (`coaches`) -- **COUNTS ONLY, never a name**; once each (`BackgroundReminders`). Mails link to the clubs' console (`klubLink` + `/club/board/...`; `srvLink` to admin until task 75).
  A test runs one club "as of" a day: `CALL BackgroundRemindersRun('<day>', <ClubID>)`.
- **Routes**: `/clubs/:id/coaches` (+ `/:CoachUserID` GET / PUT), `/clubs/:id/coach-profile` (mine; `/proposals` POST), `/coach-proposals/:id/decide`,
  `/coaches/groups/:GroupID/warnings`; `/clubs/:id/background` (+ `/options?Search`, `/people` POST, `/people/:SubjectUserID`, `/checks` POST,
  `/checks/:CheckID` PUT), `/background/checks/:id` DELETE, `/clubs/:id/background/bans` POST, `/background/bans/:id/step` PUT, `/lift` POST,
  `/background/people/:BgPersonID` DELETE, `/background/mine`. `PUT /clubs/:id` takes `BackgroundMonths` (1-36; 42173).
- **Export / erase**: own copy `backgroundChecksOfYours`, `childWorkBansOfYours`, `backgroundChecksEnteredByYou` / `childWorkBansByYou` (no person,
  no date), `backgroundRemindersToYou`, `backgroundListsOfYours`, `backgroundPeopleAddedByYou`, `sensitiveAccessToYourRecord`; both copies
  `coachProfilesOfYours`, `coachProfilesUpdatedByYou`, `coachProposalsOfYours`, `coachProposalsDecidedByYou`. **An erase keeps the club's records
  with the name** (profile, checks, bans: `UserID` NULL) and deletes the account's proposals, list rows and reminders.
- **The lawyer's question 17 is open** (`../ORDERTODO.md` §23).

## Treasury: Blagajna -- entries, cash documents, storno, month closing (PLAN §4.14 steps 1-5 and 7, §5.9, §5.12, §6; task 22)

Tables (DB v17): `TreasuryTypes` (PK Direction + Code; `Source` plan = an income type a fee plan uses, line = one a statement line may
take, list = an expense type; **the one seed file is `mysql/defaultData/treasuryTypes.sql`: THE ACCOUNTANT'S ANSWER CHANGES IT** -- a
list code missing from it is set `Active 0`, never deleted), `TreasuryAccounts` (the cash box -- one per club -- and a row per
`ClubBankAccounts`; the cash box's `OpeningCents` / `OpeningDate`; **a bank account's opening stays on `ClubBankAccounts`**: one fact, one
place), `TreasuryEntries`, `TreasuryFiles`, `MonthClosings` (PK account + month, its closing balance). `BankTransactions.NotFeeType`
gained `transfer`. Procs in `mysql/proc/Treasury/` (22) + `Statements/TreasuryPaymentHook`; code in `src/modules/core/treasury/`
(`treasuryRules.ts` = the twins; `treasury.spec.ts` reads the SQL, `treasury.db.spec.ts` runs it).

- **An entry**: `Kind` in | out | transfer (`AccountID` -> `ToAccountID`), `AmountCents` > 0 (**a storno's is negative**), `Type` (in / out
  only; '' on a transfer and on a suggestion), `Status` booked | suggested, `Source` hand | payment | bank_line, description, partner name +
  **OIB encrypted** (`PartnerOibEnc` / `Hash`, scope `treasury-oib:<ClubID>`; decrypted only in the entry's GET and the export), the bill's
  number, `MemberID` (a fee's), `PaymentID`, `TransactionID`, the cash document, `StornoOfEntryID` / `StornoByEntryID` + reason,
  `FundingSource` (unused: task 23's projects). **A transfer is in neither total** (`periodTotals`); it moves both balances (`movement`).
- **ONE WRITER: `TreasuryEntryInsert`** (inside the caller's transaction, after the caller checked): every entry -- by hand
  (`ClubTreasuryEntrySave`), a payment's (`TreasuryPaymentHook`), a line's (`TreasuryLineEntryMake`), a storno (`TreasuryEntryStornoDo`).
  It refuses a day in a closed month and gives a cash entry its document.
- **Where entries come from** (PLAN §4.14 step 3): **a payment** (task 14's hook, filled): `'made'` = one entry per INCOME TYPE of what it
  paid (the charges' `IncomeType`; the rest -- the member's credit -- with the largest part, else the member's last fee type, else
  membership; twin `paymentEntryParts`), on the cash box (an UPLATNICA) or the line's account; `'undone'` = every one storno'd. **A
  statement line** (`TreasuryLineEntryMake`): an OUTGOING line = a SUGGESTED expense at import (`BankLineMatch`) that the treasurer types
  (`PUT .../entries/:id`, Type -> booked; Type `transfer` = the withdrawal into the cash box); "not a fee" = an income of the chosen type,
  or `transfer` = the DEPOSIT from the cash box (links the hand-typed transfer of the same amount, else makes one). **A bank entry is
  never typed twice** (a line has one `TreasuryEntryID`; by hand only cash and transfers: 117923). **The only row ever deleted** is a
  suggested line expense never numbered, replaced by its transfer. "Vratite" on a line (`TreasuryLineTakeBack`) stornos an entry made
  from it (a hand-typed transfer is only unlinked); storno from Blagajna frees the line (`TreasuryLineRelease`: an outgoing one gets a new
  suggestion). **`TreasuryBackfill(club 0)` ran once over task 14's data** (the transform's second run; idempotent).
- **Cash documents**: a cash entry (in on the cash box = **uplatnica**, out = **isplatnica**; a transfer: to the cash box an uplatnica,
  from it an isplatnica; twin `cashDocKind`) takes the next number of the year from **`CashNumberNext` on `CashCounters` (PLAN's `CashCounter`)
  -- task 14's locked counter row, kinds `uplatnica` / `isplatnica` beside its `confirmation`** -- in the same transaction: no gaps (the jest test races five
  connections). A storno takes the next number of its kind. Label `U-3/2026` (`cashDocLabel`); the PDF (`cashDocument.ts`: BLAGAJNIČKA
  UPLATNICA / ISPLATNICA, **"NACRT" until the accountant confirms the form**). **Nothing numbered is deleted.**
- **Storno** (`ClubTreasuryEntryStorno`, a reason >= 3): a new row, same accounts / kind / type, the amount negative, **dated today**
  (Zagreb; the first open day if today is closed), both rows stay; a payment's entry only by undoing the payment (117930). A
  **correction** (while the month is open): type, description, partner, OIB, bill number, member; never the amount, day, accounts or
  kind (117932).
- **A closed month** (`ClubTreasuryMonthClose`, check `Apply 0` / close `Apply 1`; per account or all): only an ended month (117933),
  every earlier open month with it, refused while a suggestion is untyped (117934); warns on cash below zero, a missing statement, a
  transfer without its line. After it nothing in it changes (117927, 117936, 117940); **what still arrives for it is dated the first open
  day** (`TreasuryOpenDayGet`, twin `openDayFor`). No reopen.
- **Cash below zero on any day: THE APP WARNS, never refuses** (`TreasuryCashDaysFill` -> `tmpTreasDays`, twin `negativeDays`): in the
  overview, every save's `cash` set, the closing check.
- **Who: `TreasuryAccess(user, club, write, OUT code)`** -- a role there (117001), **president or treasurer** (117002), **Uprava**
  (`ClubPlanCheck 2` -> `ClubEffectivePlanGet`: 117401), the status guard on writes. Every `ClubTreasury*` proc calls it first.
- **Routes**: `/clubs/:id/treasury` (accounts + balances, types, counts, closings, negative days), `/entries` (GET filters: account, kind,
  type, status, From / To, search; running balance for one account; POST), `/entries/:EntryID` PUT; `/treasury/entries/:id` GET, `/storno`
  POST, `/document` (the PDF; 117939 not cash), `/files` POST (multipart, PDF / image <= 10 MB, 10 per entry; S3 `treasury/<ClubID>/<uuid>`,
  swept), `/treasury/files/:id` GET / DELETE; `/clubs/:id/treasury/accounts/:AccountID` PUT (the cash box's opening; a bank account's
  -> Postavke kluba); `/close` POST; `/export?Format=csv|xlsx|zip&From&To` (<= 1100 days; the ZIP = CSV + Excel + `prilozi/` + a
  readme; streamed with yazl). Audited: `treasury.entry-add`, `entry-edit`, `storno`, `file-add`, `file-delete`, `opening`,
  `month-close`, `export`. Realtime `club:changed` 'treasury'.
- **Export / erase**: `treasuryEntriesByYou`, `treasuryFilesByYou`, `monthsClosedByYou`, `treasuryOpeningsByYou` (that they did, when;
  the amounts and partners are the club's books). **An erase keeps the books with the names** (ids NULL).
- **Task 23 reads** them for the books ("Books" below). **The accountant's questions are open**: `../docs/ACCOUNTANT-questions.md`.

## Books: knjiga blagajne and knjiga primitaka i izdataka (PLAN §4.14 step 6, §3.1 step 2, §5.9; task 23)

- **ONE PROC READS** (`ClubTreasuryBooksGet`): `TreasuryAccess` (read), then **the gate** (`ClubTaxSwitchesGet`'s OffersBooks: double-entry
  = **117951**, the client offers the export), then **the period within ONE calendar year** (117952); sets club (the header), confirm,
  cash (`BookStart` = 1 January or the cash box's opening when later, `StartCents` = its balance then: the treasury's own sums), accounts
  (StartDay, LastClosedMonth, StatementsTo, LastLineDay), types, **the year's entries up to `_To`** (statement no., a storno's original),
  statements (task 14's `GapBefore`). It selects only; **everything else is `booksRules.ts`**, once, for the preview, the PDF and the Excel.
- **The rules**: rows numbered through the year's book (a period prints the year's numbers); the cash book = every entry touching the cash
  box (a transfer too) with the running balance; the receipts book = in / out of every account, **transfers in neither total** (a line
  under them), an untyped suggestion IN (marked), a storno pair nets to zero; pages end with "Prijenos" and start with "Donos" (`pageCarries`).
  **The checks** (`bookChecks`; a list, never blocking): header, month_open, cash_negative, untyped, statement_gap, statement_missing,
  before_opening -- a new one needs its `srv:treasury.books.check.*` text.
- **THE COLUMNS ARE THE DEFINITION FILES** (`books/definitions/`): headings, widths (they add up to 267 mm, landscape), the čl. 54 item
  each is, the header lines, notes, a **`version`**. A new value = one more `BookField` in `booksRules.ts` (`cellOf`). **"NACRT"** while
  AppConfig `books_confirmed_<book>` is not the definition's version: our admin's `PUT /admin/books/:Book { Confirmed }` (the API stores the
  version; step-up to confirm; audited `books.confirm`; proc `AdminBooksConfirmSet`, which makes the row -- `AdminConfigSet` never does).
- **Routes**: `GET /clubs/:id/treasury/books?From&To` (preview: header, Confirmed, sums, ByType, checks), `GET /clubs/:id/treasury/books/:Book?
  Format=pdf|xlsx&From&To&Lang` (`X-Rows`, `X-Draft`; audited `treasury.books`), `GET /admin/books`. Codes 42183–42185, 117951–117953.

## Glas kluba, first step: polls and the register of decisions (PLAN §4.15, §5.10, §9 question 27; task 24)

Tables (DB v18): `Polls`, `PollTargets`, `PollOptions` (with the tally `Votes`), `PollRecipients` (ONE ROW PER ACCOUNT, fixed when asked, `AnsweredAt`),
`PollAnswers` (who chose what -- a NAMED poll only), `Decisions`, `DecisionFiles` (`decisions/<ClubID>/…`, swept), `DecisionCounters`; alert type
`poll`. Procs in `mysql/proc/Glas/` (18), code in `src/modules/core/glas/` (`pollRules.ts` / `decisionRules.ts` = the twins; `glas.spec.ts` reads
the SQL, `glas.db.spec.ts` runs it). A poll inside a chat stays the chat's message poll (task 18); its bubble now carries the notice too.

- **EVERY POLL IS ADVISORY**: "Anketa: savjetodavno, nije odluka kluba" (`POLL_NOTICE`) on the poll (every answer of the API carries `notice`), FIRST in
  its alert (`ClubPollCreate`, in the receiver's language), in its results and its Excel. There is no binding vote in Phase 1 (Zakon o udrugama
  čl. 13(3); RESEARCH §5.2).
- **Who asks whom = the announcements' rule**: `PollWriteCheck` calls `ClubAnnouncementWriteCheck` and maps its codes (117961 the treasurer alone,
  117962 a coach's own groups, 117963); nothing in setup (117009). **Who it reaches: `PollAudienceFill`** = `ClubAnnouncementAudienceFill` minus
  helpers (pratnja do not get polls) and typed contacts (an answer needs an account), never the author, ONE ROW PER ACCOUNT (`tmpPollAudience`).
  The push follows the person's announcements switch for that club.
- **ONE ANSWER PER ACCOUNT, final: `PollAnswerSet` is the ONE writer** (of `AnsweredAt`, the tally, `PollAnswers`): it locks the caller's
  `PollRecipients` row (FOR UPDATE) -- a guardian of two children answers once, as themself; a second answer, also in parallel, is 117969.
- **ANONYMOUS = NO LINK STORED**: an anonymous poll writes no `PollAnswers` row (the tally and "has answered" only); `PollGet` gives no `people` set
  for it (not even who answered: with the counts that would tell), `MyOptionIDs` is '' even for the person; the export's `YourChoice` is NULL.
- **Results** (`PollGet`, `resultsVisible`): a manager (the author while still asking there, the president, the secretary) all along -- and, for a NAMED
  poll only, who chose what (names, never a contact); a recipient after answering or after closing, as the poll says. A poll closes at `ClosesAt`
  (UTC, ≤ 90 days) or by `PollClose`; no job: "closed" is worked out on read.
- **THE REGISTER OF DECISIONS**: `DecisionAccess` is the one rule -- the board (president / treasurer / secretary) reads every decision, the
  president and the secretary ENTER (117976); a reader (another role, an own member record, a FULL guardian of a member; club not in setup) the
  `Visibility 'members'` ones; else 117001. **`ClubDecisionCreate`** (`_Apply 0` = the check before a file is stored) takes **the next number of the
  decision's YEAR (the year of `SessionDate`) from `DecisionNumberNext`** -- the locked counter row inside the transaction (`CashNumberNext`'s
  pattern): no gaps, a rollback takes its number back. **NEVER EDITED**: no proc UPDATEs or DELETEs `Decisions` / `DecisionFiles` (only the erase
  clears the ids: `glas.spec.ts` scans every proc), `PUT` / `DELETE /decisions/:id` answer 117979 (audited `decision.edit`). A correction or a repeal
  is a NEW decision with `ReplacesDecisionID` + `ReplaceKind`; the old one's "zamijenjena odlukom N/Y" is read from the newer row; one replacement
  per decision (`UK_Decisions_Replaces`; the next one names the newest: 117981). Scans are append-only (`DecisionFileAdd`). A trigger would need SUPER
  (binlog): see Gotchas.
- Routes: `/polls/mine`, `/polls/:id` (+ `/answer` PUT, `/close`, `/export`), `/clubs/:id/polls` (+ `/options`, `/preview`, POST);
  `/decisions/mine`, `/decisions/:id` (+ `/files` POST, `/files/:FileID`), `/clubs/:id/decisions` (GET, POST multipart) + `/export?Format=pdf|xlsx&Year`
  (the board; Uprava: `ClubPlanCheck 2`; X-Rows). Audited `poll.create | close | export`, `decision.enter | file-add | edit`, `decisions.export`; AN
  ANSWER IS NEVER AUDITED OR LOGGED. Realtime `polls:changed` to each person's room, `club:changed` 'polls' / 'decisions'.
- Export `pollsAskedOfYou` (a named choice for the person's own copy only), `pollsAskedByYou`, `decisionsEnteredByYou`, `decisionFilesAddedByYou`;
  erase keeps the recipient row and the tally (UserID / Via NULL), a named answer's option (UserID / Name cleared), what they asked or entered (names).
- **What Phase 3 builds on** (binding votes, PLAN §6 "room for the later phases"): `Decisions` takes a nullable `TypeID` (DecisionType: binding /
  advisory, quorum, majority); a Vote's frozen voter roll is `PollRecipients`' shape (one row per eligible person, fixed when called) but drawn
  from member records, not accounts; the anonymous path (a tally + "has voted", no link) is where a secret ballot starts -- Phase 3 adds receipts
  and the hash-chained audit log beside it; the register's counter, its never-edited rule and the replacement links stay as they are; iZgrada's
  `votes/` (electorate fill, ballots, count, finalize, minutes PDF) is the model to read then.

## Home and the obligations list (PLAN §2.3, §2.5, §4.16, §5.10, §5.11; task 25)

Tables (DB v19): `ObligationKinds` (the codebook: Source data | calendar, `Roles` SET of the board roles that see it, `Sensitive` '' | medical |
background, `LegalForms`, `LeadDays`, the regulation and its link, `Confirmed` 0 = a date to check; its seed is `obligationRules.ts`'
`OBLIGATION_KINDS` -- `obligations.spec.ts` holds them together), `Obligations` (UNIQUE club + kind + `ObKey`), `ClubRegisterChanges`. Procs in
`mysql/proc/Obligations/`.

- **Home, the child's page and Danas add NO DATA and NO ACCESS RULE**: `home.service.ts` calls existing procs, each with its own check
  (`HOME_PROCS`, `CHILD_PROCS`, `TODAY_PROCS` are the whole list; `home.spec.ts` holds them to `CheckSensitiveProcs.sh`: only `MedicalMine` --
  own and full guardians' children, exempt -- and `ClubTodayGet` -- counts, exempt -- touch sensitive tables). `homeRules.ts` only shapes. A new
  Home part = a proc that already decides who sees it + a line in those lists. A refused part of the child's page (`part()`) is null, not an error.
- **`ClubTodayGet`** is Danas / Pregled: its sets follow the role flags (an empty set has no name: `todayParts(my)` decides absent vs empty).
- **`ObligationsFill(club, day)` IS THE ONE WRITER** (internal, no transaction; active clubs only; idempotent: work out `tmpObWant`, then reopen /
  update / insert / resolve). A new kind = a codebook row (seed in the table file AND the transform, `OBLIGATION_KINDS`), its block in the fill
  (reuse the one fill that decides it: `MedicalStatusFill`, `CoachWarningsFill`, `BackgroundStatusFill`, ...), its texts (`obligations.line.*`
  in app + srv), `OBLIGATION_FIX` in the library. Data rows resolve by themselves; calendar rows never do. **The `ObKey` carries the day where a new
  day is a new duty** (`m:<id>|<fitUntil>`, `u:<id>|<licence day>`): a renewed certificate's old line resolves, a later expiry is a new line.
- **`ClubRegisterChangeNote` is the one writer of `ClubRegisterChanges`** (name, address, president; active / paused clubs; only a real change).
  A new proc that changes the club's legal name, address or president calls it.
- **Who sees what**: `ObligationKindsVisibleFill(pres, treas, sec)`; criminal-record kinds are the president's only (also with
  `SecretarySeesBackground`). **`ClubObligationsList` LOGS** a look at medical lines (members) and criminal-record lines (persons), context
  `obligations`; a front end reads it on open / "Osvježite" only. `ClubObligationDecide`: a sensitive line takes a reason and NO note (117993) and
  is logged 'change'; audited `obligation.decide` (ids and status, never the note).
- **Days**: `HrWorkdayShift(day, n)` (= `workdayShift`) -- weekends, the fixed holidays, Easter Monday, Corpus Christi; annual report 31.12. + 60
  days (moved to a working day), volunteers 31.3., Registar udruga + 60 days, RNO the 7th working day, AED `AED_DUE` (an estimate).
- Routes: `GET /home/mine`, `GET /persons/:id/overview`, `GET /clubs/:id/today?Events=1`, `GET /clubs/:id/obligations?Status=open|closed|all`,
  `POST /clubs/:id/obligations/refresh`, `PUT /obligations/:id { Status, Reason, Note }`. Realtime `club:changed` 'obligations'. Export
  `obligationsDecidedByYou`, `obligationsAboutYou` (our admin's copy: no sensitive kind), `clubRegisterChangesByYou`; erase clears the ids, deletes
  the account's open / resolved data lines about them.

## Data rights and the club's exit (PLAN §3.1 "When a club leaves", §5.1, §5.8, §9 question 19; task 26)

Tables (DB v20): `ClubExports`, `ClubClosures`. Procs in `mysql/proc/ClubExit/`, code in `src/modules/core/clubExit/`. **The rule per table is
`docs/DATA-rights.md`** (`bin/CheckDataRights.sh`, run by `clubExit.spec.ts`).

- **The erase** (`AdminUserErase`; our admin, after the export, step-up, typed address): rows they own go; **what they entered as a club's staff
  stays the club's record with "Bivši korisnik"** (`myformer`, written BEFORE the id it is found by is cleared) **unless the name IS the club's
  record** -- the cashier of a numbered cash document (`TreasuryEntries` with a `CashDocNo`), `Payments.TakenByName` / `PayerName`, the coach
  ticked present (`Attendance.CoachName`), the subject of a profile / check / ban (`CoachName`, `PersonName`), reports and concerns; **consents
  stay with the signer anonymised** (the one UPDATE of `MemberConsents`); **their messages lose the text** ("Poruka je obrisana", `FromName`
  "Bivši korisnik") **after a 90-day `MessageKept` copy of each in a chat with minors** (rule 8; reported ones keep the report's copy); a
  guardian's child with another guardian is untouched, one with none is "not claimed" (kept while a club points at it); an adult member's
  record stays (`PersonID` SET NULL); the last president of a club that is not closed: 115647. **`_OwnTx`** (5th parameter): the API always 1;
  0 = the caller holds the transaction (the rolled-back `dataRights.db.spec.ts`). A NEW TABLE: decide its row in DATA-rights.md and handle it here.
- **The person's export** (`UserDataExportGet`): also `feeChargesOfYourChildren`, `paymentsOfYourChildren` (full guardian or named payer),
  `clubExportsByYou`, `clubClosuresByYou`. The file's note is `user/dataExport.ts` `DATA_EXPORT_NOTE`.
- **The club's export**: `ClubExportRequest` (the president; not a write: also in a paused / closed club; one at a time, 118002) → **the jobs
  worker** (`club-exports`: `ClubExportClaim` one at a time, a run older than an hour back to the queue, three tries) → `ClubExportData` (THE
  PARTS: every set but meta / files is one CSV + one sheet of `clubExportParts.ts`; it asks `ClubAccessGet` for the requester again -- 118008 when
  no longer the president) + the modules' own procs AS THE REQUESTER (`ClubMembersRegisterGet`, `ClubTreasuryExportGet` per year,
  `ClubTreasuryBooksGet` per year when `OffersBooks`, `ClubDecisionsList`) → the ZIP in memory → `club-exports/<ClubID>/<uuid>.zip` →
  `ClubExportDone` (alert `club_export_ready`, `ClubsNotifyService.fanOut`) / `ClubExportFail` → `ClubExportSweep` (7 days, `EXPORT_KEEP_DAYS`;
  the row stays). **Never a chat text. Health and criminal-record parts only inside `IF mysens = 1`, logged there (`SensitiveAccessLogAdd`,
  'export', 'export')**; such a ZIP downloads only for the president who asked (`ClubExportFileGet`: 118003). A NEW MODULE adds its part in
  `clubExportParts.ts` and its set in `ClubExportData` together (the spec fails otherwise).
- **Closing**: `ClubCloseAsk` (the president, `@RequireReauth` 'club.close-ask'; queues the closing export via `ClubExportQueue`, alerts our
  admins) / `ClubCloseWithdraw`; `AdminClubCloseConfirm` (our admin, step-up; **only once the closing export is ready**, 118015). **`ClubCloseApply`
  is the ONE place a club becomes closed** (also `AdminClubStatusSet` → closed, which queues the closing export itself): status, public page and
  form off, invitations revoked, everything queued to be sent dropped, "Klub" mode cleared; deletes nothing. **A closed club is lost to its
  members and parents**: every members' proc lists `('active', 'paused')` only (no proc may list 'closed': `clubExit.spec.ts`), and
  `ConversationsMine` / `ConversationAccessCheck` / `ClubAnnouncementAccess` / `PollAccess` / the Mine lists drop it for anybody who is not its
  staff. The board keeps reading (writes: 117003).
- **Our admin's support view** (`AdminClubSupportGet`, `GET /clubs/admin/:id/support`): read only, **audited on every opening**
  (`club.support-view`); never a sensitive table, an OIB (only `HasOib`; the club's own as `ClubOib`), a chat text (counts only), a member's
  contact, a poll's answers; `supportHiddenFields` refuses a hidden field on its way out (118021). `AdminClubExitGet`: the closing request and
  the exports for the club's page, never the file.
- Routes: `GET|POST /clubs/:id/exports`, `GET /club-exports/:id/file`, `POST|DELETE /clubs/:id/close`, `GET /clubs/admin/:id/exit`,
  `POST /clubs/admin/:id/close-confirm`, `GET /clubs/admin/:id/support`. Export `clubExportsByYou`, `clubClosuresByYou`; erase: the requester's
  id cleared and "Bivši korisnik".

## Sports and features: what each sport switches on (PLAN §4.17, §4.11 step 1; task 69)

Tables (DB v21): `Sports` (seeded between `SPORTS-SEED-BEGIN/END` in `tables/199_Sports.sql`: inserted by `Code` where missing, so our admin's
changes are never overwritten; the Pravilnik's class of each sport in its comments), `Sections.SportID` (NOT NULL, FK RESTRICT; `Sport` stays
the name shown, the typed one for Ostalo), `ClubFeatureSwitches` (a row only for a feature the president switched), `ClubRequestSports`. Procs
in `mysql/proc/Sports/` and `Clubs/ClubFeature*`; specs `clubs/clubFeatures.spec.ts` (pure) and `clubs/sports.db.spec.ts`.

- **A sport's `Code` is `foldText(NameHr)`** (`onboardingRules.ts`); `SportOfName` maps a typed name by the code, the folded English name and
  `Aliases` (the transform's SECTION-FOLD does the same; the spec holds the three folds to `foldText`). One active section per sport and club
  (117028; Ostalo once per name). A sport is switched off, never deleted; Ostalo stays (`AdminSportSave`, our admin only, audited `sport.save`).
- **THE FEATURES ARE ONE LIST: `CLUB_FEATURES` in `clubRules.ts`** (key, the kinds that offer it, the task that builds it -- 0 = built), with
  `clubFeatures({ kinds, off })` and its twins: the library's (`clubsService.ts`) and the SQL's (`ClubFeaturesFill` -> `tmpClubFeatures`, the
  list between `CLUB-FEATURES-BEGIN/END`). Offered = an ACTIVE section of a kind that offers it; on = offered, built and not switched off.
  **A task that builds a feature sets its `task` to 0 in all three** (the spec holds them together) and its procs ask
  **`ClubFeatureCheck(ClubID, Feature, OUT code)`**: 0, 118035 (no such feature), 118036 (not offered), 118037 (not on).
- `ClubFeatureSet` (the president, `ClubWriteCheck`; `PUT /clubs/:id/features/:Feature`, audited `club.feature` with `Before`). `ClubGet` and
  `ClubsMine` carry `features` (offered ones) and the sections' / clubs' sports; `GET /clubs/sports` the active list and `CLUB_FEATURES`.
- **The request's sports**: `ClubRequestCreate` (`_Sports` JSON through `SportsPick`: 118031–118033, at most 10), `AdminClubRequestApprove`
  makes a section per sport with its default months (its `sections` set), `AdminClubCreate` the same; `AdminClubsList` filters by `_SportID`.
- **Menus follow features**: srv's `MenuEntry.feature`, the app's `MenuItemDef.feature` (`utils/featureGate.ts`) -- an entry names its
  feature and shows only while it is on. Task 70's: srv Tereni (`courts`) and Rezervacije (`booking`), the app's Rezerviraj teren and
  Klub › Tereni (`booking`).

## Courts and booking (PLAN §4.18; task 70)

Tables (DB v22): `Places` gained the kind `court` and `Surface`, `Indoor`, `Lights`, `Bookable`; `CourtSections`, `CourtPeriods` + `CourtHours`,
`CourtRules` (one row per club; no row = `DEFAULT_RULES`), `CourtBlocks`, `Bookings`, `BookingPlayers`; the alert type `booking_cancelled`. Procs in
`mysql/proc/Courts/` (21), code in `src/modules/core/courts/` (`bookingRules.ts` = the twins; `courts.spec.ts` reads the SQL, `courts.db.spec.ts`
runs it, the parallel bookings included). Routes: `/clubs/:id/courts` (+ `/day`, `/:PlaceID`), `/court-rules`, `/court-periods` (+ `/:id`),
`/court-blocks`, `/clubs/:id/bookings` (GET the staff's list, POST book; `/players`, `/cancel`), `/bookings/mine | options | :id | :id/cancel`.

- **Two features**: the court procs (`ClubCourtsGet / Save`, `ClubCourtRulesSave`, `ClubCourtPeriodSave / Delete`, `ClubCourtBlockAdd`) ask
  `ClubFeatureCheck(…, 'courts')`, the booking procs (`BookingCreate`, `BookingDayGet`, `ClubBookingsList`, `BookingOptionsMine`) `'booking'`;
  cancelling asks none (what was booked can be cancelled after a switch-off). Settings (`CanEdit`): the president and the secretary; blocks
  (`CanBlock`): the president, the treasurer, the secretary; the club's staff for booking: those three and a coach. `ClubPlaceSave` refuses a
  court (117019): courts are kept in Tereni only.
- **THE ONE PLACES**: `CourtHoursFill(club, day)` the hours (the court's own period over the club's, the later-starting one, `WEEKDAY()` 0 =
  Monday; `courtHoursOn`), `CourtBlocksFill` the blocks of a window (weekly ones expanded; `expandBlocks`), `CourtBusyFill` what takes a court
  (events through `EventOccurrencesFill`, blocks, bookings), `CourtRulesRead` the rules, `BookingMyMembersFill` whom I may book for (own,
  full; never a helper), `CourtBookingClashesSelect` the bookings under an event or a block (`EventClashesSelect` and `ClubCourtBlockAdd`
  answer them as `bookingClashes`).
- **`BookingCreate` is the one writer** (`bookingRefusal` its twin, in its order): who (118062 a helper or another family's child, a 403), the
  club, the feature, for whom (118063 / 118076), the court (118051 / 118052), the grid and one day (118053), the length (118054), the past
  (118055), the days ahead (118056), the hours (118057), the players (118064; `Clubs.MembersSeeList` 118073), an event (118059), a block
  (118060), then **under the court's row lock (`SELECT … FOR UPDATE` on `Places`, and the member's row)**: a booking (118058), the open
  bookings (118061). Staff are not held
  to days ahead, open bookings or the longest booking. Times are Zagreb's wall clock (`StartLocal` / `EndLocal`) with `StartUtc` for the windows.
- **`BookingCancel`**: the booker, the member (own) or a guardian until `CancelHours` before the start (118066), staff any booking not over yet
  with a reason (118068); staff cancelling tells the booker and the member's own account (`booking_cancelled`, pushed by `fanOut`, only when
  `ClubSendCheck 'parents'` passes). 118065 (a 403) is "no such booking for you".
- **Names**: `BookingDayGet` gives a member a booking's `Title` and players only for their own bookings or while `MembersSeeNames` is on
  ("zauzeto" otherwise), an event's title only to staff; `BookingPlayersFind` answers names only. No route carries another member's phone or
  e-mail (`bin/CheckMemberResponses.sh`'s pools: `BookingID`, `PeriodID`, `BlockID`, the TK personas).
- Home: `BookingsMine` (today's, with `PersonID`) feeds Početna's tile (`homeRules.ts`). Export `bookingsByYou`, `bookingsForYou`,
  `bookingsYouPlayIn`, `bookingsCancelledByYou`, `courtBlocksByYou`; the erase keeps the club's bookings (the booker's and the canceller's
  name "Bivši korisnik", the ids cleared) and blocks.
- Codes 42210–42215 (DTOs) and 118051–118076 (403: 118062, 118065, 118071). The demo: `demoCourts.sql` (TK Primjer, below).

## Court prices on the member's account (PLAN §4.18 steps 11-16; task 71)

Tables (DB v23): `CourtPriceRules`, `CourtPriceSettings` (one row per club; no row = `DEFAULT_PRICE_SETTINGS`: per booking, 8 days, late
cancel `all`, no no-show fee, the stop off); `Bookings` gained `Priced`, `PriceCents`, `PriceGuest`, `PriceLines` (JSON), `BillCents` (what
it owes now), `ChargeID`, `CancelLate`, `NoShow*`, `FeeChargeID`; `Charges.IncomeType` + `court` (treasury type Najam terena, source `plan`).
Procs in `mysql/proc/CourtPrices/` (15), the rules in `courts/courtPriceRules.ts` (`courtPrices.spec.ts` reads the SQL, `courtPrices.db.spec.ts`
runs it). The feature `courtPrices` (racket kind, built: task 0); with no rule everything is free.

- **THE PRICE IN ONE PLACE**: `CourtPriceFill` = `courtPrice()` = the library's `bookingsService.ts courtPrice` (the app's test imports the
  API's file and compares on random rules): candidates by weekday bit, period and scope, cut at the rules' edges, a court's own rule over the
  club's (then the lower RuleID), the guest's price when any player is a guest or the booking is for a typed name, lights only on a court with
  `Lights`, cents `floor((Σ (perHour + lights) × minutes + 30) / 60)`. `BookingCreate` freezes it (a rule changed later changes nothing).
- **Rules** (`ClubCourtPriceRuleSave / Delete`, the president or the treasurer, `ClubWriteCheck`, the feature): `priceRuleRefusal` (118077),
  never two of one scope at one time (`priceRuleClash`: 118078 with `{{rule}}` = `ruleWord`, a `CodedException` with params). Settings:
  `ClubCourtPriceSettingsSave` (118079). `ClubCourtPricesGet` = srv's Cijene terena (rules, settings, `pending`, the last 100 court charges,
  `FiscalNotice` from `ClubTaxSwitchesGet`). Audited `courts.price-add | price-change | price-delete | price-settings | charges-run`.
- **ONE INSERT: `CourtChargeMake`** (Kind `fee`, IncomeType `court`, FeePlanID NULL, the HR01 reference through `FeeReference`, its slips
  through `SlipsMakeForCharge`, `MemberCreditApply` first); `CourtChargeDrop` cancels (never deletes; what was paid becomes credit).
  `CourtPlanNoNext`: plan numbers 9001–9999 a booking's own / late part / no-show fee, **9000 the month's**; fee plans stop at 8999 (117604).
  `CourtBookingBill` (inside `BookingCreate` / `BookingCancel`, per-booking billing) keeps a booking's charge equal to `BillCents`;
  `CourtChargesRun(club, before)` sums a member's finished months (`Bookings.ChargeID` NULL, `BillCents` > 0) into one charge each: from
  `ChargeRunsDaily`'s worker (`CourtChargesDaily`, per club under its lock, from `Clubs.ChargeRunDay`) and srv's Obračunaj terene
  (`ClubCourtChargesRun`); a second run adds nothing. A booking for a typed name is priced, charged to nobody.
- **Cancel / no-show**: `BookingCancel(…, _Waive)` -- in time 0; late (inside `CancelHours`; staff only) `cancelBill`: none / half (`(p+1) DIV 2`)
  / all, unless waived (the clash card's and the console's `cancelMany` always waive). `BookingNoShowSet` (staff, once started: 118082; a
  member 118065) keeps the price and adds the no-show fee's own charge; taken back, it goes.
- **The overdue stop**: `MemberOverdueGet` (overdue open charges of the member), checked by `BookingCreate` BEFORE its transaction for a
  member's own / a guardian's booking when `StopOverdueCents` > 0 (118080); `BookingDayGet` answers `mine[].OverdueCents` / `Stopped` and
  `priceRules`. Staff are never stopped.
- Answers: `POST /clubs/:id/bookings` → `Priced`, `PriceCents`, `BillCents`, `ChargeID`; `GET /bookings/:id` → `charges` and `PriceLines`;
  `POST /bookings/:id/no-show { On }`; `/clubs/:id/court-prices` (+ `/:RuleID`), `/court-price-settings`, `/court-charges/run`. Codes
  42216–42218 (DTOs), 118077–118082 (403: 118081). Export `bookingsNoShowByYou`; the erase clears `NoShowByUserID` (the name "Bivši korisnik").

## Private lessons with a coach (PLAN §4.19; task 72)

Tables (DB v24): `LessonCoaches` (the board's mark), `LessonTypes` (CoachUserID NULL = the club's, for every coach who gives lessons) and
`LessonPackOffers`, `LessonPacks`, `LessonSlots` (a weekly series by `SeriesID`), `Lessons` (one per slot: `Live` 1 while booked; the
type's name, minutes, seats and price frozen; `CoachName` kept), `LessonPlayers`, `LessonSettings` (no row = `DEFAULT_LESSON_SETTINGS`:
at booking, 8 days, 24 h, late `all`, no fee); the view `LessonSlotsHolding` (open slots on a court). Procs in `mysql/proc/Lessons/`
(23), the rules in `lessons/lessonRules.ts` (`lessons.spec.ts` reads the SQL, `lessons.db.spec.ts` runs it; the app's `lessonView.ts`
copies four of them and its test imports this file). The feature `lessons` (racket kind, built: task 0).

- **Who**: a coach gives lessons only with the board's mark (`ClubLessonCoachSet`, the president or the secretary: `LessonCoachCheck`,
  118084); their own types, slots, cancels and marks; the board (president, treasurer, secretary) any coach's and the club's types and
  cancels; Održan / Nije došao the coach or the president / secretary; settings and `LessonPackCancel` the president or the treasurer.
  **A booking is for my own record or my child's as a FULL guardian** (`BookingMyMembersFill`'s level), never a helper (118103), staff
  for any current member. Every writer: role, then `ClubWriteCheck`, then `ClubFeatureCheck(…, 'lessons')`; `LessonBook` and the
  cancels ask `ClubSendCheck`.
- **Minors**: `LessonCoachMinorsOk(club, coach, day)` -- no ban, a clear check current that day (task 21's register) -- is asked by
  `LessonFreeGet` and `LessonBook` when the player is a minor that day (**no birth date = a minor**, `isMinorOn`). The member reads
  118094 only; the coach's `LessonsCoachGet` says why (`MinorsWhy` ban / missing / expired); the board's `ClubLessonsGet` Da / Ne to the
  president and the secretary (the treasurer nothing).
- **A SLOT HOLDS ITS COURT**: `CourtBusyFill` adds the open slots on a court (`LessonSlotsHolding`) as the kind `lesson` (RefID the
  slot), so every reader of a court's day sees it, and `BookingCreate` refuses it under the court's lock (118083, after 118059 event,
  118060 block, 118058 booking; `bookingRules.ts` `bookingRefusal` the same order). `LessonSlotsOpen` takes the court's lock and refuses
  a taken or closed court (118088) and the coach's own overlap (118089); `slotPieces` cuts the span (118087).
- **ONE SLOT, ONE LESSON**: `LessonBook` locks the slot's row; the first player makes the `Lessons` row; a type for 2–4 players takes
  the next players of the same type until full (118092), each with their own price.
- **ONE INSERT: `LessonChargeMake`** (Kind `fee`, IncomeType `training`, no plan, P3 from `CourtPlanNoNext` -- the courts' 9001–9999, so a
  reference is never given twice --, `MemberCreditApply`, its slip). `LessonPlayerBill` keeps a player's charge equal to what it owes
  (`bookBill` / `cancelOwes` / `markOwes`); a pack's one charge at purchase (`packChargeName`), the no-show fee its own
  (`noShowChargeName`); `CourtChargeDrop` cancels. A pack lesson cancelled in time comes back (`Used` − 1).
- **Alerts**: `lesson_booked` to the coach (every booking but the coach's own), `lesson_cancelled` to the players and every guardian of a minor (the
  coach's or the board's cancel, with the reason) or to the coach (a member's), pushed by `notify.fanOut`. The medical dot: `GET
  /lessons/:id/medical` → `MedicalLessonStatus` (the coach and the board; ONE `SensitiveAccessLogAdd` per call, context `lesson`).
- **The message**: no direct chat; `ConversationForMemberEnsure` gives the coach the player's three-way conversation (the app's
  "Poruka igraču i roditeljima").
- Export: `lessonsByYou`, `lessonsForYou`, `lessonsCancelledOrMarkedByYou`, `lessonPacks`, and as a coach `lessonCoachMarks`,
  `lessonTypesYours`, `lessonSlotsYours`, `lessonsAsCoach`. Erase: the club's rows stay with
  "Bivši korisnik"; `Lessons.CoachName` and `LessonTypes.CoachName` stay (the club's record); an erased coach's mark and future free
  slots go, their types are no longer offered.

## The ladder and challenges (PLAN §4.20; task 73)

Tables (DB v25): `Ladders` (a racket section, `JoinScope` all / groups with `LadderGroups`, the rules with the task's defaults --
`DEFAULT_LADDER_RULES`: 3 up, 7 days to answer, 14 to play, `Unanswered` loss, 7 safe days, the drop off), `LadderPlayers` (`Position`
unique while active; `left` keeps the row and its history), `LadderChallenges` (`Live` 1 while open / accepted; at most one live per
player; `AnswerBy` / `PlayBy` Zagreb days, the last inclusive; `Time1-3`, `PickedTime`, `BookingID`, `ResultID`, `Outcome`, `Moved`),
`MatchResults` (**kept apart from the ladder** for task 74: two sides, `Kind` sets / walkover / retired, the sets from side 1's view as
JSON, `ScoreText`, `Status` pending / confirmed / disputed / replaced / void, `ConfirmBy` = 48 h, the dispute and the board's decision),
`LadderMoves` (append-only). Procs in `mysql/proc/Ladder/` (25) and `MatchResults/MatchScoreCheck`, the rules in `ladder/ladderRules.ts`
and `matchResults/matchResultRules.ts` (`ladder.spec.ts` reads the SQL, `ladder.db.spec.ts` runs it; the app's `ladderView.ts` copies
them and its test imports both files). The feature `ladder` (racket kind, built: task 0).

- **Who**: `LadderAccessGet` -- SEE: any club role, or whoever acts for a current member record of the club (own, a player 16+, a FULL
  guardian's child); **a helper sees nothing** (118109; PLAN §2.1). ACT for a player (join, challenge, answer, pick, withdraw, book,
  enter, confirm, dispute): the player's own account or a FULL guardian (`MemberAccessCheck` own / full), never a helper or another
  family (118106 / 118116). The board (president, secretary): `LadderSave` (audited `ladder.add` / `ladder.change`),
  `LadderDisputeDecide` (`ladder.decide`), `LadderHandMove` (`ladder.move`, a reason 3–300); `ClubLaddersGet` any role
  (`my.CanEdit` the board's). Every writer: the access, then `ClubWriteCheck`, then `ClubFeatureCheck(…, 'ladder')`; what tells members
  `ClubSendCheck 'parents'`.
- **THE ONE WRITER OF THE PLACES: `LadderPlaceSet(ladder, player, to, reason, challenge, byUser, byName, note)`** (`placeSet`): the
  player to a place (clamped to 1..N), the players between shifted by one, a `LadderMoves` row each (the moved one `Main` 1), under the
  ladder's row lock (the caller takes it); a player not on the places yet joins at the bottom, `to` NULL = off them (leave, erase). Join, the challenge's move (`LadderResultFinish`: `moveOnResult` -- the challenger who
  wins takes the challenged's place, the rest between down one; the challenged winning moves nobody), no answer / declined (the
  ladder's `Unanswered` 'loss'), the hand move and the drop all go through it. No other proc writes `Position`.
- **A challenge** (`LadderChallengeCreate`, `challengeRefusal`'s order): open ladder (118110), both on it (118112), 1..RangeUp above
  (118113), no live challenge on either (118114), not safe (118115: the challenged defended against this challenger within SafeDays).
  `LadderChallengeAnswer`: Prihvaćam with 1–3 times (`timesRefusal`, 118118) or Odbijam = the `Unanswered` rule at once. The challenger
  picks a time (`LadderChallengePick`), withdraws while open (`LadderChallengeWithdraw`). **NO CHAT**: no ladder proc touches a
  conversation (`ladder.spec.ts` reads them; the db spec counts `Conversations`).
- **The court**: `LadderChallengeBookingSet` ties a booking (both players on it, 118123) to an accepted challenge; **`BookingCreate`'s
  one exception**: the accepted challenge's opponent is let in as a player whatever `MembersSeeList` and age say (another member still
  118073 / 118064).
- **The result** (`LadderResultEnter` → `MatchScoreCheck`, 118119; one entry while one waits, 118124): a side's adult or the board;
  `LadderResultConfirm` the OTHER side (118120) or the 48 hours (`LadderDeadlinesRun` 'confirm'); `LadderResultDispute` (a reason,
  118121) stops the clock and tells the president and the secretary (`ladder_disputed`, never the disputer); `LadderDisputeDecide`
  upheld / replaced (a new `MatchResults` row) / void (118125). `LadderResultFinish` is the one end of a played challenge.
- **The deadlines: `LadderDeadlinesRun(asOf, 'all' | 'confirm')`** -- the daily step `ladder` (07:00) and the hourly `ladder-confirm`;
  ACTIVE clubs with the feature; IDEMPOTENT (twice = once: each part changes a status or stamps a row): expired (`expiryOutcome`),
  lapsed (`lapses`), confirmed by timeout (`confirmsByTimeout`), the reminders `ladder_deadline` once each (`AnswerRemindedAt`,
  `PlayRemindedAt`), the drop for inactivity (`dropDue`, `LastDropAt`). "As of" a day: `POST /admin/jobs/run { Step: 'ladder', AsOf }`.
- **Alerts** (`notify.fanOut`, pushed): `ladder_challenged`, `ladder_answered`, `ladder_deadline`, `ladder_result`, `ladder_disputed`,
  `ladder_decided` (RefID = the challenge), `ladder_moved` (RefID = the ladder); to a side = the player's own account and every full
  guardian, never the actor.
- Routes: `/ladders/mine`, `/ladders/:id` (+ `/join`, `/moves`), `/ladder-players/:id` (+ `/leave`, `/move`), `/ladder/challenges`
  (+ `/:id`, `/answer`, `/pick`, `/withdraw`, `/booking`, `/result`, `/confirm`, `/dispute`, `/decide`), `/clubs/:id/ladders` (GET,
  POST). Names, places and results only: `bin/CheckMemberResponses.sh` walks them (pools LadderID, PlayerID, ChallengeID; the demo's
  one withdrawn challenge gives the last its id).
- Export `ladderPlaces`, `ladderChallenges`, `ladderResults`, `ladderMoves`, `laddersYouKept`. Erase: the player's rows become "Bivši
  korisnik", off the places (the rest move up, a move `erase`), their live challenges void, a dispute's reason they wrote blanked;
  the names of who entered, confirmed, decided or moved become "Bivši korisnik".

## Tournaments (PLAN §4.21; task 74)

Tables (DB v26): `Tournaments` (a racket section, the days, `MatchMinutes` a match holds a court, draft / published / finished /
cancelled), `TournamentEvents` (singles / doubles; knockout, roundrobin or groups_knockout with `GroupCount` / `Advance`; who may enter --
all or `TournamentEventGroups` --, born from / to, `MaxEntries`, `EntryDeadline`, `FeeCents`; open / closed / drawn / finished /
cancelled), `TournamentEntries` (a member or a guest by name, the partner the same, the partner's answer, the seed, the charges,
withdrawn with who and why), `TournamentDraws` (every draw kept: version, random seed, size; a new one marks the old replaced),
`TournamentMatches` (stage, group, round, slot, the two entries or a bye, the court and the time or `NotBefore`, `BlockID`, the result,
the winner, the next match's link); `CourtBlocks.TournamentMatchID`, `MatchResults.Context`. Procs in `mysql/proc/Tournaments/` (27),
the rules in `tournaments/tournamentRules.ts` (`tournaments.spec.ts` reads the SQL, `tournaments.db.spec.ts` runs it; the app's
`tournamentView.ts` copies the names and its test imports the file). The feature `tournaments` (racket kind, built: task 0).

- **Who**: `TournamentAccessGet` -- SEE: any club role, or whoever acts for a current member record of the club (own, a FULL guardian's
  child) once published (a draft is the staff's); **a helper sees nothing**; no public route reads a tournament (the names are the
  members' only). `my.CanEdit` = the president and the secretary (the tournament, events, entries for others and guests, seeds, the
  draw, the order of play, withdrawals with a reason); `my.Referee` = the board or a coach (a result from the court side). ACT for a
  player (enter, answer as a partner, withdraw in time, enter / confirm / dispute a result): own or a FULL guardian, never a helper.
  Every writer: the access, then `ClubWriteCheck`, then `ClubFeatureCheck(…, 'tournaments')`; what tells members `ClubSendCheck`.
- **Entries** (`TournamentEnter`, `TournamentEligibleFill`): the field's limit under the event's row lock, the deadline, the groups and
  the birth dates; a doubles partner from the own family or, with `MembersSeeList`, any adult, who confirms (`TournamentPartnerAnswer`)
  unless the board entered the pair. **THE FEE: `TournamentChargeMake` is the one insert** (income type `event_fee`, no fee plan, P3 from
  `CourtPlanNoNext`, due in 8 days, the credit applied, its slip), per member player, a guest never; `CourtChargeDrop` takes it back
  (a withdrawal while open; later only with `_Waive`; a cancelled event). After the draw nobody withdraws: a walkover.
- **THE DRAW IS MADE IN TYPESCRIPT, CHECKED BY THE PROC**: `makeDraw` (ITF seed places, byes to the top seeds, the rest by mulberry32 of
  a random seed that is kept; round-robin by the circle; groups in a snake) gives round 1 (or the groups' matches), `TournamentDrawSave`
  checks it against the event (every entry once, the seeds on their lines, the byes, the size) and `TournamentKnockoutBuild` adds the
  later rounds and links them (the byes on at once). A new draw only while no match has a result (the old one kept as replaced). After
  the groups, the board's Ždrijeb završnice (`makeKnockoutFromGroups`: the winners on the top lines, no first-round rematch).
- **The order of play** (`TournamentMatchSchedule`): a court and a 15-minute time within the days, or `NotBefore`; **the match holds the
  court through a `CourtBlocks` row** ("Turnir: <event>"; `CourtBlockRemove` refuses it, 118146: it goes with its match); an event, a
  lesson or another block in the way 118148; members' bookings in the way are answered as `bookingClashes` (Scheduled 0), and the
  controller cancels them with the fee waived when `CancelBookings 1` comes. Both sides' adults get `tournament_match` and a push.
- **Results** on task 73's `MatchResults` (`Context 'tournament'`, `MatchScoreCheck`): a side enters, the other confirms in 48 hours
  (the hourly `tournament-confirm` = `TournamentResultsRun`, idempotent) or disputes (the board told); the referee's result is
  confirmed at once and replaces a waiting or disputed one. **`TournamentMatchFinish` / `TournamentMatchAdvance` are the one place the
  bracket moves.** A group's table: wins, then set difference, then game difference, then the draw's order (worked out in
  `tournamentRules.ts` from the procs' rows).
- **Alerts** (`notify.fanOut`, pushed): `tournament_partner`, `tournament_entry`, `tournament_draw`, `tournament_match`,
  `tournament_result`, `tournament_disputed`; to a side = the player's own account and every full guardian, never the actor.
- Routes: `/tournaments/mine`, `/tournaments/:id` (+ `/order-of-play/pdf?Day=`, `/events`), `/tournament-events/:id` (+ `/draw/pdf`,
  `/entries`, `/status`, `/seeds`, `/draw`, `/knockout`), `/tournament-entries/:id/answer | withdraw`, `/tournament-matches/:id` (+
  `/result`, `/confirm`, `/dispute`, `/schedule`), `/clubs/:id/tournaments` (GET, POST, PUT `/:id`). Audited `tournament.*`. Names only:
  `bin/CheckMemberResponses.sh` walks them (pools TournamentID, TournamentEventID, EntryID, MatchID).
- Export `tournamentEntriesOfYou`, `tournamentMatchesOfYou`, `tournamentResultsByYou`, `tournamentsKeptByYou`. Erase: THE DRAW AND ITS
  RESULTS ARE THE CLUB'S -- an erased player's entries stay as "Bivši korisnik" without the id; who made, scheduled or answered loses the id.

## Family payments, instalments and credits (PLAN §4.22; task 77)

Tables (DB v27): `FamilySlips` + `FamilySlipCharges` (a payer's one slip: the charges and their open amounts as made), `PaymentGroups`
(money that came once for several members: one `Payments` row per member, `Payments.GroupID`), `InstalmentRequests`, `CreditRefunds`,
`CreditTransfers`; `Charges.InstalmentOfChargeID / InstalmentNo / Instalments` and the kinds `refund`, `transfer_out`, `transfer_in`;
`BankTransactions.MatchKind 'family'`, `RefFamilyNo`, `PaymentGroupID`. Procs in `mysql/proc/FamilyFees/` (37), the rules in
`familyFees/familyFeesRules.ts` (`familyFees.spec.ts` reads the SQL, `familyFees.db.spec.ts` runs it; the library's
`familyFeesService.ts` copies the parts' and the split's rules). Slips, the bank and cash only: no card, and **the app never sends money**.
- **The family slip** (`FamilySlipCreate` → `FamilyPickCheck` → `FamilySlipMake`): 2–30 open charges with a slip, of ONE club, each of a
  member `MemberFeesAccessCheck` lets the caller pay for (118161, 118162); the reference `HR01 0-<YYYYMM>-<No><K>` (`FamilyReference`:
  member number 0 never exists, `No` from 10000 per club, MOD11INI). The charges keep their own references. A charge paid / changed /
  cancelled alone turns the slip `changed` (`FamilySlipSets`); `FamilySlipRemake` makes it again from what is open (the old `replaced`).
  Only its maker reads it (118163): another guardian never.
- **The matching**: `BankLineMatch` hands a valid family reference to `BankLineFamilyMatch`: **the exact open sum of an unchanged slip is
  paid with no click** (`BankLineFamilyPay`: `PaymentGroupMake` + one `PaymentMake` per member); short / over / changed are suggested
  (`familyShort`, `familyOver`, `familyChanged`) and `ClubBankLineFamilyAccept` pays the split worked out again NOW. **`FamilySplitFill`
  is THE ONE split** (oldest due date, then ChargeID; the rest a credit of the member picked, else of the slip's oldest charge's member):
  the statement's view, the accept and family cash all call it (`splitFamily` its twin). Undoing a payment of a group undoes the group.
- **Instalments**: `ClubChargeInstalmentsSet` (the treasurer / president, after `ClubWriteCheck`): a plan's fee or an opening debt, open or
  partly, not split yet (118167); 2–12 parts, rising dates from today to two years, **adding up to the charge's AmountCents** (118168);
  the paid allocations move onto the first parts; the parent `cancelled` "Podijeljeno na N rata"; the parts are charges (plan numbers
  9001–9999 by `CourtPlanNoNext`, "Rata k/N: <name>", their references and slips). Reminders and debts need nothing: they read live charges. A
  payer asks (`InstalmentRequestAdd`, one open per charge 118169; `instalment_asked` to the treasurer and the president), withdraws, or the
  club refuses / approves by splitting with `_RequestID` (`instalment_decided` to the asker).
- **Credits stay the `MemberCredits` view** (never a stored balance). `ClubChargeCancelToCredit` cancels a charge (and its parts) and frees
  what was paid as credit. **`ClubCreditRefund`**: cash = an isplatnica at once through the treasury (`TreasuryEntryInsert`, Source and type
  `refund`); bank = `prepared` with the order's data and barcode, paid by `CreditRefundLineLink` from the statement's outgoing line (the same
  amount, and the same IBAN when both have one; by itself when exactly one fits; else `ClubCreditRefundLink`, 118185); never more than the
  credit (118174); cancelled, never stornoed (118181 in Blagajna). **`ClubCreditTransfer`**: to a sibling of the same club with a common
  payer who agreed (118178), the how and when kept, audited. A refund and a transfer are charges of kind `refund` / `transfer_out` (+
  `transfer_in` on the sibling) so the ledger and the credit rule see them (plan numbers from 10001, `CreditPlanNoNext`).
- **Family cash** (`ClubCashFamilyPaymentAdd`): the member and their siblings with a common payer (`FamilySiblingsFill`), one group, one
  confirmation number, ONE treasury entry (`TreasuryGroupHook`), the mail to **`FamilyPayersFill`: the payers common to every child**;
  `PaymentGroupMineGet` opens the group's confirmation only for them (118183).
- Routes: `/fees/mine/family-slips` (+ `/:id`, `/remake`, `/pdf`, `/png`), `/fees/mine/charges/:id/instalment-request`,
  `/fees/mine/instalment-requests/:id/withdraw`, `/fees/mine/payment-groups/:id/confirmation`; the club's `/fees/charges/:id/instalments`
  and `/cancel-to-credit`, `/clubs/:id/fees/instalment-requests`, `/fees/instalment-requests/:id/refuse`, `/fees/members/:id/family`,
  `/cash-family`, `/refunds`, `/credit-transfer`, `/fees/refunds/:id` (+ `/png`, `/cancel`, `/link`), `/payment-groups/:id` (+
  `/confirmation`), `/bank-lines/:id/accept-family`, `/clubs/:id/fees/credits`. The fee cards (`/fees/members/:id`, `/fees/mine/:id`) carry
  `instalmentRequests`, `refunds` (and the club's `transfers`). Audited `fees.charge-instalments`, `fees.charge-cancel-to-credit`,
  `fees.instalment-refuse`, `fees.credit-refund`, `-cancel`, `-link`, `fees.credit-transfer`, `statements.line-accept-family`,
  `statements.cash-family`.
- Export `familySlipsByYou`, `instalmentRequestsByYou`, `instalmentRequestsDecidedByYou`, `creditRefundsToYou`, `creditRefundsHandledByYou`,
  `paymentGroupsHandledByYou`, `creditTransfersAgreedByYou`, `creditTransfersByYou`; the club's export `povrati-preplata` and
  `prijenosi-preplata` at the END of `EXPORT_PARTS` (a part's file number is its place: never insert in the middle). Erase: the club's
  money records stay; the person's ids go and their names become "Bivši korisnik" (a request's note is cleared).

## Membership cards and check-in (PLAN §4.23; task 78)

Table (DB v28): `MemberCards` (one row per card ever made, never deleted: `app` = the code changes every 30 s, at most one active;
`print` = a fixed code, printing again cancels the one before as `reprint`); `Attendance.Via` / `ScanMark`, `AttendanceChanges.Outcome` /
`Via` / `Prev*`. Procs in `mysql/proc/Cards/` (7), code in `src/modules/core/cards/`.
- **The QR names only the card's random `Ref`**; the 32-byte key is `SecretEnc`, encrypted with the field key in context `card:<Ref>`,
  decrypted ONLY into the answer of the card's holder (`GET /cards/mine`) or of whoever may take the sheet (`GET /events/:id/attendance/
  cards`). Never exported, never logged; the console's history (`ClubMemberCardsGet`) has no Ref and no key.
- **`MemberCardAccess`** is the one rule: own / full / helper hold a card (a helper prints and cancels nothing: 118187), the president
  and the secretary print and cancel; anybody else 118186 (a 403). `MemberCardIssue` is the one place a card is made (under the member's
  row lock; a member who left 118188), then `ClubWriteCheck`.
- **The check-in list** (`AttendanceCardsGet`) goes through `AttendanceAccessCheck` and answers the fee AS THE CALLER'S ROSTER DOES: a
  coach `FeeState` of their own groups' members, the president / secretary `Owes`; nothing medical (the sheet's dot is task 20's look).
- **A scan is a tap**: the app sends `Via 'scan'` (+ `ScanMark 'offline'`) through `AttendanceSave`; **`AttendanceMarkApply`** stores
  them and logs a mark older than the row's (`stale`) as **`Outcome 'lost'`** with both names (`ByName` = the lost tap's, `PrevByName` =
  the kept one's), unless a change row already has that tap (a resend adds nothing). Its twin is `attendanceRules.ts` (`logKnows`).

## Team matches (PLAN §4.24; task 79)

Tables (DB v29): `TeamMatches` (one per event and day, made the first time a coach does something with it; the score, `ScoreSource`
live / hand, the scorer), `TeamMatchPlayers` (the squad and the lineup), `TeamMatchEvents` (the taps, APPEND-ONLY, each with the phone's
`ClientID`; an undo names the tap it takes back), `Clubs.MatchStatsMinAge`. Kept apart from `MatchResults` (the racket clubs'). Procs in
`mysql/proc/TeamMatches/` (18), code in `src/modules/core/teamMatches/`; the feature `matches` (team sections).
- **`TeamMatchAccessGet`** is the one rule: a picker (the president, the secretary, a coach of the event's groups), a scorer (a picker
  or a team manager of the group), a viewer (the club's staff, the families on the event's list); else 118191. Every write then
  `ClubWriteCheck`; the call and the result's alert `ClubSendCheck`.
- **The rules by sport are `teamMatchRules.ts`** (pure). The procs answer the same codes for the same values (`CODES`), and the app's
  `utils/teamMatchView.ts` is held to it by its test. **The medical block** reads `MedicalStatusFill` for the match day, and the
  squad's look is logged (context `squad`).
- **The taps**: `TeamMatchEventsSave` takes a batch; a `ClientID` already stored is `same` (a batch sent twice counts once); one scorer
  at a time (118202 until Preuzmi zapisnik); the score is `TeamMatchScoreFill`'s (the twin of `scoreOf`) unless a hand result is set.
- **Under the club's age limit** (12, only raised) the season is by surname, the scorers leave the child out, and another family's
  answer has the goal with no name (`Hidden`). **A name in the report needs `results_names`** (`MemberConsentCheck`), else "#<shirt>".

## Votes: the statute's rules, decision types, the voter roll (PLAN §4.25; task 80)

Tables (DB v30): `ClubStatutes` (a version per row: draft, confirmed, replaced), `StatuteBodies`, `StatuteDecisionTypes` (each rule with
its article), `ClubBodyMembers`, `Votes` + `VoteCounters`, `VoteRoll` (FROZEN at the call; `AddedLater` = put on by a correction),
`VoteRollChanges` (APPEND-ONLY), `VoteObjections`. Procs in `mysql/proc/Votes/` (19), code in `src/modules/core/votes/`. The polls of
task 24 are untouched.
- **`VoteBoardAccess`** is the club's side (twin `boardOf`): the board reads (118225 for any other role), the president types the rules
  (118222), another board member confirms (the typist: 118223), the president or the secretary act (118226).
- **`VoteRollFill` is the one roll rule** (twin `rollEntry`, in the reasons' order); a body's vote = that body's members. `ClubVoteCreate`
  numbers it (`VoteNumberNext`, no gaps), copies the rules and the roll in one transaction; **`VoteRollChangeApply` is the one writer of a
  change** (a correction or an accepted objection, with its reason), until the vote starts (118232).
- **`voteNotice`**: binding only with the statute's article on electronic voting for that body; else every answer, alert and PDF starts
  "Savjetovanje, nije odluka kluba". A minor's consent is `MemberConsentSet` purpose `minor_vote` (14–17 only: 118241).
- The member's side through `MemberAccessCheck` (own / full; a helper sees nothing and cannot object: 118236). Codes 42255–42265,
  118221–118245; export `votesKeptByYou`, `bodyMembershipsOfYou`, `voteRollsOfYou`, `voteRollChangesOfYou`, `voteObjectionsByYou`.
- **Task 81 (DB v31, PLAN §4.26)**: `VoteProposals`, `VoteOptions`, `VoteFiles`, `VoteCasts`, `VoteBallots`, **`VoteSecretBallots`**,
  **`VoteChain`**. **`VoteChainAdd` is THE ONE WRITER of the chain** (hash = SHA-256 of prev | vote | seq | kind | time | payload);
  nothing updates or deletes a chain row, a cast, a ballot, the box or a proposal. **`VoteTickApply`** (open at the start: the content
  and `ContentHash`; count at the end: the `closed` event with the counts, the box's and the receipts' hashes) runs first in every
  read and ballot, under the vote's row lock, and in the minute job `votes-tick`. **`VoteCast`** is the one ballot writer: a secret
  vote's choices ONLY in the box (a random key; no member, user, time or counter), the route logs no body, the handler a number only.
  **No count, turnout or voter list before the end, for anybody** (`VoteBallotSets`). The rules of the count are `voteCount.ts`, of the
  check `voteChain.ts` (also `bin/CheckVoteChain.js`). Codes 118246–118265.
- **Task 82 (DB v32, PLAN §4.27)**: a session is a vote of `Mode 'session'` (no ballot of its own), **each round a vote of `Mode
  'round'`** (`ParentVoteID`, `ItemSeq`, `RoundNo`: task 81's ballot, chain and count as they are); `Assemblies`, `AssemblyItems`,
  `AssemblyAttendance`, `AssemblyProxies`, `AssemblyRounds`, **`AssemblyRoundVoters` (FROZEN at the round's opening)**,
  `AssemblyPaperEntries`, `AssemblyMinutes`, `AssemblyFilings`. **`AssemblyAccess`** is who acts (Enter = the president or the
  secretary; the desk = Enter + the session's chair and recorder; 118266). **`AssemblyLiveFill`** is the one quorum count (in the room
  + online + represented); **`AssemblyCastCheck`** (from `VoteCast`) the one "who may give this member's ballot in this round" (the
  holder for a represented member, the desk's two entries for a paper voter, nobody for a secret round's paper: totals only through
  `AssemblyPaperTotals`). Every in / out, proxy, officer, wait, round, end and the minutes' lock is an event of the session's chain.
  The rules around the procs are `voteSession.ts` (the tie, the totals, the results, `filingsFor`, `minutesDraft`). Codes
  118266–118297, 42269–42277; export `sessionOfficesOfYours`, `sessionAttendanceOfYours`, `sessionProxiesOfYours`,
  `sessionRoundsOfYours`, `sessionPaperOfYours`.

## Volunteers (PLAN §4.28; task 83)

Tables (DB v33): `VolunteerActions`, `Volunteers` (ONE per club and person: a member, an account the club knows, or a person from
outside), `VolunteerSignups` (+ the signed contract's scan, `volunteer-contracts/<ClubID>/…`), `VolunteerHours`, `VolunteerCosts` (a
Blagajna entry of the type `volunteer`), `VolunteerConfirmations`, `VolunteerReminders`. Procs in `mysql/proc/Volunteers/` (37), code in
`src/modules/core/volunteers/`. The law: Zakon o volonterstvu NN 58/07, 22/13, 84/21; Pravilnik NN 109/2021.
- **`VolunteerBoardAccess`** is the club's side (twin `boardOf`): the president and the secretary act, the treasurer reads and pays costs
  (`TreasuryAccess`), a coach 118301; a write then `ClubWriteCheck`. **`VolunteerActionAccess`** adds the action's leader for their own
  action (names and hours only). The member's side: own / full through `MemberAccessCheck` (a helper never for a child: 118305).
- **`VolunteerAgeCheck` is THE AGE RULE** (twin `ageRule`, the same codes in the same order, 118310–118315): at the sign-up, the board's
  adding and accepting, an hours entry and an action's change. A minor's consent is `MemberConsentSet` purpose `volunteering` (or
  `Volunteers.PaperConsentOn`).
- **`VolunteerChildWorkOk`**: an action with children accepts only a person with a clear, current check and no ban (118307, one neutral
  refusal); `BackgroundStatusFill` lists them (`Why 'volunteer'`), `ChildWorkBanCreate` calls `VolunteerBanEnforce`.
- **Hours** (`VolunteerHoursSave`, twin `hoursProblem`): the leader or the board enters, the volunteer or a child's full guardian answers
  (`VolunteerHoursConfirm`), the board may mark the club's paper (`ClubVolunteerHoursPaper`); a confirmed entry never changes. **Only
  confirmed hours count** in a confirmation and the report.
- **Costs**: `ClubVolunteerCostAdd` writes the isplatnica through `TreasuryEntryInsert` (cash), `ClubVolunteerCostLink` names a bank
  expense already typed `volunteer`; never a reward.
- **The report** (`ClubVolunteerReportGet` → `reportNumbers`, `reportLines`, `reportCsv`): people with confirmed hours in the year, by
  the age on their first confirmed day; audited `volunteers.report-export`. **The daily step `volunteers`** (`VolunteerRemindersRun`) is
  a reminder only, from 1 March and 7 days before 31 March; "as of" a day: `POST /admin/jobs/run { Step: 'volunteers', AsOf }`.
- Export `volunteerRowsOfYou`, `volunteerSignupsOfYou`, `volunteerHoursOfYou`, `volunteerCostsOfYou`, `volunteerConfirmationsOfYou`,
  `volunteersKeptByYou`; the erase keeps the club's record
  (the name, no account id): `docs/DATA-rights.md` "Volunteers (task 83)".

## Import (PLAN §4.1 step 3, §5.4, §5.12; task 09)

The console's "Članovi → Uvoz": **upload → dry run → apply**, the president or the secretary
(`membersImport.controller.ts`, `mysql/proc/Import/`; tables `ImportBatches`, `ImportMappings`).

- **Upload** (`POST /clubs/:id/imports`, multipart `file`): `.xlsx` (read-excel-file, the first
  sheet) or CSV (`;` `,` or tab; UTF-8 or Windows-1250), at most 5 MB / 5000 rows / 60 columns,
  parsed in memory (`import/importParse.ts`); an old `.xls` is refused (117524). The file is
  **kept** under `imports/<ClubID>/<uuid>` (`ImportBatches.FileS3Key`) so apply reads the same bytes.
  It holds OIBs in the clear, so the daily step **`import-files-prune`** (`ImportFilesPrune`) drops
  an unapplied batch after 7 days and an applied batch's file after 90; the S3 sweep deletes it.
- **Guessing** (`import/importColumns.ts`: `IMPORT_FIELDS`, `SYNONYMS`): a header is folded
  (`normHeader`) and matched whole, else by its longest known beginning. The remembered mapping
  per club (`ImportMappings`, written at every dry run) wins over the guess. **A new header a real
  file brings is one word in `SYNONYMS`.** A guessed "Kategorija" whose values are not membership
  categories becomes the group (`refineMapping`).
- **The dry run's rules are ONE function, `checkRows` (`import/importCheck.ts`)**, pure; the
  controller feeds it the kept file, the mapping and `ClubImportContextGet` (the members with the
  OIB's **keyed hash**, never the ciphertext). Per row: `new` / `changed` (fields old → new) /
  `duplicate` (an unchanged member, or an earlier row of the file) / `wrong` (reason keys) /
  `skipped`. The same person = the OIB hash, else the name (folded, word order ignored) with the
  date of birth (equal, or missing on one side when that leaves one candidate). **An empty cell
  never clears a value; a member number is never changed; a former member is refused.** Bad
  contact values, a bare birth year and unknown sex / category words are **warnings**: the row goes
  in without them. Reason keys are worded in `srv:import.reason.*` and `importFiles.ts` (`REASON_HR`).
- **Apply** (`POST /imports/:id/apply { Fingerprint, Skip }`): **the console sends no rows**. The
  API runs `checkRows` again; its fingerprint must equal the dry run's (117528 otherwise), OIBs are
  encrypted, and `ClubImportApply` writes everything in **one transaction**: new rows through
  `MemberNumberNext` (the file's number moves the counter past it), changed rows set only the
  fields the row carries and log statutory changes in `MemberChanges`, groups are closed / opened
  (never deleted), contacts updated by id or appended. Audited as `members.import`.
  **Nothing is sent** (`import.spec.ts` holds the procs to that).
- **The log** (`GET /clubs/:id/imports`), the refused rows as Excel (`GET /imports/:id/refused`:
  the batch stores row numbers and reason keys only, the cells come from the kept file; every
  cell through `safeCell`) and the template (`GET /clubs/:id/imports/template`).
- **Built on a made-up file** (`docs/samples/`, `bin/makeImportSample.js`): the pilot club's real
  Excel has not been seen (PLAN §10 step 2).

## The status guard (PLAN §1.4, §5.3)

`Clubs.Status`: requested → setup → active (→ paused / closed; closed is final). Two procs hold
the rule, and nothing else compares a status to decide:

- **`ClubWriteCheck(ClubID) → code`**: every proc that writes a club's data calls it after its role
  check. `closed` 117003 (no writes), `paused` 117004 (read-only), else 0. `clubs.spec.ts` lists
  the writers and fails when one does not call it.
- **`ClubSendCheck(ClubID, 'staff' | 'parents') → code`**: "may this club send?". Staff
  (invitations to a club role) in setup and active; parents (claim invitations, slips, reminders,
  announcements) **only in active** (117009 in setup). Every later proc or job step that sends in a
  club's name calls it; `ReminderQueueClaim` withdraws a club's queued row when the club is not active.

## Sessions (task 38, 2026-11-20; eventDrawMe's task 23, ported)

**The values, the same in every app on this platform** (eventDrawMe, tempoLab, weAndMe, Na Terenu, ...; the owner,
2026-11-19: "yes same value"; `~/_mycode/_docs/SYNC-PLAN.md` X1):

| client (AppName) | token lifetime | renewed | so it is signed out after |
|---|---|---|---|
| **the app** (`naterenu`: iOS, Android **and its web build**, PLAN §1: the same app, the same AppName) -- parents, players, coaches, the board alike | **30 days** (`tokens.appTokenExpiresIn`) | at every open once the token is an hour old, on every return to the foreground (in a browser: the tab shown again), every 15 min in use | 30 days without being opened |
| the console (`srv`: our admin and the club boards) | **8 hours** (`tokens.tokenExpiresIn`) | never | 8 hours, or 30 minutes idle (the console's own timer) |
| the site (`web`) | -- | -- | nobody signs in on the site (PLAN §2.6); its `AppName 'web'` only stamps an invitation's sign-up and its consents |
| no AppName (old builds, scripts) | 8 hours | as the client does | -- |

dev and prod are 8 h / 30 days; the `code` profile keeps the console's shorter 4 h and gives the app the same 30 days (the
expiry is tested in jest with a moved clock, so a short value buys nothing); `example` 1 h / 30 days.
`refreshTokenExpiresIn` belongs to the refresh COOKIE, which no client uses (`useSecretCookie` false), and is unchanged.
Na Terenu's only difference from eventDrawMe: the long-lived AppName is **`naterenu`** (eventDrawMe's is `app`).

**The mechanism: one token, its lifetime picked by its own `app` claim.** The login writes `app` (the normalised AppName,
`gate.appName`); `GET /refresh/token` re-signs the presented claims, `app` included; `CustomJwtService.signAsync` takes
`accessTokenExpiresIn(tokens, claims)` (`common/auth/sessionLifetime.ts`): `app` = `LONG_SESSION_APP` (`'naterenu'`) → 30
days, anything else → 8 hours. The app renews at every open (`app/src/library/utils/sessionRenewal.ts`), so after any open its
token has at least 30 days less an hour left. **Why not a separate long-lived refresh token:** every way a session ends already
works on this token and keeps working unchanged -- the `jti` denylist (sign-out, "sign out other devices", a password change or
reset, our admin's "sign out everywhere"), `ErasedAccountsRegistry` (an erase) and the claims re-read at renewal (an inactive
account, a changed password) -- while a second token would be a second credential to store on the phone, rotate, send to a new
endpoint and revoke. The login and refresh answers keep their shape, so an app build from before still works (it renews only in
the token's last hour, i.e. 30 days from its last renewal). The price: a stolen app token works for up to 30 days unless the
session is ended -- which is what "sign out other devices", a password change and our admin's "sign out everywhere" are for, and
they end it at once.

**What keeps that true:**
- **The long lifetime only for a token that can be revoked.** If the login cannot write the `UserSessions` row, the app gets the
  8-hour token without `app` (and keeps 8 h at every renewal). If a renewal cannot move the row's `ExpiresAt`, the app gets its
  own token back (the denylist holds a revoked session only until the row's expiry).
- **The denylist covers 30 days**: the row's `ExpiresAt` is the token's own; a revoked app session stays listed
  (`SessionDenylistGet`) until then -- a row per sign-out in the last 30 days at most, read every 10 s.
- **An erase looks back 31 days** (`UsersRecentlyErasedGet`, `ERASED_LOOKBACK_DAYS`): the registry is refilled at boot with every
  account erased within the longest token's life. `sessionLifetime.spec.ts` fails if a profile's lifetime outgrows it.
- **A password change: the phone that made it stays.** `UserUpdatePassword` revokes every OTHER session in its transaction
  (`_KeepJti`) and rotates `PassUuid`; the renewal refuses a token with the old `PassUuid` unless its own session is live
  (`UserTokenClaimsGet(_UserID, _Jti)` › `SessionLive`: not revoked, not expired), and from then on carries the new one -- also
  while the denylist cannot be read (it fails open), a revoked session's renewal is refused. Before, the changing device stopped
  renewing too (with 8 h it was signed out within the day; with 30 days it would have been at its next open). A reset
  (`UserPassTokenUpdate`) revokes all.
- **The app hears it at its next call** (task 43, weAndMe's 45; until then at the next open): any 4001 / 4002, a renewal's or
  another call's, sends it to the sign-in (`AuthProvider`, `endsSession`), if the token that call carried is still its login;
  offline, offline mode, a timeout or a 5xx changes nothing. Every 401 this API sends is 4001 or 4002 (`auth.guard.ts`,
  `refresh.controller.ts`), so a 401 always means the session is over. Only the login goes then (not `clearAllAppData`): unsent
  attendance taps wait for the next sign-in, as they did after an expired token.
- **A CLUB ROLE TAKEN AWAY BY THE BOARD ENDS AT ONCE**, whatever the token's age: no club and no club role is in the token
  ("Rules that hold everywhere"), every proc reads the caller's roles through `ClubAccessGet`, so the next request after
  `ClubRoleRemove` is 117001 (the account itself stays signed in). `Users.Role` (our admin) is in the token and is re-read at
  renewal; our admin's procs check `Users.Role` themselves, and a demotion that must also end the sessions is followed by
  "sign out everywhere" (`POST /user/admin/:UserID/sessions/revoke-all`).
- **The web build's token is in the browser's localStorage** (`auth_tokens`, task 36's token store; the phone keeps it in the
  keychain): a 30-day token there lives as long as the browser keeps it -- a shared or public computer keeps that person signed
  in for up to 30 days of not being opened unless they sign out (which clears it and ends the session on the server), and
  anything that can run script on the app's origin can read it (the app loads no third-party script; `/cookies` names the key).
  A lost browser is signed out from another device (☰ › Profil › "Prijavljeni uređaji"), as a lost phone is.

**Tests:** `common/auth/sessionLifetime.spec.ts` (every profile's values, measured off a signed token; `naterenu` the one
long-lived AppName, the app's App.tsx sending it; the 31-day look-back) and **`common/auth/sessions.db.spec.ts`** (the real
login, renewal, AuthGuard, user routes and club procs on the demo with the token clock moved: the app opened every 29 days for
87 days stays in, left 31 days is out; the console 8 h as before; sign-out, sign out other devices, a password change (the
changing phone keeps renewing, a stray old token does not, nor a revoked one while the denylist fails open), a reset, our admin's
"sign out everywhere", an erase (also after a restart; 30 vs 32 days back), **the coach whose role the president takes away gets
117001 on the same token at once**, the two fallbacks). Each fix was broken once on purpose and a test failed. `test:platform`
checks the 30 days and the renewal's; the rehearsal's R0 the app's 30 days and the console's 4 h, R24 the role taken away. The
app's side: `library/utils/__tests__/sessionRenewal.test.ts`.

## The step-up (PLAN §2.5)

`common/auth/reauth/`: `POST /user/reauth { Password }` gives any signed-in user a proof (five
minutes, this user, this session); a `@RequireReauth` route takes it as `X-Reauth-Proof`, or
`Password` in the body. 46901 none, 46902 not valid for this session, 46903 expired; a refusal is
audited under the route's own action. The guard runs BEFORE the ValidationPipe and the proc: a request it refuses gets
46901 before any 406 of its body or 403 of the proc.

**THE RULE (task 32; the owner, 2026-11-19, on staff grants: "same thing ask for pass"): A GRANT OF MONEY OR SENSITIVE
DATA ASKS FOR THE PASSWORD AGAIN.** Our admin's approvals and switches -- `POST /clubs/admin` (a club and its first
president: `club.create`), `POST /clubs/admin/requests/:id/approve` (`club-request.approve`), `PUT /clubs/admin/:id/status`
(every switch: `club.status`), `PUT /clubs/admin/:id/plan` (`club.plan`, as weAndMe's plan grant) -- and a role that opens
the club, its money or its sensitive data, on both invite routes: the president, **the treasurer** (fees, statements, cash,
the treasury, the books) and **the secretary** (members with their OIBs, medical certificates, the coach register)
(`presidentStepUp.ts` `STEP_UP_ROLES` / `givesStepUpRole`, action `club.role-invite`); and **naming the safeguarding
contact** (`PUT /clubs/:id/safeguarding` with a UserID: the reports, the kept copies, the concerns; `club.safeguarding`).
**Left without it, on purpose** (`clubs/grantsStepUp.spec.ts` holds both lists and fails on an unlisted write of our
admin's club console): a coach's / team manager's role and groups (one paid / not icon, one medical dot, never an amount, a
certificate or an OIB; the secretary gives them every season), removing a role (a president's asks through the proc),
revoking an invitation, refusing a request, the contract record and its scan (the approval and the status that rely on
them ask), the RNO register (public data), the president's own "go active" (the checklist green; our admin's switch asks),
claim invitations (not a role: one child's data to its own adult, on a verified e-mail or the letter's code), the club's
other switches (`MembersSeeList`, the chat's, the team manager's: no money, no sensitive data) and the fee plans (the
club's own prices for its members, reviewed as a draft before issue). The config keys: `needsStepUp()` in
`audit/configKeys.ts` (task 32, weAndMe's; trimmed, the floors only; the kinds are `version` / `date` / `url` /
`instant` -- Na Terenu has no `flag` / `count` / `usd` key in AppConfig: the switches are `PUT /admin/flags`).

Behind it, all told: a club's bank account (`club.bank-account`),
the president's role (`club.president`), `guardian.remove`, erase, export, maintenance, config
floors, the sweep, task 32's list above, **and (task 21) every write of criminal-record data** -- a check (`background.check`), a ban (`background.ban`), a
ban's step (`background.ban-step`), a lift (`background.ban-lift`) -- **and the switch `SecretarySeesBackground`** (`club.background-switch`,
`when:` the body carries it: it widens who sees them). Reads are not behind it (each one is logged). `when:` gates only some requests of a
route (it sees the raw body); when the deciding fact is in the database, do as `ClubRoleRemove`
does: pass "was a step-up done" to the proc and let it answer 46901.

## The plan gate and the club's subscription (task 84, PLAN §4.29, §5.1)

**`beta_all_free` is on: everything is open to every club.** `PlanFeatures` is the one list of what belongs to what (`free`, `uprava`,
`tereni`; its twin `PLAN_FEATURES` in `clubs/clubRules.ts`), the view `ClubCover` says until when a club is covered,
`ClubEffectivePlanGet(ClubID, OUT plan, OUT courts)` what is open today.
- **A writer of an Uprava or Tereni feature calls `ClubFeatureWriteCheck(ClubID, '<feature>', OUT code)`** instead of `ClubWriteCheck`, before
  it writes (117401 Uprava, 117403 Tereni). One that must stay open keeps `ClubWriteCheck` with a comment `-- plan-open: withdraw | called |
  child | law: why`. **A read or an export never asks the plan.** A new feature: a row in `PlanFeatures` (table, transform, `PLAN_FEATURES`),
  its name in the console's `clubPlan.feature`. `subscriptions.spec.ts` reads every proc for all of this; `subscriptions.db.spec.ts` walks
  every feature with the flag off.
- **The record** (`mysql/proc/Subscriptions/`, `src/modules/core/subscriptions/`): `SubscriptionFill` = a club's state, `SubscriptionPeriodsFill`
  = its unpaid periods with amounts (the list in force on the period's first day, or the agreed price; `AnchorDay` for month ends),
  `SubscriptionCountsKeep` = the count of the first day, kept. The TypeScript twins (`subscriptionRules.ts`) are held to them. Every admin proc
  asks `SubscriptionStaffCheck`, every change is `@RequireReauth` and audited. Payments are never edited; only the last is cancelled.
- The daily step `subscriptions` (09:00) starts free days, keeps counts and, **only with the flag off**, mails the president and the treasurer
  once before and once after (`SubscriptionNotices`); never a notification. The flag goes off only when each club that would lose something was
  told 30 days before (117405, `AdminFlagsSet`).
- **Nothing is sold in the stores**: nothing a phone reads (`GET /clubs` `readOnly`, the shared error texts) names a price, a plan or a
  purchase (the app's `__tests__/neutralPlan.test.ts`). No invoice is issued here.

## Field encryption (PLAN §5.7)

`common/crypto/fieldCrypto.ts`: `encryptField(keys, context, plain)` → `'v<keyID>:<base64>'`
(AES-256-GCM, random IV, the context as additional data, so a value moved to another row does not
open), `decryptField` (null, never a throw), `hashField(keys, scope, value)` / `oibHash` (HMAC-SHA256,
for equality and duplicate checks). `FieldCryptoService` wraps them with the key from
`FIELD_ENCRYPTION_KEY`. **Members' OIBs use it (task 08; "Members" below), and the chat's texts (task 18: contexts
`chat:<ConversationID>`, `chat-report:<ClubID>`, `concern:<ClubID>`)**; and the treasury's partners (task 22: context and hash scope `treasury-oib:<ClubID>`, `treasuryOibScope`). Never fall back to storing a plain value. Where the key is kept:
`docs/RUNBOOK-environments.md`.

The OIB checksum (ISO 7064, MOD 11,10) is `common/validation/oib.ts` and the proc `OibCheck`; a
club's own OIB is public register data and is stored in the clear.

## The jobs worker and the reminder queue

`common/jobs/jobs.service.ts` (iZgrada's `common/dailyJob` with naRedu's minute lane): minute jobs
(`registerMinute`, locked by `JobLocks`) and daily steps (`register`, once a day from an hour in
Zagreb, `JobRuns`). Registered now: `reminders`, `member-invites`, `slip-mails`, `dunning-messages`, `chat-roster-notify`, `announcement-mails` and `club-exports` (task 26: a club's ZIP, one at a time; a request also kicks it at once) (minute), **`rsvp-reminders` (hourly: a minute job with
`everySeconds`, task 16)**, `s3-sweep`, `mail-log-prune`, `import-files-prune`, `guardians-age18`, `charge-run` (05:00), `dunning` (09:00, `DUNNING_HOUR`), `medical` (07:00), `background` (07:00, task 21), `ladder` (07:00, task 73: the ladder's deadlines; its 48 hours also hourly as `ladder-confirm`), `obligations` (06:00, task 25), `subscriptions` (09:00, task 84), `chat-roster` and `chat-kept-purge` (04:00) (daily).
`JOBS=0` turns the timer off; `GET /admin/jobs`, `POST /admin/jobs/run { Step }`.
`ReminderQueue` (UTC `FireAt`): write with `ReminderQueueAdd`, withdraw with `ReminderQueueCancel`;
`ReminderQueueClaim` re-checks at fire time. A task that adds a kind appends it to the enum and
adds its re-check there (`rsvp`: `EventRsvpReminderRecheck`). Channel `email` is MAILED by the worker (task 16), `push` pushed.

## Error codes

`src/common/errors/errorCode.service.ts` is the registry (Croatian texts);
`bin/CheckErrorCodes.sh` fails on a code that is raised and not registered.

| Range | What |
|---|---|
| 2000–4041, 40100–40799, 100100–107003 | the platform's (login, user, settings) |
| 41860–41869, 43201–43202, 46781–46788, 46901–46903 | storage sweep, jobs page, account data DTOs, step-up |
| **42001–42049** | clubs DTOs (42041–42049: onboarding) |
| **42051–42066** | persons and guardians DTOs |
| 103601–103602 | the reminder queue |
| 115200–115210, 115601–115674 | the console; account data (115614 / 115647: the last president; 115674 another user's data, a 403) |
| **117001–117020** | clubs: access, the status guard, roles (403: 117001, 117002, 117005, 117012) |
| **117021–117032** | club onboarding: lookup, request, approval, checklist, RNO loads (117032 is a 429) |
| **117101–117111** | invitations (403: 117106; 117111 is the throttle's 429) |
| **117301–117316** | persons and guardian links (403: 117301, 117302, 117304, 117305) |
| **117401–117402** | club plans |
| **42071–42087**, **117501–117517** | seasons, groups, members, the members list (403: 117501, 117513) |
| **42088–42091**, **117521–117531** | the import of members (403: 117525) |
| **42092–42099**, **117541–117556** | guardians, invitations and claims (117550 is the wrong-code throttle's 429) |
| **42101–42110**, **117561–117581** | the sign-up form, sign-up requests and consents (117561 is a 404) |
| **42111–42118**, **117601–117623** | fee plans, charge runs, charges, opening balances (403: 117601, 117606, 117608, 117609, 117616) |
| **42119**, **117624–117628** | slips (117624 no default account; 117625 the link is a 404) |
| **42120–42126**, **117631–117653** | statements, matching, payments, cash (403: 117631, 117635, 117642; 117644 a DTD / entity) |
| **42127–42130**, **117661–117664** | reminders and debtors (403: 117661) |
| **42131–42135**, **117701–117719** | the calendar and RSVP (403: 117701, 117702, 117712) |
| **42136–42139**, **117721–117735** | attendance (403: 117721, 117728; 117726 / 117727 / 117731 / 117732 come per mark in `results`) |
| **42141–42149**, **117801–117845** | the chat (403: 117801, 117812, 117816, 117823, 117829, 117832, 117833, 117835, 117837, 117838, 117839, 117841; 117844 = no field key) |
| **42150–42157**, **117851–117869** | a club's announcements (403: 117851, 117852, 117856, 117857, 117859, 117860, 117861) |
| **42160–42164**, **117871–117889** | medical certificates and the sensitive-data log (403: 117871, 117872, 117875, 117878, 117881, 117882) |
| **42165–42173**, **117891–117919** | the coach register and criminal-record certificates (403: 117891 "not found", 117892, 117893, 117894, 117904, 117906, 117907, 117909; 117895 a banned person into a group with minors) |
| **42174–42182**, **117921–117949** | the treasury (403: 117921 "no such entry in your club", 117002 not president / treasurer) |
| **42183–42185**, **117951–117953** | the books (117951 double-entry bookkeeping, 117952 the period) |
| **42186–42195**, **117961–117989** | Glas kluba: polls (117961–117975) and the register of decisions (117976–117989) (403: 117961, 117962, 117966, 117967, 117976, 117977, 117978, 117987; 117979 = never edited) |
| **42196–42199**, **117991–117996** | Home / Danas DTOs and the obligations list (403: 117991 not the board, 117992 no such line for your role; 117993 a sensitive line takes a reason and no note, 117994 the state, 117995 a dismissal needs a why) |
| **42200–42202**, **118001–118021** | data rights and the club's exit (403: 118001 not the president, 118003 no such export for you, 118011 not the president; 118002 one is being made, 118008 the requester is no longer the president, 118015 the closing export is not ready, 118021 the support view refused) |
| **42204–42209**, **118031–118049** | sports and features (118035 no such feature, 118036 not offered, 118037 not on) |
| **42210–42215**, **118051–118076** | courts and booking (403: 118062 not yours to book for, 118065 no such booking for you, 118071 no such period; 118058 taken, 118066 too late to cancel) |
| **42216–42218**, **118077–118082** | court prices (403: 118081 no such rule; 118078 names the rule met) |
| **42219–42224**, **118083–118103** | private lessons (403: 118090 no such slot, 118096 no such lesson, 118101 no such pack, 118103 not yours to book for; 118083 the court is a lesson's, 118094 a minor with this coach -- neutral words) |
| **42230–42236**, **118126–118152** | tournaments |
| **42237–42243**, **118161–118185** | family slips, instalments, credits (403: 118162 not yours to pay for, 118163 no such family slip for you, 118170 no such request, 118176 no such refund, 118183 the group's confirmation is for a payer of every child) |
| **42247–42254**, **118190–118216** | team matches (403: 118191 no such match for you, 118193 not a picker, 118212 not the board or the team's coach; 118195 the medical block, 118202 another scorer) |
| **42255–42265**, **118221–118245** | votes (403: 118222 not the president, 118223 the typist confirms, 118225 not the board, 118226 not the president or the secretary, 118231 no such vote for you, 118236 not yours to object for, 118239 no such objection for you; 118227 no confirmed rules, 118232 the vote started, 118241 not 14–17) |
| **42225–42229**, **118104–118125** | the ladder (403: 118106 not yours to act for -- a helper, another family --, 118109 no such ladder for you, 118116 no such challenge for you; 118113 out of range, 118114 a live challenge, 118115 safe days, 118119 not a tennis score, 118120 the other side confirms) |
| **42278–42289**, **118301–118341** | volunteers (403: 118301 not the board, 118302 no such action for you, 118303 no such volunteer, 118305 not yours to sign up for, 118321 no such sign-up, 118326 not yours to answer for, 118335 no such confirmation; 118307 the check for work with children -- neutral words, 118310–118315 the age rule) |
| 118601–118603 | the jobs worker |

## The demo data (code profile only)

`bin/seedDemo.sh` (called by `createTablesInDB.sh` locally): our admin; "NK Primjer" (active, a DPA
record, a bank account) with a president, a treasurer, a secretary, two coaches, the season
2026/27, the section Nogomet and the groups U9 / U11 / U13; Luka Horvat with a mother, a father and
a grandmother (helper); Ema and Filip Kovač, whose parents are each tied to both; Nika Babić with
one parent; Dino Marić, 16, with an own account; "KK Primjer" (in setup) where the Kovač father is
the treasurer and whose checklist is open; the RNO register filled from the sample file; one waiting
club request ("RK Uzorak", asked by the Babić mother as its secretary; since task 69 for Rukomet). **"TK Primjer"** (task 69,
`demoTennis.sql`): active, a Tenis section (so the six racket features are offered), Tea Tenisić its president, Toni Reketić its coach, the
groups Teniska škola U10 and Odrasli, members, Lana Servić Mia's guardian, Boris Lobić an adult player; **its courts** (task 70,
`demoCourts.sql`): Teren 1–3 (clay), the hours Zima / Ljeto, U10's series on Teren 2 on weekdays 16–18, the board's block on Teren 3 on Mondays
07–09, Boris's booking the day after tomorrow 19–20 and Mia's tomorrow 17–18 (tomorrow 18–19 on Teren 1 stays free); **its lessons** (task 72,
`demoLessons.sql`): Toni gives lessons (no criminal-record check, so a lesson for Mia is refused: 118094), his "Privatni sat 60 min" (25 €)
with a pack of 5 for 110 €, the club's "Sat u paru 60 min", Thursdays 10–12 WITHOUT A COURT (the courts' demo and specs keep every court
free) for four weeks, Boris's single lesson; the club bills after the lesson; **its ladder** (task 73, `demoLadder.sql`): "Seniori - singl"
with the task's rules and six players -- 1 Ivan Forić, 2 Marko Bekić, 3 Tea, 4 Petar Gemić, 5 Boris, 6 Nika Ritić (four members without an
account, put on by `LadderPlaceSet`) -- and one withdrawn challenge (Tea to Marko), no live one. All `@naterenu.test`. The passwords are printed once and stored nowhere.
**NK Primjer's members** (`mysql/defaultData/demoMembers.sql`, loaded by the same script, also into
an older demo database): 39 records, numbers 1–9 tied to the demo persons (the board and Ana Horvat
as adults, the five children), 10–39 without a person, ten per group; 12 have no OIB, some no birth
date, joining date, address or contact, two have left. "Members see the list" is off.
`demoClaims.sql` (task 10): the guardians own their contact rows, Luka Horvat's father is the named
payer, four invitations (two pending, one expired, one revoked; none opens), three guardians'
requests, and one claim code printed once by the seed (`bin/seedDemoClaimCode.js`).
`demoSignup.sql` (task 11): NK Primjer's form open and its public page on, three questions, two requests of the Babić
mother (one waiting with the club's question, one refused), the consents of the children 5, 6, 7 and 9 (Luka Horvat's
"social media" given and revoked: two rows), none for Nika Babić (her mother is asked).
`demoFees.sql` (task 12; written through the real procs as the treasurer): five plans (Trenarina U9 / U11 / U13 monthly,
Godišnja članarina per season, Zimski kamp 2027 one-off), a sibling discount (Filip Kovač), an exemption (Nika Babić), a
scholarship (Dino Marić), three opening balances (Luka Horvat owes, Dino Marić owes long, Ema Kovač a credit), the
November 2026 run issued (one charge cancelled and issued again), a December draft; KK Primjer one plan. **Nobody has
paid: payments are task 14's** (`demoPayments.sql`).
`demoSlips.sql` (task 13): a fresh build's November issue already queued the slips (NK Primjer is active with an account);
an older database gets them queued as "Pošaljite neposlane". **The running API mails them** (logged only): 19 slips for 9
payers (Luka Horvat's father is his named payer). KK Primjer (setup) has none: its board sees the sample.
`demoPayments.sql` (task 14): Ema Kovač's opening credit applied to her November training (15 of 35), and one CASH
payment (Petar Jurić's membership, confirmation 1 of the year). No statement: import `docs/samples/izvadak-primjer.xml`
then `.csv` by hand (or `bin/e2eTask14demo.sh` once). **The local demo database had the samples imported by that script
on 2026-11-12** (statements 45 and the CSV, one match undone, confirmation 2).
`demoDunning.sql` (task 15): the steps are the defaults; Dino Marić's reminders PAUSED until 31.12.2026 (a reason); the daily step AS OF
12.11.2026 through `DunningRun` -- on a fresh build it STOPS (a bank account, no statement yet: the console says "Uvezite izvadak"); the
local database had the samples imported on 12.11., so there it queued the "3 days before" reminders (10 rows) and the "after" of Luka's
opening debt, which the running API sends.
`demoEvents.sql` (task 16; days counted FROM THE DAY IT RUNS): the season's series U9 (Tue + Thu), U11 (Mon + Wed + Fri, okupljanje, a
reason for "no"), U13 (Mon + Wed) on the two fields; a U11 away match, a parents' meeting, a U13 tournament; the next Friday's U11 training
CANCELLED ("Teren pod vodom": the U11 adults' alerts), a U13 training moved; answers by Luka's mother, Ema's mother ("Bolesna"), the coach
(for Leon Božić), Luka's GRANDMOTHER, Filip's father, Dino himself and Nika's mother. KK Primjer (setup) has none.
`demoAttendance.sql` (task 17; days counted FROM THE DAY IT RUNS; a helper proc made and dropped): the last 21 days' U9 / U11 / U13 training
sheets through `AttendanceSave` -- the coaches' for the last 7 days, the secretary's before (with the coach ticked) --, a U9 player as a guest at
the last U11 training, the other U11 coach ticked, Luka's correction after the 7 days by the secretary. KK Primjer has none.
`demoChat.sql` (task 18; through the real procs): NK Primjer's U9 / U11 / U13, Stožer and Uprava conversations by `ChatRosterSync`, U11's parents'
conversation switched on, the U13 coach's "Poruka igraču i roditeljima" for Dino, "Turnir Poreč", a U11 coach ↔ Luka's mother chat; **the
messages come from `bin/seedDemoChat.js`** (encrypted with the API's helper: needs `dist/` and the key): a week of messages, reactions, a poll,
Ivan Horvat's message REPORTED, Marko Kovač's DELETED FOR EVERYONE (kept 90 days), Sanja Babić's concern. The secretary is the safeguarding contact.
`demoAnnouncements.sql` (task 19; through the real procs): the president's to the whole club, the secretary's IMPORTANT one to U11's parents (Luka's
mother has opened it), the U13 coach's one CORRECTED, the secretary's U9 one WITHDRAWN; Luka's father has NK Primjer's announcement mail off. The
running API's minute job mails the queued ones (logged only).
`demoMedical.sql` (task 20; through the real procs; days FROM THE DAY IT RUNS): the secretary recorded 20 players' exams today (Ema Kovač and
Petar Jurić running out, Noa Blažević and Ivan Vidović expired, Toma Grgić's shortened, Roko Lončar's without the consent tick), Luka Horvat's
ENTERED BY HIS MOTHER (not confirmed), Dino Marić's by himself (confirmed); the log's first rows (the secretary's list and Luka's page,
trener1's U11 roster, the president's export; App '' -- the seed has no session). The reminders and the digest are the API's daily step.
`demoBackground.sql` (task 21; through the real procs; days FROM THE DAY IT RUNS): Tomislav Trenerić (trener1) level 1, in the register, alone on
U9 (the level-1 warning), his check issued 345 days ago (due again soon); Tina Jurić (trener2) level 3, the register not entered, her licence out in
45 days, NO check, her open proposal (the register number); Ivan Horvat (Luka's father) added by the president as a DRIVER, his check requested;
the president's first look. The secretary's switch is OFF (she gets "nije pronađeno"). No ban (`e2eTask21.sh` shows one on a club of its own).
`demoTreasury.sql` (task 22; through the real procs as the treasurer; fixed days): what task 14 recorded has its entries (Petar Jurić's cash
membership = uplatnica 1; each matched line its bank entry with the plan's type; each outgoing line a suggestion); the cash box opens with 250,00 on
1.10.2026, the bank account with 1.250,00 on 1.11.; balls and cones in cash 20.10. = isplatnica 1, **the cash box's October CLOSED**; washing the
kits = isplatnica 2; 100,00 deposited to the bank 12.11. = isplatnica 3, a transfer still without its line; with the samples imported, the bank fee and
the hall rent typed, **the electricity bill left suggested**. No attachment (a file needs the API: "Dodajte račun").
`demoBooks.sql` (task 23; through the real procs; fixed days): NK Primjer's RNO number (MADE UP, 900150) and activity code (93.12) where empty,
and 32 cash entries of 1.-12.11.2026 with a storno pair (golmanske rukavice): the 2026 cash book has 38 rows on two pages, the receipts
book four pages. Its uplatnica numbers are not in date order (task 22's entries were typed first): accountant's question 4.
`demoGlas.sql` (task 24; through the real procs): the SECRETARY's named poll "Koji dan … za godišnju skupštinu?" answered by five accounts (Ema and
Filip's mother ONCE) and CLOSED; the PRESIDENT's ANONYMOUS open poll (Ema's mother answered, Luka's mother has not: it waits on her Početna); the U11
coach's open multiple-answer poll; decisions 1–4/2026 on fixed days -- 1 the president's, board only; 2 the membership fee, ZAMIJENJENA ODLUKOM
4/2026; 3 the assembly's call, advised by the closed poll; 4 the correction of 2. No scan (a file needs the API).
`demoHome.sql` (task 25; through the real procs): Luka Horvat's certificate -- his MOTHER's unconfirmed entry -- moved to 350 days ago (running out in
about two weeks; `demoMedical.sql` writes it so on a new database), `ObligationsRun` for the club (2 expired, 11 missing certificates, the register,
a licence, 2 criminal-record checks, 13 members' data, the annual report, the AED), one members'-data line dismissed by the secretary with a note.
`demoDataRights.sql` (task 26; through the real procs, once): NK Primjer's PRESIDENT asked for the club's export (the RUNNING API's minute job
`club-exports` builds the ZIP and alerts him: Postavke kluba › Izvoz i zatvaranje); KK Primjer's president ASKED TO CLOSE it (its closing export
queued; our admin's Klubovi › KK Primjer shows "Potvrdite zatvaranje" once it is ready -- nobody confirms: closing is final). Nothing is erased
(the erase cases run on the demo in a rolled-back transaction: `dataRights.db.spec.ts`).
`demoImport.sql` adds one line to NK Primjer's import log and the remembered mapping of the sample
file's headers (upload `docs/samples/clanovi-primjer.xlsx` there: 19 new, 2 duplicates, 3 wrong).

## Gotchas

- **Proc changes need `bin/saveProceduresInDB.sh`**, or the API calls the old one.
- `LINES` is a reserved word: a loop label `lines:` is a syntax error (the fee procs use `myloop:`).
- A view is in `mysql/tables/` like a table (`CREATE OR REPLACE VIEW`), in its transform, and `DropAllTablesSelect` drops it as a view.
- An e2e script that asserts a row's exact keys (`e2eTask08.sh`) must be updated when a list proc gets a column. One that asserts a "zadatak N"
  placeholder (`e2eTask05.sh`, `e2eTask06.sh`) must be updated when task N builds it.
- `SUM(...)` in a result set arrives as a STRING (a decimal): `CAST(... AS UNSIGNED)` for a count.
- A temporary table cannot be named twice in one statement; drop it before creating it (pooled connections).
- `npx tsc --noEmit` in `api/` complains about `test/` (outside `rootDir`): use `-p tsconfig.build.json`.
- A proc result set whose first row has an `exit_code` column is the exit signal and is dropped
  from `data`.
- A `SELECT … INTO` that finds nothing inside a cursor loop raises NOT FOUND into the loop's
  handler: reset the flag after every statement that may miss (`InvitesAttachForUser`,
  `GuardianInviteAttach`, `AdminUserErase` do).
- The invitation routes are throttled per address (30 reads, 10 writes a minute; 117111).
- A temporary table named twice in ONE statement fails only at run time ("Can't reopen table"): count into locals first (`ClubMemberInviteBatch`).
- A CALL from the mysql client prints the proc's `exit_code` row too: filter by the `_set` column.
- `GET /refresh/token` re-reads the claims: an inactive account or a changed password is refused (except the live session that
  changed it: `UserTokenClaimsGet(_UserID, _Jti)` › `SessionLive`, task 38). It keeps the token's `app` claim, so its lifetime.
- `bin/CheckDbTimezones.sh` fails when MySQL's time-zone tables are not loaded
  (`mysql_tzinfo_to_sql /usr/share/zoneinfo | mysql -u root -p mysql`).
- `docs/reference/` holds what was NOT ported from weAndMe, as it was (`.ts.txt`, its own `USE` lines): compare, never import.
- A proc called inside another proc's cursor loop must not leak NOT FOUND: `SlipsMakeForCharge` and `MemberPayersFill`
  declare `CONTINUE HANDLER FOR NOT FOUND BEGIN END`.
- The API log's `"request"` field is a counter, not the request id passed to `sendThatMail`: find a mail by its content.
- A `UNION` of a `CAST(... AS CHAR)` and a table column is "Illegal mix of collations": add `COLLATE utf8mb4_unicode_ci` to
  every text column of both halves (`MemberLedger`); a `CONCAT` of numbers compared with a local needs it too.
- `IFNULL(derived.col, 0)` over a derived table's `CAST(SUM(...) AS UNSIGNED)` arrives as a STRING: cast in the outer select.
- A JSON column arrives parsed or as text, by the driver's mood: read it with a `json()` helper (`statements.controller.ts`).
- `DeviceId` at login is at most 36 characters (an e2e's made-up one: `cut -c1-36`).
- **A DATETIME that is not an instant in server time must leave a proc as a STRING**: mysql2 reads DATETIME as the Node process's local
  time (`timezone: 'local'`; the Mac's MySQL runs in CET), so a wall-clock or a UTC value would shift. The calendar's procs
  `DATE_FORMAT` them ('%Y-%m-%d %H:%i' / '%Y-%m-%dT%H:%i:%sZ').
- `PUSH_SEND=0` (env) records a push in the API log (`push NOT SENT (PUSH_SEND=0) type=… users=… devices=…`, never a token) and sends
  nothing to Expo: the e2e runs that register made-up push tokens set it.
- A temporary table read twice in one SELECT fails ("Can't reopen"): the calendar copies to a second temp table (`tmpClashMine`) or
  computes per-row flags into one first (`tmpEventFlags`).
- `node -e '…' -3` takes `-3` as node's own option: pass arguments after `--` (`day()` in `e2eTask15.sh`).
- **A proc with its own `START TRANSACTION` / `COMMIT` ends a caller's transaction**: a smoke test that wraps `AttendanceSave` (or any
  writer) in `START TRANSACTION … ROLLBACK` commits its rows. A rolled-back DB spec calls the internal procs that open none
  (`AttendanceMarkApply`, `AttendanceAccessCheck`, the `*Fill` procs, the stats).
- A browser's `fetch` reads only the response headers it is allowed to: a file route that sends a count (`X-Rows`) sets
  `Access-Control-Expose-Headers` itself (the global CORS exposes `Content-Disposition` only).
- `INSERT IGNORE` burns an AUTO_INCREMENT id on every ignored row: a proc called on every roster change (`ChatRosterSync`) inserts with
  `NOT EXISTS` instead. An `UPDATE t … WHERE … (SELECT … FROM t)` is error 1093: collect the ids into a temp table first.
- **A chat text cannot be seeded in plain SQL** (it is ciphertext with the API's key): `bin/seedDemoChat.js` uses `dist/`'s `fieldCrypto`.
- **`UserDataExportGet` takes two parameters since task 20** (`_UserID, _ForStaff`): a test calling it in SQL passes `, 0`.
- **`AdminUserErase` takes five since task 26** (`…, _RequestID, _OwnTx`): the API passes 1; a ROLLED-BACK test passes 0 (with `1` its own
  `START TRANSACTION` would commit the test's transaction). It still wants a `DataDeletionRequests` row with `ExportedAt` (export first).
- A closed club's members, chats, announcements and polls are gone for its parents: a test that closes a club expects that (`e2eTask26.sh`).
- **A table name may not contain "People", "Household" or "PersonRelations"** (`persons.spec.ts`: the household is not ported) -- task 21's list is
  `BackgroundAdded`.
- A forced run of a daily step "as of" a FUTURE day runs for EVERY club and leaves a `JobRuns` row that makes the real timer skip that
  day: an e2e deletes both (`JobRuns` of future days, and the `DunningSent` rows of future days of other clubs -- see `e2eTask15.sh`).
- **A recursive CTE whose rows are `CAST(... AS CHAR)` compared with a proc's parameter is "Illegal mix of collations"**: `COLLATE
  utf8mb4_unicode_ci` on the casts and the comparison (`ClubTreasuryMonthClose`'s months).
- **`bin/pdfText.js` reads a multi-character ToUnicode entry** (`<0066 0069>`: pdfkit's "fi" ligature, as in "neprofitnom") as one glyph:
  before task 23 every glyph after it shifted by one. A test that reads a PDF's text uses it (`books.spec.ts`).
- A Nest `@Post` that writes the answer itself (`@Res()`, a file or a PDF) still answers **201**: an e2e expects 201 for every POST.
- **No triggers**: with binary logging on, `CREATE TRIGGER` needs SUPER, which the app's DB user does not have (here or on the server). "Never
  edited" / "append-only" is held by the procs and a jest scan of every proc (`glas.spec.ts`, `signup.spec.ts`), not by the database.
- A `Users` row inserted by hand has `Activity` 0 (inactive): an audience fill drops it. A DB spec that makes accounts sets `Activity` 1.
- **A transform that needs its own new procs runs twice** (`ver16_to_ver17.sql`: the tables, then `saveProceduresInDB.sh`, then the
  transform again -- its guarded `CALL TreasuryBackfill(0)` only runs once the proc exists).
