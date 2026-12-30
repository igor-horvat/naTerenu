# CLAUDE.md

**Na Terenu** — one app that runs a Croatian sports club, from the board's paperwork to the
stands: members and fees, the legal duties every club has, the team's week, and decisions made by
vote. The idea is `docs/IDEA-v2.md` (written under the working name mojKlub); its sources are in
`docs/RESEARCH.md`. `docs/PLAN.md` is the spec (written 2026-11-11, task 01): the first version, the
data model, the phases, the open questions, the outside steps and the build tasks from 02 on.

## Where it stands

**0.0.1, the first version, was released to dev on 2026-12-18**: the server home on the Staronaut box
(`api.dev`, `admin.dev`, `dev` and `app.dev.naterenu.app`, DB version 20; `api/docs/RUNBOOK-environments.md` §0–§7 for
dev) and the first iOS build, Na Terenu Dev 0.0.1 (3) on TestFlight (runtime `8cb621c3…`, `PUBLISHNEWdev.md` B), checked
on the phone; git starts with the `HI: 0.0.1` commit. **0.0.2 (2026-12-23)**: tasks 69–74 and the new icon (one court of four
sports), a new build because the icon is in the fingerprint: the dev home runs API 0.0.2 on DB version 26 (the six transforms
21–26), and Na Terenu Dev 0.0.2 (4) (EAS `fca5a1eb…`, runtime `1a68b1d9…`) goes to TestFlight; `naTerenu_code` is at 26 too.
`api/bin/rehearsal.sh` walks PLAN §3 and §4 as one story on a
throwaway MySQL (`docs/REHEARSAL.md`, 745 checks since task 84). Not yet: prod (after the box's resize to `t3.medium`), Android
(deferred by the owner, 2026-12-17), the prod EAS project and App Store record. What is left before the pilot club goes
live, in order, is `docs/GO-LIVE.md`. The domain is naterenu.app (2026-12-09); the dev EAS project
`@staronauts-team/naterenu-app-dev` exists since 2026-12-11 (its id in `app.config.js` `EAS_PROJECTS.dev`). Tasks 29–39 (2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16) bring the plumbing in
line with weAndMe, the reference app, before the first store build.

**Since 0.0.1, racket clubs (tasks 69–74, PLAN §7 and §11; the owner, 2026-12-21)**: task 69 built the sports list and what each
sport switches on (PLAN §4.17; DB version 21); task 70 courts and the booking calendar (PLAN §4.18; DB version 22); task 71 court
prices on the member's account, paid by slip or cash (PLAN §4.18 steps 11–16; DB version 23); task 72 private lessons with a coach,
one at a time or as a pack, on the courts, with the safeguarding rules (PLAN §4.19; DB version 24); task 73 the ladder and challenges: ladders
with their rules, challenges answered with times, the deadlines by the daily step, the result in tennis sets confirmed or disputed, the one
move rule (PLAN §4.20; DB version 25); task 74 club tournaments: events in singles or doubles, entries with the fee on the
account, the draw (seeds and byes, round-robin, groups then knockout), the order of play holding the courts, results on task 73's form,
the bracket in the app, the draw's and the order's PDFs in the console (PLAN §4.21; DB version 26). None of the six is on dev yet; what
is still later for racket clubs is PLAN §7.

**Task 75 (2026-12-23): the clubs' console on its own address** (PLAN §1.5, §2.5): the console is built twice, **klub**
(`klub.naterenu.app`, dev `klub.dev.naterenu.app`, locally 5975 / 4976) for a club's board and **admin** (`admin.naterenu.app`, 5973 /
4973) for us; the API's `klub` host, CORS and `fixLinks.klubLink`; the app's "Otvori konzolu" opens klub. Code only: the server's side
is task 76.

**Task 76 (2026-12-23): klub's release, written, not carried out**: the `klub_` archive (`app/bin/exportSrvToAWSgen.sh --klub`, the
fifth of `api/bin/exportVersionToAWSgen.sh`), `deploySrvVersion.sh --klub`, `checkSrvBundle.sh` (the export and the deploy read the
bundle: its environment's API, its build's mark), the runbook's §4b "Adding klub to a running box" (`api/docs/RUNBOOK-environments.md`:
DNS, vhosts, the certificate's two names, klub's first deploy, then the release, the phone last), and the site's "Prijava za upravu
kluba" to klub.

**Task 77 (2026-12-27): one payment for several children, instalments and credits** (PLAN §4.22, Phase 2 before cards: slips, the
bank and cash only): the family slip (one HR01 reference for open charges of several children), its statement line split oldest due
first, instalments (the club splits, a payer may ask), credits (cancelled into, paid back by cash or a prepared bank order the app never
sends, moved to a sibling with the payer's agreement), family cash in one entry. DB version 27: not on dev, and `naTerenu_code` waits
for its transform (`ORDERTODO.md` item 67).

**Task 78 (2026-12-27): the membership card, QR check-in and attendance with no signal** (PLAN §4.23): the card in the app (a QR that
changes every 30 s, opening with no signal) and printed for a child without a phone, the coach's scan on the sheet (a yes / no with a
vibration; no sound: a native module, the owner's decision), today's sheets kept on the phone, the later mark winning with both in the
log. DB version 28: not on dev, and `naTerenu_code` waits for its transform (`ORDERTODO.md` item 68).

**Task 79 (2026-12-27): matches, squads, lineups and statistics** (PLAN §4.24, results by hand, COMET later): a team's match
event gets Termin › Utakmica: the squad from "Dolazim" with the medical block, the call with the gathering time, the lineup by sport
(six sports, others a plain list), the live score one person taps with undo and no signal, the result by hand, the report naming a child
only with consent; the season's statistics with no rankings or goals by name under 12 (a club may only raise it), the fixtures from CSV;
"Klub" ☰ › Utakmice and the console's Utakmice. DB version 29: not on dev, and `naTerenu_code` waits for its transform (`ORDERTODO.md`
item 69).

**Task 80 (2026-12-27): votes 1, the statute's rules, decision types and the voter roll** (PLAN §4.25, Phase 3's first step): the
president types the statute's voting rules with their articles and another board member confirms them; six decision types with the
app's proposals and their sources; a vote called with its number and its roll FROZEN on the call day, every exclusion with its reason,
the board's corrections logged, members' objections; no electronic-voting clause = "Savjetovanje, nije odluka kluba" everywhere; a minor
of 14+ votes only by the statute and a parent's consent. ☰ › Više › Glasanja in the app, Glasanja in the console. No ballots or count
yet (§11 row 38). DB version 30: not on dev, and `naTerenu_code` waits for its transform (`ORDERTODO.md` item 70).

**Task 81 (2026-12-27): votes 2, binding votes** (PLAN §4.26, §11 row 38): the call's proposals (yes / no, one of several, an election
of N), files, start, end and the statute's notice period; the content locked at the opening by its SHA-256; Glasaj in the app, one
proposal per screen, once per member, with a receipt; a secret vote's box apart from who voted; every event hash-chained, checked by the
console and `api/bin/CheckVoteChain.js`; the count only after the end, both bases; the register's entry; reminders that name nobody.
PLAN §4.26 "The limits" says what the server's administrator could still do. DB version 31: not on dev, and `naTerenu_code` waits
for its transform (`ORDERTODO.md` item 71).

**Task 82 (2026-12-27): votes 3, the session in the room and online** (PLAN §4.27, §11 row 39): a body's session with its agenda and
the statute's notice (online only where the statute allows it); the chair, the recorder and two verifiers; presence by the QR card, by
hand or online in the app; the quorum live, the statute's wait, the postponed session called again; timed rounds as votes of their own,
voted by phone, by the proxy's holder or on paper typed by two people (a secret round's paper as totals only), one vote per member per
item; the tie by the statute; proxies with the signed paper, withdrawn by the member; the minutes drafted, signed by hand, scanned and
locked; the county office's list, never sent. The console's Sazovi sjednicu and the session's desk; the app's session page. DB version
32: not on dev, and `naTerenu_code` waits for its transform (`ORDERTODO.md` item 72).

**Task 83 (2026-12-28): volunteers** (PLAN §4.28, Zakon o volonterstvu NN 58/07, 22/13, 84/21 and Pravilnik NN 109/2021): the
board's actions with what the law asks of each; members and parents sign up in the app (☰ › Više › Volontiranje), the board adds a
person from outside; the age rule in the API (15–17 with a parent's written consent, under 15 only an educational action inside
06–23); an action with children needs the coaches' criminal-record check; the contract's PDF when it must be written and the signed
scan; hours entered by the leader and confirmed by the volunteer; costs paid back through Blagajna; the confirmation's PDF; the yearly
report's numbers with a CSV and a reminder from 1 March. The console's Volonteri. DB version 33: not on dev, and `naTerenu_code` waits
for its transform (`ORDERTODO.md` item 73).

**Task 84 (2026-12-28): the club's subscription, by invoice, outside the app, switched off** (PLAN §4.29, §11 row 36): `beta_all_free`
stays on. Prices as data (proposals), the plan Uprava and the add-on Tereni, 60 free days, a pilot with an end; our admin's Pretplate
(payments by hand, a CSV for the invoices, who would lose what), the club's Paket kluba for the president and the treasurer. Unpaid with
the beta off = read-only: all is seen and exported, nothing new. **The phone app sells nothing** (a test searches it). DB version 34: not
on dev, and `naTerenu_code` waits for its transform (`ORDERTODO.md` item 74).

What each task built is in `CHANGELOG.md` (one section per task, newest on top: `[0.0.1]` up to the first release,
`[Unreleased]` for work since) and in
its own file in `tasks/done/`. The rules each feature set up (one writer, one roster rule, one
audience rule, the sensitive-data log written by the procs, every table in `api/docs/DATA-rights.md`)
are in `api/CLAUDE.md` and `app/CLAUDE.md`, one section per feature.

## Layout (PLAN §1.1)

```
docs/            PLAN.md (the spec), IDEA-v2.md (the feature list), RESEARCH.md (the evidence),
                 IDEA.md (old, names only), ACCOUNTANT-questions.md (for the accountant, Croatian),
                 GO-LIVE.md (what is left before the pilot, in order), REHEARSAL.md (the rehearsal: the
                 board's Croatian script and the automated run's results), legal/ (the club's DPA draft)
tasks/           the task queue (below)
api/             NestJS + MySQL API on our server, the platform ported from weAndMe    -> api/CLAUDE.md
app/             src/library, src/assets (i18n hr + en), src/naTerenuSrv (the console: Vite + React),
                 src/naTerenuWeb (the site: Vite + React), src/naTerenuApp (Expo, React Native:
                 phones, and the same app in a browser)                                     -> app/CLAUDE.md
bin/             syncVersion.js (APPVERSION.txt into every package), tagVersion.sh (v<version>, db-N; only after git init)
APPVERSION.txt   the one version for the API, the app, the console and the site
CHANGELOG.md     technical log (English, [Unreleased] until a release); HRCHANGES.md the short Croatian notes
ORDERTODO.md     a release, every step with its reason (the agenda, BUILD-SCHEMA §3), then over the air;
                 at the end "Waiting for you, per task": what waits for the owner, tasks 02–48
PUBLISHNEWcode.md  a new version on your phone, by cable (the short list)
PUBLISHNEWdev.md   A: TestFlight / Play internal; B: a fix over the air; C: creating the EAS projects
UPUTE.md         running and checking the app, in Croatian; §6 every task's phone checks, newest on top
api/ORDERTODO.md the server's deploy sheet (in every API archive): checks, first release, the migration ladder
```

Ports (`~/_mycode/_docs/PORTS.txt`, reserved 2026-11-11): API **5190** code / 5191 dev / 5192
prod, the app's Metro (also `npm run web`) 8095, its web build's preview 4975, srv 5973 / 4973 (admin's build) and
5975 / 4976 (klub's, task 75), web 5974 / 4974. Profiles: code (this Mac), dev and prod (the Staronaut box). The domain is
**naterenu.app** (registered 2026-12-09 at Namecheap, its zone in Route 53): the hosts are `*.naterenu.app` (PLAN §1.5),
dev's answer since 2026-12-18 (klub.dev after RUNBOOK §4b, task 76), prod's not yet.

Names: user-facing text says **Na Terenu** (Croatian first); identifiers, paths and the database
say `naTerenu` (`naTerenu_code`, user `naTerenuDbUser`, pm2 `naTerenuApiDev` / `naTerenuApiProd`);
packages `naterenu-*`.

## What to read for what

| work | read first |
|---|---|
| what Na Terenu is, what is decided, why | `docs/PLAN.md` (the spec), then `docs/IDEA-v2.md`, `docs/RESEARCH.md` |
| the app (Moje and Klub, phones and web), the console, the site, the shared library, i18n | `app/CLAUDE.md` |
| the API, the database, procedures, error codes, the rules of each feature | `api/CLAUDE.md` |
| a release, every step with its reason | `ORDERTODO.md` |
| a new version on your phone by cable | `PUBLISHNEWcode.md` |
| TestFlight and Play internal testing (A), a fix over the air (B), the EAS projects (C) | `PUBLISHNEWdev.md` |
| the server: the dev and prod homes, a deploy | `api/ORDERTODO.md`, `api/docs/RUNBOOK-environments.md` |
| running the app and what to check on the phone (Croatian) | `UPUTE.md` |
| every flow end to end, and its last recorded run | `docs/REHEARSAL.md` (`api/bin/rehearsal.sh`) |
| what is left before the pilot club goes live | `docs/GO-LIVE.md` |
| the questions for the club's accountant | `docs/ACCOUNTANT-questions.md` |
| the club's data processing agreement (a draft for the lawyer) | `docs/legal/` |
| what waits for the owner by hand | `ORDERTODO.md` › *Waiting for you, per task* |
| the one-hand redesign (decided 2026-11-29, built by tasks 46–66); its rules for every app | `docs/LAYOUT-ONE-HAND.md`; `~/_mycode/_docs/ONE-HAND-DESIGN.md` |
| the task queue | `tasks/README.md`; a running task's file is in `tasks/inprogress/` |

`app/CLAUDE.md` and `api/CLAUDE.md` load only once you work in their folder. A session started
here should read the one it needs before it changes anything.

## Rules that hold everywhere

- **Git from 0.0.1** (2026-12-18; "git later" until then, PLAN §8 decision 6): the owner made the repository with
  the `HI: 0.0.1` commit. Never commit or tag (the owner does, `ORDERTODO.md` step 9). No deploy, no real e-mail,
  nothing to a production payment or tax service.
- **pnpm only** (`pnpm install`, `pnpm add`); never `npm install` / `npm ci`. `npm run` is fine.
- **weAndMe, eventDrawMe, mojaRunda, iZgrada and naRedu are read-only**: copy from them, never
  change them. Never touch another project's database schema, and never copy another project's
  secrets, SES or S3 keys.
- Once `docs/PLAN.md` exists it is the spec: where a task and the plan differ, follow the plan
  and say so. A task that changes something the plan names updates the plan in the same task.
- Never overwrite the files in `docs/` that hold the idea and the research: there is no git
  history to get them back from.
- **Never rebuild or re-seed `naTerenu_code`.** The owner's own test accounts live in it, and the
  demo passwords are stored nowhere. A schema change reaches it as a transform, in place
  (`ORDERTODO.md` step 5). Database work in a task happens on a throwaway MySQL only, as
  `api/bin/rehearsal.sh` does.
- An API a task starts runs through `api/bin/withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`, mail
  only logged; nothing it started outlives the command.
- `bash api/bin/rehearsal.sh` still passes at the end of every task.

## Across the repo

- The version is typed only in `APPVERSION.txt`. `node bin/syncVersion.js` copies it everywhere,
  and every build runs it. EAS raises the build numbers.
- **A release is an update first** (owner, 2026-11-30): `APPVERSION.txt` stays, "<version> update N". Only when
  an update is not possible (the fingerprint is not the installed build's, or another limit in `ORDERTODO.md`)
  is it a whole new version: `/changes` raises `APPVERSION.txt` itself, and it needs a new build
  (`~/_mycode/_docs/BUILD-SCHEMA.md` §3).
- Changelogs come from `/changes` (`ORDERTODO.md` §2): `CHANGELOG.md`, `HRCHANGES.md` and every
  `assets/changelog.json` (the app's, the console's). Work in progress goes under `[Unreleased]` in
  `CHANGELOG.md` (and the one `Neobjavljeno` block on top of `HRCHANGES.md`); an update over the
  air is "<version> update N", its own entry.
- **A finished task that changes the app writes its phone checks (what to tap, what should happen)
  into `UPUTE.md` §6, in Croatian, newest on top**, with the app's own labels.
- **A task that adds or changes a flow keeps `api/bin/rehearsal.sh` and `docs/REHEARSAL.md` in
  step**, and the rehearsal still passes (`ORDERTODO.md` §3).
- Never a bare `eas update` or `eas submit` (nor `eas build`, `eas init`): the npm scripts set
  `EXPO_PUBLIC_APP_ENV` (`PUBLISHNEWdev.md` B, C). Never `eas update:configure`.
- Every command in the release documents starts with its own `cd`.

## The task queue

Tasks are files in `tasks/` (`todo/` → `inprogress/` → `done/` or `questions/`), run one at a time
by `tasks/runner.sh`, lowest number first. How to add, run, watch and answer: `tasks/README.md`.
