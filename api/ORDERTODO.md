# Na Terenu API — deploy cheat-sheet

Travels inside every API archive (`bin/exportVersionToAWSgen.sh` refuses to pack without it) and
lands in the home's root. The full story (first-time setup, DNS, SES, the buckets, the databases,
where the field-encryption key is kept, vhosts, certificates, cron, the uptime check) is
`docs/RUNBOOK-environments.md` in the repo; where this step sits in a release is the root
`ORDERTODO.md` step 6 (the API first, then the two consoles, the site and the web app); what has to
happen around it before the pilot club goes live is `../docs/GO-LIVE.md`.

**Dev is deployed, prod is not** (2026-12-23). Dev: 0.0.1 on 2026-12-18 (DB version 20), now API 0.0.2 on DB version 26, with
its cron, backups and uptime script. Prod: the home, `.env`, database, DNS, vhosts and certificate are ready since 2026-12-18, but
nothing is deployed there; it waits for the box's resize to `t3.medium` (`../docs/GO-LIVE.md` B). The deploy scripts name the Staronaut box
(`EC2_HOST` / `EC2_KEY` in `bin/basicExports.sh` and `app/bin/basicExports.sh`).

**The clubs' console's hosts (`klub.naterenu.app`, `klub.dev.naterenu.app`; tasks 75, 76) are not on the box yet**: their A
records, vhosts, the certificate's two names and klub's first deploy are `docs/RUNBOOK-environments.md` §4b, done once BEFORE the
release that ships them (the API's CORS for klub, our admin's console that sends a board there). After that, every release deploys
klub beside admin (step 4 below).

## Before every deploy: the checks, on the laptop

```
cd ~/_mycode/naTerenu/api
lsof -nP -tiTCP:5190 -sTCP:LISTEN | xargs kill     # laptop: free the local API port if a stale one holds it
```

```
cd ~/_mycode/naTerenu/api
pnpm test                                  # every spec (jest), the 16 *.db.spec.ts each on a throwaway MySQL with the demo
                                           # (~1.5 min; needs the MySQL binaries); a missing node_modules: pnpm install --frozen-lockfile
npm run build && npm run test:platform     # the platform end to end: the built API on its own throwaway MySQL, nothing sent;
                                           # "133 passed, 0 failed" (port 5190 free, or API_PORT=5198)
bash bin/rehearsal.sh                      # every flow, PLAN §3-§4 as one story, on its own throwaway MySQL (port 3399;
                                           # naTerenu_code untouched) through the API on 5190: "0 failed" (../docs/REHEARSAL.md)
bash bin/CheckErrorCodes.sh                # the error registry = the i18n files' errorcode block
bash bin/CheckEraseCoverage.sh             # export / erase cover every user column; reads naTerenu_code
bash bin/CheckDataRights.sh --db           # every table is a row of docs/DATA-rights.md (what the export gives, what an erase does)
bash bin/CheckDbTimezones.sh               # MySQL's time-zone tables (Zagreb's wall-clock time: the calendar, the daily steps)
bash bin/CheckSensitiveProcs.sh            # every proc that touches health or criminal-record data writes the sensitive-data log
bash bin/CheckS3UrlColumns.sh
npm run build && PUSH_SEND=0 JOBS=0 bash bin/withLocalServers.sh -- bash bin/CheckMemberResponses.sh
                                           # the contact-details check: every member-facing route as six demo personas
```

```
cd ~/_mycode/naTerenu/app
bash bin/CheckI18nKeys.sh --all && bash bin/CheckLegalVersions.sh
```

`pnpm test` is every spec, the real procedures included (task 33: each `*.db.spec.ts` on a throwaway
MySQL of its own, cloned from one built per run; never `naTerenu_code`); `npm run test:platform` is the
platform end to end through the built API (`/health`, sign-up to erase, a guardian's invitation, the
socket, no secret in a log) on its own throwaway MySQL, mail only logged, no push, no jobs, every key of
`.env` overridden -- it stops at the first mail that was not suppressed; the rehearsal is every flow of
the first version end to end (`RECORD=1` also writes the run into `../docs/REHEARSAL.md`; `SKIP_BUILD=1`
uses `dist/` as it is), and the `Check*.sh` scripts hold the rules a test cannot see. `test:platform`,
the rehearsal and `withLocalServers.sh` need port 5190 free (each takes `API_PORT`). Which test is for
what: `CLAUDE.md` › "Tests".

## Ship, from the laptop

```
cd ~/_mycode/naTerenu/api
bash bin/exportVersionToAWSgen.sh                                # -> DEV  (~/naTerenu_dev)   api + srv + klub + web + appweb
printf 'prod\n' | TARGET=prod bash bin/exportVersionToAWSgen.sh  # -> PROD (~/naTerenu_prod); 'prod' typed for you
```

`DRY_RUN=1` builds and packs everything and uploads nothing (checked for dev and prod on
2026-11-13, task 27; the five, 2026-12-23, task 76); `API_ONLY=1` ships the API alone, `SKIP_SRV=1` / `SKIP_KLUB=1` /
`SKIP_WEB=1` / `SKIP_APPWEB=1` leave our admin's console / the clubs' console / the site / the app's web build out.

## The first deploy into a home (dev DONE 2026-12-18; prod still to come)

For dev's next release go to *Every later release* below.

A new home builds the schema from `mysql/tables/`, already at the current version
(`mysql/currentDBversion.txt`): there is nothing to migrate. Follow `docs/RUNBOOK-environments.md`
§3 and §5 (the homes and their `.env`, prepare, secrets, `createTablesInDB.sh`,
`saveProceduresInDB.sh`, `runWorkingToRunning.sh`, the front ends, the first admin), then §6 (cron:
the hourly dump, the logs, the daily dumps to S3) and §7 (the uptime check). In short, on the box:

```
cd ~/naTerenu_dev                                        # prod: ~/naTerenu_prod, prod_ in the names
bash bin/prepareThatVersion.sh "$(ls -t exports/api_dev_*.tar.bz2 | head -1)"
bash bin/ensureSecrets.sh
printf 'YES\n' | bash bin/createTablesInDB.sh             # prod wants the name typed: printf 'naTerenu_prod\n' | …
bash bin/saveProceduresInDB.sh
bash bin/runWorkingToRunning.sh
bash bin/CheckDbTimezones.sh
```

The very first archive into a home has no `bin/` yet: the bootstrap block of RUNBOOK §5 unpacks
`getPrepareScript.sh` first. **On prod, copy `FIELD_ENCRYPTION_KEY` into the password manager right
after `bin/ensureSecrets.sh` made it**: losing it loses every OIB and chat text (RUNBOOK §3, *The
field-encryption key: where it is kept*). **Never load the demo data on a server**
(`bin/seedDemo.sh` refuses), and never run `bin/rehearsal.sh` or `bin/e2eTask02.sh` there (they
refuse too). Check: `curl -s http://127.0.0.1:5191/api/v1/check/health` (prod 5192) --
`{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}`; `…/api/v1/check` names the last daily step
(`lastDailyStep` is `null` until the first one has run, 03:00); `curl -s http://127.0.0.1:5191/api/v1/health` -- no
token, `{"ok":true,"config":"dev","version":"<APPVERSION.txt>","db":true,"schema":21,"time":"…Z"}` (task 30): the version
that was just shipped and the schema it runs on. `"db":false` there means the database or a procedure is missing
(`bin/saveProceduresInDB.sh`).

## Every later release: the migration ladder

**Run the transforms above `SELECT MAX(Version) FROM VersionDB`**, in order, then the procedures
once. Each transform is guarded and idempotent (run twice, it changes nothing;
`mysql/transform/README.md`). Never skip one in the middle. Stop the API across the window when a
transform or a procedure's signature changes (the old code would call the new procedures).
The `connectToDB.sh` line first says where to start. After that, each import ends "done" and then
"database version now N", the `-> N` of its line (task 41), so the next one is `verN_to_verN+1.sql`
with no lookup in between. A "WARNING: could not read MAX(Version)" after "done" means the import
itself worked, only the read did not: check with the `connectToDB.sh` line before the next one.

```
cd ~/naTerenu_dev                              # prod: ~/naTerenu_prod
echo "SELECT MAX(Version) FROM VersionDB;" | bash bin/connectToDB.sh
pm2 stop naTerenuApiDev                        # prod: naTerenuApiProd -- only if a transform or a proc signature changes
bash bin/backupDatabase.sh
bash bin/prepareThatVersion.sh exports/<api_archive>
bash bin/importInDBFromFile.sh -f mysql/transform/ver1_to_ver2.sql     # -> 2, club onboarding (task 07)
bash bin/importInDBFromFile.sh -f mysql/transform/ver2_to_ver3.sql     # -> 3, seasons, groups, members, the members list (08)
bash bin/importInDBFromFile.sh -f mysql/transform/ver3_to_ver4.sql     # -> 4, the import from Excel and CSV (09)
bash bin/importInDBFromFile.sh -f mysql/transform/ver4_to_ver5.sql     # -> 5, guardians, invitations, claims (10)
bash bin/importInDBFromFile.sh -f mysql/transform/ver5_to_ver6.sql     # -> 6, the sign-up form and consents (11)
bash bin/importInDBFromFile.sh -f mysql/transform/ver6_to_ver7.sql     # -> 7, fee plans and charges (12)
bash bin/importInDBFromFile.sh -f mysql/transform/ver7_to_ver8.sql     # -> 8, HUB-3A slips (13)
bash bin/importInDBFromFile.sh -f mysql/transform/ver8_to_ver9.sql     # -> 9, bank statements, matching, cash (14)
bash bin/importInDBFromFile.sh -f mysql/transform/ver9_to_ver10.sql    # -> 10, reminders and debtors (15)
bash bin/importInDBFromFile.sh -f mysql/transform/ver10_to_ver11.sql   # -> 11, the calendar and RSVP (16)
bash bin/importInDBFromFile.sh -f mysql/transform/ver11_to_ver12.sql   # -> 12, attendance (17)
bash bin/importInDBFromFile.sh -f mysql/transform/ver12_to_ver13.sql   # -> 13, the chat with the safeguarding rules (18)
bash bin/importInDBFromFile.sh -f mysql/transform/ver13_to_ver14.sql   # -> 14, announcements (19)
bash bin/importInDBFromFile.sh -f mysql/transform/ver14_to_ver15.sql   # -> 15, medical certificates, the sensitive-data log (20)
bash bin/importInDBFromFile.sh -f mysql/transform/ver15_to_ver16.sql   # -> 16, the coach register, criminal-record certificates (21)
bash bin/importInDBFromFile.sh -f mysql/transform/ver16_to_ver17.sql   # -> 17, the treasury (22; the books, task 23, needed none)
bash bin/saveProceduresInDB.sh && bash bin/importInDBFromFile.sh -f mysql/transform/ver16_to_ver17.sql   # 17 AGAIN, after the procs: the second run backfills the entries
bash bin/importInDBFromFile.sh -f mysql/transform/ver17_to_ver18.sql   # -> 18, polls and the register of decisions (24)
bash bin/importInDBFromFile.sh -f mysql/transform/ver18_to_ver19.sql   # -> 19, Home, the child's page, the obligations list (25)
bash bin/importInDBFromFile.sh -f mysql/transform/ver19_to_ver20.sql   # -> 20, data rights and the club's exit (26)
bash bin/importInDBFromFile.sh -f mysql/transform/ver20_to_ver21.sql   # -> 21, the sports list and what each sport switches on (69)
bash bin/importInDBFromFile.sh -f mysql/transform/ver21_to_ver22.sql   # -> 22, courts and the booking calendar (70)
bash bin/importInDBFromFile.sh -f mysql/transform/ver22_to_ver23.sql   # -> 23, court prices on the member's account (71)
bash bin/importInDBFromFile.sh -f mysql/transform/ver23_to_ver24.sql   # -> 24, private lessons with a coach (72)
bash bin/importInDBFromFile.sh -f mysql/transform/ver24_to_ver25.sql   # -> 25, the ladder and challenges (73)
bash bin/importInDBFromFile.sh -f mysql/transform/ver25_to_ver26.sql   # -> 26, club tournaments (74)
bash bin/importInDBFromFile.sh -f mysql/transform/ver26_to_ver27.sql   # -> 27, one payment for several children, instalments, credits (77)
bash bin/importInDBFromFile.sh -f mysql/transform/ver27_to_ver28.sql   # -> 28, the membership card, QR check-in, attendance with no signal (78)
bash bin/importInDBFromFile.sh -f mysql/transform/ver28_to_ver29.sql   # -> 29, team matches: squads, lineups, the live score, statistics (79)
bash bin/importInDBFromFile.sh -f mysql/transform/ver29_to_ver30.sql   # -> 30, votes 1: the statute's rules, decision types, the voter roll (80)
bash bin/importInDBFromFile.sh -f mysql/transform/ver30_to_ver31.sql   # -> 31, votes 2: binding votes, secret ballots, the chain, the count (81)
bash bin/importInDBFromFile.sh -f mysql/transform/ver31_to_ver32.sql   # -> 32, votes 3: sessions, rounds, paper, proxies, the minutes (82)
bash bin/importInDBFromFile.sh -f mysql/transform/ver32_to_ver33.sql   # -> 33, volunteers: actions, sign-ups, hours, costs, confirmations, the report (83)
bash bin/importInDBFromFile.sh -f mysql/transform/ver33_to_ver34.sql   # -> 34, the club's subscription: plans by feature, prices, payments, the read-only state (84)
bash bin/saveProceduresInDB.sh                 # always
bash bin/runWorkingToRunning.sh
curl -s http://127.0.0.1:5191/api/v1/check/health   # prod: 5192 -- {"ok":true,"db":"ok","jobs":"ok","daily":"ok"}
curl -s http://127.0.0.1:5191/api/v1/health         # prod: 5192 -- "version" = the archive's, "db":true, "schema" = currentDBversion.txt
```

Each line only when the database is below its target (a database at 20 runs the last fourteen; one below 17 runs 17's transform twice, as written: api/CLAUDE.md, Layout). The
first release built version 20 directly (above); **the dev home is at 26 since 0.0.2 (2026-12-23), so its next release runs 27's, 28's, 29's, 30's, 31's, 32's, 33's and 34's lines** (task 84's 34 only adds: six tables -- `PlanFeatures`, `ClubSubscriptions`, `SubscriptionPrices`,
`SubscriptionCounts`, `SubscriptionPayments`, `SubscriptionNotices` --, the view `ClubCover`, the `subscription_*` settings and a row per
active club; `beta_all_free` is not touched, so no club notices; the procedures must follow at once; task 83's 33 only adds: seven tables -- `VolunteerActions`,
`Volunteers`, `VolunteerSignups`, `VolunteerHours`, `VolunteerCosts`, `VolunteerConfirmations`, `VolunteerReminders` --, six alert types
`volunteer_*`, the consent purpose `volunteering` and the treasury type `volunteer`; a club has no volunteers until its board makes an action;
task 82's 32 only adds: nine tables -- `Assemblies`,
`AssemblyItems`, `AssemblyAttendance`, `AssemblyProxies`, `AssemblyRounds`, `AssemblyRoundVoters`, `AssemblyPaperEntries`,
`AssemblyMinutes`, `AssemblyFilings` --, `Votes.Mode` / `ParentVoteID` / `ItemSeq` / `RoundNo` and the status `postponed`,
`VoteCasts.CastAs` `proxy` / `paper`, the statute bodies' online, tie and wait rules, the alert type `session_round`; every vote so
far is `Mode 'vote'`; task 81's 31 only adds: seven tables -- `VoteProposals`, `VoteOptions`, `VoteFiles`, `VoteCasts`, `VoteBallots`,
`VoteSecretBallots`, `VoteChain` --, columns on `Votes`, `StatuteBodies` and `Decisions`, the alert types `vote_reminder`,
`vote_result`; task 80's 30 only adds: nine tables -- `ClubStatutes`, `StatuteBodies`, `StatuteDecisionTypes`, `ClubBodyMembers`, `Votes`, `VoteCounters`, `VoteRoll`, `VoteRollChanges`, `VoteObjections` --, the alert types `vote_called`, `vote_objection`, `vote_objection_decided`, `vote_cancelled` and the consent purpose `minor_vote`; a club has no rules and no votes until its president types them; task 79's 29 only adds: the tables `TeamMatches`, `TeamMatchPlayers` and `TeamMatchEvents`, `Clubs.MatchStatsMinAge` with the default 12, the alert types `match_called` and `match_result`, the sensitive-data log's context `squad`; an old match is a plain event until a coach opens it; task 78's 28 only adds too: the table
`MemberCards`, `Attendance.Via` / `ScanMark` and `AttendanceChanges.Outcome` / `Via` / `PrevByUserID` / `PrevByName` / `PrevMarkedAt`,
each with a default that says what every older row was: a tap, changed; task 77: it only adds -- six tables,
the charges' instalment columns and three kinds, `Payments.GroupID` with the transaction's unique key widened by `MemberID`, the
statement lines' family columns, the treasury type `refund`, two alert types, the three views replaced; nothing existing changes meaning: an old charge is not split, an old payment is one member's). It ran the last six,
21 (task 69), 22 (task 70), 23 (task 71), 24 (task 72), 25 (task 73) and 26 (task 74), before the procedures and with the API stopped (`Sections.SportID` becomes NOT NULL: an old API's section
insert would fail; 22 only adds: a place's kind `court`, its columns with defaults, the courts' and bookings' tables; 23 only adds too:
the price rules and billing settings, the bookings' price columns, the charges' income type `court` and its treasury type; 24 and 25 only add:
the lessons' tables and their view, then the ladder's six tables and seven alert types; 26 only adds too: the tournaments' six
tables, `CourtBlocks.TournamentMatchID`, `MatchResults.Context` 'tournament' and six alert types). It maps each section's typed sport to the sports list (by `foldText`; anything else becomes Ostalo with its text): look
at Postavke kluba › Sportovi of each club after it. The laptop's `naTerenu_code` went up the same ladder, task by task. A later release that changes the schema adds
its `ver<N>_to_ver<N+1>.sql` here, with its line, before the procedures.

## Two environments, one server

| home | .env NODE_ENV | pm2 | port | database | API host |
|---|---|---|---|---|---|
| `~/naTerenu_prod` | `production` | `naTerenuApiProd` | 5192 | `naTerenu_prod` | api.naterenu.app |
| `~/naTerenu_dev` | `development` | `naTerenuApiDev` | 5191 | `naTerenu_dev` | api.dev.naterenu.app |

(The dev process is `naTerenuApiDev` since task 31, as every app's dev process; nothing was ever
deployed under the old name.) `NODE_ENV` lives in each home's `.env`, **not** in `~/.bashrc`. Every script refuses
to run when the `.env` and the directory name disagree. The steps of a release, in that home:

```
cd ~/naTerenu_dev
# 1. unpack + pnpm install --prod into working/ (the live API is untouched until step 3)
#    Needs pnpm on the server ONCE: node -v (>= 22.13), then npm install -g pnpm@11.28.5
bash bin/prepareThatVersion.sh "$(ls -t exports/api_dev_*.tar.bz2 | head -1)"

# 2. secrets -- the API REFUSES TO START without JWT_SECRET, JWT_REFRESH_SECRET, COOKIE_SECRET,
#    FIELD_ENCRYPTION_KEY and DB_HOST/DB_USER/DB_PASSWORD/DB_NAME in this home's .env.
bash bin/ensureSecrets.sh --check     # reports only, never prints a value
bash bin/ensureSecrets.sh             # adds what is missing; keeps what is set (never replaces the field key)

# 2b. a transform, if the schema changed (the ladder above), then the procedures
bash bin/saveProceduresInDB.sh

# 3. swap working/ -> running/ and (re)start pm2 with this home's NODE_ENV
bash bin/runWorkingToRunning.sh

# 4. the static builds, in this order (their deploy scripts came in the API archive)
bash bin/deploySrvVersion.sh "$(ls -t exports/srv_dev_*.tar.bz2 | head -1)"         # admin(.dev).naterenu.app
bash bin/deploySrvVersion.sh --klub "$(ls -t exports/klub_dev_*.tar.bz2 | head -1)" # klub(.dev).naterenu.app (task 76; its first time: RUNBOOK §4b)
bash bin/deployWebVersion.sh "$(ls -t exports/web_dev_*.tar.bz2 | head -1)"         # (dev.)naterenu.app
bash bin/deployAppWebVersion.sh "$(ls -t exports/appweb_dev_*.tar.bz2 | head -1)"  # app(.dev).naterenu.app, the letters' host
```

Check (RUNBOOK §5, round 5's table): `curl -s https://api.dev.naterenu.app/api/v1/check` says
`"ok":true` with the last daily step, `…/check/health` says `{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}`;
the boot log says `mail transport OK`, `field encryption: key #1 loaded`; `dev.naterenu.app`,
`admin.dev.naterenu.app`, `klub.dev.naterenu.app` and `app.dev.naterenu.app` answer 200; a club's sign-up link
`https://app.dev.naterenu.app/k/<slug>/upis` opens the form; a president signs in at `klub.dev.naterenu.app`, our admin
at `admin.dev.naterenu.app` (RUNBOOK §4b step 6 has the whole check).

The API binds to **127.0.0.1** only; each vhost proxies to `http://127.0.0.1:5191/` (dev) or
`http://127.0.0.1:5192/` (prod) with WebSockets (the chat, "Plaćeno" at once and the attendance
sheet need them; RUNBOOK §4). The daily job (charges, reminders, RSVP reminders, the medical,
background and obligations steps) runs inside the API: nothing to install (RUNBOOK §5, *The daily
job*). Never `JOBS=0` in a home's `.env`: no slip, reminder or invitation would ever go out.

## Cron and backups

RUNBOOK §6 adds the lines once (the hourly dump on the box, the nightly log cleaning, the daily
dumps to `s3://staronaut-backups/naTerenu-<env>/daily/`). Run each once by hand first;
`bash bin/backupDatabase.sh --verify` restores the newest dump and proves it works; *Restoring one*
in §6 is the deliberate, by-hand restore. §7 is the uptime check (Route 53's, and
`bin/uptimeCheck.sh` on the box mailing `UPTIME_MAIL_TO`). Dev's four cron lines (the uptime script is one) are in since
2026-12-18; prod's come with prod.

## Rollback

- **The API:** the previous archive is still in `exports/`; procedures are not versioned with it,
  so re-import them from the same archive:
  ```
  cd ~/naTerenu_prod && P=$(ls -t exports/api_prod_*.tar.bz2 | sed -n 2p) && echo "back to $P" \
    && bash bin/prepareThatVersion.sh "$P" && bash bin/saveProceduresInDB.sh && bash bin/runWorkingToRunning.sh
  ```
- **A front end:** `printf 'y\n' | bash bin/deploySrvVersion.sh --rollback` (the clubs' console:
  `printf 'y\n' | bash bin/deploySrvVersion.sh --klub --rollback`; also `deployWebVersion.sh`, `deployAppWebVersion.sh`), from
  the home you deployed to.
- **A transform** is not undone: restore the dump `backupDatabase.sh` made just before the release
  (RUNBOOK › Rollback). **Payments matched and cash entries numbered after that dump would be
  lost**: never restore over a day the clubs worked; fix forward instead.

## Never

- run `createTablesInDB.sh` in a home that holds data you want (on prod it makes you type the
  database name; on dev a plain YES wipes it);
- lose, replace by hand or "regenerate" `FIELD_ENCRYPTION_KEY` (every OIB and chat text of that
  environment becomes unreadable), or restore a prod dump into dev;
- copy one home's `.env` to the other without changing `NODE_ENV`, `DB_*`, the three secrets, the
  field-encryption key, the bucket and the IAM key;
- load the demo data, run the rehearsal or an e2e script on a server;
- point the dev app build (`.dev` bundle) at the production API, or the other way round;
- print claim-code letters from dev or before the domain and the app host are live: the app host is
  printed on them (PLAN §1.5).
