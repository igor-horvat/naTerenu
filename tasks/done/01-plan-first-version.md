---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 8c1e504e-9c06-4c55-a8cd-cdeff0155d06
---
# 01 · The plan: docs/PLAN.md with the first version, the data model, the phases and the build tasks

Why: the idea and the research are written (`docs/IDEA-v2.md`, `docs/RESEARCH.md`) and the
project's first files exist. Before we build, I want one plan that every build task can follow,
the way `mojaRunda/docs/PLAN.md` does for Moja Runda. **Documents only. No code in this task.**

Read first:
- `CLAUDE.md` (root): the layout, the names, the reserved ports, the rules.
- `docs/IDEA-v2.md`, all of it: the full feature list, the Croatian rules, the business model, the
  open questions and the suggested order. It was written under the working name mojKlub.
- `docs/RESEARCH.md`: §4 (the law, the books, HUB-3A, GDPR) and §5 (voting), and whatever the
  plan needs from §1–§3.
- `~/_mycode/mojaRunda/docs/PLAN.md` (read only): the model for the plan's structure and level
  of detail. Also its §4 and §5 for what Na Terenu can reuse: card payments (CorvusPay), KEKS
  Pay, the fiscal module.
- How other projects split the build into tasks (read only):
  `~/_mycode/mojaRunda/tasks/done/04-*` to `08-*`, `~/_mycode/iZgrada/tasks/done/01-*` to `05-*`.
- `~/_mycode/weAndMe/api/CLAUDE.md` and `~/_mycode/weAndMe/app/CLAUDE.md` (read only): the
  platform we port. weAndMe's families (one parent, several children) are close to what a club
  needs: say what can be kept from them instead of dropped.

Decided (11 Nov 2026):
- The project is `naTerenu`; user-facing text says **Na Terenu**. The name is not checked yet
  (domain, stores, trademark): keep the hosts as placeholders and list the check under the
  outside steps.
- Platform: weAndMe's construction for everything, as in mojaRunda (`api/`,
  `app/src/naTerenuApp`, `naTerenuSrv`, `naTerenuWeb`, `library`, `assets`). The `api` runs on
  our server (the Staronaut box). `app` is React Native (Expo) for phones **and the same app is
  built for the web**. `srv` is React, for management; `web` is React, the public site.
- Ports (already in `~/_mycode/_docs/PORTS.txt`): API 5190 code / 5191 dev / 5192 prod, Metro
  8095, the app's web build preview 4975, srv 5973 / 4973, web 5974 / 4974.
- One app, many clubs: a person has one account and a role per (user, club); a parent handles
  the children, in several clubs.
- No git repository for now. The build tasks must not need one.

Not decided: plan for the recommendation, and list each under the open questions:
- The first version's scope: `docs/IDEA-v2.md` "Suggested order" step 1. Cut it down to what one
  pilot club needs to start using the app, and move the rest to the next phases. Say what you
  moved and why.
- Who pays first (recommended: club boards), Croatia only (recommended: yes), the business model
  (recommended: free core, paid "Uprava" plan, a fee on payments).
- The payment provider that pays out to an udruga, and whether the first version has card
  payments at all or starts with HUB-3A slips and statement matching.
- What goes in the phone app, what in the app's web build, what in `srv` and what on the site,
  for each role (board, treasurer, coach, parent, player, fan, our admin).

What to write: `docs/PLAN.md`, **in English**, with these sections:

1. **Architecture**: the layout and names, the ports above, the profiles (code, dev, prod), the
   hosts (placeholders), and a short glossary (club, section, group, season, member, family,
   fee, slip, statement, decision …) with the Croatian word for each.
2. **Roles and navigation**: president, treasurer, secretary, coach, team manager, parent,
   player (own account from 16), fan, our admin. What each sees in the app, on the web build, in
   `srv` and on the site.
3. **Onboarding**: a club (lookup by OIB, the tax profile, the people in the board, import of
   members from Excel) and a person (invited by the club, or signing up a child through the
   club's form; consents for a child).
4. **The first version, flow by flow**: members and families, the statutory members list, fee
   plans, HUB-3A slips with HR01 references, bank statement matching, reminders, the calendar
   and RSVP, attendance, chat with the safeguarding rules, announcements, medical certificates,
   the coach register, criminal-record certificates, the treasury entries and the books, simple
   polls and the register of decisions. For each: the steps, who may do what, and the rule from
   `docs/IDEA-v2.md` "Must-haves and rules" it follows.
5. **Backend**: what stays from weAndMe's platform, what is dropped, and what is new (PDF417
   barcode, camt.053 import, the books as PDF, the audit log for health and criminal-record data).
6. **Data model**: the tables, roughly, as in mojaRunda's §6. Leave room for what the later
   phases need (binding votes, tickets, booking) without building it.
7. **Phases**: the first version, then the phases after it, following `docs/IDEA-v2.md`.
8. **Decisions**: everything decided, with dates (the list above).
9. **Open questions**: what I still have to decide, each with your recommendation.
10. **Outside steps**: what I have to do outside the code, and before which build task: the name
    check and the domains, a pilot club, the lawyer (statute clause, the data processing
    agreement, the consents for children), the accountant (the books' format), the payment
    provider, the letters to HNS (COMET) and the Ministry (NISuS).
11. **Build tasks**: the numbered list from 02 on, one line each, every one small enough for one
    run, split the way mojaRunda's were (the API and database from weAndMe first, then the
    library and the console, the site, the Expo app, its web build, then the Na Terenu parts).
    For each: what it delivers and which outside step must be done first.

Rules:
- Change nothing outside `naTerenu/`. Write only `docs/PLAN.md`, and update the two lines in the
  root `CLAUDE.md` that say the plan is not written yet. **Do not edit `docs/IDEA.md`,
  `docs/IDEA-v2.md` or `docs/RESEARCH.md`**: there is no git history to get them back from.
  Don't write the build task files; only list them in §11.
- Other projects are read only (also `_docs/PORTS.txt`).
- Register, sign up for and buy nothing; contact nobody. Don't check the name's domains: that
  is my step.
- Not legal or tax advice: where the plan rests on a reading of the law, say so and put the
  question under §9 or §10.

Done when:
- `docs/PLAN.md` exists with all eleven sections
- the result lists, numbered: the open questions (each with your recommendation), the outside
  steps that block the first build tasks, and the build tasks, one line each. The questions
  don't block this task: finish with DONE.

## Run 2026-11-11 12:09 · DONE
- session: `8c1e504e-9c06-4c55-a8cd-cdeff0155d06` → VS Code Past Conversations ("task: 01-plan-first-version") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 8c1e504e-9c06-4c55-a8cd-cdeff0155d06`
- log: `tasks/watch.sh 20261111-115508-01-plan-first-version.jsonl`
- time: 856s · cost: $6.9

`docs/PLAN.md` is written with all eleven sections (about 126 KB, in English), and the two lines in the root `CLAUDE.md` now say the plan exists. Nothing else changed: the idea and research files are untouched, no task files were written, and nobody was contacted.

Main choices the plan makes (all listed as Proposals you can change):
- **First version scope:** everything in the task's §4 list. Card payments, KEKS Pay, G-PR-IZ-NPF, the invoice books, the asset list and the year lock move to a new Phase 2 ("Paying by card, and closing the year"). Phases 3–6 are the idea's steps 2–5.
- **Money:** HUB-3A slips and statement matching only; the club is the payee and we hold nothing.
- **Families:** weAndMe's households and people are kept as families and persons, so a child without an account is a person and gets an account on the same row at 16. Its chat, calendar recurrence and plan gate are kept too.
- **Reuse from iZgrada:** it already has the PDF417 encoder, the HUB3 payload, HR01/MOD11INI, dunning, the Excel import and chat encryption, so the plan copies those instead of building them.

## Open questions (each with my recommendation)

1. **First version scope:** as cut above. If you want it shorter, tasks 22–24 (treasury, books, polls and decisions) are the next to move out.
2. **Who pays first:** club boards.
3. **Croatia only:** yes.
4. **Business model:** free core, a paid "Uprava" plan at about €19–49 a month, later a fee on payments. Everything is free until the paid launch, and the pilot is free for a year.
5. **Cards in the first version:** no; slips and statement matching.
6. **Payment provider for an udruga:** ask CorvusPay first, KEKS Pay second, Monri and Stripe as fallback. The club is the merchant.
7. **What goes where:** the phone app and its web build for the week, `srv` for the board's paperwork, the site for the club page, the slip by link and mailed links. The sign-up form is in the web build.
8. **Name and domain:** check Na Terenu before task 04; `naterenu.hr` is a placeholder.
9. **Family model:** weAndMe's household as "the adults who look after the same children". **Answer before task 02.**
10. **Older children:** own account from 16; guardians keep access until 18.
11. **Members list for members:** names and categories only, by the club's switch; never on the site.
12. **Chat details:** no direct chats for minors, photos in minors' chats off by default, deleted messages kept 90 days for the safeguarding contact.
13. **Cash:** only the treasurer and the president record it.
14. **Pilot club:** a plain udruga (outside VAT, no profit tax, single-entry books), 100–300 members, football or futsal if possible.
15. **Training fee as članarina or service:** ask the accountant and Porezna; the first version issues no invoice either way.
16. **Medical data:** dates only, no scan; the first version warns and does not block.
17. **Criminal-record data:** dates and "clear" only, re-check every 12 months, president only.
18. **How clubs get in:** a request that our admin approves; the RNO register file is uploaded by hand.
19. **Retention:** the lawyer sets it; nothing is deleted automatically until then.
20. **Stores:** `hr.naterenu.app`; go live on the web build first.
21. **Reference:** `HR01 <member>-<YYYYMM>-<plan><K>`, one slip per charge. **Answer before task 12.**
22. **Reminder steps:** 3 days before, 7 and 21 days after, then monthly.
23. **Languages:** hr and en.
24. **Our company form** for the data processing agreement: decide before the pilot signs.
25. **Encryption:** OIBs and chat texts, with the key in `.env` and a copy in your password manager.
26. **Fans in the first version:** none.
27. **Polls:** one answer per account, always advisory.
28. **Liability insurance:** yes, before go-live.
29. **Left from the idea** (Porezna on VAT-registered clubs, model statute, youth streaming, lotto, referees): send the letters now so the answers are there when their phase starts.

## Outside steps that touch the first build tasks

None stops tasks 02–06. Each task below still runs without its step, on a sample or a draft, and says so.

1. **Name check and domains** — before 04, and before anything is printed or deployed.
2. **RNO register file** (download, read the terms of reuse) — before 07.
3. **Pilot club's real members Excel** — before 09.
4. **Lawyer** — drafts before the tasks that use them; the agreement signed before the pilot goes active:
   - site terms and privacy before 04;
   - members-list view before 08;
   - consent texts for children before 11;
   - chat rule before 18;
   - health and criminal-record data before 20–21.
5. **Bank statement sample** (camt.053 and CSV) — before 14.
6. **Accountant** (the books' columns, cash documents, expense types) — before 22–23.
7. **AWS, the server, Apple and Google** — after 27; placeholders are fine in 05–06.

The plan's §10 has all 18 (also payment providers, Porezna, HNS for COMET, the Ministry for NISuS, AZOP, insurance, trademark).

## Build tasks

**Platform**
- 02 · API and database from weAndMe, with families, persons, clubs and roles
- 03 · Library and `srv`, with clubs and roles
- 04 · The site
- 05 · The Expo app, "Moje" and "Klub" modes
- 06 · The same app on the web

**Na Terenu, first version**
- 07 · Club onboarding (lookup by OIB, tax profile, checklist)
- 08 · Seasons, groups, members and the members list
- 09 · Import from Excel and CSV
- 10 · Families, invitations and claims
- 11 · The sign-up form and consents
- 12 · Fee plans and charges
- 13 · HUB-3A slips
- 14 · Bank statements, matching and cash
- 15 · Reminders and debtors
- 16 · The calendar and RSVP
- 17 · Attendance
- 18 · Chat with the safeguarding rules
- 19 · Announcements
- 20 · Medical certificates and the sensitive-data log
- 21 · The coach register and criminal-record certificates
- 22 · The treasury
- 23 · The books
- 24 · Polls and the register of decisions
- 25 · Home, the child's page and the obligations list
- 26 · Data rights and the club's exit
- 27 · Pilot readiness (runbook and rehearsal, written, not run)

**Later phases**, one line each in §11:
- 28–36 · cards and the year-end
- 37–46 · binding votes and the rest of the paperwork
- 47–52 · match day
- 53–56 · booking
- 57–62 · video and growth

To check: open `docs/PLAN.md`; `grep -n '^## ' docs/PLAN.md` shows the eleven sections.

STATUS: DONE
