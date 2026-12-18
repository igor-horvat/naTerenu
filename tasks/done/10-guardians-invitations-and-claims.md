---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 155598d4-5aac-466c-a7e3-3b098a398813
---
# 10 · Guardians, invitations and claims: linking a member record to a parent

Why: a member record exists before any account does. The claim links it to a person, and
the claimer becomes that child's guardian (PLAN §3.2). After this task a parent opens the app
and sees their child in the club.

Read first:
- `docs/PLAN.md`: §1.5 (`/p/<code>`, `/invite/<token>`), §2.1, §3.2 (all), §4.0, §4.1 (steps
  4–7), §5.4, §6 (Persons and guardians; `ClubMember`, `Invite`), §8 decision 9, §9 questions
  9 and 10; `api/CLAUDE.md`, `app/CLAUDE.md`.
- What task 02 built (persons, `Guardian`, `GuardianInvite`, the access check) and task 05
  ("Moja djeca").
- iZgrada (read only): its invitations in batches (`inviteBatch`) and the wrong-code throttle
  in `buildings/`.

What to do:

1. **`MemberAccessCheck`**: the one check for acting for a member: own person, or a guardian
   link to the member's person; it answers with the level. Every parent-side procedure from
   here on calls it.
2. **Invitations by e-mail, in a batch** (secretary; srv "Članovi → Pozivnice"): for the
   members picked, to the guardian's e-mail on the record (or the member's own, for an adult).
   An existing account with that verified e-mail sees "NK Primjer vas je povezao s članom Luka
   H." and confirms; a new e-mail gets `/invite/<token>` (14 days; a new one revokes the old).
   The claim attaches only on a verified e-mail. In `setup` the batch is prepared and not sent.
3. **Claim codes** for records with no e-mail: a personal code (only its hash stored, with an
   expiry), **a printable letter per member** (PDF, batch) with the code and its QR
   (`/p/<code>`); the claim screen in the app and the web build (scan on native, the link on
   the web): sign in, check the child's name and date of birth, confirm. Wrong codes throttled
   per account and per IP. A used code is dead; the secretary can make a new one.
4. **What the claim does** (PLAN §3.2 step 3): the member points to a `Person`; for a child
   the person is created, or matched to a child the claimer is already tied to (name and date
   of birth, with the parent's OK), and the claimer gets a guardian link (full; mama, tata or
   skrbnik). For an adult member the person is the claimer's own.
5. **The child's other adults through the club**: the club invites a second parent to the
   same member (a full link to the same person). **The secretary's route** to end a guardian's
   link on a written request, with a reason, audited.
6. **Payers** per member: by default every guardian; a guardian can name one, who may be a
   helper.
7. **A child's own account from 16** tied to the claimed member, and **the rule at 18** (the
   guardians' links end unless the member keeps them on; a step of the daily job; a notice 30
   days before).
8. **"Moje" Home**: the people row is real and each person shows their clubs and groups; "my
   clubs" lists the clubs of my people; **leave a club** is a request to the secretary.
9. **A guardian's corrections**: contact details change at once; a correction of a statutory
   field is a request the secretary accepts or refuses (through `MemberChange`).
10. **srv**: per member not invited / invited / claimed, and the guardians who claimed (name
    and relation).

Checks:
- build, jest (the claim's four cases, the throttle, the invitation's states, payers, the
  rule at 18, what a helper may read), `npx tsc --noEmit`, `CheckI18nKeys`.
- With the local API: a batch to five members; a new e-mail claims through the link from the
  log; an existing account confirms; a code from a letter claims a child and a second use is
  refused; six wrong codes are throttled; the father invited by the club sees the same child;
  a guardian of member A gets "not found" for member B; the secretary accepts a corrected
  date of birth and it is in the change log.

Done when:
- the checks pass and both `CLAUDE.md` files describe the claim and `MemberAccessCheck`
- the result lists what the lawyer must confirm (question 10) and what I must do by hand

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

## Run 2026-11-12 05:30 · DONE
- session: `155598d4-5aac-466c-a7e3-3b098a398813` → VS Code Past Conversations ("task: 10-guardians-invitations-and-claims") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 155598d4-5aac-466c-a7e3-3b098a398813`
- log: `tasks/watch.sh 20261112-042923-10-guardians-invitations-and-claims.jsonl`
- time: 3643s · cost: $35.42

Task 10 is built and its API-level checks pass, but the new console, app and site screens were only type-checked and built, not clicked through in a browser or on a phone.

## What the checks showed

- **`bash api/bin/e2eTask10.sh`**: 168 passed, 0 failed. It covers every item on the task's list:
  - a batch to five members, prepared in `setup` and sent once the club is active;
  - a new e-mail claiming through the link from the log, and an existing account confirming;
  - the father invited by the club seeing the same child;
  - a letter's code claiming a child, with the second use refused;
  - the sixth wrong code throttled (429);
  - a guardian of member A getting "not found" (403, 117501) for member B;
  - a corrected date of birth accepted by the secretary and present in the change log.
- **jest**: 333 passed, including the new `claims.spec.ts` (38 tests: the claim's four cases, the throttle, the invitation's states, payers, the rule at 18, what a helper may read).
- **Other checks**: `npx tsc --noEmit` (API, library, console, app, site), `CheckI18nKeys.sh --all`, `CheckErrorCodes`, `CheckEraseCoverage`, `CheckS3UrlColumns` and `CheckLegalVersions` all pass. The console, app web, iOS bundle and site builds pass.
- **Regressions**: `e2eTask02`, `03`, `07`, `08`, `09` pass. Three assertions in `07` and `08` had pinned the old column lists and the preview line as "task 10"; I updated them.
- **Not run**: `e2eTask05.sh` and `e2eTask06.sh` (they need the app's previews running). I rewrote the `/p/<code>` check in `06` because it expected the claim placeholder; that edit is untested.

## What was built

- **Database version 5** (`api/mysql/transform/ver4_to_ver5.sql`, folded into `tables/`): `MemberInvites`, `MemberRequests`, and new columns for the claim code, the payer, the rule at 18 and the preview line. The local database was migrated in place, not rebuilt. Both new tables are in `UserDataExportGet` and `AdminUserErase`.
- **API**: 25 new procedures in `mysql/proc/Claims/`, `claims.controller.ts`, a minute job that mails invitations only for active clubs, and a daily step for the rule at 18. `MemberClaimApply` is the one place a record gets its person.
- **Console**: Članovi → Pozivnice (batch, letters PDF, "what parents will get", invitation list) and Zahtjevi; the member's page shows the guardians with "Prekinite vezu", invitations and requests.
- **App**: the claim screen at `/p/<code>` with a QR scanner, the clubs' invitations, and on the membership screen payer, contact details, corrections, leave request and the keep-my-parents switch. Početna and Moji klubovi show each person's clubs and groups.
- **Site**: `/invite/<token>` handles a club's claim invitation.
- **Docs and seed**: both `CLAUDE.md` files describe the claim and `MemberAccessCheck`; `CHANGELOG.md`, `HRCHANGES.md`, `ORDERTODO.md` section 12 and the demo seed (`demoClaims.sql`) are updated.

## Where I departed from the plan or chose a default

- The plan draws the claim invitation as a kind of `Invite`; I made it its own table, `MemberInvites`, because a role invitation's columns do not fit.
- `Claimed` on a member now means "somebody can act for the record", not "a person is set", so a record whose last guardian left shows as not claimed again.
- "This is me" (adult member or own account) needs a birth date on the record saying 16 or more; a record with no birth date can only be claimed by a guardian.
- A claim code lives 90 days; 5 wrong codes an hour per account, 20 per address.
- Printing a letter always makes a new code and kills the old one.
- The batch invites the parents' e-mails on the record (or an adult member's own), never a grandparent.
- The secretary can end only a guardian's link, not a helper's.

All of these are listed in `ORDERTODO.md` section 12 for you to overrule.

## What the lawyer must confirm (question 10)

- At 18 the guardians' access ends unless the member keeps them on, with a notice 30 days before; a member with no account of their own simply loses the link.
- From 16 an own account while the guardians keep full access and get the slips until 18.
- Whether a club may tie a parent to a child's record on the strength of an e-mail on file or a handed-out letter (the code shows the child's name and date of birth to whoever holds it).
- What the club must keep as proof when the secretary ends a guardian's link "on a written request" (the app stores the reason, who and when; no document).
- A helper named as payer sees that child's fees (question 9 again).

## What you must do by hand

1. Click through the new screens before showing anybody.
2. Rebuild the dev client (`cd app/src/naTerenuApp && npm run ios`): `expo-camera` is a native module, and the QR scanner does not work until then. Typing the code does.
3. Do not print letters yet: the QR and link carry the placeholder address `https://app.naterenu.hr/p/`. Print only once the domain is registered and the app host is live.
4. On another copy of the database, or later on the server: run the v4→v5 transform and re-import the procs (the commands are in `ORDERTODO.md` section 12).

New packages: `qrcode` (API) and `expo-camera` (app). The local API I started for the tests is stopped; nothing is left running.

STATUS: DONE
