---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 6043f634-6cd1-481f-999c-41400dae7b85
---
# 11 · The sign-up form and consents: joining through the club's link, a consent per purpose and per child

Why: a parent who is not on the club's list yet joins through the club's link, and signs the
consents for the child there (PLAN §3.3). A consent is one per purpose and per child, signed
by a guardian, and never edited.

Read first:
- `docs/PLAN.md`: §1.5 (`/k/<slug>`, `/k/<slug>/upis`), §2.4, §2.6, §3.3 (all), §4.0, §5.4, §6
  (`SignupForm`, `SignupQuestion`, `SignupRequest`, `MemberConsent`), §9 questions 10 and 16,
  §10 step 3(b), (h); `api/CLAUDE.md`, `app/CLAUDE.md`.
- `docs/RESEARCH.md` §4.7 (GDPR and children). Task 06's `requireAccount` and its test form.

What to do:

1. **The club's form** (secretary; srv "Upisi → Obrazac"): the intro text, the groups that
   take new members, the club's own questions (text, choice, yes / no; required; order), which
   consent purposes the form asks, the club's rules as a text or a file.
2. **The club's public page** `/k/<slug>` on the site: only what the club switched on (name,
   logo, sports, groups that take new members, contact, "Upiši se"). No member names, ever.
   Off by default.
3. **The form** `/k/<slug>/upis` in the app and its web build, in place of task 06's test
   form: readable signed out, sending needs an account and what was typed is kept. Who is
   joining (me, or my child: name, date of birth, OIB, sex, address; a child I am already a
   guardian of is picked), the group wanted (only open groups, filtered by age), the
   guardians' contacts, the club's questions.
4. **Consents** (`MemberConsent`, append-only): the legal-basis notice and the club's rules
   (required), and one switch per purpose: internal photos, the club's public website, social
   media, live stream, recording archive, results with names. Each row keeps the purpose, yes
   or no, the text's version, who signed, when and from which device; revoking adds a row. The
   texts live in `common/legal/` with versions, marked "Nacrt" until the lawyer's (outside
   step 3). **Only a guardian (full) signs**; a helper cannot. For 16–17 with an own account
   the guardian signs (PLAN §3.3).
5. **The request** (`SignupRequest`) to the secretary (srv "Upisi", and "Klub" mode in the
   app): approve into a group (a member record with the next number and today as the joining
   date, claimed, the sender as guardian; for a child the person is made or matched), ask a
   question back, refuse with a reason. The parent gets an alert and a mail, and sees the
   request's status; they can withdraw it.
6. **"Privole"** in ☰ (app and web build): per child, each purpose with its state and date,
   switch on or off (a new row each time), the texts to read. After a claim (task 10), the
   first run asks for the consents that are missing.
7. **The board's consents overview** (srv): per group, who has which consent, what is missing;
   export. One function "has this member consent X now?" for task 18 (photos) to call.

Checks:
- build, jest (consent rows are never updated or deleted, the current state per purpose, who
  may sign, the request's states, the age filter of groups), `npx tsc --noEmit` for the three
  front ends, `CheckI18nKeys`, `CheckLegalVersions`.
- With the local API: signed out, the form is readable; sending goes through sign-up and comes
  back with the text kept; the secretary approves and the child is in the group, claimed; the
  parent revokes "social media" and the overview shows it with both rows in the table; a
  helper's attempt to sign is refused; `/k/<slug>` of a club with the page off gives "not
  found".

Done when:
- the checks pass and both `CLAUDE.md` files have a short consents section
- the result lists the consent texts written as drafts and the questions for the lawyer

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

## Run 2026-11-12 06:45 · DONE
- session: `6043f634-6cd1-481f-999c-41400dae7b85` → VS Code Past Conversations ("task: 11-the-sign-up-form-and-consents") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 6043f634-6cd1-481f-999c-41400dae7b85`
- log: `tasks/watch.sh 20261112-053011-11-the-sign-up-form-and-consents.jsonl`
- time: 4497s · cost: $38.56

Task 11 is built end to end: the club's form, the public page, sign-up requests with approval into a group, append-only consents, Privole, and the board's overview. The local database was migrated in place to version 6 (not rebuilt). Nothing was committed, deployed or mailed, and nothing is left running.

## What was checked

- **API:** build, jest (369 tests, 36 of them new in `signup.spec.ts`), and the error-code, erase-coverage, S3 and timezone checks all pass.
- **Front ends:** `tsc --noEmit` for the console, the site, the app and the library; `CheckI18nKeys --all`; `CheckLegalVersions` (now also covers the consent purposes and texts).
- **Through the local API** (`api/bin/e2eTask11.sh`, 161 checks):
  - signed out, the form is readable and sending is a 401;
  - the secretary approves and the child is in the group, claimed, with the next member number and today's joining date;
  - the parent revokes "social media" and the overview shows it, with both rows in the table;
  - a helper's attempt to sign is a 403;
  - `/k/<slug>` with the page off is a 404.
- **In headless Chrome** (`api/bin/e2eTask11ui.sh`, 23 checks) across the site, the console and the app's web build.
- **Sign-up path:** "sending goes through sign-up and comes back with the text kept" is covered by the adapted `e2eTask06.sh` (35 checks).
- **Regressions:** e2e tasks 03, 04, 05, 07 and 08 pass.
- **Not checked:** the app on a phone; the new screens were only driven in the web build.

## Consent texts written as drafts

All are in `api/src/common/legal/consentTexts.ts`, in hr and en, version 2026-11-12, shown as "Nacrt" on every screen:

1. The legal-basis notice (membership data; not a consent)
2. Photos inside the club (the group's messages and announcements)
3. The club's public website
4. The club's social media
5. Live stream of matches
6. Recording archive
7. Results and statistics with name and surname

The club's rules are the club's own text or PDF, with their own version.

## Questions for the lawyer

The full list is in `ORDERTODO.md` section 13. The main ones:

- **16–17-year-olds:** only the guardian signs now, even when the child has an own account. Should the child co-sign or sign alone for some purposes?
- **Signature:** is a logged-in, typed confirmation a valid signature for a consent, and "written" enough for an under-14's membership?
- **One or both parents:** is one guardian's consent enough, and what happens if the other revokes it? Now the newest row wins, whoever signed it.
- **New text version:** the old consent keeps holding while the guardian is asked to confirm the new text. Must it stop at once instead?
- **Retention:** how long may refused or withdrawn requests (the OIB is cleared at once, the rest is kept) and a former member's consent rows be kept?
- **Guardian on their own word:** an approval makes the sender the child's guardian with no document checked. Is that enough?

## Things you should know

- **Follows the plan, not the task wording:** "ask a question back" keeps the request `open` (the plan has only open / approved / refused / withdrawn).
- **No database trigger guards `MemberConsents`:** the app's DB user cannot create one while binary logging is on. The append-only guarantee is the procedures plus a spec that fails on any UPDATE or DELETE. I can write a root-run trigger file if you want it.
- **Rules PDF on a phone:** in Privole it opens only while the club's form is open; with the form closed it opens only in the web build.
- **Older e2e scripts changed:** `e2eTask04`–`07` now follow the built screens. Two of the fixes were not caused by this task: a claim address of the wrong shape in `e2eTask06.sh` and a racing read in `e2eTask05.sh`.
- **Defaults I picked** (listed in `ORDERTODO.md` §13 to confirm):
  - only adults sign themselves up;
  - the wanted group is optional;
  - the secretary may approve into any active group;
  - the secretary can also switch the public page on.

## Where to look

- **Demo club:** the site's `/k/nk-primjer`, the app's `/k/nk-primjer/upis`, and the console's Upisi as the secretary. The demo data is in `api/mysql/defaultData/demoSignup.sql`.
- **Docs:** `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` §13, and a consents section in both `api/CLAUDE.md` and `app/CLAUDE.md`.
- **Screenshots** of the last browser run: `/tmp/nt11/shots/`.

STATUS: DONE
