---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 170506b6-4b5f-4c59-ae55-7e8de15fb87a
---
# 04 · Platform: the site (landing for boards, legal drafts, mailed links, invitations)

Why: the site is for information and needs no account (PLAN §2.6): the landing for club boards,
the legal texts, the mailed account links and the invitation page. Later tasks add the club's
public page (11) and the slip by link (13) to it.

Read first:
- `docs/PLAN.md`: §1.5 (hosts and links), §2.6, §3.2 (step 1), §9 question 8, §10 steps 1 and
  3; `app/CLAUDE.md` (task 03).
- Source: `~/_mycode/weAndMe/app/src/weAndMeWeb/` and `~/_mycode/mojaRunda/app/src/mojaRundaWeb/`
  (its task `~/_mycode/mojaRunda/tasks/done/06-platform-the-site.md` and result). For the legal
  drafts' form: `~/_mycode/naRedu/docs/LEGAL-naRedu.md`.

What to do:

1. **naTerenuWeb** (`app/src/naTerenuWeb`, package `naterenu-web`) on 5974 / 4974, from
   weAndMeWeb, with the family-organiser pages removed.
2. **Landing** for club boards, hr and en: what Na Terenu does for a club (members and
   their parents, fees with slips and bank statement matching, the team's week, the paperwork every
   club must do), and **"Prijavite klub"**: a link to the club request in the app's web build
   (the route comes in task 07; a contact e-mail placeholder until then). No prices. The name is
   not checked yet (outside step 1): keep the brand name, the contact e-mail and the store links
   in one file (`src/site.ts`).
3. **Legal texts** (terms, privacy, cookies, and the public summary of the data processing
   agreement), each marked **"Nacrt"** at the top, with versions checked by
   `CheckLegalVersions`. The lawyer replaces them (outside step 3). Every `[…]` (company name,
   OIB, address, e-mail, periods) stays to fill.
4. **Mailed pages:** `/verifyemail/<uuid>`, `/newpassword/<uuid>`, and **`/invite/<token>`**
   for both kinds of invitation task 02 built: to a club role (shows the club and the role) and
   to be a child's guardian or helper (shows who invites, for which child or children, and as
   what: mama, tata, baka …). Set a name and a password, accept the terms, then the store
   links (placeholders) and "open in the browser". A used, revoked or expired invitation says
   so. They work from a cold load.
5. **Placeholders** for `/k/<slug>` (task 11) and `/u/<token>` (task 13).
6. `noindex` on the dev host and on every token page; the SPA fallback (`.htaccess`) in the
   build; the universal-link files for `/invite/*` with placeholder Team ID and fingerprints.
7. The export script (as mojaRunda's `app/bin/exportWebToAWSb2b.sh`): `TARGET=dev` by default,
   `TARGET=prod`. **Don't run it.**
8. `bin/syncVersion.js` reaches the new package; add the work to `CHANGELOG.md`,
   `HRCHANGES.md` and `ORDERTODO.md` (what I must fill in), and update the root `CLAUDE.md`.

Checks:
- `npx tsc --noEmit` and the build pass; `CheckI18nKeys` and `CheckLegalVersions` pass.
- In the preview, each route cold-loads.
- With the local API: the president invites a new e-mail as treasurer → the invitation link
  from the log → set a password → that user can sign in and has the role. The same for a father
  invited to two children and a grandmother invited as helper to one. Verify-e-mail and new-password links work.

Done when:
- the checks pass and `app/CLAUDE.md` has a short Site section
- the result lists the pages, what I must fill in (contact e-mail, Team ID, fingerprints, store
  links, the legal texts), and the `~/_mycode/_docs/PORTS.txt` rows I should change to built

Rules:
- `docs/PLAN.md` is the spec. Where this task and the plan differ, follow the plan and say so in
  the result. Open questions (§9) use the plan's recommendation.
- weAndMe, mojaRunda, iZgrada and naRedu are read-only: copy from them, never change them.
- Write nothing outside `naTerenu/` (also not `_docs/PORTS.txt`). Never overwrite
  `docs/IDEA.md`, `docs/IDEA-v2.md` or `docs/RESEARCH.md`.
- No `git init` and no commits (PLAN §8 decision 6). No deploy, no real e-mail.
- New tables and columns go in the next DB version, by the rules in
  `api/mysql/transform/README.md`.
- pnpm only. Never copy another project's secrets, SES or S3 keys.
- Run no background agents or background commands. Finish everything in the foreground before
  the STATUS line.
- Register, sign up for and buy nothing; contact nobody. Don't check the name's domains.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-11-11 20:16 · DONE
- session: `170506b6-4b5f-4c59-ae55-7e8de15fb87a` → VS Code Past Conversations ("task: 04-platform-the-site") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 170506b6-4b5f-4c59-ae55-7e8de15fb87a`
- log: `tasks/watch.sh 20261111-195915-04-platform-the-site.jsonl`
- time: 1047s · cost: $8.83

The site is built in `app/src/naTerenuWeb` (package `naterenu-web`, 5974 dev / 4974 preview) and every check in the task passes. Nothing is deployed, the export script was not run, and nothing is still running.

## The pages
- **`/`** — the landing for club boards, hr and en: six feature tiles, how a club starts, six questions, and "Prijavite klub". No prices. The button is a mailto to the contact address until task 07 builds the club request.
- **`/terms`, `/privacy`, `/cookies`, `/dpa`** — four legal drafts, each marked "Nacrt" (en: "Draft") at the top, every `[…]` left to fill. `/dpa` is the public summary of the data processing agreement.
- **`/verifyemail/<uuid>`, `/newpassword/<uuid>`** — the mailed account links.
- **`/invite/<token>`** — one page for the three kinds of invitation:
  - a club role shows the club, the role and a coach's groups;
  - a guardian or helper invitation shows who invites, the children by first name, and as what (mama, tata, baka …; skrbnik or pratnja);
  - a child's own account says who it is for.

  A new address sets a name and password and accepts the two consents, then gets the store buttons (disabled, "uskoro"), "Otvori aplikaciju" and "Otvori u pregledniku". A used, revoked or expired invitation says so; an address that already has an account is told to sign in.
- **`/k/<slug>`, `/u/<token>`** — placeholders for tasks 11 and 13.

The non-production build and every token page are `noindex`. The build carries the `.htaccess` SPA fallback and the universal-link files for `/invite/*`.

## Checks
- **Static:** typecheck, `build:dev`, `build:code` and `build:prod`, `CheckI18nKeys --all` and `CheckLegalVersions` pass; `bin/syncVersion.js` reaches the new package.
- **End to end:** `api/bin/e2eTask04.sh` passes 54 of 54 in headless Chrome against the local API and the site's preview.
  - Every route cold-loads.
  - The president invites a new e-mail as treasurer, the link comes from the log, a password is set on the page, and that user signs in with the role.
  - The same works for a father invited to two children and a grandmother invited as helper to one.
  - Used, revoked and expired links say so; the verify-e-mail and new-password links work.
- **Not checked:** `.htaccess` on a real Apache; the local servers send the same headers.

The run left test rows in `naTerenu_code` (accounts `e2e4-<run>-*@example.com`, clubs "E4 <run>"); the command in `ORDERTODO.md` §2 clears them.

## What you must fill in (also `ORDERTODO.md` §6)
1. **Name and contact e-mail** — `src/site.ts`: `BRAND_NAME` (not checked yet) and `CONTACT_EMAIL` (`info@naterenu.hr`, which does not work until the domain exists).
2. **Store links** — `STORES` in the same file.
3. **Apple Team ID and Android SHA-256 fingerprints** (prod, dev, code) — `appLinks.json`. Until then `/invite/*` opens in the browser.
4. **Legal texts** — the lawyer's versions go into `src/locales/hr.json` and `en.json`. The `[…]` cover the company name, OIB, address, e-mail, data protection officer, retention periods, transfer basis, consumer disputes body, who signs consents at 16–17, the basis for health and criminal-record data, and deleted chat messages. Then remove `draft` from the four screens and bump the dates in the library and the API together.

## `~/_mycode/_docs/PORTS.txt` rows to change to built
- web **5974** (Vite dev) and **4974** (preview).
- Still open from before: the API 5190, and srv 5973 / 4973.

## Decisions and remarks
- **Brand in one file:** the texts say `{{brand}}` and `index.html` says `%BRAND%`, both filled from `src/site.ts`, so a name change is one line.
- **DPA summary at `/dpa`**, with its own date in the library; `CheckLegalVersions.sh` now checks it and the fourth page.
- **Legal dates stay 2026-11-11:** the drafts were written the same day as the placeholder, so nothing was bumped.
- **Task versus plan:** they agree. The plan puts the universal-link files for `/k/*` and `/p/*` on the app host (tasks 05–06); the site's cover `/invite/*` only, as the task says.
- **Two additions you did not ask for:** `app/bin/webPage.mjs` (drives one page in headless Chrome, no dependency) and `api/bin/e2eTask04.sh`, kept so later tasks can re-run the browser checks.

Also updated: `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md`, the root `CLAUDE.md`, `api/CLAUDE.md`, and `app/CLAUDE.md` with a Site section.

To try it: `npm run start:dev` in `api/`, `npm run dev` in `app/src/naTerenuWeb`, then open http://localhost:5974.

STATUS: DONE
