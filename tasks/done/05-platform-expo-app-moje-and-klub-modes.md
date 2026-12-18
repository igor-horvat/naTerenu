---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 7eca4c01-80d1-4bdb-b62c-f05d444a0cfd
---
# 05 · Platform: the Expo app from weAndMe, with "Moje" and "Klub" modes and my children

Why: parents, players, coaches and the board use one app (PLAN §1.1, §2.3). This task brings
weAndMe's app over (auth, profile, settings, alerts, realtime, the version gate, offline, push),
builds "Moja djeca" on weAndMe's people screens, and sets up the two modes with their footers. The screens behind them
come in tasks 07–25.

Read first:
- `docs/PLAN.md`: §1.1, §1.2, §1.6, §2.1–2.3, §3.2 (steps 4–5), §8 decision 9, §9 questions 9, 20 and 23;
  `app/CLAUDE.md`, `api/CLAUDE.md`.
- Source: `~/_mycode/weAndMe/app/src/weAndMeApp/`.
- `~/_mycode/mojaRunda/tasks/done/07-platform-expo-app-guest-and-staff-modes.md` (two modes and
  the active venue), `~/_mycode/naRedu/tasks/done/04-platform-app-from-weandme.md` (how push was
  restored), `~/_mycode/iZgrada/tasks/done/04-app-expo-two-variants-izgrada-screens.md` (tasks
  and results).

What to do:

1. **Copy** the app to `app/src/naTerenuApp` (package `naterenu-app`), renamed: bundle id
   `hr.naterenu.app` (`.dev`, `.code`), scheme `naterenu`, Metro **8095**, version gate
   `AppName = naterenu`. Navigation stays Zustand (not expo-router).
2. **Drop** the family-organiser modules, the modules catalogue, store billing, `expo-iap` and
   the pay screens. Messages and the calendar are not ported here (tasks 18 and 16).
3. **Keep** auth, profile, settings (language, theme, text size, alerts, privacy, export my
   data, delete account, sessions, sign out), help, alerts, realtime, the version gate,
   maintenance, offline, `ScreenHeader`, `SwipeBackWrapper`, and **push as naRedu restored it**.
4. **"Moja djeca"** (my children; weAndMe's people screens as the base, the API of task 02).
   There is **no family screen**: each adult is tied to each child separately.
   - The list of my children, with my relation to each; add a child (name, date of birth, I am:
     mama / tata / skrbnik).
   - A child's page: **the child's adults** (name and relation only), "Dodaj odraslu osobu"
     (e-mail, relation, guardian or helper, and which of my children), pending invitations with
     revoke, remove a helper or change the level, remove myself.
   - A helper sees the child with a short "what I can see" note and has no invite button.
   - A child's own account from 16 (under 16 the screen explains why not).
   - An invitation I received, for an existing account: who invites, for which child, as what;
     accept or refuse.
5. **"Moje" mode** (everyone): footer **Početna · Raspored · Poruke · ☰ Izbornik**.
   - Početna: the row of people at the top ("Svi · Luka · Ema · Ja") from my children (as guardian or helper), real;
     below it placeholders that name their tasks (events and RSVP 16, fees 12, announcements
     19, warnings 20, polls 24).
   - Raspored: placeholder (task 16). Poruke: placeholder (tasks 18 and 19).
   - ☰: "Moja djeca", **my clubs** (the clubs where I hold a role, real; "join another" and the
     claim code are placeholders for tasks 07, 10 and 11), fees and payments and consents
     (placeholders: 12, 11), profile, settings, help.
6. **"Klub" mode**: a switch in ☰ and on Home ("Klub: NK Primjer") only for users with a club
   role; footer **Danas · Grupe · Poruke · ☰**, with placeholders naming their tasks (16, 17,
   08, 18); ☰ shows what the role allows (PLAN §2.2) as placeholders and "Otvori konzolu" (a
   link to srv) for the board. The club switcher sets `ActiveClubID` on the server, so a second
   device opens the same club. "Moje" mode never has an active club.
7. **Languages:** hr and en.
8. A placeholder icon (`GenerateIcons`). `eas.json` / app config with placeholders: **no
   `eas init`** (outside step 14).
9. `app/CLAUDE.md`: an App section (modes, footers, "Moja djeca" and the two levels, the active club, push,
   languages).
10. `bin/syncVersion.js` reaches the new package and `app.json`; add the work to
    `CHANGELOG.md`, `HRCHANGES.md` and `ORDERTODO.md` ("try the app", the Apple / Google / Expo
    steps), and update the root `CLAUDE.md`.

Checks:
- `npx tsc --noEmit`, `CheckI18nKeys`, and the iOS bundle builds (as naRedu checked it).
- With the local API and the demo seed (`npm run web` on 8095 is enough to click through): a
  mother signs in, sees her children in the people row, adds a child, invites the father to both
  children and a grandmother as helper to one; the grandmother sees one child and no invite
  button; the father does not see the mother's e-mail; the
  16-year-old's invitation works and a 12-year-old's is refused; a coach sees "Klub" mode and
  switches club (a second session shows the same club); a parent with no role sees no "Klub"
  switch; a push token registration is logged.

Done when:
- the checks pass and `app/CLAUDE.md` has the App section
- the result lists what I must do by hand (Expo account, bundle ids, push credentials) and the
  `~/_mycode/_docs/PORTS.txt` row I should change to built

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
- Register, sign up for and buy nothing; contact nobody.
- Keep `api/CLAUDE.md` and `app/CLAUDE.md` short and true: add what the next task needs to know.

## Run 2026-11-11 20:43 · DONE
- session: `7eca4c01-80d1-4bdb-b62c-f05d444a0cfd` → VS Code Past Conversations ("task: 05-platform-expo-app-moje-and-klub-modes") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 7eca4c01-80d1-4bdb-b62c-f05d444a0cfd`
- log: `tasks/watch.sh 20261111-201654-05-platform-expo-app-moje-and-klub-modes.jsonl`
- time: 1584s · cost: $14.18

The app is built in `app/src/naTerenuApp`, with "Moje" and "Klub" modes and "Moja djeca", and every check in the task passes against your local database. Nothing was committed or deployed, no `eas` command was run, and nothing is still running.

## Checks
- **Typecheck:** `npx tsc --noEmit` is clean for the app, and the console and site typechecks still pass.
- **Translations:** `bin/CheckI18nKeys.sh --all` passes, hr and en.
- **iOS bundle:** `npm run bundle:ios` builds (1081 modules). No native build was made.
- **Profiles:** `npx expo config` resolves `hr.naterenu.app.code`, `.dev` and `hr.naterenu.app`, with schemes `naterenucode`, `naterenudev` and `naterenu`.
- **Click-through `api/bin/e2eTask05.sh`: 35 of 35**, through the API and the app in headless Chrome on 8095:
  - The mother signs in and sees her children in the people row. She adds a child, invites the father to two children and the grandmother as helper to one.
  - The father sees who invites him, for which children and as what, and accepts. Neither his screen nor the API's answer carries the mother's e-mail.
  - The grandmother sees one child, the "what I can see" note and no invite button.
  - The 16-year-old's invitation is sent and taken, and the account attaches to the existing child. The 12-year-old's page explains why not, and the API refuses it.
  - A coach of two clubs sees "Klub", picks a club and switches it. A second browser opens the same club without asking.
  - A president gets "Otvori konzolu"; a parent with no role sees no "Klub" switch.
  - A push token registration is logged, without the token itself.

**How I tested:** the demo logins are stored nowhere, so the run made its own accounts and clubs beside the demo data. It left test rows in `naTerenu_code`: accounts `e2e5-<run>-*@example.com` and clubs "E5 <run> A / B". The command in `ORDERTODO.md` section 2 clears them.

**Not tested:**
- The app's own push registration can't run until there is a real device and `eas init`, so I registered the token by curl.
- A club switch on one device reaching another that is already open (through the socket) is written but untested. The second browser in the run signed in after the switch.

## Decisions you may want to check
- **Base:** I copied mojaRunda's port of weAndMe's app rather than weAndMe directly, because it already has the two modes, push and the browser fixes. I removed everything about venues and ordering. "Moja djeca" follows weAndMe's people screen (list, one person, form).
- **Task versus plan:** they agree. Open questions 9, 20 and 23 use the plan's recommendation.
- **Web:** `npm run web` runs the app in a browser, which is what the task asks. The web build, routes and the get-the-app bar are left for task 06, so I took mojaRunda's versions of those out.
- **No camera yet:** I removed `expo-camera`; task 10 adds it back for the claim code's QR.
- **Helper on Home:** when a helper picks the child, Home lists only events and announcements; fees, warnings and polls are left out.
- **"Klub" menu by role:** the coach sees events, attendance, roster, announcements and polls; the secretary members, sign-ups and medical certificates; the treasurer debtors and cash. All are placeholders naming their task.
- **Helper to guardian:** a guardian can raise a helper to guardian ("Postavi kao roditelja / skrbnika"), with a warning that it can't be undone by them. The other direction isn't offered, because the API doesn't allow it.
- **Address:** parents are addressed with "vi", like the board.
- **Colour:** the app is blue like the console; the green is only the icon.
- **Additions you did not ask for:** `api/bin/e2eTask05.sh`, a screenshot step in `app/bin/webPage.mjs`, and test ids on the library's login form and dialog buttons.
- **The API and database are unchanged** (DB version 1).

## What you do by hand (also `ORDERTODO.md` section 7)
1. **Expo account:** in `app/src/naTerenuApp`, run `npx eas login && npx eas init` with your personal Expo account. It fills the empty project id that push and builds need.
2. **Bundle ids:** create the App Store Connect and Play Console records for `hr.naterenu.app` and `hr.naterenu.app.dev`, once the name is checked. Then fill `iosAppId` in `app.config.js` and the `submit` blocks in `eas.json`.
3. **Push credentials:**
   - iOS: the APNs key through `eas credentials`.
   - Android: a Firebase project with `google-services.json` and the FCM V1 key.
   - A local `.code` build gets push only with `PUSH=1` and a paid Apple team.
4. **Icon:** replace the placeholder "NT" on green.
5. **`~/_mycode/_docs/PORTS.txt`:** change the naTerenu App row **8095** to built. 4975 stays reserved until task 06.

**To try it:** `npm run start:dev` in `api/`, `npm run web` in `app/src/naTerenuApp`, then open http://localhost:8095 with your demo logins.

Also updated: `app/CLAUDE.md` (the App section), the root `CLAUDE.md`, `api/CLAUDE.md`, `CHANGELOG.md`, `HRCHANGES.md` and `ORDERTODO.md`. `bin/syncVersion.js` already reached the new package and `app.json`.

STATUS: DONE
