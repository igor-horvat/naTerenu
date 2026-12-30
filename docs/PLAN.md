# Na Terenu: the plan

The plan every build task follows: the first version, the data model, the phases and the build
tasks. State **2026-11-11**. Written in task 01; changed the same day: guardian links per child
instead of a family record (§8 decision 9).

- **Built on:** [`IDEA-v2.md`](IDEA-v2.md) (all features; written under the working name mojKlub;
  "IDEA" below) and [`RESEARCH.md`](RESEARCH.md) ("RESEARCH §x" below), and the decisions of
  11.11.2026 (§8).
- **Model:** `~/_mycode/mojaRunda/docs/PLAN.md` for the structure, and the mojaRunda and iZgrada
  build tasks for the way the build is split.
- **Not legal or tax advice.** Legal points come from the research, which has the sources. Where
  this plan adds something the research did not check, it says **not researched**. Where it is our
  own choice, it says **Proposal**; every Proposal that matters is an open question in §9.
- **Documents only so far.** No code exists. No git repository (decided 11.11.2026): the build
  tasks never `git init` and never commit.

**At a glance**
- One app for many clubs. A person has one account and a role per (user, club). A parent handles
  the children, in several clubs; a child gets an own account only from 16. **Each adult is tied
  to each child separately** (mum, dad, perhaps a grandmother or grandfather): there is no
  "family" record (decided 11.11.2026, §8 decision 9).
- **The club is the controller of its data and the receiver of its money.** We are the club's data
  processor (a data processing agreement with every club). Fees are paid by bank transfer straight
  to the club's own account; we hold no money.
- **The first version** is what one pilot club needs to stop using Excel, Viber and paper slips:
  the club's setup (found by OIB), members and their guardians, the statutory members list, groups and
  seasons, import from Excel, the sign-up form with consents for children, fee plans, HUB-3A slips
  with HR01 references, bank statement matching, reminders, the calendar with RSVP, attendance,
  chat with the safeguarding rules, announcements, medical certificates, the coach register,
  criminal-record certificates, treasury entries with the two main books as PDF, simple polls and
  the register of decisions.
- **Moved out of the first version** (IDEA "Suggested order" step 1 had them; §7 says why): card
  payments and KEKS Pay, the G-PR-IZ-NPF export, the invoice books and the asset list, the year
  lock with a signed PDF. They are Phase 2, and the pilot's first year-end needs them.

---

## 1. Architecture

### 1.1 The parts

weAndMe's construction for everything (decided 11.11.2026), as mojaRunda, iZgrada and naRedu took
it.

| Part | Folder | What it is | Who uses it | Where it runs |
|---|---|---|---|---|
| **api** | `api/` | NestJS + MySQL (mysql2); logic and access checks in stored procedures; socket.io, Expo push, SES, S3, PDF (slips, books, lists), the jobs worker. It builds the slips, reads the bank statements and keeps the audit of sensitive data | everything below | the Staronaut box (dev, prod) |
| **app** | `app/src/naTerenuApp/` | Expo (React Native) app, Zustand navigation (not expo-router). Parents, players, coaches and the board in one app | everyone, every day | App Store, Google Play |
| **app on the web** | same folder, `expo export --platform web` | the same app in the browser (naRedu task 05, mojaRunda task 08), **so a parent can sign a child up, answer an invitation or open a slip without installing**, and a coach or treasurer can work on a laptop | parents without the app; staff at a desk | static files on the box |
| **srv** | `app/src/naTerenuSrv/` | Vite + React console, for management, **built twice since task 75**: `klub` for the clubs, `staff` for us (§2.5) | the club's board (president, treasurer, secretary) on klub; our admin on admin | static files on the box, two hosts |
| **web** | `app/src/naTerenuWeb/` | Vite + React site, for information: landing, a club's public page, the slip by link, legal texts, mailed token pages | the public, parents | static files on the box |
| **library** | `app/src/library/` | shared providers, services, forms, types (the Vite apps deep-import only) | all three front ends | — |
| **assets** | `app/src/assets/` | i18n (hr, en), help articles, icons drawn in code | all three front ends | — |

**Layout** (as weAndMe):

```
naTerenu/
  docs/                      IDEA-v2.md, RESEARCH.md, PLAN.md (IDEA.md: old, names only)
  tasks/
  api/                       NestJS + MySQL
    src/common/              auth, database, mails (SES), s3, push, realtime, pdf, jobs, legal, crypto
    src/modules/core/<m>/    one folder per module
    mysql/tables/ proc/ transform/ defaultData/    currentDBversion.txt
    bin/                     createTablesInDB, saveProceduresInDB, ensureSecrets, deploy, Check*
    docs/                    runbooks; reference/ (weAndMe code kept as a model)
  app/
    src/naTerenuApp/         Expo: everyone, also built for the web
    src/naTerenuSrv/         Vite + React console
    src/naTerenuWeb/         Vite + React site
    src/library/  src/assets/
    bin/                     CheckI18nKeys, CheckLegalVersions, GenerateIcons, export scripts
  bin/                       syncVersion.js, tagVersion.sh
  APPVERSION.txt  CHANGELOG.md  HRCHANGES.md  ORDERTODO.md (the release agenda, then what waits for the owner)
  PUBLISHNEWcode.md  PUBLISHNEWdev.md  UPUTE.md   the release documents (task 29: as weAndMe's)
```

### 1.2 Names
- **Internal name** (folders, DB, pm2): `naTerenu`. DB `naTerenu_code` / `naTerenu_dev` /
  `naTerenu_prod`, DB user `naTerenuDbUser`. Server homes `~/naTerenu_dev`, `~/naTerenu_prod`.
  pm2 `naTerenuApiDev` (dev) and `naTerenuApiProd` (prod).
- **Packages:** `naterenu-api`, `naterenu-app`, `naterenu-srv`, `naterenu-web`.
- **Public name:** **Na Terenu**. **Not checked** (domain, stores, trademark: outside step 1). If
  the check fails, only the user-facing text and the hosts change; the identifiers stay.
- Bundle id / Android package **`com.staronaut.naterenu`**, with `.dev` and `.code` as in weAndMe
  (decided, §8 decision 13; task 34). Until task 34 this plan proposed `hr.naterenu.app`. The id
  does not depend on the name check: it is the company's namespace, so the public name and the
  hosts can still change, and the id cannot after the first store build. Scheme `naterenu`
  (Proposal; a placeholder until the name is checked).
- **Expo account (`owner`):** the team **`staronauts-team`**, for both EAS projects (dev, prod;
  §8 decision 13). Until task 34 this plan said a personal Expo account (§10 step 14).
- **Version gate** `AppName` values: `naterenu` (the app, native and web), `srv`, `web`. **Both console builds
  (klub and admin, task 75) send `srv`**: one version gate, one session length (8 hours), the same sessions list.
- **Code is in English** (tables, procedures, routes); the user interface is Croatian first, then
  English. The glossary (§1.7) gives the code name for each term.
- **Module names in the UI** (IDEA): Svlačionica (chat), Blagajna (treasury), Uprava (the board's
  paperwork), Glas kluba (polls now, votes later).

### 1.3 Ports
Reserved in `~/_mycode/_docs/PORTS.txt` on 11.11.2026 (marked "reserved, not built"; outside step
16 marks them built).

| What | code (Mac) | dev (server) | prod (server) |
|---|---|---|---|
| API | **5190** | **5191** (127.0.0.1) | **5192** (127.0.0.1) |
| Metro (the app, also `npm run web`) | **8095** | — | — |
| The app's web build, preview | **4975** | static | static |
| srv, admin's build (Vite dev / preview) | **5973** / **4973** | static | static |
| srv, klub's build (Vite dev / preview; task 75) | **5975** / **4976** | static | static |
| web (Vite dev / preview) | **5974** / **4974** | static | static |
| MySQL | 3306 | 3306 (127.0.0.1) | 3306 (127.0.0.1) |

Before the first deploy, check `pm2 ls` on the Staronaut box that 5191 and 5192 are free. The CORS
list of each profile names exactly these origins.

### 1.4 Profiles

| | **code** | **dev** | **prod** |
|---|---|---|---|
| Where | the Mac | the Staronaut box, `~/naTerenu_dev` | same box, `~/naTerenu_prod` |
| Database | `naTerenu_code` | `naTerenu_dev` | `naTerenu_prod` |
| Mail (SES) | only logged | SES, sandbox is enough | SES with production access (slips and reminders go to any parent) |
| Files | disk under `api/uploads/` when no bucket is set | own S3 bucket | own S3 bucket |
| Field encryption key (OIBs, chat) | a local key in `.env` | own key in `.env` | own key in `.env` (kept in the password manager too: losing it loses the OIBs) |
| Push | Expo, development | Expo | Expo |
| Demo data | the demo seed (one club, §11 task 02) | the demo seed | none |

- **No outside money or tax service exists in the first version**, so there is no production
  endpoint to guard yet. When Phase 2 adds a payment provider and Phase 4 the fiscal module, they
  come with mojaRunda's hard guard: the production endpoints exist only in the prod config and the
  API refuses to start if another profile names them.
- **Club status** (§3.1): `requested` → `setup` → `active` (→ `paused` / `closed`). A club in
  `setup` works fully for its board, but sends nothing to parents (no invitations, slips or
  reminders), so the board can import and check before anyone gets a mail.
- Each profile has its own `.env`; `bin/ensureSecrets.sh` makes new secrets. Never copy another
  project's secrets, SES or S3 keys. weAndMe's old AWS buckets and users are gone; Na Terenu needs
  its own (outside step 13).

### 1.5 Hosts and links
**The domain is `naterenu.app`** (registered 9 Dec 2026, its zone in Route 53; §8 decision 15). Until
then the plan wrote the placeholder `naterenu.hr`. The name itself is still not checked (outside step
1). All hosts live in one file, `api/src/configs/hosts.ts`, and one config per front end, so a
different domain is a change in four files (and the deploy scripts' host patterns).

| | code | dev | prod |
|---|---|---|---|
| API | `http://localhost:5190` | `https://api.dev.naterenu.app` | `https://api.naterenu.app` |
| The app on the web | `http://localhost:8095`, preview `:4975` | `https://app.dev.naterenu.app` | `https://app.naterenu.app` |
| srv, klub (the clubs' console; task 75) | `:5975` / `:4976` | `https://klub.dev.naterenu.app` | `https://klub.naterenu.app` |
| srv, admin (ours only) | `:5973` / `:4973` | `https://admin.dev.naterenu.app` | `https://admin.naterenu.app` |
| web (site) | `:5974` / `:4974` | `https://dev.naterenu.app` | `https://naterenu.app` (+ `www`) |

Static files go to `/var/www/<host>`; Apache proxies the API hosts to 127.0.0.1:5191 / 5192.

**The console has two addresses since task 75** (the owner, 23 Dec 2026): the club's board works on **klub**, and
**admin** is ours only. They are two builds of one project (§2.5). The links a mail or the app gives to the board (the
obligations' fixes, a club request approved, the background digest, the coach warnings, "Otvori konzolu") go to klub
(`fixLinks.klubLink` in the API, `web.srvUrl` in the app). Old `/club/...` and `/app-only` addresses on admin send the
browser on to the same path and query on klub. Putting the klub host on the server is task 76 (written 23 Dec 2026, not
carried out): its own archive and deploy (`klub_`, `deploySrvVersion.sh --klub`), `api/docs/RUNBOOK-environments.md` §4b on the
running box, and the site's **"Prijava za upravu kluba"** (header and footer) to the profile's klub. **No public page links admin.**

**The links** (Proposal):

| Link | Host | What it does |
|---|---|---|
| `/k/<slug>` | web | The club's public page: name, sports, groups that take new members, contact, "Upiši se" |
| `/k/<slug>/upis` | app | **The club's sign-up form** (§3.3). Opens the app if installed, otherwise the web build |
| `/p/<code>` | app | **Claiming a member**: the personal code from the club's letter or mail (§3.2). Throttled |
| `/u/<token>` | web | **The slip by link**: the HUB-3A slip with its barcode and PDF, with no account. Random UUID token, `noindex` |
| `/invite/<token>` | web | an invitation to a club role or to be a child's guardian: set a password, then open the app |
| `/verifyemail/<uuid>`, `/newpassword/<uuid>` | web | the mailed account links, as weAndMe |

- Universal-link files (`apple-app-site-association`, `assetlinks.json`) are served from the app
  host for `/k/*` and `/p/*`. The Team ID is NXRVYNS26A (filled in 9 Dec 2026); the SHA-256 fingerprints are
  placeholders the owner fills in.
- **Printed letters with a claim code must never change their address.** Print them only after
  the domain is registered and the app host is live.

### 1.6 Native modules and libraries (a minimal set)
- `expo-notifications`: push (a new message, an event changed or cancelled, RSVP reminder, a fee
  is due, an announcement). Server side as weAndMe, app side as naRedu restored it. No push on the
  web; the socket covers an open page, and e-mail covers the rest.
- `expo-camera`: scanning a claim code's QR from the club's letter (on the web the phone's camera
  opens the link anyway), and since task 78 the membership cards at check-in (§4.23). Later: tickets.
- `expo-document-picker` / `expo-image-picker`: a photo of a bill for a treasury entry, a photo in
  chat, a document for a decision.
- `expo-sharing`, `expo-clipboard`: sharing the slip's PDF or image to a banking app, copying the
  IBAN, the reference and the amount.
- A PDF417 renderer that works on native and web for the slip on screen (the API renders the
  symbol; the app shows the image). QR: the membership card's code is drawn in the app with the pure-JS `qrcode`
  matrix on `react-native-svg`, and checked with `@noble/hashes` (task 78: no native module).
- API side: `pdfkit` with Noto Sans (č ć đ š ž) and the PDF417 encoder, as iZgrada's
  `common/pdf/`; an XML parser for camt.053; an Excel reader and writer (`read-excel-file` and the
  writer in iZgrada's `buildings/import/`).
- **No card SDK and no in-app purchase.** Nothing is sold in the stores.

### 1.7 Glossary

| Term | Croatian (UI) | Code | Meaning |
|---|---|---|---|
| club | klub | `Club` | the legal person: an udruga in nearly every case (also s.d.d., d.o.o., obrt, ustanova). OIB, RNO number, tax profile, bank accounts |
| tax profile | porezni profil | `Club` columns | legal form, in VAT or not, profit-tax payer or not, single- or double-entry books. Decides what the app may generate (§3.1) |
| section | sekcija | `Section` | one sport inside a club with several (nogomet, futsal). A one-sport club has one. Since task 69 its sport is a row of the sports list (`Sections.SportID`); Ostalo keeps the typed name |
| sport | sport | `Sport` | a row of our sports list (task 69, §4.17): the code, the name in hr and en, the kind, the default medical interval in months, the order, active. Our admin adds sports and changes the names |
| sport kind | vrsta sporta | `Sport.Kind` | team (momčadski), racket (reketaški), individual (pojedinačni), other (ostalo). **The kind decides which features a club is offered** (§4.17) |
| feature | modul | `CLUB_FEATURES`, `ClubFeatureSwitch` | a set of screens a sport switches on (courts, booking, court prices, lessons, ladder, tournaments: the racket kind, tasks 70–74). Offered when the club has an active section of a kind that offers it; on when offered, built and not switched off by the president (§4.17) |
| court | teren | `Place` of kind `court` | a place members book (task 70, §4.18): the sports it serves, the surface, indoor or outdoor, lights, bookable; its hours in periods. Kept in Tereni |
| booking | rezervacija | `Booking` | a court from–to for a member or a typed name, with up to three players; booked or cancelled (who, why). Never two on one court at one time (§4.18) |
| group | grupa, selekcija | `Group` | a team or training group in a season: U11, seniori, škola nogometa. Has coaches and members |
| season | sezona | `Season` | the club's year (2026/27). Groups, fee plans and attendance belong to a season |
| member | član | `ClubMember` | **the club's record of a person**: the statutory fields, category, group. Exists with or without an account |
| member category | kategorija članstva | `ClubMember.Category` | active (aktivni), supporting (podupirući), honorary (počasni), executive (izvršni, the voting members) |
| members list | popis članova | export of `ClubMember` | the list Zakon o udrugama čl. 12 requires: name, OIB, date of birth, joining date, category, end date |
| person | osoba | `Person` | one human: an adult with an account, or a child without one. Every account has its own person |
| guardian link | veza s djetetom | `Guardian` | **one row per (child, adult)**: the relation (mama, tata, skrbnik, baka, djed, drugo) and the level. Each adult is tied to each child separately; two adults of one child share nothing else |
| guardian | roditelj, skrbnik | `Guardian.Level = full` | mum, dad or the legal guardian. Signs consents, answers RSVP, gets the slips, invites the child's other adults. **"Guardian" in this plan always means this level** |
| helper | pratnja | `Guardian.Level = helper` | a grandmother, a grandfather or another adult a guardian added: sees the child's schedule and announcements and answers RSVP. No consents, no fees, no health data, no chats (§2.1) |
| my children | moja djeca | a view over `Guardian` | the children I am tied to, in all clubs |
| account | korisnički račun | `User` | one per human, for all clubs. From age 16 |
| club role | uloga u klubu | `ClubRole` | president (predsjednik), treasurer (blagajnik), secretary (tajnik), coach (trener), team manager (voditelj ekipe) |
| our admin | administrator | `Users.Role = 0` | us, in srv |
| invitation | pozivnica | `Invite` | an e-mail link that gives a role in a club or a guardian link to a child |
| claim code | kod za povezivanje | `ClubMember.ClaimCode` | the personal code that links a member record to a person and makes the claimer its guardian |
| sign-up | upis, pristupnica | `SignupRequest` | a parent's (or adult's) request to join through the club's form; the board approves |
| consent | privola | `MemberConsent` | one per purpose and per child, signed by a guardian, revocable |
| fee plan | plan članarine | `FeePlan` | what a group pays and when: monthly, per season, per term, one-off |
| fee | članarina | `FeePlan.IncomeType = membership` | the membership fee, the same for all members of a category. A training fee (trenarina) or a camp is a different income type (§4.3) |
| charge | zaduženje | `Charge` | one amount one member owes for one period |
| slip | uplatnica | `Slip` | the HUB-3A payment order with the PDF417 barcode |
| reference | poziv na broj | `Charge.Reference` | model HR01 with the MOD11INI control digit |
| statement | izvadak | `BankStatement`, `BankTransaction` | the bank's file (camt.053 or CSV) and its lines |
| matching | uparivanje | `PaymentAllocation` | tying a bank line to the charges it pays |
| payment | uplata | `Payment` | money received: from a bank line, or cash |
| member card | kartica člana | a view | a member's charges and payments, with the balance |
| reminder | opomena, podsjetnik | `DunningStep` | "podsjetnik" before and just after the due date, "opomena" later |
| event | termin, događaj | `Event` | a training (trening), match (utakmica), tournament (turnir), meeting (sastanak) |
| RSVP | dolazim / ne dolazim | `EventReply` | the answer for one member to one event |
| attendance | evidencija dolazaka | `Attendance` | who was there, taken by the coach |
| chat | Svlačionica | `Conversation`, `Message` | group and direct messages, with the safeguarding rules (§4.9) |
| announcement | obavijest | `Announcement` | one-way news from the board or a coach, with "seen by" |
| medical certificate | liječnička svjedodžba | `MedicalCheck` | the date of the exam and "fit until". No diagnosis, no scan |
| coach register | evidencija trenera | `CoachProfile` | level, entry in the Registar stručnih kadrova, licence and its expiry |
| criminal-record certificate | posebno uvjerenje | `BackgroundCheck` | the date it was checked and that it was clear. No document |
| safeguarding contact | osoba za zaštitu djece | `Club.SafeguardingUserID` | the person in the club who gets reports of a concern |
| sensitive-data log | evidencija uvida | `SensitiveAccessLog` | who saw or changed health and criminal-record data |
| treasury | Blagajna | `TreasuryEntry` | every receipt and expenditure, cash and bank, each with a type |
| cash book | knjiga blagajne | a book over `TreasuryEntry` | cash in and out, numbered uplatnice and isplatnice, the running balance |
| book of receipts and expenditures | knjiga primitaka i izdataka | a book over `TreasuryEntry` | all money in and out, on the cash basis (single-entry bookkeeping) |
| poll | anketa | `Poll` | a quick question; always advisory |
| decision | odluka | `Decision` | a numbered decision of the assembly, the board or the president, in the register (registar odluka) |
| minutes | zapisnik | `Decision` attachment now; generated later | the record of a session |
| assembly / board | skupština / upravni odbor | `Decision.Body` | the club's bodies |
| obligations | obveze | `Obligation` | what the club still has to do by law, with dates |
| plan | paket | `Club.PlanID` | free, or "Uprava" (paid, later). Everything is free until the paid launch |

---

## 2. Roles and navigation

### 2.1 Roles
- **A role is per (user, club)** (decided 11.11.2026). One account works everywhere: a user can be
  a parent in two clubs, a coach in one of them and the treasurer of a third. Roles are never in
  the JWT: every procedure checks the caller's role in that club, and no route trusts a club ID or
  a member ID from the request without that check (weAndMe's rule).
- **Three kinds of standing**, checked in one place each:
  1. a **club role** (`ClubRole`): given by the club. A coach's and a team manager's role names the
     groups it covers;
  2. **acting for a member**: the caller is that member's own person, or has a **guardian link**
     to that member's person (`MemberAccessCheck`, which also answers with the level: full or
     helper). The club never gives this by hand: it follows from the link, and every link is to
     one child;
  3. **our admin** (`Users.Role = 0`).
- A user may hold several roles in one club (a coach who is also a parent there).

| Role | Set by | Can |
|---|---|---|
| **president** (predsjednik; the zastupnik) | our admin at onboarding, then another president | everything in the club: all of the treasurer's and the secretary's rights, club data and the tax profile, roles, criminal-record certificates, the sensitive-data log, decisions, closing the club |
| **treasurer** (blagajnik) | the president | fee plans, charges, slips, statements and matching, cash, reminders, debtors, treasury and the books. Sees members' names, groups and payer contacts; **not** health or criminal-record data |
| **secretary** (tajnik) | the president | members and the members list, sign-up requests, groups and seasons, import, invitations, consents overview, medical certificates, the coach register, announcements, polls, the register of decisions. **Not** amounts owed (only "owes / doesn't"), not criminal-record data unless the president allows it (club setting) |
| **coach** (trener) | the president or the secretary, per group | own groups: roster, calendar, RSVP, attendance, chat, announcements to the group, polls in the group; the medical status of own players (valid / expiring / expired); the payment status as one icon per player, never amounts |
| **team manager** (voditelj ekipe) | as coach, per group | as coach, without taking attendance by default and without the medical status (club setting) |
| **parent** (roditelj, skrbnik: mama, tata) | a guardian link, level full | for each child: schedule and RSVP, attendance, fees and slips, consents, medical dates, announcements, the group's chats as a reader and writer, polls, the members list as far as members may see it |
| **helper** (pratnja: baka, djed, another adult) | a guardian link, level helper, given by a guardian of that child | for that child only: the schedule, RSVP, attendance and the announcements of the child's groups. **Not** fees and slips (unless a guardian names them a payer), consents, medical dates, chats or polls; cannot invite anyone (Proposal; open question 9) |
| **player** (igrač; own account from 16) | follows from the member record | the same for themself. Under 18 the guardians still see everything and still sign consents and get the slips |
| **fan** (navijač) | — | **nothing in the first version**: a supporting member is a member; following a club without being a member is Phase 4 |
| **our admin** | `Users.Role = 0` | srv's staff part (§2.5). Never sees health or criminal-record data, chat texts or OIBs: a read-only support view of a club hides them |

### 2.2 Who sees what, where

The rule (Proposal; open question 7): **the phone is for the week, the console is for the
paperwork**. Whatever a parent or a coach needs is in the app, and so in its web build. Whatever
needs a table, a file or a printer is in srv. The site needs no account.

| | **app** (store) | **app on the web** | **srv** (klub; our admin: admin, task 75) | **web** (site) |
|---|---|---|---|---|
| **Parent** | Home per child (next event with RSVP, open fees, news, warnings), the schedule, chat, announcements, fees with the slip (barcode, copy, share), consents, the child's attendance and medical dates, polls, my children (add a child, the child's other adults) | The same. Reached from the mailed links too: the sign-up form, the claim code, RSVP, the slip. **No push**; e-mail instead | — | The club's page, the slip by link `/u/<token>`, the invitation page, legal texts |
| **Player (16+)** | as parent, for themself | same | — | same |
| **Coach** | "Klub" mode: today's events, attendance, the group's roster with status icons (RSVP, medical, fees), new events and changes, cancel with one tap, chat, announcements to the group, polls | The same, on a laptop | — | invitation page |
| **Team manager** | as coach, by the club's setting | same | — | invitation page |
| **Secretary** | "Klub" mode: member search, sign-up requests to approve, announcements, expiring medical certificates, the obligations list | same | Members and the members list (PDF, Excel), import, invitations and claim-code letters, groups and seasons, the sign-up form and its questions, consents overview, medical certificates, the coach register, announcements, polls, the register of decisions, obligations | — |
| **Treasurer** | "Klub" mode: who owes (list), a member's card, record a cash payment, the cash balance | same | Fee plans, the monthly charge run, slips (batch PDF, mail), statement import and matching, cash, reminders, debtors, treasury entries, the books (PDF, Excel), exports for the accountant | — |
| **President** | all of the above, plus approvals | same | all of the above, plus: club data and tax profile, bank accounts, roles, criminal-record certificates, the safeguarding contact, the sensitive-data log, club settings, the club's export, the contract with us | — |
| **Fan** | — | — | — | the club's public page |
| **Our admin** | — (as any user) | — | Clubs with their onboarding checklist, club requests to approve, the RNO register import, contracts and plans, a read-only (audited) support view of a club, plus weAndMe's console: users, deletion requests, notifications, mail log, audit, flags, maintenance, versions, announcements | — |

### 2.3 The app's navigation
**The app is built for one hand** (§8 decision 14; tasks 46–66, `docs/LAYOUT-ONE-HAND.md` §1, §2): everything on a screen
can be tapped with one thumb, on a phone and in the web build alike. Every page has the same shape, top to bottom: **the
answer** (a large value or word with one line of context), **tiles** (76 pt, at most five),
**rows** (56 pt) where the page is a list, **the main action** as a full-width button at the bottom (50 pt, above the tab
bar and the keyboard; two side by side when the page asks, or for Dolazim · Ne dolazim), **Više** (rows to what moved one
tap deeper) and **Što je ovo?** (the last row). These are Srednja's sizes: **Postavke › Prikaz › Veličina** (Manja ·
Srednja · Veća) scales them, and at every step no target is under 44 pt and no text under 11 pt.
- **Nothing was deleted; what is not used every day moved one tap deeper**, to a row under **Više** at the end of the page
  it belongs to (the paperwork under Izbornik's Više, below; the board's other lines under Danas' Više › Što čeka upravu;
  Uredi termin and Otkaži termin under Termin's Više; …).
- **Who sees what did not change.** The API decides on every call (its `View`, `my.Can…`, a guardian's `Level`; the
  logged looks at health and criminal-record data are made exactly as before), and every Izbornik row shows to exactly the
  roles of `navigation/appTabs.ts` (`MOJE_MENU`, `KLUB_MENU` and each row's `roles`, §2.2): `utils/menuView.ts` only places
  the rows, and its test writes out every role's. Hiding a row is a convenience.
- **Pushed pages.** The top bar is ‹ Natrag, the title and, where a page has one, a round button (a conversation's ⓘ);
  the page's action is its bottom button. **A form
  asks one question per screen** (Novi termin, Nova anketa, Upis u klub, Prijava kluba, Kod za povezivanje, Dodaj dijete,
  Obriši račun …): choices as big buttons, days, times and numbers by − / +, typing only where nothing else works (a name,
  a contact, an OIB, an amount, a title or a text, a reason, a search, a code, a password); each step replaces the last
  inside one page (‹ Natrag, the edge swipe, Android back and Esc on the web go back one step), the last step's bottom
  button does it, and leaving with answers asks. **A question before an action** (delete, cancel, withdraw, refuse, close,
  remove, leave) is asked on the page itself: the page turns into the question, with **Odustani** and the action as two
  big buttons (the sign-out question stays the library's dialog). A switch is a whole row that says Uključeno /
  Isključeno; colour always comes with its word ("Dolazi", "duguje", "istekla", "Novo").
- **Što je ovo?** (`screens/WhatIsScreen`, a pushed page with no web address): a page's lead texts, hints and footnotes,
  one after another, then a "Kako: …" row for each help article the page links to, **Gotovo** at the bottom; with no text
  and one article the row opens the article itself.
- **Two modes, four tabs each** (`navigation/appTabs.ts`): **"Moje"** (everyone) **Početna · Raspored · Poruke · ☰
  Izbornik** (Home · Schedule · Messages · Menu); **"Klub"** (only with a club role) **Danas · Grupe · Poruke · ☰
  Izbornik** (Today · Groups · Messages · Menu). Switching is one tap with no question, on Početna's **Klub: NK Primjer**
  tile or Izbornik's mode tile, and lands on the mode's first tab (Početna, Danas). The mode is the device's own and
  survives a restart (a coach's phone opens on Danas); a sign-out, or no club role left, brings it back to "Moje".
- **Izbornik** (☰, both modes; task 48, `screens/YouScreen`, its rules `utils/menuView.ts`), with ❓ Pomoć and ⚙️ Postavke
  as its header's round buttons, top to bottom:
  1. **the account tile** (the photo or the initial, the name, the e-mail) → Profil (it replaced the header's 👤);
  2. **the mode tile**: in "Moje", with a club role, **Klub: NK Primjer** · "Grupe, dolasci, članovi" (**Klub: odaberite
     klub** with several clubs and none active, which opens Moji klubovi; off offline, with its line); in "Klub", **Natrag
     u Moje** · "NK Primjer · Trener, Blagajnik" (it works offline), with a row **Promijeni klub** under it for roles in
     several clubs and **Otvori konzolu ↗** (srv: "Konzola je za papirologiju uprave …") for the board;
  3. **the rows of the mode**, each with its one-line description and a count in words where it has one (Obavijesti
     "Nepročitano: 3", Moja djeca "Poziva: 1"); in "Klub" the team's week first;
  4. **Više: the paperwork**, one tap deeper;
  5. **Što je ovo?** (the mode's hints, "Kako: Način „Klub” za trenere i upravu").

  **Prijavi zabrinutost is first-level in both modes** (a child at risk is never one tap further). The rows as built; each
  role sees exactly the rows it saw before the redesign, several roles in one club see all their roles' rows in this
  order, and every "Klub" first level ends with Obavijesti, Pomoć, Postavke and Prijavi zabrinutost:

  | Izbornik | first level | under Više |
  |---|---|---|
  | "Moje" (everyone, whatever the roles) | Moja djeca, Moji klubovi, Članarine i uplate, Obavijesti, Pomoć, Postavke, Prijavi zabrinutost | Privole, Odluke kluba, Glasanja (task 80), Volontiranje (task 83), Posebno uvjerenje, Prijava kluba |
  | "Klub", president | Termini, Dolasci, Popis grupe, Obavijesti kluba, Ankete, Upisi, Članovi | Dužnici, Blagajna, Liječničke svjedodžbe, Obveze kluba, Odluke, Zaštita djece |
  | "Klub", treasurer | Članovi | Dužnici, Blagajna, Obveze kluba, Odluke, Zaštita djece |
  | "Klub", secretary | Termini, Dolasci, Obavijesti kluba, Ankete, Upisi, Članovi | Liječničke svjedodžbe, Obveze kluba, Odluke, Zaštita djece |
  | "Klub", coach | Termini, Dolasci, Popis grupe, Obavijesti kluba, Ankete, Moj profil trenera | Liječničke svjedodžbe, Odluke, Zaštita djece |
  | "Klub", team manager | Termini, Dolasci, Popis grupe, Obavijesti kluba, Ankete, Moj profil trenera | Odluke, Zaštita djece |

  Zaštita djece shows to every club role, as before; the API answers only the safeguarding contact and the president.
  **A feature's rows (task 70, §4.17 step 6) come only while their feature is on**: Rezerviraj teren in "Moje" after Moji
  klubovi (for a person with a club that has booking on), Tereni in "Klub" after Dolasci for the president, the treasurer (its
  first row), the secretary and the coach (never the team manager), for the active club with booking on.
  "Obavijesti kluba" are the club's announcements (so no two rows are called Obavijesti). Each row has its web address
  (its `path` in `appTabs.ts`, §2.4).
- **"Moje" mode** (everyone): all my people in all clubs.
  - **Početna** (the first screen; task 48, its rules `utils/homeTiles.ts`): the title "Na Terenu" with ❓ 🔔, the greeting
    ("Dobrodošli, Ana"), the people to show (Za koga: "Svi · Luka · Ja" as three parts with one child, a row → Za koga?
    with more; none without a child); then, for the chosen person or for all, **at most five tiles**: the notices first,
    only while needed (Uvjeti: documents to accept; Obavijest: our announcement; Nova verzija; Poziv kluba, one per club
    invitation; Čeka vas poziv: an invitation to a child), then **the next occurrence** (at most two tiles, the person's
    name always in words, with **Dolazim · Ne dolazim** right under each; a third a row; Cijeli raspored a row), **Za
    platiti** per member with something open (→ the member's Članarine, a charge → its Uplatnica: task 58), **Treba vas**
    (a medical certificate runs out, a consent is missing), **Klub: NK Primjer** with a club role (the tile switches to
    "Klub") and **Imam kod za povezivanje** when the pick has no club. A tile that does not fit is a row under Više. Then
    the unopened announcements (**Obavijesti kluba**, an important one first with "Važno") and the open polls
    (**Otvorene ankete**) as rows, each with its Sve … row; **Više**: the tiles that did not fit, Klubovi i članstva, Sve o
    djetetu: Luka (a picked child), Moja djeca (no child yet); Što je ovo?.
  - **Raspored:** the calendar of all my people in all clubs, a colour per person that always comes with the person's
    name; Tjedan · Popis, ‹ · Ovaj tjedan · ›; each occurrence a tile (→ Termin) with Dolazim · Ne dolazim under it; "can't
    come" with a reason its own page, Zašto ne dolazi? (task 49, `docs/LAYOUT-ONE-HAND.md` §2 "Raspored and Termin").
  - **Termin** (an event): the answer and its facts, Dolazi li? for my members; for the staff the Tko dolazi tile (its page:
    no answer, not coming, coming, the 🩺 dot with its word, answering for a player) and the attendance sheet's tile; for a
    writer, under Više, Uredi termin, Otkaži termin (Zašto?, then the question on the page), Vrati termin and Obriši termin,
    each asking on the page (task 49).
  - **Poruke** (both modes): the chats and the announcements, with a filter per club. Since task 54 (`docs/LAYOUT-ONE-HAND.md` §2 "Poruke"):
    Razgovori · Obavijesti · Ankete one segmented control, each conversation a row (bold with its count while unread, muted and
    read-only said in words), the filter a row → Koji klub?; in a conversation **a tap on a message opens its page** (Reakcija,
    Odgovori, Kopiraj, Zatvori anketu, Prijavi poruku → the reason → "Prijaviti poruku?", Obriši za mene / za sve, each by the
    same rules as the old long-press sheet; the long press opens the same page), the reactions as text under the message, a
    chat poll's options as rows, ＋ and ↑ 44 pt, leaving with a draft asks. Since task 55: **O razgovoru** as rows (U razgovoru → the
    members → a member's page with Ukloni asking, Dodajte osobe → Dodaj odabrane asking, Utišaj razgovor a switch row, the name with
    Spremi at the bottom, Izađi and Obriši razgovor kod mene asking), **Nova poruka** (the people as rows with why, staff's Nova poruka ·
    Novi razgovor, the three-way offer and a minor's tap on staff as pages), **the chat's poll** one question per screen, the photo
    viewer's ‹ Prethodna · Sljedeća ›, and ＋ Nova obavijest / ＋ Nova anketa as the Obavijesti / Ankete segment's bottom button for the
    same writers, each segment saying when its read failed.
  - **The pages of Izbornik's rows** (who sees which: the table above): **Moja djeca** (task 59): each child a row → its page,
    a tile per club → the club's page with the next occurrences' RSVP and the guardian's rows, Odrasle osobe uz dijete its own
    page, Dodaj dijete and Dodaj odraslu osobu one question per screen. **Moji klubovi** (task 60): each club with a role a
    tile that switches to "Klub", the memberships and my sign-up requests as rows → pages, a club's invitation a tile → its
    page, under Više the claim code, join another and register a club. **Članarine i uplate** (task 58): each member a row →
    the open charges as rows, each → its Uplatnica, and Više › Ostala terećenja, Uplate, Kartica (§4.3, §4.4). Under Više:
    **Privole** (§3.3), **Odluke kluba** and **Posebno uvjerenje** (below, with "Klub" mode's pages), **Glasanja** (task 80,
    §4.25: each vote with "Imaš pravo glasa" or why not per member, Prigovor na popis, Privola za glasanje), **Volontiranje**
    (task 83, §4.28: the clubs' open actions, Prijavi se for me or a child, Privola za volontiranje, Sati za potvrdu, Zatraži
    potvrdu; the action's leader enters the hours on the action's page), **Prijava kluba**
    (§3.1). **Profil** (task 64, one hand; the account tile opens it): the name and the
    children as the answer, the photo a tile → its page (take, choose, remove asking on the page), the facts (e-mail, member since, the
    account number, the language in words), my roles per club, Ime i prezime and Telefon each a row → its question with Spremi (the
    phone cannot be removed: the API keeps it for an empty value), Promijeni lozinku, Više › Prijavljeni uređaji (a device → its
    question, Odjavi sve ostale at the bottom). **Obavijesti** (task 64): each alert a row ("Novo" in words) → its page with Otvori
    for every kind a push opens (one table for both), Označi kao pročitano and Više › Obriši asking; Označi sve pročitanim at the
    bottom; the swipe a shortcut; a failed read says so and leaves the badge. **Pomoć** (task 64): a big search, the articles as
    rows ("Pročitano" in words), an article's numbered steps, Pogledajte i, Je li ovo pomoglo? Ne · Da. **Postavke** (Settings;
    task 39 in weAndMe's order, one hand since task 65, `docs/LAYOUT-ONE-HAND.md` §2 "Postavke, O aplikaciji, Obriši račun";
    its rules `utils/settingsView.ts`; Izbornik's ⚙️ and its row): the account a tile on top (the name and the e-mail, the
    active club and my roles there, the clubs I play for, my children); then every setting a row, in this order: the profile
    (with the sessions), how to, Jezik, **Prikaz** (Tema: Sustav · Svijetlo · Tamno; **Veličina**: Manja · Srednja · Veća,
    its own question "Koliko veliko?"; Veličina teksta until task 46, §8 decision 14), Obavijesti (push, sounds), the clubs'
    announcements, Dopuštenja, Izvanmrežni način, Privatnost (my data, consents, export my data), Račun (clear the app's
    data, delete account), Odjava; **O aplikaciji last, its own page**: the version (→ Novosti) with the over-the-air
    updates, the privacy policy, the terms, the DPA, contact, and the restart as its bottom button while a fix waits. The
    push, the clubs' and the offline switches are switch rows (a failed save goes back and says so); every question is on
    the page (offline on, export my data, clear the app's data -- which says the unsent attendance it loses --, the
    deletion, its withdrawal); Odjava is a danger row (its question as before); Dopuštenja says "not used" on the web, with
    no button; **Obriši račun asks one question per screen** (what happens, with the export asking first; why you leave,
    optional; type OBRIŠI; "Obrisati račun?"), the same request as before, and an open request has Povuci zahtjev, asking.
- **"Klub" mode** (only with a club role): the active club's week and its paperwork.
  - **Danas** (the first screen; task 50, its rules `utils/todayView.ts`): the title with ❓ 🔔 and the club bar; the
    answer ("Danas: 2 termina" with the next one's time and title); then **at most five tiles**, each only when it has
    something: **Evidencija** for each of today's occurrences whose sheet I may take or that has marks (→ the attendance
    sheet in one tap; "12 od 14", "nije poslano" while taps wait), **Sljedeći termin** (→ Termin), and my role's counts as
    the API sends them (**Upisi** "3 za odobrenje": the president, the secretary; **Dužnici**: the president, the
    treasurer; **Blagajna** "Brzi unos": the roles that see Blagajna; **Obveze**: the board). A tile that does not fit is a
    row under Više; the secretary's debtor count is a line to read. Then the week as rows (each → Termin: its RSVP list
    behind the Tko dolazi tile, the sheet's tile; task 49), **＋ Novi termin** a row after them (the writers), **Moje grupe**
    (a coach's and a team manager's groups as rows → the roster), **Više** (**Što čeka upravu** for the board: the other
    lines of the board's day, the console's ↗), Što je ovo?. **Termini** (☰ › Termini): the four weeks as the same rows
    with their Evidencija tiles, Grupa: → Koja grupa?, ＋ Novi termin at the bottom. **Novi termin / Promjena termina** (task 53,
    `docs/LAYOUT-ONE-HAND.md` §2): one question per screen -- Koja grupa? (the only group preselected and skipped), Gdje?,
    then the summary, whose rows open Koji dan? (− / +, Drugi dan… typed), U koliko sati? (± 15 min), Vrsta, Naziv,
    Protivnik, Okupljanje, Napomena, Ponavlja se and Pitaj tko dolazi (switch rows); Spremi termin at the bottom; a series'
    edit asks Što mijenjate? first; leaving with answers asks; Spremljeno shows the clashes with a way back to the summary.
  - **Grupe:** my groups (all, for the board), the roster with status icons, a member's page. Since task 52 (one hand,
    `docs/LAYOUT-ONE-HAND.md` §2): each group a row ("neaktivna" in words); the roster's answer, Sljedeći termin a tile, the
    group's conversations as rows, the board's coach-register warnings a row to their page, each member a row whose line says in
    words what needs attention ("🩺 istekla · 💶 duguje", "sve u redu") beside the three dots, Više › the parents' chat as a
    switch that asks before it closes; the member's page: the record as lines, then rows -- Poruka igraču i roditeljima,
    Članarine (its page, Naplati gotovinu at the bottom), Dolasci, Liječnička svjedodžba (the row is "Prikaži": one logged
    look), Nazovi / Pošalji e-poštu --, Više › Grupe, Povijest grupa; ☰ › Članovi: a 50 pt search, the members as rows.
  - **The pages of Izbornik's rows** (who sees which: the table above; Termini is under Danas, Popis grupe and Članovi
    under Grupe, Dolasci in §4.8): **Moj profil trenera** (a coach, a team manager; task 53): the name
    and the groups, the club's entries as lines, Upozorenja and Moji prijedlozi as rows to their pages, **Predložite izmjenu**
    at the bottom → Što mijenjate? (each field its own question: − / + for the levels and the hours, switches, dates by
    − / +, typed for the numbers and the mentor) → Pošalji prijedlog, only the changed fields.
    **Obavijesti kluba** (PR SE C TM; task 56, `docs/LAYOUT-ONE-HAND.md` §2 "Announcements"): the club bar, each announcement a row
    with its state in words and how many opened it, **＋ Nova obavijest** at the bottom. **Nova obavijest**: the title (the keyboard
    up at once) and the text on one page, **Pošalji** at the bottom above the keyboard with why it cannot go yet, **Kome** a row
    with the audience prefilled as before and how many it reaches ("U11 · roditelji · 14 osoba") → Kome? (the scope, the groups,
    the four audiences as switches, the count, Gotovo), Više › Slike (up to five) and Važna obavijest; leaving with a text asks.
    The quick announcement to one's group is 5 taps from Danas (6 before). **An announcement** (both modes): the title and the
    author on top, the text following the size, the files as rows, Za and Dobili ste je kao, and Više › Prije ispravka, Tko je
    pročitao (names, never a contact), Ispravi, Povuci obavijest (its page asks, with the reason typed) for exactly whom before.
    **Ankete** (PR SE C TM; task 57, `docs/LAYOUT-ONE-HAND.md` §2 "Glas kluba"): the club bar, "Anketa: savjetodavno, nije odluka
    kluba" as the answer's line, each poll a row with its state in words, **＋ Nova anketa** at the bottom. **Nova anketa**: one
    question per screen -- Pitanje → Odgovori (2 to 10) → Kome? (the scope, the groups, the audiences as switches; the parents'
    audience is "Roditelji i skrbnici": pratnja gets no polls) → Kako? (one or several answers, anonymous, when the results show,
    how long it is open) → the summary with how many it reaches and **Postavite anketu**; leaving with a text asks. **A poll** (both
    modes): the notice on top and on each of its pages, the question as the answer, the options as big buttons (or rows when several
    may be picked), **Pošaljite odgovor** at the bottom → its own page asks "Poslati odgovor?" with the answer and Odustani · Pošalji
    odgovor (it is sent once and final); Rezultati and Tko je što odabrao (a named poll's asker, the president, the secretary) are rows
    to their pages; Više › Zatvorite anketu asks on its page. **Odluke** ("Klub" ☰ › Više) shows the active club's decisions (task
    57; "Moje" ☰ › Više › Odluke kluba every club's, Klub: a row with several); a decision is read only, its text following the size, the
    linked decisions and the files as rows (a decision only the board reads says so).
    **The board's money** (task 62, `docs/LAYOUT-ONE-HAND.md` §2 "The board's money"): **Naplata u gotovini** (the treasurer and the
    president, from the member's Članarine) is one page with the club bar: "Upisujete: 45,00 €" with the member, each open charge
    a switch row, Iznos (blank = the picked sum) and Tko je uplatio rows to their typed pages, **Upiši uplatu · 45,00 €** at the
    bottom (unasked), then the done state as the answer (the confirmation's number, mailed or not) with Gotovo · **Podijeli potvrdu
    (PDF)**. **Dužnici**: "Dužnika: 5" with what is overdue (the treasurer's and the president's view), the stop a tile to its
    page, Grupa: → Koja grupa?, each debtor a row (the amount in its tone with "duguje" / "duguje dugo", since when, the last
    reminder, the pause; the secretary names only, a coach the word). **Blagajna**: the balance as the answer, the warnings and
    the fiscal notice, **Brzi unos gotovine on the page** (Izdatak · Primitak, the amount, the kinds as big buttons, Opis and the
    partner and the bill's photo as rows, the photo removable) with **Spremite unos** at the bottom, the saved entry's number and
    its PDF as the page's notice, Više › Zadnji unosi blagajne. An expense with its kind is 4 taps from Danas' Blagajna tile.
    **The board's records** (task 63, `docs/LAYOUT-ONE-HAND.md` §2 "The board's records"): **Liječničke svjedodžbe** (the president,
    the secretary, a coach) has the counts as the answer, **Stanje:** and **Grupa:** rows to their choices and each member a row with the dot and its
    word; every read stays a logged look exactly when it was one (opening, each filter change, a pull, the return from a member).
    **Obveze kluba**: Otvorene · Zatvorene · Sve, the counts, each kind a heading with its source and law, each line a row to its page
    (where it is put right, Razlog, Bilješka where allowed, **Odbacite · Obavljeno** at the bottom), Više › Osvježite. **Zaštita
    djece** (the contact and the president): what is open, the four lists as rows to their pages (the kept copies the contact's
    only), **Označi kao riješeno** asking on its page, a kept copy opened with its typed reason. **Upisi**: Čekaju odluku · Svi, a
    request's page with its facts, Grupa as a choice, **Odobrite upis** asking on the page, Više › Postavite pitanje and **Odbijte
    zahtjev** (its reason typed, Odustani · Odbijte). **Posebno uvjerenje** ("Moje" ☰ › Više): the clubs' lists, Što je klub upisao
    and Tko je gledao as rows to their pages. **Prijavi zabrinutost** (first level in both modes): the police's 192 on top, the duty
    to report, the club, who receives it, the text with its minimum said above **Pošalji prijavu**.
  - The club in "Klub" mode is the **active club on the server** (`UserSettings.ActiveClubID`, like
    iZgrada's active building and mojaRunda's active venue), so a second device opens the same one.
- "Moje" mode never has an active club: it always shows all my people in all clubs.
- Navigation, providers, `ScreenHeader`, `SwipeBackWrapper`, the version gate, maintenance and
  offline mode come from weAndMe, with its later steps: the navigation by props (one store; `App.tsx`'s AppContent alone
  pushes, pops and switches tabs; weAndMe's task 49), the blocks and the frame (its tasks 51 and 52). **The screens under
  the top one stay mounted** (the top five; task 40, weAndMe's 41), so Back finds a page as it was left; a page's own steps
  (a list → an item → a question) are inner levels of one screen, and the edge swipe, Android back, VoiceOver's Z and Esc
  on the web go up one level first. In the web build the tabs, Izbornik's rows and most pages have their addresses (§2.4).
- **The frame** (task 47, §8 decision 14; `docs/LAYOUT-ONE-HAND.md` §1, §2): a tab's header has its title on the left
  ("Na Terenu" on Početna) and 44 pt round buttons on the right (❓ 🔔; ✏️ ❓ 🔔 on Poruke; ❓ ⚙️ on Izbornik, whose
  👤 became its account tile in task 48), the 🔔's count said in words; the footer's places are 52 pt with 12 pt labels on one line, the open one by its
  background and bold words; "Klub" mode's footer stays the club colour with white words, offline's red with the word
  OFFLINE; the club bar under a "Klub" header is a 56 pt row, a target (→ the switcher) only with roles in several clubs.

### 2.4 The app on the web
- Routes in one table (naRedu `webRoutes.ts`): `/k/<slug>/upis`, `/p/<code>`, `/raspored`,
  `/poruke`, `/clanarine`, `/klub/...` (the "Klub" mode screens), `/prijava`, `/registracija`.
- **Nothing works signed out except reading the sign-up form.** Sending it needs an account,
  because a consent must belong to a person we can name: sign-in or sign-up opens and then comes
  back to the same route (`requireAccount`, as naRedu), with what was typed kept.
- The get-the-app bar (naRedu `GetAppBar`) shows in phone browsers and can be closed for a day. It
  never blocks a form.
- **A wide window** (task 47): above about 700 pt the whole app is one centred column of at most 600 pt (no second
  column of pages); a native iPad follows the same rule by its width. **Esc** is Natrag (an inner level, a pop; nothing
  on a tab).
- Web gotchas carried over from naRedu and mojaRunda: no `Alert.alert`, token storage on the web,
  Metro `--clear`, `.htaccess` SPA fallback in every build.

### 2.5 srv
One console project, **two builds since task 75** (the owner, 23 Dec 2026): **klub** (`VITE_CONSOLE=klub`, `klub.naterenu.app`)
for the club's board and **admin** (`staff`, the default, `admin.naterenu.app`) for us. Each build carries only its own screens:
klub the sign-in, the forgotten password, `/app-only` and the club's menu; admin the sign-in, the forgotten password and our
menu (what both use, the onboarding checklist and the club's parts, is shared). The paths stay (`/club/...`). Who gets in:

| account | klub | admin |
|---|---|---|
| president, treasurer, secretary | in | refused, the new session revoked, with a link to klub |
| coach, team manager (no board role) | `/app-only` | refused, with `/app-only`'s words |
| ours (Role ≤ 1), on no board | refused, with a link to admin | in |
| ours and on a board | in, only their own clubs | in, without the club menu |
| parent, player | refused | refused |

Our admin keeps the read-only, audited support view of a club (`/admin/clubs/:id/support`), the onboarding checklist and
the club's closing on admin. Both builds send `AppName 'srv'` (§1.2). The menu depends on the roles.
- **The board:** Pregled (today, what is waiting), Članovi, Grupe i sezone, Upisi, Članarine
  (plans, charges, slips), Izvadci i uplate, Dužnici i opomene, Blagajna (entries, the books),
  Uprava (medical certificates, coaches, criminal-record certificates, obligations), Obavijesti,
  Ankete i odluke, Volonteri (task 83, §4.28: actions, volunteers, the yearly report), Postavke kluba (since task 69 with Sportovi
  and Moduli, §4.17), Paket kluba (task 84, §4.29: the president and the treasurer only). Each item appears only for the roles
  of §2.1, and an item that belongs to a feature only while that feature is on (§4.17 step 6).
- **Our admin:** Klubovi (with the onboarding checklist; since task 69 the sports and a filter by sport), Zahtjevi klubova,
  RNO registar, Ugovori i paketi, Pretplate (task 84, §4.29), Sportovi (task 69: the sports list), plus weAndMe's console (Users, UserDetail, DeletionRequests, Notifications,
  MailLog, Audit, System, Config, Announcements, Logs, Database, S3Sweep, Reference, I18n).
- Every change goes through the API's audited routes. Changing the club's IBAN, the president, or
  the criminal-record data needs the step-up re-authentication. **So does every grant of money or sensitive data**
  (task 32, 20.11.2026; the owner: "same thing ask for pass"): our admin's approvals and switches (a club created, a
  club request approved, the status switch, the plan), giving the treasurer's or the secretary's role, and naming the
  safeguarding contact. A coach's and a team manager's role never ask (`api/CLAUDE.md` "The step-up" has the whole
  list and what is left, and why).

### 2.6 web (the site)
- **Landing** for club boards: what it does, "Prijavite klub" (a link to the club request, §3.1).
  No prices in the first version.
- **A club's page** `/k/<slug>`: only what the club switched on (name, logo, sports, groups that
  take new members, contact, "Upiši se"). No member names, ever.
- **The slip page** `/u/<token>` (§4.4), legal texts (terms, privacy, cookies, the data
  processing agreement's public summary) and the mailed token pages.
- `noindex` on the dev host and on every token page.

---

## 3. Onboarding

### 3.1 A club
Who does each step, and where. srv shows the steps as a checklist per club; the club becomes
`active` only when the lines marked ● are green.

1. **Request** (a board member, on the app's web build or in the app; needs an account). They type
   the club's **OIB** (checksum checked). The API looks it up in our copy of the **RNO register**
   (`RnoRegistry`, from the public CSV at banovac.mfin.hr/rnoprt; RESEARCH §4.2) and fills in the
   name, the RNO number, the address and the legal form. Not found (an s.d.d., a d.o.o., a new
   club): the fields are typed by hand and our admin checks them. A club that already exists in Na
   Terenu is refused, with "ask your president for an invitation". Since task 60 the app asks one question per screen: OIB kluba
   (with the asker's requests under it) → the register's data, each field a row typed on its page → Pravni oblik → U sustavu PDV-a?
   → Obveznik poreza na dobit? → Knjigovodstvo (each with the live note of what it switches) → Godina osnivanja (required) → **Koji
   sport?** (task 69, §4.17: chosen rows, one or more, at most 10; Ostalo opens a typed name; under it the live line of what each
   sport switches on, "Tenis: tereni i rezervacije, privatni sati, rang-lista i turniri") → Vaša uloga (none preselected) → the
   president's e-mail and name when the asker is not the president → Napomena → Pošalji zahtjev. The request stores the sports
   (`ClubRequestSports`); our admin sees them on the request, and **the approval makes one section per sport** with the sport's
   default medical interval. Our admin's own new club in srv asks the same question.
2. **The tax profile** (the same form; ●). Legal form (udruga / s.d.d. / d.o.o. / obrt /
   ustanova); in VAT or not; profit-tax payer or not (with Porezna's rješenje); single- or
   double-entry bookkeeping; the founding year. What it switches:
   - **the plain case** (udruga, outside VAT, no profit tax): everything in the first version
     works. With single-entry bookkeeping the app also generates the books (§4.14);
   - **double-entry bookkeeping:** treasury entries and exports work; the two books are not
     offered (they are single-entry books);
   - **in VAT, a profit-tax payer, or not an udruga:** the club can use everything, but every
     money screen carries "Na Terenu ne izdaje fiskalizirane račune ni eRačune": the fiscal module
     is Phase 4. **Proposal:** the pilot is a plain-case club (open question 14).
3. **The person who asks** says which role they hold (president, secretary, treasurer) and uploads
   nothing. **Our admin approves the request** in srv after checking, by hand, that the person
   belongs to the club (the public Registar udruga names the people authorised to
   represent it; a phone call otherwise), and after the **data processing agreement** is signed (outside step 3; the signed
   PDF goes on the club's contract record; ●). The club becomes `setup`, the asker gets their role,
   and the president is set (invited if it is someone else).
4. **President, in srv: club data** (●). The official name exactly as the bank has it (Verification
   of Payee checks the account holder's name, RESEARCH §4.4), address, the **IBAN** or several
   (step-up), the RNO and Registar udruga numbers, the activity code for the books' header, logo,
   contact, the sports (each with its **medical class**: 12 or 24 months, §4.11).
5. **President: the board.** Invite the treasurer, the secretary and other board members by
   e-mail; name the **safeguarding contact** (●).
6. **Secretary: the structure** (●). The season (2026/27, with its dates), sections, groups (age
   limits, the place and usual times), coaches invited per group.
7. **Secretary: the members** (●, at least one). Import from Excel or CSV (§4.1), or typed in.
8. **Treasurer: fees.** Fee plans per group (§4.3), the opening balance of each member if the
   club starts mid-season, the opening balance of the cash box and the bank account.
9. **Secretary: the sign-up form** (optional): the questions, the groups that take new members,
   the consent texts the club uses (§3.3).
10. **A check before parents hear of it:** in `setup` the board sees everything the parents will
    get (the invitation mail, a sample slip, the first reminders) and nothing is sent.
11. **Go active** (the president; our admin for the pilot): the invitations go out (§3.2), and from
    then on slips, reminders and announcements are sent.

**When a club leaves:** the president asks; the club gets a full export (members list, charges and
payments, treasury entries and books, decisions, attendance as CSV, Excel and PDF in one ZIP, as
iZgrada's building export), its status becomes `closed`, parents keep their accounts and lose that
club. How long we keep its data after that: open question 19.

### 3.2 A person invited by the club
A member record exists before any account does (it came from the import). Linking it to a person
and that person's guardians
is a **claim**:

1. **By e-mail.** If the record has a guardian's e-mail (or the member's own, for an adult), the
   club sends the invitation in a batch (iZgrada's `inviteBatch` worker). An existing account with
   that verified e-mail sees "NK Primjer vas je povezao s članom Luka H." and confirms; a new
   e-mail gets `/invite/<token>` (14 days; a new one revokes the old), sets a password, and lands
   on the member. The claim attaches only on a **verified e-mail**, never by phone (iZgrada's
   rule).
2. **By code.** For records with no e-mail, srv prints a letter per member with a personal
   **claim code** and its QR (`/p/<code>`). The parent signs in, opens the code, checks the
   child's name and date of birth, and confirms (since task 60 one question per screen -- the member from the letter, "Tko ste
   ovom članu?" only when both ways are open, Ja sam, "Je li to isto dijete?" with a match -- ending in the question on the page,
   "Povezati se s članom Luka Horvat (NK Primjer)?" · Odustani · Poveži se, before the permanent tie). Wrong codes are throttled per account and per IP
   (iZgrada's `wrongCodeThrottle`). A used code is dead; the secretary can make a new one.
3. **What the claim does:** the member record points to a `Person`. For a child, the person is
   created (or matched to a child the claimer is already tied to, by name and date of birth, with
   the parent's OK) and the claimer gets a **guardian link** to it (level full; they say whether
   they are mama, tata or skrbnik). For an adult member, the person
   is the claimer.
4. **The child's other adults** (decided 11.11.2026: each adult is tied to each child separately;
   there is no family record):
   - A guardian opens the child in "Moja djeca" (since task 59: › Odrasle osobe uz dijete › Dodaj odraslu osobu, one question per
     screen, no relation preselected) and **invites another adult by e-mail**, with the
     relation (mama, tata, skrbnik, baka, djed, drugo) and the level (guardian or helper; mama,
     tata and skrbnik default to guardian, the others to helper). One invitation may name several
     of the inviter's children; it makes one link per child. 14 days, a verified e-mail only.
   - The club can also invite the second parent to the same member: they get a guardian link to
     the same person.
   - **Two adults of one child share only that child.** Each sees the child's other adults by
     name and relation, never their contacts and never their other children. Parents who live
     apart need nothing special.
   - A guardian can remove a helper, and themself. A guardian cannot remove another guardian: the
     secretary does that on a written request, audited (Proposal). At most 6 adults per child.
   - When a child's last guardian leaves or deletes the account, the member record goes back to
     "not claimed" (the club can invite again); a person no club points at is erased.
5. **A child's own account, from 16:** a guardian (or the club) invites the child's e-mail; the
   account is tied to the existing person, so nothing is copied. Under 16 the app refuses
   (Zakon o provedbi GDPR čl. 19; RESEARCH §4.7). At 18 the guardians' access ends unless the
   member keeps them on (Proposal; open question 10).
6. **First run after the claim:** the consents that are missing for that child (§3.3), then Home.

### 3.3 A person who signs up through the club's form
1. The parent opens `/k/<slug>/upis` (from the club's site, a poster's QR or a message). The form
   is readable without an account; sending needs one (§2.4).
2. **The form:** who is joining (me, or my child: name, date of birth, OIB, sex, address), the
   group wanted (only the groups the club opened, filtered by age), the guardians' contacts, and
   **the club's own questions** (text, choice, yes/no, e.g. shirt size, previous club). A child
   I am already a guardian of is picked, not typed again.
   **Since task 61 the app asks it one question per screen** (`docs/LAYOUT-ONE-HAND.md` §2 "Upis u klub"): who, which child,
   the name, the date of birth, sex, OIB, the address, I am the child's …, the group, my phone, each other parent or guardian
   on its own page, each of the club's questions, the notice and the rules (Potvrđujem), each optional purpose (Pristajem · Ne
   pristajem), a note, then a summary whose rows open their questions; each problem is said on its question, the step walked is
   kept in the draft with the answers, and the body sent is the old one.
3. **Consents for a child** (IDEA "GDPR and children"; RESEARCH §4.7), each its own switch (since task 61 on the form its own
   question, Pristajem · Ne pristajem), signed
   by the guardian who sends the form, each revocable later in ☰ → Više → Privole (since task 58 a switch row per optional
   purpose; what is missing asked one purpose per screen, Pristajem · Ne pristajem, then Spremite odgovore):
   - required to join: processing the membership data (this is the legal basis notice, not a
     consent: the members list is a legal obligation, GDPR čl. 6(1)(c)); the club's rules;
   - optional, **one per purpose**: internal photos (the group's chat and announcements), the
     club's public website, social media, live stream, recording archive, results with names.
   - The first version stores and shows them and **uses only the first** (photos in a group's
     chat, §4.9). The others are asked now so the club has them when Phase 4–6 needs them (club
     setting: which purposes the form asks).
   - Each consent row keeps the text's version, who signed, when, and from which device; revoking
     adds a row, never edits one.
   - For 16- and 17-year-olds with an own account: who signs which consent is the lawyer's call
     (outside step 3). Until then the guardian signs (AZOP's school opinions, RESEARCH §4.7).
4. **The request** (`SignupRequest`) goes to the secretary: approve into a group (a member record
   is made, with the next member number and today as the joining date, already claimed, with the
   sender as guardian), ask a question back, or refuse with a reason. The parent gets an alert and a mail.
5. **Medical certificate:** the new member's page shows "Liječnička svjedodžba: potrebna do
   <joining date + 1 month>" (§4.11).
6. **Under-14s:** Zakon o udrugama čl. 12(2) says a parent signs the membership of
   a child under 14; the form's sender is that signature. Whether a typed, logged-in confirmation
   is enough as "written": **not researched** (outside step 3).

---

## 4. The first version, flow by flow

Each flow: the steps, who may do what, and the rule it follows from IDEA "Must-haves and rules
(Croatia)" (**Rule:**), with the research section.

### 4.0 Rules for every flow
- **The club's record and the person are two things.** `ClubMember` is the club's (statutory
  fields, category, group, fees); `Person` belongs to the child's guardians (or to the adult
  member). The claim (§3.2) links them. A club never sees a child's other clubs; a guardian sees
  only the records of their own children.
- **Acting for a member** is one check (`MemberAccessCheck`): own person, or a guardian link to
  that person. Every parent-side procedure calls it, and it answers with the level.
- **"Guardian" means level full** (mama, tata, skrbnik) everywhere below. A **helper** (baka,
  djed, drugo) can do only what §2.1 lists; where a flow says "the child's adults" it means both.
- **Money is the club's.** Slips name the club's IBAN; payments reach the club's bank; we never
  hold or pass on money. **No fee is ever added for a way of paying** (ZPP čl. 32(5); a discount
  is allowed; RESEARCH §4.4).
- **Every income and expense line has a type**, because the type decides the tax treatment
  (RESEARCH §4.3). The first version records types and generates no receipts or invoices.
- **Health and criminal-record data are dates and a flag, never a document or a diagnosis**, seen
  only by named roles, and every look is logged (§5.8; GDPR čl. 9 and 10; RESEARCH §4.7).
- **Children:** no account under 16; a guardian acts. No adult writes privately to a minor (§4.9).
  Members' contact details are hidden from each other by default.
- **Nothing is sent while the club is in `setup`** (§1.4), and nothing is ever sent to a child's
  own address about money.
- **Amounts** are integer euro cents. **Times** are UTC in the database; due dates, books and
  slips use the Zagreb date.
- **Free now:** every feature below is free until the paid launch (`beta_all_free`, §5.1). The
  ones that will be in the paid "Uprava" plan are marked **(Uprava)**; the whole list, with the add-on Tereni, is §4.29 (task 84).

### 4.1 Members and their guardians
**Steps**
1. **Structure:** the secretary makes the season, sections and groups (name, age limits, place,
   coaches). A new season copies last season's groups (weAndMe's `SchoolClassNewYear` idea: one
   row per year tied by a group key) and moves members up by age on request.
2. **A member record:** name, surname, OIB, date of birth, sex, address, joining date, category,
   member number (the club's own, next free, never reused), group or groups, guardians' names and
   contacts as the club has them, note. End date and reason when the member leaves; the row stays.
3. **Import** (srv, iZgrada's building import as the model): upload Excel or CSV → the columns are
   guessed from Croatian headers and can be changed → a dry run shows new, changed, duplicate (by
   OIB, else by name and date of birth) and wrong rows (OIB checksum, dates) → apply. The mapping
   is remembered per club. A template file can be downloaded. Nothing is sent by the import.
4. **Invitations:** in a batch, by e-mail or as claim-code letters (§3.2). srv shows per member:
   not invited / invited / claimed, and the guardians who claimed.
5. **The parent's side** (app, "Moja djeca"): my children, add a child (before any club), the
   child's other adults (§3.2 step 4), the child's own account from 16, leave a club (a request to the secretary: the
   end date is the club's to set). The membership page (Članstvo) since task 59: the record as facts, then rows → pages (groups,
   attendance, the medical certificate, adults, the payer, my contact, the correction one question per screen, my requests, the keep
   switch, the members list, leaving, which asks on the page).
6. **Changes by a guardian:** contact details change at once (they are the guardian's own). The
   statutory fields (name, OIB, date of birth) are the club's record: the guardian sends a
   correction, the secretary accepts it.
7. **Moving and leaving:** between groups (history kept), to "left" (end date; charges stop; chats
   and calendar drop the member; the claim stays so the guardians still see the history).

**Who:** secretary and president write member records; coaches read their groups (no OIB, no
address); the treasurer reads names, groups and payer contacts; guardians and the member read
their own.

**Rule:** families (IDEA's word; here guardian links): one parent account for several children in
several clubs, two parents per child; own account only from 16 (IDEA §1, §9; RESEARCH §4.7). OIBs are stored encrypted with a
keyed hash for duplicate checks (§5.7) and shown only to the president and the secretary.

**Not in v1:** siblings found automatically (the discount is set by hand, §4.3), waitlist,
tryouts, transfers between clubs, the QR membership card, documents per member.

### 4.2 The statutory members list (popis članova)
**Steps**
1. The list is the member records, with exactly the čl. 12 fields: name, OIB, date of birth,
   joining date, category, end date. srv shows what is missing ("12 članova bez OIB-a") and
   blocks nothing.
2. **Export** as PDF (header: the club's name, OIB, address, the date; numbered pages) and Excel,
   for a date ("stanje na dan"), with or without former members. **Free, always** (task 84, §4.29: the law obliges the
   club to keep this list).
3. **For members:** the law says the list is open to all members (čl. 12(5)); AZOP says
   publishing it online needs consent (RESEARCH §4.7). **Proposal:** a member sees in the app the
   names and categories of the club's members of full age only when the club switches that on;
   otherwise the app says "Popis članova dostupan je na uvid kod tajnika". The full list is never
   on the site (open question 11).
4. Every export is audited (who, when, which date).

**Who:** secretary and president. **Rule:** Zakon o udrugama čl. 12: the list is mandatory, may
be electronic, with those six fields (RESEARCH §4.2, §5.2).

### 4.3 Fee plans and charges
**Steps**
1. **A fee plan** (treasurer): name, the season, the groups or categories it applies to, the
   amount, the rhythm (monthly with the months it runs, per season, per term, one-off), the due
   day, and the **income type**: `membership` (članarina: the same for every member of a
   category), `training` (trenarina, škola sporta: a service), `camp` / `event fee` (kotizacija),
   `other`; and **`court`** (Najam terena, task 71: the type of a court booking's charge, §4.18 step 13 -- no plan takes it,
   the treasury's codebook has it as an income of source `plan`). srv explains the difference in one paragraph and links the two opinions (PU
   20.5.2026 and 19.6.2026).
2. **Who pays what:** a plan applies to every member of its groups. Per member the treasurer can
   set a discount (percent or amount, with a reason: sibling, social, scholarship, other), an
   exemption (from–to), or another plan.
3. **The charge run:** on the 1st (club setting) a job drafts next period's charges. The
   treasurer opens the draft (amounts, discounts, who is new, who left), corrects it and
   **issues** it. Only issued charges are owed and get slips. A club can switch on "issue
   automatically".
4. **A charge:** member, plan, period, amount, due date, reference (§4.4), status: open / partly
   paid / paid / cancelled / written off. Cancelling and writing off need a reason and are
   audited. A wrong amount is fixed by cancelling and issuing again, never by editing an issued
   charge that has a payment.
5. **Opening balances:** when a club starts mid-season, one opening charge or credit per member.
6. **Credit:** an overpayment stays on the member as a credit and pays the next charge
   automatically (§4.5). Paying a credit back is a treasury expense entry tied to the member.
7. **The member card:** charges and payments in date order with the balance; in srv, in "Klub"
   mode for the treasurer, and in the app for the guardians ("Članarine i uplate": since task 58 the open charges as rows, each
   to its Uplatnica, and Više › Ostala terećenja, Uplate, Kartica; `docs/LAYOUT-ONE-HAND.md` §2).
8. **The coach's view:** one icon per player (paid / owes / owes long), no amounts.

**Who:** treasurer and president. **Rule:** fee plans monthly, per season, per term, per camp,
with discounts (IDEA §2); every income line needs a type; a članarina is the same for everyone,
and if the club gives a service for it Porezna treats it as payment for a service; a kotizacija
needs one invoice per payer (RESEARCH §4.3).

**What v1 does not do, and says so on the plan's form:** it issues **no invoice**. For a
`camp` / `event fee` plan srv warns: "Za kotizaciju je potreban račun za svakog platitelja:
izdajte ga izvan aplikacije" (invoices and the invoice books are Phase 2). Whether a plain-case
udruga must give an invoice for a `training` fee: **not researched**; the accountant answers
(outside step 4, open question 15).

**Not in v1:** instalments, one payment for all of a guardian's children, automatic sibling discounts, refunds
by card, match fees. **Task 77 (2026-12-27) built the first two and credits paid back** (§4.22): a charge split into instalments,
one slip for several children, a charge cancelled into the member's credit; card refunds and automatic sibling discounts stay later.

### 4.4 HUB-3A slips with HR01 references
**Steps**
1. **The reference.** Model **HR01**, one MOD11INI control digit over all the digits (FINA's
   rules; each part at most 12 digits, at most 22 characters with the hyphens). **Proposal:**
   `P1` = the member number, `P2` = the period `YYYYMM` (for a one-off, the month it is due),
   `P3` = the fee plan's number in the club + the control digit `K`: e.g. member 1042, March
   2027, plan 3 → `HR01 1042-202703-3K`. One charge per (member, plan, period), so the reference
   finds the charge, and `P1` alone still finds the member when the rest is mistyped. The
   algorithm and its tests come from iZgrada (`finance/reserveReference.ts`, FINA's examples).
2. **The slip's data** (HUB-3A, PDF417, v6 of September 2022; iZgrada's `slips/hub3.ts`): header
   `HRVHUB30`, `EUR`, the amount in cents padded to 15, the payer (the guardian who gets the slip,
   or the adult member; name 30, street 27, place 27), the recipient (the club's name exactly as
   at the bank, cut to 25; address), the IBAN (21), the model, the reference (22), the purpose
   code (4; **Proposal** `OTHR`, task 13 checks the ISO 20022 list), the description (35:
   "Članarina 03/2027 Luka H."). Only the allowed characters; longer texts are cut.
3. **The slip as PDF:** the HUB-3A form with the barcode, one per charge; a batch PDF for
   printing (srv), for clubs that still hand out paper.
4. **Sending:** when charges are issued, each guardian with an e-mail gets one mail per child with
   the PDF attached and the link `/u/<token>`; the app shows an alert and push. Who gets it: the
   member's **payers** (by default every guardian; a guardian can name one, who may also be a helper).
5. **In the app** (the Uplatnica, a charge's row on Članarine; "Plati" until task 58): the amount, the due date, the barcode
   large on the screen (to scan with another phone or at a bank or post office), **Copy** for the recipient, the IBAN, the model
   and reference, the amount and the description (since task 58 each a row that copies), and **Share** of the slip's PDF (the
   page's bottom button) or image (under Više) (some banking apps read a slip from a picture: which ones is **not researched**).
6. **On the site** `/u/<token>`: the same page with no account, for the parent who only reads
   mail. The token is random, per charge and payer, and dies when the charge is paid or cancelled
   (the page then says so).
7. **A changed charge** (cancelled and issued again) gets a new slip; the old link says
   "Zamijenjeno".

**Who:** the treasurer issues and sends; payers see their own. **Rule:** payment slips follow the
HUB-3A PDF417 standard (v6, 2022); references use HR01 with a MOD11INI control digit; the account
holder's name is stored exactly, because Verification of Payee checks it (RESEARCH §4.4).

### 4.5 Bank statement matching, and cash
**Steps**
1. **Import** (treasurer, srv): upload the bank's statement for one of the club's accounts:
   **camt.053** (ISO 20022 XML) or **CSV** (columns mapped once per bank, remembered). The same
   file twice adds nothing (each line is kept by the bank's own reference, or by a hash of date,
   amount, payer and reference). Which formats the Croatian banks give a club: **not researched**
   beyond "camt.053 exists" (Sportini imports it); a real sample is outside step 5.
2. **Each incoming line** is matched:
   - **exact:** the model and reference (hyphens and spaces ignored, the control digit checked,
     also when typed into the description) name an open charge → **matched**, no click needed;
   - **member found, charge not** (old period, wrong plan digit) or **amount differs:** the money
     goes to the named charge first, then to that member's oldest open charges, and what is left
     becomes the member's credit → shown as **suggested**, one click to accept;
   - **no reference:** suggestions from the payer's IBAN and name remembered from earlier matches
     (`PayerHint`), and from the description (a member's name) → **suggested**, never automatic;
   - **nothing:** **unmatched**. The treasurer picks a member and charges, or marks the line as
     not a fee (a grant, a sponsor, a donation: it becomes a treasury income entry with its type,
     §4.14), or ignores it with a reason.
3. **A match makes** a `Payment` with its allocations, updates the charges, and writes the
   treasury entry (bank account, the fee plan's income type). Undoing a match reverses all three,
   audited.
4. **Outgoing lines** become suggested treasury expense entries: the treasurer adds the type, the
   partner and the bill's photo.
5. **Cash for a fee** (treasurer or president; in srv or in "Klub" mode): pick the member and the
   charges, type the amount → a payment, a cash entry with the next uplatnica number (§4.14), and
   a **confirmation of payment** (potvrda o uplati, PDF) mailed to the payer. Coaches do not take
   cash in the first version (Proposal; open question 13).
6. **After each import** the guardians see "Plaćeno" within the same minute; reminders for those
   charges stop (§4.6).
7. **The statement screen** keeps the balance check: the statement's opening and closing balance
   against the account's entries, so a missing statement shows.

**Who:** treasurer and president. **Rule:** bank statements are matched automatically on the
reference; paid, partly paid, overdue (IDEA §2; RESEARCH §4.4). **Later:** a bank API, SEPA
direct debit, IPS request-to-pay, cards (Phase 2). **Task 77** (§4.22): a family slip's reference is a fifth case of step 2 (its
charges, oldest due first, suggested when the amount is not exact), an outgoing line pays a prepared refund of a credit, and family
cash is one entry with one confirmation.

### 4.6 Reminders
**Steps**
1. **The steps** are a club setting with defaults (Proposal): 3 days before the due date
   ("podsjetnik", push and in-app only), 7 days after ("podsjetnik", push and e-mail, with the
   slip), 21 days after ("opomena", e-mail with the slip and the member card), then monthly. Each
   can be switched off; texts are the club's, from our templates.
2. **A daily job** (one job with a lock, iZgrada's `dunning.step`) finds the charges at each step
   and sends once per step. It never runs for a club in `setup`, never on a charge that got a
   payment that day, and never before the last statement import if that was more than 10 days ago
   (srv then asks the treasurer to import first, so nobody is reminded of a paid fee).
3. **Pause:** per member (a social case, an agreement with the board), with an end date and a
   reason only the treasurer and president see.
4. **Debtors** (srv, and "Klub" mode for the treasurer): who owes what, since when, the last
   reminder, per group; export to Excel. The secretary sees only "owes / doesn't"; the coach the
   icon.
5. A reminder goes to the payers, never to the child, and never into a group chat.

**Who:** treasurer and president set and pause. **Rule:** reminders gentle, then firm, by push
and e-mail; the board sees who owes what; the coach sees one icon per player, not the amounts
(IDEA §2).

### 4.7 The calendar and RSVP
**Steps**
1. **An event** (coach for own groups; secretary and president for all): kind (training, match,
   tournament, camp, meeting, other), title, one or more groups, the place (from the club's list
   of fields and halls, or typed), start and end, the meeting time, a note, for a match the
   opponent as text. **A series:** weekly on chosen days until a date (weAndMe's recurrence,
   expanded in one place: `EventOccurrencesFill`). (Task 53: the app asks it one question per screen, the day and the times
   by − / + with no typing; a usual training is ＋ Novi termin, the place, Spremi termin: 3 taps, 4 before.)
2. **RSVP** per event or series: on or off, the deadline (hours before), "can't come" needs a
   reason or not. The guardian (or the player) answers **Dolazim / Ne dolazim** per child (task 49: a reason, where the
   event asks one, on its own page: Bolest · Škola · Putujemo send at once, another reason is typed); the
   coach can answer for someone who phoned. Who has not answered gets a reminder 48 hours before
   and at the deadline (push; e-mail if no app).
3. **Changes:** one occurrence or "this and the following". A changed time or place, and a
   **cancellation with one tap** ("Trening otkazan: teren pod vodom"), reach the group at once by
   push, and by e-mail for those without the app. (Task 49: Termin › Više › Otkaži termin, a quick reason, then the question
   on the page that names the occurrence and, for a series, what is cancelled: as many taps as before, 4 from Danas; a
   restore and a delete ask first too.)
4. **Clash warning:** saving an event that overlaps another at the same place warns and does not
   block.
5. **Views:** the parent's "Raspored" (all my people, all clubs); the coach's "Danas"; in srv a
   month view per club and place.

**Who:** as above; guardians and players read their groups' events. **Rule:** calendar with
recurring series and a place per event; RSVP with a deadline, reminders, "can't come" with a
reason (IDEA §6). **Not in v1:** calendar feeds (ICS), carpool, duty rosters, the weather.

### 4.8 Attendance
**Steps**
1. **The coach opens the sheet from Danas in one tap** (task 50): the **Evidencija** tile of each of today's trainings or
   matches whose sheet they may take ("12 od 14"; "nije poslano" while taps wait) opens it at once; Termin's sheet tile and
   ☰ › Dolasci reach it too. The sheet (task 51, `docs/LAYOUT-ONE-HAND.md` §2 "The attendance sheet and Dolasci"): each
   player with the RSVP in words and the **medical icon** with its word (§4.11). **✓ Svi prisutni (14)** is the sheet's
   bottom button, at the thumb, while anyone is unmarked: it marks the unmarked present and the "Ne dolazim" ones excused
   (pre-filled with their reason). Then a tap on each who is missing: each player's four buttons **✓ Tu · Kasni · Ispričan
   · ✗ Nema** (present, late, excused, absent; 50 pt, 10 pt apart, one tap each; two rows of two on a phone, one row of
   four in a wide window), Ispričan with its reason under the player and Spremi beside it. A player from another group is
   added as a guest from its own page (＋ Gost iz druge grupe: the search, Traži, the hit). The coaches present are switch
   rows (the base for coach hours, later); the change log is under Više; a refused tap's "Odbaci" asks first.
2. Saved at once per tap; with no connection the sheet stays on the phone and is sent when the
   connection is back, with a visible "nije poslano". **Since task 78 (§4.23 step 6)** Danas keeps today's sheets and their
   check-in lists on the phone while it has a signal, so a sheet opened in a hall with none works, a card is scanned (**Skeniraj
   iskaznice**, §4.23 step 4), and when two coaches mark one child the later mark wins and both are in the log.
3. The coach can change a sheet for 7 days; after that the secretary.
4. **Numbers:** per player (this month, the season, percent), per group, per event kind; in the
   app for the child's adults (own child only), in "Klub" mode and srv for staff; Excel export per group
   and period. In the app's ☰ › Dolasci the unsent and the last 7 days' sheets are rows (Pošalji sada at the bottom), the
   numbers under Više › Brojke dolazaka (task 51).

**Who:** coaches for own groups (team managers if the club allows); secretary and president for
all. **Rule:** attendance taken by the coach on the field in two taps (as built: Danas' Evidencija tile, then ✓ Svi
prisutni at the bottom; one tap more for each player who is missing, on that player's status button); statistics per
player, group and coach (IDEA §6). It is also the later proof for grants (RESEARCH §4.5), so a sheet is
never deleted, only corrected, and corrections are logged.

### 4.9 Chat with the safeguarding rules (Svlačionica)
Built from weAndMe's `messages` module (household chat, groups, direct; replies, reactions, photos,
read marks, mute, polls, delete for me / for everyone), with iZgrada's encryption at rest
(`chat/chatCrypto.ts`: AES-256-GCM of every text). It has to be as good as Viber, or the club
stays on Viber.

**Conversations**
- **Group** (one per group, made by the system, never left): coaches, team managers, players
  with an account, and the guardians of the group's minors. It follows the roster.
- **Parents** (one per group with minors, optional): guardians and coaches.
- **Staff** (one per club): coaches, team managers and the board. **Board:** the board only.
- **Custom** (made by staff, members picked: "Turnir Poreč").
- **Direct:** two adults (below).

**The safeguarding rules** (enforced in the procedures, in `ConversationAccessCheck` and the
create procs, so no client can skip them):
1. **No private chat between an adult and a minor**, except the minor's own guardians. The API
   refuses to make one.
2. **Guardians see every chat their child is in with an adult** (the 360Player rule). Any
   conversation that holds a minor with an account and an adult who is not their guardian also
   holds that minor's guardians: added automatically, shown in the member list, not removable.
   They can mute it, not leave it. When a coach needs to write to one player, the app offers
   "Poruka igraču i roditeljima". (Task 55: the offer is asked on the page, **Odustani · Poruka igraču i roditeljima**; a minor who
   taps a staff member in Nova poruka is offered their conversation with that person and their parents where one exists, else the
   API's sentence; Dodaj odabrane in O razgovoru asks first and says that a minor brings their parents.)
3. **Under 16 there is no account**, so the guardians are in the chats instead.
4. **Direct chats** in v1: staff ↔ an adult (a parent, an adult player), and parent ↔ parent of
   the same group only if the club allows it. Minors have no direct chats in v1 (Proposal).
5. **Contact details stay hidden:** a chat shows names and the role ("Ana, mama Luke"), never a
   phone or e-mail. Staff see the contacts of their own groups' guardians on the member page.
6. **Photos** in a conversation with minors: off unless the club switches them on; then the
   sender sees which children of the group have no "internal photos" consent.
7. **Report:** anyone can report a message; it goes to the club's safeguarding contact and the
   president, with the message kept even if it is deleted afterwards. (Task 54: in the app from the message's page, a tap on
   the message: the reason, then "Prijaviti poruku?" with who receives it, then Prijavi.)
8. **Deleted for everyone** in a conversation with a minor: gone for the members, kept 90 days
   for the safeguarding contact, who can open it only through a logged request (Proposal; open
   question 12).
9. **No back door:** the board reads only the conversations it is in; our admin reads none.
10. **Report a concern** (not about a message): a form in ☰ that goes to the safeguarding
    contact, with the note that urgent cases go to the police (192) and that everyone in sport
    has a duty to report abuse (Zakon o sportu čl. 29/2).

**Who:** everyone in their conversations; staff make custom ones. **Rule:** an adult can't
message a minor privately; parents automatically see any chat between their child and an adult;
members' contact details are hidden from each other by default (IDEA §8, RESEARCH §2.3).
**Not in v1:** translation, SMS, voice messages.

### 4.10 Announcements
**Steps**
1. **Write** (president and secretary to anyone; a coach to own groups): title, text,
   attachments, the audience (the club, sections, groups; guardians, players, coaches, board),
   "important" (it stays first in Početna's Obavijesti kluba, marked "Važno", until opened).
2. **Send:** an in-app alert and push; e-mail to everyone in the audience who has an address and
   has not switched announcements' mail off (important ones always go by mail).
3. **"Seen by":** the sender sees who opened it in the app; for the others, "poslano e-poštom".
4. An announcement can be corrected (marked "ispravljeno", with the time) and withdrawn; it is
   never silently changed.

**Who:** as in step 1. **Rule:** announcements with push and e-mail, and "seen by" lists (IDEA
§8). The model is iZgrada's `notices` module (app and e-mail settings per person).

### 4.11 Medical certificates
**Steps**
1. **The interval** comes from the sport: each section has a medical class, 24 months (class IA)
   or 12 months (IB–IIIC); the club can set a shorter one if its federation does (Pravilnik NN
   27/2026 čl. 6). **Since task 69 the sports list carries each sport's default** (`Sports.MedicalMonths`, the class in the
   seed's comments, §4.17): a new section's months are prefilled from its sport and stay editable (1–24). Every sport of the
   seed is 12 months (no seeded sport is class IA); Futsal and Ostalo have no confirmed class and take 12.
2. **A new member** has one month from the joining date ("potrebna do …").
3. **Recording a check:** the date of the exam; "fit until" is worked out and can be shortened.
   **No diagnosis, no restriction text, no scan.** For a minor, a tick that the guardian's
   consent form for the exam was handed in (čl. 9). Entered by the secretary or the group's coach;
   a guardian can enter it too, and it then shows "unio roditelj" until staff confirm it from the
   paper. In the app (since task 59) the certificate is a page of its own: the status in words, the exams as rows, the entry one
   question per screen (the date chosen with − / + in this range: not in the future, at most 5 years back; "fit until" shorter only),
   "Potvrdi s papira" and "Obriši" asking on the page; the staff's read stays one logged look per opening.
4. **Status** per member: valid / runs out within 30 days / expired / missing. Shown as an icon
   on the roster, the RSVP list and the attendance sheet, to the group's coaches, the secretary
   and the president; to the guardians on the child's page.
5. **Reminders:** to the guardians 30 and 7 days before and on the day; a weekly digest to the
   secretary and each coach ("3 svjedodžbe istječu, 1 je istekla").
6. **The effect in v1 is a warning**, because v1 has no squad selection. **Since task 79 (§4.24 step 2) an expired or missing
   certificate on the match day blocks the player from a team match's squad** (118195; one running out is still valid), the look
   logged (context `squad`); everywhere else it stays a warning.
7. **The list** (srv): per group, with export. Every look at the list or at one member by staff,
   and every change, is in the sensitive-data log (§5.8). **(Uprava)**

**Who:** secretary, president, the group's coaches (status and dates); guardians for their own child.
The treasurer and team managers do not see it. **Rule:** a valid certificate within 1 month of
starting, then every 12 or 24 months; €700–3,000 fine for the club; only dates are stored
(Zakon o sportu čl. 15 and 116; RESEARCH §4.1, §4.7).

### 4.12 The coach register
**Steps**
1. **A coach's profile** (secretary or president; the coach can propose changes): the level (1–5),
   entered in the **Registar stručnih kadrova** (yes / no, the number), pedagogical competences
   (yes / no), a mentor of level 3 or higher (who), the federation's licence (number, valid
   until), training hours in the current 3 years (the 20-hour renewal), a contract with the club
   (yes / no, from when; čl. 19(7)), date of birth (18+). (Task 53: the coach's proposal in the app is Što mijenjate?, each
   field its own question, the dates by − / + instead of typed GGGG-MM-DD.)
2. **Warnings** (on the group's page, on the obligations list, to the secretary):
   - a coach who is not in the register is assigned to a group (čl. 29/3);
   - **a level 1 coach is the only coach of a group with under-16s**, with no pedagogical
     competences and no mentor (čl. 17–20);
   - a licence runs out within 60 days, or has run out;
   - no criminal-record check is recorded for a coach of a group with minors (§4.13).
3. Warnings do not block assigning in v1 (a pilot club must be able to enter its real state).

**Who:** secretary and president; a coach sees and proposes their own. **Rule:** only coaches in
the Registar stručnih kadrova may run training; a level 1 coach may not train under-16s alone
(RESEARCH §4.1). **(Uprava)**

### 4.13 Criminal-record certificates (posebno uvjerenje)
**Steps**
1. **For whom:** every person with a club role in a group that has minors, and anyone the
   president adds (a volunteer, a driver). The research found volunteers not named in the law and
   concluded they should be checked too (RESEARCH §4.1, "Concl."). **Since task 83** (§4.28 step 4) everyone signed up or
   accepted on a volunteer action with children that has not ended is on the list by that (`Why volunteer`), accepting them needs
   a clear, current check, and a ban takes them off those actions too.
2. **What is stored:** the person's consent to the request (date), requested on, issued on,
   **clear: yes**, next check (the club's interval; default 12 months: the law sets none,
   Proposal). No document, no content.
3. **A pending case or a conviction** (president only, step-up): "ne smije raditi s djecom od
   <date>". The API at once takes the person out of every group with minors and its
   conversations. For a conviction the app opens three dated obligations: removed within 3 days,
   the contract ended within 8 days or the office left within 30 days (Zakon o sportu čl. 111).
   The app stores the dates and "done", never the offence.
4. **Who sees it:** the president; the secretary only if the president switches that on; the
   person sees their own record and who looked at it. Every look and change is in the
   sensitive-data log (§5.8).
5. **Reminders:** a missing check and a check due again, to the president.

**Who:** president (secretary by setting). **Rule:** a posebno uvjerenje before anyone works with
children; 3 / 8 / 30-day steps after a conviction; a "pending case" flag that removes the person
from children's groups; criminal-record data kept minimal, for named roles only, with an audit
log (ZPPOKER čl. 14(2), Zakon o sportu čl. 111; RESEARCH §4.1, §4.7). **(Uprava)**

### 4.14 The treasury entries and the books (Blagajna)
**Steps**
1. **Accounts:** the cash box (blagajna) and each bank account, each with an opening balance and
   date.
2. **An entry:** date, in or out, amount, the account, the **type**, a description, the partner
   (name and OIB, for bills), the document (the bill's number; a photo or PDF), the member (for
   fees), and later the funding source (the column exists, unused in v1).
   - **Income types:** članarina, training or camp, ticket, bar, rental, sponsorship, donation,
     grant, other (IDEA §3).
   - **Expense types:** a short list the accountant confirms (outside step 4): hall and field
     rent, equipment, referees and competition, travel, coaches' fees, bank fees, other.
   - **A transfer** between the cash box and the bank (a deposit, a withdrawal) is its own kind:
     it moves cash but is neither a receipt nor an expenditure.
3. **Where entries come from:** matched bank lines (§4.5), cash fee payments, and by hand (a
   bill paid in cash, a donation). Bank entries are never typed twice: they come from the
   statement.
4. **Cash documents:** each cash entry gets the next **uplatnica** or **isplatnica** number of
   the year, with no gaps (a locked counter row, as iZgrada's `registerNumbering` and mojaRunda's
   receipt counter), and a printable PDF. A cash entry is never deleted: a mistake is a storno
   entry.
5. **Closing a month** (treasurer): after it, entries of that month change only by storno. The
   cash balance may never go below zero on any day: the app warns.
6. **The books**, generated for a year or a period, as PDF and Excel, for a club with
   **single-entry bookkeeping**:
   - **knjiga blagajne:** cash entries in date order with the document numbers and the running
     balance;
   - **knjiga primitaka i izdataka:** every receipt and expenditure, cash and bank, on the cash
     basis.
   - Each with the header the law asks (name, OIB, RNO number, activity code) and the minimum
     columns of Pravilnik o neprofitnom računovodstvu čl. 54. **The exact columns are the
     accountant's to confirm** (outside step 4); until then the PDFs carry "Nacrt".
7. **For the accountant:** all entries as CSV and Excel, with the attachments in a ZIP.
8. **The yearly dates** show on the obligations list (1 March: the annual report; §4.16); the
   report itself is Phase 2.

**Who:** treasurer and president. **Rule:** income and expense entries each with a type, since
the type decides the tax treatment; the required books of a non-profit, generated from entries;
records on the cash basis; the cash book kept 7 years (ZFPRNO čl. 13, 16; RESEARCH §4.2, §4.3).
**(Uprava)**

**Moved to Phase 2:** the books of incoming and outgoing invoices, the list of long-term assets,
the year lock with an electronically signed PDF, the G-PR-IZ-NPF export, the threshold watch
(€30,526.25 and €60,000), the budget by funding source.

**Task 77** (§4.22): a credit paid back is an expense of the new type `refund` (Povrat preplate članu; in cash an isplatnica now, by
bank the statement's outgoing line), never typed by hand and never stornoed in Blagajna (the refund is cancelled instead); a
family's cash is ONE uplatnica. How the accountant books a refund is question I in `ACCOUNTANT-questions.md`.

**Task 83** (§4.28 step 7): a volunteer's cost paid back is an expense of the new type `volunteer` (Naknada troškova volontera, fixed
by the plan: the report needs it apart), in cash an isplatnica made from the volunteer's page, by bank the statement's line typed so
and linked; it is a cost against a bill, never a reward (Zakon o volonterstvu čl. 15).

### 4.15 Simple polls and the register of decisions (Glas kluba, first step)
**Polls**
1. **Who asks:** staff in their groups and conversations; the president and the secretary to the
   club. In a chat it is weAndMe's message poll; to an audience it is a poll of its own (question,
   up to 10 options, one or several answers, named or anonymous, the closing time, results shown
   after answering or after closing).
2. **One answer per account.** A guardian answers as themself, not once per child. The app asks before it sends (task 57: "Poslati
   odgovor?" on its own page, Odustani · Pošalji odgovor), because the answer cannot be changed.
3. **Every poll says "Anketa: savjetodavno, nije odluka kluba".** The first version has no
   binding vote: without a clause in the statute an app vote is a consultation (Zakon o udrugama
   čl. 13(3); RESEARCH §5.2).

**The register of decisions**
1. **A decision** (secretary or president): the body (skupština, upravni odbor, predsjednik), the
   date and the session it was made at, the title, the text, attachments (the signed minutes as a
   scan), an optional link to the poll that advised it, and who may see it (the board; all
   members).
2. **Numbering:** when it is entered into the register it gets the next number of the year
   (`7/2027`), with no gaps. After that it is never edited: a correction or a repeal is a new
   decision that names the old one.
3. **Members read** the published decisions in the app (since task 57 "Klub" ☰ › Više › Odluke shows the active club's,
   "Moje" ☰ › Više › Odluke kluba every club's).
4. The register exports as PDF and Excel. **(Uprava)**

**Who:** as above. **Rule:** quick polls are informal and shown apart from binding votes; a
numbered register of decisions; binding votes need the statute's clause (IDEA §5). **Phase 3**
adds the decision types, the voter roll, quorum and majority checks, secret ballots, the minutes
as a PDF and the audit chain; §6 leaves room for them (the decision types and the voter roll: task 80, §4.25).

### 4.16 Home and the obligations list
- **Home** per role, built from the flows above (§2.3): no new data.
- **Obveze** (srv and "Klub" mode, for the board), one list with dates, as iZgrada's
  `obligations` module:
  - from the data: missing and expired medical certificates, coaches not in the register,
    licences running out, missing criminal-record checks, the three steps after a conviction,
    members with no OIB or date of birth, a statement not imported for 10 days;
  - from the calendar of the law (reminders only in v1): the annual financial report 60 days after
    the year-end, the volunteers' report by 31 March (since task 83 its numbers and a reminder from 1 March: §4.28 step 9), the
    minutes of the regular assembly to the
    registry office, changes to the Registar udruga within 60 days and to the RNO within 7 working
    days (raised when the president, the address or the name changes), the AED and first-aid duty
    from about March 2028.
- **Rule:** the reminders of IDEA §3 and §4 (RESEARCH §4.1, §4.2, §4.6).

### 4.17 Sports and what they switch (task 69)
The owner, 2026-12-21: Na Terenu is for tennis clubs too, and **the club's sport decides what it is offered, per sport, from a
list**, so a club with football and tennis sections gets both sets of features.

**Steps**
1. **The sports list** (`Sports`, a seeded reference table): a code, the name in hr and en, the kind (team / racket / individual /
   other), the default medical interval in months, the order, active. The seed: team Nogomet, Futsal, Rukomet, Košarka, Odbojka,
   Vaterpolo; racket Tenis, Padel, Stolni tenis, Badminton, Squash; individual Atletika, Plivanje, Gimnastika, Judo, Karate; other
   Ostalo (last). The intervals come from the Pravilnik (NN 27/2026, čl. 6; the class of each sport in the seed's comments):
   every seeded sport is 12 months; Futsal and Ostalo have no confirmed class and take 12. **Our admin** (srv › Sportovi) adds a
   sport and changes the names, the kind, the interval and the order; a sport is switched off, never deleted; Ostalo stays.
2. **A section is a sport of the list** (`Sections.SportID`; the typed name is kept for Ostalo, `Sections.Sport` = the name
   shown). One active section per sport and club (117028; Ostalo once per name). The months are prefilled from the sport and stay
   editable (1–24). The transform (DB 21) maps today's typed names by `foldText` (and a few other names, `Sports.Aliases`) and
   puts anything else under Ostalo with its text.
3. **Features** (`CLUB_FEATURES` in `clubRules.ts`, the library's twin, the proc `ClubFeaturesGet`): courts and booking (task
   70), court prices (71), lessons (72), ladder (73), tournaments (74), each offered by the racket kind; **matches (task 79, §4.24),
   offered by the team kind** (a football club's Moduli: Utakmice). A feature is **offered**
   when the club has an active section of a kind that offers it; it is **on** when offered, built (task 0) and not switched off.
4. **Moduli** (srv › Postavke kluba): the offered features, each on by default, one line on what it does, "dolazi sa zadatkom N"
   while not built. Only the president switches one off or on again, audited (`club.feature`). `GET /clubs/:id` and `ClubsMine`
   carry the features.
5. **Koji sport?** in the club's request (§3.1 step 1) and in our admin's new club: the approval makes the sections.
6. **Menus follow features**: an entry of srv's `MENU` and of the app's `KLUB_MENU` / `MOJE_MENU` may name a `feature`; it shows
   only while that feature is on (in "Moje": for a club of the person), and the guards do the same. Task 70 added the first
   (§4.18: srv's Tereni on `courts` and Rezervacije on `booking`, the app's Rezerviraj teren and Klub › Tereni on `booking`);
   task 72 srv's Privatni sati and the app's Moje › Privatni sati and Klub › Privatni sati on `lessons` (§4.19); task 73 srv's
   Rang-liste and the app's Moje › Rang-lista and Klub › Rang-liste on `ladder` (§4.20); task 74 srv's Turniri and the app's
   Moje › Turniri and Klub › Turniri on `tournaments` (§4.21); task 79 srv's Utakmice and the app's Klub › Utakmice on `matches`
   (§4.24; a match's own page opens from its Termin).
7. **The sports are shown in the reader's language**: on the site's club page, in Moji klubovi, in our admin's Klubovi (with a
   filter by sport) and on the club's page there.

**Who:** our admin keeps the list; the president and the secretary keep the club's sections; only the president switches a
feature. **Rule:** Pravilnik o načinu utvrđivanja zdravstvene sposobnosti sportaša (NN 27/2026) čl. 6 (the classes and their
intervals).

### 4.18 Courts and booking (tasks 70, 71)
The owner, 2026-12-21: §7 Phase 5's booking by members, built now for racket clubs. Members book a court (task 70); **since task
71 a booking with a price is a charge on the member's account**, paid by its HUB-3A slip or in cash at the club -- card payment
is not built (Phase 2). The features `courts`, `booking` and `courtPrices` are on only for a club with a racket sport (§4.17).

**Steps**
1. **Courts** (srv › Tereni; the president or the secretary): a `Place` of kind **`court`** with the sports it serves (the club's
   sections, `CourtSections`), the surface (zemlja, tvrda, trava, umjetna trava, tepih, ostalo), indoor or outdoor, lights, whether
   it can be booked, active. Courts are kept only there (the places' panel leaves them out and `ClubPlaceSave` refuses them,
   117019); the calendar picks a court like any other place.
2. **Opening hours** in periods (`CourtPeriods`: Zima, Ljeto, balon …, from–to, for every court or one court) with the hours per
   weekday (`CourtHours`; a weekday not named is closed). On a day, a court's own period wins over the club's; of two, the one
   that started later. No period that day is closed. One proc reads them (`CourtHoursFill`).
3. **Rules** (`CourtRules`, one row per club; no row = the defaults): the slot, 30 or 60 minutes (60); the shortest and the longest
   booking (60, 120); how many days ahead (7); how many open bookings a member may hold (2); the cancel window in hours (24);
   whether members see names (**off**: members see "zauzeto", staff see names).
4. **Blocks.** A club event on a court takes its time by itself (one occurrence or a series; a cancelled occurrence frees it). The
   board (the president, the treasurer, the secretary) adds blocks with a reason (`CourtBlocks`: one court or all, one-off or weekly
   on chosen days until a date). An event or a block saved over bookings answers them (`bookingClashes`): the clash warning shows
   them, and the board may cancel them with a reason; the bookers (and the member's own account) get the alert
   `booking_cancelled` and a push. They stay until somebody cancels them.
5. **A booking** (`Bookings`, `BookingPlayers`): the court, the start and the end (Zagreb's wall clock, on the slot's grid, within
   one day and the court's hours), who booked it, for whom (a member's record, or a typed name when staff book for somebody who is
   not a member), up to three other players (a member, or a guest's name), the source (member or staff), the status (booked, or
   cancelled with who, when and why). **Never two bookings on one court at one time**: `BookingCreate` locks the court's row before
   it looks, and `courts.db.spec.ts` races parallel calls at it.
6. **Who books**: a member with an account for their own record; a guardian for their child; **never a helper (pratnja)**; the
   club's staff (the president, the treasurer, the secretary, a coach) on anyone's behalf, not held to the days ahead, the open
   bookings or the longest booking. Only while the club is active, the feature is on and the court can be booked. Other players
   are picked from the members' list only where `Clubs.MembersSeeList` lets members see it (staff always); otherwise a player is a
   typed name. **No phone or e-mail of another member appears anywhere** (the answers carry names only;
   `bin/CheckMemberResponses.sh` walks the new routes).
7. **Cancelling**: the booker, the member and their guardian until the cancel window (after it the booking's page shows the
   club's contact); staff any booking not over yet, with a reason (the bookers are told).
8. **The app, "Moje"**: ☰ › **Rezerviraj teren** -- the club (when several), for whom, the day (`DateStep byDay`), the free times
   per court as Rows, the length, the players, a summary, then **Rezerviraj**; the bookings in **Raspored** beside the events;
   each booking has its page, with **Otkaži rezervaciju** until the window and the club's contact after it; a Početna tile
   (**Teren danas**) while a booking is today.
9. **The app, "Klub"** (☰ › **Tereni**, the board and the coaches): the day's sheet per court, **Rezerviraj za nekoga**, cancel
   with a reason, **Dodaj blokadu** (the board).
10. **srv**: **Tereni** (the courts, Radno vrijeme, Pravila rezervacija, Blokade; the president and the secretary write, the
    treasurer adds blocks, the other roles read) and **Rezervacije** (a day and a week grid, the list with a CSV export, cancel
    with a reason).

**Prices on the member's account (task 71; the feature `courtPrices`)**
11. **Price rules** (srv › Tereni › Cijene terena; **the president or the treasurer**, `CourtPriceRules`): every court or one
    court, the weekdays, a window of the day on the half hour (to 24:00), a period (from–to, open on either side: summer,
    winter), **the member's price an hour (may be 0)**, **the guest's price an hour** (the whole booking, when any player is a
    guest or staff book for somebody who is not a member), an optional **lights surcharge an hour** (only on a court with
    lights). **Rules of one scope never overlap**: the API refuses and names the rule it meets (118078); a court's own rule wins
    over the club's for its minutes. **No rule = free.** A rule changed or deleted leaves what was booked as it was.
12. **The price is worked out in ONE place** -- `courtPrice` (`api/.../courts/courtPriceRules.ts`), the library's twin
    (`bookingsService.ts`) and the proc `CourtPriceFill`, held together by specs on random input: the booking cut at the rules'
    edges, each piece's price an hour + lights, the cents `floor((Σ cents-an-hour × minutes + 30) / 60)`. It is **frozen on the
    booking** (`Priced`, `PriceCents`, `PriceGuest`, `PriceLines`), shown on Rezerviraj teren's summary before **Rezerviraj** and
    on the booking's page. A booking made before any price is free for good.
13. **Billing** (a club setting, `CourtPriceSettings`; no row = per booking, 8 days): **a charge per booking**, due in N days
    (0–90), made with the booking; or **once a month**: the charge run sums a member's finished month into one charge
    ("Tereni, studeni 2026: 6 h") from the club's charge-run day (the daily step `charge-run`, or srv's **Obračunaj terene**; a
    second run adds nothing). A court charge is a `Charge` like any other (income type `court`, its HR01 reference with plan
    numbers 9000 for a month and 9001–9999 for a booking's own, its slip, the reminders), never a fee plan's: plans stop at 8999.
    A booking for a typed name (not a member) is priced but charged to nobody: it is paid at the club.
14. **Cancelling and no-shows**: cancelled in time (before the cancel window), the booking's charge goes (or its part of the
    month); later only the staff cancel it, by **the club's rule** -- nothing, half or the whole price -- unless they waive it
    (a booking the club cancels for its own event or block never owes). A **no-show** marked by staff once the booking started
    ("nije došao") keeps its price and may add the club's **no-show fee** (its own charge). A cancelled or written-off charge
    keeps its reason (task 12's rule).
15. **Cash at the club**: staff take the money in **Naplata u gotovini** (task 14) like any charge; a guest paying cash is booked
    on the member who brought them (the guest's price is that booking's).
16. **The overdue stop** (a club setting, **off by default**): no new booking of a member's own (or a guardian's for their
    child) while the member's overdue charges are above an amount; the booking page says why in words, with the amount. Staff
    still book for them. **The tax profile**: a club in VAT, a profit-tax payer or not an udruga sees the fiscal notice on the
    price screens (§3.1 step 2); the accountant's questions are `docs/ACCOUNTANT-questions.md` H.

**Who:** above. **Still later** (§7 Phase 5): the public booking link, card payment, the court-owner edition, lights and doors.

### 4.19 Private lessons with a coach (task 72)
The owner, 2026-12-21: a coach and 1–4 players on a court, one lesson at a time or as a pack, with the money on the member's
account (§4.18's charges) and the safeguarding rules of §4.9 and §4.13. The feature `lessons` is on only for a club with a racket sport
(§4.17).

**Steps**
1. **Who gives lessons**: a coach of the club whom the president or the secretary marks **Daje privatne sate** (srv › Privatni
   sati › Treneri; `LessonCoaches`). **A lesson with a minor** (a player under 18 on the lesson's day, or with no birth date) is
   refused while the coach is banned or the criminal-record check is missing or out of date (§4.13, tasks 21 and 25:
   `LessonCoachMinorsOk`); the member reads a neutral sentence (118094), **the coach's own page says why** (zabrana, nema potvrde,
   potvrda je istekla), the board sees Da / Ne only. Switching a coach off leaves the lessons booked.
2. **Types** (`LessonTypes`, `LessonPackOffers`): a name, a length (15–240 min, by 15), 1–4 players, a price per player (0 =
   free; up to 1 000,00 €), and up to five **packs** (2–50 lessons, a price up to 10 000,00 €, valid 1–104 weeks from the
   purchase). A coach keeps their own (the app's Klub › Privatni sati); the board keeps any coach's and **the club's** (no coach:
   every coach who gives lessons offers it; srv). A pack left off the list is no longer sold; a change never touches what was
   booked or bought (a lesson freezes the type's name, length, seats and price; a pack its lessons, price and date). Audited.
3. **Free times** (`LessonSlots`): the coach opens a span once or **weekly until a day** (at most 14 weeks on, 200 slots at a
   time, up to 180 days ahead, on 15 minutes), cut into lessons of one length, **on a court or without one**. **A slot on a court
   holds the court** (the view `LessonSlotsHolding`, read by `CourtBusyFill` as the kind `lesson`, so Rezerviraj teren, the day's
   sheet and Rezervacije show it taken and `BookingCreate` refuses it, 118083, after an event, a block and a booking); a slot over
   a taken or closed court is refused (118088), two free times of one coach never overlap (118089). A free slot is removed, with
   the rest of its series if asked; a booked one only once its lesson is cancelled (118091).
4. **Booking** ("Moje" ☰ › **Privatni sati** › Rezerviraj sat): the club (when several), the coach, the type, for whom (**myself,
   or my child as a full guardian; never a helper**, 118103), a free time (the next four weeks), how it is paid (a pack I have, a
   single lesson, or a pack to buy with it), the summary with the price or **"Iz paketa, ostalo 4"**, then **Rezerviraj**. One
   slot is one lesson: its row is locked, the first player makes the lesson, a type for 2–4 players takes the next players of the
   same type until it is full (118092). The coach gets the alert `lesson_booked` and a push. The lesson shows in **both
   Rasporeds** (the coach's and the player's), and in every guardian's for a child. **The member cancels until the club's time**
   (the cancel window, 24 h by default; after it the page shows the club's contact); **the coach and the board cancel any time
   before the end, with a reason**, and the players (and every guardian of a child) get `lesson_cancelled`.
5. **Money** (`LessonSettings`, the president or the treasurer; no row = the defaults): a single lesson is **a charge** (income
   type `training`, the reference's P3 from the courts' numbers 9001–9999), **at booking or after it took place** (the club's
   setting), due in N days (8). **A pack is one charge when bought** ("Paket 5 × Privatni sat 60 min"); each lesson from it uses
   one, a pack lesson cancelled in time comes back. A late cancel (only the staff, then) follows the club's rule -- nothing, half
   or the whole price, unless waived; a lesson the coach or the board cancels never owes. A no-show keeps its price and may add
   the club's no-show fee. A pack with no lesson used is cancelled by the president or the treasurer with a reason (its charge
   goes; what was paid is the member's credit).
6. **After the lesson**: one tap per player, **Održan** or **Nije došao** (the same tap again takes it back), for the coach and the
   president or the secretary once it started; the medical certificate's dot is on the lesson's page for the coach and the board
   (one logged look per opening, the context `lesson`). **Coach hours** per coach and month (held lessons and their minutes, the
   players, no-shows, unmarked, cancelled): the coach's month on their page, the board's in srv with a CSV (`ClubLessonHours`).
7. **Safeguarding** (§4.9): **no private chat between an adult and a minor**. A message about a lesson goes through the existing
   three-way conversation of the player (the coach, the player 16+ and every guardian; `ConversationForMemberEnsure`): the
   lesson's page offers only **Poruka igraču i roditeljima**, to the coach and the board.
8. **srv › Privatni sati** (the board): Treneri (the switch, Da / Ne for minors, free and upcoming), Vrste sati i paketi, Naplata,
   Satovi (a period, a coach, the players and marks, the CSV), Sati trenera (a month, the CSV), Kupljeni paketi (cancel one).
9. **The app, "Klub"** (☰ › **Privatni sati**, the coaches): whether I may take minors and why not, my month, my free times and
   booked lessons, **Otvori termine** one question per page (the day, from, to, the length, the court, weekly, until, the summary
   with the count), my types (one question per page, a pack's three questions only with a pack).

**Who:** above. **Rule:** a posebno uvjerenje before anyone works with children (§4.13: ZPPOKER čl. 14(2), Zakon o sportu
čl. 111); an adult can't message a minor privately (§4.9); the money as §4.18's (the accountant's question 21). **Still later:** paying a lesson by card (Phase 2), a lesson booked by a coach for a group's players at once.

---
### 4.20 The ladder and challenges (task 73)
The owner, 2026-12-21: a racket club's internal ladder (rang-lista) -- an order of players who challenge the ones above them; the
results move the order. Singles only (doubles and the tournaments' brackets are §4.21's, task 74). The feature `ladder` is on only for a
club with a racket sport (§4.17). **A challenge has no chat** (§4.9 rule 1): its times and answers are its own fields.

**Steps**
1. **Ladders** (srv › Rang-liste; the app's "Klub" › Rang-liste; the president and the secretary, audited `ladder.add` / `ladder.change`; a coach
   and the treasurer read): a name ("Muški singl", "Juniori do 14", 2–60 characters), the sport (an active racket section), **who
   may join** (every member, or chosen groups of that section: 1–20), open or closed, and the rules with the task's defaults --
   **how many places up** a player may challenge (3; 1–10), **the days to answer** (7; 1–30, the last day inclusive, Zagreb's),
   **the days to play** (14; 1–60), **what an unanswered challenge counts as** (a loss: the challenger takes the place; or
   nothing), **the days a player who defended is safe from the same challenger** (7; 0–60), and **the drop for inactivity**
   (N places after N days without a match: off by default, 0–10 places, 7–365 days).
2. **Joining** ("Moje" ☰ › **Rang-lista** › Pridruži se): the member themself, or a FULL guardian for their child -- **never a
   helper** (118106); with chosen groups only a member in one of them now (118107). **The join page says it plainly first: the
   name, the place and the results are shown to the club's members on this ladder.** The new player goes to **the bottom**.
   Leaving (Napusti rang-listu) takes the player off the places (the ones below move up one); the history stays, and joining
   again comes back on the same row, at the bottom.
3. **Who sees a ladder** (`LadderAccessGet`): anyone with a club role, and anyone who acts for a current member of the club (their
   own record, a player 16+, or a child's as a full guardian). **A helper (pratnja) does not** (118109): §2.1 gives pratnja the
   schedule, RSVP, attendance and announcements. The API sends names, places and results only, never a contact.
4. **A challenge** (Koga možete izazvati › Izazovi): a player challenges someone **1 to RangeUp places above** (118113), neither
   in a live challenge (one at a time, 118114), not one who defended against them within the safe days (118115). The challenged
   side (the player's own account and every full guardian) gets the alert `ladder_challenged` and a push, and answers
   **Prihvaćam** with one to three proposed times (later than now, by the last day to play; 118118) or **Odbijam** -- **a decline
   counts as the ladder's rule for no answer** (a loss moves the challenger up at once, `nothing` no move). The challenger picks
   one of the times. **From an accepted challenge, Rezerviraj teren opens §4.18's booking with both players filled in** (either
   side books; the opponent is let in even when the club's list is closed or the opponent a minor of another
   family: `BookingCreate`'s one exception), and the booking is tied to the challenge. **For a child, the guardians act and see
   everything** (both full guardians; the first to act wins). The challenger may withdraw a challenge until it is answered.
5. **The deadlines run by themselves** (§5.11, the daily step `ladder` at 07:00, idempotent; `LadderDeadlinesRun`): an open
   challenge past its last day to answer **expires** under the ladder's rule; an accepted one past its last day to play with no
   result **lapses** (nobody moves); the 48 hours of a result (step 6) are also checked every hour (`ladder-confirm`). Reminders
   (`ladder_deadline`, once each): the challenged on the last day to answer, both sides two days before the last day to play. The
   drop for inactivity, when on: a player in no live challenge whose last match (or joining) is older than the days drops the
   places (`ladder_moved`).
6. **The result** (Upiši rezultat): **sets as tennis writes them** -- best of three, each set 6:0–6:4, 7:5 or 7:6, the third a set
   or **a super tie-break** to 10, two clear (6:4 3:6 10:8) --, a **walkover** (w.o.), or **retired** (the sets so far and who gave
   up). One player's side enters it; **the other confirms within 48 hours** (Potvrđujem; **no answer = confirmed**) or **disputes**
   it with a reason (Ne slažem se, 3–300 characters). **A dispute goes to the board** (srv › Rang-liste › Sporovi; the app's Klub ›
   Rang-liste), who decide -- the result stands, a corrected result, or the match void -- with a note both sides see (audited
   `ladder.decide`).
7. **THE ONE MOVE RULE**: the challenger who wins **takes the challenged's place, and everyone between moves down one**; the
   challenged winning moves nobody. Every move is logged (`LadderMove`: who, from, to, why -- joined, challenge, no answer,
   declined, by hand, inactivity, left, erased -- the challenge, by whom). **The board moves a player by hand** (Pomakni ručno: a
   place and a reason, 3–300; logged and audited `ladder.move`; the players between shift by one).
8. **The app, "Moje"** (☰ › Rang-lista): the ladder with **my place on top**, **the players I may challenge** (and why not the
   others: in a challenge, safe until a day, out of range), my challenges with **what each waits for** (my answer, theirs, a
   time, the result, a confirmation, the board), a player's results; a challenge's page with its actions (Prihvaćam · Odbijam,
   Odaberite termin, Rezerviraj teren, Upiši rezultat, Potvrđujem · Ne slažem se, Povuci izazov). **"Klub"** (☰ › Rang-liste, the
   president, the secretary and the coach): the ladders, **the disputes to decide**, the moves by hand, Nova rang-lista one
   question per page.
9. **Push and alerts**: `ladder_challenged`, `ladder_answered` (accepted, declined, withdrawn), `ladder_deadline` (a deadline
   near), `ladder_result` (a result to confirm; confirmed), `ladder_disputed` (to the president and the secretary), `ladder_decided`,
   `ladder_moved` (a move by hand or for inactivity). Nothing reaches members while the club is in `setup`.
10. **`MatchResult` is kept apart from the ladder** (§6): one result of two sides, with its sets, kind, winner, who entered and
    confirmed it, a dispute and the board's decision; a ladder's challenge points at it, and task 74's tournaments will too.

**Who:** above. **Rule:** none of the law's; the names on a ladder are the players' own choice (step 2), a minor's by a full
guardian (§2.1), and no private chat between an adult and a minor (§4.9). **Still later:** doubles, a ladder across clubs,
rankings by points; tournaments are §4.21 (task 74).

### 4.21 Club tournaments (task 74)
The owner, 2026-12-21: a racket club runs its own tournaments -- the club championship, a juniors' day, mixed doubles -- on its
own courts: the entries, the draw, the order of play, the results and the bracket, in the app and the console. The feature
`tournaments` is on only for a club with a racket sport (§4.17). It reuses the courts and their blocks (§4.18), money on the
member's account (§4.18 steps 11–16) and the result form (§4.20 step 6). **A tournament has no chat** (§4.9 rule 1).

**Steps**
1. **A tournament** (srv › Turniri; the president and the secretary, audited `tournament.save`; the treasurer reads): a name
   (2–80), the sport (an active racket section), its days (at most 31, not over for a new one), **a match's minutes on the
   court** (90; 30–240 by 15: how long a match holds its court), a note. A **draft** until **Objavi turnir**: then the club's
   members see it and enter; **Završi** keeps it with its results; **Otkaži turnir** cancels every event still to play (the
   fees back, the courts freed, the entrants told). **Its events** ("Muški singl", "Mješoviti parovi", "Juniori do 12"; 2–60
   characters): singles or doubles; **who may enter** -- every member, or the members of 1–20 chosen groups --, **an age limit by
   the date of birth** (born from / until, either or both); **the largest field** (2–64); **the entry deadline** (by the last
   day); **the entry fee** (0–1000 €; 0 = none); **the format**: a knockout, a round robin (3–8), or groups then a knockout (2–8
   groups of 3–8, the first one or two going on). The kind does not change once somebody entered, the format once the draw is
   made.
2. **Entries** ("Moje" ☰ › **Turniri** › a tournament › an event › **Prijavi se**): the member themself, or a FULL guardian for
   their child -- never a helper, never another family (118134); a current member, in a chosen group, born within the limit
   (118135); nobody twice (118136); not over the field (118133, counted under the event's lock); while the tournament is
   published, the event open and the deadline not passed (118132). **A doubles entry names the partner** -- from the member's own
   family, or, while the club shows its members' list (§4.2), any adult who may play -- and **the partner confirms** (Igram u
   paru · Ne mogu; `tournament_partner` to the partner's adults); a pair entered by the board, a guest partner, or one adult acting
   for both is entered at once. **The board adds an entry** (srv's Dodaj prijavu) for any member who may play, also once the
   entries are closed and until the draw, and **a guest by name** (no account, no contact). **The fee**: once an entry is
   `entered`, one charge per member player (income type `event_fee`, its HR01 reference and slip, due in 8 days; a guest is not
   charged; §4.3). **Withdrawing**: a player's adult while the entries are open (the fee back); the board with a reason until the
   draw (the fee back while open, after that only when given back); after the draw nobody withdraws -- the board enters a
   walkover. The board sees every entry with who entered it, the fee and a withdrawal's reason; members see the entered names.
3. **The draw** (srv › Ždrijeb; the president and the secretary): **made by the API** (`tournamentRules.ts makeDraw`), checked by
   the procedure against the event (every entered entry once, nothing else: 118143), **once the entries are closed** (the board
   closed them, or the deadline passed), with **its random seed kept** with its input. **A knockout**: seeds from the ladder (§4.20,
   singles: the entered members in its order) or by hand, 1..k with k at most half the field; seeds 1 and 2 at the two ends, 3–4
   in the other quarters, 5–8 in the eighths; **byes up to the next power of two**, given to the top seeds, so a bye is never
   against a bye. **A round robin**: one group, everyone once against everyone (the circle method). **Groups then a knockout**:
   the entries spread over the groups (seeds first, one to a group); when every group match is played, **Ždrijeb završnice**
   makes the knockout from the tables (a group's first against another group's second). **It can be made again until the first
   match has a result** (118142): the earlier draw stays `replaced` with its input, its matches go and the courts they held are
   freed. The entrants' adults get `tournament_draw`.
4. **The order of play** (srv › an event's match › Raspored): the board puts a match on **a court and a time** (Zagreb's wall
   clock, the 15-minute grid, within the tournament's days), or **"ne prije 10:00"** (after the court's earlier match, not before
   that time), or a time without a court. **The match holds the court through §4.18's blocks** (one block of its own for the
   match's minutes, "Turnir: <disciplina>", moved with the match). **A court taken by a club event, a lesson or another block is
   refused** (118148); **members' bookings under the span are offered for cancelling** -- nothing is written until the board says
   Otkaži rezervacije i stavi meč: the bookings are cancelled with the reason "Teren je potreban za meč turnira kluba.", the fee
   waived, the bookers told (§4.18) --, then the match is put on. The players' adults get `tournament_match` and a push.
5. **Results** use §4.20's form: **sets as tennis writes them** (a super tie-break), **a walkover**, **retired**. One side's adult
   enters it and **the other side confirms within 48 hours** (Potvrđujem; no answer = confirmed, the hourly step
   `tournament-confirm`) or **disputes** it with a reason (to the board: `tournament_disputed`); **the board, or a coach from the
   court side, enters a result that holds at once** (and replaces a waiting or disputed one); the board confirms a disputed one as
   entered. **The winner moves on by itself** (into the next round's slot; a bye's winner at once when the draw is made); the
   final's winner is the event's. **A group's table** counts the confirmed matches: **wins, then the set difference, then the
   game difference**, then the draw's order. `tournament_result` tells the other side a result waits, and both sides it holds.
6. **The app, "Moje"** (☰ › **Turniri**): my clubs' tournaments, **the doubles partner's question** (Igram u paru · Ne mogu), the
   results waiting for my confirmation, **my next matches** (the next 14 days; **on Početna too, on the day**: the tile "Meč
   danas"); a tournament's events with Prijavi se / Prijavi dijete; **the draw as a list, round by round** (Grupa A, …,
   Četvrtfinale, Polufinale, Finale -- never a wide bracket), each match's sides ("Ivan Horvat (1)", "slobodan prolaz", "A1
   (čeka)"), its court and time, its result, and a group's table; a match's page with Upiši rezultat, Potvrđujem · Ne slažem se.
   **"Klub"** (☰ › Turniri; the president, the secretary and the coach): the club's tournaments, **the day's order of play per
   court**, and a match's result from the court side. **srv** (› Turniri): the whole tournament -- steps 1–5 -- and **a PDF of
   the draw** (an event, round by round) **and of the order of play** (a day, or every day), in Croatian.
7. **Who sees the names**: a tournament, its draw and its results are shown to **the club's members in the app** (anyone with a
   club role, anyone who acts for a current member of the club; not a helper, as §4.20 step 3) and in the console, **never on
   the site** (no public route; the public draw is later). The API sends names, seeds and results only, never a contact.
8. **Push and alerts**: `tournament_partner`, `tournament_entry` (an entry withdrawn, an event cancelled), `tournament_draw`,
   `tournament_match` (a court and a time), `tournament_result` (a result to confirm; it holds), `tournament_disputed` (to the
   president and the secretary). Nothing reaches members while the club is in `setup` or the tournament is a draft.

**Who:** above. **Rule:** none of the law's; the entry fee is a charge as any other (§4.3: no invoice), a minor is entered by a
full guardian (§2.1), and no private chat between an adult and a minor (§4.9). **Still later** (§7): the public draw on the
site, Americano and Mexicano for padel, results from tournamentsoftware for HTS (Hrvatski teniski savez) tournaments, the entry
fee paid by card (Phase 2), consolation draws, a tournament across clubs.

### 4.22 One payment for several children, instalments and credits (task 77)
PLAN §7 Phase 2's "One payment for several children, instalments, refunds", built before card payments (2026-12-27, queue task 77):
**slips, the bank and cash only**, no card. It sits on §4.3–§4.6 and §4.14 and changes none of their rules: a charge keeps its own
HR01 reference, the matcher stays one procedure per line, the member's credit stays a ledger (never a stored balance).

**Steps**
1. **One slip for a family** (the app's Članarine › **Zajednička uplatnica**): a payer picks **2–30 open charges with a reference**
   of members they pay for (§4.3's payers: own, a full guardian, a named payer), in **one club**, and gets **one amount, one
   reference and one HUB-3A barcode** (`HR01 0-<YYYYMM>-<No><K>`: member number 0 never exists, the slip's number from 10000 in the
   club, MOD11INI as §4.3). Each charge keeps its own reference and slip and may still be paid alone. **A charge paid, changed or
   cancelled separately** turns the family slip `changed` (it says which, and what is left); **Napravi novu uplatnicu** makes it again
   from the charges still open (the old one `replaced`; with fewer than two left, the charge's own slip). The PDF, the PNG and the copy rows are
   §4.4's. A helper who is not a named payer, and another guardian's slip, see nothing (118162, 118163).
2. **Matching** (§4.5 step 2, a fifth case): the family reference names its slip; **the exact amount closes its charges with no
   click** (one payment per child, in one `PaymentGroup`); **a smaller amount is spread by the written order -- the oldest due date
   first, then the charge's number** -- and **a larger one leaves the rest as a credit** of a member of the slip (the one the treasurer picks; by default the member of its oldest charge);
   both are **suggested** (`familyShort`, `familyOver`; `familyChanged` when a charge changed since the slip), and **the treasurer sees
   the split per child before Prihvati obiteljsku uplatu** (the split is worked out again at that moment). The same line twice adds
   nothing (§4.5's line key); undoing one payment of a group undoes the group.
3. **Instalments** (srv's member card › **Plaćanje na rate**): the treasurer or the president splits an open fee (a plan's) or an
   opening debt into **2–12 parts with dates** (rising, none before today, at most two years ahead) **adding up to the charge's amount
   to the cent** (118168); what was already paid moves onto the first parts; the charge is closed "Podijeljeno na N rata" and each
   part is a charge of its own (plan numbers 9000–9999 of that period, its reference, its slip). **Reminders and debts follow the parts**
   (§4.6 sees only the parts: a part is late, never the split charge; the next run does not issue it again). **A payer asks** (the app's
   Članarine › member › Više › **Plaćanje na rate**: how many parts, a note; one open request per charge, 118169); the treasurer and
   the president get `instalment_asked`; **the club decides** (Podijeli po zahtjevu = the split with the request, or Odbij with a note;
   `instalment_decided` to the asker). Another guardian never sees the request or its note.
4. **Credits**: a credit is an overpayment (§4.5) or **a charge cancelled into the credit** (Otkaži u pretplatu, a reason: what was paid
   of it, or of its parts, becomes the member's credit; the parts go with it). It is kept per member and **used on the next charge by
   itself** (§4.5's rule), **paid back**, or **moved to a brother or sister** (the same club, a common payer) **only with a common
   payer's agreement**: who agreed, how (osobno, telefonom, e-poštom, porukom) and when are written down, logged and audited. A member
   who left with a credit is listed first (srv › Članarine › **Pretplate**).
5. **Paying back** (srv's card › **Povrat pretplate**): **in cash** = an isplatnica in Blagajna at once (type `refund`); **by bank** = the
   app prepares the order (from the club's IBAN, to the payee's, the amount, HR99, the description) with its barcode for the club's own
   banking: **the app never sends money**. A bank refund is paid when the statement's outgoing line arrives (the same amount and IBAN;
   by itself when exactly one prepared refund fits, else Poveži s povratom on the line). Never more than the credit (118174); a refund
   is cancelled, not stornoed (its isplatnica reversed, the credit back).
6. **Two parents**: each sees, under §4.3's rules, what is open, what was paid and how (the family payment as one line per child);
   neither sees the other guardian's request, note, family slip or contact; a family payment's confirmation is for a payer of every
   child on it (118183), and its mail goes to them.
7. **Family cash** (the app's Klub › member › Naplati gotovinu › **Naplata za cijelu obitelj**, srv's card): the member and their
   brothers and sisters with a common payer, the charges picked, one amount (spread oldest due first; more = a credit of a member
   picked), **one entry in Blagajna and one confirmation** (one number), mailed to the payers of every child on it. Nothing in `setup`.

**Who:** a payer (steps 1, 3's request), the treasurer and the president (the rest; the secretary and the coaches see none of it).
**Rule:** money stays on the club's account and its cash box (§4.4, §4.5): the app sends nothing and is no payment institution; a refund
is the club's expense with its document (ZFPRNO čl. 13; the accountant's question I). **Still later:** card payments and refunds by card
(Phase 2, tasks 28–29 of §11), automatic sibling discounts, a credit moved between clubs, an instalment plan's own interest or fee (none).

### 4.23 The membership card, QR check-in and attendance with no signal (task 78)
PLAN §7 Phase 2's "QR membership card, QR check-in, real offline attendance" (§11 row 34), built 2026-12-27 by queue task 78. It sits
on §4.8 and changes none of its rules: the sheet is the same sheet, a scan is a tap made by the camera, the 7 days and who writes stay.

**Steps**
1. **The card** (the app's ☰ › **Članska iskaznica**, "Moje"): one card per member record I may act for -- my own, my children's (a
   full guardian), and the children I accompany (a helper: the same card without the member number and the category, and no printing).
   It shows the name, the club, the groups, the season, the category, the member number and the **QR code**; **a photo only if the
   holder adds one** (Više › Dodaj fotografiju: the holder's own choice, kept as a small picture **on that phone only**, never sent, so
   the club holds no photo and asks no photo consent for it). **It opens with no signal** (the cards and their keys are kept on the
   phone) and says when it was last refreshed ("Osvježeno prije 5 min"; with no signal "Nema veze: iskaznica je s ovog telefona").
   The card is made by the server the first time its holder opens the list; a member who left gets none (118188), a paused club makes
   no new one.
2. **The code** (`NT1A.<Ref>.<T>.<F>.<MAC>`): `Ref` is the card's 16 random characters (80 bits, Crockford base32) -- **the only thing
   the code names**: no name, no OIB, no member number, no birth date, no health or money data, no link (a stranger's camera shows a
   line of letters). `T` is the 30-second window, `F` is `N`, or `O` when the card was opened from the phone's copy with no signal, and
   `MAC` is HMAC-SHA-256 of the rest with **the card's own 32-byte key** (the first 80 bits). The phone makes a new code every 30 seconds
   with no signal; the coach's phone accepts a window from 2 minutes back to 1 minute ahead (the two clocks), so **a screenshot stops
   working within about two and a half minutes** ("Kod je istekao"; a phone whose clock is far ahead "Sat na mobitelu nije točan"). **A
   card opened offline is accepted with the mark** "iskaznica bez signala", kept on the sheet (`ScanMark`). The key is kept encrypted
   with the field key (context `card:<Ref>`) and is handed only to the card's holder and to whoever may take the sheet the member is on.
   **Limits, chosen on purpose** (a signature with a public key would let any phone check a code, but the check is the coach's alone,
   and a MAC is shorter, so the QR stays small): within its window a code can be replayed by someone standing next to the holder; a
   coach's list read before a card was cancelled still takes that card until the list is read again (the next opening of the sheet
   with a signal); the keys rest in the app's storage on the phone, not in the keychain (no new native module, §1.6).
3. **For a child without a phone: the printed card** (the app's card › Više › **Ispiši iskaznicu**, own / full; the console's member
   page › **Članska iskaznica**, the president and the secretary): a PDF card to cut out with **"Luka P."** (the first name and the
   surname's first letter), the club, the groups, the season, "Iskaznica N" and a **fixed code** `NT1P.<Ref>.<MAC>` -- a stranger who
   scans it learns nothing and opens nothing. **Printing again cancels the card before** (reason `reprint`, it reads "Iskaznica je
   poništena" at once); Poništi ispisanu iskaznicu (lost), and the board's Poništi (`left` for a member who left) cancel it.
4. **Check-in** (the sheet's row **Skeniraj iskaznice**, a writer of the sheet on a phone): the camera opens inside the sheet's page and
   the coach scans **one card after another without a tap**; each gets **a big yes or no** ("Upisan", "Već upisan", "Nije na ovom popisu",
   "Iskaznica je poništena", "Kod nije ispravan", "Kod je istekao") with **a vibration** (short = yes, two = already, long = no) and
   the same answer read aloud by VoiceOver / TalkBack. A yes is **a tap on the sheet** (present, `Via 'scan'`), through the same outbox
   and the same writer as a tap, so **the coach can still tick by hand** and change what a scan set. The medical status shows only as
   the sheet shows it (the dot, §4.11: one logged look per opening), never its detail. **No sound**: a sound needs a native module
   (`expo-audio`) and a new build -- a decision for the owner (`ORDERTODO.md`, task 78); the web build has no scanner (the sheet works by hand).
5. **Is membership valid: the fee only for those who may see it now.** The check-in list carries the fee as the sheet's roster already
   does for that role: a coach the state (ok / kasni / duguje dugo) of the members of their own groups, the president and the secretary
   "duguje / ne duguje", never an amount; the treasurer takes no sheet. It is **a small word under the name on the coach's screen,
   never in the big answer, the vibration or what is read aloud**: nothing about money goes out to the hall.
6. **With no signal**: when Danas opens with a signal, **today's sheets (up to six) and their check-in
   lists are kept on the phone**, and Danas keeps its answer ("Nema veze: prikazano stanje od 16:42"). With no signal the sheet opens,
   the scan checks the codes against the kept list (keys, cancelled cards: "Iskaznica na popisu: 14 · osvježeno prije 20 min"), and
   every tap and scan waits in the outbox and **is sent once** when the signal is back (§4.8 step 2: a batch sent twice changes
   nothing). **Two coaches change the same child: the later mark wins** (by the moment it was tapped, not when it arrived), and **both
   are in the log**: a mark that arrives after a newer one is not applied but written down once as `lost` with both names -- "Nema ·
   Toni Trener · nije primijenjeno, vrijedi kasnija oznaka: Kasni · Tanja Proba" in Promjene evidencije.

**Who:** the card's holder and the member's full guardians (all of it), a helper (to show the card), the president and the secretary
(the printed card, cancelling, the console's history: who made and cancelled each card and why, never a code or a key); the sheet's
writers (check-in, §4.8). **Rule:** a code proves only "this card, now"; who the member is, their fee and their health stay where they
were (the roster's rules), and what the club already knew is all it learns: nothing in the code, nothing new stored but the card.
**Still later:** a sound (above), tickets and gates (Phase 4, §11 row 47), a card shown at another club, the screen's brightness raised
while the code shows, the keys in the keychain.

### 4.24 Matches, squads, lineups and statistics (task 79)
PLAN §7 Phase 3's "Matches: fixtures and results, squads and lineups with the medical block, live score, player stats" (§11 row 45),
built 2026-12-27 by queue task 79. **Results by hand; COMET later** (§11 row 46). For the team sports only: a club is offered the
feature `matches` by an active section of the team kind (§4.17), and the racket clubs' results (§4.20, §4.21) stay theirs -- the two
never mix (`TeamMatches` is not `MatchResults`).

**Steps**
1. **A match is an event of a team** (§4.7, Kind `match`): the opponent, the place, the gathering time and the RSVP are the event's;
   the match adds **home / away / a neutral ground, the competition, the periods** (the sport's usual: football 2 × 45, futsal 2 × 20,
   handball 2 × 30, basketball 4 × 10, water polo 4 × 8; volleyball the sets, 3 or 5) and **the result**. One match per day of the
   event (`TeamMatches`, EventID + OccurDate), its row made the first time the coach does something with it; an older app keeps
   seeing the plain event. **A season's fixtures from a CSV** (the console's Utakmice › Uvoz rasporeda: Datum, Vrijeme, Protivnik,
   Domaćin D / G / N, Mjesto, Natjecanje, Okupljanje, Trajanje; Croatian or English headers, `;` or `,`): checked first, every wrong
   cell named by its line, nothing made from a file with an error; then each line is an event through the event form's own checks, a
   line already in the calendar (the same group, day, time and opponent) skipped. The president, the secretary or the group's coach.
2. **The squad** (Termin › Utakmica › Sastav, a picker: the president, the secretary, a coach of the event's groups; a team manager
   only scores): picked **from those who answered "Dolazim"** (where the event asks; the whole list where it does not), at most the
   sport's squad (football 23, futsal 14, handball 16, basketball 12, volleyball 14, water polo 15). **The medical block where the
   sport's rule asks for it** (every team sport: the six and the plain list): a player whose certificate is expired or missing on the match day (§4.11; one
   running out is still valid) cannot be put in (118195). The pick page shows the 🩺 icons as the RSVP list does (one logged look per
   opening, §5.8), and the refusal's look is logged too (context `squad`): the coach sees only what the certificate rules let them
   see. **Pošalji poziv**: one alert per adult of each player called and not told yet (the player's own account, every guardian and
   helper) with **the gathering time** -- "Poziv na utakmicu: Luka Horvat, Utakmica U11 – NK Gost, sub 13.12. 10:00, okupljanje
   9:15" -- and a mail to whoever has no phone with the app; a player taken off after being told gets "Promjena sastava". Sent in the
   club's name (`ClubSendCheck`).
3. **The lineup by sport** (Sastav › Postava): football, futsal, handball, basketball, volleyball and water polo each with their
   positions (GK DF MF FW; GK FX WG PV; GK LW LB CB RB RW PV; PG SG SF PF C; S OH MB OP L; GK CF CB WG PT), the shirt numbers
   (1–99, basketball from 0, water polo 1–15, each once), the starters within the sport's numbers (one goalkeeper where it has one) and the bench; the captain.
   **Any other team sport is a plain list** (the squad, no positions). **The coach decides when players see it**: by hand (Pokaži
   postavu), at once, at the gathering time or at the start -- a lineup shown before it is whole is refused (118201). Until then the
   families see the squad, not the positions.
4. **During the match one person taps** (Zapisnik uživo, a picker or a team manager): goals (basketball 1, 2 or 3 points, volleyball
   points), cards (handball and water polo a suspension, basketball a foul), substitutions, the periods' start and end, **Poništi** (an undo marks the tap it
   takes back; nothing is deleted) and Kraj utakmice. **One scorer at a time**: the first tap claims the match, another phone's taps are
   refused (118202) until it takes over (Preuzmi zapisnik). **It works with no signal**: each tap has the phone's own id, waits on
   the phone and is sent when the signal comes back; a batch sent twice counts once (`same`), the score on the phone is worked out by
   the same rules as the server's (`teamMatchRules.ts` `scoreOf`, the twin of `TeamMatchScoreFill`). **Members see the result live**
   (the match's page updates on `match:changed`); the end tells the squad's families once ("Rezultat: NK Gost – NK Primjer U11 0:1").
   A result typed by hand (Rezultat rukom, also after the day) wins over the taps until it is cleared.
5. **Statistics** (Klub › Utakmice, the console's Utakmice › Sezona: the board and the group's coaches): per player and season
   **appearances, minutes, goals and cards**, the team's record, as a CSV for Excel. **For younger children no rankings and no public
   goals per child**: under the club's age limit (**12 by default**, PLAN §9 question 31) the table is by surname, never by goals,
   the scorers' list leaves them out, and the match's page shows another family "Gol" without the name; **a club can only make the
   limit stricter** (12–18, the president: Utakmice › Dobna granica). A family always sees its own child's goals.
6. **Privacy.** **A child's name on anything public needs the existing consent** (`results_names`, §4.1, read only through
   `MemberConsentCheck`): the report to share (Podijeli izvještaj: the score, the competition, who played) names a player only with
   it, else **only the shirt number** ("#9"); no child under the limit is named as a scorer ("Strijelci se ne objavljuju za mlađe od
   12 godina."). Nothing of a match is on the site. Inside the club the names follow the roster's rules.
7. **A cancelled or moved match tells everyone who was called** (§4.7's notice reaches the called players' adults too, also those
   who never answered). **The season's record for the coach, with CSV** (step 5); the club's export has the matches and the squads.

**Who:** a match's page: the club's staff, the families on its list; the squad, the call, the lineup and the details: a picker; the
taps: a picker or a team manager; the season: the board and the group's coaches; the age limit: the president. **Rule:** Zakon o
sportu čl. 15 (the medical certificate; §4.11), GDPR čl. 6 and 8 with the club's consent purpose `results_names` for a child's name
in public (§4.1), the age limit as the club's own rule. **Still later:** COMET (§11 row 46), a player's own season page in the app,
lineups drawn on a pitch, a match report PDF, the federation's match sheet, minutes from the substitutions in sports without a clock.

### 4.25 Votes 1: the statute's rules, decision types and the voter roll (task 80)
PLAN §7 Phase 3's first step (§11 row 37, "Decision types and the voter roll"), built 2026-12-27 by queue task 80. **What a vote
is, who may vote in it, and whether it binds**: the casting itself (yes / no / abstain, secret ballots, receipts, the count against
the quorum and the majority) is row 38, the minutes and proxies row 39. The simple polls of §4.15 stay as they are (always advisory,
one answer per account); a vote counts members, never accounts.

**Steps**
1. **The club's rules from its statute** (the console's Glasanja › Statut). **The president types them, each with the article's
   number**: the bodies (the assembly always; the board, the supervisory board), each with its article, its quorum (none, a third,
   more than half, two thirds of the members with the right to vote) with its article, and **whether the statute provides for its
   electronic voting** with that article; who votes (the membership categories: active, supporting, honorary, executive) with the
   article; the fee condition (none; the membership fee due by the day of the call paid; nothing overdue at all) with its article;
   **minors from 14** (allowed or not) with the article; **a parent voting in a child's name** (only where the statute says so) with
   the article; proxies and their limit, secret ballots, each with the article. A rule that allows something without its article is
   refused (42256); the rules that do not fit together (no assembly, a kind for a body that is not there, a secret ballot the statute
   does not allow) 42255. **Another board member confirms them** (the treasurer or the secretary: never the one who typed, 118223)
   or sends them back with a note; a confirmed version is replaced by the next confirmed one, never edited, and a vote already called
   keeps the version it was called under. The president or the secretary also enter who sits on the board and the supervisory board
   (current members of the club, 118242): they are those bodies' voters.
2. **No statute clause for a body's electronic voting = a consultation only.** Every vote of such a body is called a consultation,
   never a decision: **the notice is the first thing on every screen, alert and paper of a vote** ("Savjetovanje, nije odluka kluba:
   statut kluba ne predviđa elektroničko glasanje upravnog odbora. Odluku donosi upravni odbor na sjednici." / "Obvezujuće glasanje:
   statut kluba (čl. 20) predviđa elektroničko glasanje skupštine."), the app's and the console's, the roll's PDF, the alerts.
3. **Decision types**: annual report, financial report, election, statute change, fee, other -- each with its body, its majority
   (more for than against; more than half of those who voted; more than half of all with the right to vote; two thirds of those who
   voted; two thirds of all) and whether it must be secret, with the article. **The defaults are the app's proposals with their
   source, not law** (Zakon o udrugama čl. 16–18 for the assembly's powers; HAVK Mladost's statute of 28. 3. 2024. for 2/3 of all
   on a statute change; RESEARCH §5.2): a kind saved with no article reads "prijedlog aplikacije" wherever it shows.
4. **The roll.** For the assembly every member of the club on the day (joined by it, not left); for the board or the supervisory
   board its members. Each member with the right, or **the reason without it, in this order**: the category has no vote under the
   statute; no date of birth (the age cannot be checked); under 14; 14–17 and the statute lets no minor vote; 14–17 without a
   parent's written consent; the statute's fee condition not met on the day. **The Pregled shows the roll as it would freeze, writing
   nothing.** While the vote has not started the president or the secretary may **correct a row with a reason** (also put a member
   missed at the call on it, marked as added by a correction): **the correction goes into the log** (who, the role, when, from what
   to what, the reason, the objection if one led to it) and the member (or the parent) is told.
5. **The roll is frozen when the vote is called** (Raspiši: the president or the secretary, the next number of the year with no gaps
   -- "1/2027" --, the start from now to 180 days ahead, at least one member with the right): **its day and number** are the vote's,
   the rules are copied from the statute's confirmed version, and **a later payment, a new member, a birthday or a consent changes
   nothing** (only a correction does). The call tells every member on the roll (their own account) and, for a member under 18, every
   full guardian -- never pratnja. **A member sees "Imaš pravo glasa" or why not** (☰ › Više › Glasanja, per member they act for),
   the vote's rules with their articles, and may **object before the vote** (Prigovor na popis: for themself, or a full guardian for
   a minor; one open objection per member; withdrawn while open); the board accepts (the row corrected in the same call) or refuses
   with its reasons, and the objector is told. A vote cancelled with a reason tells everyone the call told; its number stays used.
6. **Minors from 14** vote only if the statute allows it, **with a parent's written consent kept like the plan's other consents**
   (the purpose `minor_vote` in `MemberConsents`, append-only, the text's version and who signed; given by a full guardian only, for
   a member aged 14–17 only: 118241). Under 14 nobody votes. **A parent never votes in a child's name unless the statute says so**
   (then the row says "glasa roditelj"); the casting itself is row 38's.

**Who:** the statute's rules, the votes, the roll and the objections: the board (the president, the treasurer, the secretary;
`VoteBoardAccess`) -- the president types, another board member confirms, the president or the secretary enter the bodies, call,
correct, decide and cancel; a member and a full guardian their own rows (never pratnja, never a guardian of an adult). **Rule:**
Zakon o udrugama čl. 13(3) (the statute sets how bodies decide), čl. 16–18 (the assembly), čl. 17(3)–(4) (minors from 14 only as the
statute allows, with a parent's written consent); quorum, majorities, proxies, secret ballots and electronic sessions are left to
the statute (RESEARCH §5.2: no Ministry model statute found), so the app copies the club's own. **Built on a sample:** no real
statute has been seen (the demo's NK Primjer statute is made up), and the minor's consent text is a draft for the lawyer (§9
question 32). **Still later:** the ballots, receipts and the count (row 38, §4.26), the minutes, hybrid sessions and proxies (row 39, §4.27), the
statute clause generator (row 40), a vote's own reminder before it opens.

### 4.26 Votes 2: binding votes (task 81)
PLAN §7 Phase 3's second step (§11 row 38, "Binding votes"), built 2026-12-27 by queue task 80's successor, queue task 81, on top of
§4.25: **the call's texts, the ballot, secrecy, the chain, the count and the register**. The minutes, hybrid sessions, proxies and paper
ballots stay row 39. A vote of a body without the statute's clause is still a consultation (§4.25 step 2), said first everywhere,
and goes into the register as one.

**Steps**
1. **The call** (the console's Glasanja › Raspiši): the title and type as in §4.25, now with **the proposals** (1 to 10, in their
   order: each a title of 3–200 characters and a text; a **yes / no** proposal answered za · protiv · suzdržan; **one of several**
   with 2–30 options; **an election of N** with 1–30 candidates and 1..N seats; 118248), **the start and the end** (the end more than
   an hour after the start and at most 30 days after it: 118247) and **the notice period from the statute**: each body's notice in
   days (0–90) with its article, typed into the statute by the president like the other rules (42255 / 42256) -- the start at least
   that many days after the call (118246; "Pregled" shows the notice, its article and the earliest start). **Attachments** (PDF or
   pictures, at most 10, each with its SHA-256) are added by the president or the secretary between the call and the opening only
   (118257). A vote called by task 80 (no end, no proposals) keeps working as it did and takes no ballot (118263).
2. **The opening**: at the start the vote's clock (`VoteTickApply`: the minute job `votes-tick`, and any read or ballot first) writes
   the chain's `opened` event with **the content**: every proposal's text, every option, every file's name and SHA-256 and the frozen
   roll; **its SHA-256 is the vote's `ContentHash`**, shown on the vote's page. Nothing of it can change after that (no route edits a
   proposal, an option or a file; the chain check finds a changed row: step 4). **A mistake means cancelling and calling again** (the
   next number; the cancelled one keeps its own).
3. **The ballot** (the app's ☰ › Više › Glasanja › the vote › **Glasaj**: one proposal per screen, then "Poslati glas?" with the
   answers, then **Pošalji glas** once): for a member on the roll with the right, cast by whom the frozen roll says (the member's own
   account; a full guardian only where the statute lets a parent vote: 118253); **every proposal answered once, as it allows** (118254);
   one ballot per member (**two taps at once wait for each other on the vote's locked row, and a unique key stands behind it**:
   118251); before the start 118249, from the end's second on 118250 (`UTC_TIMESTAMP(3) >= EndsAt`: the last second counts, the
   next does not); a member who left the club during the vote 118255 (the frozen roll keeps them: E does not change). **The receipt**
   (`XXXX-XXXX-XXXX`, random) and the cast event's fingerprint are shown once and kept in the app; **it proves that the ballot was
   counted (it is on the list of counted receipts after the end, and the chain check takes the fingerprint), never what was chosen**.
4. **Public and secret.** A **public** vote keeps the answers by member (`VoteBallots`), and the cast event carries them: after the end
   the board sees who answered what. A **secret** vote (the type's rule from the statute) keeps **who voted apart from what was
   chosen**: the cast event and `VoteCasts` hold the member, the time and the receipt only; the choices go into the box
   (`VoteSecretBallots`): one row per proposal under a random key, **with no member, no user, no time, no counter, no shared key and
   no order** (the key is random, so the rows' order is too); nothing of a choice is in an alert, the audit, the API's log (the route
   logs no body; the proc's error handler writes a number only), the backups' notes or an error report. `votes2.db.spec.ts` searches
   the WHOLE database after secret casts for any column holding a voter next to a choice. **A secret group of fewer than 5 with the
   right to vote** gets the warning ("mala skupina: tajnost se može naslutiti") at the call, on the vote's page and in the register.
5. **The chain** (`VoteChain`, one per vote, written only by `VoteChainAdd`): called, roll_changed, file_added, opened, cast, reminder,
   cancelled, closed, decision -- **each event's hash = SHA-256(previous hash | vote | seq | kind | time | payload)**, the first over 64
   zeros. **The check** (`GET /votes/:id/chain`, the board's Provjeri lanac, after the end or a cancel: 118259; and
   **`node bin/CheckVoteChain.js <VoteID> | --all`** in `api/`, on the box `node running/bin/CheckVoteChain.js`) walks a vote from start to end and **finds a changed, removed or
   added row** -- of the chain (seq, prev, hash, kind, payload, time), of the content against the opening (content, content_hash), of
   the rules and times against the call (rules), of the casts, the public ballots and the box against the chain and the close (cast,
   ballot, box, closed) -- and a fingerprint kept outside (a receipt's, the register's) that is not in it (anchor).
6. **The result**, only once the end has come (`VoteFinishApply`: the counts per proposal, the casts, the roll's E, **the box's hash and
   the receipts' hash** go into the `closed` event; **before it nobody, the board included, sees a turnout, a count or who voted**):
   turnout (casts of E), **the quorum and the majority by the frozen rules** (§4.25: none, a third, more than half, two thirds of E;
   the six majorities), and **both ways of counting** on the page (of those who voted, and of all with the right to vote), whichever the
   statute takes; an election elects the first N strictly above the next (a tie at the border fills neither seat), nothing adopted or
   elected without the quorum. The alert `vote_result` goes to whoever the call told; who voted (names, never what, for a secret vote)
   and the counted receipts show after the end.
7. **The decision** (the console's Upiši u knjigu odluka, the president or the secretary, once: 118262, after the count: 118261) goes
   into the **existing register of decisions** (§4.15, the next number of the year): the vote, its rules, the head lines, each proposal's
   result and **the `closed` event's hash** (the anchor a later rewrite of the chain cannot match); the chain's `decision` event links
   it. **A vote of a body without the statute's clause goes in as a consultation**, its notice first.
8. **Reminders**: the board's **Podsjeti** while it is open (the president or the secretary, at most once in 6 hours: 118260) and one
   automatic reminder in its last 24 hours past half its time, **only to those on the roll with the right who have not voted** (the
   member's account, or the full guardians where a parent casts); **the text names the vote, the club, the title and its end, nothing
   about how many or how others voted**.

**The limits: what the server's administrator could still do** (said here honestly; no club data leaves the box, but a person with
root on it and the database is trusted for these):
- **Read who voted how in a secret vote while it is being cast**: the API process holds the ballot in memory for the request, and the
  network between Apache and the API is the box's own; a modified API could log it. Nothing we ship does.
- **Link a secret choice by MySQL's own records**: the binary log (if switched on), the redo and undo logs and the general / slow query
  logs keep the statements with their order and time, and InnoDB writes the `VoteCasts` row and the box's rows in **one transaction**
  (its hidden transaction id). **MySQL 8 keeps the binary log by default** (30 days): whoever reads it can match a cast to its box
  rows while it lasts. Whether to switch it off on the box is the owner's decision (`api/docs/RUNBOOK-environments.md` §6, the
  check; `ORDERTODO.md`); the general log stays off. The hourly and daily backups are dumps of the tables, which hold no such link.
- **Change a secret answer before the end**: the box's hash enters the chain only at the close, so a row changed while the vote is open
  is counted as changed and not found by the check; after the close any change is found.
- **Rewrite a whole chain consistently** (every hash recomputed, as the rehearsal's R33 does to move a vote's clock): the chain alone
  cannot see it; **only a fingerprint kept outside it can** -- a member's receipt and cast fingerprint (on their phone), the register's
  entry, the club's export. `CheckVoteChain.js` takes them (the API's `Expect=`).
- **The server's clock decides** the start, the end and the last second.
- What this does not change: a minor aged 14–15 has no account (§4.9 rule 3), so votes only where the statute lets a parent cast; a
  member who leaves during the vote cannot cast, and the turnout still counts against the frozen roll.

**Who:** the call, the files, Podsjeti, the chain check and the register: the board (`VoteBoardAccess`; a treasurer reads, the
president or the secretary write: 118226); the ballot: the member or the guardian the roll names. **Rule:** Zakon o udrugama čl.
13(3), 16–18 (the statute sets the notice, quorum, majority and secret ballots: RESEARCH §5.2–5.4); the secret ballot's separation
and receipts follow RESEARCH §4.6. **Built on a sample:** the NK Proba / NK Primjer statutes are made up; the notice period, the
secret-ballot rule and the small-group threshold of 5 are the app's proposals until a real statute and the lawyer (§9 question 32).
**Still later:** a re-count by hand on paper, the statute clause generator (row 40). (Minutes, hybrid sessions, proxies, paper
ballots and a re-ballot: §4.27, task 82.)

### 4.27 Votes 3: the session in the room and online, rounds, paper, proxies, the minutes (task 82)
PLAN §7 Phase 3's third step (§11 row 39, "Minutes, hybrid assembly, proxies"), built 2026-12-27 by queue task 82 on top of §4.25
and §4.26: **a body's session (the assembly, the board) with its agenda and its call, who is present in the room, online or by
proxy, the quorum counted live, timed rounds voted on phones and on paper, the statute's rules for a tie and for no quorum, the
minutes and what must go to the county office**. A session is a vote of its own (`Votes.Mode 'session'`: the number of the year,
the roll frozen on the call day, the chain of §4.26) that takes no ballot itself; **each round is a vote too** (`Mode 'round'`, the
session's child with its own roll, chain, receipts and count), so all that §4.26 says of a ballot, secrecy, the chain, the count and
its limits holds for every round. A session is the body's own meeting, so it is binding whatever the statute says of electronic
voting (§4.25 step 2): the phones and the paper only count the votes of the room ("Glasanje na sjednici: … odlučuje na sjednici;
prisutni glasaju na mobitelu ili na papiru").

**Steps**
1. **The call** (the console's Glasanja › Sazovi sjednicu, the president or the secretary): the body, the title, regular (the
   assembly's annual one: its minutes go to the county office, step 7) or extraordinary, the place, the start and **the agenda** (1 to
   30 items in order: a title of 3–200 characters and a text; an item that **decides** names a decision type the statute gives that
   body -- its majority, secrecy and article are copied onto it -- and a shape as in §4.26: yes / no, one of 2–30, an election of N;
   an item that does not decide is a report or a discussion: 118293). **The statute decides, and is copied onto the session**: the
   notice period (the start at least that many days after the call: 118246), whether members may take part online (a body's new
   `Remote` with its article; a session online also needs the meeting's https link: 118271), the tie rule, the wait for a quorum and
   the club's proxies (allowed, the limit per person, the article). "Pregled" shows them and the earliest start first. The call
   freezes the roll (as §4.25) and alerts the roll's accounts and the full guardians of a member under 18 (`vote_called`). A session
   is cancelled only before it opens (118295).
2. **The desk and the officers**: the president and the secretary, and **the chair and the recorder through their own accounts** --
   the desk opens, takes presence, opens rounds, types paper and ends (the treasurer reads: 118266). The board names the chair
   (predsjedavajući), the recorder (zapisničar) and two verifiers of the minutes (ovjerovitelji), as the body elects them: each a
   member of the roll or a guest by name, four different people (118292); the chain's `officers` event.
3. **The opening and presence**: the chair opens the session from its start, once (118269); **the content locks** (the agenda, the
   files and the roll into the chain's `opened` event, its SHA-256 the session's `ContentHash`: no correction or file after it).
   Presence (from an hour before the start): **in the room by the member's card** (task 78's QR, read by the console: a code of this
   session's roll that has not expired, 118296) **or by hand**, with "votes on paper" for whoever has no phone; **online by the member
   in the app** (Pridruži se na daljinu, once the session is open and only where it allows it: 118268, 118271), leaving the same way;
   a member not on the roll 118272. Every in and out is an `attendance` event.
4. **The quorum, live and per item**: present = in the room + online + represented by a proxy whose holder is present, of the frozen
   roll's E, by the body's quorum (§4.25); the desk's page shows it all the time and **a round opens only with the quorum** (118274).
   With none at the start, where the statute has a wait ("sjednica se odgađa 30 minuta, nakon čega se odlučuje ako je prisutna
   trećina"): **Čekamo kvorum** once (118288), and after its minutes rounds open with the statute's lower quorum (`Reduced`).
   Still none: **Odgodi sjednicu** with a reason (118289), only before any round (118273: a session that voted is ended); **a new
   call names the postponed one** (`RepeatOf`, the same body only: 118297) and its agenda is typed anew.
5. **A round** (the chair's Otvori glasanje on one item, 1–30 minutes, 3 by default: 118275; one round open at a time: 118273):
   **its voters are frozen at its opening** -- who is present by phone, on paper, and the members represented (`AssemblyRoundVoters`)
   -- so someone who comes in during a round has no vote in it. The alert `session_round` goes to whoever may cast by phone (the
   member's account or a full guardian, as the roll says; a proxy's holder), never to a represented member. **One vote per member per
   item** (`AssemblyCastCheck`, before `VoteCast`'s one ballot): a member present by phone casts in the app (Glasaj, the round's page,
   §4.26's ballot); **a represented member only through the holder** (`CastAs proxy`), never their own phone (118277); **a paper
   voter never by phone** (118278). The minutes over, any read counts the round (`AssemblyRoundsTick`): its result, quorum and majority
   as §4.26's, both bases.
6. **Paper**: in a **public** round the desk types a paper voter's ballot under their name and **a second person of the desk types
   it again**: only the same choices cast it (118279 the same person, 118280 other choices; the first entry stays until withdrawn).
   In a **secret** round nobody's paper is typed one by one: the desk counts the box and types **the totals** (ballots, invalid,
   abstain, for and against or each option), a second person confirms the same totals (118281 when they do not add up: at most the
   paper voters, the invalid at most the ballots, the valid = the answers); the totals go into the round's `closed` event.
   **Papir je gotov** closes a round's paper (118294 while an entry waits or a secret round's totals are not confirmed); a round with
   no paper voters is done at once. The round is counted only when its minutes are over and its paper is done.
7. **A tie** (yes / no as many for as against, two at the top of a choice, a tie at an election's last seat), by the statute's rule
   copied at the call: **not adopted**; **a repeated round** of the tied only (Ponovi glasanje, `Reason tie`; an election keeps whom
   it elected and repeats the seats left), at most **3 rounds** of an item (118276; the third tied is not adopted); or **the chair
   decides** -- the chair's own vote in a public round (a secret one is repeated instead). A choice or an election with nobody over
   the majority may be put again (`Reason again`), within the same three.
8. **Proxies** (punomoć), only where the statute allows them (118283): who for whom, for this session, both on the roll with the
   right and voting themselves (a child's vote is the parent's, never a proxy), one proxy per member, a holder gives none (118285), at
   most the statute's limit per holder (118284), and **the signed paper as a file** (PDF or a picture, its SHA-256 in the chain's
   `proxy` event: 118286 without it). **The member withdraws it in the app** (the session's page, Povuci punomoć, asking on the page)
   or the desk does with a paper brought to the room; **it counts from the next round opened** -- a round already open keeps its
   voters. The member then joins and votes themself.
9. **The end and the minutes**: the chair ends the session when no round is open or uncounted (118273); the chain's `ended` event
   names every round's close. **The app drafts the minutes** (ZAPISNIK: the body, the number, the time and the place, online if so,
   the chair, the recorder and the verifiers, who was present in numbers -- in the room, online, by proxy, of E --, each item with its
   text, rounds, result and decision), **the recorder edits them** (10 to 60 000 characters, after the end only: 118289), the PDF
   (Zapisnik: the saved text, or the app's draft marked "NACRT" until one is saved; the list of those present as its attachment, "Prilog: popis prisutnih") is printed and **signed by
   hand**, **the scan is kept** (its SHA-256), and the president or the secretary **locks them** (118290 without the scan): the
   text's and the scan's SHA-256 into the chain's `minutes` event; nothing of them changes after that (118289).
10. **What must go to the county office**, made at the lock from the session's results, a list with the article and the deadline:
   the regular assembly's minutes (Zakon o udrugama čl. 19. st. 1. podst. 4.: to the county's office that keeps the register of
   associations, "nadležno upravno tijelo županije, odnosno Grada Zagreba"; no deadline set), an adopted change of the statute and an
   election of the persons authorised to represent (čl. 27. st. 1., 3. i 4.: within **60 days**, with the minutes). **The board marks
   one handed in** (Predano, the day: not in the future nor before the session). **The app sends nothing anywhere.**

**Who:** the call, the officers, proxies, the postponement, the lock and the filings: the president or the secretary (`AssemblyAccess`
Enter); presence, rounds, paper, the end, the minutes' text and the scan: the desk (Enter + the session's chair and recorder); the
treasurer and the rest of the board read; members see their own session (Glasanja › the session: the agenda, the facts, their
presence and rounds, proxies given and held) and vote by phone. **Rule:** Zakon o udrugama čl. 13(3) (the statute sets how bodies
meet and decide), 16–18 (the assembly), 19. st. 1. podst. 4. (the minutes to the register's office), 27 (changes within 60 days);
quorum, proxies, secret ballots and taking part online are the statute's (RESEARCH §5.2: the law sets none); the paper entered by the
desk and proxies with the signed authorisation and a cap per holder follow RESEARCH §5.3, the secret paper as totals only §4.6.
**Built on a sample:** the NK Proba / NK Primjer statutes are made up (NK Primjer's demo session 2/<year>: `demoAssemblies.sql`);
the tie rule's chair, the wait, the three rounds, 1–30 minutes and the two entries are the app's proposals; whether proxies, a
session partly online and a scanned signature satisfy a club's statute and the law is the lawyer's (§9 question 34;
`api/docs/DATA-rights.md` question 13). **Still later:** a fully virtual session with video and identification (as ZTD čl. 274 asks of
a company), the statute clause generator (row 40), filings sent electronically (the register's e-service, when one exists), a
proxy limited to some items.

### 4.28 Volunteers (task 83)
PLAN §7 Phase 3's "volunteers" (§11 row 43), built 2026-12-27 by queue task 83. **The law, read in the text in force on 2026-12-27:**
the Zakon o volonterstvu, **NN 58/07, 22/13, 84/21** (in force since 31.7.2021; zakon.hr's consolidated text, which calls itself
unofficial, and the NN issues it lists), and the **Pravilnik o sadržaju izvješća o obavljenim uslugama ili aktivnostima organizatora
volontiranja, NN 109/2021** (8.10.2021, made under čl. 33 of the law; narodne-novine.nn.hr/clanci/sluzbeni/2021_10_109_1920.html).
Every article below is the one that text gives. RESEARCH §4.6 names the same articles; two of its lines are made exact here: the
under-15 night rule is čl. 13(3), and the 31 March date is the Pravilnik's (čl. 4), not the law's (čl. 33 leaves it to the Pravilnik).

**Steps**
1. **An action** (the console's **Volonteri › Nova akcija**, the president or the secretary): the title, what is done, what is expected
   of the people (when to come, what to bring), the place, the start and the end (Zagreb time), how many people are needed, the
   **leader** (an account the club knows, §4.13's list; none = the board leads), and what the law asks about it:
   - **dugotrajno** (long-term): at least twice a month through at least three months without a break (čl. 3(2)); else short-term
     (čl. 3(3));
   - **s djecom** (with children, persons with disabilities, the elderly or the sick: čl. 10(1), 26(3));
   - **u inozemstvu** (abroad, organised from here: čl. 26(3)) with the report's region (EU, Europe outside the EU, Africa, Asia,
     other), and whether an adult of the club goes with minors (čl. 12(5));
   - **povećani rizik** for life and health (čl. 26(3));
   - **odgoj za volontiranje** (educational, for children under 15: čl. 13(1)) with its basis typed (the agreement with a school, or
     the competent body's consent: čl. 13(1) lets a club organise it only so);
   - the kind of service, as the report's section 3 groups it: administrative, intellectual, social, physical, other.
   It is open for sign-up until its end or until the board closes it; a cancel takes a reason and tells everyone signed up.
2. **Signing up** (the app's ☰ › Više › **Volontiranje**, "Moje"): the open actions of the clubs I belong to. **Members and parents
   sign up**: an adult member or a member with an own account for themself, any account the club knows (a parent, a grandmother, a
   role) for themself, a full guardian for their child; **a helper (pratnja) never for a child**. One question per screen: Za koga? →
   what the club needs for the report and does not know yet (the birth date, the sex with "ne želim reći", the citizenship) →
   "Želite li pisani ugovor?" (čl. 26(3) "kad volonter to zahtijeva") → the summary → **Prijavi se**. The board can add any person the
   club knows and **a person from outside** (the console: the name, the birth date, the sex, the citizenship; no account, no contact
   kept). A volunteer is ONE row per club and person (`Volunteers`): the member's record, the account, or the outside person. The board
   (or the action's leader) **accepts or declines**; the person and a child's adults are told.
3. **Age: the API refuses the rest** (`VolunteerAgeCheck`, the twin `ageRule`; the age on the action's first day):
   - **18 or older**: yes;
   - **15–17**: only with **a parent's written consent** (čl. 12(1)) -- a full guardian's tap in the app (`MemberConsents` purpose
     `volunteering`, as task 80's `minor_vote`; the guardian signing the child up is asked it on the page first), or the signed paper
     the board records (`Volunteers.PaperConsentOn`); **never at higher risk** (čl. 12(2): nothing that risks health, development or
     school; čl. 12(5): no heavy effort); **abroad only with an adult of the club** (čl. 12(5));
   - **under 15**: **only an educational action** (čl. 13(1)), with the parent's written consent (čl. 13(2)), **never between 23:00 and
     06:00** (čl. 13(3): such an action's times and every hours entry stay inside 06:00–23:00), never abroad or at higher risk;
   - **no birth date**: refused until it is known.
   The check runs at the sign-up, the board's adding and accepting, an hours entry, and a change of the action (a minor already on it
   stops a change that would refuse them).
4. **Work with children needs the same criminal-record check as a coach** (§4.13): accepting a volunteer on an action with children
   needs **a clear, current posebno uvjerenje on file and no ban** (`VolunteerChildWorkOk`, as task 72's lessons): ONE neutral refusal
   that names none of the three, the board's list only "provjera: u redu / nije u redu" (as the coach register's fourth warning), the
   leader nothing. The check is kept per account, so **a person from outside without an account cannot work with children**. Everyone
   signed up or accepted on an action with children that has not ended is on the president's Posebna uvjerenja list (`Why
   volunteer`), so a missing one is on Obveze (§4.16); **a ban takes them off every such action in the same transaction**. The law
   asks the certificate only for long-term volunteering (čl. 10(6), 27(3)) and lets a short-term one rest on the volunteer's written
   statement and constant supervision (čl. 10(5), 27(2)); the club's rule is the stricter one (§4.13 step 1, RESEARCH §4.1 "Concl.";
   §9 question 35).
5. **The contract** (čl. 26(3)): the app says when it must be written, and why: **long-term**, **with children**, **abroad**, **higher
   risk**, **a foreign citizen**, or **the volunteer asked** (twin `contractReasons`); and prepares **the PDF to sign** (Ugovor o
   volontiranju) with čl. 27(1)'s parts: the parties (the club's name, seat and OIB; the volunteer's name and birth date, the address
   written by hand), the place and the time, the activities and what is expected, the rights and duties (čl. 30–32), the volunteer's
   safety and, at higher risk, the insurance (čl. 32(2)), how the agreed rights are secured (costs paid back against a bill, čl. 15(2)),
   how it ends (either side, any time; a minor with the parent's knowledge, čl. 12(7)); with children **the volunteer's statement** that
   none of čl. 10(3) applies (čl. 27(2)) and, long-term, the consent to the club's request for the posebno uvjerenje (čl. 27(3)); for a
   minor **the parent's consent and signature** (čl. 12(1)). **The signed copy is kept with the volunteer** (a scan, PDF or image up to
   10 MB, its SHA-256; S3 `volunteer-contracts/<ClubID>/…`); a member's page shows it. An unsigned contract blocks nothing; the action's
   and the volunteer's rows say "Ugovor nije potpisan" until the scan is in.
6. **Hours: entered by the action's leader (or the board), confirmed by the volunteer.** Per volunteer and day: from and to (Zagreb), at
   most 16 hours, not in the future, inside the action's days. **The volunteer confirms** in the app (Volontiranje › Sati za potvrdu:
   **Potvrđujem** · **Nije točno** with a reason; for a child the full guardian); for a person who signs on paper the board records
   "potvrđeno potpisom". An entry changes only until it is confirmed (a disputed one is corrected and asked again). Only confirmed
   hours count in a confirmation and the report. More than 38 hours a week (čl. 11(2), over three months) is warned on the volunteer.
7. **Costs paid back are Blagajna's and never a reward** (čl. 3(1), 15): the treasurer or the president records **Naknada troška** on
   the volunteer -- the kind as the report groups it (prijevoz, smještaj, prehrana, edukacija, ostalo; čl. 15(2)'s list), the amount,
   the day, **the bill's number** (čl. 15(2): against a bill; a per diem at most the state servants' rate), the action. In cash it is
   **an isplatnica** of the new expense type `volunteer` ("Naknada troškova volontera"), written by Blagajna's one writer (§4.14); by
   bank the statement's outgoing line is typed `volunteer` in Blagajna and then linked to the volunteer. No other kind exists, there is
   no amount without a bill, and every text says it is not a reward. A storno in Blagajna takes the cost out of the report.
8. **The confirmation** (potvrda o volontiranju, čl. 34), **on request**: the volunteer or the parent asks in the app (the year, or
   everything); the board issues it in the console as **a PDF**: the volunteer's name and birth date, the period, the confirmed hours,
   the actions and what was done, the training if any, the signature line of the person who represents the club (čl. 34(1), (2); signed
   by hand, or by the club's own e-signature, čl. 34(3)). Every issued one is a row the report counts. Long-term volunteering is owed
   one without a request (čl. 34(7)): its action's page says so. The potvrda o kompetencijama (čl. 34.a) is not built.
9. **The yearly report** (Volonteri › **Godišnje izvješće**, the president and the secretary), due **31 March** for the year before
   (Pravilnik čl. 3, 4), filed electronically in the ministry's system (čl. 7) -- **the app does not send it**. The page gives the
   form's numbers one by one, each with **Kopiraj**, and a CSV: section 1's organizer data from the club; section 2 the volunteers (a
   person with confirmed hours in the year, once however many actions), of them long-term, by sex (Ž / M / not stated), by age on the
   first day volunteered that year (0–14 "djeca uključena u odgoj za volontiranje", 15–17, 18–30, 31–45, 46–65, 66+), by citizenship,
   the Croatian citizens by region, the confirmed hours, the confirmations issued, the competence confirmations (0), the costs by
   kind in euros (the 2021 form still says "u kunama"); section 3 the volunteers by kind of service. Inclusive volunteers, the number
   of programmes, the cooperation and the coordinators are the secretary's (the page shows the actions and their leaders as a hint).
   **The reminder from 1 March**: Obveze has the line since task 25; the daily step `volunteers` alerts the secretaries (else the
   presidents) once from 1 March, with the year's numbers in words, and again 7 days before the due day unless the line is done --
   only a club with volunteering recorded that year (Pravilnik čl. 2: an organizer who organised volunteering in the period).

**Who:** the president and the secretary everything but the money; the treasurer reads and records the costs (`TreasuryAccess`); the
action's leader their action's volunteers (names only) and their hours; the volunteer and a child's full guardians their own sign-ups,
the consent, the hours to confirm, the confirmations; a helper nothing for a child. Criminal-record data as §4.13. **Rule:** a written
contract where čl. 26(3) says; 15–17 with the parent's written consent, under 15 educational only and never at night (čl. 12, 13);
costs against bills and never a reward (čl. 15); the confirmation on request (čl. 34); the report by 31 March (Pravilnik NN 109/2021);
the check before work with children (§4.13). **Built on a draft:** the contract's and the confirmation's wording (the lawyer's, §9
question 35), the consent text, the demo's actions. **Still later:** the potvrda o kompetencijama (čl. 34.a), volunteers of EU
programmes, the insurance itself, the 38-hour rule enforced, the ministry's e-service.

### 4.29 The club's subscription: by invoice, outside the app (task 84)
§11 row 36, the owner's request of 2026-12-28, built the same day by queue task 84. **Switched off**: while `beta_all_free` is on (it
is) nobody loses anything and nobody gets a mail about it. **It is a record our staff keep by hand**: no invoice is issued here (that
is another program) and nothing is charged. The model was crkvaNaDlanu's task 23. **The prices are proposals** (§9 question 4).

**What belongs to what** (`PlanFeatures`; the one list, shown to the club on its page):

| part | features | from |
|---|---|---|
| **free core** | members, the members list and its exports (čl. 12), guardians, sign-ups and consents, the calendar, attendance, the membership card and QR check-in (task 78), chat, announcements, polls, fees with slips, matching and reminders, the family's payment, instalments and credits (task 77), matches (task 79), the obligations list | always |
| **Uprava** | medical certificates, the coach register, criminal-record certificates, the treasury and the books, the register of decisions, votes and sessions (tasks 80–82), volunteers (task 83) | the plan `uprava`, by the number of active members |
| **Tereni** (an add-on, with either plan) | courts, booking, court prices, lessons, the ladder, tournaments (tasks 70–74) | the add-on, per court |

**Steps**
1. **The price list is data** (`SubscriptionPrices`, one row per day it starts to hold): Uprava 19 € up to 100 active members, 29 € up to
   250, 49 € above; Tereni 10 € per court; a month; **a year is 10 months**. Our staff type a new list behind the step-up, from tomorrow
   at the earliest. A period is priced by the list in force **on its first day**, so a changed price counts from the next period. **An
   agreed price** (per month, for everything the club has) replaces the list and stays with its club until our staff change it.
2. **Per club** (`ClubSubscriptions`): the plan, the add-on, the agreed price, monthly or yearly, free until, the pilot's mark, a note.
   The row begins when the club goes active, with **60 free days**; a pilot is free at most a year and always has an end. Nobody pays
   before **1 September 2027** (`subscription_starts_on`), whatever its free days say.
3. **A period** starts the day after the last covered day and ends the day before the same day of the next month or year; a club that
   began on the 31st has the last day of a short month and the 31st again after it (`AnchorDay`). **The members and the courts are
   counted on the period's first day and kept** (`SubscriptionCounts`): active and executive members who had joined and not left;
   supporting and honorary members do not count (§9 question 36).
4. **Our admin › Pretplate:** every club with its state: *nije počelo · besplatno · plaćeno · uskoro istječe* (14 days) *· kasni ·
   besplatni dio* (nothing to pay). A payment is recorded by hand when it is seen on our account (the first unpaid periods in order, the
   invoice's number); it is never edited or deleted, **the last one may be cancelled with a reason**. **Za račune:** the unpaid periods
   that have begun or begin soon, as CSV for the program that makes the invoices. Everything here is audited and behind the step-up.
5. **The club's console › Paket kluba, the president and the treasurer only** (anybody else a 403): the plan, until when it is paid, the
   next amount, and a slip (HUB-3A, `HR01 <club>-<YYYYMM>`) to our IBAN once it is set; it is empty now, so there is no slip. One mail 14
   days before the last covered day and one 3 days after it, to those two; days are settings, 0 = never sent.
6. **When a paid part is not covered** (with the beta off; 14 days of patience after the last covered day for a club that has
   something to pay): **the free core works on; Uprava and Tereni are read-only**. Everything is seen and exported by the same access
   rules as before (health and criminal-record data too), nothing new is entered, nothing is deleted. The one gate is
   `ClubFeatureWriteCheck` in every writer's proc (117401 Uprava, 117403 Tereni); **a read or an export never asks it**, held by a test
   that reads every proc. **What stays open though it writes:** taking oneself out (cancel a booking or a lesson, leave a ladder,
   withdraw an entry or a sign-up, the club cancelling an action or a tournament's event); a vote or a session already called, to its end and its
   minutes; everything that keeps a barred person away from children (`ChildWorkBan`); deleting a health or criminal-record row, and the
   volunteer's confirmation the law obliges; the treasury entries that a fee's payment makes by itself.
7. **`beta_all_free` cannot be turned off by surprise.** Our admin › Pretplate › **Kraj uvodnog razdoblja** shows which clubs would
   lose what on a chosen day, and what of it they use; each is told by mail from there, or a note says how else it was told. The
   switch is refused (117405) while one of them has not been told at least **30 days** before. Turning it on again is always possible.
8. **The phone app sells nothing:** no price, no plan, no "buy" and no link to one. GET /clubs gives it only the names of the read-only
   features; a page says "Uređuje se u konzoli kluba" to the board and "Ovdje se sada ne upisuje novo" to the others. A test searches
   every text and every source of the app (`naTerenuApp/__tests__/neutralPlan.test.ts`).

**Who:** our staff everything of steps 1–4 and 7; the president and the treasurer read their own club's; nobody else anything.
**Known limits:** a ladder's or a challenge's deadline that passes while the ladder is read-only expires as usual; an older app
shows the API's refusal instead of the sentence of step 8; the CSV carries periods, not tax. **Not legal or tax advice:** the invoice, its VAT and the contract with
the club are the accountant's and the lawyer's (§9 questions 4 and 24, `ORDERTODO.md`, task 84). **Still later:** invoices, payment by card.

---

## 5. Backend

### 5.1 What stays from weAndMe
Ported as mojaRunda task 04 and iZgrada task 01 did, with their fixes.
- **Rules:**
  - authorisation in the stored procedures: each takes the calling UserID and checks the role in
    that club, or `MemberAccessCheck`; no route trusts an ID from the body;
  - JWT with per-device sessions (`jti`), on the phone in SecureStore; **no club and no role in
    the token**; the app (phones and its web build) stays signed in while it is opened at least
    once in 30 days, the console 8 hours (and 30 minutes idle) -- the same values in every app
    (task 38, the owner 2026-11-19; `api/CLAUDE.md` "Sessions");
  - private files in S3, only through the API (bills' photos, decisions' attachments, chat
    photos, logos);
  - `mysql/tables/` is the final state, every change a guarded, idempotent transform; fresh start
    at DB version 1;
  - every admin action audited (`AdminActions`); the step-up re-authentication, before every grant of money or
    sensitive data too (§2.5; task 32);
  - the export / erase rule: every table with a UserID or an address is in `UserDataExportGet`
    and `AdminUserErase`;
  - no request bodies in logs (OIBs, chat texts and statement files least of all); **no link's secret in any log or
    URL** -- a slip's or an invitation's token, a verify or reset UUID, a claim code: cut from the API's access and
    error logs and their answers, stripped from the mail log, left out of Apache's access log (task 32); a decrypted
    OIB or chat text only ever in the answer of a caller the proc let in;
  - UTC in the database; pnpm only; error-code ranges checked by `bin/CheckErrorCodes.sh`;
    locals in procs carry the `my` prefix.
- **Platform modules:** login, refresh, check, default, user (profile, settings, sessions, export,
  deletion request, erase), consents (terms and privacy versions), notifications (the inbox),
  pushTokens, storage (the orphan sweep), audit, announcements (ours, to all users), runtime flags
  and maintenance, the version gate, SES mail with `MailLog`, S3 (disk fallback in code), Expo
  push, socket.io realtime (rooms per user, per club and per conversation; signed in with `auth.token`, never a
  `?token=` in the URL, erased accounts and signed-out sessions refused, as on HTTP: task 32), the reminder queue
  and its worker (`ReminderQueue`, UTC `FireAt`, re-checked at fire time), the jobs worker with a
  lock (iZgrada `common/dailyJob`).
- **Kept from weAndMe's family organiser** (this is the part mojaRunda and iZgrada dropped).
  **The household itself is not kept** (decided 11.11.2026): `people` stays, and the link between
  an adult and a child is new, one row per pair. weAndMe's messages and calendar hang on the
  household; their ports (tasks 18 and 16) hang them on clubs and groups instead:

  | weAndMe | In Na Terenu | Why it fits |
  |---|---|---|
  | `households`: the invitation by e-mail with a token, its accept and revoke | **`GuardianInvite`**: the same flow, but it gives a guardian link to one child (or several), never a place in a group of people. The household's owner, roles, join code and hand-over rule are **not** ported; the code goes to `api/docs/reference/` | only the invitation's mechanics fit |
  | `people`: one row per human, `UserID` NULL until they get an account, `PersonEnsureMember`, `PersonAccountSync`, "pick or type" | **`Persons`**: a child without an account is a person; the club's member record points at it; at 16 the account attaches to the same row | exactly "own account only from 16" |
  | join with a code that only **asks**, an adult approves; wrong codes throttled | the sign-up request the secretary approves; the claim code | same shape |
  | `messages` (DB 50): `ConversationAccessCheck` as the one membership rule, `MessageInsert` as the one insert, system lines, read marks, replies, photos, polls, mute, delete for me / everyone | **the chat** (§4.9), with the safeguarding rules added to that one check | the hard part is already built and compared with Viber and WhatsApp (`docs/messages-viber-whatsapp.md`) |
  | calendar: `Events`, recurrence expanded in one place (`EventOccurrencesFill`), attendees with an account (`EventAttendees`) and without (`EventPersonAttendees`), reminders fed from it | **club events and RSVP** (§4.7): an RSVP for a child without an account is the same two-table idea | no second recurrence engine |
  | `school`: one row per year tied by a group key, "new year" copies it | **groups per season** | same idea, code as a reference |
  | `Plans` and `UserEffectivePlanIDGet` with `beta_all_free` | **`ClubPlans`** and `ClubEffectivePlanGet`: free and "Uprava", every limit through one proc, **all free until the paid launch** | the gate exists from day one, switched on later. **Since task 84** (§4.29): the add-on Tereni, `PlanFeatures` (which feature belongs to what), read-only instead of refused, and the flag goes off only when every club that would lose something was told 30 days before |
  | private-item rule ("not found" for anyone else) | health and criminal-record rows | same pattern |

- **Taken from iZgrada, mojaRunda and naRedu** (copied, never changed there): PDF with Noto Sans
  and the **PDF417 encoder** (`common/pdf/`), the **HUB3 payload** and slip PDF (`slips/`), the
  **HR01 / MOD11INI** reference with FINA's test examples (`finance/reserveReference.ts`),
  dunning (`dunning/`), notices with per-person mail settings (`notices/`), the Excel and CSV
  import with column guessing (`buildings/import/`), invitations in batches and codes with the
  wrong-code throttle (`buildings/`), gapless numbering (`register/registerNumbering.ts`), the
  obligations list (`obligations/`), the chat's encryption (`chat/chatCrypto.ts`), the export ZIP
  (`buildingExport/`); the web build's routes, `requireAccount` and the get-the-app bar (naRedu
  task 05, mojaRunda task 08); the OIB checksum helper (mojaRunda). Later phases: CorvusPay, KEKS
  Pay, the fiscal engine and the vault from mojaRunda; votes with quorum and minutes from iZgrada
  (`votes/`).
- **Languages:** hr and en everywhere (weAndMe's LangID numbering is kept: 1 EN, 5 HR). Mails and
  slips in the receiver's language; the books and the members list in Croatian only.

### 5.2 What goes
- Every other family-organiser module with its tables, procs, DTOs, codes, mail templates, S3
  prefixes and export / erase sections: bills, birthdays, lists, notes, habits, journal, fitness,
  measurements, cycle, cars, pins, stories, jokes, location, medications, secretSanta, daysOff,
  chores, points and allowance, inventory, recipes, the modules catalogue and `ModuleGuard`,
  module settings.
- **Store billing** (`storeBilling`, `billing`, `StoreProducts`, `expo-iap`, the pay screens):
  nothing is sold in the stores. A club pays us by invoice, outside the app (Phase 2).
- The code of what is kept but reshaped (households, people, messages, calendar, school) also goes
  to `api/docs/reference/` as it was, so later tasks can compare.

### 5.3 New: clubs, roles and the register lookup
- `Clubs` with the tax profile and status; `ClubRoles` (president, treasurer, secretary, coach,
  team manager; coach and team manager with their groups); invitations to a role (iZgrada's rules:
  an existing account is added at once, a new e-mail attaches only when verified); the active
  club for "Klub" mode; `ClubBankAccounts`; contracts and the DPA record (our admin).
- **The club-status guard:** one function every writing procedure calls. `closed` takes no
  writes; `setup` sends nothing; `paused` (our admin, e.g. the DPA withdrawn) is read-only.
- **RNO lookup:** `RnoRegistry` filled from the Ministry of Finance's public CSV, uploaded by our
  admin in srv (Proposal: by hand, monthly; whether a job may fetch it is open question 18). The
  lookup is rate-limited per account.
- **Club requests** and their approval, audited.

### 5.4 New: members, import, sign-up and consents
- `ClubMembers` with the statutory fields, the member-number counter per club, groups per season,
  the history of moves; `MemberAccessCheck`; claims by invitation and by code.
- The import (dry run, apply, remembered mapping), the members list as PDF and Excel.
- Sign-up forms with the club's questions, requests and their approval; `MemberConsents`
  (append-only, a version per text), with the consent texts in `common/legal/`.

### 5.5 New: fees, the PDF417 slip, camt.053 and matching
- Fee plans, discounts and exemptions, the charge run as a job (draft → issued), charges with the
  HR01 reference computed in a proc and, by the same algorithm, in TypeScript (jest checks both
  against FINA's examples, as iZgrada).
- **The PDF417 barcode** to HUB's v6 specification, tested on the specification's worked example;
  the slip PDF; the slip token page; the batch PDF.
- **The camt.053 import:** a streaming XML parse of `BkToCstmrStmt` (the account's IBAN, the
  opening and closing balance, each `Ntry` with its amount, credit or debit, booking date, the
  bank's reference, the payer's name and IBAN, the structured creditor reference or the free
  text). No external entities, a size limit, the file kept in S3 (disk in code). **The CSV
  import** with a mapping per bank.
- **Matching** as one proc per line (exact, suggested, unmatched), idempotent, with undo;
  `PayerHints`; credits; cash payments; the confirmation PDF.
- **Dunning** as a step of the daily job, with the "statement too old" stop.

### 5.6 New: the team's week
- Events on weAndMe's calendar code with groups, places, RSVP per member, the clash warning, the
  cancel push; attendance sheets with corrections logged; the numbers.
- The chat on weAndMe's messages with the system conversations that follow the roster, the
  safeguarding checks, reports, the kept-for-90-days store, the encryption at rest.
- Announcements with audiences, mail and "seen by"; polls to an audience.

### 5.7 New: field encryption
One helper (`common/crypto/`, after iZgrada's `chatCrypto.ts`): AES-256-GCM with a key from
`.env`, and a keyed hash (HMAC) beside it for equality checks. Used for **OIBs** (members,
partners on entries: the hash finds duplicates and serves the import) and **chat texts**. The key
is per profile; losing it loses the data, so the runbook says where it is kept. Later: the OIB
hash is what "one person, one vote" needs (Phase 3).

### 5.8 New: the audit log for health and criminal-record data
- `SensitiveAccessLog`: who (user, role at that moment), which club, whose data (member or
  person), which kind (`medical` / `background`), what (`list` / `view` / `create` / `change` /
  `delete` / `export`), when, from which app. Append-only.
- **Written by the procedures themselves**: every proc that returns or changes a `MedicalChecks`
  or `BackgroundChecks` row for someone other than the caller and the caller's own children writes the row in the
  same call, so no route can read without a trace. A check script (`bin/CheckSensitiveProcs.sh`)
  fails when a proc touches those tables and does not call the log.
- **Who reads the log:** the president (the whole club), each person (who looked at mine), our
  admin (counts only). It is in the export and survives an erase as an anonymised row.
- Status icons on rosters are logged once per list opened, not once per player.
- Our admin's support view and every export for the accountant leave these tables out.

### 5.9 New: the treasury and the books as PDF
- `TreasuryEntries` with types, the cash-document counters, storno, month closing, attachments.
- The two books as PDF (pdfkit: header, columns, page numbers, the running balance carried over
  each page, "Nacrt" until the accountant confirms) and as Excel; the accountant's ZIP.
- Later: the signed, locked year (Phase 2).

### 5.10 New: polls, decisions, obligations
- Polls to an audience; the register of decisions with gapless numbers per year and its own
  visibility (board or members); the obligations list fed by the daily job.

### 5.11 The jobs
One daily job with a lock, in steps (iZgrada's pattern): the charge run (on the club's day),
dunning, medical and licence reminders, criminal-record reminders, obligations, RSVP reminders
(hourly step), the ladder's deadlines (task 73: `ladder`, and its 48 hours hourly), mail-log pruning, the S3 sweep. Each step is idempotent and skips clubs in `setup`.
A vote's clock (task 81: the minute job `votes-tick`) opens and counts votes on time and sends the one automatic reminder; a read
or a ballot ticks the vote first, so nothing waits for it.

### 5.12 Safety rules for money and personal data
- An issued charge with a payment is never edited; a numbered cash entry and a numbered decision
  are never deleted; a consent row is never edited.
- Every proc that changes a charge, a payment, an allocation or an entry is one transaction and
  writes who did it.
- A statement file is parsed in memory with limits and never executed or rendered; a CSV cell
  that starts with `=`, `+`, `-` or `@` is escaped in every Excel and CSV we write.
- A member's page for a coach never carries the OIB, the address, amounts, or criminal-record
  data, and the API does not send what the screen does not show.
- The site's club page and slip page are the only pages without a login, and they carry no list
  of people.

---

## 6. Data model

Rough, as mojaRunda's §6; the build tasks fix the columns. Code names in English.

```
-- Platform (from weAndMe)
Users (e-mail, phone?, name, language, Role 0 = our admin …) — ONE account for everything
 └─ UserSettings (ActiveClubID — the "Klub" mode club, kept on the server; language; theme)
UserSessions, UserConsents (terms, privacy), PushTokens, Notifications (alerts), Announcements
(ours), MailLog, AppConfig, AdminActions (audit), DeletionRequests, JobLocks, ReminderQueue

-- Persons and guardians (weAndMe's people; no family or household record)
Person (name, surname, date of birth, sex, UserID? — NULL for a child without an account,
        photo?, created by) — one row per human; every account has its own
 ├─ Guardian (child PersonID, adult UserID, relation: mother / father / legal guardian /
 │            grandmother / grandfather / other, level: full / helper, from, added by, ended)
 │            — one row per (child, adult); unique; at most 6 active per child
 └─ GuardianInvite (child PersonIDs, e-mail, relation, level, token hash, expires (14 days),
                    status, invited by)

-- Clubs
RnoRegistry (OIB, RNO number, name, address, legal form, status, loaded at) — the public register
Sport (code, name hr + en, kind: team / racket / individual / other, default medical months, order,
       active, other names to match a typed sport) — our list, seeded (task 69, §4.17)
ClubRequest (OIB, typed data, asked by, role claimed, status: open / approved / refused, by)
 └─ ClubRequestSport (sport, the typed name for Ostalo, order) — what Koji sport? answered (task 69)
Club (OIB, legal name (as at the bank), short name, slug, address, legal form: udruga / s.d.d. /
      d.o.o. / obrt / ustanova, RNO number, Registar udruga number, activity code, founded,
      InVat, ProfitTaxPayer, Bookkeeping: single / double,
      status: requested / setup / active / paused / closed, PlanID, logo, contact,
      SafeguardingUserID, settings: reminder steps, charge-run day, auto-issue, photos in minors'
      chats, parent↔parent chats, secretary sees background checks, members see the list,
      team managers take attendance, public page on/off)
 ├─ ClubBankAccount (IBAN, bank, holder name, opening balance + date, default for slips)
 ├─ ClubRole (user, role: president / treasurer / secretary / coach / team manager, groups[],
 │            active, from–to, given by) — a user may have several rows in one club
 ├─ Invite (club, e-mail, role + groups | member to claim, token, expires (14 days), status)
 ├─ ClubContract (our admin: DPA PDF, signed on, plan terms, status)
 ├─ Season (name 2026/27, from–to, current)
 ├─ Section (SportID (task 69), the name shown — the typed one for Ostalo —, medical interval months:
 │           prefilled from the sport, 1–24) — one active per sport
 ├─ ClubFeatureSwitch (feature, enabled, by, at) — only a feature the president switched (task 69;
 │                     no row = on while offered)
 ├─ Place (name, address, kind: field / hall / other / court; a court's surface, indoor, lights, bookable: task 70)
 │   ├─ CourtSection (court, section) — the sports a court serves
 │   └─ Booking (court, start–end in Zagreb's wall clock, for member or a typed name, booked by, source member /
 │       │       staff, status booked / cancelled, cancelled by, when, why) — never two on one court at one time;
 │       │       task 71: priced?, the price frozen (cents, guest's?, its pieces), what it owes now, its charge, cancelled
 │       │       late?, no-show by / at, the no-show fee's charge
 │       └─ BookingPlayer (booking, member or a guest's name) — up to three
 ├─ CourtPeriod (name: Zima / Ljeto / balon, from–to, every court or one) └─ CourtHours (weekday, opens, closes)
 ├─ CourtRules (slot 30 / 60, shortest and longest, days ahead, open bookings, cancel window, members see names) — one
 │              per club, no row = the defaults (task 70)
 ├─ CourtBlock (court or all, reason, start–end, weekly days, until, by) — the board's; a club event blocks by itself
 ├─ CourtPriceRule (court or all, label, weekdays, from–to on the half hour, date from–to, member's / guest's / lights'
 │                  cents an hour, by) — never two of one scope at one time; no rule = free (task 71; the plan's PriceRule)
 ├─ CourtPriceSettings (billing: per booking / monthly, due days, late cancel: none / half / all, no-show fee, the
 │                      overdue stop's amount) — one per club, no row = the defaults (task 71)
 ├─ LessonCoach (coach, gives lessons, set by, at) — "Daje privatne sate" (task 72, §4.19)
 ├─ LessonType (coach or the club's, the coach's name, name, minutes, players 1–4, price per player, active)
 │   └─ LessonPackOffer (lessons, price, valid weeks, active) — up to five on sale per type
 ├─ LessonPack (member, type, offer, name, lessons, used, price, valid until, status active / cancelled, its charge,
 │              bought by, at; cancelled by, why) — bought within a booking
 ├─ LessonSlot (coach, court?, start–end in Zagreb's wall clock, series, status open / removed, by) — a slot on a court holds
 │   │         it (the view LessonSlotsHolding, read with the bookings, events and blocks)
 │   └─ Lesson (slot, coach and the coach's name, type, its name, minutes, seats and price frozen, court, start–end,
 │       │      status booked / cancelled, cancelled by, when, why) — one per slot
 │       └─ LessonPlayer (lesson, member, booked by, source member / staff, pack?, price, what it owes, its charge,
 │                        status, cancelled late?, outcome held / no_show, marked by, at, the no-show fee's charge)
 ├─ LessonSettings (bill at booking / after it took place, due days, cancel window, late cancel: none / half / all,
 │                  no-show fee) — one per club, no row = the defaults (task 72)
 ├─ Ladder (section, name, who may join: all / groups (its LadderGroups), open / closed, the rules: places up, days to answer,
 │   │     days to play, unanswered = loss / nothing, safe days, the drop's places and days, by) — singles (task 73, §4.20)
 │   ├─ LadderPlayer (member, the name shown, place (unique while active), active / left, joined by, last match, last drop)
 │   ├─ Challenge (challenger, challenged, their places then, status open / accepted / declined / expired / played / lapsed /
 │   │   │         withdrawn / void, live, answer by, play by, up to three times, the one picked, its booking, its result,
 │   │   │         the outcome and whether it moved, reminders sent, by whom, when) — at most one live per player; no chat
 │   │   └─ (MatchResult, below)
 │   └─ LadderMove (player, from, to, why: join / challenge / no_answer / declined / hand / inactive / leave / erase, the main
 │                  move of a challenge, the challenge, by, note, when) — append-only
 ├─ MatchResult (two sides, kind sets / walkover / retired, the sets from side 1's view, the line shown, winner, retired side,
 │               status pending / confirmed / disputed / replaced / void, entered by and side, confirm by (48 h), confirmed how:
 │               player / timeout / board, disputed by and why, the board's decision and note) — KEPT APART FROM THE LADDER:
 │               a challenge or a tournament match points at it (`Context` ladder / tournament; tasks 73, 74)
 ├─ Tournament (section, name, first and last day, a match's minutes, note, status draft / published / finished / cancelled,
 │   │         by) — task 74, §4.21; never on the site
 │   └─ TournamentEvent (name, singles / doubles, who may enter: all / groups (its TournamentEventGroups), born from–to, the
 │       │              largest field, the entry deadline, the fee in cents, the format knockout / roundrobin / groups_knockout,
 │       │              groups and how many go on, status open / closed / drawn / finished / cancelled, the winner, by)
 │       ├─ Entry (member or a guest's name, the partner (member or guest) for doubles, status partner / entered / declined /
 │       │         withdrawn, seed, the fee frozen and each member player's charge, source member / board, entered by, the
 │       │         partner's answer, withdrawn by, when, why) — nobody twice in an event
 │       ├─ Draw (version, format, size (a power of two), groups, how many go on, THE RANDOM SEED and the input -- the entries
 │       │        with their seeds, the groups --, status current / replaced, made by, at; the knockout after the groups, by, at)
 │       └─ TournamentMatch (draw, stage group / knockout, group, round, slot, the two entries or a label ("A1"), the next match
 │                           and its side, status waiting / ready / played / bye / void, the winner, court?, start in Zagreb's
 │                           wall clock, "not before", scheduled by, its MatchResult) — a match on a court holds it through a
 │                           CourtBlock (`TournamentMatchID`)
 └─ Group (season, section, name, group key across seasons, born from–to, place, takes new
           members, has minors (derived))
     └─ GroupCoach (club role, main / assistant)
ClubPlan (free / uprava) — ClubEffectivePlanGet is the one gate; beta_all_free in AppConfig
PlanFeature (feature, needs: free / uprava / tereni) (task 84, §4.29)
ClubSubscription (club, Tereni?, pilot?, free until, month / year, agreed price, note, by) — one per club, from going active
SubscriptionPrice (valid from, two member limits, three prices, per court, months in a year, by)
SubscriptionCount (club, the period's first day, members, courts, counted on) — kept, never counted again
SubscriptionPayment (club, paid on, amount, expected, plan, Tereni?, period, how many, from, until, the invoice's number, by;
                     cancelled at / by / reason) — never edited or deleted
SubscriptionNotice (club, kind: before / after / switch, about which day, told on, by mail / otherwise, by)
ClubCover (a view: until when a club is covered, and what is open to it today)

-- Members
ClubMember (club, member number, name, surname, OIB (encrypted) + OIB hash, date of birth, sex,
            address, joined, left + reason, category: active / supporting / honorary / executive,
            PersonID? (the claim), ClaimCode hash + expires, guardian contacts as the club has
            them, payers, note, NISuS fields later: place of birth, registration number, photo)
 ├─ MemberGroup (group, from–to) — the history of moves
 ├─ MemberCard (kind: app / print, ref (random, the only thing the QR names), key (encrypted), print number,
 │              status: active / cancelled, issued by + at, cancelled by + at, reason: lost / reprint / renewed /
 │              left) — task 78, §4.23; the photo is never stored (it stays on the holder's phone)
 ├─ MemberConsent (purpose: internal photos / public web / social media / live stream /
 │                 recording archive / results with names / rules, given: yes / no, text
 │                 version, signed by user, at, device) — append-only
 └─ MemberChange (field, old, new, by, at) — the audit of statutory fields
MemberCounter (club, last number)
ImportBatch (club, file, mapping, counts, by, applied at) · ImportMapping (club, header → field)
SignupForm (club, groups open, consent purposes asked, intro text)
 └─ SignupQuestion (kind: text / choice / yes-no, label, options, required, order)
SignupRequest (club, by user, person, wanted group, answers, status: open / approved / refused /
               withdrawn, decided by, reason, member?)

-- Fees
FeePlan (club, season, number in club, name, income type: membership / training / camp / event
         fee / other, amount, rhythm: monthly (months) / season / term / one-off, due day,
         groups[] / categories[], active)
MemberFeeRule (member, plan?, discount % or amount, reason, exempt from–to, other plan)
ChargeRun (club, period, status: draft / issued, by, at)
Charge (club, member, plan, run?, period YYYYMM, amount, due, model HR01, reference,
        status: open / partly / paid / cancelled / written off, paid amount, reason, by; income type --
        a plan's, or `court` for a court booking's: plan number 9000 the month's, 9001–9999 a booking's own, task 71;
        kind fee / opening / opening credit / refund / transfer out / transfer in (task 77: the credit's own lines, no reference);
        instalment of charge?, instalment number, instalments (task 77, §4.22: the parts, plan numbers 9000–9999))
 └─ Slip (charge, payer, token, sent at, mail id, replaced by)
FamilySlip (club, payer, number from 10000, period, reference 0-<YYYYMM>-<No><K>, amount, replaced by, used) — task 77
 └─ FamilySlipCharge (charge, the amount on the slip)
InstalmentRequest (charge, member, asked by, parts, note, status: open / approved / refused / withdrawn, decided by, note) — task 77
CreditRefund (club, member, credit charge, method: cash / bank, amount, payee, IBAN, description, status: prepared / paid /
              cancelled, paid on, bank transaction?, treasury entry?, by) — task 77
CreditTransfer (club, from member, to member, amount, agreed by (a common payer), how, on, note, by) — task 77
MemberCredit — not a table: SUM of unallocated payment amounts and opening credits, less what was paid back or moved (a ledger,
               never a stored balance; task 77's refund and transfer lines)
BankStatement (club, account, file (S3), format: camt053 / csv, number, from–to, opening and
               closing balance, lines, imported by)
 └─ BankTransaction (statement, bank reference / hash, date, amount, in / out, payer name, payer
                     IBAN, model, reference, description, status: matched / suggested / unmatched
                     / not a fee / ignored, suggestion, treasury entry?)
CsvMapping (club, bank, columns)
Payment (club, member?, method: bank / cash (later: card / kekspay), amount, date, bank
         transaction?, taken by (cash), status: active / undone, group? (task 77))
PaymentGroup (club, family slip?, bank transaction?, method, amount, credit member, one confirmation's number (cash)) — task 77:
             one family payment, a payment per child
 └─ PaymentAllocation (payment, charge, amount) — the rest of a payment is the member's credit
PayerHint (club, payer IBAN hash, payer name, member) — learned from accepted matches
DunningStep (club, step, days from due, channel, text) · DunningSent (charge, step, at, to)
DunningPause (member, until, reason, by)

-- The team's week
Event (club, kind: training / match / tournament / camp / meeting / other, title, place, start,
       end, meet time, recurrence, RSVP on, deadline, reason needed, note, opponent, by)
 ├─ EventGroup (group)
 ├─ EventException (occurrence date: changed fields / cancelled + reason)
 ├─ EventReply (occurrence, member, answer: yes / no, reason, by user, at)
 └─ Attendance (occurrence, member | coach role, status: present / absent / excused / late,
                guest, by, at, via: tap / all / scan, scan mark: '' / offline (task 78))
     └─ AttendanceChange (old, new, by, at, outcome: changed / lost, via, the mark it met: by, at)
Conversation (club, kind: group / parents / staff / board / custom / direct, group?, title,
              has minors, photos allowed)
 ├─ ConversationMember (user, as: staff / player / guardian of <member>, system-added,
 │                      read mark, muted, cleared up to)
 └─ Message (sender, kind: text / photo / poll / system, body (encrypted), reply to, deleted,
             kept until (safeguarding))  └─ MessagePhoto, MessagePoll, MessageReaction
MessageReport (message, by, reason, status, handled by) · ConcernReport (club, by, text
              (encrypted), status, handled by)
Announcement (club, by, title, text, audience: groups[] / roles[], important, corrected at,
              withdrawn)  └─ AnnouncementFile · AnnouncementSeen (user, at) · sent mails in MailLog

-- Uprava: the legal paperwork
MedicalCheck (member, exam date, fit until, guardian consent handed in, entered by: staff /
              guardian, confirmed by, at)
CoachProfile (club, person / user, level 1–5, in the register + number, pedagogical competences,
              mentor, licence number + valid until, training hours + period, contract from)
BackgroundCheck (club, person / user, consent on, requested on, issued on, clear, next check,
                 entered by)
ChildWorkBan (club, person / user, from, kind: pending case / conviction, steps: removed by /
              done, contract ended by / done, office left by / done, lifted at, by)
SensitiveAccessLog (club, by user, role, subject member / person, kind: medical / background,
                    action: list / view / create / change / delete / export, at, app)
Obligation (club, kind, subject?, due, status: open / done / dismissed, source: data / calendar)

-- Blagajna
TreasuryAccount (club, kind: cash / bank, bank account?, opening balance + date)
TreasuryEntry (club, account, date, kind: in / out / transfer, amount, type, description,
               partner name, partner OIB (encrypted), document number, member?, payment?,
               bank transaction?, cash document number (year, kind, N), storno of?, funding
               source? (Phase 3), locked, by)
 └─ TreasuryFile (S3 key, name)
CashCounter (club, year, kind: uplatnica / isplatnica, last number) — the locked row: no gaps
MonthClosing (club, account, month, closed by, at, balance)

-- Glas kluba, first step
Poll (club, audience, question, multiple, anonymous, closes at, results: after answer / after
      close, by)  └─ PollOption · PollAnswer (user, option) — one answer per account
Decision (club, year, number, body: assembly / board / president, session date, title, text,
          visibility: board / members, poll?, replaces decision?, entered by, at) — never edited
 └─ DecisionFile  · DecisionCounter (club, year, last number)

-- Our side
ClubContract (above), ClubPlan · later: OurInvoice (Phase 2)

-- Room for the later phases (named so the first version does not block them; not built)
Phase 2: PaymentProviderAccount (club, provider, credentials (vault)), CardPayment / PaymentEvent
         (Payment.method already has room), Invoice + InvoiceLine + invoice books, Asset,
         YearClosing (signed PDF, hash), AnnualReport (G-PR-IZ-NPF values)
Phase 3: DecisionType (body, binding / advisory, quorum basis, majority, turnout, window,
         secret) — Decision gets a TypeID; Proposal + ProposalThread; Vote (decision type, text
         locked, opens, closes, roll frozen at); VoterRoll (vote, member, weight) built from
         ClubMember category, charges paid and age; Ballot (vote, choice) stored apart from
         BallotReceipt (member, receipt code); VoteAuditChain (hash-chained); Proxy; Minutes (PDF)
         · NisusExport · Grant, GrantReport, funding source on TreasuryEntry · [built by task 83, below: Volunteer,
         VolunteerHours] · Payout, TravelOrder · [built by task 79, below: Match, Squad, Lineup, MatchEvent; PlayerStat worked out]
         · [built by task 80, below: DecisionType as the statute's kinds, the Vote's call and its frozen VoterRoll; by task 81:
         Proposal (no thread), the Ballot as VoteBallot / SecretBallot, the BallotReceipt as VoteCast, VoteAuditChain as VoteChain;
         by task 82: Proxy as AssemblyProxy, Minutes as AssemblyMinutes, with the session, its rounds and paper]
Phase 4: TicketType, Ticket, Gate, Scan (Event is already the match) · FanMembership,
         ClubFollower · Sponsor, SponsorPackage, SponsorDelivery · Campaign, Donation · Product,
         Order · FiscalCertificate, FiscalPoint, Receipt (from mojaRunda)
Phase 5: BookingPayment (by card), AccessDevice; the court as a Place, its hours, blocks and Booking are built (task 70,
         racket clubs), and PriceRule as CourtPriceRule with the booking's price on the account (task 71)
Phase 6: Stream, Clip · ClubSite · Federation (many clubs under one payer)

-- Matches (task 79, §4.24; Phase 3 built early)
TeamMatch (club, event + day, sport, home / away / neutral, competition, periods, minutes, state: planned / live / finished, our
           score, their score, sets text, from: live / hand, squad sent at / by, lineup shown: manual / now / meet / start, the
           scorer + since, started, finished, told, from: app / csv, made by)
 └─ TeamMatchPlayer (member, called / removed, starter, position, shirt no., captain, called by, told at, removed at, told)
 └─ TeamMatchEvent (the phone's id, kind: goal / point / yellow / red / suspension / foul / sub / period start / end / end / undo,
                    us / them, period, minute, member, member in, points, own goal, undoes, undone, tapped at, by)
Club.MatchStatsMinAge (12–18, default 12: under it no ranking and no goals by name to other families)

-- Votes 1 (task 80, §4.25; Phase 3's first step)
ClubStatute (club, version, status: draft / confirmed / replaced, adopted on, reference, voter categories + article, fee rule:
             none / membership / any + article, minors 14+ + article, a parent votes + article, proxies + limit + article, secret
             ballots + article, typed by / at, confirmed by / at, returned by / at + note) -- confirmed by another board member
 └─ StatuteBody (assembly / board / supervisory, article, quorum: none / third / half / two_thirds + article, electronic voting + article)
 └─ StatuteDecisionType (annual_report / financial_report / election / statute_change / fee / other: body, majority, secret, article)
ClubBodyMember (club, board / supervisory, member, from, to, by)
Vote (club, year, number, title, kind, body, binding = the body's electronic voting in the statute, the rules copied from the
      statute version, starts at, roll date, roll size, with the right, status: called / cancelled + reason, called by / at)
 └─ VoteCounter (club, year, last number) -- the locked row: no gaps
 └─ VoteRoll (vote, member, number, name, category, age, eligible, reason, casts: self / guardian, frozen eligible + reason,
              added later, corrected at) -- FROZEN at the call
 └─ VoteRollChange (vote, member, from, to, reason, note, objection?, by, role, at) -- append-only
 └─ VoteObjection (vote, member, by, text, status: open / accepted / refused / withdrawn, decided by / at, note)
MemberConsent.Purpose + minor_vote (a parent's written consent to a minor's vote, 14-17)

-- Votes 2 (task 81, §4.26; Phase 3's second step)
StatuteBody + notice days + article (the call's notice period)
Vote + ends at, notice days + article (copied), opened at, content hash (SHA-256 of the opened content), finished at, reminded at,
       automatic reminder at, decision?
 └─ VoteProposal (vote, seq, kind: yes_no / choice / election, title, text, seats)
     └─ VoteOption (proposal, seq, label) -- an answer of a choice, a candidate of an election
 └─ VoteFile (vote, name, type, size, SHA-256, the file's key, added by / at) -- only before the opening
 └─ VoteCast (vote, member, cast as: self / guardian, by, at, receipt, chain seq) -- ONE per member: who voted, never what
 └─ VoteBallot (vote, member, proposal, answer: for / against / abstain / option, picks) -- a PUBLIC vote's answers
 └─ SecretBallot = VoteSecretBallots (random key, vote, proposal, answer, picks) -- a SECRET vote's box: no member, user, time
                   or counter
 └─ VoteChain (vote, seq, kind, at, payload, previous hash, hash) -- append-only, written by VoteChainAdd only
Decision + vote?, consultation (the register's entry of a counted vote)

-- Votes 3 (task 82, §4.27; Phase 3's third step)
StatuteBody + remote + article, tie rule: not_adopted / repeat / chair + article, wait minutes (0-240) + the lower quorum: none /
             third / half + article
Vote + mode: vote / session / round, parent (a round's session), item seq, round no, status + postponed
 └─ VoteCast.cast as + proxy / paper; VoteChain kinds + attendance, proxy, officers, waited, round_opened, postponed, ended, minutes
Assembly (vote = the session, regular, place, remote + article + meeting link, proxies allowed + limit + article, tie rule + article,
          wait + lower quorum + article, chair / recorder / verifier 1 / verifier 2 (member or a guest's name), officers at, wait
          started at, postponed: reason, repeat of)
 └─ AssemblyItem (session, seq, title, text, decides, decision type, majority, secret, article, kind, seats, options, represents)
 └─ AssemblyAttendance (session, member, via: room / online, paper, method: card / hand / self, in at, out at, by)
 └─ Proxy = AssemblyProxy (session, principal, holder, the signed paper: key, name, type, size, SHA-256, status: active /
                           withdrawn, added by / at, withdrawn by / at / how: member / board)
 └─ AssemblyRound (round vote, session, item, round no, reason: first / tie / again, minutes, present, room, online, proxies, paper
                   voters, quorum, reduced, seats, paper done by / at, opened by / at)
     └─ AssemblyRoundVoter (round, member, via, paper, holder, proxy) -- FROZEN at the round's opening
     └─ AssemblyPaperEntry (round, kind: ballot / totals, member?, choices, ballots, invalid, status: pending / confirmed /
                            withdrawn, entered by / at, confirmed by / at) -- two people of the desk
 └─ Minutes = AssemblyMinutes (session, text, saved by / at, the signed scan: key, name, type, size, SHA-256, by / at, text SHA-256,
                               locked by / at, locked hash = the chain's `minutes` event)
 └─ AssemblyFiling (session, kind: minutes / statute / representatives, item?, article, due on, done on, done by, note) -- a list,
                    never sent

-- Volunteers (task 83, §4.28; Phase 3)
VolunteerAction (club, title, what, expected, place, starts at, ends at, needed, leader, long-term, with children, abroad + region,
                 minors accompanied, higher risk, educational + basis, service: administrative / intellectual / social / physical /
                 other, status: open / closed / cancelled + reason, by)
Volunteer (club, member? / account? / from outside, name, birth date, sex, foreign, the parent's paper consent on, added by) -- ONE per
          club and person
 └─ VolunteerSignup (action, volunteer, status: signed / accepted / declined / withdrawn / removed / cancelled, asked for a contract,
                     the signed contract: key, name, type, size, SHA-256, signed on, by; signed up by, decided by)
 └─ VolunteerHours (signup, day, from, to, minutes, status: entered / confirmed / disputed, how: app / paper, the dispute's reason,
                    entered by, confirmed by)
 └─ VolunteerCost (the Blagajna entry, volunteer, action, kind: travel / lodging / food / training / other) -- the money is
                  TreasuryEntry's (type `volunteer`)
 └─ VolunteerConfirmation (volunteer, from, to, hours, actions, training, asked by / at, issued by / at)
VolunteerReminder (club, year, step: first / last) · MemberConsent.Purpose + volunteering · TreasuryType out `volunteer`
```

---

## 7. Phases

IDEA's "Suggested order", with step 1 cut down to what one pilot club needs to start. Phases 3–6
are IDEA's steps 2–5 unchanged; Phase 2 is new and holds what was cut.

**What moved out of the first version, and why**

| Moved | To | Why |
|---|---|---|
| Card payments, KEKS Pay | Phase 2 | No provider is confirmed to contract an udruga and pay out to it (IDEA open question; outside step 8). Slips with statement matching already bring the club its money with no provider, no contract and no fee, and every Croatian parent knows them. The pilot does not need cards to start |
| G-PR-IZ-NPF export, the threshold watch | Phase 2 | Due 60 days after the year-end: a club that starts in 2027 needs it in early 2028. It also needs the accountant's mapping first (outside step 4) |
| Books of incoming and outgoing invoices, the asset list | Phase 2 | They need invoices, which v1 does not issue; the two main books cover the daily work |
| Year lock with a signed PDF | Phase 2 | Needed once, after the first year-end; "electronically signed" needs a decision on the signature (not researched) |
| Instalments, one payment for several children, refunds | Phase 2 | Not needed to start; one slip per charge is what clubs do today |
| QR membership card, QR check-in, real offline attendance | Phase 2 | The coach's two taps are enough for a pilot (built early, task 78: §4.23) |
| Waitlist, tryouts, transfers, documents per member | Phase 2 / later | Not needed by one club to start |
| Blocking an expired medical certificate at squad selection | Phase 3 | There is no squad selection until matches and lineups; v1 warns (built early, task 79: §4.24) |
| NISuS export | Phase 3 (as IDEA) | v1 keeps room for the fields; the CSV layout must be asked for (outside step 11) |
| Fans following a club | Phase 4 | Fans belong with tickets and fan membership |

**What stayed in, although it is paperwork:** medical certificates, the coach register and
criminal-record certificates. They are small (dates and warnings), no competitor has them, and
they are what makes a board choose this app over the five cheaper ones (IDEA "What the research
changed").

### Phase 1 — The first version: the pilot club starts using it
**1a. Platform** (tasks 02–06): weAndMe's API and database, library, srv, site and Expo app, with
the web build; persons kept, with guardian links per child; clubs, roles per (user, club), invitations.

**1b. Na Terenu** (tasks 07–27): §3 and §4 of this plan.

**Done when:** the pilot club has, for a month: its members imported and most of them claimed by a guardian;
one charge run issued with slips; two statements imported with most lines matched without a
click; reminders sent to the right people only; the calendar and attendance used by its coaches
every week; the group chats in use; the medical list filled; the two books generated and checked
by its accountant. Before that, the outside steps for go-live (§10) are done.

### Racket clubs (tasks 69–74)
The owner, 2026-12-21: Na Terenu is for tennis clubs too. Built after the first version and before Phases 2–6, so a tennis
club (and padel, squash, badminton, table tennis) gets what it lives on: courts booked by its members, prices on the member's
account (slips and cash, no card until Phase 2), private lessons, an internal ladder and its own tournaments. Each is a
**feature a sport switches on** (§4.17): a football club sees none of it, a club with football and tennis sections both.
This brings a part of Phase 5 (booking) forward for the racket kind only; the court-owner edition, payment by card and
lights and doors stay where they are.
- 69: the sports list, sections by sport, the features and the Moduli panel, Koji sport? in the club's request (§4.17).
- 70: courts and the booking calendar: members book a court, the club's training blocks its slots (`courts`, `booking`).
  **Built 2026-12-21** (§4.18).
- 71: court prices on the member's account, paid by slip or in cash (`courtPrices`). **Built 2026-12-21** (§4.18 steps 11–16).
- 72: private lessons with a coach, on the courts, with the safeguarding rules (`lessons`). **Built 2026-12-21** (§4.19).
- 73: the ladder and challenges (`ladder`). **Built 2026-12-22** (§4.20).
- 74: club tournaments: entries, the draw, the order of play, results (`tournaments`). **Built 2026-12-22** (§4.21).
- **Still later for racket clubs**: the public draw on the site, Americano and Mexicano for padel, results from tournamentsoftware
  for HTS tournaments, the entry fee and court prices paid by card (Phase 2), the public booking link (Phase 5), doubles on the
  ladder, a ladder or a tournament across clubs.

### Phase 2 — Paying by card, and closing the year
- Card payments and KEKS Pay (and Aircash, if wanted) behind one payment-provider interface, from
  mojaRunda; the club is the merchant; no surcharge.
- One payment for several children, instalments, refunds and credits paid back. **Built 2026-12-27 by queue task 77**, by slip,
  bank and cash (§4.22); card refunds come with the card payments.
- Invoices (one per payer for kotizacije and camps), the books of incoming and outgoing invoices,
  the asset list.
- The year lock with a signed PDF; G-PR-IZ-NPF pre-filled for Neprof701; the threshold watch with
  the Odluka and RNO-P drafts.
- The QR membership card, QR check-in, offline attendance. **Built 2026-12-27 by queue task 78** (§4.23; no sound yet: it needs a
  native module and a new build). Waitlist; documents per member.
- The paid "Uprava" plan switched on: the gate, the contract, our invoices. **The gate, the plan and the price per club, payments
  recorded by hand, the read-only state and the switch's 30 days: built 2026-12-28 by queue task 84** (§4.29), switched off; the
  invoices are made in another program, the contract is the lawyer's.

### Phase 3 — Glas kluba in full, and the rest of Uprava (IDEA step 2)
- Binding votes: the decision types, the voter roll frozen when the vote is called, quorum and
  majority checks, secret ballots, the audit chain, receipts, the minutes as a PDF, hybrid
  assembly, proxies, paper ballots, the statute clause generator (with the lawyer's template).
  **The statute's rules, the decision types and the voter roll frozen at the call: built 2026-12-27 by queue task 80** (§4.25;
  a vote of a body without the statute's clause for electronic voting is a consultation only). **The ballot, secret ballots,
  receipts, the hash chain, quorum and majority, the register's entry and the reminders: built 2026-12-27 by queue task 81**
  (§4.26, with its limits). **The session in the room and online, its rounds on phones and paper, proxies, the tie and no-quorum
  rules, the minutes as a PDF signed by hand and locked, and the county office's list: built 2026-12-27 by queue task 82** (§4.27).
  The statute clause generator (row 40) is next.
- NISuS export; the public page for the club's acts; grants (tracker, reports, the pre-flight
  check, funding sources); volunteers (**built 2026-12-27 by queue task 83**: §4.28); payouts with limits, travel orders, JOPPD
  export.
- Matches: fixtures and results, squads and lineups with the medical block, live score, player
  stats (**built early, task 79: §4.24**); COMET for football and futsal.

### Phase 4 — Money on match day (IDEA step 3)
- QR tickets with the scanner and walk-up sales; the fiscal module for clubs that must fiscalize
  (from mojaRunda), switched on by the tax profile.
- Fans: following a club, fan membership, fan polls. Sponsors with the report. Donations. Shop.

### Phase 5 — Booking (IDEA step 4)
- **Booking by members is built** for racket clubs (task 70, §4.18): courts with their hours, the rules, the blocks, the
  club's events blocking by themselves, members and guardians booking and cancelling, staff on anyone's behalf.
- **Members' prices on the account are built** (task 71, §4.18 steps 11–16): price rules, a charge per booking or a month,
  late cancels and no-shows by the club's rule, the overdue stop.
- Still later: the public booking link, payment by card, the court-owner edition with fiscalization, lights and doors;
  pitches and halls for the other sports.

### Phase 6 — Video and growth (IDEA step 5)
- Streaming and clips (youth streams private by default); predictions and fantasy; the club
  website and the directory of clubs; the federation edition; AI helpers and translation; the
  region.

**Not placed yet** (IDEA has them; they get a phase when a club asks): the training planner and
drill library, player development and wellness, carpool, duty rosters, equipment, club TV,
referees for home tournaments, internal leagues, SEPA direct debit, the bank API, an open API.

---

## 8. Decisions

**11 Nov 2026** (from the project's setup and task 01):
1. **The project is `naTerenu`; user-facing text says Na Terenu.** It replaces the working name
   mojKlub, which is taken (IDEA "Name"). The name is not checked yet (domain, stores,
   trademark): the hosts are placeholders and the check is outside step 1.
2. **Platform: weAndMe's construction for everything**, as in mojaRunda: `api/`,
   `app/src/naTerenuApp`, `naTerenuSrv`, `naTerenuWeb`, `library`, `assets`. The `api` runs on our
   server (the Staronaut box).
3. **`app` is React Native (Expo) for phones, and the same app is built for the web.** `srv` is
   React, for management; `web` is React, the public site.
4. **Ports:** API 5190 code / 5191 dev / 5192 prod, Metro 8095, the app's web build preview 4975,
   srv 5973 / 4973, web 5974 / 4974 (in `~/_mycode/_docs/PORTS.txt`).
5. **One app, many clubs:** a person has one account and a role per (user, club); a parent
   handles the children, in several clubs.
6. **No git repository for now** ("git later"). The build tasks must not need one.
7. **pnpm only**; weAndMe, mojaRunda, iZgrada and naRedu are read-only sources; no deploy, no
   real e-mail, nothing to a production payment or tax service (root `CLAUDE.md`).
8. **Once this plan exists it is the spec:** where a task and the plan differ, the plan wins and
   the task says so.

9. **No family record: each adult is tied to each child separately** (the owner, 11.11.2026,
   answering open question 9): mum and dad, perhaps a grandmother and a grandfather, each with
   their own link to the child (`Guardian`). weAndMe's household is not ported; its `people` is.

**Carried from the idea** (IDEA-v2, 11 Nov 2026; not re-decided here):
10. A child has an own account only from 16; younger children are handled by a guardian.
11. The fiscal module is switched on per club from its tax profile, and is not the hook.
12. The lineup stays the coach's; money never buys votes.

**Defaults this plan picks** (Proposals, 11.11.2026; change them by answering §9): the first
version's scope of §7, slips and statement matching without cards in v1, club boards first,
Croatia only, everything free until the paid launch, the placement of §2.2, the hosts and links
of §1.5, what a helper may do (§2.1), the HR01 layout of §4.4, the reminder steps of §4.6, the chat
rules of §4.9, dates-only health and criminal-record data, hr and en.

**19 Nov 2026** (the owner's build scheme for every app, `~/_mycode/_docs/BUILD-SCHEMA.md` §4 and
§6, `SYNC-PLAN.md` D-S5; written into this plan by task 34 on 20 Nov 2026):
13. **Bundle id `com.staronaut.naterenu`** (`.dev`, `.code`; the same Android package) **and the
    Expo team `staronauts-team`**, replacing this plan's recommendations of `hr.naterenu.app`
    (§1.2, §9 question 20) and a personal Expo account (§10 step 14). Why: every app with no App
    Store Connect record moves to `com.staronaut.<app>` before its first store build, and every
    public app lives under `staronauts-team`. A bundle id is unique across all Apple accounts and
    can never change after the first build, and the app's name is not checked yet (§10 step 1):
    the company's namespace cannot be taken by somebody else and does not move with the name.
    Na Terenu had no EAS project, no store build and nothing registered at Apple or Google, so
    the change cost a few lines. The domains (`naterenu.hr`, still to be checked), the URL scheme
    `naterenu` and the EAS slugs (`naterenu-app-dev`, `naterenu-app`) stay.

**29 Nov 2026** (the owner's one-hand redesign for every app, `~/_mycode/_docs/ONE-HAND-DESIGN.md`; written into this
plan by task 46 on 8 Dec 2026):
14. **The one-hand redesign of the app, without a mockup** (the owner: "straight to tasks"). Everything a screen shows
    must be tappable with one thumb: tiles, rows and big buttons at R4's medium sizes, a page's main action at the
    bottom, one question per screen in a form, a question before an action asked on the page itself, colour always
    with a word, and **nothing deleted: what does not fit moves one tap deeper** (under Više, or into Što je ovo?).
    Who sees what does not change. **Postavke › Prikaz › Veličina** (Manja · Srednja · Veća, Srednja the default)
    replaces Veličina teksta, with the same factors and the same storage on the account. The source is
    `docs/LAYOUT-ONE-HAND.md`: its §6 (30 questions, each answered for the owner) and §7 (what is decided, the Size
    setting, the rules for every step, the build order); Appendix A is the list of everything the app shows that each
    step checks against. Tasks 46–66 build it, one step at a time, JavaScript only; task 46 made the building blocks
    and Veličina.
    **Built** (9 Dec 2026): tasks 46–66 are done -- 46 the blocks and Veličina, 47 the frame, 48–65 the screens, 66 the
    tidying and the texts outside the app -- and **not yet checked on the phone by the owner** (each step's checks are in
    `UPUTE.md` §6). §2.3 describes the navigation as built; `docs/LAYOUT-ONE-HAND.md` §7.4 says what each step built and
    where everything went.

**9 Dec 2026** (the owner registered the domain; written into this plan the same day):
15. **The domain is `naterenu.app`**, replacing the placeholder `naterenu.hr` of §1.5 and question 8's recommendation
    (`.hr` as the main domain, the others redirecting). Registered at Namecheap on 9 Dec 2026, its zone in Route 53
    (the runbook's §1, done). Every host keeps its shape under the new name: `api.`, `app.`, `admin.`, the site on the
    apex with `www`, and the `dev.` set; the mail addresses are `@naterenu.app`. `.app` is on the browsers' HSTS
    preload list, so every name is https only, which the hosts already were. `naterenu.hr` and `naterenu.eu` were still
    free that day (not registered: the owner's call), `naterenu.com` is somebody else's. The name itself is still not
    checked in TMview (§10 step 1). Changed with it: `api/src/configs/hosts.ts`, every front end's `configEnv.*.ts`, the
    deploy scripts' host patterns, `appLinks.js`, the tests that carry a host, and the documents.

---

## 9. Open questions

Each with a recommendation. None stops a build task: where a question is still open, the task
builds the recommendation and says so. Question 21 (the reference) is the one worth answering before its task (12), because changing
it later costs the most. (The family question was answered on 11.11.2026: §8 decision 9.)

1. **The first version's scope.** **Recommendation:** as §7: everything in §4, and cards, KEKS
   Pay, G-PR-IZ-NPF, the invoice books, the asset list and the year lock in Phase 2. If you want
   the pilot shorter still, the next to move out are the treasury and the books (tasks 22–23) and
   polls and decisions (task 24): the club can start on tasks 02–21 and 25–27.
2. **Who pays first: club boards or court owners?** **Recommendation:** club boards. The
   paperwork and voting gaps are theirs; booking starts later as a module for clubs that run a
   facility (IDEA).
3. **Croatia only, or the region?** **Recommendation:** Croatia only. The paperwork, HUB-3A and
   the bank formats are Croatian; nothing in the model stops another country later (the club has
   a country column from task 02).
4. **The business model.** **Recommendation:** free core (members, guardians, calendar,
   attendance, chat, announcements, polls, fees with slips and matching); a paid **"Uprava"**
   plan, about €19–49 a month by members (the members list export, medical and coach registers,
   criminal-record certificates, the treasury and the books, the decisions register, and later
   the annual report, grants and binding votes); later a fee on card payments, tickets and
   bookings. **Everything is free until the paid launch**, and the pilot club is free for its
   first year under a written agreement. **Built so by task 84** (§4.29, 2026-12-28), switched off, with the split of §4.29's table: the
   members list went to the free core (the law asks the club for it), courts and what stands on them to the add-on **Tereni**.
   **Still yours to decide, before the first club pays:** the prices (proposed 19 € up to 100 active members, 29 € up to 250, 49 €
   above; Tereni 10 € per court; a year = 10 months), 60 free days, the first day of charging (1 September 2027) and 14 days of
   patience. All of them are typed in our admin, no release is needed. **Recommendation:** keep them for the first ten clubs and give
   an agreed price where it does not fit.
5. **Card payments in the first version?** **Recommendation:** no. Start with HUB-3A slips and
   statement matching; add cards in Phase 2 once a provider has answered (question 6). Blocks
   nothing in Phase 1.
6. **The payment provider that pays out to an udruga.** Not confirmed for any of them (IDEA).
   **Recommendation:** ask CorvusPay first (mojaRunda's code is reused as it is: a contract per
   club, the money straight to the club, we hold nothing), KEKS Pay second, Monri and Stripe as
   the fallback. As in mojaRunda, **the club is the merchant**; our fee on payments is then
   invoiced to the club, not kept back from the money, unless the provider offers a split.
   Blocks task 28 (outside step 8).
7. **What goes where, per role.** **Recommendation:** §2.2: the phone app and its web build for
   the week (parents, players, coaches, and the board's quick views); srv for the board's
   paperwork (members, import, fees, statements, treasury, registers); the site for the club's
   public page, the slip by link and the mailed links; our admin only in srv. The sign-up form
   lives in the app's web build, not on the site, because it needs an account.
8. **The name and the main domain.** **Recommendation:** check Na Terenu the way IDEA checked the
   others (outside step 1) before task 04 writes the site's texts; if it holds, `naterenu.hr` as
   the main domain with `.app`, `.com` and `.eu` redirecting. The build does not wait: the hosts
   are in one file. **Answered for the domain on 9 Dec 2026: `naterenu.app`** (§8 decision 15); the name
   check is still open.
9. **What a helper (baka, djed, another adult) may do.** The link per child is decided (§8
   decision 9); the levels are a Proposal. **Recommendation:** two levels. A **guardian** (mama,
   tata, skrbnik) does everything for the child. A **helper** sees the child's schedule,
   attendance and announcements and answers RSVP, and nothing else: no consents (only a parent
   or legal guardian may sign), no fees unless named a payer, no medical dates, no chats. A
   guardian picks the level when inviting and can change it. The lawyer confirms who may sign
   (outside step 3). Affects tasks 02 and 10; changing a helper's rights later is cheap.
10. **Guardians and older children.** **Recommendation:** from 16 a child may have an own
    account; until 18 the guardians keep full access, sign the consents and get the slips; at 18
    their access ends unless the member keeps them on. The lawyer confirms who signs which
    consent at 16–17 (outside step 3). Affects task 10.
11. **The members list for members.** The law opens the list to all members; AZOP wants consent
    for publishing it online. **Recommendation:** in the app, members of full age see names and
    categories only if the club switches it on; the full list is shown by the secretary on
    request; never on the site. The lawyer confirms (outside step 3). Affects task 08.
12. **The chat's safeguarding details.** **Recommendation:** as §4.9: no direct chats for minors
    in v1; photos in minors' conversations off by default; a message deleted in a conversation
    with a minor is kept 90 days for the safeguarding contact, opened only through a logged
    request. The lawyer confirms the 90 days and whether members must be told (outside step 3).
    Affects task 18.
13. **Who records cash.** **Recommendation:** only the treasurer and the president. A coach who
    collects cash on the field hands it to the treasurer, who records it; "coach takes cash" can
    be a club setting later, with its own confirmation to the parent.
14. **The pilot club, and clubs outside the plain case.** **Recommendation:** the pilot is an
    udruga outside VAT, not a profit-tax payer, with single-entry bookkeeping, 100–300 members
    and youth groups; football or futsal if possible, because COMET comes in Phase 3. Other clubs
    may join, with the notice that Na Terenu issues no fiscalized receipts or eRačuni yet.
15. **Training fees: članarina or a service?** (IDEA open question; PU 20.5.2026.) It decides
    whether a plain-case club must give an invoice for a "trenarina". **Recommendation:** ask the
    accountant and, through them, Porezna (outside steps 4 and 9). v1 lets the club pick the
    income type per plan and issues no invoice either way. Affects the texts of task 12 only.
16. **Medical certificates: how much to store.** **Recommendation:** only the exam date, "fit
    until" and the consent tick; no scan; a guardian may enter a date that staff confirm; v1
    warns and does not block. The lawyer confirms that dates alone are still health data handled
    correctly (outside step 3).
17. **Criminal-record certificates.** **Recommendation:** check coaches, team managers and
    volunteers of groups with minors; store dates and "clear" only; re-check every 12 months as
    the club's own rule (the law sets none); president only, the secretary by a switch. The lawyer
    confirms the basis for keeping even that much (GDPR čl. 10; outside step 3). Affects task 21.
18. **How clubs get in, and the RNO register.** **Recommendation:** a board member asks, our
    admin approves after the DPA is signed; no instant self-service. The RNO file is uploaded by
    our admin by hand each month; a job that fetches it waits until the terms of reuse are read
    (outside step 6).
19. **How long we keep data.** After a member leaves (the members list keeps the end date: for
    how long?), after a club leaves, and the sensitive-data log. **Recommendation:** the lawyer
    sets all three (outside step 3); until then nothing is deleted automatically, the cash book's
    7 years and the grant rules' 7 years are the floor for a club's finance and attendance data,
    and a leaving club gets its export.
20. **The store listing and the first release.** **Decided in part** (19.11.2026, §8 decision 13):
    the bundle id is `com.staronaut.naterenu` (this question recommended `hr.naterenu.app` once the
    name is checked), the EAS projects belong to `staronauts-team`. **Recommendation** for the
    rest: **go live on the web build first** (no store review between us and the pilot), the store
    app following through TestFlight and internal testing; the Apple developer account has been
    ready since 1.11.2026.
21. **The reference and the slip.** **Recommendation:** `HR01 <member>-<YYYYMM>-<plan><K>`, one
    slip per charge in v1; one slip for all of a payer's children for the month comes in Phase 2 with a
    payer number. Decide before task 12, because printed slips must stay valid.
22. **The reminder steps.** **Recommendation:** 3 days before, 7 and 21 days after, then monthly,
    each one a club setting; no reminder when the last statement is older than 10 days.
23. **Languages.** **Recommendation:** hr and en in the app, srv, the site and mails (foreign
    players and parents read English); the books and the members list in Croatian only. More
    languages and chat translation later.
24. **Who we are on the DPA.** Our OIB and name go into every data processing agreement.
    **Recommendation:** decide the company form (`staronaut/COMPANY-FORM.md`) before the pilot
    club signs (outside step 7); changing it later means every club signs again.
25. **Encryption and its key.** **Recommendation:** OIBs and chat texts encrypted in the database
    with a key per profile in `.env`, a copy in your password manager; a KMS key (as mojaRunda's
    vault) when Phase 2 brings payment credentials.
26. **Fans in the first version.** **Recommendation:** none. A supporting member is a member; a
    fan who only follows comes with tickets (Phase 4).
27. **Polls.** **Recommendation:** one answer per account, always marked advisory; a guardian
    does not answer once per child. Binding votes count members, in Phase 3.
28. **Liability insurance** for the software and the data. **Recommendation:** yes, before the
    pilot goes live (outside step 17).
29. **From IDEA, still open and not needed for Phase 1:** F1 duties of a VAT-registered udruga
    that pays no profit tax (Porezna, Phase 4); whether Spond already pays out to Croatian clubs;
    a Ministry model statute for e-sessions (Phase 3); youth streaming (AZOP, Phase 6); club
    lotto under the law on games of chance; referees' fees. **Recommendation:** send the Porezna
    and Ministry letters with outside steps 9 and 11, so the answers are there when their phase
    starts.
30. **The membership card's photo and its sound** (task 78, §4.23). **Recommendation:** the photo stays on the holder's phone only
    (the holder adds it, nothing is sent, the club stores none), so no consent purpose is needed; a photo the club keeps (on the
    printed card, on the coach's screen) would need its own purpose and a lawyer's look first. The check-in's yes / no is a
    vibration and the words on screen; a sound needs `expo-audio` and a new build, the owner's call (`ORDERTODO.md`, task 78).
31. **Matches: the age for rankings and goals by name, and who is named in public** (task 79, §4.24). **Recommendation:** under
    **12** no ranking and no goals per child shown to other families or published (the youngest leagues play without tables; a
    club can only make it stricter, 12–18); a player is named in anything public only with the `results_names` consent, else by
    the shirt number -- adults too, since a record cannot tell "never asked" from "no"; the medical block on every team sport (the six and the plain list)
    (expired or missing on the match day; running out still valid), as Zakon o sportu čl. 15 asks a valid certificate to compete.
32. **Votes: the statute's rules typed by hand, and a minor's written consent** (task 80, §4.25). **Recommendation:** the club types
    its own rules with the article of each (the app proposes defaults with their source, never as law); a vote of a body whose
    electronic voting the statute does not provide for is a consultation, said first everywhere; a parent's written consent to a
    minor's vote (14-17) is a tap in the app kept as a consent row (the purpose `minor_vote`, its text a draft): **the lawyer
    confirms** that a recorded tap is "pisana suglasnost" under Zakon o udrugama čl. 17(4), or the club keeps a signed paper and
    the board's correction records it (`ORDERTODO.md`, task 80).
33. **Secret votes: how secret, from whom** (task 81, §4.26 "The limits"). **Recommendation:** a secret vote is secret from the club,
    its board and the other members (the box keeps no voter, time or order; nothing of a choice is logged), not from whoever has root
    on the server: the clubs are told so in plain words (the app says "aplikacija ih ne sprema zajedno i nitko u klubu ne može ih
    povezati", never more); fewer than 5 with the right to vote is warned as a small group; the binary log on the box is the owner's
    decision (`api/docs/RUNBOOK-environments.md` §6). **The lawyer confirms** that this is enough for a statute's "tajno glasanje", or
    a club keeps secret elections on paper (task 82, §4.27: a secret round's paper is entered as totals only).
34. **A session partly online, proxies and the signed minutes** (task 82, §4.27). **Recommendation:** a member takes part online
    only where the statute's body says so (its article typed); a proxy only where the statute allows it, with the limit per holder
    it sets and the signed paper kept as a file (the app checks the paper is there, never the signature); a member's own phone in
    the room is the member's vote, a paper voter's ballot is typed by two people of the desk; the minutes are drafted by the app,
    signed by hand and kept as a scan with its SHA-256, then locked. **The lawyer confirms** that a session partly online with the
    votes counted by the app is valid for a statute that only says "sjednica", that a scanned proxy suffices, and how long the
    proxies' papers are kept (`api/docs/DATA-rights.md` question 13; `ORDERTODO.md`, task 82).
35. **Volunteers: the check, the consent, the count** (task 83, §4.28). **Recommendation:** every volunteer of an action with
    children has a clear posebno uvjerenje before the board accepts them, short-term too (stricter than čl. 10(5) and 27(2), which ask
    only the volunteer's statement and constant supervision; §4.13's rule), so a person from outside needs an account; a parent's tap
    is the written consent for 15–17 and under 15 as question 32 for votes (or the board records the signed paper); a volunteer counts
    once a year with confirmed hours, by the age on the first day; the costs are reported in euros; the contract and the confirmation
    are drafts. **The lawyer confirms** the contract's and the confirmation's text and the tap as "pisana suglasnost"; **the ministry's
    form** (its system) says whether it still asks kuna and how a short-term volunteer of one day is counted (`ORDERTODO.md`, task 83).
36. **The subscription's count and its line** (task 84, §4.29). **Recommendation:** only active and executive members count, on the
    period's first day (supporting and honorary members cost a club nothing to keep); matches stay in the free core, because parents
    see them, and votes and volunteers belong to Uprava; a club's withdrawals and a vote already called stay open when the rest is
    read-only. **Yours to decide:** whether matches should be in Uprava, and whether a club of children only (few members of full age) counts all its
    children (it does now). One row of `PlanFeatures` moves a feature, in a DB version. **The accountant** says how the invoice and its VAT
    look, and **the lawyer** the contract and the notice for a price rise (`ORDERTODO.md`, task 84).

---

## 10. Outside steps

What you do outside the code, and before which build task. Nobody has been contacted, and nothing
has been registered or bought but the domain `naterenu.app` (9 Dec 2026).

| # | Step | Where / to whom | Before |
|---|---|---|---|
| 1 | **The name check and the domains:** Na Terenu in TMview (DZIV, EUIPO), the App Store and Google Play, the domains (**done 9 Dec 2026: `naterenu.app`**, §8 decision 15; `.hr` and `.eu` were free that day, `.com` is taken), and the handles on Instagram, Facebook and TikTok | TMview, the stores, domene.hr / a registrar | **04** (the site's texts) if you can; the hosts are placeholders until then. Real DNS before the deploy after **27**; before any claim-code letter is printed |
| 2 | **A pilot club:** find it (question 14). From it: its statute, its members' Excel as it is today, its fee rules, who is on the board, and its accountant's contact | a club you know | the real Excel before **09** (the task builds on a made-up file otherwise); the rest before go-live |
| 3 | **Lawyer:** (a) the data processing agreement (GDPR čl. 28) between us and a club; (b) the consent texts for children, one per purpose, and who signs at 16–17; (c) terms and the privacy policy; (d) the members list shown to members (question 11); (e) chat: the 90-day copy for the safeguarding contact (question 12); (f) health and criminal-record data: is dates-only enough, and the basis (questions 16, 17); (g) retention (question 19); (h) whether the form's logged-in confirmation is a "written" signature for an under-14's membership; later (i) the statute clause for electronic voting | a lawyer | drafts of (b) before **11** and of (c) before **04** (both build with texts marked "Nacrt"); (d) **08**; (e) **18**; (f) **20**, **21**; (a) signed before the pilot club goes active; (i) before **40** |
| 4 | **Accountant** (the pilot club's, or yours): the columns and header of knjiga blagajne and knjiga primitaka i izdataka (PNR čl. 54); uplatnica and isplatnica numbering and the confirmation for a cash fee; the list of expense types; how a transfer between cash and bank is shown; članarina or service (question 15); later the G-PR-IZ-NPF mapping and the signed year | an accountant for non-profits | **22** (types, cash documents), **23** (the books: built as "Nacrt" without it); **33** |
| 5 | **A bank statement sample:** from the pilot club's bank (or any club's), one camt.053 file and one CSV export with a few real lines, the names blacked out; ask which formats its internet banking gives | the pilot club's treasurer; the bank | **14** (the task builds on a hand-made camt.053 otherwise, and the first real import may fail) |
| 6 | **The RNO register file:** download the public CSV and read the terms of reuse | banovac.mfin.hr/rnoprt | **07** (it builds on a small sample otherwise) |
| 7 | **Our company form and OIB** (question 24) | `staronaut/COMPANY-FORM.md`, an accountant | the DPA with the pilot club; go-live |
| 8 | **Payment providers:** ask CorvusPay, KEKS Pay, Monri and Stripe: do you contract an udruga, the fee, the payout time, Apple Pay and Google Pay, a split so that our fee is taken at the source, a test account for an integrator | their sales contacts | **28**, **29** |
| 9 | **Porezna** (a written opinion, through the accountant): training fees as članarina or as a service for a plain-case udruga, and whether an invoice is due; later F1 for a VAT-registered udruga that pays no profit tax | Porezna uprava | helps **12** (texts only); **49** |
| 10 | **HNS:** the letter asking for a COMET API key for reading fixtures, results and registrations of a club that agrees | HNS (the COMET office) | **46** |
| 11 | **The Ministry (tourism and sport):** the letter asking for data access to NISuS under Pravilnik NN 138/2023 čl. 22/2, and meanwhile the layout of a file a club can import | MINT, the NISuS office | **41** |
| 12 | **AZOP:** an opinion on streaming youth matches; whether a processor may keep criminal-record dates for a club | AZOP | **57**; helps **21** |
| 13 | **AWS:** new S3 buckets and IAM users (code, dev, prod: weAndMe's were deleted on 3.11.2026), SES domain verification and **production access** (slips and reminders go to any parent) | AWS console | the deploy after **27** (the code profile works without them) |
| 14 | **Apple and Google:** the bundle id (`com.staronaut.naterenu`, `.dev`; §8 decision 13), app records, `eas init` (under the Expo team `staronauts-team`, signed in as a member of it; §8 decision 13 replaced the personal Expo account on 19.11.2026), APNs push credentials, the Team ID and SHA-256 fingerprints for the universal links, a Google Play developer account | App Store Connect, Play Console, Expo | placeholders in **05** and **06**; real values before the store release (after the pilot is fine) |
| 15 | **The server:** DNS records, Apache vhosts, certbot, the databases, pm2, the `.env` files, following the runbook from task 27 (check `pm2 ls` for 5191 and 5192) | the Staronaut box (you run the steps) | after **27**, before go-live |
| 16 | **PORTS.txt:** change the naTerenu lines from "reserved, not built" to built, as each part appears (the build tasks do not write outside `naTerenu/`) | `~/_mycode/_docs/PORTS.txt` | after **02**, **03**, **04**, **05**, **06** |
| 17 | **Liability insurance** (question 28) | an insurer | go-live |
| 18 | **Trademark** filing, if the name holds | a trademark attorney | the public launch |

**The ones that block the first build tasks:** none stops tasks 02–06. Step 1 should be done
before 04, step 6 before 07, step 2's Excel before 09, step 3(b) before 11, step 5 before 14,
step 4 before 22–23; each of those tasks still runs without its step, on a sample or a draft, and
says so.

---

## 11. Build tasks

Numbered from 02 (01 is this plan). One run each, split the way mojaRunda's and iZgrada's were:
the platform first (the API and database, the library and the console, the site, the Expo app, its
web build), then the Na Terenu parts. Every task reads this plan and the `CLAUDE.md` files the
earlier tasks wrote; weAndMe, mojaRunda, iZgrada and naRedu are read-only sources. **No task runs
`git init` or commits.** No task deploys, sends a real e-mail, contacts anybody, or writes outside
`naTerenu/`. The task files 02–27 are in `tasks/` (written 11.11.2026). Later phases are listed so the order is clear;
they get refined when their time comes. The last column names the outside steps of §10.

### Phase 1a — Platform

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 02 | **Platform: the API and the database from weAndMe, with persons, guardian links, clubs and roles** | weAndMe's API ported and emptied (§5.2), DB `naTerenu_code` at version 1; persons kept (weAndMe's people), guardian links per (child, adult) with levels and their invitation, no household (§5.1); clubs with the tax profile and status, club roles per (user, club) with groups, invitations to a role (iZgrada's rules), the active club, the club-status guard, `ClubPlans` with `beta_all_free`, the OIB checksum and the field-encryption helper; ports 5190 / 5191 / 5192, hosts in `hosts.ts`, hr + en; a demo seed (a club with a board, two coaches, three groups, parents with children, a child with a mother, a father and a grandmother as helper, a second club where one of those parents holds a role); `api/CLAUDE.md`, the runbook draft | — |
| 03 | **Platform: the library and srv from weAndMe, with clubs and roles** | the shared library (providers, forms, services, swagger types), i18n hr + en, srv on 5973 / 4973: weAndMe's console minus the dropped screens, plus Klubovi (our admin), the board's Postavke kluba and role invitations, the role-based menu of §2.5 with placeholders; `app/CLAUDE.md` | — |
| 04 | **Platform: the site** | naTerenuWeb on 5974 / 4974: the landing for boards, legal drafts marked "Nacrt", `/verifyemail`, `/newpassword`, `/invite/<token>`, placeholders for `/k/<slug>` and `/u/<token>`, `noindex` rules, the export script (not run) | 1 (the name), 3(c) (drafts) |
| 05 | **Platform: the Expo app from weAndMe, "Moje" and "Klub" modes** | naTerenuApp on Metro 8095: auth, profile, settings, alerts, realtime, version gate, offline, push restored as naRedu did; "Moja djeca" (my children, add a child, each child's other adults and their invitation); the "Moje" footer (Početna · Raspored · Poruke · ☰) and "Klub" mode (Danas · Grupe · Poruke · ☰) with placeholders; my clubs and the club switcher; store billing removed; placeholder icon | 14 (placeholders are fine) |
| 06 | **Platform: the same app on the web** | `build:web`, preview on 4975, the route table of §2.4, cold loads, the back button, `requireAccount` with the typed form kept, the get-the-app bar, universal-link files for `/k/*` and `/p/*` with placeholders, the export script (not run) | 14 (placeholders are fine) |

### Phase 1b — Na Terenu: the first version

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 07 | **Club onboarding** | the RNO register table, its upload in srv and the lookup by OIB; the club request (app and web build) and our admin's approval with the DPA record; the tax profile and what it switches; club data, bank accounts (step-up), sports with the medical interval, places; the safeguarding contact; the onboarding checklist; `setup` → `active` | 6 (a sample otherwise) |
| 08 | **Seasons, groups, members and the members list** | seasons, sections, groups with coaches, "new season"; member records with the statutory fields, the member number, categories, joining and leaving, moves with history, the audit of changes, OIB encrypted; srv's Članovi and Grupe; rosters in "Klub" mode; the members list as PDF and Excel for a date; the members' view of the list by the club's switch | 3(d) (the default is "off") |
| 09 | **Import from Excel and CSV** | upload, column guessing with Croatian headers, the remembered mapping, the dry run (new, changed, duplicate, wrong), apply; the template file; the import log | 2 (the real file) |
| 10 | **Guardians, invitations and claims** | invitations in batches by e-mail, claim codes with the printable letters and the throttle, the claim (matching or creating the person), the second guardian by the club's invitation, helpers and payers, the child's own account from 16 and the rule at 18, payers; "Moje" Home with the people row; a guardian's corrections of a record; leaving a club | — (question 10) |
| 11 | **The sign-up form and consents** | the club's form and questions in srv; `/k/<slug>` on the site and `/k/<slug>/upis` in the app and web build; requests and their approval into a group; consents per purpose and per child, append-only with text versions, the Privole screen and revoking; the board's consents overview | 3(b) (drafts otherwise) |
| 12 | **Fee plans and charges** | plans with income types and their notes, discounts and exemptions, the charge run (draft → issued, optional auto-issue), HR01 references with MOD11INI in the proc and in TypeScript, opening balances, cancel and write-off, the member card, "Članarine" in the app, the coach's icon | — (question 21; 9 for the texts) |
| 13 | **HUB-3A slips** | the PDF417 barcode to v6 (tested on HUB's example), the slip PDF, the batch PDF, the mail with the PDF, "Plati" in the app (barcode, copy, share), `/u/<token>` on the site, replaced slips | — |
| 14 | **Bank statements, matching and cash** | camt.053 and CSV import with the mapping per bank, idempotent lines, exact / suggested / unmatched matching, accept and undo, credits, payer hints, lines that are not fees, the balance check; cash fee payments with the confirmation PDF | 5 (a hand-made file otherwise) |
| 15 | **Reminders and debtors** | the steps as club settings, the daily dunning step with its stops, pauses, the texts, the debtors list and export, what each role sees | — |
| 16 | **The calendar and RSVP** | events and series on weAndMe's recurrence, groups and places, exceptions, cancel with one tap, RSVP per member with deadline and reminders, the clash warning; "Raspored", "Danas", srv's month view | — |
| 17 | **Attendance** | the sheet in two taps with RSVP pre-fill, guests, coaches present, the resend when offline, corrections with their log, numbers per player and group, the view for the child's adults, export | — |
| 18 | **Chat with the safeguarding rules** | weAndMe's messages ported; system conversations that follow the roster (group, parents, staff, board), custom and direct ones; the ten rules of §4.9 in the procedures with tests for each; reports and the concern form; the 90-day copy; encryption at rest; push and unread counts | 3(e) (the default stays) |
| 19 | **Announcements** | audiences, attachments, important ones, push and mail with per-person settings, "seen by", corrected and withdrawn; contact details hidden everywhere (a check of every member-facing response) | — |
| 20 | **Medical certificates and the sensitive-data log** | intervals per sport, the grace month, recording by staff and by a guardian, statuses and icons on rosters, RSVP lists and attendance, reminders and the weekly digest, the list and export; `SensitiveAccessLog` written by the procs, its screens, `bin/CheckSensitiveProcs.sh` | 3(f) (the default stays) |
| 21 | **The coach register and criminal-record certificates** | coach profiles and the four warnings; background checks (dates and "clear"), the ban with its automatic removal from minors' groups and chats, the three dated steps, reminders; president-only access with step-up, in the sensitive-data log | 3(f) |
| 22 | **The treasury** | accounts and opening balances, entries with income and expense types, transfers, entries from matched lines and cash payments, attachments, gapless uplatnica and isplatnica numbers with PDFs, storno, month closing, the negative-cash warning | 4 (types and cash documents) |
| 23 | **The books** | knjiga blagajne and knjiga primitaka i izdataka as PDF and Excel for single-entry clubs, with the header and the carried balance, marked "Nacrt" until confirmed; the accountant's export (CSV, Excel, ZIP of attachments) | 4 (the columns) |
| 24 | **Polls and the register of decisions** | polls to an audience and in chats, always marked advisory; decisions with gapless numbers per year, attachments, visibility, replacing decisions; members' Odluke; exports | — |
| 25 | **Home, the child's page and the obligations list** | Home per role from real data; the child's overview (schedule, attendance, fees, medical dates, consents); Obveze from the data and from the calendar of the law, as a step of the daily job; srv's Pregled | — |
| 26 | **Data rights and the club's exit** | `UserDataExportGet` and `AdminUserErase` checked against every new table (an erased guardian, an erased adult member, what the club's statutory record keeps); the club's export ZIP; closing a club; our admin's audited support view without sensitive data | 3(g) (nothing is deleted automatically until then) |
| 27 | **Pilot readiness** | deploy scripts and the runbook (vhosts, certbot, pm2, `.env`, the encryption key, S3, SES, backups; written, not run); the legal drafts and the DPA in place; an uptime check; a full rehearsal of §3 and §4 on the demo seed, as a written script the pilot club's board repeats | 1, 3 (drafts), 13 (for the runbook's values) |

Then you run the server steps (outside step 15), the pilot club goes through §3.1, and the first
version is in use.

**The numbers below are the plan's own, not task numbers.** The queue in `tasks/` used 28–68 for other work after the
first version was built (the plumbing in line with weAndMe, 28–45; the one-hand redesign, 46–66; 67–68): a task file's
number is the queue's, and the phases below take queue numbers when their tasks are written.

### Racket clubs (tasks 69–74)

These ARE queue numbers (`tasks/`, written 2026-12-21; §7 "Racket clubs", §4.17).

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 69 | **The sports list, and what each sport switches on** | `Sports` seeded with kinds and the Pravilnik's intervals, our admin's Sportovi; `Sections.SportID` with the transform (by `foldText`, else Ostalo); `clubFeatures()` and its twins, `ClubFeaturesGet`, the Moduli panel (the president's switch, audited); Koji sport? in the club's request and our admin's new club, the approval makes the sections; menus and guards follow features; sports shown in the reader's language; the demo TK Primjer (§4.17) | — |
| 70 | **Courts and the booking calendar** | a `Place` of kind `court` (sports, surface, indoor, lights, bookable), hours in periods, the club's rules, the board's blocks; a club event blocks by itself and its clash warning lists the bookings under it (cancel with a reason: alert and push); `BookingCreate` locks the court (never two at one time, raced in a test); members, guardians and staff book (never a helper); the app's Rezerviraj teren, the booking in Raspored and on its page, Klub › Tereni; srv's Tereni and Rezervacije (grid, list, CSV); the demo's courts at TK Primjer (§4.18). **Built 2026-12-21** | — |
| 71 | **Court prices on the member's account** | price rules per court, weekday, time and period for members and guests (+ lights), never overlapping; the price in one place (function, library twin, proc) frozen on the booking and shown before Rezerviraj; a charge per booking or one a month by the charge run (income type `court`, its reference, slip and reminders); cancel in time / late by the club's rule / no-show with its fee; cash at the club; the optional overdue stop; the fiscal notice; the accountant's questions H (§4.18 steps 11–16). **Built 2026-12-21** | — (the accountant: H) |
| 72 | **Private lessons with a coach** | the coaches who give lessons (the minors' rule: no ban, a current check), types with up to five packs, free times once or weekly on a court or without (a slot on a court holds it), Moje › Privatni sati (for whom, never a helper; a pack's count on the summary), both Rasporeds, cancels (the member until the window, the coach and the board with a reason), a lesson or a pack as a charge (income type `training`, at booking or after it), late cancels and no-shows by the club's rule, Održan / Nije došao with the medical dot, coach hours with a CSV, only the three-way message; srv's Privatni sati (§4.19). **Built 2026-12-21** | — (the accountant: 21) |
| 73 | **The ladder and challenges** | ladders per racket section with their rules (places up, days to answer and to play, no answer = a loss or nothing, safe days, the drop for inactivity off), joining at the bottom (a member or a full guardian, never a helper; the join page names who sees it), a challenge within the range answered Prihvaćam with up to three times or Odbijam, the deadlines by the daily step (twice = once), Rezerviraj teren from it with both players, no chat; the result in tennis sets (a super tie-break, w.o., retired) confirmed in 48 hours or disputed to the board; the one move rule, every move logged, the board's move by hand audited; Moje › Rang-lista, Klub › Rang-liste, srv's Rang-liste; seven alerts; `MatchResult` apart for task 74 (§4.20). **Built 2026-12-22** | — |
| 74 | **Club tournaments** | tournaments per racket section with their events (singles / doubles, who may enter by groups and the date of birth, the field, the deadline, an `event_fee` charge or none, knockout / round robin / groups then knockout); entering in the app (a full guardian for a child, never a helper; the doubles partner confirms), the board's entries and guests, withdrawals with a reason; the draw made by the API with its random seed kept (seeds from the ladder or by hand, ITF places, byes to the top seeds up to the next power of two), again until the first result; the order of play on a court and a time or "ne prije", the match holding the court through task 70's blocks (a booked court's bookings offered for cancelling, the rest refused); results with task 73's form (one side enters, the other confirms in 48 hours or disputes; the board or a coach at once), the winner moving on, the groups' tables; Moje › Turniri (my next match, on Početna on the day; the draw round by round), Klub › Turniri (the day per court), srv's Turniri with the PDFs of the draw and the order of play; six alerts; names never on the site (§4.21). **Built 2026-12-22**. Still later: the public draw, Americano for padel, results from tournamentsoftware for HTS, card payment, the public booking link | — |

### Phase 2 — Paying by card, and closing the year

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 28 | Card payments | the payment-provider interface and the first provider (from mojaRunda): per-club credentials in a vault, checkout from the Uplatnica ("Plati" until task 58), callbacks, the payment and its allocation, refunds; no surcharge | 8 |
| 29 | KEKS Pay (and Aircash) | the second provider behind the same interface, per club | 8 |
| 30 | One payment for several children, instalments, refunds | one payment for several charges and children, plans in instalments, credits paid back. **Built 2026-12-27 as queue task 77** (§4.22): the family slip and its matching, instalments asked and split, credits cancelled into, used, moved with the payer's agreement and paid back by cash or bank, family cash; no card | — (the accountant: I) |
| 31 | Invoices and the invoice books | one invoice per payer for kotizacije and camps, knjige ulaznih i izlaznih računa with the partner's OIB | 4 |
| 32 | The asset list and the year lock | popis dugotrajne imovine; closing a year, the locked and signed PDF of the books | 4 |
| 33 | G-PR-IZ-NPF and the threshold watch | the annual report pre-filled for Neprof701 and the accountant; the 3-year test, the VAT threshold, the Odluka and RNO-P drafts | 4 |
| 34 | Membership card, QR check-in, offline attendance | the digital card with QR, check-in by scan, attendance that works with no connection. **Built 2026-12-27 as queue task 78** (§4.23: the card in the app and printed, the signed changing code, the scan on the sheet, today's sheets kept for no signal, the later mark winning with both in the log; DB version 28; no sound: a native module, the owner's decision) | — |
| 35 | Waitlist and documents | waitlists for full groups, documents per member with signatures | 3 |
| 36 | The "Uprava" plan | the gate switched on, the contract and the plan per club, our invoices. **Built 2026-12-28 as queue task 84, switched off** (§4.29: prices as data, the add-on Tereni, a trial, a pilot with an end, periods and the count kept on the first day, payments by hand, our admin's Pretplate with a CSV for the invoices, the club's Paket kluba with a slip, read-only instead of refused, the beta off only 30 days after every club that loses something was told; DB version 34). No invoice and no charge in the app; the contract's text is outside | 7 |

### Phase 3 — Glas kluba in full, and the rest of Uprava

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 37 | Decision types and the voter roll | the catalogue mirroring the statute; the roll from categories, fees paid and age, frozen when the vote is called. **Built 2026-12-27 as queue task 80** (§4.25: the statute's rules typed by the president with their articles and confirmed by another board member, the bodies and their members, no electronic-voting clause = a consultation said first everywhere, the six kinds with their body, majority and secret ballot as proposals with a source, the roll with every exclusion's reason, corrections and objections in the log, frozen with its day and number at the call, minors from 14 with a parent's written consent, the roll's PDF; DB version 30) | — |
| 38 | Binding votes | proposals with the locked text, yes / no / abstain, choices and elections, secret ballots apart from identity, receipts, the hash-chained log, quorum and majority checks. **Built 2026-12-27 as queue task 81** (§4.26: the call's proposals, files, start, end and the statute's notice period; the text locked at the opening by its SHA-256; the ballot one proposal per screen, once per member with a receipt; a secret vote's box with no member, time or order, a small group warned; the chain of every event, checked by the API and `api/bin/CheckVoteChain.js`; the count only after the end with both bases; the register's entry with the close's hash, a consultation as one; reminders that name nobody; the limits written down; DB version 31) | — |
| 39 | Minutes, hybrid assembly, proxies | the zapisnik PDF with verifiers, timed rounds for a session, proxies, paper ballots, re-ballot. **Built 2026-12-27 as queue task 82** (§4.27: a session's call with the agenda and the statute's notice, online only where the statute allows; the chair, the recorder and two verifiers; presence by the QR card, by hand or online in the app; the quorum live, the statute's wait and the postponed session called again; timed rounds as votes of their own with their voters frozen, by phone, by the proxy's holder or on paper typed by two people (a secret round's paper as totals only), one vote per member per item; the tie by the statute: not adopted, repeated (three rounds at most) or the chair; proxies with the signed paper and the limit, withdrawn by the member in the app; the minutes drafted, edited, signed by hand, scanned and locked into the chain; the county office's list with the article and the deadline, never sent; DB version 32) | — |
| 40 | The statute clause generator | the clause set from the lawyer's template | 3(i) |
| 41 | NISuS and the public acts page | athlete records with the Pravilnik's fields, the export, the 30-day reminder; the club's statute and reports on its page | 11 |
| 42 | Grants | funders, deadlines, reports from our data, funding sources on expenses, the pre-flight check | — |
| 43 | Volunteers | contracts, age gates, hours, confirmations, the 31 March export. **Built 2026-12-27 as queue task 83** (§4.28: actions with what the law asks of them, members and parents signing up in the app, a person from outside added by the board; the contract's reasons of čl. 26(3) and its PDF to sign, the signed scan kept with the volunteer; 15–17 with a parent's written consent, under 15 educational only and never 23–06, refused by the API; the criminal-record check before work with children; hours entered by the leader and confirmed by the volunteer; costs as Blagajna's isplatnica of the type `volunteer`, never a reward; the potvrda as a PDF on request; the yearly report's numbers to copy and a CSV, the reminder from 1 March; DB version 33) | — |
| 44 | Payouts and travel orders | typed payouts with the €600 and €3,000 limits, putni nalog, the JOPPD export | 4 |
| 45 | Matches, lineups and stats | fixtures and results by hand, squads with the medical block, lineups, live events, player stats. **Built 2026-12-27 as queue task 79** (§4.24: a match on the calendar's event, fixtures from a CSV, the squad from "Dolazim" with the medical block, the call with the gathering time, the lineup by sport for six team sports and a plain list for others, the coach's own moment to show it, one scorer's taps with undo and no signal needed, the result live, the season per player with its CSV, no ranking and no public goals under the club's age limit of 12 or more, names in public only with the consent; DB version 29) | — |
| 46 | COMET | reading fixtures, results and registrations for football and futsal | 10 |

### Phase 4 — Money on match day

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 47 | Tickets | ticket types, QR tickets, the scanner for several gates, capacity | 8 |
| 48 | Walk-up sales | selling at the gate on a phone, the match-day cash register | — |
| 49 | The fiscal module | F1 receipts with the club's certificate where the tax profile needs them (from mojaRunda) | 9 |
| 50 | Fans | following a club, fan membership with the card, fan polls | — |
| 51 | Sponsors | packages, contracts, what was delivered, the PDF report | — |
| 52 | Donations and the shop | campaigns with a progress bar, monthly donors; kit pre-orders | — |

### Phase 5 — Booking

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 53 | The booking calendar | places with slots, recurring blocks from the club's own events, the public link (task 70 built the courts, the blocks and booking by members for racket clubs, §4.18: left are the public link and the other sports' pitches and halls) | — |
| 54 | Prices, payment and cancellation | price rules, online payment, cancellations, no-shows, the waitlist (task 71 built the price rules, cancellations and no-shows on the member's account for racket clubs, §4.18: left are online payment and the waitlist) | 8 |
| 55 | The court-owner edition | d.o.o. and obrt with fiscalization and VAT, many courts, staff | 9 |
| 56 | Lights and doors | relays and locks switched by a paid booking | — |

### Phase 6 — Video and growth

| # | Task | Delivers | Outside step first |
|---|---|---|---|
| 57 | The match page and streaming | live score, a stream link, youth streams private by default | 12 |
| 58 | Clips and archive | tagged moments, per-player highlights, deletion after a set time | 12 |
| 59 | The club website and the directory | a site generated from the app, widgets, the directory of clubs | — |
| 60 | The federation edition | a sports community pays for its clubs and sees the totals | — |
| 61 | AI helpers and translation | drafts for a human to check, chat translation; never a decision | — |
| 62 | The region | other countries' slips, books and languages | — |
