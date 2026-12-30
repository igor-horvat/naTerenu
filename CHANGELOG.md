# Changelog

Na Terenu: one app that runs a Croatian sports club — members and fees, the club's legal
paperwork, the team's week and decisions by vote. An Expo app (also built for the web), a NestJS +
MySQL API, a console (srv) and a site (web), on the construction ported from weAndMe. Each section
names the version it belongs to; dates are the day the work landed on disk, newest first.
**0.0.1** is the first version (2026-12-18). New work goes under `[Unreleased]` on top until
`/changes` names it: the next version, or "0.0.1 update N" when it can go over the air.

---

## [0.0.2 update 1] — The clubs' console on its own address, family payments, the membership card, team matches, votes, volunteers, the subscription switched off (2026-12-30)

Tasks 75–84, after `HI: 0.0.2`. **Ships over the air to Na Terenu Dev 0.0.2 (4)** (iOS, TestFlight): the app's part is JavaScript only
(two new pure-JS packages, `qrcode` and `@noble/hashes`), and the `development` fingerprint is that build's, iOS
`1a68b1d97da774813b4a630081808ebaaf2f8a68` (`eas build:list`; Android `3ff16135bf3e0da36c5d2a13079f027e8e9b7278`, no Android build),
resolved on 2026-12-30 from a clean install. 0.0.1 (3) has another fingerprint and does not get it. **Database 26 → 34**:
`ver26_to_ver27.sql` … `ver33_to_ver34.sql` with the API stopped, then `saveProceduresInDB.sh`. No legal version changed; the consent
texts `minor_vote` and `volunteering` are new, both drafts. **Order**: klub's hosts once (`api/docs/RUNBOOK-environments.md` §4b steps 1–4),
the transforms, the procedures and the API, the two consoles, the site, the web app, the phone's update last.

### Found by the release's checks (2026-12-30)

#### Fixed
- **A database dump did not restore whole** (since task 14, so dev's dumps too): the view `MemberCredits` had two columns with no name in
  its second branch, and MySQL refused the restore there (`ERROR 1166`), leaving the money views as empty shells; tables and procedures
  were in. The columns have names now (`mysql/tables/245_MemberCredits.sql`, `ver26_to_ver27.sql`; the view answers the same). A dump made
  BEFORE version 27 still needs `mysql --force` and that one file after it (`api/docs/RUNBOOK-environments.md` §4b step 5). Not changed:
  `bin/backupDatabase.sh --verify` hides mysql's errors, so it did not see this.
- `CheckEraseCoverage.sh` failed on task 84's four subscription tables: `AdminUserErase` and `UserDataExportGet` now say why they are kept,
  as `api/docs/DATA-rights.md` already did. Comments only.

#### Tested
- The transforms 27–34 and every procedure on a copy of `naTerenu_code` (version 26, with its data) in a throwaway MySQL: twice, no error,
  no row of users, clubs, members or charges lost, and the schema then the same as a fresh version 34.

### Task 84: the club's subscription -- by invoice, outside the app, switched off (2026-12-28)

PLAN §11 row 36. The spec is the new `docs/PLAN.md` §4.29, with notes in §2.5, §4.0, §4.2, §5.1, §6, §7, §9 questions 4 and 36 and §11.
The model was crkvaNaDlanu's task 23 (read only). **DB version 34** (`api/mysql/transform/ver33_to_ver34.sql`). `beta_all_free` stays on:
**nothing changes for any club**. No invoice is issued and nothing is charged. The phone app's part is JavaScript only, with no new package,
so **the fingerprints are unchanged** (iOS `1a68b1d9…`, Android `3ff16135…`); an older app keeps working against the new API.

#### Added
- **The schema** (v34): `PlanFeatures` (27 features: free, uprava or tereni), `ClubSubscriptions` (the add-on Tereni, the pilot, free
  until, monthly / yearly, the agreed price, a note), `SubscriptionPrices` (price lists by their first day; the proposed 19 / 29 / 49 € and
  10 € per court, a year = 10 months), `SubscriptionCounts` (members and courts of a period's first day, kept), `SubscriptionPayments`
  (recorded by hand, cancelled with a reason, never edited), `SubscriptionNotices` (what a club was told and when), the view `ClubCover`,
  eight `AppConfig` keys `subscription_*` (60 free days, charging from 2027-09-01, 14 days of patience, mails 14 days before and 3 after,
  our IBAN: empty).
- **The API** (`mysql/proc/Subscriptions/`: 22 procs; `src/modules/core/subscriptions/`): our admin's `/clubs/admin/subscriptions/…` (the
  list with states, a club, its agreement, payments and their cancelling, the price lists, the settings, the unpaid periods and their CSV,
  who would lose what, telling them), the club's `GET /clubs/:id/subscription` and `slip.pdf` (the president and the treasurer; 117002 for
  other roles, 117001 for a parent), the daily step `subscriptions` (09:00: free days begun, counts kept, mails only with the beta off, by
  e-mail only). Error codes 42290–42300, 117403, 117405–117416.
- **The console**: our admin › **Pretplate** (`/admin/subscriptions`: Klubovi i računi, a club's page, Cijene i postavke, Kraj uvodnog
  razdoblja); the club's **Paket kluba** (`/club/plan`) and a bar on a page that is read-only.
- **The app**: `components/ReadOnlyNote` with `utils/readOnlyNote.ts` on 12 screens: one neutral sentence, no price and no link;
  `__tests__/neutralPlan.test.ts` searches every text (hr, en, help, error codes) and every source of the app and the library.

#### Changed
- **The gate**: `ClubFeatureWriteCheck` (the club may write + the plan has the feature) in every writer of Uprava and Tereni, `ClubPlanCheck`
  by feature instead of by plan number, `ClubEffectivePlanGet` also says whether Tereni is covered. **Reads and exports no longer ask the
  plan** (a coach register, a book or a medical list used to answer 117401); what a closed plan keeps open is marked in its proc with
  `-- plan-open:` and why. The statutory members list and its exports belong to the free core.
- `PUT /admin/flags` refuses to turn `beta_all_free` off (117405) while a club that would lose something was not told at least 30 days before.
- `GET /clubs` answers `readOnly` (club and feature, nothing else); `GET /clubs/:id/plan` is the president's and the treasurer's.
- Our admin's club page no longer switches the plan: Pretplate does, with everything that goes with it.
- The rehearsal has **R36 "Pretplata kluba"** (a trial, due soon, late, the switch, read-only, a payment, its cancelling); "Na kraju" is R37.
- `api/bin/e2eTask84ui.sh`: the new pages of both consoles and the app's sentence in headless Chrome, on a throwaway database only.

### Task 83: volunteers -- actions, the age rule, the contract, hours, costs, the confirmation, the yearly report (2026-12-28)

PLAN §7 Phase 3's "volunteers", the §11 row 43. The spec is the new `docs/PLAN.md` §4.28, with notes in §2.3, §2.5, §4.13, §4.14,
§4.16, §6, §7, §9 question 35 (the lawyer) and §11. The law as read in the text in force on 2026-12-27: the Zakon o volonterstvu
(NN 58/07, 22/13, 84/21) and the Pravilnik o sadržaju izvješća … organizatora volontiranja (NN 109/2021). **DB version 33**
(`api/mysql/transform/ver32_to_ver33.sql`). The app's part is JavaScript only, with no new package, so **the fingerprints are
unchanged** (iOS `1a68b1d9…`, Android `3ff16135…`). An older app keeps working against the new API: it has no Volontiranje row, and
the six new alert kinds show with the general words.

#### Added
- **The schema** (v33): seven tables (381–387) -- `VolunteerActions` (what, when, where, how many, what is expected, the leader, and
  what the law asks: long-term čl. 3, with children čl. 10, abroad with the report's region and an adult going with minors čl. 12(5),
  higher risk, educational with its basis čl. 13(1), the kind of service), `Volunteers` (one per club and person: a member, an account
  the club knows, or a person from outside; the birth date, the sex and the citizenship the report needs, a parent's paper consent),
  `VolunteerSignups` (signed / accepted / declined / withdrawn / removed / cancelled, the contract asked for, the signed scan with its
  SHA-256), `VolunteerHours` (entered, confirmed, disputed with a reason; how it was confirmed), `VolunteerCosts` (a Blagajna entry of
  the new expense type `volunteer`, its kind: travel, lodging, food, training, other), `VolunteerConfirmations` (asked, issued),
  `VolunteerReminders` (the report's reminder, once per step); `MemberConsents.Purpose` + `volunteering`; six alert types
  `volunteer_signup`, `volunteer_decided`, `volunteer_hours`, `volunteer_confirmation`, `volunteer_report`, `volunteer_cancelled`.
- **The API** (`mysql/proc/Volunteers/`: 37 new procs; `src/modules/core/volunteers/`: `volunteerRules.ts`, `volunteerPdf.ts`,
  `volunteers.controller.ts`, `volunteers.service.ts`, `volunteers.step.ts`):
  - **Who**: `VolunteerBoardAccess` (the president and the secretary act; the treasurer reads and pays costs; anybody else 118301) and
    `VolunteerActionAccess` (+ the action's leader for their own action: names and hours only); every write `ClubWriteCheck`, every
    alert `ClubSendCheck`.
  - **The member's side** (`/volunteering/…`): `GET mine` (my people with the consent's text for a minor, the open actions, my sign-ups
    with the contract's reasons, hours to answer, confirmations, the actions I lead), `GET actions/:id`, `POST actions/:id/sign-up` (for
    me or my child; the birth date, the sex and the citizenship only when the club does not know them: 118339; a helper never for a
    child: 118305), `POST signups/:id/withdraw`, `POST hours/:id` (confirm or dispute with a reason), `POST volunteers/:id/confirmation`
    ("Trebam potvrdu", one open at a time), `PUT consent/:MemberID` (a full guardian's written consent).
  - **THE AGE RULE** (`VolunteerAgeCheck`, the twin `ageRule`): 18+ yes; 15–17 only with the parent's written consent (čl. 12(1)), never
    at higher risk (čl. 12(2)), abroad only accompanied (čl. 12(5)); under 15 only an educational action (čl. 13(1)) inside 06:00–23:00
    (čl. 13(3)); no birth date refused (118310–118315). Checked at the sign-up, the board's adding and accepting, every hours entry and an
    action's change.
  - **Work with children** (`VolunteerChildWorkOk`): acceptance needs a clear, current posebno uvjerenje and no ban (118307, one neutral
    refusal); such volunteers are on the president's list (`BackgroundStatusFill` `Why 'volunteer'`) and a ban takes them off every such
    action in the same transaction (`ChildWorkBanCreate` → `VolunteerBanEnforce`).
  - **The board's side** (`/clubs/:id/volunteers…`, `/volunteer-actions/…`, `/volunteer-signups/…`, `/volunteers/…`, `/volunteer-hours/…`,
    `/volunteer-confirmations/…`): actions (create, change, open / close / cancel with a reason that tells everyone), the people (a person
    from outside, the paper consent, accept / decline / remove, put on), **the contract's PDF** (čl. 27's parts; with children the
    statement of čl. 10(3); a minor's parent's signature; NACRT until the lawyer) **and the signed scan** (`volunteer-contracts/`, 10 MB,
    swept), hours (the leader or the board enters; a confirmed entry never changes: 118325; the club's paper), **costs paid back**
    (`ClubVolunteerCostAdd`: an isplatnica from the cash box; `ClubVolunteerCostLink`: a bank expense typed `volunteer`), **the
    confirmation's PDF** (only confirmed hours), **the yearly report** (`GET …/report?Year=`: the form's lines -- people, long-term, sex,
    age groups by the first confirmed day, citizenship and region, programmes, coordinators, hours, confirmations, costs by kind in euros,
    services -- with what was not counted and why; `…/report/csv` audited `volunteers.report-export`).
  - **The daily step `volunteers`** (07:00, `VolunteerRemindersRun`): a reminder to the secretaries (the presidents when none) from
    1 March and 7 days before 31 March (Pravilnik čl. 4), for the year before, only for a club with volunteering then, once per step;
    the app never sends the report.
  - Codes 42278–42289, 118301–118341 (403: 118301, 118302, 118303, 118305, 118321, 118326, 118335) in the registry and the app's
    `errorcode` texts; audit actions `volunteers.action-save`, `.action-status`, `.decide`, `.add`, `.save`, `.contract`,
    `.hours-paper`, `.cost`, `.cost-link`, `.confirmation`, `.report-export`.
  - **Data rights**: `UserDataExportGet` (`volunteerRowsOfYou`, `volunteerSignupsOfYou`, `volunteerHoursOfYou`, `volunteerCostsOfYou`,
    `volunteerConfirmationsOfYou`, `volunteersKeptByYou`), `AdminUserErase` (the row becomes a person from outside, the ids cleared, the
    club's record kept), `ClubExportData` (six sets and the contracts' files), `S3ReferencedKeysGet` and the sweep's prefix,
    `api/docs/DATA-rights.md` "Volunteers (task 83)" with the lawyer's question 14; the consent text `volunteering` (2026-12-27, a DRAFT).
  - **The demo** (`defaultData/demoVolunteers.sql`, through the real procs): NK Primjer's "Uređenje igrališta" (Dino and Ana Horvat
    accepted, Dino's 3 h to confirm, Ana's 2 h confirmed and a confirmation asked) and "Pomoć trenerima U9" (with children, long-term).
  - Tests: `volunteers.spec.ts` (the rules, the procs read: role → ClubWriteCheck, the one writers, the transform = the tables) and
    `volunteers.db.spec.ts` (the age rule through the proc on random cases, the consent, the check, hours, costs, a confirmation, the
    report, the reminder once, a ban); `bin/checkMemberResponses.js` walks the new routes with four new pools.
- **The app** (`app/src/naTerenuApp`): ☰ › Više › **Volontiranje** (`VolunteeringScreen`) and the action's page
  (`VolunteerActionScreen`): the parent's Privola za volontiranje (`components/VolunteerConsent`), Prijavi se one question per screen,
  Točno / Nije točno on the hours, Trebam potvrdu, the contract's and the confirmation's PDF, the leader's Prihvati / Odbij and Upiši
  sate; `utils/volunteerView.ts` with its test against the API's rules; the six alerts open the action or Volontiranje.
- **The console** (klub only; the president, the secretary, the treasurer): **Volonteri** after Glasanja -- `VolunteersScreen`
  (`/club/volunteers`: the actions, Zahtjevi za potvrdu, the people, Dodaj volontera), `VolunteerActionFormScreen` (Nova akcija / Uredi
  akciju with Što zakon traži), `VolunteerActionScreen` (close, reopen, cancel; the sign-ups with the age and the check, the contract's
  PDF and the signed scan, accept / decline / remove; hours with the 38-hour warning; costs), `VolunteerScreen` (a minor's paper consent,
  Isplati trošak iz blagajne, a bank expense linked, the confirmations) and `VolunteersReportScreen` (`/club/volunteers/report`: the
  form's lines with Kopiraj, Kopiraj sve, Preuzmi CSV); `services/volunteersFileService.ts`; srv HR / EN `volunteers`.
- **The rehearsal**: R35 "Volonteri" (the coach refused, two actions, a 16-year-old's consent, Luka under 15 refused, the mother's
  sign-up asking what the club does not know, the check before work with children, the contract's PDF and scan, hours entered,
  confirmed and disputed, a cost from the cash box, the confirmation, the report and its CSV, the reminder as of 1 March); "Na kraju"
  is R36.

#### Changed
- `BackgroundStatusFill`, `ChildWorkBanCreate`, `MemberConsentSet` (the volunteers' parts above); the treasury's types (+ `volunteer`);
  the app's ☰ Više list (+ Volontiranje after Glasanja) and its tests' counts (73 screens, 69 members, 68 pushed; 68 alert kinds).

### Task 82: votes 3 -- the session in the room and online, rounds, paper, proxies, the minutes (2026-12-27)

PLAN §7 Phase 3's third step, the §11 row 39 "Minutes, hybrid assembly, proxies". The spec is the new `docs/PLAN.md` §4.27, with notes
in §6, §7, §9 question 34 (the lawyer) and §11. **DB version 32** (`api/mysql/transform/ver31_to_ver32.sql`). The app's part is
JavaScript only, with no new package, so **the fingerprints are unchanged** (iOS `1a68b1d9…`, Android `3ff16135…`). An older app
keeps working against the new API: a session or a round shows in Glasanja as a vote (the new fields are extra), the alert
`session_round` with the general words, and nothing it calls has changed.

#### Added
- **The schema** (v32): nine tables (372–380) -- `Assemblies` (a session: regular, place, online with its article and link, proxies
  and their limit, the tie rule, the wait, the four officers, the postponement, the repeat), `AssemblyItems` (the agenda),
  `AssemblyAttendance`, `AssemblyProxies` (the signed paper's key and SHA-256), `AssemblyRounds`, `AssemblyRoundVoters` (frozen at a
  round's opening), `AssemblyPaperEntries` (two people of the desk), `AssemblyMinutes` (the text, the scan, the lock),
  `AssemblyFilings` (the county office's list); `Votes` + `Mode` (vote / session / round), `ParentVoteID`, `ItemSeq`, `RoundNo`, the
  status `postponed`; `VoteCasts.CastAs` + `proxy`, `paper`; `StatuteBodies` + `Remote` / `RemoteArticle`, `TieRule` / `TieArticle`,
  `WaitMinutes` / `WaitQuorum` / `WaitArticle`; `Notifications.Type` + `session_round`.
- **The API** (`mysql/proc/Assemblies/`: 28 new procs; 15 of `Votes/` changed; `src/modules/core/votes/` `assemblies.controller.ts`,
  `assemblies.service.ts`, `voteSession.ts`, `minutesPdf.ts`):
  - **The call** (`POST /clubs/:id/sessions/preview`, `POST /clubs/:id/sessions`, `AssemblyCreate`): the body, the title, regular or
    not, the place, the start, online (only where the statute's body allows it, with an https link: 118271), the agenda of 1–30 items
    (a voted item names the body's decision type and a shape: 118293), the statute's notice (118246); the roll frozen, `vote_called`
    to the roll's accounts and the full guardians; `RepeatOf` a postponed session of the same body (118297).
  - **The desk** (`AssemblyAccess`: the president, the secretary, the session's chair and recorder; 118266): `PUT /sessions/:id/officers`
    (four different people: 118292), `POST /sessions/:id/open` (from the start, once: 118269; the content locked into the chain),
    `POST …/attend` (by hand, in the room or online, on paper), `POST …/card` (the member's QR card of task 78: 118296), `POST …/join`
    (the member online in the app: 118268, 118271), `POST …/wait` (the statute's wait: 118288), `POST …/postpone` (no round yet:
    118273), `POST …/end`.
  - **The quorum live** (`AssemblyLiveFill`): in the room + online + represented, of the frozen roll; a round opens only with it
    (118274), or with the statute's lower one once the wait is over.
  - **Rounds** (`POST /sessions/:id/rounds`, `AssemblyRoundOpen`): a vote of its own (Mode `round`) on one item for 1–30 minutes
    (118275), one at a time (118273), **its voters frozen** at the opening, a repeat for a tie or no result (three at most, the tied
    only: 118276); the alert `session_round`. **One vote per member per item** (`AssemblyCastCheck` before `VoteCast`): a represented
    member only through the holder (118277), a paper voter never by phone (118278). A read counts a round whose minutes are over
    (`AssemblyRoundsTick`).
  - **Paper**: a public round's ballot typed twice by two people of the desk through `POST /votes/:roundID/ballot` (118279 the same
    person, 118280 other choices); a secret round's **totals only**, typed twice and adding up (`POST /sessions/rounds/:id/paper/totals`,
    118281, 118282); `POST /sessions/paper/:EntryID/withdraw`; `POST /sessions/rounds/:id/paper/done` (118294).
  - **The tie** (`voteSession.ts` `tieOutcome`): the statute's not adopted, a repeated round, or the chair's vote in a public round.
  - **Proxies** (`POST /sessions/:id/proxies`, multipart with the signed paper; `AssemblyProxyAdd`): only where the statute allows them
    (118283), the holder's limit (118284), who for whom (118285), the paper required (118286); `POST /sessions/proxies/:id/withdraw` by
    the member in the app or by the desk (118287), counting from the next round; `GET /sessions/proxies/:id/file`.
  - **The minutes**: `PUT /sessions/:id/minutes` (after the end, 10–60 000 characters: 118289), `GET …/minutes/pdf` (the saved text or
    the app's draft marked NACRT, with the list of those present as its attachment), `POST|GET …/minutes/scan` (the signed scan, its
    SHA-256), `POST …/minutes/lock` (the president or the secretary, the scan first: 118290; the fingerprints into the chain's
    `minutes` event).
  - **The county office's list** (`filingsFor`, made at the lock): the regular assembly's minutes (Zakon o udrugama čl. 19. st. 1.
    podst. 4., no deadline), an adopted change of the statute and an election of the persons authorised to represent (čl. 27, 60
    days); `POST /sessions/filings/:id/done` (the day it was handed in). The app sends nothing.
  - `GET /sessions/:id` (the desk's page: the session, live, items with their rounds and results, the roll, attendance, proxies,
    paper, files, the minutes, the draft, the filings) and `GET /sessions/:id/mine` (the member's: the agenda, my presence, my rounds,
    proxies given and held). The chain's new kinds (attendance, proxy, officers, waited, round_opened, postponed, ended, minutes) are
    checked by `voteChain.ts` and `bin/CheckVoteChain.js` (a session and each of its rounds).
  - Audited: `session.call`, `.officers`, `.open`, `.wait`, `.round-open`, `.paper-done`, `.proxy-add`, `.proxy-withdraw`, `.postpone`,
    `.end`, `.minutes-save`, `.minutes-scan`, `.minutes-export`, `.minutes-lock`, `.filing-done`. The codes 118266–118297 and
    42269–42277 in HR and EN.
  - The export sets `sessionOfficesOfYours`, `sessionAttendanceOfYours`, `sessionProxiesOfYours`, `sessionRoundsOfYours`,
    `sessionPaperOfYours`; the erase clears the ids (the names stay); `api/docs/DATA-rights.md` has the nine rows and the lawyer's
    question 13; the club's export has the sessions, the agenda, presence, proxies, rounds, paper, the minutes and the filings; the
    proxies' papers and the scans in `S3ReferencedKeysGet`.
  - The demo: NK Primjer's session 2/<year> (`defaultData/demoAssemblies.sql`, through `AssemblyCreate`).
  - Tests: `assemblies.spec.ts` (24: the tie, the paper's totals, the filings, the draft, the quorum, the notice of a session, the procs
    read) and `assemblies.db.spec.ts` (10: the call, the officers, presence and proxies, a public and a secret round, a proxy
    withdrawn, no quorum and the postponement, the minutes and the lock, the member's side, every chain clean).
- **The app** (JavaScript only): the session's page (☰ › Više › Glasanja › the session): what it is first, the facts (the start, the
  place, online, proxies, the chair and the recorder), the agenda, **Pridruži se na daljinu** / **Napusti sjednicu** (only online
  sessions, once open), my presence, **the rounds** (each opens §4.26's Glasaj; the open one is the bottom button **Glasaj**),
  proxies given (**Povuci punomoć**, asking on the page) and held, the meeting's link (https only). The rules in `utils/sessionView.ts`;
  `utils/voteView.ts` and `ballotView.ts` know a session and a round (a proxy's holder may cast); the alert `session_round` opens the
  round. Texts `votes.session.*` in HR and EN. Tests: `sessionView` (19).
- **The console**: Glasanja › **Sazovi sjednicu** (the body, the agenda's editor, Pregled with the statute's rules) and **the
  session's desk** (`SessionScreen`, read every 5 s while open): the officers, Otvori sjednicu, presence and the quorum, the card's
  code, attendance by hand, proxies with the paper, Čekamo kvorum, Odgodi, Otvori glasanje (and Ponovi glasanje for a tie), the paper
  (a ballot or the totals, the second entry, Papir je gotov), Završi sjednicu, Zapisnik (the draft, the PDF, the scan, Zaključaj),
  the county office's list with Predano. The statute's screen takes each body's online rule, tie rule and wait.
- **The rehearsal**: R34 "Sjednica skupštine" (the statute's version 3 with proxies, online, the tie and the wait; the call's
  refusals; the officers; the card and the hand; paper voters; a proxy; a public round with the holder and paper typed twice; a
  secret election tied and repeated; the proxy withdrawn by its member; the minutes, the scan, the lock and the filings; every chain
  clean; a second session with no quorum, the wait, the postponement and its repeat). The former R34 is R35.

#### Changed
- `voteNotice` for a session and its rounds: "Glasanje na sjednici: … odlučuje na sjednici; prisutni glasaju na mobitelu ili na
  papiru." (a session is the body's own meeting, so it is binding whatever the statute says of electronic voting).
- The obligations' line `assembly_minutes` (task 25) and the new texts name the right receiver: the county's office that keeps the
  register of associations (Zakon o udrugama čl. 19 since NN 98/19), not "ured državne uprave".

### Task 81: votes 2 -- binding votes: the ballot, secrecy, the chain, the count, the register (2026-12-27)

PLAN §7 Phase 3's second step, the §11 row 38 "Binding votes". The spec is the new `docs/PLAN.md` §4.26 with **"The limits"** (what
the server's administrator could still do), notes in §5.11, §6, §7, §9 question 33 and §11. The minutes, hybrid sessions, proxies and
paper ballots stay row 39. **DB version 31** (`api/mysql/transform/ver30_to_ver31.sql`). The app's part is JavaScript only, with no
new package, so **the fingerprints are unchanged**. An older app keeps working against the new API: a vote it opens shows as before
(the new fields are extra), the two new alert kinds show with the general words, and a vote called by task 80 takes no ballot
(118263).

#### Added
- **The schema** (v31): seven tables (365–371) -- `VoteProposals`, `VoteOptions`, `VoteFiles` (with the SHA-256), `VoteCasts` (one
  per member: who voted, the receipt, never what), `VoteBallots` (a public vote's answers), **`VoteSecretBallots`** (a secret vote's
  box: a random key, the proposal, the answer; no member, user, time or counter), **`VoteChain`** (append-only, the hash chain);
  `Votes` + `EndsAt`, `NoticeDays` / `NoticeArticle`, `OpenedAt`, `ContentHash`, `FinishedAt`, `RemindedAt`, `AutoRemindedAt`,
  `DecisionID`; `StatuteBodies` + `NoticeDays` / `NoticeArticle`; `Decisions` + `VoteID`, `Consultation`; `Notifications.Type` +
  `vote_reminder`, `vote_result`.
- **The API** (`mysql/proc/Votes/`: 17 new procs, 6 changed; `src/modules/core/votes/`):
  - **The call** (`POST /clubs/:id/votes`, now with `EndsAt` and `Proposals`): yes / no, one of several, an election of N
    (`proposalsRefusal` = `ClubVoteCreate`'s 118248), the end (118247), **the statute's notice period** (118246; the preview's
    `NoticeDays`, `NoticeArticle`, `EarliestStart`, `SmallGroup`); `POST /votes/:id/files` (multipart, ≤ 10, only before the opening:
    118257; audited `vote.file-add`) and `GET /votes/:id/files/:FileID`.
  - **The clock** (`VoteTickApply` = `VoteOpenApply` + `VoteFinishApply`, called by every read and ballot first, and by the minute
    job `votes-tick` through `VotesTickDue`): the opening locks the content (`VoteContentBuild`: the texts, options, files and roll;
    `ContentHash`), the close counts it (`VoteCountFill`) and writes the counts, the box's hash and the receipts' hash into the
    chain's `closed` event; the alert `vote_result`; one automatic reminder in the last 24 hours.
  - **The ballot** (`POST /votes/:id/ballot`, `VoteCast`): every proposal once (118254), one per member under the vote's locked row
    and a unique key (118251), the roll's cast rule (118253), not yet open / ended / left the club (118249 / 118250 / 118255), a random
    receipt; public answers in `VoteBallots` and the cast event, **secret answers only in the box**. The route logs no body and is
    not audited; the proc's error handler writes a number only.
  - **The chain** (`VoteChainAdd`, the one writer; `voteChain.ts` `verifyChain` / `chainReport`): `GET /votes/:id/chain?Expect=`
    (the board, after the end or a cancel: 118259; audited `vote.chain-check`) and **`node bin/CheckVoteChain.js <VoteID> | --all`**
    (exit 0 clean, 1 findings): a changed, removed or added row of the chain, the content, the rules, the casts, the ballots or the
    box, and an outside fingerprint that is not in it; every finding in HR and EN.
  - **The result** (`voteCount.ts`): turnout, quorum and majority by the frozen rules, both bases (of those who voted, of all with
    the right), elections (the first N strictly above the next), nothing before the end for anybody (`VoteBallotSets`).
  - **The register** (`POST /votes/:id/decision`, `VoteDecisionEnter`; the president or the secretary, once: 118262, after the count:
    118261; audited `vote.decision`): the next number of the year in task 24's register, the text with the close's hash; a
    consultation goes in as one.
  - **Podsjeti** (`POST /votes/:id/remind`, `VoteRemind`; at most once in 6 hours: 118260; audited `vote.remind`): only to those with
    the right who have not voted; the text names the vote, the club and its end.
  - The statute's bodies take the notice period (`PUT /clubs/:id/statute/draft`: `NoticeDays` 0–90 with its article, 42255 / 42256).
  - The codes 118246–118265 in HR and EN. The export set `votesCastForYours` (+ the public ballots of one's records); the erase clears
    `CastByUserID` / `AddedByUserID` (the names stay); `api/docs/DATA-rights.md` has the seven rows and the lawyer's question 12; the
    club's export has the proposals, files, casts, public ballots, the box and the chain.
  - Tests: `votes2.spec.ts` (30: the chain finds every kind of change on random votes, the counts, the procs read: one writer of the
    chain, nothing rewritten, a box that names nobody, nothing of a ballot in a log, no count before the end, the reminder's text) and
    `votes2.db.spec.ts` (15: **two taps at once**, **a ballot in the last second** and the next, **a member removed during the vote**,
    **a tampered row** of each kind found, **the whole database searched for a link between a person and a secret choice**, the
    count, the register, the reminders).
- **The app** (JavaScript only): the vote's page (`screens/VoteScreen`) has **Glasaj** -- Za koga? when one acts for several, **one
  proposal per screen** (Za · Protiv · Suzdržan; one of several; up to N candidates, Dalje with its reason), "Poslati glas?" with the
  answers and Odustani · **Pošalji glas** (one call) -- then the receipt line; the times, the content's fingerprint, the small-group
  warning, the files (opened through the API), and after the end the result with both bases and my ballots. Glasanja's rows say
  "otvoreno do …" / "završeno" and who voted. The rules are in `utils/ballotView.ts` (`choiceDone` = `VoteCast`'s WHERE, read from the
  SQL; MIN_SECRET = the API's); texts `votes.*` in HR and EN. Tests: `ballotView` (17), `voteView` (19).
- **The console**: Raspiši with the end and the proposals' editor (`library/utils/voteCall.ts`: `proposalsProblem` and
  `callTimesProblem` = the API's refusals on random forms, `voteCall.test.ts`); the preview's notice and small-group warning; the
  statute's notice period per body; the vote's **Glasanje** panel (the phase, times, fingerprint, files and Dodaj prilog before the
  opening, **Podsjeti**, after the end the result, who voted and a public vote's answers, **Provjeri lanac**, **Upiši u knjigu
  odluka**).
- **The rehearsal**: R33 "Obvezujuće glasanje" (four adult members, the statute's 8 days, the refused calls, the file, the clock moved
  by SQL with the chain rewritten -- PLAN §4.26's limit shown --, the ballots, no partial result, the reminder, a member who left, the
  secret box, the count, the chain checked and a tampered box found, the register); "Na kraju" is R34.

#### Fixed (found by the rehearsal)
- `PUT /clubs/:id/statute/draft` dropped the bodies' `NoticeDays` / `NoticeArticle` before the proc (the console's notice period was
  never saved); `votes2.spec.ts` holds the route to passing both.

### Task 80: votes 1 -- the statute's rules, decision types and the voter roll (2026-12-27)

PLAN §7 Phase 3's first step, the §11 row 37 "Decision types and the voter roll". The spec is the new `docs/PLAN.md` §4.25 (notes in
§2.3, §4.15, §6, §7, §9 question 32, §11). The casting itself, the ballots and the count are the next step (§11 row 38). The simple
polls of task 24 are unchanged. **DB version 30** (`api/mysql/transform/ver29_to_ver30.sql`). The app's part is JavaScript only, with
no new package, so **the fingerprints are unchanged** (iOS `1a68b1d9…`, Android `3ff16135…`). An older app keeps working against the
new API: it shows the four new alert kinds with the general words and opens nothing new.

#### Added
- **The schema** (v30), nine tables (356–364):
  - `ClubStatutes` (one row per version: draft, confirmed, replaced; who typed, confirmed or sent back), `StatuteBodies` and
    `StatuteDecisionTypes` (the version's bodies and kinds, each rule with its article);
  - `ClubBodyMembers` (who sits on the board and the supervisory board, from and to);
  - `Votes` with `VoteCounters` (the number of the year, no gaps), `VoteRoll` (FROZEN at the call: every member with the right or
    the reason without it, as frozen and as now), `VoteRollChanges` (append-only), `VoteObjections`;
  - `Notifications.Type` + `vote_called`, `vote_objection`, `vote_objection_decided`, `vote_cancelled`; `MemberConsents.Purpose`
    + `minor_vote`.
- **The API** (`mysql/proc/Votes/`, 19 procs; `src/modules/core/votes/`):
  - `voteRules.ts`: the bodies, kinds, majorities, quorums, categories, fee rules and reasons; the defaults with their sources (the
    app's proposals, never law); `statuteRefusal` (42255 the rules do not fit, 42256 a rule that allows something without its
    article); `rollEntry`, the twin of `VoteRollFill`, with the reasons in their order; `voteNotice` (the sentence every screen,
    alert and paper starts with: binding, or a consultation only); the texts in HR and EN.
  - **The statute's rules**: the president types them (`PUT /clubs/:id/statute/draft`; else 118222), another board member confirms
    them (`POST /statutes/:id/confirm`; the one who typed: 118223) or sends them back with a note (`…/return`); `GET
    /clubs/:id/statute` (the current version, the draft, the versions, the bodies' members, the defaults with their sources); `PUT
    /clubs/:id/bodies/:Body` (the president or the secretary; current members only, 118242).
  - **The votes**: `GET /clubs/:id/votes`, `POST …/votes/preview` (the rules and the roll as it would freeze; writes nothing),
    `POST …/votes` (the call: the number, the rules copied, the roll frozen, the alerts to the members and the full guardians of
    minors, never pratnja), `GET /votes/:id`, `GET /votes/:id/roll/pdf` (audited `vote.roll-export`), `POST /votes/:id/roll/:MemberID`
    (a correction with a reason, while the vote has not started: 118232), `POST /votes/objections/:id/decide`, `POST
    /votes/:id/cancel` (a reason; everyone the call told is told). The board reads (`VoteBoardAccess`: 118225 for anybody else);
    the president or the secretary act (118226).
  - **The member's side**: `GET /votes/mine` (every vote whose roll names a member I act for at level own or full, with the right or
    why not, and the minors aged 14–17 I may give the written consent for), `GET /votes/:id/mine`, `POST /votes/:id/objections`
    (for myself or, as a full guardian, for a minor; pratnja never: 118236), `POST /votes/objections/:id/withdraw`, `PUT
    /votes/consent/:MemberID` (through `MemberConsentSet`, the one writer of `MemberConsents`; 14–17 only: 118241).
  - Every write calls `ClubWriteCheck` after its role check; the call and the alerts `ClubSendCheck`. Audited: `statute.draft`,
    `statute.confirm`, `statute.return`, `bodies.set`, `vote.call`, `vote.roll-correct`, `vote.objection-decide`, `vote.cancel`,
    `vote.roll-export`. The codes 118221–118245 (403: 118222, 118223, 118225, 118226, 118231, 118236, 118239) and the DTO codes
    42255–42265, in HR and EN.
  - The export sets `votesKeptByYou`, `bodyMembershipsOfYou`, `voteRollsOfYou`, `voteRollChangesOfYou`, `voteObjectionsByYou`; the
    erase clears the ids (the club's records keep the names); `api/docs/DATA-rights.md` has the nine tables' rows and the lawyer's
    question 11 (how long a frozen roll and its objections stay). The club's export has the statute's versions, the bodies, the
    votes, the rolls, the changes and the objections (`clubExportParts`: six parts at the end, so older files keep their numbers).
  - The demo seed has `demoVotes.sql` (NK Primjer: a MADE-UP statute confirmed by the treasurer, the board, vote 1/<year> with its
    roll, mama.horvat@'s objection). `bin/checkMemberResponses.js` gained the VoteID pool.
  - `votes.spec.ts` (29) and `votes.db.spec.ts` (7: the demo, the statute's confirmation, `VoteRollFill` = `rollEntry` on random
    members and statutes, the freeze, corrections and objections, the member's side, a body's consultation).
- **The app** (JavaScript only):
  - **☰ › Više › Glasanja** (`screens/VotesScreen`, the row `votes` in `MOJE_MENU`, `/glasanja`): the consents waiting first
    (Privola za glasanje: the draft text, **Pristajem** · **Ne pristajem**), then each vote per member with "Imaš pravo glasa" or why
    not, binding or a consultation.
  - **One vote** (`screens/VoteScreen`, `/glasanje/<id>`): THE NOTICE FIRST, the answer for my members, the roll's day ("Popis birača
    zaključan …"), the board's changes, my objections (Povuci prigovor asking on the page), the rules with their articles; **Prigovor
    na popis** (Za koga je prigovor? when there are several, the text, Pošalji prigovor).
  - Obavijesti and a tapped push open the vote (`alertTarget`: `vote_called`, `vote_cancelled`, `vote_objection_decided`).
  - The rules are in `utils/voteView.ts` (its words and limits held to the API's own `voteRules.ts`, imported); the library has
    `services/votesService.ts` (no type carries an e-mail, a phone, an OIB, an address or a birth date).
  - Texts `votes.*`, `menu.votes` (with its line) and `alerts.typeVote*` in HR and EN.
  - Tests: `voteView` (18), plus the counts in `navigationProps` (71 screens, 67 members, 66 pushed), `menuView` and `alertsView` (59 kinds).
- **The console** (klub and admin builds; every board role): **Glasanja** (`/club/votes`, `screens/club/VotesScreen.tsx`):
  - the list (the number, the kind and its body, binding or a consultation, the roll's counts at the call and now, open objections);
  - **Raspiši glasanje**: the title, the kind, the start; **Pregled** (the notice, the rules, the roll with every reason, why no
    alert could go) and **Raspiši** asking with the roll's counts;
  - **Statut** (`/club/votes/statute`, `StatuteScreen.tsx`): the rules in force, the draft with Potvrdi / Vrati (a note), the form
    for the president (every rule with its article, the bodies, the six kinds with the proposals' sources), the bodies' members, the
    versions;
  - **One vote** (`/club/votes/:id`, `VoteScreen.tsx`): the notice first, the rules, Popis birača (PDF) (`votesFileService.ts`), the
    roll with Oduzmi pravo / Daj pravo per row (a reason), the objections (Prihvati / Odbij with the reasons), the corrections' log, Otkaži
    glasanje (a reason).
  - The texts `votes.*` and `menu.votes` (+ its search words), in klub's sections too.
- **The rehearsal's R32** "Glasanja: pravila iz statuta, popis birača, prigovor (§4.25)": Ema (14+) claimed by her mother; the coach
  and the secretary refused the statute, an article missing refused, the president types it, she cannot confirm it, the treasurer
  does; the board's members; the preview's reasons (nothing written); the call 1/<year> told the mother once and the grandmother
  never; a member typed in later not on the roll; Ema's "no parent's consent" and Casts self; no consent for Luka (under 14); the
  consent given (a consent row) leaves the frozen roll as it was; pratnja's objection refused; the mother's objection, the board told,
  the treasurer refused, the secretary accepts, the log's row, the mother told and Ema with the right; pratnja sees no vote; the roll's
  PDF with the notice; the board's vote a consultation; a cancel without a reason refused. Its Croatian script is in
  `docs/REHEARSAL.md`, and "Na kraju" is now R33.
- `ORDERTODO.md` item 70 (the transform), *Waiting for you* task 80, `UPUTE.md` §6 "Zadatak 80", and the migration ladder's 30 in
  `api/ORDERTODO.md`.

#### Changed
- `bin/rehearsal.sh`: our admin's password is asked again at R22 and when a job run is refused for an expired proof (R0's lasts five
  minutes; a slower run reached R22 later and failed there).

#### Not done (on purpose)
- No ballots, receipts, count against the quorum and the majority, or result (§11 row 38).
- No minutes, hybrid sessions, proxies' use or paper ballots (row 39), no statute clause generator (row 40).
- The written consent to a minor's vote is a tap kept as a consent row; whether that is "pisana suglasnost" is the lawyer's
  (PLAN §9 question 32). The statute behind the demo is made up; no real statute has been seen.

### Task 79: matches, squads, lineups and statistics (2026-12-27)

PLAN §7 Phase 3's "Matches: fixtures and results, squads and lineups with the medical block, live score, player stats" (§11 row 45).
The spec is the new `docs/PLAN.md` §4.24 (notes in §4.7, §4.11, §4.17, §6, §7, §9 question 31, §11). Results are entered by hand;
COMET comes later (§11 row 46). **DB version 29** (`api/mysql/transform/ver28_to_ver29.sql`). The app's part is JavaScript only, with
no new package: **the fingerprints are unchanged** (iOS `1a68b1d9…`, Android `3ff16135…`). An older app keeps working against the new
API: a match is still a plain event to it, and the event's new fields are extra.

#### Added
- **The schema** (v29):
  - `TeamMatches`: one row per event and day, with home / away / neutral, the competition, the periods, the status, the score and
    where it came from (`ScoreSource` live or hand), the call's time, when the lineup shows, the scorer and the source (app or csv);
  - `TeamMatchPlayers`: the squad and the lineup (position, shirt number, starter, captain; called or removed, told when);
  - `TeamMatchEvents`: the taps, append-only, each with the phone's `ClientID`; an undo points at the tap it takes back;
  - `Clubs.MatchStatsMinAge` (12 by default);
  - `Notifications.Type` + `match_called`, `match_result`; `SensitiveAccessLog.Context` + `squad`.
  - The tables are kept apart from the racket clubs' `MatchResults` / `TournamentMatches` (tasks 73, 74).
- **The feature `matches`** (`CLUB_FEATURES`, kinds `team`): a club with an active team section gets it. Sports without a team
  lineup see nothing of it.
- **The API** (`mysql/proc/TeamMatches/`, 18 procs; `src/modules/core/teamMatches/`):
  - `teamMatchRules.ts` holds the rules by sport: football, futsal, handball, basketball, volleyball and water polo with their
    positions, numbers, squad and starters' sizes, periods and tap kinds; any other team sport a plain list. Also the squad's and the
    lineup's refusals, the medical block, the score from the taps (`scoreOf`, the twin of `TeamMatchScoreFill`), the minute of a tap,
    the age limit, the public name (the consent, else the shirt number), the report's text, the season table and its CSV, and the
    fixtures CSV parser (Croatian or English headers, `;` or `,`).
  - The routes: `GET /events/:id/match?Date`, `GET /team-matches/:id`; `PUT …/match`, `…/squad`, `…/lineup`, `…/result`;
    `POST …/call`, `…/events` (the taps, batched); `GET …/report`; `GET /clubs/:id/matches` (a window of at most 400 days),
    `…/matches/stats`, `…/matches/stats.csv` (audited `matches.export`), `POST …/matches/import` (checked first, applied only when
    every line is good; audited `matches.import`), `PUT …/matches/settings` (the age limit, 12–18, the president or the secretary).
  - **The squad** is picked from those who answered "Dolazim". **A player whose certificate is expired or missing is refused**
    (118195), and that look is logged in the sensitive-data log (context `squad`).
  - **Pošalji poziv** tells each adult of each called player once, with the gathering time (push, else mail), in the club's name
    (`ClubSendCheck`). A player taken off after the call is told the squad changed.
  - **The taps**: one scorer at a time (118202 for another phone until it takes over); a batch sent twice counts once (`same`); the
    score updates `match:changed`; the end tells the squad's families once (`TeamMatchResultTell`).
  - **A cancelled or moved match** tells everyone who was called (`EventNotify` reaches the called players' adults too).
  - **Statistics**: appearances, minutes, goals and cards per player and season, for the board and the group's coaches (else
    118212). Under the club's age limit the table is by surname, the scorers' list leaves the child out, and another family sees
    "Gol" with no name.
  - Every write calls `ClubWriteCheck` after its role check. The codes 118190–118216 (403: 118191, 118193, 118212) and the DTO codes 42247–42254, in HR and EN.
  - The export sets `teamMatchSquadsOfYou`, `teamMatchTapsOfYou` and `teamMatchesKeptByYou`. The erase clears the ids in five
    places. `api/docs/DATA-rights.md` has the three tables' rows, and the lawyer's question 10 is about the public report. The club's
    export has the matches and the squads (`clubExportParts`).
  - The demo seed has `demoMatches.sql`. `bin/checkMemberResponses.js` gained the match pools.
  - `teamMatches.spec.ts` (24) and `teamMatches.db.spec.ts` (9).
- **The app** (JavaScript only):
  - **Termin › Utakmica** (`screens/TeamMatchScreen`, `/utakmica/<event>/<day>` and `/utakmica/<id>`): the answer (the time, the
    live score, the result in the venue's order with its tone, a cancelled match), the facts, and for a picker:
    - Podaci utakmice (home / away, the competition, the periods);
    - **Sastav** (those who answered "Dolazim", the 🩺 icons from one `useMedicalIcons` per opening, a blocked player with the
      reason in words);
    - **Postava** (each player's position, shirt number, starter, captain; the plain list for other sports) and **Kad igrači
      vide postavu** (by hand, at once, at the gathering, at the start);
    - **Pošalji poziv** (asks on the page);
    - **Zapisnik uživo** (the sport's buttons, the periods, **Poništi** asking, Kraj utakmice asking, Preuzmi zapisnik);
    - **Rezultat rukom** (also after the day; the sets for volleyball) and Vrati na zapisnik;
    - **Podijeli izvještaj** (copy or share the text).
  - **The taps work with no signal** (`utils/teamMatchOutbox.ts`, `stores/useTeamMatchOutboxStore`, `hooks/useTeamMatchOutbox`):
    each tap waits on the phone and goes in batches, sent by the same runner as the attendance sheets. A refused batch is kept until
    "Odbaci". The restart for an update waits while taps wait, and the sign-out question counts them.
  - **Klub › Utakmice** (`screens/KlubMatchesScreen`, `/klub/utakmice`, ☰ row `kMatches` with `feature: 'matches'`): the coming
    and the past matches by group, and Sezona (the record, the players, the scorers).
  - Obavijesti and a tapped push open the match (`alertTarget`: `match_called`, `match_result`).
  - The rules are in `utils/teamMatchView.ts`. Its copies of the API's rules are held to the API's own `teamMatchRules.ts`
    (imported). The library has `services/teamMatchesService.ts`.
  - Texts `match.*`, `klubMenu.matches` (with its line) and `alerts.typeMatchCalled` / `typeMatchResult` in HR and EN.
  - Tests: `teamMatchView` (36: the twins on random cases, one case per sport, the views, the sources) and `teamMatchOutbox` (15),
    plus the counts in `navigationProps` (69 / 64 / 65), `menuView`, `featureGate`, `clubRequestView` and `alertsView`.
- **The console** (klub): **Utakmice** (`/club/matches`, `screens/club/MatchesScreen.tsx`, the menu's `feature: 'matches'`):
  - the list with a group filter, and Upiši rezultat (in the venue's order) / Vrati na zapisnik;
  - Uvoz rasporeda: a CSV file or pasted text, Provjeri then Uvezi, every refused line with its words;
  - Sezona: the record, the players (no goals for the young), the scorers, the CSV (`teamMatchesFileService.ts`);
  - Dobna granica for the president and the secretary.
  - The texts `matches.*`, `menu.matches` and `features.key.matches`.
- **The rehearsal's R31** "Utakmica momčadi: sastav, postava, zapisnik uživo, statistika (§4.24)" (37 checks):
  - the coach's away match and the squad from "Dolazim";
  - Filip blocked by his certificate, with the look logged;
  - the call told once to each adult;
  - the lineup kept until shown;
  - the taps sent twice and counted once, and the secretary's refused;
  - another family sees the score but not the under-12 scorer;
  - Poništi, then the end told once;
  - the report with "#9" only;
  - the season and its CSV;
  - the fixtures CSV, refused and then made, with duplicates skipped;
  - the age limit (the president, only stricter);
  - the mother's export.
  - Its Croatian script is in `docs/REHEARSAL.md`, and "Na kraju" is now R32. **472 passed, 0 failed.**
- `ORDERTODO.md` item 69 (the transform), *Waiting for you* task 79, `UPUTE.md` §6 "Zadatak 79", and the migration ladder's 29 in
  `api/ORDERTODO.md`.

#### Fixed (before it shipped)
- The app's and the console's "entered by hand" checks compared `ScoreSource` with `'manual'`, while the API sends `'hand'`.
  `teamMatchView.test.ts` now holds the service's values to the table's enum.

#### Not done (on purpose)
- No COMET import (§11 row 46).
- No player's own season page, no pitch drawing, no match report PDF, no federation match sheet.
- No minutes from substitutions in sports without a running clock.
- Nothing of a match on the site.

### Task 78: the membership card, QR check-in and attendance with no signal (2026-12-27)

PLAN §7 Phase 2's "QR membership card, QR check-in, real offline attendance" (§11 row 34). The spec is the new `docs/PLAN.md` §4.23
(notes in §1.6, §4.8 step 2, §6, §7, §9 question 30, §11). **DB version 28** (`api/mysql/transform/ver27_to_ver28.sql`); the app's part is
JavaScript only, with two pure-JS packages (`qrcode` 1.5.4, `@noble/hashes` 1.8.0; `@types/qrcode` for the types): **the fingerprints are
unchanged** (iOS `1a68b1d9…`, Android `3ff16135…`). An older app keeps working against the new API (the sheet's new fields are extra,
a mark without `Via` is a tap).

#### Added
- **The schema** (v28): `MemberCards` (a card per member and kind, `app` or `print`; its random `Ref` is the only thing the QR names, its
  32-byte key `SecretEnc` encrypted with the field key in context `card:<Ref>`; issued / cancelled by whom, when, why: lost, reprint,
  renewed, left); `Attendance.Via` (tap, all, scan) and `ScanMark` ('' or offline); `AttendanceChanges.Outcome` (changed, lost), `Via`,
  `PrevByUserID`, `PrevByName`, `PrevMarkedAt` (the mark the arriving one met, so both coaches are in one row).
- **The API** (`mysql/proc/Cards/`, 7 procs; `src/modules/core/cards/`):
  - `cardRules.ts`: the code. The app's code is `NT1A.<Ref>.<window>.<N|O>.<MAC>` (30-second windows, HMAC-SHA-256 cut to 80 bits,
    Crockford base32), accepted from four windows back to two ahead. The printed card's code is `NT1P.<Ref>.<MAC>`. `verifyCode`'s
    answers: ok (offline marked), notOurs, unknown, cancelled, forged, expired, clock. `printedName` gives "Luka P.".
  - `GET /cards/mine`: my cards and my children's, each with its key, so the phone makes the code with no signal. A holder's first
    opening makes the app card (`MemberCardsMine`, `MemberCardIssue`; at most one active, under the member's row lock).
  - `POST /members/:id/cards/print` and `GET /cards/:id/pdf`: the printed card (`cardPdf.ts`). It is open to own and full guardians and
    the board, and a helper gets 118187. Printing again cancels the card before it (`reprint`).
  - `POST /cards/:id/cancel`: lost, renewed (the next opening makes a new key), or left (the board).
  - `GET /members/:id/cards`: the console's history, with no Ref and no key (`ClubMemberCardsGet`).
  - `GET /events/:id/attendance/cards?Date=`: the check-in list (`AttendanceCardsGet`, through `AttendanceAccessCheck`). It carries the
    sheet's members' keys, the cancelled Refs, and the fee as the caller's roster shows it: a coach `FeeState` for their own groups,
    the president and the secretary `Owes`. Nothing medical.
  - `MemberCardAccess` is the one access rule (own, full, helper; the board). Every write calls `ClubWriteCheck`.
  - `AttendanceMarkApply` stores `Via` / `ScanMark` and logs a mark that loses to a newer one as `lost`, once. A resend adds nothing:
    a change row with that tap, or with that mark as the row's previous one, is already there. `AttendanceSave` reads `Via` and
    `ScanMark` from the marks, and `AttendanceSheetGet` answers them and the log's new columns.
  - The codes 42244–42246 and 118186–118189 (403: 118186, 118187).
  - The export set `memberCardsByYou` (never a key or a code). The erase keeps the cards, clears the ids and sets "Bivši korisnik",
    and clears `PrevByUserID`. `api/docs/DATA-rights.md`'s row.
  - `cards.spec.ts` (14) and `cards.db.spec.ts` (7). The attendance specs gained the lost-tap and resend cases.
  - `bin/checkMemberResponses.js` warms the cards before its pools. On a throwaway database the mother also prints her children's
    cards, and it has a `CardID` pool. 210 routes, nothing leaked.
- **The app** (JavaScript only):
  - **☰ › Članska iskaznica** (`screens/CardsScreen`, `/iskaznica`):
    - a card per member: the facts, the QR changing every 30 s, and "Osvježeno prije N min";
    - it works with no signal: "Nema veze: iskaznica je s ovog telefona", and the code is marked offline;
    - Više › Ispiši iskaznicu, Poništi ispisanu iskaznicu, Nova iskaznica na mobitelu, Dodaj / Ukloni fotografiju (the photo on
      the phone only: `utils/cardPhoto.ts`).
  - **The sheet's Skeniraj iskaznice** (`AttendanceSheetScreen`'s `scan` page, `components/CardScanner`; on the web
    `CardScanner.web.tsx` has none):
    - card after card without a tap, a big yes / no with a vibration (`signal`) and an assertive live region;
    - a yes goes through the same outbox as a tap (`Via 'scan'`, offline marked);
    - the fee is a small word under the name, the medical dot as the sheet's, and the list's age;
    - Promjene evidencije shows a lost mark with both names ("nije primijenjeno, vrijedi kasnija oznaka").
  - **Danas with no signal** (`hooks/useOfflineDay.ts`, `stores/useTodayCacheStore`, `stores/useCheckinStore`): opened online, Danas
    keeps today's sheets (up to six) and their check-in lists. With no signal it shows the kept answer ("Nema veze: prikazano
    stanje od …").
  - The rules are in `utils/cardCode.ts` (the twin of the API's code), `utils/cardView.ts`, `utils/checkinView.ts` (`scanStep`,
    `feedbackOf`, `scanMark`, `changeLine`, `listLine`) and `utils/todayView.ts` (`offlineSheets`, `todayCacheKey`, `keptAt`). The
    library has `services/cardsService.ts`.
  - Texts `cards.*`, `checkin.*`, `klubToday.offlineKept*` and `menu.card` in HR and EN.
  - Tests: `cardCode`, `cardView` (9) and `checkinView` (13), each held to the API's own `cardRules.ts`, plus `todayView`'s, and the counts in
    `navigationProps` (67 / 62 / 63), `coveredScreens` (the second camera, closed while covered), `sheetView` and `wideLayout`.
- **The console** (klub): the member page's **Članska iskaznica** panel (`MemberCardsPanel.tsx`) shows the cards with their state,
  who and why, a printed card's PDF, Poništi (asks) and Ispiši iskaznicu. It uses `cardsFileService.ts` and the texts `cards.*`.
- **The rehearsal's R30** "Članska iskaznica i dolazak skeniranjem (§4.23)" (37 checks): the mother's card made once, the grandmother
  without the number, a printed card's PDF with "Luka P." only, a reprint cancelling the first, the coach's check-in list, the
  codes checked with dist/'s `cardRules` (now, offline, a screenshot, printed, cancelled, unknown, forged), a scan sent later and
  marked, two coaches on one child (the later wins, both logged once), a renewed card, the console's history, the export. Its Croatian
  script is in `docs/REHEARSAL.md`, and "Na kraju" is now R31. **435 passed, 0 failed.**
- `ORDERTODO.md` item 68 (the transform), *Waiting for you* task 78 (the sound), `UPUTE.md` §6 "Zadatak 78", and the migration
  ladder's 28 in `api/ORDERTODO.md`.

#### Not done (on purpose)
- **No sound** at check-in. `expo-audio` is a native module and needs a new build, so the owner decides; until then there is the
  vibration and the words.
- No scanner on the web build.
- No screen brightness while the code shows.
- The keys rest in the app's storage, not the keychain.

### Task 77: one payment for several children, instalments and credits (2026-12-27)

PLAN §7 Phase 2's "one payment for several children, instalments, refunds", before card payments: **slips, the bank and cash only;
the app never sends money**. The spec is the new `docs/PLAN.md` §4.22 (notes in §4.3, §4.5, §4.14; §6, §7, §11). **DB version 27**
(`api/mysql/transform/ver26_to_ver27.sql`); the app's part is JavaScript only (**the fingerprints are unchanged**: iOS `1a68b1d9…`,
Android `3ff16135…`), and an older app keeps working against the new API.

#### Added
- **The schema** (v27): `FamilySlips` + `FamilySlipCharges`, `PaymentGroups`, `InstalmentRequests`, `CreditRefunds`, `CreditTransfers`;
  `Charges.InstalmentOfChargeID / InstalmentNo / Instalments` and the kinds `refund`, `transfer_out`, `transfer_in`; `Payments.GroupID`
  (`UK_Payments_Transaction` now `(TransactionID, MemberID, Live)`: one line may pay several members); `BankTransactions.MatchKind`
  `family`, `RefFamilyNo`, `PaymentGroupID`; `TreasuryEntries.Source` `refund` and the treasury type `out` `refund` ("Povrat preplate
  članu", the accountant's question I); the alerts `instalment_asked`, `instalment_decided`; the views `MemberCredits`, `MemberLedger`,
  `SlipCharges` know the new kinds. The transform tried on a throwaway MySQL: HEAD's DB 26 tables, the transform twice = a fresh build
  (`mysqldump --no-data` the same, after two keys' order in `233_Charges` / `241_Payments` was set as a migrated database lists them).
- **The API** (`mysql/proc/FamilyFees/`, 37 procs; `src/modules/core/familyFees/`):
  - **the family slip**: `FamilySlipCreate` / `FamilyPickCheck` / `FamilySlipMake` (2–30 open charges with a slip, of one club, each one
    the caller pays for), the reference `HR01 0-<YYYYMM>-<No><K>` (`FamilyReference`, member number 0, the number from 10000 per club),
    `FamilySlipSets` (open, changed, paid, replaced, unavailable; which charge changed), `FamilySlipRemake`; the PDF and the PNG
    (`familySlipPdf.ts`, the HUB-3A form with one barcode);
  - **the matching**: `BankLineMatch` hands a family reference to `BankLineFamilyMatch`: exact and unchanged = paid with no click
    (`BankLineFamilyPay`, one payment per member in one `PaymentGroup`), otherwise suggested with the split (`familyShort`, `familyOver`,
    `familyChanged`); **`FamilySplitFill` is the one split** (the oldest due date first, then the charge; the rest a credit of the
    member picked); `ClubBankLineFamilyAccept` (Prihvati obiteljsku uplatu) pays the split worked out again; undoing one payment of a
    group undoes the group (`ClubPaymentUndo`);
  - **instalments**: `ClubChargeInstalmentsSet` (2–12 parts adding up to the cent, the paid part moved onto the first, the parent closed
    "Podijeljeno na N rata", each part a charge with its reference and slip); a payer's `InstalmentRequestAdd` / `InstalmentRequestWithdraw`;
    the club's `ClubInstalmentRequestsList`, `ClubInstalmentRequestDecide` (refuse) or the split with the request (approve);
  - **credits**: `ClubChargeCancelToCredit`; `ClubCreditRefund` (cash = an isplatnica at once; bank = the order prepared with its
    barcode), `CreditRefundLineLink` (the statement's outgoing line pays a prepared refund: by itself when exactly one fits),
    `ClubCreditRefundLink`, `ClubCreditRefundCancel`; `ClubCreditTransfer` (a sibling with a common payer who agreed: who, how, when);
    `ClubCreditsList` (a member who left first);
  - **family cash**: `ClubCashFamilyPaymentAdd` (the member and siblings with a common payer, one group, one confirmation number, one
    treasury entry by `TreasuryGroupHook`), its mail to `FamilyPayersFill` (the payers common to every child), `PaymentGroupMineGet`
    (118183 for anyone else);
  - the routes, the audit actions (`fees.charge-instalments`, `fees.charge-cancel-to-credit`, `fees.instalment-refuse`,
    `fees.credit-refund`, `-cancel`, `-link`, `fees.credit-transfer`, `statements.line-accept-family`, `statements.cash-family`), the
    codes 42237–42243 and 118161–118185 (403: 118162, 118163, 118170, 118176, 118183), the export sets (`familySlipsByYou`,
    `instalmentRequestsByYou`, `instalmentRequestsDecidedByYou`, `creditRefundsToYou`, `creditRefundsHandledByYou`,
    `paymentGroupsHandledByYou`, `creditTransfersAgreedByYou`, `creditTransfersByYou`), the erase, `api/docs/DATA-rights.md`'s six rows,
    and the club's export's two new files (`povrati-preplata`, `prijenosi-preplata`, at the end).
- **The app** (JavaScript only): Članarine i uplate › **Zajednička uplatnica** (`screens/FamilySlipScreen`: Za koji klub?, Što plaćate
  zajedno?, Napravi uplatnicu · iznos, the slip with its barcode and copy rows, Napravi novu uplatnicu), the member's Više › **Plaćanje
  na rate** (Na koliko rata?, Poruka klubu, Pošaljite zahtjev, Povucite zahtjev), Klub › member › Naplati gotovinu › **Naplata za cijelu
  obitelj** (`screens/KlubCashFamilyScreen`: the siblings' charges, Pretplata ide › Kome ide pretplata?, one confirmation); the rules in
  `utils/familySlipView.ts`, `utils/instalmentRequestView.ts`, `utils/familyCashView.ts`; the library's `services/familyFeesService.ts`
  (`evenParts`, `addMonths`, `partsProblem`, `splittable`, the types); texts `familySlip.*`, `instalments.*`, `cashFamily.*` in HR and EN.
- **The console** (klub): the member card's `MemberFamilyFeesPanel` (Plaćanje na rate with Podijeli po zahtjevu / Odbij, Otkaži u
  pretplatu, Pretplata › Povrat pretplate (Isplati gotovinom, Pripremi nalog, Podaci za nalog, the barcode, Poništi povrat), Prijenos
  pretplate bratu ili sestri, Naplata za cijelu obitelj); Članarine › **Zahtjevi za rate** and **Pretplate** (`FeeFamilyScreens.tsx`);
  Izvadci: the family line's split per child and **Prihvati obiteljsku uplatu**, an outgoing line's **Povrat pretplate…** › Poveži s
  povratom.
- **The rehearsal's R29** "Obitelj: zajednička uplatnica, rate, pretplata (§4.22)" (59 checks: a family of three with one partial
  payment, the same statement twice, instalments asked and split, a part paid then the charge cancelled into the credit, a member who
  leaves with a credit, a cash refund, a transfer with the payer's agreement, a bank refund paid by the statement, family cash, two
  parents) and its Croatian script in `docs/REHEARSAL.md`; "Na kraju" is now R30. **398 passed, 0 failed.**
- `docs/ACCOUNTANT-questions.md` section **I** (questions 29–33), `ORDERTODO.md` item 67, `UPUTE.md` §6 "Zadatak 77", the migration
  ladder's line in `api/ORDERTODO.md`.

#### Fixed
- The fee cards (`GET /fees/members/:id`, `GET /fees/mine/:id`) now pass on the procs' `instalmentRequests`, `refunds` (and the club's
  `transfers`): the controller had dropped them (found by the rehearsal; `familyFees.spec.ts` holds the strings).
- The club's export: the two new parts went in mid-list at first and moved every later CSV's number (`17-evidencija-dolazaka.csv` was
  gone from R23's ZIP); they are at the end now, and `clubExit.spec.ts` holds four files' numbers and the order.
- The rehearsal's R13 (reminders "as of" +10 days) failed from the 26th of a month and before the 12th: the plan's due day is now three
  days before today (1–28), so the run passes on any day.
- Ten error texts said "preplata" where the app and the console say "pretplata" (42241–42243, 118166–118181); the treasury type keeps
  the accountant's "Povrat preplate članu".

#### Tested
- `api`: `npm run build`, `pnpm test` 87 suites / 1237 tests (`familyFees.spec.ts` 23: the procs read, the transform = the tables, the
  routes' strings; `familyFees.db.spec.ts` 13 on a throwaway MySQL: a family of three with one partial payment, the same payment
  imported twice, a charge cancelled after an instalment was paid, a member who leaves with a credit, the family reference in SQL against
  TypeScript on random input, an undo of one payment of a group, family cash, two parents); `CheckErrorCodes`, `CheckDataRights`, `CheckSensitiveProcs`, `CheckS3UrlColumns`, `CheckEraseCoverage`
  (throwaway DB), `CheckMemberResponses` (throwaway DB: 206 routes, 11 700 calls) all OK.
- The app: `npm test` 1340 (the three new view tests: 35), `npm run typecheck`; `bin/CheckI18nKeys.sh --all`; the console's typecheck,
  `build:dev` and `build:klub:dev` (no react-native, both `.htaccess`); the fingerprints before and after the same.

### Task 76: klub.naterenu.app's release scripts, the server's documents, the site's link (2026-12-23)

The clubs' console (task 75) on the server: its own archive and deploy, the steps to add its two hosts to the running box, and the
site's link to it. **Written, not carried out**: nothing was uploaded, deployed or changed in DNS. **No DB version change; the app's
code is unchanged** (one new test), so its fingerprints are task 75's.

- **The archive**: `app/bin/exportSrvToAWSgen.sh --klub` builds `build:klub:<target>` into `dist-klub/` and packs
  `klub_<dev|prod>_<stamp>.tar.bz2` (no flag: our admin's `srv_`, as before); one script with a parameter, not a copy. Each console
  archive now carries `TARGET` and **`CONSOLE`** (staff | klub) and `bin/checkSrvBundle.sh` beside the deploy scripts.
- **The bundle's check** (`app/src/naTerenuSrv/bin/checkSrvBundle.sh <dir> <dev|prod> <staff|klub>`, new; plain bash and grep, the
  same on the Mac and the box): `index.html`, `.htaccess`, `noindex`, no react-native, **its environment's API and none of the other
  environment's four hosts**, **its build's mark and not the other's**, and for klub none of our admin's routes (`/api/v1/admin/`).
  Only `assets/*.js` is read (the source maps carry every profile's text). The export runs it before packing; the deploy on the
  staged bundle before the docroot is touched.
- **The build mark** (the console, `src/environment/console.ts`): `CONSOLE_MARK` = `naterenu-console:klub` or `naterenu-console:staff`,
  folded by the bundler so each bundle holds only its own; `main.tsx` sets it on the page (`<html data-console>`).
- **The deploy** (`app/src/naTerenuSrv/bin/deploySrvVersion.sh [--klub]`, one script; `basicSrvExports.sh` `SRV_CONSOLE`): `--klub`
  deploys only into `/var/www/klub(.dev).naterenu.app`, our admin's never into a `klub.*` docroot; it refuses the other console's
  archive, the other environment's, and one made before task 76 (no `CONSOLE`); klub's backups and live copy are its own
  (`klubbackups/`, `klubrunning/`; ours stay `srvbackups/`, `srvrunning/`); `--list`, `--rollback` and the live check (`/` serves the
  index.html just deployed, `/club/overview` 200, the `X-Robots-Tag`) work for both.
- **`api/bin/exportVersionToAWSgen.sh`** ships five archives: the API, our admin's console, **the clubs' console** (after it, before the
  site), the site, the app's web build; `SKIP_KLUB=1` (and `API_ONLY=1`) leaves klub out; the API archive carries `checkSrvBundle.sh`
  with the two console scripts (the API deploy refills `bin/`); the closing lines name klub's deploy and both sign-ins.
- **The runbook** (`api/docs/RUNBOOK-environments.md`): klub in the hosts table, §4's A records, vhosts (`noindex`), certbot `-d` and
  curl checks (eleven names), §5's deploy and checks, the rollback; and **§4b "Adding klub to a running box"**: the two A records
  (Route 53 UPSERT), the two vhosts (never over an existing file), the certificate `naterenu.app` expanded to eleven names only after
  checking the nine old ones are kept, klub's first dev deploy, the release, a read-only check with its table, the phone's update last.
- `ORDERTODO.md` (§3's console checks with klub's build and the bundle check, §6's five archives and klub's deploy line, item 66),
  `api/ORDERTODO.md`, `PUBLISHNEWdev.md` A.2, `docs/GO-LIVE.md` B6, `docs/PLAN.md` §1.5: the new archive and address.
  `api/bin/uptimeCheck.sh` and `api/bin/rehearsal.sh` name no console host or archive: unchanged.
- **The site** (`app/src/naTerenuWeb`): **"Prijava za upravu kluba"** ("Club board sign-in") in the header and in the footer's "Za
  klubove", to the profile's clubs' console (`configEnv` `klubUrl`: dev's site → `klub.dev.naterenu.app`, prod's → `klub.naterenu.app`,
  locally klub's 5975, or 4976 from the site's preview). No public link to our admin's console. `docs/legal/` names no console address:
  unchanged, so no legal version was raised.
- **Tests**: `app/src/naTerenuApp/__tests__/klubRelease.test.ts` (14; `npm test` 1304): the check's hosts = the console's configEnv =
  the API's `hosts.ts`, the mark, the export's and the deploy's order of checks, the API export's klub, the site's link and no admin
  host in the site. Tried: `DRY_RUN=1` for dev and prod packs all five archives; each wrong bundle refused at the export (a staff
  bundle as klub, a prod bundle as dev, and the reverse) and at the deploy (the other console's archive, klub's into admin's docroot,
  ours into klub's, a dev archive in a prod home, a `CONSOLE=klub` archive holding the staff bundle, a `TARGET=prod` archive holding a
  dev bundle, a pre-task-76 archive); the deploy in a temporary home (deploy, a second deploy, `--list`, rollback).

### Task 75: the clubs' console on its own address, klub.naterenu.app (2026-12-23)

The owner, 2026-12-23: a club's board signed in to our admin console (`admin.naterenu.app`, `/club/...`); it gets an address of its
own, **`klub.naterenu.app`** (dev `klub.dev.naterenu.app`), and admin is ours only (PLAN §1.2, §1.3, §1.5, §2.2, §2.5). **The code
only**: nothing is deployed, the server's host, the release scripts' archive and the site's link are task 76. **No DB version change.**
The app's change is JavaScript only: its `development` fingerprints are the same before and after (iOS `1a68b1d9…`, Android
`3ff16135…`), so it can go as an update over the air.

- **The console is built twice** (`app/src/naTerenuSrv`, one project, as gFactorScore's and mojaRunda's): `VITE_CONSOLE=klub` (the clubs'
  console, `dist-klub/`) or `staff` (unset; ours, `dist/`), read only in **`src/environment/console.ts`** (`IS_KLUB`, `CONSOLE`,
  `OTHER_CONSOLE`). New scripts `dev:klub` (5975), `dev:klub:lan`, `build:klub` (= `:code`), `build:klub:code|dev|prod`, `preview:klub`
  (4976); today's scripts, ports and `dist/` are unchanged. `dist-klub/` is in the console's own `.gitignore` (the phone app's
  fingerprint does not hash it: checked). `config.consoles.{staff,klub}` in each profile (code: `CONSOLE_PORTS`, `localConsoleUrl`).
- **Two route tables and two menus** (`router.tsx` `klubRoutes()` / `staffRoutes()`, `menu.ts` `KLUB_MENU` / `STAFF_MENU`; the header
  search's ours in `AppShell/staffSearch.ts`; `landingPath`): klub has the sign-in, the forgotten password, `/app-only` and the club's
  menu with its roles and features as before; admin the sign-in, the forgotten password, our admin's and the platform's. **The other
  build's screens are not in the bundle**: checked in `dist-klub/assets` (no `/api/v1/admin/` route, no RNO registar, Baza podataka,
  Prijevodi, `staffBrand`, none of the 75 staff-only testids) and in `dist/assets` (none of the 776 club-only testids but
  `background-person`, a text key: admin keeps the whole text file for Prijevodi). Found on the way and fixed: a `lazy(import())`
  behind an imported constant still emitted its chunk (I18nScreen is a static import now), a module-level `new Set(...)` in
  I18nScreen kept every text in klub (`langCount()` now), and ActionButton's step-up pulled in `adminService` (now
  `services/reauthService.ts`). klub's texts are the sections its screens name (`i18n.ts` `klubHR` / `klubEN`; the staff menu's labels
  moved to a top-level `staffMenu`, the section `import` is `membersImport`); the maintenance flag on klub reads `/check/version` only.
  **Paths stay** (`/club/...`). Klub's main chunk is 1.50 MB, admin's 1.15 MB (one chunk each).
- **What both use moved to `components/`**: `ChecklistPanel`, `PlaceholderScreen`, `clubParts.tsx` (StatusBadge, personLabel, dayOf;
  `screens/club/clubUi.tsx` re-exports them); the club's logo through `services/clubLogoService.ts`. Our admin keeps the read-only,
  audited support view, the onboarding checklist and the club's closing.
- **Who gets in** (`AuthProvider`, `ClubProvider`, `RequireAdmin`; the API stays the boundary): a president, treasurer or secretary is in
  on klub and refused on admin with a link to klub, the new session revoked at once; a coach or team manager with no board role gets
  `/app-only` on klub and its words on admin; ours (Role ≤ 1) on no board is refused on klub with a link to admin and in on admin; ours
  on a board is in on klub with only their own clubs and in on admin without the club menu; a parent or a player is refused on both with
  today's words. A board's session stored on admin from before the split is signed out there ("Ova adresa je samo za tim Na Terenu, pa
  ste odjavljeni.", with the way to klub).
- **Old paths on admin**: `/club`, `/club/*` and `/app-only` go to the same path, query and hash on klub (`components/ToKlub.tsx`,
  `location.replace`). Admin's login always shows the way to klub (phones not updated yet open admin from "Otvori konzolu").
- **The look**: klub says "Na Terenu za klubove" / "Na Terenu for clubs" (`klubBrand`), admin "Na Terenu · administracija" /
  "Na Terenu · administration" (`staffBrand`), in the tab's title (`App.tsx`), the sidebar's brand line and the login.
- **The API**: the host `klub` in `api/src/configs/hosts.ts` (prod, dev; local `klub` 5975, `klubPreview` 4976) with its line in the
  header comment; both consoles in the CORS of all three profiles (the code profile's LAN patterns too); `fixLinks.srvLink` became
  **`fixLinks.klubLink`** (no trailing slash: `background.step.ts` had made `…app//club/…`): the mail "club request approved" and the
  background step's mails (the president's digest, the secretary's coach warnings) go to klub; all their receivers are boards, so the
  setting was not split. `appVersion.ts` says both builds send `AppName 'srv'` (one source, one version, the 8 hours). `hosts.spec.ts`
  holds it all (the hosts, the CORS, `klubLink` never `admin.`, the console's configs, ports and scripts). `bin/withLocalServers.sh --klub`.
- **The phone app**: `web.srvUrl` is klub (`configEnv.dev/prod.ts` klub's hosts; the code profile the Mac's `KLUB_PORT` 5975, was
  `SRV_PORT` 5973), so "Otvori konzolu" opens the clubs' console; every Obveze `fix.path` exists in klub (`consoleBuilds.test.ts`).
  Prijavljeni uređaji names a console session without a device "Konzola" (was "Administratorska konzola"; EN "Console").
- **Tests**: `app/src/naTerenuApp/__tests__/consoleBuilds.test.ts` (11 tests: the one reader of `VITE_CONSOLE`, klub's text sections,
  the route tables, ToKlub, the menus, the Obveze paths, the gate); `configEnv.test.ts` and `profileView.test.ts` follow; the app's
  `npm test` 1290 pass; the API's `pnpm test` 85 suites, 1201 tests pass. **`api/bin/e2eTask75ui.sh`** (new; a throwaway database only):
  every cell of the table above on 4976 and 4973, the refused sessions revoked, the treasurer's Članarine and Blagajna on klub, an old
  admin `/club/members?q=Horvat` and `/app-only` arriving on klub, a board's stored session signed out on admin, our admin's club and its
  support view in the audit: 36 checks pass. The 17 UI scripts that open a board's screens use `KLUB` (4976) and sign in there; those
  for our admin keep `SRV` (4973); `e2eTask18ui.sh` is our admin's only and unchanged.
- Docs: `docs/PLAN.md` §1.1–§1.5, §2.2, §2.5; `app/CLAUDE.md` "The console" (its two builds, the gate's table), its commands and tests;
  `api/CLAUDE.md` "The console's two hosts"; `docs/REHEARSAL.md` (which host is the board's); `UPUTE.md` §3, §5 and §6 (what to check on
  the Mac and the phone, in Croatian).

## [0.0.2] — Racket clubs (sports, courts, court prices, private lessons, the ladder, tournaments) and the new icon (2026-12-22)

Tasks 69–74 (PLAN §4.17–§4.21, §7, §11) and the app's new icon (an interactive session), described below, newest first. **A new
version with a new store build** (`PUBLISHNEWdev.md` A), not an update over the air: the new `icon.png` and `splash.png` are in the
fingerprint, so the dev iOS runtime is `1a68b1d97da774813b4a630081808ebaaf2f8a68`, not Na Terenu Dev 0.0.1 (3)'s `8cb621c3…`
(`runtimeversion:resolve`, 2026-12-23), and the owner kept the icon. Until then the work was written as "0.0.1 update 1" (the
racket tasks alone are JavaScript only); `/changes` raised `APPVERSION.txt` to 0.0.2 and made it this entry. No update may be
published from this tree to the 0.0.1 build: it would say it is 0.0.2. **The API first**: **database version 20 → 26**, six
transforms (`ver20_to_ver21.sql` … `ver25_to_ver26.sql`) on the dev home before the procedures (`api/ORDERTODO.md`), then the API,
then the console, the site and the web app (the new favicons go with them), and only then the iOS build: every new screen calls
routes 0.0.1's API does not have. `naTerenu_code` takes the same six transforms in place (`ORDERTODO.md` step 5). No legal version
changed. The commit `HI: 0.0.2` comes after the build and the phone checks (with the `buildNumber` EAS writes into `app.json`),
then `bin/tagVersion.sh`: `v0.0.2` and `db-26`. Android still waits (the owner, 2026-12-17). **Done 2026-12-23**: the dev
home answers `"version":"0.0.2","schema":26` (`/api/v1/health`); `naTerenu_code` went up the same six transforms in place
(backup `api/backups/hourly/naTerenu_code-20261223-000405.sql.gz` first; the contact-details check passes on it); **Na Terenu
Dev 0.0.2 (4)**, EAS build `fca5a1eb-ec9d-474d-b547-29e596a07ea8`, channel `development`, runtime
`1a68b1d97da774813b4a630081808ebaaf2f8a68`, the first build made with git (no `EAS_NO_VCS`): expo.dev's *Commit* is `aaf4e8b`
(HEAD then) while the build carries the uncommitted tree, i.e. this commit.

## [0.0.2] — 2026-12-22 (no task, the owner's ask): the app's icon, one court of four sports

- **`app/bin/GenerateIcons.swift` draws one court of four sports** instead of the placeholder "NT" (task 03): a court with
  rounded corners in four quarters, each its own surface and lines -- football on grass (the penalty area, spot and arc), tennis
  on clay (half a court from the net to the baseline), basketball on parquet (the painted key, the hoop, the three-point line),
  a pool (lanes, lane ropes of red and white floats) -- held together by the halfway line, the long axis, the frame and the
  centre circle in white (`courtMark`). The owner first had a football pitch seen from the stands, then asked for a mark for
  every sport a club has (tennis since tasks 69–74, and more) and chose this one of nine drafts. **The app icon** (`icon.png`)
  and **Android's adaptive icon** put the court on the brand tile (`courtTile`; Android's inside the launcher's 66% circle);
  **the favicons** (the site's and the console's `favicon.ico`, the app's web build's `favicon.png`) are the court alone, under
  64 px only its four surfaces, cross and circle; **Android's notification icon** its white lines alone; **the splash** the
  icon's tile with "Na Terenu" under it -- until now it read "Na Te": the word ran off the generator's scratch canvas.
- **Native, not over the air**: `icon.png` and `splash.png` are in the fingerprint. The dev iOS runtime goes from the
  TestFlight build's `8cb621c300dca07715f681c3e1ed08e1e52fae06` to `1a68b1d97da774813b4a630081808ebaaf2f8a68`
  (`runtimeversion:resolve`, 2026-12-23; with 0.0.1's two PNGs put back it gave `8cb621c3…` again). The owner chose
  (2026-12-22) to keep a new icon: the release is 0.0.2 with a new build. The favicons need no build: they go with the deploy
  of the site, the console and the web app.
- Docs: `app/CLAUDE.md` (the command's line), `ORDERTODO.md` (first store build, step 4), `docs/GO-LIVE.md` (the icon is no
  longer a placeholder), `app/bin/GenerateIcons.sh`'s header, `UPUTE.md` §6.

## [0.0.2] — Task 74: club tournaments (2026-12-22)

The last of the racket tasks (69–74): **a club's own tournament** -- events in singles or doubles, entries with the fee on the member's
account, the draw (knockout with seeds and byes, round-robin, groups then knockout), the order of play on the club's courts, the results
on task 73's form and the bracket in the app. **The names in a draw are shown only to the club's members in the app, never on the site.**
`docs/PLAN.md` §4.21 (new), §4.17 step 6, §4.20's end, §6 (Tournament, TournamentEvent, Entry, Draw, TournamentMatch; MatchResult's
Context), §7 and §11 (row 74 built, and what is still later for racket clubs).

### Added
- **DB version 26** (`api/mysql/transform/ver25_to_ver26.sql`, folded into `tables/` 29, 320, 337 and the new 340–345, and the
  `VersionDB` seed): **`Tournaments`** (a racket section, the days, a match's minutes on a court, draft / published / finished /
  cancelled), **`TournamentEvents`** (singles or doubles; knockout, round-robin or groups then knockout with the groups' count and how
  many go on; who may enter -- all members or **`TournamentEventGroups`** --, born from / to, the largest field, the entry deadline, the
  fee in cents or none; open / closed / drawn / finished / cancelled), **`TournamentEntries`** (a member or a guest by name, a partner
  member or guest, the partner's answer, the seed, the charge, withdrawn with a reason), **`TournamentDraws`** (every draw kept: its
  version, the random seed, the size, who made it; a replaced one marked), **`TournamentMatches`** (the stage, group, round and slot,
  the two entries or a bye, the court and the time or "not before", the court's block, the result, the winner moving on);
  `CourtBlocks.TournamentMatchID`, `MatchResults.Context` ('ladder' | 'tournament'), six alert types `tournament_partner | entry | draw
  | match | result | disputed`. Guarded, run twice = nothing.
- **27 procs in `mysql/proc/Tournaments/`**: `TournamentAccessGet` (the board = the president and the secretary; the referee = the
  board or a coach; a member's adults through `MemberAccessCheck`, never a helper), `TournamentSave`, `TournamentEventSave`,
  `TournamentEventStatusSet`, `TournamentEventCancelDo`, `TournamentEligibleFill` (who may enter whom: own or a FULL guardian, the
  groups, the birth dates), **`TournamentEnter`** (the field's limit, the deadline, a doubles partner asked -- own family, or any adult
  while the members list is on --, the board's entry and a guest at once), `TournamentPartnerAnswer`, `TournamentEntryWithdraw`,
  **`TournamentChargeMake`** (THE ONE INSERT of an entry's charge: income type `event_fee`, per member player, due in 8 days, its slip),
  `TournamentSeedsSet`, **`TournamentDrawSave`** (checks the plan made in TypeScript: the entries, the seeds' places, the byes, the
  seed; a new draw only while no match has a result), `TournamentKnockoutBuild` (the later rounds; after the groups, from the tables),
  **`TournamentMatchSchedule`** (a court and a time on the 15-minute grid within the days, or "not before"; **the match holds the court
  through task 70's `CourtBlocks`**; an event, a lesson or a block in the way is refused (118148), members' bookings are answered as
  `bookingClashes` and cancelled only when asked, fee waived), **`TournamentResultEnter` / `Confirm` / `Dispute`** (task 73's
  `MatchScoreCheck`; one side enters, the other confirms in 48 hours; the referee's result counts at once and replaces a pending or
  disputed one), **`TournamentMatchFinish` / `TournamentMatchAdvance`** (the winner moves on by itself; a bye moves on at the draw),
  `TournamentResultsRun` (the 48 hours), `TournamentGet`, `TournamentEventGet` (the draw, the entries, the groups' tables -- wins, then
  sets, then games --, the matches; names only, to the club's members), `TournamentMatchGet`, `TournamentsMine`, `ClubTournamentsGet`,
  `TournamentSidesOf`, `TournamentTellFill`. Every writer: the access, then `ClubWriteCheck`, then `ClubFeatureCheck(…, 'tournaments')`;
  what tells members, `ClubSendCheck`. `defaultData/demoTournaments.sql` (TK Primjer's "Zimski klupski turnir" at least 9 days ahead:
  "Muški singl" drawn on Teren 3, "Juniori do 12" open) through `bin/seedDemo.sh`.
- **The API module `tournaments/`**: `tournamentRules.ts` (the pure rules: the limits, `makeDraw` -- ITF seed places, byes to the top
  seeds, the rest by a kept random seed --, `makeKnockoutFromGroups`, the round names, the groups' table order, the event's checks),
  `tournamentViews.ts`, `tournamentPdf.ts` (the draw and the order of play as PDFs, Croatian), `tournamentStepRules.ts` + `tournaments.step`
  (the hourly **`tournament-confirm`**), the DTOs, the service and the controller: `GET /tournaments/mine`, `GET /tournaments/:id` (+
  `/order-of-play/pdf?Day=`), `GET /tournament-events/:id` (+ `/draw/pdf`), `POST /tournament-events/:id/entries`, `POST
  /tournament-entries/:id/answer | withdraw`, `GET /tournament-matches/:id`, `POST /tournament-matches/:id/result | confirm | dispute`,
  `GET|POST /clubs/:id/tournaments`, `PUT /clubs/:id/tournaments/:id`, `POST|PUT /tournaments/:id/events(/:id)`, `POST
  /tournament-events/:id/status | draw | knockout`, `PUT /tournament-events/:id/seeds`, `PUT /tournament-matches/:id/schedule`. Codes
  42230–42236 and 118126–118152 (403: 118128, 118130, 118134, 118138, 118147). Audited `tournament.add | change | event-add |
  event-change | event-status | seeds | draw | knockout | schedule | withdraw`. Home's `tournamentMatches` (today's matches of my people).
- **The app** (and its web build): **"Moje" › Izbornik › Turniri** (`screens/TournamentsScreen`): the clubs' tournaments, what waits
  for me (a partner's question: **Igram u paru** · **Ne mogu**), my matches and entries, an event's facts, **Prijavi se** (Koga
  prijavljujete?, Tko je partner?, the fee said on the asking page), Povuci prijavu, **the draw as a list round by round** (the groups
  with their tables, "slobodan prolaz", "A1 (čeka)"); **a match's page** (`screens/TournamentMatchScreen`): the facts, **Upiši
  rezultat** (task 73's walk), **Potvrđujem** · **Ne slažem se**, the referee's result at once; **Početna's "Meč danas"** tile on the
  day; **"Klub" › Izbornik › Turniri** (`screens/KlubTournamentsScreen`, the president, the secretary, the coach): the day's order of
  play per court (Koji dan?) and the results from the court side. The six alerts open the match or the tournament. The library's
  `tournamentsService.ts`; the rules in `utils/tournamentView.ts`.
- **The console**: **Turniri** (`screens/club/TournamentsScreen.tsx`, `/club/tournaments`, `feature: 'tournaments'`): the tournaments
  (Novi turnir / Uredi, Objavi turnir, Završi, Otkaži), the events (Nova disciplina, Zatvori / Otvori prijave, Otkaži disciplinu), the
  entries (Dodaj prijavu for a member or a guest, Povuci with a reason and Vrati kotizaciju), the seeds (by hand or Uzmi s rang-liste),
  **Ždrijeb** / Novi ždrijeb / Ždrijeb završnice, the groups' tables, the matches (Raspored with the bookings in the way and "Otkaži
  rezervacije (n) i stavi meč", Rezultat, Potvrdi, Upiši točan), **Raspored mečeva** per day, **PDF ždrijeba** and **PDF rasporeda**
  (`services/tournamentsFileService.ts`).
- **`api/bin/e2eTask74.sh`** (on a throwaway database only; it refuses without `SCRATCH_SEED`): the task's run on TK Primjer -- 6
  entries and 2 seeds, the seeds get the byes, the first round on courts 1 and 2 on Saturday at 9 blocks them, a booking in the way
  offered and cancelled, confirmed results fill the semi-finals, the draw PDF opens (52 checks).

### Changed
- `CLUB_FEATURES`: `tournaments` is built (`task` 0 in `clubRules.ts`, the library's twin and `ClubFeaturesFill`): on by default for a
  club with a racket sport.
- `CourtChargeDrop` drops a tournament entry's fee too (a withdrawal in time, a cancelled event); `CourtBlockRemove` refuses a
  match's block (118146: it goes with its match, moved or taken off the order of play).
- `UserDataExportGet` (`tournamentEntriesOfYou`, `tournamentMatchesOfYou`, `tournamentResultsByYou`, `tournamentsKeptByYou`) and
  `AdminUserErase` (THE DRAW AND ITS RESULTS ARE THE CLUB'S: an erased player's entries stay "Bivši korisnik" without the id; who made,
  scheduled or answered loses the id); `api/docs/DATA-rights.md` names the six tables. `bin/checkMemberResponses.js` has the pools
  TournamentID, TournamentEventID, EntryID and MatchID. `common/database/exitStatus.ts` (the five 403s), `common/jobs` (the hourly job),
  `fees.spec.ts`' list of the charges' writers.
- The app: `alertTarget.ts` and `alertsView.ts` (the six types), the menus' rows with `feature: 'tournaments'` (`appTabs.ts`,
  `menuView.ts`, `featureGate.ts`), `webRoutes.ts`, `homeTiles.ts` (the "match" tile), `navigation/types.ts` (`onOpenTournamentMatch`).
- **The rehearsal** (`api/bin/rehearsal.sh`, `docs/REHEARSAL.md`): a new **R28 "Turnir kluba (§4.21)"** -- NK Proba's "Proljetni
  turnir" (the coach may not make one), "Juniori do 12" with a 5 € fee; the grandmother sees none, the mother enters Luka (the fee with
  its slip), Filip's father Filip, the president a guest; Luka the seed from R27's ladder, the draw for 4 with his bye; the secretary
  puts Filip's match on Teren 1 (a member's booking then refused, the father told, the grandmother not); the coach's result from the
  court side moves Filip on at once; the final entered by the mother and confirmed by Filip's father; the draw's PDF; no name on the
  site, no conversation -- before "Na kraju", now R29.
- `ORDERTODO.md` › 65 (and step 5's "now 26"), `api/ORDERTODO.md`'s ladder, `api/docs/RUNBOOK-environments.md` (DB 26, the hourly job).

### Tested
- api: `npm run build`; `pnpm test` **1197 of 1197** (85 suites), with the new `tournaments.spec.ts` (23: the lines and rounds, the
  draw's one random function of its seed, every entry once with the byes to the top seeds for every field and number of seeds, the
  seeds' tiers, the round robin, the groups in a snake, the knockout from the groups, the table's order, the checks and their codes,
  the limits = the procs', every writer's who → `ClubWriteCheck` → feature, ONE PLACE EACH -- the bracket, the court's block, the fee's
  charge, no conversation --, the 403s, the transform = `tables/`, the erase, the export and the hourly run) and
  `tournaments.db.spec.ts` (12, on a throwaway MySQL with the demo: who sees a tournament, the entries and the fee (never a helper,
  nobody twice), a doubles partner's answer, the seeds by hand and from the ladder, **the task's draw** and a new one until the first
  result, **the order of play** on Teren 1 and 2 (a booking offered and cancelled, an event or a block refused), **results filling the
  semi-finals** (the 48 hours once, the referee at once), a dispute, the groups into a knockout, **seeds and byes for every field 2–64
  through the proc**, a cancelled event and an erased player); `bin/CheckErrorCodes.sh`, `CheckEraseCoverage.sh` (88 handled, 6 kept, 0 gaps), `CheckSensitiveProcs.sh`,
  `CheckDataRights.sh` (166 rows), `CheckS3UrlColumns.sh`, `CheckDbTimezones.sh` OK.
- `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/CheckMemberResponses.sh`: OK (194 member-facing GET routes,
  11 043 calls); on a throwaway database `e2eTask74.sh` **52 of 52**.
- **The transform on a throwaway MySQL**: the DB 25 schema (160 tables and views), then `ver25_to_ver26.sql` twice = a fresh build of
  today's `tables/` (166; `mysqldump --no-data` the same; the second run changed nothing).
- `RECORD=1 bash api/bin/rehearsal.sh`: **339 passed, 0 failed** (R28's 25 new), recorded in `docs/REHEARSAL.md` at DB version 26 (the
  contact-details check inside it OK).
- app: `npm test` **1279 of 1279** (the new `tournamentView.test.ts`, 21: the API's own round names, sides and labels
  (`tournamentRules.ts` imported), the task's draw (six entries, two seeds: Četvrtfinale · Polufinale · Finale), every knockout 2–64 and
  the groups as rounds, a match's row and a group's table, the event's answer, Za koga? and the partner, Povuci prijavu, who enters,
  confirms and referees, the order of play per court and its days, Početna's tile, the six alerts, every key in HR and EN, the sources
  -- the blocks only, each write once, no chat --, no e-mail, phone, OIB or address in the service's types; the
  pinned counts: 64 screens, 59 pushed, 60 members, the menus' rows, 51 alert types), `npm run typecheck`; `bin/CheckI18nKeys.sh --all`;
  srv `npm run typecheck`, `npm run build:dev` (no react-native in the bundle, `dist/.htaccess` there).
- **The fingerprint is unchanged**: iOS `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`, before and after (no native module).

## [0.0.2] — Task 73: the ladder and challenges (2026-12-22)

The fifth of the racket tasks (69–74): **a club's internal ladder (rang-lista)** -- an order of players who challenge the ones above
them, the results moving the order by one rule. Singles only. `docs/PLAN.md` §4.20 (new), §4.17 step 6, §5.11 (the step), §6 (Ladder,
LadderPlayer, Challenge, MatchResult, LadderMove), §7 and §11 (row 73 built). **A challenge has no chat** (PLAN §4.9 rule 1).

### Added
- **DB version 25** (`api/mysql/transform/ver24_to_ver25.sql`, folded into `tables/` 29 and the new 334–339, and the `VersionDB`
  seed): **`Ladders`** (a racket section, who may join -- all or **`LadderGroups`** --, open / closed, the rules with the task's
  defaults: 3 places up, 7 days to answer, 14 to play, no answer = a loss, 7 safe days, the drop for inactivity off), **`LadderPlayers`**
  (the place, unique while active; a player who left keeps the row), **`LadderChallenges`** (at most one live per player; the last day
  to answer and to play, up to three times and the one picked, its booking and result, the outcome), **`MatchResults`** (KEPT APART
  FROM THE LADDER for task 74: the sets, walkover or retired, the winner, 48 hours to confirm, a dispute and the board's decision),
  **`LadderMoves`** (append-only). Seven alert types `ladder_*`. Guarded, run twice = nothing.
- **25 procs in `mysql/proc/Ladder/`** and `MatchResults/MatchScoreCheck` (a tennis score: two sets of 6:0–6:4, 7:5, 7:6, the third a
  set or a super tie-break to 10 with two clear; w.o.; retired): `LadderAccessGet` (who sees a ladder: a club role, or whoever acts for a
  current member -- never a helper), **`LadderPlaceSet`** (THE ONE WRITER OF THE PLACES: the player to a place, the players between
  shifted by one, a move row each), `LadderSave`, `LadderJoin` (the member or a FULL guardian, at the bottom), `LadderLeave`,
  **`LadderChallengeCreate`** (1..RangeUp above, no live challenge, not safe; `ladder_challenged` to the side's adults),
  `LadderChallengeAnswer` (Prihvaćam with 1–3 times, or Odbijam = the ladder's rule for no answer), `LadderChallengePick`,
  `LadderChallengeWithdraw`, `LadderChallengeBookingSet`, **`LadderResultEnter` / `Confirm` / `Dispute`**, `LadderDisputeDecide` (stands
  / corrected / void), **`LadderResultFinish`** (THE ONE MOVE RULE), `LadderHandMove` (a reason), **`LadderDeadlinesRun`** (expired,
  lapsed, the 48 hours, the reminders, the drop; idempotent), `LadderGet`, `LaddersMine`, `LadderChallengeGet`, `LadderPlayerGet`,
  `LadderMovesList`, `ClubLaddersGet`, `LadderSidesOf`, `LadderTellFill`. Every writer: the access, then `ClubWriteCheck`, then
  `ClubFeatureCheck(…, 'ladder')`; what tells members, `ClubSendCheck`. `defaultData/demoLadder.sql` (TK Primjer's "Seniori - singl" of
  six -- Ivan, Marko, Tea, Petar, Boris, Nika -- and one withdrawn challenge, no live one) through `bin/seedDemo.sh`.
- **The API modules `ladder/` and `matchResults/`**: `ladderRules.ts` (the pure twins: the defaults and ranges, `ladderRefusal`,
  `placeSet`, `moveOnResult`, `dropBy`, `inRange`, `challengeRefusal`, `answerBy` / `playBy` / `safeUntil`, `timesRefusal`, `waitsFor`,
  `expiryOutcome`, `lapses`, `confirmsByTimeout`, `dropDue`), `matchResultRules.ts` (`scoreCheck`, `scoreText`, `parseSets`), the
  daily step **`ladder`** (07:00) and the hourly **`ladder-confirm`** (the 48 hours), the DTOs, the service and the controller: `GET
  /ladders/mine`, `GET /ladders/:id`, `POST /ladders/:id/join`, `GET /ladders/:id/moves`, `GET /ladder-players/:id`, `POST
  /ladder-players/:id/leave | move`, `POST /ladder/challenges`, `GET /ladder/challenges/:id`, `POST /ladder/challenges/:id/answer | pick
  | withdraw | booking | result | confirm | dispute | decide`, `GET|POST /clubs/:id/ladders`. Codes 42225–42229 and 118104–118125 (403:
  118106 not yours to act for, 118109 no such ladder, 118116 no such challenge). Audited `ladder.add | change | decide | move`. The
  alerts and pushes through `ClubsNotifyService`.
- **The app** (and its web build): **"Moje" › Izbornik › Rang-lista** (`screens/LadderScreen`, `/rang-lista/:id`): my ladders, the
  ladder with my place on top, **Koga možete izazvati** (and why not the others), my challenges with what each waits for, the order and
  a player's results, **Pridruži se** with the plain notice (the name, the place and the results are shown to the club's members on
  this ladder), Napusti rang-listu, Više › Pomaci, the board's **Pomakni ručno**; **a challenge's page** (`screens/ChallengeScreen`,
  `/izazov/:id`): **Prihvaćam** (up to three times) · **Odbijam**, Odaberite termin, **Rezerviraj teren** (task 70's booking with both
  players and the day filled in), **Upiši rezultat** (Kako je završilo?, the sets, the summary), **Potvrđujem** · **Ne slažem se**, the
  board's **Odluči**, Povuci izazov -- every question on the page; **"Klub" › Izbornik › Rang-liste** (`screens/KlubLadderScreen`, the
  president, the secretary, the coach to read): the disputes to decide, the ladders, **Nova rang-lista** one question per page. The
  seven alerts open the challenge or the ladder. The library's `ladderService.ts`; the rules in `utils/ladderView.ts`.
- **The console**: **Rang-liste** (`screens/club/LaddersScreen.tsx`, `/club/ladders`, `feature: 'ladder'`): Sporovi za odluku
  (Odluči: the result stands, a corrected result, or void, with a note), the ladders (Nova rang-lista / Uredi: the name, the sport, who
  may join, the rules, open or closed), a ladder's order with **Pomakni ručno** (a place and a reason) and its moves. The seven alert
  types in Obavijesti.
- **`api/bin/e2eTask73.sh`** (on a throwaway database only; it refuses without `SCRATCH_SEED`): the task's run on TK Primjer -- the
  ladder of six, the 5th (Boris) challenges the 3rd (Tea), who accepts with two times, a court booked from the challenge with both
  players, 6:4 6:3 entered and confirmed → Boris 3rd, Tea and Petar down one, every move logged, the safe days, a hand move audited, no
  conversation.

### Changed
- `CLUB_FEATURES`: `ladder` is built (`task` 0 in `clubRules.ts`, the library's twin and `ClubFeaturesFill`): on by default for a club
  with a racket sport.
- **`BookingCreate`'s one exception**: an accepted challenge's opponent may be the booking's player whatever the club's members list
  and the opponent's age say (any other member still 118073 / 118064).
- `UserDataExportGet` (`ladderPlaces`, `ladderChallenges`, `ladderResults`, `ladderMoves`, `laddersYouKept`) and `AdminUserErase` (the
  player becomes "Bivši korisnik" and comes off the places, the rest moving up; their live challenges void, a dispute's reason they
  wrote blanked); `api/docs/DATA-rights.md` names the six tables. `bin/checkMemberResponses.js` has the pools LadderID, PlayerID and
  ChallengeID. `common/database/exitStatus.ts` (the three 403s), `common/jobs` (the two jobs).
- The app: `alertTarget.ts` and `alertsView.ts` (the seven types), the menus' rows with `feature: 'ladder'` (`appTabs.ts`,
  `menuView.ts`), `webRoutes.ts`, `BookCourtScreen` takes a `challengeID` (the preset, then the booking tied to the challenge).
- **The rehearsal** (`api/bin/rehearsal.sh`, `docs/REHEARSAL.md`): a new **R27 "Rang-lista i izazovi"** -- the president's "Juniori do
  14" for U11, the grandmother sees none, the mother puts Luka on (1st), Filip's father Filip (2nd), Filip challenges Luka, both of
  Luka's parents told and not the grandmother, the mother accepts with two times, the grandmother refused, Filip's father books the
  court from the challenge, 6:4 6:3 entered and confirmed by the mother → Filip 1st, the moves logged, a hand move needs its reason and
  is audited, no conversation -- before "Na kraju", now R28.
- `ORDERTODO.md` › 64, `api/ORDERTODO.md`'s ladder, `api/docs/RUNBOOK-environments.md` (DB 25, the step).

### Tested
- api: `npm run build`; `pnpm test` **1160 of 1160** (83 suites), with the new `ladder.spec.ts` (17: the rules and the score, the
  defaults written once, every writer's role → `ClubWriteCheck` → feature, the one writer of the places, no ladder proc touching a
  conversation, the codes and the 403s, the transform = `tables/`, the step's instant, the erase and the export) and `ladder.db.spec.ts`
  (12, on a throwaway MySQL with the demo: **the range** against `inRange` for every pair, **the deadlines over two runs** (twice =
  once), **the safe days**, **the move rule on random ladders** against `placeSet`, `MatchScoreCheck` against `scoreCheck` on random
  scores, **a disputed result** decided, **the hand move audited**, **who sees a ladder**, **a minor's guardians acting** (never the
  helper) and the court with the opponent child, **no conversation**, an erased player); `bin/CheckErrorCodes.sh`,
  `CheckEraseCoverage.sh`, `CheckSensitiveProcs.sh`, `CheckDataRights.sh` (160 rows), `CheckS3UrlColumns.sh`, `CheckDbTimezones.sh` OK.
- `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/CheckMemberResponses.sh`: OK (187 member-facing GET routes,
  10 845 calls; the five ladder routes 99 calls); on a throwaway database `e2eTask73.sh` **36 of 36**.
- **The transform on a throwaway MySQL**: today's `tables/` without the ladder (the DB 24 schema, 154 tables and views), then
  `ver24_to_ver25.sql` twice = a fresh build of today's `tables/` (160; `mysqldump --no-data` the same).
- `RECORD=1 bash api/bin/rehearsal.sh`: **314 passed, 0 failed** (R27's 25 new), recorded in `docs/REHEARSAL.md` at DB version 25 (the
  contact-details check inside it OK).
- app: `npm test` **1258 of 1258** (the new `ladderView.test.ts`, 14: the copies against the API's own `ladderRules.ts` and
  `matchResultRules.ts` on random input, whom I may challenge and why not, what each challenge waits for, the actions per `my.Can*`, the
  booking's preset, the times, the bodies sent, every key in HR and EN, the alerts, the sources -- no chat import, no appAlert, each
  write once --; the pinned counts: 61 screens, 56 pushed, 57 members, the menus' rows, 45 alert types), `npm run typecheck`;
  `bin/CheckI18nKeys.sh --all`; srv `npm run typecheck`, `npm run build:dev` (no react-native in the bundle, `dist/.htaccess` there).
- **The fingerprint is unchanged**: iOS `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`, before and after (no native module).

## [0.0.2] — Task 72: private lessons with a coach (2026-12-21)

The fourth of the racket tasks (69–74): **a coach and 1–4 players on a court**, one lesson at a time or **as a pack**, with the money on
the member's account (task 71's charges: slip or cash, no card) and the safeguarding rules. `docs/PLAN.md` §4.19 (new), §4.17 step 6,
§6 (LessonCoach, LessonType, LessonPackOffer, LessonPack, LessonSlot, Lesson, LessonPlayer, LessonSettings), §7 and §11 (row 72
built). `docs/ACCOUNTANT-questions.md` question 21 now asks the same for lessons and packs.

### Added
- **DB version 24** (`api/mysql/transform/ver23_to_ver24.sql`, folded into `tables/` 29 and 286 and the new 325–333, and the
  `VersionDB` seed): **`LessonCoaches`** ("Daje privatne sate"), **`LessonTypes`** (a coach's or the club's: name, 15–240 min, 1–4
  players, price per player) and **`LessonPackOffers`** (up to five per type), **`LessonPacks`** (bought, used, valid until, its one
  charge), **`LessonSlots`** (the coach's free times, once or a weekly series, a court or none), **`Lessons`** (one per slot, the type's
  name, length, seats and price frozen) and **`LessonPlayers`** (for whom, by whom, the pack or the price, what it owes, its charge, late,
  Održan / Nije došao, the no-show fee's charge), **`LessonSettings`** (no row = the defaults), and the view **`LessonSlotsHolding`** (the
  open slots on a court). The alerts `lesson_booked` / `lesson_cancelled`, the sensitive-data log's context `lesson`. Guarded, run twice
  = nothing.
- **23 procs in `mysql/proc/Lessons/`**: `LessonCoachCheck`, **`LessonCoachMinorsOk`** (no ban, a clear current criminal-record check),
  `LessonSettingsRead`, **`LessonChargeMake`** (THE ONE INSERT of a lesson's, a pack's or a no-show's charge: IncomeType `training`, no
  plan, P3 from the courts' 9001–9999 through `CourtPlanNoNext`, the member's credit, its slip), `LessonPlayerBill`; the coach's
  `LessonTypeSave`, **`LessonSlotsOpen`** (the span cut into lessons, weekly up to 14 weeks, 200 at a time; a slot over a taken or
  closed court 118088, over the coach's own 118089; under the court's lock), `LessonSlotRemove`, `LessonsCoachGet`; the member's
  `LessonOptionsMine`, `LessonFreeGet`, **`LessonBook`** (the slot's row locked; my own record or my child's as a FULL guardian, never a
  helper, 118103; a minor only with a coach who may take minors, 118094 in neutral words; a pack used, or bought with the lesson),
  `LessonsMine`, `LessonGet`, **`LessonCancel`** (the member until the window, the coach and the board with a reason; the club's rule
  when late, staff only; a pack lesson back), **`LessonMark`** (Održan / Nije došao and back, once it started), `MedicalLessonStatus`
  (one logged look, context `lesson`); the board's `ClubLessonsGet`, `ClubLessonsList`, `ClubLessonHours`, `ClubLessonCoachSet`,
  `ClubLessonSettingsSave`, `LessonPackCancel`. Every writer asks its role, then `ClubWriteCheck`, then `ClubFeatureCheck(…,
  'lessons')`; what reaches a member asks `ClubSendCheck`. `defaultData/demoLessons.sql` (TK Primjer's Toni: his type and a pack, the
  club's pair lesson, Thursdays 10–12 without a court, Boris's lesson; bills after the lesson) through `bin/seedDemo.sh`.
- **The API module `lessons/`**: `lessonRules.ts` (the pure twins: `slotPieces`, `typeRefusal`, `settingsRefusal`, `isMinorOn`,
  `bookBill`, `cancelOwes`, `markOwes`, `packUsable`, the charge names, `hoursCsv`), the DTOs, the service and the controller: `GET
  /lessons/options`, `/lessons/mine`, `POST /lessons`, `GET /lessons/:id`, `POST /lessons/:id/cancel | mark`, `GET /lessons/:id/medical`,
  `GET /clubs/:id/lessons/free | me | list | hours | hours.csv`, `POST /clubs/:id/lessons/slots`, `POST /lesson-slots/:id/remove`,
  `POST|PUT /clubs/:id/lesson-types[/:TypeID]`, `GET /clubs/:id/lessons`, `PUT /clubs/:id/lesson-coaches | lesson-settings`, `POST
  /lesson-packs/:id/cancel`. Codes 42219–42224 and 118083–118103 (403: no such slot, lesson, pack, person for you). Audited
  `lessons.type-add | type-change | coach | settings | pack-cancel`. The alerts and pushes through `ClubsNotifyService`.
- **The app** (and its web build): **"Moje" › Izbornik › Privatni sati** (`screens/LessonsScreen`, `/privatni-sati`): my upcoming
  lessons and packs, **Rezerviraj sat** one question per page (Koji klub?, Kod koga?, Koji sat?, Za koga?, Kada?, Kako plaćate?; a
  question with one answer is skipped), the summary with the price or "Iz paketa, ostalo 4", then **Rezerviraj sat**; **a lesson's page**
  (`screens/LessonScreen`, `/privatni-sati/:id`): the facts, the players with the 🩺 dot for the coach and the board, **✓ Održan · ✗ Nije
  došao**, **Otkaži sat** asking on the page (with a reason for the coach and the board), **Poruka igraču i roditeljima**, the club's
  contact after the window; **"Klub" › Izbornik › Privatni sati** (`screens/KlubLessonsScreen`, the coaches): may I take minors and why
  not, my month, my free times and lessons, **Otvori termine** (Koji dan?, Od kada?, Do kada?, Koliko traje jedan sat?, Na kojem
  terenu?, Ponavlja se?, Do kada se ponavlja?, the summary with the count), my types (Nova vrsta sata, a page per question). The lessons
  in **Raspored** (🧑‍🏫 rows, by Za koga). The library's `lessonsService.ts`; the rules in `utils/lessonView.ts`.
- **The console**: **Privatni sati** (`screens/club/LessonsScreen.tsx`, `/club/lessons`, `feature: 'lessons'`): Treneri (Uključi /
  Isključi, Maloljetni igrači Da / Ne for the president and the secretary, free and upcoming), Vrste sati i paketi (a coach's or the
  club's, up to five packs), Naplata (the president and the treasurer), Satovi (a period, a coach, the players and marks, the CSV),
  Sati trenera (a month, **Preuzmi CSV** from the API: `services/lessonsFileService.ts`), Kupljeni paketi (Otkaži paket with a reason
  while none was used).
- **`api/bin/e2eTask72.sh`** (on a throwaway database only; it refuses without `SCRATCH_SEED`): the task's run on TK Primjer -- the
  president marks Toni, his type and pack of 5, Tuesdays 17–18 on Teren 3 for four weeks, Teren 3 then busy for everybody (118083), the
  mother refused for Mia while Toni has no check (118094, no reason named), the president records his check, she books from a new pack
  of 5 → 4 left, the pack's charge, the grandmother refused (118103), Održan → the pack shows 4, the medical look logged, the coach hours
  and the CSV.

### Changed
- `CLUB_FEATURES`: `lessons` is built (`task` 0 in `clubRules.ts`, the library's twin and `ClubFeaturesFill`): on by default for a club
  with a racket sport.
- **A slot on a court holds it**: `CourtBusyFill` reads the open slots on a court as the kind `lesson`, so `BookingDayGet`'s free times,
  the day's sheet and the console's Rezervacije show it, and `BookingCreate` refuses it (118083, after the event, the block and the
  booking, under the court's lock); `bookingRules.ts` `bookingRefusal` and the app's `bookingView.ts` say the same. `CourtChargeDrop`
  serves the lessons' charges too.
- `ConversationForMemberEnsure`: the lesson's message is the player's three-way conversation (the coach, a player 16+, every guardian).
  `UserDataExportGet` (the lessons and packs booked by or for me; as a coach my mark, free times, types and lessons) and `AdminUserErase`
  (the club's lessons stay with "Bivši korisnik"; the coach's name stays as the club's record; an erased coach's mark, future free times
  and types go); `api/docs/DATA-rights.md` names the nine tables and the view. `bin/checkMemberResponses.js` walks the new routes.
- The library: `feesService.ts` `chargeName` shows a pack's charge by its own name; `bookingsService.ts` `BusyKind` has `lesson`. The
  app: `useMedicalIcons({ lessonID })`, `ChatMemberButton`'s `title` and `testID`, the two alerts open the lesson (`alertTarget`), the
  menus' rows with `feature: 'lessons'` (`appTabs.ts`, `menuView.ts`), `webRoutes.ts`. The console: the alerts' two types,
  Rezervacije's lesson chip, the sensitive-data log's context `lesson`.
- **The rehearsal** (`api/bin/rehearsal.sh`, `docs/REHEARSAL.md`): a new **R26 "Privatni sati s trenerom"** -- the secretary marks Toni,
  his type and pack, Tuesdays on Teren 1 for four weeks, the court refused to Filip's father (118083), the grandmother refused
  (118103), the mother books for Luka from a new pack of 5 → 4 left, the pack's charge, Toni alerted, the lesson in the mother's
  Raspored and not the grandmother's, Održan, the pack shows 4, the coach hours -- before "Na kraju", now R27.
- `docs/ACCOUNTANT-questions.md` question 21, `ORDERTODO.md` › 63, `api/ORDERTODO.md`'s ladder, `api/docs/RUNBOOK-environments.md` (DB 24).

### Tested
- api: `npm run build`; `pnpm test` **1131 of 1131** (81 suites), with the new `lessons.spec.ts` (12: the task's free times, the type's
  and the settings' checks, minors, the money at booking / cancel / mark, the names and the CSV, the defaults and the limits written
  once, every writer's role → `ClubWriteCheck` → feature, a slot holding its court in `CourtBusyFill` and `BookingCreate`, ONE insert of
  a lesson's charge, the codes and the 403s, the transform = `tables/`, the erase and the export) and `lessons.db.spec.ts` (8, on a
  throwaway MySQL with the demo: who gives lessons, the coach's checks with a minor, a slot holding its court, a guardian yes and a
  helper never, packs, a single lesson's money, every guardian on a message, **the task's story**); `bin/CheckErrorCodes.sh`,
  `CheckEraseCoverage.sh` (88 handled, 6 kept, 0 gaps), `CheckSensitiveProcs.sh` (34 procs), `CheckDataRights.sh` (154 rows) OK.
- `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/CheckMemberResponses.sh`: OK (181 member-facing GET routes, 10 377
  calls); on the same throwaway database `e2eTask72.sh` **34 of 34**, `e2eTask70.sh` 24 of 24, `e2eTask71.sh` 54 of 54.
- **The transform on a throwaway MySQL**: today's `tables/` without the lessons (the DB 23 schema), then `ver23_to_ver24.sql` twice = a
  fresh build of today's `tables/` (149 tables and the views, `mysqldump --no-data` the same).
- `RECORD=1 bash api/bin/rehearsal.sh`: **289 passed, 0 failed** (259 s; R26's 17 new), recorded in `docs/REHEARSAL.md` at DB version 24
  (the contact-details check inside it OK).
- app: `npm test` **1244 of 1244** (the new `lessonView.test.ts`, 34: **`slotPieces`, `typeRefusal`, `packUsable` and `cancelOwes`
  against the API's own `lessonRules.ts` on 3 000 random asks each**, a lesson's court refused to a booking as the API refuses it, every
  code's sentence in HR and EN, the walk, the bodies sent, "iz paketa, ostalo 4", the page's cancel / mark / message rules, the coach's
  side, the sources; `bookingView.test.ts`'s random busy kinds include `lesson`; the pinned counts: 58 screens, 53 pushed, 54 members,
  the menus' rows), `npm run typecheck`; `bin/CheckI18nKeys.sh --all`; srv `npm run typecheck`, `npm run build:dev` (no react-native in
  the bundle, `dist/.htaccess` there).
- **The fingerprint is unchanged**: iOS `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`, before and after (no native module).

## [0.0.2] — Task 71: court prices on the member's account (2026-12-21)

The third of the racket tasks (69–74): **a booking can have a price**, and the price goes **on the member's account at the club**, paid
by its HUB-3A slip or in cash like a fee (no card payment: that is still later). With no price rule every booking stays free, as in
task 70. `docs/PLAN.md` §4.18 steps 11–16 (new), §4.3 step 1 (the income type `court`), §6 (Booking's price fields, CourtPriceRule,
CourtPriceSettings, Charge's income type), §7 (Phase 5: court prices built) and §11 (row 71 built). `docs/ACCOUNTANT-questions.md`
has a new section H (Najam terena, questions 23–28).

### Added
- **DB version 23** (`api/mysql/transform/ver22_to_ver23.sql`, folded into `tables/` 233 and 321 and the new 323–324, and the
  `VersionDB` seed): **`CourtPriceRules`** (all courts or one, the weekdays as bits, a half-hour window up to 24:00, an optional period,
  the member's, the guest's and the lights' price per hour in cents, a label), **`CourtPriceSettings`** (one row per club; no row = the
  defaults: a charge per booking, due in 8 days, a late cancel costs the whole price, no no-show fee, no overdue stop); `Bookings`
  gained `Priced`, `PriceCents`, `PriceGuest`, `PriceLines` (JSON, the parts as worked out), `BillCents` (what it owes now),
  `ChargeID`, `CancelLate`, `NoShowAt` / `NoShowByUserID` / `NoShowByName`, `FeeChargeID`; `Charges.IncomeType` gains **`court`** and
  `treasuryTypes.sql` its row (Najam terena, source `plan`). Guarded, run twice = nothing.
- **15 procs in `mysql/proc/CourtPrices/`**: **`CourtPriceFill`** (THE PRICE: the rules met by weekday, period and scope, cut at their
  edges, a court's own rule over the club's, the guest's price when a guest plays or the booking is for a typed name, lights only on a
  court with lights, cents rounded once), `CourtPriceSettingsRead`, `CourtPlanNoNext` (9001–9999 a booking's own; 9000 the month's),
  **`CourtChargeMake`** (THE ONE INSERT of a court charge: Kind `fee`, IncomeType `court`, the HR01 reference through `FeeReference`,
  `MemberCreditApply`, its slips through `SlipsMakeForCharge`), `CourtChargeDrop` (cancels, never deletes), `CourtBookingBill` (a
  booking's charge kept equal to `BillCents`), `CourtChargesRun` / `CourtChargesDaily` (the month's sum per member, under the club's
  lock, from `Clubs.ChargeRunDay`), `MemberOverdueGet` (the stop), `BookingNoShowSet`; the console's `ClubCourtPricesGet`,
  `ClubCourtPriceRuleSave` / `Delete`, `ClubCourtPriceSettingsSave`, `ClubCourtChargesRun`. Every writer asks `ClubWriteCheck` after its
  role check (the president or the treasurer) and `ClubFeatureCheck(…, 'courtPrices')`.
- **`courts/courtPriceRules.ts`** (the pure twins: `courtPrice`, `priceRuleRefusal`, `priceRuleClash`, `ruleWord`, `cancelBill`,
  `settingsRefusal`, `DEFAULT_PRICE_SETTINGS`, `COURT_PLAN_NO`), the DTOs, `common/errors/codedException.ts` (a coded refusal with
  params: 118078 names the rule it meets). Routes `GET|POST /clubs/:id/court-prices`, `PUT|DELETE /clubs/:id/court-prices/:RuleID`,
  `PUT /clubs/:id/court-price-settings`, `POST /clubs/:id/court-charges/run`, `POST /bookings/:id/no-show { On }`; `POST
  /bookings/:id/cancel` takes `Waive`. Codes 42216–42218 and 118077–118082 (403: 118081). Audited `courts.price-add | price-change |
  price-delete | price-settings | charges-run`.
- **The app** (and its web build): **Rezerviraj teren**'s summary shows **Cijena** (Besplatno, the amount, "cijena za goste"), **Plaćanje**
  (per booking with its due days, monthly, or at the club) and **Obračun** (the parts) before **Rezerviraj**; the done page says where the
  price went; the overdue stop's sentence ("Rezervacija nije moguća: dug u kašnjenju je …") instead of the times. **The booking's page**:
  the price, Terećenje / Mjesečno terećenje / Naknada za nedolazak with their states, Kasno otkazano; for staff **Nije došao** (asking
  "Nitko nije došao?") and, inside the cancel window, **"Otkazati kasno?"** with **Odustani · Otkaži bez naplate · Otkaži, član plaća …**.
  The library's `bookingsService.ts` has `courtPrice` (the twin) and the calls; `feesService.ts` `chargeName` (a court charge by its own
  name everywhere a charge is listed). The rules in `utils/bookingView.ts`.
- **The console**: **Tereni** › `CourtPricesPanel.tsx` (the president and the treasurer): **Cijene terena** (the rules, Dodaj cijenu /
  Uredi / Obriši, the fiscal notice where the tax profile asks for it), **Naplata terena** (the settings and what they mean), **Obračun
  terena** (what waits for the month's run, **Obračunaj terene**) and **Zaduženja za terene** (the last 100 with their reference and
  state). **Rezervacije** has a **Cijena** column (free, the amount, guest, owes, late, no-show, the charge's state). Članarine, Uplatnice,
  Dužnici and statements name a court charge by `chargeName`.
- **`api/bin/e2eTask71.sh`** (on a throwaway database only; it refuses without `SCRATCH_SEED`): TK Primjer's rules and the overlap
  (118078 "Dan"), a member with a guest 12 € (the app's twin over the day sheet agrees) with its reference and slip, in time = the charge
  goes, late = it stays (118066 to the member), a no-show's fee, monthly: last month's two bookings → one charge "Tereni, <mjesec>: 2 h"
  with its slip, twice = once, the overdue stop (118080), a deleted rule (118081).
- `api/docs/DATA-rights.md`: the two new tables. Export `bookingsNoShowByYou`; the erase clears `NoShowByUserID` (the name "Bivši korisnik").

### Changed
- `CLUB_FEATURES`: `courtPrices` is built (`task` 0 in `clubRules.ts`, the library's twin and `ClubFeaturesFill`): on by default for a
  club with a racket sport (no rule = free).
- `BookingCreate` works the price out through `CourtPriceFill` and freezes it on the booking (a later rule changes nothing), checks the
  overdue stop before its transaction (a member's own or a guardian's booking; staff never), and bills it per booking; `BookingCancel`
  drops the charge in time, keeps the club's part when late (staff only), or waives it; `BookingDayGet` answers `priceRules` and
  `mine[].OverdueCents` / `Stopped`; `BookingGet` the `charges` and `PriceLines`; `ClubBookingsList` and `ClubCourtsGet` the prices and
  `my.PricesOn` / `CanPrice`. The clash card's and the console's cancel of several always waive.
- `ClubFeePlanSave` stops at plan number 8999 (117604): 9000–9999 are the courts'. `chargeRun.worker` runs `CourtChargesDaily` after the
  fee run; `fees.service` passes the court charges' names.
- **The rehearsal** (`api/bin/rehearsal.sh`, `docs/REHEARSAL.md`): a new **R25 "Cijene terena na računu člana"** -- the treasurer's
  rules (the secretary refused), the overlap refused, the settings; the mother books Teren 1 with a guest for Luka → 12 € with its
  reference and slip, **paid by the next statement with no click** (a second camt.053), the treasury's entry Najam terena; the
  secretary's late cancel keeps the price, the mother may not cancel late -- before "Na kraju", now R26.
- `docs/ACCOUNTANT-questions.md` (section H), `ORDERTODO.md` › 62, `docs/GO-LIVE.md` A5 (the court rental in the accountant's answer).

### Tested
- api: `npm run build`; `pnpm test` **1111 of 1111** (79 suites), with the new `courtPrices.spec.ts` (13: the twin's cases -- 12 € with a
  guest, 8 € alone after 18:00, lights, a court's rule over the club's, the edges --, the refusals and the clash, the DTOs, every proc a
  file, every writer's `ClubWriteCheck`, ONE insert of a court charge, the order of `BookingCreate`'s checks, the 403s, the transform =
  `tables/`) and `courtPrices.db.spec.ts` (8, on a throwaway MySQL with the demo: **`CourtPriceFill` against `courtPrice` on random rules
  and asks**, the overlap refused, per-booking and monthly billing over two runs, cancel in time / late / waived, the no-show and its
  fee, the stop; fixed seeds); `bin/CheckErrorCodes.sh`, `CheckDataRights.sh` (145 rows), `CheckSensitiveProcs.sh`, `CheckS3UrlColumns.sh`,
  `CheckDbTimezones.sh` OK; `withScratchDb.sh -- CheckEraseCoverage.sh` OK (90 handled, 6 kept, 0 gaps).
- **The transform on a throwaway MySQL**: the DB 22 `tables/`, then `ver22_to_ver23.sql` twice = a fresh build of today's `tables/`.
- `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask71.sh`: **54 of 54**.
- `RECORD=1 bash api/bin/rehearsal.sh`: **272 passed, 0 failed** (217 s; R25's 19 new), recorded in `docs/REHEARSAL.md` at DB version 23 (the contact-details check
  inside it OK).
- app: `npm test` **1210 of 1210** (`bookingView.test.ts` now 32: **the library's `courtPrice` against the API's `courtPriceRules.ts` on
  3 000 random asks**, the summary's, the stop's, the money facts' and the late cancel's words), `npm run typecheck`;
  `bin/CheckI18nKeys.sh --all`; srv `npm run typecheck`, `npm run build:dev` (no react-native in the bundle, `dist/.htaccess` there).
- **The fingerprint is unchanged**: iOS `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`, before and after (no native module).

## [0.0.2] — Task 70: courts and the booking calendar (2026-12-21)

The second of the racket tasks (69–74): **members book a court**; no money yet (court prices are task 71). The features `courts`
and `booking` are on only for a club with a racket sport (§4.17). `docs/PLAN.md` §4.18 (new), §1.7 (court, booking), §2.3 (the
feature rows in Izbornik), §4.17 step 6, §6 (Place of kind court, CourtSection, CourtPeriod, CourtHours, CourtRules, CourtBlock,
Booking, BookingPlayer), §7 (Phase 5: booking by members built; the public link, card payment, the court-owner edition, lights
and doors still later) and §11 (tasks 70 and the plan's 53).

### Added
- **DB version 22** (`api/mysql/transform/ver21_to_ver22.sql`, folded into `tables/` 214, 29 and the new 316–322, and the
  `VersionDB` seed): `Places.Kind` gains **`court`** with `Surface` (clay, hard, grass, artificial, carpet, other), `Indoor`,
  `Lights`, `Bookable`; **`CourtSections`** (the sports a court serves), **`CourtPeriods`** + **`CourtHours`** (the hours per
  weekday in periods, the club's or one court's own), **`CourtRules`** (one row per club; no row = the defaults), **`CourtBlocks`**
  (one court or all, one-off or weekly until a date, with a reason), **`Bookings`** (the court, start and end in Zagreb's wall
  clock with the UTC start, who booked it, for whom -- a member's record or a typed name --, the source member / staff, the status,
  who cancelled, when and why) and **`BookingPlayers`** (up to three: a member or a guest's name); `Notifications.Type`
  `booking_cancelled`. Guarded, run twice = nothing.
- **21 procs in `mysql/proc/Courts/`**: the one places `CourtHoursFill` (a court's own period over the club's, the later-starting
  one), `CourtBlocksFill` (weekly blocks expanded), `CourtBusyFill` (events through `EventOccurrencesFill`, blocks, bookings),
  `CourtRulesRead`, `BookingMyMembersFill` (own and full; never a helper), `CourtBookingClashesSelect`; the console's
  `ClubCourtsGet`, `ClubCourtSave`, `ClubCourtRulesSave`, `ClubCourtPeriodSave` / `Delete`, `ClubCourtBlockAdd` (answers the
  bookings under the block), `CourtBlockRemove`, `ClubBookingsList`; the members' `BookingDayGet` (the day's sheet: "zauzeto"
  without names unless the club shows them, the staff every name), `BookingOptionsMine`, `BookingsMine` (Raspored, Početna),
  `BookingGet`, `BookingPlayersFind` (names only; members only where `Clubs.MembersSeeList`), **`BookingCreate`** (every check in
  `bookingRefusal`'s order, then **the court's row locked** (`SELECT … FOR UPDATE`) before the overlap is counted: never two
  bookings on one court at one time) and **`BookingCancel`** (the booker, the member or the guardian until the cancel window; staff
  any time with a reason, the booker and the member's own account told by an alert and a push, only in an active club). Every
  writer asks `ClubWriteCheck` after its role check; the court procs ask `ClubFeatureCheck(…, 'courts')`, the booking procs
  `'booking'`; cancelling asks no feature.
- **The API module `courts/`**: `bookingRules.ts` (the pure twins: `bookingRefusal`, `freeStarts`, `lengthChoices`, `courtHoursOn`,
  `expandBlocks`, `hoursProblem`, `rulesProblem`, `cancelOpen`, `DEFAULT_RULES`, `SURFACES`), the DTOs, the service and the
  controller. Routes `GET|POST /clubs/:id/courts`, `PUT /clubs/:id/courts/:PlaceID`, `GET /clubs/:id/courts/day`,
  `PUT /clubs/:id/court-rules`, `POST|PUT /clubs/:id/court-periods(/:id)`, `DELETE /court-periods/:id`, `POST /clubs/:id/court-blocks`,
  `DELETE /court-blocks/:id`, `GET|POST /clubs/:id/bookings`, `GET /clubs/:id/bookings/players`, `POST /clubs/:id/bookings/cancel`
  (the clash warning's cancel), `GET /bookings/mine | options | :id`, `POST /bookings/:id/cancel`. Codes 42210–42215 and
  118051–118076 (403: 118062, 118065, 118071).
- **The app** (and its web build): **"Moje" › ☰ › Rezerviraj teren** (`screens/BookCourtScreen`, `/rezervacija`, after Moji
  klubovi): Koji klub?, Za koga je teren?, Kada? (`DateStep byDay`, the free times per court as Rows), Koliko dugo?, Tko još
  igra?, the summary, **Rezerviraj**; **the booking's page** (`screens/BookingScreen`, `/rezervacija/:id`) with **Otkaži
  rezervaciju** until the window and the club's contact after it; the bookings in **Raspored** beside the events; Početna's
  tile **Teren danas** while a booking is today; the alert `booking_cancelled` opens the booking. **"Klub" › ☰ › Tereni**
  (`screens/KlubCourtsScreen`, `/klub/tereni`; the president, the treasurer, the secretary, a coach): the day's sheet per court,
  **Rezerviraj za nekoga**, cancel with a reason, **Dodaj blokadu**. The event form's clash card **`components/BookingClashes`**:
  the bookings under the saved event, Otkaži rezervacije with a reason. The rules in `utils/bookingView.ts`; the service
  `library/services/bookingsService.ts`.
- **The console**: **Tereni** (`screens/club/CourtsScreen.tsx`, `feature: 'courts'`: the courts, Radno vrijeme, Pravila
  rezervacija, Blokade with the clash card `bookingsUi.tsx`; the president and the secretary write, the treasurer adds blocks)
  and **Rezervacije** (`screens/club/BookingsScreen.tsx`, `feature: 'booking'`: a day grid, a week grid, the list with "Prikaži i
  otkazane", the CSV export, cancel with a reason). The first menu entries that name a feature.
- **Demo** (throwaway databases only: `mysql/defaultData/demoCourts.sql`, `bin/seedDemo.sh`): TK Primjer's Teren 1–3 (clay),
  the hours Zima / Ljeto, the U10 series on Teren 2 on weekdays 16–18, the board's block on Teren 3 on Mondays 07–09, Boris's
  booking the day after tomorrow 19–20 with a guest and Mia's tomorrow 17–18.
- **`api/bin/e2eTask70.sh`** (on a throwaway database only; it refuses without `SCRATCH_SEED`): an adult member books Teren 1
  tomorrow 18–19, the same hour refused to the next person (118058; off the grid 118053), U10's series takes its hours (118059),
  the coach's event over the bookings lists them, NK Primjer has no Tereni anywhere (118036).
- `api/docs/DATA-rights.md`: the seven new tables. The export `bookingsByYou`, `bookingsForYou`, `bookingsYouPlayIn`,
  `bookingsCancelledByYou`, `courtBlocksByYou`; the erase keeps the club's bookings and blocks (the names "Bivši korisnik", the ids
  cleared).

### Changed
- `CLUB_FEATURES`: `courts` and `booking` are built (`task` 0 in `clubRules.ts`, the library's twin and `ClubFeaturesFill`), so
  Moduli shows them on.
- `EventClashesSelect` also answers the bookings under an event at a court (`bookingClashes` on POST / PUT `/events`);
  `ClubPlaceSave` refuses a court (117019: courts are kept in Tereni), and the console's Mjesta panel leaves them out
  (`ClubPlace.Kind` may be `court`).
- Home: `BookingsMine` (today's, with `PersonID`) feeds Početna's tile (`homeRules.ts`, `homeService.ts`).
- The app's ☰: `MOJE_FIRST` has `bookCourt` after `clubs`, `KLUB_FIRST` `kCourts` after `kAttendance`; the menu and feature-gate
  tests compare the rows without the feature rows by default and check them with booking on.
- `bin/checkMemberResponses.js` (the contact-details check): TK Primjer's personas (`mama.servic`, `igrac.tk`, `trener.tk`: nine
  now), its slug, the pools `BookingID`, `PeriodID`, `BlockID`.
- **The rehearsal** (`api/bin/rehearsal.sh`, `docs/REHEARSAL.md`): a new **R24 "Tereni i rezervacije"** -- NK Proba has no Tereni,
  adds Tenis, a court, the hours, the rules; the mother books for Luka, Filip's father is refused the hour, the grandmother may not
  book, the father sees "zauzeto", the board the name; Raspored; the cancel window both ways; the coach's training over it lists
  it, the secretary cancels it with a reason, the mother is told; the training then holds the hour, a block refuses a booking --
  before "Na kraju", now R25 (the father was erased in R22).
- `api/bin/CheckMemberResponses.sh`'s header; `onboarding.spec.ts` (the places' enum and ClubPlaceSave's court refusal);
  `home.spec.ts` (today's bookings); `clubs.spec.ts`, `clubFeatures.spec.ts`, `sports.db.spec.ts` (task 0 for the two).

### Tested
- api: `npm run build`; `pnpm test` **1089 of 1089** (77 suites), with the new `courts.spec.ts` (18: the defaults, the ranges and
  the surfaces held to the SQL, `bookingRefusal` in `BookingCreate`'s order, the free starts, the hours, the blocks, the cancel
  window, the DTOs, every proc a file, every writer's `ClubWriteCheck`, the features, the lock before the count, the alert only
  through `ClubSendCheck`, the 403s, the clash, the transform) and `courts.db.spec.ts` (11, on a throwaway MySQL with the demo:
  the demo's courts; **an adult member books Teren 1 tomorrow 18–19, the next person is refused**; **parallel calls for one
  slot: exactly one wins**; the hours and periods against `courtHoursOn` for every court and 60 days; blocks from events and
  series, the coach's event over a booking, the board's block; **`BookingCreate` against `bookingRefusal` on 240 random asks**;
  the cancel window; who books for whom; the switch off; setup and paused; what a member sees); `bin/CheckErrorCodes.sh`,
  `CheckDataRights.sh` (143 rows), `CheckSensitiveProcs.sh`, `CheckS3UrlColumns.sh`, `CheckDbTimezones.sh` OK;
  `withScratchDb.sh -- CheckEraseCoverage.sh` OK (90 handled, 6 kept, 0 gaps); `withScratchDb.sh -- withLocalServers.sh --
  CheckMemberResponses.sh` OK (9 personas, 170 routes, 10 152 calls, no leak).
- **The transform on a throwaway MySQL**: HEAD's `tables/` (DB 20), then `ver20_to_ver21.sql`, then `ver21_to_ver22.sql` twice =
  a fresh build of today's `tables/` (every column, index and foreign key the same); an existing field kept its kind.
- `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh -- bash bin/e2eTask70.sh`: **24 of 24**.
- `RECORD=1 bash api/bin/rehearsal.sh`: **253 passed, 0 failed** (211 s; R24's 22 new), recorded in `docs/REHEARSAL.md` at DB version 22.
- app: `npm test` **1202 of 1202** (the new `bookingView.test.ts`: 24, its twin against the API's `bookingRules.ts` on 3 000
  random asks), `npm run typecheck`; `bin/CheckI18nKeys.sh --all`; srv `npm run typecheck`, `npm run build:dev` (no react-native
  in the bundle, `dist/.htaccess` there).
- **The fingerprint is unchanged**: iOS `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`, before and after (no native module).

## [0.0.2] — Task 69: the sports list, and what each sport switches on (2026-12-21)

The first of six tasks for racket clubs (69–74; the owner, 2026-12-21: Na Terenu for tennis clubs too, **the club's sport
decides what it is offered, per sport, from a list**). `docs/PLAN.md` §4.17 (new), §1.7, §2.5, §3.1 step 1, §4.11, §6, §7 and
§11 "Racket clubs (tasks 69–74)" (with the note that the plan's 28–62 are the plan's numbers, not the queue's).

### Added
- **DB version 21** (`api/mysql/transform/ver20_to_ver21.sql`, folded into `tables/` 199, 205, 314, 315 and the `VersionDB`
  seed): **`Sports`** (code = the folded Croatian name, hr and en names, kind team / racket / individual / other, the default
  medical months, the Pravilnik's class and whether it was confirmed, other names to match, order, active), seeded with 17
  sports between `SPORTS-SEED-BEGIN/END` (the classes read in the Pravilnik, NN 27/2026, Prilog I, in the comments: every one
  12 months; Futsal and Ostalo not confirmed); **`Sections.SportID`** (NOT NULL, FK RESTRICT; `Sport` kept as the name shown,
  the typed one for Ostalo); **`ClubFeatureSwitches`** (only a feature the president switched); **`ClubRequestSports`**. The
  transform maps today's sections by `foldText` (the code, the English name, the aliases; one per sport and club, an exact
  active one first) and puts anything else under Ostalo with its text; guarded, run twice = nothing.
- **Features**: `clubFeatures()`, `CLUB_FEATURES`, `SPORT_KINDS`, `sportDefaultMonths()` in `clubRules.ts`, the library's
  twin (`clubsService.ts`), the SQL twin `ClubFeaturesFill` (the list between `CLUB-FEATURES-BEGIN/END`), `ClubFeaturesGet`,
  `ClubFeatureCheck` (0 / 118035 / 118036 / 118037: for tasks 70–74's procs), `ClubFeatureSet` (the president only,
  `ClubWriteCheck`, audited `club.feature` with what it was). The list: `courts` and `booking` (task 70), `courtPrices` (71),
  `lessons` (72), `ladder` (73), `tournaments` (74), each offered by the racket kind; offered = an active section of such a
  kind, on = offered, built (task 0) and not switched off. `GET /clubs/:id` and `ClubsMine` carry them.
- Procs `Sports/`: `SportOfName` (a typed name to the list), `SportsPick` (a request's sports checked: 118031–118033),
  `SportsList`, `AdminSportsList`, `AdminSportSave` (our admin only; 118034, 118038, 118039). Routes `GET /clubs/sports`
  (the list and `CLUB_FEATURES`), `PUT /clubs/:id/features/:Feature`, `GET|POST /clubs/admin/sports`,
  `PUT /clubs/admin/sports/:SportID` (audited `sport.save`), `GET /clubs/admin/list?sport=`. Codes 42204–42209, 118031–118039.
- **The console**: **Postavke kluba › Sportovi** (a sport of the list, its kind, the months prefilled from it and editable
  1–24, Ostalo with its typed name) and **Moduli** (the offered features, each on by default, one line on what it does,
  "dolazi sa zadatkom N" while not built; the switch the president's); our admin's **Sportovi** (`/admin/sports`: the list,
  a new sport, names, kind, months, order, other names; the class and whether it was confirmed); **Koji sport?** in our admin's
  new club (`components/SportsPicker`, with the live line); the sports on Zahtjevi klubova (the list, the request, what they
  switch on, the sections the approval made), on Klubovi (a column and **a filter by sport**) and on the club's page; the
  audit's new actions. `MenuEntry.feature` and `MenuAccess.features`: an entry with a feature shows (and its guard lets in)
  only while it is on; none uses it yet.
- **The app** (and its web build): **Koji sport?** in Prijava kluba after Godina osnivanja (chosen rows, one or more, at most
  10; Ostalo opens a typed name; under it the live line, "Tenis: tereni i rezervacije, privatni sati, rang-lista i turniri";
  `utils/clubRequestView.ts`, its test holding the twin to the API's `clubRules.ts`); `MenuItemDef.feature` with
  `utils/featureGate.ts` (+ test): a ☰ row with a feature shows only while it is on for the active club ("Klub") or a club of
  the person ("Moje"), and App.tsx refuses its screen the same way; the sports in Moji klubovi in the reader's language.
- **The site**: `/k/<slug>` shows the sports in the reader's language (`ClubPublicPageGet` sends NameEn and Kind).
- **Demo** (throwaway databases only: `mysql/defaultData/demoTennis.sql`, `bin/seedDemo.sh`): **TK Primjer**, active, a Tenis
  section, the president Tea Tenisić and the coach Toni Reketić, two groups (Teniska škola U10, Odrasli), members, Lana Servić
  as Mia's guardian, Boris Lobić an adult player; NK Primjer's and KK Primjer's sections by sport; RK Uzorak's open request
  asks for Rukomet.
- `api/docs/DATA-rights.md`: `Sports`, `ClubFeatureSwitches`, `ClubRequestSports` (the request's sports in the asker's export).

### Changed
- `ClubSectionSave` takes a `SportID` (and the name for Ostalo); a typed `Sport` alone is still mapped to the list. One
  active section per sport and club stays the rule (117028, now "Taj sport ili taj naziv već je upisan za klub.").
- `ClubRequestCreate` stores the sports (`Sports` in the answer), **the approval makes one section per sport** with the
  default months (its answer's `sections`), `AdminClubCreate` takes `Sports` too, `AdminClubRequestGet` / `RequestsList`,
  `AdminClubsList`, `AdminClubDetail`, `ClubGet`, `ClubsMine`, `UserDataExportGet` carry the sports.
- srv's `ClubProvider` has `refresh()`: the club list re-read quietly, so Postavke kluba keeps its open forms after a sport or
  a module changes (the guard's spinner unmounted the screen).
- Every script and DB spec that inserts a section gives it a SportID (`e2eTask02`, `03`, `05`, `06`, `26`, `26ui`; eight
  `*.db.spec.ts`); `e2eTask07ui.sh` picks Tenis in the request and Odbojka in Postavke kluba, and **its old checklist check
  expects the optional lines tasks 10–12 built** (failing since then; 21 of 21 now).
- `api/bin/rehearsal.sh` and `docs/REHEARSAL.md`: R1 asks for Nogomet, our admin sees it, the approval makes the section; R3
  checks the section, an empty Moduli, 117028, 118036 and the months.

### Tested
- api: `npm run build`; `pnpm test` **1057 of 1057** (75 suites, 18 DB specs on throwaway MySQLs), with the new
  `clubFeatures.spec.ts` (13: the list, the SQL and library twins, every mix of kinds and switches, the seed against the
  task's list and the Pravilnik's classes, the transform's seed and fold against `foldText`, the DTOs, the route order) and
  `sports.db.spec.ts` (10: the seed; `ClubFeaturesFill` against `clubFeatures()` for 16 kind mixes × 64 switch sets;
  `ClubFeatureCheck` / `ClubFeatureSet`; TK and NK Primjer; `ClubSectionSave` with a sport, with Ostalo, 117028; a request
  with sports through approval; `AdminClubCreate`; `AdminSportSave`; THE TRANSFORM on raw sections, twice);
  `bin/CheckErrorCodes.sh`, `CheckEraseCoverage.sh`, `CheckDataRights.sh`, `CheckSensitiveProcs.sh` OK.
- `bash api/bin/rehearsal.sh`: **231 passed, 0 failed**.
- The local API on a throwaway MySQL (`withScratchDb.sh` + `withLocalServers.sh`, `PUSH_SEND=0 JOBS=0`): a Tenis request is
  stored and shown to our admin, the approval makes the Tenis section (12 months) and the new club is offered six features
  "dolazi sa zadatkom 70–74"; TK Primjer lists the six, the president switches one off and on, the coach is refused; NK
  Primjer lists none; Klubovi filtered by Tenis. `e2eTask07ui.sh` in headless Chrome on a throwaway MySQL: 21 of 21 (the
  request's live line "Tenis: tereni i rezervacije…", Odbojka with 24 months in Postavke kluba, Moduli seen in the shot).
- app: `npm test` **1178 of 1178**, `npm run typecheck`; `bin/CheckI18nKeys.sh --all`; srv `npm run typecheck`, `npm run
  build:dev` (no react-native in the bundle, `dist/.htaccess` there); the site `npm run typecheck`, `npm run build:dev`.
- **The fingerprint is unchanged**: iOS `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`, before and after (no native module).

## [0.0.1] — The first release (2026-12-18)

The first `HI:` commit: everything below, from the project's first files (2026-11-11) through tasks 02–68 and the
interactive sessions up to 2026-12-18, ships as 0.0.1: the API, the phone app and its web build, the console and the
site, one version in `APPVERSION.txt`. **Database version 20**: a new home builds it from `mysql/tables/`
(`api/ORDERTODO.md`), so no transform runs on a server. **The dev home** was set up and deployed on 2026-12-18
(`api/docs/RUNBOOK-environments.md` §0–§7 for dev: `api.dev`, `admin.dev`, `dev` and `app.dev.naterenu.app`); its
archives were packed before these changelogs were written, so the web app there shows the old 0.0.1 placeholder
under NOVOSTI until the next deploy. Prod is not set up yet (after the box's resize to `t3.medium`). **The phone
app**: the dev EAS project (`@staronauts-team/naterenu-app-dev`, its id in `app.config.js` › `EAS_PROJECTS.dev`) and
Na Terenu Dev's App Store Connect record (Apple ID `6848823202`: `eas.json` › `submit.development.ios.ascAppId`,
`iosStore.development` / `dev`) are in this tree before the first store build, so it carries EAS Update
(`require-eas-update.js development` passes; production still refuses, no prod project). The first iOS build to
TestFlight is made from this tree: **Na Terenu Dev 0.0.1 (3)**, EAS build `12eb99fb-c867-4819-8359-3e2c186ff8a7`
(2026-12-18, channel `development`, runtime `8cb621c300dca07715f681c3e1ed08e1e52fae06`, the same as this Mac's
`runtimeversion:resolve`), submitted to App Store Connect the same day. It was uploaded without git (`EAS_NO_VCS=1`,
`EAS_PROJECT_ROOT=app/src`: `PUBLISHNEWdev.md` A step 3), after a first try (`cf9bcfbc…`, buildNumber 2) had uploaded
`~/_mycode`'s repository instead and failed at once. Android waits (the owner, 2026-12-17). The changelogs:
the app's and the console's `changelog.json` 0.0.1 entries (written 2026-11-11 for tasks 03 and 05, "the schedule,
messages and fees come in the next versions") now describe everything 0.0.1 holds; `HRCHANGES.md`'s `Neobjavljeno`
is `Verzija 0.0.1` with a summary line on top. **No git repository yet**: `git init`, the commit `HI: 0.0.1` (with the
build number EAS writes into `app.json`) and the tags `v0.0.1` and `db-20` come after the build and the phone checks
(`ORDERTODO.md` step 9).

## [0.0.1] — 2026-12-18 (no task, an interactive session): the procedures load on the server's MySQL 8.4

- **The first dev deploy stopped at `saveProceduresInDB.sh`**: `ERROR 4089 … contains an invalid utf8mb3 character string` for
  `ConversationMuteSet` (🔕) and `MessageReactionSet` (👍😂). MySQL keeps a routine's definition in utf8mb3 and 8.4 refuses a
  4-byte character there; the server's 8.4 `mysql` client sends the comments inside a statement, while the Mac's 8.0.34 client
  strips them, so the tests, the rehearsal and `naTerenu_code` never saw it.
- The two comments say it in words ("MUTED FOR ME (the bell crossed out…", "A REACTION (thumbs up, heart, laughing face…"); the
  same words in the header comments of `tables/261_ConversationMembers.sql`, `tables/268_MessageReactions.sql` and
  `transform/ver12_to_ver13.sql` (no schema change: comments only).
- **New `api/src/common/database/sqlCharset.spec.ts`**: no character above U+FFFF in `mysql/proc/`, `tables/` or `transform/`
  (`defaultData/` may hold any). It fails on a planted emoji (tried). `DB_TESTS=0 npx jest`: 73 suites, 935 passed.
- Rule in `api/CLAUDE.md` ("Rules that hold everywhere").

## [0.0.1] — 2026-12-18 (no task, an interactive session): support@naterenu.app, mail into myMails

**The owner's choice: the two addresses are `info@naterenu.app` and `support@naterenu.app`** (not `podrska@`), both inboxes in
myMails, as staronaut.app's mail is.

### Changed
- **The API's mails reply to `support@naterenu.app`** (`mails.sendMailReplayTo` in `configEnv.code.ts`, `.dev.ts`, `.prod.ts`;
  it was `podrska@naterenu.app`). The config and mail specs pass (21 / 21). No database, app, console or site change.
- `api/docs/RUNBOOK-environments.md` **§2d (new)**: SES receiving for naterenu.app (the existing receipt rule `to-s3` of
  rule set `staronaut` takes the domain, the apex MX, the `mylife` configuration set) and myMails' `MAIL_DOMAINS` on the
  box, then the two inboxes in the app; §2b's production request names `support@`; round 2's check reads the rule and the
  MX. `docs/GO-LIVE.md` B1 (§0 checked: dev fits on the 2 GB box, resize before prod) and B3 (SES still in the sandbox,
  asked for once the site answers; the two inboxes).

---

## [0.0.1] — 2026-12-18 (no task, an interactive session): the web app builds again

**The owner chose (a) in `ORDERTODO.md` › *Waiting for you* › 37, item 3.** Since task 35 `scripts/postWebExport.js`
refused every web build of the app ("the development bundle talks to the production API"): `environment/configEnv.ts` asked
`profileOf(appEnv)` for the profile, and a call is not folded in an export, so every bundle (web and iOS) carried all three
configs and their hosts. The app still picked the right API when it ran; only the check refused the build, so the first deploy
would have needed `SKIP_APPWEB=1`. JavaScript only: no API, database (still version 20), console or site change.

### Changed
- **`configEnv.ts` compares `EXPO_PUBLIC_APP_ENV` to the names as literals again** (`'production' || 'prod'`,
  `'development' || 'dev'`, anything else coding), with the same log lines. Expo inlines the variable, so an export folds the
  comparisons and keeps only its own config. `localApi.ts`' `profileOf` stays the tested rule (app.config.js' variants); its
  comments say configEnv.ts is held to it.
- **`environment/__tests__/configEnv.test.ts`**: "configEnv.ts asks profileOf and nothing else" became "configEnv.ts compares
  EXPO_PUBLIC_APP_ENV to profileOf's own names, word for word". It reads both files and holds the two lists equal per config,
  anything else to the code config, no `profileOf` call, no NODE_ENV. Tried: a dropped `'dev'` and a `profileOf` call each
  fail it (configEnv.ts put back byte for byte). `npm test` 1166 / 1166, typecheck clean.

### Checked
- `build:web`, `build:dev:web`, `build:prod:web` pass `postWebExport.js`. Each bundle has its own `api.` / `app.` / `admin.`
  hosts and none of the others'. The coding bundle has only `configEnvCode` and the local API on 5190.
- `EXPO_PUBLIC_APP_ENV=development npx expo export --platform ios` (the TestFlight build's JavaScript): `api.dev.naterenu.app`
  and `app.dev.naterenu.app`, no prod host, no `configEnvCode`.
- `DRY_RUN=1 bash api/bin/exportVersionToAWSgen.sh` packs all four archives (API, console, site, the app's web build),
  exit 0; nothing uploaded. The archives and the four `dist/` folders were then deleted (none was there before).
- The fingerprint (dev) is unchanged: iOS `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`. It goes into the first store build.
- `ORDERTODO.md` *Waiting for you* § 37 item 3 (decided and done) and § 42 item 3; `app/CLAUDE.md` "The web app" and the
  Tests table; `UPUTE.md` §6.

---

## [0.0.1] — 2026-12-17 (no task, an interactive session): Na Terenu Dev at Apple

**The owner set up the iOS side of Na Terenu Dev** (between 2026-12-11 and 2026-12-17): `eas credentials:configure-build
-p ios -e development` registered `com.staronaut.naterenu.dev` at Apple (Push Notifications on) with the team's
distribution certificate (serial `62838B14…`, the one weAndMe, tempoLab, eventDrawMe and gFactorScore use) and a new
provisioning profile; the push key is the team's `JD98M396U4` (eventDrawMe's dev app has it too); the App Store Connect
record "Na Terenu Dev", SKU `naterenu-dev`, Apple ID **6848823202**. A first try took the `coding` profile (Enter on eas-cli's
profile question) and registered `com.staronaut.naterenu.code` at Apple, harmless. Nothing built, uploaded or published.

### Changed
- **`eas.json` `submit.development.ios.ascAppId` 6848823202** and **`app.config.js` `iosStore.development` / `.dev`
  `iosAppId` '6848823202'** (strings, as gFactorScore's), before the first store build as the fingerprint requires.
  `eas config --profile development --platform ios` accepts the file; the dev config's `extra.store` carries the id,
  production's and coding's stay empty; `npm test` 1166 / 1166, typecheck clean.
- **The fingerprint** (dev): iOS `5853144a…` → `8cb621c300dca07715f681c3e1ed08e1e52fae06`, Android `d88606a4…` →
  `41cf9a0ba52dc5af4ff10b8b4695f858d9c00318`. No store build exists.
- `PUBLISHNEWdev.md` C step 6, `ORDERTODO.md` *Waiting for you* § 7 item 2 and § 35 item 3, `docs/GO-LIVE.md` A14.

---

## [0.0.1] — 2026-12-11 (no task, an interactive session): the dev EAS project

**The owner made the dev EAS project** with `EXPO_PUBLIC_APP_ENV=development npx eas init` (eas-cli 23.2.0):
`@staronauts-team/naterenu-app-dev`, id `26e5f2cd-5118-4d58-a712-b71909c8e452`. eas-cli could not write it into the dynamic
config, as expected (`PUBLISHNEWdev.md` C step 2), and left `app.json` as it was. Nothing was built, uploaded or published; no
database change (still version 20), no package, no screen. The prod project does not exist yet.

### Changed
- **`app.config.js` `EAS_PROJECTS.dev.projectId`** is that id: the `development` variant (and `coding`, which belongs to the dev
  project) gets `extra.eas.projectId`; `development` alone gets updates on, `https://u.expo.dev/26e5f2cd-…` and the `fingerprint`
  runtime. Checked (`PUBLISHNEWdev.md` C step 5): `require-eas-update.js development` passes and `production` still refuses; the
  resolved configs (development on, production and coding off, production with no project id); `prebuild:dev --no-install` writes
  `EXUpdatesURL`, `file:fingerprint` and `ERROR_RECOVERY_ONLY` into `Expo.plist` and the same meta-data into the Android
  manifest (the generated `ios/` and `android/` deleted after); `npm test` 1166 / 1166, `npm run typecheck` clean.
- **The fingerprint**, now resolvable for dev (`EXPO_PUBLIC_APP_ENV=development npx expo-updates runtimeversion:resolve`): iOS
  `5853144a51a133b3b5f474191ff991b2b1ee6759`, Android `d88606a42704ebe72e067416f4d88c812e9e329b`. No store build exists.
- The state lines that said no EAS project exists: `CLAUDE.md`, `ORDERTODO.md` (*Where it stands*, *Waiting for you* § 30),
  `PUBLISHNEWdev.md` (the top, B *Which builds get it*), `docs/GO-LIVE.md` A14, `app.config.js`' two comments.

---

## [0.0.1] — 2026-12-09 (no task, an interactive session): the domain `naterenu.app`, the Xcode 27 build image, the Apple Team ID, `.gitignore`

**A new build, not an update** (nothing is built yet, so nothing is cut off): `eas.json` and the app links' hosts are in the fingerprint.
`EXPO_PUBLIC_APP_ENV=development npx fingerprint fingerprint:generate`: iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9` →
`276834e9e85334c656777ad9d871b2913011bbc8`, Android `b19032172fd182872f59a78ca4450affcb839f87` → `6a2dc081bce6fd62f11a601699ca8cc5a586a36a`.
No database change (still version 20), no package, no screen.

### Changed
- **The domain is `naterenu.app`** (the owner registered it at Namecheap on 2026-12-09 and gave it a Route 53 zone; checked from the
  Mac: the `.app` registry's four name servers = the zone's, and the zone answers). It replaces the placeholder `naterenu.hr` in every
  host and address, the shape unchanged: `api.`, `app.`, `admin.`, the site on the apex with `www`, the `dev.` set; `noreply@`, `podrska@`,
  `info@naterenu.app`. In: `api/src/configs/hosts.ts` and `configEnv.{code,dev,prod}.ts` (CORS, the cookie domain, mailed links), the
  app's, the console's and the site's `configEnv.*.ts`, `appLinks.js` (associatedDomains `applinks:app.dev.naterenu.app` /
  `app.naterenu.app`, the Android intent filters), the deploy scripts' host patterns (`WEB_HOST_RE`, `APPWEB_HOST_RE`, `SRV_HOST_RE`),
  the `.htaccess` comments, `site.ts` / `settingsView.ts` / `helpView.ts` `CONTACT_EMAIL`, the specs and tests that carry a host
  (`claims.spec`, `slips.spec`, `mailLog.spec`, `xhrRequest.test`, `appLinks.test`, `clubsView.test`, `helpView.test`), and the
  documents (`docs/PLAN.md` §1.5, §8 **decision 15**, §9 question 8, §10 step 1; `docs/GO-LIVE.md` A1, A8, A9, A14, B2, D;
  `RUNBOOK-environments.md` §1 marked done; `ORDERTODO.md`, `api/ORDERTODO.md`, `PUBLISHNEWdev.md`, `UPUTE.md`, `docs/REHEARSAL.md`, the
  DPA draft, the `CLAUDE.md` files). `.app` is on the HSTS preload list: https only, which every host already was. The entries below
  and `tasks/done/` keep `naterenu.hr` as their history.
- **The iOS store profiles pin the build image** `macos-tahoe-26.6-xcode-27.2` (`eas.json` `development` / `production` › `ios`; still the
  newest Xcode 27 image on docs.expo.dev/build-reference/infrastructure that day): the parked draft `ios-build-with-xcode-27-sdk` done
  (`tasks/done/68-…`), `BUILD-SCHEMA.md` §6. eas-cli's own reader (`@expo/eas-json`) gives it for both, none for `coding`; the scene
  plugin `./plugins/withSceneLifecycle` is in every variant's resolved config. Drop it with Expo SDK 58 (`app/CLAUDE.md`).
- **The Apple Team ID NXRVYNS26A** (the paid team, `MIGRATION-PLAN.md` D1) in `app/src/naTerenuWeb/appLinks.json` (it was
  `TEAMID_PLACEHOLDER`: the site's dev export's `apple-app-site-association` now says `NXRVYNS26A.com.staronaut.naterenu.dev`) and in
  `eas.json` `submit.<profile>.ios.appleTeamId` (eas-cli accepts it). The notes that called NXRVYNS26A the *free* Personal Team are
  corrected (`app.config.js`, `appLinks.js`, `app/CLAUDE.md`, `UPUTE.md` §1 and "Ako build ne prođe"); the cable build's push stays
  opt-in (`PUSH=1`), as before. The Android SHA-256 fingerprints are still placeholders (the first Android store build).
- **`.gitignore`** (top level) also keeps out `tasks/.stop` (the runner's stop switch) and, anywhere, `*.key`,
  `google-service-account*.json`, `*.jks`, `*.keystore`, `*.mobileprovision` (the app's own `.gitignore` already had those for its
  folder). A dry listing (a throwaway git directory in the scratchpad, `--work-tree` this folder; nothing created here) of what a
  first `git add -A` takes: 2 288 files, 19.6 MB, no `.env`, key, log, upload, dump, `node_modules` or build output.

### Checks
- App: `npm test` 1166 / 1166, `npm run typecheck` clean, `bin/CheckI18nKeys.sh --all`, `bin/CheckLegalVersions.sh`. API: `pnpm test`
  72 suites, 1030 / 1030. `SKIP_APPWEB=1 DRY_RUN=1 bash api/bin/exportVersionToAWSgen.sh`: the API, the console and the site built and
  packed, nothing uploaded, no `naterenu.hr` in any archive; archives deleted. `bash api/bin/rehearsal.sh`: 224 passed, 2 failed --
  R13.6 and R13.8, the date-dependent pair (the fee run looks ten days ahead to a due day on the 15th: they fail before about the 12th
  of a month), not this change.

### Found, not fixed
- **The app's web export still stops in `postWebExport.js`** ("the development bundle talks to the production API"): open since task
  35, `ORDERTODO.md` *Waiting for you* › 37 item 3, the owner's choice between (a) and (b) there. Every domain trips it (all three
  configs are in every bundle), so it blocks the first deploy of the web app.

## [0.0.1] — Task 66: one-hand layout, step 21 of 21: tidying (the unreachable placeholder screens, ScreenHeader's kinds nothing drew, the old shared sheets and their dead styles, unused exports, thirteen texts nothing names), R4 in the code (every literal size left listed with its reason; the chat's error line a 44 pt target), §3 and Appendix A walked through in the code (all 333 items and 92 rows have a home, shown to the same people: `docs/LAYOUT-ONE-HAND.md` Appendix B), who sees what checked once more, and the texts outside the app (the help, `UPUTE.md`, `docs/REHEARSAL.md`, `docs/PLAN.md` §2.3 / §4.8 / decision 14, `docs/GO-LIVE.md`, `app/CLAUDE.md`) (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, and no line of an
`api/bin/e2eTask*ui.sh` script: no testID moved). No package and nothing the fingerprint hashes changed, so it can go out as an update.
Nothing a user sees changes but the chat's error line (Fixed). `docs/LAYOUT-ONE-HAND.md` §5 step 10, §7.3, §7.4, Appendix B. **Who sees
what is unchanged**: the code removed was unreachable or unused; `utils/__tests__/menuView.test.ts` (every role and mix against the rows
of 2026-12-08) and `settingsView.test.ts` pass unchanged; the ☰ role lists (`navigation/appTabs.ts`) are untouched; the walk-through
(Appendix B) found no item missing and no audience changed (the three content changes it lists are §7.1's decisions, tasks 57 and 64).
**The logged reads are as before**: the only staff reads of medical data are `hooks/useMedicalIcons` (on opening and a pull: the roster,
Termin's list, the sheet), `useMemberMedical` (once per opening, kept) and Liječničke svjedodžbe (opening, a filter, a pull, the return
from a member's page, none from Što je ovo? / the help); no `realtime.on` handler, timer, `AppState` or focus calls any of them (read
again for this step); the app reads no criminal-record data but the person's own (`backgroundService.mine`, not logged). The chat's
rules: no file of theirs changed but the error line's height.

### Added
- **`__tests__/sizesLeft.test.ts`** (5 tests; R4 in the code): every number written as a `fontSize`, `height`, `minHeight`, `maxHeight`,
  `width`, `minWidth` or `maxWidth` in `screens/` and `components/` outside the blocks is listed with its reason -- the chat thread's
  reading text (task 54's sizes, none under 12.5 pt, scaled by the Size), the pictures (the chat's photos and thumbnails and their "+N",
  the medical dot, the roster's glyphs, the scanner's frame, the app's icon), the frame's titles and words (`frame.test.ts` holds them),
  the ready bar's 44 pt floor --; a new one fails until it is a block's size or says why there; no text under 12.5 pt and no height
  under 44 pt but a picture's or the ‹ drawing; the old sheets and placeholders gone; the chat's error line a target.
- **`docs/LAYOUT-ONE-HAND.md` Appendix B**: the walk-through, read from the code: the findings, the 92 rows of §3 and the 333 items of
  Appendix A, each with where it is now (the app's Croatian path), who sees it and the code that draws it.
- `screens/MessagesScreen/styles.ts` says, on top, why its sizes stay (the thread's reading text, the photos).

### Changed
- **The placeholders went** (unreachable since task 25: `TAB_PLACEHOLDERS` was empty, no ☰ row had `tasks`): `screens/SoonScreen`,
  `screens/SoonTabScreen`, `components/ComingSoon`, the `soon` member of `NavScreen`, `TAB_PLACEHOLDERS`, `MenuItemDef.tasks` (a row's
  `screen` is required now; `menuScreen(item)` is `item.screen`), `menuView`'s "Uskoro · zadatak N" value and the texts `app:soon`,
  `app:placeholder.soon`, `app:placeholder.soonTask`. **`renderTabScreen` lost its `default`** and says what it returns
  (`React.ReactElement | null`), as `renderNavScreen` since task 45: a tab with no case is a type error.
- **`components/ScreenHeader`: the glyph (`icon`) is its one right-hand kind.** Tasks 48–65 moved every other action to its page (R5);
  the filled + (`add`), `save`, ⚙️ (`settings`) and the word pill (`text`, with `WORD_MIN_SCALE`, `wordPill`, `wordText`, the + drawing
  and Save's styles) were drawn by nothing, and went. ⓘ on a conversation (`chat-info`) is unchanged; Back (`header-back`) too.
- **The old sheets went**: `screens/ChildrenScreen/styles.ts` (Moja djeca's old card sheet, which the board's screens shared until tasks
  59–63; no file imported it since task 59 moved Moja djeca to `pageStyles.ts`), `stylesheets/screenStyles.ts` (`makeScreenStyles`, the
  placeholders' last user). **Dead styles**: `MessagesScreen/styles.ts` 29 (the lock card, the old forms' card, section title, field
  label, input, the emoji field, chips, primary and secondary buttons, `disabled`, the photo buttons, the old poll stepper
  `stepper*` and `whenSummary`, the info card, `cardMeta`), `components/ClubInvites/styles.ts` 2 (`noteBox`, `noteText`),
  `components/MySignupRequests/styles.ts` 2 (`group`, `heading`).
- **Unused exports went**: `utils/medical.ts` `rosterMedical` (the roster's dot went to `utils/rosterView.ts` in task 52), `utils/fees.ts`
  `FEE_STATE_KEY` (`feesView`'s `FEE_STATE_WORD` and `rosterView`'s `FEE_WORD_KEY` say the same), `utils/medicalView.ts`
  `statusWordKey`, `utils/clubRequestView.ts` `TAX_STEPS`, `utils/signupSteps.ts` `toggled`.
- **Texts nothing names went** (HR and EN): `app:header.add`, `app:header.settings` (ScreenHeader's + and ⚙️), `app:consents.showText`,
  `.hideText` (Privole's old link, task 58), `app:events.opponent`, `.seriesLine` (the old event card), `app:attendance.chipMarked`
  (Danas' old chip, task 50), `app:chat.reactionCount` (reactions as text since task 54), `app:chat.autoGuardian` (task 55's row words),
  `app:klubToday.obligations` (Danas' tile says `klubMenu.duties`), and the help's `headerAction` ("Pomoć": the ❓ says `menu.headerHelp`).
  The shared `translation` set and `errorcode` are untouched.
- **The help articles** (HR, EN; `app/src/assets/i18n/help/`), checked step by step against the app: Moja djeca's withdrawal of a waiting
  invitation names its place and its question ("… poziv pod Pozivi koji čekaju › Povuci, pa na pitanje „Povući poziv?” još jednom
  Povuci"), the child's own account is a row ("Vlastiti račun djeteta › Pozovi dijete na vlastiti račun"); Način Klub's "Prekidač
  „Klub”" is "Pločicu „Klub: …”" (task 48's tile); Izvanmrežni način says the question turning it on asks (task 65). The rest (Dodaj
  dijete, Dodaj odraslu osobu, the mode tile's rows, Obrišite svoj račun's steps, where each article starts) was right.
- **`UPUTE.md`**: "Put do postavki" says Izbornik → Postavke (or ⚙️), Postavke › Prikaz › Veličina → Koliko veliko? (Manja · Srednja ·
  Veća), O aplikaciji / Verzija / Novosti and Jezik's page as built; 43 older checks the steps made wrong were corrected in place (12)
  or got "(od zadatka NN: …)" (31) -- Više for the paperwork rows, Uplatnica for "Plati", the tiles, titles out of capitals, the
  bottom buttons, the pages that ask --, including the "Prije prvog izdanja" walk-through. §6 "Zadatak 66".
- **`docs/REHEARSAL.md`**: the board's Croatian script (R0–R24) says what to tap now (a legend on top: ☰ = Izbornik, Više, the bottom
  button, one question per screen); the app's steps changed where the app did (R1 Prijava kluba under Više with Potraži / Točno / Pošalji zahtjev, R8 the
  invitations and the code's walk, R9 Privole on the member's page, R11 "Sve je podmireno.", R12 Naplati gotovinu, R13 the roster's
  words, R14 Danas › ＋ Novi termin with the reason switched on, Zašto ne dolazi?, Tko dolazi, Otkaži termin, ✓ Svi prisutni then ✗ Nema,
  R15 the chat's paths, R17 the words beside 🩺, R20 Odluke under Više, R21 Početna's tiles); the console's steps stay.
- **`docs/PLAN.md`**: §2.3 describes the one-hand navigation (the page's shape, both modes' first screens -- Početna's and Danas' tiles --,
  Izbornik with the account and mode tiles, the first-level rows and Više per role in a table, Postavke › Prikaz › Veličina, pushed pages
  one question per screen, Što je ovo?); §4.8 the sheet from Danas' Evidencija tile and ✓ Svi prisutni at the bottom; §4.10 and §4.15
  the new paths; **§8 decision 14 says the redesign is built** (tasks 46–66, not yet checked on the phone); §11 task 28's checkout from
  the Uplatnica. **`docs/GO-LIVE.md`** F1 / F2: the Uplatnica for "Plati", Danas' Evidencija tile.
- **`app/CLAUDE.md`** describes the app as it is: the tree, Navigation (no placeholders, both render functions without `default`, the
  test's counts), the frame's ScreenHeader, "What keeps a size of its own", the Tests table (1166, `sizesLeft`), and the older feature
  sections where the redesign made them untrue.
- Tests changed with it: `navigationProps` (52 screens, 47 pushed, 48 members; `renderTabScreen` one case per tab and no `default`),
  `frame` (Back the one pill; the ‹ the one drawing; no word kind), `accessibility` A6 (the glyph the one kind; 4 tests → 3), `updateRun`
  (the six footers), `menuView` (a row's `screen`), `tone` (seven sheets with `linkColor`), `helpView` (no `headerAction`).

### Fixed
- **The chat's error line** under the thread (a send or a read that failed; a tap hides it) was a target of its 13 pt line (about 17 pt): now
  at least the round button's height (44 · 44 · 52), the text as it was (R4: no target under 44 pt).

### Tested
- How it ships: **JavaScript only**. Na Terenu Code takes it from Metro (`npm run start` and a reload); with the EAS projects it goes
  over the air (`npm run update:dev -- "…"`, `PUBLISHNEWdev.md` B). No new build.
- **The six fingerprints are the same before the first edit and after the last** (this Mac's LAN address was 192.168.18.24 both
  times, so coding's are the same too): coding ios `1c6b41fa0d7b4681713e83b1eea4e40a458e9a36`, android
  `7ee04154ea02d773814b63fa5ff84cdf948554ee`; development ios `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, android
  `b19032172fd182872f59a78ca4450affcb839f87`; production ios `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, android
  `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`. (Coding's at 192.168.18.31 are task 65's `8edf7654…` / `5d0b2f45…`.)
- The checks (`docs/LAYOUT-ONE-HAND.md` §7.3), before the first edit → after the last: `npm test` **1162 → 1166**, `# fail 0`;
  `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 379 modules; task 65's 1 383 less the
  four files that went); `npm run build:web` exports (849 → 845 modules) and `postWebExport.js` stops **exactly where it stopped
  before**, at the open host check ("the coding bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item
  3), nowhere else; **the rehearsal 224 / 226** (R13.6 and R13.8, the reminders that fail before the 12th of a month: today
  is the 9th; as in task 65, nothing of this step).
- **The UI scripts**, each on its own throwaway MySQL (`PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh
  <its servers> -- bash bin/<script>`; `--metro` for `e2eTask05`, `--app --site` with `SITE=http://localhost:4974` for `e2eTask06`,
  `--app --srv --site` for 07ui, 11ui and 13ui, `--app --srv` for the rest), before the first edit → after the last:
  | script | before | after |
  |---|---|---|
  | `e2eTask05` (Metro) | 35/35 | 35/35 |
  | `e2eTask07ui` | 20/21 | 20/21 |
  | `e2eTask11ui` | 23/23 | 23/23 |
  | `e2eTask12ui` | 15/15 | 15/15 |
  | `e2eTask13ui` | 10/10 | 10/10 |
  | `e2eTask14ui` | 7/8 | 8/8 |
  | `e2eTask15ui` | 9/9 | 8/9, then 8/9, 9/9, 8/9 |
  | `e2eTask16ui` | 12/12 | 12/12 |
  | `e2eTask17ui` | 9/10 | 9/10 |
  | `e2eTask18ui` | 15/15 | 15/15 |
  | `e2eTask19ui` | 8/8 | 8/8 |
  | `e2eTask20ui` | 10/10 | 10/10 |
  | `e2eTask21ui` | 11/11 | 11/11 |
  | `e2eTask22ui` | 9/9 | 9/9 |
  | `e2eTask24ui` | 10/10 | 10/10 |
  | `e2eTask25ui` | 11/11 | 11/11 |
  | `e2eTask06` | 34/35 | 33/35, then 34/35 |
  | **all** | **248 / 252** | **247 / 252** (the re-runs: as before) |

  The failures, none from this step (no screen a script drives changed): **`e2eTask07ui`** 1, its console checklist check expects task
  07's checklist (task 45 found it); **`e2eTask17ui`** 1, today's training shows from 15:00 and the runs were before it (task 45);
  **`e2eTask06`** 1, `noindex` (the stopped web build writes no `robots.txt`; tasks 47, 60, 61); the date-dependent `e2eTask12ui` passed
  (the 9th, within the 1st–15th). Three are **timing races in a script's check**, each passing on another run: **`e2eTask14ui`**
  (before) the console's member card counted 2 payment rows right after the cash entry (the next check, Uplate, sees all 3);
  **`e2eTask15ui`** (after) checks Dužnici' stop tile right after the debtor rows appear, while the screen reads the stop with a second
  request after the rows (as since task 62): the script's own screenshot a moment later shows "PODSJETNICI NE IDU · Stari izvadak", and
  one of four runs on the final build passed it, and the screen is the same file as before; **`e2eTask06`** (after) the sign-up path's check of "Moji zahtjevi" on the sent page right
  after sending (the list is read after the send; the re-run passed it). No script line changed (no testID moved; the rule lets this
  step change only those).
- **Looked at in the web build** (`app/bin/webShot.mjs` on two throwaway MySQLs, `withScratchDb.sh -- withLocalServers.sh --metro`; 71 shots):
  every demo account the task names (`mama.horvat@`, `baka.horvat@`, `dino.maric@`, `trener1@`, `predsjednik@`, `tajnik@`,
  `blagajnik@`) once through the four "Moje" tabs, and the four club roles through the four "Klub" tabs (Danas, Grupe, Poruke,
  Izbornik), at 393 pt, light, Srednja, HR; then **dark** (the mother's Početna, Izbornik and Raspored, the president's Danas and Menu),
  **Veća** (the mother, after Postavke › Prikaz › Veličina › Veća: Početna, Izbornik, Raspored), **Manja** (the president: Danas,
  Izbornik, Grupe), **EN** (Postavke › Jezik › English, then the mother's Home, Schedule, Messages, Menu and the president's Today,
  Groups, Menu) and **1 280 pt** (the centred 600 pt column, light and dark, HR and EN). Every tab drew its page; nothing cut at Veća;
  each role's Izbornik has the menu test's rows (the mode tile "Klub: NK Primjer" in "Moje", Natrag u Moje and Otvori konzolu for the
  board in "Klub"). The first English shots came out Croatian: after the sign-in the account's own language wins, so the pass
  switched it on Postavke › Jezik first.
- Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql` again; it still lists 524 procedures.
- Not checked here: a phone (`UPUTE.md` §6 "Zadatak 66", and the phone checks of tasks 46–65): the edge swipe and Android's back,
  VoiceOver, the largest iOS text size with Veća, the keyboard, push.

## [0.0.1] — Task 65: one-hand layout, step 20 of 21: Postavke (the account a tile, every row a Row in the same sections and order, the push, the clubs' and the offline switches as switch rows that go back and say a failed save, Jezik with Choice buttons, Dopuštenja with each state in words and no dead button on the web, Vaši podaci as Facts, every question on the page -- offline on, the export, clearing the app's data now saying the unsent attendance, the deletion and its withdrawal --, Odjava a danger row, Što je ovo? with the offline article), Obriši račun one question per screen (what happens with the export asking first, why you leave, OBRIŠI, "Obrisati račun?"; the same request; an open request with Povuci zahtjev asking), O aplikaciji (rows, the legal pages and contact ↗, Ponovno pokreni za ažuriranje the bottom button while a fix waits), Novosti ("Ova verzija" in words) (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, and no line of
an `api/bin/e2eTask*ui.sh` script: the one this step names, `e2eTask05`, drives ☰'s `menu-settings` only, which stayed). No package and
nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build was looked at in
headless Chrome on a throwaway MySQL. `docs/LAYOUT-ONE-HAND.md` §2 "Postavke, O aplikaciji, Obriši račun", §3's Postavke and Obriši
račun lines, §6 question 24, §7.1 found 2 and 4, Appendix A.32 (items 296–309) and A.33 (310–313), §7.4. **Who sees what is
unchanged**: Postavke for everyone signed in; Obavijesti (push, sounds) only with `pushAvailable()`; Pošalji mi moje podatke and Obriši
račun not offline; our admin's account its text only on Obriši račun; O aplikaciji's updates only where they are on (none today);
`utils/__tests__/settingsView.test.ts` keeps every old row in exactly one place for a guardian, a player, a coach and a board member,
online, offline and without push. No screen of this step reads medical or criminal-record data. **What is sent is today's**: the
settings' four fields, the font size, each club's switch, the export, the deletion request (`requestDeletion(deleteReason)`: the reason
trimmed, or none) and its withdrawal, the same calls as before; clearing the app's data is the same `clearAllAppData({ keepAuth: true })`.

### Added
- **`utils/settingsView.ts`, task 65's part** (pure, tested in `utils/__tests__/settingsView.test.ts`, 71 tests now): `SettingsLevel`
  and `settingsBack` / `settingsPush` (the pages and questions over Postavke), `afterDeletionRequest`, `afterWithdraw`, `deletePage`
  (the open request, our admin's text, or the steps, in the sheet's order), `openRequestOf`, `deleteWordOk`, `DELETE_STEPS`,
  `DELETE_WHAT_KEYS`, `DELETE_WHAT_IS`, **`unsentTaps`** (THE SIGN-OUT QUESTION'S COUNT: `pendingCount` of every sheet in the outbox,
  as App.tsx's `unsentAttendance`) and `clearDataBody`, `offlineLine`, `permissionLines` (the web: "Ne koristi se" twice, no button),
  `languageChoices`, `YOUR_DATA_KEYS`, `SETTINGS_WHAT_IS_ARTICLE`, `afterSwitchSave`, `inSentence`.
- `screens/AboutScreen/UpdatesRow.tsx`: `useRestartWaiting()` and **`UpdatesRestart`** (Ponovno pokreni za ažuriranje as the About
  page's BottomButton; with the ready bar, still the only callers of `restart()`).
- testIDs: `settings-screen`, `settings-help`, `settings-language` (`-page`, `-hr`, `-en`), `settings-push`, `settings-sounds`,
  `settings-alerts-error`, `settings-permissions` (`settings-permissions-page`, `settings-perm-<notifications|camera>`, `settings-perms`,
  `settings-phone-settings`), `settings-offline` (`-ask`, `-ok`, `-no`), `settings-your-data` (`-page`, `-<text>`, `-write`),
  `settings-export-ask` / `-ok` / `-no`, `settings-clear-data` (`settings-clear-ask` / `-ok` / `-no`), `settings-delete-account`,
  `settings-delete-page`, `settings-delete-pending`, `settings-delete-blocked`, `settings-delete-export`, `settings-delete-next`,
  `settings-delete-reason-page`, `settings-delete-reason`, `settings-delete-reason-next`, `settings-delete-word-page`,
  `settings-delete-word`, `settings-delete-request`, `settings-delete-ask` / `-ok` / `-no`, `settings-delete-withdraw`,
  `settings-withdraw-ask` / `-ok` / `-no`, `settings-delete-what-is`, `settings-what-is`, `settings-announcements-failed`,
  `settings-announcements-error`, `about-screen`, `whatsnew-screen`. Kept: `settings-account-card` (`settings-account-<…>`),
  `settings-section-<…>`, `settings-theme-<…>`, `settings-size`, `settings-profile`, `settings-consents`, `settings-export`,
  `settings-logout`, `settings-about`, `settings-whatsnew`, `settings-ann-push|email-<club>`, `settings-announcements`,
  `settings-version`, `settings-update-running`, `settings-update-check`, `settings-update-restart`, `about-<…>`, `about-contact`,
  `changelog-<key>`.
- Texts (HR, EN): `settings.{clearDataUnsent,saveFailed,deleteWhatQuestion,deleteWithdrawAsk,deleteWithdrawAskBody}`,
  `ann.prefs.failed`.

### Changed
- **Postavke** (`screens/SettingsScreen`, A 296–307): the title "Postavke" (it was "POSTAVKE"); on a `Page`; **the account card a
  `Tile`** as Izbornik's (the photo or the initial, "PROFIL", the name, the e-mail; Klub / Uloge i u drugim klubovima / Član kluba /
  Djeca / Pratnja in its slot, each when it has something; → Profil); **every row a `Row`** (a card of its own, 56 pt, a gap apart;
  they were 46 pt rows touching in cards), in the same sections and order under the same titles (the help's paths); Jezik aplikacije
  · "Hrvatski" → **Jezik** (Hrvatski · English as `Choice`s, HR / EN their line; a tap saves and goes back, as before); Prikaz as
  task 46 left it; **Push obavijesti, Zvukovi upozorenja, Obavijesti klubova' two per club and Izvanmrežni način as switch rows**
  (the whole row, "Uključeno / Isključeno"; system switches of 31 pt); Obavijesti klubova' note at the Size setting's size (an inline
  13 pt); **Dopuštenja** → its page: "Dopuštenja" and the lead as the answer, on a phone Obavijesti and Kamera as rows with their
  hint and their state in words (↗ to the phone's settings) and **Otvori postavke telefona** at the bottom, **on the web both "Ne
  koristi se" and no button**; Izvanmrežni način's second line says since when and the warning while on (the red notice under the
  switch); **Vaši podaci** → its page: the answer, the five texts as cards to read, Pišite nam an external row; Privole and
  Pošalji mi moje podatke rows; **Obriši račun** a danger row with its › and "Zatraženo — dovršava se do …"; **Odjava a danger row**
  (a 48.7 pt outlined button), its question App.tsx's DialogScreen as before; O aplikaciji Na Terenu and Novosti rows; **Što je
  ovo?** at the end with the offline card's "Kako: Koristite aplikaciju bez mreže" (it was a HelpLink under the card).
- **Every question on the page** (`Ask`, today's alerts' words): turning offline mode on (Odustani · Prijeđi na izvanmrežno; off at
  once, as before), Pošalji mi moje podatke (Odustani · Pošalji; "Šaljemo" stays an alert that only reports, a failure is said on the
  page), Obriši podatke aplikacije (Odustani · Obriši), the deletion (Odustani · Zatraži brisanje). Their bars name the section
  (Privatnost, Račun, Izvanmrežni način, Obriši račun).
- **Obriši račun** (A 308–309) **one question per screen**: **Što se događa?** (the lead, the four lines, Želite li najprije kopiju?
  with Pošalji mi moje podatke, Što je ovo? with "Ostajete prijavljeni, …" and "Kako: Obrišite svoj račun", **Dalje**) → **Zašto
  odlazite? (neobavezno)** (typed, 500 at most, **Dalje**) → **Upišite OBRIŠI za potvrdu** (**Zatraži brisanje računa**, danger, off
  until the word) → **"Obrisati račun?"**; the request is today's (`requestDeletion(deleteReason)`); then the open request's page.
  An open request: **"Brisanje je zatraženo"** in the warn tone with its dates and **Povuci zahtjev** at the bottom; our admin's account
  its text only, as before. Back, the edge swipe, Android's back, Esc and VoiceOver's Z go back one step.
- **O aplikaciji** (`screens/AboutScreen`, A 310–312): "O aplikaciji" (it was "O APLIKACIJI"), on a `Page`: Verzija a row (the number,
  which code runs under it, → Novosti), Provjeri ažuriranja a row with its status as the second line (also "Ažuriranje je preuzeto."
  while a fix waits), **Ponovno pokreni za ažuriranje the page's bottom button while a fix waits**, greyed with today's words above it
  while the restart is held (it was the row in the check's place); the legal pages and Pišite nam · info@naterenu.hr as rows ↗;
  "Na Terenu 0.0.1" at the foot. Nothing of the updates on the web, as before.
- **Novosti** (`WhatsNewScreen`, A 313): "Novosti" (it was "NOVOSTI"), on a `Page`; each entry a card to read, **"Ova verzija" in
  words** at 13 pt (a 10 pt pill), the date, the lines; the sizes follow Veličina.
- `components/ClubAnnouncementPrefs` on Rows (see Fixed); `screens/SettingsScreen/styles.ts` (shared by About and Novosti) rewritten
  on `FONTS` with no literal size (its 12–13 pt hints and labels went).
- **The help article "Obrišite svoj račun"** (HR, EN): "Otvorite Postavke › Račun › Obriši račun." stays; "Po želji navedite razlog,
  upišite OBRIŠI i dodirnite Zatraži brisanje računa." became the steps as built (Što se događa → Dalje, Zašto odlazite → Dalje,
  OBRIŠI → Zatraži brisanje računa, „Obrisati račun?” → Zatraži brisanje), and the last step names Povuci zahtjev, which asks.
- Vaši podaci' "Ispravak": "Ime i telefon mijenjate u Profil › Ime i prezime i Profil › Telefon." (it said "Profil › Uredi", which
  went with task 64).
- **`components/HelpLink` went** (its last two links are Što je ovo? rows); `__tests__/frame.test.ts` holds that no file names it,
  `stores/__tests__/navigationProps.test.ts` that every `<WhatIsRow` gets `onOpenWhatIs` and `onOpenHelp`. App.tsx hands Postavke
  `onOpenWhatIs`.

### Fixed
- **The push and the club switches stayed flipped after a refused save** and were undone silently at the next sign-in: now a failed
  save puts the switch back and says "Nije spremljeno. Pokušajte ponovno." (or the API's words).
- **Obavijesti klubova drew nothing after a failed read**: now a row says so and tries again.
- **Dopuštenja' "Otvori postavke telefona" did nothing on the web**: gone there, and both permissions say "Ne koristi se".
- **Obriši podatke aplikacije did not say that unsent attendance taps go** (§7.1 found 2): its question now says "Na ovom uređaju čeka
  neposlana evidencija dolazaka (n): brisanjem se gubi." with the sign-out question's count.
- **Pošalji mi moje podatke on the deletion's page sent at once, and Povuci zahtjev withdrew at once** (§7.1 found 2): both ask.
- The open request's sentence read "Zatražili ste 9. prosinca 2026.. Račun …" (the Croatian date's own dot and the sentence's): one dot.

### Tested
- How it ships: **JavaScript only**. Na Terenu Code takes it from Metro (`npm run start` and a reload); with the EAS projects it goes
  over the air (`npm run update:dev -- "…"`, `PUBLISHNEWdev.md` B). No new build.
- **The six fingerprints are the same before the first edit and after the last**: coding ios `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`,
  android `5d0b2f45edd455fcc218a67f38bfb77b96040285`; development ios `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, android
  `b19032172fd182872f59a78ca4450affcb839f87`; production ios `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, android
  `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`. **This Mac's LAN address moved during the task** (192.168.18.31 before and after the
  main edits, 192.168.18.24 at the very end), and coding's fingerprint follows it (`extra.devApiHost`, as task 44 found): at .24 coding
  reads ios `1c6b41fa…`, android `7ee04154…`; with `DEV_API_HOST=192.168.18.31` it reads exactly the two hashes above.
- The checks (`docs/LAYOUT-ONE-HAND.md` §7.3), before the first edit → after the last: `npm test` **1138 → 1162**, `# fail 0`;
  `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 383 modules); `npm run build:web`
  exports (852 → 849 modules: HelpLink went) and `postWebExport.js` stops **exactly where it stopped before**, at the open host check
  ("the coding bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), nowhere else; **the rehearsal
  224 / 226** (R13.6 and R13.8, the reminders that fail before the 12th of a month: today is the 9th; nothing of this step); the UI
  script on throwaway MySQLs (`withScratchDb.sh -- withLocalServers.sh --metro …`, `PUSH_SEND=0 JOBS=0`, both times): **`e2eTask05`
  35 → 35**.
- **Looked at in the web build** (`app/bin/webShot.mjs` on throwaway MySQLs, about 75 shots in five runs): as **`mama.horvat@`**
  Postavke top to bottom, Jezik, Dopuštenja (the web's lines, no button), Vaši podaci, the offline question and Postavke with offline
  on, the export's question (from Privatnost and from Obriši račun's first page), the clear-data question, Postavke' and Obriši
  račun's Što je ovo?, Obriši račun's three steps (the word gate off and on), "Obrisati račun?", the open request's page, Postavke
  with "Zatraženo — …", Povuci zahtjev's question and "Zahtjev povučen", O aplikaciji, Novosti; light and dark; Manja, Srednja, Veća;
  HR and EN; 393 and 1 280 pt (and 1 280 dark, EN, Veća); as **`trener1@`** Postavke offline (no export, no Obriši račun) and **the
  clear-data question with one unsent attendance item** ("Na ovom uređaju čeka neposlana evidencija dolazaka (1): brisanjem se gubi.";
  the sheet opened, the throwaway API stopped, ✓ Svi prisutni tapped: the web keeps no Danas offline to reach the sheet through offline
  mode). They caught three things, fixed: Vaši podaci' long texts squeezed in `Facts` (now cards to read), the asking pages' bars
  cutting "Pošalji mi moje p…" / "Obriši podatke a…" (now the section's name), and the open request's "2026.." (one dot).
- Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql` again; it still lists 524 procedures.
- Not checked here: a phone (`UPUTE.md` §6 "Zadatak 65"): **the push rows** (Push obavijesti, Zvukovi upozorenja: only a build with
  push shows them, and none exists yet; the tests hold who sees them), Dopuštenja' rows and button opening the phone's settings, a
  failed switch save with the phone offline, the keyboard on the deletion's pages, the swipe and Android's back through the steps,
  VoiceOver, the largest iOS text size, the restart's button with a real fix waiting (updates are off in every build today).

## [0.0.1] — Task 64: one-hand layout, step 19 of 21: Profil (the answer, the photo a tile to its page with Odustani and Ukloni fotografiju asking, Facts with Jezik in words, Ime i prezime and Telefon rows each to its question with Spremi, Promijeni lozinku, Više › Prijavljeni uređaji with each device's question and Odjavi sve ostale uređaje at the bottom, the notice in its tone), Obavijesti (each alert a row with "Novo" in words to the alert's page with Otvori for every kind the push opens -- one table, `utils/alertTarget.ts` --, Označi kao pročitano and Više › Obriši asking; Označi sve pročitanim at the bottom; the swipe a shortcut; a failed read said and the badge left), Pomoć (a 50 pt search with a 44 pt ✕, the articles as rows with "Pročitano", numbered steps, Pogledajte i rows, Ne · Da as Choice buttons) (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, and no line of
an `api/bin/e2eTask*ui.sh` script: the one that reads these screens, `e2eTask15ui`, reads Obavijesti' text, which stayed). No package and
nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build was looked at in
headless Chrome on a throwaway MySQL. `docs/LAYOUT-ONE-HAND.md` §2 "Profil, Obavijesti, Pomoć", §3's lines, §6 question 24, §7.1 found 1,
2, 3, 4, 8 and 9, Appendix A.34 (items 314–316), A.35 (317–321), A.36 (322–329), §7.4. **Who sees what is unchanged**: the three screens
for everyone signed in (Pomoć offline too), the sessions not offline, the edits and the photo off offline and before the profile is read,
Promijeni lozinku off offline; what Otvori opens is the screen the push opened for the same alert (the screen and the API decide who
sees it; Liječničke svjedodžbe reads and logs as when opened from Izbornik). No screen of this step reads medical or criminal-record
data. **What is sent is today's**: each Spremi sends the old Uredi form's body (the other answer as it was prefilled), the password, the
photo, the device sign-outs, read / read-all / delete as before.

### Added
- **`utils/alertTarget.ts`** (pure, `utils/__tests__/alertTarget.test.ts`, 6 tests): **where an alert opens, one table** -- App.tsx's
  push handler moved here kind by kind; `AlertTarget` = a stack entry to push or a conversation to open. App.tsx's `onPushOpened` and the
  new `openAlertTarget` (AppContent) read it, and Obavijesti' Otvori through `onOpenAlertTarget`.
- **`utils/alertsView.ts`** (pure, `utils/__tests__/alertsView.test.ts`, 15 tests): the kinds' words, the age, a row ("Novo" in words),
  the list's states, the unread count from a read list only, Označi sve pročitanim's reason, the alert's page's answer, the list after a
  read / read-all / delete, the levels, the swipe's widths.
- **`utils/profileView.ts`** (pure, `utils/__tests__/profileView.test.ts`, 20 tests): the answer, the photo's tile, value and rows,
  Jezik in words, the facts, my roles per club, the Telefon row's value, who may edit, **what each Spremi sends** (the old form's body),
  the old checks, the notice's tone, the devices (names, lines, this one a fact, the others rows, the Više row's states), the levels.
- **`utils/helpView.ts`** (pure, `utils/__tests__/helpView.test.ts`, 8 tests): the search (moved), its line, an article's row
  ("Pročitano", "Počnite na: …"), the numbered steps, Pogledajte i, the feedback's state, the mail, Što je ovo?.
- testIDs: `alerts-screen`, `alert-row-<id>`, `alert-swipe-read-<id>`, `alert-swipe-delete-<id>`, `alert-page-<id>`, `alert-answer`,
  `alert-text`, `alert-open`, `alert-mark-read`, `alert-delete`, `alert-delete-ask`, `-ok`, `-no`, `alerts-read-all`, `alerts-error`,
  `alerts-empty`; `profile-screen`, `profile-answer`, `profile-photo`, `profile-notice`, `profile-facts`, `profile-fact-email|since|
  account|language`, `profile-clubs`, `profile-club-<id>`, `profile-clubs-none`, `profile-name-row`, `profile-phone-row`,
  `profile-password-row`, `profile-offline`, `profile-devices-row`, `profile-what-is`, `profile-photo-page`, `profile-photo-take|choose|
  remove`, `profile-photo-notice`, `profile-photo-cancel`, `profile-photo-remove-ask`, `-ok`, `-no`, `profile-name-page`, `profile-name`,
  `profile-surname`, `profile-name-save`, `profile-name-error`, `profile-phone-page`, `profile-phone`, `profile-phone-kept`,
  `profile-phone-save`, `profile-phone-error`, `profile-password-page`, `profile-password-current|new|again`, `profile-password-save`,
  `profile-password-error`, `profile-devices-page`, `profile-devices-error`, `profile-device-this`, `profile-device-<id>`,
  `profile-device-ask`, `-ok`, `-no`, `profile-devices-others`, `profile-others-ask`, `-ok`, `-no`; `help-screen`, `help-search`,
  `help-search-clear`, `help-search-line`, `help-group-<g>`, `help-article-<id>`, `help-what-is`, `help-page-<id>`, `help-article-title`, `help-steps`,
  `help-tips`, `help-see-also-<id>`, `help-feedback-no|yes`, `help-feedback-thanks`, `help-feedback-sorry`, `help-feedback-email`
  (none of the three screens had testIDs).
- Texts (HR, EN): `alerts.{alertTitle,unread,open,markRead,delete,deleteAsk,deleteAskBody,deleteFailed,allRead,loadFailed}`,
  `profile.{nameRow,phoneNone,phoneKept,photoRemoveAsk,photoRemoveAskBody,devicesRow,devicesFailed}`.

### Changed
- **Obavijesti** (`screens/AlertsScreen`, A 317–321): the title "Obavijesti" (it was "OBAVIJESTI"); a `Page` with pull (the list stays
  while it reads; it was swapped for the spinner); **each alert a `Row`**: the kind, the message, the age as before, **"Novo" under the
  age and the title bold while unread** (a blue 8 pt dot); **a row opens the alert's page**: the kind with "Novo" / "Pročitano" and the
  date as the answer, the whole text, **Otvori** at the bottom for every kind the push opens (marking it read, as the tap did), **Označi
  kao pročitano** while unread, **Više › Obriši** asking on the page ("Obrisati obavijest?" · Odustani · Obriši); **Označi sve
  pročitanim** the page's bottom button (it was the top bar's words), off with nothing unread with "Sve obavijesti su pročitane."; the
  swipe to the left stays a shortcut (R13): Pročitano at once, Obriši to the same question; its two buttons a row high and 1.5 rows wide
  with 13 pt words (72 × 44 with 11 pt), shown only while the row is moved (at rest their red showed at the row's round corners);
  the slide reads Reduce Motion. The alert's date has the month in words ("9. prosinca 2026. u 09:54", "December 9, 2026 at 09:54 AM"). AppContent hands one `onOpenAlertTarget` in place of nine `onOpenX`.
- **Profil** (`screens/ProfileScreen`, A 322–329): the title "Profil"; the Uredi pill and its level went: **the photo a `Tile`**
  ("Fotografija profila", "Promijenite fotografiju" / "Dodajte fotografiju", the picture; busy while uploading) → **its page** (📷
  Fotografirajte, 🖼 Odaberite iz fotografija, Ukloni fotografiju with a photo → asking on the page, **Odustani** at the bottom); the name
  and the children as the answer; **`Facts`** E-pošta (selectable), Član od, Broj računa, **Jezik "Hrvatski" / "English"** (Postavke ›
  Jezik's names); Moje uloge u klubovima as `Facts` per club or the old sentence; **Ime i prezime** and **Telefon** rows (the number as
  the row's value, "Nije upisan" without one), each its page with **Spremi** at the bottom; **Promijeni lozinku** a row → its page (the
  three fields, the hint, Spremi); **Više › Prijavljeni uređaji (n)** → its page (the hint as the answer's line, this device a fact, each
  other a row → **its question**: the device, when it signed in, "Odjaviti ovaj uređaj? Morat će se ponovno prijaviti.", Odustani ·
  Odjavi; **Odjavi sve ostale uređaje** at the bottom with two or more → its question); "E-pošta se ne mijenja: …" in Što je ovo?; the
  fields 50 pt, labels 15 pt (40.7 pt and 12 pt).
- **Pomoć** (`screens/HelpScreen`, A 314–316): the title "Pomoć" (`help.title` was "Kako"; the headers drew "KAKO"), in the bar over an
  article too, and **the article's title the page's heading** (`help-article-title`; in the bar it was upper case and a long one was cut); **the search a 50 pt field with a 44 pt ✕** (38.8 and 36.8 pt); the groups' headings and **the
  articles as `Row`s** (the icon, the title, the summary, "Pročitano" in words in the good tone, "Počnite na: Izbornik" under them: a
  10 pt chip and a lone ✓); the lead and the offline note in Što je ovo?; an article: the summary, **KORACI as numbered text** (12 pt
  badges), DOBRO JE ZNATI, **Pogledajte i as `Row`s** (42.8 pt, 6 apart), **Je li ovo pomoglo? Ne · Da as `Choice half`** (40.8 pt),
  then the thanks, or the sorry with **Pišite nam o ovom članku** an external row (the same mail).
- App.tsx: `onPushOpened` is `alertTarget` + `openAlertTarget` (the table moved, unchanged); Profil and Pomoć get `onOpenWhatIs` /
  `onOpenHelp`.
- **`components/ListRow` went** (task 47's row for the screens not rebuilt yet): after this step no file used it (§7.3 "Old code");
  `__tests__/frame.test.ts` holds that no file names it now, in place of its heights; `stores/__tests__/navigationProps.test.ts` reaches
  every component without it; `utils/__tests__/tone.test.ts`' count of `linkColor` users 11 → 9 (ListRow's and Profil's photo link).
- Texts removed with what showed them: `alerts.actionDelete` ("Izbriši": the swipe says Obriši, as the page), `profile.{edit,titleEdit,
  editSectionPersonal,sectionContact,sectionAccount,titleChangePassword}`. Changed: `alerts.title`, `profile.title` (mixed case, as the
  Izbornik rows), `help.title` ("Pomoć" / "Help").

### Fixed
- **Obavijesti: a failed read said "Još nema obavijesti." and set the 🔔's and Izbornik's count to 0** (§7.1, 4): a "Pokušajte
  ponovno" row, and the count is set only from a list that was read.
- **Obavijesti: three kinds the push opens could not be opened from the list** (§7.1, 9): club_request_refused (Prijava kluba),
  medical_digest (Liječničke svjedodžbe), coach_proposal_decided (Moj profil trenera).
- **Obavijesti: Pročitano and Izbriši only by a swipe, Izbriši unasked with no undo** (§7.1, 1 and 2): on the alert's page, Obriši
  asking; a delete the API refused is said (it vanished from the list anyway).
- **Profil: the photo's sheet dropped "Odustani" on Android with four buttons, and Ukloni fotografiju removed at once** (§7.1, 8 and 2).
- **Profil: every message in green, errors too; Jezik "hr"** (§7.1, 3).
- **Profil: the devices' section hid itself after a failed read**: a retry row.
- **The phone is still not removable** (§7.1, 3): the API's `UserUpdateProfile` keeps the stored number for `NULL` and `''`, and this
  step changes nothing in the API; an empty field still means "unchanged", **and the page now says so** ("Prazno polje ne briše broj: …
  ostaje upisan."). `ORDERTODO.md` › 57 asks the owner; `utils/__tests__/profileView.test.ts` reads the procedure's line.

### Tested
- How it ships: **JavaScript only**. Na Terenu Code takes it from Metro (`npm run start` and a reload); with the EAS projects it goes
  over the air (`npm run update:dev -- "…"`, `PUBLISHNEWdev.md` B). No new build.
- **The six fingerprints are the same before the first edit and after the last** (this Mac on 192.168.18.31 both times):
  coding ios `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, android `5d0b2f45edd455fcc218a67f38bfb77b96040285`; development ios
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, android `b19032172fd182872f59a78ca4450affcb839f87`; production ios
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The checks (`docs/LAYOUT-ONE-HAND.md` §7.3), before the first edit → after the last: `npm test` **1088 → 1138**, `# fail 0`;
  `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 384 modules); `npm run build:web`
  exports (849 → 852 modules) and `postWebExport.js` stops **exactly where it stopped before**, at the open host check ("the coding
  bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), nowhere else; **the rehearsal 224 / 226** (R13.6
  and R13.8, the reminders that fail before the 12th of a month: today is the 9th; nothing of this step); the UI script on throwaway
  MySQLs (`withScratchDb.sh -- withLocalServers.sh --app --srv …`, `PUSH_SEND=0 JOBS=0`, both times): **`e2eTask15ui` 9 → 9**
  (its last check reads the mother's Obavijesti: the reminder's text is the row's second line now).
- **Looked at in the web build** (`app/bin/webShot.mjs` on a throwaway MySQL, 48 shots in two runs; alerts of four more kinds added there: a
  slip, a reminder, a refused club request, the president's medical digest): as **`mama.horvat@`** Obavijesti (the list, an alert's page, Obriši's question, a refused club request's page and its Otvori → Prijava kluba, a reminder with nothing to open), Profil (the page, Fotografija profila, Ime i prezime, Telefon, Promijeni lozinku, Prijavljeni uređaji with two devices, Odjavi sve ostale uređaje's question), Pomoć (the index, a search, an article, its end with Ne → the mail row); as **`predsjednik@`** Obavijesti (the medical digest's page and its Otvori → Liječničke svjedodžbe) and Profil (his role as a fact) -- at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća (the account's step), HR and EN (the account's language). Found and fixed on the way: the swipe's red button showed at each row's round corners at rest (it shows only while the row moves now); an English date read month-first ("12/9/2026": the month is in words now); a long article title was cut in the bar (it is the page's heading now, "Pomoć" in the bar). Seen, not this step's: each shot signs in afresh, so the devices' count grows (9, 11, 31 …) on the throwaway database; the search field's inner focus ring on the web is the browser's (keyboard users need it).
- Not checked here: a phone (`UPUTE.md` §6 "Zadatak 64"), the camera and the photo library, Android's back and its page with Odustani,
  the swipe on a row by finger, VoiceOver, the largest iOS text size.

## [0.0.1] — Task 63: one-hand layout, step 18 of 21: the board's records -- Liječničke svjedodžbe (the counts as the answer, Stanje: and Grupa: rows to their choices, each member a row with the dot and its word; the logged looks exactly as before), Obveze kluba (Otvorene · Zatvorene · Sve, each kind a heading with its law, each line a row to its page with Razlog, Bilješka and Odbacite · Obavljeno at the bottom, Više › Osvježite), Zaštita djece (what is open, the four lists as rows to their pages, Označi kao riješeno asking on its page, a kept copy opened with its typed reason; no spinner forever), Upisi (Čekaju odluku · Svi, a request's facts, Grupa as a choice, Odobrite upis asking on the page, Više › Postavite pitanje and Odbijte zahtjev with Odustani · Odbijte), Posebno uvjerenje (rows to their pages, the look's time fixed), Prijavi zabrinutost (the police's 192 on top, the minimum said above Pošalji prijavu, a failed load said) (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask11ui.sh`, `e2eTask18ui.sh` and `e2eTask21ui.sh` that reach an element this step moved behind a row). No
package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build was
looked at in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "The board's records", §3's lines, §4 (the
sensitive-data log, the chat's rules, the police's 192), §6 questions 4 and 24, §7.1 found 2, 3 and 4, Appendix A.28 (items 263–267),
A.30 (279–286), A.31 (287–295), §7.4. **Who sees what is unchanged**: every row stays in `navigation/appTabs.ts`' lists (Liječničke
svjedodžbe PR SE C, Obveze B, Zaštita djece every K, Upisi PR SE, Posebno uvjerenje everyone, Prijavi zabrinutost both modes); the API
decides the rows (medical: PR SE every member, C their groups, 117871 the rest; Obveze: the kinds per role; Zaštita djece: the contact
and the president, 117839 the rest, the kept copies the contact only; Upisi: the OIB opened by the API). **The logged reads are exactly
as before**: Liječničke svjedodžbe reads once on opening, once per filter change (a choice = a chip tap; the same choice again reads
nothing, as the chip did), once per pull and once per return to it -- and not on the way back from Što je ovo? or the help, pages the old
screen did not have; Obveze on opening, per filter, a pull, Osvježite and after a decision; none on a socket event, a timer or a focus
refresh. **What is sent is today's**: Obveze' decision (`obligationDecideBody` = the old call on 1 000 random lines), Upisi' `svc.decide`
call, the kept copy's `keptOpen(id, reason)`, the handling note, the concern.

### Added
- **`utils/medicalListView.ts`** (pure, `utils/__tests__/medicalListView.test.ts`, 12 tests): the answer, the statuses and their
  testIDs, Stanje: and Grupa:, when a choice reads, a member's row with the dot's word in its tone, Što je ovo?.
- **`utils/obligationsView.ts`** (pure, `utils/__tests__/obligationsView.test.ts`, 13 tests): the filters, the answer, the kinds and
  their headings and law, a line's sentence, meta and state, where it is put right, **the buttons' old conditions and their reason**,
  **what the decision sends**, Vratite na otvorene, Što je ovo?.
- **`utils/safeguardingView.ts`** (pure, `utils/__tests__/safeguardingView.test.ts`, 12 tests): the answer, **which lists each person
  gets** (the kept copies the contact only), each row's words with its state in words, the API's minimums, an alert's first levels.
- **`utils/signupsView.ts`** (pure, `utils/__tests__/signupsView.test.ts`, 12 tests): the scope's words, a request's row, **the page's
  Facts** (the old "X: …" lines), a group's choice with "⚠ drugo godište", the old checks before a decision, what the page offers.
- **`utils/backgroundMineView.ts`** (pure, `utils/__tests__/backgroundMineView.test.ts`, 9 tests): the answer, a check's, a ban's and a
  look's lines, the rows, **the look's local time**.
- **`utils/concernView.ts`** (pure, `utils/__tests__/concernView.test.ts`, 8 tests): the club preselected, the load's states, the
  receiver, why Pošalji prijavu is off, the sent line.
- `styles.ts` for the six screens (the blocks' sizes only).
- testIDs: `klub-medical-status`, `-status-page`, `-group`, `-groups-page`, `-list`, `-what-is` (the Choices keep the chips'
  `klub-medical-status-<f|all>`, `klub-medical-group-<id>`); `klub-obligations-filter` (the Segment; its parts keep
  `-filter-open|closed|all`), `-kind-<code>-regulation`, `-what-is`, `klub-obligation-<id>-panel` (now the line's page), `-facts`,
  `-outside`, `-sensitive`, `-note-row`, `-note-page`, `-note-done`, `-error`; `klub-safeguarding-screen`, `safeguarding-answer`,
  `safeguarding-list-<reports|concerns|kept|opens>`, `safeguarding-<list>-page`, `safeguarding-open-<id>`, `safeguarding-no-club`,
  `safeguarding-item-error`, `safeguarding-note-row`, `-note-page`, `-note-done`, `safeguarding-handle-ask`, `-handle-ok`, `-handle-no`,
  `safeguarding-handled`, `safeguarding-action-error`; `klub-signups-scope` (its parts `-open|all`), `klub-signups-what-is`,
  `klub-signup-facts`, `-oib`, `-reason`, `-contacts`, `-answers`, `-question-facts`, `-same-name`, `-group`, `-groups-page`,
  `-question-page`, `-refuse-page`, `-text-cancel`, `-approve-ask`, `-approve-ok`, `-approve-no`; `background-mine-answer`, `-checks`,
  `-bans`, `-looks`, `-<checks|bans|looks>-page`, `-look-<id>`, `-what-is`; `concern-screen`, `concern-duty`, `concern-load-error`,
  `concern-none`, `concern-done`, `concern-again`, `concern-what-is`.
- Texts (HR, EN): `medical.{countTotal,countsLine,statusRow,whichStatus}`, `obligations.{countOpen,countsLine,needReason,
  needReasonOrNote,dueLabel,stateLabel,decidedBy,noteShort}`, `safeguarding.{openCount,allHandled,openOf,state.open,state.handled,
  needNote,needReason,handleAsk,handleAskBody}`, `klubSignups.{fact.*,otherYear,groupNone,offline}`, `concern.{pickClub,minText,again}`.

### Changed
- **Liječničke svjedodžbe** (`screens/KlubMedicalScreen`, A 279–281): the counts' line → the answer **"Članova: 37"** with "istekla: 2 ·
  nema je: 15 · uskoro istječe: 3 · unio roditelj: 1"; the status and group chips (≈ 32 pt) → **Stanje: Svi** and **Grupa: Sve grupe**
  rows → **Koje stanje?** / **Koja grupa?** as `Choice` buttons (a choice goes back by itself); each member's card → a **Row** with the
  🩺 dot and **its word in its tone** ("Istekla", "Nema svjedodžbe" …), "U11 · Istekla 14. 10. 2026. · unio roditelj · privola roditelja
  nije predana"; the footnote in Što je ovo?; a failed read a retry row.
- **Obveze kluba** (`screens/KlubObligationsScreen`, A 282–286): the filters and "↻ Osvježite" in one chip row → **Otvorene · Zatvorene
  · Sve** a `Segment` and **Više › Osvježite**; the counts → the answer **"Otvoreno: 29"** with "kasni 9 · rok unutar 30 dana 26"; each
  kind's card → a heading with its source and its **Propis ↗** row; each line's 36 pt toggle and panel → a **Row** (the meta, the note,
  the state in words: "kasni", "Obavljeno", "Odbačeno", "Riješeno u podacima") → **its page**: the line as the answer, Rok / Stanje /
  Odlučio/la / Razlog / Bilješka as Facts, **Otvorite gdje se to rješava** (the member, Odluke) or **Rješava se u konzoli** ↗ or the
  outside sentence, **Razlog** as `Choice` buttons (a second tap takes it back), **Bilješka** a row → typed (a sensitive line's sentence
  instead, as before), **Odbacite · Obavljeno** at the bottom, **Vratite na otvorene**; the intro and the footnote in Što je ovo?.
- **Zaštita djece** (`screens/KlubSafeguardingScreen`, A 287–291): the info card → the answer **"Otvoreno: 2"** (or "Sve je riješeno")
  with the info as its line; the four lists on one page → **rows** with their counts → **their pages**; each report / concern row has
  **its state in words** ("Otvoreno" / "Riješeno") where 🔴 / ✓ stood alone; the detail with its 23 pt "‹ Natrag na popis" → **a page**
  with the page's own ‹ Natrag; **Što je učinjeno** a row → typed; **Označi kao riješeno** at the bottom **asks on the page**
  ("Označiti kao riješeno? To se u aplikaciji ne može vratiti." · Odustani · Označi kao riješeno; it was unasked); a kept copy's page: the
  reason typed and **Otvori kopiju (zabilježit će se)** at the bottom (the page is its question), off with "Upišite razlog (barem 10
  znakova)." until then; opened from an alert it shows the list, then the item.
- **Upisi** (`screens/KlubSignupsScreen`, A 292–295): **Čekaju odluku (n) · Svi** a `Segment`; each request's card → a Row with the
  status in words and its tone; a request: the name as the answer, the status, the old lines as **Facts** (Datum rođenja, OIB, Adresa,
  Željena grupa, Poruka, Obrazloženje; the parents; the answers; **Potpisano na obrascu**; the question and the answer); the group chips
  → **Grupa u koju se upisuje** a row → its `Choice` buttons with **"⚠ drugo godište" in words**; **Odobrite upis** the bottom button,
  off with its reason (no group, offline), **asking on the page** with the old alert's words (it was an `appAlert`); **Više › Postavite
  pitanje** and **Odbijte zahtjev** (a 17 pt red text) → their page, the text typed with **Odustani · Pošaljite pitanje / Odbijte**; an
  approved request's **Otvorite člana** the bottom button; the footnote in Što je ovo?.
- **Posebno uvjerenje** (`screens/BackgroundMineScreen`, A 263–265): the clubs' lists the answer; **Što je klub upisao**, **Zabrana rada
  s djecom** and **Tko je gledao** rows (the count, the newest one's words) → their pages with the old lines; the footnote in Što je ovo?.
- **Prijavi zabrinutost** (`screens/ConcernScreen`, A 266–267): **"🚨 Hitni slučajevi: odmah nazovite policiju na 192."** a row on top
  (dials 192 on a phone, text in a browser, as before); the duty to report the answer's line; the intro in Što je ovo?; Klub as
  `Choice` buttons (chips); **Pošalji prijavu** at the bottom, off with **"Upišite barem 10 znakova."** above it (it was off and
  unexplained); the sent state the answer with Gotovo and **Nova prijava**.
- `App.tsx`: Liječničke svjedodžbe, Obveze, Upisi (both), Posebno uvjerenje and Prijavi zabrinutost get `onOpenWhatIs` and `onOpenHelp`.
- `api/bin/e2eTask11ui.sh` (what was signed read as Facts: label and answer run together in the text), `e2eTask18ui.sh` (each list's
  row first; the president: no copies' row, the openings' page), `e2eTask21ui.sh` (Što je klub upisao's page, Esc, Tko je gledao's page).
- Tests changed with them: `utils/__tests__/tone.test.ts` (two screens fewer draw words in the link colour: 11),
  `utils/__tests__/coveredScreens.test.ts` unchanged (Liječničke svjedodžbe keeps `useOnTopAgain`; Obveze has none).
- Removed with their last user: `medical.counts`, `obligations.counts` (the answer and its line), `safeguarding.backToList` (the 23 pt
  link), `klubSignups.{born,oib,wanted,note,reason,question,answer}` (the "X: {{x}}" lines: Facts' labels now).

### Fixed
- **Posebno uvjerenje: a look's time took the day from UTC and the hour from the phone** -- a look at 00:30 in Zagreb showed yesterday's
  date. Both are the phone's now (§7.1, 3).
- **Prijavi zabrinutost said "Niste ni u jednom klubu…" after a failed load**: the failure is said with a retry row (§7.1, 4).
- **Zaštita djece spun forever with no active club**: "Klub nije odabran" is a row (§7.1, 4); a failed read is a retry row.
- **Obveze' Obavljeno / Odbacite looked enabled while off**: they look off and say why (§7.1, 4).
- **Označi kao riješeno and Odbijte zahtjev were unasked** (§7.1, 2): the first asks on the page, the second has its own page with
  Odustani · Odbijte.
- Liječničke svjedodžbe, Obveze and Upisi: a failed read was a red line with no retry: a "Pokušajte ponovno" row.

### Tested
- How it ships: **JavaScript only**. Na Terenu Code takes it from Metro (`npm run start` and a reload); with the EAS projects it goes
  over the air (`npm run update:dev -- "…"`, `PUBLISHNEWdev.md` B). No new build.
- **The six fingerprints are the same before the first edit and after the last** (this Mac on 192.168.18.31 both times):
  coding ios `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, android `5d0b2f45edd455fcc218a67f38bfb77b96040285`; development ios
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, android `b19032172fd182872f59a78ca4450affcb839f87`; production ios
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The checks (`docs/LAYOUT-ONE-HAND.md` §7.3), before the first edit → after the last: `npm test` **1022 → 1088**, `# fail 0`;
  `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 381 modules); `npm run build:web`
  exports (838 → 849 modules) and `postWebExport.js` stops **exactly where it stopped before**, at the open host check ("the coding
  bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), nowhere else; **the rehearsal 224 / 226** (R13.6 and R13.8, the
  reminders that fail before the 12th of a month: today is the 9th; nothing of this step); the UI
  scripts on throwaway MySQLs (`withScratchDb.sh -- withLocalServers.sh --app --srv …`, `--site` too for 11, both times):
  **`e2eTask11ui` 23 → 23**, **`e2eTask18ui` 15 → 15**, **`e2eTask20ui` 10 → 10**, **`e2eTask21ui` 11 → 11**, **`e2eTask25ui` 11 → 11**.
  `e2eTask11ui`'s first run after the edits was 22 / 23: its check of what was signed read "Fotografije unutar kluba: ne" and the Facts
  run the label and the answer together in the text ("…klubane"); the script's pattern now allows that (`[^a-zA-Z]*`), run again 23 / 23.
- **The logged looks per action** (Liječničke svjedodžbe, read from the source and its test, before → after): opening 1 → 1; a filter
  changed (a chip → a choice) 1 → 1; the same filter again 0 → 0; a pull 1 → 1; back from a member's page 1 → 1; back from Što je ovo? or the help — → 0 (pages the old screen did not have); a socket event, a timer, a focus 0 →
  0; opening a level (Koje stanje?, Koja grupa?) 0. Obveze: opening, a filter, a pull, Osvježite and a decision one read each, as before;
  opening a line's page none (the toggle read none). No other screen of this step reads medical or criminal-record data (Posebno
  uvjerenje is one's own: not logged).
- **Looked at in the web build** (`app/bin/webShot.mjs` on throwaway MySQLs, 43 shots): as **`tajnik@`** Liječničke svjedodžbe (the
  list, Koje stanje?, Koja grupa?), Obveze (the list, a line's page, a reason off with its sentence), Zaštita djece (the page, Prijavljene
  poruke, a report, Označi kao riješeno's question, the copies' list, a copy's page with a short reason, a copy opened), Upisi (the list, a
  request, U koju grupu?, Odbijte with its sentence, Odobrite upis's question); as **`predsjednik@`** Zaštita djece (no copies' row),
  Liječničke svjedodžbe, Obveze, Upisi; as **`trener1@`** Liječničke svjedodžbe (his groups) and Posebno uvjerenje (the page, Što je klub
  upisao, Tko je gledao); as **`blagajnik@`** Obveze (the money's lines, a line's page with a reason) and Zaštita djece (the API's
  sentence with Pokušajte ponovno); as **`mama.horvat@`** Prijavi zabrinutost (empty, a short text with "Upišite barem 10 znakova.", sent)
  -- at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća (the account's step), HR and EN (the account's language). Seen, not
  this step's: a member with no joining date makes Obveze' "nema liječničkog pregleda (rok )." (the API sends no day; the old screen
  said the same); at Veća a long title is cut on the web ("Liječničke svjedo…", the frame's ScreenHeader, as task 62 saw).
- Not checked here: a phone (`UPUTE.md` §6 "Zadatak 63"), dialling 192, VoiceOver, Android's back, the largest iOS text size.

## [0.0.1] — Task 62: one-hand layout, step 17 of 21: the board's money -- Naplata u gotovini on one page (the club bar, "Upisujete: 45,00 €", each charge a switch row, Iznos and Tko je uplatio rows to their typed pages, Upiši uplatu · 45,00 € at the bottom, the done state as the answer with Gotovo · Podijeli potvrdu (PDF)), Dužnici (the answer, the stop a tile to its page, Grupa: → Koja grupa?, each debtor a row), Blagajna (the balance as the answer, the fiscal notice word for word, Brzi unos gotovine on the page with Izdatak · Primitak, the kinds as big buttons, Opis, the partner and the bill's photo as rows -- the photo removable --, Spremite unos at the bottom, the saved entry as the page's notice, Više › Zadnji unosi blagajne); the same bodies sent (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask14ui.sh` and `e2eTask22ui.sh` that name a field this step moved onto its own page). No package and nothing the
fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build was looked at in headless Chrome
on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "The board's money", §3's lines, §4 (the confirmation's number and mail, the
uplatnica / isplatnica numbers, the fiscal notice), §6 questions 9 and 24, Appendix A.29 (items 268–278), §7.4. **Who sees what is
unchanged**: Naplata u gotovini is the API's `View` card's (the treasurer, the president; the POST refuses the rest, audited); Dužnici
shows each role the API's view (full: the president, the treasurer; owes: the secretary's names; icon: a coach's word), the stop only
for `full` (its read too); Blagajna is KLUB_MENU's and the Uprava plan's (117401), the quick entry `CanWrite`'s. **What is sent is
today's**: `cashBody` = the old `record()`'s body, `treasuryBody` = the old `save()`'s, each held against the old code on 3 000 random
forms; the bill's photo goes to the saved entry as before. No medical or criminal-record data on these screens; no new API call.

### Added
- **`utils/cashView.ts`** (pure, `utils/__tests__/cashView.test.ts`, 14 tests): the charges cash can pay, the picked sum, the amount
  recorded, **the body sent** (`cashBody`), the answer, the member's line, a charge's line, the Iznos and Tko je uplatio rows, the bottom
  button's words and why it is off, the done state's words, the file's name, Što je ovo?'s text.
- **`utils/debtorsView.ts`** (pure, `utils/__tests__/debtorsView.test.ts`, 12 tests): the answer per view, the stop (only `full`) and its
  sentence and tile word, where Grupa: shows and its name, **a debtor's row per view**, Što je ovo?'s text (`full` only).
- **`utils/treasuryView.ts`** (pure, `utils/__tests__/treasuryView.test.ts`, 14 tests): the cash box, where the form and the fiscal notice
  show, the kinds for a direction two to a line, the day in Zagreb, why Spremite unos is off, **the entry sent** (`treasuryBody`), the
  typed rows' and the photo row's words, the answer and the warnings, the done notice, the file's name, the last ten and their rows.
- `components/Row` **`valueTestID`**: the value's own testID (Dužnici' `klub-debtor-amount-<m>` stays on the amount).
- testIDs: `klub-cash-amount-row`, `-amount-page`, `-amount-done`, `-payer-row`, `-payer-page`, `-payer-done`, `-close`, `-again`,
  `-load-error`, `-what-is`; `klub-debtors-totals` (now the answer), `-group`, `-group-<id>` (Koja grupa?'s Choices: the old chips'),
  `-groups-page`, `-stop-page`, `-stop-text`, `-list`, `-what-is`; `klub-treasury-kind` (the Segment; its parts keep `-kind-out|in`),
  `-description-row`, `-description-page`, `-description-done`, `-partner-row`, `-partner-page`, `-partner-done`, `-photo-row`,
  `-photo-page`, `-photo-done`, `-photo-remove`, `-suggested`, `-last`, `-last-page`, `-load-error`, `-what-is`.
- Texts (HR, EN): `cash.{answer,amountRow,amountBlank,amountQuestion,optional,sendAmount,again}`, `debtors.{count,overdue,stopLabel,
  stopWord.notActive,stopWord.noStatement,stopWord.statementOld}`, `treasury.{optional,photoTitle,photoRemove,moveIn,moveOut}`.

### Changed
- **Naplata u gotovini** (`screens/KlubCashScreen`, A 268–270): a card with the name, a card of 31 pt switches, two typed fields, a
  ≈ 39 pt button and a footnote, the done card at the top → one `Page` with **the club bar** (it had none), the answer **"Upisujete:
  45,00 €"** (the picked sum, or the typed amount) with the member as its line, **Što se plaća** each charge a **switch row**, **Iznos** a
  row (the picked sum with "zbroj odabranih") → **"Koliko je uplaćeno?"** typed (the old label its hint, the decimal pad, Spremi),
  **Tko je uplatio** a row → typed, **Upiši uplatu · 45,00 €** the bottom button, unasked as before (§6 24), off with the old sentence
  above it while there is nothing to record; **the done state is the answer** ("Upisano 45,00 €, potvrda br. 12/2026." good, mailed or
  not) with **Gotovo · Podijeli potvrdu (PDF)** at the bottom and **Upišite još jednu uplatu** a row; the footnote in Što je ovo?.
- **Dužnici** (`screens/KlubDebtorsScreen`, A 271–273): the answer **"Dužnika: 37"** with "dospjelo i neplaćeno …" (`full`); **the stop a
  tile** in the problem tone → its page, the sentence unchanged (it was a red-bordered card); **Grupa: Sve grupe** a row → **Koja
  grupa?** (it was a line of 32 pt chips); **each debtor a row** (it was a card): the groups, the amount in its tone with **"duguje" /
  "duguje dugo" in words** (the since line's "· dugo duguje" became that word), the since, last-reminder and pause lines in its slot; a
  coach the word, the secretary the names; the footnote in Što je ovo?.
- **Blagajna** (`screens/KlubTreasuryScreen`, A 274–278): the answer **"73,80 €" · "Stanje blagajne danas"**, the warnings in their
  tones, **the fiscal notice word for word** in a box under them (it was first on the page); **Brzi unos gotovine on the page**:
  **Izdatak · Primitak** a `Segment` (32 pt chips), **Iznos (€)** a 50 pt field, **Vrsta** the active kinds as `Choice half` pairs (32
  pt chips), **Opis (svrha)** and **Od koga je račun / Tko je uplatio** rows → typed on their pages, **Fotografija računa** a row → its
  page (Fotografirajte račun, Odaberite sliku, **Ukloni**), **Spremite unos** the bottom button (it was ≈ 39 pt in the scroll), off with
  the old sentences above it; the saved entry **the page's notice under the answer**, the page brought back to the top, **Podijelite
  isplatnicu / uplatnicu (PDF)** a row busy while it works; **Više › Zadnji unosi blagajne** (the ten rows ≈ 54 pt touching in a card
  → rows, a tap shares the PDF as before); the footnotes in Što je ovo?.
- `App.tsx`: the three screens get `onOpenWhatIs` and `onOpenHelp`.
- `api/bin/e2eTask14ui.sh`: the amount and the payer through their rows and pages (`klub-cash-amount-row` → `klub-cash-amount` →
  `klub-cash-amount-done`, the same for `-payer`). `api/bin/e2eTask22ui.sh`: Opis through its row and page.
- Removed with their last user: the texts `debtors.totals` (the answer and its line now) and `debtors.owesLong` (the amount's word).

### Fixed
- **Zadnji unosi blagajne: a storno of an expense was green with the word "Izdatak"** -- the colour and the word disagreed. The word
  under the movement is now the movement's, "u blagajnu" / "iz blagajne" (R10).
- The cash payment's done card sat at the top, out of sight after the tap at the bottom: it is the page's answer.
- A picked bill's photo could not be taken back (**Ukloni**); the treasury's share had no busy state (a second tap shared twice).
- Dužnici' and Blagajna's failed reads were a red line with no way to retry: a "Pokušajte ponovno" row.

### Tested
- How it ships: **JavaScript only**. Na Terenu Code takes it from Metro (`npm run start` and a reload); with the EAS projects it goes
  over the air (`npm run update:dev -- "…"`, `PUBLISHNEWdev.md` B). No new build.
- **The six fingerprints are the same before the first edit and after the last** (this Mac on 192.168.18.31 both times):
  coding ios `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, android `5d0b2f45edd455fcc218a67f38bfb77b96040285`; development ios
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, android `b19032172fd182872f59a78ca4450affcb839f87`; production ios
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The checks (`docs/LAYOUT-ONE-HAND.md` §7.3), before the first edit → after the last: `npm test` **982 → 1022**, `# fail 0`;
  `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 370 modules); `npm run build:web`
  exports (832 → 838 modules) and `postWebExport.js` stops **exactly where it stopped before**, at the open host check ("the coding
  bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), nowhere else; **the rehearsal 224 / 226**
  (R13.6 and R13.8, the reminders that fail before the 12th of a month: today is the 9th; nothing of this step); the UI scripts on
  throwaway MySQLs (`withScratchDb.sh -- withLocalServers.sh --app --srv …`, both times): **`e2eTask14ui` 8 → 8**, **`e2eTask15ui`
  9 → 9**, **`e2eTask22ui` 9 → 9**. `e2eTask14ui`'s first run after the edits was 7 / 8: the click on the member page's Članarine row
  (`member-fees-open`, task 52's step before Naplata u gotovini) found no element right after its wait had found one; run again, 8 / 8
  -- a flaky step of the member page, not this step's. `e2eTask05` (not run) reads the stop's tile: its text keeps "nije aktivan"
  (`debtorsView.test.ts`).
- **Taps** (the web build, `blagajnik@`, 393 × 852; before = the old build): a quick expense with its kind ☰ › Više › Blagajna **5 + a
  scroll → 5 + a scroll** (Izbornik's Blagajna row is below the fold); from Danas' Blagajna tile **4 → 4** (the tile, Iznos, the kind,
  Spremite unos: the kinds and the button in sight); a cash payment **3 → 3** (Naplati gotovinu, a charge, Upiši uplatu) -- before, the
  button was in sight only because Luka has three charges (a scroll with more, or at Veća); now it is always at the bottom.
- **Looked at in the web build** (`app/bin/webShot.mjs` on throwaway MySQLs, 42 shots): as **`blagajnik@`** Blagajna (empty, filled,
  saved with its notice, the photo's page, Opis typed, Primitak's kinds, Više › Zadnji unosi), Dužnici (the stop tile and its page, Koja
  grupa?), Naplata u gotovini (empty, a charge on, the amount's page, the done state); as **`predsjednik@`** Dužnici and Blagajna
  (through Izbornik › Više: on a day with two sheets his Danas has no Blagajna tile, task 50's five); as **`tajnik@`** `/klub/duznici`
  (the names and groups only, no amount, no stop) -- at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća (the account's step),
  HR and EN (the account's language through Postavke › Jezik aplikacije). **The bill's photo in the browser** (`webPage.mjs`, a file into
  expo-image-picker's file input): picked → "Račun spreman: racun.jpg" → Ukloni → gone → picked again → saved with "Fotografija računa
  je spremljena uz unos.". Found and fixed before the last run: the storno's green with "Izdatak" (above). Seen, not this step's: at Veća
  a pushed screen's long title ("Naplata u go…") is cut on the web, where react-native-web does not shrink it (the frame's ScreenHeader).
- Not checked here: a phone (`UPUTE.md` §6 "Zadatak 62"), the camera, iOS sharing of the PDFs, VoiceOver, Android's back, the largest
  iOS text size.

## [0.0.1] — Task 61: one-hand layout, step 16 of 21: Upis u klub one question per screen (Tko se upisuje? with nothing preselected, Koje dijete?, the child's or my own data, the group by the birth year, my phone, each other parent or guardian on its own page with nothing preselected and Uklonite ovu osobu a danger row, each of the club's questions, the notice and the rules with their texts, each optional purpose Pristajem · Ne pristajem, a note), a summary whose rows open their steps, each problem said on its step, the step path kept in the draft through the sign-in; the same body sent (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask11ui.sh` that name a testID this step moved, and the lines of `api/bin/e2eTask06.sh` that drive the form:
that script is not a `…ui.sh` one, but it presses the same testIDs, as task 48 changed it). No package and nothing the fingerprint hashes
changed, so it can go out as an update. Not checked on a phone here: the web build was looked at in headless Chrome on throwaway MySQLs.
`docs/LAYOUT-ONE-HAND.md` §2 "Upis u klub", §3's line, §4 (the consents' texts and versions are the API's), §6 questions 22, 23 and 24,
Appendix A.22 (items 214–223), §7.4. **Who sees what is unchanged**: the form opens for everybody, signed out and in; the children to
pick are my full-level ones (signed in); "Ja" is offered to everybody with its hint (the API refuses a minor, and a helper's child);
the consents, the club's questions and its open groups (filtered by the birth year) are the API's as before; my requests are only mine,
read only signed in (the old card was drawn only then). **What is sent is today's** (`signupBody` = the old `send()`'s body for the same
answers). No medical or criminal-record data on this screen; no new API call.

### Added
- **`utils/signupSteps.ts`** (pure, `utils/__tests__/signupSteps.test.ts`, 22 tests): the draft's shape and its empty draft (moved
  from the store), **the store's version 3 and `migrateSignupDrafts`** (a version-2 draft keeps its answers and starts at the first
  step), the children to pick, the picked child, the birth date and the groups for it, **the steps for these answers**
  (`signupSteps`), the stored path as it can be shown (`liveStack`), the walk (`stackAfter`, `stackBack`, `fromSummary`, `stepNumber`),
  **each step's problem** (`stepProblem`: the old checks, each on its step; who, a contact's relation and each optional purpose new),
  `firstProblem`, **the body sent** (`signupBody`), the summary's rows and words, the contacts' changes.
- The draft's **`stack`**: the steps walked over the first one, persisted with the answers, so the sign-in that sending opens comes back
  to the summary (`requireAccount` draws the screen again; the screen shows the stored path only as far as the answers have it).
- testIDs: `signup-step-<step>` (`q:12` → `q-12`), `signup-next-<step>`, `signup-sum-<step>`, `signup-summary`, `signup-sex-none`,
  `signup-contacts`, `signup-step-contact-<i>`, `signup-contact-done-<i>`, `signup-purpose-<p>-yes|-no`, `signup-purpose-<p>-answer`,
  `signup-notice-given`, `signup-rules-given`, `signup-text-notice`,
  `signup-retry`, `signup-sign-note`, `signup-signedout-summary`, `signup-another`, `signup-done`, `signup-sent-page`, `signup-first`,
  `signup-what-is`; my requests on the form `signup-requests` with `signup-request-<id>` (Moji klubovi' rows and page).
- Texts (HR, EN): `signup.{errWho,errContactRelation,errPurpose,nameTitle,pickedLine,sexNone,street,contactsQuestion,contactsOther,
  contactsNone,contactQuestion,contactRelation,notConfirmed,check,another}`.

### Changed
- **Upis u klub** (`screens/SignupScreen`, A 214–222): about fifteen fields, up to three contacts of four fields each, the club's
  questions, two 24 pt ticks, up to six switches and a note on one scroll (chips ≈ 32, fields ≈ 38, a hard-coded placeholder colour)
  → **one question per screen**, every step an inner level over the first screen, nested (the swipe, Android back, Esc and VoiceOver's
  Z go back one step):
  - **the first screen**: the club as the answer (its name and town), the intro, "Niste prijavljeni …", **Tko se upisuje?** Moje dijete
    · Ja (`Choice`s; **nothing preselected**: "Moje dijete" was), my requests to this club as rows → each one's page (signed in), the
    lead in Što je ovo?;
  - **Koje dijete?** my full-level children + Drugo dijete (preselected as before) → **Ime i prezime** → **Datum rođenja** (typed;
    "Ja"'s hint) → **Spol** muški · ženski · **bez odgovora** (it was "a second tap off") → **OIB (neobavezno)** → **Adresa** (Ulica i
    kućni broj, Poštanski broj, Mjesto) → a typed child's **Djetetu sam** → **Željena grupa** (the groups for the birth year + Ne znam,
    neka odluči klub, preselected as before; the hint by the date) → **Moj telefon** → a child's **Drugi roditelj ili skrbnik?** (a row
    each → its page: Ime i prezime, **Djetetu je with nothing chosen** ("tata" was), E-pošta, Telefon, **Uklonite ovu osobu** a danger row
    (it was a red 17 pt text 0 pt under a field), Gotovo; a page left with nothing typed takes its contact away; Dodajte drugog roditelja
    ili skrbnika a row, at most three) → **each of the club's questions** on its own step ("Obavezno pitanje" in words; it was " *") →
    **the notice** ("Pročitao/la sam: …", the drafts' note, its text and version on the page, **Potvrđujem** the bottom button, under
    the thumb after the text; once confirmed a ✓ row takes it back, as the tick did) → **the rules** (Otvorite pravila kluba a row ↗,
    its text, **Potvrđujem** the same) → **each optional purpose** (its text, **Ne pristajem · Pristajem** the bottom pair, the answer
    in words: answered, as Privole, §6 22; it was a switch whose "off" was a "no") → **Poruka klubu** → **the summary** (who and the club · the group as the
    answer, a row per step that opens it -- its button then says Gotovo and comes back --, a problem in words, "Slanjem potvrđujete …",
    **Pošaljite zahtjev za upis** / **Prijavite se i pošaljite** at the bottom);
  - "Pitanje 3 od 17" over each question; a Choice goes on by itself, Dalje is for coming back; **each step's Dalje is off with that
    step's problem above it**;
  - the closed form and the failed load are the answer, **Pokušajte ponovno** the bottom button; **the sent page** ("Zahtjev je
    poslan", the requests under it, **Upišite još nekoga**, Gotovo); the old card under the form went (A 223: rows → task 60's pages).
- `stores/useSignupDraftStore`: version 3 (the step path), the draft's shape from `utils/signupSteps.ts`.
- `components/MySignupRequests`: `useMySignupRequests(reloadKey, enabled)` (the form reads only signed in); the old card
  (`MySignupRequests`) went with its last user.
- `App.tsx`: the form gets `onOpenWhatIs` and `onOpenHelp`.
- `signup.optionalHint` / `optionalHintSelf` say "Odaberite pristajete li, za svaku svrhu posebno." (they said "Uključite"), and
  `signup.requiredMark` "Obavezno pitanje" (it was "* obavezno pitanje").
- `api/bin/e2eTask11ui.sh`: the app's form walked step by step (the groups checked with a U9 and then a U11 birth date, a step back
  through the levels; the required question's and the notice's problems read on their steps; after the sign-in the summary's rows,
  the date on its step; the sent request's status on its page, the empty form's Tko se upisuje? with nothing chosen).
  `api/bin/e2eTask06.sh`: `fillForm` walks the steps (the club's purposes in the API's order answered Ne pristajem), the signed-out
  first screen's hint, back on the summary after the sign-in (the sign-in's own Natrag: the last on the page).
- `utils/__tests__/tone.test.ts`: the files with blue words 15 → 13 (the rules' link and ConsentTextBlock's).
- Removed with their last user: `components/ConsentTextBlock`, the text `signup.contactName`.

### Fixed
- **Each problem is said on its step** (§2; it was only the first, by the button at the bottom).
- **A new contact's relation is not preselected** ("tata" was); **Tko se upisuje?** neither ("Moje dijete" was).
- **"Ja" with contacts left from "Moje dijete"**: the old form refused on the hidden contacts' fields, which it neither showed nor sent.
- "Uklonite ovu osobu" was a red text 0 pt under a field, unasked: a danger row on the contact's own page.
- The fields' placeholder colour was a hard-coded grey: the theme's `textSecondary`.

### Tested
- How it ships: **JavaScript only**. Na Terenu Code takes it from Metro (`npm run start` and a reload); with the EAS projects it goes
  over the air (`npm run update:dev -- "…"`, `PUBLISHNEWdev.md` B). No new build.
- **The six fingerprints are the same before the first edit and after the last** (this Mac on 192.168.18.31 both times):
  coding ios `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, android `5d0b2f45edd455fcc218a67f38bfb77b96040285`; development ios
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, android `b19032172fd182872f59a78ca4450affcb839f87`; production ios
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The checks (`docs/LAYOUT-ONE-HAND.md` §7.3), before the first edit → after the last: `npm test` **960 → 982**, `# fail 0`;
  `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 364 modules); `npm run build:web`
  exports (831 → 832 modules) and `postWebExport.js` stops **exactly where it stopped before**, at the open host check ("the coding
  bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), nowhere else; **the rehearsal 224 / 226**
  (R13.6 and R13.8, the reminders that fail before the 12th of a month: today is the 9th; nothing of this step); the UI scripts on
  throwaway MySQLs (`withScratchDb.sh -- withLocalServers.sh --app --srv --site …`, `e2eTask06` with `SITE=http://localhost:4974`, the
  site's preview, both times): **`e2eTask11ui` 23 → 23**, **`e2eTask06` 34 → 34 of 35** (the one failure both times is its `noindex`
  check: the stopped web build writes no robots.txt, as task 47 found). Found on the way and fixed before the last run: right after the
  sign-in, the form's first screen (frozen under the step levels, the stack's `Freeze`) still held "Niste prijavljeni …" until
  uncovered; the scripts read the summary's own line (`signup-signedout-summary`), which is the one on top.
- **Looked at in the web build** (`app/bin/webShot.mjs` on throwaway MySQLs, 54 shots): **signed out** every step from Tko se upisuje?
  to the summary (the OIB's and the date's problems on their steps, a required question's, the contact's page new and filled, the
  notice before and after Potvrđujem, a purpose before and after its answer), then **signing in from the summary as `mama.horvat@`**:
  back on the summary with everything kept (Koje dijete? now among the rows, Drugo dijete), sent → the sent page with the request;
  **as `mama.horvat@`**: Koje dijete? (Luka Horvat with his date, Drugo dijete), Luka picked (no name or date asked; Željena grupa only
  U11 for his year), his summary, Drugo dijete → Ime i prezime; **as `mama.babic@`**: her two requests as rows on the form's first screen
  and Tin's page; the closed form (`kk-primjer`) -- at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća (the account's step set in
  the throwaway database; signed out the form is Srednja, §6 27), HR and EN. The failed load was not seen: an unknown club answers as a
  closed form (the API's 117562), as before. The shot script's own slips (a tap text starting with "+" types; a Choice below the fold at
  Veća is not tapped) are the script's, not the app's.
- **Changed after the first shots**: on the notice's, the rules' and each purpose's page the answer sat under the whole legal text, off
  the screen; it is now the page's bottom (Potvrđujem; Ne pristajem · Pristajem), as the invitation's Odbijte · Prihvatite.
- Not checked here: a phone (`UPUTE.md` §6 "Zadatak 61"), VoiceOver, Android's back, the largest iOS text size.

## [0.0.1] — Task 60: one-hand layout, step 15 of 21: Moji klubovi (each club with a role a tile that switches, "✓ Odabran" and its status in words, off with its reason; the memberships and my sign-up requests as rows → pages; a club's invitation a tile → its page; Više: the claim code, join another club → its page, register a club), the invitation's page (Ja sam, Je li to isto dijete?, Odbijte · Prihvatite, Odbijte asking; Početna's and Moja djeca's too), Kod za povezivanje one question per screen ending in "Povezati se s članom …?" · Odustani · Poveži se, CodeScanner on the blocks, Prijava kluba one question per screen with no role preselected (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask07ui.sh` and `e2eTask11ui.sh` that name a testID this step moved). No package and nothing the fingerprint
hashes changed, so it can go out as an update. Not checked on a phone here: the web build was looked at in headless Chrome on
throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the invitations" and Početna's Poziv
kluba tile, §3's lines, §6 question 24, Appendix A.3 item 36, A.22 item 223, A.24 (items 234–237), A.25 (items 238–242), A.27 (items
257–262), §7.4. **Who sees what is unchanged**: the club tiles are GET /clubs' (a club role), the memberships GET /members/mine's by
level (own, full, helper), an invitation only its addressee's (a guardian's kind asks Ja sam and the same child, `IsSelf` nothing),
the claim's choices the API's (`CanGuardian`, `CanSelf`, `Mine`, the matches), Prijava kluba anybody signed in, the sign-up and club
requests only their sender's. **What is sent is today's**: the invitation the old `inviteDecide` call (the club's word still
preselected), the claim the old `claim(code, as, relation, personID)`, Prijava kluba the old `create` body (only the role is no longer
preselected), the request's answer and withdraw the old calls. **The claim code is used once, as before**: the tie happens only from
the question's Poveži se. No medical or criminal-record data on these screens; no new API call.

### Added
- **`utils/clubsView.ts`** (pure, `utils/__tests__/clubsView.test.ts`, 13 tests): a club's tile (off exactly when the card was), the
  reasons above the tiles, the memberships by club and their rows, a club invitation's tile, preselection, refusals, **call (= the old
  card's)** and sentence, my sign-up requests' rows and what each page offers (= the old card's), the join rule (word for word), Što je
  ovo?. **`utils/claimView.ts`** (pure, `utils/__tests__/claimView.test.ts`, 7 tests): the ways the API allows, the steps (Tko ste?
  skipped when one way), the refusals, **the call (= the old one)**, the question's words. **`utils/clubRequestView.ts`** (pure,
  `utils/__tests__/clubRequestView.test.ts`, 8 tests): the form (no role preselected), the steps, each step's refusal (the old
  checks), **the `create` body (= the old one)**, the live note, the requests' tones and hints, Što je ovo?.
- **`components/ClubInvites`**: `ClubInviteTiles` (a Tile per invitation, `club-invite-<id>`) and **`ClubInvitePage`** (the
  invitation's page with its own asking level: `club-invite-<id>-page`, `-rel-<r>`, `-same-yes|no`, `-accept`, `-decline` →
  `-decline-ask`, `-decline-ok|no`, `-error`, `-done`, `-close`), an inner level of Početna, Moji klubovi and Moja djeca.
- **`components/MySignupRequests`**: `useMySignupRequests` (the same read on open, on top again and on the socket's bump, with its
  failure) and **`SignupRequestPage`** (`signup-request-page-<id>`; Povucite zahtjev asking: `signup-request-withdraw-<id>-ask`, `-ok`,
  `-no`).
- Moji klubovi' join page (`clubs-join-page`), the claim's steps (`claim-choice`, `claim-relation`, `claim-matches`, `claim-ask`,
  `claim-next-<step>`, `claim-ask-no`), Prijava kluba's steps (`cr-step-<step>`, `cr-next-<step>`, `cr-row-<field>`, `cr-field-<field>`,
  `cr-field-done-<field>`, `cr-request-page`, `cr-send-error`, `cr-requests-error`, `cr-requests-none`, `cr-switches-<step>`), the
  scanner's `code-scanner-allow` / `code-scanner-settings`, Što je ovo? on Moji klubovi (`clubs-what-is`), the code (`claim-what-is`)
  and Prijava kluba (`cr-what-is`).
- Texts (HR, EN): `clubs.{chosen,tileLabel,closedOff,loadFailed,joinQuestion}`, `signup.mine.{loadFailed,toAnswer}`,
  `claim.{askTitle,askBody,connect}`, `clubRequest.{mineFailed,dataQuestion,correct,foundedRequired,needRole,presidentQuestion}`.

### Changed
- **Moji klubovi** (A 234–237) on a `Page`: each club with a role a card (≈ 73 pt, a ✓ and a 2 pt border on the active one, silently
  off offline) → **a Tile that acts** (`club-<id>`, a tap switches to "Klub" as before; the label **"✓ Odabran"** and/or the status in
  words, "Klub" otherwise; the roles and the town as its line; a spinner while it switches; off exactly when it was, **its reason one
  line above the tiles**: "Izvanmrežni način je uključen: klub se ne može promijeniti.", "Zatvoreni klub ne otvara se u načinu „Klub”.");
  the memberships' card per club → **the club's name and a Row per membership** ("Luka (U11)" · "članstvo vašeg djeteta", "bivši član"
  its value); the invitations' cards → **tiles** → their page; my sign-up requests' cards → **rows** → each one's page; "🔑 Imam kod za
  povezivanje", "DRUGI KLUBOVI" with "📝 Prijavite klub" and the "➕ Pridruži se drugom klubu" card with its 34.8 pt field (not following
  the size) → **Više**: three rows, Pridruži se drugom klubu → **its page** ("Koji klub?", the field following Veličina, the old
  refusal, **Otvorite obrazac za upis** the bottom button); the lead, the foot and the memberships' hint → Što je ovo?.
- **The invitation** (A 36): the card (38.8 pt chips and buttons, the same testIDs on every card) → **a tile → its page**: the club as
  the answer and the old sentence, the hint and "Pozivnica vrijedi do …", **Ja sam** three `Choice`s (the club's word preselected as
  before), **Je li to isto dijete: …?** Da · Ne, **Odbijte · Prihvatite** at the bottom (Prihvatite off with the old refusal as its
  reason, off offline with its line), **Odbijte asks on the page** with the old alert's words; after an answer the old sentence on the
  page and **Gotovo**. Početna's Poziv kluba tile (task 48) opens it; Moja djeca's list draws the tiles too.
- **My sign-up requests** (A 223) in Moji klubovi: each card (a 12 pt badge, a 70 pt answer box, 38.8 pt buttons, Povucite zahtjev
  asking in an alert) → **a row** (the name, "NK Primjer · U11", the status in words in its tone with its day, "klub vas nešto pita"
  while a question waits) → **its page** (the status, the club's reason, its question and my answer, **Vaš odgovor klubu** with
  **Pošaljite odgovor** at the bottom, **Otvorite članstvo** at the bottom on an approved one, **Povucite zahtjev** a danger row asking
  on the page with the old words). The sign-up form's own list keeps the old card until task 61.
- **Kod za povezivanje** (A 238–241): one screen with four parts and **"Potvrdite" that tied at once, for good** → **one question per
  screen**: the code (the field 50 pt, the hint "… Vrijedi jednom." under it, **Skenirajte QR kod** a row on a phone, **Provjerite kod**
  at the bottom) → **Član iz pisma** (the name and the club as the answer, the date of birth, the check note; "Već ste povezani …" with
  **Otvorite „Moji klubovi”** at the bottom) → **Tko ste ovom članu?** (skipped when the API allows one way: it was preselected) →
  **Ja sam:** → **Je li to isto dijete …?** (with a match) → **the question on the page**: "Povezati se s članom Luka Horvat (NK
  Primjer)?", the old hint and "Kod vrijedi jednom; vezu može ukinuti tajnik kluba.", **Odustani · Poveži se** → the done page as before
  (its primary at the bottom, the rest rows). A choice goes on by itself; Dalje is for coming back. The lead and the footnote → Što je
  ovo?.
- **CodeScanner** (A 242): its sheet (17 / 15 pt fixed, 42 pt buttons) → a themed sheet whose words follow Veličina, ✕ the round
  button's height, Dopustite kameru / Otvorite postavke the bottom button's (44 pt and more at every step); still always dark.
- **Prijava kluba** (A 257–262): about fifteen questions on one screen with Predsjednik preselected and the founding year required but
  unmarked → **one question per screen**: OIB kluba (Potraži at the bottom; Moji zahtjevi as rows under it → each one's page, Otvori Moje
  klubove its bottom button on an approved one) → the register's data (the legal name as the answer, each field a row → typed on its
  page; **Točno**) → Pravni oblik → U sustavu PDV-a? → Obveznik poreza na dobit? → Knjigovodstvo (preselected as before, "Porezni profil"
  over each, **the live note of what it switches under each**) → **Godina osnivanja** ("Obavezno: četiri znamenke, npr. 1998.") →
  **Vaša uloga u klubu (none preselected)** → not the president: Tko je predsjednik kluba? (e-mail, name) → Napomena → **Pošalji
  zahtjev**. Each old refusal is the step's Dalje's reason.
- `screens/HomeScreen` (the Poziv kluba tile's words from `clubInviteTile`, its page `ClubInvitePage`), `screens/ChildrenScreen` (the
  clubs' invitations as tiles → their page, an inner level), `App.tsx` (`onOpenWhatIs` / `onOpenHelp` to the three screens).
- `api/bin/e2eTask07ui.sh`: the request's steps (the data's rows, Točno, the four tax questions with the live note on Knjigovodstvo's,
  the year's Dalje off with its reason, the role not preselected, Pošalji zahtjev on the note's step; the menu's check opens the
  request's row). `api/bin/e2eTask11ui.sh`: the father opens his request's row before reading its status and reason.
- `utils/__tests__/tone.test.ts`: the files with blue words 16 → 15 (Moji klubovi' ✓ / ›).
- Texts removed (nothing names them): `clubs.moreTitle` (Više), `claim.confirm` (Poveži se).

### Fixed
- **A failed read says so with a retry row** (§2 shared rules; §7.1 found 4): Moji klubovi (`clubs-load-error`: it was silent), my
  sign-up requests (`signup-requests-load-error`: the card drew nothing), Prijava kluba's requests (`cr-requests-error`: it said "Još
  niste poslali nijedan zahtjev.").
- **Tying a claim code asks first** (§6 24): it tied at once, for good.
- The club tiles say why they are off (they were silently off offline or closed).
- "Pozivnica vrijedi do 21. 12. 2026.." had a double full stop (the date's and the sentence's).

### Tested
- How it ships: **JavaScript only**. Na Terenu Code takes it from Metro (`npm run start` and a reload); with the EAS projects it goes
  over the air (`npm run update:dev -- "…"`, `PUBLISHNEWdev.md` B). No new build.
- **The six fingerprints are the same before the first edit and after the last** (this Mac on 192.168.18.31 both times):
  coding ios `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, android `5d0b2f45edd455fcc218a67f38bfb77b96040285`; development ios
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, android `b19032172fd182872f59a78ca4450affcb839f87`; production ios
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The checks (`docs/LAYOUT-ONE-HAND.md` §7.3), before the first edit → after the last: `npm test` **932 → 960**, `# fail 0`;
  `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 363 modules); `npm run build:web`
  exports (823 → 831 modules) and `postWebExport.js` stops **exactly where it stopped before**, at the open host check ("the coding
  bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), nowhere else; **the rehearsal 224 / 226**
  (R13.6 and R13.8, the reminders that fail before the 12th of a month: today is the 9th; nothing of this step); the UI scripts on
  throwaway MySQLs (`withScratchDb.sh -- withLocalServers.sh …`): **`e2eTask05` 35 → 35** (Metro: Klub: from Početna and Promijeni
  klub press `club-<id>` on Moji klubovi' tiles), **`e2eTask07ui` 20 → 20 of 21** (the one failure both times is the console checklist's
  "goes active", the date-dependent one task 45 found; every app check passes, the request now one question per screen),
  **`e2eTask11ui` 23 → 23** (the father opens his request's row), **`e2eTask06` 32 → 32 of 35** (its three are its setup, as task 47
  found: the stopped web build writes no robots.txt, two checks need the site's dev server on 5974).
- **Looked at in the web build** (`app/bin/webShot.mjs` on two throwaway MySQLs, 53 shots): Moji klubovi as `tata.kovac@` (KK Primjer
  "U pripremi" a tile, his children's memberships), `mama.horvat@` (memberships; a pending invitation sent to her address in the throwaway
  database: the tile, its page, Odbijte's question, Početna's tile and page) and `mama.babic@` (her two sign-up requests' rows and pages,
  Povucite zahtjev's question; Prijava kluba's first screen with RK Uzorak); Pridruži se drugom klubu; Prijava kluba's every step as
  `tata.kovac@`; **the claim as a fresh account** with two codes from a letter the secretary printed on the throwaway database (a child:
  the member, Ja sam, the question, the done page, the same code refused; a member made 17 there: Tko ste ovom članu?, the English
  question) -- at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća, HR and EN (the account's language set in the database: the
  app follows the signed-in account's, not the browser's). The headers' titles shorten at Veća as before (task 47's frame).
- Not checked here: a phone (`UPUTE.md` §6 "Zadatak 60"), the camera scanner (the web has none), VoiceOver, Android's back, the
  largest iOS text size.

## [0.0.1] — Task 59: one-hand layout, step 14 of 21: Moja djeca (Dodaj dijete at the bottom, a received invitation a tile → its page with Odbij asking, each child a row; the child's page: a tile per club → the club's page with the next occurrences' Dolazim · Ne dolazim in the child's own colour, Dolasci, Članarina, Liječnička svjedodžba with its word, Privole; Odrasle osobe uz dijete → each adult's page with its actions asking, Pozivi koji čekaju with Povuci asking, Dodaj odraslu osobu at the bottom; Vlastiti račun djeteta a row; Dodaj dijete and Dodaj odraslu osobu one question per screen, nothing preselected), Članstvo (the answer and the facts, rows → pages, Ispravak podataka one question per screen, Pristup roditelja a switch row asking off of age, Istupanje iz kluba asking), the medical block in both variants (a page: the status in words, the exams as rows, Upiši pregled → Datum pregleda → Vrijedi do → Privola → Spremi, Potvrdi s papira asking, Obriši asking, Tko je gledao a row → its page; the reads as before) and Popis članova (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask20ui.sh`, `e2eTask25ui.sh` and `e2eTask17ui.sh` that name a testID this step moved, and the lines of
`api/bin/e2eTask05.sh` that drive Moja djeca's forms and pages: that script is not a `…ui.sh` one, but it presses the same testIDs, as
task 48 changed it). No package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here:
the web build was looked at in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Moja djeca, Članstvo, Popis članova",
§3's Moja djeca and Članstvo lines, §6 questions 24 and 25, §7.1 found 2 and 4, Appendix A.23 (items 224–233), A.26 (items 243–256) and
item 120, §7.4. **Who sees what is unchanged**: Moja djeca's parts by MY link's `Level` (a guardian: the adults' actions, the pending
invitations, the own account, Dodaj odraslu osobu below six adults; a helper: the note, the adults by name and relation, Ukloni mene),
the club's rows by the API's overview (a helper's fees, medical and consents are null), Članstvo's sections by the record the API sent
(own / full everything, a helper name, club, groups, attendance and the payer's line), Popis članova by `CanSeeList`, the medical block
by its `my` (who confirms, who deletes, who writes). **What is sent is today's**: Dodaj dijete and Dodaj odraslu osobu send the old
bodies (only "mama" and "tata" are no longer preselected), Moji kontakt podaci only the changes, the correction only the changed fields,
Spremi the exam with FitUntil only when shorter and the consent only for a minor. **The logged reads of medical data are exactly as
before**: a staff opening of the member's Liječnička svjedodžba makes **one** logged look (before and after: the row's first tap per opening of the member's page; counted on a throwaway database as `trener1@`: the member's page alone 0, the certificate opened twice in one opening 1, once 1), opening it again while
the member's page stays open none, a write none more (it answers the member's sets); the parent's certificate is read once when Članstvo
opens (not logged), "Tko je gledao" each time its page opens; nothing on a socket event, a timer or a focus refresh. No new API call.

### Added
- **`utils/childrenView.ts`** (pure, `utils/__tests__/childrenView.test.ts`, 16 tests): Moja djeca's rows and tiles, the received
  invitation's tile and page, the child's parts by level, the adults' rows, actions and their questions, the pending invitations, the own
  account's state, the club's values, the child's colour order, the two forms' steps, reasons and **bodies (= the old screen's)**.
  **`utils/membershipView.ts`** (pure, `utils/__tests__/membershipView.test.ts`, 12 tests): Članstvo's rows for whom each section
  showed, the answer and the facts, who pays, the contact patch and the correction (**= the old calls**), its steps, the requests' tones,
  the keep switch's question, Popis članova's answer. **`utils/medicalView.ts`** (pure, `utils/__tests__/medicalView.test.ts`, 13 tests):
  the status's tone, the exams' actions, the form's steps and bounds (**the API's own range**), the typed fallback, **what Spremi sends
  (= the old body)**, an exam's words, Što je ovo?.
- **Moja djeca's levels**: a received invitation's page (`received-page`) and its question (`received-refuse-ask`); the club's page
  (`child-overview-<m>`) and its Dolasci (`…-att`); Odrasle osobe uz dijete (`child-adults`), an adult's page (`adult-page-<i>`) and its
  question (`adult-ask`), a pending invitation's page and its question (`invite-revoke-ask`), Vlastiti račun djeteta's page; the forms' steps
  (`child-form-<step>`, `invite-form-<step>`).
- **Članstvo's pages**: Grupe, Dolasci, the medical block, Odrasle osobe, Tko plaća članarinu, Moji kontakt podaci, the correction's steps,
  Moji zahtjevi, Istupanje iz kluba and the two questions (`membership-keep-ask`, `membership-leave-ask`).
- **The medical block's levels**: the form's steps (`<id>-form`, `-form-fit`, `-form-consent`), an exam's page (`<id>-exam-<c>`), the two
  questions (`<id>-confirm-ask`, `<id>-delete-ask`), Tko je gledao's page (`<id>-log-page`); `useMemberMedical` (the one read).
- Što je ovo? on Moja djeca (`children-what-is`: "Nema obiteljskog računa …" and Kako: Dodajte dijete …), the child and its adults
  (`child-what-is`, `child-adults-what-is`), Članstvo (`membership-what-is`) and the medical block (`<id>-what-is`).
- Texts (HR, EN): `children.{inviteTileLabel,inviteTileOwn,refuseTitle,refuseBody,errIAm,errRelation,stepOf,qName,qBirth,qIAm,qEmail,
  qInviteName,qRelation,qLevel,qForChildren,optional}`, `childOverview.nextLine`, `membership.{errPickField,correctionWhich,
  correctionValueLine}`, `medical.{typeDate,examRange,fitStepLine,confirmTitle,confirmBody,examTitle,logFailed}`.

### Changed
- **Moja djeca** (A 224–226) on a `Page`: the header's "+" and the 38.8 pt "Dodaj dijete" → **Dodaj dijete the bottom button**
  (`children-add`, off offline with its line); a received invitation's card with Prihvati · Odbij (38.8 pt) → **a tile** (`received-invite`:
  the inviter, "Ema, Luka · Kao: tata (roditelj / skrbnik)") → **its page** (the old sentence, the level's hint, Prihvati · Odbij at the
  bottom; **Odbij asks on the page**: "Odbiti poziv?"); each child's ListRow → **a row** (`child-row-<id>`); the footnote and the HelpLink →
  Što je ovo?.
- **The child** (A 227–231): the card → **the answer** (the name, "10 g. · 21. 3. 2016."), "Vi ste: mama (roditelj / skrbnik)"
  (`child-my-link`), the helper's note (`helper-note`); **"Pregled po klubovima"** (`components/ChildOverview`): each club's card with
  three EventCards, 43.8 pt fee and consents areas and a 24 pt medical row → **a tile per club** (`child-overview-<m>-open`, "Sljedeći: …")
  → **the club's page** (`child-overview-<m>`): the first two occurrences as Početna draws them, **Dolazim · Ne dolazim** under each, **in
  the child's own colour** (they were always the first colour), a third a row; **Dolasci** "Ovaj mjesec: 2 od 2 · 100 %" with the season →
  its page (`…-att-month`, `…-att-season`; the overview's own numbers); a guardian's **Članarina** "Otvoreno: 90,00 €" (its tone; "Kartica
  člana" its line) → Članarine, **Liječnička svjedodžba** with its word ("Uskoro istječe", the date its line) → Članstvo, **Privole**
  "Bez odgovora: n" (its tone) → Privole; the helper's note (`child-overview-helper`). The read is `useChildOverview` (the same call at the
  same times).
- **Odrasle osobe uz dijete** (A 229, 230): the card of adults with 28.8 pt links → **a row** (`child-adults-open`: the count, the
  names) → **its page** (`child-adults`): each adult a row (`adult-<i>`) → **the adult's page** with **Postavi kao roditelja / skrbnika**
  (`adult-make-guardian-<i>`), **Ukloni** (`adult-remove-<i>`), **Ukloni mene** (`adult-remove-me`), each asking on the page with the old
  alert's words (`adult-ask`, the last guardian's sentence too); **Pozivi koji čekaju** (`child-pending`) each a row → its page, **Povuci**
  (`invite-revoke-<i>`) its bottom button → asking with the old words; **Dodaj odraslu osobu** (`child-invite`) its bottom button below six
  adults, "Dijete već ima 6 …" at six (`child-adults-full`).
- **Vlastiti račun djeteta** (A 231): the card → **a row** (`child-own`, the state its line) → its page (`child-own-under16` /
  `child-own-state`; from 16 **Pozovi dijete na vlastiti račun** `child-own-invite` → `own-form` → `own-send`).
- **Dodaj dijete** (A 233): one screen with five fields and chips → **one question per screen**: Kako se dijete zove? (Ime, Prezime;
  `child-next-name`) → Kada je dijete rođeno? (dd.mm.gggg; `child-next-birth`) → Tko ste vi djetetu? (`chip-iam-<r>` as Choices, **none
  preselected**: "mama" was) → **Dodaj dijete** (`child-save`); each step's refusal above its button.
- **Dodaj odraslu osobu** (A 232): one screen with five questions → **one question per screen**: E-pošta (`invite-next-email`) → Ime,
  nije obavezno (`invite-next-name`) → Tko je osoba djetetu? (`chip-rel-<r>`, **none preselected**: "tata" was; a tap goes on) → Koju
  razinu dobiva? (`chip-level-<l>` with each level's hint, preselected by the relation as before; `invite-next-level`) → Za koju djecu?
  (chosen rows `chip-for-<id>`, this child preselected; "Poziv vrijedi 14 dana …") → **Pošalji poziv** (`invite-send`).
- **Članstvo** (A 243–255): one long page of cards → **the answer** ("Luka Horvat", "članstvo vašeg djeteta · NK Primjer") and **Facts**
  (`membership-record`; the OIB only "klub ga ima", `membership-oib`) and **rows → pages**, each for whom its section showed: Grupe
  (`membership-row-groups`), Dolasci (`membership-row-attendance` → `membership-attendance`; the card `AttendanceBlock` went), Liječnička
  svjedodžba (`membership-row-medical` → `membership-medical`), Odrasle osobe (`membership-row-adults`), Tko plaća članarinu
  (`membership-row-payer`: 31.6 pt chips → Choices `membership-payer-<id>`, a tap saves as before), Moji kontakt podaci
  (`membership-row-contact`; the five fields at 50 pt, Spremite kontakt podatke the bottom button), Ispravak podataka
  (`membership-correction-open` → **one question per screen**: Što ispravljate? chosen rows `membership-fix-field-<F>` → each value →
  Napomena → Pošaljite ispravak tajniku; the 28.8 pt Odustani link → Natrag), Moji zahtjevi (`membership-row-requests`), Pristup roditelja
  (the system `Switch` → **a switch row** `membership-keep-switch`; off of age asks on the page with the old alert's words), Popis članova
  (`membership-list`), Istupanje iz kluba (`membership-row-leave` → its page; the request asks on the page with the old alert's words); the
  record's footnote, the adults' note and the keep switch's hint → Što je ovo?; the payer's, the contact's, the correction's and the
  leave's hints stay on their own pages.
- **The medical block** (A 246–248, 120): a card on a page → **a page of its own** (`components/MedicalBlock` takes `title`, `onBack`,
  `name`, `kept` and Što je ovo?'s callbacks): the status box → **the answer in its tone with its word** ("Uskoro istječe" amber, the line
  "Istječe za 14 dana (…) · Luka Horvat"); each exam's lines with 29.6–30 pt buttons 8 apart → **a row** → its page with **Potvrdi s
  papira** (now asking: "Potvrditi pregled s papira?") and **Obriši** (asking, as before) at the bottom; "Upiši pregled" / "Upiši datum
  pregleda" (36.8 pt) → **the bottom button** → **Datum pregleda** (a DateStep from today back five years, the API's range; the typed
  dd.mm.gggg behind the row "Upišite datum") → **Vrijedi do** (a DateStep from the exam to the worked-out day: shorter only; the worked-out
  day sends no FitUntil, as the empty field did) → a minor's **Privola predana** (a switch row, on) → **Spremi** (a refusal on the step: it
  was an alert); "▸ Tko je gledao zdravstvene podatke" (≈ 17 pt) → **a row** → its page. The staff's closed state ("Prikaži") went from the
  block: the member's row has been the Prikaži since task 52.
- **Popis članova** (A 256): the club (20 pt) and "Članova: n" (12 pt) → **the answer** (closed: its sentence); the ListRows with a 12 pt
  category → lines in one card (no target, as before).
- The help article "children": steps 1, 2 and 4 say the steps as built (one question per screen; Odrasle osobe uz dijete › Dodaj
  odraslu osobu; Povuci on the invitation's page), HR and EN.
- `api/bin/e2eTask05.sh` (the add form's steps, the adults' page, the invitation's tile, the own account's row; the grandmother's "Ukloni
  mene" on her own adult page), `e2eTask20ui.sh` step 4 (Članstvo's row Liječnička svjedodžba, the date typed in its row, Dalje, Dalje,
  Spremi) and step 5 (`membership-row-attendance`, `membership-row-medical`), `e2eTask25ui.sh` (the club's tile before its page),
  `e2eTask17ui.sh` (Članstvo's Dolasci row).
- Tests that read the sources: `utils/__tests__/rosterView.test.ts` (the block's one read through `useMemberMedical`, MemberScreen's
  `kept`; the membership's failure row), `utils/__tests__/tone.test.ts` (the files drawing words with `linkColor` 18 → 16: ChildOverview's
  and the block's links became rows), `stores/__tests__/navigationProps.test.ts` (HelpLinks 3 → 2: Moja djeca's went into Što je ovo?).
- Old code out: the old screens' `ChildrenScreen/styles` imports (Članstvo has its own `styles.ts`, Moja djeca `pageStyles.ts`; the shared
  `styles.ts` stays for the screens still drawing it), `AttendanceBlock` (the membership card; `useMemberAttendance` and `AttendanceNumbers`
  stay), the block's closed state and its `cardStyle` / `titleStyle` / `opened` props, the texts `children.{fieldIAm,fieldRelation,
  fieldLevel,fieldForChildren,addTitle,inviteTitle,ownTitle}`, `childOverview.openConsents`, `medical.{show,fitHint,fitInvalid}` and
  `membership.correctionOpen` (the app's; the console keeps its own); the child row's 36 pt initial circle (decoration: the name says it).

### Fixed
- **Odbij on an adult's invitation refused it at once**: it asks on the page.
- **Potvrdi s papira confirmed an exam at once**: it asks on the page.
- **The child's adults spun forever when their read failed**: the failure is said, with Pokušajte ponovno.
- **The parent's medical block drew nothing when its read failed, and "Tko je gledao" said "Nitko iz kluba još nije gledao ove
  podatke." on a failure**: both say it, with Pokušajte ponovno (a tap).
- **The child's occurrences were always in the first person's colour**: the child's own, as on Početna and in Raspored.

### Tested
- `npm test`: **932** pass, `# fail 0` (891 before: 41 new in the three test files); `npm run typecheck` clean;
  `bin/CheckI18nKeys.sh --all` passes.
- `npm run bundle:ios` bundles (1 355 modules; 1 348 at task 58).
- `npm run build:web` exports 823 modules (816 before) and its `postWebExport.js` stops exactly where it stopped before the first
  edit, at the open host check ("the coding bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), and
  nowhere else.
- **The six fingerprints are the same before the first edit and after the last**: coding iOS
  `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both
  times); development iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- `api/bin/rehearsal.sh` (its own MySQL, the API on 5190): 224 of 226; R13.6 and R13.8 fail before the 12th of a month (the fee is due
  on the 15th, the check runs at today + 10), as in tasks 46–58: not this step's.
- The UI scripts on throwaway MySQLs (`withScratchDb.sh -- withLocalServers.sh`, `PUSH_SEND=0 JOBS=0`; `--metro` for 05, `--app --srv`
  for the rest), before the first edit → after the last: **`e2eTask05` 35 → 35**, **`e2eTask20ui` 10 → 10**, **`e2eTask25ui` 11 → 11**,
  **`e2eTask17ui` 9 → 9** of 10 (its one failure both times is the Evidencija check task 45 found failing before 15:00; it ran at about 02:20
  and 04:15). A first run after the build had `e2eTask20ui` at 8: the script tapped Članstvo's medical row while the certificate was still
  loading (the row is off until it is read, so the page never reads twice); the row now carries `membership-row-medical` only once read
  (`-loading` before), and the script waits for it: 10.
- **The logged looks, counted** (a throwaway database, `trener1@`, Grupe › U11 › Luka): the member's page alone 0 rows in
  `SensitiveAccessLog`; Liječnička svjedodžba opened, Natrag, opened again 1; opened once 1; an exam's page and Potvrdi s papira's question
  in a new opening 1 each -- task 52's rule unchanged. The parent's certificate is not logged (her own child).
- **Looked at** (`app/bin/webShot.mjs`, throwaway MySQLs, the accounts' Size, theme and language set there): Moja djeca (the list, Što je
  ovo?, Luka, the club's page and its rows, Dolasci, Odrasle osobe uz dijete, an adult's page, Ukloni's question, Dodaj odraslu osobu's five
  steps, Vlastiti račun djeteta, Dodaj dijete's steps), Članstvo (the answer, the rows, Ispravak podataka, Tko plaća članarinu, Moji kontakt
  podaci, Istupanje iz kluba and its question) and the medical block (the page, an exam's page, Upiši datum pregleda's three steps, Tko je
  gledao) as `mama.horvat@`; the grandmother's child, club page, her own adult page (Ukloni mene only) and Članstvo (no medical row) as
  `baka.horvat@`; Dino's own Članstvo as `dino.maric@`; Popis članova closed and open as `blagajnik@` (an adult own member); the staff's
  block, an exam's page and Potvrdi s papira's question as `trener1@` in "Klub"; at 393 and 1 280 pt, light and dark, Manja, Srednja and
  Veća, HR and EN.
- Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql` (as in tasks 57 and 58): it still lists 524 procedures.
- Not checked: a phone (`UPUTE.md` §6 "Zadatak 59"), VoiceOver, Android's back (the levels are the `SwipeBackWrapper` nesting of tasks
  56–58), the iOS date steppers' feel.

## [0.0.1] — Task 58: one-hand layout, step 13 of 21: Članarine i uplate (each member a row; the member's page: the answer and the state's word, each open charge a row → its Uplatnica or its Podaci za uplatu, Više › Ostala terećenja, Uplate, Kartica), Uplatnica (the answer, the barcode as before, the five values as rows that copy, Podijeli PDF at the bottom, Više › Podijeli sliku barkoda) and Privole (what is missing one purpose per screen, Pristajem · Ne pristajem, then Spremite odgovore; the optional purposes as switch rows; Više › Tekstovi privola, Povijest, Pravila kluba); the reference copied from Početna 3 → 3 taps, two missing consents 3 → 3 (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask11ui.sh`, `e2eTask12ui.sh`, `e2eTask13ui.sh` and `e2eTask14ui.sh` that name a testID this step moved). No
package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build was
looked at and counted in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Članarine, Uplatnica, Privole", §3's
Članarine, Uplatnica and Privole lines, §4 (money and the law), §6 questions 21 and 22, Appendix A.20 (items 196–207) and A.21 (items
208–213), §7.4. **Who sees what is unchanged**: the fees and the slips are the API's rows (own, a full guardian's children, a helper only
as the named payer; 117302 otherwise, shown as the page's retry row with the API's sentence), a slip's state is the API's; Privole own and
a full guardian's children, a helper none; **signing only with the API's `CanSign`** (a 16-17-year-old's own account and the guardian of
an adult read, with the reason on the page). **What is sent is today's**: a switch row is today's one-item `consents.set` (a new row each
time), **Spremite odgovore is today's call item for item** (one item per missing purpose; the notice and the rules given), only an optional
purpose's "ne" is now chosen, never assumed; the slip's five values are exactly what the barcode carries. No new API call; no medical or
criminal-record data on these screens.

### Added
- **`utils/feesView.ts`** (pure, `utils/__tests__/feesView.test.ts`, 21 tests): Članarine's rows, the member's answer and state, what is
  open, a charge's row and where it opens, Više, the pay data's copy rows, the payments' and the card's lines; the Uplatnica's state,
  answer, five copy rows, the file's name; the pages' Što je ovo? texts. **`utils/consentsView.ts`** (pure,
  `utils/__tests__/consentsView.test.ts`, 16 tests): Privole's rows, who signs and why not, the states, the switch rows, the questions
  (their answers, the walk, `saveReason`, **`missingItems` = the old call**), the texts and versions, Povijest, Što je ovo?.
- **`components/CopyRow`**: a value to copy, the whole row the target -- the label its title, "Kopiraj" / "Kopirano" (good, 2 s) its
  value, the value itself under them at the body size; the Uplatnica's five and Podaci za uplatu's.
- **Članarine's levels**: **Podaci za uplatu** (`fees-pay-<c>`, a charge with no reference: Primatelj, IBAN, Model i poziv na broj,
  Iznos as copy rows), **Ostala terećenja** (`fees-earlier`), **Uplate** (`fees-payments`, a cash confirmation's row), **Kartica**
  (`fees-card`).
- **Privole's levels**: each next question (`consents-ask-page`), **Spremite odgovore** (`consents-save-page`: Vaši odgovori
  `consents-answers`, the bottom button, `consents-save-error`), a purpose's text page (`consents-purpose-<p>`), **Tekstovi privola**
  (`consents-texts-page`), **Povijest** (`consents-history`).
- Što je ovo? on Članarine (`fees-what-is`, both pages), the Uplatnica (`slip-what-is`) and Privole (`consents-what-is`, both pages).
- Texts (HR, EN): `fees.cardTitle`, `consents.{askStep,required,answerYes,answerNo,answerConfirm,yourAnswers,answerAll,historyTitle,
  textsTitle}`; `fees.title` "Članarine" → "Članarine i uplate" (EN "Fees" → "Fees and payments", as the Izbornik row).

### Changed
- **Članarine i uplate, the list** (A 196, 197) on a `Page`: each member's ≈ 117 pt card → **a row** (`fees-member-<m>`: the name, "NK
  Primjer · vi ste platitelj", "Otvoreno: 55,00 €" in the state's tone with "dospjelo 20,00 €" / "sljedeće dospijeće …" under it, or
  "Sve je podmireno." / "U pretplati: …" good; `fees-open-<m>`, `fees-due-<m>`, `fees-settled-<m>` went into the row); the lead → Što
  je ovo?; **the footnote "Novac ide izravno na račun kluba. …" stays on the page** (`fees-footnote`; §4); a failed read a retry row
  (`fees-error`).
- **The member's page** (A 198–202): the name card → **the answer** "Ukupno za platiti: 55,00 €" (`fees-balance`) with the name and the
  club its line, the state's badge (12 pt, red on pale red) → **its word in its tone** (`fees-state`: "duguje" amber, "duguje dugo" red);
  each open charge's card with its 40 pt **Plati** and the inline pay box (11 pt labels, the values selectable only by a long press) →
  **a row** (`fees-plati-<c>` on the row, inside `fees-charge-<c>`; `fees-charge-amount-<c>` / `-due-<c>` went into it: the amount left
  its value, "dospjelo …" its word, "plaćeno … od … · uračunat popust …" its line) → **its Uplatnica** (a reference) or **its Podaci za
  uplatu** (none; `fees-iban-<c>`, `fees-reference-<c>` on those rows), "Klub još nije upisao račun: pitajte blagajnika." a line
  (`fees-no-account`); "Ostala terećenja" and "Uplate" (inline cards) and "Prikažite karticu (n)" (≈ 32) → **Više rows** with their count
  (`fees-earlier-open`, `fees-payments-open`, `fees-card-toggle`) → their levels; "Potvrda o uplati (PDF)" (≈ 32 link) → **a row** ↗
  (`fees-payment-pdf-<p>`); the pay, payments and card hints → Što je ovo?.
- **Uplatnica** (A 203–207): the head card with the 28 pt amount → **the answer** (the amount left, "Rok plaćanja: …" its line;
  `slip-amount`, `slip-due` went into it) and a card with the club, the member, the charge, "Već plaćeno" (`slip-head`); a dead slip's
  card → **its state as the answer** in its words and tone (`slip-state-<state>`); the barcode unchanged (black on white, the app's width);
  its hint → Što je ovo?; "Podaci za plaćanje": the 11 pt labels and the 32 × 76 pt **Kopiraj** buttons → **copy rows** (`slip-copy-<key>`
  on the row, `slip-copy-<key>-value` the value; the IBAN still copied raw); **Podijeli PDF** (≈ 40) → **the bottom button**
  (`slip-share-pdf`, busy while it shares), **Podijeli sliku barkoda** (≈ 42) → **Više › a row** ↗ (`slip-share-png`, "Pripremam…" its
  line); "Šifra namjene: OTHR" and **the footnote "Novac ide izravno na račun kluba …" stay on the page** (`slip-purpose`,
  `slip-footnote`; §4, where §2 had put the footnote in Što je ovo?); the error a retry row (`slip-error`).
- **Privole** (A 208–213): the list's cards → **rows** (`consents-member-<m>`, "Nedostaje odgovora: n" in red with its words); the lead
  and the drafts' note → Što je ovo?; a member: the name card → **the answer** (`consents-member-name`), the read-only reason a card on the
  page (`consents-cannot-sign`); **"Čeka vaš odgovor": one card of ≈ 31 pt switches, each purpose's text behind a 22 pt link, an
  unanswered optional one saved as "ne" by "Spremite odgovore" → one purpose per screen** (`consents-missing`: the first on the page,
  each next a level; "Pitanje 1 od n", the purpose, its whole text with its version `consents-text-<p>`, **Pristajem · Ne pristajem**
  `consents-pending-<p>-yes|-no` or **Potvrđujem** for the notice and the rules; `consents-pending-<p>` moved from the switch to the
  question), then **Spremite odgovore** at the bottom of its own level (`consents-save-missing`, off offline and until every purpose is
  answered); **Sve privole**: the switches → **switch rows** for the optional purposes with `CanSign` (`consents-switch-<p>`, sent at
  once; a reader's disabled switches → rows to the text), the notice and the rules **rows to their text** (`consents-open-<p>`), the
  state (12 pt) → **the row's second line** in its tone (`consents-state-<p>`); "Pročitajte tekst" (≈ 22) → **Više › Tekstovi privola**
  (`consents-texts`, a row per text `consents-text-<p>-read`, the text `consents-text-<p>-read-body`); "Prikažite povijest (n)" (≈ 32) →
  **Više › Povijest** (`consents-history-toggle` → `consents-history`); "Otvorite pravila kluba (…)" (≈ 32) → **Više › Pravila kluba ↗**
  (`consents-rules-file`; on a phone with the form closed its line says why; it was the page's error on top); the switches' and the
  history's hints → Što je ovo?. `components/ConsentTextBlock` stays (the sign-up form uses it).
- `fees.payHint` no longer says "dodirnite „Plati”" ("dodirnite članarinu, otvorit će se uplatnica"); `fees.cardHint` corrected (task 14
  shows the payments: "Uplate s izvatka banke i u gotovini vide se ovdje čim ih klub upiše."); `consents.missingLead` and
  `consents.missingHint` say the questions come one at a time and each answer is recorded (they said what is left off is saved as "ne").
- `api/bin/e2eTask11ui.sh` step 6 (the text through `consents-texts`, the address again, the switch row a click) and step 8
  (`consents-pending-live_stream-yes`, then `consents-save-missing`); `e2eTask12ui.sh` step 6 (`fees-charge-<c>` for the amount, the
  charge's row `fees-plati-<c>` → the Uplatnica's `slip-copy-reference-value` / `-iban-value`, the list's row `fees-member-<m>` for what
  is open and overdue); `e2eTask13ui.sh` step 2 (the due day from `slip-amount`); `e2eTask14ui.sh` step 2 (`fees-earlier-open` and
  `fees-payments-open` before their lines).
- `utils/__tests__/tone.test.ts`: the files drawing words with `linkColor` 21 → 18 (the three screens' links and outlined buttons became
  rows and the bottom button).
- Old code out: the three screens' `ChildrenScreen/styles` imports and their own sheets (each has its `styles.ts` now), the slip's
  `STATE_KEY` (now `utils/feesView.ts` `SLIP_STATE_KEY`), the texts `fees.{cardShow,cardHide,plati}` and
  `consents.{historyShow,historyHide,rulesFile}`.

### Fixed
- **Članarine's card hint said payments would show "kad klub počne uvoziti izvatke banke"**: they show since task 14.
- **"Najlakše je barkodom: dodirnite „Plati”"** named a button that is gone: it says to tap the fee.
- **An optional consent left off was recorded as "ne" without being asked**: each is asked (Pristajem · Ne pristajem).
- **The pay data could only be selected by a long press** on Članarine: each value is a row that copies.
- **Privole's "rules file" sentence showed at the top of the page**, far from the link: it is the row's own line.
- **A reader without `CanSign` saw disabled switches** (a target that did nothing): rows to the text, the state in words.

### Tested
- `npm test`: **891** pass, `# fail 0` (854 before: 37 new in the two test files); `npm run typecheck` clean;
  `bin/CheckI18nKeys.sh --all` passes.
- `npm run bundle:ios` bundles (1 348 modules; 1 341 at task 57).
- `npm run build:web` exports 816 modules (809 before) and its `postWebExport.js` stops exactly where it stopped before the first
  edit, at the open host check ("the coding bundle talks to the development API", `ORDERTODO.md` › *Waiting for you* › 37, item 3), and
  nowhere else.
- **The six fingerprints are the same before the first edit and after the last**: coding iOS
  `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both
  times); development iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- `api/bin/rehearsal.sh` (its own MySQL, the API on 5199): 224 of 226; R13.6 and R13.8 fail before the 12th of a month (the fee is due
  on the 15th, the check runs at today + 10), as in tasks 46–57: not this step's.
- The UI scripts on throwaway MySQLs (`withScratchDb.sh -- withLocalServers.sh`, `PUSH_SEND=0 JOBS=0`; `--app --srv --site` for 11ui and
  13ui, `--app --srv` for 12ui and 14ui), before the first edit → after the last: **`e2eTask11ui` 23 → 23**, **`e2eTask12ui` 14 → 15**
  of 15 (before, "the treasurer on the member's page: THE CARD" failed once with `member-fees-open` gone at its click: the treasurer's
  Klub page, which this step does not touch; it passed after), **`e2eTask13ui` 10 → 10**, **`e2eTask14ui` 8 → 8**. The date-dependent
  failures task 45 found did not show (today is the 9th).
- **Counted in the web build** (`npm run build:web`'s preview, a throwaway MySQL) as `mama.horvat@`: **the open fee's reference copied
  from Početna 3 → 3** (Za platiti, Plati, Kopiraj → Za platiti, the charge's row, the Model i poziv na broj row: "Kopirano"); **the slip's
  PDF 3 + the download → 3 + the download** (… Podijeli PDF, now the bottom button); **two missing consents (two of Luka's rows removed on
  the throwaway database) 3 → 3** (the two switches and Spremite odgovore → Pristajem, Pristajem, Spremite odgovore: two new rows, both
  "da").
- **Looked at** (`app/bin/webShot.mjs`, throwaway MySQLs, two of Luka's consents removed there so something was missing, a cash payment
  taken as `blagajnik@` so Uplate had a confirmation): Članarine i uplate (the list, Luka's page, Kartica, Uplate with its PDF row),
  the Uplatnica (copying, Više, Što je ovo?), Privole (the list, Luka's page with the first question, the next question, Spremite
  odgovore with the answers, the page after saving, a switch row sent, Tekstovi privola, a text, Povijest) as `mama.horvat@`, Dino's
  (read only, with the reason) as `dino.maric@`, and Članarine and Privole empty as `baka.horvat@`; at 393 and 1 280 pt, light and dark,
  Manja, Srednja and Veća, HR and EN (the account's settings set on the throwaway database).
- Not checked: a phone (`UPUTE.md` §6 "Zadatak 58"), VoiceOver, Android's back (the levels are task 56's `SwipeBackWrapper` nesting),
  the share sheet on a phone (the web build downloads).

## [0.0.1] — Task 57: one-hand layout, step 12 of 21: Glas kluba -- Anketa (the notice on top and on each of its pages, the question as the answer, the options as Choices or chosen rows, Pošaljite odgovor at the bottom → the answer's own asking page Odustani · Pošalji odgovor, Rezultati and Tko je što odabrao rows to their pages, Više › Zatvorite anketu asking), Ankete (the club bar, rows, ＋ Nova anketa at the bottom), Nova anketa one question per screen (Pitanje → Odgovori → Kome? → Kako? → the summary, leaving asks), Odluke kluba ("Klub" ☰ › Odluke the active club's) and Odluka (read only, the text following the Size, the links as rows); answering a poll from Početna 4 → 4 taps (2026-12-09)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
one line of `api/bin/e2eTask24ui.sh` whose mother now taps the Rezultati row before reading a result). No package and nothing the
fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build was looked at and counted in
headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Glas kluba", §3's Anketa and Nova anketa lines, §4, §6 questions 16,
17 and 24, §7.1 found 2, 3, 4, 6 and 7, Appendix A.19 (items 183–195), §7.4. **Who sees what is unchanged**: a poll and its parts are
the API's (its recipients P, PL, C, TM, B as asked, never H, never the author; its managers the author, PR, SE: `my.IsManager`; the
answer while `my.CanAnswer`, else the API's refusal; the results when `my.ResultsVisible`; who chose what only when the API sends
`people`: a NAMED poll's manager); Ankete for PR SE C TM as before (the API: PR SE every poll, C TM their own), ＋ Nova anketa for
`access.CanAsk`; the form's audience from `options` (a coach only their groups, Uprava only with `MayBoard`) and prefilled as before;
Odluke as the API's `decisionsMine` (the board every decision, members, parents and staff the "members" ones), a link's `Visible`
and the advising poll's `CanOpen` as before. **The answer is sent ONCE with exactly today's `glasService.answer(id, picked)`**; **a
decision is never edited** (no front end offers it). No new API call; no medical or criminal-record data on these screens.

### Added
- **`utils/pollView.ts`** (pure, `utils/__tests__/pollView.test.ts`, 15 tests): Anketa's answer and lines, which part of the answer
  shows, a pick and the body sent, the chosen answers' words, Rezultati, Tko je što odabrao, the anonymous sentence, Više; Ankete'
  answer and rows. **`utils/pollFormSteps.ts`** (pure, `utils/__tests__/pollFormSteps.test.ts`, 14 tests): Nova anketa's draft, its
  prefill, the audience, the steps and the way back, `stepReason` (the old chain), `pollCreateInput` (the old `create` body), the
  summary's and the preview's lines. **`utils/decisionView.ts`** (pure, `utils/__tests__/decisionView.test.ts`, 11 tests): Odluke'
  club filter and rows, Odluka's answer, links, entered line and advising poll, both pages' Što je ovo? texts.
- **`components/PollNotice`**: "Anketa: savjetodavno, nije odluka kluba" (and on Anketa's top its second sentence) in the notice tone,
  word for word; on Anketa and each of its pages, on Nova anketa's first step and summary.
- **Anketa's pages** (inner levels): **Poslati odgovor?** (`poll-send-page`: Vaš odgovor and the chosen answers `poll-send-chosen`,
  "Odgovor se šalje jednom …", **Odustani · Pošalji odgovor** `poll-send-no` / `poll-send-ok`, a failure on the page
  `poll-send-error`); **Rezultati** (`poll-results-page`: the question with "odgovorilo n od m", each option a card with its bar
  `poll-result-<o>`); **Tko je što odabrao** (`poll-people`, each person `poll-person-<id>`); **Zatvoriti anketu?** (`poll-close-page`,
  "Odgovori se više ne primaju …", **Odustani · Zatvori anketu** `poll-close-no` / `poll-close-ok`, `poll-close-error`).
- **Nova anketa's steps** (`klub-poll-question-page`, `-options-page`, `-audience-page`, `-how-page`, `klub-poll-summary`), each with
  **Dalje** (`klub-poll-<step>-next`) off with its reason above it; the summary's rows (`klub-poll-summary-question|options|audience|how`)
  reopen their step with **Gotovo**; **"Odbaciti anketu?"** (`klub-poll-leave-ask`, Odustani · Odbaci) when leaving with a draft.
- **Odluke kluba's Koji klub?** (`decisions-club-page`, `Choice`s `decisions-club-<id>`); Što je ovo? on Odluke (`decisions-what-is`) and
  Odluka (`decision-what-is`).
- Texts (HR, EN): `polls.{sendAsk,closeAsk,closeOk,clubCount}`, `polls.form.{parents,needSections,audienceAsk,howAsk,rowOptions,rowHow,
  afterAnswer,afterClose,openForValue,done}`, `decisions.{linkHidden,pollHidden}`; `polls.sendOk` "Da, pošaljite" → "Pošalji odgovor"
  (EN "Yes, send it" → "Send the answer").

### Changed
- **Anketa** (A 183–189) on a `Page`: the notice card stays on top (`poll-notice`); the question card → **the page's answer**
  (`poll-question`) with the club, the author and the day as its line, the kinds, the state (`poll-state`) and "Pitani ste kao …" as
  lines; the ≈ 32 pt options 6 apart → **`Choice`s** (one answer, 58 pt) or **chosen `Row`s** (several, 56 pt; `poll-pick-<o>` kept);
  "Pošaljite odgovor" (45 pt in a card, dimmed only) → **the bottom button** (`poll-send`) with "Odaberite …" above it while off; the
  inline 12 pt confirmation and "Da, pošaljite" with no Odustani → **the answer's own asking page** (`poll-send-ok` moved onto its
  Pošalji odgovor); the answered card → "Vaš odgovor" with "Odgovorili ste …" in the good tone (`poll-answered`); the refusal → the
  page's notice (`poll-cannot`); the results card → **a Rezultati row** (`poll-results`) → its page, or the hidden line
  (`poll-results-hidden`); "▸ TKO JE ŠTO ODABRAO (n)" (≈ 26) → **a row** (`poll-people-toggle`) → its page (`poll-people`); "Zatvorite
  anketu" (42, unasked) → **Više › a danger row** (`poll-close`) → its asking page; "Ova anketa je savjetovala odluku kluba ›" (12 pt
  link) → **Više › a row** (`poll-decisions`); a failed read a retry row (`poll-error`).
- **Ankete** (A 190): **the club bar**; "Ankete: n" the answer with **the notice as its line**; ＋ Nova anketa (45 at the top) → **the
  bottom button** (`klub-polls-new`); the setup note a line (`klub-polls-setup`); ListRow (closed dimmed) → **`Row`s** (the state's
  words first, the line whole, not dimmed; `klub-polls-row-<id>`); one spinner on the first load (a pull shows its own); a failure a
  retry row (`klub-polls-error`).
- **Nova anketa** (A 191–193): about eleven questions on one screen → **one per screen**: Pitanje (`klub-poll-question`) → Odgovori
  (50 pt fields `klub-poll-option-<i>`, ✕ (≈ 26 × 22) → a 44 pt `RoundButton` `klub-poll-option-remove-<i>`, "＋ Dodajte odgovor"
  (≈ 27) → a row `klub-poll-option-add`) → Kome? (scope chips → a `Segment` `klub-poll-scope-<s>`, section and group chips → chosen
  rows `klub-poll-section-<id>` / `klub-poll-group-<id>` with "Članova: n", the audience switches → switch rows `klub-poll-<To…>`) →
  Kako? (the multiple and anonymous switches → switch rows `klub-poll-multiple` / `klub-poll-anonymous`, the results chips → a
  `Segment` `klub-poll-results-<w>`, the days' chips → half `Choice`s two to a row `klub-poll-days-<n>`) → the summary (the preview
  card `klub-poll-preview` with `klub-poll-helpers`, why it cannot go `klub-poll-blocked`, **Postavite anketu** at the bottom
  `klub-poll-send`); a send failure on the page (`klub-poll-error`; it was an alert). The prefill and what is sent are the old form's.
- **Odluke kluba** (A 194): **"Klub" ☰ › Odluke** is `{ screen: 'decisions', activeClub: true }` (`navigation/appTabs.ts` KLUB_MENU,
  `stores/useAppNavigationStore.ts`), and AppContent hands the screen the active club's id and its club bar; the info card → Što je
  ovo?; the club chips (≈ 32) → **Klub: Svi klubovi** a row (`decisions-club`) → Koji klub?; ListRow (replaced dimmed) → `Row`s (📜, the
  line whole, not dimmed; `decisions-row-<id>`); one spinner on the first load (two before); a retry row (`decisions-error`); the empties
  `decisions-no-club`, `decisions-none`.
- **Odluka** (A 195): the replaced banner → a row to the newer one (`decision-replaced-by`); the title → the answer
  (`decision-title`); "ispravlja odluku …" (12 pt, blue or grey) → a row (`decision-replaces`), and **a link I may not read is a card
  saying "Tu odluku vidi samo uprava."**; **the text follows Veličina** (an inline 16 pt; `decision-text`); the files (42 pt buttons)
  → `Row`s ↗ (`decision-file-<id>`, "Otvara se…" while it opens); "Upisao/la …" a line (`decision-entered`); the advising poll's card →
  a row with its question, counts and the notice (`decision-poll`), or a card with "Niste bili pitani u toj anketi, pa je ne možete
  otvoriti."; the footnote → Što je ovo?.
- `utils/decisions.ts`' word functions take a plain translator (no `TFunction`), so the pure module can call them.
- `utils/__tests__/tone.test.ts`: the files drawing words with `linkColor` 22 → 21 (Anketa's link became a Row).
- `api/bin/e2eTask24ui.sh` step 3: the mother waits for and taps the Rezultati row (`poll-results`) before reading `poll-result-<o>`.
- Old code out: the five screens' `MessagesScreen/styles` imports (Anketa, Ankete and Nova anketa share `screens/PollScreen/styles.ts`,
  Odluke and Odluka `screens/DecisionScreen/styles.ts`) and that sheet's `inputRow`, `inputFlex`, `switchRow`, `switchLabel`,
  `optionRemove`, `addOption` (only the old poll form used them).

### Fixed
- **Answering a poll asked with a 12 pt sentence and "Da, pošaljite" with no Odustani**: it asks on its own page.
- **Zatvorite anketu closed at once and for good**: it asks.
- **Leaving Nova anketa lost the question and answers unasked**: it asks.
- **"Klub" ☰ › Odluke listed every club's decisions** (it passed no club): the active club's.
- **Nova anketa said "Odaberite grupe." for Sekcije** too: "Odaberite sekcije.".
- **The poll form's audience said "Roditelji i pratnja"** while its hint says pratnja gets no polls: "Roditelji i skrbnici" (the key
  `ToParents` stays; the announcements' "Roditelji i pratnja" is right there and stays).
- **The poll's disabled send looked enabled**: a dimmed bottom button with its reason above it.
- **A decision's text did not follow the Size setting** (an inline 16 pt); **a link to a decision I may not read was grey only**.
- **Odluke kluba showed two spinners on the first load.**

### Tested
- `npm test`: **854** pass, `# fail 0` (814 before: 40 new in the three test files); `npm run typecheck` clean;
  `bin/CheckI18nKeys.sh --all` passes.
- `npm run bundle:ios` bundles (1 341 modules); `npm run build:web` exports 809 modules (803 before) and its `postWebExport.js`
  stops exactly where it stopped before the first edit, at the open host check ("the coding bundle talks to the development API",
  `ORDERTODO.md` › *Waiting for you* › 37, item 3), and nowhere else.
- **The six fingerprints are the same before the first edit and after the last**: coding iOS
  `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both
  times); development iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- `api/bin/rehearsal.sh` (its own MySQL, the API on 5199): 224 of 226; R13.6 and R13.8 fail before the 12th of a month (the fee is due
  on the 15th, the check runs at today + 10), as in tasks 46–56: not this step's.
- `e2eTask24ui.sh` on a throwaway MySQL (`withScratchDb.sh -- withLocalServers.sh --app --srv`, `PUSH_SEND=0 JOBS=0`): **10 of 10 before
  the first edit and 10 of 10 after the last** (the mother's answer through the asking page's `poll-send-ok`, the results through the
  Rezultati row).
- **Counted in the web build** (Metro, a throwaway MySQL) as `mama.horvat@`: answering the open poll from Početna takes **4 taps before
  (the row, the option, Pošaljite odgovor, Da, pošaljite) and 4 after (the row, the option, Pošaljite odgovor, the asking page's Pošalji
  odgovor)**.
- **Looked at** (`app/bin/webShot.mjs`, throwaway MySQLs): Anketa (one answer, several, the asking page, answered, closed, Rezultati,
  Tko je što odabrao, Zatvoriti anketu?, the anonymous sentence, a refusal), Ankete, every step of Nova anketa with its reasons, the
  summary, leaving, Odluke kluba ("Moje" and "Klub" with the club bar) and Odluka (both links, the advising poll, Što je ovo?) as
  `mama.horvat@`, `baka.horvat@` (no polls on Početna, refused on a poll's address, no decisions), `trener1@`, `tajnik@` and `predsjednik@`;
  at 393 and 1 280 pt, light and dark, Manja, Srednja and Veća, HR and EN (the account's language switched in Postavke). Found and
  fixed on the way: the five day Choices squeezed into one row ("14 d." broke): two to a row now.
- Not checked: a phone (`UPUTE.md` §6 "Zadatak 57"), VoiceOver, Android's back (the levels are task 56's `SwipeBackWrapper` nesting).

## [0.0.1] — Task 56: one-hand layout, step 11 of 21: announcements -- Obavijest (the answer, the body following the Size, the files as rows, Za and Dobili ste je kao, Više › Prije ispravka, Tko je pročitao, Ispravi, Povuci obavijest asking on its page), Obavijesti kluba (the club bar, rows, ＋ Nova obavijest at the bottom) and Nova obavijest (Naslov autofocused and Tekst on the page, Pošalji at the bottom above the keyboard, Kome a row → Kome?, Više › Slike and Važna obavijest, leaving asks); the quick announcement 6 → 5 taps (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask19ui.sh` whose coach step now takes the form's Kome row before the groups). No package and nothing the
fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build was looked at and counted in
headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Announcements" and "The coach on the field, counted", §3's Obavijest
and Nova obavijest lines, §6 questions 13 and 24, Appendix A.18 (items 172–182), §7.4. **Who sees what is unchanged**: an
announcement and its parts are the API's (the recipients P, H, PL, C, TM, B as targeted, the author, PR, SE); Obavijest's Više by exactly
the old cards' rules (Prije ispravka when the API sends edits, Tko je pročitao when it sends the counts: `my.CanSeeSeen`, never a
contact; Ispravi and Povuci obavijest for `my.CanManage`: the author, PR, SE); a withdrawn one's text hidden from its recipients as the
API says; Obavijesti kluba for PR SE C TM as before (the API: PR SE every one, C TM their own), ＋ Nova obavijest for `access.CanWrite`;
the form's audience from `options` (a coach only their groups, Uprava only with `MayBoard`) and prefilled as before; the preview's counts
and channels as before. **Opening an announcement still calls `seen` once** (a recipient's first open). No new API call (Tko je
pročitao's retry reads `seen-by` again on a tap); no medical or criminal-record data on these screens.

### Added
- **`utils/announcementView.ts`** (pure, `utils/__tests__/announcementView.test.ts`, 27 tests): Obavijest's answer, lines, Facts and
  Više; a person on Tko je pročitao; Obavijesti kluba's answer and rows; the form's audience (`emptyAudience`, `prefillAudience`,
  `audienceOf`, `scopeEmpty`, `nobody`, `shownAudiences`, `scopesOf`), `blockedReason` (the old chain), `komeValue`, `previewLines`, the
  pictures, `leaveAsks`, the pages' way back, Što je ovo?'s texts.
- **Obavijest's pages** (inner levels): **Prije ispravka (n)** (`announcement-edits`, `announcement-edit-<id>`); **Tko je pročitao**
  (`announcement-seen-card`: "Otvorilo 12 od 14" the answer `announcement-seen-counts` with "E-poštom poslano: n", each person a card
  `announcement-seen-<id>`, a failed read a retry row `announcement-seen-failed`); **Povuci obavijest** asking on its page
  (`announcement-withdraw-page`: "Povući obavijest?", the old hint, Razlog (nije obavezno) `announcement-withdraw-reason`, **Odustani ·
  Povuci obavijest** `announcement-withdraw-no` / `announcement-withdraw-ok`, a failure on the page `announcement-withdraw-error`).
- **Nova obavijest's pages**: **Kome?** (`klub-announcement-audience-page`: Cijeli klub · Sekcije · Grupe a `Segment`
  `klub-announcement-scope-<s>` where offered, the sections and groups chosen rows with "Članova: n", the audiences switch rows, the
  preview, **Gotovo** `klub-announcement-audience-done`, Što je ovo? with the audience's hint); **Slike** (`klub-announcement-photos-page`:
  **Odaberite slike** at the bottom `klub-announcement-photos`, off at five with "Najviše 5 slika.", each picture a row with its thumbnail
  and Ukloni `klub-announcement-photo-<i>`); **"Odbaciti obavijest?" / "Odbaciti ispravak?"** (`klub-announcement-leave-ask`, Odustani ·
  Odbaci) when leaving with something typed or a picture picked (the button, the edge swipe, Android's back, Esc, VoiceOver's Z: the form
  is a level over an empty one, as the event form).
- Texts (HR, EN): `ann.{forLabel,youAsLabel,seenValue,seenMailed,seenFailed,clubCount,fileOpening,withdrawAsk}`,
  `ann.audienceShort.{parents,players,coaches,board}`, `ann.form.{audienceAsk,done,people,noneChosen,groupMembers,photosTitle,photosCount,
  photosPick,photosFull,photoRemove,photoRemoveSaid,leaveNewTitle,leaveNewBody,leaveEditTitle,leaveEditBody,leaveOk}`.

### Changed
- **Obavijest** (A 172–177) on a `Page`: the title (15 pt) with "❗" and the author line (12) → **the answer** (`announcement-title`);
  the withdrawn notice → a line in the danger tone (`announcement-withdrawn`), "✎ Ispravljeno" (12, bold) → a line in the warning tone
  (`announcement-corrected`); **the body follows Veličina** (an inline 16 pt until now; `announcement-body`); the files (42 pt buttons 8
  apart) → **`Row`s "📎 name" ↗** (`announcement-file-<id>` kept); "Za: …" and "Dobili ste je kao: …" (12) → **`Facts`**; the cards
  "▸ PRIJE ISPRAVKA (n)", "TKO JE PROČITAO" (with Prikaži / Sakrij popis, 42) and ✎ Ispravi / Povuci obavijest (42, 8 apart) → **Više**
  rows (`announcement-edits-toggle`, `announcement-seen-toggle` now the Tko je pročitao row with "Otvorilo n od m", `announcement-correct`,
  `announcement-withdraw` a danger row); a failed read → a retry row (`announcement-error`).
- **Obavijesti kluba** (A 178): the title "Obavijesti kluba"; **the club bar**; the spinner only before the first rows (a pull shows its
  own, a re-read keeps the rows); "Obavijesti: n" the answer, "Klub je u pripremi: …" its line; ＋ Nova obavijest (45 pt at the top) →
  **the bottom button** (`klub-announcements-new`); ListRow (two lines cut, withdrawn dimmed) → **`Row`s** (the state's words first, the
  line whole, "❗ Važno" in the danger tone on the right, not dimmed; `klub-announcements-row-<id>`); a failure a retry row
  (`klub-announcements-error`).
- **Nova obavijest** (A 179–182): one long form → **the message on the page**: Naslov (38 pt → 50; **autofocused**, Return → Tekst) and
  Tekst (≥ 140) with **Pošalji / Spremi ispravak the bottom button above the keyboard** (45 pt at the end of the scroll; why it is off
  above it, `klub-announcement-blocked`, the old chain); the audience card (chips ≈ 32 pt, switches ≈ 31) → **Kome** a row
  (`klub-announcement-audience`, "U11 · roditelji · 14 osoba") → Kome?; 🖼 Slike (42) and the 12 pt "remove all" → **Više › Slike**;
  Važno (a 31 pt switch) → **a switch row** (`klub-announcement-important`); "PDF-ove …" → Što je ovo?; the correction's and the setup's
  info cards → lines on the page; the testIDs kept (`klub-announcement-title|body|send|important|<To…>|group-<id>|section-<id>|scope-<s>|
  preview|blocked|error`). The prefill and what is sent are the old form's, line for line.
- `utils/announcements.ts`' `viaLine` / `authorLine` take a plain translator (no `TFunction`), so the pure module can call them.
- `api/bin/e2eTask19ui.sh` step 4: the Kome row (`klub-announcement-audience`) before the coach's groups.
- Old code out: the three screens' `MessagesScreen/styles` imports (each has its own `styles.ts` or sheet) and that sheet's
  `dangerButton` / `dangerButtonText` (the old withdraw panel's, nothing else used them), the texts `ann.for`,
  `ann.youAs`, `ann.seenShow`, `ann.seenHide`, `ann.seenCounts`, `ann.form.photos`, `ann.form.photosClear`.

### Fixed
- **Withdrawing an announcement had no Odustani** and showed a white spinner on pale red: it asks on its own page.
- **Leaving Nova obavijest lost the title and text unasked**: it asks.
- **The announcement's text did not follow the Size setting** (an inline 16 pt).
- **Obavijesti kluba spun on every pull and re-read**, and its failure was a red line with no retry.
- **On the web a pushed screen's `autoFocus` was blurred** by App's "a push dismisses the keyboard" (the field focuses on its mount, the
  parent's layout effect runs after): the form focuses Naslov once more from its mount effect (a phone's native focus came after anyway).

### Tested
- `npm test` 787 → **814**, `# fail 0` (`announcementView.test.ts` 27 new); `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all`
  passes; `npm run bundle:ios` bundles (1 335 modules; 1 332 at task 55's end); `npm run build:web` exports (803 modules; 800 before) and
  its `postWebExport.js` stops where it stopped before the first edit (the open host check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before the first edit and after the last**: coding iOS
  `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both
  times); development iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`): 224 / 226, only R13.6 and R13.8, which fail on the date (before the 12th; tasks 46–55's too).
- UI script on throwaway MySQLs, before → after (the web build): `e2eTask19ui` 8 → **8** (step 4 through the Kome row).
- **Counted in the web build** (`webPage.mjs`, one click per tap, a field not yet focused counts as a tap, typing does not; "Klub" from
  Danas on a throwaway database; before → after): **the quick announcement as `trener1@` with one group 6 → 5** (Poruke, Obavijesti,
  ＋ Nova obavijest, Tekst, Pošalji; Naslov is the focused element on opening; the demo's U9 taken off him there, as task 53 counted);
  **as `predsjednik@` to the whole club 6 → 5**; `trener1@` as seeded (U9 and U11, nothing preselected) 7 → 8 (Kome, U11, Gotovo: the
  audience's own question, §2); each one stored and opened. Esc on a typed form asks "Odbaciti obavijest?", Odustani keeps the title.
- Looked at in the web build (Metro, `webShot.mjs` on a throwaway MySQL; the demo accounts' theme, Size and language set in that
  database) at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća, HR and EN: `trener1@` (the form empty and typed, Kome?, Slike,
  "Odbaciti obavijest?", the correction; his corrected important one with Više, Tko je pročitao, Prije ispravka, Povuci obavijest's page),
  `predsjednik@` (Obavijesti kluba with a withdrawn and two important ones, Kome? with the scopes and Uprava, its groups, his withdrawn one
  without Ispravi / Povuci), `mama.horvat@` (the announcement with Dobili ste je kao, at Veća, a withdrawn one's hidden text) and
  `baka.horvat@` (pratnja: "baka · Luka Horvat"). After both opened it, the author's list said "Otvorilo 2 od 14" (the mother opened it
  twice). A web shot is not a phone check: the keyboard and Pošalji above it, real pictures, the edge swipe and VoiceOver's Z on the new
  levels are `UPUTE.md` §6 "Zadatak 56".

## [0.0.1] — Task 55: one-hand layout, step 10 of 21: Poruke -- O razgovoru (U razgovoru: n → the members → a member's page with Ukloni asking, Dodajte osobe → Dodaj odabrane asking, Utišaj razgovor a switch row, Naziv razgovora with Spremi at the bottom, Izađi and Obriši razgovor kod mene asking), Nova poruka (rows with why, staff's Segment, Klub: → Koji klub?, the three-way offer and a minor's tap on staff as pages, no spinner forever), the chat's poll form one question per screen, the photo viewer's ✕ · ‹ Prethodna · Sljedeća ›, the Obavijesti and Ankete segments (their bottom buttons, loading and failure states, Row rows) (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask18ui.sh` that drove the members, which are now behind U razgovoru, and the three-way offer's dialog, which is
a page now). No package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web
build was looked at and counted in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Poruke", §3's O razgovoru,
photo viewer and Poruke lines, §6 question 24, §7.1 found 1, 2 and 4, Appendix A.16 item 158 and A.17 (items 159–171), §7.4. **Who
sees what is unchanged**: O razgovoru's rows by exactly the old panel's rules (`my.CanManage` for Dodajte osobe and the name, Ukloni
never on myself nor on a guardian rule 2 added, `my.CanLeave` for Izađi, Obriši kod mene for a direct, custom or player conversation
where I am not an auto guardian; 84 combinations held in a test), the people Nova poruka and Dodajte osobe offer are the API's
(`chat.people`: names and why, rule 5), Novi razgovor for staff (`me.Staff`), the three-way offer on 117806 (rule 1), ＋ Nova obavijest
/ ＋ Nova anketa for the same writers ("Klub" mode and an active-club role of president, secretary, coach or team manager), the
segments' rows the API's (never a poll for a helper). **One read more, on a tap only**: a minor who taps a staff member reads each of
that club's player conversations on their own list once (`GET /chat/conversations/:id`, conversations they are in) to offer the one
with that person; Dodajte osobe reads `chat.people` when its page opens (it was read when O razgovoru opened). No medical or
criminal-record data on these screens. The ten safeguarding rules as they were.

### Added
- **O razgovoru's pages** (`ChatInfoPanel`, levels nested in it): **U razgovoru: n** (`chat-members`) → the members as rows
  (`chat-member-<user>`: "Ana Horvat (Vi)", "mama · Luka · 🔒 dodan sam", never a contact; rule 2's hint under them) → **a member's
  page** (`chat-member-page`: the name and why, rule 2's hint for an auto guardian; **Ukloni iz razgovora** at the bottom
  `chat-member-remove` where the old 23 pt ✕ was) → "Ukloniti … iz razgovora?" on the page (`chat-member-remove-ask`, Odustani ·
  Ukloni); **Dodajte osobe** (`chat-add`) → the people as chosen rows (`chat-add-<user>`; a spinner, a retry row `chat-add-failed`,
  "Svi koje možete dodati već su u razgovoru.") → **Dodaj odabrane** (`chat-add-chosen`, its reason "Odaberite barem jednu osobu."
  while none) → **"Dodati odabrane osobe (n)?"** with "Nove osobe vide poruke od trenutka dodavanja. Uz maloljetnog igrača dolaze i
  njegovi roditelji." (`chat-add-ask`; it added at once); **Naziv razgovora** (`chat-rename`, its value the name) → typed
  (`chat-rename-input`) with **Spremi** at the bottom (`chat-rename-save`; "Upišite novi naziv." / the API's 117824 sentence while it
  cannot save); **Izađi iz razgovora** and **Obriši razgovor kod mene** asking on the page with the old alerts' words
  (`chat-leave-ask`, `chat-hide-ask`).
- **Nova poruka's pages** (`NewChatPanel`): Koji klub? (`chat-new-club` → `chat-new-club-<id>`); **the three-way offer** on the page
  (`chat-minor-ask`: "Privatni razgovor s maloljetnikom nije dopušten", the old dialog's sentence, **Odustani · Poruka igraču i
  roditeljima** `chat-minor-no` / `chat-minor-yes`, the API's refusal of it on the page); **a minor's tap on a staff member**: the same
  page offering "Otvori razgovor s roditeljima" where a player conversation with that person is on the minor's list, else the API's
  sentence with Natrag; **Novi razgovor**: Naziv razgovora (`chat-new-title`) → Dalje (`chat-new-next`) → "Tko je u razgovoru?" the
  people as chosen rows → **Otvori** (`chat-new-open`).
- **The chat's poll form one question per screen** (`PollForm`): Pitanje (`chat-poll-question`) → Odgovori (`chat-poll-answer-<i>`,
  ✕ `chat-poll-answer-remove-<i>` 44 pt, ＋ Dodaj odgovor a row `chat-poll-answer-add`; Return goes to the next answer) → "Jedan ili više
  odgovora?" (a Segment, `chat-poll-multiple-one|many`) → Anketa se zatvara (Ručno · Za 1 sat · Za 1 dan · Za 3 dana · Za tjedan dana as
  Choices, `chat-poll-close-<key>`, "Svi u razgovoru vide tko je što odabrao.") with **Pošalji** (`chat-poll-send`); each step's Dalje
  (`chat-poll-<step>-next`) says why it is off ("Upišite pitanje.", "Upišite barem dva različita odgovora."); leaving with something
  typed asks **"Odbaciti anketu?"** (`chat-poll-discard-ask`, Odustani · Odbaci).
- **The photo viewer's buttons**: ✕ a 44 pt RoundButton (`chat-photo-close`), "2 / 5" (`chat-photo-count`), **‹ Prethodna · Sljedeća ›**
  (`chat-photo-prev`, `chat-photo-next`; each off at its end), "Fotografija se nije učitala." on a picture that failed
  (`chat-photo-failed-<id>`; `PrivateImage` got `onError` / `onLoad`).
- **The segments' states**: a spinner while the read runs, **"Obavijesti se nisu učitale." / "Ankete se nisu učitale." with Pokušajte
  ponovno** (`messages-announcements-failed`, `messages-polls-failed`); the stores `useClubAnnouncementsStore` / `usePollsStore` keep
  `loading` and `failed` (set by `hooks/useClubAnnouncements` / `usePolls`, cleared by the next good read and at a sign-out).
- Pure modules with their tests: **`utils/chatInfoView.ts`** (`utils/__tests__/chatInfoView.test.ts`, 18 tests), **`utils/newChatView.ts`**
  (`newChatView.test.ts`, 13), **`utils/chatPollForm.ts`** (`chatPollForm.test.ts`, 9), **`utils/messagesSegments.ts`**
  (`messagesSegments.test.ts`, 11), **`utils/photoViewer.ts`** (`photoViewer.test.ts`, 5).
- Texts (HR, EN): `chat.{member,autoAddedWord,addNobody,addAsk,pickPeople,titleSame,noClub,whoInConversation,minorOwnBody,
  openWithParents,pollMultipleAsk,pollNeedQuestion,pollNeedOptions,pollDiscardTitle,pollDiscardBody,photoPrev,photoNext,
  photoLoadFailed}`, `ann.listFailed`, `polls.listFailed`.

### Changed
- **O razgovoru** (A 159–163): the answer is the title and the club (the 72 pt avatar went: decoration); the roster's rule, the
  minors' card (`chat-info-minors`) and the closed card stay as text; **Utišaj razgovor a switch row** with its hint as its line
  (`chat-mute`; the system Switch, ≈ 31 pt, went); Spremi left the top bar; Izađi (`chat-leave`) and Obriši (`chat-hide`, its hint
  as its line) are danger rows (42 pt buttons).
- **Nova poruka** (A 164–166): staff's 💬 Nova poruka · 👥 Novi razgovor chips → **a Segment** (`chat-new-direct`, `chat-new-custom`
  kept); the 31.6 pt club chips with no state → **Klub: … a row → Koji klub?**; the people 48 / 44 pt rows 6 apart → `Row`s with why
  (`chat-person-<user>` kept; a picture in Nova poruka, chosen in Novi razgovor); the search 38 → 50 pt (`chat-new-search`); rules 1
  and 4's hint stays as text; Otvori left the top bar for the people page's bottom; the back word is Natrag.
- **The chat's poll form** (A 158): one long form with the send in the top bar → the four steps above; the system Switch went.
- **The segments** (A 168–171): ＋ Nova obavijest / ＋ Nova anketa (42 pt buttons in the list) → **each segment's bottom button**
  (`messages-announcement-new`, `messages-poll-new` kept); "Anketa: savjetodavno, nije odluka kluba" (a 13 pt box) → **the Ankete
  segment's line** (`messages-polls-notice`); `components/AnnouncementRows` and `components/PollRows` draw **`Row`s** (the 20 pt emoji
  the Row's glyph, the 12 pt ● → "Novo" in words on the right of an announcement, "❗ Važno" there in the danger tone, "čeka vaš
  odgovor" first on a poll's line; an announcement's state words ("ispravljeno", "povučeno", "otvorilo 12/14") first on its line and a
  poll's line whole, so neither they nor "savjetodavno" (§4) are cut; `ann-row-<id>`, `poll-row-<id>` kept; no longer dimmed:
  "povučeno" / "zatvorena" say it); `sortAnnouncements` / `sortPolls` unchanged for Početna.
- The thread hands its Back to the poll form (`pollBackRef`); `openDirect`, `forMember`, `createCustom`, O razgovoru's writes and
  `sendPoll` answer the API's sentence to the page that asked (before, they set the thread's error line under the level).
- `utils/__tests__/tone.test.ts`: the files drawing words with `linkColor` 24 → 22 (the two rows' ●). Old code out:
  `MessagesScreen/styles.ts` `chipScroll`, `check*`, `removeX`, `adminTag`, `groupHead`, `viewerClose`; the texts
  `chat.removeMemberNamed`, `chat.pollMultipleSwitch`, `ann.unread`; the screen's `confirm` / `appAlert`.

### Fixed
- **Dodaj odabrane added people at once** (§7.1 found 2): it asks, with the rule-2 sentence.
- **A minor who tapped a staff member in Nova poruka got the API's sentence as a line at the top and nothing to do** (§7.1 found 2):
  a page with the conversation with their parents where there is one, else the sentence and Natrag.
- **Nova poruka spun forever with no club** (a helper, a parent whose child is in no group; §7.1 found 4): "Nema kluba u kojem možete
  pisati poruke."; a failed read of the people says so with Pokušajte ponovno (it said "Poruke se nisu učitale." with no retry).
- **Poruke' Obavijesti and Ankete looked empty after a failed read** (§7.1 found 4): "… se nisu učitale." with Pokušajte ponovno.
- **The chat's poll form's Pošalji was greyed with no word, and its draft was lost unasked on Odustani** (§7.1 found 2 and 4).
- **The photo viewer's next and previous were only a swipe** (the web hardly has one; §7.1 found 1); **a picture that failed stayed
  black**.
- **Dodajte osobe's failed read was silent** (the section did not show): a retry row on its page.

### Tested
- `npm test` 731 → **787**, `# fail 0` (`chatInfoView.test.ts` 18, `newChatView.test.ts` 13, `chatPollForm.test.ts` 9,
  `messagesSegments.test.ts` 11 and `photoViewer.test.ts` 5 new; `tone.test.ts`' `linkColor` count 24 → 22); `npm run typecheck` clean;
  `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 332 modules; 1 327 at task 54's end); `npm run build:web` exports
  (800 modules; 795 before) and its `postWebExport.js` stops where it stopped before the first edit (the open host check, `ORDERTODO.md`
  › 37, item 3), nowhere else.
- **The six fingerprints are the same before the first edit and after the last**: coding iOS
  `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both
  times); development iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`): 224 / 226, only R13.6 and R13.8, which fail on the date (before the 12th; tasks 46–54's too).
- UI scripts on throwaway MySQLs, before → after (the web build): `e2eTask18ui` 15 → **15** (step 1 reads the minors' card on O razgovoru,
  then taps U razgovoru for the members; step 2 the offer's page `chat-minor-ask` › `chat-minor-yes` → "Dino Marić i roditelji"; step 3
  the father on the members' page), `e2eTask19ui` 8 → 8 (`ann-row-<id>`, `messages-segment-announcements`), `e2eTask24ui` 10 → 10
  (`poll-row-<id>`, `messages-segment-polls`).
- **Counted in the web build** (one `webPage.mjs` click per tap, a field not yet focused counts as a tap, typing does not; `trener1@` in
  "Klub" on a throwaway database; before → after): **the announcement form from the Poruke tab 3 → 3** (Poruke, Obavijesti, ＋ Nova
  obavijest, now the bottom button); **a poll in a conversation 8 → 9** (Poruke, U11, ＋, Anketa, then before Pitanje's, Odgovor 1's and
  Odgovor 2's fields and Pošalji; after Dalje, Odgovor 2's field, Dalje, Dalje, Pošalji: three Dalje, two field taps fewer because each
  step's first field takes the keyboard; 8 when Return goes from Odgovor 1 to Odgovor 2); the poll stored both times.
- Looked at in the web build (the built preview, `webPage.mjs` shots on throwaway MySQLs, the demo accounts' theme, Size and language set
  through the API) at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća, HR and EN: `trener1@` in "Klub" (the three segments with
  their bottom buttons; Turnir Poreč's O razgovoru, U razgovoru, a member's page with Ukloni and an auto guardian's without, the remove
  question, Dodajte osobe with a pick and its question, Naziv razgovora, Izađi's and Obriši's questions; Nova poruka with the Segment and
  the rows, Dino's three-way page and the API's 117829 on it (trener1 is not Dino's coach), Novi razgovor's name and people; the poll's four
  steps, three answers, "Odbaciti anketu?"; two photos in Stožer and the viewer), `dino.maric@` (Nova poruka, a tap on staff: the page with
  the API's sentence), `mama.horvat@` (Obavijesti and Ankete without ＋, U11's O razgovoru with members and mute only) and `predsjednik@`
  (both segments with ＋). Found and fixed on the way: the form's answers collided with the thread's `chat-poll-option-<option>`; two quick
  edits lost an answer; a poll row's "čeka vaš odgovor" on the right cut "savjetodavno" off its line; the mute hint was cut to two lines.
  A web shot is not a phone check: the keyboard on the poll's steps, the edge swipe and VoiceOver's Z on the new levels, real photos in the
  viewer and Obavijesti with the phone offline are `UPUTE.md` §6 "Zadatak 55".
- How it ships: JavaScript only, an update over the air once the EAS projects exist (`PUBLISHNEWdev.md` B); on Na Terenu Code from Metro
  now.

## [0.0.1] — Task 54: one-hand layout, step 9 of 21: Poruke -- the list (one Segment, Klub: → Koji klub?, each conversation a row with its count and its flags in words), a conversation (a tap on a message opens its page: Reakcija, Odgovori, Kopiraj, Zatvori anketu, Prijavi poruku → the reason → "Prijaviti poruku?", Obriši za mene / za sve asking; the system lines in words; "… piše" goes), the chat poll's options as rows, the composer at 44 / 50 pt with a draft that asks (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask18ui.sh` that drove the long press and the report's alert). No package and nothing the fingerprint hashes
changed, so it can go out as an update. Not checked on a phone here: the web build was looked at and counted in headless Chrome on
throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Poruke", §6 questions 14–16, §7.1 found 1–4, Appendix A.15 and A.16 (items
141–158), §7.4. **Who sees what is unchanged**: a conversation only for its members (the API's list, rule 9; a helper's empty
list), each row of the message's page by exactly the old long-press sheet's rules (`messagesModel.ts`' `canReply`, `canCopy`,
`canReport`, `canDeleteForEveryone`, `pollIsOpen` and the conversation's `my.WriteCode`, held message by message in a test), the
read marks only in a direct chat, the photo check before the picker (rule 6), report for everyone (rule 7), the 90-day copy's
sentence (rule 8), the read-only notice's codes. **No new API call.** No medical or criminal-record data on these screens. The ten
safeguarding rules as they were.

### Added
- **The message's page** (an inner level of the thread, `chat-message-page`), opened by **a tap on a bubble** (the 350 ms long press
  opens the same page): the sender and the time as its answer, the message in full (selectable), its reactions, then the rows:
  **Reakcija** (`sheet-react`, the value mine or "Nema") → the eight as `Choice`s two by two (`chat-react-<emoji>`, mine chosen and
  "Vaša reakcija · dodir je uklanja"; a tap sends and returns), **Odgovori** (`sheet-reply`), **Kopiraj** (`sheet-copy`), **Zatvori
  anketu** (`sheet-closePoll`), **Prijavi poruku** (`sheet-report`) → **Zašto prijavljujete poruku?** (the four reasons as `Choice`s,
  `sheet-<reason>`) → **"Prijaviti poruku?"** (`chat-report-ask`: who receives it, Odustani · **Prijavi** `chat-report-send`),
  **Obriši za mene** (`sheet-deleteMe`), **Obriši za sve** (`sheet-deleteAll`); each delete and Zatvori anketu asking on the page
  (`Ask`) with the alerts' words (`chat-delete-me-ask`, `chat-delete-all-ask`, `chat-close-poll-ask`).
- **`utils/messageActions.ts`** (pure; `utils/__tests__/messageActions.test.ts`, 37 tests): which rows a message offers
  (`messageActions`, `mayReact`, `mayReply`, `ACTION_ROW`, `MESSAGE_ACTIONS`), Reakcija's eight (`reactionChoices`,
  `reactionAfter`), a chat poll's votes (`pollOffered`), the page's levels (`stepOf`, `stepBack`, `levelsOf`), the questions
  (`askOf`, `REPORT_CHOICES`), the draft (`draftWaiting`, `threadBack`).
- **`utils/chatView.ts`** (pure; `utils/__tests__/chatView.test.ts`, 19 tests): the system lines (`SYSTEM_KEYS`, `SYSTEM_VARS`,
  `systemText`, moved out of `MessageBubble` with `previewText`), `messageText`, a conversation's row (`lastLine`, moved from the
  screen, `conversationRow`, `unreadChats`), `listState`, Koji klub? (`clubChoices`, `clubRowTitle`), `reactionsLine`, "… piše"
  (`typingNow`, `typingEndsIn`).
- **The system lines' texts** (HR, EN; §7.1 found 3: they were in no locale): `chat.sysCreated`, `sysRenamed`, `sysAdded`,
  `sysRemoved`, `sysLeft` and each one's `…Me` ("Tina Jurić otvara razgovor", "Dodali ste u razgovor: Dino Marić").
- Other texts (HR, EN): `chat.{clubRow,whichClub,mutedWord,readOnlyWord,unreadCount,tapHint,messageTitle,react,reactNone,
  reactionYours,reactionsYou,reactionsSaid,reportAskTitle,reportAskBody,reportSend,discardTitle,discardBody,discardOk,
  loadingEarlier}`.
- `components/Row`: **`badge`** (a count under the value, its words in the row's label; muted grey). `components/RoundButton`:
  **`filled`** (white on primary). `components/Segment`: **`fit="words"`** (each part as wide as its words, as the tab bar's
  places: English "Announcements (1)" broke inside the word in equal thirds; the default stays equal, so no other screen changes).
  `components/ScreenHeader`: an `icon` may keep its own **`testID`** (the ⓘ is `chat-info`).
- testIDs: `chat-filter` (the Klub: row), `chat-list-error`, `messages-chats`, `chat-load-earlier`, `chat-typing`,
  `chat-reactions-<id>`, `chat-reported`, `chat-message-page`, `chat-message-text`, `sheet-react`, `chat-reply-cancel`,
  `chat-photo-remove-<i>`, `chat-discard-ask` (`-no`, `chat-discard-yes`), the asks' `-no` / `-yes`, `chat-info`.

### Changed
- **The list** (`screens/MessagesScreen`, a `Page` in the tab): **Razgovori · Obavijesti (n) · Ankete (n)** one `Segment` of 44 pt
  (`messages-segment-*`; they stacked as full-width pills); "Moje" with several clubs **Klub: Svi klubovi** a row → **Koji klub?**
  (`Choice`s, `chat-filter-<club>`; the 31.6 pt chips whose choice only a fill showed); **each conversation a `Row`** (56 pt, 10
  apart): the kind's glyph or the initial sized from the row (it follows Veličina now), the title, "🔕 utišan" / "🔒 samo čitanje"
  in words (a bare 🔕 / an unexplained 🔒 on the title), the club and the last message its line, the time its value, **bold and
  the count as a badge with its words while unread** ("nepročitano: 4"; it was not bold). ✏️ **always opens Nova poruka** (and
  shows Razgovori under it); the writers' ＋ Nova obavijest / anketa stay in their segments until task 55.
- **A conversation**: ⓘ O razgovoru a 44 pt round button `chat-info` (it was `header-action-info`, the label "O razgovoru" kept;
  pressed before the view came, O razgovoru opens once it does, as before); **Starije poruke** a row; the day lines and the system lines 13 pt in `textSecondary`; the reactions
  **as text under the bubble** ("👍 3 · ❤️ 1 · i vi"; 21.6 pt chips with mine shown only by a border); **a chat poll's options are
  chosen `Row`s** (56 pt; 34 pt 6 apart), the count and the voters their line, a tap votes and a second tap on my single choice
  takes it back as before, **offered only while it is open and the conversation may be written**; the poll's own Zatvori anketu
  button went to the message's page; somebody else's poll bubble on the muted surface, its lines in `textSecondary`.
- **The composer** (`Composer`, its draft in the thread): **＋ Dodaj and ↑ Pošalji 44 pt round buttons** (40 pt, 8 apart), the
  field at least the bottom button's height (50 at Srednja; 38), the reply bar's ✕ and a picked photo's ✕ 44 pt (≈ 24 and 22 pt),
  rule 6's notice word for word; **＋ opens a page of three rows**, Kamera · Galerija · Anketa (`sheet-camera|gallery|poll`; a bottom
  sheet); the photo check and the picker run in the thread, in the same order.
- Poruke' levels carry VoiceOver's Z (the tab layer has none): one `onAccessibilityEscape` going up one level, as Back.
- `api/bin/e2eTask18ui.sh` step 5: the coach **taps** the mother's message (the dispatched hold went), Prijavi poruku, Neprimjeren
  sadržaj, then the question's **Prijavi** (`chat-report-send`) and reads `chat-reported` (the alert's `dialog-button-0` went).
- Tests: `__tests__/accessibility.test.ts` (Poruke' Z; the icon's own testID), `utils/__tests__/coveredScreens.test.ts` (the typing
  timer by name).

### Removed
- `screens/MessagesScreen/ActionSheet.tsx` (its two sheets became pages), the long-press-only path, the reaction chips and picker,
  the poll's 34 pt options and bars and its in-bubble Zatvori anketu, the club chips, and their styles; the text `chat.longPressHint`
  (now `chat.tapHint`).

### Fixed
- **Every message action was behind a 350 ms long press** (§7.1 found 1; the web hardly has one): a tap opens the message's page.
- **The report's reason sent at once** (§6 15; §7.1 found 2): the reason, then "Prijaviti poruku?" with who receives it.
- **The draft was lost on Natrag** (§7.1 found 2): leaving with a text or a picked photo asks "Odbaciti poruku?" (Odustani · Odbaci),
  also by the edge swipe, Android's back, Esc and VoiceOver's Z. A push that opens another conversation starts it empty (the draft
  carried over into the other conversation before).
- **The system lines showed raw keys** (`chat.sysAdded` …; §7.1 found 3): in words, HR and EN.
- **"… piše" never went** (§7.1 found 4): it goes when its 4 s run out (one one-shot timer, only while Poruke is on top).
- **The list's error had no retry and said "Još nema razgovora." under it** (§7.1 found 4): a "Pokušajte ponovno" row.
- **The segments stacked vertically** (the row's style had no `flexDirection`; §7.1 found 4).
- **A chat poll's options were tappable in a read-only conversation** and the API refused: not offered there.
- **Targets under 44 pt** (A 141–156): every target 44 / 50 / 56 / 58 pt, 10 apart.

### Tested
- `npm test` 673 → **731**, `# fail 0` (`utils/__tests__/messageActions.test.ts` 37 and `chatView.test.ts` 19 new, one each in
  `coveredScreens.test.ts` and `__tests__/accessibility.test.ts`); `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes;
  `npm run bundle:ios` bundles (1 327 modules; 1 326 before); `npm run build:web` exports (795 modules; 794 before) and its
  `postWebExport.js` stops where it stopped before the first edit (the open host check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before the first edit and after the last**: coding iOS
  `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both
  times); development iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`, `API_PORT=5199` beside the web shots): 224 / 226, only R13.6 and R13.8, which fail on the date
  (before the 12th; tasks 46–53's too).
- UI scripts on throwaway MySQLs, before → after (the web build): `e2eTask18ui` 15 → **15** on the final build (step 5 now: a tap on the mother's
  message, Prijavi poruku, Neprimjeren sadržaj, "Prijaviti poruku?" › Prijavi, the told line; the report, the 90-day copy and its
  logged opening as before); `e2eTask19ui` 8 → 8 and `e2eTask24ui` 10 → 10 (they read `messages-segment-announcements` / `-polls`
  and their "(1)" from the new Segment). A first after-run of `e2eTask18ui` failed its step 3 once: ⓘ was off until the view came
  and the script presses it as the thread appears; ⓘ went back to the old behaviour (pressed early, O razgovoru opens once the view
  does).
- **Counted in the web build** (one `webPage.mjs` click per tap, the demo seed on a throwaway database; before → after):
  **a quick message to the group** as `trener1@` in "Klub" **4 → 4** (Poruke, U11's row, the field, ↑; the message arrived both
  times); **read the newest message** as `mama.horvat@` **2 → 2** (Poruke, U11's row; the newest bubble in view at the bottom);
  **report a message from inside a thread** as `trener1@` **4 with a hold → 4 taps** (a 350 ms hold on the bubble, Prijavi poruku,
  the reason, the alert's OK → the bubble, Prijavi poruku, the reason, the question's Prijavi; the alert's OK became the told line
  on the thread, no tap); one report stored both times.
- Looked at in the web build (`app/bin/webShot.mjs`; Metro and the built app, throwaway MySQLs) at 393 and 1 280 pt (and 320 for
  the English segments), light and dark, Manja · Srednja · Veća, HR and EN (the account's language): `mama.horvat@` (the list, U11
  with its poll and reactions, the message's page, Reakcija, the report's reason and question and the told line, Obriši za mene's
  question, "Odbaciti poruku?", Dodaj's page), `baka.horvat@` (no conversations), `dino.maric@` (Turnir Poreč's system line, HR and
  EN), `trener1@` in "Klub" (the list with Turnir Poreč, U9, U11, Ana Horvat, U11 · roditelji, Stožer; his own message's page with
  Obriši za sve) and `tajnik@` (Klub › Zaštita djece listing the report). Found and fixed on the way: the reactions' line sat beside
  the bubble; somebody else's poll rows did not stand apart in dark; English "Announcements (1)" broke inside the word (the Segment's
  `fit="words"`).
- **Not checked here** (`UPUTE.md` §6 "Zadatak 54"): a phone (the long press, the keyboard over the composer and its 50 pt field,
  the edge swipe with a draft, VoiceOver's Z on the message's page and its questions, Android's back, the camera and the gallery).

## [0.0.1] — Task 53: one-hand layout, step 8 of 21: Novi termin / Promjena termina one question per screen (Koja grupa? with the only group preselected, Gdje?, the summary with Spremi termin at the bottom, the day and the times by − / +, Što mijenjate? first for a series, leaving asks, Spremljeno's way back) and Moj profil trenera (the warnings and proposals as rows, Predložite izmjenu → Što mijenjate?, each field its own question) (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask16ui.sh` and `e2eTask21ui.sh` that drive the moved testIDs). No package and nothing the fingerprint hashes
changed, so it can go out as an update. Not checked on a phone here: the web build was looked at and counted in headless Chrome on
throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "The event form and Moj profil trenera", §6 questions 12 and 25, §7.1 found 2 and 3,
Appendix A.13 and A.14 (items 124–140), §7.4. **Who sees what is unchanged**: the form for writers by the API (`my.CanWriteAny`,
the groups' `CanWrite`, an edit's `my.CanWrite`, the team manager's setting in `EventWriteCheck`), the told count and the clashes
the API's; Moj profil trenera for a coach or a team manager (117904 for anybody else), the proposal by `my.CanPropose`, my own
warnings and proposals only. **No new API call; the body sent is the old form's for the same answers** (held by a test on 3 000
random answers). No medical or criminal-record data on these screens (the "no check" warning is a yes / no, as before).

### Added
- **`utils/eventFormSteps.ts`** (pure; `utils/__tests__/eventFormSteps.test.ts`, 31 tests): the answers' first values
  (`newEventForm`: a training tomorrow 17:00–18:30, the RSVP on 2 h before, **the only group I may write preselected**;
  `formFromEvent`, `scopedFields`, `withScope` -- the old load and scope rules, moved), the groups offered (`offeredGroups`,
  `onlyGroup`, `groupRowOff`, `toggleGroup`), the scope (`scopeChoices`, `asksScope`, `initialScope`, **`scopeChangeAsks`**,
  `onlyOneOf`), **the walk** (`walkOf`, `afterAnswer`, `backFrom`, `formDirty`), the summary (`summaryRows`, `dayTitleKey`,
  `timeValue`, `repeatSwitched`, `toggleDay`, `weekdayLong`, `summaryWhatIs`), **the body** (`eventBody`, `stepProblem`,
  `normTime`), the typed day (`typedDayOf`, `parseTypedDay`), saving (`saveCall`, `afterSave`, `targetAfterSave`, `clashLines`).
- **`utils/coachProfileView.ts`** (pure; `utils/__tests__/coachProfileView.test.ts`, 13 tests): the page (`profileFacts`,
  `profileView`, `valueText`, `warningText`, `proposalLines`, `PROFILE_WHAT_IS`), the proposal (`formOf`, `fieldsOf` -- moved
  unchanged --, `proposalChanges`, `proposalChanged`, `FIELD_EDITOR`, `proposalRows`, `rowValue`, `dateBounds` and `dateStart` in
  the API's ranges, `stepperOf`, `stepperText`); its test imports the API's `profileValuesCode`.
- The event form's pages (inner levels): Koja grupa?, Gdje?, Drugo mjesto, the summary, Koji dan? (+ Drugi dan…), U koliko sati? (+
  the end day), Vrsta, Naziv, Protivnik, Okupljanje, Napomena, the weekdays (+ Do), Rok i razlog, Što mijenjate? and its asking page,
  **"Odbaciti termin?"** (`Ask`), Spremljeno. The coach profile's: Upozorenja, Moji prijedlozi, Što mijenjate?, each field's page,
  **"Odbaciti prijedlog?"** (`Ask`). Both screens get `onOpenWhatIs` / `onOpenHelp` from AppContent.
- testIDs (`app/CLAUDE.md` lists them): `klub-event-form-{groups,groups-next,places,place-text,place-ok,summary,answer,scope-row,
  groups-row,day-row,time-row,place-row,kind-row,title-row,opponent-row,meet-row,note-row,repeat-days,rsvp-details,what-is,day-page,
  day-step-*,day-other,day-next,day-ok,time,time-next,start-*,end-*,end-day,end-day-step-*,end-same,end-day-ok,title-ok,opponent-ok,
  note-ok,until-step-*,until-ok,repeat-ok,rsvp-ok,scope,scope-ask,scope-ask-ok,scope-ask-no,leave-ask,leave-no,leave-ok,change}`;
  `coach-profile-{answer,nothing,warnings,warnings-page,proposals,proposals-page,what-is,row-<Key>,field-<Key>,field-done,
  <Key>-minus|plus|value,<Key>-set,<Key>-none,send-error,leave-ask,leave-no,leave-ok}`.
- Texts (HR, EN): `events.form.{askGroups,askDay,dayOther,askDayTyped,dayPlaceholder,askTime,rowTime,endDayNone,askEndDay,endSameDay,
  askPlace,askKind,repeatDays,askDays,daysNone,untilValue,rsvpDetails,reasonYes,reasonNo,leaveNewTitle,leaveEditTitle,leaveBody,
  leaveOk,scopeResetTitle,scopeResetBody,scopeResetOk,changeAgain,toldLine}`; `coachProfile.{changeAsk,done,notSet,pickDate,wasValue,
  nothingChanged,leaveTitle,leaveBody,leaveOk}`.

### Changed
- **Novi termin / Promjena termina** (`screens/KlubEventFormScreen`, with its own `styles.ts`): 13–17 questions on one screen
  (≈ 32 pt chips, ≈ 38 pt fields, a 39 pt Spremi termin after 4–5 cards, the errors at the top) → **one question per screen**:
  a new event walks Koja grupa? (rows with ✓ and Dalje; **skipped with the only group, preselected**) and **Gdje?** (the places as
  58 pt Choices that go on; Drugo mjesto typed), then **the summary** (the answer "⚽ Trening U11 · Sutra · 17:00–18:30 · Glavni
  teren"; rows Grupe, Dan, Vrijeme, Mjesto, Vrsta, Naziv, Protivnik, Okupljanje, Napomena, **Ponavlja se svaki tjedan** and **Pitaj tko
  dolazi** as switch rows with "Dani i zadnji dan" and "Rok i razlog"; Što je ovo? with the foot and the reminders' hint; **Spremi
  termin the bottom button**, the check's sentence right above it). The day by **Koji dan?** (`DateStep byDay`, "Sutra", "16.
  prosinca") and **U koliko sati?** (two `TimeStep`s ± 15 min) instead of typing dd.mm.gggg and 17:00. An edit of a series opened
  with a day starts on **Što mijenjate?**. The top bar's Spremi went (its bottom button). AppContent hands it Što je ovo?.
- **Moj profil trenera** (`screens/KlubCoachProfileScreen`, with its own `styles.ts`): the name and my groups the answer, the 13
  fields as `Facts`, **Upozorenja** and **Moji prijedlozi** rows to their pages, "Upozorenja ništa ne priječu; …" and what a
  proposal does in Što je ovo?, **Predložite izmjenu the bottom button** (a 39 pt outlined button until now) → **Što mijenjate?**:
  each field a row with its value ("U profilu: …" when changed), Registar / Pedagoške / Ugovor switch rows, each other field its own
  page -- a `Stepper` for Razina 1–5, Razina mentora 3–5 and the hours (0–2000), a `DateStep` in the API's range for the four dates,
  typed for Broj u Registru, Mentor, Licencija (the DTO's lengths) -- and **Pošalji prijedlog** at the bottom (only the changed
  fields, as before; off until something changed, with its reason).
- `components/DateStep`, `TimeStep`, `utils/dateStep.ts`: their comments (the first form uses them).
- `stores/__tests__/navigationProps.test.ts`: `WAITING` is empty (DateStep and TimeStep are drawn). `utils/__tests__/tone.test.ts`:
  the clash card's amber fill is in `screens/KlubEventFormScreen/styles.ts`.
- `api/bin/e2eTask16ui.sh` (its form step: Gdje?, the summary's Vrsta / Protivnik rows, Dan › Drugi dan…, Vrijeme's + twice) and
  `e2eTask21ui.sh` (the warnings' page, then Predložite izmjenu › Sati usavršavanja + until 22, Gotovo, Pošalji prijedlog).

### Removed
- The form's chips, fields, system `Switch`es and `TouchableOpacity`s, the `ChildrenScreen` card styles on both screens; the texts
  `events.form.savedTold` (split into Spremljeno and `toldLine`), `events.form.endDayPlaceholder` (the typed end day went) and
  `coachProfile.badDate` (no typed date any more).

### Fixed
- **The day shown in English as M/D/YYYY but parsed D/M** and the hard-coded "dd.mm.gggg" (§7.1 found 3): the day is chosen by − / +
  and said in words; Drugi dan… shows and reads D.M.YYYY in both languages, its placeholder the app's text.
- **After "Termin se ne može učitati." the form still saved the defaults over the event** (§7.1 found 2): a failed load is a retry row
  and there is no Spremi.
- **Natrag dropped every answer unasked**, **a changed scope reset the day, times, place and note unasked**, **the coach's proposal
  was lost on Natrag and reset by a pull** (§7.1 found 2): each asks on the page; a pull never touches an open proposal.
- **The clash page said to change the time or place but offered no way back**: "Promijeni vrijeme ili mjesto" returns to the summary
  and saves the same event again.
- **The coach profile's failure in the success green** (§7.1 found 3): in the danger tone above Pošalji prijedlog.
- **No group preselected even when only one is offered** (A 126): the only group is, and its page is skipped.
- **Targets under 44 pt** (A 125–132, 140): every target 50 / 56 / 58 pt, 10 apart; no literal size in either screen's styles.

### Tested
- `npm test` 629 → **673**, `# fail 0` (`utils/__tests__/eventFormSteps.test.ts` 31 and `coachProfileView.test.ts` 13 new); `npm run
  typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 326 modules; 1 314 before); `npm run
  build:web` exports (794 modules; 782 before) and its `postWebExport.js` stops where it stopped before the first edit (the open host
  check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before the first edit and after the last**: coding iOS
  `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both
  times); development iOS `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`, `API_PORT=5199` beside the web shots): 224 / 226, only R13.6 and R13.8, which fail on the date
  (before the 12th; tasks 46–52's too).
- UI scripts on throwaway MySQLs, before → after (the web build): `e2eTask16ui` 12 → 12 (its form step through the new pages: Gdje?,
  Vrsta, Protivnik, Dan › Drugi dan…, the TimeSteps' + -- the match 17:30–19:00 saved, titled "Utakmica U11 – NK Zrinski", the clash
  shown), `e2eTask21ui` 11 → 11 (the hours' Stepper to 22, the proposal open with `TrainingHours` 22). No failures either time.
- **Counted in the web build** (`trener1@` with one group, U11, on a throwaway database; before → after): **a training tomorrow
  17:00–18:30 at the usual pitch 4 → 3** (＋ Novi termin, the U11 chip, the Glavni teren chip, Spremi termin + a scroll → ＋ Novi
  termin, Glavni teren, Spremi termin; the same event saved both times); **another day and time**: 3 field taps and about 43
  keystrokes → the Dan row, + per day, Gotovo, the Vrijeme row, ± 15 min per tap, Gotovo, no typing (Drugi dan… types a far day);
  **weekly +1 → +1** (the switch, then the switch row; the weekday and Do + 90 filled as before).
- Looked at in the web build (`app/bin/webShot.mjs` on Metro, throwaway MySQLs) at 393 and 1 280 pt, light and dark, Manja · Srednja
  · Veća, HR and EN (the account's language), in "Klub" as `trener1@` with two groups (Koja grupa?, Gdje?, the summary, Koji dan? and
  Drugi dan…, U koliko sati?, the weekly switch and its days' page, Rok i razlog, "Odbaciti termin?", Spremljeno with the clash card
  and its way back), with one group (Gdje? first), `tajnik@` (Koja grupa? with every group), a U11 occurrence edited (Što mijenjate?,
  "Samo ovaj termin" with the locked rows, "Prijeći na „Svi termini”?"), and Moj profil trenera (the page, the warnings' page, Što
  mijenjate?, Razina's Stepper, a date's DateStep, a changed row, "Odbaciti prijedlog?").
- **Not checked here** (`UPUTE.md` §6 "Zadatak 53"): a phone (the steppers held down, the keyboard over the typed pages, the edge
  swipe on the first question showing Danas under it, VoiceOver's Z on the asking pages, Android's back).

## [0.0.1] — Task 52: one-hand layout, step 7 of 21: Grupe as rows, the roster (Sljedeći termin a tile, the chats as rows, the board's warnings a page, each member's line in words beside the dots, the RSVP's own words for VoiceOver, the parents' chat switch asking under Više), the member (the record as Facts; Članarine, Dolasci and Liječnička svjedodžba rows to their pages, Naplati gotovinu at the bottom, Nazovi / Pošalji e-poštu rows) and Članovi (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but the
lines of `api/bin/e2eTask12ui.sh`, `e2eTask14ui.sh` and `e2eTask15ui.sh` that wait for the member's fees, which moved one tap
deeper). No package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web
build was looked at in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Grupe, the roster, the member, Članovi",
§6 questions 18 and 19, §7.1 found 2, 3 and 7, Appendix A.9–A.12 (items 102–123), §7.4. **Who sees what is unchanged**: the API's
columns per role, the fees' `View`, the medical icons' `my.CanSee`, the coach register's `my.CanSee` and 117841 for the parents'
switch decide; the member page's blocks by the app's own role lists as before (Dolasci PR SE C TM, the certificate PR SE C), Članovi
by KLUB_MENU; **no new API call**, each call at the same times as before. **The logged reads of medical data are as before**: the
roster's icons once per opening (one `useMedicalIcons({ groupID })`, a logged look) and on a pull, never on `club:changed`, a timer or
the bump; the member's certificate only on a tap -- the row **Liječnička svjedodžba** is today's "Prikaži", its page reads once, and
what it read is kept on the member's page, so opening the page again while the member's page stays open reads nothing (the open
block stayed open before: one look per opening of the member's page, on a tap). No criminal-record data on these screens (the
coach register's warnings are not logged reads, as before).

### Added
- **`utils/rosterView.ts`** (pure; `utils/__tests__/rosterView.test.ts`, 27 tests): the dots (`DOTS`, `rsvpStatus`, `feesStatus`,
  `medicalStatus` -- task 16's, 12's and 20's rules moved out of the screen unchanged), **each dot's own words** (`DOT_WORD_KEY`,
  `dotWordKey`, `dotSaid`), **the row's line in words** (`memberAttention`, `attentionLine`, `MEDICAL_WORD_KEY`), VoiceOver's row
  label (`memberRowSaid`), `warningsRowShown`, `parentsSwitchStep`, `listState`, `groupsEmptyKey`, `coachesOf`; the member's page:
  `ATTENDANCE_ROLES`, `MEDICAL_ROLES`, `memberBlocksFor` (the old role lists, moved), `chatRowShown`, **`answerState`** (a refusal
  draws nothing, a failure is said), `feesRowView`, `cashShown`, `attendanceRowValue`, `memberFacts` (the record's lines, moved
  unchanged), `contactActions`, `memberGroups`, `memberWhatIs`; Članovi' `searchCountKey`.
- The roster's inner levels: **Upozorenja registra trenera** (`roster-coach-warnings-page`; the lines as `Facts`,
  `roster-coach-warning-<kind>-<user>` kept) and **"Zatvoriti razgovor roditelja?"** (`Ask` `roster-parents-ask`: "Razgovor ostaje za
  čitanje, ali u njemu više nitko ne može pisati. Možete ga opet uključiti ovdje." · Odustani `roster-parents-no` · Zatvori
  `roster-parents-ok`).
- The member's inner levels (`member-page-<fees|attendance|medical|groups|history>`): **Članarine** (MemberFeesBlock, **Naplati
  gotovinu the bottom button** on the card), **Dolasci** (the numbers), **Liječnička svjedodžba** (MedicalBlock's staff variant,
  open), **Grupe**, **Povijest grupa** (`Facts`).
- `components/ChatLinks.tsx`: `useGroupChats` (the group's conversations and the parents' switch, read as before) and `GroupChatRows`;
  `components/MemberFeesBlock`: `useMemberFees`; `components/AttendanceBlock.tsx`: `useMemberAttendance`, `AttendanceNumbers`;
  `components/MedicalBlock`: `opened` and `kept`; `components/Facts`: an optional fourth element per line, its testID.
- testIDs: `roster-attention-<m>`, `roster-count`, `roster-members`, `roster-what-is`, `member-fees-open`, `member-fees-error`,
  `member-attendance-open`, `member-attendance-error`, `membership-attendance-error`, `member-medical-open` (the row; it was
  MedicalBlock's Prikaži), `member-fees-hint`, `member-groups-open`, `member-history-open`, `member-what-is`, `member-contact-call-<i>` /
  `member-contact-mail-<i>` on the rows.
- Texts (HR, EN): `roster.rsvpStatus.{ok,warn,bad}` ("dolazi / bez odgovora / ne dolazi"), `roster.medicalWord.*`, `roster.allFine`,
  `roster.coachWarningsRow`, `groups.inactive`, `chat.parentsCloseTitle`, `parentsCloseBody`, `parentsCloseOk`, `member.callRow`,
  `member.mailRow`.

### Changed
- **Grupe / Popis grupe** (`components/GroupsList`, now drawing the whole `Page`; `screens/GroupsTabScreen`, `GroupsScreen` hand it their
  header): "SEZONA 2026/27" a heading, each group a `Row` (`group-row-<id>`: the name; the sport, born years, place and its coaches as
  its line; "Članova: 12" its value; ≈ 94 pt cards until now), **"neaktivna" in words** under the count (an opacity of 0.6 only until
  now), a failed read a "Pokušajte ponovno" row (`groups-error`; a sentence with no button until now).
- **The roster** (`screens/RosterScreen`): on a `Page`; the answer (`roster-group`); **Sljedeći termin a `Tile`** (`roster-next-event`,
  "Sutra 17:00" · "⚽ Trening U11") opening Termin (a line until now); **Razgovor grupe / roditelja as rows** (38 pt buttons 8 apart
  in a plain sheet until now); the board's warnings **a row** "⚠️ Upozorenja registra trenera: n" → its page (a box on the page until
  now); **each member a `Row`** (`roster-row-<id>`): the name, the birth line, and under them the three dots (`roster-icons-<m>-…`,
  kept, now following Veličina) with **what needs attention in words beside them, each part in its own tone** ("📅 bez odgovora ·
  🩺 istekla · 💶 duguje dugo", "sve u redu"); **Više**: the parents' chat as a switch `Row` (`roster-parents-switch`; a system `Switch`
  until now) and "Članova u grupi: n"; **Što je ovo?** with the legend (a grey 12 pt line until now). Pull to refresh as before.
- **The member** (`screens/MemberScreen`): on a `Page`; the answer (the name, "Članski broj 5 · bivši član") and the record as `Facts`
  (`member-record`; a line only when its field arrived, as before); rows -- **Poruka igraču i roditeljima** (`member-chat`; a 38 pt
  button until now; the API's refusal under it in red, `member-chat-error`), **💶 Članarine** with the state's word (and the card's
  balance) → its page (the block was inline, "Naplati gotovinu" a 37 pt outlined button inside it; its hint the page's foot), **📋 Dolasci** "Ovaj mjesec: 7 od
  8" → its page (inline until now), **🩺 Liječnička svjedodžba** → its page, the row being "Prikaži" (a closed box with a 37 pt
  Prikaži until now), **📞 Nazovi: 091 …** and **✉️ Pošalji e-poštu** per contact, 56 pt, 10 apart (29 pt links with no gap until now);
  **Više**: Grupe and Povijest grupa (PR SE) as rows to their pages (cards on the page until now); **Što je ovo?** (the console's
  note, the fees' hint, the chat's hint: 12 pt lines on the page until now). AppContent hands it `onOpenWhatIs` and `onOpenHelp`.
- **Članovi** (`screens/MemberSearchScreen`): the field 50 pt (≈ 40 until now); "Sadašnjih članova: n" / "Pronađeno: n" under it at
  15 pt (12 until now); each member a `Row` (`member-search-row-<id>`), the line never cut (one line, cut, until now); a failure a
  retry row (`member-search-error`).
- `components/RosterStatusIcons`: each dot's label through `dotSaid`; the circles and the glyph follow the Size setting (13 pt
  glyph at Srednja; 12 until now). `components/AttendanceBlock`'s numbers and `MemberFeesBlock`'s lines at 16 / 15 pt (14 / 13 / 12
  until now; the membership page in "Moje" mode draws the same numbers until task 59 rebuilds it).
- `api/bin/e2eTask12ui.sh` (three steps), `e2eTask14ui.sh` and `e2eTask15ui.sh` open the member's **Članarine** row
  (`member-fees-open`) before they read its card or press Naplati gotovinu.
- `utils/__tests__/tone.test.ts`: the files drawing `linkColor` are at least 24 (MemberFeesBlock's outlined button became the fees
  page's BottomButton).

### Removed
- `RosterStatusLegend` and its `roster-icons` testID (the legend is the roster's Što je ovo?); `GroupChatLinks` (the rows and the
  switch moved onto the blocks); the member page's inline blocks and links, `ListRow` on these screens; the text `roster.nextEvent`
  (the tile's label is `klubToday.nextTile`).

### Fixed
- **The RSVP dot read the fee's words to VoiceOver** ("Dolazak: duguje" for no answer; LAYOUT §7.1 found 3): "Dolazak: dolazi / bez
  odgovora / ne dolazi".
- **The parents' chat switch closed the conversation unasked** (§7.1 found 2): turning it off asks on the page.
- **Colour alone** (§7.1 found 7): the roster's dots now come with their words on the row, an inactive group says "neaktivna".
- **MemberFeesBlock and AttendanceBlock drew nothing on a failure** (§7.1 found 4): a row says it with "Pokušajte ponovno" (a refusal
  -- the API's code, a coach of another group -- still draws nothing, as before).
- **Targets under 44 pt** (A 104, 109, 117–122): every target 50 / 56 pt, 10 apart; no text of these screens under 12.5 pt.

### Tested
- `npm test` 602 → **629**, `# fail 0` (`utils/__tests__/rosterView.test.ts` 27 new); `npm run typecheck` clean;
  `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios` bundles (1 314 modules); `npm run build:web` exports (782 modules; 781 before) and its
  `postWebExport.js` stops where it stopped before the first edit (the open host check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before and after**: coding iOS `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android
  `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both times); development iOS
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`): 224 / 226, R13.6 and R13.8 failing on the date (before the 12th; tasks 46–51's too), run on
  `API_PORT=5199` beside the web shots.
- UI scripts on throwaway MySQLs, before → after (the web build): `e2eTask12ui` 15 → 15, `e2eTask14ui` 8 → 8, `e2eTask16ui`
  12 → 12, `e2eTask18ui` 15 → 15, `e2eTask20ui` 10 → 10, and `e2eTask15ui` (one line changed) 8 → 9: its check of Dužnici' stop
  (`klub-debtors-stop-statementOld`, a screen this step does not touch) failed in the run before the first edit and passed after --
  it comes and goes. The fees' checks of 12ui and 14ui went through the new Članarine row; 12ui's five date-dependent checks (they fail
  outside the 1st–15th, task 45) passed both times: today is the 8th.
- **Counted in the web build** (before → after): **a member's fee state from the roster as `trener1@`: 1 → 1** (from Grupe: U11;
  the row's line now says "💶 duguje dugo" in words, until now only the dot's colour, the words a second tap on the member);
  **Naplati gotovinu as `blagajnik@` from the member: 1 → 2** (it was inside the fees card, on screen at 852 pt and after a scroll on
  a smaller phone; now the Članarine row, then the page's bottom button: §2 allows it).
- Looked at in the web build (`app/bin/webShot.mjs`, throwaway MySQLs) at 393 and 1 280 pt, light and dark, Manja · Srednja · Veća,
  HR and EN (English after Postavke › Jezik aplikacije), in "Klub" as `trener1@` (Grupe, U11's roster, Što je ovo?, the parents'
  switch's question, Luka's page, Članarine (one word), Dolasci, Liječnička svjedodžba), `tajnik@` (Članovi and a search, Luka's
  "Duguje", U11 with the warnings' row), `blagajnik@` (Luka's card, **Naplati gotovinu at the bottom**; U11 without the warnings),
  `predsjednik@` (the warnings' page, the whole record, Povijest grupa, Članovi at 1 280).
- **Not checked here** (`UPUTE.md` §6 "Zadatak 52"): a phone (VoiceOver's words on a member's row, the largest iOS text, Android's
  back on the question and the member's pages, a real call and mail from the contact rows).

## [0.0.1] — Task 51: one-hand layout, step 6 of 21: the attendance sheet (Svi prisutni at the bottom, four 50 pt statuses one tap each, the 🩺 dot with its word, the guest's page, coaches as switch rows, Odbaci asking, Više › Promjene) and Dolasci (rows, Pošalji sada at the bottom, Više › Brojke dolazaka) (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site, but one
line of `api/bin/e2eTask17ui.sh` that names the testIDs this step moved). No package and nothing the fingerprint hashes changed,
so it can go out as an update. Not checked on a phone here: the web build was looked at and counted in headless Chrome on
throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "The attendance sheet and Dolasci" and "The coach on the field, counted", §6
question 11, Appendix A.7 and A.8, §7.4. **Nothing about how a tap is kept, sent, resent or refused changed** (the same
`add` + `flush` into `stores/useAttendanceOutboxStore`, the runner, the cache, `useHoldRestart(true)`, the sign-out's count;
`utils/__tests__/attendanceOutbox.test.ts` and `coveredScreens.test.ts` unchanged and passing). **Who sees what is unchanged**: the
API's `my.CanWrite` / `WriteCode`, the medical icons' `my.CanSee` and `ClubAttendanceStats` decide, KLUB_MENU gives Dolasci to
PR SE C TM; **no new API call**, and **the medical icons are read exactly as before**: once per opening of the sheet (one
`useMedicalIcons({ eventID, date })`, a logged look), never on a pull, the socket's bump or a timer; Dolasci reads none. The
number of logged looks did not change.

### Added
- **`utils/sheetView.ts`** (pure; `utils/__tests__/sheetView.test.ts`, 33 tests): `overlay` (task 17's, moved out of the screen
  unchanged), `sheetCounts`, `allPresentShown` (a writer, while anyone on the list is unmarked), `statusShown` (each status's word,
  icon and tone), `statusButtons`, **`statusColumns`** + `labelWidth` + `statusRows` (four in a row where the four labels fit with the
  button's padding and the gap, else two rows of two; from the list's measured width, the Size step's factor and the labels'
  widths estimated from the system font's glyphs, held above the widths measured in Chrome), `bannerView`, `sheetFacts`,
  `coachGroups`, `changesRowShown`, `guestQueryReady`; for Dolasci `waitingSheets`, `dolasciAnswer`, `recentKey`, `recentRows`,
  `recentValue`, `periodFrom`, `groupRowShown`, `statsNumbers`, `coachHours`.
- The sheet's inner levels: **the guest's page** (`attendance-guest-form`: "Gost iz druge grupe kluba", the search autofocused
  `attendance-guest-q`, **Traži** at the bottom `attendance-guest-find`, the hits as rows `attendance-guest-<m>`, a tap adds the guest
  present and goes back; `attendance-guest-msg`), **Promjene evidencije** (`attendance-changes-page`: the first-saved line, the log as
  `Facts` `attendance-changes`), **Odbaci's question** (`Ask` `attendance-discard-ask`: "Odbaciti neposlane dodire?" · "Dodiri koje
  poslužitelj nije primio brišu se s ovog telefona." · Odustani `attendance-discard-no` · Odbaci `attendance-discard-ok`).
- Dolasci' inner levels: **Brojke dolazaka** (`klub-attendance-numbers` → `klub-attendance-numbers-page`) and its **Koja grupa?**
  (`klub-attendance-groups-page`, `Choice`s `klub-attendance-group-<g>`).
- Row's switch kind takes its own **`words: [on, off]`** (a coach "Prisutan" / "Bez oznake" / "Odsutan"), read to VoiceOver too.
- testIDs: `attendance-cancelled`, `attendance-until`, `attendance-coaches-read`, `attendance-changes-open`, `attendance-what-is`,
  `klub-attendance-answer`, `klub-attendance-unsent-<e>-<d>`, `klub-attendance-recent`, `klub-attendance-numbers-error`,
  `klub-attendance-group`, `klub-attendance-what-is`.
- Texts (HR, EN): `attendance.discardTitle`, `discardBody`, `refused`, `factCancelled`, `factReadOnly`, `factUntil`, `coachesHint`,
  `guestHint`, `changesRow`, `changesHeading`, `changesNone`, `answerRecentOne`, `answerRecentMany`, `answerUnsent`, `answerUnsentLine`,
  `numbersRow`, `hoursN`.

### Changed
- **The attendance sheet** (`screens/AttendanceSheetScreen`, now with `styles.ts`): on a `Page` of blocks under the top bar and the
  club bar. The answer (`attendance-occurrence`: "⚽ Trening U9" · "Utorak, 8. prosinca · 16:30–17:45 · U9 · Pomoćni teren") with the
  counts as its line (`attendance-counts`, the same words); "Otkazano", the read-only reason and a coach's "Možete mijenjati do 15.12."
  as `Facts` (`attendance-cancelled`, `attendance-readonly`, `attendance-until`); the offline line in its tone; the unsent banner
  (`attendance-unsent`) with **Pošalji sada** / **Odbaci** as 50 pt `inCard` buttons (38.8 pt until now); each player a card: the name,
  the RSVP, "više nije na popisu", the guest's group, **the 🩺 dot with its word** ("Vrijedi", "Uskoro istječe", "Istekla", "Nema
  svjedodžbe"; grey and wordless where the role sees none; colour only until now), the status in its tone with its word (the text as
  before: "✗ Odsutan", "⏱ Kasni · nije poslano"), an absent card on a red surface; **✓ Tu · Kasni · Ispričan · ✗ Nema as
  `BottomButton placement="inCard"` pairs, 50 pt, 10 pt apart, one tap each** (37.6 pt, 6 apart until now): two rows of two on a
  phone, one row of four in the wide window; Ispričan's reason a 50 pt field with Spremi beside it (38 / 38.8 until now); **✓ Svi
  prisutni (n) the page's bottom button** (38.8 pt at the top of the scroll until now); **＋ Dodaj gosta iz druge grupe** a row
  → its page (a 28.8 pt link opening an inline form until now); the coaches as switch rows (☐ 40 pt until now), a read-only sheet's
  as `Facts`; **Ostali treneri kluba (n)** a row (a 28.8 pt link); **Više › Promjene evidencije (n)** with the first-saved line (the
  log and the line at the foot until now); **Što je ovo?** (the foot, and new: the guest's and the coaches' hints). A failed read a
  "Pokušajte ponovno" row (`attendance-error`).
- **Dolasci** (`screens/KlubAttendanceScreen`): on a `Page`; the answer ("Nije poslano: n" in its tone, else "Zadnjih 7 dana: n
  termina"); **Nije poslano** each waiting sheet a row → the sheet (text links until now); **Pošalji sada the bottom button**
  (`klub-attendance-send-now`); **Zadnjih 7 dana** as rows (`klub-attendance-sheet-<e>-<d>`; ≈ 85 pt cards until now) with
  "Evidentirano: n od m" / "Evidencija još nije vođena" in its tone, "samo pregled", "nije poslano" on their own line; the numbers
  under **Više › Brojke dolazaka**: Ovaj mjesec · Sezona a `Segment` (31.6 pt chips until now; `klub-attendance-period-*` kept),
  **Grupa: Sve grupe** → Koja grupa? (chips until now), per group and per kind as `Facts` (`klub-attendance-groups`), each player a
  row (`klub-attendance-player-<m>`; ≈ 34 pt until now), the coaches as `Facts` (`klub-attendance-coaches`); Što je ovo? (the foot).
- AppContent hands both screens `onOpenWhatIs` and `onOpenHelp`.
- `api/bin/e2eTask17ui.sh` step 2 waits for the last 7 days' row, opens Više › Brojke dolazaka (`klub-attendance-numbers`) and then
  the period's Segment (the numbers moved one tap deeper).

### Removed
- **Dolasci' red "Odbaci"**, which discarded a refused sheet's taps unasked: a refused sheet is a row to its sheet, where Odbaci asks.
- The sheet's and Dolasci' `TouchableOpacity`s, chips, links and the shared card sheet; the texts `attendance.cancelled`, `until`,
  `coachLine`, `changesTitle`, `changeLine` (their words are the `Facts`' and the change log page's).

### Fixed
- **Odbaci discarded the refused taps unasked** (on the sheet and on Dolasci; LAYOUT §7.1 found 2): it asks on the page.
- **The medical dot was colour only** (R10): its word beside it.
- **Targets under 44 pt** (A 85, 87, 90–93, 97, 99, 100): every target 50 / 56 / 58 pt, 10 apart; none of the two screens' own texts
  under 12.5 pt (the shared `components/MedicalDot` keeps its 12 pt glyph and 10 pt ✎ for a parent's unconfirmed date: §7.1 found 6,
  left to the step that rebuilds the medical screens).
- **Dolasci' group chips vanished once a group was picked** (the numbers then hold that group only), leaving no way back to "Sve
  grupe" but leaving the screen: the Grupa: row stays while a group is picked.
- A failed read of the sheet or of Dolasci had no way to try again on the web (no pull there): a "Pokušajte ponovno" row.

### Tested
- `npm test` 569 → **602**, `# fail 0` (`utils/__tests__/sheetView.test.ts` 33 new; `attendanceOutbox.test.ts`, `coveredScreens.test.ts`
  and `updateRun.test.ts`' hold of the open sheet unchanged and passing); `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all`
  passes; `npm run bundle:ios` bundles (1 313 modules); `npm run build:web` exports (781 modules; 779 before) and its
  `postWebExport.js` stops where it stopped before the first edit (the open host check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before and after**: coding iOS `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android
  `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both times); development iOS
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`): 224 / 226, R13.6 and R13.8 failing on the date (before the 12th; tasks 46–50's too). A
  first run beside a web build failed R9.4–R9.9 too (a 401 to the mother's sign-up under load); run alone it passed them.
- UI scripts on throwaway MySQLs, before → after (the web build): `e2eTask17ui` 10 → 10 (Danas → the Evidencija tile → the sheet,
  "Svi prisutni" + Luka absent, the network off: "Nije poslano: 1", on: sent once; ☰ › Dolasci › Više › Brojke dolazaka; after 15:00, so
  its hour-dependent check passed both times), `e2eTask20ui` 10 → 10.
- **Counted in the web build** (§2's table; `app/bin/webPage.mjs`, one click each, as `trener1@` with today's U9 training, from
  Danas; before → after): **the whole group present 2 → 2**, **one child absent 2 → 2**, the whole group then one absent 3 → 3, one late
  2 → 2, an excused player's reason 4 → 4 (+ typing), Pošalji sada 2 → 2, the sheet through ☰ › Dolasci 3 → 3, a guest from another
  group 3 → 3 (from the sheet; + typing), a coach present 1 → 1. None takes a tap more. Offline in the browser: "⏳ Nije poslano: 1",
  then online: sent once (the count's run and `e2eTask17ui`).
- Looked at in the web build (`app/bin/webShot.mjs` and `webPage.mjs`, throwaway MySQLs) at 393 and 1 280 pt, light and dark, Manja ·
  Srednja · Veća, HR and EN (English after Postavke › Jezik aplikacije), in "Klub" as `trener1@` (today's U9 sheet: the answer, the
  marks, the guest's page, Promjene evidencije, Što je ovo?, the coaches; Dolasci, Brojke dolazaka, Koja grupa?), `predsjednik@`
  (Dolasci with every group, yesterday's U11 sheet, writable, no "until"), `trener1@` on a sheet past its 7 days (read only: the reason,
  no buttons, the coaches as lines); offline (the banner, then sent); a tap the API refuses (a member not on the list: "Klub nije
  prihvatio: …", **Odbaci → "Odbaciti neposlane dodire?"**, Odustani keeps it, Odbaci removes it). A phone shows the four statuses in
  two rows of two at every step, the 1 280 pt window in one row.
- **Not checked here** (`UPUTE.md` §6 "Zadatak 51"): a phone (the thumb on the pitch, VoiceOver's words, the largest iOS text,
  Android's back on the question, the guest's page and Brojke dolazaka).

## [0.0.1] — Task 50: one-hand layout, step 5 of 21: Danas (the answer, the Evidencija tile per today's sheet, Sljedeći termin, the role's count tiles, the week as rows, ＋ Novi termin a row, Moje grupe, Više › Što čeka upravu) and Termini (Grupa: → Koja grupa?, ＋ Novi termin at the bottom) (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site). No
package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build
was looked at and counted in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Danas and Termini" and "The
coach on the field, counted", §6 questions 9 and 10, Appendix A.6, §7.4. **Who sees what is unchanged**: the API's parts decide
(an occurrence's `AttCanWrite` / `AttMarked` and counts, `my.CanWriteAny`, GET /clubs/:id/today's parts by role, absent for a role
that may not see them) and `navigation/appTabs.ts`' KLUB_MENU for Blagajna; **no new API call** (Danas reads GET
/clubs/:id/events and GET /clubs/:id/today, Termini the first, as before) and **no medical or criminal-record read** on either.

### Added
- **`utils/todayView.ts`** (pure; `utils/__tests__/todayView.test.ts`): `todayTiles` (Danas' tiles in §2's order, at most five,
  each only when it has something: Evidencija per occurrence with a sheet I may take or that has marks -- the old chip's rule --,
  Sljedeći termin, Upisi, Dužnici (the president's and the treasurer's), Blagajna, Obveze kluba; the rest `more`, rows under
  Više), `listTiles` (Termini's Evidencija tiles), `todayAnswer` + `answerKey` ("1 termin" / "2 termina"), `waitingLines` (Što
  čeka upravu: every other line of the old cards, and a count whose tile did not show because it was 0), `treasuryFor` (KLUB_MENU's
  roles for Blagajna), `sheetShown`, `sheetValue`, `rsvpCounts`, `shownRows`, `daysOf`, `debtorsFact`, `obligationCounts`, `myGroups`.
- **Što čeka upravu** (an inner level of Danas, `klub-today-waiting` → `klub-today-waiting-page`): the parents' requests and the
  coaches' proposals ↗ (the console), the statement's line ↗ ("Treba uvesti" in its tone when late), the statement lines to
  review ↗, "Zadnji obračun" (text), the obligations' line → Obveze kluba, and "Upisi za odobrenje: 0" / "Dužnika: 0 · …" when
  those were no tile.
- **Koja grupa?** (an inner level of Termini, `klub-events-groups`): Sve grupe and the groups as `Choice`s (`klub-events-group-<g>`,
  the ones the chips offered: the board's all, else mine); a tap picks and goes back.
- `ScreenNavigationProps.onOpenTreasury` (AppContent: `klubTreasury`) for Danas' Blagajna tile.
- testIDs: `klub-today-answer`, `klub-today-next`, `klub-today-treasury`, `klub-today-waiting`, `klub-today-waiting-page`,
  `klub-today-waiting-obligations`, `klub-today-what-is`, `klub-events-group`, `klub-events-groups`, `klub-events-sheets`.
- Texts (HR, EN): `klubToday.answerOne`, `answerMany`, `answerNone`, `answerNext`, `nextTile`, `sheetOf`, `sheetNotTaken`,
  `signupsValue`, `overdue`, `quickEntry`, `openValue`, `lateValue`, `members`, `waitingTitle`, `statementLate`, `lastRunLabel`,
  `groupRow`, `whichGroup`.

### Changed
- **Danas** (`screens/KlubTodayScreen` variant `today`): on a `Page` of blocks (the header and the club bar above it). The answer
  ("Danas: 1 termin" · "16:30 · ⚽ Trening U9"; "Danas nema termina" · "Sljedeći: …"); the tiles (`klub-today-cards`):
  **Evidencija** "0 od 10" · "⚽ Trening U9 · 16:30" ("… · nije poslano" in its tone while taps wait here), **the sheet in one
  tap** (the 27.6 pt chip inside an 85 pt card until now; its testID `klub-event-<e>-<d>-attendance` is on the tile), **Sljedeći
  termin** "Sutra 17:00" · "⚽ Trening U11 · ✓ 2 · ✗ 1 · ? 9", **Upisi** "1 za odobrenje" (PR SE), **Dužnici** "37" · "dospjelo
  1.909,00 €" (PR TR), **Blagajna** "Brzi unos" (PR TR, new: §6, 9), **Obveze kluba** "Kasni: 9" in its tone / "Otvoreno: 3" (the
  board), the sixth a row under Više with the same testID; the secretary's debtor count a `Facts` line ("Dužnici 37", no target,
  no amount, as before); the week as `Row`s under the old headings (one target each → Termin: the time, "⚽ Trening U11 · U11 ·
  Glavni teren", "Promijenjeno vrijeme ili mjesto" its line, ✓ · ✗ · ? its value and in words for VoiceOver, "Otkazano: …" in its
  tone); **＋ Novi termin** a row after the week (a 38.8 pt button above the list until now; `klub-event-new`); **Moje grupe**
  (C TM; `klub-today-groups`): each group a row "U11" · "članova: 12" → the roster (31 pt lines until now); Više (the overflow, Što
  čeka upravu); Što je ovo? (the foot); a failed read a "Pokušajte ponovno" row (`klub-events-error`; an error text with no retry
  until now). Pull to refresh re-reads the occurrences and the role's counts; the bump re-reads both, as before.
- **Termini** (variant `list`): on a `Page`; **Grupa: Sve grupe** a row → Koja grupa? (31.6 pt chips until now), the Evidencija
  tiles of its rows (the chip was on Termini's cards too), the same rows for four weeks, **＋ Novi termin** the bottom button.
- `events.todayFoot` says "pločica Evidencija" / "the Attendance tile" where it said "📋 Evidencija".
- `api/bin/e2eTask16ui.sh` step 4 reads Danas' counts from the occurrence's row (`klub-event-<e>-<d>`; `…-counts` went);
  `api/bin/e2eTask25ui.sh` step 3 waits for and clicks the Obveze kluba tile (`klub-today-obligations-open`), reads the tab
  (`tab-today`) for "Obveze kluba" and "Dužni…", and its words say tiles.
- Tests: `navigationProps` (KlubTodayCards off its list), `accessibility` A9 (Danas' Što čeka upravu carries VoiceOver's way back
  as Početna's pages do), `tone` (25 files take `linkColor`: KlubTodayCards went).

### Removed
- **`components/KlubTodayCards`** (its lines are Danas' tiles, rows and Što čeka upravu's lines, their testIDs with them) and its
  texts `klubToday.waiting`, `money`, `lastRun`, `groupLine`, `debtorsCount`.
- The occurrence card with a button inside it (`TouchableOpacity` in a `TouchableOpacity`: the dev build's "button inside a
  button" error that tasks 47 and 49 noted), the chips, the 38.8 pt button and the shared card sheet on Danas and Termini.

### Fixed
- **The attendance chip was a 27.6 pt target inside the card's target** (A 81): the Evidencija tile, 76 pt, one target.
- **Danas' lines were ≈ 31 pt targets** (Moje grupe, Čeka vas, Novac, Obveze; A 73–76), Termini's group chips 31.6 pt (A 78),
  ＋ Novi termin 38.8 pt (A 77), "Promijenjeno vrijeme ili mjesto" 12 pt (A 80): rows and tiles of 56 / 76 pt, a 50 pt bottom
  button, no text under 12.5.
- **A failed read on Danas and Termini showed an error with no way to try again on the web** (no pull there): a "Pokušajte
  ponovno" row.

### Tested
- `npm test` 542 → **569**, `# fail 0`; `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios`
  bundles (1 311 modules); `npm run build:web` exports (779 modules, as before) and its `postWebExport.js` stops where it stopped
  before the first edit (the open host check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before and after**: coding iOS `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android
  `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both times); development iOS
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`): 224 / 226, R13.6 and R13.8 failing on the date (before the 12th; tasks 46–49's too);
  nothing in `api/` but the two UI scripts' lines changed.
- UI scripts on throwaway MySQLs, before → after (each script's web build): `e2eTask16ui` 12 → 12 (Danas' counts read from the
  row), `e2eTask17ui` 10 → 10 (Danas → the Evidencija tile → the sheet, two taps, offline and back), `e2eTask25ui` 11 → 11 (the
  president's Obveze kluba tile → Obveze).
- Counted in the web build (§2's table; `app/bin/webPage.mjs`, one click each from Danas, before → after): as `trener1@` with
  today's training, **today's sheet 1 → 1**, **the occurrence 1 → 1**, **＋ Novi termin 1 → 1**, **a group's roster 1 → 1** (a
  scroll to Moje grupe); as `predsjednik@` **Upisi 1 → 1**, **Obveze 1 → 1** (on a day with a sheet the sixth tile, a row under
  Više after a scroll); as `blagajnik@` **Dužnici 1 → 1**. None takes a tap more.
- Looked at in the web build (`app/bin/webShot.mjs`, throwaway MySQLs) at 393 and 1 280 pt, light and dark, Manja · Srednja ·
  Veća, HR and EN (the demo accounts are Croatian: English after Postavke › Jezik aplikacije › English), in "Klub" as
  `trener1@` (Danas with today's U9 training, Termini, Koja grupa?, Termini for U9), `predsjednik@` (the six tiles, Što čeka
  upravu), `tajnik@` (the debtor count as text) and `blagajnik@` (Dužnici, Blagajna, Obveze kluba).
- **Not checked here** (`UPUTE.md` §6 "Zadatak 50"): a phone (the thumb, VoiceOver's words, the largest iOS text, Android's
  back on Što čeka upravu and Koja grupa?).

## [0.0.1] — Task 49: one-hand layout, step 4 of 21: Raspored (Tjedan · Popis, ‹ · Ovaj tjedan · ›, the occurrence tiles with the person's name and Dolazim · Ne dolazim), Zašto ne dolazi? as a page, Termin (the answer and Facts, Dolazi li?, Tko dolazi and Evidencija dolazaka tiles, Više › Uredi, Otkaži, Vrati, Obriši asking on the page) (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site). No
package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build
was looked at and counted in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Raspored and Termin" and "The
coach on the field, counted", §6 questions 7 and 8, §7.1 found 2–4, §7.4. **Who sees what is unchanged** (the API's rows and
`my.CanWrite` / `CanSeeReplies` / `CanAnswerStaff` / `CanAnswer` decide, as before); no new API call; **the medical dots of
Termin's list are read where, when and as often as before**: once when Termin opens with the list (a look the API logs), never
on a socket event; the Tko dolazi page only draws them.

### Added
- **`utils/rsvpView.ts`** (pure; `utils/__tests__/rsvpView.test.ts`): `rsvpButtonsShow` (the API lets me answer, the RSVP is on,
  not cancelled), `noTapAction` (Ne dolazim sends at once, or asks why where the event asks a reason, as before), `reasonReady` (two
  characters), `answerLine` (who answered what; "Odgovorite do …" before the deadline, "Rok za odgovor je prošao: javite se
  treneru." after), `deadlineState` (Termin's fact), `replyWord`, `replyGroups` (Bez odgovora, Ne dolaze, Dolaze), `NO_REASON_IDS`.
- **`utils/eventView.ts`** (pure; `utils/__tests__/eventView.test.ts`): Termin's parts for exactly whom they showed before (Dolazi
  li?, Sljedeći termini, the Tko dolazi tile, the Evidencija dolazaka tile, Više for `my.CanWrite`: Uredi, Otkaži or Vrati, Obriši
  with a day and nobody answered; Što je ovo?'s texts) and the writer's calls as before (`cancelAsksScope`, `cancelDefaultScope`,
  `cancelsWholeSeries`, `cancelCall`, `restoreCall`, `restoresWholeSeries`).
- **Zašto ne dolazi?** (`components/RsvpButtons` `RsvpReasonPage`, `useRsvpReason`): a page, an inner level of the screen it is on
  (Početna's pages, Raspored's tab level, Termin's steps, Moja djeca over the child): "Zašto ne dolazi? (klub to traži)", who and
  what, **Bolest · Škola · Putujemo** as `Choice`s that send at once and go back, **Drugi razlog** typed, **Pošalji: ne dolazi** at
  the bottom (off with its reason under two characters); the API's sentence (117710 after the deadline) on the page; ‹ Natrag, the
  swipe, Android's back, Esc and VoiceOver's Z leave it unsent.
- Termin's steps (inner levels that nest, each Back one step): **Tko dolazi** (`event-replies`), **Zašto?** (`event-cancel-form`),
  the cancel's question (`event-cancel-ask`), **Što otkazujete?** (`event-cancel-scopes`), Vrati termin's and Obriši termin's
  questions (`Ask`: `event-restore-ask`, `event-delete-ask`), Zašto ne dolazi?.
- testIDs: `schedule-person-<key>`, `schedule-people`, `schedule-for`, `schedule-week`, `schedule-failed`, `schedule-week-failed`,
  `schedule-what-is`; `…-rsvp-reason-<ill|school|away>`, `…-rsvp-page`; `event-facts`, `event-retry`, `event-replies-open`,
  `event-replies-<pending|no|yes>`, `event-edit`, `event-cancel-why-<rain|field|coach>`, `event-cancel-next`, `event-cancel-scope`,
  `event-cancel-no`, `event-cancel-whole`, `event-cancel-error`, `event-restore-ask` / `-ok` / `-no`, `event-delete-ask` / `-ok` /
  `-no`, `event-what-is`.
- Texts (HR, EN): `schedule.view`, `schedule.loadFailed`, `schedule.weekFailed`, `schedule.retry`; `events.reasonOther`,
  `events.reasonShort`, `events.staffYes`, `events.staffNo`, `events.whoComes`, `events.deadlinePassed`, `events.editEvent`,
  `events.cancelWhy`, `events.cancelQuestion`, `events.cancelQuestionAll`, `events.cancelWholeSeries`, `events.cancelReasonLine`,
  `events.cancelScopeRow`, `events.cancelScopeAsk`, `events.restoreTitle`, `events.restoreBody`, `events.restoreWhole`,
  `events.restoreOk`, `events.deleteSeries`, `events.fact.*`.

### Changed
- **Raspored** (`screens/ScheduleScreen`): on a `Page` of blocks. Za koga as Početna's (the same pick; a `Segment` with one child,
  a row → Za koga? with more, the pick's note); **Tjedan · Popis** a `Segment` (it was 27.6 pt chips that touched); the week as
  the answer ("Ovaj tjedan" · "07.12. – 13.12."), **‹ · Ovaj tjedan · ›** two 44 pt `RoundButton`s and a 50 pt button (it was
  ≈ 31 × 25 pt and a hidden 16.8 pt label; the middle one is off while on this week); the days' headings "Srijeda, 9. prosinca ·
  danas" (only the first letter capital: "Prosinca" went); Što je ovo? (the empty schedule's sentence, the pick's note); pull to
  refresh as before.
- **`components/EventCard`**: a `Tile` (one target → Termin) with **the person's stripe and name always** ("LUKA · NK PRIMJER";
  the name was a 12 pt pill only with Svi), the time its value, "⚽ Trening U11 · Glavni teren · okupljanje u 16:45"; cancelled the
  alert tile "Otkazano: …" (no buttons, as before); "Promijenjeno vrijeme ili mjesto" in its tone; the answer line in the tile;
  `withDay` (Termin's Sljedeći termini, the child's page) puts the day in its label. `showPerson` went.
- **`components/RsvpButtons`** (Početna, Raspored, Termin, the child's page, the staff's list): always BottomButton's `inCard` pair,
  50 pt and 10 apart (it was 28.8 / 34.8 pt pills 8 apart, the staff's "answer for" 28.8); the staff's say **Dolazi · Ne dolazi**;
  `onAskReason` (required) opens Zašto ne dolazi?; `compact` and `placement` went (it is always the pair).
- **Termin** (`screens/EventScreen`): on a `Page`. The answer (the title; "Otkazano: …" in its tone; the day and the time; the
  kind and the club) and `Facts`; **Dolazi li?** per member with the pair; **Sljedeći termini**; the **Tko dolazi** tile → its page
  (the counts, the three groups with their counts, each person's answer in its word and tone, who answered, "nazovite", the 🩺 dot
  **with its word** — Vrijedi, Uskoro istječe, Istekla, Nema svjedodžbe; grey and wordless where the role sees none —, the staff's
  50 pt pair); the **Evidencija dolazaka** tile (it was a 38.8 pt button in the list's card); **Više** for a writer: **Uredi
  termin** (the top bar's "Uredi" until now), **Otkaži termin** → **Zašto?** (Kiša · Teren pod vodom · Trener je spriječen as
  `Choice`s that go on, Drugi razlog + Dalje) → the question on the page ("Otkazati Trening U11, sri 9. 12. 17:00?", the reason,
  who is told, **Što otkazujete: Samo ovaj termin ›** for a series with a day, preselected as before) with **Odustani · Otkaži i
  obavijesti**, **Vrati termin (ipak se održava)** and **Obriši termin** (a row, no longer a 17 pt text), each asking on the page;
  Što je ovo? ("Za ovaj termin ne prijavljuje se dolazak.", "Evidencija dolazaka otvara se na dan termina.", the cancel's hint).
- Početna's occurrence tiles: Ne dolazim with a reason opens Zašto ne dolazi? (a page of Početna; task 48 left the old box);
  Moja djeca's child page (`components/ChildOverview`) passes it on, its occurrences the rebuilt cards with the day.
- App.tsx: Termin gets `onOpenWhatIs` and `onOpenHelp` (its Što je ovo?).
- `api/bin/e2eTask16ui.sh` step 4, the line naming what moved: Danas → Termin → the **Tko dolazi** tile (`event-replies-open`) →
  its page (the counts and the two answers read there) → Esc → **Više › Otkaži termin** → the typed reason → Dalje
  (`event-cancel-next`) → **Što otkazujete** (`event-cancel-scope`) → `event-cancel-scope-one` → **Otkaži i obavijesti**.
- Tests: `navigationProps` (Ask, Facts and PageAnswer off `WAITING`: Termin and Raspored draw them).

### Removed
- Raspored's old person chips and Početna's old styles it kept (task 48), RsvpButtons' pills and reason box, Termin's inline
  cancel form, its "Uredi" in the top bar and its `appAlert`. The text `events.edit` ("Uredi"; Termin's row says "Uredi termin").

### Fixed
- **Termin's cancel label showed i18next's "key 'events.cancelReason (hr)' returned an object instead of string"** (the label
  read the quick reasons' object; §7.1 found 3): the step's question is "Zašto?".
- **Vrati termin restored and told everyone unasked**; now it asks ("Vratiti termin?" · what happens · Odustani · Vrati termin).
- **Cancelling an event opened without a day cancelled the whole series without a word**; the question now says "Otkazuju se svi
  termini ovog niza (…)". **"Obriši termin" deleted a series while the question said "termin"**; it now names the series.
- **Termin said "Odgovorite do …" after the deadline**; now "Rok za odgovor je prošao".
- **Raspored's first failed read spun forever, and a failed week outside the store showed seven "—"**; both say so with a
  "Pokušajte ponovno" row.
- The targets under 44 pt and texts under the floor of these screens (§7.1 found 5 and 6): the 27.6 pt segment, the ≈ 31 × 25 pt
  arrows, the hidden 16.8 pt label, the 28.8 / 34.8 pt RSVP and 24.4 pt reason chips, the 32.8 pt field, the 31.6 pt scope and
  reason chips, the 38.8 pt buttons, the 17 pt delete text, the 12 pt lines and pill; a person's colour shown alone (§7.1 found
  7: the name is always there now), the medical dot's colour alone (its word beside it now).

### Tested
- `npm test` 515 → **542**, `# fail 0`; `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios`
  bundles (1 311 modules); `npm run build:web` exports and its `postWebExport.js` stops where it stopped before the first edit
  (the open host check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before and after**: coding iOS `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android
  `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both times); development iOS
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`, on API port 5199): 224 / 226, R13.6 and R13.8 failing on the date (before the 12th; tasks
  46–48's too); nothing in `api/` but `e2eTask16ui.sh`'s step-4 line changed.
- UI scripts on throwaway MySQLs, before → after (the final code's web build): `e2eTask16ui` 12 → 12 (its step 4 through the Tko
  dolazi page, Esc, Zašto?, Što otkazujete and the question), `e2eTask20ui` 10 → 10, `e2eTask25ui` 11 → 11 (the child's page and
  Početna with the rebuilt cards and buttons).
- Counted in the web build (§2's table), before → after: **Dolazim from Raspored 1 → 1**; **Ne dolazim with a reason 3 → 2**
  (Ne dolazim, Bolest; a typed reason 3 + typing → 3 + typing); **cancel a training for rain as `trener1@` from Danas 4 → 4** (the
  card, Više › Otkaži termin, Kiša, Otkaži i obavijesti; webShot taps the last match, so the week's Thursday U9 rather than
  today's: the same path). None takes a tap more.
- Looked at in the web build (`app/bin/webShot.mjs`, throwaway MySQLs) at 393 and 1 280 pt, light and dark, Manja · Srednja ·
  Veća, HR and EN, as `mama.horvat@` (Raspored, Popis, an outside week, Zašto ne dolazi?, Termin), `baka.horvat@`,
  `dino.maric@`, `trener1@` in "Klub" (Termin, Tko dolazi, Zašto?, the question, Što otkazujete, Vrati termin's question) and
  `tajnik@` in "Klub" (Obriši termin's question naming the series).
- **Not checked here** (`UPUTE.md` §6 "Zadatak 49"): a phone (the thumb, VoiceOver's words, the largest iOS text, Android's
  back on the steps).

## [0.0.1] — Task 48: one-hand layout, step 3 of 21: Početna (Za koga, the notice tiles and their pages, the next occurrence with Dolazim · Ne dolazim, Za platiti, Treba vas, Klub, the rows, Više) and Izbornik (the account tile, the mode tile, each role's rows first, the paperwork under Više) (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site). No
package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build
was looked at in headless Chrome on throwaway MySQLs. `docs/LAYOUT-ONE-HAND.md` §2 "Početna" and "Izbornik", §6 questions 2–7,
§7.4. **Who sees what is unchanged** (the API's answer and `navigation/appTabs.ts`' roles decide, as before); no new API call and
no medical or criminal-record read of Početna's or Izbornik's own.

### Added
- **`utils/homeTiles.ts`** (pure; `utils/__tests__/homeTiles.test.ts`): Početna's tiles -- the notices first (Uvjeti, Obavijest,
  Nova verzija, one Poziv kluba per invitation, Čeka vas poziv), the next occurrence (at most two tiles, a third a row), Za platiti
  per member with something open, Treba vas, Klub, Imam kod --, at most five (R1), what does not fit a row (an occurrence among the
  occurrences, the rest under Više); `nextOccurrences` (today's rule: not over, three at most), `personPickView` (none without a
  child, a Segment with three choices, else a row), `pickNoteKey`, `occurrenceState` / `OCCURRENCE_STATE_KEY`, `dayWord`, `clockOf`,
  `warningsView`.
- **`utils/menuView.ts`** (pure; `utils/__tests__/menuView.test.ts`): Izbornik's rows from today's `MOJE_MENU`, `KLUB_MENU` and
  `menuFor` (`menuItems` is the grid's list, moved unchanged), each in exactly one place -- the account tile (Profil), the first
  level (each role's everyday rows; Prijavi zabrinutost in both modes) or Više (the paperwork) --; `menuRowValue` (the badges as
  values in words); `modeTileView`. **The test holds every club role and eleven mixes, and "Moje" for everybody, to the rows
  written out as they were on 2026-12-08.**
- **`screens/PersonPickScreen`** (NavScreen `personPick`, `ScreenNavigationProps.onOpenPersonPick`; no web address): **Za koga?**,
  Svi, each child ("pratnja" under a child I only help with) and Ja as `Choice`s (`person-chip-<key>` in `person-pick-choices`); a
  tap sets `usePersonsStore.selected` (Raspored's too) and goes back.
- Početna's pages as **inner levels** (`SwipeBackWrapper` around the tab; the swipe, Android's back, Esc and -- the level's own
  `onAccessibilityEscape` -- VoiceOver's Z go back): Uvjeti, Obavijest, Nova verzija, Poziv kluba, Treba vas, Klubovi i članstva.
- `components/RsvpButtons` `placement="inCard"`: Dolazim · Ne dolazim as BottomButton's in-card pair (50 pt, 10 apart; the
  testIDs `…-yes` / `-no` kept), the answer given on its button ("✓ Dolazim"), the old reason box under them when the event asks
  one (task 49 makes it a page). `components/ClubInvites` `only` (one invitation).
- testIDs: `home-greeting` (always on Početna: the scripts' "Početna is here"), `home-screen`, `home-consent`,
  `home-consent-<doc>`, `home-consent-accept`, `home-platform-announcement`, `home-announcement-dismiss`, `home-update`,
  `home-update-hide`, `home-update-open`, `home-club-invite-<id>`, `home-warnings` (Treba vas with more than one warning),
  `home-open-children`, `home-what-is`, `menu-what-is`, `person-pick-screen`, `person-pick-choices`.
- Texts (HR, EN): `home.forWhom*`, `home.pickQuestion`, `home.pickNote`, `home.clubsRow`, `home.clubsTitle`, `home.childAll`, `home.important`,
  `home.new`, `home.consentFailed`, `home.tile.*`, `menu.klubLine`.
- Tests: `homeTiles.test.ts` (16), `menuView.test.ts` (14), `accessibility.test.ts` A9 (a tab root's inner level has its own
  scrub).

### Changed
- **Početna** (`screens/HomeScreen`): on a `Page` of blocks. The greeting; Za koga; the notice tiles → their pages; THE NEXT
  OCCURRENCE first ("SUTRA · 17:00 · ⚽ Trening U11 · Luka: dolazi", the person's stripe and name; Otkazano in red with its reason)
  with Dolazim · Ne dolazim under it; Za platiti (the amount, "dospjelo …", in its tone); Treba vas (the count, "Liječnička
  svjedodžba: nema svjedodžbe, uskoro istječe · Privole bez odgovora"; one warning opens its place, more a page of rows, each with
  its state in words where the dot was colour only); Klub ("Način rada: Moje" · "Klub: NK Primjer", a spinner, off offline with its
  line); Imam kod. Then the announcements (≤ 4, "Važno" / "Novo") and the polls (≤ 3, the notice) as `Row`s with their Sve …
  rows; Više › Klubovi i članstva, Sve o djetetu: Luka, Moja djeca (no child); Što je ovo?. The documents' Prihvaćam now says
  when it failed (it was silent). Pull to refresh as before.
- **The update card** (`UpdateAvailableCard.tsx`) is `useUpdateView` + `UpdateTile` + `UpdatePage`: the same rule
  (`updateCard`), deadline tiers, Sakrij's two meanings, the store link and its failure line; the tile in the notice / alert tone
  with "Ažurirajte uskoro / odmah"; its Ažuriraj a primary BottomButton (it was white on amber, 3.8 : 1).
- **Izbornik** (`screens/YouScreen`): rows, where it had two columns of 120 pt tiles. The account tile (the photo or the initial,
  the name, the e-mail → Profil; `menu-profile`); the header's 👤 went (❓ ⚙️ stay). The mode tile: "Moje" "Klub: NK Primjer"
  (`menu-klub-switch`, a spinner, off offline with its line, the error as its line), "Klub" "Natrag u Moje" with the club and my
  roles (`klub-leave`; works offline), the rows Promijeni klub (`klub-change`, several clubs, off offline) and Otvori konzolu ↗
  (`klub-console`, the board, the console's line under it). The rows of my role, the tiles' descriptions their second lines, the
  badges their values in words ("Nepročitano: 3", "Poziva: 1"; VoiceOver reads them); under Više the paperwork. Što je ovo?:
  the mode's hint and Kako: Način „Klub” (with a club role).
- "Klub" mode's ☰ › 📣 Obavijesti is **Obavijesti kluba** (`klubMenu.announce`, HR and EN; the list's own title with it), so
  Izbornik has no two rows called Obavijesti. `menu.unread` "{{n}} nepročitano" → "Nepročitano: {{n}}" (EN "Unread: {{n}}").
- Raspored keeps Početna's old chip styles (they were `HomeScreen/styles.ts`'): moved into `ScheduleScreen` unchanged until task 49.
- UI scripts, the lines naming what moved: `e2eTask05.sh` (sign-in waits for `home-greeting`; the mother's people on Za koga?;
  no Za koga without a child; English reads the greeting; the father's no-contact check leaves out his own e-mail, now on
  Izbornik's account tile), `e2eTask06.sh` (Početna's waits: `home-greeting`), `e2eTask11ui.sh` and `e2eTask25ui.sh` (Treba vas:
  its page when it holds more than one warning; the row opens Privole / the membership), `e2eTask12ui.sh` (the Za platiti tile's
  words, where the card said "Otvoreno: 55,00").
- Tests: `navigationProps` (54 screens, 49 members; Tile, MoreGroup, WhatIsRow off `WAITING`), `tone` (white on `warningFill` off
  the known list and no background filled with it; the update card's stripe off the fills; 26 `linkColor` files),
  `accessibility` (A9).

### Removed
- `components/HomeMedicalWarnings` (Početna's warnings card; Treba vas and its page draw them now). Unused texts:
  `home.card.events` / `fees` / `warnings`, `home.childPage`, `home.openChildren`, `home.invitesOpen`, `home.consentsOpen`,
  `menu.headerProfile`.

### Fixed
- Početna's 38 pt person chips, 28.8 pt RSVP buttons, 18 pt links and the update card's 22 pt ✕ and 34 pt Ažuriraj; Izbornik's
  36.8 pt mode buttons, 12 pt descriptions and 10 pt badges (`docs/LAYOUT-ONE-HAND.md` §7.1, found 5 and 6 for these screens).
- The parent's "is training on today, and is my child signed up?" was below the fold (below the clubs card); now it is the first
  everyday tile.

### Tested
- `npm test` 484 → **515**, `# fail 0`; `npm run typecheck` clean; `bin/CheckI18nKeys.sh --all` passes; `npm run bundle:ios`
  bundles (1 301 modules); `npm run build:web` exports and its `postWebExport.js` stops where it stopped before the first edit
  (the open host check, `ORDERTODO.md` › 37, item 3), nowhere else.
- **The six fingerprints are the same before and after**: coding iOS `8edf76548a4ca13be75fe9a65a28fedc3ca59d82`, Android
  `5d0b2f45edd455fcc218a67f38bfb77b96040285` (this Mac on 192.168.18.31 both times); development iOS
  `a01a46a74bb74a42a38b9a973db11bea3e48e1c9`, Android `b19032172fd182872f59a78ca4450affcb839f87`; production iOS
  `41ee81c6518c40bc1776690ffc68ba09a25ba6f4`, Android `68ada3a44aab9bebef8c5afb4668f34ec41ab0f8`.
- The rehearsal (`api/bin/rehearsal.sh`): 224 / 226, R13.6 and R13.8 failing on the date (before the 12th; task 46's and 47's
  too); nothing in `api/` but the UI scripts' lines changed.
- UI scripts on throwaway MySQLs, before → after (the final code's web build): `e2eTask16ui` 12 → 12, `e2eTask19ui` 8 → 8,
  `e2eTask24ui` 10 → 10, `e2eTask25ui` 11 → 11, `e2eTask05` 35 → 35 (Metro). Also, after only: `e2eTask11ui` 23 / 23,
  `e2eTask12ui` 15 / 15, `e2eTask07ui` 20 / 21 (the console checklist's "goes active", the date-dependent failure task 45 found),
  `e2eTask06` 32 / 35 (the three task 47 had: the stopped web build writes no robots.txt, two checks need the site's dev server).
- Looked at in the web build (`app/bin/webShot.mjs`, throwaway MySQL) at 393 and 1 280 pt, light and dark, Manja · Srednja ·
  Veća, HR and EN, as `mama.horvat@` (Svi, Luka, Ja; Treba vas, Klubovi i članstva, Što je ovo?), `baka.horvat@`, `dino.maric@`,
  `tata.kovac@` (two children: Za koga?), `trener1@` (Početna, Klub, offline), `predsjednik@`, `blagajnik@`, `tajnik@` in "Klub".
- Counted in the web build as `mama.horvat@`: Dolazim for Luka's next training 1 tap (was 1 and a scroll: it is now the first
  tile's button, without scrolling); Ne dolazim with a reason 3 (3); the open fee's slip 2 (2); an unread announcement 1 (1); as
  `trener1@` into "Klub" 1 (1).
- **Not checked here** (`UPUTE.md` §6 "Zadatak 48"): a phone (the thumb, VoiceOver's words, the largest iOS text, the update tile,
  which the web never shows).

## [0.0.1] — Task 47: one-hand layout, step 2 of 21: the frame (the headers, the tab bar, the club bar, the ready bar, HelpLink, the get-the-app bar, ListRow), a wide window's column, Esc (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site). No
package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build
was looked at and measured in headless Chrome on throwaway MySQLs. weAndMe's task 52 ported (`docs/LAYOUT-ONE-HAND.md` §1, §2
"The frame" and "A wide window", §7.4); no page's own content changed.

### Added
- **`utils/wideLayout.ts`** (pure; `utils/__tests__/wideLayout.test.ts`): `wideModeOf(width)` -- the phone's layout up to 700,
  one column above --, `appMaxWidthOf` (600), `appWidthAt`. **App.tsx `AppColumn`** draws the get-the-app bar and AppContent
  (the tab layer and every stack layer) in a centred column of at most 600 pt with a hairline at its edges and the app's
  background outside, the same tree at every width (a resize keeps every screen); `AppDialogHost` stays over the window. The
  same rule on a native iPad by its width (from 744 / 768 pt).
- **Esc on the web is Natrag** (App.tsx, one `keydown` listener, web only): a library sub-modal, then `accessibilityBack` (an
  inner level up one, else a pop, never the lone sign-in screen); nothing on a tab; nothing while the app's dialog, the
  sign-out question, maintenance, the version gate or the start's spinner is up. **Tab moves through what is drawn**: a covered
  layer (the tab under a pushed screen, a stack layer under the top) is `inert` on the web (App.tsx `inertOnWeb`, from its
  ref: react-native-web does not pass it); before, Tab went through the hidden tab's header and tab bar first.
- testIDs: `header-action-<id>` on every ScreenHeader action (`add`, `save`, `edit`, `readAll`, `info`, `send`, `create`; its
  kind without an id), `get-app-hide`, `get-app-download`, `help-link-<article>`, `footer-offline`.
- `app:home.headerAlertsUnread` ("nepročitano: {{n}}" / "{{n}} unread"): the 🔔's count in words.
- Tests: `__tests__/frame.test.ts` (F1 heights from `useSizes()` / `useHeaderSizes()`, no literal height under 44 but a
  drawing; F2 44 pt targets 10 apart and no text under 11 pt at the three steps and 320 / 375 / 393 pt; F3 the frame's words at
  4.5 : 1 light and dark; F4 each part's shape and texts), `utils/__tests__/wideLayout.test.ts`, `accessibility.test.ts` A8
  (Esc, the inert covered layers).

### Changed
- **A tab root's header** (`components/AppHeaderNav`: `title`, `actions`, `onActionPress`): the title a 20 pt heading on the
  left (Početna "Na Terenu"; the tab's name elsewhere; shrinks to 11.4 pt at the least), no centre pill; the actions
  `RoundButton`s of 44 · 44 · 52 pt (44 under 375 pt), 10 apart, `header-<key>` and their labels kept; the 🔔's badge
  11 · 12.5 · 15 pt (it was 9) and said in words. The default action set, `activeActionKey`, `showLabel` and `mode` went (no
  caller used them); the seven callers pass their title. `menu.title` "IZBORNIK" → "Izbornik" (EN "MENU" → "Menu"); 👤 stays
  on Izbornik until task 48.
- **The tab bar** (`components/AppFooterNav`): places of 46 · 52 · 61 pt sized by their label, 24 pt glyphs (not grown by the
  phone's text), labels 11 · 12 · 14 pt on one line (were 9 pt, two lines possible); the bottom padding is the inset (was
  × 1.5); the open tab its background and bold words; "Klub" mode's words all white (the unselected were 85 % white: 4.2 : 1
  in dark), the open place a darker blue; offline: OFFLINE written in white over the places (was a 0.22-alpha 28 pt
  watermark). Light `headerTextMuted` #8a91a1 → #646b7a (5.4 : 1; `shared.test.ts` `CHANGED`, `tone.test.ts`' known list
  shorter).
- **The club bar** (`components/KlubBar`): a row of 49 · 56 · 66 pt, "Klub: …" 16 pt and the roles and state 15 pt (was 12);
  one button with "Promijeni ›" only with roles in several clubs, else plain text (was a disabled button looking the same).
- **A pushed screen's top bar** (`components/ScreenHeader`): the bar `useHeaderSizes().bar` + the inset (was 52); ‹ Natrag, +,
  ⚙️ / a glyph (now `RoundButton`s), Spremi and a word at 44 · 44 · 52 pt (were 38–42), 10 apart (were 8); a word shrinks to
  11 pt at Manja at the least (0.85; it reached 9.75).
- **"Ispravak je spreman."** (`components/UpdateReadyBar`): at least 50 pt, the line 15 pt, **Kasnije** then **Ponovno
  pokreni** (filled, on the right; greyed with `aria-disabled` while held) as 44 pt targets 10 apart (were 14 pt words 2
  apart), under the line when it is long.
- **HelpLink**: a full-width `Row` ("Kako: …" with the article's summary), where it was a 13 pt link; `centered` went (its
  one caller, Obriši račun, passes nothing now); its `styles.ts` went.
- **The get-the-app bar**: ✕ a 44 pt `RoundButton` (was 24), Preuzmi at least 44 pt (was 29.6), the body 13 pt (was 12), the
  title on two lines at most.
- **ListRow**: rows at least 49 · 56 · 66 pt (were 44), card rows 10 apart (were 6), `ListIconButton` / `LIST_COL.button` 44
  (were 36 with a slop); its API unchanged.
- Postavke' and the blocks' `Page` 680 px web columns gave way to the app's column; the slip's barcode takes the app's width
  (`appWidthAt`).
- The help's "Počinje na:" says Početna / Izbornik (EN Home / Menu), where it said POČETNA / IZBORNIK.
- Tests: `accessibility` (A4: RoundButtons; A6: four Pressables and a RoundButton, the ids), `navigationProps` (RoundButton off
  `WAITING`), `shared` (`CHANGED`), `tone` (the grey labels off the known list).

### Fixed
- The frame's targets under 44 pt and texts under 11 pt at Manja (`docs/LAYOUT-ONE-HAND.md` §7.1, found 5 and 6 for the frame):
  the headers' 38 pt buttons and 10 pt labels, the 9 pt badge, the tab bar's 9 pt labels, ScreenHeader's 38 pt pills, the ready
  bar's 33 pt words, HelpLink's 43.6 pt, the get-the-app bar's 24 / 29.6 pt, ListRow's 44 pt rows 6 apart.
- The faint OFFLINE watermark and the "Klub" bar's 85 % white labels (under 4.5 : 1).

### The sizes at Manja · Srednja · Veća (measured in the web build)
| part | target | text |
|---|---|---|
| a tab's header | round buttons 44 · 44 · 52 (44 under 375 pt), 10 apart | title 17.5 · 20 · 23.5 (≥ 11.4 shrunk); badge 11 · 12.5 · 15 |
| the tab bar | places 46 · 52 · 61 high, 139–156 wide in the column | labels 11 · 12 · 14, glyphs 21 · 24 · 28.5; OFFLINE as the labels |
| the club bar | 50 · 56 · 66 (one button with several clubs) | 14 / 13 · 16 / 15 · 19 / 17.5 |
| a pushed screen's top bar | ‹ Natrag, +, ⚙️, Spremi, a word 44 · 44 · 52 | title 15 · 17 · 20 (≥ 12 shrunk); a word 13 · 15 · 17.5 (≥ 11) |
| the ready bar | Kasnije, Ponovno pokreni 44 · 44 · 52; the bar ≥ 50 · 50 · 59 | 13 · 15 · 17.5; the buttons 14 · 16 · 19 |
| HelpLink | 71.5 · 79 · 90 (a Row: ≥ 49 · 56 · 66) | 14 / 13 · 16 / 15 · 19 / 17.5 |
| the get-the-app bar | ✕ 44 · 44 · 52, Preuzmi 44 high | 12.5 / 11.5 · 14 / 13 · 16.5 / 15.5 |
| ListRow | ≥ 49 · 56 · 66, 10 · 10 · 12 apart; its icon button 44 | 13 / 11.5 · 15 / 13 · 17.5 / 15.5; the muted cell 11 · 12.5 · 15 |

### Tested
| check | before | after |
|---|---|---|
| `npm test` (`app/src/naTerenuApp`) | 452 / 452 | 484 / 484 (+32: frame 18, wideLayout 9, accessibility's A6 and A8) |
| `npm run typecheck` | clean | clean |
| `bin/CheckI18nKeys.sh --all` | OK | OK |
| iOS export (`npm run bundle:ios`) | 1291 modules (task 46) | 1293 modules; `/tmp/naterenu-ios-bundle` deleted |
| `npm run build:web` (coding) | 759 modules, exported; `postWebExport.js` stops at "the coding bundle talks to the development API" (`ORDERTODO.md` › 37, item 3) | 761 modules, exported; stops at exactly the same check, nowhere else |
| `bash api/bin/rehearsal.sh` (its own MySQL on 3399) | 224 / 226 (task 46, the date) | **224 / 226** (205 s): the same R13.6 and R13.8, on the date as in task 46 (the fee reminder's 'after' step is due only from about the 12th of a month); no file of `api/` changed |
| the UI scripts of the frame's screens on a throwaway MySQL (`withScratchDb.sh -- withLocalServers.sh --app --srv --site --metro`, `PUSH_SEND=0 JOBS=0`) | `16ui` 12/12 · `17ui` 9/10 · `18ui` 15/15 · `25ui` 11/11 (10:03–10:15) | the same after the last edit (11:05–11:30): `16ui` 12/12 · `17ui` 9/10 · `18ui` 15/15 · `25ui` 11/11; `17ui`'s one is task 45's hour check (today's 16:30 sheet shows from 15:00, the run was before it); no testID they use moved |
| extra: `e2eTask05` (the app from Metro: Moje, Klub, the club bar, the switcher on a second browser) and `e2eTask06` (the web build: routes, the back button, a coach at 1 280 × 800, the get-the-app bar) | `05` 35/35 (task 46) | `05` 35/35; `06` 32/35: its three are its setup, not the frame -- `noindex` reads the `robots.txt` that `postWebExport.js` never writes while it stops at the host check, and the sign-up through the site needs the site's dev server on 5974, which `--site` (the preview on 4974) does not start; its frame checks (the club bar, the tab bar, Natrag, the coach at 1 280, the bar's ✕) pass |

**The fingerprint** (`EXPO_PUBLIC_APP_ENV=<env> npx expo-updates fingerprint:generate --platform <p>`, before the first edit and after):

| environment | iOS | Android |
|---|---|---|
| `coding` | `8edf76548a4c…` = `8edf76548a4c…` | `5d0b2f45edd4…` = `5d0b2f45edd4…` |
| `development` | `a01a46a74bb7…` = `a01a46a74bb7…` | `b19032172fd1…` = `b19032172fd1…` |
| `production` | `41ee81c6518c…` = `41ee81c6518c…` | `68ada3a44aab…` = `68ada3a44aab…` |

All six unchanged (coding carries this Mac's LAN address, 192.168.18.31 both times): JavaScript only, an update when the EAS
projects exist.

**Looked at in the web build** (`app/bin/webShot.mjs` and `app/bin/webPage.mjs` on three throwaway MySQLs, never
`naTerenu_code`): the demo mother's Početna, Raspored, Poruke, Izbornik, Pomoć, Moja djeca (HelpLink), Obavijesti and
Postavke at 393, 375, 320 and 1 280 / 1 024 pt, light and dark, Manja, Srednja and Veća, HR and EN, and offline (the red bar
with OFFLINE); `trener1` and `predsjednik` in "Klub" (Danas, Grupe, Izbornik; HR and EN; 1 280 pt); `tata.kovac` (KK
Primjer, "Blagajnik · U pripremi") and, with a coach's role added in NK Primjer on the throwaway database, the club bar with
"Promijeni ›" as one button that opens Moji klubovi; the get-the-app bar with an iPhone's user agent at 393 and 320 pt (✕ is
the bar's first button, as `e2eTask06` presses it). The update-ready bar (never on the web) was forced on once with a temporary
edit made before Metro started and restored byte for byte after: the long "attendance first" line with Kasnije and a greyed
Ponovno pokreni under it. Esc: a pushed screen pops, an open child in Moja djeca goes up to the list first, a tab stays.
The keyboard (the built preview, 1 280 pt): the frame's buttons are focusable in the order they are drawn (❓, 🔔, the tab
bar); on Pomoć Tab starts at ‹ Natrag once the covered tab is `inert` (before, the hidden tab's six buttons came first).
Početna's own content was not walked by Tab (task 48).
**Not checked: a phone** (the home indicator under the tab bar, VoiceOver, the largest iOS text size, a native iPad, Android).
**Found** (not changed): Danas' event card holds the "📋 Evidencija" chip, a button in a button that React warns about in a
dev build (task 50); no demo account has club roles in two clubs; at Veća on 375 pt the Obavijesti top bar's "Označi sve
pročitanim" leaves its title little room (task 64); Poruke' segments still stack (task 54).

## [0.0.1] — Task 46: one-hand layout, step 1 of 21: the building blocks, Postavke › Prikaz › Veličina, the word colours, the shared small texts (2026-12-08)

**JavaScript only** (the app; nothing in the API, the database (still version 20), the library, the console or the site). No
package and nothing the fingerprint hashes changed, so it can go out as an update. Not checked on a phone here: the web build
was looked at in headless Chrome on a throwaway MySQL. weAndMe's task 51 ported (`docs/LAYOUT-ONE-HAND.md` §7, PLAN §8
decision 14); no screen is rebuilt yet.

### Added
- **The sizes, `stylesheets/sizes.ts`** (pure; weAndMe's with the header helpers its task 52 added): R4's heights at Srednja
  (tile 76, row 56, bottom button 50, round button 44, segment 44, choice 58, stepper 50, tab place 52), the gap 10, the type
  scale; `FONT_SCALES` 0.88 · 1 · 1.18 moved here (`toSizeStep`, `fontScaleOf`), the provider imports it and re-exports
  `FONT_SCALES` (no other repo's test reads the old line, so no comment copy); `sizesAt`, `heightAt`, `gapAt`, `fontAt` with
  the floors (44 pt for a target, 11 pt for text), `headerRoundAt`, `headerSizesAt`, `tabBarHeightAt`. `hooks/useSizes.ts`.
- **The blocks, one folder each in `components/`**, with weAndMe's props: **Tile** (+ `busy`, `disabled`, and `person`: a
  stripe in the person's colour that always writes the name, `utils/tone.ts` `personLabel`), **Row** (+ `external` ↗ and
  the switch kind `toggle={{ on, onChange, busy? }}`: the whole row flips it, "Uključeno" / "Isključeno" beside a drawn
  switch, as iZgrada's task 72), **BottomButton** (+ `placement="inCard"`, the same height, looks and pair rule in a card's
  flow, and an off button's `reason` above it), **RoundButton** (+ a spinner), **Segment** (2 or 3 parts, a tuple), **Stepper**
  (`utils/stepper.ts`, weAndMe's: never the wrong way), **DateStep** and **TimeStep** (`utils/dateStep.ts`, weAndMe's day,
  month and year and hour and minute steppers; **plus Na Terenu's** `DateStep byDay` (− 1 dan · + 1 dan across the month's and
  year's end, "Danas" / "Sutra" / "Jučer" / the date in words) and `TimeStep minuteStep={15}` (± 15 min, the hour carrying), as
  §2's event form asks), **Choice**, **MoreGroup** ("Više"), **Facts**, **PageAnswer** (TempoLab's task 111), **WhatIsRow** +
  **`screens/WhatIsScreen`** (`utils/whatIsView.ts`; with no text and one article the row opens the article itself; `NavScreen`
  `whatIs`, public, `onOpenWhatIs` in `ScreenNavigationProps`), **Ask** (an asking page; a component, never a `NavScreen`
  member; VoiceOver's Z its way out), **Page** (the scroll, an optional pull, the fixed bottom area; `inTab`; a 680 px column
  on the web until task 47). Each target is one Pressable with its role and one label, its state in `aria-*` (react-native-web
  0.21 drops `accessibilityState`); nothing animates.
- **Postavke › Prikaz › Veličina → Koliko veliko?** (`screens/SizeScreen`, `NavScreen` `size`, `onOpenSize`; no web address of
  its own): three `Choice`s Manja · Srednja · Veća (`size-0|1|2`) and one line under them; a tap is what the three buttons did
  (`setSingleSetting('FontSizeID', id)` + `saveFontSize(id)`). Texts in HR and EN (`settings.sizeQuestion`, `sizeNote`,
  `blocks.*`, `whatIs.*`, `dateStep.*`).
- Tests: `stylesheets/__tests__/sizes.test.ts`, `utils/__tests__/{tone,stepper,dateStep,whatIsView}.test.ts`.

### Changed
- **Postavke › Prikaz**: Tema is a `Segment` of three (44 pt; `settings-theme-<id>`) in its own padded card; **Veličina** a
  `Row` (`settings-size`) with the step as its value, in place of Veličina teksta's three ≈ 37.5 pt buttons. The words:
  Veličina · Manja · Srednja · Veća (EN Size · Small · Medium · Large). The storage (`user-settings`), the route
  (`PUT /api/v1/user/settings/me/font-size`), the reset to Srednja at a sign-out and the factors are unchanged;
  `errorcode.115664` keeps its words. Appendix A items 296–298 and 300 are unchanged.
- **The word colours** (R10; weAndMe's task 51 point 3, the same values): light `warning` #e65100 → #a33c00, `notice` #f57f17
  → #965500, `accentOrange` #c2610a → #9c4f09 (`stylesheets/__tests__/shared.test.ts` `CHANGED`); the two places that draw
  `warning` as a fill keep #e65100 through `warningFillOf` (the update card's stripe on Početna, the event form's clash card
  border). **Blue words**: 40 word styles in 26 files that drew words in `primary` / `primaryBright` take `linkColor(c, mode)`
  (light `primary`, dark `primaryBright`; the sheet takes the mode): AnnouncementRows, ChildOverview, ConsentTextBlock,
  HelpLink, KlubBar, KlubTodayCards, ListRow, MedicalBlock, MemberFeesBlock, PollRows, UpdateReadyBar, and the screens
  Children, Clubs, Consents, Fees, Home, KlubObligations, KlubSignups, KlubToday, Poll, Profile, Schedule, Settings, Signup,
  Slip, You. The fills keep their values ("Klub" mode's tab bar and Početna's Klub card stay primary with white words).
  The slip's barcode keeps its fixed black on white.
- **The shared small texts to 12.5 pt** (11 at Manja; were 10–12): `screens/ChildrenScreen/styles.ts` `footnote`,
  `fieldLabel`, `fieldHint`; `screens/MessagesScreen/styles.ts` `hint`, `badgeText`, `dayLineText` (11), `systemText`,
  `senderName`, `bubbleTime` (10), `tick` (11), `quoteName`, `cardMeta`, `pollVoters` (11), `stagedRemoveText`, `sheetTitle`,
  `sectionTitle`, `fieldLabel`, `adminTag`, `typing`; `components/ListRow` `cellMuted`; `screens/HomeScreen/styles.ts`
  `updateLabel`.
- Tests: `settingsView` (Tema and Veličina), `accessibility` (A7, the blocks), `navigationProps` (53 screens, 48 members,
  `WAITING`), `coveredScreens` (a held Stepper button is the one other repeating timer), `shared` (`CHANGED`).

### What does not follow the factor yet (each with its step)
The tab bar's 9 pt labels, the headers, the ready bar, HelpLink, GetAppBar, ListRow (47); the lists' inline 20 pt leading
emoji and 12 pt unread dots (`AnnouncementRows`, `PollRows`, Odluke, Klub › Ankete: 48, 55–57); the announcement's and the
decision's inline 16 pt text (56, 57); `ChatLinks.tsx`' plain sheet (52), the chat avatars' glyphs and O razgovoru's 18 pt
title (54, 55); `ClubAnnouncementPrefs`' inline 13 pt note (65); the Moji klubovi join field and the red text buttons with no
`fontSize` (60, 63); `CodeScanner`'s sheet (60); the poll's result bars (57); every screen's own heights; never: the slip's
barcode, the scanner's frame, the chat's photos, iOS's alerts and sheets, the library's forms' heights.

### Tested
| check | before | after |
|---|---|---|
| `npm test` (`app/src/naTerenuApp`) | 394 / 394 | 452 / 452 (+58: sizes, tone, stepper, dateStep, whatIsView, settingsView's Prikaz, accessibility's A7, the rest's new cases) |
| `npm run typecheck` (the app, the library, the tests) | clean | clean |
| `bin/CheckI18nKeys.sh --all` | OK | OK |
| iOS export (`npm run bundle:ios`, coding) | 1273 modules (task 45) | 1291 modules (the blocks and the two screens); `/tmp/naterenu-ios-bundle` deleted |
| `npm run build:web` (coding) | 741 modules, exported; `postWebExport.js` stops at "the coding bundle talks to the development API" (`ORDERTODO.md` › 37, item 3) | 759 modules, exported; stops at exactly the same check, nowhere else |
| `bash api/bin/rehearsal.sh` (`API_PORT=5199`, its own MySQL on 3399) | 226 / 226 (2026-11-20) | **224 / 226** (380 s): R13.6 and R13.8 fail on the date, not on this task (no file of `api/` changed): the rehearsal's fee plan is due on the 15th of the current month and its reminder step runs "as of today + 10 days" expecting the 'after' step (due + 7); on 8 December that is the 18th, before the 22nd, so only 'before' is due. It passes from about the 12th of a month (as `e2eTask12ui`'s 5 checks pass only from the 1st to the 15th). |
| `e2eTask05.sh` (the app from Metro on a throwaway MySQL: `withScratchDb.sh -- withLocalServers.sh --metro`) | 35 / 35 | 35 / 35 (no testID moved; no other UI script drives Postavke) |

**The fingerprint** (`EXPO_PUBLIC_APP_ENV=<env> npx expo-updates fingerprint:generate --platform <p>`, before the first edit and after):

| environment | iOS | Android |
|---|---|---|
| `coding` | `8edf76548a4c…` = `8edf76548a4c…` | `5d0b2f45edd4…` = `5d0b2f45edd4…` |
| `development` | `a01a46a74bb7…` = `a01a46a74bb7…` | `b19032172fd1…` = `b19032172fd1…` |
| `production` | `41ee81c6518c…` = `41ee81c6518c…` | `68ada3a44aab…` = `68ada3a44aab…` |

All six unchanged (coding carries this Mac's LAN address, 192.168.18.31 both times; it was `3589f086…` in task 45 on another
address): JavaScript only, an update when the EAS projects exist.

**Looked at in the web build** (`app/bin/webShot.mjs` on two throwaway MySQLs, never `naTerenu_code`): Postavke › Prikaz and
Koliko veliko? as the demo mother at 393 and 1 280 pt, light and dark, Manja, Srednja and Veća, HR and EN; Početna, Raspored and
Poruke at Veća and Manja (nothing cut); Tema through the Segment (saved on the account); Veća saved → Odjava → the sign-in form at
Srednja → the next sign-in Veća again; the coach (`trener1`) in "Klub" mode: Danas at Veća and Manja, light and dark, 1 280 pt, the
tab bar still primary with white words. Once, a scratch gallery of every block on Postavke (then removed): the steppers' month end
(31 Jan → 28 Feb), the day stepper across the year (31 Dec → "1. siječnja", "petak, 1. siječnja 2027."), 17:45 + → 18:00, the off end
"Bez", the switch row, ↗, ✓, the tones on their tiles, the person's stripe with "LUKA · …", the `inCard` pair, an off button's
reason, Ask, What is this? and its article row, and the row with one article opening the article directly. **Not checked: a phone**
(the phone's own text size, safe areas, the keyboard over Page's bottom, VoiceOver, Android), 320 / 375 pt.

## [0.0.1] — Swipe back to a pushed screen: every stack layer slides on its own value (2026-12-07, task 67)

**JavaScript only** (`App.tsx` and a test). No package and nothing the fingerprint hashes changed, so it can go out as
an update. Not checked on a phone here; myMails 0.3.3 has the same fix, and it passed on the iPhone on 2026-12-07.

Two screens deep, a swipe back from the left edge showed the page under the stack while dragging, and after it nothing
took a tap until a second swipe (myMails 0.3.2, the same stack, on the iPhone).
- **Why** (React Native 0.86.3's sources): one shared `swipeX` went from layer to layer. A push set it to `SCREEN_WIDTH`
  before the screen it covered had let go of it (React Native lets go a microtask after the commit; a tap's effects run
  first); the native driver wrote that straight into the covered screen's view, and under Fabric a view that lets go of
  a value stays where it was put (`RCTPropsAnimatedNode.restoreDefaultValues` does nothing there). The web build has no
  native driver, so it never showed there.
- **Fix** (`App.tsx`): every stack layer has its own `Animated.Value` (`layerX` by layer key, `xOf`; a pushed top starts
  at `SCREEN_WIDTH`); the push slides the top's in, the swipe drags it (`topX()` into `swipeXRef` at the grant), a
  covered layer's stays at 0, and a key that leaves the stack drops its value. `goBackNav` no longer resets a shared
  value. `utils/navLayers.ts` is unchanged; `layer.slides` is no longer drawn.
- **Test:** `__tests__/accessibility.test.ts`, "Every stack layer slides on its own value" (in the source: no `swipeX`,
  each layer on its key's value behind no condition, the grant and the push on `topX()`, dropped keys); the settle and
  slide-in checks read the new names.

## [0.0.1] — Task 45: screens take their navigation as props, as weAndMe; then G1 (weAndMe's task 49) and `renderNavScreen` without its `default` (2026-11-24)

The owner, 2026-11-24 (task 44's answer 2): weAndMe's task 49 added a test that screens navigate by props (G1), and this app
could not take it, so its screens take their navigation as props first, as every app is built (`~/_mycode/_docs/SYNC-PLAN.md`
D-S1; tempoLab did the same in its tasks 89 and 90). weAndMe and tempoLab were read only. **App JavaScript only, and nothing
for the user:** the same taps open the same screens, Back, the edge swipe and Android's back do what they did, covered screens
stay mounted. Nothing for the API, the database (still version 20), the console, the site or the shared library. No new text.
Nothing deployed or committed; `naTerenu_code` was not touched (the UI scripts ran on a throwaway MySQL).

**What was there.** The task counted 29 screens that import `useAppNavigationStore`. 27 of them imported only its type
`NavScreen`: App.tsx handed them ONE general opener, `onOpenScreen={pushScreen}` (the tabs: `requireAccount`), and each built
the stack entry itself (`onOpenScreen({ screen: 'klubMember', memberID })`), which is moving through the app under another
name. Three files moved through the store themselves: `components/ChatLinks.tsx` (`openConversation`: `replaceNavStack([])` +
`setActiveTab`), YouScreen (`pushScreen` when no opener was given) and `hooks/useClubs.ts` (the mode switch: `clearNavStack` +
`setActiveTab`). So the work was: one named callback per place a screen opens, and those three moved into AppContent.

**How it ships.** As tasks 42–44: no EAS project and no store build exist yet, so it goes in the first store build; on Na Terenu
Code it comes from Metro. With a store build out it would go over the air (`npm run update:dev`, `PUBLISHNEWdev.md` B): the
runtime does not move (below). This task ran no `eas` command.

### Changed (the phone app; no behaviour change)
- **`navigation/types.ts` `ScreenNavigationProps`**: what AppContent hands every tab, 25 callbacks (weAndMe's: `activeTab`,
  `onTabPress`, `onLogoutRequest`, `onOpenAlerts`, `onOpenProfile`, `onOpenSettings`, `onOpenHelp`; this app's: `onOpenClubs`,
  `onOpenMode`, `onOpenChildren(childID?)`, `onOpenMembership`, `onOpenClaim`, `onOpenConsents(memberID?)`,
  `onOpenFees(memberID?)`, `onOpenEvent(eventID, date?)`, `onOpenAnnouncement`, `onOpenPoll`, `onOpenAnnouncementForm`,
  `onOpenPollForm`, `onOpenGroup`, `onOpenAttendance`, `onOpenEventForm`, `onOpenSignups`, `onOpenDebtors`,
  `onOpenObligations`). **Every one required** (tempoLab's choice; weAndMe's are optional), and App.tsx's `screenProps` is
  typed with it, so a callback left out is a type error. `onOpenScreen` is gone.
- **`App.tsx` (AppContent)**: `screenProps` gives each of them, through `requireAccount` as the tabs' `onOpenScreen` did (a tab
  is drawn only signed in, so it is a push). Every `renderNavScreen` case hands its screen named callbacks (`onOpenMember`,
  `onOpenSlip(memberID, chargeID)`, `onOpenCorrection`, …) built there with `pushScreen`. New in AppContent: **`openMode(mode)`**
  (that footer's first tab, nothing pushed: `clearNavStack()` + `setActiveTab(firstTab(mode))`, what useClubs did) and
  **`openConversation(id)`** (the chat store's `openLater`, `replaceNavStack([])`, the mode's Poruke: what ChatLinks did; a
  tapped `chat_message` push now calls it too, the same three lines it had). "Imam kod za povezivanje" is
  `openClaimScreen(pushScreen)` / `(requireAccount)` from App.tsx (the store's helper, unchanged, clears the claim's draft).
  **`renderNavScreen` lost its `default: return null`** and says what it returns (`React.ReactElement | null`), as weAndMe's:
  a `NavScreen` member with no case is TS2366. `renderTabScreen` draws weAndMe's `<HomeScreen {...screenProps}
  activeTab={tab} />` (it spread a `props` copy; Danas took `nav={props}`, now `variant="today"` with the spread); it keeps
  its `default` (SoonTabScreen, for a tab in `TAB_PLACEHOLDERS`: none today).
- **The screens** (33): each pushed screen that opens something declares `interface <Name>ScreenProps` with its callbacks —
  Announcement, Children, Claim, ClubRequest, Clubs, Consents, Decision, Decisions, Event, Fees, Groups, KlubAnnouncementForm,
  KlubAnnouncements, KlubAttendance, KlubDebtors, KlubMedical, KlubObligations, KlubPollForm, KlubPolls, KlubSignups,
  KlubToday (Termini: `onOpenEvent`, `onOpenAttendance`, `onOpenEventForm`; Danas the same from `ScreenNavigationProps`),
  Member, MemberSearch, Membership, Poll, Roster, Signup; the tabs (Home, Schedule, Messages, GroupsTab, SoonTab, You)
  destructure the ones they use. None imports `NavScreen` any more. A callback with an optional param is never given to
  `onPress` as it is (`onPress={() => onOpenChildren()}`: tempoLab's rule; the press event would become the param).
- **YouScreen**: the ☰ grid pushes `menuScreen(item)` with the store's `pushScreen` (weAndMe's one exception, its Menu grid);
  its fallback is gone. "Promijeni klub", the switcher with several clubs and KlubBar call `onOpenClubs`; "Klub: …" and
  "Natrag u Moje" hand `onOpenMode` to the hook. It still reads the unread count from the store (not navigation).
- **Components**: `ChildOverview` (`onOpenEvent`, `onOpenFees`, `onOpenMembership`, `onOpenConsents`) and `KlubTodayCards`
  (`onOpenGroup`, `onOpenSignups`, `onOpenDebtors`, `onOpenObligations`) take named callbacks from their screen;
  `ChatMemberButton` and `GroupChatLinks` (`components/ChatLinks.tsx`) take `onOpenConversation` from MemberScreen and
  RosterScreen, and the file imports neither the navigation store nor the mode store.
- **`hooks/useClubs.ts`**: `enterKlub(open)`, `switchClub(clubID, open)`, `leaveKlub(open)`. The hook sets the mode, as before,
  and then calls `open` (`OpenMode`, AppContent's `openMode`, handed in by HomeScreen, YouScreen, ClubsScreen and App.tsx's
  address correction) instead of emptying the stack and setting the tab itself; it no longer imports the navigation store.

### Tests (weAndMe's task 49 G1, fitted)
- **`stores/__tests__/navigationProps.test.ts`** (10 tests; weAndMe's, which is tempoLab's): it reads every screen (51: 50
  folders and `AboutScreen/WhatsNewScreen.tsx`), its parts and the components only screens use (found from the imports),
  and the rest of the code (hooks, stores, utils, services, providers, navigation, environment, i18n, assets, stylesheets);
  none moves (`pushScreen`, `popScreen`, `setActiveTab`, `clearNavStack`, `replaceNavStack`) or uses the store but the
  allowed, each for its own fields: AlertsScreen `setUnreadNotificationsCount`, YouScreen `pushScreen` (the grid) and
  `unreadNotificationsCount`, `AppHeaderNav` `unreadNotificationsCount`; `hooks/useNotificationPolling`
  `setUnreadNotificationsCount`, `utils/clearAllAppData` (sign-out's reset). **This app's own additions**: a component may be
  a file (`ChatLinks.tsx`, `CodeScanner.tsx` + `.web.tsx`), not only a folder; no screen, part or component names `NavScreen`,
  builds `{ screen: '…' }` or takes `onOpenScreen` (this app's old way); `navigation/webHistory.ts` is navigation itself (the
  browser's back button sets the stack from a history entry) and, with App.tsx, the only file that writes the store
  (`setState`) or listens to it; `OTHER_NAME` maps the 8 stack members whose name is not their screen's (`klubGroup` →
  RosterScreen, `auth` → SignInScreen …); Danas is a tab and ☰ › Termini; the sign-in screen's `onClose` is
  `visibleStack.length > 1 ? popScreen : undefined`; the store's 8 actions each named moving or not (`setAuthView`, the
  sign-in form, not moving); `screenProps` typed and every `ScreenNavigationProps` callback given; useClubs' `OpenMode` and
  AppContent's `openMode`. As weAndMe's: one `renderNavScreen` case per `NavScreen` member (46), no `default`, each drawing
  its screen (45) with `onClose={popScreen}`; every `<HelpLink` (3) with `onOpenHelp`, Moja djeca and Postavke drawn with it.
- **Tried, one change at a time, each put back byte for byte (`cmp`)** — each made the test fail, and the typecheck too where
  marked: a screen's own `pushScreen` (GroupsScreen); a missing `case 'klubCash'` (+ typecheck TS2366); a `NavScreen` member
  nobody draws (+ TS2366); the `default` put back; ChatLinks moving itself again; a general opener back (PollScreen); useClubs'
  own `clearNavStack`; `onOpenDebtors` left out of `screenProps` (+ TS2741); a `<HelpLink` without `onOpenHelp`; a pushed
  screen drawn with `onClose={() => popScreen()}`; YouScreen reading a field its list does not name.
- **`utils/__tests__/clubMode.test.ts`**: its two source checks follow the hook's new lines (`switchClub(entry.clubID, open)`,
  `leaveKlub` = `setMode('moje'); open('moje');`).

### Checked
| check | before | after |
|---|---|---|
| `npm test` (`app/src/naTerenuApp`) | 383 / 383 | 393 / 393 (+10, the new test) |
| `npm run typecheck` (the app, the library, the tests) | clean | clean |
| `bin/CheckI18nKeys.sh --all` | — | OK |
| the console: typecheck, `build:dev` | clean, 240 modules | the same |
| the site: typecheck, `build:dev` | clean, 104 modules | the same |
| iOS export (`expo export -p ios`, development) | 1273 modules (task 44) | 1273 modules |
| `bash api/bin/rehearsal.sh` (its own MySQL on 3399) | 226 / 226 (task 44) | 226 / 226 (180 s) |

**The UI scripts that tap through the changed screens, on a throwaway MySQL** (`api/bin/withScratchDb.sh -- bash
bin/withLocalServers.sh --site --app --srv --metro -- …`, the code builds, 2026-11-24 11:37–11:47; `naTerenu_code` untouched):
**201 checks passed, 7 failed, and none of the 7 is a screen opening the wrong place.**
`e2eTask05` 35/35 (the app from Metro: Moja djeca, invitations, "Klub" mode, the switcher on a second browser) · `07ui` 20/21 ·
`11ui` 23/23 · `12ui` 10/15 · `13ui` 10/10 · `14ui` 8/8 (a member's page → "Naplati gotovinu") · `15ui` 9/9 · `16ui` 12/12 ·
`17ui` 9/10 · `18ui` 15/15 (the coach's "Poruka igraču i roditeljima" → Poruke with the conversation open) · `19ui` 8/8 ·
`20ui` 10/10 · `21ui` 11/11 · `24ui` 10/10 · `25ui` 11/11 (Početna's cards, the child's page, Danas' cards → Obveze kluba).
The failures are the scripts' own, seen and not changed (`ORDERTODO.md` › 46, point 5):
- `07ui`, 1: the console's Pokretanje kluba (not changed here) has had the Članarine, Upisnica and Pregled lines since tasks
  11–13; the check still expects only "Aktiviraj klub" open (the script last passed in task 07). Its app part passed.
- `12ui`, 5: the month's training fee is due on the 15th (`DueDay: 15`) and the checks expect only the 20,00 opening debt to be
  overdue ("dospjelo 20,00"); on the 24th the 35,00 is overdue too (55,00), and Ema's fee is no longer "fine". They pass from the
  1st to the 15th of a month. The screens they open (the roster, the member's page, Članarine) opened.
- `17ui`, 1: ☰ › Dolasci lists an occurrence once it starts within 2 hours (unchanged filter); the script's daily training is at
  17:00 and the run was at 11:43, so today's row was not there yet. Opening the sheet from Danas passed.

### The fingerprint (`EXPO_PUBLIC_APP_ENV=<env> npx expo-updates fingerprint:generate --platform <p>`, before the first edit and after)

| environment | iOS | Android |
|---|---|---|
| `coding` | `3589f08643dd…` = `3589f08643dd…` | `0605f84aacb0…` = `0605f84aacb0…` |
| `development` | `a01a46a74bb7…` = `a01a46a74bb7…` | `b19032172fd1…` = `b19032172fd1…` |
| `production` | `41ee81c6518c…` = `41ee81c6518c…` | `68ada3a44aab…` = `68ada3a44aab…` |

All six unchanged (dev and prod = tasks 42–44's; coding = task 44's second run, the Mac's LAN IP the same): JavaScript only.

### What changed, file by file (under `app/src/naTerenuApp/`)
- `navigation/types.ts`; `App.tsx` (the imports, `clearNavStack`, `openMode`, `openConversation`, the push's chat branch, the
  address correction's `switchClub`, `screenProps`, every `renderNavScreen` case that opens something, its type and no
  `default`, `renderTabScreen`); `hooks/useClubs.ts`.
- `screens/*/index.tsx`: AnnouncementScreen, ChildrenScreen, ClaimScreen, ClubRequestScreen, ClubsScreen, ConsentsScreen,
  DecisionScreen, DecisionsScreen, EventScreen, FeesScreen, GroupsScreen, GroupsTabScreen, HomeScreen, KlubAnnouncementFormScreen,
  KlubAnnouncementsScreen, KlubAttendanceScreen, KlubDebtorsScreen, KlubMedicalScreen, KlubObligationsScreen,
  KlubPollFormScreen, KlubPollsScreen, KlubSignupsScreen, KlubTodayScreen, MemberScreen, MemberSearchScreen, MembershipScreen,
  MessagesScreen, PollScreen, RosterScreen, ScheduleScreen, SignupScreen, SoonTabScreen, YouScreen.
- `components/ChatLinks.tsx`, `components/ChildOverview/index.tsx`, `components/KlubTodayCards/index.tsx`.
- Tests: `stores/__tests__/navigationProps.test.ts` (new), `utils/__tests__/clubMode.test.ts`.
- Docs: `app/CLAUDE.md` (new "Navigation: only AppContent moves" and "Add a screen", the test's row, the layout block, Poruke's
  and `requireAccount`'s lines), `UPUTE.md` §6 "Zadatak 45", `ORDERTODO.md` › *Waiting for you* › 46, this entry; the root
  `CLAUDE.md` (the task range). No line in `HRCHANGES.md`: nothing changes for the user.

## [0.0.1] — Task 44: from weAndMe's tasks 46, 47, 49, 50: VoiceOver and Reduce Motion, the update check without a connection, two guard tests (the restart's hold moved to a hook), `AuthProvider`'s i18next (2026-11-23, finished 2026-11-24)

The owner, 2026-11-23: what weAndMe takes from tempoLab goes on to every project that needs it (`~/_mycode/_docs/SYNC-PLAN.md`
D-S1). weAndMe's tasks 46, 47, 49 and 50 (`~/_mycode/weAndMe/tasks/done/`, each `STATUS: DONE`; read only, as tempoLab) took
four things from tempoLab and fixed its own files. The parts this app needs were listed on 2026-11-23
(`~/_mycode/tempoLab/docs/LEVEL-UP-weAndMe.md` §5, "After weAndMe"), and those parts are ported here, with this app's own
lines, not weAndMe's files. **App JavaScript only** (the phone app, one line of the shared library, tests): the fingerprint is
the same before and after (below). Nothing for the API, the database (still version 20), the console or the site. No new
text. Nothing deployed or committed; `naTerenu_code` was not touched.

**How it ships.** As tasks 42 and 43: no EAS project and no store build exist yet, so no installed phone waits for it; it is
in the first store build, and on Na Terenu Code it comes from Metro at once. With a store build and its EAS project out, it
would go over the air (`npm run update:dev`, `PUBLISHNEWdev.md` B): the runtime does not move. This task ran no `eas` command.

### Fixed (the phone app; weAndMe's task 46: A1–A3, A5, A6)
- **A1. VoiceOver's way back.** Under VoiceOver iOS's Back is the two-finger scrub (a Z); nothing had
  `onAccessibilityEscape`, so it did nothing (the Natrag buttons worked). Now the stack's top layer has it, and only that
  layer. It does what that screen's Natrag does: an open inner level (`components/SwipeBackWrapper`: Postavke › Jezik,
  Dopuštenja, Vaši podaci, Obriši račun …) goes up one level, as the swipe and Android's back do; otherwise the screen pops.
  **This app's difference from weAndMe's:** it pops only when `navStackRef` (what Back may pop) is not empty, so the sign-in
  screen with nothing under it (signed out, no Natrag) stays, as it does for the swipe and Android's back; weAndMe has no
  such screen. On a tab screen the scrub does nothing.
- **A2. Reduce Motion.** With Reduce Motion on (iOS Settings › Accessibility › Motion), a push no longer slides in and a
  swipe's finish (the pop, the step to the tab on the left, the spring back) no longer animates: the screen is where the
  animation would have ended, at once, with the same hand-off. It still follows the finger while dragged. The new
  `utils/reduceMotion.ts` (weAndMe's, imports nothing) asks `AccessibilityInfo.isReduceMotionEnabled()` once and follows
  `reduceMotionChanged`; App.tsx's `settle()` and the push effect read it, and so does a swipe that closes a screen's inner
  level (`SwipeBackWrapper`), the same gesture.
- **A3. The tab under a pushed screen** (Početna, Raspored, Poruke, Izbornik; Danas, Grupe in "Klub" mode) was not hidden
  from VoiceOver / TalkBack, only the covered pushed layers were: swiping past a pushed screen's last element could reach the
  tab's content. Its view now gets `accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"` while a
  screen is pushed.
- **A5. The footer is a tab list**: the bar `accessibilityRole="tablist"`, each item `tab` (it was `button`, already with
  `accessibilityState.selected`), so VoiceOver says "Početna, kartica, odabrano". Every item is a tab: this app has no
  pinned shortcuts (weAndMe's stay buttons).
- **A6. `ScreenHeader`'s `text` action** takes two optional fields, `accessibilityLabel` and `selected`
  (`accessibilityState.selected`, beside disabled and busy). No caller passes them yet.
- **Not ported, A4** (the task said so): `AppHeaderNav` already had `accessibilityRole="button"` and
  `accessibilityLabel={action.label}`. weAndMe's task 46 also made the centre title a heading and gave 🔔 its unread count
  as `accessibilityValue`; neither was asked for here, so the title is still read as a button and 🔔 without its count.

### Fixed (the update check; weAndMe's task 47: O1)
- **A check that found no connection at all no longer holds the next one off.** `utils/otaCheck.ts` `createOtaChecker` set
  `lastCheckAt` before it asked and its `catch` was silent, so a launch in Airplane mode or a tunnel counted as the check:
  back online, the next foreground asked nothing for up to 30 minutes. Now it keeps the time from before the check
  (`const before = lastCheckAt;`) and puts it back when the failure is `noConnection(e)`, so the first foreground back online
  asks at once. The new `noConnection(e)` sits beside `checkFailure` in `utils/updateStatus.ts`: tempoLab's
  `NO_CONNECTION` (`/offline|internet|network connection|not connected|mrež/i`, never an `UpdateTimeout`), weAndMe's to the
  byte. A timeout, a host not found, a server that does not answer and any other error still count. `checkAndFetchNow`
  already rejected with expo-updates' message (the shared run's `done`), so only comments changed in the hooks.
- **Seen, not changed:** Android says "Unable to resolve host …" and "Failed to connect to …" when it has no network, and
  neither matches `NO_CONNECTION`, so on Android such a check still counts (tempoLab's and weAndMe's rule, kept).

### Tests (weAndMe's task 49: G2, G3; G1 left out)
- **G2, `stores/__tests__/storeAreas.test.ts`** (4 tests): the TypeScript compiler reads every file in `stores/`; any import
  of a `use…Store` file (`import`, `import type`, `export from`, `import()`, `require`, `import = require`) fails, with no
  exception. One store did import another: `useSavingStore` -> `useAttendanceOutboxStore`, for task 37's rule that Restart
  waits while attendance taps are still on the phone (`restartHoldNow()` read the outbox at the restart, `useRestartHold()`
  subscribed to it). By weAndMe's rule what reads two stores is a hook, so the first run asked, and **the owner chose on
  2026-11-24 to move them**: both are now `hooks/useRestartHold.ts`, unchanged (callers: `hooks/useAppUpdates.ts`'s
  `restart`, `components/UpdateReadyBar`, `screens/AboutScreen/UpdatesRow.tsx`), and `useSavingStore` imports no store. A
  third case holds that (the two readers in the hook, none of them or the outbox in the store); a probe shows each import
  kind is caught. Tried: the outbox's import put back into `useSavingStore` fails two cases; taken out again (`cmp` clean).
  `utils/__tests__/updateRun.test.ts`' source check of the outbox line now reads the hook (the selector too); no behaviour
  test changed.
- **G3, `stylesheets/__tests__/shared.test.ts` + `palettesBefore.json`** (7 tests): the JSON was written once from today's
  `stylesheets/shared.ts` (56 names × 2 modes, checked against the file's literals); every colour keeps its value, none comes
  or goes, the names are the library's `ThemeColors`, `appColors` = light + `primarySoft`. A deliberate change goes in the
  test's `CHANGED`, a rename in `RENAMED`. Tried: `dark.textMuted` changed by one digit fails it; put back.
- **G1 left out** (the task said so): 29 of this app's screens import the navigation store, so it first needs what tempoLab's
  tasks 89–90 did (screens get their navigation as props). **The owner queued it on 2026-11-24 as its own task,
  `tasks/todo/45-screens-navigation-props-as-weandme.md`**: that work first, then G1 and `renderNavScreen`'s
  `default: return null` (also part of G1, also not done here).
- **`__tests__/accessibility.test.ts`** (21 tests, weAndMe's 23 less its 8-language checks): `reduceMotion.ts` over a fake
  `AccessibilityInfo` (6); App.tsx's subscription, `settle()`, the push, exactly 3 `Animated.timing` / `spring` left in
  App.tsx, SwipeBackWrapper both ways (5); the escape on the top layer only, `accessibilityBack` (with the sign-in rule), the
  covered layers and the tab hidden (4); A4 as it already is (1); the footer `tablist` / `tab` / `selected` and every footer
  label in HR and EN (2); `ScreenHeader` (3). Tried on 11 changes, one at a time (each A1–A6 line, the sign-in rule, the
  answer-vs-change rule in `reduceMotion.ts`): each made at least one test fail; each was put back (`cmp` clean).
- **`utils/__tests__/otaCheck.test.ts`** (+5): through this app's real `createUpdateRunner`, expo-updates mocked to throw: "The
  Internet connection appears to be offline." lets the next check ask a minute later (and that one counts); "The request
  timed out." does not; the other three no-connection messages do not count, `UpdateTimeout`, a host not found, "Could not
  connect", Android's "Failed to connect to …", a manifest error and a non-Error do; a tunnel after a check that answered
  still waits from that one; from the sources, `checkAndFetchNow` rejects with the run's `done` and Settings' tap does not go
  through the checker. Tried with O1's line taken out: 4 tests fail; put back.
- **`utils/__tests__/updateStatus.test.ts`** (+1): `noConnection` with weAndMe's cases, plus the Croatian timeout and Android's
  two messages (not no connection).
- **`__tests__/tsconfigPaths.test.ts`** (4 tests): see item 4 below.

### weAndMe's task 50, item 4: the four `tsconfig.json` package paths STAY here; `AuthProvider` imports i18next
- **What weAndMe did:** its `paths` named the package folders of `i18next`, `react-i18next`, `socket.io-client` and
  `react-native-svg`, so Metro (Expo's `tsconfigPaths`) bundled their CommonJS `main`; it points each at a `.jsx` that does
  not exist, so tsc still reads the declarations while Metro and tsx resolve the packages as usual (their ESM builds).
- **Why not here:** Na Terenu's library has its own copies of all four in `app/src/library/node_modules` (its
  devDependencies, for its own `tsc`); weAndMe's has none. Without the folder entries, "as usual" from a library file is the
  library's copy. Tried on the same tree (`tsconfig.json` put back byte for byte after): the iOS export (development) went
  from **1271 modules to 1588**, with i18next three times (the app's ESM, the library's ESM and its CommonJS), react-i18next
  twice, socket.io / engine.io and react-native-svg from the library's copies. The library's i18next is never initialised, so
  its texts (error messages, the sign-in screen) would show their keys. `npm test` (341) and the typecheck still passed:
  only the export showed it. weAndMe 50 itself says to keep the lines when the change has a cost. **The owner decided on
  2026-11-24: keep them as they are**, because the library lists those packages as its own devDependencies, so weAndMe
  50's entries don't fit here. That reason is written beside them: `tsconfig.json`'s comment, `app/CLAUDE.md` ("Tests") and
  `tsconfigPaths.test.ts`, whose third case fails if the library's copies ever go (then ask before changing the entries).
- **`app/src/library/providers/AuthProvider.tsx`:** `import i18n from 'i18next';` at the top, and the `require('i18next')`
  line in the sign-in's "update soon" alert is gone (weAndMe's lines). Today a `require()` and an `import` both get the app's
  CommonJS build, so nothing changes in the bundle (one i18next, `dist/cjs`, before and after); it is what makes the paths
  safe to change later. ErrorHandlerProvider, which AuthProvider imports, already loaded i18next at the top. The console and
  the site have their own AuthProvider.
- **`__tests__/tsconfigPaths.test.ts`** (4 tests, weAndMe's adapted): the four entries name the app's package folders; tsc
  resolves them to the app's declarations from App.tsx and from a library file; why they stay (the library imports the
  four and has its own copies); nothing in the app or the library `require()`s them, AuthProvider imports i18next.
- **Seen, not changed:** 112 modules of the export come from `app/src/library/node_modules` (react-native's parts,
  expo-modules-core, expo-secure-store …), the same before and after, as weAndMe noted for its own.

### The fingerprint (`EXPO_PUBLIC_APP_ENV=<env> npx expo-updates fingerprint:generate --platform <p>`, before the first edit and after)

| environment | iOS | Android |
|---|---|---|
| `coding` | `8edf76548a4c…` = `8edf76548a4c…` | `5d0b2f45edd4…` = `5d0b2f45edd4…` |
| `development` | `a01a46a74bb7…` = `a01a46a74bb7…` | `b19032172fd1…` = `b19032172fd1…` |
| `production` | `41ee81c6518c…` = `41ee81c6518c…` | `68ada3a44aab…` = `68ada3a44aab…` |

All six unchanged on 2026-11-23 (tasks 42's and 43's values): JavaScript only. `tsconfig.json`'s new comment is not hashed.
(The next day's run after the answers: see *Checked*: dev and prod the same, coding moved with the Mac's LAN IP.)

### What changed, file by file (under `app/src/naTerenuApp/` but the library line)
- `utils/reduceMotion.ts` (new, weAndMe's); `App.tsx` (`AccessibilityInfo`, the import, the subscription and `settle()`, the
  release and terminate through `settle()`, the push effect, `accessibilityBack`, the tab's two props, the layer's
  `onAccessibilityEscape`); `components/SwipeBackWrapper/index.tsx` (the import, `springBack`, the level's `release`);
  `components/AppFooterNav/index.tsx` (a doc paragraph, `tablist`, `tab`); `components/ScreenHeader/index.tsx` (the `text`
  kind's two fields).
- `utils/updateStatus.ts` (`NO_CONNECTION`, `noConnection`); `utils/otaCheck.ts` (the import, `before`, the `catch`, the doc);
  `hooks/useOtaUpdateCheck.ts` (a comment only); `hooks/useAppUpdates.ts` (comments, and `restartHoldNow` from the hook).
- `hooks/useRestartHold.ts` (new: `restartHoldNow`, `useRestartHold`, moved unchanged); `stores/useSavingStore.ts` (the two
  out, with their imports; a doc line); `components/UpdateReadyBar/index.tsx`, `screens/AboutScreen/UpdatesRow.tsx` (the
  import, a comment).
- `tsconfig.json` (a comment only); `../library/providers/AuthProvider.tsx` (the import, the `require` out).
- Tests: `__tests__/accessibility.test.ts`, `__tests__/tsconfigPaths.test.ts`, `stores/__tests__/storeAreas.test.ts`,
  `stylesheets/__tests__/shared.test.ts`, `stylesheets/__tests__/palettesBefore.json` (new); `utils/__tests__/otaCheck.test.ts`,
  `utils/__tests__/updateStatus.test.ts` (cases added, none changed); `utils/__tests__/updateRun.test.ts` (one source check
  reads the hook).

### Docs
- `UPUTE.md` §6 "Zadatak 44": VoiceOver's Z (OBAVIJESTI, Postavke › Jezik, the lone Prijava), Smanji pokret on and off,
  the footer's tabs, nothing below a pushed screen, the update bar after a launch without a connection (on the Dev build,
  later), the sign-in and the language, `npm test` 383.
- `app/CLAUDE.md`: the test table (four new rows, `otaCheck` / `updateStatus` / `updateRun`), the count (383), the stack's
  VoiceOver and Reduce Motion, the update check's rule, the restart's hold in `hooks/useRestartHold.ts`, and why the four
  `paths` entries stay (the owner's reason).
- `HRCHANGES.md` (Neobjavljeno): one line. `ORDERTODO.md` *Waiting for you, per task* › 45 (the three answers of 2026-11-24,
  what is left for you), and the task ranges in its intro and in `CLAUDE.md` (02–44).

### Checked
- `npm test` in `naTerenuApp`: **383 pass (341 + 42), 0 fail**. `npm run typecheck` (the app, the library, every test) and the
  library's own `tsc -p tsconfig.json`: clean. The console's and the site's `npm run typecheck` and `VITE_APP_ENV=development
  vite build` (to `/tmp`): built, no `react-native` in either bundle, `.htaccess` there.
- The iOS export (`EXPO_PUBLIC_APP_ENV=development npx expo export -p ios`, to `/tmp`, deleted after): **1271 modules before,
  1272 after** (`utils/reduceMotion.ts`); one i18next (the app's `dist/cjs`) in both; the new code in the bundle.
- `bash api/bin/rehearsal.sh` (its own MySQL on 3399, not recorded: no flow changed): 226 passed, 0 failed (155 s).
- **After the answers (2026-11-24, the hook move):** `npm test` 383 pass, 0 fail (the same count: the store test's exception
  case became the hook case); `npm run typecheck` clean; the iOS export built (1273 modules: `hooks/useRestartHold.ts`),
  the moved code in the bundle, deleted after; the rehearsal 226 passed, 0 failed (154 s). The fingerprints: development and
  production the same as in the table above; **coding moved** (iOS `8edf7654…` -> `3589f086…`, Android `5d0b2f45…` ->
  `0605f84a…`), and not because of the code. The coding variant writes this Mac's LAN IPv4 into its app config
  (`extra.devApiHost`, app.config.js), which the fingerprint hashes, and the Mac's address had changed overnight
  (now `192.168.18.11`). Shown here: with `os.networkInterfaces` faked to `10.0.0.1` the coding hash is another and stable
  run to run, while development's stays `a01a46a7…`. The coding build has updates off, so nothing waits on it.
- No server, Metro or API was started. No phone was at hand: the phone checks are `UPUTE.md` §6's.

## [0.0.1] — Task 43: the two session fixes from weAndMe (its task 45): a 401 on any call ends the session, a renewal after a sign-out is dropped (2026-11-23)

The owner, 2026-11-22: what weAndMe takes from tempoLab goes on to every project that needs it (`~/_mycode/_docs/SYNC-PLAN.md`
D-S1). weAndMe's task 45 (`~/_mycode/weAndMe/tasks/done/45-session-fixes-from-tempolab.md`, `STATUS: DONE`; read only, as
tempoLab) took two session fixes from tempoLab, and Na Terenu's `app/src/library/` has the same `AuthProvider`,
`ApiClientProvider` and `utils/sessionRenewal.ts`, **with neither fix** (checked first: the renewal's refusal was the only
place a 4001 / 4002 ended the session, and a renewed token was saved unconditionally). **App JavaScript only** (the shared
library and one line of `App.tsx`): the fingerprint is the same before and after (below). Nothing for the API (every 401 it
sends is 4001 or 4002: `common/auth/auth.guard.ts`, `modules/core/refresh/refresh.controller.ts`), the database (still
version 20), the console or the site. Nothing deployed or committed; `naTerenu_code` was not touched.

**How it ships.** As task 42: no EAS project and no store build exist yet, so no installed phone waits for it; it is in the
first store build, and on Na Terenu Code it comes from Metro at once. With a store build and its EAS project out, it would go
over the air (`npm run update:dev`, `PUBLISHNEWdev.md` B): the runtime does not move. This task ran no `eas` command.

### Fixed (the phone app and its web build)
- **F1. A 401 on any call ends the session.** Until now only a refused renewal did: signed out from another device ("Odjavi
  sve ostale uređaje", Profil's "Odjavi" on a device), our admin's "Odjavi sa svih uređaja" (Korisnici › Sesije), a password
  changed or reset elsewhere, an erase -- the app stayed "signed in" with every call failing until its next renewal (the next
  open, or the 15-minute timer once the token was an hour old: up to about 1 h 15 min). Now the next call that gets 4001 /
  4002 sends it to the sign-in, **if the token that call was SENT with is still the stored login**: an old call answering
  after a sign-out and a new sign-in leaves the new login alone. What ends is what a refused renewal always ended
  (`endSession`: the login and the cached user; unsent attendance taps wait for the next sign-in); offline, offline mode, a
  timeout, a 5xx or a refusal of the call itself (403 / 406, 117001) change nothing.
- **F2. A renewal that answers after a sign-out is dropped.** The renewed token is saved only if the stored login is still the
  one it renewed. Until now a sign-out made while a renewal was on its way (offline: the revoke never reached the server, so
  the old token still renewed) was undone by the late answer, and the next cold start was signed in again.

### What changed, file by file (weAndMe's list; every one of these files differed from weAndMe's before the fix -- task 38's
numbering and comments, the web build's `Platform` check, the push token's unregister, task 35's `apiErrors.ts`, task 17's
`unreachable` -- so **only the fix's lines were ported**, none was copied whole)
- **`app/src/library/utils/sessionRenewal.ts`**: a header paragraph; `endsSession(errorCode, sentToken, storedToken)` (true
  for 4001 / 4002 when the sent token is still the stored one) and `keepsRenewal(renewedToken, storedToken)`, weAndMe's
  bodies unchanged. Still imports nothing.
- **`app/src/library/types/index.ts`**: `ApiConfig.onUnauthorized?: (code: string | undefined, token: string) => void`, the
  last field. Optional: the console and the site (they deep-import `ApiClientProvider`) pass none.
- **`app/src/library/providers/ApiClientProvider.tsx`**: a module-level `sentTokens = new WeakMap<object, string>()`;
  `makeRequest` records the token it sent (the `Authorization` header as sent, so AuthProvider's explicit one for a renewal
  or a profile read counts too) for each response, fetch's or task 42's XMLHttpRequest answer alike; `handleResponse` calls
  `config.onUnauthorized?.(result.errorCode, sentToken)` on a 401 to a call that carried a token. **The one line that differs
  from weAndMe's**: Na Terenu's client maps the answer in `utils/apiErrors.ts` (`responseResult`, task 35), so it keeps the
  result, reads `result.errorCode` from it and returns it unchanged (weAndMe parses `errorCode` inline); and the hook sits
  after that mapping instead of before the maintenance check (a 401 is never a 503, so the order changes nothing).
- **`app/src/library/providers/AuthProvider.tsx`**: imports `endsSession` and `keepsRenewal` instead of `sessionEndedBy`; a
  module-level `unauthorizedHandler` and the exported `reportUnauthorized(code, token)` (the client sits above AuthProvider in
  AllProviders, so App.tsx cannot reach the session through React); `endSessionFor(code, token)` (reads the stored token, asks
  `endsSession`, then `endSession`), registered as the handler through a ref in a mount effect; the refused renewal now calls
  `endSessionFor`; before saving a renewed token it re-reads the stored one and returns "Signed out meanwhile" unless
  `keepsRenewal`; one comment line in the foreground effect.
- **`app/src/library/providers/index.ts`**: `reportUnauthorized` in the `AuthProvider` export.
- **`app/src/naTerenuApp/App.tsx`**: `reportUnauthorized` in the `@library/providers` import, and `onUnauthorized:
  reportUnauthorized,` in `AllProviders`' `apiConfig`, after `onWriteChange`.

### Tests
- **`app/src/library/utils/__tests__/sessionRenewal.test.ts`** (Na Terenu keeps it next to the library since task 38): weAndMe's
  **20 new cases copied**, with only the paths (`library` is `../..` from here, App.tsx is `../naTerenuApp/App.tsx`), the task
  number in four `describe` titles and the client's line (`result\.errorCode`) changed: `endsSession` (4 cases), `keepsRenewal`
  (2), tempoLab's "keepFresh" cases over a copy of AuthProvider's steps on the two rules (6: 29-day opens, 31 days out, no
  renewal in the first hour, a refused renewal, offline / 5xx keep the token, **a renewal answering after a Log out or after
  another call's 401 does not sign back in, not even at the next cold start**), F1 through the same steps (3: staff's "sign
  out everywhere" ends it at the next call, an old call's 401 after a new sign-in does not, 403 / 406 / 5xx / no answer keep
  it), and the sources (5: the file stays pure; the client records and reports the SENT token; `onUnauthorized` optional and
  passed by App.tsx; AuthProvider ends sessions only through `endsSession`; the renewed token is saved once, after
  `keepsRenewal`). The file: 11 → 31.
- **Two existing source checks follow the code they read** (no behaviour test changed): `sessionRenewal.test.ts`' "ends the
  session only for the token it asked about" now matches `await endSessionFor(response.errorCode, tokens.accessToken);`
  (the old inline `sessionEndedBy` block is gone), and `apiErrors.test.ts`' "maps through apiErrors.ts" matches `const
  result = responseResult<T>(…); … return result;` instead of `return responseResult<T>(…)`.
- Broken once on purpose (then restored, `cmp` clean): without App.tsx's `onUnauthorized` line and without the
  `keepsRenewal` check, 2 of the source cases fail.
- `npm test` in `naTerenuApp`: **341 pass (321 + 20), 0 fail**. `npm run typecheck` (the app, the library, every test) and the
  library's own `tsc -p tsconfig.json`: clean. The console's and the site's `npm run typecheck` and `VITE_APP_ENV=development
  vite build` (to `/tmp`): built, no `react-native` in either bundle, `.htaccess` (and the site's `.well-known/`) there.
  `npm run bundle:ios` (to `/tmp`, deleted after): exported, the new code in the Hermes bundle. `bin/CheckI18nKeys.sh --all`:
  OK (no new text).

### The fingerprint (`EXPO_PUBLIC_APP_ENV=<env> npx expo-updates fingerprint:generate --platform <p>`, before the first edit and after)

| environment | iOS | Android |
|---|---|---|
| `coding` | `8edf76548a4c…` = `8edf76548a4c…` | `5d0b2f45edd4…` = `5d0b2f45edd4…` |
| `development` | `a01a46a74bb7…` = `a01a46a74bb7…` | `b19032172fd1…` = `b19032172fd1…` |
| `production` | `41ee81c6518c…` = `41ee81c6518c…` | `68ada3a44aab…` = `68ada3a44aab…` |

All six unchanged (task 42's values): JavaScript only.

### Docs
- `UPUTE.md` §6 "Zadatak 43": the console's "Odjavi sa svih uređaja" on a test account signs the phone out at its next tap
  that loads data (within the first hour after the sign-in, so no renewal is the cause), "Odjavi sve ostale uređaje" from the
  browser does the same, a sign-out in Airplane mode is still a sign-out after a cold start online, an offline error does not
  sign out, `npm test` 341.
- `app/CLAUDE.md`: "The login on the phone" (any 401, `onUnauthorized` / `reportUnauthorized`, `keepsRenewal`), the "Tests"
  table's `sessionRenewal` row and the count (341). `api/CLAUDE.md` "Sessions": "the app hears it at its next call".
- `HRCHANGES.md` (Neobjavljeno): one line. `ORDERTODO.md` *Waiting for you, per task* › 44, and the task ranges in its intro
  and in `CLAUDE.md` (02–43).

### Checked
- `bash api/bin/rehearsal.sh` (its own MySQL on 3399, not recorded: no flow changed, the rehearsal drives the API): 226 passed,
  0 failed (182 s).
- No server, Metro or API was started; the builds and the iOS export wrote to `/tmp` only. No phone was at hand: the phone
  checks are `UPUTE.md` §6's.

## [0.0.1] — Task 42: file uploads from the phone through XMLHttpRequest, Expo 57's fetch cannot send a `{ uri }` part (2026-11-22)

The owner, 2026-11-22, after gFactorScore's first TestFlight build (0.1.1): its profile photo never left the phone
("Nešto je pošlo po zlu", nothing reached Apache or the API; Console.app: `[ApiClient] Request failed for POST
…/user/profile/me/avatar: [Error: Unsupported FormDataPart implementation]`). Na Terenu has the same API client on the
same Expo, so **every file the phone app uploads failed the same way**. gFactorScore's fix (its `[0.1.1 update 1]`, read
only) is ported. **App JavaScript only** (the shared library and nothing else): the fingerprint is the same before and
after (below). Nothing for the API, the database (still version 20), the console or the site. Nothing deployed or
committed; `naTerenu_code` was not touched.

**How it ships.** No EAS project and no store build exist yet (`EAS_PROJECTS` ids empty, updates off in every variant), so
no installed phone is waiting for an update: the fix is in the first store build (`PUBLISHNEWdev.md` C, then A). On Na
Terenu Code it comes from Metro at once (reload the JavaScript, no new cable build). Had a store build with `expo-updates`
and its EAS project been out, this would go over the air to it (`npm run update:dev`, `PUBLISHNEWdev.md` B): the runtime
does not move. The owner publishes; this task ran no `eas update`, `eas build` or deploy.

### Fixed (phone app: iPhone and Android, every native build, Na Terenu Code with Metro too)
- **The cause, checked in this app**: expo 57.0.33; `node_modules/expo/src/winter/index.ts` imports `./runtime`, which on
  iOS and Android is `runtime.native.ts`, and that `install('fetch', …)`s Expo's own `expo/fetch` in place of React
  Native's (unless `EXPO_PUBLIC_USE_RN_FETCH` is `1` / `true`: no profile, `.env` or `eas.json` sets it), with no `__DEV__`
  gate. `expo/fetch` cannot send React Native's file part `{ uri, name, type }`: `fetch/convertFormData.ts` throws
  "Unsupported FormDataPart implementation" ("`uri` is not supported for React Native's FormData") before a byte leaves the
  phone. `makeRequest` (`library/providers/ApiClientProvider.tsx`) sent its FormData with `fetch(url, requestConfig)`
  exactly as gFactorScore's did, so the request failed in the client, was sorted as a generic failure (`requestFailure`:
  neither a timeout nor "no connection"): Profil, Nova obavijest and the chat said "Nešto je pošlo po zlu. Pokušajte
  ponovno.", Blagajna its own "Unos je spremljen, ali fotografija računa nije. Dodajte je u konzoli." JSON requests were
  never affected; nor were the console, the site and the app's web build (a browser's FormData).
- **Every upload of the phone app, checked (all four go through `upload` / `uploadFiles` → `makeRequest`)**:
  - the profile photo: Izbornik › Profil → the photo → Fotografirajte / Odaberite iz fotografija
    (`screens/ProfileScreen` → `services/profileService.ts` `uploadAvatar` → `upload`, `POST /api/v1/user/profile/me/avatar`);
  - a treasury bill: Klub › Izbornik › Blagajna → Fotografirajte račun / Odaberite sliku → Spremite unos
    (`screens/KlubTreasuryScreen` `uploadPhoto` → `api.upload`, `treasuryFileUploadPath`); the entry was saved and the app
    said "Unos je spremljen, ali fotografija računa nije";
  - an announcement's pictures: Klub › Izbornik › Obavijesti › Nova obavijest → Dodaj slike → Pošalji
    (`screens/KlubAnnouncementFormScreen` → `api.uploadFiles`, `clubAnnouncementsSendPath`): with a picture the WHOLE
    announcement failed, as a send is one multipart request; without one it went (Expo's FormData patch adds `entries`,
    and `expo/fetch` sends text parts: only a `{ uri }` part throws);
  - the chat's photos: Poruke → a conversation → + → Kamera / Galerija → Pošalji (`services/chatPhotos.ts` `sendPhotos` →
    `uploadFiles`, `chatPhotosPath`).
  Nothing else in the app sends a FormData: no `new FormData` and no `fetch(…, { body })` of its own (the other `fetch`
  calls are downloads with a GET: `ConsentsScreen`'s rules PDF, `utils/slipFiles.web.ts`, and the web build's
  `blob:` → `File` in the three upload screens). The console's own uploads (statements, opening balances, decisions,
  treasury files) are browser FormData. The automated checks of these uploads (the e2e scripts) run in headless Chrome,
  with a browser's FormData, which is why none of them caught it.
- **The fix**: new **`library/utils/xhrRequest.ts`** (gFactorScore's, unchanged but for its comment: this app, its four
  uploads, `requestFailure`): `isNativeFormData` (a body with `getParts`, i.e. React Native's FormData; Expo's FormData
  patch keeps it) and `xhrRequest`, which sends the body through React Native's own XMLHttpRequest (Expo leaves it in
  place; RCTNetworking reads the part from its file, as React Native uploads always did) and answers like fetch: `ok`,
  `status`, `headers.get`, `text`, `json`; any HTTP status resolves; no connection rejects with fetch's `TypeError:
  Network request failed` and the client's timeout (its `AbortController`) with an `AbortError`, so `requestFailure`
  sorts them as before (NetworkError / TimeoutError). RN-free and DOM-free: the XMLHttpRequest is passed in. **`makeRequest`**:
  `isNativeFormData(requestConfig.body) ? await xhrRequest(() => new XMLHttpRequest() as unknown as XhrLike, { method, url,
  headers, body: requestConfig.body, signal: controller.signal }) as unknown as Response : await fetch(url, requestConfig)`,
  where the old comment said "In SDK 55/RN 0.83.2, fetch should work natively". The headers are the same as before (the
  token, no Content-Type: React Native writes the multipart type and its boundary), and the write counting, the offline
  refusal, the timeout and the error mapping are untouched. Neither file imports react-native (the console and the site
  deep-import the client; a browser's FormData has no `getParts` and stays on fetch). Every React Native FormData takes
  the new way, so an announcement without pictures (text fields only, which `expo/fetch` did send) now goes through
  XMLHttpRequest too, as React Native always sent such forms.

### Tests
- New **`library/utils/__tests__/xhrRequest.test.ts`** (11; gFactorScore's 10, adapted to `requestFailure` and this app's
  paths, plus one): only React Native's FormData takes the new way; what is sent (method, URL, headers, the FormData
  itself, no Content-Type added); a 200 and a 406 (`115655`) answered as fetch's; no connection read as "no connection",
  the client's timeout as a timeout (a late answer ignored), an aborted signal sends nothing; the response headers; the
  sources: `makeRequest` routes it and passes its timeout's signal, no react-native import, **every upload of the phone app
  goes through `upload` / `uploadFiles`** (the four above) and no app source builds a FormData or sends a body with fetch
  of its own; and Expo still installing `expo/fetch` and still refusing a `{ uri }` part (it reads
  `naTerenuApp/node_modules/expo/src/winter`): after an Expo upgrade, that test says whether this is still needed.
- `npm test` in `naTerenuApp`: 321 pass (310 + 11), 0 fail. `npm run typecheck` (the app, the library and every test), the
  library's own `tsc -p tsconfig.json`, and the console's and the site's `npm run typecheck`: all pass.
- `EXPO_PUBLIC_APP_ENV=development npx expo export --platform ios` (to `/tmp`): bundled, 1271 modules, exit 0 (every upload
  screen is in that one bundle). The console's dev build (`vite build`, to `/tmp`): no `react-native` in its bundle.

### The fingerprint (`EXPO_PUBLIC_APP_ENV=<env> npx expo-updates fingerprint:generate --platform <p>`, before the first edit and after)

| environment | iOS | Android |
|---|---|---|
| `coding` | `8edf76548a4c…` = `8edf76548a4c…` | `5d0b2f45edd4…` = `5d0b2f45edd4…` |
| `development` | `a01a46a74bb7…` = `a01a46a74bb7…` | `b19032172fd1…` = `b19032172fd1…` |
| `production` | `41ee81c6518c…` = `41ee81c6518c…` | `68ada3a44aab…` = `68ada3a44aab…` |

All six unchanged (the `development` and `production` ones are task 41's): JavaScript only.

### Docs
- `UPUTE.md` §6 "Zadatak 42": the phone checks per upload (on Na Terenu Code with Metro: the bug was in every native
  build), and Console.app / Metro no longer showing `Unsupported FormDataPart implementation`.
- `app/CLAUDE.md`: the test in the "Tests" table (321), and the rule in "The library": a phone upload goes through the
  client's `upload` / `uploadFiles`, never a `fetch` with a FormData of its own.
- `HRCHANGES.md` (Neobjavljeno): one line.
- `ORDERTODO.md` *Waiting for you, per task* › 43 (what waits for you: the phone checks, then the first Dev build), and
  the task ranges in its intro and in `CLAUDE.md` (02–42).

### Checked
- `bash api/bin/rehearsal.sh` (its own MySQL on 3399, not recorded: no flow changed, the rehearsal drives the API):
  226 passed, 0 failed (212 s).
- No server, Metro or API was started; the iOS export and the console build wrote to `/tmp` only.

## [0.0.1] — Task 41: server scripts: the `b2b` names become `gen`, the import prints the database version (2026-11-22)

`~/_mycode/_docs/TODO4future.md`, "Server deploy and store build, the same way everywhere", items 1 and 2 (`SYNC-PLAN.md`
§21: the same task in all 15 projects with an API, weAndMe's 42 first). **Scripts and docs only**: nothing for the API's
code, the database (still version 20), the console, the site or the phones (one comment in the app's `.gitignore` moved the
fingerprint, below). The server's `bin/` gets the new names with the next API archive. Nothing deployed, nothing sent to the
server (no `ssh`, no `scp`), nothing committed; `naTerenu_code` was only read.

### Changed
- **The six upload scripts take the `gen` name** (plain `mv`, no git here; only `b2b` → `gen` changes; the owner,
  2026-11-22: all of them, not only the API export). `b2b` was the old work server (`MIGRATION-PLAN.md`, "Old: b2b (work)");
  the scripts have uploaded to the Staronaut box since 2026-11-02, and all six run on the Mac, so no server cron calls them:
  `api/bin/exportVersionToAWSb2b.sh` → `exportVersionToAWSgen.sh`,
  `api/bin/downloadDBExportsFromAWSb2b.sh` → `downloadDBExportsFromAWSgen.sh`,
  `api/bin/sendDBExportsToAWSb2b.sh` → `sendDBExportsToAWSgen.sh`,
  `app/bin/exportAppWebToAWSb2b.sh` → `exportAppWebToAWSgen.sh`,
  `app/bin/exportSrvToAWSb2b.sh` → `exportSrvToAWSgen.sh`,
  `app/bin/exportWebToAWSb2b.sh` → `exportWebToAWSgen.sh`.
  The two DB helpers never named themselves: renamed only.
- **Every place that named them now says `gen`**: the scripts' own usage lines and comments, the API export's three calls of
  the front-end scripts, both `basicExports.sh`, the three sites' `basic*Exports.sh` and the "Rebuild with:" line of each
  `deploy*Version.sh` (these travel in the API archive), `configEnv.example.ts` and `configEnv.spec.ts` (comments), the site's
  `configEnv.dev.ts` / `.prod.ts` (comments), the app's `.gitignore` (a comment), `api/CLAUDE.md`, `app/CLAUDE.md`,
  `ORDERTODO.md` §6 and the later sections, `api/ORDERTODO.md`, `PUBLISHNEWdev.md`, `api/docs/RUNBOOK-environments.md`,
  `docs/GO-LIVE.md`, and the task 04 and 06 sections of this file (nothing has been released, so 0.0.1 ships with the new
  names). `tasks/done/`, `tasks/logs/`, this task's own file and the list above keep the old names as history; afterwards
  `grep -r AWSb2b` (without `node_modules`, `export*/`, `ios/`, `android/`) finds only those.
- **`api/bin/importInDBFromFile.sh` prints the database version** after a good import: right after its `echo "done"`, the
  block every project takes as written (the same bytes as weAndMe's and naRedu's), "database version now N" from
  `MAX(Version)` of `VersionDB` (kenoLogic's `applyTransform.sh` did this). A failed read only warns, on stderr; the import
  itself has worked. The docs that list the transform steps say so: `ORDERTODO.md` §5, `api/ORDERTODO.md`'s migration ladder,
  the runbook's "Every later release", `api/CLAUDE.md`. The `connectToDB.sh` / `SELECT MAX(Version)` step before the first
  transform stays: that is how you know where to start.

### The fingerprint (the phone app's tree)
- **No `package.json` script names any of these scripts**, so the scripts block did not change. But the app's `.gitignore`
  has a comment naming the web export script, and the fingerprint hashes that file (`bareGitIgnore`): **all four
  fingerprints changed**, and `.gitignore` is the only source that moved. Dev iOS `44db58d1…` → `a01a46a7…`, dev Android
  `bedb5637…` → `b1903217…`, prod iOS `4f5d87f7…` → `41ee81c6…`, prod Android `adba87ce…` → `68ada3a4…`
  (`EXPO_PUBLIC_APP_ENV=<env> npx expo-updates fingerprint:generate --platform <p>`). No store build and no EAS project
  exist (updates are off in every variant), so no phone loses an update. To keep the old fingerprints instead, change
  that comment's `gen` back to `b2b` (`ORDERTODO.md` §42).

### Checked (on the Mac only)
- `bash -n` on the 15 changed scripts: all pass.
- `DRY_RUN=1 bash api/bin/exportVersionToAWSgen.sh`: the API, the console and the site (dev) built and packed, nothing
  uploaded. The app's web build exported and was then refused by `scripts/postWebExport.js` ("the development bundle talks
  to the production API"): known since task 35, not caused here, waiting for your choice (`ORDERTODO.md` §37, item 3).
  The chain then stops with exit 1, and its message says the earlier archives are "already uploaded", which is wrong in a
  dry run. Left as it was. With `SKIP_APPWEB=1` the same run ends "DRY_RUN -- packed, nothing uploaded", exit 0.
  The API archive's `bin/` holds the same 22 files the allowlist always gave: the 16 server scripts, plus the console's,
  the site's and the web app's `deploy*Version.sh` and `basic*Exports.sh`. Those six say `AWSgen`, and none of the three
  archives has `AWSb2b` anywhere. The six renamed scripts never travel; they run on the Mac. Its `importInDBFromFile.sh`
  has the new block. The dry-run archives and the `export/` folders they made are deleted; the console's, the site's and
  the app's `dist/` now hold dev-profile builds (a UI e2e run wants its `npm run build:code` first).
- `importInDBFromFile.sh` against the local `naTerenu_code`, with throwaway files in `/tmp` (nothing in the database
  changed; `VersionDB` still 20 rows, `MAX` 20): `SELECT 1;` ends "done", then "database version now 20", exit 0; a
  missing file is refused ("ERROR: no file …"), exit 1; `SELEC 1;` ends "FAILED: mysql reported an error …", exit 1, with
  no version printed.
- The API's `npm test` (`configEnv.spec.ts` names the export script): 72 suites, 1030 tests, all passed.
- `bash api/bin/rehearsal.sh` (its own MySQL on 3399, not recorded: no flow changed): 226 passed, 0 failed (394 s).
- Outside this folder: `~/_mycode/_docs/PORTS.txt` and `~/_cron` name none of this project's scripts;
  `~/_mycode/bin/checkplatform` names the two forms only in its own `scripts-gen` check (which this project passes now).

## [0.0.1] — Task 40: a list keeps its place when you come back from an item, as weAndMe (2026-11-21)

The owner, 2026-11-20, in myMails: after a swipe back the list was at the top again (`~/_mycode/_docs/SYNC-PLAN.md` X3).
weAndMe's task 41 (read only) fixed it first; ported here. **App JavaScript only**: the fingerprint is the same before and
after (dev iOS `44db58d1…`, Android `bedb5637…`), so it goes with the next update over the air (once the EAS projects
exist, `PUBLISHNEWdev.md` B) or the next build; on Na Terenu Code it comes from Metro. Nothing for the API, the database
(still version 20), the console or the site. Nothing deployed or committed; `naTerenu_code` was not touched (the screens
were looked at on a throwaway MySQL).

### Fixed
- **A stack screen keeps its state under the screens pushed over it.** `App.tsx` drew the top screen and a fresh copy of
  the one under it (the swipe's reveal layer): a push moved the old top into the copy's place in the tree, so React built
  it again, and a pop built the destination again. Shown with `app/bin/webShot.mjs` (the president, before the change):
  ☰ › **Članovi** scrolled to its last member → the member → **Natrag** or the edge swipe → the list at the top; a
  half-typed search ("Lu", four results) → a result → back → the field empty, all 37 members; ☰ › **Postavke** scrolled to
  **O aplikaciji Na Terenu** → back → at the top. Every pushed screen that opens another lost its place the same way (the
  roster, Dužnici, Termini, Obavijesti, Privole, Liječničke svjedodžbe, Moji klubovi, How to's index, …), and each
  push and pop read the screen under it again. The tab screens were always mounted and kept theirs.
- After the change the same shots come back **pixel-identical** to the screen that was left (the search: the same but for
  the field's focus ring; the push let go of the focus), with no spinner and no second load.

### Changed
- **`App.tsx` draws the stack as one layer per entry** of the stack as shown (`visibleStack`), through
  **`utils/navLayers.ts`** (weAndMe's, copied unchanged): the key is `<index>:<the entry as JSON>`, so a push, a pop and a
  replaced top leave the keys under it alone; the top five entries stay mounted (`MOUNTED`), deeper ones are built again
  when they come back into the five. Only the top takes touches, is live for `SwipeBackScope` and follows `swipeX`; the
  one under it is drawn (what the swipe reveals), deeper ones are hidden (`opacity: 0`) and out of the accessibility
  tree. A swipe's pinned destination (`navSwipeTarget`; null over the tab) is the real screen under the top, and the pop
  at its end lands on that same layer, in place. A covered layer is frozen (`Freeze`, now exported by
  `components/SwipeBackWrapper`, which is weAndMe's again, byte for byte), so App's re-renders skip it. The old copy
  (`prevNavScreen`) is gone. The tab layer and its swipe are as before.
- **A push dismisses the keyboard** (a layout effect next to the slide-in): the covered screen stays mounted, so a field
  focused there would keep it.
- **How to**: the index and an article are two layers now, so an article opens at its top (it opened scrolled as far as
  the index was) and the index keeps its place.
- **Read again when on top again** (`hooks/useOnTopAgain.ts`, new: weAndMe's inline check as a hook): the old rebuild
  re-read these by accident, and a screen opened from them changes what they show with no socket event for it. Quietly:
  the rows stay, no spinner, a failure changes nothing.
  - **Obavijesti** (`AlertsScreen`, as weAndMe): what came in meanwhile; the tapped alert stays read.
  - **Privole**, the list (`ConsentsScreen`): what is missing, after a person's consents.
  - **Liječničke svjedodžbe** (`KlubMedicalScreen`): a certificate recorded on a member's page. One logged look per
    return (`ClubMedicalList` writes the sensitive-data log); the old rebuild logged one on the push and one on the pop.
  - **Moji klubovi** (`ClubsScreen`): my sign-up requests (`MySignupRequests`' `reloadKey`), after the club's form.
- **The claim's QR scanner closes while its screen is covered** (`ClaimScreen`: `visible={scanning && live}`): it is a
  full-screen `Modal` with the camera on, and a tapped push or an app link could push a screen while it is open.

### What a covered screen does now (checked, task step 3)
- **Nothing covered runs a timer, a sound, a video or a location watch**: none of those is in any screen or component
  (the only repeating timers are App-level: the attendance outbox runner, the notification poll, the session renewal).
  The camera is the claim's scanner only (above).
- **Harmless, as before**: the screens that re-read on the socket's events (`bumpCounter`, `club:changed`, the stores'
  `revision`: Termini, the event, the attendance sheets, Dužnici, Upisi, Blagajna, the member's page, the roster, Članovi,
  Članarine, Obavijesti kluba, Ankete) keep doing it while covered; until now only the one copy under the top did. None of
  them reads a logged look on an event (the 🩺 dots are read once per opening).
- **Obveze kluba** keeps its rule: read on open, a pull and "Osvježite" only, no read on Back (each read is a logged look).
- **Forms keep what was typed** under a screen pushed over them (a tapped push): the event, announcement and poll forms
  pop themselves before opening what they made, so a sent form is never found again.
- **The sign-up form** waits under the sign-in screen as it was (its draft is in a store anyway) and gets `signedIn` when
  it is on top again.
- **Stack depth**: in practice 2–4 (☰ › Članovi → a member → Naplati gotovinu; Termini → an event → the sheet; Postavke →
  O aplikaciji → NOVOSTI). Five fits.

### Added
- **`utils/navLayers.ts`** and **`utils/__tests__/navLayers.test.ts`** (19 tests), weAndMe's. The test's one line for
  `App.tsx` names `visibleStack` instead of weAndMe's `navStack` (this app draws the stack as shown: signed out, a private
  screen waiting for a sign-in is not drawn).
- **`utils/__tests__/coveredScreens.test.ts`** (10 tests, this app's rules): no repeating timer in a screen or component
  but the outbox runner App.tsx mounts; no sound, video or location module, the camera only in `CodeScanner`; the scanner
  closes while covered; `useOnTopAgain` runs only on the way back; the four screens use it; Obveze kluba does not; a push
  dismisses the keyboard in a layout effect.

### Checks
- `npm test`: 310 of 310 (281 + 19 + 10). `npm run typecheck`, `bin/CheckI18nKeys.sh --all` (no new text) and `npx expo
  export -p ios` (into `/tmp`, deleted after) pass. Fingerprint unchanged (above).
- `app/bin/webShot.mjs` on `withScratchDb.sh` + `withLocalServers.sh --metro`, 10 shots before and 10 after (above).
- `api/bin/e2eTask05.sh` (the app in headless Chrome: Moje and Klub, the children, the invitations, the switcher) on
  `withScratchDb.sh` + `withLocalServers.sh --metro`: 35 of 35 (the covered screens now in the DOM found no wrong `testID`).
- `bash api/bin/rehearsal.sh` (`API_PORT=5199`): 226 of 226.

---

## [0.0.1] — Task 39: Postavke in weAndMe's order: the account on top, O aplikaciji as its own page (2026-11-20)

The owner wants every app built the same way under the hood, with weAndMe as the reference (2026-11-19,
`~/_mycode/_docs/SYNC-PLAN.md` §16). weAndMe's task 38 (read only; tempoLab's task 66 before it) ported: Postavke starts with
an account card and ends with About, and About is its own page with the version, NOVOSTI and task 37's updates block. The
order and the rules are in one pure module with a test. App JavaScript only: the fingerprint is the same before and after
(dev iOS `44db58d1…`, Android `bedb5637…`), so it can go over the air. Nothing for the API, the database (still version 20),
the console or the site. Nothing deployed or committed, and `naTerenu_code` was not touched (the screens were looked at on a
throwaway MySQL).

### Changed
- **Postavke, top to bottom** (`screens/SettingsScreen/index.tsx` now draws `utils/settingsView.ts` `settingsSections`):
  - **the account card** (`screens/SettingsScreen/AccountCard.tsx`): the photo or the initial, the name, the e-mail; then,
    only when there is something to show: **Klub** (the server's active club, or the only club with a role, with my roles
    and a status that is not "active"), **Uloge i u drugim klubovima** (how many), **Član kluba** (my own member records,
    not left), **Djeca** (Level full) and **Pratnja** (Level helper). A tap opens Profil. From the stores the app keeps
    (`useClubsStore`, `useMembershipsStore`, `usePersonsStore`), so drawing it sends no request.
  - then **Profil** (new link, its own card with no title: name, contact, clubs and the signed-in devices) · How to · **Jezik** · **Prikaz** (theme,
    text size) · **Obavijesti** (push, sounds: only where the build does push) · **Obavijesti klubova** · **Dopuštenja** ·
    **Izvanmrežni način** · **Privatnost** (Vaši podaci, **Privole** (new link), **Pošalji mi moje podatke**) · **Račun**
    (Obriši podatke aplikacije, Obriši račun) · **Odjava** · **O aplikaciji** (**O aplikaciji Na Terenu** with the version
    on the right and "Ispravak je spreman." under it while a fix waits; **Novosti** with the newest entry under it).
- **O aplikaciji Na Terenu** (`screens/AboutScreen/index.tsx`, NavScreen `about`, `/postavke/o-aplikaciji`):
  - **Verzija** (`0.0.1`, ` · 1a2b3c4d` while an update runs, which code runs under it; a tap opens NOVOSTI), with task
    37's **Provjeri ažuriranja** / **Ponovno pokreni za ažuriranje** under it, moved unchanged (`UpdatesRow.tsx` moved
    from `screens/SettingsScreen/` to `screens/AboutScreen/`; its testIDs `settings-update-*` and `settings-version`
    kept);
  - **Pravno**: Pravila privatnosti, Uvjeti korištenja, **Obrada podataka za klubove** (the site's `/dpa`, new here);
  - **Kontakt**: Pišite nam, `info@naterenu.hr`;
  - the foot note "Na Terenu 0.0.1".
- **NOVOSTI** (`screens/AboutScreen/WhatsNewScreen.tsx`, NavScreen `whatsnew`, `/postavke/novosti`): the changelog
  sheet, moved unchanged. It opens from O aplikaciji › Verzija and from Postavke › Novosti.
- **Where each old item went**:

  | before | now |
  |---|---|
  | How to | Postavke, under Profil |
  | Prikaz: Tema, Veličina teksta | Postavke › Prikaz (after Jezik) |
  | Obavijesti: Push obavijesti, Zvukovi upozorenja | Postavke › Obavijesti |
  | Obavijesti klubova | Postavke, right after Obavijesti |
  | Dopuštenja (the page) | Postavke › Dopuštenja |
  | Jezik (the page) | Postavke › Jezik (after How to) |
  | Izvanmrežni način (+ its How to link) | Postavke › Izvanmrežni način |
  | Privatnost › Pravila privatnosti, Uvjeti korištenja | O aplikaciji Na Terenu › Pravno |
  | Privatnost › Vaši podaci | Postavke › Privatnost › Vaši podaci (the texts and Pišite nam) |
  | Vaši podaci › Pošalji mi moje podatke | Postavke › Privatnost › Pošalji mi moje podatke (its own row, asked first; hidden offline like Obriši račun; still on the delete page too) |
  | Račun › Obriši podatke aplikacije, Obriši račun | Postavke › Račun |
  | Račun › Verzija (→ NOVOSTI) | O aplikaciji Na Terenu › Verzija; the number also on Postavke' O aplikaciji row |
  | Račun › Provjeri ažuriranja / Ponovno pokreni za ažuriranje | O aplikaciji Na Terenu, under Verzija |
  | NOVOSTI (a page inside Postavke) | its own screen; also Postavke › Novosti |
  | Odjava | Postavke, between Račun and O aplikaciji |
  | "Na Terenu 0.0.1" at the foot | the foot of O aplikaciji Na Terenu |

- **The web app's width**: Postavke, its pages, O aplikaciji and NOVOSTI are a column of at most 680 px, centred
  (`screens/SettingsScreen/styles.ts` `content`); a phone is narrower and does not see it.
- **Texts** (`assets/i18n/app/`, HR and EN): 15 new `settings.*` keys (`sectionAbout`, `aboutRow`,
  `aboutTitle`, `whatsNewRow`, `sectionLegal`, `sectionContact`, `dpa`, `cardOpensProfile`, `cardClub`, `cardOtherClubs`,
  `cardMemberOf`, `cardChildren`, `cardHelping`, `exportConfirm`, `exportRowHint`). Profil and Privole reuse ☰'s
  `menu.*` texts. The help article "Obrišite svoj račun" names the export's new place ("Postavke › Privatnost › Pošalji mi
  moje podatke").
- **Obavijesti klubova**' note ("Važne obavijesti kluba stižu e-poštom uvijek…") and its error line are inset like the
  rows above them (they touched the card's left edge; `components/ClubAnnouncementPrefs`).
- **The three switches** in Postavke (Push obavijesti, Zvukovi upozorenja, Izvanmrežni način) have an
  `accessibilityLabel` (a screen reader named none of them).
- **`app/bin/webShot.mjs`**: `SHOT_W` (the viewport's width; above 600 a desktop window at 1x) to look at the web app in a
  wide window; the wheel turns at the middle of that width.

### Added
- **`utils/settingsView.ts`** (pure; weAndMe's): `SETTINGS_SECTIONS` / `settingsSections({ offline, push })` (the order,
  which rows a state hides, `bare` for the two drawn without a card), `ABOUT_SECTIONS`, `LEGAL_PATHS`, `CONTACT_EMAIL` (the
  site's), `versionValue`, `aboutRowView`, `whatsNewHint`, `accountCardView`.
- **`utils/__tests__/settingsView.test.ts`** (42 tests): every row of the old screen in exactly one place (Postavke or
  About) for a guardian, a player, a coach and a board member, online, offline and without push; nothing doubled, and
  the new rows are only Profil, Privole, About, Novosti, the DPA and contact; PLAN §2.3's order; the old section titles
  (the help paths); the rows offline and without push; the card for each person (the children, the club played for and
  not a left one, a coach's only club, the president's active club with both roles and one more club, no club named with
  several and none active, a club in setup, the stores read with plain selectors and no request); About's and Novosti's
  rows, the contact = the site's `CONTACT_EMAIL`, the legal paths = the site's routes; the screens' sources (the card
  first, a `case` per row, no Version / updates / legal rows left in Postavke, the export asked first, About's rows and
  foot note, App.tsx's pushes); the addresses; the new texts in HR and EN, the DPA named as the site's footer names it.
  Tried: dropping the export row or putting Uvjeti korištenja in Račun too fails it.
- The tests that read the moved code follow it: `updateRun.test.ts` (Restart's callers and the block only on the About
  page), `changelogView.test.ts` (NOVOSTI reads through `changelogView` in `WhatsNewScreen.tsx`).

### Checks
- `npm test`: 281 of 281 (239 + 42 new). `npm run typecheck`, `bin/CheckI18nKeys.sh --all`, `npm run bundle:ios` pass.
- Fingerprint (`EXPO_PUBLIC_APP_ENV=development npx expo-updates fingerprint:generate`): iOS `44db58d1…`, Android
  `bedb5637…`, before and after.
- Looked at in the web build (`app/bin/webShot.mjs` on `withScratchDb.sh` + `withLocalServers.sh --metro`; 15 shots):
  the card for a mother (Član kluba, Djeca), a 16-year-old player (Član kluba), a coach (Klub · Trener), the president
  (Klub · Predsjednik), a grandmother (Pratnja) and a treasurer whose club is in setup (Klub · Blagajnik · U pripremi;
  Djeca). Also light and dark, large text, English, offline mode (no Obriši račun, no export), O aplikaciji, NOVOSTI, and
  a 1280 px window. That look led to the note's inset, the switches' labels (the shot had nothing to tap the offline
  switch by) and to dropping a "PROFIL" title above the Profil row.

---

## [0.0.1] — Task 38: the app stays signed in while it is opened once in 30 days, as eventDrawMe (2026-11-20)

Owner, 2026-11-19, one login lifetime for every app: "yes same value" (`~/_mycode/_docs/SYNC-PLAN.md` X1). eventDrawMe's
task 23 ported (read only; its code and values, only the app's name differs). Until now every client got one 8-hour token
(4 h in the code profile), renewable only while still valid, and the app renewed only in its last hour, so a phone not opened
for 8 hours had to sign in again. **The values, the same in every app on this platform** (`api/CLAUDE.md` "Sessions"): the
app -- parents, players and coaches alike, on a phone **and its web build** -- 30 days from its last open; the console
(our admin and the club boards) 8 hours as before, and still signed out after 30 minutes idle; the site has no sign-in.
No table change, no DB version (still 20). Nothing deployed or committed; `naTerenu_code` not touched (every database run on
a throwaway MySQL).

### Changed
- **API: the token's lifetime follows its `app` claim.** The login writes the normalised AppName into the token (`app`),
  every renewal copies it, and `CustomJwtService` signs `app` = `'naterenu'` (the app on iOS, Android and in a browser:
  `LONG_SESSION_APP`) for `tokens.appTokenExpiresIn` (new, `'30d'` in code / dev / prod / example, and in the interface) and
  everything else for `tokens.tokenExpiresIn` (8 h dev / prod, 4 h code, 1 h example: unchanged): new
  `src/common/auth/sessionLifetime.ts`. One token, as before -- no refresh token, no new route, the login and refresh answers
  unchanged. An app token is long-lived only when its session row was written (else 8 h), and a renewal that could not move
  the row's expiry hands the app its own token back.
- **What ends a session still ends it at once**: sign-out, "sign out other devices" (☰ › Profil › Prijavljeni uređaji), a
  password change, a reset, our admin's "sign out everywhere" (the `jti` denylist, which now holds a revoked app session for
  its 30 days) and an erase (`UsersRecentlyErasedGet` looks back **31 days**, was 1, so a restart keeps refusing an erased
  account's 30-day tokens). **A club role the board takes away ends at once** on any token: no club and no club role is in
  it, every proc reads the role through `ClubAccessGet` (the account stays signed in).
- **A password change keeps the phone that made it signed in**: `UserTokenClaimsGet(_UserID, _Jti)` returns `SessionLive`;
  the renewal accepts the old `PassUuid` only for a live session (the others were revoked by the change) and from then on
  carries the new one. Before, the changing device also stopped renewing (with 8 h it was signed out within the day; with 30
  days it would have been at its next open).
- **The app renews at every open** (`app/src/library/utils/sessionRenewal.ts`, new, eventDrawMe's file, and
  `library/providers/AuthProvider.tsx`): at a cold start, on every return to the foreground (in a browser: the tab shown
  again) and every 15 minutes in use, once the token is an hour old (or in its last hour). A renewal refused with 4001 / 4002
  -- the session was ended elsewhere -- sends it to the sign-in (the login only: unsent attendance taps wait for the next
  sign-in, as after an expired token); offline, offline mode, a timeout or a server error change nothing. JS only: **it can
  go over the air** (no native module, no `package.json` script). An app without it gets 30 days from its last renewal.
- **The web build is the same app** and sends the same `AppName` `naterenu` (`App.tsx`), so it gets the 30 days too. Its
  token is in the browser's localStorage (`auth_tokens`, task 36's token store): signing out clears it and ends the session
  on the server; a browser left signed in (a shared computer) stays so for up to 30 days unopened unless it is signed out
  from another device; anything running script on the app's origin could read it (the app loads no third-party script).
- Comments: `auth.guard.ts`, `sessionDenylist.service.ts`, `erasedAccounts.registry.ts`, `mysql/tables/98_UserSessions.sql`
  (comments only, no schema change).
- **Texts**: no help, privacy, terms or cookie text names a session length (searched both languages, the site, help, the
  app, `docs/legal/`); nothing changed, no legal version moved. `docs/PLAN.md` §5.1 now names the values.

### Tests
- API `src/common/auth/sessionLifetime.spec.ts` (every profile's values off a signed token; `naterenu` the one long-lived
  AppName and the one App.tsx sends; the 31-day look-back) and **`sessions.db.spec.ts`** (15 cases on a throwaway MySQL
  with the demo: the real login, renewal, guard, user routes and club procs with the token clock moved -- opened every 29
  days stays in, 31 days out, the console's 8 h, sign-out, others, a password change (also a revoked session while the
  denylist fails open), reset, our admin's "everywhere", erase + restart, **the coach whose role the president takes away
  gets 117001 on the same token at once**, both fallbacks). Each fix was broken once on purpose and a test failed.
  `pnpm test` 72 suites / 1030 tests.
- `test:platform` 135 checks (+2: the app's 30 days and the renewal's). The rehearsal 226 checks (+7: R0 the app's 30
  days, the console's 4 h, the renewal; R24 the coach's role taken away -- the same token refused for the club at once, the
  account still signed in). App `library/utils/__tests__/sessionRenewal.test.ts` (11); `npm test` 239, `npm run
  typecheck` clean.

### Deploy order
1. **The API first**, with `bin/saveProceduresInDB.sh` in the same step (two procs changed: `UserTokenClaimsGet` takes a
   second parameter, `UsersRecentlyErasedGet`; no table, no transform). In the minute between the two a renewal fails its
   claims read and keeps the presented claims (the refresh's outage path) -- it never refuses.
2. **Then the app**, over the air (`npm run update:dev`) or in the next build, and the web build with its next deploy.
3. The console and the site: nothing to deploy. Tokens issued before the API deploy carry no `app` claim and stay 8-hour
   until the next sign-in.

## [0.0.1] — Task 37: the updates block (which code runs, Provjeri ažuriranja, Ponovno pokreni), the ready bar, What's new with "update N" (2026-11-20)

Owner, 2026-11-19: every app built the same way, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16 round 8; the
recipe weAndMe's tasks 27 and 28, read only). JavaScript only: the app and the shared library's API client; no route, no API
change, no database change (still version 20); the console and the site unchanged in behaviour (they pass no write counter).
Nothing built for a store, published, deployed or committed; `naTerenu_code` not touched (the web shots ran on a throwaway
MySQL).

### Added
- **The updates block in Postavke › Račun › Verzija** (`screens/SettingsScreen/UpdatesRow.tsx`; task 39 moves it to the
  About page): under the label, WHICH CODE RUNS -- "Ugrađeni kod · kanal development", "Ugrađeni kod (ažuriranje se nije
  pokrenulo)" (expo-updates' emergency fallback), "Ažuriranje 1a2b3c4d · <date and time> · kanal development", or
  "Ažuriranja preko zraka isključena su u ovom izdanju" (the coding build, Metro, and every build until its EAS project
  exists: today all of them); the number keeps ` · 1a2b3c4d` while an update runs (task 28). Under it **Provjeri
  ažuriranja** (check → download; "Traži se…", "Preuzima se…", "Nema ažuriranja: ovo je najnovije.", no connection, an error
  with its message; at most 30 s for the check and 3 min for the download) → **Ponovno pokreni za ažuriranje**. In offline
  mode the button says so and asks nothing. No button where updates are off; nothing on the web.
- **The ready bar** (`components/UpdateReadyBar`, drawn by `AppFooterNav` right above the tab bar of every tab screen, a
  row of its own, no modal): "Ispravak je spreman. · Ponovno pokreni · Kasnije"; Kasnije hides it until the next start. It
  shows a fix from the automatic check, from the button, or one expo-updates fetched by itself after a failed start
  (`isUpdatePending`).
- **The app never restarts on its own, and Restart waits** (greyed, the line says what for) while attendance taps still
  wait in the outbox ("Prvo se mora poslati evidencija dolazaka": the offline queue is sent first; a refused sheet does not
  hold it, it is persisted), while a write is in flight (every POST / PUT / PATCH / DELETE and upload, counted by the
  library's `ApiClientProvider` through the new optional `ApiConfig.onWriteChange`: a payment recorded, a treasury bill, a
  message, a photo, a save), and while a screen holds it (`useHoldRestart`: the open attendance sheet, the chat composer
  with text or pictures in it). `stores/useSavingStore.ts` keeps the count; the rule is `utils/updateRun.ts` `restartHold`.
  The bar is only on the tab screens and the block only in Settings: a pushed form, the payment slip or an attendance sheet
  covers the tab bar.
- **What's new with "update N"**: `library/utils/changelogView.ts` (weAndMe's: `releaseLabel`, `releaseKey`,
  `currentRelease`, plus `appChangesIn` for the app's hr / en lines) is what NOVOSTI reads: "v0.0.1, ažuriranje 2" /
  "v0.0.1 update 2" (`settings.changelogUpdate`, as before), a key per entry, "Ova verzija" only on the first entry with the
  app's version. `assets/changelog.json` keeps the `"update": N` field `/changes` writes (`ORDERTODO.md` §2); no entry has
  one yet. The console has no What's new screen, so nothing there.
- Texts `settings.updates.*` (22, HR and EN) in `assets/i18n/app/`; the words in `utils/updateStatus.ts` (pure).

### Changed
- **expo-updates is loaded in one place**, `hooks/useAppUpdates.ts`, and only when the binary has `ExpoUpdates`
  (`requireOptionalNativeModule`, as task 36 loads expo-secure-store and expo-localization), never on the web (its web
  stub says "enabled"). `SettingsScreen` and `useOtaUpdateCheck` no longer import it; an older dev client without the
  module reads "off" instead of stopping at launch.
- **One check → download** (`utils/updateRun.ts` `createUpdateRunner`, pure): the automatic check and the button share the
  run in flight (a tap during the automatic check waits for it). **The automatic check's timing is unchanged**
  (`utils/otaCheck.ts`: launch, foreground, at most every 30 min, never offline, never before the offline flag is read):
  `createOtaChecker` now takes the shared `checkAndFetch` instead of the two expo-updates calls. Two small differences from
  task 28, as weAndMe's: a rollback (`eas update:rollback` to the build's own code) counts as a fix, and a fix the native
  side fetched after a failed start counts as ready.
- `utils/attendanceOutbox.ts` `waitingToSend` (the taps still on their way; `AttendanceOutboxRunner` uses it instead of its
  inline sum, same rule).

### Added (tests)
- `npm test`: **228 in 16 files**, all passing (was 184 in 13): `utils/__tests__/updateStatus.test.ts` (13: weAndMe's cases in
  English and Croatian, why Restart waits, HR = EN), `utils/__tests__/updateRun.test.ts` (22: one shared run, rollback,
  failures; the button's phases, limits, offline mode; the outbox, writes and holds; from the sources: one loader, never on
  the web, `reloadAsync` only in `restart()` after the hold, the bar only above the tab bar, every write counted),
  `library/utils/__tests__/changelogView.test.ts` (5), `__tests__/changelog.test.ts` (+4: X.Y.Z exactly, each update right
  above the one before it, keys by `releaseKey`); `otaCheck.test.ts` runs over the shared run.

### Checked
- `npm test` 228 / 228, `npm run typecheck` (the app; the library alone, the console, the site), `bin/CheckI18nKeys.sh --all`,
  `npm run bundle:ios` (exit 0; the bar, the block and the `ExpoUpdates` guard are in the bundle), `bash api/bin/rehearsal.sh`.
- **Looked at in the web build** (`app/bin/webShot.mjs` on a throwaway MySQL, the demo mother; a temporary patch made the
  web build act like a phone with an update waiting, and two temporary "update N" entries in `changelog.json`, all put back
  byte for byte, the tests passing again after): the bar above the tab bar of Početna in light and dark, normal and large
  text ("Ispravak je spreman. · Ponovno pokreni · Kasnije" on one line; the longer "waits" sentence on its own line(s) with
  the actions under it, Ponovno pokreni greyed); Postavke › Verzija with "Ažuriranje 1a2b3c4d · 20. studenoga 2026. u 15:05 ·
  kanal development", **Ponovno pokreni za ažuriranje** and, while held, its greyed state with "Još se nešto sprema, šalje
  ili piše…"; NOVOSTI with "v0.0.1, ažuriranje 2" marked **Ova verzija**, "v0.0.1, ažuriranje 1" and "v0.0.1" unmarked (in
  English "v0.0.1 update 2", **This version**). Large text broke the English title inside NOVOSTI's head row, so the row now
  wraps (`changelogHead`). Without the patch the web build shows none of it (by design).
- Tried and put back: an untranslated HR `settings.updates.bar` fails `updateStatus.test.ts`; the composer without its
  `useHoldRestart` fails `updateRun.test.ts`.

### Over-the-air updates
- **The fingerprint did not change** (dev iOS `44db58d1…`, Android `bedb5637…`, before and after): JavaScript only, no
  package, no script, no config. It can reach a dev store build over the air once one exists (`PUBLISHNEWdev.md` B: `/changes`
  writes it as "0.0.1 update N"); today no build has updates on, so it goes out with the first store build.

## [0.0.1] — Task 36: the login in the keychain, the phone's language through `expo-localization`, Metro's cache keyed by the env (2026-11-20)

Owner, 2026-11-19: every app built the same way, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16 round 8; the
recipe weAndMe's task 36 and eventDrawMe's tasks 18 and 19, read only). The app only: no route, no API change, no database
change (still version 20); the console and the site unchanged (they import neither the changed providers nor the token store).
Nothing built for a store, published, deployed or committed; `naTerenu_code` not touched (the browser checks ran on a
throwaway MySQL).

### Changed
- **The login on a phone lives in the keychain** (`expo-secure-store`: the iOS Keychain, Android's Keystore, this phone only,
  readable after its first unlock, tempoLab's options), no longer in AsyncStorage as plain text with a second copy in
  `react-native-keychain`. **One token store**, weAndMe's: `library/utils/tokenStore.ts` (pure, the stores passed in) and
  `library/utils/appTokenStore.ts` (the real ones; expo-secure-store only when the binary has its native module). The web
  build keeps AsyncStorage = the browser's localStorage, under the same keys as before (`auth_tokens`,
  `naterenu_device_id`: the names the site's privacy page lists). Every reader and writer of the key goes through it:
  `AuthProvider` (load / save / sign-out), `utils/deviceInfo.ts` (the device id, the keychain on a phone as before and
  localStorage in a browser as before), `clearAllAppData.ts` (the keys it keeps come from the store). `ApiClientProvider`
  never read storage (the token sits in a ref AuthProvider fills).
- **An existing login survives**: the first start after this moves a login found in AsyncStorage into the keychain and
  deletes it from AsyncStorage; a keychain that refuses (or a build without the module) leaves it in place for the next start
  and this run uses it. Nothing new is ever written to AsyncStorage on a phone.
- **The socket gets its token from the login state**: `AuthProvider` exposes `accessToken` and `App.tsx` passes
  `token={isAuthenticated && !isOffline ? accessToken : null}` to `RealtimeProvider`, which reads it at every (re)connect
  from a ref (a renewed token goes with the next reconnect, no reconnect for it). Its own back-off and the retry after a
  server-side close stay as they were.
- **The phone's language through `expo-localization`** (`npx expo install`: 57.0.2, weAndMe's; its plugin in `app.json`, as
  weAndMe's and eventDrawMe's): `utils/phoneLocales.native.ts` reads `getLocales()` (only when the build has the
  `ExpoLocalization` module: an older dev client gets Intl's default, as before) and `utils/deviceLanguage.ts` takes its
  first language as the device's locale. **Na Terenu's rule is unchanged**: hr and the languages a Croatian speaker reads
  (bs, sr, sh, cnr) → hr, everything else en; only the first language counts; on the web `navigator.languages` first, as
  before (`utils/phoneLocales.ts`, the web's and Node's side, has no module); after sign-in the account's `LangID` wins.
  Task 35's `deviceLanguage.test.ts` passes unchanged.
- **Metro's cache key holds the `EXPO_PUBLIC_*` values** (`metro.config.js`, weAndMe's task 35 / myTasks 0.10.1): a hash of
  them in `cacheVersion`, so an export with other values never gets the old code from the cache. Checked: a `development`
  iOS export right after the `coding` one, without `--clear`, rebuilt (54 s) and carries `"development"` and
  `api.dev.naterenu.hr`. The scripts keep their `--clear`.

### Removed
- **`react-native-keychain`** (`pnpm remove` in the app; the library's peer dependency by hand, then `pnpm install`, which
  also dropped a stale nested `expo-constants` 57.0.23 there) and the "Expo Go" fallbacks. `StorageProvider`'s
  `encryption` path, its other user, was never switched on (`App.tsx` passed `encryption: false`) and went with it, with
  `StorageConfig.encryption`. The old copy `react-native-keychain` wrote stays in an iPhone's keychain, unread (an expired
  token of a dev build).

### Added
- Tests (`npm test`: **184 in 13 files**, all passing; was 149 + 22 = 171 before this task's own): 
  `library/utils/__tests__/tokenStore.test.ts` (22: the store over a fake SecureStore and a fake AsyncStorage -- read,
  write, sign-out, the move, a refusing keychain, a build without the module, the web build and its keys, the device id;
  then the sources: only the store names the key or loads expo-secure-store, AuthProvider writes no login to AsyncStorage,
  the socket takes the login state's token, react-native-keychain gone from code, packages and lockfiles),
  `utils/__tests__/phoneLocales.test.ts` (10: expo-localization's answer through task 35's rule, the web's and Node's side,
  the guarded load), `__tests__/metroCache.test.ts` (3: the same values the same key, another profile another key, no
  value in it).

### Checked
- `npm test` 184 / 184, `npm run typecheck` (the app, the library alone, the console, the site), `bin/CheckI18nKeys.sh --all`,
  `npm run bundle:ios` (no keychain code in it; `ExpoLocalization` and `ExpoSecureStore` are), the web export (the module
  `expo-localization` is not in it, only its plugin's name in the embedded app config), `bash api/bin/rehearsal.sh`.
- **The web app in headless Chrome on a throwaway MySQL** (`api/bin/withScratchDb.sh` + `withLocalServers.sh`): the sign-in
  in the browser's language (en → "Sign In", hr and sr → "Prijava", de → English); the demo mother signs in, her login is
  in localStorage under `auth_tokens` and the browser's id under `naterenu_device_id` (a UUID, the API's `UserDevices` row
  has it); a reload keeps her signed in with the same login and id, and the socket connects with the login state's token
  (4 connects in the API's log); "Odjava" removes the login and keeps the device id. `api/bin/e2eTask05.sh` 35 / 35 (the
  app in the browser) and `e2eTask17ui.sh` 10 / 10 (the offline attendance queue, the network off and on, the console's
  view) on the same throwaway database.

### Over-the-air updates
- **The fingerprint changed** (dev iOS `3986b152…` → `44db58d1…`, Android `99ba546e…` → `bedb5637…`), and only because of
  the native modules: `react-native-keychain` left the React Native autolinking, `expo-localization` joined Expo's (its
  `ios/` / `android/` folder and its config plugin), and the app config gained the plugin. The token store, the providers,
  the language code and `metro.config.js` are not in it. No store build exists, so no phone loses an update. **A new dev
  client is needed** (`npm run ios:device`; `android:device`) before a phone runs this code.

### Found, not fixed
- **`npm run build:web` (and `build:dev:web`, `build:prod:web`) stops in `scripts/postWebExport.js`**: "the coding bundle
  talks to the development API". Not this task's: since task 35 `environment/configEnv.ts` picks the profile through
  `profileOf(appEnv)`, a call Metro cannot fold away, so every bundle (web and iOS) now carries all three configs and their
  hosts; the pick at run time is still right. Tried on the side (and put back): with the literal comparisons weAndMe's
  `configEnv.ts` still has, the coding web export passes the check and holds no dev host. The export itself completes (`dist/` was usable for the checks here); only
  the check refuses it. See `ORDERTODO.md` › *Waiting for you* › 37.
- **A sign-out logs three `HTTP 401`s in the browser's console** (seen in the check above, never checked before: no UI
  script signs out). When the question closes, Settings mounts again and its loads (`club-announcements/settings`,
  `user/deletion-request`) and the polling (`notifications`, `announcements/current`, `user/consents`) go out beside
  `sessions/current/revoke`; those the server sees after the revoke are refused. They take the token from
  `ApiClientProvider`'s ref, which AuthProvider clears after the revoke, as before this task. Harmless (the sign-in screen
  follows), not changed.

## [0.0.1] — Task 35: the app's one `npm test` (app + library) with tests for the plumbing, and `webShot.mjs` (2026-11-20)

Owner, 2026-11-19: every app built the same way, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16 round 8; the
recipe weAndMe's task 26, eventDrawMe's task 17 and myMails' `test` script, read only). JavaScript and dev tooling only:
nothing a user sees changes, no route, no database change (still version 20), nothing for the console or the site beyond
the shared library's error mapping moving file. Nothing built for a store, published, deployed or committed; `naTerenu_code`
not touched (the web shot ran on a throwaway MySQL).

### Added
- **One `npm test`** in `app/src/naTerenuApp` (`node --import tsx --test`, as weAndMe's and myMails'): every
  `__tests__/*.test.ts` of the app and of `../library`, skipping `ios/`, `android/`, `dist/`, `dist-update/` and every
  `node_modules/` (four globs; tried in a scratch folder). `tsx` 4.23.15 and `@types/node` 22.20.5 as dev dependencies
  (weAndMe's versions, `pnpm add -D`), `esbuild` in `pnpm-workspace.yaml` `allowBuilds`, `types: ["node"]` in `tsconfig.json`
  so `npm run typecheck` checks the tests. **149 tests in 10 files, ~5 s**, all passing:
  `utils/__tests__/versionGate.test.ts` (22), `environment/__tests__/configEnv.test.ts` (12),
  `library/utils/__tests__/apiErrors.test.ts` (19), `__tests__/changelog.test.ts` (14), `i18n/__tests__/locales.test.ts` (20),
  `utils/__tests__/deviceLanguage.test.ts` (10), `utils/__tests__/otaCheck.test.ts` (10), `utils/__tests__/appLinks.test.ts`
  (16), `utils/__tests__/clubMode.test.ts` (13), `utils/__tests__/attendanceOutbox.test.ts` (13). What each holds:
  `app/CLAUDE.md` › "Tests". Breaking one HR key (`logout.title`) fails 2 of them, renaming the printed `/p/:code` route 6.
- **The offline attendance queue is tested against the API's own rule**: the test's fake `PUT /events/:id/attendance` is
  `api/src/modules/core/attendance/attendanceRules.ts` `applyMarks` (AttendanceSave's twin, held to the procedure by
  `attendance.db.spec.ts`). The answer lost and the same batch sent again: 'same' for each tap, no change logged, the sheet as
  it was. Two more pure API files are imported by tests instead of copied: `configs/hosts.ts`, `common/misc/languages.ts`.
- **`app/bin/webShot.mjs`** (weAndMe's, from myTasks'): a screen of the app's web build at iPhone size as a PNG, taps by
  their text, a field's placeholder, `@label`, typing, scrolling, dragging, the swipe back; `SHOT_URL` default
  `http://localhost:8095/`, `SHOT_LANG` default `hr`, Chrome found as `bin/webPage.mjs` finds it. Checked: the sign-in screen
  and the demo mother's Početna after signing in, on a throwaway database (118 s, nothing left running).
- **`api/bin/withScratchDb.sh -- <cmd>`** (myBooks'): `<cmd>` against a throwaway `naTerenu_code` with the demo seed, built by
  the rehearsal's own steps in its own mysqld on a free port from 3410 (never the shared 3399), refused unless the server on
  that port reports this run's data directory; `DB_HOST` / `DB_PORT`, `UPLOADS_DIR`, `MAIL_SEND=0 PUSH_SEND=0 JOBS=0` and
  `SCRATCH_SEED` (this run's demo logins) exported; everything deleted after, also on Ctrl+C; refuses while 5190 answers.
- **`api/bin/withLocalServers.sh --metro`**: the app's Metro on 8095 (`expo start` without `--web`, which opens a browser
  window), stopped after like the rest.

### Changed
- **The plumbing moved into small pure modules, behaviour unchanged**, each caller now calling it:
  `utils/versionGate.ts` (the version compare and floor -- `utils/appUpdate.ts` re-exports them --, reading a `/check/version`
  answer, the stored gate lifted at hydration, the hourly foreground re-check, Home's update card; from `hooks/useVersionGate.ts`,
  `stores/useVersionCheckStore.ts` `merge`, `UpdateAvailableCard`), `environment/localApi.ts` (the profile pick of
  `configEnv.ts`; the code profile's API address of `configEnv.code.ts`, which now reads the platform and passes it in),
  `library/utils/apiErrors.ts` (myMails' module with Na Terenu's rules: the code's text with its `params`, maintenance's 503,
  the browsers' network wordings; from `ApiClientProvider` and `ErrorHandlerProvider`; `errorMessages.ts` gives it the texts
  as `appErrorTexts` and keeps `translateError` / `isPresentableMessage` for the console and the site), `utils/otaCheck.ts`
  (the update check's timing, from `hooks/useOtaUpdateCheck.ts`), `utils/clubMode.ts` (`klubClubs`, `activeClubOf`,
  `rolesOf` -- `useClubsStore` re-exports them -- and `klubEntry`, the one "which club opens" decision `useClubs.enterKlub`
  and `App.tsx` each wrote out), `utils/attendanceOutbox.ts` (the queue's reducers and the send loop, from
  `useAttendanceOutboxStore` and `useAttendanceOutbox`).
- `utils/appLinks.ts` `parseAppLink(text, appUrl)`: the app host is an argument (`hooks/useAppLinks.ts` passes
  `configEnv().web.appUrl`), so the parser loads without React Native.
- `utils/deviceLanguage.ts`: the rule is `appLangOf` / `pickDeviceLanguage`; no React Native import (the web build is the one
  with a `document`, as `Platform.OS === 'web'` said). Task 36 moves the reading to `expo-localization` against the same tests.
- The library's own `tsconfig.json` leaves `**/__tests__` out (no Node types there; the app's typecheck covers them).
  `app/bin/CheckI18nCodeKeys.sh` skips `__tests__/` (and `dist-update/`): tests name made-up keys on purpose.
- Without an `ErrorHandlerProvider` (each of the three front ends has one, so this is only a fallback), the client's fallback now maps a thrown error like the
  provider does instead of echoing its message; the same texts for every error the client throws itself.
- Docs: `app/CLAUDE.md` (Commands; new "Tests" and "Looking at a screen: bin/webShot.mjs" -- on a throwaway MySQL, and how it
  sits next to the `e2eTaskNNui.sh` scripts), `api/CLAUDE.md` (the two scripts), `ORDERTODO.md` §3 and the update's checks,
  `PUBLISHNEWcode.md` 4, `PUBLISHNEWdev.md` B 3 (`npm test` beside `npm run typecheck`), `ORDERTODO.md` › 36, `UPUTE.md` §6.

### The fingerprint
- **It changes for every variant, only because of the `test` script** (dev iOS `a8bf0ae6…` → `3986b152…`, dev Android
  `bac8894f…` → `99ba546e…`, prod iOS `9e194237…` → `f8f84d02…`, prod Android `f670c8ac…` → `407fde42…`; the one source that
  moved is `packageJson:scripts`, and with that line taken out the dev iOS hash is `a8bf0ae6…` again). No store build exists,
  so no phone loses an update.

### Checked
- `npm test` 149 passed, 0 failed; `npm run typecheck` clean for the app (with the tests), the library alone, the console and
  the site; `bin/CheckI18nKeys.sh --all` OK; `npm run bundle:ios` and the console's and the site's Vite builds (into `/tmp`: no
  `react-native` in them); `pnpm install --frozen-lockfile`; one `webShot.mjs` run on a throwaway MySQL;
  `bash api/bin/rehearsal.sh` 219 passed, 0 failed (186 s; not recorded into `docs/REHEARSAL.md`: no flow changed).

## [0.0.1] — Task 34: app config before the first store build: `index.ts`, every `eas.json` profile's environment, the guard `require-eas-update.js`, the owner `staronauts-team`, bundle id `com.staronaut.naterenu` (2026-11-20)

Owner, 2026-11-19: every app built the same way (`~/_mycode/_docs/BUILD-SCHEMA.md` §4 and §6, `SYNC-PLAN.md` §16 round 8;
the recipe mojaRunda's task 32, by way of eventDrawMe's tasks 16 and 28, read only). Done while Na Terenu has no EAS project,
no store build and nothing registered at Apple or Google: after the first store build each of these would cost a build (the
`fingerprint` hashes `eas.json`, the `package.json` scripts and the evaluated app config), and the bundle id could never change.
**The bundle id and the Expo owner replace the plan's recommendations** (`hr.naterenu.app`, a personal Expo account):
`docs/PLAN.md` §1.2, the new §8 decision 13, §9 question 20 and §10 step 14 say what was decided, when and why. No database
change (still version 20), nothing for the console. Nothing created on expo.dev, built, submitted, published, deployed or
committed; `naTerenu_code` only read (the local API for the page checks).

### Changed
- **Bundle id `com.staronaut.naterenu`** (`.dev`, `.code`; the Android package the same string; it was `hr.naterenu.app`):
  `app/src/naTerenuApp/app.config.js` `baseId`, `appLinks.js` (the universal links' ids for `/k/*` and `/p/*`),
  `utils/getTheApp.ts` (the Play link), the site's `vite.config.ts` (its `.well-known` files for `/invite/*`) and the API's
  `api/src/configs/hosts.ts` `APP_IDS` (a constant no route reads yet). The domains (`naterenu.hr`, still to be checked), the
  URL scheme `naterenu` and the EAS slugs (`naterenu-app-dev`, `naterenu-app`) did not change. **The next cable build is a
  separate app on the phone**: delete the old Na Terenu Code first (`UPUTE.md` §6 *Zadatak 34*, `ORDERTODO.md` › 35).
- **The owner `staronauts-team`**: `app.json` `"owner"` and both `EAS_PROJECTS` rows (`owner: null` before, = whatever
  account eas-cli was signed in to); `app.config.js` throws when the two differ, and always sets `owner` now.
- **The entry point is `index.ts`** (`registerRootComponent(App)`, as weAndMe's and eventDrawMe's): `"main"` was
  `node_modules/expo/AppEntry.js`. `metro.config.js`'s web fix had that path written in five places (and Metro's old port
  8081 in one); it now reads `main` from `package.json` and names 8095.
- **`eas.json`: an explicit `"environment"` on every profile** -- `coding` `development`, `development` and `production` both
  `production`, which is what eas-cli 23.2.0 picks (`resolveSuggestedEnvironmentForBuildProfileConfiguration`: a store
  profile = production, a dev client = development). **`submit.<profile>.ios` is `{}`**: its empty `appleId`, `ascAppId` and
  `appleTeamId` made eas-cli refuse the whole file ("is not allowed to be empty"), so the first `eas build` would have
  stopped at once; eas-cli's own `@expo/eas-json` reader now accepts every build and submit profile.
- **The update scripts** are every public app's: `npm run sync-version && node scripts/require-eas-update.js <env> &&
  EXPO_PUBLIC_APP_ENV=<env> eas update --channel <env> --environment production --platform all --clear-cache --input-dir
  dist-update --message`. **The message is last**: `npm run update:dev -- "text"` (also `-- "text" --rollout-percentage 20`);
  it was `-- -m "…"`. `update:dev` passed `--environment development`, which no store build used. `sync-version` first, so
  the guard prints the version `app.json` really holds. `--clear-cache` and `--input-dir dist-update` stay (Metro's cache
  can keep another profile's API host; `expo export` empties its output folder first, and the default `dist/` is the web
  build's). `--platform all` added, as the other apps have it.
- **The guard `scripts/require-eas-update.js`** (the shared name) replaces `scripts/requireOtaProject.js` (task 28) and keeps
  the checks of both: the variant as the argument (exit 2 without one); the config read through `expo/config` as eas-cli
  reads it (requireOtaProject.js called `app.config.js` with `app.json` by hand); a project id; `updates.enabled` with a URL;
  **new**: the URL must be THAT project's (`https://u.expo.dev/<projectId>`), the runtime the `fingerprint`, and an owner
  named. It prints the bundle id, `@<owner>/<slug>`, the URL, the runtime and the version the update will carry. Tried: the
  real config stops dev and prod (exit 1), no argument exits 2, a throwaway copy with a made-up dev id passes (exit 0) while
  prod still stops, a mismatched owner stops in `app.config.js`; `npm run update:dev -- "…"` stops at the guard.
- **`app/src/library` `peerDependencies`**: expo 57.0.31 → 57.0.33, expo-constants 57.0.22 → 57.0.24 (the app's; the
  library's `pnpm-lock.yaml` changed with them, as pnpm installs peers there). The app's Expo packages were already on the
  newest SDK 57 patch and equal to weAndMe's (expo 57.0.33, expo-updates 57.0.28, expo-constants 57.0.24;
  `npx expo install --check` clean): unchanged.
- **The fingerprint changes** for every variant (dev iOS `f41f9d63…` → `8df08e15…`; the sources that moved: `eas.json`,
  `expoConfig`, `packageJson:scripts`). No store build or update exists, so nothing is cut off.

### Added
- `app/src/naTerenuApp/index.ts`; `api/src/configs/hosts.spec.ts`: **the five copies of the bundle id agree** (`APP_IDS`,
  `app.config.js` `baseId` and its suffixes, `appLinks.js`, the Play link, the site's `vite.config.ts`) and none names the old
  one (read as text; with the old `vite.config.ts` put back it fails).

### Checked
- `npx expo config --type public` per variant: `com.staronaut.naterenu.code` / `.dev` / `com.staronaut.naterenu` on iOS and
  Android, owner `staronauts-team`, the slugs, updates off, no project id; dev and prod claim `app.dev.naterenu.hr` /
  `app.naterenu.hr` for `/k/` and `/p/`.
- `expo export` for iOS (1245 modules), Android (1243) and web (721) bundles from `index.ts` (output in `/tmp`); the web export
  for coding, development and production each ran `scripts/postWebExport.js`, whose `.well-known` files name the new ids, and
  no bundle holds the old one. The Metro dev server on 8095 serves `index.ts.bundle` for iOS, Android and web, and
  `/?platform=web` through the web fix.
- The coding web build (served from `/tmp` like Apache) in headless Chrome against the local API: `/k/nk-primjer/upis` opens
  NK Primjer's form signed out; `/p/ABCDE-23456` signed out goes to sign-in at `/prijava` with the claim kept under it (as
  `e2eTask06.sh` expects). The site's coding build: `/invite/<made-up token>` shows the invalid-link card (noindex), its
  `.well-known` file names `com.staronaut.naterenu.code`; its dev and prod builds the `.dev` and bare ids.
- `npm run typecheck` (the app, the site) and the library's `tsc` are clean; `pnpm test` in `api/`: 70 suites, 1010 tests
  passed (the DB specs on their throwaway MySQLs); `bash api/bin/rehearsal.sh`: 219 passed, 0 failed (not recorded into
  `docs/REHEARSAL.md`: no flow changed).

## [0.0.1] — Task 33: API tests as weAndMe's: the throwaway MySQL in `pnpm test` (every DB spec on it), `test:platform`, no proc left inside its transaction (2026-11-20)

Owner, 2026-11-19: every app built the same way under the hood, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16,
round 8; weAndMe's task 31, eventDrawMe's task 21, myMails' task 03, read only). **Two procedures fixed (load them:
`saveProceduresInDB.sh`), tests and docs; no route, no table, no transform** (still DB version 20); nothing for the app, the
console or the site. Nothing deployed or committed; `naTerenu_code` not touched (every database of the task was a throwaway
MySQL in `/tmp`; `ORDERTODO.md` › *Waiting for you*, 34).

### Added
- **The throwaway MySQL** (`api/src/common/testing/throwawayMysql.helperspec.ts`, weAndMe's file with Na Terenu's names and
  five marked additions): `mysqld --initialize-insecure` in `/tmp` as the current user, a socket only, the schema, the seed,
  the treasury's types and every proc through one mysql client; Na Terenu adds the time-zone tables (the procs' `CONVERT_TZ(…,
  'Europe/Zagreb')`), utf8mb4_unicode_ci and no binary log, `{ demo: true }` (**the demo by `bin/seedDemo.sh` itself**, over the
  socket as a user of its own, with a field key made for that server), `connectOptions`, and **one build per run, a clone per
  spec**: jest's new globalSetup / globalTeardown give the run a directory, the first spec builds the template there once
  under a lock, each spec starts its own mysqld on an APFS clone of it (0.8 s against 13 s), and it all goes at the end.
  Measured on this Mac: fifteen specs building their own server at once took 2:55 and two ran out of time; with the
  template the whole `pnpm test` is ~1.5 min. `describeWithMysql()` skips a suite **and says why in its title** without a
  mysqld or with `DB_TESTS=0`, and gives a DB suite 2 minutes a test. `throwawayMysql.spec.ts` (weAndMe's) covers the file joining.
  **Compared with `bin/rehearsal.sh`**: the same way to start a server (initialize into a temp dir, `--no-defaults`, the time
  zones, utf8mb4_unicode_ci, the demo by `seedDemo.sh`), no shared code -- the rehearsal rehearses the bin/ scripts a server runs
  (createDBAndUser, createTablesInDB, saveProceduresInDB, one client per file) with a user and password over TCP, which the
  API from `dist/` needs; a spec wants a socket, no port and seconds. The rehearsal is unchanged.
- **`npm run test:platform`** (`api/test/platformAgainstDb.mjs`, weAndMe's task 31 as myMails' task 03 ran it): its own MySQL
  (127.0.0.1, a free port) and the API from `dist/` on the code profile, **every key of `api/.env` exported empty first**, then
  the throwaway database's, random secrets and field key, `MAIL_SEND=0` with no SMTP login, `PUSH_SEND=0`, `JOBS=0`, no AWS key.
  133 checks: `/health`'s six fields, `/check` and `/check/health` (503 with the timer off), the version gate (428 4035), sign-up
  refused without consents, the person made, verify (the POST and the API's GET page), sign-in on two phones (no club in the
  token), `/check/token`, the sessions, renewal (same session), sign-out and the socket (refused signed out and with no token),
  a reset (every session ends, the old link and password refused), **a guardian's invitation claimed** (the mother adds Luka,
  invites the father's new address: the page, the sign-up on the link, spent; the grandmother's account confirms as pratnja;
  only the token's SHA-256 stored, no token in a mail log row), **the erase** (the deletion request, 403 for a user, 46901 /
  46902 / 115658 / 115644 / 115643, the export first, the counts, the tombstone, his rows gone, Luka kept with the mother, the
  erased token, sign-in and socket refused, the audit rows), Swagger, every mail Sent 2, no push, no password or token in the
  API's output or `api/logs/` outside the code profile's "not sent" links line, nothing UNHANDLED, no proc error, the temp
  directory gone. **It stops at its first mail unless MailLog says suppressed**: tried once from a throwaway copy with sending
  on against 127.0.0.1:9 -- it stopped there (Sent 0, connection refused), nothing left the machine. Left out of weAndMe's:
  modules, households, store billing, a plan by hand, the admin dashboard, the row counts and checksums (the database is
  thrown away).
- **No procedure leaves its transaction open** (`common/database/procTransactions.spec.ts`, myMails' task 03 static spec): every
  file of `mysql/proc/`, from START TRANSACTION to the COMMIT that ends it, every `LEAVE <the proc's label>` has a ROLLBACK or
  COMMIT in its own branch. Refined for Na Terenu's 143 procs with a transaction: a loop's `LEAVE myloop` does not count, a
  `CASE … WHEN … THEN 117104 … ELSE … END` expression opens no branch (and no proc may use a CASE statement, held there), a
  ROLLBACK on the LEAVE's own line counts, `'leave'` as a value is no LEAVE. `procTransactions.db.spec.ts` proves it on a real
  MySQL with a probe (a write on connection A outside a transaction, read from B): it **failed on the old procs** and passes now.

### Fixed
- **`UserSendVerification` and `UserVerifyEmailToken` roll back when they refuse** (102701 / 102702, 102501 / 102502; the public
  `POST /user/sendverification`, `POST /user/verifyemail`, `GET /user/verifyemail/:uuid`): they LEAVEd with the transaction open,
  so the pooled connection went back to the API inside it -- the next request on it ran with autocommit off, and an
  already-verified account's token row stayed locked FOR UPDATE. The same two myMails' task 03 found; **weAndMe's copies still
  have it** (read only here: said in *Waiting for you*, 34).
- **`chat.db.spec.ts` makes its own 40 accounts** inside its rolled-back transaction: it borrowed "free" accounts that e2e runs
  had left in `naTerenu_code` and failed on a fresh database.

### Changed
- **The 15 `*.db.spec.ts` run in every `pnpm test`**, each on a throwaway MySQL with the demo, instead of `naTerenu_code` behind
  a `…_DB_SPEC=1` flag (the flags are gone; `…_DB_SEED=n` still repeats a random run). Fourteen passed on a fresh demo as they
  were; none reads `.env` any more.
- **`bin/seedDemoOibs.js`, `seedDemoClaimCode.js`, `seedDemoChat.js`**: `SEED_FROM_SRC=1` loads the API's helpers from `src/`
  through ts-node (no build); without it they read `dist/` as before (the laptop, the rehearsal).
- **`test:e2e` is gone** with `test/app.e2e-spec.ts` and `test/jest-e2e.json`: Nest's starter cut down to "GET /check answers
  200" against the code profile's database, which `test:platform` covers (and a plain `npx tsc --noEmit` no longer stops on it).
- **Docs**: `api/CLAUDE.md` has a new "Tests" section (the four kinds and which is for what, the throwaway MySQL, a new DB
  spec, what `test:platform` overrides, "an exported environment variable wins over `.env`", the transaction rule, lint), the
  Commands without the flags, the rule in "Rules that hold everywhere", the layout; `api/ORDERTODO.md` runs `test:platform` in
  the checks before every deploy; the root `ORDERTODO.md` §3, the runbook's §5 laptop line (`pnpm test` and `test:platform`
  before the archives), *Waiting for you*, 34.

### Checks
`pnpm test` (69 suites, 1005 tests, 0 failed, 0 skipped: every DB spec on its throwaway MySQL; ~93 s); with `TEST_MYSQLD=/nowhere`
and with `DB_TESTS=0` the DB suites skip and name why; `npm run build && npm run test:platform` (133 passed, 0 failed, ~20 s,
twice); `npx tsc --noEmit` with and without the specs; `npx eslint` on the new files (clean; the DB specs keep 18 older
findings); `RECORD=1 bash bin/rehearsal.sh` (219 passed, 0 failed, 159 s). No throwaway mysqld or `/tmp` directory left behind.

## [0.0.1] — Task 32: API security as weAndMe's: the socket's sign-in, no secret in a log, config key kinds, the password before grants of money or sensitive data, the Croatian error texts (2026-11-20)

Owner, 2026-11-19: every app built the same way under the hood, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16,
round 8; weAndMe's tasks 25 and 37, eventDrawMe's task 20, tempoLab's `configKeys.ts`, read only); on staff grants: "same
thing ask for pass". **Deploy the API first; the console goes with it** (its buttons send the password where the API now
asks for it: an older console still works, its buttons ask for the password after the first 46901). No proc, no table, no
transform (still DB version 20). The phone app's code is unchanged; its `HR.json` has six corrected error texts (it ships
with the next build: nothing is released). Nothing deployed or committed; `naTerenu_code` not touched (the e2e runs below
used a throwaway MySQL on port 3394; the API was started once against `naTerenu_code`, read only, for a socket check with a
minted token).

### Security
- **The socket signs in as strictly as HTTP** (`common/realtime/realtime.gateway.ts`, weAndMe's handshake from tempoLab): the
  token from `auth.token` or an `Authorization: Bearer` header, **never `?token=`** (a URL lands in Apache's log); an erased
  account (`ErasedAccountsRegistry`) and a signed-out session (`SessionDenylistService`) are refused. The club and
  conversation rooms are kept. Every client already sent `auth.token` (the library's `RealtimeProvider`: the app, its web
  build, the console, the site); nothing built a `?token=` URL. New `realtime.gateway.spec.ts` (14 tests: the handshake both
  ways, the real denylist, the club and conversation rooms). `bin/socketCheck.js` speaks Socket.IO over Node's own
  WebSocket: the rehearsal now checks from outside that `auth.token` is let in and `?token=`, no token, a signed-out
  session and an erased account are refused.
- **No link's secret in a log** (the slip `/u/<token>`, invitations `/invite/<token>`, claim codes `/p/<code>`, the reset and
  verify UUIDs):
  - the exception filter's UNHANDLED line **and the error answer's `path`** go through `redactLocationParams` (weAndMe's);
  - **the framework's own messages that quote the request** (found here, not in weAndMe): a body that is not JSON was logged
    and answered AS TYPED (Node's JSON.parse quotes it: the local log held `"{"GroupIDs":[,]}" is not valid JSON`, so a
    sign-in with a typo would have logged its password), and Nest's `Cannot GET <url>` named a token: `redactErrorText`
    turns the first into a fixed sentence and cuts the URL in the second;
  - the access log also cuts `?code=` and `?password=` (weAndMe's); the maintenance refusal's line is redacted; the refresh
    route's "no cookie" line logs the signed cookies' names, not their values;
  - **Apache's access log** (`api/docs/RUNBOOK-environments.md` §4, not carried out yet): `%U` instead of `%r` (no query
    string), no Referer, and the secret paths (site and API) not logged at all; a check added to round 4. What may remain is
    mod_proxy's error line naming a path when the API fails mid-request (said there);
  - checked and already safe: the mail log strips linked and bare tokens (`mailLog.ts` = `MailLogAdd`); a claim code, a reset
    and a step-up go in a body; the database keeps only hashes of tokens and codes; OIBs, chat texts and the treasury's
    partners are decrypted only into an allowed caller's answer, and medical / criminal-record data are dates and "clear"
    only. New `startEnd.middleware.spec.ts`, `httpException.filter.spec.ts`, one case in `runtime.spec.ts`.
- **The password before grants of money or sensitive data** (`@RequireReauth`, 46901 / 46902 / 46903): our admin's
  `POST /clubs/admin` (a club and its first president), `POST /clubs/admin/requests/:id/approve`, `PUT /clubs/admin/:id/status`
  (every switch) and `PUT /clubs/admin/:id/plan`; the treasurer's and the secretary's role on both invite routes (as the
  president's already was: `STEP_UP_ROLES`, `givesStepUpRole`, refusals audited as `club.role-invite`); naming the
  safeguarding contact (`PUT /clubs/:id/safeguarding`, `club.safeguarding`). Left without it, each with its reason in
  `api/CLAUDE.md` "The step-up": a coach's and a team manager's role and groups, removing a role (a president's still asks),
  revoking an invitation, refusing a request, the contract record, the RNO register, the president's own "go active", claim
  invitations, the club's other switches, the fee plans. New `clubs/grantsStepUp.spec.ts` holds both lists and fails on a
  write of our admin's club console that is in neither.
- **Config key kinds** (`audit/configKeys.ts`, tempoLab's mechanism as weAndMe's): `needsStepUp()` decides `PUT /admin/config`'s
  password, trimmed first (a padded floor key skipped it in weAndMe). Na Terenu's keys need only `version` / `date` / `url` /
  `instant`: no `flag` / `count` / `usd` key (the switches are `PUT /admin/flags`).

### Changed
- **Croatian error texts** (tempoLab's fixes, weAndMe's task 37): 100901, 102501, 102502, 102601, 102701, 102702 in the API's
  registry and the app's `HR.json` ("već", "s tim e-mailom", the full stop). 101003 is not a Na Terenu code. A spec holds
  the six and finds no "vec" in either file.
- **The console**: the create form, the status and plan buttons, "Aktiviraj klub" (our admin's), "Odobri zahtjev", the
  treasurer's and secretary's invitations and role changes, and the safeguarding contact's "Spremi" ask for the password
  (ActionButton `reauth`) and send the proof; new texts (hr, en) say what each role opens. `roleNeedsPassword` in the
  library's `clubsService.ts`; the services' calls take the proof; the audit table knows `club.safeguarding`.
- **The rehearsal** (`api/bin/rehearsal.sh`, `docs/REHEARSAL.md`): the approval, the secretary, the treasurer and the
  safeguarding contact first refused without the password, then given with it; the coach's invitation needs none; the
  socket's sign-in (R0) and the erased account's socket (R22). **219 passed, 0 failed** (207 before).
- **The e2e scripts**: 40 of them send the password where the API now asks (`"Password":"$PW"` in the body: 46 club
  creations, 69 treasurer / secretary invitations, 12 status switches, 3 plans, 5 approvals, 5 safeguarding contacts);
  `e2eTask03.sh` (70 checks) and `e2eTask07.sh` (100) check the new refusals; `e2eTask07ui.sh` types the password at the
  approval and the safeguarding contact. Run on a throwaway MySQL: 03 70/70, 07 100/100, 18 118/118, 02 195/196 (the one
  left looks for the DPA's file in `api/uploads/`, which the throwaway run keeps elsewhere on purpose). The UI scripts were
  not run.
- `docs/PLAN.md` §2.5 and §5.1, `api/CLAUDE.md` (the realtime rule, the secrets-in-logs rule, the step-up rule and its
  lists), `UPUTE.md` §6 (Zadatak 32), `HRCHANGES.md`.

### Checks
`pnpm test` (51 suites, 896 tests passed, the new specs included; the 15 DB suites skipped as always), `bash bin/CheckErrorCodes.sh`, `npx tsc
--noEmit -p tsconfig.build.json`, the console's `npm run typecheck` and `npm run build:dev` (no react-native in the
bundle, `.htaccess` there), the library's `tsc`, `bin/CheckI18nKeys.sh --all`, `RECORD=1 bash bin/rehearsal.sh`.

## [0.0.1] — Task 31: the API's scripts and the first deploy's prep as weAndMe's: shebangs, drop lists, script fixes, the pm2 name, the VersionDB seed (2026-11-20)

Owner, 2026-11-19: every app built the same way under the hood, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16,
round 8; weAndMe's tasks 30 and 34, eventDrawMe's task 22, read only). **Scripts, seed and docs only: no route, no proc, no
transform** (still DB version 20); nothing for the app, the console or the site. Nothing deployed or committed;
`naTerenu_code` not touched (one read: it already holds VersionDB 1–20; `ORDERTODO.md` › *Waiting for you*, 32).

### Changed
- **Shebangs**: the 16 scripts in `api/bin/` that began `#/bin/bash` (no `!`) now begin `#!/bin/bash`; `bash -n` passes on
  every `api/bin/*.sh`.
- **The drop lists through a temp file**, weAndMe's form in both scripts: `createTablesInDB.sh` (it had a temp file already;
  now `mktemp || exit 1` and one condition) and `saveProceduresInDB.sh` (now with the `trap`, so the temp file goes on any
  exit). `mysql/db/dropAllTables.sql` / `dropAllProcedures.sql` are replaced only when the `CALL` answered and listed
  something: a failed `CALL` (a wrong password) or an empty schema leaves them as they were.
- **The scripts fail loudly** (weAndMe's task 34, from myTasks; none of it was in Na Terenu's port yet):
  - `saveProceduresInDB.sh` names every proc file that fails, counts them, and exits 1 (it ended 0 with a proc missing);
  - `createTablesInDB.sh` exits 1 when the seed fails, and also when Na Terenu's `treasuryTypes.sql` or the demo seed
    (`seedDemo.sh`) does;
  - `importInDBFromFile.sh` refuses a missing file, and with `pipefail` a transform that stops half-way ends "FAILED",
    exit 1, instead of "done".
- **`bin/CheckErrorCodes.sh` also reads the codes raised in code**: `new HttpException('NNNNN'`, any `*Exception(…, 'NNNNN')`,
  a refusal helper's `return 'NNNNN'`, the throttler's `errorMessage: 'NNNNN'`, and a helper proc's `SET _Code = NNNNN`
  (weAndMe's check after its tasks 30 and 37). 631 → 713 raised codes; **none was missing** from the registry or from
  `HR.json` / `EN.json`, so no text was added. A made-up thrown code fails the check.
- **The dev pm2 process is `naTerenuApiDev`** (was `naTerenuApi`), as every app's: `api/bin/basicExports.sh`,
  `api/bin/ensureSecrets.sh`, `api/bin/uptimeCheck.sh` (its fallback), `configEnv.dev.ts` (a comment), `api/ORDERTODO.md`,
  `api/docs/RUNBOOK-environments.md` (the table, the round check's `grep`, its line), `docs/GO-LIVE.md` (B1, B6 name both
  processes), `docs/PLAN.md` §1.2 and the root `CLAUDE.md`'s "Names". The deploy scripts take `PM2_NAME` from
  `basicExports.sh`. Nothing was ever deployed under the old name.
- **`~/_mycode/_docs/PORTS.txt`, Na Terenu's lines only**: built (API, console, site, app, web build: tasks 02–06, 2026-11-11
  and 12), not deployed, `naTerenuApiDev` / `naTerenuApiProd`; no longer "reserved, not built".
- **One VersionDB seed form for every app** (eventDrawMe's task 22): `mysql/defaultData/exportDefaultData.sql` seeds
  `VALUES (1), (2), …, (20)` (was `(20)`), so a fresh database holds the rows a migrated one does. **`bin/tagVersion.sh` is
  eventDrawMe's** (only `NAME` differs, plus Na Terenu's own-repository check): it reads the seed's highest row, refuses a
  seed that is not 1 to N, and takes its version files from `bin/syncVersion.js`'s `targets`. `import.spec.ts` holds the
  seed to 1 to N too (the script needs git). The form is written down in `mysql/transform/README.md`, `api/CLAUDE.md` and the
  root `ORDERTODO.md` §9.

### Checked
- `pnpm test` (47 suites, 860 tests); `bash -n` on every changed script; a grep finds no `#/bin/bash` in `api/` and no
  dev process named `naTerenuApi`.
- On a throwaway MySQL (port 3396, deleted after), with a copy of `api/bin` + `api/mysql` and a database and user that
  exist only there, 42 checks: a wrong password exits 1 from both scripts and leaves both drop lists as they were, before
  and after they held the database's lists, and leaves no temp file; procs first, then tables (the rehearsal's order) leaves
  them alone; a second run writes them from the database; VersionDB = 1–20 and `VersionDBGet` 20; a broken proc file is named
  and counted; a broken seed / treasury types stop the script; the import refuses a missing file, ends FAILED half-way, and
  `ver19_to_ver20.sql` on the fresh schema adds no second row 20. The real tree's drop lists were untouched.
- `bin/tagVersion.sh --check` refuses here ("No repository of its own yet"). In a copy with a stub `git` answering as a
  clean committed tree it passes on the new seed, and refuses `(20)` alone, a missing row, a top of 19 or 21, and a version
  file out of step.
- `bash bin/rehearsal.sh`: 207 passed, 0 failed (its second `saveProceduresInDB.sh`, which now fails on any proc, loaded
  all 524; `dropAllProcedures.sql` written back byte for byte the same).

## [0.0.1] — Task 30: the API's platform files from weAndMe: the version at runtime, the validation pipe, `API_PORT`, `configEnv.spec`, `dotenv`, a public `/health` (2026-11-20)

Owner, 2026-11-19: every app built the same way under the hood, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16,
round 8; weAndMe's tasks 30, 34 and 37, read only). **API only: deploy the API; no app, console or site update.** One new
procedure (`VersionDBGet`), no transform: still DB version 20. Nothing deployed or committed; `naTerenu_code` not touched
(`ORDERTODO.md` › *Waiting for you*, 31: `saveProceduresInDB.sh` loads the new proc).

### Added
- **`GET /api/v1/health`** (`src/modules/core/health/`, weAndMe's): public, always 200 while the process answers, open in
  maintenance (`MaintenanceGuard.ALWAYS_OPEN`): `{ ok, config, version, db, schema, time }` -- `db` = `CALL VersionDBGet()`
  answered within 3 s, `schema` = VersionDB. Never a user, a club, a count or a secret. `/check` and `/check/health` (task 27,
  the uptime check) stay as they are. New proc `mysql/proc/Default/VersionDBGet.sql` (and its line in
  `mysql/db/dropAllProcedures.sql`); the pool's `connectTimeout` is 5 s (mysql2's default was 10 s), as weAndMe's.
- **`src/_globals/validationPipe.ts`**: the global pipe in its own file (it was inline in `globals.controller.ts`), weAndMe's:
  an unknown property is 4041 at any depth, any other failure the DTO's own code at any depth (the first, depth first),
  always 406. Na Terenu's inline pipe already walked every level, so no answer changes. **`validationPipe.spec.ts`**: five
  levels of test DTOs (codes 9990x) and a real one (an offline attendance batch: a stray key in a tap = 4041, a bad tap = 42136).
- **`src/configs/configEnv.spec.ts`**, weAndMe's with Na Terenu's keys: the ports 5190 / 5191 / 5192 (and hosts.ts
  `LOCAL.api` = the code profile's), `API_PORT`, loopback on the server, the profile picked by `NODE_ENV`, the docs never
  open on a server (`docsAccess`, out of `enableSwagger`; same behaviour), every credential and `FIELD_ENCRYPTION_KEY` from
  the environment and no literal in the source, no mail from the laptop without `MAIL_SEND`, no S3 delete by default; and
  **`.env.example` names every variable `src/` reads** (`process.env.X` and fieldCrypto's `env.X`), secrets empty,
  `FIELD_ENCRYPTION_KEY` as a name only.
- **`API_PORT`** (`configEnv.code.ts`): moves only the code profile's port (unset or empty = 5190), for a second local API
  beside the first. `bin/rehearsal.sh` already called its port `API_PORT` (a fixed 5190): it now takes the variable and
  passes it to its API; `bin/withLocalServers.sh` takes it too (the e2eTask scripts and the front ends still call 5190).
  In `.env.example` with `DAILY_JOB_TODAY` and `DAILY_JOB`, which the spec found missing.
- `bin/rehearsal.sh` R0: `/health` (the six fields, the version, DB 20), the Swagger document's version, and maintenance ON
  for a moment (`/health` still answers, an ordinary route 503, OFF again): 201 → 207 checks.

### Changed
- **The version is read at runtime, not written into the code**: Swagger and `/health` read `api/package.json` through
  `apiPackageVersion()` (one folder up from `_globals/`, then two: `<home>/running/package.json` on the server, `api/package.json`
  from `dist/` and in jest). **`bin/syncVersion.js` lost `codeTargets`** and no longer touches `globals.controller.ts`; it
  writes only the five `"version"` fields (`bin/tagVersion.sh` never relied on it). Checked: from `dist/`, and from an
  archive unpacked the way `prepareThatVersion.sh` does it with a decoy `package.json` in the home; `node bin/syncVersion.js`
  changes no file, and on a copy with 9.9.9 it still sets all five.
- **`dotenv` 17.4.1 declared** in `api/package.json` (`pnpm add --save-exact`: `src/loadEnv.ts` imports it; it resolved
  only through `@nestjs/config`'s copy). pnpm pruned 26 packages that were not in the lockfile.
- `bin/CheckErrorCodes.sh` leaves `*.spec.ts` out of the DTO scan (as weAndMe's): the spec's test-only 9990x are no one's.
- Docs: `api/CLAUDE.md` (Swagger's version, `.env`, `API_PORT`, the layout, the pilot section), `api/ORDERTODO.md` and the
  runbook's round check (`curl …/health` after a deploy), `docs/REHEARSAL.md` (R0's hand step 2: `/health`; `API_PORT`),
  root `ORDERTODO.md` (step 3's rehearsal line; *Waiting for you*, 31), `UPUTE.md` (the rehearsal beside a running API, a
  `/health` line in *Pomoćne naredbe*).

## [0.0.1] — Task 29: the release documents and the agenda as weAndMe's (2026-11-20)

Owner, 2026-11-19: every app built the same way under the hood, weAndMe the reference (`~/_mycode/_docs/SYNC-PLAN.md` §16,
round 8; the agenda is `BUILD-SCHEMA.md` §3). Docs only: no code path changed (two comments and the OTA gate's refusal text
point at the new files), nothing released, deployed, committed or `git init`'d, no version bump, no DB change.
`bash api/bin/rehearsal.sh` after the edits: 201 passed, 0 failed.

### Added
- **`ORDERTODO.md` in the agenda's order**: 1 the version, 2 what changed (the table of the files `/changes` fills:
  `CHANGELOG.md`, `HRCHANGES.md`, `app/src/naTerenuApp/assets/changelog.json`, `app/src/naTerenuSrv/assets/changelog.json`;
  the first `/changes` rewrites the stale `0.0.1` entries of 2026-11-11), 3 the checks (the app's typecheck / iOS bundle / web
  build, the console's and the site's `build:dev`, `app/bin` checks, `pnpm test`, `CheckErrorCodes`, `CheckS3UrlColumns`,
  `CheckEraseCoverage`, `CheckDataRights --db`, `CheckDbTimezones`, `CheckSensitiveProcs`, `CheckMemberResponses` through
  `withLocalServers.sh`, the rehearsal), 4 a build check without the phone, 5 the local DB migrated in place and never
  rebuilt, 6 the server (API first, then the console, the site and the web app), 7 the phone (cable / A / B), 8 the phone
  checks (`UPUTE.md` §6), 9 git ("later": `git init` first, then `HI:` and `bin/tagVersion.sh`); then *A fix over the air*;
  then **"Waiting for you, per task"**: the old list of tasks 02–28, kept as it was (only its three pointers to the old
  runbook changed), with a note that its numbers are its own and which of its items newer rules supersede.
- **`PUBLISHNEWcode.md`** (a new version on your phone, by cable) and **`PUBLISHNEWdev.md`** (A: TestFlight / Play
  internal; B: a fix over the air; C: creating the dev / prod EAS projects, the same 12 steps as before).
- **`UPUTE.md`** (Croatian, weAndMe's shape): once, before every build, the dev build with Metro, the web app, every day
  and when a build fails, **§6 "Što provjeriti na mobitelu"** with "Prije prvog izdanja: cijela aplikacija" (Moje: Početna,
  Moja djeca, Plati, Dolazim / Ne dolazim, Poruke; Klub: the coach's Danas, Evidencija, Grupe, Termini; the board's
  Članovi, Dužnici, Naplati gotovinu, Blagajna, Knjige in the console, Upisi, Ankete, Obveze kluba, Zaštita djece; the
  sign-up form; the web app), every label checked against the HR locale files; when something is wrong; Pomoćne naredbe.

### Changed
- **Root `CLAUDE.md`**: "Where it stands", a short layout (the task-by-task history stays here, in `CHANGELOG.md`), the
  **"What to read for what"** table, the rules (never rebuild `naTerenu_code`, a throwaway MySQL for DB work,
  `withLocalServers.sh` with `PUSH_SEND=0 JOBS=0`, the rehearsal passes; git answers for `~/_mycode` until `git init`)
  and **"Across the repo"** (the version only in `APPVERSION.txt`, `/changes` and `[Unreleased]`, a task's phone checks in
  `UPUTE.md` §6, the rehearsal kept in step, never a bare `eas update` / `eas submit`, every command with its own `cd`).
- **`api/ORDERTODO.md`** in weAndMe's / mojaRunda's shape: the pre-ship checks (`test:platform` joins with task 33), the
  first release at DB 20, the migration ladder `ver1_to_ver2` … `ver19_to_ver20` (17's run twice), the two homes, cron,
  rollback, "never".
- **`HRCHANGES.md`**: the 28 "Neobjavljeno — …" blocks are one `Neobjavljeno — 13.11.2026.` block, every line kept word for
  word and in order (checked by script); the first `/changes` turns it into `Verzija 0.0.1 — …`.
- The over-the-air text, corrected while moving: an update is written `"version": "0.0.1", "update": 1` (the app's NOVOSTI
  reads `update` already), its commit `HI: 0.0.1 update 1`; **the fingerprint hashes the whole `package.json` `scripts`
  block** (checked in `@expo/fingerprint`'s source; the old text named only `ios` / `android`); the EAS projects wait for
  task 34 (`com.staronaut.naterenu`, owner `staronauts-team`).
- `docs/PLAN.md` §1.1 lists the new release documents.
- Pointers to the old runbook fixed: `app/CLAUDE.md`, `docs/GO-LIVE.md`, two comments in `app.config.js`, the comment and
  the refusal message of `scripts/requireOtaProject.js`.

### Removed
- **`PUBLISHNEWVERSION.md`**: its content is in `ORDERTODO.md` (*A fix over the air*) and `PUBLISHNEWdev.md` (B, C).

## [0.0.1] — Task 28: EAS Update (expo-updates), ready for JS fixes without a store build (2026-11-13)

Owner, 2026-11-12: every app that goes through Expo and the stores uses EAS Update, all the same way (busLine 0.4.6,
weAndMe task 24). `expo-updates` is a native module, so it went in **before the first store build: the first store build
of this app will already carry `expo-updates`**, and every store build can later get a fix to JS, translations or images
in minutes. **No EAS project exists yet, so today every variant has updates OFF**; filling in a project's id turns them on
for that environment, with nothing else to edit. Nothing was created on expo.dev, built, uploaded or published; no version
bump, no DB change. Runbook: a new root release runbook › *OTA: EAS Update* (since task 29: `ORDERTODO.md` › *A fix over
the air*, `PUBLISHNEWdev.md` B and C).

### Added
- **`expo-updates` ~57.0.28** in `app/src/naTerenuApp` (`npx expo install`, pnpm).
- **`app.config.js`: the `EAS_PROJECTS` table**, one EAS project per environment -- `dev` (slug `naterenu-app-dev`) and
  `prod` (slug `naterenu-app`), each `{ owner: null, slug, projectId: '' }` until the owner creates it. The project follows
  the bundle id (`hr.naterenu.app` = prod, `.dev` and `.code` = dev); the slug, `owner` (when set) and `extra.eas.projectId`
  follow the table, so a prod variant never takes the dev project. A variant gets `runtimeVersion: { policy: 'fingerprint' }`
  and `updates: { enabled, url: https://u.expo.dev/<its id>, checkAutomatically: ON_ERROR_RECOVERY, fallbackToCacheTimeout: 0 }`
  **only** when its env name is exactly `development` / `dev` / `production` / `prod` AND its id is filled in; `coding`
  (also an unset `EXPO_PUBLIC_APP_ENV`), an unknown name and a store variant without its project get `updates.enabled
  false` and no URL. The comment at the top says how a project is made: `EXPO_PUBLIC_APP_ENV=<env> npx eas init` by the
  owner, then the id into the table by hand (eas-cli 23 cannot write into the dynamic config: it tries `app.json`, sees
  the override and rolls back).
- **`fingerprint.config.js`**: the default sources minus `ExpoConfigVersions`, so a version bump does not start a new
  runtime and cut installed builds off.
- **`hooks/useOtaUpdateCheck.ts`**, mounted in `App.tsx` beside the version gate: checks at launch and on every return to
  the foreground, at most every 30 minutes, downloads in the background; the update starts at the **next cold start**,
  never a reload mid-session. Not in `__DEV__`, not on web (expo-updates' web stub says "enabled"), not when
  `Updates.isEnabled` is false, not in offline mode, not before the persisted offline flag is read
  (`offlineStoreSettled`). A failed check is silent.
- **`npm run update:dev` / `update:prod`**: `scripts/requireOtaProject.js <env>` first -- it resolves `app.config.js` for
  that env and stops (exit 1, eas-cli never started) unless the variant has its project and update URL, and prints the
  version the update will carry -- then `EXPO_PUBLIC_APP_ENV=<env> eas update --channel <env> --environment <env>
  --clear-cache --input-dir dist-update` (Metro's cache must not carry another profile's API; `dist/` is the web build's).
  Without the gate, eas-cli 23.2 with an empty projectId offers to CREATE a project under whatever account it is signed in
  to. `/dist-update` is git-ignored.
- **Settings › Version**: `<version> · <first 8 characters of the update id>` while an update is running, just
  `<version>` for the build's own bundle.
- **The root release runbook** (new; task 29 moved it into `ORDERTODO.md` and `PUBLISHNEWdev.md`): what may go OTA and what needs a store build, the version is NOT bumped
  (APPVERSION.txt is one version for everything and the app reads it from the bundle's `app.json`), the API first,
  `update:dev` then `update:prod`, never a bare `eas update` nor `eas update:configure`, rollback, rollout percentage, the
  fingerprint check before the first update, a clean install first; and **"When the dev / prod EAS project is created"**.

### Changed
- `eas.json`: `channel` `development` / `production` on the two store profiles.
- `package.json`: `submit:dev:*` / `submit:prod:*` set `EXPO_PUBLIC_APP_ENV` (`eas submit` reads the shell's env, not the
  profile's: bare, it would resolve the dev project).
- `app.json`: the empty `extra.eas` is gone -- `EAS_PROJECTS` is the one place for the id.
- `services/pushNotifications.ts`: the projectId comment points at `EAS_PROJECTS`; `||` so an empty id falls back to
  `Constants.easConfig`.
- **Eight Expo packages one patch up** (`npx expo install --fix`: expo 57.0.33, expo-build-properties, -constants,
  -dev-client, -image-manipulator, -image-picker, -sharing, -splash-screen): `expo-doctor` failed on them (and on the
  duplicate `expo-constants` they caused) before this task. A clean `pnpm install --frozen-lockfile` afterwards.
- **The privacy policy draft** (the site's `web.privacy`, hr and en): its Expo entry says Expo also delivers the app's
  updates and receives the IP address, a random installation id, the app's version details and, if an update fails to
  start, its error message (busLine's wording); the transfers paragraph names the updates too. **Its version stays
  2026-11-11**, both `legalVersions.ts` say why: the drafts keep their date until the lawyer's text (task 04's rule), and a
  bump would ask every account to accept a draft again. The cookie notice (2026-11-13 already) lists the phone's update
  files and `expo.eas-client-id` / `eas-client-id`.
- `ORDERTODO.md` §7 step 1 (the two projects, the id by hand) and §30; `docs/GO-LIVE.md` row 14; `app/CLAUDE.md`.

### Checks
- `npm run typecheck`, `npx expo-doctor` 21/21, `npm run bundle:ios`, `npm run build:web`, `bin/CheckI18nKeys.sh --all`,
  `bin/CheckLegalVersions.sh`, the API's legal jest; `e2eTask06.sh` (the web build, 35/35) and `e2eTask04.sh` (the site,
  54/54) through `withLocalServers.sh`.
- Ids empty: `expo config` for coding / development / dev / production / prod / unset / an unknown name -- updates off, no
  URL, projectId ''; `prebuild:dev`, `prebuild:prod`, `prebuild:code` (`--no-install`) -- `EXUpdatesEnabled false`, no
  `EXUpdatesURL`, no runtime version, no file naming `u.expo.dev`; `update:dev` / `update:prod` exit 1 in the gate.
- A fake dev id put in for the check and reverted: `prebuild:dev` writes `EXUpdatesURL`, `file:fingerprint` and
  `ERROR_RECOVERY_ONLY` in `Expo.plist` and the same Android meta-data; `prebuild:prod` still none (no fake id anywhere in
  its folders). `runtimeversion:resolve` (development): iOS `14740fb3…` and Android `1e139909…` twice, the same after a
  version-only bump (0.0.2, build 7) and with another variant's native folders on disk; without `fingerprint.config.js`
  the bump changes it.
- The native folders are left on `prebuild:code` (without `pod install`: the disk is tight, and `npm run ios` prebuilds
  with pods anyway).

## [0.0.1] — Task 27: Pilot readiness (2026-11-13)

**The first version (PLAN Phase 1, tasks 02–27) is built and not deployed.** No DB version change.

### Added
- **The rehearsal, `api/bin/rehearsal.sh`**: PLAN §3 and §4 walked as ONE story through the API -- a new club "NK Proba" from its request
  (the RNO lookup, our admin's approval with the signed DPA) through the tax profile, club data and the IBAN behind the step-up, the board
  and the safeguarding contact, the season / groups / coaches, the members' Excel (dry run, apply, again = nothing), the check before
  parents hear of it and "go active", the mailed claim (the mother, a new account), the father's in-app claim, the grandmother as pratnja,
  a printed letter's code, the sign-up form with consents and a revoked one, a fee plan with a sibling discount, the charge run and the
  slips (mailed to the payers only; the PDF417 read back by macOS's reader), a camt.053 matched with no click, a grant, cash with its
  confirmation, reminders with their stops (a pause, a statement older than 10 days), a week of trainings with RSVP (the grandmother may),
  a cancellation and its alerts, attendance in two taps sent twice, the chat's safeguarding rules (pratnja none, no private chat with a
  minor, the three-way, encrypted texts, a report, the 90-day copy, no back door), an important announcement and "seen by", a medical exam
  and the sensitive-data log ("Tko je gledao"), a coach's warnings, a criminal-record check behind the step-up, a ban that takes a coach out
  of U9 and its chat in the same call, the treasury and both books ("NACRT"), a poll answered once and a decision never edited, Obveze,
  Home in one call, a user's export and erase, the club's ZIP -- **R0–R24, 201 checks**, then the contact-details check and the table-list
  check on the same fresh database. It runs on **its own throwaway MySQL** (`mysqld --initialize-insecure`, port 3399, a fresh
  `naTerenu_code` with the demo seed; the local database and `api/uploads/` are not touched), the API from `dist/` on 5190 with `JOBS=0`,
  mail only logged; every job is run by hand when the story needs it; `RECORD=1` writes the results into `docs/REHEARSAL.md`.
- **`docs/REHEARSAL.md`**: how to run it, what only a hand run can show, and **"Proba s upravom kluba"** -- the same R0–R24 as a Croatian
  script for the pilot club's board, screen by screen, with what each step must show; the last run's results between two markers.
- **`docs/GO-LIVE.md`**: in order, everything left before the pilot goes live -- PLAN §10's outside steps with their state, the server
  (the runbook's rounds), the §9 questions still to answer, what was built on a sample or a draft and where the real thing goes, the known
  gaps, what to try by hand (a slip scanned by real banking apps first), the pilot going active and its first month.
- **`docs/legal/DPA-nacrt.md`**: the data processing agreement a club signs (GDPR čl. 28), Croatian, written against what the first version
  does -- instructions, confidentiality, security (Prilog 2), sub-processors (Prilog 3), transfers (push), data subjects' rights, breaches,
  health and criminal-record data as dates only, children, audits, the club's export and closing -- **marked NACRT, 45 places `[…]` to
  fill, 8 of them for the lawyer**.
- **`GET /api/v1/check`** now answers (always 200) whether the database answers, the jobs worker's heartbeat, the daily steps' state and
  **the latest finished daily step** (`lastDailyStep`: step, day, UTC instant, age) with the failing ones; **`GET /check/health`** adds
  `daily` and answers 503 when the daily steps are `late` (nothing finished for 26 hours while the process has been up longer), `failing` or
  `unknown` (a missing procedure -- not reported as "database down"). New proc `JobRunsHealthGet`; `check.spec.ts` covers the rules.
- **`api/bin/uptimeCheck.sh`** (written, not installed; shipped in the API archive): asks the home's health check and app host, mails
  `UPTIME_MAIL_TO` once when one failed twice in a row and once when it is back, through SES's SMTP with curl (the password in a temporary
  netrc), a state file per address; `--dry-run` prints the mail. Tried locally against the API (down, the second failure mails, no second
  mail, back up mails once).
- `UPLOADS_DIR` (code profile only): another folder for the local disk store (the rehearsal's).

### Changed
- **`api/docs/RUNBOOK-environments.md`** revised: DB version 20, the health answers, **"The daily job"** (it runs in the API: `JOBS` never 0,
  where to see it, what a failing step does), **"Restoring one"** (pick a dump, prove it in the scratch schema, then into the live one),
  **the uptime script** in §7 with its cron lines and the test of its mail, `UPTIME_MAIL_TO` in both `.env`, the field key's rotation (no
  re-encryption script yet), a duplicated heading fixed.
- **The legal drafts**: the cookie notice lists every key the app, its web build and the console keep (was "[to complete]"); the DPA's
  public summary says what the export, the closing, the support view and the backups do; both notices dated 2026-11-13 (privacy and terms
  unchanged: bumping them asks every account again). **`app/bin/CheckLegalVersions.sh`** also checks the DPA template: marked NACRT, its
  "Verzija nacrta" = the `/dpa` summary's date, the places left to fill counted.
- `api/bin/checkMemberResponses.js` takes the database settings from the environment before `.env` (the rehearsal's throwaway MySQL).
- `api/bin/e2eTask04.sh`: `/cookies` has no `[…]` left; it must name what it lists.
- Commented-out debug lines that would have printed a token, the cookies or a request removed (`auth.guard.ts`, `user.controller.ts`,
  `mysql2.db.service.ts`, `globals.controller.ts`).

### Checked
- The four export scripts with `DRY_RUN=1` for dev and for prod: all eight archives built and packed, nothing uploaded (deleted after);
  the API archive carries `bin/uptimeCheck.sh` and the new proc, never `.env`, the laptop's profile or the rehearsal.
- jest 828 passed; `tsc` of the API, the console, the site and the app; the builds of the console, the site, the app's web build and the
  iOS bundle; `CheckErrorCodes`, `CheckI18nKeys --all`, `CheckLegalVersions`, `CheckSensitiveProcs`, `CheckEraseCoverage`,
  `CheckS3UrlColumns`, `CheckDbTimezones`, `CheckDataRights --db`, the contact-details check (in the rehearsal, on a fresh database);
  `e2eTask04.sh` 54/54; the rehearsal 0 failed.

---

## [0.0.1] — Task 26: Data rights and the club's exit (2026-11-13)

### Added
- **`api/docs/DATA-rights.md`: every table and view (133), one row each** -- what it holds about a person, what the person's export gives
  from it (the sets of `UserDataExportGet`), what an erase does to it (deleted / anonymised / kept, and why), and **L** where the rule is a
  guess for the lawyer (25 rows; the questions at its end). **`api/bin/CheckDataRights.sh`** fails when a table of `mysql/tables/` (or, with
  `--db`, of the database) is not on the list, when the list names one that does not exist, or when an export set it names is not a set of
  `UserDataExportGet`; `clubExit.spec.ts` runs it.
- **DB version 20** (`api/mysql/transform/ver19_to_ver20.sql`, folded into `tables/` 312–313 and 29): `ClubExports` (a club's export: one ZIP,
  queued → running → ready → expired / failed, the file under `club-exports/<ClubID>/`, what went in, downloads), `ClubClosures` (asked /
  withdrawn / closed, the reason, the closing export); `Notifications.Type` + `club_export_ready`, `club_export_failed`, `club_close_asked`,
  `club_closed`.
- **The club's export** (`api/src/modules/core/clubExit/`, 16 procs in `mysql/proc/ClubExit/`; PLAN §3.1): the president asks (Postavke kluba
  › Izvoz i zatvaranje; `POST /clubs/:id/exports`, audited `club.export`), **the jobs worker builds it** (the minute job `club-exports`, kicked
  at once by a request: `ClubExportClaim` → `ClubExportData` → the ZIP into private storage → `ClubExportDone` with the alert
  `club_export_ready`; three tries, then `club_export_failed`), the president downloads it (`GET /club-exports/:id/file`, audited
  `club.export-download`; kept 7 days, then `ClubExportSweep` deletes the copy). One ZIP: **20 parts as CSV and one workbook**
  (`clubExportParts.ts`, the one list: members with their OIBs opened for the president, group stays, contacts, consents, groups, roles, the
  coach register, fee plans, discounts, charges, payments, allocations, statements and their lines, events and changed occurrences,
  attendance, announcements, polls and their tallies), **the statutory members list as PDF and Excel, the treasury per year with its
  attachments, both books per year (a single-entry club), the register of decisions as PDF and Excel, the decisions' and announcements'
  files**, and `PROCITAJ-ME.txt`. **Never a chat text.** **Health and criminal-record data only when the president ticks it**: four more parts
  (medical dates, checks, bans, the sensitive-data log), the look LOGGED in the same call (`SensitiveAccessLog`, action `export`), and such a
  ZIP downloads only for the president who asked.
- **Closing a club**: the president asks behind the step-up with a reason (`POST /clubs/:id/close`, `ClubCloseAsk`: the closing export queued
  at once, our admins alerted `club_close_asked`), may withdraw it; **our admin confirms only once the closing export is ready**
  (`POST /clubs/admin/:id/close-confirm`, step-up, `AdminClubCloseConfirm`; 118015 before). **`ClubCloseApply` is the one place a club closes**
  (also our admin's status switch, which now queues the club's export for its president too): closed is final; the invitations revoked,
  everything queued to be sent dropped (slips, reminders, announcement mails, the reminder queue), the public page and the sign-up form off,
  "Klub" mode cleared, the board alerted `club_closed`. **Parents and members lose a closed club**: every members' proc lists active and
  paused clubs only (19 procs and three TS twins changed), and the chat, announcements and polls drop it for anybody who is not its staff;
  the board keeps reading and exporting it; a write is refused (117003). Nothing is deleted.
- **Our admin's support view** (`GET /clubs/admin/:id/support`, `AdminClubSupportGet`): read only, **every opening audited**
  (`club.support-view`), and **never health data, criminal-record data, chat texts or OIBs** -- the proc does not select them (no member's
  OIB, address, contact or note; the chat as counts only), and `supportHiddenFields` checks the answer once more on its way out (a hit is
  refused with 118021, never sent). Our admin's panel on a club's page (`GET /clubs/admin/:id/exit`): the closing request and the exports,
  never the file.
- **The person's export** (`UserDataExportGet`): `feeChargesOfYourChildren`, `paymentsOfYourChildren` (a full guardian's children, or where they
  are the named payer), `clubExportsByYou`, `clubClosuresByYou`; the file's note says what is in it.
- Console: **Postavke kluba › Izvoz i zatvaranje** (`ClubExportScreen`, the settings' sub-navigation), our admin's **Zatvaranje i izvozi kluba**
  panel and **Pregled za podršku** (`/admin/clubs/:id/support`); the alert types in the app's Obavijesti and the console's; seven audit actions.
- Demo (`mysql/defaultData/demoDataRights.sql`): NK Primjer's president asked for the club's export (the running API builds it), KK Primjer's
  president asked to close it (nobody confirms).
- Checks: `clubExit.spec.ts` (22: the table list, the export's completeness, the parts against the proc, no chat, the sensitive data only
  inside the switch and logged, the support view's proc and route, the erase's rules, the one closing place, the closed club lost),
  **`dataRights.db.spec.ts`** (`DATA_RIGHTS_DB_SPEC=1`; 9: every erase case ON THE DEMO in a rolled-back transaction -- the father, the parent
  alone, the treasurer, the coach, the secretary, the last president --, the export's completeness, the support view's JSON, the export's
  data with and without the sensitive parts), **`bin/e2eTask26.sh`** (86 checks through the API: the mother's export, a throw-away club's
  erase cases, the club's ZIP opened and read, the demo club's ZIP, closing, the support view in the audit), **`bin/e2eTask26ui.sh`** (13 checks
  in headless Chrome over the console). The earlier runs 02, 03, 11, 12, 13, 16, 17, 18, 19, 20, 24, 25 and `CheckMemberResponses.sh` pass unchanged.

### Changed
- **`AdminUserErase`** (task 26's rules, case by case; `api/docs/DATA-rights.md`): a fifth parameter `_OwnTx` (the API always 1; 0 lets the
  rolled-back DB spec run it); **what they entered as a club's staff keeps "Bivši korisnik"** where their name is not the club's record (36
  name columns), while the cashier of a numbered cash document, the receiver of cash, the coach ticked present and the subject of a profile /
  check / ban keep the name; **the consents they signed stay as rows with the signer anonymised** (name and device; the one UPDATE of
  `MemberConsents` anywhere, `signup.spec.ts`); **their messages lose the text** ("Poruka je obrisana" under "Bivši korisnik"), **a 90-day copy
  of each in a chat with minors** first (rule 8: an erase is no back door), pictures and polls of the others gone as a delete for everyone does;
  the club's exports and closing requests lose the person; the summary counts `MessagesErased`, `MessagesKept90Days`.
- `S3ReferencedKeysGet` and `SWEPT_PREFIXES`: `club-exports/`. Error codes 42200–42202, 118001–118021 (403: 118001, 118003, 118011).

## [0.0.1] — Task 25: Home, the child's page, Danas, Pregled and the obligations list (2026-11-13)

### Added
- **DB version 19** (`api/mysql/transform/ver18_to_ver19.sql`, folded into `tables/` 309–311 and 286; one run, then `saveProceduresInDB.sh`):
  `ObligationKinds` (the codebook: 14 kinds with source, the board roles that see each, sensitive, legal forms, lead days, the regulation and its
  link, `Confirmed`), `Obligations` (one row per club, kind and key -- `UK_Obligations_Key` --, open / done / dismissed / resolved, the reason
  and note of a decision), `ClubRegisterChanges` (the club's name, address and president as they changed, for the registers);
  `SensitiveAccessLog.Context` gains `obligations`.
- **The obligations list** (`api/src/modules/core/obligations/`, 9 procs in `mysql/proc/Obligations/`; PLAN §4.16): **`ObligationsFill` the one
  writer, idempotent** -- from the data: missing and expired medical certificates of the members who train (an open stay in a current group),
  coaches not in the register, licences running out (`CoachWarningsFill`), missing / expired / due criminal-record checks (`BackgroundStatusFill`),
  the three steps after a conviction, members with no OIB or date of birth, a bank account with no statement or one older than 10 days; from the
  calendar of the law (reminders): the annual financial report (31.12. + 60 days on a working day), the volunteers' report (31.3.), the assembly's
  minutes (a session in the register of decisions within 90 days; no statutory deadline), Registar udruga (+60 days) and RNO (7 working days)
  after a change of the name, the address or the president (`ClubRegisterChangeNote`, called by `ClubUpdate`, `ClubRoleAdd`, `ClubRoleRemove`;
  active / paused clubs only), the AED and first-aid duty (about 26.3.2028, an estimate); kinds not of the club's legal form dropped. A data row
  the data no longer shows is RESOLVED (calendar rows never resolve by themselves); a resolved row that shows again is open again; a done or
  dismissed row keeps its decision. Croatian working days in `HrWorkdayShift` (fixed holidays, Easter Monday, Corpus Christi). **The daily step
  `obligations`** (06:00, `ObligationsRun`: active clubs, one transaction each, sends nothing) and **"Osvježite"** (`ClubObligationsRefresh`).
  **`ClubObligationsList`** -- the board only (117991), each kind to its roles; **criminal-record lines the president's only** (also with the
  secretary's switch); a look at a medical / criminal-record line is LOGGED in the same call (context `obligations`). **`ClubObligationDecide`**:
  done / dismissed (a reason from the list or a note) / taken back; **a sensitive line takes a reason and no note** (117993) and its decision is
  logged; audited `obligation.decide`. Routes `GET /clubs/:id/obligations?Status`, `POST /clubs/:id/obligations/refresh`, `PUT /obligations/:id`.
  The rules' twins in `obligationRules.ts`. Codes 42196–42199, 117991–117996.
- **Home, the child's page, Danas** (`api/src/modules/core/home/`): **one call each, every part through its own proc and access check** (no new
  data): `GET /home/mine` (`PersonsMine`, `MembersMine`, `EventsMine` for 14 days, `MemberFeesMine`, `ClubAnnouncementsMine`, `PollsMine`,
  `MedicalMine`, `MemberConsentsMine`; every row tagged with the people it concerns; a helper's Home is what the procs give a helper, and the
  shaping drops polls / medical / consents under a child one only accompanies), `GET /persons/:id/overview` (the child's page: per club the
  schedule, attendance, and for a guardian the fees, medical dates, consents; the other adults; a helper: schedule and attendance), `GET
  /clubs/:id/today?Events=` (Danas / Pregled: `ClubTodayGet` -- the coach's groups; sign-ups, requests, proposals; debtors, the secretary the
  count only; the money's state and the last charge run; the obligations as counts per kind, never a name).
- **App**: Početna reads `GET /home/mine` (`stores/useHomeStore`, `hooks/useHome`; re-read on the socket's events / fees / announcements / polls
  / persons / club changes) -- the next events with the RSVP buttons, open fees, unread announcements (important first), the WARNINGS (medical
  and consents, per pick) and the open polls; the last placeholder code (`HOME_CARDS`) is gone; "Stranica djeteta" for a picked child.
  **`components/ChildOverview`** on Moja djeca › the child. **Danas** starts with `components/KlubTodayCards` (per role). **"Klub" ☰ › Obveze**
  (`screens/KlubObligationsScreen`, `/klub/obveze`: by kind, the law's link, where it is put right, done / dismiss / back; read on open and
  "Osvježite" only). Moji klubovi: **"Pridruži se drugom klubu"** opens a club's sign-up form from its address or short name (task 11's
  placeholder replaced). Library: `homeService`, `obligationsService` (`OBLIGATION_FIX`, `obligationText`).
- **Console**: **Pregled** (`/club/overview`: today, what is waiting, the debtors and the money, the last charge run and statement, the
  obligations per kind) and **Uprava › Obveze** (`/club/board/obligations`; the treasurer gets it as its own menu item through the menu's new
  `sub` entries); `AuditTable` knows `obligation.decide`; Evidencija uvida words the `obligations` context.
- **Demo data** (`mysql/defaultData/demoHome.sql`): Luka Horvat's certificate (his mother's entry) running out in about two weeks
  (`demoMedical.sql`: 350 days ago on a new database), `ObligationsRun` for the club, one members'-data line dismissed by the secretary with a note.
- **Tests**: `obligations.spec.ts` (37: the codebook = the seed, the working days, the due days, the fill's SQL, the writers, the refusals'
  order), `obligations.db.spec.ts` (11 on throw-away clubs in one rolled-back transaction: `HrWorkdayShift` = its twin on ~500 days, EACH DATA
  CONDITION, TWO RUNS IDEMPOTENT, resolve / reopen / a done row kept, the statement's 10 days, the registers after an address and a president,
  the calendar on chosen days and per legal form, who sees what, the log rows, the refusals), `home.spec.ts` (21: each role's Home, a HELPER'S
  Home, the child's page, Danas per role, the procs held to `CheckSensitiveProcs.sh`), `home.db.spec.ts` (8 on the demo: the mother's Home --
  Luka's training, an open fee, the expiring certificate --, the grandmother's training only, the father, Dino, the child's page both ways,
  Danas per role), `bin/e2eTask25.sh` (84 checks), `bin/e2eTask25ui.sh` (11); the contact-details check walks the four new routes.

### Changed
- `bin/CheckSensitiveProcs.sh` covers `Obligations` (31 procs: `ClubObligationsList` / `ClubObligationDecide` log, `ObligationsFill` /
  `ClubTodayGet` exempt with their reasons); `bin/CheckS3UrlColumns.sh` exempts `ObligationKinds.RegulationUrl` (a public link).
- `UserDataExportGet` (`obligationsDecidedByYou`, `obligationsAboutYou` -- no sensitive kind in our admin's copy --, `clubRegisterChangesByYou`)
  and `AdminUserErase` cover the new tables.
- `clubs.spec.ts`, `jobs.spec.ts`, `background.spec.ts` know the new internal procs, the step and the `Context` value.
- App: the member's page in "Klub" mode asks for the attendance numbers only for the roles that get them (the API's 403 to the treasurer
  failed `e2eTask12ui.sh`); the console's member card hint no longer names task 14.
- The local database got the transform, the procs and the demo's data on 13.11.2026.

## [0.0.1] — Task 24: polls and the register of decisions (Glas kluba, first step) (2026-11-13)

### Added
- **DB version 18** (`api/mysql/transform/ver17_to_ver18.sql`, folded into `tables/` 301–308; one run, then `saveProceduresInDB.sh`):
  `Polls`, `PollTargets`, `PollOptions` (with the tally), `PollRecipients` (one row per ACCOUNT, fixed when asked, `AnsweredAt`), `PollAnswers`
  (who chose what -- named polls only), `Decisions`, `DecisionFiles`, `DecisionCounters`; `Notifications.Type` gains `poll`.
- **API** (`api/src/modules/core/glas/`, 18 procs in `mysql/proc/Glas/`): **polls to an audience** -- the announcements' writer and audience rules
  reused (`PollWriteCheck`, `PollAudienceFill`) without helpers and typed contacts, one row per account (a guardian of two children answers once);
  up to 10 options, one or several answers, named or anonymous, results after answering or after closing, a closing time (≤ 90 days) or closed by
  hand; **"Anketa: savjetodavno, nije odluka kluba"** first in the alert, on every answer (`notice`) and in the Excel; **`PollAnswerSet` the one
  writer** (the recipient row locked: a second answer, also in parallel, 117969); **an anonymous poll writes no `PollAnswers` row** -- nothing
  links an account to its choice, no names for anybody. **The register of decisions**: `DecisionAccess` (the board reads all, the president and
  the secretary enter, staff / members / full guardians read the published ones), `ClubDecisionCreate` with **the next number of the decision's
  year from the locked counter row** (`DecisionNumberNext`: no gaps, a rollback gives its number back), the body, day, session, title, text, scans,
  the advising poll, who sees it; **never edited** (no proc changes a row; `PUT` / `DELETE /decisions/:id` = 117979, audited) -- a correction or
  a repeal is a new decision naming the old one, "zamijenjena odlukom N/Y" read from the newer row; scans append-only; the register as **PDF**
  (landscape table + the texts) and **Excel** (Uprava, the board) and a poll's results as Excel. Codes 42186–42195, 117961–117989.
- **Console** (srv): **Ankete i odluke** is built (`PollsScreen`, `PollFormScreen` with the audience picker and the live count, `PollScreen` with
  the results, who chose what for a named poll, close, Excel; `DecisionsScreen` with years, search and the PDF / Excel, `DecisionFormScreen` --
  also the correction / repeal of a decision --, `DecisionScreen` with both links and "Dodajte sken"). `AuditTable` and Obavijesti know the new
  actions and the alert type.
- **App**: Poruke's third chip **Ankete (n)**, Početna's **open polls** for the pick (the placeholder is gone), `PollScreen` (answer once, the
  results when allowed, close for the asker), "Klub" ☰ › **Ankete** + Nova anketa, ☰ › **Odluke kluba** / "Klub" ☰ › Odluke with one decision's
  page (both links, the scans); the alert / push `poll` opens the poll; routes `/anketa/<id>`, `/klub/ankete(/nova)`, `/odluke`, `/klub/odluke`,
  `/odluka/<id>`; the chat's poll bubble says the notice too. Library: `glasService`.
- **Demo data** (`mysql/defaultData/demoGlas.sql`): a closed named poll with five answers, an open anonymous one, a coach's open one; decisions
  1–4/2026 (4 corrects 2; 3 advised by the closed poll; 1 board only).
- **Tests**: `glas.spec.ts` (30: the notice everywhere, who asks / who is reached, one answer per account and the one writer, anonymity in the
  tables and the procs, results, the counter in the transaction, no proc updates a decision, visibility, the PDF / Excel read back),
  `glas.db.spec.ts` (7 on the local database: the audience against its twin on 60 random audiences, five parallel answers -> one, the anonymous
  poll's tables, results after closing, **five connections entering 15 decisions -> 1..15 with no gap**, racing corrections, visibility per
  person), `bin/e2eTask24.sh` (90 checks), `bin/e2eTask24ui.sh` (10); the contact-details check walks the new routes (pools `PollID`,
  `DecisionID`).

### Changed
- `UserDataExportGet` / `AdminUserErase` cover the new tables; `S3ReferencedKeysGet` and the sweep know `decisions/`.
- `clubs.spec.ts` knows `PollWriteCheck` / `DecisionAccess` as access rules; `treasury.spec.ts` accepts a DB version above 17; `e2eTask05.sh`
  expects no "zadatak 24" on Home and ☰ › Odluke kluba.
- No triggers: with binary logging on they need SUPER, so "never edited" is the procs' rule and a jest scan.
- The local database got the transform, the procs and the demo's data on 13.11.2026.

## [0.0.1] — Task 23: the books (knjiga blagajne, knjiga primitaka i izdataka) (2026-11-13)

### Added
- **No DB version** (still 17): one new proc that reads (`mysql/proc/Treasury/ClubTreasuryBooksGet.sql`) and our admin's switch
  (`mysql/proc/Admin/AdminBooksConfirmSet.sql`, AppConfig rows `books_confirmed_cash` / `books_confirmed_receipts`, made on first use).
  `saveProceduresInDB.sh` is all a database needs.
- **API** (`api/src/modules/core/books/`): **the columns in one place, a definition file per book** (`definitions/knjigaBlagajne.ts`,
  `definitions/knjigaPrimitakaIzdataka.ts`: the header, the columns with their headings, widths and the čl. 54 item each one is, the
  notes, a `version`); the model (`booksRules.ts`, pure): rows numbered through the YEAR'S book (a period prints the year's numbers), the
  cash book's running balance from the balance carried in (1 January, or the cash box's opening when later), the receipts book on the
  cash basis with the type and cash / bank, **transfers in neither total** (in the cash book, not in the receipts book), a storno pair
  netting to zero, the recapitulation by type, pages with **"Prijenos" / "Donos"** (`paginate`, `pageCarries`), and **the checks before
  printing** (`bookChecks`: the header, a month not closed, a cash day below zero, an entry with no type, a statement gap -- task 14's
  rule --, statements short of the period's end, entries before the opening; a list, never blocking). PDF (`booksPdf.ts`: pdfkit,
  Noto Sans, A4 landscape, the header of PNR čl. 54 st. 6, page numbers, the carried balance on every page, totals, closing balance /
  višak or manjak primitaka, two signature lines, **"NACRT" on every page until our admin records the accountant's confirmation of THIS
  version**) and Excel (`booksXlsx.ts`, the same model: the Excel's totals are the PDF's; the receipts book has a second sheet by type).
  Routes: `GET /clubs/:id/treasury/books` (the preview: sums, confirmation, checks), `GET /clubs/:id/treasury/books/:Book?Format=pdf|xlsx`
  (audited `treasury.books`), our admin's `GET /admin/books` and `PUT /admin/books/:Book { Confirmed }` (the API stores the definition's
  version; confirming behind the step-up; audited `books.confirm`). **Only single-entry clubs** (`ClubTaxSwitchesGet`'s OffersBooks:
  117951 otherwise -- the export instead); a period within one calendar year (117952); the treasurer and the president, Uprava
  (`TreasuryAccess` -> `ClubEffectivePlanGet`). Codes 42183–42185, 117951–117953.
- **Console** (srv): **Blagajna › Knjige** (`TreasuryBooksScreen`, `/club/treasury/books`): the year or a period, "Nacrt", the checks with
  links to where each is put right, both books' sums and columns, PDF and Excel; a double-entry club gets one sentence why and the
  entries' export. **Sustav → "Knjige: potvrda knjigovođe"** for our admin (a book's columns, its version, confirm / back to draft).
  `AuditTable` knows `treasury.books` and `books.confirm`.
- **docs/ACCOUNTANT-questions.md**: the questions for the accountant in Croatian, ready to send (both books' columns and header, the
  activity code, the cash documents' numbering and back-dated entries, storno, the month closing, the expense and income types,
  transfers, članarina or service, the export).
- **Demo data** (`mysql/defaultData/demoBooks.sql`): NK Primjer's RNO number (made up) and activity code (93.12) where empty, and 32 cash
  entries of November 2026 (bar takings, tournament fees, a donation, small expenses) with a storno pair: both books of 2026 run onto
  a second page.
- **Tests**: `books.spec.ts` (22: the definitions, the running balance over a page break, totals = the entries' sums, transfers left out,
  a storno pair nets to zero, a period's numbers, the single-entry gate and the proc's order, the checks, the PDF's text and the Excel's
  cells read back), `bin/e2eTask23.sh` (85 checks: a throw-away club, the double-entry gate, our admin's switch put back, the demo's
  books), `bin/e2eTask23ui.sh` (7).

### Changed
- `bin/pdfText.js` reads a ToUnicode entry of several characters (the "fi" ligature of "neprofitnom") as one: every glyph after it used to
  shift by one.
- Blagajna's sub-navigation: Knjige is the third tab (it was greyed); `treasury.spec.ts` lists the new `Club*` proc.
- The local database got the procs and the demo's books data in place.

## [0.0.1] — Task 22: the treasury (Blagajna) (2026-11-13)

### Added
- **DB version 17** (`api/mysql/transform/ver16_to_ver17.sql`, folded into `tables/`; run it, `saveProceduresInDB.sh`, then it again):
  `TreasuryTypes` (income types from the fee plans and the statement lines, expense types from **one seed file,
  `mysql/defaultData/treasuryTypes.sql`, a draft for the accountant**), `TreasuryAccounts` (the cash box with its opening balance and
  day, a row per bank account), `TreasuryEntries` (day, in / out / transfer, cents, the account(s), the type, booked / suggested, the
  source, description, the partner with the OIB encrypted, the bill's number, the member, the payment, the statement line, the cash
  document's kind / year / number, storno links and reason, an unused funding-source column), `TreasuryFiles`, `MonthClosings`;
  `BankTransactions.NotFeeType` gains `transfer` (a deposit from the cash box).
- **API** (`api/src/modules/core/treasury/`, 22 procs in `mysql/proc/Treasury/`): ONE writer (`TreasuryEntryInsert`) for every entry;
  **task 14's hook filled** (`TreasuryPaymentHook`: a payment's entries per income type, a cash one with its UPLATNICA number; an undone
  payment's entries storno'd); a statement's OUTGOING lines become SUGGESTED expenses at import, "not a fee" lines income of the chosen
  type or the deposit from the cash box -- **a bank entry is never typed twice**; "Vratite" on a line stornos its entry (it used to
  refuse); cash entries and transfers by hand; **uplatnica / isplatnica numbers per year from the locked counter row
  (`CashNumberNext`)**, no gaps under parallel requests, and their PDF (marked NACRT); **storno, never a delete** (both rows stay, dated
  today); corrections only while the month is open; **closing a month** (check, then close; per account; refused with an untyped
  suggestion) after which what arrives is dated the first open day; **the cash box below zero on any day warns, never refuses**;
  attachments (PDF / photo, S3 `treasury/`, swept); the accountant's export as CSV, Excel and a ZIP with the attachments (yazl).
  `TreasuryAccess`: the president and the treasurer, the Uprava plan through `ClubEffectivePlanGet`. Everything audited
  (`treasury.*`). **`TreasuryBackfill` ran once over task 14's data** (the transform's second run). Codes 42174–42182, 117921–117949.
- **Export / erase**: `treasuryEntriesByYou`, `treasuryFilesByYou`, `monthsClosedByYou`, `treasuryOpeningsByYou`; an erase keeps the
  club's books with the names.
- **Console** (srv) **Blagajna**: the balances and the warning, "Novi unos" (cash with a type and the bill's file, or a transfer), the
  entries with filters (account, kind, type, status, period, search) and the running balance; an entry's page (correction, typing a
  suggested bank expense, storno with a reason, the PDF, attachments); Računi, zaključavanje i izvoz (the cash box's opening, closing a
  month, the export). **The fiscal notice (PLAN §3.1) on every money screen** (Članarine, Izvadci i uplate, Dužnici, Blagajna). A
  statement line links to its entry; "Nije članarina" offers "Polog gotovine iz blagajne".
- **App**: "Klub" ☰ → **Blagajna** (the treasurer and the president): the cash box's balance, the warning, a quick cash entry with **a
  photo of the bill** (camera or library), its number and PDF to share, the last entries.
- **Demo data** (`mysql/defaultData/demoTreasury.sql`): the cash box opens with 250,00 on 1.10.2026, the bank account with 1.250,00 on
  1.11.; an October cash purchase (isplatnica 1) and **October closed**; November: a cash expense and a deposit to the bank (a transfer);
  with the samples imported two outgoing lines typed and the electricity left suggested.
- **Tests**: `treasury.spec.ts` (16: the twins, the codes, the procs' shapes), `treasury.db.spec.ts` (8: **the counter under five parallel
  connections**, storno, the negative-cash warning against its twin, transfers in neither total, the entry made and reversed with a
  match, a closed month, the backfill once), `bin/e2eTask22.sh` (75 checks), `bin/e2eTask22ui.sh` (9); `bin/pdfText.js` reads a PDF's
  text for the e2e.

### Changed
- `BankLineMatch` gives an outgoing line its suggested expense; `ClubBankLineNotFee` takes a fifth parameter (`_LinkEntryID`) and makes
  the entry in the same call; `ClubBankLineReopen` stornos the line's entry; `ClubBankAccountSave` keeps a bank account's opening once a
  month of it is closed (117936). `statements.db.spec.ts` follows.
- The local database was migrated to version 17 in place, backfilled and the demo data added.

## [0.0.1] — Task 21: the coach register and criminal-record certificates (2026-11-13)

### Added
- **DB version 16** (`api/mysql/transform/ver15_to_ver16.sql`, folded into `tables/`): `CoachProfiles` (level, the Registar stručnih
  kadrova, pedagogical competences, a mentor, the licence, training hours, the contract, the date of birth), `CoachProposals`,
  `BackgroundAdded` (the people the president adds: volunteer, driver, ...), `BackgroundChecks` (**only dates and "clear: yes"**: no
  column for the certificate or its content), `ChildWorkBans` (pending case / conviction, "od", the three dated steps and "done", the
  lift with a reason from a list -- **never the offence**), `BackgroundReminders`; `Clubs.BackgroundMonths` (default 12);
  `SensitiveAccessLog.Context` + person, ban; alert types `background_reminder`, `coach_warnings`, `coach_proposal`,
  `coach_proposal_decided`; mail kinds `background_reminder`, `coach_warnings`.
- **API** (`api/src/modules/core/background/`; 10 procs in `mysql/proc/Coaches/`, 18 in `mysql/proc/Background/`): the coach register --
  `ClubMinorGroupsFill` (groups with minors / under-16s: members now or the birth years), **THE FOUR WARNINGS in one fill**
  (`CoachWarningsFill`: not in the register, a level 1 coach alone with under-16s without pedagogical competences or a mentor, a licence
  within 60 days, no current check for a coach or team manager of a group with minors -- they never block), the profile's one writer
  (`CoachProfileApply`), a coach's own profile and proposals, the group's warnings for the board. Criminal-record data --
  `BackgroundAccess` (the president; the secretary only with the club's switch; **117891 "not found" to everybody else**), who needs a
  check and the status (`BackgroundStatusFill`), checks (consent before request, issued = clear, the next check shortened only), **the
  ban: out of every current group with minors and every conversation with minors IN THE SAME TRANSACTION** (`ChatRemoveFromMinors` ->
  `ChatRosterSync`, whose first step is now `ChildWorkBanGroupsEnforce`), nobody can assign them back (`ChildWorkBanAssignCheck`,
  117895, in `ClubRoleGroupsSet` / `ClubGroupCoachesSet`), the three steps (+3 / +8 / +30 days), the lift; the person's own record and
  who looked (`BackgroundMine`). **Every write of a check or a ban, and the switch `SecretarySeesBackground`, needs the step-up** and is
  audited. **Every look and change is logged by the procs** with the PERSON as the subject (`tmpSensPersons`). The daily step
  `background` (07:00): the presidents' weekly counts and a ban step's day, the secretaries' coach-register count -- counts only.
  Codes 42165–42173, 117891–117919.
- **`bin/CheckSensitiveProcs.sh`** covers `ChildWorkBans` too and holds `BackgroundChecks` / `ChildWorkBans` to names-only text columns.
- **Export / erase**: the person's own copy carries their checks, bans, list rows and "who looked at my record"; our admin's copy none;
  coach profiles and proposals in both. An erase keeps the club's profile / checks / bans with the name, deletes proposals, list rows
  and reminders.
- **Console** (srv) **Uprava → Treneri** (warnings per group, proposals, the coaches, a coach's panel) and **→ Posebna uvjerenja** (the
  secretary sees "Nije pronađeno" and why until the switch is on; the president: counts, bans, who needs a check, add a person, a
  person's panel with checks, bans, steps and the lift -- every write through the password prompt); Postavke kluba: the interval, the
  switch behind the password; Evidencija uvida words criminal-record rows. Audit, alert and mail-kind lists know the new ones.
- **App**: "Klub" ☰ → **Moj profil trenera** (the coach's own profile, warnings, a proposal), "Moje" ☰ → **Posebno uvjerenje** (my
  checks, bans and who looked), the coach register's warnings on a group's page for the board; the alert of a decided proposal.
- **Demo data** (`mysql/defaultData/demoBackground.sql`): a level 1 coach alone on U9, a coach with the register not entered, a licence
  running out and no check, her open proposal, a check due again soon, a father added as a driver with his check requested.
- **Tests**: `background.spec.ts` (33: each warning's condition, the ban's removals in one transaction, the three dates, who may read,
  a log row per look, no free text), `background.db.spec.ts` (the fills against their twins on random data, the ban's net, the switch,
  person subjects), `bin/e2eTask21.sh` (111 checks), `bin/e2eTask21ui.sh` (11). `bin/checkMemberResponses.js` walks the new person routes.

### Changed
- `SensitiveSubjectsReset` / `SensitiveAccessLogAdd` take persons as subjects; `ClubSensitiveLogGet` names them (`PersonID`).
- `ChatRosterSync` first calls `ChildWorkBanGroupsEnforce`; `ClubRoleGroupsSet` / `ClubGroupCoachesSet` refuse a banned person in a
  group with minors (117895). `PUT /clubs/:id` takes `BackgroundMonths` and asks the step-up when `SecretarySeesBackground` is sent.
- The local database was migrated to version 16 in place and the demo data added.

## [0.0.1] — Task 20: medical certificates and the sensitive-data log (2026-11-13)

### Added
- **DB version 15** (`api/mysql/transform/ver14_to_ver15.sql`, folded into `tables/`): `MedicalChecks` (one row per exam: the
  exam day, "fit until", the interval it was worked out with, the guardian's-consent tick for a minor, who entered it -- staff /
  guardian / self -- and who confirmed it; **no column for a diagnosis, a text or a scan**), `SensitiveAccessLog` (append-only: who,
  the role at that moment, the club, the kind, the action list / view / create / change / delete / export, the context, the group /
  event, how many people, the session's app) with `SensitiveAccessSubjects` (whose data each row covers), `MedicalReminders` (once
  per step); alert types and mail kinds `medical_reminder`, `medical_digest`.
- **API** (`api/src/modules/core/medical/`, 20 procs in `mysql/proc/Medical/`): **the sensitive-data log is written by the procs
  themselves** (`SensitiveAccessLogAdd`, in the same call; the caller's own record and own children are never logged; one row per
  list opened). The status is ONE rule (`MedicalStatusFill`: the shortest interval of the member's sections, else the club's, else 12;
  valid / expiring within 30 days / expired / missing, a new member's month as "potrebna do"); who sees is ONE rule per shape
  (`MedicalStaffAccess` + `MedicalVisibleFill`, `MedicalMemberAccess`: the president, the secretary, the coaches of the member's
  groups; the member and full guardians -- never the treasurer, a team manager, a helper or our admin). Recording: "fit until"
  worked out and only shortened, the consent tick for a minor, a guardian's entry "unio roditelj" until staff confirm it. The roster's
  and an occurrence's icons, one member's page, the list (Uprava, `ClubPlanCheck`) and its Excel (logged 'export', audited
  `medical.export`), `GET /medical/mine` (Početna), the president's log, "who looked at mine", our admin's counts. **The daily step
  `medical`** (07:00): d30 / d7 / d0 to the member's own account and full guardians, the weekly digest (counts only) to the
  secretary (else the presidents) and each coach; active clubs only. Codes 42160–42164, 117871–117889.
- **`api/bin/CheckSensitiveProcs.sh`**: fails when a proc touches `MedicalChecks` / `BackgroundChecks` (also through a marked
  "sensitive source") without calling the log or a written exemption; when our admin's / the accountant's procs touch them; when
  anything but the erase updates or deletes the log; when `MedicalChecks` gets a free-text column. Runs in jest (`medical.spec.ts`).
- **Export / erase**: the person's own export carries their records' and children's exams and "who looked", the exams they entered
  for others (no member, no date) and the looks they made (no names); **our admin's copy of an account carries no health data**
  (`UserDataExportGet(user, _ForStaff)`). An erase anonymises the actor's log rows and keeps the club's exams.
- **Console** (srv) **Uprava** (`/club/board`, the president and the secretary): Liječničke svjedodžbe (filters, counts, the list,
  the Excel, a member's panel to record / confirm / delete), Evidencija uvida (`/club/board/sensitive-log`, the president); the member's
  page has the medical panel closed until "Prikaži"; our admin's club page the log's counts. Audit, alert and mail-kind lists know the
  new values.
- **App**: the 🩺 on the roster, the RSVP list and the attendance sheet (read once per opening); the member's page in "Klub" mode and the
  membership in "Moje" mode (`components/MedicalBlock`: the dates, "Upiši pregled" / "Upiši datum pregleda", "Potvrdi s papira",
  "Tko je gledao zdravstvene podatke"); "Klub" ☰ › **Liječničke svjedodžbe**; Početna's **warnings**; the new alerts open the membership /
  the list. Library: `medicalService`.
- Demo seed `mysql/defaultData/demoMedical.sql` (22 exams in NK Primjer: valid, running out, expired, shortened, without the consent
  tick, one entered by Luka's mother, one by Dino and confirmed; the log's first rows).
- Tests: `medical.spec.ts` (27: the interval and the grace month, the statuses on boundary days, the reminders, who may see what, a log
  row for every staff read and none for a guardian's own child, the check script on a copy broken on purpose, no free-text column),
  `medical.db.spec.ts` (`MEDICAL_DB_SPEC=1`), `bin/e2eTask20.sh` (99 checks, including a proc broken on purpose), `bin/e2eTask20ui.sh` (10).

### Changed
- The attendance sheet (`AttendanceSheetGet`) no longer carries the `Medical` placeholder column: the icon is `GET /medical/events/:id`.
- `UserDataExportGet` takes `_ForStaff`; the e2e scripts that call it in SQL pass `, 0`. `e2eTask05.sh` no longer expects the "zadatak 20"
  placeholder on Home; `e2eTask17.sh` checks the sheet has no `Medical` key.

---

## [0.0.1] — Task 19: a club's announcements, and the contact-details check (2026-11-13)

### Added
- **DB version 14** (`api/mysql/transform/ver13_to_ver14.sql`, folded into `tables/`): `ClubAnnouncements` (title, text, scope
  club / sections / groups, the audience ToParents / ToPlayers / ToCoaches / ToBoard, important, corrected / withdrawn -- never
  deleted), `ClubAnnouncementTargets`, `ClubAnnouncementFiles` (S3 prefix `announcements/<ClubID>/`, swept),
  `ClubAnnouncementRecipients` (who it went to, fixed when sent: kinds, through which child, push, the mail's state, and
  `SeenAt` = the plan's `AnnouncementSeen`), `ClubAnnouncementEdits` (the text before every correction, append-only),
  `ClubAnnouncementPrefs` (a person's push / mail switch per club; no row = on); alert types `announcement`,
  `announcement_corrected`; mail kind `announcement`. The platform's own `Announcements` (ours, to all users) are unchanged.
- **API** (`api/src/modules/core/clubAnnouncements/`, 17 procs in `mysql/proc/ClubAnnouncements/`): **who writes to whom** is
  ONE rule, `ClubAnnouncementWriteCheck` (the president and the secretary to anyone; a coach / team manager to their own
  current groups only, never the board; nothing in setup); **who it reaches** is ONE rule, `ClubAnnouncementAudienceFill` (the
  scope's members; their guardians AND helpers -- "helpers get their child's groups' announcements" --, their own accounts,
  the scope's coaches, the board; the club's typed contacts without an account by mail, once per address; never the author).
  Sent at once: an alert per account, a push by the person's switch, a mail per recipient through the minute job
  `announcement-mails` (re-checked at sending: withdrawn / club not active = dropped; mail switched off since = off) -- **an
  important one always by mail**. "Seen by" (`ClubAnnouncementSeenSet`: only a recipient counts, the first open kept;
  `ClubAnnouncementSeenBy`: names, kinds, the children's names, the mail's state, never a contact). A correction keeps the
  old text and tells only those who had opened it; a withdrawal hides the text and files from the recipients and drops the
  queued mails. Routes `/club-announcements/mine | settings | :id | :id/seen | :id/seen-by | :id/files/:FileID | :id/withdraw`,
  `/clubs/:id/announcements` (+ `/options`, `/preview`, multipart send). Audited `announcement.send | correct | withdraw`.
  Codes 42150–42157, 117851–117863, 117869. Export `announcementsToYou`, `announcementsByYou`, `announcementEditsByYou`,
  `announcementSettings`; erase drops the recipient rows and switches, keeps what was written (the name, no id).
- **The contact-details check** (`api/bin/CheckMemberResponses.sh` + `checkMemberResponses.js`): every member-facing GET
  route of the running API (from its Swagger document), as six demo personas (two parents, a helper, two coaches, a
  16-year-old), with every id of the demo clubs' records; fails when JSON, text, a PDF's text runs or an Excel file carries
  another person's e-mail, phone, address or OIB beyond what PLAN §2.1 / §5.12 allow. `--as <email>` is a control run (the
  secretary's must report findings: it does). 4,700 calls in ~25 s.
- **Console** (srv) **Obavijesti** (`/club/announcements`, the president and the secretary): the list with opened / mailed
  counts, **Nova obavijest** (title, text, up to 5 PDFs / pictures, the audience picker with the API's live count and
  channels, "važno"), one announcement with the marks, the old texts, **Tko je pročitao** (filters: all / opened / not) and
  Ispravite / Povucite. Audit, alert and mail-kind lists know the new values.
- **App**: **Poruke** has "Razgovori | Obavijesti (n)" in both modes (+ "Nova obavijest" for writers in "Klub" mode);
  **Početna** lists the pick's unopened announcements, an important one on top until opened; one announcement
  (`/obavijest/<id>`: opening it counts as seen; files shared / downloaded; the corrections; for the author and the board
  "Tko je pročitao", Ispravi, Povuci); the form (`/klub/obavijesti/nova`, pictures; `/obavijest/<id>/ispravak` the
  correction); "Klub" ☰ › **Obavijesti** (`/klub/obavijesti`); ☰ › Postavke › **Obavijesti klubova** (push / e-mail per
  club); alerts and pushes `announcement*` open the announcement. Library: `clubAnnouncementsService`.
- Demo seed `mysql/defaultData/demoAnnouncements.sql` (through the real procs): four announcements in NK Primjer -- the
  president's to the club, the secretary's IMPORTANT one to U11's parents (opened by Luka's mother), the U13 coach's
  corrected one, a withdrawn one --, and Luka's father with the club's mail switched off.
- Tests: `announcements.spec.ts` (18: the audience, the mail rule, seen-by, who writes to whom, never silently changed, the
  fields, the files, the export -- the procs held to `announcementRules.ts`), `announcements.db.spec.ts` (`ANNOUNCEMENTS_DB_SPEC=1`:
  the audience proc against its twin on 120 random audiences; the write check for every writer and group),
  `bin/e2eTask19.sh` (74 checks), `bin/e2eTask19ui.sh` (8 checks in headless Chrome).

### Fixed (found by the contact-details check)
- **`GET /user/:UserID` answered ANY account's e-mail, phone, name and role to any signed-in user** (weAndMe's platform
  route; no client calls it). It was refused only because its DTO did not convert the path parameter (every call: 40303), so
  fixing that bug would have opened the leak. Now `UserGetForCaller` answers the caller's own account or our admin's request
  only (115674, a 403, otherwise), and the parameter converts. Nothing else leaked: the six personas' 4,700 answers carry no
  other person's e-mail, phone, address or OIB.

### Changed
- `shareSlipFile` (app) shares any file type (an announcement's pictures). `e2eTask05.sh` / `e2eTask06.sh` no longer expect
  the "zadatak 19" placeholders on Home and in the "Klub" menu.

---

## [0.0.1] — Task 18: the chat with the safeguarding rules (Svlačionica) (2026-11-13)

### Added
- **DB version 13** (`api/mysql/transform/ver12_to_ver13.sql`, folded into `tables/`; run `CALL ChatRosterSyncAll();` once
  after it): `Conversations` (group / parents / staff / board -- the SYSTEM ones the roster keeps --, custom, direct, player),
  `ConversationMembers` (standing staff / player / guardian / parent, source system / picked / auto, read mark, mute, hidden,
  left with a reason), `Messages` (the text ENCRYPTED, `chat:<ConversationID>`), `MessageHidden`, `MessagePhotos`,
  `MessagePolls`, `MessagePollOptions` (encrypted), `MessagePollVotes`, `MessageReactions`, `MessageReports` (the reported
  message's ciphertext copied in), `MessageKept` (the 90-day copy), `MessageKeptOpens` (append-only log of every opening),
  `ConcernReports` (encrypted for the club), `ConversationMemberLog` (every add / remove and why), `ChatExclusions` (task 21);
  `ClubGroups.ParentsChat`; alert types `chat_report`, `chat_concern`. `Clubs.ParentChats` and `Clubs.PhotosInMinorsChats`
  (Postavke kluba since task 03) are now read.
- **API** (`api/src/modules/core/chat/`, 52 procs in `mysql/proc/Chat/`), weAndMe's messages ported onto the club: replies,
  reactions (new), photos, read marks, unread counts, mute, hide, polls, delete for me / for everyone (24 h), system lines,
  push and the socket room `conv:<id>` (joined only through `ConversationRoomCheck`; a member taken out is evicted).
  **`ChatRosterSync`, the one roster rule**, called IN THE SAME CALL by every proc that changes the roster (members saved,
  moved, left, imported, approved, "Nova sezona", a group saved or its coaches, a role given / taken / its groups) and
  `ChatRosterSyncPerson` by every guardian-link change (attach, end, level, invitation, claim, a person's birth date); the
  daily step `chat-roster` (birthdays: 16 and 18) and the minute job `chat-roster-notify` (tells the phones).
  **The ten safeguarding rules of PLAN §4.9** (each listed with where it is enforced in `chatRules.ts`, `api/CLAUDE.md`):
  no private chat adult ↔ minor (`ChatDirectCheck` 117806 → "Poruka igraču i roditeljima", `ConversationForMemberEnsure`);
  guardians auto-added wherever their child and another adult are, not removable, cannot leave; under 16 no account, the
  guardians instead; direct chats staff ↔ adult and parent ↔ parent of one group when the club allows (checked again on
  every write); names and roles only, never a contact; photos with minors only when the club allows, then who has no
  "internal photos" consent (`MemberConsentCheck`); **reports** (the copy kept even when the message is deleted; to the
  safeguarding contact and the presidents); **delete for everyone with minors = kept 90 days**, opened ONLY by the
  safeguarding contact through a LOGGED request with a reason (`ClubChatKeptOpen`, audited `chat.kept-open`), removed by the
  daily step `chat-kept-purge`; **no back door** (only one's own open member row reads; our admin sees counts:
  `GET /chat/admin/clubs/:id`; the admin export of an account carries no message text); **the concern form**
  (`ConcernReports`, to the contact or the presidents, the police 192 and the duty to report in the text).
  `ChatRemoveFromMinors` / `ChatExclusionLift` wait for task 21 (child-work ban). Error codes 42141–42149, 117801–117845
  (403: 117801, 117812, 117816, 117823, 117829, 117832, 117833, 117835, 117837, 117838, 117839, 117841); export and erase
  know every table (15 new export sets; erase takes the account out of every conversation, what it wrote stays for the
  others with the name and without the id, its reactions / votes / hidden marks go).
- **Tests**: `chat.spec.ts` (40: one `describe` per rule, "RULE 1: …" to "RULE 10: …", plus the roster hooks, the
  encryption, the DTOs and the access order, the procs read against the twins), `chat.db.spec.ts` (5, `CHAT_DB_SPEC=1`:
  random rosters through `ChatRosterSync` against `rosterWant` / `autoGuardians`; join / move / leave / new / an ended
  guardian link; rules 1, 2 and 9 in SQL; the body is ciphertext in the table), `bin/e2eTask18.sh` (118 checks through the
  API), `bin/e2eTask18ui.sh` (15 in headless Chrome, a fresh browser per person).
- **Library**: `chatService` (conversations, messages, people, photos, polls, reactions, delete, report, read, mute, hide,
  leave, members, title, direct, custom, for-member, the parents' switch, the safeguarding side, concerns; `CHAT_LIMITS`).
- **App**: **Poruke** in both modes (`screens/MessagesScreen`: the list with a club filter and unread counts, the thread with
  replies, reactions, photos, polls, read marks, typing, delete, report; the info panel with names and roles; "Nova poruka" /
  "Novi razgovor"; the three-way offered when the private chat is refused); "Poruka igraču i roditeljima" on a member's page,
  the group's conversations and the parents' switch on the roster; **☰ › Prijavi zabrinutost** (`screens/ConcernScreen`, both
  modes) and "Klub" ☰ › **Zaštita djece** (`screens/KlubSafeguardingScreen`: reports, the 90-day copies behind a reason,
  concerns, the log of openings); push and alerts open the conversation / the safeguarding screen.
- **Console**: our admin's club page shows the chat's COUNTS (`ChatCountsPanel`), never a text; the audit table and the
  alerts screen know the new actions and types.
- **Demo**: `demoChat.sql` (the conversations through the real procs: U9 / U11 / U13, Stožer, Uprava, U11's parents, the
  coach's three-way with Dino and his mother, "Turnir Poreč", a coach ↔ mother chat) and `bin/seedDemoChat.js` (the
  messages, encrypted with the API's helper: reactions, a poll, a report, a message deleted for everyone and kept, a concern).

### Changed
- `AppHeaderNav` buttons carry an accessibility label and `header-<key>` test ids; `ListRow` keeps its `testID` when not
  pressable; the S3 sweep knows `chat/`; `e2eTask05.sh` expects Poruke built (no placeholder).
- `ChatStandingGet` reads the caller's roles through `ClubAccessGet` (`clubs.spec.ts` lists the chat's internal procs).

## [0.0.1] — Task 17: attendance (2026-11-12)

### Added
- **DB version 12** (`api/mysql/transform/ver11_to_ver12.sql`, folded into `tables/`): `Attendance` (one row per occurrence and
  player -- guests too, with the group that put them on the list -- and per occurrence and coach present; the status present /
  absent / excused / late, the reason, `FromRsvp`, `MarkedAt` = the tap's own instant, who marked it; foreign keys RESTRICT:
  never deleted by a cascade) and `AttendanceChanges` (append-only: old -> new status and reason, who, the tap's time and the
  server's, the days after the occurrence). `Clubs.ManagersTakeAttendance` existed since v1 and is now read.
- **API** (`api/src/modules/core/attendance/`, 9 procs in `mysql/proc/Attendance/`): **`AttendanceAccessCheck`, the one rule**
  (read: the president, the secretary, a coach or team manager of one of the event's groups; write: not cancelled, its day come,
  the board any time, a coach until 7 days after its day, a team manager only while the club allows it); **`AttendanceMarkApply`,
  the one writer** (new | changed -> logged | same | stale: a tap older than the row's newest is ignored, the same tap twice
  changes nothing, a newer agreeing tap only moves the time on); **`AttendanceSave`** ("Svi prisutni" adds only the missing rows
  -- an RSVP "Ne dolazim" becomes excused with its reason -- and the caller as a coach present; then each tap in order; a
  member must be on the list, already on the sheet, or a guest from another group of the club; a coach must hold a coach /
  team-manager role); the sheet with the roster, RSVP, the medical placeholder, the coaches, the counts and the change log; the
  guest picker; **`AttendanceRowsFill`, what the numbers count** (occurrences by the day they were held, never a cancelled one);
  **the numbers** for staff (`ClubAttendanceStats`: per group, kind, player, coach -- sessions and minutes -- and the sheets;
  the board every group, a coach their own) and **a player's numbers** (`MemberAttendanceGet`: this month, the season, per
  kind, the recent rows; staff, or the player's own adults through `MemberAccessCheck` -- own, guardian, helper -- never in
  setup); **THE PERCENT** = (present + late) / (present + late + absent), integer half up: excused never counts against a
  player, a guest's appearance is counted apart; **the Excel per group and period** (the players by the dates, P / K / I / O /
  G, the sums and the percent, the coaches with hours; audited as `attendance.export`). Error codes 42136–42139,
  117721–117735 (403: 117721, 117728); export and erase know both tables (`attendanceMarkedByYou`, `attendanceChangesByYou`,
  `attendanceAsCoach`, `attendanceOfYou`; the sheets stay, the ids go).
- **Tests**: `attendance.spec.ts` (30: the 7-day rule, the change log and its one writer, an idempotent resend, the stale tap,
  the percent with excused and guests against exact arithmetic, who may read whose numbers, the DTOs, the Excel's grid, the
  procs read against the twins), `attendance.db.spec.ts` (3, `ATTENDANCE_DB_SPEC=1`: `AttendanceAccessCheck` against the twin
  for every day, role and switch; 400 random taps through `AttendanceMarkApply` against `markOutcome`, then all of them again;
  the numbers against `countRows`; one rolled-back transaction), `bin/e2eTask17.sh` (77 checks through the API),
  `bin/e2eTask17ui.sh` (10 in headless Chrome, the network switched off and on in the browser).
- **Library**: `attendanceService` (the sheet, the save, guests, the numbers, the Excel's path, `tapNow`); `ApiResponse.unreachable`
  (no answer came: no connection, a timeout, offline mode) and the browsers' "Failed to fetch" read as "no connection".
- **App**: **the sheet** (`screens/AttendanceSheetScreen`, `/klub/evidencija/<event>/<day>`, from Danas' "📋 Evidencija", the
  event's page and ☰ › Evidencija): "Svi prisutni", one tap per player (Tu / Kasni / Ispričan / Nema), a reason for excused,
  "+ Gost iz druge grupe", the coaches present, the counts, the changes; **the outbox** (`stores/useAttendanceOutboxStore`,
  `hooks/useAttendanceOutbox`, `components/AttendanceOutboxRunner`: every tap kept on the phone first, sent at once, again
  every 15 s / when the browser is online / in the foreground / when the socket reconnects; "nije poslano" on the row and the
  banner; a refusal kept with its sentence until "Odbaci"; the last 20 sheets kept to open offline; the logout question warns
  about unsent taps); **☰ › Evidencija** (`screens/KlubAttendanceScreen`: what is unsent, the last 7 days' sheets, the numbers
  this month / the season per group, kind, player, coach); **`components/AttendanceBlock`** -- a player's numbers on the
  member's page ("Klub" mode) and on the membership ("Moje" mode, own child only).
- **Console**: **Evidencija dolazaka** (`/club/attendance`, the president and the secretary): the period and group, the numbers
  per group / kind / player / coach, the sheets of the period, one sheet with its change log and a correction per row, the
  Excel. The audit table knows `attendance.export`.
- **Demo**: `demoAttendance.sql` (the last 21 days' U9 / U11 / U13 training sheets through `AttendanceSave` -- the coaches' for
  the last 7 days, the secretary's before -- a guest, the coaches present, one correction after the 7 days).

### Changed
- `EventUpdate` / `EventCancel` "this and the following" move the attendance rows of those days with the series;
  `EventDelete` refuses an event with a sheet (117730: cancel it); `ClubEventsList` answers `AttMarked` and `AttCanWrite` per
  occurrence (Danas' chip).
- The debtors' Excel (task 15) exposes `X-Rows` to the browser (`Access-Control-Expose-Headers`): the console's notice showed
  0 rows.
- `app/bin/webPage.mjs`: `{ "network": "offline" | "online" }` (DevTools' network emulation).
- `api/bin/e2eTask06.sh`: ☰ › Evidencija is a screen now.

## [0.0.1] — Task 16: the calendar and RSVP (2026-11-12)

### Added
- **DB version 11** (`api/mysql/transform/ver10_to_ver11.sql`, folded into `tables/`): `Events` (a single event or a weekly
  series in ZAGREB'S WALL-CLOCK TIME, the place from the club's list or typed, the meeting time, the opponent, RSVP on / the
  deadline / a reason for "no", `SplitFromEventID`, `CancelledAt`), `EventGroups`, `EventExceptions` (one occurrence moved,
  re-placed, a note, cancelled with a reason), `EventReplies` (one answer per occurrence and member, with who gave it),
  `EventRsvpReminders` (the reminders owed, once per occurrence, step and adult); `Clubs.ManagersEditEvents` (default 1);
  alert types `event_cancelled`, `event_changed`, `rsvp_reminder`; the queue kind `rsvp`.
- **API** (`api/src/modules/core/calendar/`, 21 procs in `mysql/proc/Events/`): **`EventOccurrencesFill`, the one place a
  series becomes occurrences** (weekdays until a day, exceptions applied, each occurrence's UTC instant worked out per day, so a
  17:00 training stays at 17:00 across the change of the clocks); `EventWriteCheck` (the president and the secretary any
  event, a coach -- a team manager while the club allows it -- only events whose every group is theirs); create, change one
  occurrence / **this and the following** (a new series from that day, the answers and exceptions moved) / all, **cancel with
  one tap** (a reason), take a cancellation back, delete while nobody answered; **the clash warning** (the same place,
  overlapping times: the save answers with it, never refuses); **"Dolazim / Ne dolazim"** by the member, a guardian, a
  **helper** (until the deadline) or the coach for someone who phoned (until the end); the occurrence's list follows the group
  stays by day (a member who left or moved drops out of the future lists only); **the notices** (a changed time or place, a
  cancellation, a restore: one alert per adult of the listed members and the groups' coaches, never the one who changed it,
  only for occurrences still to come, never while the club may not send; a PUSH for those with the app, a MAIL
  `event_notice` for those without); **the hourly job `rsvp-reminders`** (48 hours before and in the deadline's last hour, to
  adults whose member has not answered: a queue row `rsvp`, push with the app, e-mail without; withdrawn at fire time when
  answered, cancelled or moved); the parents' Raspored across clubs; the roster's next event. Error codes 42131–42135,
  117701–117719 (403: 117701, 117702, 117712); export and erase know every new table.
- **Tests**: `calendar.spec.ts` (33: the recurrence across both changes of the clocks in Europe/Zagreb, the exceptions, "this
  and the following", who may write and who may answer for whom, the reminders' timing and window, the clash, the procs read
  against the twins), `calendar.db.spec.ts` (4, `CALENDAR_DB_SPEC=1`: the SQL against the twin on 70 random series with
  exceptions in 34 windows, the clash, the reminders' window; one rolled-back transaction), `jobs.spec.ts` (the interval job),
  `bin/e2eTask16.sh` (79 checks through the API), `bin/e2eTask16ui.sh` (12 in headless Chrome).
- **Library**: `eventsService`. **App**: the **Raspored** tab (a colour per person, week and list, the answer buttons in
  place), Početna's "Sljedeći termini", **Danas** in "Klub" mode and ☰ › **Termini**, the event's page (the RSVP list, answer
  for someone, cancel / restore / delete), the event's form (the scope of a change, the clash shown after saving), the
  roster's RSVP icon, the new alerts. **Console**: **Kalendar** (the month per group and per place, an occurrence's answers);
  Postavke kluba: "Voditelji ekipa upisuju termine".
- **Demo**: `demoEvents.sql` (three weekly series, a match, a parents' meeting, a tournament, one training cancelled, one
  moved, answers by parents, a grandmother, a coach and a player; the days counted from the day it runs).

### Changed
- The jobs worker: a minute job may have an interval (`everySeconds`, decided in `JobLockClaim` from the last start in any
  process); the console's "run now" runs it anyway.
- The reminder queue's worker mails the `email` channel (it used to push everything) and names an `rsvp` row's alert
  `rsvp_reminder` pointing at its event; `ReminderQueueClaim` calls `EventRsvpReminderRecheck` first.
- `PushService`: with `PUSH_SEND=0` a push is only logged (who, how many devices; never a token) -- for local test runs with
  made-up tokens. Unset, nothing changes.
- `fixLinks.scheduleLink` (`<app>/raspored`) in every profile.
- `api/bin/e2eTask05.sh` / `e2eTask06.sh`: Raspored, Danas and ☰ › Termini are screens now; three checks of
  `e2eTask06.sh` that still waited for task 12's fees placeholder fixed.

### Taken from weAndMe, and what was rewritten
- **Taken** (read from `api/docs/reference/`): the shape of `Events` (a row is a single event or a series; nothing
  materialised), **the one expansion proc** (`EventOccurrencesFill` into `tmpEventOcc`, a recursive day sequence, a window with
  slack), the idea of answers for people without an account (weAndMe's two attendee tables -> one `EventReplies` per
  member), reminders fed into the one queue and re-checked at fire time.
- **Rewritten**: events hang on the CLUB and its GROUPS (not the household and its calendars); **times are Zagreb's wall
  clock** (weAndMe stored UTC and added 7 days: a weekly event moved by an hour twice a year); weekly on CHOSEN DAYS (weAndMe:
  daily / weekly / monthly / yearly from one start); exceptions and "this and the following" (weAndMe had none); RSVP with a
  deadline and a reason; who writes (club roles per group) and who answers (MemberAccessCheck, helpers included); the
  notices, the clash warning, the hourly RSVP reminders with the e-mail channel. weAndMe's calendars, colours, personal
  reminders and plan limits are not ported.

## [0.0.1] — Task 15: reminders and debtors (2026-11-12)

### Added
- **DB version 10** (`api/mysql/transform/ver9_to_ver10.sql`, folded into `tables/`): `DunningSteps` (the club's reminder steps:
  before / after / warning / monthly, each switchable, its days, channels and the club's own texts; no row = the plan's default),
  `DunningPauses` (a member paused until a day, with a reason), `DunningSent` (one row per charge, step, round and payer: the
  once-per-step rule and what the worker did); `Notifications.Type` + `fee_reminder`; the view `MemberFeeState` gets
  `OwesLongDays`.
- **API** (`api/src/modules/core/dunning/`, 12 procs in `mysql/proc/Dunning/`): **`DunningCandidatesFill`, the one rule** (the
  highest step reached per open charge; the stops: a club that may not send to parents, **the last statement import more than
  10 days old** or none with a bank account, a paused member, a payment that day, nobody to send to; cancelled / written-off /
  paid charges are no candidates); the daily step **`dunning`** (09:00, `DUNNING_HOUR`; idempotent: a step that went never goes
  again for that charge); the minute job **`dunning-messages`** (drops what changed since the run, then ONE message per payer
  and child: the step's text in the payer's language -- the club's or our template --, the mail `fee_reminder` with ONE PDF of
  the open charges' slips and, for an opomena, the member card, and the alert / push `fee_reminder`); the preview of a day,
  what went out, the steps (checked, audited), a member's pause and its end (audited), **the debtors by role** (full | owes |
  icon) and their **Excel** (audited; every text cell through `safeCell`, no pause reason). Error codes 42127–42130 and
  117661–117664; export and erase know the three tables; audit actions `dunning.*`.
- **Tests**: `dunning.spec.ts` (18: the defaults twice, the step at every distance and the SQL's CASE, the stops and their
  order, once per step, the payers only, our texts and the message in two languages, the mail, the debtors' shapes, the
  Excel's escaping, the DTOs), `dunning.db.spec.ts` (12, `DUNNING_DB_SPEC=1`: stepFor() against the SQL at 15 distances,
  each stop, two runs of a day and the next day, the guardians and never the child's own account, the language of each
  payer, the worker's re-check, the statement stop at 10 / 11 days and with none, setup, steps saved, pauses, debtors by
  role), `bin/e2eTask15.sh` (58 checks through the API with the job's day as a parameter), `bin/e2eTask15ui.sh` (9 in
  headless Chrome; `app/bin/webPage.mjs`'s `fill` now takes a textarea too).
- **Library**: `dunningService`; `feesService`'s card carries the pause, the reminders and `OwesLongDays`.
- **Console**: **Dužnici i opomene** (Dužnici with pauses and the Excel, Danas = the preview with why each charge does or
  does not go, Poslano, Koraci i tekstovi with "what payers will get"); the stop shown with the way to Izvadci i uplate;
  the member card's **Podsjetnici** panel.
- **App**: "Klub" mode ☰ › **Dužnici** (`/klub/duznici`); the alert `fee_reminder` opens the member's Članarine.
- **Demo**: `demoDunning.sql` (a pause; the daily step as of 12.11.2026 -- on a fresh build it stops: no statement yet).

### Changed
- **"Owes long"** (`FeeState` 'bad', the coach's icon) is the club's opomena step (21 days by default) instead of a fixed 30
  days (`MemberFeeState`, `feeRules.ts feeState`, `OWES_LONG_DAYS` = 21).
- `Clubs.ReminderSteps` (an unused JSON placeholder of task 02) is dropped; `ClubGet` / `ClubUpdate` no longer carry it.
- `api/bin/e2eTask05.sh`: ☰ › Dužnici is a screen now; a check that still expected task 12's fees placeholder fixed.

## [0.0.1] — Task 14: bank statements, matching, payments and cash (2026-11-12)

### Added
- **DB version 9** (`api/mysql/transform/ver8_to_ver9.sql`, folded into `tables/`): `BankStatements`, `BankTransactions`,
  `CsvMappings`, `Payments`, `PaymentAllocations`, `PayerHints`, `CashCounters` and the view `MemberCredits` (a member's
  credit: never a stored balance); `MemberLedger` gets the payments as credit lines (its file and `MemberFeeState`'s are now
  `246_` / `247_`: a view loads after the tables it reads).
- **API** (`api/src/modules/core/statements/`, 26 procs in `mysql/proc/Statements/`): the **camt.053 import** through a
  one-pass XML event reader that **refuses any DTD or entity** (no external entity, no expansion) and anything not well
  formed, with a 5 MB / 5000-line limit, the file kept privately (`statements/`, never swept, never rendered); a **bank's CSV
  or Excel export** with the header found under the bank's lines, the columns guessed and **confirmed once per bank**
  (`CsvMappings`); **the same file or line twice adds nothing** (the file's SHA-256; per line the bank's reference or a hash
  with the line's place among equal lines); **our HR01 reference found** in the structured field or typed into the
  description, hyphens and spaces ignored, the control digit checked; **one matching proc per line** (`BankLineMatch`): the
  exact reference with the open amount is paid with no click, a member found (another amount, a paid charge, a wrong
  digit, a remembered payer, a name in the text, a payer contact) is suggested with why, nothing is unmatched, outgoing
  lines are kept for task 22; **`PaymentMake`**, the one place a payment is made (allocations checked, charges' paid
  amounts, slips of a paid charge dropped); **the credit rule** (`MemberCreditApply`: a credit pays the next charge, before
  its slip; also an opening credit); accept, pick by hand, not a fee (with its income type for task 22), ignore, reopen,
  rematch, **undo** (reverses the payment and every allocation; the line is only suggested afterwards); **the balance
  check** and the missing-statement warning; **cash for a fee** (the treasurer and the president only) with the next
  **confirmation number** from a locked counter (no gaps) and the **confirmation PDF** mailed to the payers (not in setup;
  kind `payment_confirmation`); **"Plaćeno" at once** (`fees:changed` to the payers' and guardians' socket rooms);
  `TreasuryPaymentHook`, the empty hook task 22 fills. Error codes 42120–42126 and 117631–117653; export and erase know
  every new table; audit actions `statements.*`.
- **Samples**: `api/docs/samples/izvadak-primjer.xml` (camt.053) and `.csv`, **hand-made** by `api/bin/makeStatementSample.js`
  for the demo club: exact, wrong-digit, no-reference, overpaid, twice-paid, not-a-fee and outgoing lines.
- **Tests**: `statements.spec.ts` (23: the samples, **a file with an external entity**, a DTD, billion laughs, the CSV's
  header and columns, the reference wherever it is typed, the line keys, amounts and days, the procs held to their rules),
  `statements.db.spec.ts` (9, `STATEMENTS_DB_SPEC=1`: each matching case, the same file twice, accept and the payer hint,
  **the credit paying the next charge**, undo, not a fee / ignore / reopen, a pick by hand, **gapless cash numbers under
  two parallel payments**), `bin/e2eTask14.sh` (63 checks through the API), `bin/e2eTask14ui.sh` (8 checks in headless
  Chrome; `app/bin/webPage.mjs` learned an `upload` step), `bin/e2eTask14demo.sh` (the samples on the demo club, once).
- **Library**: `statementsService`; `feesService`'s card carries the payments, the allocations and the credit.
- **Console**: **Izvadci i uplate** (the import with the CSV mapping step, the statements with the balance check, one
  statement's lines with their decisions, Uplate), and on the member card the payments, the credit and **cash**.
- **App**: Članarine shows the payments and a cash confirmation's PDF, and reads again on `fees:changed`; in "Klub" mode a
  member's card has **"Naplati gotovinu"** (`/klub/clanovi/<id>/gotovina`).
- **Demo**: `demoPayments.sql` (Ema's opening credit applied, one cash payment with confirmation 1).

### Changed
- The charge-issuing procs (`ChargeRunIssueDo`, `ClubChargeIssueOne`, `FeeOpeningInsert`) apply the member's credit before
  they make slips; `ClubMemberFeesGet` and `MemberFeesMineGet` send the payments and the credit.

---

## [0.0.1] — Task 13: HUB-3A slips — the barcode, the PDF, the mail, "Plati" and the slip by link (2026-11-12)

### Added
- **DB version 8** (`api/mysql/transform/ver7_to_ver8.sql`, folded into `tables/`): `Slips` (one per charge and payer as
  sent: the mail's state, the link's token HASH, replaced by) and the view `SlipCharges` (what a slip prints except the
  payer, and its state: open / replaced / cancelled / paid / written_off / unavailable / noAccount / none);
  `Notifications.Type` + `slip_new`.
- **API** (`api/src/modules/core/slips/`, 11 procs in `mysql/proc/Slips/`): the HUB3 payload (`hub3.ts`, copied from
  iZgrada: 14 fields, UTF-8, lengths in characters, cut never wrapped, only the allowed characters) with purpose code
  **OTHR**; the PDF417 symbol (`common/pdf/pdf417.ts`, + a PNG encoder); the slip PDF (a letter in the payer's language
  over the Croatian HUB-3A form, the barcode in the bottom-left field) and the batch PDF; **`SlipsMakeForCharge`, the one
  place a slip is made**, called when charges are issued (a run, the daily auto-issue, by hand, an opening debt, a changed
  amount) — never in setup, never without a default account (the answer says why: `Slips`, `SlipsHeld`); the minute job
  `slip-mails` (one mail per payer and child, the PDF attached, `<web>/u/<token>` per slip, the alert `slip_new` and the
  push); "Plati" (`GET /fees/mine/charges/:id/slip`, PDF, PNG; through `MemberFeesAccessCheck`); the slip by link
  (`/public/slips/:token`: no account, throttled, noindex, masked in the access log; dead once paid / cancelled / written
  off / replaced, and it says so); the treasurer's list, "Pošaljite neposlane" and the batch (both audited), the board's
  sample in any status (a made-up member whose reference matches nobody). `MemberPayersGet`'s rule moved into
  `MemberPayersFill` (the same rule, readable inside a transaction). Export and erase know `Slips`. Error codes
  117624–117628, 42119; the slip link's token is stripped from the mail log.
- **Tests**: `hub3.spec.ts` (10: **the spec's worked example byte for byte, HUB's own barcode image module for module**,
  decoding with zxing, a whole slip PDF decoded back), `slips.spec.ts` (27: 600 random slips within every length, the
  description, copy = barcode, the PNG decodes, the state's twin, the token's life, the procs held to the rules),
  `bin/e2eTask13.sh` (101 checks through the API; the PDFs decoded by Apple's Vision from the rendered pages:
  `bin/decodeSlipPdf.swift`), `bin/e2eTask13ui.sh` (10 checks in headless Chrome), and `bin/withLocalServers.sh` (runs a
  check against local servers it starts and stops).
- **Library**: `slipsService` (the slip view with the barcode's path, the club's side, the file paths).
- **Site**: `/u/<token>` is the slip by link (the placeholder is gone).
- **App**: "Plati" on every open charge → the slip screen (the barcode large, Kopiraj, Podijeli PDF / sliku barkoda);
  `slip_new` alerts and pushes open the member's Članarine. New native modules: `expo-clipboard`, `expo-sharing`,
  `expo-file-system`.
- **Console**: Članarine → **Uplatnice** (what is missing, the counts, "Pošaljite neposlane", the batch PDF, the sample
  with the mail); a charge's slip as a PDF; after "Izdajte" the run says what happened to the slips; the audit table,
  the alerts and the mail log know the new actions, type and kind.
- **Demo**: `demoSlips.sql` (NK Primjer's November slips, mailed by the running API).

### Changed
- `e2eTask04.sh`: `/u/<token>` is no longer a placeholder (an unknown link is "not found").
- The parents' card's pay hint points at "Plati".

---

## [0.0.1] — Task 12: fee plans and charges, with HR01 references (2026-11-12)

### Added
- **DB version 7** (`api/mysql/transform/ver6_to_ver7.sql`, folded into `tables/`): `FeePlans`, `FeePlanGroups`,
  `MemberFeeRules`, `ChargeRuns`, `ChargeRunLines`, `Charges`, and the views `MemberLedger` (the member card's
  lines; task 14 adds payments to it) and `MemberFeeState` (balance, overdue, ok / owes / owes long).
- **API** (`api/src/modules/core/fees/`, 30 procs in `mysql/proc/Fees/`): fee plans with income types (membership,
  training, camp, event fee, other) and the notes the form must show (no invoice is issued; an invoice per payer
  for a kotizacija; the accountant's question for a training fee; the two opinions' links); a member's discount
  (percent or amount, with a reason), exemption from–to and "another plan"; **the reference `HR01
  <member>-<YYYYMM>-<plan><K>` with the MOD11INI check digit, computed by the proc `FeeReference` and by
  `feeReference.ts`**; one live charge per (member, plan, period); the charge run (draft → corrected → issued; the
  daily step `charge-run` on the club's day, "issue automatically"); charges with cancel and write-off (a reason,
  audited), no edit once paid, a charge by hand; opening balances by hand and from a small Excel / CSV (check,
  then apply; a template); the member card by role (the card | "owes / doesn't" for the secretary | one icon for a
  coach) and the parents' side through `MemberFeesAccessCheck` (a helper only as the named payer).
- `ClubMembersList` rows carry the fee state per role (`Owes` | `FeeState` + `BalanceCents` | `FeeState`); the
  onboarding checklist's `fees` line is built; a member who leaves drops out of draft runs; the account export and
  erase know the new tables; `DropAllTablesSelect` drops views as views.
- **Tests**: `fees.spec.ts` (49: FINA's examples, the procs held to the TypeScript rules, the roles' views),
  `fees.db.spec.ts` (`FEES_DB_SPEC=1`: SQL against TypeScript on random input, a run, the daily step),
  `bin/e2eTask12.sh` (153 checks through the API), `bin/e2eTask12ui.sh` (15 checks in headless Chrome).
- **Library**: `feesService` (types, calls, formatting); `MemberRow` got the fee fields.
- **Console**: "Članarine" is built: Planovi, Obračun (the runs and one run), Terećenja, Kartice članova (and the
  member card), Popusti i oslobođenja, Početna stanja; Članovi shows "duguje"; a member's page has a fees line; the
  audit table knows the seven `fees.*` actions.
- **App**: ☰ › Članarine (the list and a member's card with the data to pay: the club's IBAN, model and
  reference), "Otvorene članarine" on Početna, the roster's fees icon, the fees block on a member's page in "Klub"
  mode (by role); Članovi in "Klub" mode is open to the treasurer.
- **Demo data** (`api/mysql/defaultData/demoFees.sql`): five plans, three rules, three opening balances, an issued
  run for November 2026 and a draft for December.

### Changed
- `api/bin/e2eTask07.sh` and `e2eTask08.sh`: the checklist's fees line is built; the roster's and the treasurer's
  rows have the fee columns.
- Docs: `api/CLAUDE.md` ("Fees"), `app/CLAUDE.md`, root `CLAUDE.md`, `ORDERTODO.md` §14.

### Not done here (by the plan)
- Nothing is sent when a run is issued, and there is no slip: task 13. No payment exists: task 14 (it extends
  `MemberLedger` and moves a charge to partly paid / paid; an opening credit starts paying charges there).
- "Nova sezona" does not copy fee plans to the new season.

---

## [0.0.1] — Task 11: the sign-up form and consents (2026-11-12)

### Added
- **Database version 6** (`api/mysql/transform/ver5_to_ver6.sql`, folded into `tables/`):
  `SignupForms` (one per club: open or not, the intro, which optional consent purposes it asks, the
  rules as a text or a PDF with their version, what the public page shows), `SignupQuestions`,
  `SignupRequests` and `MemberConsents`; three alert types (`signup_request`, `signup_decided`,
  `signup_question`). All of it is in `UserDataExportGet` / `AdminUserErase`; the rules' PDF is in
  `S3ReferencedKeysGet`.
- **Consents, append-only** (PLAN §3.3 step 3, §5.12; `mysql/proc/Consents/`): one `MemberConsents`
  row per signature — the purpose, yes or no, the text's version, who signed, when, from which
  device and app. Revoking and giving again add rows; no procedure updates or deletes one
  (`signup.spec.ts` fails if any does). The current state of a purpose is its newest row, and
  **`MemberConsentCheck(MemberID, Purpose) → Has`** is the one "has this member consent X now?"
  (task 18 calls it for photos). **Who may sign** is decided in `MemberConsentSet` through
  `MemberAccessCheck`: a guardian (full) of a minor, or the member of full age; a helper never
  (117302, a 403); a 16–17-year-old with an own account does not (117573); a guardian kept on
  after 18 does not (117574).
- **The consent texts** (`api/src/common/legal/consentTexts.ts`): the legal-basis notice and six
  optional purposes (photos inside the club, the club's public website, social media, live stream,
  recording archive, results with names), hr and en, each with a version (2026-11-12), **all
  drafts** (`CONSENT_TEXTS_DRAFT`: every screen shows "Nacrt"). The API serves the texts and stamps
  the version into every row; no client sends one. The club's rules have the club's own version.
- **The club's form** (`ClubSignupFormSave`, the console's *Upisi → Obrazac*): open / closed, the
  intro, the groups that take new members, the club's questions (text, choice, yes / no; required;
  order), the purposes asked, the rules as a text and as one PDF, and the public page's switches.
  The onboarding checklist's `signupForm` line is built (green when the form is open; optional).
- **The club's public page** `/k/<slug>` on the site (`ClubPublicPageGet`, `ClubPageScreen`): off
  by default; on, only what the club switched on (name, logo, sports, groups that take new
  members, contact, "Upiši se"). A page that is off, a club that is not active and an unknown slug
  are the same 404. The public procedures read no table that holds a person.
- **The form** `/k/<slug>/upis` in the app and its web build (`SignupScreen`, in place of task
  06's test form): readable signed out; who is joining (my child — picked when I am already its
  guardian — or me, of full age), the group wanted (only open groups, **filtered by the date of
  birth**), my phone and the other guardians, the club's questions, the notice and the rules
  (required) and one switch per purpose. Sending needs an account; the typed data live in
  `useSignupDraftStore` and survive sign-in and sign-up. An OIB is encrypted for the club before
  it is stored.
- **The request** (`SignupRequests`; `ClubSignupRequestDecide`): the secretary or the president
  approves into a group — a member record with the next number and today as the joining date,
  claimed through `MemberClaimApply` (the person is made or matched, the sender is its guardian),
  the form's consents written as rows dated when the form was sent — or asks a question back (the
  request stays open, the sender answers), or refuses with a reason (the OIB is cleared). The
  sender gets an alert and a mail, sees the status in *Moji klubovi* and on the form, and can
  withdraw. In the console: *Upisi*; in the app: "Klub" mode ☰ → *Upisi*. Audited as
  `signup.decide`.
- **Privole** in ☰ (app and web build): per member I sign for, each purpose with its state and
  date and a switch (a new row each time), the texts to read, the history; what is missing is
  answered in one go. After a claim, and whenever a club starts asking a new purpose or changes
  its rules, Početna shows "Privole za: …" and the claim's success state leads there.
- **The board's consents overview** (the console's *Upisi → Privole*; `ClubConsentsOverview`): per
  group, who has which consent, what is missing, who has nobody to sign; Excel export (audited as
  `consents.export`). A member's page lists every consent row.
- Tests: `signup.spec.ts` (36 tests), `bin/e2eTask11.sh` (161 checks through the API),
  `bin/e2eTask11ui.sh` (23 checks in headless Chrome over the site, the console and the app's web
  build). `app/bin/CheckLegalVersions.sh` now also holds the consent purposes and texts together.
- Demo data: `mysql/defaultData/demoSignup.sql` (NK Primjer's form and page on, two requests,
  the children's consents with one revocation).

### Changed
- `bin/e2eTask04.sh`, `e2eTask05.sh`, `e2eTask06.sh`, `e2eTask07.sh`: follow the built screens
  (the club page's "not found", ☰ Privole, the real form on `/k/<slug>/upis`, the checklist line).
  `e2eTask06.sh` also had a claim address of the wrong shape since task 10, and `e2eTask05.sh` a
  read that raced the screen; both fixed.

### Notes
- Differences from the task's wording, following the plan: "ask a question back" keeps the
  request `open` (PLAN §6 lists open / approved / refused / withdrawn); the first version records
  all six purposes and uses none yet (task 18 uses internal photos).
- No trigger guards `MemberConsents`: the database user cannot create one while binary logging is
  on. The guarantee is the procedures and the spec.

---

## [0.0.1] — Task 10: guardians, invitations and claims (2026-11-12)

### Added
- **Database version 5** (`api/mysql/transform/ver4_to_ver5.sql`, folded into `tables/`):
  `MemberInvites` (the club's invitation to claim a member record) and `MemberRequests` (a
  guardian's correction of a statutory field; "leave the club"); columns
  `ClubMembers.ClaimCodeHash / ClaimCodeExpiresAt / ClaimCodeAt / PayerUserID`,
  `MemberContacts.UserID`, `Guardians.EndReason`, `Persons.KeepGuardians / Age18NoticeAt`,
  `Clubs.PreviewSeenAt`; four alert types. All of it is in `UserDataExportGet` / `AdminUserErase`.
- **The claim** (PLAN §3.2 step 3; `mysql/proc/Claims/MemberClaimApply.sql`, the one place a
  record gets its person): a child's person is made from the record, or matched to a child the
  claimer already has (same name and birth date, with the parent's OK), and the claimer becomes its
  guardian (full; mama, tata or skrbnik); a record that has a person gets one more guardian of the
  same person (the second parent); an adult member, or a child's own account from 16, is the
  claimer's own person. Only in an active club; not for a former member.
- **Invitations by e-mail, in a batch** (`ClubMemberInviteBatch`, `ClubMemberInviteOne`,
  `MemberInviteWorker`): queued by the secretary, mailed by a minute job of the jobs worker **only
  for an active club** (in `setup` the batch is prepared and goes out when the club goes active);
  `<web>/invite/<token>` for 14 days, only the token's hash stored, a new one revokes the old; an
  account with that verified e-mail gets the alert "NK Primjer: Luka H." and confirms. The token
  routes (`/invites/:token`, `accept`, `signup`) know the kind `member`.
- **Claim codes and letters** (`claimRules.ts`, `claimLetters.ts`): a personal code per member,
  stored as a keyed hash with a 90-day expiry; a printable letter per member (PDF, batch) with the
  code and the QR of `<app>/p/<code>`; the claim screen's two calls (check: the name and date of
  birth; claim); a used code is dead; **wrong codes are throttled per account (5 an hour) and per
  address (20)**.
- **The secretary's route to end a guardian's link**, with a reason, audited
  (`member.guardian-end`); the club's lists show not invited / invited / letter / claimed and the
  guardians who claimed.
- **Payers** (`MemberPayerSet`, `MemberPayersGet`, `MemberFeesAccessCheck`): every guardian by
  default; a guardian names one adult, who may be a helper.
- **A guardian's corrections**: contact details and the address change at once
  (`MemberContactMineSet`); a correction of the name, the OIB or the date of birth is a request the
  secretary accepts (the field changes and `MemberChanges` logs it) or refuses with a reason;
  **"leave the club" is a request** and the club sets the end date.
- **The rule at 18** (PLAN §9 question 10's recommendation): the daily step `guardians-age18` sends
  a notice 30 days before and ends the guardians' links at 18 unless the member keeps them on
  (`PUT /persons/me/keep-guardians`).
- **The onboarding checklist's "preview" line** is built: the board opens what parents will get
  (the invitation mail, a sample letter code); nothing is sent.
- **The console**: Članovi → **Pozivnice** (`/club/members/invites`: the batch, the letters, the
  preview, the invitations) and **Zahtjevi** (`/club/members/requests`); the member's page shows the
  guardians ("Prekinite vezu"), the invitations and the requests; the list has "Povezanost".
- **The app** (and its web build): the claim screen at `/p/<code>` with a QR scanner on phones
  (`expo-camera`), the clubs' invitations on Početna, in Moja djeca and in Moji klubovi, the
  membership screen's payer, contact details, corrections, requests, "Istupanje iz kluba" and the
  keep-my-parents switch; Početna shows each person's clubs and groups.
- **The site**: `/invite/<token>` handles a club's claim invitation.
- `api/bin/e2eTask10.sh` (168 checks), `claims.spec.ts` (38 tests), `bin/pdfClaimCodes.js`,
  `mysql/defaultData/demoClaims.sql` + `bin/seedDemoClaimCode.js` (the demo seed).

### Changed
- `Claimed` on a member (lists and the member's page) now means "somebody can act for the record"
  (an own account or a guardian), not "a person is set": a record whose last guardian left is not
  claimed again.
- `GET /members/mine/:id` also returns `adults`, `myContact`, `requests` (own / full); a helper's
  row gained `IsPayer`. `GuardianEnd` drops a named payer whose link ended.
- `ClubMemberLeftSet` closes the member's open requests, invitations and claim code.
- `e2eTask06.sh`, `e2eTask07.sh`, `e2eTask08.sh`: the assertions that named the claim placeholder,
  the preview line as "task 10" and the old column lists.
- New packages: `qrcode` (API), `expo-camera` (app: **the dev client needs a native rebuild**).

### Not done / to know
- The console's and the app's new screens were type-checked and built, **not driven in a browser
  or on a phone**; the claim itself is tested through the API.
- Plan vs task: the plan's data model draws the claim invitation as a kind of `Invite`; it is its
  own table (`MemberInvites`), because a role invitation's columns do not fit it.

## [0.0.1] — Task 09: import of members from Excel and CSV (2026-11-12)

### Added
- **Database version 4** (`api/mysql/transform/ver3_to_ver4.sql`, folded into `tables/` 220–221):
  `ImportBatches` (one upload: the import log, with the kept file's key) and `ImportMappings` (the
  remembered column mapping per club). Both are in `UserDataExportGet` / `AdminUserErase`
  (`ByUserID`); `ImportBatches.FileS3Key` is in `S3ReferencedKeysGet`, prefix `imports/` is swept.
- **The import** (PLAN §4.1 step 3; `api/src/modules/core/members/membersImport.controller.ts`,
  `import/`, `mysql/proc/Import/`), for the president and the secretary:
  - upload of `.xlsx` and `.csv` (`;` `,` tab; UTF-8 and Windows-1250), 5 MB / 5000 rows, parsed in
    memory, the file kept privately; an old `.xls` is refused with what to do;
  - column guessing from Croatian headers and their variants, one-column "ime i prezime" /
    "prezime i ime", the mapping remembered per club;
  - the dry run: new / changed (which fields) / duplicate (OIB hash, else name and date of
    birth) / wrong (with the reason), warnings that do not refuse, rows that can be skipped, a
    missing group named so it can be made;
  - dates as `1.3.2015.`, `01.03.2015`, `2015-03-01`, `1. ožujka 2015.`, two-digit years and
    Excel's serial numbers; an OIB or a phone that Excel kept as a number;
  - apply in one transaction: member numbers from the counter or from the file (the counter moves
    past the highest), changed rows set only mapped non-empty fields and log statutory changes in
    `MemberChanges`, OIBs encrypted, audited as `members.import`; nothing is sent;
  - the template (`Predložak uvoza članova.xlsx`), the import log and a batch's refused rows as
    Excel (formula cells escaped).
- **`import-files-prune`**, a daily step: an upload nobody applied is dropped after 7 days, an
  applied import's file after 90.
- **The console**: Članovi → "Uvoz iz Excela" (`MembersImportScreen.tsx`), hr and en.
- **A sample file** (`api/docs/samples/clanovi-primjer.xlsx` and `.csv`, `api/bin/makeImportSample.js`):
  a made-up club's list; the demo club's import log and remembered mapping (`demoImport.sql`).
- `read-excel-file` 9.3.14 (MIT) in the API; `api/bin/e2eTask09.sh` (88 checks), `e2eTask09ui.sh`
  (11 checks), `import.spec.ts`.

### Notes
- Built on a made-up file: the pilot club's real Excel is outside step 2 (PLAN §10).
- The task's "duplicate" covers two cases: a row equal to an existing member (nothing to change)
  and a row that repeats an earlier row of the file.

## [0.0.1] — Task 08: seasons, groups, members and the statutory members list (2026-11-12)

### Added
- **Database version 3** (`api/mysql/transform/ver2_to_ver3.sql`, folded into `tables/` 206 and
  215–219): `ClubMembers`, `MemberCounters`, `MemberGroups`, `MemberContacts`, `MemberChanges`;
  `ClubGroups.PlaceID` (the free-text `Place` is matched to the club's places by name, then dropped).
- **Structure** (PLAN §4.1 step 1; `api/src/modules/core/members/structure.controller.ts`,
  `mysql/proc/Structure/`): seasons (one current), groups (sport, born from–to, place, takes new
  members) with coaches main / assistant, and **"Nova sezona"**: a preview, then the copy of the
  current season's groups by their group key with the age limits moved on, the coaches carried
  over and the members moved (by age on request), history kept. Routes under `/clubs/:id/seasons`
  and `/clubs/:id/groups`.
- **Member records** (`members.controller.ts`, `mysql/proc/Members/`): the statutory fields, sex,
  address, joining date, category, the club's own member number (next free, never reused: the
  counter is locked inside the insert's transaction), groups with the history of moves, the
  guardians' contacts as the club has them (with the payer), a note; left + reason (the row
  stays). `MemberChanges` logs every change of a statutory field.
- **The OIB is stored encrypted** (AES-256-GCM, context `member-oib:<ClubID>`) with a keyed hash in
  the same scope: the hash refuses a duplicate in the club and serves a search by OIB. Only the
  president and the secretary get it back. Without the key an OIB is refused (117516).
- **Who sees what, in the procedures**: three shapes of the list and of a member's page. A coach
  and a team manager get only the members now in their groups, with no OIB, no address and no
  note; the treasurer names, groups and payer contacts.
- **The statutory members list** (PLAN §4.2): `GET /clubs/:id/members/export` as PDF (the club's
  name, OIB, address and the day in the header; numbered pages; Noto Sans) and Excel
  (`write-excel-file`, added to the API), for a day, with or without former members; an Uprava
  feature through `ClubPlanCheck` (free now); every export audited as `members.list-export`.
- **For members**: `GET /members/mine`, `/members/mine/:id` (through the new `MemberAccessCheck`)
  and `GET /clubs/:id/members/for-members`: with the club's switch "members see the list" on, a
  member of full age gets the names and categories of the members of full age; off (the default),
  the app says "Popis članova dostupan je na uvid kod tajnika".
- **Console**: "Članovi" (search, filters, what is missing as counts, add, a member's page with
  edit, move between groups, left / back, the log, and the "Popis članova" export panel) and
  "Grupe i sezone" (seasons, groups, coaches, "Nova sezona" with its preview).
- **App** (and its web build): "Klub" mode's Grupe tab with rosters (status icons are grey
  placeholders in one component until tasks 12, 16 and 20) and the member's page per role; the
  member search for the president and the secretary; in "Moje", Moji klubovi › Članstva with the
  record and the members list for members.
- Library: `membersService`. Error codes 42071–42087 and 117501–117517 (hr, en).
- Demo data: 39 member records for NK Primjer (`mysql/defaultData/demoMembers.sql`,
  `bin/seedDemoOibs.js` for the encrypted OIBs), loaded by `bin/seedDemo.sh`, also into a
  database that already holds the demo data.
- Tests: `members.spec.ts` (31 specs), `members.db.spec.ts` (the counter under parallel inserts,
  `MEMBERS_DB_SPEC=1`), `bin/e2eTask08.sh` (157 checks).

### Changed
- The onboarding checklist's `structure` and `members` lines are built: they block "go active"
  until a current season with an active group and a member exist. `ready()` in `e2eTask02.sh` /
  `e2eTask03.sh` and the checks of `e2eTask05/06/07/07ui.sh` follow.
- A role's `GroupIDs` (`GET /clubs`, `GET /clubs/:id/roles`, `PUT /clubs/roles/:id/groups`) are the
  current season's groups; `GET /clubs/:id` lists every season's groups with `IsCurrent`,
  `PlaceID`, `PlaceName` and `GroupKey` (no `Place` text any more).
- `PersonEraseIfOrphan`: a child a club's member record points at is kept when its last guardian
  goes. `UserDataExportGet` and `AdminUserErase` cover the new tables (the club's records are
  never deleted with an account).
- CORS exposes `Content-Disposition` (a downloaded file's name).

---

## [0.0.1] — Task 07: club onboarding (the register lookup, the club request, the tax profile, the checklist) (2026-11-12)

### Added
- **Database version 2** (`api/mysql/transform/ver1_to_ver2.sql`, folded into `tables/` 210–214 and
  29): `RnoLoads`, `RnoRegistry`, `RnoStaging`, `ClubRequests`, `Places`; `Notifications.Type` gets
  `club_request_approved` and `club_request_refused`.
- **The RNO register** (PLAN §3.1 step 1): our copy of the Ministry of Finance's public CSV,
  uploaded by hand by our admin. `POST /clubs/admin/rno/dry-run` parses the file (`rnoCsv.ts`: the
  separator, UTF-8 or Windows-1250, columns found by header, every OIB's check digit), stages the
  rows and answers the counts (new, changed, gone, refused) with a sample; `POST
  /clubs/admin/rno/apply` applies it by the dry run's token. A missing row is marked gone, never
  deleted. `GET /clubs/admin/rno` shows the last load and searches. No job fetches the file.
  **Built on a made-up sample**, `api/docs/samples/rno-sample.csv` (16 rows).
- **The lookup by OIB**: `GET /club-requests/lookup/:Oib` (signed in; 10 a minute per account,
  117032): the checksum, then "is this club in already" (117021 "ask your president for an
  invitation", 117022 a request waits), then the register; not found = the fields are typed.
- **The club request**: `POST /club-requests` (the OIB, the looked-up or typed data, the whole tax
  profile, the role the asker holds, the president's e-mail when that is somebody else) makes the
  club's row in `requested` and a `ClubRequests` row; `GET /club-requests` is the asker's status.
- **Our admin's approval**: `GET /clubs/admin/requests`, `GET /clubs/admin/requests/:id` (what was
  typed, the register's row beside it, the contract record), `POST …/approve` (needs a signed DPA
  **with its PDF** on the club's contract record, 117024; the club becomes `setup`, the asker gets
  the role, the president is invited when it is somebody else) and `POST …/refuse` (a reason; the
  requested club's row goes, so the OIB may ask again). All audited; an alert and a mail to the asker.
- **The tax profile's switches in one function**: `taxSwitches()` in the API's `clubRules.ts` and
  the library's `clubsService.ts`, and the proc `ClubTaxSwitchesGet` (`plainCase`, `offersBooks`,
  `fiscalNotice`); `GET /clubs/:id` sends it to the board as `tax`.
- **Club data**: sports with their medical interval (`POST/PUT /clubs/:id/sections`, 1–24 months),
  places (`/clubs/:id/places`: field, hall, other), the safeguarding contact (`PUT
  /clubs/:id/safeguarding`: somebody with a role in the club, 117027).
- **The onboarding checklist**: `ClubChecklistState` works the eleven lines of PLAN §3.1 out from
  the club's data; `GET /clubs/:id/checklist` (the board) and `GET /clubs/admin/:id/checklist`.
  Lines whose task is not built (structure and members 08, fees 12, sign-up form 11, the preview
  10) say so and do not block. **Go active**: `POST /clubs/:id/go-active` (the president,
  audited) and our admin's status switch, both only with every checkable ● line green (117025).
- **The console**: "RNO registar", "Zahtjevi klubova" (list and request), "Pokretanje kluba" (the
  board's checklist with "Aktiviraj klub"), the checklist on our admin's club page, and three new
  panels in Postavke kluba (Sportovi, Mjesta, Osoba za zaštitu djece) plus the fiscal notice.
- **The app** (and its web build): "Prijava kluba" at `/prijava-kluba` (☰ and "Moji klubovi"): the
  lookup, the form, my requests with their status. Two new alert types.
- **The site**: "Prijavite klub" links to `/prijava-kluba` in the app's web build.
- `api/bin/e2eTask07.sh` (93 checks through the API) and `api/bin/e2eTask07ui.sh` (20 checks in
  headless Chrome); `onboarding.spec.ts` (34 jest tests).
- The demo seed: places, the register filled from the sample, one waiting request ("RK Uzorak").

### Changed
- **A club goes active only when the checklist allows it**, for our admin too: `AdminClubStatusSet`
  answers 117025 otherwise. A `requested` club has no step in the status switch any more: it is
  approved or refused through its request. `e2eTask02.sh` and `e2eTask03.sh` fill a club's
  missing lines by SQL before they switch it.
- `AdminUserErase` and `UserDataExportGet` cover `ClubRequests` (an open request of an erased
  account is withdrawn and its requested club deleted); `RnoLoads` is kept on purpose.
- New error codes 42041–42049 and 117021–117032; a new config link `fixLinks.srvLink`.

---

## [0.0.1] — Task 06: the same app on the web (routes, requireAccount, get-the-app bar) (2026-11-12)

### Added
- **The app's web build**: `npm run build:web` (also `build:dev:web`, `build:prod:web`) writes
  `dist/` with the SPA `.htaccess` and `robots.txt`; `npm run preview:web` serves it on **4975**
  like Apache will. `scripts/postWebExport.js` refuses a bundle that talks to another
  environment's API and writes the universal-link files.
- **Addresses** in one table, `navigation/webRoutes.ts`, with `navigation/webHistory.ts` (naRedu's
  by way of mojaRunda's): `/`, `/raspored`, `/poruke`, `/izbornik`, `/klub`, `/klub/grupe`,
  `/klub/poruke`, `/klub/izbornik`, `/k/<slug>/upis`, `/p/<code>`, `/prijava`, `/registracija`,
  `/djeca`, `/djeca/<id>`, and every ☰ row by its new `path` in `appTabs.ts` (`/klubovi`,
  `/clanarine`, `/privole`, `/profil`, `/postavke`, `/pomoc`, `/obavijesti`, `/klub/dogadaji` …
  `/klub/obveze`). Cold loads, the browser's back and forward; the app's own Natrag is a browser
  back.
- **Signed out, only the club's sign-up form opens** (PLAN §2.4). Sign-in is now a screen
  (`auth`, `screens/SignInScreen`) kept on top while nobody is signed in, on phones and on the
  web alike; a private address opened signed out shows sign-in and then itself.
- **`requireAccount`** (App.tsx) and the placeholder **`screens/SignupScreen`** with a small test
  form: the typed text lives in `stores/useSignupDraftStore` (per club, persisted, wiped by a
  sign-out), so it survives sign-in, sign-up with its mailed link, and a reload.
  **`screens/ClaimScreen`**: the placeholder for `/p/<code>` (task 10).
- **Get-the-app bar** (`components/GetAppBar`, `utils/getTheApp.ts`): phone browsers only, its own
  row above every screen, ✕ hides it for a day, store links from `GET /check/version`
  (placeholders until `store_url_*_naterenu` are set).
- **Open in the app**: `appLinks.js` (ids from the site's `appLinks.json`) drives
  `associatedDomains` and the Android intent filters for `/k/` and `/p/` in the dev and prod
  builds, and `.well-known/apple-app-site-association` + `assetlinks.json` in each dev / prod web
  export. `utils/appLinks.ts` + `hooks/useAppLinks.ts` open those links in the phone app.
- **Deploy (written, not run)**: `app/bin/exportAppWebToAWSgen.sh` (`TARGET=dev` default) with
  `naTerenuApp/bin/deployAppWebVersion.sh` and `basicAppWebExports.sh`.
- **`api/bin/e2eTask06.sh`**: 35 checks in headless Chrome against the preview.
  `app/bin/webPage.mjs` got `ua` and `size` steps. `testID`s on the library's registration form,
  the "sign up" link and `ScreenHeader`'s back button.

### Changed
- "Klub" mode opened by an address with no active club: the only club is set on the server and
  the screen asked for stays; with several clubs the device goes to "Moje" with the switcher
  open (before: always back to "Moje"). It waits for this session's `GET /clubs`, not the cache.
- A sign-out in a browser keeps the browser's device ID and the bar's "hidden until"
  (`utils/clearAllAppData.ts`); it used to wipe every localStorage key.
- `api/bin/e2eTask05.sh`: waits for the child's chip before reading the row of people (a race in
  the test that the faster built app exposed). It passes against the preview too
  (`APP=http://localhost:4975`).

### Notes
- The API and the database are unchanged (DB version 1). No guest sessions (PLAN §2.4).
- The mailed account links stay on the site (PLAN §1.5); the app has no such route.
- Team ID, fingerprints and store links are placeholders (`ORDERTODO.md` section 8).

---

## [0.0.1] — Task 05: the app (Expo, "Moje" and "Klub" modes, "Moja djeca") (2026-11-11)

### Added
- **The app `naTerenuApp`** (`app/src/naTerenuApp`, package `naterenu-app`, Metro 8095), weAndMe's
  Expo app by way of mojaRunda's port: bundle id `hr.naterenu.app` (`.dev`, `.code`), scheme
  `naterenu`, version gate `AppName = naterenu`, Zustand navigation. Kept: auth, profile with
  sessions, settings (language, theme, text size, alerts, privacy, export, delete account, sign
  out), help, alerts, realtime, the version gate, maintenance, offline mode, push as naRedu
  restored it. Dropped: the family organiser, modules, plans, store billing, the pay screens,
  messages, the calendar, and mojaRunda's venue, ordering, camera and sound code.
- **"Moje" mode**: Početna · Raspored · Poruke · ☰. Home has the real row of people ("Svi · Luka ·
  Ema · Ja") and placeholders naming tasks 16, 12, 19, 20 and 24; ☰ has Moja djeca, Moji klubovi,
  and placeholders for fees (12) and consents (11).
- **"Klub" mode** for a club role: "Klub: <club>" on Home and in ☰, Danas · Grupe · Poruke · ☰
  with placeholders (16, 17, 08, 18), the club's bar, ☰ by role (PLAN §2.2) and "Otvori konzolu"
  for the board. The switcher sets `ActiveClubID` on the server; another device follows.
- **"Moja djeca"**: my children with my relation, add a child, a child's adults by name and
  relation only, invite an adult (relation, guardian or helper, which children), pending
  invitations with revoke, a helper's level and removal, remove myself, the child's own account
  from 16, and an invitation I received (accept or refuse). A helper has the "what I can see" note
  and no invite button.
- **Library**: `personsService`; `testID`s on the login form and the app dialog's buttons.
- **i18n**: the `app` namespace (`assets/i18n/app/{HR,EN}.json`, 443 keys) and two help articles.
- **`api/bin/e2eTask05.sh`**: 35 checks through the API and the app in headless Chrome.
  `app/bin/webPage.mjs` got a `shot` step (a PNG of the page).
- A placeholder icon ("NT" on green, `GenerateIcons`); `eas.json` and `app.json` with empty ids
  (no `eas init`).

### Notes
- The API and the database are unchanged (DB version 1).
- The web BUILD (routes, cold loads, `requireAccount`, the get-the-app bar, universal links) is
  task 06; `npm run web` already runs the app in a browser.

---

## [0.0.1] — Task 04: the site (landing for club boards, legal drafts, mailed links, invitations) (2026-11-11)

### Added
- **The site `naTerenuWeb`** (`app/src/naTerenuWeb`, package `naterenu-web`, Vite on 5974, preview
  4974), from weAndMe's site by way of mojaRunda's port, without the family-organiser pages. In
  hr (bundled, the default) and en (its own chunk).
- **The landing for club boards** (`/`): what the app does for a club (members and the members
  list, parents and guardians, fees and slips, statements and debtors, the team's week, the
  paperwork), how a club starts, six questions, and **"Prijavite klub"**. No prices. The button is
  a mailto to the contact address until task 07 builds the club request
  (`CLUB_REQUEST_PATH` in `src/site.ts`).
- **`src/site.ts`**: the brand name, the mark's letters, the contact e-mail, the club request's
  path and the store links, in one import-free file. The texts say `{{brand}}` (i18n hands it to
  every `t()`), and `index.html` says `%BRAND%` / `%SITE_URL%` (filled in by `vite.config.ts` from
  `site.ts` and the production config), so the name and the host are typed once each.
- **Four legal drafts**, each marked "Nacrt" / "Draft" at the top, every `[…]` left to fill:
  `/terms`, `/privacy`, `/cookies`, and **`/dpa`**, the public summary of the data processing
  agreement between us and a club. Written against PLAN §3–§5: two roles (we are the controller
  for accounts, the club for its members' data), children and guardians, dates-only health and
  criminal-record data, no payments and no fiscalized receipts or e-invoices.
- **The mailed pages:** `/verifyemail/<uuid>`, `/newpassword/<uuid>` and **`/invite/<token>`** for
  the three kinds task 02 built: a club role (the club, the role, a coach's groups), a guardian
  link (who invites, the children by first name, as what: mama, tata, baka …; guardian or helper)
  and a child's own account. A new address sets a name and a password and accepts the two
  consents, then gets the store buttons (placeholders), "Otvori aplikaciju" and "Otvori u
  pregledniku". An address with an account is told to sign in; a used, revoked or expired
  invitation and a closed or paused club say so. All cold-load.
- **Placeholders** for `/k/<slug>` (task 11) and `/u/<token>` (task 13).
- `noindex`: the whole non-production build (a meta tag and `robots.txt`), every token page in
  every build (the page's meta, `X-Robots-Tag` from `.htaccess` and from the local servers,
  `robots.txt`). The SPA fallback (`.htaccess`) and the universal-link files for `/invite/*`
  (`appLinks.json`: placeholder Team ID and fingerprints) are in the build; `sitemap.xml` is
  written by the production build only.
- `app/bin/webPage.mjs`: drives one page in headless Chrome over the DevTools protocol (no
  dependency), and **`api/bin/e2eTask04.sh`**: 54 checks of the site in a real browser against the
  local API (every route, the three invitation cases of the task, dead links, verify, new password).
- `NOTICE_VERSIONS.dpa` in the library; `CheckLegalVersions.sh` checks it and the fourth page.

### Changed
- `app/bin/exportWebToAWSgen.sh` and the site's own `bin/deployWebVersion.sh` name Na Terenu's
  hosts and the right plan steps. Written, not run.
- The legal versions stay `2026-11-11` (the drafts' date is the placeholder's day); the comments in
  the API's and the library's `legalVersions.ts` now say they are the drafts'.

### Notes
- The task and the plan agree, with one remark: PLAN §1.5 puts the universal-link files for
  `/k/*` and `/p/*` on the **app** host (tasks 05–06); the site's are for `/invite/*` only, as the
  task says.
- Not checked: `.htaccess` on a real Apache (the local servers send the same headers), and the
  name itself (PLAN §10 step 1).

---

## [0.0.1] — Task 03: the library and the console (srv) from weAndMe, with clubs, roles and club settings (2026-11-11)

### Added
- `app/`: the front ends' home, as weAndMe's (by way of mojaRunda's port). `src/library` (package
  `@naterenu/library`: providers, forms, services, swagger types generated from the local API),
  `src/assets/i18n` (hr + en: the shared set with the API's 278 `errorcode` texts, two help
  articles, the console's own `srv` set) and `app/bin/` (`CheckI18nKeys`, `CheckI18nCodeKeys`,
  `CheckLegalVersions`, `GenerateIcons`, `SwaggerTypes`, the export scripts; written, not run).
  New in the library: `clubsService` and `invitesService` for Na Terenu's routes.
- **The console `naTerenuSrv`** (package `naterenu-srv`, Vite on 5973, preview 4973), in hr and en:
  weAndMe's console without the family screens, billing, plans and store products. Kept: Users,
  UserDetail (now with the club roles, the children and, on request, every adult of those
  children with "remove link"), DeletionRequests, Notifications, MailLog, Audit, System, Config,
  Announcements, Logs, Database, S3Sweep, Reference, I18n.
- **Our admin:** Klubovi (search, status filter, a new club with the OIB's check digit and the
  first president's e-mail), the club's page (the status switch behind a confirmation and audited,
  closing behind the typed name; the plan; the contract record with the signed DPA PDF; the board
  and its invitations; a small placeholder for the onboarding checklist), Ugovori i paketi (every
  club with its plan and DPA). Placeholders: Zahtjevi klubova, RNO registar (task 07).
- **The board:** the club switcher (clubs where I hold a board role), **Postavke kluba** (the
  president: club data, the tax profile and what it switches, bank accounts, contact, logo, the
  settings of PLAN §6 with their defaults), **Uloge** (invite by e-mail with a role and, for a
  coach or team manager, the groups; change the groups or the role; remove; revoke an invitation).
- **The menu per role** (PLAN §2.5) from one list, `navigation/menu.ts`; items built later show a
  placeholder naming their task. A coach or team manager who signs in gets "the console is for the
  board; open the app". An account with no club role is refused.
- **Step-up re-authentication for changing the president** (the IBAN had it since task 02):
  giving the president's role (`@RequireReauth` with `when: givesPresident` on both invite routes)
  and taking one away (`ClubRoleRemove` got `_StepUp` and answers 46901 for a president's row
  without it), for the club's president and for our admin. `api/src/modules/core/clubs/presidentStepUp.ts`.
- `api/bin/e2eTask03.sh`: the end-to-end curl run of what the console does (63 checks).
- `app/CLAUDE.md`; a "The step-up" section in `api/CLAUDE.md`.

### Changed
- `ClubRoleRemove(_ActorUserID, _ClubRoleID, _ViaConsole, _StepUp)`: one more parameter (a proc
  change only; DB version stays 1; re-import with `bin/saveProceduresInDB.sh`).
- The placeholder icon is "NT" on green (`app/bin/GenerateIcons.sh`).

### Checked
- `npx tsc --noEmit` (console and library), `npm run build:dev` (no `react-native` in the bundle,
  `dist/.htaccess` there), `bin/CheckI18nKeys.sh --all`, `bin/CheckLegalVersions.sh`.
- API: build, eslint, jest (22 suites, 206 tests), `CheckErrorCodes` (278 codes in both locales),
  `e2eTask02.sh` 196 / 196, `e2eTask03.sh` 63 / 63.
- Headless Chrome on the console against the local API and the demo seed: 109 / 109, no page
  errors, no unexpected API failures.

## [0.0.1] — Task 02: the API and the database from weAndMe, with persons, guardian links, clubs and roles (2026-11-11)

### Added
- `api/`: weAndMe's NestJS + MySQL platform, ported the way mojaRunda and iZgrada took it (package
  `naterenu-api`, ports 5190 / 5191 / 5192, hosts and bundle ids in `src/configs/hosts.ts`, hr + en,
  `Europe/Zagreb`). Kept: login, refresh, check, default, user (profile, settings, sessions,
  export, deletion request, erase), consents, notifications, pushTokens, storage (the orphan
  sweep), audit, announcements, runtime flags and maintenance, the version gate, SES mail with
  `MailLog`, S3 (the disk under `api/uploads/` locally), Expo push, socket.io (rooms per user and
  per club), the step-up re-authentication.
- **Persons and guardian links** (no family or household): `Persons` (one row per human, every
  account its own), `Guardians` (one row per (child, adult) with a relation and a level: full =
  guardian, helper), `GuardianInvites` (by e-mail, 14 days, only the token's SHA-256 stored, an
  existing account confirms), a child's own account only from 16, at most 6 adults per child, the
  rules of who removes whom, `PersonAccessCheck` (the base of `MemberAccessCheck`). Routes under
  `/persons`.
- **Clubs and roles**: `Clubs` (tax profile, status, country, slug, the settings of PLAN §6),
  `ClubBankAccounts`, `ClubContracts` (our admin; the DPA's PDF), `ClubRoles` (a role per (user,
  club); a coach's role names its groups: `GroupCoaches`), `Invites` (invitations to a role,
  iZgrada's rules), the active club (`UserSettings.ActiveClubID`), our admin's side (create a club
  with its first president's e-mail, the status switch, the plan, the contract), all audited.
  `Seasons`, `Sections`, `ClubGroups` as tables only. Routes under `/clubs`, `/clubs/admin`,
  `/invites`.
- **The club-status guard** (`ClubWriteCheck`: closed takes no writes, paused is read-only) and
  "may this club send?" (`ClubSendCheck`: a club in setup sends nothing to parents), each in one proc.
- **`ClubPlans`** (free, uprava) with `ClubEffectivePlanGet` as the one gate and `beta_all_free`
  on; the flag is switched in `PUT /admin/flags`.
- The OIB checksum in TypeScript and in a proc (`OibCheck`); an HR IBAN check (iZgrada's).
- **Field encryption** (`src/common/crypto/`): AES-256-GCM with a key from `.env` and a keyed hash
  (HMAC). Built and tested; nothing is encrypted yet.
- The reminder queue and its worker (emptied of feeders) as a minute job of the jobs worker
  (database locks; daily steps: the S3 sweep, the mail-log prune); PDF with Noto Sans and the
  PDF417 encoder (iZgrada's `common/pdf/`).
- Database `naTerenu_code` at **version 1**: 38 tables, 143 procedures; `mysql/transform/` holds
  only its README. `bin/createDBAndUser.sh`, `bin/seedDemo.sh` (the demo clubs "NK Primjer" and
  "KK Primjer" with their people, parents and children; passwords printed once),
  `bin/e2eTask02.sh` (the end-to-end curl run, 196 checks).
- Specs (22 suites, 205 tests): club roles, invitations, the active club, the status guard, the
  guardian rules (levels, who removes whom, the limit of 6, what one adult sees of another), the
  under-16 refusal, the OIB checksum on both sides, field encryption, the PDF helper.
- Docs: `api/CLAUDE.md`, `api/docs/RUNBOOK-environments.md` (written, not carried out; it says
  where the field-encryption key is kept), `api/ORDERTODO.md` (the per-release cheat-sheet),
  `api/docs/reference/` (weAndMe's households, people, messages, calendar, school, plans and
  reminders code as it was).

### Removed (PLAN §5.2)
- Every other family-organiser module with its tables, procs, DTOs, codes, mail templates, S3
  prefixes and export / erase sections: bills, birthdays, lists, notes, habits, journal, fitness,
  measurements, cycle, cars, pins, stories, jokes, location, medications, secretSanta, daysOff,
  chores, points and allowance, inventory, recipes, the modules catalogue and its guard, module
  settings; store billing, billing, `StoreProducts`, subscriptions; phone-only sign-up; weAndMe's
  54 transforms. The household is not ported. Messages, the calendar and school are not in the
  build (tasks 18, 16 and 08 port them from `api/docs/reference/`).

### Changed
- `bin/tagVersion.sh`: refuses unless Na Terenu has a repository of its own (the folder sits in
  `~/_mycode`, whose repository would otherwise be the one that gets tagged).
- Root `CLAUDE.md`: the API is built; pointer to `api/CLAUDE.md`.

---

## [0.0.1] — The project's first files (2026-11-11)

### Added
- Root: `APPVERSION.txt` (0.0.1), `bin/syncVersion.js`, `bin/tagVersion.sh`, this changelog,
  `HRCHANGES.md`, `ORDERTODO.md`, `CLAUDE.md`, `.gitignore` (no repository yet).
- `tasks/`: the task queue, listed in `myTasks/agent/schedule.json`.
- `docs/`: `IDEA.md`, `IDEA-v2.md` and `RESEARCH.md` moved here from the root.
- Ports reserved in `~/_mycode/_docs/PORTS.txt`: API 5190 / 5191 / 5192, Metro 8095, console
  5973 / 4973, site 5974 / 4974, web app preview 4975.
