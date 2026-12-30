---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 9a2e83c3-6e95-45dc-8be4-fee8eada8979
---
# 76 · klub.naterenu.app: release scripts, the server's documents, the site's link

Needs task 75 (the klub build). If it is not in `tasks/done/`, stop and say so.

What to do:
- **Export**: the klub build as its own archive `klub_<dev|prod>_<stamp>.tar.bz2`, the way `app/bin/exportSrvToAWSgen.sh` ships `srv_`
  (`TARGET`, `DRY_RUN`, the same checks). Prefer one script with a parameter over a copy. It refuses a bundle that talks to another
  environment's API, and a "klub" archive built from the staff variant (and the other way round).
- **`api/bin/exportVersionToAWSgen.sh`**: ships it after the console and before the site; `SKIP_KLUB=1`; what the API archive carries for the
  front ends' deploys covers it; the closing lines name it.
- **Deploy**: into `/var/www/klub(.dev).naterenu.app` only: extend `naTerenuSrv/bin/deploySrvVersion.sh` or add one beside it, with its
  rollback and its checks.
- **The runbook** (`api/docs/RUNBOOK-environments.md`): the two hosts in every list (the hosts table, the DNS check, the vhosts with
  `"$NOINDEX"`, `certbot -d`, the curl checks, the first deploy). **The box already runs dev and has prod's DNS, vhosts and certificate**, so
  add a block of its own, "Adding klub to a running box": the two A records in Route 53, the two vhosts, the certificate extended with both
  names and **all** the old ones kept, the first dev deploy, a read-only check table at the end. Copy-paste, full names, prompts answered with
  `printf`. The order matters: `klub.dev` answers first, then the console that sends people there and the API that mails its link, last the
  phone app's update.
- `ORDERTODO.md`, `api/ORDERTODO.md`, `PUBLISHNEWdev.md`, `docs/GO-LIVE.md`, `docs/REHEARSAL.md`: the new archive and address; `api/bin/rehearsal.sh` and
  `api/bin/uptimeCheck.sh` if they count or name the archives or hosts.
- **The site** (`app/src/naTerenuWeb`): "Prijava za upravu kluba" → klub in the landing's header or footer (HR and EN), the address from the
  environment, so dev links to dev. No public link to admin.
- **Texts and papers for clubs** that name the console's address or "admin" (the site, `docs/legal/`). Correct the place, not the legal
  meaning; if a published legal text changes, follow `app/bin/CheckLegalVersions.sh` and say so in the result.
- `CHANGELOG.md` `[Unreleased]`, `UPUTE.md` in Croatian.

Don't connect to the server, deploy, change DNS or commit: write the exact steps, I run them.

Done when:
- `DRY_RUN=1` packs all archives for dev and prod, and each wrong-bundle check was seen to refuse;
- the deploy script was tried on a temporary folder (deploy, second deploy, rollback);
- `grep -rn "admin\.\(dev\.\)\?naterenu"` finds only our own uses;
- the site's typecheck and build and the i18n checks pass; the result lists what I do on the server, in order.

## Run 2026-12-23 19:40 · DONE
- session: `9a2e83c3-6e95-45dc-8be4-fee8eada8979` → VS Code Past Conversations ("task: 76-klub-release-scripts-runbook-and-site-link") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 9a2e83c3-6e95-45dc-8be4-fee8eada8979`
- log: `tasks/watch.sh 20261223-185553-76-klub-release-scripts-runbook-and-site-link.jsonl`
- time: 2684s · cost: $16.63

I've done task 76 end to end, and nothing was uploaded, deployed, changed in DNS or committed. The klub console now has its own archive and deploy, the runbook has the steps to add klub to the running box, and the site links to klub. The server steps below are yours to run; I could not test them against the real box, Route 53 or certbot, and Apache was stood in for by a local preview server.

**What I do on the server, in order** (each step is a block to paste with its expected output, in `api/docs/RUNBOOK-environments.md` §4b "Adding klub to a running box"):
1. **CloudShell:** add the two A records, `klub.naterenu.app` and `klub.dev.naterenu.app`.
2. **Box:** check with `dig` that both names answer, then add the two vhosts. Both are `noindex`, and the block stops if a klub vhost already exists.
3. **Box:** look at the certificate (read-only), then expand `naterenu.app` to 11 names. The block only runs certbot if all nine old names are present and kept; otherwise it stops.
4. **Laptop:** `TARGET=dev bash bin/exportSrvToAWSgen.sh --klub`. **Box:** lift the three deploy scripts out of the archive (dev's `bin/` still has 0.0.2's), then `bash bin/deploySrvVersion.sh --klub …`. `klub.dev` loads now, but signing in fails until step 5, because the running API doesn't allow klub yet.
5. **The release:** first the checks, `/changes` and the commit, then `bash bin/exportVersionToAWSgen.sh`. On the box: the API (backup, prepare, procedures, run; the database stays at version 26), then our admin's console, klub, the site and the web app.
6. **Box:** the read-only check block and its table (eleven names, 200s, the CORS check from klub, the build mark in each folder, health).
7. **Last:** the phone app's over-the-air update (`PUBLISHNEWdev.md` B).

Until step 5, the board keeps working at `admin.dev.naterenu.app` as now. Prod gets its DNS, vhost and certificate in §4b; its first klub deploy comes with prod's first deploy.

**What changed**
- **Export:** `app/bin/exportSrvToAWSgen.sh --klub` packs `klub_<env>_<stamp>.tar.bz2`; with no flag it packs our admin's `srv_` as before. Every console archive now also carries a `CONSOLE` file (staff or klub).
- **Bundle check:** a new script, `naTerenuSrv/bin/checkSrvBundle.sh`, reads the built bundle itself. It checks that it talks to its own environment's API (and names no host of the other environment), that it is the right build, and that a klub bundle has none of our admin's routes. To tell the two builds apart, each now carries a small marker (`naterenu-console:klub` or `:staff`, also on the page as `data-console`). The export runs the check before packing and the deploy runs it before touching anything.
- **Deploy:** `deploySrvVersion.sh --klub` deploys only into `/var/www/klub(.dev).naterenu.app`, with its own backups in `klubbackups/`. It refuses the other console's archive, the other environment's, and any archive made before this task.
- **One release command:** `api/bin/exportVersionToAWSgen.sh` now ships five archives, klub between our admin's console and the site. `SKIP_KLUB=1` leaves it out.
- **Docs:** the runbook (§4b, plus klub added to §4, §5 and Rollback), both `ORDERTODO.md` files (new item 66), `PUBLISHNEWdev.md`, `docs/GO-LIVE.md` B6 and `docs/PLAN.md` §1.5.
- **Site:** "Prijava za upravu kluba" ("Club board sign-in" in English) in the header and in the footer's "Za klubove" column. It opens the clubs' console of the same environment, so dev links to dev. I checked it in headless Chrome at desktop and phone width. There is no public link to the admin console anywhere.
- Changelogs, phone and browser checks in `UPUTE.md` §6, the three `CLAUDE.md` files, and a new test, `__tests__/klubRelease.test.ts` (14 tests).

**Checks**
- `DRY_RUN=1` packed all five archives for dev and for prod. I deleted the test archives afterwards.
- Every wrong-bundle check was seen to refuse: 4 at export and 8 at deploy.
- The deploy script was tried in a temporary folder: deploy, a second deploy, `--list`, rollback.
- `npm test` passes (1304), as do the app typecheck, the site's typecheck and build, the console typecheck, the i18n check, the legal-versions check, and the API's hosts and config specs.
- The rehearsal passes: 339 passed, 0 failed, recorded in `docs/REHEARSAL.md`.
- The `admin\.(dev\.)?naterenu` grep finds only our own uses: the admin console's config and scripts, and docs naming it as ours.

**Choices I made (easy to change)**
- One deploy script with a `--klub` flag rather than a copy.
- One certificate covering all eleven names, not a second certificate.
- Both klub hosts are `noindex`.
- `uptimeCheck.sh` and `rehearsal.sh` are unchanged, since neither names a console host or archive.
- The legal papers in `docs/legal/` name no console address, so I didn't touch them or raise any legal version.

Everything I started has been stopped. A `node dist/main` process on port 5200 belongs to heyVik's own test run, so I left it alone.

STATUS: DONE
