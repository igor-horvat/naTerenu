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
throwaway MySQL (`docs/REHEARSAL.md`, 339 checks since task 74). Not yet: prod (after the box's resize to `t3.medium`), Android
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
prod, the app's Metro (also `npm run web`) 8095, its web build's preview 4975, srv 5973 / 4973,
web 5974 / 4974. Profiles: code (this Mac), dev and prod (the Staronaut box). The domain is
**naterenu.app** (registered 2026-12-09 at Namecheap, its zone in Route 53): the hosts are `*.naterenu.app` (PLAN §1.5),
none of them answers yet.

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
