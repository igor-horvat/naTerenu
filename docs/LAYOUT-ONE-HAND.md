# Na Terenu for one hand: nothing deleted, everything moved

Written 2026-11-29. Nothing in `app/` changed while writing it. The rules every app follows:
`~/_mycode/_docs/ONE-HAND-DESIGN.md` (R1–R14, §3 the building blocks, §4 the phone check). The models, read only:
TempoLab's `~/_mycode/tempoLab/docs/LAYOUT-3.md` (its structure), Moja Runda's and naRedu's `docs/LAYOUT-ONE-HAND.md` (the
same form without a mockup; Moja Runda is Na Terenu's parent port), and **weAndMe's** done tasks 51 (the blocks and Size)
and 52 (the frame): Na Terenu's app is weAndMe's port by way of Moja Runda, so its first two steps port those two, as
Moja Runda's tasks 43 and 44 and naRedu's 40 and 41 do.

**Status: decided 2026-11-29 without a mockup (the owner: straight to tasks, one project at a time), being built.**
There is no `docs/onehand/` here: §2 is the drawing, and TempoLab's mockup (`~/_mycode/tempoLab/docs/layout3/index.html`,
read only) shows what the blocks look like. Every question this proposal would have asked is answered in §6, each
**chosen for the owner**. The build tasks are 46–66 (§7.4).

Scope: **the app, `app/src/naTerenuApp/`, on phones and in the browser** (one Expo code; react-native-web builds the web
app, PLAN §2.4). A parent opens it on a phone, often from a mailed link in a phone's browser; a coach uses it on the
pitch; the board uses it for the week and the console for the paperwork. So every step changes the phone and the web
together and keeps the web build working (§7.3). **The console (`app/src/naTerenuSrv/`) and the site
(`app/src/naTerenuWeb/`) are not part of this redesign** (§4).

## The owner's words

The decisions came with TempoLab's redesign (`~/_mycode/tempoLab/docs/LAYOUT-3.md`, approved 2026-11-28) and hold for
every app (`ONE-HAND-DESIGN.md`):
- "we need to redesign all the apps, TempoLab first. The principle: everything you see must be tappable while driving a
  car, that is, with one hand. So everything has to be a simple design." The car is the yardstick, not a use case.
- "nothing may be deleted, but it can be moved somewhere else, because this is a redesign of everything."
- "srednje je dobro" (medium is good): R4's medium sizes.
- "mozda da u settings postavimo mogucnost malo srednje veće" (maybe we put an option in Settings: small, medium,
  larger): Postavke › Prikaz › Veličina (§7.2).
- The header's round buttons stay on top, at 44 pt.
- 2026-11-29, for the remaining nine apps: "the other 9 projects should get this same redesign; take your time and do
  one project at a time." For the last of them, this one among them: "no visualisation needed, straight to tasks."

So this proposal:
- **Deletes nothing.** Appendix A lists today's app item by item (333 items). §3 says where each thing
  that leaves a first screen, a card, a row or a top bar goes. What is not used every day moves one tap deeper, to a row
  under **Više** (EN More) at the end of the page it belongs to (R14). Every feature keeps one home.
- **Uses R4's medium sizes.** A tile ≥ 76 pt, a row ≥ 56, the bottom button 50, a round header button 44, a segment 44
  (≤ 3 segments), gaps ≥ 10; a tile's value 24 bold, body 16, a second line 15, a tile's label 13, the tab labels 12.
  Floors at every size step: no target under 44 pt, no text under 11 pt.
- **Turns today's Veličina teksta into Veličina** (Manja · Srednja · Veća, EN Small · Medium · Large): Na Terenu already
  has weAndMe's Text size, saved on the account (§7.2).

What is particular to Na Terenu:
- **The field is the real one-hand test.** A coach on the pitch holds a ball or a whistle in the other hand. The
  attendance sheet, the coach's day (Danas) and a quick announcement were **measured from the code** and their taps
  counted, before and after (§2 "The coach on the field, counted"). **None of them gets slower**: today's attendance
  chip on Danas is a 27.6 pt pill inside the event's card (a target in a target), "✓ Svi prisutni" a 38.8 pt button at
  the top of the sheet, and each player's four status buttons 37.6 pt high and 6 pt apart; after, the sheet opens from a
  76 pt **Evidencija** tile, "Svi prisutni" is the 50 pt bottom button where the thumb is, and every status button is
  ≥ 50 pt and ≥ 10 pt apart, still one tap each.
- **The parent's first screen answers "is training on today, and is my child signed up?"** Today Početna lists the
  pick's next events below the clubs card, often below the fold, with 28.8 pt Dolazim / Ne dolazim. After, the next
  occurrence is the first everyday tile ("DANAS · 17:00 · Trening U11 · Luka: dolazi"), with **Dolazim · Ne dolazim**
  as 50 pt buttons right under it (§2 "Početna").
- **Each role's daily things go first; the paperwork moves deeper, never away.** The roles are member, parent (and the
  helper, pratnja), coach (and team manager) and the board (president, treasurer, secretary; the safeguarding contact).
  The paperwork — the treasury, cash, debtors, obligations, the medical and the safeguarding records, the consents and
  decisions — moves one tap deeper: in "Klub" mode to Izbornik › Više and Danas › Više, in "Moje" mode to Izbornik › Više;
  each role's own count tiles on Danas still open its list in one tap (§2 "Izbornik", "Danas").
- **Who sees what does not change.** The audience rules (the API's `View`, `my.Can…`, `Level`, the role lists of
  `navigation/appTabs.ts` `KLUB_MENU`), the sensitive-data log (every staff read of medical or criminal-record data is a
  look the API logs: read when somebody opens it, never on a socket event, a timer or a focus refresh), the safeguarding
  rules of the chat and the rights per role stay exactly as they are; **a moved row shows only to whom the old one
  showed** (§4, §7.3).
- **A vote asks one question per screen** (`PollScreen`: the question, then the answer's own asking page, because an
  answer is final); `DecisionScreen` is read only in the app (a decision is recorded in the console and never edited)
  and stays so. Closing a poll, withdrawing an announcement, handling a safeguarding report and refusing a sign-up ask on
  their own page (today they do not ask).
- **The library is weAndMe's copy** (`app/src/library/`): no block goes there; its sign-in screens (`AuthScreen`),
  `DialogScreen`, `AppDialogHost` and `appAlert` stay as they are (§4).
- **Two languages, Croatian first**: `app/src/assets/i18n/app/{HR,EN}.json`. The app says **vi** to everybody ("Upišite",
  "Pokušajte ponovno"), its buttons the short imperative or the infinitive it already uses ("Pošalji", "Spremite unos");
  new texts follow the same. `UPUTE.md` speaks to the owner in "ti" ("tapni", "otvori").
- **No git.** Na Terenu has no repository of its own (PLAN §8 decision 6); a git command there reaches the parent
  `~/_mycode` repository. No task runs git (§7.3).

Contents:
- §1 What each tab answers
- §2 The screens
- §3 Where everything moves
- §4 What stays as it is
- §5 Build order
- §6 Questions and answers
- §7 Decided, and the build: found, the Size setting, the rules for every step, the tasks
- Appendix A: today's app, item by item

---

## 1. What each tab answers

| Tab (HR · EN) | Who | The question | First screen |
|---|---|---|---|
| **Početna** · Home | everyone ("Moje") | Is training on today, is my child signed up, and does anything need me? | the notice tiles only while needed; the **next occurrence** tile with Dolazim · Ne dolazim; **Za platiti**; **Treba vas** (a certificate, a consent); **Klub: NK Primjer** (with a club role); then the unread announcements and open polls as rows; at most 5 tiles |
| **Raspored** · Schedule | everyone | When does each of mine train this week? | Tjedan · Popis, the week's days with each occurrence and its answer |
| **Poruke** · Messages | everyone (both modes) | What did the group or the club say? | Razgovori · Obavijesti · Ankete, the list of the open segment |
| **Izbornik** · Menu | everyone (both modes) | Where is everything else? | the account tile (Profil), the mode tile, the rows of my role, **Više** with the paperwork |
| **Danas** · Today | a club role ("Klub") | What is on today for my groups, and what do I do now? | the answer (today's occurrences); the **Evidencija** tile for each of today's sheets I may take; the next occurrence; my role's count tiles (Upisi, Dužnici, Blagajna, Obveze); the week's occurrences as rows |
| **Grupe** · Groups | a club role | Who is in my group, and who needs attention? | my groups (the board: all) as rows, by season |

Four tabs in each mode, as today: "Moje" **Početna · Raspored · Poruke · Izbornik**, "Klub" **Danas · Grupe · Poruke ·
Izbornik**. The labels stay the words they are (`nav.tab*`): they fit one line at 12 pt.

**The header of a tab root** (task 47, `components/AppHeaderNav`): the title, large, on the left, a heading for VoiceOver
(Početna's says "Na Terenu"; Raspored, Poruke, Izbornik, Danas, Grupe their names); no pill that looks like a button and
does nothing (today the 11 pt `screenTitle` pill). On the right **44 pt round buttons** (52 at Veća; 44 on a phone
narrower than 375 pt, weAndMe's `headerRoundAt`), 10 pt apart:
- Početna, Raspored, Danas, Grupe: **❓ Pomoć** · **🔔 Obavijesti** (the unread count as a badge at 11 pt or more, and in
  words for VoiceOver: "Obavijesti, 3 nepročitane");
- Poruke: **✏️ Nova poruka** · **❓** · **🔔** (✏️ always opens Nova poruka; today on Obavijesti and Ankete it silently
  switches a non-writer back to Razgovori: the writers' **＋ Nova obavijest** and **＋ Nova anketa** become those
  segments' bottom buttons, task 55);
- Izbornik: **❓** · **⚙️ Postavke**. Today's 👤 leaves (Profil is the Izbornik's account tile and Postavke' card; §6, 2).

**The club bar** (task 47, `components/KlubBar`; "Klub" mode, under the header of every "Klub" tab and of the pushed
screens that draw it today): a 56 pt `Row`, **Klub: NK Primjer** (16) with my roles as its 15 pt second line ("Trener ·
Blagajnik", plus "U pripremi" / "Pauziran: samo čitanje" / "Zahtjev čeka odobrenje" in words); with roles in several
clubs the whole row is one target with "Promijeni ›", opening Moji klubovi as today; with one club it is text, not a
target, and no longer looks like one.

**The tab bar** (task 47, `components/AppFooterNav`): 52 pt places, 24 pt glyphs, 12 pt labels on one line (never under
11 at Manja; a place sized by its label where equal widths would cut one, as weAndMe's); the open tab marked by its
background and bold words, not by colour alone. In "Klub" mode the bar stays in the primary colour with labels at
4.5 : 1 or more; in offline mode it stays red with the word **OFFLINE** readable at 4.5 : 1 (today a 0.22-alpha
watermark). **"Ispravak je spreman."** (`components/UpdateReadyBar`) stays right above it, **Kasnije** and **Ponovno
pokreni** as 44 pt buttons (today ≈ 33 pt with slop, 2 pt apart).

## 2. The screens

Every page has the same shape (as TempoLab's, weAndMe's, Moja Runda's and naRedu's):
1. **the answer**: a large value or word with one line of context (`PageAnswer`);
2. one to four **tiles**, each opening or doing one thing;
3. a **list of rows** where the page is a list (occurrences, players, members, conversations, alerts);
4. **the main action** as a full-width button at the bottom (`BottomButton`), above the home indicator, the tab bar and
   the keyboard; two side by side when a page asks (**Odustani · Otkaži i obavijesti**) or has two everyday answers
   (**Dolazim · Ne dolazim**);
5. **Više** (`MoreGroup`, EN More): rows to what moved there;
6. **Što je ovo?** (`WhatIsRow`, EN What is this?): the page's lead texts, hints and footnotes in words, one after another,
   and at their end the help article(s) the page linked to ("Kako: Dodajte dijete i pozovite drugu odraslu osobu"). With
   no text and one article, the row opens the article itself.

Sizes are R4's medium step and come from the blocks only (task 46). A pushed page's top bar holds only ‹ Natrag, the
title and round buttons (R5): the words on the right of today's top bars (Uredi, Spremi, Označi sve pročitanim, Pošalji,
Otvori) move onto the page as its bottom button, or stay a 44 pt target until its page's step moves them (§3).

**Shared rules for every page:**
- **A switch** is a `Row` whose whole 56 pt height is the target, with "Uključeno" / "Isključeno" in words beside the
  drawn switch (today the system `Switch`, ≈ 31 pt, beside words that are no target: Postavke, Obavijesti klubova,
  Privole, the forms).
- **A question before an action is asked on the page itself** (`Ask`, task 46): the page turns into the question, with
  two big buttons at the bottom, Odustani and the action (in its danger look when it deletes, cancels, removes, refuses,
  withdraws, closes, leaves or signs out), in place of today's `appAlert` that asks (R12; §6, 24). The words are today's
  alert's. An `appAlert` that only reports ("Prihvaćeno", "Nije uspjelo", "Dijeljenje na ovom uređaju nije moguće")
  stays. The sign-out question stays App.tsx's `DialogScreen` (the library's).
- **A form asks one question per screen** (R9): the steps replace each other inside one page (‹ Natrag, the edge swipe,
  Android back, the browser's back, Esc and VoiceOver's Z go back one step), and the last step's bottom button does the
  thing. Choices are `Choice` buttons, `Segment`s, `Stepper`s, `DateStep` and `TimeStep`. Typing only where nothing else
  works: a name, an e-mail, a phone, an OIB, an address, a birth date, an amount of money, a note, a reason, a title and
  a text, the claim code, the search, a password, the word OBRIŠI (§6, 25).
- **A choice that is the page's one everyday question stays on that page**: the attendance sheet's statuses, the
  Blagajna's Izdatak · Primitak and its Vrsta, the payer of a membership; moving it a level deeper would add a tap.
- **Live pages** (Danas, the sheet, Raspored, Poruke, the roster) read again by themselves as today (the socket's
  `club:changed`, `events:changed`, the bump counter). Pull to refresh stays as a shortcut where it is; **a load that
  failed says so with a "Pokušajte ponovno" row** (today Raspored spins forever, Obavijesti, Privole, Poruke' segments,
  Moji klubovi, the concern form show nothing or an empty text; the web has no pull; §7.1, found 4). Medical data stays
  read once per opening (a logged look): its retry is a deliberate tap, never automatic.
- **Colour comes with a word** (R10): an RSVP is "Dolazi" / "Ne dolazi" / "Bez odgovora", a player's status "Tu" / "Kasni"
  / "Ispričan" / "Nema", a medical dot "vrijedi" / "uskoro istječe" / "istekla" / "nema" beside the dot, a fee "u redu" /
  "duguje" / "duguje dugo", a person's colour always with the person's name, an unread alert "Novo", never a dot alone.
- **Text to read stays text** (R3's exception): an announcement's body, a decision's text, a message, a consent's text, a
  help article, the slip's barcode; they end in big buttons or rows.
- **testIDs stay on the element that does the same thing** (`api/bin/e2eTask*ui.sh` and `bin/webShot.mjs` find them:
  `attendance-all`, `attendance-player-<m>-absent`, `klub-event-<e>-<d>-attendance`, `home-events`, `fees-plati-<c>` …);
  a renamed or moved one is written in `app/CLAUDE.md` and in the script that uses it, in its step.

### The frame (task 47)

- **A tab root's header**, **the club bar** and **the tab bar**: §1.
- **A pushed screen's top bar** (`components/ScreenHeader`): ‹ Natrag a 44 pt target (today a 38 pt pill with slop), the
  title at its size (shrinking before it is cut, never under 11 pt), the `add`, `settings` and `icon` kinds as 44 pt
  round buttons, the `save` and `text` kinds at least 44 pt high (the `text` kind never under 11 pt at Manja: today it
  shrinks to 11.25 at Srednja); its actions get testIDs (`header-action-<key>`). The right-hand words stay in the
  component until each page's step moves them; task 66 takes out the kinds nothing uses. The titles keep their words;
  the mixed "POSTAVKE" / "Jezik" case is task 66's.
- **"Ispravak je spreman."**: §1.
- **HelpLink** (`components/HelpLink`, 43.6 pt with slop on Moja djeca, Postavke' offline card, Obriši račun) becomes a
  full-width `Row` ("Kako: Koristite aplikaciju bez mreže" with the summary as its second line), as weAndMe's task 52 made
  it; each page's step then moves it into the page's Što je ovo?.
- **The get-the-app bar** (`components/GetAppBar`, a phone's browser only): ✕ a 44 pt `RoundButton` ("Sakrij na jedan
  dan"), **Preuzmi** at least 44 pt high (today 29.6), both with testIDs; never in front of a form, as today.
- **ListRow** (`components/ListRow`): keeps its API for the screens not yet rebuilt, its rows ≥ 56 pt and 10 pt apart
  from task 47 (today min 44 and 6 apart), its muted cell ≥ 12.5 pt; a rebuilt screen uses `Row`.
- **DialogScreen** (maintenance, the update gate, the sign-out question) is the library's and stays (§4); its 43 / 37 pt
  buttons wait for weAndMe's own redesign of its library (§6, 28).

### A wide window (task 47)

The same code on a phone and in a browser, so the same pages, blocks and sizes (pt on a phone, CSS pixels on the web),
decided by the window's width (`utils/wideLayout.ts`, pure, with its test):
- **Up to about 700 pt wide** (a phone, a phone's browser, a narrow window): the phone's layout.
- **Wider** (a laptop, a tablet's browser, a desktop): the whole app is **one column of at most 600 pt, centred**: the
  header, the club bar, the page, the bottom buttons and the tab bar; outside it the app's background. Rows and tiles keep
  their proportions instead of stretching (today everything but Postavke runs the full width; Postavke' own 680 px column
  becomes the 600 pt one). No second column of pages side by side (§6, 20).
- **The keyboard on the web:** **Esc** is Natrag (in Back's order: a step, an asking page, an inner level, a pop; nothing
  on a tab); Tab moves through the same targets, which are buttons, in the order they are drawn; nothing works by hover
  only.
- The console stays the board's tool for tables, files and printing (PLAN §2.2 "the phone is for the week, the console is
  for the paperwork"); the web app does not grow a console's layout.

### Početna (task 48)

The title "Na Terenu" and ❓ 🔔. Under them one line, the greeting: **Dobrodošli, Ana** (text, not a target).

**Za koga** (only with children; the pick is `usePersonsStore.selected`, shared with Raspored, as today): with one child
the three choices **Svi · Luka · Ja** are a `Segment` (44 pt); with more children a `Row` **Za: Svi** · "3 osobe" opening
**Za koga?** (`Choice` buttons: Svi, each child, Ja; a tap picks and goes back). Its second line is today's "Prikazano: …"
note, and for a child I only help with, "Uz ovo dijete ste pratnja: vidite raspored, dolaske i obavijesti." (§6, 5).

**Tiles on top, only while needed**, each opening its page (inner levels of Početna, the words today's cards'):
- **Uvjeti** · "Ažurirali smo naše dokumente" · "Pročitajte i prihvatite" → its page: the body, one `Row` per document
  (Uvjeti korištenja ↗, Pravila privatnosti ↗ → the site), **Prihvaćam** at the bottom; a failed accept now says so.
- **Obavijest** · the platform announcement's title · its first line → its page: the text, **Sakrij** at the bottom.
- **Nova verzija** (phones; `UpdateAvailableCard`): in its tone with its word ("Ažurirajte uskoro" / "Ažurirajte odmah")
  → its page: the deadline's sentence, the body, **Sakrij zasad · Ažuriraj** at the bottom.
- **Poziv kluba** · "NK Primjer vas je povezao s članom Luka H." (`components/ClubInvites`, one per invitation) → its
  page: the hint, **Ja sam** (`Choice`: mama / tata / skrbnik), "Je li to isto dijete?" (`Choice`: Da / Ne), **Odbijte ·
  Prihvatite** at the bottom, Odbijte asking on the page (today's alert's words). Task 60 builds the page; task 48 the
  tile, which opens today's card until then.
- **Čeka vas poziv** · "Poziva za dijete koji čekaju vaš odgovor: 2" → Moja djeca (today's card's button).

**The everyday tiles** (`utils/homeTiles.ts` decides which and in which order, with its test; from the stores Početna
already reads, no new API call):
- **The next occurrence**, one tile per occurrence of the pick, at most two (the label the day: "DANAS" / "SUTRA" /
  "SRIJEDA"; the value the time "17:00"; the line "⚽ Trening U11 · Luka: dolazi" / "Luka: bez odgovora · do 15:00" /
  "Otkazano: kiša" in its tone with its word; the person's colour as the tile's stripe **and the person's name in words**,
  always) → Termin. Under the tile, while the API lets me answer (`CanAnswer`), **Dolazim · Ne dolazim** as two half-width
  `BottomButton`s in its `inCard` placement (50 pt, 10 apart; `home-events`' RSVP testIDs kept): Dolazim sends at once as
  today; Ne dolazim sends at once when the event asks no reason, otherwise opens **Zašto ne dolazi?** (task 49). A third
  occurrence is a row, **Cijeli raspored** a row after them (it switches to the Raspored tab, as today's link).
- **Za platiti** · "45,00 €" · "Luka · dospjelo 30,00 €" in its tone (one tile per member with something open, from
  `home.fees`; never a child I only help with unless I am the payer, as the API sends) → that member's Članarine (today's
  row). With nothing open, no tile.
- **Treba vas** · "2" · "Liječnička svjedodžba istječe · Privole bez odgovora" (the warnings of `HomeMedicalWarnings`, own
  and full guardian only, as the API sends) → with one warning its page (the membership, or that member's Privole), with
  more a page of rows, one per warning, each opening what today's row opens.
- **Klub: NK Primjer** · "Danas, grupe i dolasci" (only with a club role, `klubClubs`; "Klub: odaberite klub" with several
  and none active) — **the tile does it** (enterKlub, as today's card), a spinner on it while it switches, off offline
  with "Izvanmrežni način je uključen: klub se ne može promijeniti." as its line, an error as its line.
- **Imam kod za povezivanje** (only when the pick has no club; "Još niste povezani ni s jednim klubom." its line) → the
  claim screen.

At most 5 tiles (R1): the notices first; then the next occurrence, Za platiti, Treba vas, Klub; what does not fit moves to
a row under Više. In the everyday case Početna fits a 390 × 844 screen at Srednja without scrolling.

**Rows under the tiles:**
- **Obavijesti kluba (3)**: the pick's unopened announcements as `Row`s (an important one first, "❗" and its word
  "Važno"; at most four, as today) → the announcement; **Sve obavijesti** a row (Poruke › Obavijesti, as today).
- **Otvorene ankete (2)**: "Anketa: savjetodavno, nije odluka kluba" as the heading's line (the poll notice, on every
  screen that shows a poll); the open polls as rows (at most three) → Anketa; **Sve ankete** a row.

**Više**: **Klubovi i članstva** (the pick's memberships, today's "home-clubs" card: "Luka · NK Primjer" · "U11" → the
membership); **Sve o djetetu: Luka** (a picked child; today's "Stranica djeteta" link → Moja djeca › the child);
**Moja djeca** when I have no child yet (today's "Otvori „Moja djeca”" card, its text as the row's line).

**Što je ovo?**: "Prikazano: sva vaša djeca i vi, u svim klubovima.", "Još niste povezani ni s jednim djetetom. Dodajte
dijete ili pričekajte poziv kluba ili drugog roditelja.", the helper's note.

Pull to refresh stays (the announcement, clubs, persons, memberships, schedule, home).

### Izbornik (task 48)

**Izbornik** (`screens/YouScreen`, both modes): the title and ❓ ⚙️.
- **The account tile**: the photo or the initial, the name, the e-mail → Profil (today's 👤 and the Profil tile).
- **The mode tile**, in the mode the device is in (one tap, no question, as today):
  - "Moje" with a club role: **Klub: NK Primjer** · "Grupe, dolasci, članovi" (or **Klub: odaberite klub** → Moji
    klubovi) → "Klub" mode on Danas; a spinner on the tile while it switches; offline off with its line;
  - "Klub": **Natrag u Moje** · "NK Primjer · Trener, Blagajnik" → "Moje" on Početna (works offline); with several clubs
    a row **Promijeni klub** under it; the board a row **Otvori konzolu ↗** ("Konzola je za papirologiju uprave: popisi,
    uplatnice, izvadci, knjige." its line).
- **The rows of my role**, each a `Row` with today's tile description as its second line (`utils/menuView.ts` decides
  which and in which order from `MOJE_MENU`, `KLUB_MENU` and `menuFor(…, rolesOf(activeClub))`, with its test; **every row
  shows to exactly the roles it shows to today**):
  - "Moje": **Moja djeca** ("Poziva: 1" as its value), **Moji klubovi**, **Članarine i uplate**, **Obavijesti** ("Nepročitano:
    3"), **Pomoć**, **Postavke**, **Prijavi zabrinutost**;
  - "Klub" (the team's week first): **Termini**, **Dolasci**, **Popis grupe**, **Obavijesti kluba** (today's "📣 Obavijesti":
    renamed so the Izbornik no longer has two rows called Obavijesti; §6, 3), **Ankete**, **Upisi**, **Članovi**, **Moj
    profil trenera**, then **Obavijesti**, **Pomoć**, **Postavke**, **Prijavi zabrinutost** — each only for its roles.
- **Više** (the paperwork, one tap deeper):
  - "Moje": **Privole**, **Odluke kluba**, **Posebno uvjerenje**, **Prijava kluba**;
  - "Klub": **Dužnici**, **Blagajna**, **Liječničke svjedodžbe**, **Obveze kluba**, **Odluke**, **Zaštita djece** — each
    only for its roles (Zaštita djece shows to every club role today and the API refuses all but the safeguarding contact
    and the president: it keeps showing as it does; §6, 4).
- **Što je ovo?**: the mode card's hints ("Imate ulogu u klubu. U načinu „Klub” radite za klub: grupe, dolasci, članovi.",
  "Radite za ovaj klub. Isti klub otvara se i na vašim drugim uređajima."); **Kako: Način „Klub” za trenere i upravu**.

Today: two columns of 120 pt tiles with 12 pt descriptions and 10 pt badges, 14 rows for a president.

### Raspored and Termin (task 49)

**Raspored** (`screens/ScheduleScreen`): the title and ❓ 🔔.
- **Za koga**: as Početna (the same pick).
- **Tjedan · Popis** a `Segment` (44 pt; today 27.6 pt, the two touching).
- Tjedan: the week as the answer ("Ovaj tjedan" / "16.11. – 22.11."), **‹ · Ovaj tjedan · ›** as three 44 pt targets
  (today ‹ › ≈ 31 × 25 pt and the middle label a hidden 16.8 pt button), the seven days as headings ("ponedjeljak, 16.
  studenoga · danas"), an empty day "—".
- **An occurrence** (`components/EventCard`, rebuilt): a card whose head is one target (≥ 56 pt: the time, the kind's icon
  and title, "NK Primjer · Igralište · okupljanje u 16:45", the person's name in words with the person's colour, "Otkazano:
  kiša" / "Promijenjeno vrijeme ili mjesto" in its tone with its word) → Termin; under it the answer line ("Dolazi · Ana
  (roditelj)" / "Odgovorite do pon 16. 11. 15:00" / "Rok za odgovor je prošao: javite se treneru.") and **Dolazim · Ne
  dolazim** as `inCard` bottom buttons (50 pt; today 28.8 pt compact, 8 apart).
- A failed first read says so with a Pokušajte ponovno row (today the spinner never stops); an out-of-window week's
  failure says so instead of seven "—".
- **Što je ovo?**: "Nema termina. Kad trener upiše trening ili utakmicu za grupu vašeg djeteta, pojavit će se ovdje."
- Pull to refresh stays.

**Zašto ne dolazi?** (`components/RsvpButtons`' reason, a page; only when the event asks a reason, as today): the question
"Zašto ne dolazi? (klub to traži)", **Bolest · Škola · Putujemo** as `Choice` buttons (a tap sends at once: "Ne dolazi:
Bolest"), **Drugi razlog** → typed (≥ 2 characters), **Pošalji: ne dolazi** at the bottom; ‹ Natrag cancels (today's
"Odustani"). The API's sentence on a refusal (117710 after the deadline) as the page's notice. An answer can still be
changed, never cleared, as today.

**Termin** (`screens/EventScreen`): the answer: the title, "ponedjeljak, 16. studenoga · 17:00–18:30" (only the time
without a day), "⚽ Trening · NK Primjer"; "Otkazano: …" in its tone; `Facts`: 📍 the place, okupljanje, Protivnik, the
groups, "Ponavlja se: pon, sri, do 30. 6. 2027.", "Odgovorite do …" (or "Rok za odgovor je prošao" after it: today it says
"Odgovorite do" after the deadline), the note.
- **Dolazi li?** (my members on the list): per member a block, "Luka Horvat · Dolazi · Ana" and **Dolazim · Ne dolazim**
  (`inCard`, 50 pt) while I may answer.
- **Sljedeći termini** (opened without a day: a push, an alert): the occurrences of this event from Raspored's store as the
  rebuilt cards.
- Staff (`my.CanSeeReplies`): **Tko dolazi** · "Dolaze 9 · ne dolaze 1 · bez odgovora 4" a tile → **its page**: the
  groups Bez odgovora · Ne dolaze · Dolaze as rows (the RSVP in words, "Bez odgovora – nitko ne može odgovoriti u
  aplikaciji (nazovite)", " · Ana (roditelj)"), the 🩺 dot with its word (read once per opening: a logged look, as
  today), and for a writer each row's **Dolazi · Ne dolazi** answered for the player (`inCard`, 50 pt; today 28.8 pt).
- **Evidencija dolazaka** a tile (the day came, not cancelled) → the sheet; otherwise "Evidencija dolazaka otvara se na
  dan termina." in Što je ovo? (not on a cancelled occurrence, where today it still shows).
- **Više** (writers, `my.CanWrite`): **Uredi termin** (today the header's "Uredi") → the form; **Otkaži termin** → the
  steps below; **Vrati termin (ipak se održava)** when cancelled, asking on the page (today unasked: everyone is told at
  once); **Obriši termin** (with a day, nobody answered) asking on the page with today's words ("Obrisati termin?" ·
  "Termin nestaje iz rasporeda svih. Nitko još nije odgovorio pa nikoga ne obavještavamo." · **Odustani · Obriši
  termin**; the question now says it deletes the whole series when it is one).
- **Otkaži termin**, one question per screen: (1) **Zašto?** — **Kiša · Teren pod vodom · Trener je spriječen** as
  `Choice` buttons (a tap goes on) and **Drugi razlog** → typed (≥ 2 characters); (2) the question on the page:
  "Otkazati Trening U11, pon 16. 11. 17:00?", "Roditelji, pratnja i treneri grupe dobit će obavijest odmah (oni bez
  aplikacije e-poštom).", for a series a row **Što otkazujete: Samo ovaj termin ›** (→ "Samo ovaj termin · Ovaj i sljedeći
  · Svi termini", preselected as today), **Odustani · Otkaži i obavijesti** (danger). Opened without a day it says it
  cancels the whole series (today it does so without a word). The outcome "Spremljeno. Obaviješteno: 14 (e-poštom: 2)."
  as the page's notice. Fixes the label that today shows i18next's "returned an object" text (§7.1, found 3).
- **Što je ovo?**: "Za ovaj termin ne prijavljuje se dolazak.", the cancel hint.

### Danas and Termini (task 50)

**Danas** (`screens/KlubTodayScreen` variant `today`, the "Klub" tab, `/klub`): the title and ❓ 🔔, the club bar.
- **The answer** (`utils/todayView.ts`, pure, with its test): "Danas: 2 termina" with the next one's time and title as
  its line ("17:00 · Trening U11"); none today: "Danas nema termina" with the week's next one.
- **Tiles** (at most 5, in this order; each only when it has something):
  - **Evidencija** · "Trening U11 · 17:00" · "0 od 14" / "12 od 14 · nije poslano" (one per today's occurrence whose sheet I
    may take or that has marks: `AttCanWrite` or `AttMarked`, today's chip rule) → **the sheet, at once** (today's 27.6 pt
    chip inside the card; `klub-event-<e>-<d>-attendance` moves onto the tile);
  - **Sljedeći termin** · "Sutra 17:00" · "Trening U9 · ✓ 9 · ✗ 1 · ? 4" → Termin;
  - my role's counts from GET /clubs/:id/today, as today's cards, each only for whom the API sends it: **Upisi** · "3 za
    odobrenje" (PR, SE) → Upisi; **Dužnici** · "5 · dospjelo 230,00 €" (PR, TR) → Dužnici; for the secretary the count only
    as a `Facts` line (today's line is no target for her, and stays none); **Blagajna** · "Brzi unos" (PR, TR: the roles
    `KLUB_MENU` gives Blagajna) → Blagajna (§6, 9); **Obveze** · "Kasni: 2" / "Otvoreno: 5" in its tone (the board) →
    Obveze kluba.
- **The week**: the day headings as today, each occurrence a `Row` (≥ 56 pt: "17:00–18:30" with "⚽ Trening U11 ·
  Igralište" as its second line; the value "✓ 9 · ✗ 1 · ? 4" where the API sends counts; "Otkazano: kiša" in its tone
  with its word, "Promijenjeno vrijeme ili mjesto" as its line) → Termin. No target inside a row.
- **＋ Novi termin** a row after the week (writers, `my.CanWriteAny`; today a 38.8 pt button above the list; the same one
  tap, §6, 10) → the form.
- **Više**: **Moje grupe** — each of my groups a row ("U11" · "članova: 14") → the roster (today's "Moje grupe" card, C and
  TM); **Što čeka upravu** (the board) → its page: every other line of today's cards as a row — "Zahtjevi roditelja: 2 (u
  konzoli) ↗", "Prijedlozi trenera: 1 (u konzoli) ↗", "Zadnji izvadak uvezen prije 12 dana." (in its tone when older than
  10) ↗, "Stavke izvatka za pregled: 4 (u konzoli) ↗", "Klub još nema žiro račun (Postavke kluba u konzoli)." ↗, "Zadnji
  obračun: 2026-11 · izdan" (text), the obligations' line "Otvoreno: 5 · rok unutar 30 dana: 2 · kasni: 1".
- **Što je ovo?**: today's foot (`events.todayFoot`).
- Pull to refresh stays; a failed read says so with a row (today an error text with no retry on the web).

**Termini** (variant `list`, ☰ › Termini, `/klub/dogadaji`): the four weeks as Danas' rows; **Grupa: Sve grupe** a row →
**Koja grupa?** (`Choice`; today 31.6 pt chips); **＋ Novi termin** as its bottom button (a pushed page has no tab bar).

### The attendance sheet and Dolasci (task 51)

**The sheet** (`screens/AttendanceSheetScreen`, `attendance`, `/klub/evidencija/<event>/<day>`): ‹ Natrag, "Evidencija
dolazaka", the club bar. Everything that keeps the taps safe stays exactly as it is: every tap goes to the outbox first
(`stores/useAttendanceOutboxStore`, `hooks/useAttendanceOutbox`, `utils/attendanceOutbox.ts`), is sent at once, waits
with no connection, a refusal stays until "Odbaci"; the sheet opens offline from its cache; a restart waits while the
sheet is open (`useHoldRestart`); the medical dots are read once per opening.
- **The answer**: "⚽ Trening U11" · "ponedjeljak, 16. studenoga · 17:00–18:30 · U11 · Igralište"; the counts as its line
  ("Prisutni 12 · kasne 1 · ispričani 1 · odsutni 0 · neoznačeni 0 · gosti 1"); "Otkazano: …" in its tone; the read-only
  reason (`WRITE_CODE_KEY`) and "Možete mijenjati do 23.11." as `Facts`; "Bez veze: prikazana je zadnja učitana evidencija."
  as the page's notice.
- **The unsent banner**: "⏳ Nije poslano: 3" / "Šaljem…" / the refusal's sentence, with **Pošalji sada** (50 pt) and
  **Odbaci** (50 pt) — Odbaci now asks on the page ("Odbaciti neposlane dodire?" · "Dodiri koje poslužitelj nije primio
  brišu se s ovog telefona." · **Odustani · Odbaci**; today it discards unasked).
- **Each player** (text to read that ends in its buttons, R3's exception; ≥ 56 pt head): the name (16), the RSVP in words
  ("Dolazi" / "Ne dolazi: bolest" / "Bez odgovora"), "nije na popisu", "Gost · U13", the 🩺 dot **with its word**
  ("vrijedi", "uskoro istječe", "istekla", "nema"; grey and wordless where the role may not see it, as today), the status
  in its tone with its word ("✓ Prisutan" / "Kasni" / "Ispričan: bolest" / "✗ Odsutan" / "Predloženo: ispričan" /
  "Nije označeno", " · nije poslano"); then **✓ Tu · Kasni · Ispričan · ✗ Nema** as four `Choice`-sized buttons in one row,
  each ≥ 50 pt high and ≥ 10 pt apart, the chosen one filled with its word (in two rows of two where the row is narrower
  than four labels fit: a 320 pt phone, Veća); `attendance-player-<m>-<status>` kept. **One tap each, as today.** (Task 51
  measured it: "✗ Nema" and "Ispričan" are 61 pt at 16 pt, "Excused" 64, so four buttons with the block's padding need about
  400 pt; every phone, 393 pt too, shows two rows of two -- ✓ Tu · Kasni over Ispričan · ✗ Nema --, the wide window's 600 pt
  column one row of four. `utils/sheetView.ts` `statusColumns` decides it from the width and the Size step.)
- **Ispričan**: the reason field under the player as today (a 50 pt field, prefilled from "Ne dolazim"), **Spremi**
  50 pt beside it.
- **✓ Svi prisutni (14)** — **the bottom button** (50 pt, at the thumb; today a 38.8 pt button at the top of the scroll),
  while anyone is unmarked; it marks the unmarked present and the "Ne dolazim" ones excused with their reason, as today
  (`attendance-all` kept).
- **＋ Gost iz druge grupe** a row → **its page**: the search (autofocused, typed, ≥ 2 characters), **Traži**, the hits as
  rows (a tap adds the guest as present and goes back), "Nije pronađen nijedan igrač." / the offline line (today a 28.8 pt
  link opening a form inside the list).
- **Treneri na treningu**: each coach a switch row (56 pt, "Prisutan" / "Nije označen" in words; today a ☐ 40 pt), a team
  manager "· voditelj ekipe"; **Ostali treneri kluba (3)** a row that shows them (today a 28.8 pt link).
- **Više**: **Promjene evidencije (n)** → its page (today's change log: "Luka: Odsutan → Ispričan · Ana · 16.11. 18:40 ·
  ispravak"); "Prvi put spremljeno: 16.11. 17:42" as its line.
- **Što je ovo?**: today's foot (`attendance.foot`), the guest's and the coaches' hints.

**Dolasci** (`screens/KlubAttendanceScreen`, ☰ › Dolasci, `/klub/evidencija`): ‹ Natrag, "Dolasci", the club bar.
- **The answer**: "Nije poslano: 2 evidencije" (in its tone) while any waits, else "Zadnjih 7 dana: 4 termina".
- **Nije poslano**: each waiting sheet a row ("Trening U11 · pon 16.11." · "Nije poslano: 3" / "Šaljem…" / the refusal) →
  the sheet; a refused one's **Odbaci** on the sheet's page, asking (today a red word that discards unasked); **Pošalji
  sada** the bottom button while any waits.
- **Zadnjih 7 dana**: each held occurrence a row ("⚽ Trening U11" · "pon 16.11. · 17:00–18:30 · U11"; the value "12 od 14"
  / "nije uzeta" in its tone with its word, "samo čitanje", "nije poslano") → the sheet (`klub-attendance-sheet-<e>-<d>`
  kept).
- **Više › Brojke dolazaka** → its page (the week's numbers are paperwork): **Ovaj mjesec · Sezona** a `Segment`, **Grupa:
  Sve grupe** a row → Koja grupa?, `Facts` per group ("U11 · 18 od 20 · 90 % · ispričan: 1 (8 termina)") and per kind,
  each player a row ("Horvat Luka" · "7 od 8 · 88 %") → the member, the coaches' lines ("Ana Horvat: 12 termina · 18 h").
- **Što je ovo?**: today's foot (`attendance.listFoot`).

### The coach on the field, counted (tasks 50, 51, 56)

Taps from the tab bar's Danas (the "Klub" mode's first tab, where the app opens for a coach) or from where it says,
before → after. A scroll is not a tap.

| to … | today | after |
|---|---|---|
| **mark the whole group present** | 2 (the 📋 chip, 27.6 pt; ✓ Svi prisutni, 38.8 pt at the top) | **2** (the Evidencija tile, 76 pt; ✓ Svi prisutni, the 50 pt bottom button) |
| **mark one child absent** | 2 + a scroll (the chip; ✗ Nema, 37.6 pt, 6 apart) | **2** + a scroll (the tile; ✗ Nema, ≥ 50 pt, ≥ 10 apart) |
| the whole group, then one absent | 3 | **3** |
| one late, or one excused | 2 | **2** |
| an excused player's reason | 4 + typing (chip, Ispričan, the field, Spremi) | **4** + typing |
| send the unsent taps now | 2 (the chip, Pošalji sada 38.8) | **2** (the tile, Pošalji sada 50) |
| the sheet through ☰ › Dolasci | 3 (☰, Dolasci tile, the sheet's card) | **3** (☰, Dolasci row, the sheet's row) |
| a guest from another group | 3 + typing (the link, Traži, the hit) | **3** + typing (the row, Traži, the hit) |
| a coach present | 1 (☐ 40 pt) | **1** (the switch row, 56 pt) |
| open today's occurrence (the RSVP list) | 1 (the card) | **1** (the row) |
| ＋ Novi termin | 1 + a scroll | **1** + a scroll (the row after the week) |
| a group's roster from Danas | 1 (Moje grupe' line, 31 pt) | 1 + a scroll (Više › the group's row, 56 pt), or 2 from the Grupe tab |
| **a quick announcement to my group** (one group, parents) | 6 + typing (Poruke, Obavijesti 31.6, ＋ Nova obavijest 42, Naslov, Tekst, Pošalji) | **5** + typing (Poruke, Obavijesti 44, ＋ Nova obavijest 50, Naslov autofocused, Tekst, Pošalji 50 above the keyboard) |
| a quick message to my group's chat | 4 + typing (Poruke, the group's row, the input 38, ↑ 40) | **4** + typing (Poruke, the row 56, the input 50, ↑ 44) |
| cancel today's training (rain) | 4 (the card, Otkaži termin 38.8, Kiša 31.6, Otkaži i obavijesti 38.8; no question) | **4** (the row, Više › Otkaži termin, Kiša, the question's Otkaži i obavijesti) |

**No field task gets slower**, and none needs the top of the screen: the sheet's main action is at the bottom, the status
buttons where the thumb scrolls, the Evidencija tile the first thing under the answer. Three things stay one tap away but
move a little: the group's roster (Više on Danas, or the Grupe tab), Uredi termin (the event's Više), and changing an
announcement's audience (its own question, §2 "Announcements").

### Grupe, the roster, the member, Članovi (task 52)

**Grupe** (`screens/GroupsTabScreen`, `components/GroupsList`; also ☰ › Popis grupe): "Sezona 2026./2027." as the heading;
each group a `Row` ("U11" · "Nogomet · godište 2015. · Igralište" · "Ana Horvat (glavni trener)"; "Članova: 14" its value;
"neaktivna" in words where today only the opacity says so) → the roster. Empty and failed states as today's words with a
Pokušajte ponovno row.

**The roster** (`screens/RosterScreen`): the answer: the group, its facts; **Sljedeći termin** · "Sub 10:00 · Utakmica" a
tile (when the API sends one) → Termin; **Razgovor grupe (3)** and **Razgovor roditelja** as rows (`components/ChatLinks`;
today 38 pt buttons 8 apart) → Poruke; the board's **Upozorenja registra trenera (2)** a row → its page (the lines as
today, B only: `my.CanSee`; task 52: the API sends them to the president and the secretary, and the row reads "Upozorenja
registra trenera: 2", one form for every number).
- **Each member a `Row`** ("Luka Horvat" · "2015. godište · 11 god." where the API sends it); the three status dots stay as
  a picture **and the row's second line says what needs attention in words** ("🩺 istekla · 💶 duguje"; "sve u redu" when
  nothing does; nothing for what the role does not get) → the member. VoiceOver reads all three with their own words (the
  RSVP's label says "dolazi / ne dolazi / bez odgovora", not the fee's words it reads today: §7.1, found 3).
- **Više**: **Razgovor roditelja grupe** a switch row (PR, SE, the group's coaches, as the API decides; turning it off asks
  on the page: "Zatvoriti razgovor roditelja?" · its line · **Odustani · Zatvori**; today it closes at once); "Članova u
  grupi: 14".
- **Što je ovo?**: the legend in words ("Oznake uz člana: dolazak na sljedeći termin, liječnička svjedodžba, članarina.
  Zeleno je u redu, narančasto traži pažnju, crveno nije u redu, sivo se ne prikazuje.").
- Pull to refresh stays (it is the medical icons' one re-read: a logged look); a failure says so with a row.

**The member** (`screens/MemberScreen`, "Klub"): the answer: the name, "Članski broj 12 · bivši član"; `Facts` for each
field the API sent (Kategorija, Datum rođenja, Spol, OIB, Adresa, Datum pristupanja, Prestanak, Račun u aplikaciji,
Napomena), as today: **a line shows only when its field arrived**.
- Rows: **Poruka igraču i roditeljima** (a current member; the API decides who may) → the conversation; **Članarine** ·
  the state in its word ("u redu" / "duguje" / "Saldo: 45,00 €") → **its page** (`components/MemberFeesBlock`: the card,
  the ledger lines, **Naplati gotovinu** its bottom button for TR and PR, as today's `View`); **Dolasci** · "Ovaj mjesec:
  7 od 8" → its page (`components/AttendanceBlock`; PR, SE, C, TM as today); **Liječnička svjedodžba** → **its page**, the
  row being today's "Prikaži" (one logged look per opening, PR, SE, C as today; `components/MedicalBlock`'s staff variant,
  rebuilt in task 59; task 52 keeps what the page read on the member's page, so ‹ Natrag and the row again show it without a
  second look while the member's page stays open, as the open block stayed open before); **Nazovi: 091 234 5678** and **Pošalji e-poštu** per contact (56 pt rows; today 29 pt links with no
  gap).
- **Više**: **Grupe** (`Facts`), **Povijest grupa** (PR, SE).
- **Što je ovo?**: "Podatke člana uređujete u konzoli.", "Iznose vide blagajnik i predsjednik.", the console hint of the
  fees card.

**Članovi** (`screens/MemberSearchScreen`, B): the search field (50 pt, typed), "Sadašnjih članova: 214" / "Pronađeno: 3"
as the answer's line, each member a row → the member.

### The event form and Moj profil trenera (task 53)

**Novi termin / Promjena termina** (`screens/KlubEventFormScreen`), one question per screen (§6, 12):
1. **Koja grupa?** — the groups I may write as `Choice` buttons (several may be picked: chosen rows, **Dalje**); **the only
   group is preselected** and the step skipped (today none is preselected, even when only one is offered).
2. **Koji dan?** — `DateStep` (‹ − 1 dan · + 1 dan ›, "Danas" / "Sutra" / the date in words; starting tomorrow, as
   today's prefill) and a row **Drugi dan…** → typed dd.mm.gggg (the parsing as today, but in the app's language: §7.1,
   found 3).
3. **U koliko sati?** — **Početak** and **Završetak** as two `TimeStep`s (± 15 min, starting 17:00 and 18:30 as today);
   "Završava drugi dan (kamp, turnir)" a row → a DateStep.
4. **Gdje?** — the club's places as `Choice` buttons and **Drugo mjesto** → typed.
5. **The summary page** with **Spremi termin** at the bottom: the answers as rows (each opens its step), and rows for what
   has a default: **Vrsta** · "Trening" (→ six `Choice` buttons), **Naziv** · "Prazno = vrsta i grupa", **Protivnik** (a
   match), **Okupljanje** · "Bez" (→ Bez · 15 · 30 · 45 · 60 min), **Napomena**, **Ponavlja se** · "Ne" (→ the weekdays as
   switch rows and **Do (zadnji dan)** a DateStep), **Pitaj tko dolazi** · "Da · rok 2 h prije · razlog ne treba" (→ its
   switch rows and Choice buttons). The validation sentences sit right above the bottom button (today at the top, out of
   sight).
- A series' edit asks **Što mijenjate?** first (Samo ovaj termin · Ovaj i sljedeći · Svi termini), and "Samo ovaj" keeps
  only the time, place and note editable, as today; changing the scope after editing asks on the page before it resets
  them (today it resets unasked).
- Leaving with answers asks on the page ("Odbaciti termin?" · **Odustani · Odbaci**; today lost unasked); after "Termin se
  ne može učitati." the form does not offer Spremi (today it does, and would overwrite the event with the defaults).
- **Spremljeno** as today (the told count; the clash card "⚠️ Preklapa se s drugim terminom na istom mjestu" with its
  lines), **Gotovo** at the bottom and **Promijeni vrijeme ili mjesto** a row that goes back to the summary (today the
  clash page says to change it but offers no way back).

Taps for a weekly-style training tomorrow 17:00–18:30 at the usual pitch, one group (§6, 12): today 4 (＋ Novi termin, the
group chip, the place chip, Spremi termin + a scroll); after **3** (＋ Novi termin, the place, Spremi termin; the group
preselected). Another day and time: today 3 field taps and about 43 keystrokes; after a few − / + taps and no typing.

*Built (task 53):* the count above decides the walk: **a new event walks only the questions with no answer yet**, Koja grupa?
(skipped with the only group) and Gdje?, then the summary; Koji dan? and U koliko sati? carry today's prefill (tomorrow,
17:00–18:30) and open from the summary's rows (Dan, Vrijeme), as do the rest. Walking all four would be 5 taps. "Ponavlja se"
is a switch row on the summary (weekly stays one tap), its days and Do behind a "Dani i zadnji dan" row; "Pitaj tko dolazi"
likewise with "Rok i razlog". Spremljeno's "Promijeni vrijeme ili mjesto" edits the event just saved.

**Moj profil trenera** (`screens/KlubCoachProfileScreen`, C, TM): the answer: the name, "U11, U13"; `Facts` for the 13
fields; **Upozorenja (2)** a row → its page (or "Nema upozorenja." as a line); **Moji prijedlozi (1)** a row → its page;
**Predložite izmjenu** the bottom button (`my.CanPropose`) → one question per screen: **Što mijenjate?** (the fields as rows
showing today's value; each opens its own question: a `Stepper` for Razina 1–5 and Razina mentora 3–5 and the hours, a
switch row for Registar, Pedagoške and Ugovor, a `DateStep` for the dates, typed for Broj u Registru, Mentor, Licencija)
→ **Pošalji prijedlog** at the bottom, sending only the changed fields as today. Its failure in its danger tone (today in
the success green). **Što je ovo?**: "Upozorenja ništa ne priječu; …".

### Poruke (tasks 54 and 55)

**The list** (`screens/MessagesScreen`, both modes): the title and ✏️ ❓ 🔔; the club bar in "Klub".
- **Razgovori · Obavijesti (2) · Ankete (1)** a `Segment` (44 pt), the counts in it as today (§7.1, found 3: today the three
  stack as full-width pills, the row's style has no `flexDirection`).
- "Moje" with several clubs: **Klub: Svi klubovi** a row → **Koji klub?** (`Choice`; today 31.6 pt chips whose choice only
  the fill shows).
- Razgovori: each conversation a `Row` (56 pt; the kind's glyph or the initial; "U11", "U11 · roditelji", "Stožer",
  "Uprava", "Luka Horvat i roditelji"; "🔕 utišan" and "🔒 samo čitanje" in words; "Vi: …" / "Ana: …" / "📷 Fotografija" /
  "📊 pitanje" as its second line, the time as its value, the unread count as a badge with its words for VoiceOver, the
  title bold while unread). Empty "Još nema razgovora. Razgovori grupe otvaraju se sami čim je dijete u grupi.", a failed
  read a row with Pokušajte ponovno (today no retry).
- Obavijesti: the rows (`components/AnnouncementRows` rebuilt as `Row`s: "❗ Važno", "📎", "ispravljeno", "povučeno",
  "otvorilo 12/14" on mine, "Novo" in words for unread); **＋ Nova obavijest** the segment's bottom button for writers
  (Klub mode, PR, SE, C, TM: today's `mayAnnounce`).
- Ankete: "Anketa: savjetodavno, nije odluka kluba" as the segment's notice line; the rows (`components/PollRows`: "čeka
  vaš odgovor" in words, "odgovorili ste", "zatvorena", "odgovorilo 9 od 14" on mine); **＋ Nova anketa** its bottom button
  for the same writers. Both segments get a loading and a failure state (today a failure looks like "Nema anketa.").

**A conversation** (an inner level of Poruke, as today): ‹ Natrag, its title, **ⓘ O razgovoru** a 44 pt round button.
- Bubbles are text to read (R3's exception); **a tap on a bubble opens the message's page** (today a tap does nothing and
  every action needs a 350 ms long press, which the web hardly has); the long press stays a shortcut (R13). The bubble's
  sender (15), the time (13), "✓ Poslano" / "✓✓ Pročitano" in a direct chat, the reply's quote, the photos (a tap opens
  the photo viewer), the reactions as text ("👍 3 · ❤️ 1", "i vi" when one is mine).
- **The message's page** (an inner level): the message as its answer; **Reakcija** → the eight as `Choice` buttons (one per
  person; mine marked in words); **Odgovori**, **Kopiraj**, **Zatvori anketu** (mine, open; asking on the page as today's
  alert), **Prijavi poruku** → **Zašto prijavljujete poruku?** (Vrijeđanje ili zlostavljanje · Neprimjeren sadržaj · Traži
  kontakt ili susret · Nešto drugo as `Choice` buttons; then the question on the page: "Prijaviti poruku?" · "Prijava ide
  osobi za zaštitu djece u klubu i predsjedniku. Poruka je sačuvana i ako je pošiljatelj obriše." · **Odustani ·
  Prijavi**: today a reason's tap sends at once), **Obriši za mene**, **Obriši za sve** (mine, < 24 h; the minors'
  90-day sentence as today) — each delete asking on the page with today's words. Who sees each action: exactly today's
  `canReply`, `canCopy`, `canReport`, `canDeleteForEveryone`, `my.WriteCode`.
- **A poll in the chat**: each option a `Row` in its chosen state (56 pt; today 34 pt, 6 apart), the count and the voters'
  names as its second line; a tap votes, a second tap on my single choice takes it back, as today (a chat poll's vote can
  be changed, so it does not ask); "Anketa: savjetodavno, nije odluka kluba" on it; offered only while the conversation
  may be written (today the options stay tappable in a read-only one and the API refuses).
- **Starije poruke** a row on top; "Danas" / "Jučer" day lines at 13 pt; the system lines in words (today raw keys: §7.1,
  found 3); "Ana piše…" goes after 4 s (today it stays).
- **The composer**: **＋ Dodaj** and **↑ Pošalji** as 44 pt round buttons (today 40 pt, 8 pt from the field), the field
  ≥ 50 pt; the reply bar's ✕ and a staged photo's ✕ 44 pt; the photo-consent notice (rule 6) word for word; **leaving
  with a draft asks on the page** ("Odbaciti poruku?"; today Natrag loses it unasked; a restart still waits for it).
  The attach sheet (Kamera · Galerija · Anketa) becomes a page of three rows.
- The read-only notice (`chat-readonly`, the API's sentence) replaces the composer, as today.

*Built (task 54):* the list, a conversation, the message's page and the composer as drawn above; O razgovoru, Nova poruka, the
poll form, the photo viewer and the Obavijesti / Ankete segments are task 55's (their ＋ buttons stay in the segments until then).
**Zatvori anketu lives on the message's page only** (the poll's own 27.6 pt button inside the bubble went: one home, a tap more
for a rare act). **What the report's alert said with its OK** ("Poruka je prijavljena" and who receives it) **is a line on the
thread** (`chat-reported`, in the success tone, a tap takes it away): the report is 4 taps, as before, with no hold. **Odgovori
and Kopiraj act at once** and return to the thread; **a reaction's Choice** sends and returns at once (one tap, as the sheet's
picker). ✏️ switches the list to Razgovori as it opens Nova poruka, so ‹ Natrag from a new conversation lands there. The draft
lives in the thread (so leaving can ask); a push that opens another conversation starts it empty (it carried over into the other
conversation before). "… piše" goes by one one-shot timer while Poruke is on top (`utils/__tests__/coveredScreens.test.ts`). The
pages of this step have no lead text or hint of their own (the long press's hint was VoiceOver's), so they have no Što je ovo?.

**O razgovoru** (task 55): the answer (the title, the club); the roster hint and the minors' card as text; **U razgovoru:
12** → the members as rows ("Ana Horvat · mama · Luka", "🔒 dodan sam" in words), each other member's **Ukloni** on the
member's own page asking on the page (today a 23 pt ✕); **Dodajte osobe** a row → its page (the people as chosen rows,
**Dodaj odabrane** at the bottom asking: "Dodati 3 osobe? Uz maloljetnog igrača dolaze i njegovi roditelji."; today it
adds at once); **Utišaj razgovor** a switch row; **Naziv razgovora** a row → typed, **Spremi** at the bottom (only
`my.CanManage`); **Izađi iz razgovora** and **Obriši razgovor kod mene** rows asking on the page (today's alerts' words).

**Nova poruka** (task 55): the API's people (`chat.people`) as rows with why ("trener · U11", "roditelj · Luka"), the search
(50 pt), **Klub** a row with several clubs; staff **Nova poruka · Novi razgovor** a `Segment`; the three-way offer for a
minor (117806) asking on the page with today's words and **Odustani · Poruka igraču i roditeljima**; for a minor who taps
a staff member (today a dead end), the same page offering the conversation with their parents where the API offers it, or
the API's sentence (§7.1, found 2). Novi razgovor: **Naziv** (typed) → the people (chosen rows) → **Otvori** at the bottom.

**Nova anketa u razgovoru** (task 55, `PollForm`), one question per screen: Pitanje (typed) → Odgovori (2–10 rows, ＋
Dodaj odgovor a row, Ukloni on each asking nothing: a draft line) → Jedan ili više odgovora (`Segment`) → Kada se zatvara
(Ručno · Za 1 sat · Za 1 dan · Za 3 dana · Za tjedan dana as `Choice`) → **Pošalji** at the bottom; why it cannot be sent
written above the button (today "Pošalji" is greyed with no word).

**The photo viewer** (task 55): **‹ prethodna · sljedeća ›** as 44 pt buttons (today swipe only), ✕ 44 pt, "2 / 5",
the caption; a photo that fails says so.

*Built (task 55):* as drawn above, with these choices. **O razgovoru** has no avatar (72 pt, decoration: the title is said in
words) and every member's row opens the member's page (a name and why; Ukloni at the bottom only where the old ✕ was), so the list
is one kind of row; the roster's rule, the minors' card, "Razgovor je zatvoren …" and rule 2's 🔒 hint stay on the pages as text (§4:
the rules' words); the mute hint is the switch row's line; **Dodajte osobe shows to `CanManage` also when nobody is left to add**
(its page says so; the old section hid itself, and a failed read of the people was silent: now a retry row), and its people are read
when its page opens (they were read when O razgovoru opened). **Nova poruka**: rules 1 and 4's hint stays on the page as text; Novi
razgovor's name is its first page with the Segment above it, Dalje → the people; **a minor's tap on staff**: the API offers a
minor nothing new (`chat.forMember` is staff's), so "where the API offers it" is a player conversation with that person already
on the minor's list (each of that club's read once on the tap), else the API's 117806 sentence on the page with Natrag (that
sentence speaks to an adult: `ORDERTODO.md` §56). **The poll form**: the first two fields take the keyboard by themselves and
Return goes from one answer to the next; the answers are `chat-poll-answer-<i>` (the thread's poll rows had `chat-poll-option-<option>`
already: one script fill hit a bubble); the thread's Back on the form's first level is handed to the form (`pollBackRef`) so the
swipe and Esc ask "Odbaciti anketu?" with the thread still under it. **The segments**: the rows are `Row`s ("❗ Važno" in the danger
tone with "Novo" under it while unopened, "čeka vaš odgovor"); a withdrawn announcement and a closed poll are no longer dimmed
(their words say it, and a dimmed Row takes no tap). On the web the chat's photos do not load (react-native-web sends no
`Authorization` header with an image: the thumbnails were blank before this step too), so the viewer shows "Fotografija se nije
učitala." there.

### Announcements (task 56)

**Obavijest** (`screens/AnnouncementScreen`): the answer: "❗" and the title, "NK Primjer · Ana Horvat, trener · 13.11.
14:05"; "✎ Ispravljeno 14.11." and "Obavijest je povukao/la …" in their tone; the body (text to read, now following
Veličina: today an inline 16 pt); the files as rows (📎 name ↗; 42 pt today); `Facts` "Za: U11 · Roditelji i pratnja",
"Dobili ste je kao: roditelj (Luka)".
- **Više**: **Prije ispravka (1)** → its page; **Tko je pročitao** · "Otvorilo 12 od 14" → its page (the rows as today,
  never a contact; `my.CanSeeSeen`); **Ispravi** → the correction (title and text, one page, **Spremi ispravak** at the
  bottom); **Povuci obavijest** → its page: the hint, **Razlog (nije obavezno)** typed, **Odustani · Povuci obavijest**
  (today an inline panel with no cancel). Author, PR, SE only (`my.CanManage`), as today.
- Opening it still counts as seen, once, as today.

**Obavijesti kluba** (☰, `screens/KlubAnnouncementsScreen`, PR SE C TM): the rows, **＋ Nova obavijest** the bottom button
(`access.CanWrite`), "Klub je u pripremi: …" as the answer's line otherwise; the club bar (today none).

**Nova obavijest** (`screens/KlubAnnouncementFormScreen`): **one question, the message**: **Naslov** (typed, autofocused)
and **Tekst** (typed) on one page (one question with two fields, as an address is one), **Pošalji** the bottom button
above the keyboard (off with the reason above it while the title or the text is missing, as today's `blocked`).
- **Kome** a row with the audience prefilled as today (a coach's only group preselected; Roditelji i pratnja on) and the
  live preview as its value ("U11 · roditelji · 14 osoba") → **Kome?**: **Cijeli klub · Sekcije · Grupe** a `Segment` where
  the API offers more than one scope, the sections or groups as chosen rows, the four audiences as switch rows with their
  hints (Uprava only with `MayBoard`), the preview's two lines, **Gotovo** at the bottom.
- **Više**: **Slike (0 od 5)** → its page (Odaberite slike, each picked picture a row with **Ukloni**; today one 12 pt
  "remove all" text); **Važno** a switch row (its hint as the second line); "PDF-ove dodajete u konzoli." in Što je ovo?.
- The correction (an id) is the same page with Naslov and Tekst only and **Spremi ispravak**, never silent (as today).

*Built (task 56):* as drawn above, with these choices. **Obavijest**'s answer is the title (with ❗) and "NK Primjer · author, role ·
when" as its line; the withdrawn line is in the danger tone, the corrected one in the warning tone; Tko je pročitao's page has "Otvorilo
12 od 14" as its answer and "E-poštom poslano: n" as its line (the old one-line sentence split), each person a card (✓ / ○ and the name,
the kinds and relation, "Otvoreno …" in the good tone or the mail's state), and a failed read of the list is a retry row (it was
silent); **Ispravi and Povuci obavijest show for `my.CanManage` exactly as the old card did** (the API answers 0 once an announcement is
withdrawn, so a withdrawn one has neither); the withdraw's failure stays on its page (it was an alert). **Obavijesti kluba**'s answer is
"Obavijesti: n" (the API's total; still at most 100 rows). **Nova obavijest**: the fields show at once for a new announcement (the
keyboard comes up while the options load); Naslov takes the keyboard by `autoFocus` and once more from the form's mount effect, because on
the web App's "a push dismisses the keyboard" blurred it; Return goes from Naslov to Tekst; the Kome row's value keeps the count and its
word together ("14 osoba"); Kome?'s groups show "Članova: 12" (the options' count), and the audience's hint is Kome?'s Što je ovo?;
Slike's page has **Odaberite slike** at the bottom (off at five, with "Najviše 5 slika.") and each picture a row with its thumbnail and
"Ukloni" (one tap, a draft's line, unasked); **leaving asks also with a picture picked** (a correction asks only when its texts
changed); the correction's note ("Ispravak se ne skriva: …") stays on its page as text (it says what the save does). The demo
`trener1@` coaches U9 and U11, so for him a group is picked in Kome? (8 taps, 7 before: the audience's own question); with one group
(U9 taken off on a throwaway database, as task 53 counted) the quick announcement is 5.

### Glas kluba: Anketa, Ankete, Nova anketa, Odluke, Odluka (task 57)

**Anketa** (`screens/PollScreen`), one question per screen:
- **The notice stays on top, word for word** ("Anketa: savjetodavno, nije odluka kluba" and "Odgovori pomažu upravi i
  trenerima, ali ne odlučuju: odluke donose tijela kluba.").
- **The question** as the answer, "NK Primjer · Ana Horvat, trener · 13.11." and "anonimno · jedan odgovor · rezultati
  nakon odgovora" as its line, "Pitani ste kao: roditelj (Luka)"; the options as `Choice` buttons (one answer) or chosen
  rows (several), each ≥ 56 pt (today 32 pt, 6 apart); **Pošaljite odgovor** the bottom button.
- **Casting it asks on its own page** (the answer is final, "jedan odgovor po korisničkom računu"): "Poslati odgovor?" ·
  the chosen answer(s) · "Odgovor se šalje jednom i ne može se promijeniti. Odgovarate u svoje ime (ne za svako dijete
  posebno)." · **Odustani · Pošalji odgovor** (today a 12 pt sentence and "Da, pošaljite" with no Odustani).
- Answered: "Odgovorili ste 13.11. 18:05: Subota" as the answer; "Anketa je zatvorena: …" and the other refusals as the
  page's notice.
- **Rezultati** a row → its page (or the hidden line "Rezultati se vide kad se anketa zatvori."), each option's count and
  percent with its bar, the notice again; **Tko je što odabrao (9)** a row → its page (a named poll's manager only, as
  today); the anonymous poll's sentence.
- **Više**: **Zatvorite anketu** (the author, PR, SE; open) asking on the page ("Zatvoriti anketu?" · "Odgovori se više ne
  primaju, a rezultate vide svi koje ste pitali." · **Odustani · Zatvori anketu**; today unasked and final); **Ova anketa je
  savjetovala odluku kluba** → Odluke.

**Ankete** (☰, PR SE C TM): the notice; the rows; **＋ Nova anketa** the bottom button (`access.CanAsk`).

**Nova anketa** (`screens/KlubPollFormScreen`), one question per screen: **Pitanje** (typed) → **Odgovori** (2–10, as in
the chat's) → **Kome?** (the scope where offered, the groups, the audience switch rows; a coach's only group preselected
as today) → **Kako?** (Jedan ili više odgovora; Anonimna anketa; Kada se vide rezultati; Koliko dugo je otvorena: 1 · 3 · 7
· 14 · 30 d. as `Choice`) → the summary with the preview ("Anketu će dobiti 23 osobe (svatko jednom)", "Pratnja ne dobiva
ankete: izostavljeno 2.") and **Postavite anketu** at the bottom; the reason it cannot be sent above the button.

**Odluke kluba** (`screens/DecisionsScreen`, "Moje" ☰ › Više and "Klub" ☰ › Više): the lead in Što je ovo?; **Klub: Svi
klubovi** a row with several clubs; each decision a row ("1/2026 · Članarina za sezonu" · "Upravni odbor · 12.11.2026 ·
zamijenjena odlukom 2/2026 · 📎 1"). **Odluka** (`screens/DecisionScreen`): **read only, as today** — no vote and no edit in
the app (a decision is never edited; a correction is a new decision, entered in the console); the replaced banner a row →
the newer one; "ispravlja odluku 1/2026" a row; the text (following Veličina); the files as rows; **Savjetodavna anketa** a
row → Anketa; the footnote in Što je ovo?.

*Built (task 57):* as drawn above, with these choices. The notice is one block, `components/PollNotice`, on Anketa's top (both
sentences) and on each of its pages (the answer's question, Rezultati, Tko je što odabrao, closing), on Nova anketa's first step and
summary, and as Ankete' answer line. Answered, the page shows "Vaš odgovor" with "Odgovorili ste …" in the good tone under the
question (the question stays the answer). Pošaljite odgovor is off with "Odaberite jedan odgovor" above it until an option is
picked. Ankete got the club bar (as Obavijesti kluba in task 56). On Nova anketa's summary each answer is a row that reopens its
step, whose button is then **Gotovo** (back to the summary); Kako? holds its four answers on one page (two switch rows, a Segment,
the days as half Choices), as drawn. "Klub" ☰ › Odluke is `{ screen: 'decisions', activeClub: true }` (so `/klub/odluke` is its
address again) and draws the club bar. A link on Odluka that the API marks not `Visible` is a card with "Tu odluku vidi samo
uprava.", the advising poll one with "Niste bili pitani u toj anketi, pa je ne možete otvoriti." (the old disabled lines said
nothing). The answer's tap count from Početna stays 4.

### Članarine, Uplatnica, Privole (task 58)

**Članarine i uplate** (`screens/FeesScreen`): each member a row ("Luka Horvat" · "NK Primjer · vi ste platitelj"; the value
"Otvoreno: 45,00 €" / "Sve je podmireno." in its tone) → the member's page. **The member's page**: the answer "Ukupno za
platiti: 45,00 €" with "duguje dugo: 30,00 €" in its tone and word; **each open charge a row** ("Članarina studeni 2026" ·
"dospjelo 15.11." in its tone; the amount left as its value) → **Uplatnica** where the charge has a reference (today's
"Plati", 40 pt), or its **Podaci za uplatu** page where it has none; **Više**: **Ostala terećenja**, **Uplate** (each cash
payment's **Potvrda o uplati (PDF)** a row), **Kartica (12)** → its page. The pay box's data (Primatelj, IBAN, Model i poziv
na broj, Iznos) move onto the slip and the pay-data page, each value a row with **Kopiraj** (today on the member's page only
selectable by a long press).

**Uplatnica** (`screens/SlipScreen`): the answer "45,00 €" (32) with "Rok plaćanja: 15.12.2026"; the dead slip's state as the
answer in its words ("Plaćeno", "Otkazano", …); **the barcode** as today (black on white, a picture); **Podaci za plaćanje**:
each of the five a row (the label, the value, "Kopiraj" / "Kopirano" as its value; the whole row copies; today a 32 pt
button); "Šifra namjene: OTHR" a line; **Podijeli PDF** the bottom button; **Više › Podijeli sliku barkoda**; the footnote
and the barcode's hint in Što je ovo?. Taps: from Početna's Za platiti tile, the charge, Kopiraj: **3**, as today (the row,
Plati, Kopiraj).

**Privole** (`screens/ConsentsScreen`): the members as rows ("Nedostaje odgovora: 2" in its tone); **a member's page**:
- **Čeka vaš odgovor** (`CanSign` and something missing): one question per purpose — the purpose's text (text to read),
  **Pristajem · Ne pristajem** as `Choice` buttons (the notice and the rules: **Potvrđujem**; required, as today's " *"),
  then the next; the last step **Spremite odgovore** (it records every answer as today: one row each, "ne" where I chose
  Ne). Today one card of switches where an unanswered optional purpose is silently saved as "ne".
- **Sve privole**: each purpose a switch row ("da, od 12.11.2026 · Ana" as its second line; optional ones only, `CanSign`;
  each change a new row, sent at once, as today); its text → its page (today "Pročitajte tekst", a 22 pt link).
- **Više**: **Povijest (8)** → its page; **Pravila kluba ↗**.
- **Što je ovo?**: the lead, "Do 18. godine privole za vas potpisuje roditelj ili skrbnik.", the draft note.

*Built (task 58):* as drawn above, with these choices. **The footnotes "Novac ide izravno na račun kluba …" stay on Članarine's list
and on the Uplatnica** (§4 and §7.3 keep money words where they show; §2 had put the slip's in Što je ovo?); the barcode's hint and the
list's lead are in Što je ovo?. The screen's title is "Članarine i uplate", as its Izbornik row. The member's page has its name and club as
the answer's line and "Klub još nije upisao račun: pitajte blagajnika." as a line when the club has no account; Ostala terećenja, Uplate
and Kartica are rows with their count as the value, each opening a level. A copy row (`components/CopyRow`) has the label as its title,
"Kopiraj" / "Kopirano" as its value and the value itself, at the body size, under them (an IBAN or a description is long). The slip's head
(the club, the member, the charge, "Već plaćeno") is a card under the answer. **Privole**: a purpose's text, in Sve privole, cannot be
behind its switch row (the whole row flips it), so the texts are under **Više › Tekstovi privola** (a row each → its page); the notice's
and the rules' rows (no switch) and every row of a reader without `CanSign` open the text page directly. The first question is on the
member's page, under "Čeka vaš odgovor" (so two answers take 3 taps, as before); each next one, and **Spremite odgovore** with the answers
listed (Facts), are levels. The read-only reason stays a card on the page (and is in Što je ovo?).

### Moja djeca, Članstvo, Popis članova (task 59)

**Moja djeca** (`screens/ChildrenScreen`, its levels inner levels as today): **Dodaj dijete** the bottom button (today also
the header's "+": it goes); the received invitation a tile → its page (**Odbij · Prihvati**, Odbij asking on the page: today
unasked); each child a row ("Luka Horvat" · "vi ste mama · 9 g. · 4. 3. 2015.") → the child.
- **The child**: the answer (the name, "9 g. · 4. 3. 2015.", "Vi ste: mama (roditelj / skrbnik)"); the helper's note as its
  line for H; **per club** (`components/ChildOverview`): a tile "NK Primjer · U11" → its page with rows **Sljedeći
  termini**, **Dolasci** · "7 od 8 · 88 %", **Članarina** · "Otvoreno: 45,00 €" (P), **Liječnička svjedodžba** · "Vrijedi do
  1.9.2027" with its word (P; today a 24 pt row), **Privole** · "Bez odgovora: 1" (P); the next occurrences with Dolazim ·
  Ne dolazim as on Početna.
- **Odrasle osobe uz dijete (3)** → its page: each adult a row → the adult's page (**Postavi kao roditelja / skrbnika**,
  **Ukloni**, **Ukloni mene**, each asking on the page with today's alert words; today 28.8 pt links); **Pozivi koji čekaju**
  rows → **Povuci** asking; **Dodaj odraslu osobu** its bottom button (P, fewer than 6).
- **Vlastiti račun djeteta** a row → its page (from 16 the invitation; under 16 the reason).
- **Dodaj odraslu osobu**, one question per screen: E-pošta (typed) → Ime (typed, optional) → **Tko je djetetu?** (Choice) →
  **Razina** (roditelj / skrbnik · pratnja, preselected by the relation, with its hint) → **Za koju djecu** (chosen rows, this
  one preselected) → **Pošalji poziv**. Today five questions on one screen with "tata" preselected.
- **Dodaj dijete**, one question per screen: Ime i prezime → Datum rođenja (typed dd.mm.gggg, §6, 25) → **Ja sam** (Choice:
  mama · tata · skrbnik, none preselected: today "mama" is) → **Dodaj dijete**.
- **Što je ovo?**: "Nema obiteljskog računa: …", the adults' hint, **Kako: Dodajte dijete i pozovite drugu odraslu osobu**.

**Članstvo** (`screens/MembershipScreen`): the answer (the name, "članstvo vašeg djeteta · NK Primjer"); `Facts` for the
record as today (the OIB only "klub ga ima"); rows → pages: **Grupe**, **Dolasci** (`AttendanceBlock`), **Liječnička
svjedodžba** (`MedicalBlock`, the parent variant: the status in words, the exams, **Upiši datum pregleda** → Datum
pregleda (`DateStep`, or typed) → Vrijedi do (shorter only) → for a minor Privola predana (a switch row, on as today) →
**Spremi**; **Tko je gledao zdravstvene podatke** a row → its page; **Obriši** on the parent's own unconfirmed entry asking
as today), **Odrasle osobe**, **Tko plaća članarinu** (`Choice` on its page: a tap saves, as today), **Moji kontakt podaci**
(the five fields, **Spremite kontakt podatke**), **Ispravak podataka** (one question per screen: Što ispravljate? → the
value → Napomena → **Pošaljite ispravak tajniku**), **Moji zahtjevi (2)**, **Pristup roditelja** (a switch row; off when of
age asks on the page as today's alert), **Popis članova** (`CanSeeList`), **Istupanje iz kluba** → its page (Napomena,
**Zatražite istupanje iz kluba** asking on the page with today's words). A helper sees only what the API sends a helper
(name, club, groups, attendance), as today.

**MedicalBlock's staff variant** (on the Klub member's page, task 52's row): **Prikaži** is the row that opens it (one
logged look), the status in words, **Upiši pregled** → the same steps, **Potvrdi s papira** asking on the page ("Potvrditi
pregled s papira?"; today unasked), **Obriši** asking (as today).

**Popis članova**: the club as the answer, "Članova: 214" its line, each member a row with the category as its value; the
closed list's sentence as the answer.

*Built (task 59):* as drawn above, with these choices. **The club's page** (the child's tile → an inner level) starts with the next
occurrences as Početna draws them -- the first two a tile each with Dolazim · Ne dolazim in the child's own colour, a third a row to
Termin (it was three cards) -- so "Sljedeći termini" is the page's first part, not a row (a row would put a tap before every answer);
then **Dolasci** → its page (the overview's own month, season and kinds: no other read), **Članarina**, **Liječnička svjedodžba** with
its word and **Privole** as rows (a guardian's). Answering from the child's page takes the club's tile first (2 taps, it was 1);
Početna's tile stays 1. **Pozivi koji čekaju** and **Dodaj odraslu osobu** are on the adults' page (each invitation → its page, Povuci
its bottom button, then the question: 3 taps, it was 2). **Odbij** asks "Odbiti poziv?" and **Potvrdi s papira** "Potvrditi pregled s
papira?" (new words: they did not ask). **Dodaj dijete**: Ime and Prezime are one question (Prezime optional, as before); a Choice on Tko
je djetetu? and Razina goes on to the next step. **Ispravak podataka**: Što ispravljate? is chosen rows (several at once, as the form
sent them), then each chosen value, then Napomena. **Vrijedi do** is a DateStep from the exam day to the worked-out day (shorter only,
the API's range); left on the worked-out day it sends no FitUntil, as the empty field did. **The parent's certificate is read at once by
Članstvo** (as the block on that page was, once) so its row says the status; the page shows what was kept (its row is off while it
loads, a failure is a retry row: the page never reads a second time). The staff's closed "Prikaži" state went from the block (the row
has been the Prikaži since task 52). **Popis članova**: the members are lines in one card, not rows (a member opens nothing; they were no
target).

### Moji klubovi, Kod za povezivanje, Prijava kluba, the invitations (task 60)

**Moji klubovi** (`screens/ClubsScreen`): the lead in Što je ovo?; **each club with a role a tile that acts** ("NK
Primjer" · "Predsjednik · Trener · Zagreb", "✓ Odabran" in words on the active one, "U pripremi" / "Pauziran" / "Zatvoren"
in words; a tap switches to "Klub" as today, off with its reason where today it is silently off); **Klubovi vas i vaše
djece**: each membership a row → Članstvo; the club invitations (`ClubInvites`) as tiles → their page (§2 Početna); my
sign-up requests (`MySignupRequests`) as rows → each request's page (the status in words, the club's question with **Vaš
odgovor klubu** typed and **Pošaljite odgovor**, **Otvorite članstvo**, **Povucite zahtjev** asking on the page); **Više**:
**Imam kod za povezivanje**, **Pridruži se drugom klubu** → its page (the address or short name typed, **Otvorite obrazac za
upis** at the bottom), **Prijavite klub**.

**Kod za povezivanje** (`screens/ClaimScreen`), one question per screen: **the code** (typed 50 pt, or **Skenirajte QR kod**
on a phone; the address' code checked at once as today) → **Član iz pisma** as the answer (club, name, date of birth, "Već
ste povezani s ovim članom." / "S ovim su članom već povezane druge odrasle osobe…") → **Tko ste ovom članu?** (Choice: Ovo
je moje dijete · To sam ja; skipped when only one is possible) → **Ja sam** (mama · tata · skrbnik) → **Je li to isto
dijete?** (Da: Luka · Ne; only when the API offers a match) → **the question on the page**: "Povezati se s članom Luka
Horvat (NK Primjer)?" · "Kod vrijedi jednom; vezu može ukinuti tajnik kluba." · **Odustani · Poveži se** (today "Potvrdite"
ties at once, permanently) → the done page as today (Potvrdite privole, Otvorite članstvo, Imam još jedan kod).
**CodeScanner** follows Veličina for its words (today a static sheet) and its buttons are 44 pt.

**Prijava kluba** (`screens/ClubRequestScreen`), one question per screen: OIB kluba (typed, **Potraži**) → the found data as
the answer with **Točno** / rows to correct each field (typed) → **Pravni oblik** (Choice) → **U sustavu PDV-a?** (Ne · Da)
→ **Obveznik poreza na dobit?** (Ne · Da) → **Knjigovodstvo** (Jednostavno · Dvojno) → **Godina osnivanja** (typed) → the
live note of what it switches (as today) → **Vaša uloga** (Predsjednik · Blagajnik · Tajnik, none preselected: today
Predsjednik is) → the president's e-mail and name (not the president) → **Napomena** → **Pošalji zahtjev**. **Moji
zahtjevi** rows on the first screen (their status in words; "Otvori Moje klubove" a row on an approved one).

*Built (task 60):* as drawn above, with these choices. **Moji klubovi**: the invitation tiles first, then the club tiles (the label
"✓ Odabran" and the status in words, "Klub" when neither; the context the roles and the town), then Klubovi vas i vaše djece (each club's
name, its memberships as rows), then Moji zahtjevi za upis (rows); the reason the club tiles are off is ONE line above them (offline:
"Izvanmrežni način je uključen: klub se ne može promijeniti."; a closed club: "Zatvoreni klub ne otvara se u načinu „Klub”." -- new
words), not on each tile; "Drugi klubovi" went (Više). **The invitation's page** keeps the club's word preselected in Ja sam (as the
card did: §2 drew no preselection rule), Prihvatite is off with the old refusal as its reason, Odbijte asks with the old alert's words, and
after an answer the page shows the old sentence with Gotovo at the bottom (the card showed it in place: one tap more to leave). It is ONE
component (`components/ClubInvites` `ClubInvitePage`), an inner level of Početna, Moji klubovi and Moja djeca. **A sign-up request's
page**: the status in words with its day in its tone; Povucite zahtjev a danger row that asks (the bottom button is the answer or Otvorite
članstvo). **Kod za povezivanje**: Skenirajte QR kod is a row under the field (a phone only); a Choice goes on by itself, Dalje is for
coming back; the question's body is the guardian's / the member's old hint and then "Kod vrijedi jednom; vezu može ukinuti tajnik kluba."
(new). **Prijava kluba**: Moji zahtjevi are rows → each one's page (Otvori Moje klubove its bottom button on an approved one); the
data step's fields are rows → each typed on its page with Gotovo; the four tax questions keep their old preselection (the register's form or
Udruga, Ne, Ne, Jednostavno), a tap picks WITHOUT going on, and the live note is under each of the four (it was under all four on one
screen), "Porezni profil" over each; the president's e-mail and name are one step ("Tko je predsjednik kluba?").

### Upis u klub (task 61)

**The sign-up form** (`screens/SignupScreen`, `/k/<slug>/upis`, the one public screen; the draft in
`stores/useSignupDraftStore`, per slug, persisted, so a step survives the sign-in that sending opens), one question per
screen, today's fields, words and checks:
1. **Tko se upisuje?** — Moje dijete · Ja (Choice).
2. **Koje dijete?** — my full-level children as Choice buttons, **Drugo dijete**.
3. A typed child or myself: **Ime i prezime**, then **Datum rođenja** (typed dd.mm.gggg; the groups follow it as today).
4. **Spol** (muški · ženski · bez odgovora) and **OIB (neobavezno)** — two questions, each skippable.
5. **Adresa** (street, postal code, city: one question, three fields).
6. A typed child: **Djetetu sam** (mama · tata · skrbnik).
7. **Željena grupa** — the groups for the birth year as Choice buttons, **Ne znam, neka odluči klub**.
8. **Kontakt** — Moj telefon; then **Drugi roditelj ili skrbnik?** rows (each one's page: name, relation, e-mail, phone;
   **Ukloni** on its page; at most 3), **Dodajte drugog roditelja ili skrbnika** a row.
9. **Pitanja kluba** — each question its own screen (text, choice or da / ne; required ones say so).
10. **Privole** — the notice and the rules (**Potvrđujem**, with their texts and the rules' file), then each optional purpose
    **Pristajem · Ne pristajem** with its text (as Privole).
11. **Poruka klubu** (optional) and the summary: who, which group, the contacts, the answers, the consents as rows (each opens
    its step), the sentence "Slanjem potvrđujete …", **Pošaljite zahtjev za upis** / **Prijavite se i pošaljite** at the
    bottom.
- The closed form's and the failed load's words as the answer, **Pokušajte ponovno** at the bottom; the sent page as today
  with the requests under it; the first problem said on the step it belongs to (today only the first problem, by the
  button).
- **As built (task 61)**: each step's Dalje is off with that step's problem above it; Tko se upisuje? has nothing preselected
  ("Moje dijete" was), a new contact's relation neither ("tata" was); Koje dijete? keeps Drugo dijete and Željena grupa keeps Ne
  znam, neka odluči klub preselected as before, and Spol shows "bez odgovora" until another is chosen (what is sent); each optional
  purpose is answered (Pristajem · Ne pristajem) before it goes on; the sent page has Upišite još nekoga and Gotovo; the step path is
  in the draft (`useSignupDraftStore` version 3), so the sign-in comes back to the summary.

### The board's money: Naplata gotovinom, Dužnici, Blagajna (task 62)

**Naplata u gotovini** (`screens/KlubCashScreen`, TR PR, from the member's Članarine page), one page (the treasurer's money
step, so no steps; §6, 9): the answer "Upisujete: 45,00 €" (the picked sum, or the typed amount); the member as its line;
**Što se plaća**: each open charge a switch row ("Članarina studeni · 30,00 € · dospjelo 15.11."); **Iznos** a row (blank =
the picked sum) → "Koliko je uplaćeno?" typed, decimal pad, **Spremi**; **Tko je uplatio** a row → typed; **Upiši uplatu ·
45,00 €** the bottom button (unasked, as today: the money is in the treasurer's hand); the done state as the answer ("Upisano
45,00 €, potvrda br. 12/2026", "Potvrda je poslana platiteljima: 2") with **Podijeli potvrdu (PDF)** at the bottom; the
club bar (today none).

**Dužnici** (`screens/KlubDebtorsScreen`): the answer "Dužnika: 5 · dospjelo i neplaćeno 230,00 €"; the stop ("Podsjetnici
danas ne idu: …") as a tile in its tone with its words → its page (today a card; the words unchanged); **Grupa: Sve grupe** a
row → Koja grupa?; each debtor a row ("Horvat Luka" · "U11 · dospjelo 15.10. (prije 45 dana) · zadnji podsjetnik 1.11. –
opomena · pauzirano do 30.11."; the amount in its tone as its value, "duguje dugo" in words) → the member; the footnote in
Što je ovo?. Who gets which view: the API's (`full` / `owes` / `icon`), as today.

**Blagajna** (`screens/KlubTreasuryScreen`, TR PR): the answer "Stanje blagajne danas" · "120,00 €" (32); the below-zero line
and "Isplata s izvoda koje čekaju vrstu: 2 (u konzoli)" in their tone; **the fiscal notice word for word** where the club has
it; **Brzi unos gotovine**, on the page (one everyday question with its parts): **Izdatak · Primitak** a `Segment`, **Iznos
(€)** a 50 pt field, **Vrsta** the codebook's kinds as half-width `Choice` buttons (today 32 pt chips), **Opis** and **Od koga
je račun / Tko je uplatio** typed rows, **Fotografija računa** a row → Fotografirajte · Odaberite sliku · Ukloni (today no
remove); **Spremite unos** the bottom button (unasked, as today); the done state as the page's notice with **Podijelite
isplatnicu (PDF)**; **Zadnji unosi blagajne** under Više, each a row (a tap shares its PDF, as today). Taps for an expense
with its kind: today 5 (☰, Blagajna, Iznos, the kind, Spremite unos); after **4** from Danas (the Blagajna tile, Iznos, the
kind, Spremite unos), 5 through ☰ › Više.
- **As built (task 62)**: Naplata u gotovini's Iznos page asks "Koliko je uplaćeno?" with the old label as its hint; Upiši uplatu is off
  with the old sentence above it while there is nothing to record (it said it after the tap); the done state's bottom is a pair,
  **Gotovo · Podijeli potvrdu (PDF)**, with **Upišite još jednu uplatu** a row (the old form stayed under the done card). Dužnici' stop
  tile is "Podsjetnici ne idu" with a word per stop (Klub nije aktivan · Nema izvatka · Stari izvadak); the answer is "Dužnika: n" for
  every view (the rows each view already gets), "dospjelo i neplaćeno …" its line for the treasurer and the president only; "dugo
  duguje" became the amount's word "duguje dugo" in its tone. Blagajna keeps the fiscal notice under the answer and the warnings; Opis,
  the partner and the photo are rows to their pages (the photo's page goes back by itself after a pick); Spremite unos is off with the old
  sentences above it; a saved entry brings the page to the top, where its notice is; Zadnji unosi' movement says "u blagajnu" / "iz
  blagajne" beside its colour (a storno of an expense is green).

### The board's records (task 63)

**Liječničke svjedodžbe** (`screens/KlubMedicalScreen`, PR SE C): **every read stays a logged look, exactly when it is one
today** (on open, each filter change, a pull, the return from a member's page; never on the socket). The answer "Članova: 120
· istekla: 4 · nema je: 6 · uskoro istječe: 9 · unio roditelj: 2"; **Stanje: Svi** a row → **Koje stanje?** (Svi · Istekla ·
Nema je · Uskoro istječe · Unio roditelj · Vrijedi as `Choice`; one look per choice, as each chip today); **Grupa: Sve grupe**
the same; each member a row (the dot with its word, "Horvat Luka" · "U11 · Istekla · Istekla 1.11.2026 · unio roditelj") → the
member; the footnote in Što je ovo?.

**Obveze kluba** (`screens/KlubObligationsScreen`, the board; the API's kinds per role): **Otvorene · Zatvorene · Sve** a
`Segment`; the counts as the answer; each kind a heading with its source ("Iz kalendara zakona (podsjetnik) · datum je
procjena") and its **Propis ›** a row; each line a row → **its page**: the line, Rok, its state, **Otvorite gdje se to rješava**
(a row: the member's page, Odluke, or ↗ the console), **Razlog** (Choice), **Bilješka** (typed; not for a sensitive line, as
today), **Odbacite · Obavljeno** at the bottom (reversible, unasked as today), **Vratite na otvorene** for a closed one;
**Više › Osvježite** (today a chip among the filters); every read a logged look where it is one today.

**Zaštita djece** (`screens/KlubSafeguardingScreen`; the API: the contact and the president): the info as the answer's line;
**Prijavljene poruke**, **Prijave zabrinutosti**, **Kopije obrisanih poruka (90 dana)** (the contact only) and **Zapis otvaranja
kopija** as rows, each → its page; a report's page (the reason, who, when, the message, its photos), **Što je učinjeno** typed and
**Označi kao riješeno** asking on the page ("Označiti kao riješeno? To se u aplikaciji ne može vratiti." · **Odustani · Označi kao
riješeno**; today unasked); a kept copy: the reason typed (10–500) and **Otvori kopiju (zabilježit će se)** at the bottom (it is
the page's question: no second ask), the body after it, "Otvaranje je zabilježeno. …".

**Upisi** (`screens/KlubSignupsScreen`, PR SE): **Čekaju odluku (3) · Svi** a `Segment`; each request a row → its page: `Facts`
(rođen, OIB, adresa, željena grupa, poruka, the parents, the answers, the consents) as today; **Grupa** (Choice, ⚠ in words
for another birth year); **Odobrite upis** the bottom button asking on the page with today's alert words; **Više**:
**Postavite pitanje** → typed, **Pošaljite pitanje**; **Odbijte zahtjev** → **Obrazloženje (vidi ga roditelj)** typed,
**Odustani · Odbijte** (today a 17 pt red text, unasked, final); **Otvorite člana**.

**Posebno uvjerenje** (`screens/BackgroundMineScreen`, everyone, "Moje" ☰ › Više): the answer (what the clubs ask: "NK Primjer:
kao volonter"); **Što je klub upisao**, **Zabrana rada s djecom** (only when there is one), **Tko je gledao (3)** as rows → their
pages, as today; read only.

**Prijavi zabrinutost** (`screens/ConcernScreen`, both modes' ☰, first level): **"🚨 Hitni slučajevi: odmah nazovite policiju
na 192."** stays on top as a 56 pt row (on a phone it dials 192, as today); the duty-to-report text as the answer's line;
**Klub** (Choice where there are several; the active one preselected); "Prijavu prima: …" as a line; **Opišite što vas brine**
typed (≥ 10 characters, said above the button: today unexplained); **Pošalji prijavu** at the bottom (no second ask, as today:
the page is the question; §6, 24); a failed load says so (today "Niste ni u jednom klubu…").
- **As built (task 63)**: Liječničke svjedodžbe's answer is "Članova: 37" with the other four numbers as its line; a choice that does not
  change the filter reads nothing (as the chip with the same value did), and the return from Što je ovo? or the help reads nothing (pages the
  old screen did not have; every other return reads, as before). Obveze' line page holds the line as its answer, Rok / Stanje / Odlučio /
  Razlog / Bilješka as Facts, Bilješka a row to its typed page; the bottom pair says why it is off ("Odaberite razlog." / "Za Odbacite
  odaberite razlog ili upišite bilješku."). Zaštita djece's answer is "Otvoreno: 2" / "Sve je riješeno" with the info as its line; a report's
  and a concern's state is "Otvoreno" / "Riješeno" in its tone (🔴 / ✓ alone before); Što je učinjeno is a row to its typed page; from an
  alert the screen opens the list, then the item; it has no Što je ovo? (its texts are the answer's line and the copies' page's). Upisi'
  request: the name as the answer, its status in its tone, the Facts with their labels ("Datum rođenja", "OIB" …: the old "X: …" lines),
  an approved request's **Otvorite člana** is the bottom button (nothing else is left to do there), Odbijte and Pošaljite pitanje check the
  text on the tap with the old sentence (as before; the e2e script reads it). Posebno uvjerenje's answer shows only when there are clubs'
  lists (or nothing at all); its rows carry the count and the newest one's words. Prijavi zabrinutost keeps "Tekst se sprema šifriran …"
  on the page under "Prijavu prima" (who reads it, before typing) and the intro in Što je ovo?; after sending, the answer says to whom, with
  Gotovo and a Nova prijava row (the form stayed under the sent card before).

### Profil, Obavijesti, Pomoć (task 64)

**Profil** (`screens/ProfileScreen`): the answer (the photo or the initial, the name, "Djeca: 2"); the photo a tile →
**Fotografija profila**, its page (Fotografirajte, Odaberite iz fotografija as rows, **Ukloni fotografiju** asking on the page;
today a system sheet that drops "Odustani" on Android); `Facts` E-pošta, Telefon, Član od, Broj računa, Jezik in words
("Hrvatski"; today "hr"); **Moje uloge u klubovima** as `Facts`; rows **Ime i prezime**, **Telefon** → each its question with
**Spremi** at the bottom (today's Uredi level; the phone can be removed: today an empty phone means "unchanged", §7.1, found
3); **Promijeni lozinku** → its page (three fields, **Spremi** at the bottom); **Više › Prijavljeni uređaji (2)** → their page
(a device → its page, **Odjavi** asking on the page; **Odjavi sve ostale uređaje** at the bottom, asking); the notice line in
its tone (today errors show green). *Built in task 64, with one difference: **the phone still cannot be removed**. The API's
`UserUpdateProfile` keeps the stored number when it gets an empty one, and the step changes nothing in the API, so an empty field
still means "unchanged" and the Telefon page now says so ("Prazno polje ne briše broj: … ostaje upisan."). `ORDERTODO.md` › 57 asks
the owner. Telefon is the row's value, not a second fact.*

**Obavijesti** (`screens/AlertsScreen`): each alert a row (the kind as the title, the message as its second line, the age as
its value; unread bold with "Novo" in words: today a blue dot) → **the alert's page** (the text; **Otvori** where the kind
opens something — the same kinds as the push opens, so club_request_refused, medical_digest and coach_proposal_decided open
their screens too: today the list cannot; **Označi kao pročitano**; **Više › Obriši** asking on the page); **Označi sve
pročitanim** the bottom button (today the top bar's words); the swipe stays a shortcut (R13); a failed load says so (today
"Još nema obavijesti." and the badge set to 0).

**Pomoć** (`screens/HelpScreen`): the search (50 pt, ✕ 44 pt); the groups' articles as rows (the summary as the second line,
"Pročitano" in words, "Počnite na: Izbornik" as the value); an article: its steps as numbered text, **Pogledajte i** as rows,
**Je li ovo pomoglo?** with **Ne · Da** as `Choice` buttons, **Pišite nam o ovom članku** a row.

### Postavke, O aplikaciji, Obriši račun (task 65; the Size row in task 46)

**Postavke** (`screens/SettingsScreen`, `utils/settingsView.ts`): today's sections in today's order (the help names them),
each row a `Row`:
- the account card as the account tile (→ Profil);
- Profil, Kako koristiti aplikaciju;
- **Jezik**: Jezik aplikacije · "Hrvatski" → its page (Hrvatski · English as `Choice`);
- **Prikaz**: **Tema** a `Segment` (Sustav · Svijetlo · Tamno, 44 pt; task 46) and **Veličina** · "Srednja" → Koliko veliko?
  (task 46);
- **Obavijesti** (phones with push): Push obavijesti, Zvukovi upozorenja as switch rows; a failed save says so (today
  silently undone at the next sign-in);
- **Obavijesti klubova** (`components/ClubAnnouncementPrefs`): per club "Push obavijesti" and "E-pošta" switch rows; its note
  following Veličina (today an inline 13 pt); a failed load says so (today the section is missing);
- **Dopuštenja** → its page (Obavijesti and Kamera as rows with their state in words, **Otvori postavke telefona** at the bottom;
  on the web "Ne koristi se" and no button: today it does nothing there);
- **Izvanmrežni način**: a switch row; turning it on asks on the page with today's words (**Odustani · Prijeđi na
  izvanmrežno**); off at once; while on its warning as the row's second line;
- **Privatnost**: Vaši podaci → its page (the five texts, **Pišite nam** a row), Privole, **Pošalji mi moje podatke** asking on
  the page with today's words;
- **Račun**: **Obriši podatke aplikacije** asking on the page ("Ovo uklanja podatke spremljene na ovom telefonu…", and now
  also "Na ovom uređaju čeka neposlana evidencija dolazaka (3): brisanjem se gubi." when taps wait: today the question does not
  say it; **Odustani · Obriši**); **Obriši račun** → its steps;
- **Odjava**: a danger row (today a button of its own); its question stays App.tsx's `DialogScreen` (the library's);
- **O aplikaciji**: O aplikaciji Na Terenu · "0.0.1" → its page; Novosti · its newest entry → its page.

**Obriši račun**, one question per screen: (1) what happens (the lead and the four lines, "Želite li najprije kopiju?" with a
row **Pošalji mi moje podatke**, asking as the Privatnost row does: today it sends at once), **Dalje**; (2) **Zašto odlazite?**
(typed, optional), **Dalje**; (3) **Upišite OBRIŠI** (typed), and the question on the page: "Obrisati račun?" · "Račun ćemo
obrisati u roku od 30 dana. Do tada zahtjev možete povući." · **Odustani · Zatraži brisanje**. An open request: the answer
"Brisanje je zatraženo" with its dates and **Povuci zahtjev** at the bottom, asking on the page (today unasked). Our admin's
account: its text only.

**O aplikaciji** (`screens/AboutScreen`): Verzija a row (→ Novosti) with "which code runs" as its second line; **Provjeri
ažuriranja** a row with its status as the second line, **Ponovno pokreni za ažuriranje** its bottom button when a fix waits
(greyed with today's words while something holds it); Pravila privatnosti ↗, Uvjeti korištenja ↗, Obrada podataka za
klubove ↗, Pišite nam ↗ as rows. **Novosti** (`WhatsNewScreen`): as today (a list to read), "Ova verzija" in words at 13 pt. *Built in task 65 as drawn here, with these choices: the titles "Postavke", "O aplikaciji", "Novosti", "Dopuštenja" (as task 64's
Profil and Obavijesti; they were in capitals); a failed switch save **goes back** to what the account keeps as well as saying so; on a
phone Dopuštenja' two rows open the phone's settings too (↗), on the web they are lines to read; Jezik's choices keep the "HR" / "EN"
code as their second line; Obriši račun's first page asks "Što se događa?", its foot note and "Kako: Obrišite svoj račun" are its
Što je ovo?; Povuci zahtjev's question is new ("Povući zahtjev za brisanje računa?" · "Račun ostaje i ništa se ne briše. …");
Postavke' own Što je ovo? is the offline card's "Kako"; Vaši podaci' "Ispravak" names Profil's rows of task 64 (it said "Profil ›
Uredi"). §7.4's row says where everything went.*

### What is this? (task 46)

`WhatIsRow` at a page's end opens **Što je ovo?** (`screens/WhatIsScreen`, a `NavScreen` member `whatIs`): the page's name
as its heading, the texts the page moved there as paragraphs (each an i18n key with its variables, in the order they stood,
each once), then one row per help article. Na Terenu has no ⓘ icons and no formulas, so there is no "How it is calculated"
row. Signed out it opens over the sign-up form (it goes on `PUBLIC_SCREENS`).

### Signed out, the library, the dormant parts

- The sign-in, sign-up, forgot-password, new-password and verify forms (the library's `AuthScreen` inside
  `screens/SignInScreen`) and the library's `DialogScreen` pages stay as they are (§4; §6, 28). They follow Veličina's font
  factor already.
- **Signed out works as today**: the app is the sign-in screen, except the club's sign-up form (`PUBLIC_SCREENS`) and now its
  What is this? page; a private address waits under the sign-in.
- `screens/SoonScreen`, `screens/SoonTabScreen`, `components/ComingSoon` and `AppHeaderNav`'s default action set were used by
  nothing (`TAB_PLACEHOLDERS` empty, no ☰ row with `tasks`, `app:soon` empty): task 47 took the default action set out, **task 66
  the rest** (with `TAB_PLACEHOLDERS`, `MenuItemDef.tasks`, the `soon` screen and its texts; `renderTabScreen` has no `default` now).

## 3. Where everything moves

Each line moves something off a first screen, out of a card or a row, or out of a top bar. Every number, text, setting
and action keeps working as now, from the same API routes and the same stores, and **shows to the same people**; only
where you tap changes. "Tasks" are the tasks in `tasks/done/` that built it (05 the app and its two modes, 06 the web, 07
Prijava kluba, 08 members and groups, 10 claims, 11 the sign-up form and consents, 12 fees, 13 slips, 14 cash, 15
debtors, 16 the calendar, 17 attendance, 18 the chat, 19 announcements, 20 medical, 21 the coach register, 22 the
treasury, 24 Glas kluba, 25 Početna and Obveze, 26 data rights, 37 updates, 39 Postavke, 44 accessibility).

| Area | What | Its new home | Tasks that built it |
|---|---|---|---|
| Everywhere | a tab root's 11 pt title pill that does nothing, its 38 pt buttons 6 apart, the 9 pt 🔔 badge | the large title on the left, a heading; 44 pt round buttons 10 apart; the badge at 11 pt or more, its count in words | 05, 44 |
| Everywhere | 👤 Profil in Izbornik's header | Izbornik's account tile; Postavke' account card | 05, 39 |
| Everywhere | the tab bar's 9 pt labels (two lines possible), ≈ 49 pt places; the faint OFFLINE watermark | 12 pt on one line, 52 pt places, 24 pt glyphs; OFFLINE at 4.5 : 1 | 05, 44 |
| Everywhere | KlubBar: a 12 pt roles line; a bar that looks tappable with one club | a 56 pt row with a 15 pt roles line, a target only with several clubs | 05 |
| Everywhere | a pushed screen's 38 pt ‹ Natrag and pills; its right-hand words (Uredi, Spremi, Pošalji, Otvori, Označi sve pročitanim) | 44 pt; each word onto its page as the bottom button | 05, 39 |
| Everywhere | "Ispravak je spreman." Ponovno pokreni · Kasnije (≈ 33 pt, 2 apart) | the same bar, 44 pt targets | 37 |
| Everywhere | three "Kako: …" links (`HelpLink`, 43.6 pt) | first a full-width row (task 47), then the page's Što je ovo? row, which ends in the article | 39 |
| Everywhere | `appAlert` questions before an action (remove, revoke, withdraw, delete, refuse, leave, offline, export, approve) | asked on the page itself, two big buttons (R12) | 10, 11, 16, 18, 20, 26, 39 |
| Everywhere | actions taken unasked that cannot be taken back (close a poll, withdraw an announcement, handle a report, refuse a sign-up, restore an event, tie a claim code, refuse an adult's invitation, discard unsent attendance taps, delete an alert, remove a profile photo, withdraw an account's deletion) | asked on the page (§6, 24) | 10, 16, 17, 18, 19, 24, 26, 39 |
| Everywhere | a switch's target beside its words (the system `Switch` ≈ 31 pt) | a switch row: the whole 56 pt row toggles, Uključeno / Isključeno in words | 11, 19, 20, 24, 39 |
| Everywhere | chips (≈ 32 pt, 8 apart): persons, clubs, groups, kinds, places, reasons, scopes, statuses, filters, the poll's answers | `Choice` buttons on the page, a `Segment` with two or three, a row → its question, or a switch row | 08, 11, 15, 16, 17, 19, 20, 22, 24, 25 |
| Everywhere | 14–17 pt text links (Obriši termin, Odbijte zahtjev, Uklonite ovu osobu, Prikažite karticu, Pročitajte tekst, Propis ›, ‹ Natrag na popis) | rows, or the page's bottom button | 11, 12, 16, 18, 24, 25 |
| Everywhere | 38–40 pt fields and 37–39 pt buttons (the shared `ChildrenScreen/styles.ts` and `MessagesScreen/styles.ts`) | 50 pt fields, `BottomButton` / `Row` | 05–26 |
| Everywhere | 12 pt labels, hints and footnotes of the shared sheets | 12.5 pt (task 46), then each page's Što je ovo? or the second line of its row | 05–26 |
| Everywhere | a load that failed showing an empty text, a spinner forever or nothing (Raspored, Obavijesti, Poruke' segments, Privole, Moji klubovi, the concern form, Prijava kluba's requests, the adults of a child, MemberFeesBlock, AttendanceBlock) | the failure in words with a Pokušajte ponovno row | 12, 16, 17, 18, 19, 24, 25 |
| Everywhere | pull to refresh as the only refresh (the web has no pull) | pull stays; a failure's row retries | 08–25 |
| Everywhere | colour carrying meaning alone (a person's colour, the medical dot, the roster's three dots, unread dots, a chosen chip's fill, a reaction's border) | each with its word (R10) | 16, 18, 20, 25 |
| Web | everything stretched to the window's width (Postavke 680 px) | one centred column of at most 600 pt above ~700 pt; Esc for Natrag | 06, 39 |
| Početna | the consent card, the platform announcement, the update card | an Uvjeti, an Obavijest and a Nova verzija tile → their pages | 05, 37 |
| Početna | the club invitation cards; "Čeka vas poziv" | a Poziv kluba tile per invitation → its page; a Čeka vas poziv tile | 10 |
| Početna | the "Klub: NK Primjer" card | the Klub tile (it switches) | 05 |
| Početna | the person chips (38 pt) and the "Prikazano" note | a Segment (one child) or a Za: row → Za koga?; the note its second line | 10, 25 |
| Početna | the pick's clubs card | Više › Klubovi i članstva | 10 |
| Početna | "Stranica djeteta: Luka" (an 18 pt link) | Više › Sve o djetetu: Luka | 25 |
| Početna | the next events (three EventCards, RSVP 28.8 pt) below the clubs | the next occurrence tile(s) with Dolazim · Ne dolazim (50 pt) right under the notices; a third a row; Cijeli raspored a row | 16, 25 |
| Početna | the open fees card | a Za platiti tile per member → that member's Članarine | 12, 25 |
| Početna | the warnings (medical, consents) | a Treba vas tile → the warning's page or a page of rows | 20, 25 |
| Početna | the announcements and polls cards with their "Sve …" links | rows under the tiles, Sve obavijesti and Sve ankete rows | 19, 24 |
| Izbornik | the mode card with its 36.8 pt buttons and hints | the mode tile; Promijeni klub and Otvori konzolu rows; the hints in Što je ovo? | 05 |
| Izbornik | 120 pt tiles in two columns, 12 pt descriptions, 10 pt badges | rows (the descriptions their second lines, the badges their values in words) | 05, 25 |
| Izbornik | the paperwork rows among the daily ones (Privole, Odluke, Posebno uvjerenje, Prijava kluba; Dužnici, Blagajna, Liječničke, Obveze, Odluke, Zaštita djece) | Izbornik › Više, each for the roles it has today | 11, 07, 21, 15, 22, 20, 25, 24, 18 |
| Izbornik | "📣 Obavijesti" beside "🔔 Obavijesti" in "Klub" | "Obavijesti kluba" and "Obavijesti" | 19 |
| Raspored | Tjedan · Popis (27.6 pt, touching), ‹ › 31 × 25, the hidden "Ovaj tjedan" button | a Segment; three 44 pt targets | 16 |
| Raspored, Početna | EventCard's RSVP (28.8 pt) and the reason box (24.4 pt chips that replace the text, a 32.8 pt field) | Dolazim · Ne dolazim 50 pt; Zašto ne dolazi? its page, a Choice tap sends | 16 |
| Termin | the header's "Uredi"; Otkaži termin's inline form with scope chips and a broken label; Vrati termin unasked; Obriši termin as a 17 pt text | Više › Uredi termin, Otkaži termin (Zašto? then the question), Vrati termin and Obriši termin asking | 16 |
| Termin | the staff's RSVP list inline with 28.8 pt "answer for" buttons | a Tko dolazi tile → its page, 50 pt buttons | 16, 20 |
| Termin | "📋 Evidencija dolazaka" (38.8 pt) | an Evidencija dolazaka tile | 17 |
| Danas | the 27.6 pt "📋 Evidencija" chip inside each event card | an Evidencija tile per today's sheet | 17 |
| Danas | KlubTodayCards' 31 pt lines (Moje grupe, Čeka vas, Novac, Obveze) | count tiles for Upisi, Dužnici, Blagajna, Obveze; Više › Moje grupe and Što čeka upravu | 25, 22 |
| Danas | event cards (≈ 85 pt, a target holding a target) | rows; the attendance on its tile | 16, 17 |
| Danas | "＋ Novi termin" above the list | a row after the week | 16 |
| Termini | group chips | Grupa: row → Koja grupa?; ＋ Novi termin the bottom button | 16 |
| The sheet | "✓ Svi prisutni" (38.8 pt, top) | the bottom button (50 pt) | 17 |
| The sheet | four 37.6 pt status buttons 6 apart | four ≥ 50 pt buttons ≥ 10 apart (two rows of two where narrow) | 17 |
| The sheet | the 🩺 dot (colour only) | the dot with its word | 20 |
| The sheet | "+ Gost iz druge grupe" link and its inline form; ☐ coaches (40 pt); "Ostali treneri" link | a row → its page; switch rows; a row | 17 |
| The sheet | the change log and first-saved line at the foot | Više › Promjene evidencije | 17 |
| The sheet | "Odbaci" unasked | asks on the page | 17 |
| Dolasci | unsent sheets as text links; a red "Odbaci" unasked | rows → the sheet, where Odbaci asks; Pošalji sada the bottom button | 17 |
| Dolasci | the numbers (period and group chips, by group, kind, player, coach) | Više › Brojke dolazaka | 17 |
| Grupe | the inactive group's opacity alone | "neaktivna" in words | 08 |
| Roster | the three status dots (pale colours) and the grey legend | the dots and the row's second line in words; the legend in Što je ovo? | 12, 16, 20 |
| Roster | Razgovor grupe / roditelja buttons (38 pt, 8 apart); the parents' chat switch (closes unasked) | rows; Više › a switch row asking when off | 18 |
| Roster | the coach-register warnings box | a row → its page (B only) | 21 |
| Member | MemberFeesBlock, AttendanceBlock, MedicalBlock inline (37 pt buttons, 29 pt contact links) | rows → their pages (Prikaži = the row), Nazovi / Pošalji e-poštu rows | 08, 12, 14, 17, 20 |
| Event form | 13–17 questions on one screen; typed dates and times; no group preselected; errors at the top | one question per screen with DateStep / TimeStep, the only group preselected; a summary page; errors above the button | 16 |
| Coach profile | 13 fields on one screen, typed GGGG-MM-DD | Što mijenjate? rows, each its question (Stepper, switch row, DateStep) | 21 |
| Poruke | segments that stack, 31.6 pt club chips | a Segment; Klub: row → Koji klub? | 18, 19, 24 |
| Poruke | ✏️ that silently switches a non-writer; ＋ Nova obavijest / anketa buttons (42 pt) in the list | ✏️ always Nova poruka; the segments' bottom buttons | 18, 19, 24 |
| A thread | every message action behind a 350 ms long press | a tap on the bubble opens the message's page; the long press stays | 18 |
| A thread | reaction chips 21.6 pt; the report's reason sends at once | reactions as text, Reakcija on the message's page; Zašto prijavljujete? then the question | 18 |
| A thread | the chat poll's 34 pt options | 56 pt chosen rows | 18 |
| A thread | the composer's 40 pt ＋ and ↑, the 24 pt reply ✕, the draft lost on Natrag | 44 pt round buttons; leaving with a draft asks | 18 |
| O razgovoru | the ✕ to remove a member (23 pt), Dodaj odabrane unasked, Spremi in the top bar | the member's page with Ukloni asking; Dodaj odabrane asking; Spremi at the bottom | 18 |
| Photo viewer | next / previous by swipe only, a 30 pt ✕ | ‹ · › 44 pt buttons, ✕ 44 pt | 18 |
| Obavijest | Ispravi / Povuci (42 pt, 8 apart), the inline withdraw panel with no cancel | Više › Ispravi, Povuci obavijest → its page asking | 19 |
| Nova obavijest | one long form (title, text, photos, important, scope, groups, audiences, preview) | the message on the page, Kome a row → Kome?, Više › Slike and Važno; Pošalji at the bottom | 19 |
| Anketa | the final answer asked by a 12 pt sentence with no Odustani; Zatvorite anketu unasked | the answer's own asking page; Više › Zatvorite anketu asking | 24 |
| Nova anketa | about 11 questions on one screen | one question per screen | 24 |
| Članarine | the pay box inline, copy by long press only; Prikažite karticu (32 pt) | Uplatnica / Podaci za uplatu with Kopiraj rows; Više › Kartica, Uplate, Ostala terećenja | 12, 13, 14 |
| Uplatnica | Kopiraj (32 pt), two share buttons (40, 42 pt) | Kopiraj rows; Podijeli PDF at the bottom, Više › Podijeli sliku barkoda | 13 |
| Privole | a card of switches where an unanswered purpose is saved as "ne" | one question per purpose (Pristajem · Ne pristajem); switch rows; Više › Povijest | 11 |
| Moja djeca | the header's "+"; the adults' 28.8 pt links; Odbij unasked; two five-question forms | Dodaj dijete at the bottom; the adult's page asking; one question per screen | 10, 25 |
| Članstvo | contact, correction, payer, keep, leave on one long page | rows → their pages; the correction one question per screen | 10, 17, 20 |
| Moji klubovi | club cards silently off offline; the join field (34.8 pt, not following Veličina) | tiles that act with their reason; Više › Pridruži se drugom klubu → its page | 05, 10, 11, 25 |
| Kod za povezivanje | Potvrdite ties for good at once | the question on the page, Poveži se | 10 |
| Prijava kluba | about 15 questions on one screen, Predsjednik preselected | one question per screen | 07 |
| Upis u klub | about 15 fields + contacts + questions + consents on one screen; only the first problem, by the button | one question per screen with a summary; each problem on its step | 11 |
| Naplata gotovinom | switches, a typed amount, the done card at the top | switch rows; Iznos and Tko je uplatio rows; Upiši uplatu at the bottom; the done state as the answer | 14 |
| Dužnici | group chips; the stop card | Grupa: row; the stop a tile → its page | 15 |
| Blagajna | 32 pt kind and type chips, a photo that cannot be removed, the last 10 inline | Segment, Choice buttons, Fotografija računa → its page with Ukloni; Više › Zadnji unosi | 22 |
| Liječničke svjedodžbe | status and group chips (each a logged look) | Stanje: and Grupa: rows → their question (each choice one logged look) | 20 |
| Obveze kluba | filters and "↻ Osvježite" as one chip row; a 36 pt toggle expanding a line | a Segment; Više › Osvježite; each line a row → its page | 25 |
| Zaštita djece | "Označi kao riješeno" unasked; ‹ Natrag na popis (23 pt) | asking on the page; the pages' own ‹ Natrag | 18 |
| Upisi | Odbijte zahtjev a 17 pt red text, unasked | Više › Odbijte zahtjev → its page asking | 11 |
| Profil | the Uredi pill and its level; the photo's system sheet; the device ✕ (36 pt); errors in green; "hr" | each value a row → its question; the photo's page; Više › Prijavljeni uređaji; the notice in its tone; "Hrvatski" | 05, 39 |
| Obavijesti | swipe-only Pročitano and Izbriši (unasked); Označi sve pročitanim in the top bar; three kinds not tappable | a row → the alert's page (Otvori for the kinds the push opens, Označi kao pročitano, Više › Obriši asking); Označi sve pročitanim at the bottom; the swipe stays | 05 |
| Pomoć | the 38.8 pt search, 40.8 pt Da / Ne, 42.8 pt see-also rows | a 50 pt search and a 44 pt ✕; Choice buttons; rows | 05 |
| Postavke | Veličina teksta, Mala · Normalna · Velika (a 37.5 pt segment) | Postavke › Prikaz › Veličina › Koliko veliko?, Manja · Srednja · Veća | 05, 39 |
| Postavke | Tema, a 37.5 pt segment; the system switches; Odjava a button of its own | a Segment at 44 pt; switch rows; a danger row | 05, 39 |
| Postavke | Obriši podatke aplikacije's question that does not say unsent attendance goes | the question on the page, saying it | 17, 39 |
| Obriši račun | one level with the typed word; Pošalji mi moje podatke unasked there; Povuci zahtjev unasked | one question per screen; both asking on the page | 26, 39 |

92 rows.

## 4. What stays as it is

These stay where they are, with the new sizes where they are the app's:
- **What the API decides, and so who sees what**: the roles per (user, club) and what each may do (PLAN §2.1, §2.2), the
  API's `View` (fees: card / owes / icon; debtors: full / owes / icon), every `my.Can…` (CanWrite, CanAnswer,
  CanSeeReplies, CanAnswerStaff, CanSign, CanManage, CanSeeSeen, CanAsk, CanPropose, CanSee …), a guardian's `Level`
  (full / helper), the columns each role gets on a member, the obligations' kinds per role, the safeguarding contact's
  and the president's rights; **the role lists in `navigation/appTabs.ts`** (`KLUB_MENU`'s `roles`, `menuFor`), which
  every moved row keeps. No API change and no database change.
- **The sensitive-data log**: every staff read of medical or criminal-record data is a look the API logs; the app reads
  them when somebody opens them (a page, a filter, a pull, the return from a member's page where it does so today),
  **never on a socket event, a timer or a focus refresh** (`../api/CLAUDE.md` "Sensitive data"); the kept copies open
  only with a typed reason. A step that rebuilds such a page makes no read more and none fewer than today, and says so.
- **The chat's ten safeguarding rules** (`app/CLAUDE.md` "Chat in the app"): no private chat adult ↔ minor (the
  three-way offer), the guardians in and marked, under 16 the guardians instead, names and roles only, photos only where
  the club allows (checked before the picker), report, delete for everyone keeping the copy, no screen reading a
  conversation the user is not in, the concern form; their words.
- **Money and the law, word for word and where they show**: the slip's HUB-3A data, its PDF417 barcode (black on white),
  the reference model and number, "Novac ide izravno na račun kluba…"; the fiscal notice where the club has it ("Na
  Terenu ne izdaje fiskalizirane račune ni eRačune."); the cash confirmation's number and its mail; the treasury's
  uplatnica / isplatnica numbers; "Anketa: savjetodavno, nije odluka kluba" on every screen that shows a poll; a decision
  never edited; the consents' texts and versions (the API's); the duty to report and the police's 192 on the concern form.
- **The attendance outbox** (task 17): every tap first on the phone, sent at once, resent safely, a refusal kept until
  Odbaci, the sheet's cache offline, the restart's hold, the sign-out question's unsent count.
- **The console** (`app/src/naTerenuSrv/`) and **the site** (`app/src/naTerenuWeb/`): not part of this redesign. They
  share the locale files' `translation` set (`assets/i18n/{HR,EN}.json`, the `errorcode` block = the API's registry),
  `help/` is the app's; no step changes the shared set; new texts go in `assets/i18n/app/`.
- **The library** (`app/src/library/`): weAndMe's copy. No building block goes there. Its `AuthScreen`, forms,
  `DialogScreen`, `AppDialogHost` and `appAlert` stay; they follow Veličina's font factor already (`useThemedStyles`).
  They change when weAndMe's own redesign changes them, and come here as a library port.
- Four tabs in each mode; the two modes (the mode on the device, the active club on the server); the stack's layers
  (task 40); the edge swipe, Android back and the browser's back; VoiceOver's Z and the tab hidden under a pushed screen
  (task 44); Reduce Motion; a push dismissing the keyboard; pull to refresh where it is; `useOnTopAgain` where it is.
- The web: one route table (`navigation/webRoutes.ts`; no new web address), `/k/<slug>/upis`, `/p/<code>` (printed on
  letters: never renamed), `/termin/…`, `/obavijest/<id>`, `/anketa/<id>`, the site's mailed links; the get-the-app bar
  (never in front of a form); `noindex`; `scripts/postWebExport.js`' checks; `requireAccount` and the sign-up draft.
- Croatian and English; `LangID` 5 and 1; the phone's language before sign-in; light and dark.
- Push and what each type opens, the socket and its events, the version gate, the over-the-air check and its bar, Novosti.
- The pictures: the slip's barcode, the QR scanner's camera, the photos of the chat and of a bill.
- **Outside the app**, the moves change the words that name places:
  - **The help articles** (`app/src/assets/i18n/help/{HR,EN}.json`, four): "Otvorite Izbornik › Moja djeca i dodirnite
    Dodaj dijete" (Moja djeca stays a first-level row; Dodaj dijete becomes its bottom button: true), "Otvorite dijete i
    dodirnite Dodaj odraslu osobu. Upišite e-poštu, odaberite tko je djetetu, razinu … i za koju djecu." (task 59: the
    steps, one per screen), "Na Početnoj ili u Izborniku dodirnite Klub: i ime kluba." (task 48: still true), "Dodirnite
    Promijeni klub", "Natrag u Moje", "Uprava … u Izborniku ima i Otvori konzolu" (task 48: rows now), "Postavke ›
    Izvanmrežni način" (task 65: still true), "Postavke › Račun › Obriši račun … upišite OBRIŠI i dodirnite Zatraži
    brisanje računa" (task 65: the steps). Each changes in the task that moves its screen, in both languages.
  - **`UPUTE.md`**: §6's older checks (each task as it moves something) and "Put do postavki"; **`docs/REHEARSAL.md`**: the
    board's Croatian script quotes labels ("Danas › trening: „Svi prisutni“, pa dodir na onoga tko nije došao", "Dolazim",
    "Raspored") that stay true; task 66 checks the rest; **`api/bin/e2eTask*ui.sh`**: the testIDs they drive stay or move with
    their element (each step runs the scripts of its screens); **`docs/PLAN.md`** §2.3 (the navigation) and §8 (decision
    14); **`app/CLAUDE.md`** (each task).

## 5. Build order

Each step leaves the app working, on a phone and in a browser, and showing everything it showed before, to the same
people; it can ship after any step (§7.3). The order:
1. **The building blocks and the Size setting** (46): weAndMe's task 51 ported (Tile, Row with its switch and chosen kinds,
   BottomButton with its `inCard` placement, RoundButton, Segment at 44 pt, Stepper, DateStep, TimeStep, Choice,
   MoreGroup, Facts, PageAnswer, WhatIsRow with its What is this? page, Ask, Page, the sizes module); Veličina teksta
   becomes Postavke › Prikaz › Veličina; Tema onto `Segment`; the word colours to 4.5 : 1; the shared small texts to 12.5.
2. **The frame** (47): weAndMe's task 52 ported (the headers, the tab bar, ScreenHeader's 44 pt targets, the ready bar,
   HelpLink as a row, the get-the-app bar), the club bar, ListRow's 56 pt, and the wide window's centred column with Esc.
   Before any page, so every page is built inside the final frame.
3. **Početna and Izbornik** (48): the parent's first screen, the mode tile, the rows per role and the paperwork's Više.
4. **Raspored and Termin** (49), with the RSVP every later page uses.
5. **The coach's day** (50: Danas and Termini) and **the field** (51: the attendance sheet and Dolasci), then **Grupe**
   (52) and **the event form** (53).
6. **Poruke** (54, 55), then **announcements** (56) and **Glas kluba** (57).
7. **The parent's paperwork**: Članarine, Uplatnica, Privole (58); Moja djeca, Članstvo (59); Moji klubovi, the claim,
   Prijava kluba (60); the sign-up form (61).
8. **The board's paperwork**: money (62), records (63).
9. **The account**: Profil, Obavijesti, Pomoć (64); Postavke, O aplikaciji, Obriši račun (65).
10. **Tidying and the texts outside the app** (66): what the steps left, §3 and Appendix A walked through in the code, the
    help, `UPUTE.md`, `docs/REHEARSAL.md`, the e2e scripts, `docs/PLAN.md`.

## 6. Questions and answers

The owner chose no mockup and no round of questions ("straight to tasks", 2026-11-29). So each question below is
answered **chosen for the owner**. To change an answer: change it here and in §7 before the task that builds it runs
(§7.4); once that task has run, a change is a new task.

1. **The tabs?** Chosen: as today in both modes, the same words at 12 pt on one line. The other way: rename "Danas" to
   "Teren" (the help, `UPUTE.md` and `REHEARSAL.md` would change with it).
2. **The headers' round buttons?** Chosen: ❓ 🔔 on Početna, Raspored, Danas, Grupe; ✏️ ❓ 🔔 on Poruke; ❓ ⚙️ on Izbornik;
   the 👤 goes (Profil is the account tile and Postavke' card). The other way: 👤 as a third round button on Izbornik.
3. **Two rows called Obavijesti in "Klub" Izbornik?** Chosen: the club's announcements become "Obavijesti kluba" (Početna's
   card already says so); the alerts stay "Obavijesti". The other way: the alerts become "Moje obavijesti".
4. **The paperwork in Izbornik?** Chosen: under Više, in both modes (Privole, Odluke kluba, Posebno uvjerenje, Prijava kluba;
   Dužnici, Blagajna, Liječničke svjedodžbe, Obveze kluba, Odluke, Zaštita djece), each for exactly its roles of today;
   the team's week first (Termini, Dolasci, Popis grupe, Obavijesti kluba, Ankete), then Upisi and Članovi; **Prijavi
   zabrinutost stays first-level in both modes** (a child at risk must not be one tap further). Zaštita djece keeps showing
   to every club role as today (the API refuses all but the contact and the president): narrowing it is a change of who
   sees what, so it is not made here. The other way: the treasurer's Dužnici and Blagajna first for the treasurer.
5. **Za koga (the person pick)?** Chosen: a Segment when there are exactly three choices (one child: Svi · Luka · Ja), a row →
   Za koga? otherwise; the pick stays shared with Raspored. The other way: the chips at 44 pt in a scrolling row.
6. **Početna's tiles?** Chosen: the notices while needed, then the next occurrence (at most two tiles, each with Dolazim · Ne
   dolazim), Za platiti (per member), Treba vas, Klub, Imam kod; at most five; the clubs card and the child page under Više;
   the announcements and polls as rows. No new API call. The other way: the clubs card stays on Početna.
7. **The RSVP on a tile?** Chosen: the tile opens Termin; Dolazim · Ne dolazim are two 50 pt buttons under it (`inCard`), so
   answering stays one tap. The other way: the tile itself opens a "Dolazi li?" question (a tap more).
8. **The RSVP's reason?** Chosen: Zašto ne dolazi? its own page, Bolest · Škola · Putujemo as Choice buttons that send at
   once, Drugi razlog typed; asked only when the event asks for one, as today. The other way: a reason always possible.
9. **Danas' count tiles?** Chosen: Upisi (PR, SE), Dužnici (PR, TR), Blagajna (PR, TR, "Brzi unos", no new call), Obveze (the
   board), the secretary's debtor count a Facts line; every other line of today's cards under Više › Što čeka upravu. The
   other way: Blagajna's balance on its tile (a new read on Danas).
10. **＋ Novi termin on Danas?** Chosen: a row after the week (the same one tap); on Termini the bottom button. The other way: a
    fixed bottom button on Danas above the tab bar.
11. **The attendance sheet's four statuses?** Chosen: four ≥ 50 pt buttons in one row, ≥ 10 apart (two rows of two where four
    labels do not fit), one tap each as today; "Svi prisutni" the bottom button. R4's "at most 3 segments" is for a segmented
    control; these are four Choice buttons, each its own target. The other way: Tu · Nema on the row and Kasni · Ispričan on
    the player's page (a tap more for those two).
12. **The event form?** Chosen: one question per screen (Koja grupa? · Koji dan? · U koliko sati? · Gdje? · the summary with
    the rest as rows), DateStep and TimeStep instead of typing, the only group preselected so a usual training takes 3 taps
    (today 4). The other way: one page at the new sizes.
13. **The quick announcement?** Chosen: the message (Naslov and Tekst) as one question on the page, the audience a Kome row
    prefilled as today, Slike and Važno under Više; 5 taps (today 6). The other way: Naslov, Tekst and Kome three steps (a tap
    more).
14. **A tap on a chat message?** Chosen: it opens the message's page (Reakcija, Odgovori, Kopiraj, Prijavi, Obriši …); the
    long press stays a shortcut; reactions become text under the bubble. The other way: a ⋯ button on each bubble.
15. **Reporting a message?** Chosen: the reason as Choice buttons, then the question on the page (today the reason sends at
    once). The other way: as today (rule 7 wants reporting easy; one tap more).
16. **The chat poll's vote?** Chosen: one tap, unasked, as today (it can be changed). The Glas kluba poll's answer asks on its
    page (it cannot). The other way: both ask.
17. **Glas kluba's answer?** Chosen: the answer's own asking page with the chosen answers and **Odustani · Pošalji odgovor**.
    The other way: today's inline sentence at the new sizes.
18. **The roster's status dots?** Chosen: the dots stay as a picture and the row's second line names what needs attention in
    words ("🩺 istekla · 💶 duguje", "sve u redu"). The other way: three words always.
19. **A member's blocks (fees, attendance, medical)?** Chosen: rows → their pages; the medical row is today's "Prikaži" (one
    logged look). The other way: the blocks inline at the new sizes.
20. **The web in a wide window?** Chosen: one centred column of at most 600 pt from about 700 pt (Moja Runda's, naRedu's and
    KenoLogic's), Esc is Natrag, no second column. The other way: a second column from about 1 000 pt, a step of its own.
21. **Fees: the pay data?** Chosen: on the slip (and a pay-data page for a charge with no reference), each value a Kopiraj row;
    the member's page lists the charges. The other way: the pay box on the member's page with Kopiraj rows.
22. **Privole's missing answers?** Chosen: one purpose per screen, Pristajem · Ne pristajem (an optional purpose's "ne" is then
    chosen, not assumed). The other way: today's switches with "Spremite odgovore".
23. **The sign-up form?** Chosen: one question per screen with the draft as today, and a summary page before sending. The
    other way: one page at the new sizes with sections.
24. **Questions before an action?** Chosen: every `appAlert` that asks becomes a question on the page (`Ask`), and so do these
    new ones: closing a poll, withdrawing an announcement, refusing a sign-up, handling a safeguarding report, restoring a
    cancelled event, tying a claim code, refusing an adult's invitation, discarding unsent attendance taps, turning off the
    parents' chat, removing a profile photo, deleting an alert, withdrawing the account's deletion, adding people to a
    conversation, sending Pošalji mi moje podatke from the deletion steps, confirming a medical entry from paper, leaving the
    event form or a message with a draft. Recording a cash payment, a treasury entry, a sign-up request, a concern, a poll
    in the chat, an RSVP and an attendance tap stay unasked: each is the page's one answer and the app or the console can
    correct it. Alerts that only report stay.
25. **Choose, don't type?** Chosen: statuses, reasons, groups, places, kinds, scopes and answers are Choice buttons; dates and
    times of an event are DateStep and TimeStep; typing stays for names, e-mails, phones, OIBs, addresses, birth dates
    (decades of stepping would be slower), amounts of money, notes, reasons of one's own, titles and texts, the claim code,
    the search, passwords and OBRIŠI. The other way: a birth date as three steppers.
26. **The library's sign-in and dialogs?** Chosen: they stay as weAndMe's library has them (their small links and 43 / 37 pt
    buttons come with weAndMe's own redesign of its library). The other way: rebuild them here, which forks the library.
27. **Size signed out?** Chosen: as Text size today: saved on the account; signed out the app is the sign-in screen and the
    sign-up form, which follow the stored step, back to Srednja at a sign-out (`clearSettings`). The other way: keep the
    device's step after a sign-out (Moja Runda's `chooseOnDevice`).
28. **The Croatian "vi"?** Chosen: new sentences in "vi", buttons the short imperative or the infinitive the app uses; the
    phone checks in `UPUTE.md` in its own "ti" ("tapni", "otvori"). The other way: one register everywhere, a task of its own.
29. **Inner levels or pushed pages?** Chosen: the pages that live on a screen's data (Početna's notices, the sheet's guest page
    and change log, Termin's Tko dolazi and Otkaži, the member's blocks, Poruke' message page and O razgovoru, the forms'
    steps, Moja djeca's levels, Postavke' levels) are inner levels of that screen (`SwipeBackWrapper`), so the live data,
    the outbox and the web's address stay as they are; standalone pages (What is this?, Size, Za koga?, Koji klub?) are new
    `NavScreen` members. The other way: every page a `NavScreen` member (new routes, params for the data).
30. **The errorcode for the size?** Chosen: `errorcode.115664` keeps "Veličina teksta mora biti mala, normalna ili velika." —
    it is the API's registry text and never shows (the save ignores a refusal). The other way: change it in the API and every
    locale, a task with an API deploy.

## 7. Decided, and the build

### 7.1 Decided (2026-11-29)

Decided without a mockup, by the owner's word "straight to tasks". So:
- §1–§3 as written, with the choices of §6;
- R4's medium step (`~/_mycode/_docs/ONE-HAND-DESIGN.md`), and Postavke › Prikaz › Veličina, Manja · Srednja · Veća (§7.2);
- every feature keeps one home (R14), and nothing goes: Appendix A is the list a step checks against;
- who sees what stays exactly as it is (§4).

**Found while making the proposal**, fixed inside the step that rebuilds the place (each one chosen for the owner):
1. **Gesture-only**: every message action behind a long press (54); Obavijesti' Pročitano and Izbriši only by a swipe
   (64); the photo viewer's next and previous only by a swipe (55); copying the pay data only by a long press (58); pull to
   refresh as the only refresh on a dozen pages, where the web has no pull (each step).
2. **Unasked losses and dead ends**: Vrati termin (49), Zatvorite anketu (57), Povuci obavijest with no cancel (56),
   Odbijte zahtjev (63), Označi kao riješeno (63), the claim's Potvrdite (60), Moja djeca's Odbij (59), the sheet's and
   Dolasci' Odbaci (51), the parents' chat switch off (52), Dodaj odabrane (55), the report's reason (54), Ukloni
   fotografiju (64), Izbriši an alert (64), Povuci zahtjev of the deletion and Pošalji mi moje podatke in its steps (65), the
   medical Potvrdi s papira (59), Obriši podatke aplikacije not saying unsent attendance goes (65); the drafts lost on
   Natrag: the message (54), the event form (53), the poll forms (55, 57), the coach's proposal and a pull that resets it
   (53); cancelling an event opened without a day cancels the whole series without a word (49); "Obriši termin" deletes a
   series while the question says "termin" (49); a minor's Nova poruka offers the staff and refuses every tap (55); the
   event form after "Termin se ne može učitati." still saves the defaults over the event (53).
3. **Words**: Termin's cancel label shows i18next's "returned an object" (`events.cancelReason` is an object; 49); the
   chat's system lines show raw keys (`chat.sys*` exist in no locale; 54); the roster's RSVP icon reads the fee's words to
   VoiceOver (52); the event form shows dates in English as M/D/YYYY but parses D/M and its placeholder is a hard-coded
   "dd.mm.gggg" (53); Termin says "Odgovorite do" after the deadline (49); Profil › Jezik shows "hr" and an empty phone can
   never be removed (64); the "Klub" ☰'s two "Obavijesti" rows (48); Klub ☰ › Odluke passes no club and lists every
   club's decisions (57); the poll form's "Roditelji i pratnja" while its hint says pratnja gets no polls (57); "Odaberite
   grupe." also for Sekcije (57); the coach profile's failure in green (53); Profil's errors in green (64); Posebno
   uvjerenje's look time mixes UTC's day with the local hour (63); Fees' card hint about payments that show since task 14
   (58).
4. **States that never end or lie**: Raspored's first failed read spins forever (49); Poruke' Obavijesti and Ankete look
   empty after a failure (55); the chat list's error has no retry (54); "… piše" never goes (54); NewChatPanel spins forever
   with no club (55); Obavijesti' failed load says "Još nema obavijesti." and zeroes the badge (64); Privole and Prijava
   kluba's requests and the concern form say "none" after a failure (58, 60, 63); the child's adults spin forever (59);
   MemberFeesBlock, AttendanceBlock and the parent's MedicalBlock draw nothing on a failure, and its look log says "Nitko
   …" (52, 59); Zaštita djece and the board's lists spin or stay blank with no active club (62, 63); the ☰ mode buttons
   offline and the poll's disabled send look enabled (48, 57); Obveze' disabled buttons look enabled (63); Blagajna's picked
   photo cannot be removed (62); the segments of Poruke stack vertically (`filterRow` has no `flexDirection`; 54).
5. **Targets under 44**: the headers (38), ScreenHeader's pills (38), the ready bar (33), every chip (31.6), every shared
   button (37–39) and field (38–40), RSVP (28.8 / 34.8) and its reason chips (24.4), the attendance chip (27.6) and status
   buttons (37.6, 6 apart), Danas' card lines (31), the coach ticks (40), ListRow (44, 6 apart), the switches (31), the
   text links (14–32), the composer (40), the photo ✕s (24–30), the chat's reactions (21.6), Kopiraj (32), the help's
   targets (36.8–42.8), the get-the-app bar (24, 29.6). Each step's blocks replace them. The library's ticks (24) and
   DialogScreen's buttons (43, 37) wait for weAndMe (§6, 26).
6. **Text under the floor**: the header's 10–11 pt labels and the 9 pt badge, the tab bar's 9 pt (47); every 12 pt
   `fieldLabel`, `fieldHint`, `footnote` of `screens/ChildrenScreen/styles.ts` (used by 23 screens and components) and
   `hint`, `sectionTitle`, `fieldLabel`, `cardMeta`, `sheetTitle`, `typing`, `systemText`, `senderName`, `quoteName` of
   `screens/MessagesScreen/styles.ts` (used by 10 screens) and its 10–11 pt `bubbleTime`, `tick`, `dayLineText`,
   `pollVoters`; ListRow's 12 pt muted cell; the ☰ tiles' 12 / 10 pt; Postavke' 10–12 pt pills and hints; Pomoć's 10–12 pt;
   the slip's and fees' 11 pt labels; MedicalDot's 12 pt emoji and 10 pt ✎ (task 46 sets the shared ones to 12.5; each
   step its own). Inline sizes that never follow Veličina: the decision's and the announcement's 16 pt text, ChatLinks'
   plain sheet, the chat avatars' glyphs, the rows' 20 pt leading emoji, ClubAnnouncementPrefs' 13 pt note, the
   CodeScanner's sheet, the Moji klubovi join field, the red text buttons with no fontSize.
7. **Colour alone**: a person's colour on an event (hidden name with one person picked); the medical dot; the roster's three
   dots (pale #e8f5e9 / #fff3e0 / #fdecea, orange and red almost alike outdoors) and their grey legend; the chosen chip's fill
   (decision and club chips without an accessibility state); the unread blue dot of Obavijesti; a reaction's border; an
   inactive group's opacity; C.8's readable or not "replaces" link (47–63).
8. **Android's sheets**: the profile photo's choice with a photo has four buttons and Android drops "Odustani" (64).
9. **Not tappable where the push opens it**: Obavijesti' club_request_refused, medical_digest, coach_proposal_decided (64).

**Chosen for the owner, beyond §6** (change it here before its task runs):
- **The blocks are built in the app, not in the library** (task 46), ported from weAndMe's task 51 with the same names and
  sizes (`ONE-HAND-DESIGN.md` §3), plus `PageAnswer` from TempoLab's task 111, and weAndMe's `DateStep` and `TimeStep`
  (`utils/dateStep.ts`) for the event form; `BottomButton` gets an `inCard` placement (a tile's RSVP, the sheet's player
  rows' statuses) as Moja Runda's task 43 has it.
- **What a page shows is a pure module** in `utils/` with its test (Početna's `homeTiles`, Izbornik's `menuView`, Danas'
  `todayView`, the sheet's `sheetView`, the roster's `rosterView`, the event form's `eventFormSteps`, the message's
  `messageActions`, the sign-up's `signupSteps`), because only pure modules can be tested (`app/CLAUDE.md` "Tests").
- **A tile that acts** (Klub on Početna and Izbornik, a club in Moji klubovi) shows its result on itself and is off while its
  call runs, so a second tap does nothing.
- **A page that asks** turns into the question inside the same screen or inner level (`Ask` is a component, not a
  `NavScreen` member: a callback cannot travel in JSON params); VoiceOver's Z, Android back, the swipe and Esc are its
  Odustani.
- **Esc on the web** goes back in Back's order (a step, an asking page, an inner level, a pop) through AppContent's
  `accessibilityBack`.
- **The rows of Izbornik and their Više** are worked out by `utils/menuView.ts` from today's `MOJE_MENU`, `KLUB_MENU` and
  `menuFor`; its test holds that each role sees exactly today's rows, only in another place.

Where a task finds something §3 does not name, it gives it a home by R14 (a row under Više on the page it belongs to)
and says so in its result and in §7.4.

### 7.2 The Size setting

The owner, for every app (`ONE-HAND-DESIGN.md`): "maybe we put an option in Settings: small, medium, larger".

- **Postavke › Prikaz › Veličina** (EN Settings › Display › Size): a row showing the step ("Srednja"), opening one question,
  "Koliko veliko?" (EN "How big?"), with three `Choice` buttons, **Manja · Srednja · Veća** (EN **Small · Medium · Large**).
  Srednja is the default. Under them one line: it changes the text, the tiles, the rows and the buttons of the whole app;
  Srednja is the default; the phone's own text size adds to it.
- **Na Terenu already has weAndMe's Text size** (checked 2026-11-29), so Veličina teksta becomes Veličina:
  - today it is Postavke › Prikaz › "Veličina teksta", three ≈ 37.5 pt buttons (Mala · Normalna · Velika) under Tema,
    `screens/SettingsScreen/index.tsx` `case 'textSize'` (lines ~492–511), the row `textSize` in `utils/settingsView.ts`'
    `display` section;
  - the factors are weAndMe's, `FONT_SCALES` 0.88 · 1 · 1.18 for `FontSizeID` 0 · 1 · 2, in `providers/ThemeProvider.tsx`
    (line 23; task 46 moves them into `stylesheets/sizes.ts`, which the provider imports and re-exports, as weAndMe's task 51
    did, keeping the old line as a comment if another repo's test reads it);
  - `AppThemeProvider` already passes `fontScale` to the library's `ThemeProvider`, and `useThemedStyles` multiplies every
    sheet's `fontSize` and `lineHeight` by it;
  - the text keys are `app:settings.textSize`, `textSmall`, `textNormal`, `textLarge` (HR, EN), with the new words: HR
    "Veličina", "Manja", "Srednja", "Veća"; EN "Size", "Small", "Medium", "Large".
- **Where it is kept: as today.** `useUserSettingsStore.FontSizeID` (persisted as `user-settings`, default 1), saved by
  `services/settingsService.ts` `saveFontSize` to `PUT /api/v1/user/settings/me/font-size`, read back at every sign-in and
  start; a sign-out's `clearSettings` puts Srednja back (§6, 27). Nothing in the API or the database changes; the API's
  `errorcode.115664` keeps its words (§6, 30).
- **The heights follow, as weAndMe's.** The blocks' heights and gaps take the same factor (`stylesheets/sizes.ts`,
  `hooks/useSizes.ts`). At every step no target goes under 44 pt and no text under 11 pt:

  | at | Manja 0.88 | Srednja 1 | Veća 1.18 |
  |---|---|---|---|
  | tile | 67 | 76 | 90 |
  | row | 49 | 56 | 66 |
  | bottom button (and `inCard`) | 44 | 50 | 59 |
  | round button, segment | 44 (floor) | 44 | 52 |
  | choice | 51 | 58 | 68 |
  | stepper, date step, time step | 44 | 50 | 59 |
  | tab place | 46 | 52 | 61 |
  | gap | 9 | 10 | 12 |
  | body text | 14 | 16 | 19 |

  A row at Manja is 49 pt, over 44; a stepper's and a bottom button's 44 are the floor.
- **What does not follow**: the slip's barcode, the scanner's frame, the chat's photos; iOS's own alerts and sheets; the
  library's forms' heights (their fonts follow); inline sizes a screen has until its step rebuilds it (§7.1, found 6). Task
  46 lists them.
- iOS's own text size (Dynamic Type) multiplies on top (R11).

### 7.3 Rules for every build step

Every task of §7.4 follows these; its own text adds what is particular to it.

**Read first:**
- `CLAUDE.md` and `app/CLAUDE.md`: "The app (naTerenuApp, task 05)" (the tree, the two modes, the bullets of the step's
  feature), "Tests", "Looking at a screen: `bin/webShot.mjs`", "Postavke and O aplikaciji", "Navigation: only AppContent
  moves", "Add a screen", "The stack: every screen stays mounted", "The app on the web", "i18n", and for the chat "Chat in
  the app";
- this file: §2 for the step's screens (and the field's taps table where it counts them), §3 for what moves there, §4,
  Appendix A for everything those screens have today;
- `~/_mycode/_docs/ONE-HAND-DESIGN.md`: R1–R14 and the §4 check;
- for who may see what: `api/CLAUDE.md` (the feature's section, "Sensitive data") and `api/docs/DATA-rights.md` where the
  step's screen shows personal, medical, criminal-record or safeguarding data.

There is no mockup (§ Status). §2 is the drawing; for the blocks' look, TempoLab's `docs/layout3/index.html` (read only).
Where §2 differs from the app, the app's own texts, data and behaviour win, and §2 says where they go.

**Needs.** A task needs the task before it in §7.4 in `tasks/done/` with `STATUS: DONE`. If it is not there, it changes
nothing and stops with `STATUS: QUESTIONS`, one line naming it.

**No git.** Na Terenu has no repository of its own (`CLAUDE.md`: "No git repository yet"); a git command there reaches the
parent `~/_mycode` repository. Never run git, never commit, never revert or delete a file that is not the step's own.

**Nothing is lost.**
- What the step's screens show when the task runs keeps a home, not only what §2 draws: every number, word, hint, setting,
  link and action (the Appendix A items of those screens).
- The result goes through those items by number and says where each one is now. Its row in §7.4 says it in short.

**Who sees what stays** (§4): a moved row, tile or page shows to exactly the people the old one showed to — signed out, a
member, a parent (full), a helper (pratnja), a player of 16 or 17 and of 18+, a coach, a team manager, the president, the
treasurer, the secretary, the safeguarding contact, our admin; in "Moje" and in "Klub"; online and offline; a club in
setup, paused or closed. The role lists of `navigation/appTabs.ts`, the API's `View` and `my.Can…` decide, never a new rule
in a screen. **A page that shows medical or criminal-record data makes exactly the logged reads it makes today** (when,
how many), and the step's result says so; nothing reads them on a socket event, a timer or a focus refresh.

**Sizes come from the building blocks only** (task 46).
- A rebuilt screen has no literal height or font size of its own.
- Every target is at least 44 pt at every size step, a tile is one target, a row is one target, a segmented control has at
  most 3 segments, targets are at least 10 pt apart.
- Fonts are written in a block's `makeStyles` at their Srednja size; `useThemedStyles` scales them. Heights and gaps come
  from `useSizes()`. Never scale a font twice.

**The field's speed.** A step that rebuilds Danas, the attendance sheet, Dolasci, Termin, Poruke or the announcement form
counts §2's taps table in the running web build, before its first edit and after its last, and puts both in its result.
**A tap more on marking a whole group present, marking one child absent, the coach's day or a quick announcement is a bug,
not a choice.** The rarer steps §2 names may take the one more it says.

**What is this?**
- A page a task rebuilds ends in its Što je ovo? row (`WhatIsRow`, `utils/whatIsView.ts`), which holds the page's lead
  texts, hints and footnotes in words, one after another (R7), and its help article(s); those leave the page, and its
  `HelpLink`s go (`stores/__tests__/navigationProps.test.ts` checks every `<HelpLink` has `onOpenHelp`: change it with them).
- The texts are the app's, moved, not rewritten. A text §2 adds is new.
- What stays on the page all the same: a state's words (an RSVP, a status, a medical state, a fee's state, "nije poslano",
  a read-only reason), an error, a legal or money text (§4), the poll's notice, a help article's text (R3's exception).

**Forms and asking.**
- A form the task rebuilds asks one question per screen (R9), its answers as `Choice` buttons, `Segment`s, `Stepper`s,
  `DateStep`s and `TimeStep`s; typing only where §6, 25 says; a choice that is a page's one everyday question stays on the
  page (§2).
- A step-by-step form's steps replace each other inside one page; ‹ Natrag, the edge swipe, Android back, the browser's
  back, Esc and VoiceOver's Z go back one step; the last step's bottom button does the thing. What was typed lives where it
  lives today (component state, or a store where `requireAccount` can cover the screen: the sign-up draft).
- A question before an action is asked **on the page itself** (`Ask`, R12): the page turns into the question, with two big
  buttons at the bottom, Odustani (or today's word) and the action (in its danger look when it deletes, cancels, removes,
  refuses, withdraws, closes, leaves). The words are today's alert's; it replaces that `appAlert`. Alerts that only report
  stay. The sign-out question stays App.tsx's `DialogScreen`.

**What stays as it is.** §4; the stack's layers (a screen keeps its place on Back); the edge swipe and Android back on every
pushed screen and inner level; VoiceOver's Z on the top layer; Reduce Motion; pull to refresh where it is; the live re-reads
(the socket's events, the bump counter, `useOnTopAgain`); the attendance outbox and the restart's hold.

**Navigation as `app/CLAUDE.md` says.**
- Not expo-router. A new page is a member of `NavScreen` (`stores/useAppNavigationStore.ts`), a `case` in `App.tsx`
  `renderNavScreen` (no `default`) with `onClose={popScreen}`, opened by an `onOpenX` prop that `AppContent` hands to the
  screen (the tab roots through `ScreenNavigationProps`, `navigation/types.ts`, every callback required). Only the files on
  `stores/__tests__/navigationProps.test.ts`' allowed lists read the navigation store, for the fields they name; update its
  lists and its screen count as screens are added.
- A page that lives on a screen's data is an **inner level** of that screen (`SwipeBackWrapper`; §6, 29), nested so Back
  walks one level; a standalone page is a screen folder `screens/<Name>Screen/` with `index.tsx`.
- What a screen shows, and in which order, is worked out in a pure `utils/` module with its test in `utils/__tests__/`
  (`node:test`; only pure files can be tested).
- A callback with an optional param is never handed to `onPress` as it is (`onPress={() => onOpenChildren()}`).
- A page's params are small and JSON-safe (the layers are keyed by them). No store imports another
  (`stores/__tests__/storeAreas.test.ts`); a new persisted store holding an account's data gets its clear call in
  `utils/clearAllAppData.ts`. A zustand selector never builds a new array or object.
- A screen whose Back does more than `onClose` (a form's step, a page that is asking, an inner level) gives VoiceOver's Z
  and the web's Esc the same (`accessibilityBack`), and `__tests__/accessibility.test.ts` names it. Nothing animates unless
  it reads `reduceMotion()` (the test counts App.tsx's `Animated` calls).
- No new web address (`navigation/webRoutes.ts`): a page without a row keeps the address of the screen below it.
- **testIDs** stay on the element that does the same thing; a renamed or moved one is written in `app/CLAUDE.md` and changed
  in the `api/bin/e2eTask*ui.sh` script that drives it, in the same step.

**Old code.**
- Code the task replaced and nothing else uses goes in the same task; its tests change to match and keep what they guard
  (`utils/__tests__/settingsView.test.ts`: every old row in exactly one place; `utils/__tests__/attendanceOutbox.test.ts`;
  `utils/__tests__/coveredScreens.test.ts`; `utils/__tests__/clubMode.test.ts`).
- Task 66 sweeps what is left.

**Texts.**
- Texts go in `app/src/assets/i18n/app/{HR,EN}.json` (HR is the reference), help texts in `help/{HR,EN}.json`. Never the
  shared `translation` set or its `errorcode` block (the console and the site read them; `errorcode` is the API's registry).
- A text the app already has keeps its key; keys are written out whole (`bin/CheckI18nCodeKeys.sh` reads literal keys, with
  their namespace in a lookup list: `'app:nav.tabHome'`); a key built at run time gets both languages by hand.
- The Croatian is written first, in the app's Croatian: "vi", the short imperative or the app's infinitive (§6, 28); no
  plural suffixes (`{{n}}`, not `count`).
- **The help articles** are statements of fact about the app: one that names a screen the step moved changes in the same
  task, in both languages, quoting the real labels (§4).

**Colour comes with a word** (R10): a tone's words read at 4.5 : 1 or more in light and dark (`utils/tone.ts` and its test,
task 46); a state is never shown by colour alone. A colour changed on purpose goes into
`stylesheets/__tests__/shared.test.ts`' `CHANGED` in the same change (`palettesBefore.json` is never edited).

**Look.**
- Light and dark; Manja · Srednja · Veća (from task 46, reached by taps through Postavke › Prikaz › Veličina); the largest
  iOS text size, which cuts no main value; 320, 375 and 393 pt wide; Croatian and English.
- **The web, always**, with `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md` "Looking at a screen"): `cd
  ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then `bash bin/withScratchDb.sh -- bash
  bin/withLocalServers.sh --metro -- bash -c '…'` with the demo logins from `$SCRATCH_SEED` (`mama.horvat@`, `baka.horvat@`,
  `dino.maric@`, `trener1@`, `predsjednik@`, `tajnik@`, `blagajnik@` `naterenu.test`), **never `naTerenu_code`**, at 393 pt
  (`SHOT_W` default) and at 1 280 pt (a laptop); `SHOT_LANG=en` for English. A step's screens as each role that sees them.
  The web has no camera scanner and no push; the rest of the app shows. Stop what you started; the script deletes its
  database.
- A web shot is not a phone check: the phone checks go in `UPUTE.md`.
- The app also ships on Android: Android's back does what ‹ Natrag does.

**How it ships: JavaScript only.** There is no EAS project and no store build yet (`app.config.js` `EAS_PROJECTS`: both ids
empty). **Na Terenu Code** (by cable, `UPUTE.md` §3) takes a step from Metro (`npm run start` and a reload); the web app goes
with the owner's first deploy (`bin/exportAppWebToAWSgen.sh`, written, not run); once the EAS projects exist a step goes over
the air with `npm run update:dev -- "…"` (`PUBLISHNEWdev.md` B). Publishing and deploying are the owner's, never a task's. So
a step:
- adds no package with native code and no native module, and changes nothing in `app.json`, `app.config.js`, `eas.json`,
  `fingerprint.config.js`, `appLinks.js` or `plugins/`;
- keeps **the fingerprint** the same before its first edit and after its last, in all six variants: `cd
  ~/_mycode/naTerenu/app/src/naTerenuApp && EXPO_PUBLIC_APP_ENV=<coding|development|production> npx expo-updates
  fingerprint:generate --platform <ios|android>`; the six hashes go in its CHANGELOG section (coding's carries this Mac's LAN
  address and changes with it: say so if it differs, as task 44 did);
- changes nothing in `api/`, `app/src/library/`, `app/src/naTerenuSrv/`, `app/src/naTerenuWeb/` or the shared
  `assets/i18n/{HR,EN}.json`, and needs no database migration; never runs `eas`, never deploys;
- leaves the app ready to ship, because the owner may publish after any step.

**Out of scope.**
- The console, the site, the library's code, the API, the database.
- Use pnpm, never `npm install` or `npm ci`.
- Do not commit (there is no repository). Never rebuild or re-seed `naTerenu_code`. Stop every API, Metro, Chrome and MySQL
  you started, and delete what you made in `/tmp` (`/tmp/naterenu-ios-bundle` included).

**Done when, for every step:**
- `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` ends with `# fail 0` (the result gives the count before → after),
  and `npm run typecheck` is clean.
- `cd ~/_mycode/naTerenu/app && bash bin/CheckI18nKeys.sh --all` passes.
- **The iOS bundle:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run bundle:ios && rm -rf /tmp/naterenu-ios-bundle`.
- **The web build:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run build:web` exports; its `postWebExport.js` check
  passes, or stops exactly where it stopped before the step's first edit (the open host check, `ORDERTODO.md` › *Waiting for
  you* › 37, item 3) and nowhere else; the result says which.
- The six fingerprints as above, the same before and after.
- **The rehearsal:** `bash ~/_mycode/naTerenu/api/bin/rehearsal.sh` still passes (226 checks today; `CLAUDE.md`: at the end
  of every task).
- **The UI scripts of the step's screens** (each task names them) on a throwaway MySQL: `cd ~/_mycode/naTerenu/api && bash
  bin/withScratchDb.sh -- bash bin/withLocalServers.sh --app --srv -- bash bin/e2eTaskNNui.sh` (with `PUSH_SEND=0 JOBS=0`
  where `app/CLAUDE.md` "Commands" sets them), before the first edit and after the last; the same checks pass after as
  before (task 45 found three that depend on the date or the hour: `e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th,
  `e2eTask17ui` 1 before 15:00 — say so when they are the only ones).
- The step's screens were looked at as "Look" says, on the web at 393 and 1 280 pt, as each role that sees them.
- The docs are updated (`CLAUDE.md` "Across the repo"):
  - `app/CLAUDE.md`, where the step changed what it says: the tree, the modes' lines, the feature's bullet, the "Tests"
    table for each new test file, a moved testID;
  - the step's row in §7.4: "Built <date> (not yet checked on the phone)", and where things went;
  - `CHANGELOG.md`: a section `## [Unreleased] — Task NN: <what> (<date>)` on top, as task 45 wrote its, with `### Added` /
    `### Changed` / `### Fixed` / `### Tested` (what changed, how it ships: JavaScript only, the six fingerprints, the checks,
    what is not checked); `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block, for what the user sees;
  - `UPUTE.md` §6: `### Zadatak NN: Jednom rukom, korak K od 21: … (<datum>.)` on top of the tasks (under "Put do
    postavki"), in Croatian as the others are: "Na Macu" (`npm test` → `# fail 0`, the count), "Na mobitelu: Na Terenu Code
    (na kabel, §3)" as `- [ ]` lines, what to tap and what should happen, **with the demo account to sign in as** (§1 of
    `UPUTE.md`: `mama.horvat@`, `baka.horvat@`, `dino.maric@`, `trener1@`, `predsjednik@`, `tajnik@`, `blagajnik@`), the app's
    labels as the locales have them after the step, **a web check** ("U pregledniku …" at a phone's width and a laptop's)
    where the screen is on the web, and the one-hand check of `ONE-HAND-DESIGN.md` §4 for each rebuilt screen. Older checks
    this step makes wrong get a short note "(od zadatka NN: …)";
  - `docs/PLAN.md` where it describes the step's screens (§2.3, the flow's §4 section);
  - `ORDERTODO.md` › *Waiting for you, per task*: a section `## <next>. <what> (task NN): what you do` when something waits
    for the owner;
  - `docs/REHEARSAL.md` where the board's Croatian script names a label the step changed.

### 7.4 Build tasks and their order

In `tasks/todo/`, to run in this order. Each task's row gets "Built <date> (not yet checked on the phone)" and where things
went when it is done (§7.3).

| # | Task | What it does |
|---|---|---|
| 46 | `46-onehand-building-blocks-and-size.md` | The building blocks, ported from weAndMe's task 51 (Tile, Row with its switch and chosen kinds, BottomButton with `inCard`, RoundButton, Segment at 44 pt, Stepper, DateStep, TimeStep, Choice, MoreGroup, Facts, PageAnswer, WhatIsRow with its What is this? page, Ask, Page) and `stylesheets/sizes.ts`; Veličina teksta becomes Postavke › Prikaz › Veličina › Koliko veliko? (§7.2); Tema onto Segment; the word colours read at 4.5 : 1 (weAndMe's values); the shared sheets' small texts to 12.5 **Built 2026-12-08 (not yet checked on the phone).** Where things went: the 15 blocks in `components/` (Row with `toggle`, `external` ↗ and `chosen`; BottomButton with `placement="inCard"` and an off button's `reason`; Tile with `busy`, `disabled` and a person's stripe that always writes the name; DateStep `byDay` and TimeStep by 15 minutes for the event form beside weAndMe's parts); `stylesheets/sizes.ts` + `hooks/useSizes.ts` (`FONT_SCALES` moved, the provider re-exports it); `screens/SizeScreen` (`size`) and `screens/WhatIsScreen` (`whatIs`, public; with no text and one article the row opens the article); Postavke › Prikaz: Tema a Segment, Veličina a Row (A item 299: the same storage, route, factors and reset; 296–298 and 300 unchanged). Word colours: weAndMe's three light shades, 40 blue word styles in 26 files onto `linkColor`, the two `warning` fills onto `warningFillOf`. Small texts: 21 styles of ChildrenScreen, MessagesScreen, ListRow and Početna's update label to 12.5. Found: none of the help articles names Veličina teksta; no other repo's test reads the provider's line; react-native-web 0.21 ignores `accessibilityState`, so the blocks say their state in `aria-*`; a held Stepper is the one repeating timer a component runs (the covered-screens test names it). |
| 47 | `47-onehand-frame-headers-tab-bar-klub-bar-wide-window.md` | The frame, ported from weAndMe's task 52: the tab roots' large title with 44 pt round buttons (no dead pill), the tab bar at 52 / 24 / 12 pt with a readable OFFLINE, the club bar as a 56 pt row, ScreenHeader's 44 pt targets with testIDs, the ready bar, HelpLink as a row, the get-the-app bar, ListRow at 56 pt; the wide window's centred 600 pt column and Esc for Natrag **Built 2026-12-08 (not yet checked on the phone).** Where things went: `AppHeaderNav` takes `title` + `actions` (the title a heading on the left, 20 pt shrinking to 11.4 at the least; the actions `RoundButton`s 44 · 44 · 52, 10 apart, `header-<key>` kept; the 🔔's count the badge, 11 · 12.5 · 15 pt, and in words "Obavijesti, nepročitano: 3"; the pill, the default set and `activeActionKey` gone; 👤 kept on Izbornik for task 48; `menu.title` "Izbornik"); `AppFooterNav` places 46 · 52 · 61 sized by their label, glyphs 21 · 24 · 28.5, labels 11 · 12 · 14 on one line, the bottom padding the inset; "Klub" all-white words (the 0.85 white went), offline OFFLINE in white over the places; light `headerTextMuted` #646b7a (`shared.test.ts` `CHANGED`); `KlubBar` a 49 · 56 · 66 row (16 / 15 pt), one `Pressable` with "Promijeni ›" only with several clubs; `ScreenHeader` 44 · 44 · 52 targets 10 apart, `header-action-<id>` on every action (`add`, `save`, `edit`, `readAll`, `info`, `send`, `create`), a word never under 11 at Manja (0.85); `UpdateReadyBar` ≥ 50 with Kasnije · Ponovno pokreni (right) at 44, wrapping; `HelpLink` a `Row` with the article's summary (`help-link-<id>`); `GetAppBar` ✕ a `RoundButton` (`get-app-hide`) and Preuzmi 44 (`get-app-download`); `ListRow` rows 49 · 56 · 66, cards 10 apart, `ListIconButton` 44; `utils/wideLayout.ts` + App.tsx `AppColumn` (the column above 700, the same rule on a native iPad; the slip's barcode by `appWidthAt`; Postavke' and Page's 680 columns gone); Esc in App.tsx through `accessibilityBack` (web only; nothing on a tab or while a question is up); a covered layer `inert` on the web, so Tab goes through what is drawn. Tests: `__tests__/frame.test.ts`, `utils/__tests__/wideLayout.test.ts`, A4 / A6 / A8 in `accessibility.test.ts`, `RoundButton` off `WAITING`. Found: on the web Tab went through the covered tab's header and tab bar (under a pushed screen) before its ‹ Natrag: fixed with `inert`; no demo account has club roles in two clubs (`tata.kovac@` only KK Primjer's), so "Promijeni ›" was seen on a throwaway database with an added role; Danas' event card holds the "📋 Evidencija" chip, a button inside a button that React reports in a dev build (task 50 rebuilds Danas); "3 nepročitane" in Croatian needs a plural form, so the 🔔's words are "nepročitano: 3" (one form, the app's rule); the help's "Počinje na:" said POČETNA / IZBORNIK (now Početna / Izbornik, as the tab bar). |
| 48 | `48-onehand-home-and-menu.md` | Početna: Za koga, the notice tiles and their pages, the next occurrence tiles with Dolazim · Ne dolazim, Za platiti, Treba vas, the Klub tile, the announcements and polls as rows, Više, Što je ovo?; Izbornik: the account tile, the mode tile, the rows of each role first and the paperwork under Više (`utils/menuView.ts`: every role sees exactly today's rows), Obavijesti kluba **Built 2026-12-08 (not yet checked on the phone).** Where things went: Početna (`screens/HomeScreen` on a `Page`, its rules `utils/homeTiles.ts`): the greeting (`home-greeting`, A 39); Za koga a `Segment` with one child, a `Row` → **Za koga?** (`screens/PersonPickScreen`, NavScreen `personPick`, no address) with more, none without a child (A 40, 42: the note under it and in Što je ovo?); the notices as tiles → inner levels: Uvjeti (its page with the two ↗ rows and Prihvaćam, a failure now said; A 33), Obavijest (Sakrij; 34), Nova verzija (phones; the deadline's tone and word; Sakrij zasad · Ažuriraj; 35), Poziv kluba per invitation (its page draws `ClubInvites only` until task 60; 36), Čeka vas poziv (→ Moja djeca; 37); the next occurrence at most two tiles with `RsvpButtons placement="inCard"` (Dolazim · Ne dolazim, 50 pt; a needed reason opens the old box until task 49), a third a row, Cijeli raspored a row (45); Za platiti per member with something open (49; "Sve je podmireno." only in Članarine i uplate); Treba vas (48: one warning's tile opens its place, more a page of rows; the medical dot's colour became its word); Klub (38) and Imam kod (44) tiles; at most five, the rest rows; the announcements (46) and polls (47) as `Row`s with their headings and Sve … rows; Više › Klubovi i članstva (its page; 44), Sve o djetetu (43), Moja djeca without a child (41); Što je ovo?. `components/HomeMedicalWarnings` went (Početna was its only user). Izbornik (`screens/YouScreen`, `utils/menuView.ts`): the account tile `menu-profile` (A 24; 👤 left the header), the mode tile (25, 26: "Način rada: Moje / Klub", `menu-klub-switch` / `klub-leave`, the rows Promijeni klub and Otvori konzolu ↗, the hints in Što je ovo? with Kako: Način „Klub”), the rows (27–30: the descriptions their lines, the badges their values "Nepročitano: 3" / "Poziva: 1"; the paperwork under Više; "Obavijesti kluba"). Who sees what: unchanged (`menuView.test.ts` holds every role and eleven mixes to the rows written out from 2026-12-08); no new API call, no medical read of Početna's or Izbornik's own. Found: Početna's three next events each had RSVP buttons, now the third is a row (answered in Termin, a tap more for that one: §2 says so); a demo parent with two children is `tata.kovac@` / `mama.kovac@` (Ema, Filip: the Za koga? row); Raspored drew Početna's old chip styles from `HomeScreen/styles.ts` (moved into Raspored unchanged, task 49 rebuilds it); `e2eTask05`'s check that the father sees no e-mail now leaves out his own (Izbornik's account tile shows it, §2); the UI scripts that read Početna's warnings (`11ui`, `25ui`) open Treba vas' page when it holds more than one, `12ui` reads the Za platiti tile's words; the update card's white on amber (3.8 : 1) went with it. |
| 49 | `49-onehand-schedule-event-rsvp.md` | Raspored (Segment, 44 pt week buttons, the rebuilt EventCard with the person's name in words and 50 pt RSVP); Zašto ne dolazi? a page whose Choice sends; Termin: the answer and Facts, Dolazi li?, Tko dolazi a tile → its page, Evidencija dolazaka a tile, Više › Uredi, Otkaži (Zašto? then the question), Vrati and Obriši asking **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 50–71): Raspored (`screens/ScheduleScreen` on a `Page`): Za koga as Početna's (a `Segment` `schedule-person-<key>`, a row → Za koga? with more children, the pick's note; A 50), Tjedan · Popis a `Segment` (`schedule-view-*`), the week a `PageAnswer` ("Ovaj tjedan" / "14.12. – 20.12.") with ‹ · Ovaj tjedan · › (two `RoundButton`s and a 50 pt button, off on this week; A 51), the days' headings ("Srijeda, 9. prosinca · danas"; A 52), the empty schedule's sentence in Što je ovo? and Popis' empty state on the page (53), a failed first read and a failed outside week as "Pokušajte ponovno" rows (`schedule-failed`, `schedule-week-failed`; 54), pull and the re-reads as before (55); `components/EventCard` a `Tile` with the person's stripe AND NAME always ("LUKA · NK PRIMJER"), the time, the title, place and meeting, "Otkazano: …" the alert tile, "Promijenjeno …" in its tone, the answer line in the tile (`utils/rsvpView.ts answerLine`; 56); `components/RsvpButtons` always BottomButton's 50 pt `inCard` pair (57) and **Zašto ne dolazi?** its page (`RsvpReasonPage`, an inner level of Početna, Raspored, Termin and Moja djeca; Bolest · Škola · Putujemo `Choice`s send at once, Drugi razlog typed, Pošalji: ne dolazi at the bottom, the API's sentence on the page; 58). Termin (`screens/EventScreen`, its rule `utils/eventView.ts`): the title in the top bar, "Uredi" → Više › Uredi termin (60); the load's failure with a retry row, the writes' errors on their pages, `event-done` in its tone (61); the card → a `PageAnswer` (cancelled: "Otkazano: …", `event-cancelled`) and `Facts` (the change, place, okupljanje, Protivnik, groups, Ponavlja se, Odgovor "Odgovorite do …" / "Rok za odgovor je prošao", the note); "Za ovaj termin ne prijavljuje se dolazak." in Što je ovo? (62); Dolazi li? cards with the 50 pt pair (63); Sljedeći termini the rebuilt cards with the day (64); the list → the **Tko dolazi** tile (`my.CanSeeReplies`) → its page (the three groups with counts, the answer in its tone and word, the 🩺 dot WITH ITS WORD, read once when Termin opens as before; 65) with "Dolazi · Ne dolazi" for `my.CanAnswerStaff` (66); the Evidencija dolazaka tile, "otvara se na dan termina" in Što je ovo?, neither on a cancelled one (67); Više (`my.CanWrite`): Otkaži termin → Zašto? → the question with Što otkazujete (a series with a day; Samo ovaj termin preselected) and Odustani · Otkaži i obavijesti, the whole series said without a day, the i18next label gone (68), Vrati termin asking (`Ask`, 69), Obriši termin asking with today's words and the series named (70); `e2eTask16ui`'s step 4 in the new order (71). Who sees what: unchanged (`eventView.test.ts`); no new API call; the medical read where, when and as often as before. Found: an e2e script's `el.click()` reaches a covered level's element too (pointer-events do not stop a scripted click): the scripts wait for the element of the level on top; Esc in a script is a dispatched `keydown` (`e2eTask16ui` uses it to leave Tko dolazi); Danas' button inside a button still errors in a dev build (task 50); `dayTitle` prints "09. 12." with a zero in Chrome's hr-HR (as before). |
| 50 | `50-onehand-today-and-events-list.md` | Danas: the answer, the Evidencija tile per today's sheet (the chip's job, one tap), Sljedeći termin, the role's count tiles, the week as rows, ＋ Novi termin a row, Više › Moje grupe and Što čeka upravu; Termini with Grupa: → Koja grupa?; the coach's day counted **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 72–82): Danas (`screens/KlubTodayScreen` variant `today` on a `Page`, its rules `utils/todayView.ts`): the header and the club bar as task 47 left them (72); the answer "Danas: 1 termin" / "Danas nema termina" with the next one ("16:30 · ⚽ Trening U9", "Sljedeći: Sutra 17:00 · …"); the tiles, at most five, in §2's order: **Evidencija** per occurrence with `AttCanWrite` or `AttMarked`, not cancelled ("0 od 10" · "⚽ Trening U9 · 16:30"; "· nije poslano" in its tone while taps wait; the chip's testID `klub-event-<e>-<d>-attendance` on the tile: the sheet in one tap; 81), **Sljedeći termin** (the next one to start without a sheet tile; "Sutra 17:00" · "⚽ Trening U11 · ✓ 2 · ✗ 1 · ? 9"), **Upisi** "1 za odobrenje" (PR SE; 74), **Dužnici** "37" · "dospjelo 1.909,00 €" (PR TR; 75), **Blagajna** "Brzi unos" (PR TR: KLUB_MENU's roles, a new `onOpenTreasury`; §6, 9), **Obveze kluba** "Kasni: 9" in its tone / "Otvoreno: 3" with the old line as its context (the board; 76) -- a sixth (the president's Obveze on a day with a sheet) a row under Više with the same testID; a count of 0 is no tile and keeps its old line on Što čeka upravu ("Upisi za odobrenje: 0", "Dužnika: 0 · …", "Nema otvorenih obveza."); the secretary's "Dužnici 37" a `Facts` line, no target, no amount (75); the week as `Row`s (the time, "⚽ Trening U11 · U11 · Glavni teren", "Promijenjeno vrijeme ili mjesto" its line, ✓ · ✗ · ? its value with words for VoiceOver, "Otkazano: …" in its tone; no target inside; 80) under the old headings ("Danas", "Srijeda, 9. prosinca"); **＋ Novi termin** a row after the week (`CanWriteAny`; 77; §6, 10); **Moje grupe** (C TM) a group of its own under the week, each group a row "U11" · "članova: 12" → the roster (73; drawn as its own MoreGroup titled Moje grupe rather than inside Više: the coach's only rows there); **Više › Što čeka upravu** (the board; an inner level): "Zahtjevi roditelja: 2 (u konzoli)" ↗, "Prijedlozi trenera: 1 (u konzoli)" ↗, the statement's line ↗ with "Treba uvesti" in its tone when late (no account, none imported, older than 10 days), "Stavke izvatka za pregled: n" ↗, "Zadnji obračun" · "202612 · nacrt" (text), the obligations' line → Obveze (74, 75, 76); Što je ovo? with the foot (its "📋 Evidencija" now "pločica Evidencija"; 82); a failed read a "Pokušajte ponovno" row (`klub-events-error`; 79); the spinner and the empty texts as before (79); pull to refresh and the bump re-read both calls (82). Termini (variant `list`): **Grupa: Sve grupe** a row → **Koja grupa?** (an inner level, `Choice`s, a tap picks and goes back; 78), the Evidencija tiles of its rows (the chip was on Termini's cards too: kept one tap there, not only through Termin), the same rows for four weeks, **＋ Novi termin** its bottom button (77). Who sees what: unchanged (`todayView.test.ts`: each role's tiles and lines from the API's parts, Blagajna by KLUB_MENU); no new API call, no medical or criminal-record read. Counted (the web build, `webPage.mjs` one click each): the sheet, the occurrence, ＋ Novi termin, a group's roster (trener1@), Upisi, Obveze (predsjednik@), Dužnici (blagajnik@) 1 → 1 each; the roster and the president's Obveze row after a scroll. Found: the president's day has six tiles (a sheet today, Sljedeći, Upisi, Dužnici, Blagajna, Obveze), so Obveze is a row; `components/KlubTodayCards` went (its testIDs moved; `e2eTask25ui` reads the tab and clicks `klub-today-obligations-open`, `e2eTask16ui` reads the counts from the row); the treasurer gets no occurrences from `Mine=1` (the API's, unchanged); the demo accounts keep Croatian, so English was looked at after Postavke › Jezik aplikacije › English. |
| 51 | `51-onehand-attendance-sheet-and-dolasci.md` | The attendance sheet: Svi prisutni the bottom button, four ≥ 50 pt statuses one tap each, the medical dot with its word, the guest's page, coaches as switch rows, Odbaci asking, Više › Promjene; Dolasci: unsent and recent sheets as rows, Više › Brojke dolazaka; the field counted, offline tried **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 83–101): the sheet (`screens/AttendanceSheetScreen` on a `Page`, its rules `utils/sheetView.ts`): ‹ Natrag, "Evidencija dolazaka", the club bar, the restart's hold (83); the spinner, the error a "Pokušajte ponovno" row (`attendance-error`), the offline line in its tone (84); the banner (`attendance-unsent`) with **Pošalji sada** and, on a refusal, **Odbaci** as 50 pt `inCard` buttons, **Odbaci asking on the page** (`Ask`, `attendance-discard-ask`: "Odbaciti neposlane dodire?" · Odustani · Odbaci; 85); the occurrence a `PageAnswer` (`attendance-occurrence`) with the counts as its line (`attendance-counts`), "Otkazano", the read-only reason and a coach's "Možete mijenjati do" as `Facts` (86, 88); **✓ Svi prisutni (n) the page's bottom button** while anyone is unmarked, for a writer (`attendance-all`; 87); each player a card: the name, the RSVP, "više nije na popisu", the guest's group, **the 🩺 dot with its word** (the same one read per opening), the status in its tone with its word exactly as before, an absent card on a red surface (89); **✓ Tu · Kasni · Ispričan · ✗ Nema** as `BottomButton` `inCard` pairs, 50 pt, 10 apart, one tap each (90); Ispričan's reason a 50 pt field with Spremi beside it (91); **＋ Dodaj gosta iz druge grupe** a row → its inner level (the search autofocused, Traži at the bottom, the hits as rows; 92); Treneri prisutni: switch rows ("Prisutan" / "Bez oznake" / "Odsutan": Row's switch kind got its own `words`), a read-only sheet's coaches as `Facts`, **Ostali treneri kluba (n)** a row (93); **Više › Promjene evidencije (n)** → its inner level (the log as `Facts`; 94) with "Evidencija prvi put spremljena …" as the row's line and the page's first line, the foot and two new hints (the guest, the coaches) in Što je ovo?, pull to refresh (it still sends; 95). Dolasci (`screens/KlubAttendanceScreen`; title still "Evidencija"): ‹ Natrag, the club bar, pull, the bump (96); the answer ("Nije poslano: n" in its tone / "Zadnjih 7 dana: n termina"), **Nije poslano** each sheet a row → the sheet (where a refused one's Odbaci asks; Dolasci' unasked red "Odbaci" went), **Pošalji sada the bottom button** (97); **Zadnjih 7 dana** rows ("Evidentirano: n od m" good / "Evidencija još nije vođena" warn, "samo pregled", "nije poslano" on their own line under the words; 98); **Više › Brojke dolazaka** (an inner level): Ovaj mjesec · Sezona a `Segment`, **Grupa:** a row → **Koja grupa?** (a nested level, `Choice`s; 99), per group and per kind as `Facts`, each player a row → the member, the coaches as `Facts` (100); the error a retry row, the spinner, the foot in Što je ovo? (101). Who sees what: unchanged (`my.CanWrite` / `WriteCode`, the icons' `my.CanSee`, `ClubAttendanceStats`, KLUB_MENU's PR SE C TM); no new API call; the medical read where, when and as often as before (one `useMedicalIcons` per opening of the sheet, never on a pull, the bump or a timer; Dolasci none). Counted (the web build, `webPage.mjs` one click each, before → after): the whole group 2 → 2, then one absent 3 → 3, one absent 2 → 2, one late 2 → 2, an excused reason 4 → 4, Pošalji sada 2 → 2, through ☰ › Dolasci 3 → 3, a guest (from the sheet) 3 → 3, a coach present 1 → 1. Found: **four status buttons never fit one row on a phone** (§2's note: about 400 pt needed, 361 there), so two rows of two everywhere but the wide window; a covered `SwipeBackWrapper` level is frozen, so rows that load under Brojke dolazaka draw on the way back (`e2eTask17ui` waits for the last 7 days' row before opening it); Dolasci' group chips vanished once a group was picked (the numbers then hold that group only): the Grupa: row stays while a group is picked; "Svi prisutni" marks only the coach who taps it present, not the group's other coaches (the hint says so). |
| 52 | `52-onehand-groups-roster-member-search.md` | Grupe as rows; the roster (the dots with the row's words, the RSVP's VoiceOver words fixed, the chat rows, the warnings' page, the parents' chat switch asking when off); the member (Facts, rows → Članarine, Dolasci, Liječnička svjedodžba = Prikaži, Nazovi and Pošalji e-poštu); Članovi  **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 102–123): Grupe and Popis grupe (`components/GroupsList`, now the whole `Page`, its rules `utils/rosterView.ts`): the header, ❓ 🔔, the club bar, ‹ Natrag, the API's rows as before (102); "SEZONA 2026/27" a heading, the empty texts as before (103); each group a `Row` (`group-row-<id>`: the name, the sport, born years, place and the coaches its line, "Članova: 12" its value, **"neaktivna" in words** where the opacity alone said it; 104); the spinner, a failed read a "Pokušajte ponovno" row, pull, `club:changed` (105). The roster (`screens/RosterScreen`): ‹ Natrag, the group's name, the club bar, pull (the medical icons' one re-read, a logged look, as before; 106); the answer (`roster-group`) and **Sljedeći termin a `Tile`** "Sutra 17:00" · "⚽ Trening U11" → Termin (`roster-next-event`, a new `onOpenEvent`; 107); the warnings **a row** "⚠️ Upozorenja registra trenera: n" (one form for every number) → its inner level, the lines as `Facts` with their testIDs, the API's `my.CanSee` (the president and the secretary, as before; 108); **Razgovor grupe (n) / Razgovor roditelja as rows** (`components/ChatLinks.tsx` `GroupChatRows`, the reads `useGroupChats` as before) and the switch **a switch `Row` under Više** that **asks on the page when off** (`Ask` `roster-parents-ask`; shown to all, the API decides: 117841; 109); the error a retry row, the spinner, the empty text (110); the legend → **Što je ovo?** (111); each member a `Row` (`roster-row-<id>`: the name, the birth line where it came; 112) with **the three dots in its slot and, beside them, what needs attention in words, each part in its own tone** ("📅 bez odgovora · 🩺 istekla · 💶 duguje dugo", green "sve u redu"; nothing for a grey dot; `roster-attention-<m>`), the dots following Veličina, **VoiceOver reading each dot with its own words** (`dotSaid`: the RSVP "dolazi / bez odgovora / ne dolazi"; `roster-icons-<m>-<kind>-<state>` kept; 113); "Članova u grupi: n" under Više, the re-read on `club:changed` never medical (114). The member (`screens/MemberScreen`): ‹ Natrag, "Član", pull, the spinner, the error a retry row (115); the answer (the name, "Članski broj 5 · bivši član") and the record as `Facts`, a line only when its field arrived, selectable, the old lines' testIDs through Facts' new fourth element (116); **Poruka igraču i roditeljima** a row (`member-chat`, a current member; the API's refusal under it in red; its hint in Što je ovo?; 117); **Članarine** a row with the state's word (`member-fees-open`) → its page (MemberFeesBlock `member-fees`: the card, owes or one word as the API's `View`; **Naplati gotovinu its bottom button** on the card, `member-fees-cash`; the two hints in Što je ovo?; a failure a retry row; 118); **Dolasci** "Ovaj mjesec: 2 od 2" → its page (`member-attendance`, PR SE C TM as before; 119); **Liječnička svjedodžba** → its page, **the row being "Prikaži"** (PR SE C as before; the closed note its line until opened; MedicalBlock's staff variant `opened`, what it read `kept` on the member's page; 120); **Nazovi: …** and **Pošalji e-poštu** rows per contact (↗, 56 pt, 10 apart; a contact without either a line to read), **Više › Grupe** and **Povijest grupa** (PR SE) as rows to their pages, "Podatke člana uređujete u konzoli." in Što je ovo? (121). Članovi (`screens/MemberSearchScreen`): ‹ Natrag, "Članovi", the club bar, **the field 50 pt** (debounced, max 60 as before; 122); "Sadašnjih članova: n" / "Pronađeno: n" its line at 15 pt with the spinner, a failure a retry row, each member a `Row` ("br. 5 · U11 · 2016. godište · bivši član", never cut), the empty texts, no pull (123). Who sees what: unchanged (`rosterView.test.ts` holds the old role lists and each `View`); no new API call; **the medical reads as before**: the roster's icons once per opening and on a pull (never `club:changed`), the member's certificate on a tap only, once per opening of the member's page. Counted (the web build): a member's fee state from the roster as `trener1@` 1 → 1 (from Grupe: U11; the row's line says it in words, a second tap on the member until now), Naplati gotovinu as `blagajnik@` from the member 1 → 2 (Članarine, then its bottom button; §2 allows it). Found: the RSVP's VoiceOver words were the fee's (fixed); the parents' switch closed unasked (fixed); MemberFeesBlock and AttendanceBlock drew nothing on a failure (a refusal still draws nothing, a failure is said); the warnings come to the president and the secretary (the API's `CanSee`), not the whole board; most rows say "📅 bez odgovora" before the next event's deadline (orange, the legend's "needs attention"); `e2eTask12ui`, `14ui` and `15ui` open the Članarine row first. |
| 53 | `53-onehand-event-form-and-coach-profile.md` | The event form one question per screen with DateStep / TimeStep, the only group preselected, the summary, the clash page's way back, leaving asks; Moj profil trenera with Što mijenjate? **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 124–140): **Novi termin / Promjena termina** (`screens/KlubEventFormScreen`, its rules `utils/eventFormSteps.ts`, the pages nested levels): ‹ Natrag goes back a page, and at the first **leaving with answers asks** ("Odbaciti termin?" / "Odbaciti promjenu?" · Odustani · Odbaci: the form is a level over an empty one, so the swipe, Android back, Esc and VoiceOver's Z ask too; nothing changed = it closes), the title as before, the top bar's Spremi → **Spremi termin / Spremi promjenu the summary's bottom button**, the spinner the loading page, the messages above the button (124); **Što mijenjate?** the first page of a series' edit opened with a day (Choices; "Samo ovaj" with its hint as its line), a row on the summary, without a day "Svi termini" a line; another scope after the day / times / place / note were edited asks ("Prijeći na „Svi termini”?"); "Samo ovaj" keeps the day, times, place and note editable, the rest off, the series' and RSVP's rows hidden, as before (125); Vrsta a row → six Choices, Naziv a row → typed (120, its placeholder), **Koja grupa?** rows with ✓ and Dalje (the only group I may write preselected and the page skipped), Protivnik a row (a match) → typed (126); **Gdje?** the places as Choices that go on, Drugo mjesto → typed with its placeholder (127); Dan / Prvi dan a row → **Koji dan?** (`DateStep byDay`; **Drugi dan…** typed, shown and read D.M.YYYY in both languages, the placeholder the app's text: §7.1 found 3 fixed), Početak / Završetak a row "Vrijeme" → **U koliko sati?** (two `TimeStep`s ± 15 min from 17:00 / 18:30; an off-grid time kept), Završava drugi dan a row → a DateStep with Završava isti dan (128); Okupljanje a row → five Choices, Napomena a row → typed (1000) (129); **Ponavlja se svaki tjedan a switch row on the summary** (it fills the weekday and Do + 90 as before), "Dani i zadnji dan" a row → the weekdays as switch rows and Do a DateStep (130); Pitaj tko dolazi a switch row, "Rok i razlog" a row → the four Choices and the reason's switch row, the reminders' hint in Što je ovo? (131); the foot in Što je ovo?, each check's sentence above its page's button (noGroup on Koja grupa?, endBeforeStart on U koliko sati?, noDays / badUntil on the days' page, all of them on the summary, badDay on the typed day; badTime stays as the guard), a failed save above Spremi, **"Termin se ne može učitati." a retry row with no Spremi** (§7.1 found 2 fixed) (132); **Spremljeno** (`klub-event-form-saved`): "Spremljeno" with "Grupa je obaviještena (n)." (the old sentence split; `savedTold` went), the clash card as before (8 lines, "… i još n", its hint), **Promijeni vrijeme ili mjesto** a row back to the summary that saves the same event (a new one's id, the split series, the same occurrence), **Gotovo** the bottom button; nothing to show: straight back (133); the testIDs kept on what does the same (`klub-event-form`, `-kind-<k>`, `-opponent`, `-group-<id>`, `-place-<id>`, `-day` = the typed fallback, `-start` / `-end` the TimeSteps' prefixes, `-save`, `klub-event-clashes`) and `e2eTask16ui` walks the pages (134). **Moj profil trenera** (`screens/KlubCoachProfileScreen`, `utils/coachProfileView.ts`): ‹ Natrag, the title, the club bar, pull (**it never resets an open proposal**: the draft lives apart), the spinner, the error a retry row (135); "Prijedlog je poslan. …" in the success tone on the page, **a failure in the danger tone** above Pošalji (§7.1 found 3 fixed) (136); the name and my groups (or "Nemate grupa …") the answer, the 13 fields as `Facts`, "Klub još nije ništa upisao." a line (137); "Nema upozorenja." a line or **Upozorenja (n) a row → its page** (each warning in words with its group), "Upozorenja ništa ne priječu; …" in Što je ovo? (138); **Moji prijedlozi a row** (the latest state its line) → its page, no withdraw (139); **Predložite izmjenu the bottom button** (`my.CanPropose`) → **Što mijenjate?** (each field a row with its value and "U profilu: …" when changed; Registar, Pedagoške, Ugovor switch rows) → each field's page: a `Stepper` (Razina 1–5, Razina mentora 3–5, the hours 0–2000, "Nije upisano" below), a `DateStep` in the API's range ("Nije upisano", "Odaberite datum" when empty), typed (Broj u Registru, Mentor, Licencija, the DTO's lengths) → **Pošalji prijedlog**, only the changed fields as before, off until something changed; Odustani is ‹ Natrag, which asks with changes ("Odbaciti prijedlog?"); "Datume upišite kao GGGG-MM-DD." went with the typed dates; the formHint in Što je ovo?; `coach-profile-*` kept or moved with their elements, `e2eTask21ui` changed (140). Who sees what: unchanged (the form's groups by `CanWrite`, writers by `CanWriteAny` / `CanWrite`, the team manager's setting in `EventWriteCheck`; Moj profil trenera C TM by the API (117904), the proposal by `CanPropose`, my own warnings and proposals only); no new API call; no medical or criminal-record read on either screen. Counted (the web build, trener1@ with one group on a throwaway database): **a training tomorrow 17:00–18:30 at the usual pitch 4 → 3** (＋ Novi termin, Glavni teren, Spremi termin); another day and time: 3 field taps and ≈ 43 keystrokes → the Dan row, + (a day each), Gotovo, the Vrijeme row, + / − by 15 min, Gotovo, no typing; weekly +1 → +1 (the switch row). Found: §2's walk lists Koji dan? and U koliko sati? before Gdje?, but its own count (3 taps) needs them off the way: **the walk asks only what has no answer** (the group, the place) and the day and the times, which carry today's prefill, are the summary's rows (§2's note below; ORDERTODO §54); §6, 25 says birth dates are typed, §2 and the task say DateStep for the coach's dates: Datum rođenja is a DateStep starting 30 years back (held − / + repeat); the first form to draw DateStep and TimeStep, so `WAITING` is empty; the clash card's amber fill moved to the form's `styles.ts` (the tone test follows it). |
| 54 | `54-onehand-messages-list-thread-composer.md` | Poruke' Segment (no longer stacked), Klub: → Koji klub?, the rows; a conversation (system lines in words, "… piše" that goes); a tap on a bubble opens the message's page (Reakcija, Odgovori, Kopiraj, Prijavi with its question, Obriši asking); the chat poll's 56 pt rows; the composer at 44 / 50 pt, a draft asks **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 141–158): the list (`screens/MessagesScreen` on a `Page` in the tab; its words `utils/chatView.ts`): the header as task 47 left it, **✏️ always Nova poruka** (it also shows Razgovori; the writers' ＋ Nova obavijest / anketa stay in their segments for task 55; 141); the club bar in "Klub"; "Moje" with several clubs **Klub: Svi klubovi** a row (`chat-filter`) → **Koji klub?** (`Choice`s, `chat-filter-<club>`, chosen and said; 142); **Razgovori · Obavijesti (n) · Ankete (n)** one 44 pt `Segment` (`messages-segment-*`, the counts as before, remembered as before; 143); a failed read a "Pokušajte ponovno" row (`chat-list-error`), "Više niste u tom razgovoru." a line, the spinner, the empty text a helper sees (144); each conversation a `Row` (`chat-conv-<id>`: the glyph or the initial sized from the row, the title, "🔕 utišan" / "🔒 samo čitanje" in words, the club, the last line with a system line in words, the time its value, **bold and a `badge` "nepročitano: n" while unread**, grey when muted; 145). A conversation: opening it as before, ‹ Natrag asks with a draft, **ⓘ a 44 pt round button `chat-info`** with "O razgovoru" (pressed early, its level opens once the view comes, as before; 146); **Starije poruke a row** (`chat-load-earlier`), the day lines and **the system lines in words** at 13 pt (147); the bubble as before, **a tap opens the message's page**, the long press the same (148); the photos as before (149); **the chat poll's options chosen `Row`s** (`chat-poll-option-<o>`, the count and voters their line, a tap votes / takes back, offered only open and writable), the notice, Glasalo; its Zatvori anketu moved to the message's page (150); **the reactions as text** under the bubble (`chat-reactions-<id>`; 151); "… piše" goes after 4 s (`chat-typing`), Kopirano., `chat-error`, `chat-readonly` with the API's sentence (152); **the message's page** (`chat-message-page`; `utils/messageActions.ts`, the old sheet's rules): the sender and the time, the message in full, Reakcija → the eight as `Choice`s (`chat-react-<emoji>`), Odgovori, Kopiraj, Zatvori anketu, Prijavi poruku, Obriši za mene, Obriši za sve (`sheet-*` kept; 153); **Zašto prijavljujete poruku?** (`sheet-<reason>`) → **"Prijaviti poruku?"** (Odustani · Prijavi `chat-report-send`) → "Poruka je prijavljena …" a line on the thread (`chat-reported`; 154); the questions on the page with the alerts' words, the 90-day sentence as before (155); the composer: the reply bar's ✕, a picked photo's ✕, ＋ and ↑ 44 pt RoundButtons, the field 50 pt, rule 6's notice word for word, ＋ → a page of three rows (`sheet-camera|gallery|poll`), **leaving with a draft asks "Odbaciti poruku?"**, the restart's hold as before (156); the picking and its sentences as before, the check before the picker (157); the poll form unchanged (task 55; 158). Who sees what: unchanged (`messageActions.test.ts` holds every row against the old sheet's code message by message; the list is the API's; read marks only in a direct chat); no new API call; no medical or criminal-record data. Counted (the web build, one click a tap): a quick message to the group as `trener1@` 4 → 4; the newest message as `mama.horvat@` 2 → 2; a report from inside a thread 4 with a hold → 4 taps (the bubble, Prijavi poruku, the reason, the question's Prijavi; the alert's OK became the told line on the thread). Found: the demo's U11 has no system line (the roster adds people silently; "Turnir Poreč" and the player conversations open with one); the reactions' line sat beside the bubble (the row's layout), now under it; somebody else's poll took the muted surface so its rows stand apart in dark; at Veća the segments' words take two lines; in English "Announcements (1)" broke inside the word in equal thirds, so the `Segment` got `fit="words"` (parts as wide as their words; the default stays equal); a multi-line field on the web is two lines high (react-native-web's textarea, as before). |
| 55 | `55-onehand-messages-info-new-chat-poll-photos-segments.md` | O razgovoru (members' pages, Dodaj odabrane and Ukloni asking, switch rows), Nova poruka (the minor's offers on a page), the chat's poll form one question per screen, the photo viewer's buttons; the Obavijesti and Ankete segments with their bottom buttons and failure states **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 158–171): **the chat's poll form** (`PollForm`, levels nested in it; `utils/chatPollForm.ts`): Pitanje (`chat-poll-question`, the keyboard up by itself) → Odgovori (`chat-poll-answer-<i>`, Return to the next, ✕ 44 pt from the third, ＋ Dodaj odgovor a row) → Jedan ili više odgovora? (a Segment) → Anketa se zatvara (five Choices, "Svi u razgovoru vide tko je što odabrao.") with Pošalji; each Dalje says why it is off, ‹ Natrag a step, leaving with something typed asks "Odbaciti anketu?" (the thread's Back handed to the form), the body as before, 117817 / 117818 the API's sentence above Pošalji (158). **O razgovoru** (`ChatInfoPanel`, `utils/chatInfoView.ts`): the answer the title and the club (the 72 pt avatar went), the error, the roster's rule texts, the minors' card (`chat-info-minors`) and the closed card as text (159, 160); **U razgovoru: n** (`chat-members`) → the members as rows (`chat-member-<user>`: "(Vi)", "mama · Luka", "trener", "🔒 dodan sam" in words, rule 2's hint under them) → each member's page with **Ukloni iz razgovora** (CanManage, not me, not auto) asking "Ukloniti … iz razgovora?"; **Naziv razgovora** (CanManage) a row → typed, Spremi at the bottom (161); **Dodajte osobe** (CanManage; `chat.people` read when its page opens, a failure a retry row, "Svi koje možete dodati …" when none) → chosen rows with why → **Dodaj odabrane** asking "Dodati odabrane osobe (n)?" with the old hint as its body (162); **Utišaj razgovor** a switch row (`chat-mute`) with its hint; **Izađi iz razgovora** (`chat-leave`, CanLeave) and **Obriši razgovor kod mene** (direct, custom, player, not auto; its hint the row's line) asking with the old alerts' words; the roster's kinds offer neither, as before (163). **Nova poruka** (`NewChatPanel`, `utils/newChatView.ts`): ‹ Natrag (it said Odustani), the title by the mode; Klub: … a row → Koji klub? (the chips had no state); staff's **Nova poruka · Novi razgovor** a Segment (`chat-new-direct|custom`); Novi razgovor: Naziv razgovora (`chat-new-title`) and its hint → Dalje → Tko je u razgovoru? (chosen rows) → **Otvori** (`chat-new-open`); the direct mode's two hints as text (164); the search 50 pt; no club = "Nema kluba u kojem možete pisati poruke." (it spun forever), a failed read a retry row, "Nema osoba …", the people as rows with why (`chat-person-<user>`), staff first: the API's `chat.people` (165); a tap opens a private chat (rule 4); 117806 on a minor player → the offer on the page with the dialog's words, **Odustani · Poruka igraču i roditeljima** (`chat-minor-ask`, `chat-minor-yes`; 117829 / 117830 / 117843 its answer on the page); a minor's tap on staff → the same page with "Otvori razgovor s roditeljima" where such a player conversation is on their list, else the API's sentence and Natrag; the other refusals a line; Novi razgovor's refusals (117823–117825, 117842) above Otvori (166). **The photo viewer**: the swipe kept and ‹ Prethodna · Sljedeća › (`chat-photo-prev|next`, off at the ends), a tap on the photo closes, "2 / 5" (`chat-photo-count`), ✕ a 44 pt RoundButton (`chat-photo-close`), the caption, a failed photo "Fotografija se nije učitala."; no zoom, save or share, as before (167). **Obavijesti** (`messages-announcements`): ＋ Nova obavijest the segment's bottom button (`messages-announcement-new`, `mayAnnounce` unchanged), a spinner while the read runs, "Obavijesti se nisu učitale." with Pokušajte ponovno after a failure, "Još nema obavijesti." only when the read came back empty (168). **Ankete** (`messages-polls`): "Anketa: savjetodavno, nije odluka kluba" the segment's line (`messages-polls-notice`), ＋ Nova anketa its bottom button (`messages-poll-new`), the same states (169). **AnnouncementRows** (`ann-row-<id>`; Početna's `home-ann-<id>` untouched): `Row`s, 📤 / 📣 the Row's glyph, the title with 📎, bold until opened, "ispravljeno · povučeno · otvorilo 12/14" first on the line, then the club, the author, when and the excerpt, "Novo" on the right (the ●), "❗ Važno" in the danger tone ("Novo" under it while unopened), an important unopened one first; withdrawn no longer dimmed (170). **PollRows** (`poll-row-<id>`; `home-poll-<id>` untouched): `Row`s, 📤 / 🗳️, the question bold while it waits, "čeka vaš odgovor" first on the line, then the club, the author, the state, "odgovorilo 9 od 14" on mine and "savjetodavno", the line whole; open-and-unanswered first; never for a helper (the API's) (171). Who sees what: unchanged (`chatInfoView.test.ts` holds O razgovoru's rows in 84 cases against the old panel's code; `messagesSegments.test.ts` the writers); one read more, on a tap only (a minor's tap on staff reads that club's player conversations on their own list); Dodajte osobe's people read when its page opens; no medical or criminal-record data. Counted (the web build, `trener1@` in Klub on a throwaway database): **the announcement form from the Poruke tab 3 → 3** (Poruke, Obavijesti, ＋ Nova obavijest); **a poll in a conversation 8 → 9** (Poruke, U11, ＋, Anketa, Dalje, Odgovor 2, Dalje, Dalje, Pošalji: three Dalje, two field taps fewer; 8 with Return from Odgovor 1). Found: the thread's poll rows already had `chat-poll-option-<option>`, so the form's answers are `chat-poll-answer-<i>` (a script fill hit a bubble); a fast second edit lost the first answer (the form now updates from its current draft); a poll row's "čeka vaš odgovor" on the right squeezed the line until "savjetodavno" was cut (§4: now first on a whole line); on the web the chat's photos never load (react-native-web's Image sends no `Authorization`; the thumbnails were blank before) and the viewer now says so; the API's 117806 sentence speaks to an adult when a minor sees it (`ORDERTODO.md` §56). |
| 56 | `56-onehand-announcements-page-list-form.md` | Obavijest (the body following Veličina, Više › Prije ispravka, Tko je pročitao, Ispravi, Povuci asking on its page); Obavijesti kluba; Nova obavijest: the message on the page, Kome a row, Više › Slike and Važno, Pošalji at the bottom; the quick announcement 6 → 5 **Built 2026-12-08 (not yet checked on the phone).** Where things went (A 172–182): **Obavijest** (`screens/AnnouncementScreen` on a `Page`, its rules `utils/announcementView.ts`): ‹ Natrag, "Obavijest", a failed read a "Pokušajte ponovno" row (`announcement-error`), opening it calls `seen` once for a recipient's first open, as before (172); the answer "❗ Trening u subotu" · "NK Primjer · Ana Horvat, trener · 13.11. 14:05" (`announcement-title`), "Obavijest je povukao/la …" in the danger tone (`announcement-withdrawn`), "✎ Ispravljeno …" in the warning tone (`announcement-corrected`), the body a card that follows Veličina (`announcement-body`; it was an inline 16 pt), or for a recipient of a withdrawn one "Obavijest je povučena: …" (173); the files as `Row`s "📎 name" ↗ ("Otvara se…" while shared; the two alerts that report stay) and `Facts` Za and Dobili ste je kao (174); **Više**: Prije ispravka (n) → its page with the old texts (175); Tko je pročitao · "Otvorilo 12 od 14" (the row kept `announcement-seen-toggle`; only when the API sends the counts: `my.CanSeeSeen`) → its page: the answer and "E-poštom poslano: n", each person a card, names and relations, never a contact (176); Ispravi → the correction and **Povuci obavijest** → its page asking ("Povući obavijest?", the old hint, Razlog (nije obavezno) typed, **Odustani · Povuci obavijest**; it was an inline panel with no cancel and a white spinner on pale red), `my.CanManage` (177). **Obavijesti kluba** (`screens/KlubAnnouncementsScreen`): ‹ Natrag, "Obavijesti kluba", **the club bar** (none before), pull with its spinner only while pulling and the first load's spinner only before any rows, "Obavijesti: n" the answer with "Klub je u pripremi: …" as its line where `access.CanWrite` ≠ 1, **＋ Nova obavijest the bottom button** (`klub-announcements-new`, `CanWrite`), a failure a retry row, "Klub još nema obavijesti.", each one a `Row` (`klub-announcements-row-<id>`: "ispravljeno · povučeno · otvorilo 12/14" first, then the targets, author, when, the line whole; "❗ Važno" on the right in the danger tone; no longer dimmed), at most 100 as before (178). **Nova obavijest** (`screens/KlubAnnouncementFormScreen`): ‹ Natrag and the swipe, Android's back, Esc and VoiceOver's Z **ask with something typed or a picture picked** ("Odbaciti obavijest?" / "Odbaciti ispravak?", **Odustani · Odbaci**; it discarded unasked), the titles, the spinner, the correction's note and the setup note as lines (179); **Naslov** (autofocused, Return → Tekst) and **Tekst** on the page, **Pošalji / Spremi ispravak the bottom button above the keyboard**; **Više › Slike** "0 od 5" → its page (**Odaberite slike** at the bottom, each picture a row with Ukloni: the 12 pt "remove all" went), "PDF privitke dodajte u konzoli" in Što je ovo?, **Važna obavijest a switch row** with its hint (180); **Kome** a row with the audience prefilled as before and the preview's count as its value ("U11 · roditelji · 14 osoba") → **Kome?** (the scopes a `Segment` where offered, the sections or groups as chosen rows with "Članova: n", "Nema grupa koje možete odabrati.", the four audiences as switch rows with their hints, Uprava with `MayBoard`, the preview's two lines, the hint in Što je ovo?, **Gotovo**) (181); why it is off above the button (the old chain, `klub-announcement-blocked`), a failed send above it, after sending the announcement opens (182). The same fields are sent (`announcementFormFields`, `uploadFiles`, 120 s). Who sees what: unchanged (`announcementView.test.ts`: Obavijest's Više against the old cards for every mix of edits, counts, `CanManage`, a recipient and a withdrawn one; the prefill, the fields sent and the blocked chain against the old code on 3 000 random answers each); no new API call (Tko je pročitao's retry reads `seen-by` again on a tap); no medical or criminal-record data; `seen` once per opening (two recipients opened, one twice: "Otvorilo 2 od 14"). Counted (the web build, `webPage.mjs` one click a tap, a field not yet focused is a tap): **the quick announcement from Danas as `trener1@` with one group 6 → 5** (Poruke, Obavijesti, ＋ Nova obavijest, Tekst, Pošalji; Naslov focused on opening), **as `predsjednik@` to the whole club 6 → 5**, `trener1@` with two groups 7 → 8 (Kome, U11, Gotovo: the audience's own question, §2). Found: on the web App's "a push dismisses the keyboard" blurred a pushed screen's `autoFocus` (the field focuses on its mount, the parent's layout effect runs after): the form focuses Naslov again from its mount effect; the demo `trener1@` coaches two groups, so nothing is preselected for him; `e2eTask19ui`'s coach step takes the Kome row first. |
| 57 | `57-onehand-polls-and-decisions.md` | Anketa one question per screen with the answer's own asking page, Rezultati and Tko je što odabrao pages, Zatvorite anketu asking; Ankete; Nova anketa one question per screen; Odluke (the active club in "Klub"), Odluka read only **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 183–195): **Anketa** (`screens/PollScreen` on a `Page`, its rules `utils/pollView.ts`): ‹ Natrag, "Anketa", a failed read a "Pokušajte ponovno" row (`poll-error`); **the notice word for word on top** (`components/PollNotice`, both sentences, `poll-notice`) **and on each of its pages** (183); the question **the page's answer** (`poll-question`), "NK Primjer · Ana Horvat, trener · 13.11." its line, the kinds, the state (`poll-state`) and "Pitani ste kao …" lines (184); "Odaberite jedan odgovor" a heading, the options **`Choice`s** (one answer, 58 pt) or **chosen `Row`s** (several, 56 pt; `poll-pick-<o>` both), **Pošaljite odgovor the bottom button** (`poll-send`, off with "Odaberite …" above it: it looked enabled, §7.1 found 4) → **its own asking page** ("Poslati odgovor?", Vaš odgovor and the chosen answers, "Odgovor se šalje jednom …", **Odustani · Pošalji odgovor** `poll-send-no` / `poll-send-ok`, a failure on the page `poll-send-error`), sent ONCE with today's `glasService.answer(id, picked)`; answered: "Vaš odgovor" with "Odgovorili ste …" in the good tone (`poll-answered`) (185); the refusals the page's notice (`poll-cannot`) (186); **Rezultati a row** with "odgovorilo 9 od 14" (`poll-results`) → its page (the notice, the question, each option a card "✓ Subota · 9 (64 %)" with its bar, `poll-result-<o>`), or the line when they show (`poll-results-hidden`) (187); **Tko je što odabrao (n) a row** (`poll-people-toggle`) → its page (`poll-people`; a named poll's manager only: the API's `people`), the anonymous sentence a line (`poll-anon-no-names`) (188); **Više**: **Zatvorite anketu** a danger row (`poll-close`) → "Zatvoriti anketu?", "Odgovori se više ne primaju …", **Odustani · Zatvori anketu** (`poll-close-no` / `poll-close-ok`; it was unasked, §7.1 found 2), **Ova anketa je savjetovala odluku kluba** a row (`poll-decisions`) → Odluke (every club's, as before) (189). **Ankete** (`screens/KlubPollsScreen`): the club bar (it had none), "Ankete: 3" the answer with **the notice as its line**, the setup note a line (`klub-polls-setup`), the rows (`Row`s: the question, the state first, not dimmed when closed; `klub-polls-row-<id>`), **＋ Nova anketa the bottom button** (`klub-polls-new`, `CanAsk`), a retry row (`klub-polls-error`), the spinner only on the first load (190). **Nova anketa** (`screens/KlubPollFormScreen`, its rules `utils/pollFormSteps.ts`), **one question per screen**: **Pitanje** (the notice, `klub-poll-question`) → **Odgovori** (50 pt fields `klub-poll-option-<i>`, ✕ a 44 pt `RoundButton` `klub-poll-option-remove-<i>`, ＋ Dodajte odgovor a row `klub-poll-option-add`) → **Kome?** (Cijeli klub · Sekcije · Grupe a `Segment` `klub-poll-scope-<s>` where offered, the sections and groups chosen rows `klub-poll-section-<id>` / `klub-poll-group-<id>` with a coach's only group preselected, the audiences switch rows with their hints `klub-poll-<To…>`: **"Roditelji i skrbnici"** (§7.1 found 3; `polls.form.parents`, the announcements' "Roditelji i pratnja" stays), Uprava with `MayBoard`) → **Kako?** (Može se odabrati više odgovora and Anonimna anketa switch rows `klub-poll-multiple` / `klub-poll-anonymous`, Kada se vide rezultati a `Segment` `klub-poll-results-<w>`, Anketa je otvorena 1 · 3 · 7 · 14 · 30 d. half `Choice`s `klub-poll-days-<n>`) → **the summary** (the notice, a row per answer that reopens its step with **Gotovo**, the preview `klub-poll-preview` with "Pratnja ne dobiva ankete …" `klub-poll-helpers`, why it cannot go above **Postavite anketu** `klub-poll-blocked` / `klub-poll-send`, a failure on the page `klub-poll-error`); each step's **Dalje** (`klub-poll-<step>-next`) off with its reason above it ("Odaberite sekcije." for Sekcije, §7.1 found 3); leaving with a draft asks "Odbaciti anketu?" (`klub-poll-leave-ask`; it was lost unasked, §7.1 found 2); what is sent is the old `create` body (191–193). **Odluke kluba** (`screens/DecisionsScreen`, its rules `utils/decisionView.ts`): **"Klub" ☰ › Odluke shows the active club's decisions** under its club bar (`{ screen: 'decisions', activeClub: true }`; AppContent hands the id to the screen's `clubID`; it listed every club's, §7.1 found 3); "Moje" with several clubs **Klub: Svi klubovi** a row (`decisions-club`) → Koji klub? (`Choice`s `decisions-club-<id>`); the lead in Što je ovo? (`decisions-what-is`); each decision a `Row` (📜, the line whole, a replaced one not dimmed; `decisions-row-<id>`); the empties (`decisions-no-club`, `decisions-none`); one spinner on the first load (there were two), a retry row (194). **Odluka** (`screens/DecisionScreen`), **read only as before**: "zamijenjena odlukom …" a row to the newer one (`decision-replaced-by`), the number and title the answer (`decision-title`), "ispravlja odluku …" a row (`decision-replaces`) -- **a link I may not read says "Tu odluku vidi samo uprava."** (it was grey: §7.1 found 7) --, **the text following Veličina** (`decision-text`; an inline 16 pt, §7.1 found 6), the files `Row`s ↗ (`decision-file-<id>`), "Upisao/la … · svi članovi" a line (`decision-entered`), **Savjetodavna anketa** a row with its question, counts and the notice (`decision-poll`; "Niste bili pitani u toj anketi …" when the API says I cannot open it), the footnote in Što je ovo? (`decision-what-is`) (195). **Who sees what is unchanged**: every part is the API's (`my.IsRecipient`, `CanAnswer`, `IsManager`, `ResultsVisible`, `people`, `access.CanAsk`, `options`, `decisionsMine`, a link's `Visible`, the poll's `CanOpen`); no medical or criminal-record data on these screens. Answering from Početna as `mama.horvat@`: 4 taps before and after. `e2eTask24ui` step 3 taps the Rezultati row before reading a result. |
| 58 | `58-onehand-fees-slip-consents.md` | Članarine (charges as rows → Uplatnica or Podaci za uplatu, Više › Uplate, Kartica), Uplatnica (Kopiraj rows, Podijeli PDF at the bottom), Privole (one purpose per screen, switch rows, Više › Povijest) **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 196–213): **Članarine i uplate** (`screens/FeesScreen` on a `Page`, its rules `utils/feesView.ts`; the title as its Izbornik row): ‹ Natrag, a spinner on the first load, a failed read a "Pokušajte ponovno" row (`fees-error`), the empty sentence (`fees-empty`), pull and the re-reads on `club:changed` fees and `fees:changed` as before; **the lead in Što je ovo?** (`fees-what-is`) (196); **each member a row** ("Luka Horvat" · "NK Primjer · vi ste platitelj", the value "Otvoreno: 55,00 €" in the state's tone with "dospjelo 20,00 €" / "sljedeće dospijeće …" under it, or "Sve je podmireno." / "U pretplati: …" good; `fees-member-<m>`: the card was ≈ 117), **the footnote "Novac ide izravno na račun kluba …" stays on the page** (`fees-footnote`) (197). **The member's page** (`/clanarine/<member>`, the alerts as before): "Ukupno za platiti: 55,00 €" the answer (`fees-balance`) with the name and club its line, "duguje dugo: 20,00 €" in its tone and word under it (`fees-state`) (198); **Za platiti: each open charge a row** (the title, "plaćeno … od … · uračunat popust …" its line, the amount left its value in red when overdue with "dospjelo 15. 11. 2026." under it; `fees-plati-<c>` on the row inside `fees-charge-<c>`) → **its Uplatnica** where it has a reference (it was "Plati", ≈ 40), or **its Podaci za uplatu** level where it has none (`fees-pay-<c>`); "Nema otvorenih terećenja." (`fees-none-open`) (199); **the pay box's values** (11 pt labels, copied only by a long press) → **copy rows** on the Uplatnica and on Podaci za uplatu (Primatelj `fees-payee-<c>`, IBAN shown in groups, copied raw `fees-iban-<c>`, Model i poziv na broj `fees-reference-<c>`, Iznos `fees-amount-<c>`), "Klub još nije upisao račun: pitajte blagajnika." a line, **"Najlakše je barkodom …" in Što je ovo?** (its "Plati" now "dodirnite članarinu") (200); **Više › Ostala terećenja (n)** (`fees-earlier-open` → `fees-earlier`, each line with its state's word, a cancelled one struck and "stornirano"; `fees-earlier-<c>`), **Više › Uplate (n)** (`fees-payments-open` → `fees-payments`: the credit line `fees-credit`, each payment's method, day, "poništeno", "potvrda 2/2026" and amount `fees-payment-<p>`, **each cash confirmation's "Potvrda o uplati (PDF)" a row** ↗ `fees-payment-pdf-<p>`, its alerts as before; the hint in Što je ovo?) (201); **Više › Kartica (n)** (`fees-card-toggle` → `fees-card`: every line by day with "saldo …"; "Na kartici još nema stavki." when empty), **its hint corrected** ("Uplate s izvatka banke i u gotovini vide se ovdje čim ih klub upiše.", HR and EN) in Što je ovo? (202). **Uplatnica** (`screens/SlipScreen`): the error a retry row (`slip-error`); **a dead slip's state is the answer in its words** ("Plaćeno" good, "Otkazano", "Zamijenjeno", "Otpisano", "Plaćanje trenutačno nije moguće", "Klub nema račun za uplate", "Nema uplatnice"; `slip-state-<state>`) (203); **the answer "35,00 €" (32) with "Rok plaćanja: 31. listopada 2026." its line** (`slip-amount`; `slip-due` went into it), the club, the member, the charge and "Već plaćeno: …" a card (`slip-head`) (204); **the barcode as before** (PDF417 from the API, black on white in any theme, the app's width less the page's and card's padding, at most 640; `slip-barcode`), **its hint in Što je ovo?** (`slip-what-is`) (205); **Podaci za plaćanje: the five values exactly as the barcode carries them, each a copy row** (the whole row copies, "Kopirano" in the good tone for 2 s; `slip-copy-<key>`, the value `slip-copy-<key>-value`; it was a 32 × 76 pt button beside an 11 pt label), "Šifra namjene: OTHR" a line (206); **Podijeli PDF the bottom button** (`slip-share-pdf`, busy while it shares), **Više › Podijeli sliku barkoda** ↗ (`slip-share-png`, "Pripremam…" its line while it shares; each off while the other shares), their alerts as before, **the footnote "Novac ide izravno na račun kluba {{club}}; …" on the page** (`slip-footnote`), pull (207). **Privole** (`screens/ConsentsScreen`, its rules `utils/consentsView.ts`): the list (`consents`, `/privole`): the lead and the drafts' note in Što je ovo? (`consents-what-is`), a spinner, the error a retry row (`consents-error`), the empty sentence (`consents-empty`), **each member a row** ("Luka Horvat" · "NK Primjer · ja", "Nedostaje odgovora: 2" in red with its words or "Uključeno 4 od 6 neobaveznih privola"; `consents-member-<m>`), the quiet re-read on top again as before (208); **a member** (`/privole/<member>`): the name the answer (`consents-member-name`) with the club, **the read-only reason a card on the page** ("Do 18. godine …" / "Član je punoljetan …" / "Ove privole ne možete mijenjati."; `consents-cannot-sign`), the errors as a retry row on top (209); **Čeka vaš odgovor** (`consents-missing`, `CanSign` and something missing): **one purpose per screen** -- the first on the page, each next a level (`consents-ask-page`) -- with "Pitanje 1 od 2", the purpose as the question ("obavezno" under the notice's and the rules'), **its text to read** in full with its version (`consents-text-<p>`; it was folded behind a 22 pt link), **Pristajem · Ne pristajem** (`Choice`s `consents-pending-<p>-yes` / `-no`) or **Potvrđujem** for the notice and the rules (`consents-pending-<p>` the question); then **Spremite odgovore** (`consents-save-page`: "Vaši odgovori" with each answer in words `consents-answers`, "Svaki odgovor upisuje se kao poseban zapis. …", the bottom button `consents-save-missing` off offline and until every purpose is answered, `consents-save-error`) -- **it sends today's call, one row per missing purpose, an optional "ne" now chosen, never assumed** (§6 22) (210); **Sve privole** (`consents-states`, `consents-row-<p>`): **an optional purpose a switch row with `CanSign`** (`consents-switch-<p>`: the whole row flips it, "Uključeno" / "Isključeno" beside the drawn switch, sent at once, a new row each time, off offline and while another is sent; it was a 31 pt switch), the notice and the rules and **every purpose for a reader without `CanSign`** a row to its text page (`consents-open-<p>` → `consents-purpose-<p>`: the state, the text and version); each with **its state in words** under the title ("da, od 2. 12. 2026. · Ana Horvat · tekst je u međuvremenu promijenjen", green / red with the words; `consents-state-<p>`); **Više › Pravila kluba ↗** (`consents-rules-file`, the file's name its line; on a phone with the form closed the line says "Datoteku s pravilima otvorite u pregledniku ili je zatražite od kluba."); the switches' hint in Što je ovo? (211); **Više › Povijest (n)** (`consents-history-toggle` → `consents-history`: "Društvene mreže kluba: ne", "7. 12. 2026. · Ana Horvat · verzija teksta …" per row, `consents-history-<p>`; its hint in Što je ovo?) (212); **the texts** (ConsentTextBlock's 13 pt folded text, 11 pt version): **in full at the body size** on each question and on each purpose's page, **Više › Tekstovi privola (n)** (`consents-texts` → a row per text with its version `consents-text-<p>-read` → its page, the text `consents-text-<p>-read-body`), the version "verzija teksta …" / "nacrt, verzija teksta …" under each (213). **Who sees what is unchanged**: the fees and slips are the API's rows (own, P's children, H only as the named payer; 117302 otherwise, a retry row with the API's sentence), the slip's states the API's; Privole own and P's children, H none; signing only with `CanSign` (a 16-17 own account and the guardian of an adult read, with the reason). No medical or criminal-record data on these screens. Counted in the web build as `mama.horvat@`: the open fee's reference from Početna 3 → 3 (Za platiti, the charge, the reference's row; before Za platiti, Plati, Kopiraj), the slip's PDF 3 + the download → 3 + the download, two missing consents 3 → 3 (Pristajem, Pristajem, Spremite odgovore; before the two switches and Spremite odgovore). |
| 59 | `59-onehand-children-membership-members-list.md` | Moja djeca (the child's tiles and rows, the adults' pages asking, the two forms one question per screen), Članstvo as rows → pages, MedicalBlock both variants (DateStep, Potvrdi s papira asking, the reads as today), Popis članova; the help article "children" **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 224–233, 243–256, 120; its rules `utils/childrenView.ts`, `utils/membershipView.ts`, `utils/medicalView.ts`): **Moja djeca** (`screens/ChildrenScreen`, every page an inner level): ‹ Natrag, the title, pull, the clubs' invitations (224, `ClubInvites` as before); **Dodaj dijete the bottom button**, off offline with its line (the header's "+" went; 224, 226); a received invitation a tile → its page with the old sentence, "Kao: …", the level's hint, **Prihvati · Odbij**, Odbij asking on the page (225; it did not ask); each child a row "vi ste mama · pratnja · 9 g. · 4. 3. 2015." (226); the empty sentence; "Nema obiteljskog računa …" and Kako: Dodajte dijete … in Što je ovo? (226). **The child**: the answer (the name, "9 g. · 4. 3. 2015."), "Vi ste: mama (roditelj / skrbnik)", a helper's note (227); "Pregled po klubovima": a tile per club "NK Primjer · U11 · Sljedeći: …" → the club's page (228): the first two occurrences with Dolazim · Ne dolazim in the child's own colour (it was always the first), a third a row, "Nema termina …"; Dolasci "Ovaj mjesec: 7 od 8 · 88 %" with the season → its page (month, season, kinds); a guardian's Članarina "Otvoreno: …" (its tone) → Članarine, Liječnička svjedodžba with its word (was a 24 pt row with a dot) → Članstvo, Privole "Bez odgovora: 1" → Privole; a helper's note; a failed read a retry row. **Odrasle osobe uz dijete** a row (the count, the names; a failure a retry row: it spun forever) → its page (229): each adult a row → the adult's page with Postavi kao roditelja / skrbnika, Ukloni, Ukloni mene (were 28.8 pt links), each asking on the page with the old alert's words (the last guardian's sentence too); the adults' hint on the adult's page and in Što je ovo?; Pozivi koji čekaju (230) → each its page, **Povuci** its bottom button → asking; **Dodaj odraslu osobu** its bottom button below six adults, "Dijete već ima 6 …" at six. **Vlastiti račun djeteta** (231) a row with the state as its line → its page (from 16 **Pozovi dijete na vlastiti račun** → the e-mail → Pošalji poziv; "Poziv … čeka"; under 16 the reason). **Dodaj odraslu osobu** (232) one question per screen: E-pošta → Ime (nije obavezno) → Tko je djetetu? (**none preselected**: it was tata) → Razina (preselected by the relation, with its hint) → Za koju djecu (chosen rows, this child preselected; "Poziv vrijedi 14 dana …") → Pošalji poziv; **Dodaj dijete** (233): Ime i Prezime → Datum rođenja (typed dd.mm.gggg) → Ja sam (**none preselected**: it was mama; the hint) → Dodaj dijete; both send the old bodies, refusals on the step (offline every write off, now with its line). **Članstvo** (`screens/MembershipScreen`): ‹ Natrag, pull, `club:changed` and an answered request read again (243); the answer "Luka Horvat · članstvo vašeg djeteta · NK Primjer" and Facts (the OIB only "klub ga ima"), a helper's two notes (244); rows → pages (245–255): Grupe, Dolasci (AttendanceBlock's numbers on its page; a failure a retry row), Liječnička svjedodžba (own / full, never a helper; read at once, its word in the row), Odrasle osobe (names and relations only; the note), Tko plaća članarinu (Choices, a tap saves; the hint), Moji kontakt podaci (the five fields, Spremite kontakt podatke; the hint), Ispravak podataka (one question per screen: Što ispravljate? → each value → Napomena → Pošaljite ispravak tajniku; no withdraw, as before), Moji zahtjevi (each with its state in its tone, the note, the secretary's answer), Pristup roditelja (a switch row; off of age asks on the page with the old alert's words; the hint in Što je ovo?), Popis članova (`CanSeeList`), Istupanje iz kluba (its page: the lead, Napomena, the danger bottom button asking with the old words; the waiting note); the record's footnote and the adults' note in Što je ovo?. **The medical block** (`components/MedicalBlock`, both variants a page): the status in words as the answer in its tone (246), "✎ Unio roditelj …", "Privola … nije predana", the exams as rows → each its page with Potvrdi s papira (now asking) and Obriši (asking as before; were 29.6 / 30 pt, 8 apart); **Upiši pregled / Upiši datum pregleda** the bottom button (247) → Datum pregleda (a DateStep in the API's range, the typed date behind a row) → Vrijedi do (shorter only) → a minor's Privola predana (a switch row, on) → Spremi (a refusal on the step: it was an alert); "Upisuju se samo datumi …", "Klub će datum potvrditi …" on the last step, the interval in Što je ovo?; the parent's **Tko je gledao zdravstvene podatke** a row → its page (248), a failure said with its retry (it said "Nitko …"). **The staff's (120)**: the member's row Liječnička svjedodžba is the Prikaži (task 52), the closed note in Što je ovo?. **The reads are exactly as before**: a staff opening makes **one** logged look (the row's first tap per opening of the member's page; again 0 while it stays open; counted on a throwaway database as `trener1@`: the member's page alone 0, the certificate opened twice in one opening 1, once 1), a write none more (it answers the member's sets); the parent's is read once when Članstvo opens (not logged); "Tko je gledao" on each opening of its page; nothing on a socket event, a timer or a focus refresh. **Popis članova** (256): the club and "Članova: 214" as the answer (closed: its sentence), each member a line with the category in one card, a failure a retry row. Who sees what: unchanged (a guardian's parts by `Level` full, a helper's by the API's nulls, Članstvo's sections by the record the API sent, `CanSeeList`, the medical block by `my`). Help "children" steps 1, 2 and 4 say the steps as built. Found: the adults spun forever, the parent's block drew nothing and its log said "Nitko …" on a failure, Odbij and Potvrdi s papira did not ask, the child's occurrences were always in the first colour; the medical row's "dot" with no word on the child's page. |
| 60 | `60-onehand-my-clubs-claim-club-request-invites.md` | Moji klubovi (club tiles that act, the invitation's page, my requests' pages, Više), Kod za povezivanje one question per screen ending in Poveži se?, CodeScanner on the blocks, Prijava kluba one question per screen **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 234–237, 36, 223, 238–242, 257–262; its rules `utils/clubsView.ts`, `utils/claimView.ts`, `utils/clubRequestView.ts`): **Moji klubovi** (`screens/ClubsScreen` on a `Page`, every page an inner level): ‹ Natrag, the title, pull (234); the invitations a Tile each → the invitation's page (234, 36); **each club with a role a Tile that acts** (`club-<id>`: the club, "Predsjednik · Trener · Zagreb", the label "✓ Odabran" -- it was a ✓ and a 2 pt border -- and the status in words, a spinner while it switches, off exactly when it was, busy / offline / closed, **with its reason one line above the tiles**: it was silently off; the failed switch's sentence under them) (235); **Klubovi vas i vaše djece**: per club its name and a Row per membership "Luka (U11)" · "članstvo vašeg djeteta", "bivši član" its value → Članstvo, the empty sentence (236); **Moji zahtjevi za upis** a Row each (the name, "NK Primjer · U11", the status in words in its tone with its day, "klub vas nešto pita") → its page (223); **Više**: Imam kod za povezivanje, Pridruži se drugom klubu → its page ("Koji klub?", the field following Veličina -- it was 34.8 pt, fixed --, the old refusal, **Otvorite obrazac za upis** at the bottom), Prijavite klub ("Drugi klubovi" went) (237); the lead / "Nemate ulogu …", the foot and the memberships' hint in Što je ovo?; **a failed read a retry row** (it was silent). **The invitation's page** (`components/ClubInvites` `ClubInvitePage`, an inner level of Početna, Moji klubovi and Moja djeca; Početna's Poziv kluba tile opens it): the club as the answer, the old sentence, the hint and "Pozivnica vrijedi do …" (its double full stop fixed), **Ja sam** `Choice`s (the club's word preselected, as before), **Je li to isto dijete?** Da · Ne, **Odbijte · Prihvatite** at the bottom (Prihvatite off with the old refusal), **Odbijte asking** with the old words, the outcome's sentence and Gotovo after; ONE PAGE PER INVITATION, its testIDs unique (`club-invite-<id>-accept` …; no UI script drives it) (36). **A sign-up request's page** (`SignupRequestPage`): the status with its day in its tone, Klub još nije odgovorio, Obrazloženje kluba, Pitanje kluba + Vaš odgovor, **Vaš odgovor klubu** + **Pošaljite odgovor** at the bottom, **Otvorite članstvo** at the bottom, **Povucite zahtjev** a danger row asking with the old words; a failed read a retry row (the card drew nothing) (223; the sign-up form's own list keeps the card until task 61). **Kod za povezivanje** (`screens/ClaimScreen`, one question per screen, each an inner level): the code (the 50 pt field, the hint "… Vrijedi jednom.", **Skenirajte QR kod** a row on a phone, **Provjerite kod** at the bottom, the errors, the address' code checked at once; the lead and the footnote in Što je ovo?) (238) → Član iz pisma (the name and club as the answer, the date of birth, the check note, "S ovim su članom već povezane …", "Već ste povezani …" with **Otvorite „Moji klubovi”** at the bottom, "S ovim se kodom ne možete povezati …") (239) → Tko ste ovom članu? (**skipped when one way**: it was preselected) → Ja sam: → Je li to isto dijete …? (with a match; its hint) → **the question on the page**: "Povezati se s članom Luka Horvat (NK Primjer)?", the old hint and "Kod vrijedi jednom; vezu može ukinuti tajnik kluba.", **Odustani · Poveži se** (`claim-confirm`; "Potvrdite" tied at once, for good) (240) → the done page as before, its primary at the bottom (241). **CodeScanner**: its words follow Veličina, ✕ and its two buttons the blocks' heights (they were 44 / 42), always dark, closed while covered, nothing on the web (242). **Prijava kluba** (`screens/ClubRequestScreen`, one question per screen): ‹ Natrag, PRIJAVA KLUBA, "Zahtjev je poslan …" on the first screen, the lead in Što je ovo? (257); OIB kluba (changing it drops the form), its hint, **Potraži** at the bottom, the errors (258); the data: found / not found, the legal name as the answer, each field a row → typed on its page (the legal name's hint there), **Točno** (259); Pravni oblik ("Porezni profil" over it and the hint), U sustavu PDV-a?, Obveznik poreza na dobit?, Knjigovodstvo -- preselected as before, a tap picks without going on, **the live note under each**; **Godina osnivanja said as required** (it was unmarked) (260); **Vaša uloga u klubu, none preselected** (Predsjednik was), not the president "Tko je predsjednik kluba?" (the e-mail, its hint, the name), Napomena with "Ne učitavate nikakve dokumente …", **Pošalji zahtjev**; each old refusal the step's Dalje's reason; **the old `create` body** (261); **Moji zahtjevi** rows on the first screen (the status in words: refused bad, approved good) → each its page (the hint, Razlog, **Otvori Moje klubove** at the bottom on an approved one), "Još niste poslali …", **a failed read a retry row** (it said "none"), no withdraw as before, the waiting note in Što je ovo? (262). Who sees what: unchanged (the API's GET /clubs, the memberships by level, an invitation its addressee, the claim's ways, the requests their sender). Found: the club tiles silently off, three failed reads silent or "none", the invitation's double full stop; Ja sam keeps its preselection (§2 drew none). |
| 61 | `61-onehand-signup-form.md` | Upis u klub one question per screen with the draft (and its step) in `useSignupDraftStore`, the summary, each problem on its step; the same body sent **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 214–223; its rules `utils/signupSteps.ts`, every step an inner level over the first screen, nested; **the step path in the draft** (`stack`, the store's version 3: a version-2 draft keeps its answers and starts at the first step), so the sign-in that sending opens comes back to the summary): ‹ Natrag signed in / "Prijava" signed out on the first screen, "Upis u klub" on every step, the spinner; the closed form (117562) and the failed load **as the answer**, Pokušajte ponovno the bottom button (it was a ≈ 39 pt outline) (214); **the first screen**: the club as the answer (the name, its town), the intro a card, "Niste prijavljeni …" (a state's words), **Tko se upisuje?** Moje dijete · Ja as `Choice`s (**nothing preselected**: "Moje dijete" was), signed in my requests to this club as Rows → each one's page (`SignupRequestPage`, task 60's; the old card went), the lead in Što je ovo?; **the sent page**: "Zahtjev je poslan" as the answer, the club, "Klub će ga pregledati …", the requests under it, **Upišite još nekoga** a row (new), Gotovo at the bottom (215, 223); **Koje dijete?** my full-level children (signed in) + Drugo dijete (preselected as before), the picked note there and on the summary → **Ime i prezime** (Ime, Prezime) → **Datum rođenja** typed ("Ja"'s hint there) (216) → **Spol** muški · ženski · **bez odgovora** (it was "a second tap off") → **OIB (neobavezno)** with its hint → **Adresa** ("Ulica i kućni broj", Poštanski broj, Mjesto) → a typed child's **Djetetu sam** with its hint (217) → **Željena grupa**: the groups for the birth year as `Choice`s "U11 (2015.–2016.)" + Ne znam, neka odluči klub (preselected as before), the hint by the date, or "Klub nije označio grupe …" (218) → **Moj telefon** with "Vašu e-poštu …" → a child's **Drugi roditelj ili skrbnik?**: a Row each → its page ("2. roditelj ili skrbnik": Ime i prezime, **Djetetu je** six `Choice half`s, **nothing chosen** ("tata" was), E-pošta, Telefon, **Uklonite ovu osobu** a danger Row (it was a red 17 pt text 0 pt under a field), Gotovo with its reason; a page left with nothing typed takes its contact away), **Dodajte drugog roditelja ili skrbnika** a Row, at most three (219) → **each of the club's questions** on its own step (a text field, `Choice`s, da · ne halves; "Obavezno pitanje" in words where it was " *"; a choice tapped again is taken back, as the chip) (220) → **the notice** ("Obavezno za upis", "Pročitao/la sam: …" the question, the drafts' note, its text and version on the page, **Potvrđujem** the bottom button, under the thumb after the text; once confirmed a ✓ row takes it back, as the tick did) → **the rules** (Otvorite pravila kluba (…) a Row ↗, its text, **Potvrđujem** the same) → **each optional purpose** ("Neobavezno: svaka svrha posebno", its hint -- "Odaberite pristajete li", it said "Uključite" --, its text, **Ne pristajem · Pristajem** the bottom pair, the answer in words: answered, not assumed, as Privole (§6 22); the switch went) (221) → **Poruka klubu** → **the summary**: who it is and the club · the group as the answer, a Row per step (each opens it; its button then says Gotovo and comes back), a problem in its words with "provjerite" in the danger tone, headings Pitanja kluba and Privole, "Slanjem potvrđujete …", the signed-out hint, **Pošaljite zahtjev za upis** / **Prijavite se i pošaljite** at the bottom (unasked, as before: §6 24) (222). **Each step's Dalje is off with that step's problem above it** (the old screen said only the first problem, by the button); a Choice goes on by itself, Dalje is for coming back; "Pitanje 3 od 17" over each question. **It sends the old body** (`signupBody`; 3 000 random forms against the old `send()`). Who sees what: unchanged (everybody, signed out and in; the children to pick my full-level ones; "Ja" for everybody with its hint, the API refuses a minor and a helper; the consents, the questions and the open groups as the API sends them; the requests only their sender's, read only signed in). No medical or criminal-record data on this screen. Found: only the first problem, by the button; the new contact's "tata"; "Uklonite ovu osobu" unasked and 0 pt from the field; the hard-coded placeholder colour; **"Ja" refused by contacts left from "Moje dijete"**, fields the form no longer showed (they were never sent); the purposes' hint said "Uključite" for what are now answers. |
| 62 | `62-onehand-board-money-cash-debtors-treasury.md` | Naplata u gotovini on one page (switch rows, Iznos and Tko je uplatio rows, Upiši uplatu at the bottom); Dužnici (the stop a tile, Grupa:, rows); Blagajna (the fiscal notice word for word, Segment, Choice kinds, the photo's page with Ukloni, Više › Zadnji unosi) **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 268–278; its rules `utils/cashView.ts`, `utils/debtorsView.ts`, `utils/treasuryView.ts`, each page's levels inner levels, nested): **Naplata u gotovini** (`screens/KlubCashScreen`, TR PR by the API's `View` card, from the member's Članarine as before): ‹ Natrag and now **the club bar**, the spinner, a failed read a retry row (it was the error at the top), a send's failure in the bad tone above the button, other views "Gotovinu upisuju blagajnik i predsjednik kluba." (268); **the done state is the answer** -- "Upisano 45,00 €, potvrda br. 12/2026." in the good tone, "Potvrda je poslana platiteljima: n." / "… nije poslana e-poštom (…)." its line, the member under it --, **Gotovo · Podijeli potvrdu (PDF)** the bottom pair (busy while it shares; it was a ≈ 39 pt outline in a card at the top, out of sight after a tap at the bottom), **Upišite još jednu uplatu** a row (269); the answer "Upisujete: 45,00 €" with "Luka Horvat · članski broj 5 · pretplata …" as its line, **Što se plaća** each open charge a **switch row** ("Godišnja članarina 11/2026" · "20,00 € · 15. 11. 2026.", "Uključeno" / "Isključeno"; it was a 31 pt switch), "Član nema otvorenih terećenja …", **Iznos** a row (the picked sum with "zbroj odabranih", or the typed amount) → "Koliko je uplaćeno?" (the old label its hint, the sum its placeholder, the decimal pad, Spremi), **Tko je uplatio** a row ("neobavezno") → typed (Ime i prezime, Spremi), **Upiši uplatu · 45,00 €** the bottom button ("Upisujem…" busy; **off with "Upišite iznos veći od nule (ili odaberite terećenja)." above it** -- it said that after the tap), unasked as before (§6 24), the footnote in Što je ovo? (270). **Dužnici** (`screens/KlubDebtorsScreen`, ☰ PR TR and Danas' tile; the API's views full PR TR, owes SE, icon C): ‹ Natrag, the club bar; **the stop a tile** in the problem tone ("PODSJETNICI NE IDU" · "Klub nije aktivan" / "Nema izvatka" / "Stari izvadak", `full` only) → its page with the old sentence word for word (271); **the answer "Dužnika: 37"** with "dospjelo i neplaćeno 1.909,00 €" (`full`; the other views count the rows they get), **Grupa: Sve grupe** a row where the chips showed → Koja grupa? (Sve grupe and the groups as `Choice`s), the spinner, a failed read a retry row ("Popis dužnika nije učitan."), "Nitko ne duguje." (272); **each debtor a row** → the member: "Horvat Luka", "U11 · istupio/la", `full` the amount in its tone with **"duguje" / "duguje dugo" in words under it** (the old "· dugo duguje" of the since line), "dospjelo … (prije … dana)", "zadnji podsjetnik … – opomena" / "još bez podsjetnika", "podsjetnici pauzirani do …" (italic) in its slot; `icon` the word in its tone; `owes` the names and groups only; the footnote in Što je ovo? (`full` only) (273). **Blagajna** (`screens/KlubTreasuryScreen`, ☰ PR TR and Danas' tile; the API's Uprava plan, 117401; the form with `CanWrite`): ‹ Natrag, the club bar, the spinner, a failed read a retry row, a save's failure in the bad tone, **the fiscal notice word for word** in a box where the club has it (274); **the answer "73,80 €" · "Stanje blagajne danas"** (32), the below-zero sentence (bad) and "Isplata s izvoda koje čekaju vrstu: n (u konzoli)." (warn) (275); **the done notice under the answer** ("Spremljeno: I-24/2026 · 18,00 €" good, the photo's line, the below-zero warning bad), the page brought to the top, **Podijelite isplatnicu / uplatnicu (PDF)** a row ↗ that says "Pripremam…" while it works (it had no busy state) (276); **Brzi unos gotovine on the page**: Izdatak · Primitak a `Segment` (switching clears the kind, as before), Iznos (€) a 50 pt field, **Vrsta** the codebook's active kinds as `Choice half` pairs (they were 32 pt chips), **Opis (svrha)** and **Od koga je račun / Tko je uplatio** rows ("neobavezno") → typed on their pages, **Fotografija računa** a row ("Račun spreman: …") → its page (📷 Fotografirajte račun, 🖼️ Odaberite sliku -- a pick goes back by itself --, **Ukloni** a danger row: there was no remove; the permission and preparing alerts as before), **Spremite unos** the bottom button ("Spremanje…" busy; **off with "Upišite iznos veći od nule, npr. 18,00." / "Odaberite vrstu." above it**), unasked, today's date, numbered, then the photo and its failure alert as before (277); the footnote in Što je ovo? (with the form), **Više › Zadnji unosi blagajne (10)** → the ten newest as rows ("I-2/2026 · Pranje dresova", "11. 11. 2026. · Ostali izdaci · storno", the movement in its tone with **"u blagajnu" / "iz blagajne"** under it), a tap shares its PDF as before, "Dodirnite unos za njegov PDF. …" in Što je ovo? (278). Who sees what: unchanged (the API's `View`s, `CanWrite`, the Uprava plan, KLUB_MENU's roles; the stop's read only for `full`). No medical or criminal-record data on these screens. **What is sent is today's** (`cashBody` = the old `record()`, `treasuryBody` = the old `save()`, 3 000 random forms each; the photo's upload unchanged). Taps (web build, `blagajnik@`): a quick expense with its kind ☰ › Blagajna 5 + a scroll → 5 + a scroll (☰ › Više), **from Danas' Blagajna tile 4 → 4** (the kinds and the button reachable without a scroll at 393 × 852), a cash payment 3 (the button reachable only with few charges) → **3, Upiši uplatu always at the bottom**. Found: a storno of an expense was green with the word of its kind ("Izdatak": the colour and the word disagreed); the cash done card out of sight after the tap at the bottom; the photo could not be taken back; the share had no busy state; Dužnici's and Blagajna's failed reads were a red line with no retry; `Row` got `valueTestID` (`klub-debtor-amount-<m>` stays on the amount). |
| 63 | `63-onehand-board-records-medical-obligations-safeguarding-signups.md` | Liječničke svjedodžbe (Stanje: and Grupa: rows, the logged looks as today), Obveze kluba (Segment, each line's page), Zaštita djece (pages; Označi kao riješeno asking), Upisi (Odobrite and Odbijte asking), Posebno uvjerenje, Prijavi zabrinutost **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 263–267, 279–295; its rules `utils/medicalListView.ts`, `utils/obligationsView.ts`, `utils/safeguardingView.ts`, `utils/signupsView.ts`, `utils/backgroundMineView.ts`, `utils/concernView.ts`, each page's levels inner levels, nested): **Liječničke svjedodžbe** (☰ › Više, PR SE C; the API's rows): the club bar, the counts the answer (279), Stanje: and Grupa: rows → Koje stanje? / Koja grupa? as Choices, the empty and failed states (280), each member a Row with the dot and its word, the footnote in Što je ovo? (281); **the looks per action, before → after**: opening 1 → 1, a filter changed 1 → 1 (the same one again 0 → 0), a pull 1 → 1, back from a member 1 → 1, back from Što je ovo? — → 0, the retry a tap; never the socket. **Obveze kluba** (☰ › Više, B; the API's kinds): the intro in Što je ovo? (282), Otvorene · Zatvorene · Sve a Segment, Osvježite under Više with "Osvježeno: …" under the answer, the counts the answer, the empty and failed states (283), each kind a heading with its source and Propis ↗ row (284), each line a Row (its meta and note, the state in words) → its page (285), with Otvorite gdje se to rješava / Rješava se u konzoli ↗ / izvan aplikacije, Razlog as Choices, Bilješka a row or the sensitive line's sentence, Odbacite · Obavljeno off as before and saying why, Vratite na otvorene, the footnote in Što je ovo? (286); the reads as before (opening, filter, pull, Osvježite, a decision). **Zaštita djece** (☰ › Više, every K; the API SG PR, 117839 a retry row): the root testID, no spinner forever (no club and a failure are rows), the info the answer's line (287); the four lists as rows → their pages, each report / concern a row with its state in words (288); the kept copies the contact only, each a row with no text, the openings' log with its reasons in full (289); a report's / concern's page with its texts and photos, Što je učinjeno a row, Označi kao riješeno at the bottom asking on the page (290); a kept copy's page, the reason typed and Otvori kopiju at the bottom, then the text and "Otvaranje je zabilježeno" (291). **Upisi** (☰, PR SE): Čekaju odluku (n) · Svi a Segment, each request a Row with its status in words, the footnote in Što je ovo? (292); a request: the name, the status, Facts (born, OIB decrypted by the API, address, group, message, the reason), the same-OIB / same-name warnings in their tone, the decision's notes, Otvorite člana at the bottom of an approved one (293); the parents, the answers, what was signed, the question as Facts (294); Grupa a row → Choices with "⚠ drugo godište", Odobrite upis at the bottom asking with the old alert's words, Više › Postavite pitanje and Odbijte zahtjev (danger) → typed with Odustani · Pošaljite pitanje / Odbijte, all off offline (295). **Posebno uvjerenje** (Moje ☰ › Više, everyone, read only): the lists as the answer or the nothing sentence (263), Što je klub upisao / Zabrana rada s djecom rows → their pages (264), Tko je gledao → its page, the look time local (the UTC day fixed), the footnote in Što je ovo?, the pull (265). **Prijavi zabrinutost** (both modes' ☰, first level): the police's 192 a row on top (dials on a phone, text in a browser), the duty the answer's line, the intro in Što je ovo? (266); a failed load a retry row (not "none"), Klub as Choices with several, "Prijavu prima" and who reads the text, the text, its minimum said above Pošalji prijavu, the sent state the answer, the error (267). Found and fixed: the look time's UTC day (§7.1, 3), "none" after a failure and the spinner forever (§7.1, 4), Obveze' off buttons looking on (§7.1, 4), Označi kao riješeno and Odbijte unasked (§7.1, 2). Seen, not this step's: a member with no joining date makes "nema liječničkog pregleda (rok )." (the API sends no day; the old screen said the same). |
| 64 | `64-onehand-profile-alerts-help.md` | Profil (the photo's page, each value its question, Više › Prijavljeni uređaji, the notice in its tone); Obavijesti (the alert's page with Otvori for every kind the push opens, Obriši asking, the swipe kept); Pomoć **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 314–329; its rules `utils/alertTarget.ts`, `utils/alertsView.ts`, `utils/profileView.ts`, `utils/helpView.ts`, each screen's pages inner levels, nested): **Obavijesti** (`screens/AlertsScreen` on a `Page`): ‹ Natrag, "Obavijesti" (it was "OBAVIJESTI"), a spinner on the first read, pull (the list stays; it was swapped for the spinner) (317); each alert a `Row` (`alert-row-<id>`): the kind (the 35 kinds' words, "Obavijest" for any other), the message, the age as before, **"Novo" under the age in words** and the title bold while unread (it was a blue 8 pt dot) (318); a row opens **the alert's page** (`alert-page-<id>`): the kind with "Novo" / "Pročitano" and the date (the month in words) as the answer, the whole text, **Otvori** the bottom button (`alert-open`) for every kind the push opens -- `utils/alertTarget.ts` is App.tsx's push table moved, so **club_request_refused, medical_digest and coach_proposal_decided open from the list too** (§7.1 found 9) -- and marks it read as the tap did; **Označi kao pročitano** a row while unread (`alert-mark-read`); **Više › Obriši** (`alert-delete`) asking on the page (`alert-delete-ask`, Odustani · Obriši; it deleted at once with no undo, §7.1 found 2) (319); the swipe to the left stays a shortcut (R13): Pročitano at once, Obriši to the same question; its buttons a row high and 1.5 rows wide with 13 pt words (72 wide, 11 pt), shown only while the row is moved (320); **Označi sve pročitanim** the page's bottom button (`alerts-read-all`, it was the top bar's words), off with nothing unread and saying "Sve obavijesti su pročitane."; "Još nema obavijesti." only when the API sent none (`alerts-empty`); **a failed read a "Pokušajte ponovno" row (`alerts-error`) that leaves the 🔔's and Izbornik's count as they were** (it said "Još nema obavijesti." and set them to 0, §7.1 found 4); it sets the unread count from a read list; the quiet re-read on top again (321). **Profil** (`screens/ProfileScreen`): ‹ Natrag, "Profil", a spinner, pull; the Uredi pill went (322); **the photo a `Tile`** "Fotografija profila" with the picture and "Promijenite fotografiju" / "Dodajte fotografiju" as its value (off offline and before the profile is read, busy while uploading) → **its page** (`profile-photo-page`): 📷 Fotografirajte and 🖼 Odaberite iz fotografija as rows, **Ukloni fotografiju** a danger row with a photo → its question on the page (`profile-photo-remove-ask`: it removed at once), **Odustani** at the bottom (Android dropped it from the four-button sheet, §7.1 found 8) (323); the name and "Djeca: 2" / "Još niste povezani ni s jednim djetetom" as the answer; **the notice in its tone**: "✓ Profil je spremljen." / "✓ Lozinka je promijenjena." good, every failure bad (all were green) (324); `Facts` E-pošta (selectable), Član od, Broj računa, **Jezik "Hrvatski"** (Postavke › Jezik's names; it said "hr"); MOJE ULOGE U KLUBOVIMA as `Facts` ("NK Primjer · Trener · Blagajnik"), or the old sentence; **Telefon** is its row's value ("Nije upisan" without one) (325); **Više › Prijavljeni uređaji (n)** (not offline as before; **a failed read is a retry row**: it hid) → their page: the hint as the answer's line, this device a fact, every other device a row → **its question on the page** (the old alert's words: the device, "Odjaviti ovaj uređaj? Morat će se ponovno prijaviti.", Odustani · Odjavi), **Odjavi sve ostale uređaje** at the bottom with two or more → its question (Odustani · Odjavi sve ostale uređaje) (326); **Promijeni lozinku** a row (off offline, "Uključen je izvanmrežni način — …" under it) (327); the Uredi level became two rows, **Ime i prezime** (the two fields) and **Telefon** (the field, "Međunarodni format, …", and when empty "Prazno polje ne briše broj: … ostaje upisan."), each its page with **Spremi** at the bottom, the error under the fields in the bad tone; **what each Spremi sends is the old form's body** with the other answer as it was prefilled; "E-pošta se ne mijenja: …" is Profil's Što je ovo?; **the phone still cannot be removed** (the API keeps it for an empty value: §2's note, `ORDERTODO.md` › 57) (328); **LOZINKA** a page: the three fields, "Promjena lozinke odjavljuje vaše ostale uređaje.", Spremi at the bottom, the old checks in their order; testIDs `profile-*` (329). **Pomoć** (`screens/HelpScreen`): ‹ Natrag, "Pomoć" (it was "KAKO"); the lead and "Ovi članci dio su aplikacije, pa rade i bez mreže." in Što je ovo? (`help-what-is`); **the search a 50 pt field** (`help-search`) **with a 44 pt ✕** (`help-search-clear`), its line "2 od 4" / "Ništa ne odgovara …" (314); each group a heading, each article a `Row` (`help-article-<id>`: the icon, the title, the summary, **"Pročitano" in words** in the good tone, "Počnite na: Izbornik" under them: it was a 10 pt chip and a lone ✓) (315); an article (`help-page-<id>`): "Pomoć" in the bar and the article's title as the page's heading (`help-article-title`; in the bar it was upper case, and a long one was cut), the summary, KORACI as numbered text (12 pt badges), DOBRO JE ZNATI, **Pogledajte i** as rows (`help-see-also-<id>`), **Je li ovo pomoglo?** with **Ne · Da** as `Choice` buttons (`help-feedback-no|yes`), once per article as before, then "Hvala — zabilježeno." or "Žao nam je. …" with **Pišite nam o ovom članku** a row ↗ (`help-feedback-email`, the same mail) (316). **Who sees what is unchanged**: all three for everyone signed in (Pomoć offline too), the sessions not offline, the edits and the photo off offline; what Otvori opens is the screen the push opened for the same alert (Liječničke svjedodžbe reads and logs as when opened from Izbornik). `components/ListRow` went with its last two screens (§7.3 "Old code"). Found: the API cannot clear a phone (above). |
| 65 | `65-onehand-settings-about-delete-account.md` | Postavke as the account tile and rows in today's sections, switch rows saying a failed save, the asking pages (offline, export, clear data with the unsent count), Odjava a row; Obriši račun one question per screen; O aplikaciji, Novosti **Built 2026-12-09 (not yet checked on the phone).** Where things went (A 296–313; its rules `utils/settingsView.ts` -- `SettingsLevel`, `settingsBack`, `deletePage`, `deleteWordOk`, `inSentence`, `unsentTaps`, `clearDataBody`, `offlineLine`, `permissionLines`, `languageChoices`, `afterSwitchSave` --, every page and question an inner level of Postavke, nested): **Postavke** (`screens/SettingsScreen` on a `Page`, `settings-screen`; everyone signed in): ‹ Natrag, "Postavke" (it was "POSTAVKE"), **the account card a `Tile`** (`settings-account-card`: "PROFIL", the photo or the initial, the name, the e-mail; Klub / Uloge i u drugim klubovima / Član kluba / Djeca / Pratnja in its slot, each only when it has something, as before; → Profil), the section titles as before (the help's paths) (296); 👤 Profil and ❓ Kako koristiti aplikaciju as `Row`s (`settings-help`; 46 pt rows touching → a row each, 56 pt, a gap apart) (297); **Jezik aplikacije · "Hrvatski"** (`settings-language`; the "HR" box went to the page) → **Jezik** (`settings-language-page`: "Jezik aplikacije", Hrvatski · English as `Choice`s with HR / EN as their line; a tap saves and goes back, as before) (298); Prikaz as task 46 left it (Tema a `Segment`, Veličina a row → Koliko veliko?) (299); **Obavijesti** (phones with push only, as before): Push obavijesti and Zvukovi upozorenja **switch rows** (`settings-push`, `settings-sounds`), saved with the same four fields; **a failed save goes back and says "Nije spremljeno. Pokušajte ponovno."** (`settings-alerts-error`; it stayed flipped and was undone silently at the next sign-in) (300); **Obavijesti klubova** (`components/ClubAnnouncementPrefs`; the web and push-less builds too): its title, per club the name and Push obavijesti / E-pošta (račun nema adresu: off) switch rows, a failed save goes back and says so, the note at the Size setting's size (an inline 13 pt), **a failed load a row "Obavijesti klubova nisu učitane. Dodirnite za ponovni pokušaj."** (`settings-announcements-failed`: it drew nothing; offline too, with the offline reason), still nothing when no club's announcements reach me (301); **Dopuštenja aplikacije** → **Dopuštenja** (`settings-permissions-page`): "Dopuštenja" and the lead as the answer; on a phone Obavijesti and Kamera as rows with their hint and **their state in words** as the value (Dopušteno / Isključeno / Još nije pitano / Ne koristi se; Pita se pri korištenju), ↗ to the phone's settings, **Otvori postavke telefona** at the bottom; **on the web both "Ne koristi se" as lines to read and no button** (it did nothing there) (302); **Izvanmrežni način a switch row** (`settings-offline`): off its line "Koristite aplikaciju bez interneta: …", **on "Uključeno od …" and the warning as its second line** (the red notice under it); **turning it on asks on the page** (`settings-offline-ask`: "Uključiti izvanmrežni način?", today's words, Odustani · Prijeđi na izvanmrežno), off at once; its "Kako: Koristite aplikaciju bez mreže" in Postavke' **Što je ovo?** at the end (`settings-what-is`) (303); **Privatnost**: Vaši podaci → its page (`settings-your-data-page`: the answer, the five texts as cards to read, **Pišite nam** an external row; "Ispravak" now names Profil › Ime i prezime and Profil › Telefon, as task 64 built them: it said "Profil › Uredi"), Privole → ☰'s Privole, **Pošalji mi moje podatke** (not offline) **asking on the page** (`settings-export-ask`, today's words, Odustani · Pošalji; a failure on the page, "Šaljemo" stays an alert that reports) (304); **Račun**: **Obriši podatke aplikacije asking on the page** (`settings-clear-ask`: "Ovo uklanja podatke spremljene na ovom telefonu. …" and, **when taps wait, "Na ovom uređaju čeka neposlana evidencija dolazaka (3): brisanjem se gubi."** -- the sign-out question's count, App.tsx's `unsentAttendance` = `unsentTaps`; Odustani · Obriši in its danger look); **Obriši račun** (not offline) a danger row with its › and "Zatraženo — dovršava se do …" → its steps (305); **Odjava a danger row** (`settings-logout`; a 48.7 pt outlined button), its question App.tsx's DialogScreen as before (306); O aplikaciji Na Terenu (ℹ️, the version, "Ispravak je spreman." while a fix waits) and Novosti (✨, the newest entry) as rows (307). **Obriši račun** (not offline): an open request → **"Brisanje je zatraženo"** as the answer in the warn tone with its dates, **Povuci zahtjev at the bottom asking on the page** (`settings-withdraw-ask`: "Povući zahtjev za brisanje računa?" · "Račun ostaje i ništa se ne briše. …" · Odustani · Povuci zahtjev; it withdrew unasked), then "Zahtjev povučen" as before and back to Postavke; our admin's account its text only (`settings-delete-blocked`) (308); otherwise **one question per screen**: **Što se događa?** (`settings-delete-page`: the lead, the four lines, Želite li najprije kopiju? with **Pošalji mi moje podatke** a row asking as the Privatnost row does -- it sent at once --, Što je ovo? with "Ostajete prijavljeni, …" and "Kako: Obrišite svoj račun", **Dalje**) → **Zašto odlazite? (neobavezno)** (typed, 500, **Dalje**) → **Upišite OBRIŠI za potvrdu** (**Zatraži brisanje računa** in its danger look, off until the word) → **"Obrisati račun?"** (`settings-delete-ask`, today's words, Odustani · Zatraži brisanje); **what is sent is today's request** (the reason trimmed, or none); afterwards the open request's page (309). **O aplikaciji** (`screens/AboutScreen` on a `Page`, `about-screen`; "O aplikaciji", it was "O APLIKACIJI"): Verzija a row (`settings-version`) with the number and which code runs under it (`settings-update-running`, phones), → Novosti (310); **Provjeri ažuriranja** a row with its status as its second line (`settings-update-check`; phones with OTA on, none today; offline "Izvanmrežni način je uključen: …"), **Ponovno pokreni za ažuriranje the page's bottom button while a fix waits** (`settings-update-restart`), greyed with today's words above it while held (311); Pravila privatnosti, Uvjeti korištenja, Obrada podataka za klubove and Pišite nam · info@naterenu.app as **external rows ↗**, "Na Terenu 0.0.1" at the foot (312). **Novosti** (`WhatsNewScreen` on a `Page`; "Novosti", it was "NOVOSTI"): each entry a card to read, "Ova verzija" **in words** at 13 pt (a 10 pt pill), the date, the lines; no targets, no empty state, as before (313). **Who sees what is unchanged** (the push rows with `pushAvailable()`, the export and Obriši račun not offline, our admin's text; `settingsView.test.ts` keeps every old row in exactly one place); no screen of this step reads medical or criminal-record data. **Found**: the push switches and the club switches stayed flipped after a refused save; Obavijesti klubova drew nothing after a failed load; Dopuštenja' button did nothing on the web; the deletion's Pošalji mi moje podatke and Povuci zahtjev did not ask; Obriši podatke aplikacije did not say the unsent attendance goes (§7.1 found 2 and 4); Vaši podaci' "Ispravak" named task 64's gone Profil › Uredi; the open request's dates read "2026.." (fixed: `inSentence`); the asking pages' bars cut a long row title (they name their section). **components/HelpLink went** (its last two links are Što je ovo? rows now). |
| 66 | `66-onehand-tidying-and-texts-outside.md` | What the steps left (the Soon screens, ComingSoon, the headers' dead parts, the sheets' old styles); R4 in the code; §3 and Appendix A walked through, who sees what checked once more; the help, `UPUTE.md`, `docs/REHEARSAL.md`, the e2e scripts, `docs/PLAN.md` **Built 2026-12-09 (not yet checked on the phone).** Where things went: **nothing was missing** -- every §3 row (92) and every Appendix A item (333) has its home and shows to the people it showed to on 2026-11-29 (**Appendix B**, read from the code: each with its path, who sees it, the code; the three changes it lists are §7.1's decisions of tasks 57 and 64, and the new ways in of tasks 50, 52, 56, 57 and 62 are for their rows' audiences), so §7.4 gets no new home. **Removed** (unreachable or unused, nothing a user saw): `screens/SoonScreen`, `screens/SoonTabScreen`, `components/ComingSoon`, `NavScreen` `soon`, `TAB_PLACEHOLDERS`, `MenuItemDef.tasks` (a row's `screen` required), `renderTabScreen`'s `default` (a tab with no case is a type error now), `ScreenHeader`'s `add` / `save` / `settings` / `text` kinds (the glyph `icon` is the one kind: R5 moved the rest to their pages; `AppHeaderNav`'s default action set went in task 47), `screens/ChildrenScreen/styles.ts` (no importer since task 59), `stylesheets/screenStyles.ts`, 33 dead styles (29 in `MessagesScreen/styles.ts`, 2 in `ClubInvites`, 2 in `MySignupRequests`), five unused helpers (`rosterMedical`, `FEE_STATE_KEY`, `statusWordKey`, `TAX_STEPS`, `toggled`) and 13 texts no code names (`app:` 12 with the placeholders', the help's `headerAction`); `components/ListRow` and `HelpLink` had gone in tasks 64 and 65. **R4**: `__tests__/sizesLeft.test.ts` lists every literal size left in `screens/` and `components/` outside the blocks with its reason (the chat thread's reading text, the pictures, the frame's words, the ready bar's floor); no text under 12.5 pt but a picture's; the one target under 44 pt left, the chat's error line, is a round button high now (the only visible change); the library's forms stay weAndMe's (§6, 26). **Who sees what**: `menuView` and `settingsView` tests unchanged and passing; the role lists untouched; the medical reads only on opening, a filter, a pull and Liječničke svjedodžbe's return (none on a socket event, a timer or a focus; grep of every `realtime.on`, timer and `AppState` user); the chat's rules untouched. **The texts outside**: the help (4 corrections, HR and EN), `UPUTE.md` ("Put do postavki" and 43 older checks), `docs/REHEARSAL.md` (the board's script R0–R24 with a legend), `docs/PLAN.md` (§2.3 the one-hand navigation with Izbornik's table per role, §4.8, §4.10, §4.15, decision 14 built, §11), `docs/GO-LIVE.md` (F1, F2), `app/CLAUDE.md`. **The e2e scripts**: the 17 UI scripts on throwaway MySQLs as before (248 → 247 of 252 in one run each; the difference is three timing races in the scripts' own checks -- 14ui before, 15ui and 06 after --, each passing on another run; the known 07ui, 17ui before 15:00 and 06 `noindex` failures as task 45 found them); no script line changed, no testID moved. Found: four titles still in capitals (MOJA DJECA, MOJI KLUBOVI, KOD ZA POVEZIVANJE, PRIJAVA KLUBA; left: the owner's choice, `ORDERTODO.md` › 59); an open Uplatnica hears `club:changed` only, not `fees:changed` (left, § 59). |

---

## Appendix A. Today's app, item by item

What the app shows on 2026-11-29 (version 0.0.1, tasks 02–45 done), screen by screen, on a phone and on the web. It is the
"nothing is lost" list: every item has a home in §2 (most stay where they are; §3 says where the others go). It was read
from the code (`app/src/naTerenuApp/`) and its locales; nothing was run. **333 items**, numbered through; a line names
the states, texts and buttons of one thing. Sizes are at Normalna (×1; today only fonts follow the text size). "≈" heights
are 2 × padding + one line (1.2 × the font) + borders. A target under 44 pt and a text under 12.5 pt are written out
because they break R4 (12.5 is what stays ≥ 11 at Manja). Who sees it when not everyone does: SO signed out, P a parent
(guardian, level full), H a helper (pratnja), PL a player with an own account (16+), M a member's own record, K any club
role ("Klub" mode), C coach, TM team manager, PR president, TR treasurer, SE secretary, B the board (PR, TR, SE), SG the
safeguarding contact, Ph a phone only, Web the web only. "Shared card sheet" = `screens/ChildrenScreen/styles.ts` (button
and outline ≈ 38.8, chip 31.6 with gaps 8, field 38, link 28.8, label / hint / footnote 12), used by 23 screens and
components; "message sheet" = `screens/MessagesScreen/styles.ts` (primary ≈ 45, secondary and danger ≈ 42, chip ≈ 32, field
38, hint / label 12), used by 10.

**A.1 Everywhere** (App.tsx, `components/AppFooterNav`, `AppHeaderNav`, `ScreenHeader`, `UpdateReadyBar`, `GetAppBar`,
`HelpLink`, `ListRow`, `SwipeBackWrapper`, `KlubBar`, the library's `DialogScreen` and `AppDialogHost`)
1. The start spinner, only while the saved session is read at a cold start; no text, no timeout.
2. Maintenance (`DialogScreen`, any 503): "Uskoro se vraćamo", the operator's text, Pokušaj ponovno (43.2, < 44; no spinner,
   a failed check silent), "Ništa se ne gubi — sve će biti tu kad se Na Terenu vrati." (12, < 12.5); also offline.
3. The version gate (not offline): "Potrebna nadogradnja", "Ova verzija aplikacije više nije podržana. …", "Najniža potrebna
   verzija: …", Otvori trgovinu (43.2), Provjeri ponovno / Provjera… (36.8, < 44), "Poslužitelj nije dostupan. …" (12).
4. The sign-out question (from Postavke › Odjava; a `DialogScreen`): "Odjaviti se?" · "Bit ćete odjavljeni s ovog uređaja."
   + "Na ovom uređaju čeka neposlana evidencija dolazaka (n): odjavom se gubi." when taps wait · Odjava (43.2, the
   prominent one) · Odustani (36.8); Android back swallowed while it shows.
5. The notification permission (Ph, push builds, once a day at a signed-in start): the OS prompt, then appAlert
   "Obavijesti su isključene" · "Uključite obavijesti da saznate za promjenu termina, …" · Ne sad · Otvori postavke (not
   cancelable).
6. Offline mode: the API refuses all but the session calls; no socket, poll, OTA check, foreground re-read, mode guard or
   version gate; the tab bar red with a faint OFFLINE watermark (28 pt, 0.22 alpha).
7. A tapped push (signed in): club_role_added, club_request_approved, signup_decided, signup_question → Moji klubovi;
   club_request_refused → Prijava kluba; guardian_*, member_invite → Moja djeca; member_request_decided, medical_reminder →
   the membership; signup_request → Upisi; slip_new, fee_reminder → the member's Članarine; event_cancelled, event_changed,
   rsvp_reminder → Termin (without a day); chat_message → the conversation (the stack emptied, the mode's Poruke);
   announcement(_corrected) → the announcement; poll → Anketa; medical_digest → Liječničke svjedodžbe;
   coach_proposal_decided → Moj profil trenera; chat_report, chat_concern → Zaštita djece at the item; any other →
   Obavijesti. No mode switch: "Klub" screens push over "Moje".
8. App links (Ph): `naterenu…://invite/<token>` → appAlert "Pozivnica" (a club role, an adult's invitation to a child, a
   child's own account) · Kasnije · Prihvati → "Prihvaćeno" / "Pozivnica je prihvaćena."; a club's member invitation → Moja
   djeca or its alert; `/k/<slug>/upis` → the sign-up form; `/p/<code>` → the claim through requireAccount.
9. The mode guard: "Klub" without a usable active club → "Moje" (none), "Moje" with Moji klubovi (several), the only one set
   on the server (one); a tab the mode lacks → its first tab; all silent.
10. Signed out: no tab; the sign-in screen on top unless the top is the sign-up form (`PUBLIC_SCREENS` = signup); a private
    address waits under the sign-in (`requireAccount`).
11. Back, in order (the left-edge swipe from 40 pt past 30 %, Android back, VoiceOver's Z on the top layer): a sub-modal, an
    inner level, a pop, one tab left (`tabPrev`); Android leaves on the first tab; Reduce Motion honoured; a push dismisses
    the keyboard; the top five layers mounted, covered ones frozen.
12. Each sign-in and each foreground return (once a minute, not offline) re-reads clubs, persons, memberships, the schedule,
    announcements, polls and Početna's data.
13. The tab bar (`AppFooterNav`): "Moje" 🏠 Početna · 📅 Raspored · 💬 Poruke · ☰ Izbornik, "Klub" 📋 Danas · 👥 Grupe · 💬
    Poruke · ☰ Izbornik (in the primary colour, white labels); places ≈ 48.6 × a quarter, touching; 18 pt glyphs; 9 pt
    labels (< 12.5), two lines possible; the open one on a light fill, bold; a `tablist` of `tab`s; bottom padding inset ×
    1.5 (≈ 51 pt); `footer-<key>`.
14. A tab root's header (`AppHeaderNav`): 38 pt buttons (< 44), min 62 wide, 6 apart (< 10), 20 pt icons, 10 pt labels
    (< 12.5); the centre `screenTitle` pill (11 pt, a button that does nothing); 🔔's 16 pt badge with a 9 pt count
    ("99+"); the default set (👤 🔎 ⭐ 🔔) and `activeActionKey` unused; `header-<key>`.
15. A pushed screen's top bar (`ScreenHeader`, 52 pt + the inset): ‹ Natrag a 38 pt pill (slop to 50), the title 17 bold
    shrinking to 13.6; `text` pills 38 (15 pt shrinking to 11.25, < 12.5), round 38, `add` 42, `save` 42 with a spinner, 8
    apart; no testIDs on the actions; `header-back`.
16. "Ispravak je spreman." (`UpdateReadyBar`, Ph with OTA on — no build today; on every tab root): the three sentences
    ("…Prvo se mora poslati evidencija dolazaka.", "…Ponovno pokrenite kad se sve spremi i pošalje."), Ponovno pokreni
    (32.8 with slop, < 44; greyed while held; restarts unasked) and Kasnije (32.8; hides it until the next start), their hit
    areas 2 apart; `update-ready-*`.
17. The get-the-app bar (Web in a phone's browser): ✕ 24 (slop 44) "Sakrij na jedan dan", the icon, "Aplikacija Na Terenu",
    "Javlja vam promjenu termina i nove poruke i kad je preglednik zatvoren. Sve možete i ovdje." (12), Preuzmi (29.6, < 44)
    → the store; `get-app-bar` only.
18. `HelpLink` "Kako: {{title}} ›" (13 bold, 31.6 with slop to 43.6, < 44): Moja djeca, Postavke' offline card, Obriši račun.
19. `ListRow`: min 44, title 15, detail 13 (1–3 lines), rows 6 apart (< 10), its muted cell 12 (< 12.5) shrinking to 10.2,
    `ListIconButton` 36 (slop to 48 × 44).
20. `SwipeBackWrapper` levels: closed by the swipe, Android back and Z like their Natrag; a level whose back asks slides
    back in.
21. The club bar (`KlubBar`, "Klub" tabs and some pushed screens): "Klub: {{club}}" (16 bold), my roles (12, < 12.5) and the
    club's state in words ("U pripremi", "Pauziran: samo čitanje", "Zahtjev čeka odobrenje"); ≈ 55.6; a target only with
    roles in several clubs ("Promijeni ›" → Moji klubovi), the same look with one; `klub-bar`.
22. appAlert on the web is `AppDialogHost` (buttons 42, < 44; `dialog-button-<i>`); on a phone the system alert.
23. Accessibility (task 44): the header's buttons with role and name, the footer a tablist, the tab hidden under a pushed
    screen, Z on the top layer only, `ScreenHeader`'s `text` with a label and a selected state.

**A.2 Izbornik** (`screens/YouScreen`, `navigation/appTabs.ts`; the tab `you`, `/izbornik`, `/klub/izbornik`)
24. Header: 👤 → Profil (`header-me`, 38), the dead pill "IZBORNIK", ❓ → Pomoć, ⚙️ → Postavke (6 apart); no 🔔.
25. "Moje" mode card (with a club role): "NAČIN RADA: MOJE" (11, < 12.5), **Klub: {{club}}** / "Klub: odaberite klub"
    (36.8, < 44; enterKlub; 'pick' → Moji klubovi; "Nemate ulogu ni u jednom klubu."; the error in red), the hint "Imate
    ulogu u klubu. U načinu „Klub” radite za klub: grupe, dolasci, članovi." or offline "Izvanmrežni način je uključen: klub
    se ne može promijeniti." (the button off offline with no visual change); `mode-card-moje`, `menu-klub-switch`.
26. "Klub" mode card: "NAČIN RADA: KLUB", the club (17) or "Klub nije odabran", "Radite za ovaj klub. Isti klub otvara se i
    na vašim drugim uređajima."; Promijeni klub (several clubs, 36.8, off offline), Otvori konzolu (B, `isBoardOf`; the
    browser), Natrag u Moje (36.8; unasked; works offline), 8 apart; B: "Konzola je za papirologiju uprave: popisi,
    uplatnice, izvadci, knjige."; `mode-card-klub`, `klub-change`, `klub-console`, `klub-leave`.
27. Tiles: two columns, min 120 pt, ≈ 10 apart; icon 26, name 15, description 12 (< 12.5, two lines), badges 10 (< 12.5):
    "{{n}} nepročitano" on Obavijesti, "Poziva: {{n}}" on Moja djeca; the label read alone (not the badge); `menu-<key>`.
28. "Moje" rows (no roles): 🧒 Moja djeca "Djeca, njihovi roditelji i pratnja", 🏟️ Moji klubovi "Klubovi u kojima imate
    ulogu", 📝 Prijava kluba "Prijavite svoj klub u Na Terenu", 💶 Članarine i uplate "Što je otvoreno, do kada i podaci za
    uplatu", ✍️ Privole "Što ste potpisali za sebe i za dijete, po svrsi", 👤 Profil "Ime, kontakt, klubovi i prijavljeni
    uređaji", ⚙️ Postavke "Jezik, tema, obavijesti, privatnost, račun", ❓ Pomoć "Kratki odgovori na česta pitanja", 🔔
    Obavijesti "Što se dogodilo s vašim računom", 🛟 Prijavi zabrinutost "Zabrinutost za dijete: osobi za zaštitu djece u
    klubu", 📜 Odluke kluba "Odluke koje je klub objavio članovima", 📄 Posebno uvjerenje "Za trenere i volontere: datumi i
    tko ih je gledao".
29. "Klub" rows (by `roles`, `menuFor(KLUB_MENU, rolesOf(activeClub))`): 📅 Termini (PR SE C TM) "Treninzi i utakmice
    sljedeća četiri tjedna, novi termin, izmjena, otkazivanje", ✅ Dolasci (PR SE C TM) "Tko je došao na trening", 👥 Popis
    grupe (PR C TM) "Igrači s oznakama dolaska, pregleda i članarine", 🔎 Članovi (B) "Pretraga članova kluba", 📝 Upisi (PR
    SE) "Zahtjevi za upis koje treba odobriti", 📣 Obavijesti (PR SE C TM) "Obavijest grupi ili cijelom klubu", 🩺
    Liječničke svjedodžbe (PR SE C) "Tko treba novu svjedodžbu", 🎽 Moj profil trenera (C TM) "Razina, Registar,
    licencija; predložite izmjenu", 💶 Dužnici (PR TR) "Tko duguje, od kada i zadnji podsjetnik", 🧾 Blagajna (PR TR) "Stanje
    blagajne i brzi unos s fotografijom računa", 🗳️ Ankete (PR SE C TM) "Pitanja članovima i odgovori", 📜 Odluke (all K)
    "Knjiga odluka kluba", 📌 Obveze kluba (B) "Što klub mora obaviti i do kada", 🛡️ Zaštita djece (all K; the API refuses
    all but SG and PR) "Prijavljene poruke, zabrinutosti, kopije obrisanih poruka", 🛟 Prijavi zabrinutost (all K); then
    Profil, Postavke, Pomoć, Obavijesti.
30. A president's "Klub" ☰ has 14 rows + 4; two are called "Obavijesti" (📣 the club's, 🔔 the alerts). No loading, empty
    or error state; `menu-screen`.

**A.3 Početna** (`screens/HomeScreen`, `UpdateAvailableCard.tsx`, `components/ClubInvites`, `HomeMedicalWarnings`,
`AnnouncementRows`, `PollRows`, `EventCard`; the tab `home`, `/`; everyone in "Moje")
31. Header: "Na Terenu" (the dead pill), ❓ → Pomoć, 🔔 → Obavijesti with its badge.
32. Pull to refresh (the announcement, clubs, persons, memberships, schedule, home); silent re-reads at sign-in, foreground and
    on the socket's events; no loading or error state.
33. The consent card (owed documents, GET /user/consents): "Ažurirali smo naše dokumente" · "Pročitajte što se promijenilo i
    prihvatite kako biste nastavili koristiti aplikaciju Na Terenu." · "Uvjeti korištenja ›" / "Pravila privatnosti ›" (15 pt
    words, ≈ 18 pt) → the site · Prihvaćam (≈ 43; "…" while sending; unasked, final; a failure silent).
34. The platform announcement card (title, body) with "Sakrij" (15 pt words; on this device; a new one shows).
35. The update card (Ph, `UpdateAvailableCard`): "⬆ Dostupna je nova verzija" / "⚠ Ažurirajte uskoro" / "⚠ Ažurirajte
    odmah" (12, upper case) in green / amber / red, the deadline's sentence (a month, a week, tomorrow, today), "Verzija X
    spremna je za instalaciju …", ✕ (≈ 22, slop ≈ 38) "Sakrij do sljedeće verzije" / "Sakrij zasad", Ažuriraj (≈ 34) →
    the store, its failure line; the days worked out again at each foreground.
36. The club's invitations (`ClubInvites`, one card each, a blue border): "NK Primjer vas je povezao s članom Luka H." /
    "… s vašim članskim kartonom …" (15 bold), the hint (12) with "Pozivnica vrijedi do …", "Ja sam:" mama / tata / skrbnik
    (chips, the club's word preselected), "Je li to isto dijete: {{name}}?" Da / Ne, Prihvatite (unasked) · Odbijte (asks:
    "Odbiti pozivnicu?" · "Klub {{club}} vidjet će da ste pozivnicu odbili. …"), 38.8, 10 apart, off offline; the errors and
    notices; `club-invite-*` (not unique per card).
37. "Čeka vas poziv" · "Poziva za dijete koji čekaju vaš odgovor: {{n}}." · Pogledaj poziv → Moja djeca (`home-invites`).
38. "🏟️ Klub: {{club}}" / "Klub: odaberite klub" (a club role; a blue card, the whole card the button, a spinner while
    switching; off offline; 'pick' → Moji klubovi; "Nemate ulogu …" / the error below it); `home-klub-switch`.
39. "Dobrodošli" / "Dobrodošli, Ana" (a section title).
40. The row of people (`person-chip-<all|me|id>`; 38, 8 apart, < 44): Svi · each child · Ja; the pick shared with Raspored.
41. No child: "Još niste povezani ni s jednim djetetom. Dodajte dijete ili pričekajte poziv kluba ili drugog roditelja." ·
    "Otvori „Moja djeca” ›" (an 18 pt link).
42. The pick's note (13): "Prikazano: sva vaša djeca i vi, u svim klubovima." / "Prikazano: samo vi." / "Prikazano: Luka."
    + for a helper's child "Uz ovo dijete ste pratnja: vidite raspored, dolaske i obavijesti." (`home-for`).
43. A picked child: "Stranica djeteta: Luka ›" (an 18 pt link, `home-child-page`) → Moja djeca › the child.
44. The pick's clubs card (`home-clubs`): each current membership a ListRow ("Luka · NK Primjer" with Svi, else the club;
    the groups or "bez grupe") → the membership; with none "Još niste povezani ni s jednim klubom." / "… s jednim klubom." /
    "{{name}}: nije povezan/a …" and "Imam kod za povezivanje" (≈ 43) → the claim screen (`home-claim`).
45. "📅 Sljedeći događaji" (`home-events`): the pick's next three occurrences as EventCards (A.4) with their RSVP in place,
    the person's colour; "Cijeli raspored ›" (an 18 pt link) → the Raspored tab (`home-events-all`).
46. "📣 Obavijesti kluba (n)" (`home-announcements`): the pick's unopened announcements (an important one first; at most
    four; `home-ann-<id>`) → the announcement; "Sve obavijesti ›" → Poruke › Obavijesti.
47. "🗳️ Otvorene ankete (n)" (`home-polls`): "Anketa: savjetodavno, nije odluka kluba", at most three rows (`home-poll-<id>`)
    → Anketa; "Sve ankete ›" → Poruke › Ankete; never through a child I only help with.
48. The warnings (`HomeMedicalWarnings`; own and full guardian only): a certificate that runs out, ran out or is missing
    (`home-medical-<m>` → the membership) and "Privole za: {{name}}" · "{{club}} traži vaš odgovor. Nedostaje: {{n}}." ·
    "Otvorite privole" (`home-consents-<m>` → Privole); the MedicalDot (colour).
49. "💶 Otvorene članarine" (`home-fees`): per member "Luka · NK Primjer" · "Otvoreno: 45,00 € · dospjelo 30,00 €" / "Sve je
    podmireno." (`home-fees-<m>`) → that member's Članarine; never a child I only help with unless I am the payer.

**A.4 Raspored, EventCard, RsvpButtons** (`screens/ScheduleScreen`, `components/EventCard`, `components/RsvpButtons`; the tab
`schedule`, `/raspored`; everyone in "Moje")
50. Header "Raspored" (the pill), ❓, 🔔. The row of people as Početna's (with children only; the unchosen in the person's
    colour, the chosen filled blue).
51. Tjedan | Popis (27.6, touching, < 44; `schedule-view-*`); ‹ "Prethodni tjedan" / › "Sljedeći tjedan" (≈ 31 × 25, < 44)
    and "Ovaj tjedan" / "16.11. – 22.11." (a 16.8 pt hidden button back to this week); a week outside the store read on
    demand.
52. The days: "ponedjeljak, 16. studenoga" (13 bold) + " · danas"; an empty day "—" (Tjedan); Popis only days with something,
    four weeks; `schedule-day-<d>`.
53. Empty: "Nema termina. Kad trener upiše trening ili utakmicu za grupu vašeg djeteta, pojavit će se ovdje." / "Za odabranu
    osobu nema termina u sljedeća četiri tjedna." (`schedule-empty`, `schedule-hint`).
54. Loading: a spinner until the first read; a failed first read spins forever; an out-of-window week's failure shows "—".
55. Pull to refresh; re-read on the socket's bump and after an answer.
56. EventCard (`event-<E>-<D>-<M>`): a 5 pt stripe in the person's colour (8 fixed colours; "Ja" equals the primary blue;
    red and green equal danger and success); the open area (≈ 58) → Termin: the time (15 bold; struck when cancelled), the
    name pill (12, < 12.5; only with Svi and more than one person), "⚽ {{title}}", "NK Primjer · {{place}} · okupljanje u
    16:45", "Otkazano: {{reason}}" / "Promijenjeno vrijeme ili mjesto" (12); the answer line "Dolazi" / "Ne dolazi: …" · "Ana
    (roditelj|pratnja|sam|trener)" (12) or "Odgovorite do pon 16. 11. 15:00" (12) or "Rok za odgovor je prošao: javite se
    treneru."; no RSVP part when cancelled.
57. RsvpButtons (when `CanAnswer`): Dolazim (green outline / filled "✓ Dolazim") and Ne dolazim (red / "✗ Ne dolazim"),
    compact 28.8 / regular 34.8 (< 44), 8 apart; a tap sends at once (again re-sends); Ne dolazim sends at once when the
    event asks no reason (none possible then), else opens the reason box; a spinner; `-rsvp-yes|no`.
58. The reason box: "Zašto ne dolazi? (klub to traži)" (12), Bolest · Škola · Putujemo (24.4, 6 apart, 12 pt; a tap replaces
    the text), "Razlog" (32.8, max 300), Pošalji: ne dolazi (34.8, off under 2 characters) and Odustani (32.8); the error
    (12) the API's (117710 after the deadline) or "Odgovor nije spremljen."; an answer can be changed, never cleared.
59. Taps: Dolazim from Raspored 1 (+1 from another tab); Ne dolazim with a reason 3 (+1).

**A.5 Termin** (`screens/EventScreen`, `event`, `/termin/<id>[/<day>]`; any club role of the club, and P, H, PL, M with a member
on its list; anyone else 117702)
60. Top bar: the event's title ("Termin" while loading), ‹ Natrag, "Uredi" (`my.CanWrite`: PR, SE any; C when every group is
    his; TM with ManagersEditEvents; never TR) → the form.
61. A spinner; the error (13 red) at the top, also for cancel, restore and delete; the done line "Spremljeno. Obaviješteno:
    {{n}} (e-poštom: {{m}})." (green, never cleared); no pull; re-read on the bump.
62. The card (`event-card`): "⚽ Trening · NK Primjer", the title (20; struck when cancelled), "ponedjeljak, 16. studenoga ·
    17:00–18:30" (only the time without a day), "Otkazano: {{reason}}" (red), "Promijenjeno vrijeme ili mjesto", 📍 the place,
    "okupljanje u 16:45", "Protivnik: …", the groups, "Ponavlja se: pon, sri, do 30. 6. 2027.", the note, "Odgovorite do …"
    (still after the deadline) / "Za ovaj termin ne prijavljuje se dolazak.".
63. "Dolazi li?" (`event-mine`; with a day and my members on the list): per member the name, "Dolazi" / "Ne dolazi: …" /
    "Bez odgovora" · who, regular RsvpButtons while `CanAnswer`; after the deadline no buttons and no word.
64. "Sljedeći termini" (opened without a day): EventCards from Raspored's store for this event (nothing when the store does
    not hold it).
65. The RSVP list (`event-replies`; `my.CanSeeReplies`: PR, SE, C and TM of its groups; with a day): "Dolaze: 3 · Ne dolaze: 1
    · Bez odgovora: 5", the groups BEZ ODGOVORA · NE DOLAZE · DOLAZE (12), each row "Surname Name", the answer, "Bez odgovora –
    nitko ne može odgovoriti u aplikaciji (nazovite)" (Reachable 0), " · {{by}} (sam|roditelj|pratnja|trener)", the 🩺
    MedicalDot (read once per opening: a logged look), ✓ / ✗ / ?; empty "Na ovom terminu nema članova grupe.".
66. Answer for (`my.CanAnswerStaff`): compact RsvpButtons per row (28.8).
67. "📋 Evidencija dolazaka" (38.8; the day came, not cancelled) → the sheet; otherwise "Evidencija dolazaka otvara se na dan
    termina." (12; also on a cancelled one).
68. Otkaži termin (`my.CanWrite`, red, 38.8) → the inline form: scope chips "Samo ovaj termin" (default) | "Ovaj i sljedeći" |
    "Svi termini" (a series with a day; 31.6); the label `events.cancelReason` (an object: i18next's "returned an object");
    Kiša · Teren pod vodom · Trener je spriječen (31.6; a tap replaces the text); "npr. Teren pod vodom" (max 200); "Roditelji,
    pratnja i treneri grupe dobit će obavijest odmah (oni bez aplikacije e-poštom)." (12); Otkaži i obavijesti (red, off under
    2 characters; no question) · Odustani; without a day it cancels the whole series without a word.
69. "Vrati termin (ipak se održava)" (cancelled; 38.8): restores and notifies at once, unasked.
70. "Obriši termin" (a red 17 pt text; a day, nobody answered this day): asks "Obrisati termin?" · "Termin nestaje iz
    rasporeda svih. Nitko još nije odgovorio pa nikoga ne obavještavamo." · Odustani · Obriši termin; deletes the whole
    event (a series too); 117714 when another day has answers.
71. testIDs `event-*` (`e2eTask16ui.sh`: `event-cancel`, `-scope-one`, `-reason`, `-ok`, `event-done`, `event-cancelled`).

**A.6 Danas and Termini** (`screens/KlubTodayScreen`, `components/KlubTodayCards`; Danas the "Klub" tab `today`, `/klub`; Termini
☰ (PR SE C TM), `/klub/dogadaji`)
72. Danas' header "Danas" (the pill), ❓, 🔔; the club bar (a target with several clubs). Termini: ‹ Natrag, "Termini", the
    club bar.
73. "👥 Moje grupe" card (C, TM; `klub-today-groups`): "U11 · članova: 14" lines (≈ 31, < 44) → the roster.
74. "📝 Čeka vas" card (PR, SE; `klub-today-paperwork`): "Upisi za odobrenje: {{n}}" → Upisi; "Zahtjevi roditelja: {{n}} (u
    konzoli)", "Prijedlozi trenera: {{n}} (u konzoli)" → the console.
75. "💶 Novac" card (`klub-today-money`): "Dužnika: {{n}} · dospjelo {{amount}}" (PR, TR → Dužnici) / "Dužnika: {{n}}" (SE,
    no target); "Klub još nema žiro račun (Postavke kluba u konzoli).", "Nijedan izvadak još nije uvezen (u konzoli).", "Zadnji
    izvadak uvezen prije {{n}} dana." (red after 10) → the console; "Stavke izvatka za pregled: {{n}} (u konzoli)" → the
    console; "Zadnji obračun: {{period}} · izdan | nacrt" (text).
76. "📌 Obveze kluba" (B; `klub-today-obligations`): "Otvoreno: {{n}} · rok unutar 30 dana: {{soon}} · kasni: {{late}}" (red
    when late) / "Nema otvorenih obveza." → Obveze kluba; the cards are counts only (no logged look, so read on socket
    events).
77. "＋ Novi termin" (38.8; `my.CanWriteAny`; `klub-event-new`) → the form.
78. Termini: group chips "Sve grupe" + groups (31.6; more than one group; `klub-events-group-<g>`).
79. A spinner; the error "events.loadFailed" (`klub-events-error`); empty "events.noneThisWeek" / "events.noneSoon".
80. The days ("Danas" in the primary colour, else "ponedjeljak, 16. studenoga"); each occurrence a card (≈ 85; the whole card
    → Termin; `klub-event-<e>-<d>`): "17:00–18:30" (16 bold; struck when cancelled), "✓ 9 · ✗ 1 · ? 4" (RSVP on and counts
    sent), "⚽ Trening U11" (15), "U11 · Igralište" (13), "Otkazano: {{reason}}" (red, a red border) / "Promijenjeno vrijeme ili
    mjesto" (12, < 12.5).
81. Inside the card, the attendance chip "📋 Evidencija" / "📋 12 od 14" + " · nije poslano" (`AttCanWrite` or `AttMarked`; a
    27.6 pt pill, 13 pt, a target inside a target; `klub-event-<e>-<d>-attendance`) → the sheet.
82. Danas' foot (`events.todayFoot`, 12); pull to refresh; re-read on the bump.

**A.7 The attendance sheet** (`screens/AttendanceSheetScreen`, `attendance`, `/klub/evidencija/<event>/<day>`; from Danas' chip,
Termin, Dolasci; the API decides who writes: the board once the day came, a coach or team manager of its groups for 7 days)
83. ‹ Natrag, "Evidencija dolazaka", the club bar; a restart into an update waits while it is open.
84. A spinner; the error (`attendance-error`); "Bez veze: …" (the offline copy, or none) in amber (`attendance-offline`).
85. The unsent banner (`attendance-unsent`): "⏳ Nije poslano: {{n}}" / "Šaljem…" / the refusal's sentence (`attendance-failed`),
    Pošalji sada (38.8; `attendance-send-now`), Odbaci (38.8; discards the refused taps unasked; `attendance-discard`).
86. The occurrence card (`attendance-occurrence`): "⚽ Trening U11", "ponedjeljak, 16. studenoga · 17:00–18:30", "U11 ·
    Igralište", "Otkazano: …", the read-only reason (`WRITE_CODE_KEY`, amber; `attendance-readonly`), "Možete mijenjati do
    23.11." (a coach).
87. "✓ Svi prisutni ({{n}})" (38.8, < 44, full width at the top; while anyone is unmarked; `attendance-all`): the unmarked
    present, the "Ne dolazim" ones excused with their reason.
88. The counts (13; `attendance-counts`): "Prisutni {{present}} · kasne {{late}} · ispričani {{excused}} · odsutni {{absent}} ·
    neoznačeni {{unmarked}} · gosti {{guests}}".
89. Each player (`attendance-player-<m>`; ≈ 123 pt): "Surname Name" (15) + " · gost (U13)", the RSVP "Dolazi" / "Ne dolazi: …" /
    "Bez odgovora" + "nije na popisu" (13), the 🩺 MedicalDot (24 × 24, colour only; read once per opening: a logged look),
    the status in its colour "✓ Prisutan" / "Kasni" / "Ispričan: {{reason}}" / "✗ Odsutan" / "Predloženo: ispričan" / "Nije
    označeno" + " · nije poslano" (13); an absent row on a red surface.
90. The four status buttons ✓ Tu · Kasni · Ispričan · ✗ Nema (37.6, < 44; ≈ 78 wide; 6 apart, < 10; the chosen one filled,
    Nema red; one tap each; `attendance-player-<m>-<status>`).
91. Ispričan: the reason field (38; prefilled from "Ne dolazim"; max 300; `-reason`) and Spremi (38.8; when changed).
92. "+ Gost iz druge grupe" (a 28.8 pt link; `attendance-guest-add`) → the inline form: "Gost iz druge grupe" (12), the search
    (38), Traži (38.8), the hits as rows (≈ 34) → added present; "Nije pronađen…" / the offline line.
93. "Treneri na treningu" (`attendance-coaches`): each coach ☐ / ☑ (40, < 44) + " · voditelj ekipe" + " · nije poslano";
    "Ostali treneri kluba ({{n}})" (a 28.8 pt link); "Nema trenera."
94. The change log (`attendance-changes`): "{{who}}: {{from}} → {{to}} · {{by}} · 16.11. 18:40" + " · ispravak" (after 7
    days).
95. "Prvi put spremljeno: …" and the foot `attendance.foot` (12); pull to refresh (it also sends).

**A.8 Dolasci** (`screens/KlubAttendanceScreen`, `klubAttendance`, `/klub/evidencija`; PR SE C TM)
96. ‹ Natrag, "Dolasci", the club bar; pull to refresh (also sends); re-read on the bump.
97. "Nije poslano" card (`klub-attendance-unsent`, amber): each waiting sheet "{{title}} · pon 16.11." (a text link with no
    role → the sheet), "Nije poslano: {{n}}" / "Šaljem…", the refusal, a red "Odbaci" (a text; discards unasked); Pošalji
    sada (38.8).
98. "Zadnjih 7 dana" (`klub-attendance-sheet-<e>-<d>`): each held occurrence a card (≈ 85) "⚽ Trening U11", "pon 16.11. ·
    17:00–18:30 · U11", "12 od 14" (green) / "nije uzeta" (amber) + " · samo čitanje" + " · nije poslano" → the sheet; none
    "attendance.recentNone".
99. "Brojke": Ovaj mjesec | Sezona (chips 31.6; `klub-attendance-period-*`), group chips (more than one).
100. By group and kind (`klub-attendance-groups`): "U11 (8 termina) · 18 od 20 · 90 % · ispričan: 1 · kao gost: 1", the kinds
     the same; by player (`klub-attendance-player-<m>`, rows ≈ 34) → the member; by coach "Ana Horvat: 12 termina · 18 h".
101. The error, a spinner, the foot `attendance.listFoot` (12).

**A.9 Grupe and Popis grupe** (`screens/GroupsTabScreen`, `screens/GroupsScreen`, `components/GroupsList`; the tab `groups`
(every K) and ☰ › Popis grupe (PR C TM), `/klub/grupe`, `/klub/popis`)
102. Grupe's header "Grupe", ❓, 🔔, the club bar; Popis grupe ‹ Natrag; the API's rows (C and TM their groups, B all).
103. "Sezona {{name}}" (13 upper case); "Klub još nema sezonu. …" / "U ovoj sezoni još nema grupa. …" (B) / "U ovoj sezoni
     nemate nijednu grupu. …".
104. Each group a card (≈ 94, 12 apart; `group-row-<id>`): the name (17), "{{sport}} · godište 2015. · {{place}}", the coaches
     "Ana Horvat (glavni trener), …" or "bez trenera", "Članova: {{n}}" (12, < 12.5), "›"; an inactive group only at opacity
     0.6.
105. A spinner; the error "Grupe se nisu mogle učitati. Pokušajte ponovno." (no button); pull to refresh; re-read on
     `club:changed`.

**A.10 The roster** (`screens/RosterScreen`, `components/RosterStatusIcons`, `components/ChatLinks.tsx`, `components/MedicalDot`;
`klubGroup`, `/klub/grupe/<id>`; any K who reaches it; the API's rows and columns)
106. ‹ Natrag, the group's name, the club bar; pull to refresh (the only re-read of the medical icons: a logged look).
107. The head (`roster-group`): the name (20), the facts; "📅 Sljedeći termin: {{title}} · DD.MM. HH:MM" (`roster-next-event`;
     RSVP on, within 14 days).
108. B: "Upozorenja registra trenera (ništa ne priječe)" with "⚠️ {{name}}: nema posebnog uvjerenja | razina 1 sam s mlađima od 16
     | nije u Registru stručnih kadrova | nije upisano je li u Registru | licencija istječe za {{n}} dana"
     (`roster-coach-warning-<kind>-<user>`).
109. "💬 Razgovor grupe (n)" (in the conversation) and "👪 Razgovor roditelja" (open), ≈ 38, 8 apart, a plain sheet that does
     not follow the size (`roster-chat-group`, `-parents`); the switch "Razgovor roditelja grupe (roditelji i treneri)"
     (`roster-parents-switch`; shown to all, PR SE and the group's coaches may; off closes it at once, unasked); nothing on a
     failed read.
110. The error "Popis grupe nije se mogao učitati. …"; a spinner; empty "U ovoj grupi još nema članova.".
111. The legend (`roster-icons`): three grey icons and "Oznake uz člana: dolazak na sljedeći termin, liječnička svjedodžba,
     članarina. Zeleno je u redu, narančasto traži pažnju, crveno nije u redu, sivo se ne prikazuje." (12).
112. Each member a ListRow "Luka Horvat" · "2015. godište · 11 god." (when sent: PR, SE, C) → the member (`roster-row-<id>`).
113. The three dots (24 × 24, 4 apart, 12 pt emoji; pale backgrounds only: colour alone): 📅 RSVP (green yes, red no, orange no
     answer, grey off the list), 🩺 medical (read once per opening; grey when `CanSee` 0), 💶 fees (C TM TR: ok / warn / bad;
     PR SE: Owes orange / green); VoiceOver "{{name}}: {{word}}" (the RSVP read with the fee's words);
     `roster-icons-<m>-<kind>-<state>`.
114. "Članova u grupi: {{n}}" (12); re-read on `club:changed` (never medical).

**A.11 The member, "Klub"** (`screens/MemberScreen`, `components/MemberFeesBlock`, `AttendanceBlock`, `MedicalBlock` (staff);
`klubMember`, `/klub/clanovi/<id>`; each role gets its own columns: C number, name, birth, groups, contacts; TR number, name,
category, groups, payer contacts; PR SE all and the history)
115. ‹ Natrag, "Član"; pull to refresh (the record only); a spinner; the error (no button).
116. The record (`member-record`): the name (20), "Članski broj {{n}} · bivši član"; the lines (label 13 at 120 pt, value 14,
     selectable): Kategorija (B), Datum rođenja (PR SE C), Spol, OIB ("upisan" / "nije moguće pročitati"), Adresa, Datum
     pristupanja (PR SE), Prestanak članstva, Razlog prestanka, Račun u aplikaciji, Napomena.
117. "💬 Poruka igraču i roditeljima" (≈ 38, full width; a current member; `member-chat`) → the 'player' conversation; the hint
     (12) and the refusals 117829, 117843 (12, red).
118. Članarine (`member-fees`; nothing while loading or on a refusal): SE "Duguje" / "Ne duguje"; C TM "u redu" / "duguje" /
     "duguje dugo"; TR PR the state, "Saldo: {{amount}}" (17), "od toga dospjelo: …" (12), the ledger lines (title, "{{date}} ·
     otvoreno|djelomično plaćeno|plaćeno|stornirano|otpisano" 12, the amount, the balance 12), "Naplati gotovinu" (≈ 37, < 44;
     `member-fees-cash`) → Naplata u gotovini; the hints "Iznose vide blagajnik i predsjednik." / "Popusti, storno i novo
     terećenje: u konzoli, …" (12).
119. Dolasci (`member-attendance`; PR SE C TM by the app's role list; nothing on 117501): "Ovaj mjesec: 7 od 8 · 88 % · ispričan:
     1 · kasnio: 2 · kao gost: 1", "Sezona …", per kind, the last 8 rows "16.11. Trening U11 — ✓ Prisutan".
120. Liječnička svjedodžba (`member-medical`; PR SE C): closed, "Zdravstveni podaci: otvaraju se samo kad ih trebate. Svaki uvid
     bilježi se u evidenciji koju vide predsjednik i roditelji." · Prikaži (≈ 37; a logged look); then the status box (A.26),
     the exams, Potvrdi s papira (≈ 30; unasked), Obriši (≈ 30, 8 apart; asks), Upiši pregled (≈ 37) → the form (A.26).
121. Grupe (`member-groups`): "U11 · 2026./2027. · od 1.9.2026" or "Trenutačno nije ni u jednoj grupi."; Kontakti
     (`member-contacts`): the name, "mama · plaća članarinu", "📞 091…" and "✉️ …" (≈ 29, 0 apart) → the dialer / mail ("Nije
     uspjelo" alert); "Nema upisanih kontakata."; Povijest grupa (PR SE); "Podatke člana uređujete u konzoli." (12).

**A.12 Članovi** (`screens/MemberSearchScreen`, `klubMembers`, `/klub/clanovi`; B)
122. ‹ Natrag, "Članovi", the club bar; the search "Ime, članski broj ili cijeli OIB" (≈ 40, < 44; debounced 350 ms, max 60).
123. "Sadašnjih članova: {{n}}" / "Pronađeno: {{n}}" (12) with a spinner; the error; each member a ListRow "br. 12 · U9, U11 ·
     2015. godište · bivši član" (one line, cut) → the member; empty "Nijedan član ne odgovara pretrazi." / "Klub još nema
     upisanih članova."; no pull.

**A.13 Novi termin / Promjena termina** (`screens/KlubEventFormScreen`, `klubEventForm`, `/klub/dogadaji/novi`,
`/klub/dogadaji/<id>[/<day>]/uredi`; writers by the API: `my.CanWriteAny`, the groups with `CanWrite`)
124. ‹ Natrag (drops everything unasked), the title, "Spremi" in the top bar; a spinner; every message at the top.
125. A series: "Što mijenjate?" Samo ovaj termin | Ovaj i sljedeći | Svi termini (≈ 32; changing it resets day, times, place
     and note unasked; "Samo ovaj" keeps only time, place and note editable; without a day only "Svi termini").
126. Vrsta: ⚽ Trening (default) 🏆 Utakmica 🏅 Turnir ⛺ Kamp 🗣️ Sastanak 📌 Događaj (≈ 32); Naziv (≈ 38, max 120, "Prazno = vrsta
     i grupa (npr. Trening U11)"); Grupe (multi chips, none preselected); Protivnik (a match).
127. Mjesto: the club's places + "Drugo mjesto" (the default) with "Upišite mjesto (npr. Gradski stadion)".
128. Dan / Prvi dan (typed, prefilled tomorrow; "dd.mm.gggg" hard-coded; shown in English as M/D/YYYY but parsed D/M); Početak /
     Završetak (typed "17:00" / "18:30"; 17:00, 17.00, 7:05 accepted); "Završava drugi dan (kamp, turnir)" typed.
129. Okupljanje prije početka: Bez · 15 · 30 · 45 · 60 min; Napomena (≥ 70, max 1000).
130. "Ponavlja se svaki tjedan" (a switch; fills the weekday and Do = Dan + 90), the weekdays pon…ned (chips), "Do (zadnji dan)"
     typed.
131. "Pitaj tko dolazi" (on), "Rok za odgovor" Do početka · 2 h prije (default) · 24 h · 48 h, "Za „Ne dolazim” treba razlog"
     (off), "Tko nije odgovorio dobiva podsjetnik 48 sati prije i u zadnjem satu prije roka …" (12).
132. "Spremi termin" / "Spremi promjenu" (≈ 39, < 44; at the bottom after 4–5 cards); the foot "Vrijeme je zagrebačko. …" (12);
     the validations "Upišite dan kao dd.mm.gggg.", "Upišite vrijeme kao 17:00.", "Završetak mora biti nakon početka.",
     "Odaberite barem jednu grupu.", "Odaberite dane u tjednu.", "Upišite do kada se ponavlja …", "Promjena nije spremljena.",
     "Termin se ne može učitati." (the form stays saveable after it).
133. Spremljeno (`klub-event-form-saved`): "Spremljeno. Grupa je obaviještena ({{n}})." / "Spremljeno."; the clash card "⚠️
     Preklapa se s drugim terminom na istom mjestu" with up to 8 lines and "… i još {{n}}"; "Termin je spremljen. Ako je to
     greška, promijenite vrijeme ili mjesto." (12); Gotovo (≈ 39); no clash and nobody told: straight back.
134. testIDs `klub-event-form-*`, `klub-event-clashes` (`e2eTask16ui.sh`).

**A.14 Moj profil trenera** (`screens/KlubCoachProfileScreen`, `klubCoachProfile`, `/klub/profil-trenera`; C TM; others 117904)
135. ‹ Natrag, the title, the club bar; pull to refresh (resets an open proposal); a spinner; the error.
136. The note "Prijedlog je poslan. …" (green; a failure in the same green).
137. The card: the name (18), my groups or "Nemate grupa u tekućoj sezoni.", the 13 fields ("Razina (1–5)", "U Registru stručnih
     kadrova", "Broj u Registru", "Pedagoške kompetencije", "Mentor", "Razina mentora", "Licencija saveza", "Licencija vrijedi
     do", "Sati usavršavanja (3 god.)", "Razdoblje od", "Ugovor s klubom", "Ugovor od", "Datum rođenja"), or "Klub još nije
     ništa upisao.".
138. "Upozorenja": "Nema upozorenja." or "⚠️ Nema važećeg posebnog uvjerenja | Razina 1 sami s mlađima od 16, … | Niste upisani
     u Registar … | Nije upisano … | Licencija istječe za {{n}} dana · {{group}}"; "Upozorenja ništa ne priječu; …" (12).
139. "Moji prijedlozi": "{{field}}: {{value}}; …" with "čeka odluku" / "prihvaćen" / "odbijen" / "zamijenjen novim" · the reason;
     no withdraw.
140. "Predložite izmjenu" (≈ 39; `my.CanPropose`) → the form: 13 fields on one screen (number pads for Razina, Razina mentora,
     Sati; switches; dates typed GGGG-MM-DD with "Datume upišite kao GGGG-MM-DD."); Pošalji prijedlog (only the changes; off until
     something changed) and Odustani (discards unasked), 12 pt apart in height; `coach-profile-*` (`e2eTask21ui.sh`).

**A.15 Poruke, the list** (`screens/MessagesScreen` `index.tsx`; the tab `messages` / `clubMessages`, `/poruke`, `/klub/poruke`;
everyone)
141. Header: the dead "Poruke" pill, ✏️ "Nova poruka" (on Obavijesti / Ankete it opens the form for a writer and silently
     switches anyone else to Razgovori), ❓, 🔔 with its badge (38, 6 apart).
142. The club bar ("Klub"). "Moje" with more than one club: "Svi klubovi" + each club's chip (31.6, 8 apart; the choice only a
     fill, no accessibility state; `chat-filter-<club>`).
143. "Razgovori" · "Obavijesti (n)" · "Ankete (n)" (31.6; the counts within the filter or the active club; they stack vertically:
     the row's style has no `flexDirection`; `messages-segment-*`; remembered in memory; Početna's "Sve …" sets it).
144. Razgovori: the error (13 red; "Poruke se nisu učitale." / "Više niste u tom razgovoru."; no retry, no pull), a first-load
     spinner, empty "Još nema razgovora. Razgovori grupe otvaraju se sami čim je dijete u grupi." (what a helper always sees).
145. A conversation row (ListRow, 56, 6 apart; `chat-conv-<id>`): the avatar 40 (a glyph per kind ⚽ 👪 📋 🏛️ 👥 🧒 or the
     initial; inline sizes), the title "U11" / "U11 · roditelji" / "Stožer" / "Uprava" / "{{name}} i roditelji" + " 🔕" (muted)
     + " 🔒" (closed, unexplained), the line "NK Primjer · " + "Vi: …" / "Ana: …" / "Poruka je obrisana" / "Poruku nije moguće
     pročitati." / "📷 …" / "📊 …" / a system line as a RAW key, the time "14:05" / "28. stu" (12, shrinking to 10.2), the
     unread count (22 pt badge, 12 pt; grey when muted); not bold when unread; the Poruke tab has no badge.

**A.16 A conversation** (`index.tsx` thread, `MessageBubble.tsx`, `ActionSheet.tsx`, `Composer.tsx`, `PollForm.tsx`; a member of
it; an inner level)
146. Opening it joins the room, reads the view and the newest 50 (moving my read mark), re-reads the list; ‹ Natrag (38, slop
     50); the title; ⓘ "O razgovoru" (38, slop 50 × 46; no testID; nothing when the view failed).
147. "Starije poruke" (31.6; when 50 came; no testID); empty "Još nema poruka."; the day lines "Danas" / "Jučer" / a date (11,
     < 12.5); the system lines (italic 12) show raw keys `chat.sys*`.
148. A bubble (`chat-msg-<id>`, `chat-bubble-<id>`): mine right on blue, others left; the sender (12 bold) over a run; the text
     15/20 (not selectable; `chat-text-<id>`); "🚫 Poruka je obrisana" (only "Obriši za mene" left); "Poruku nije moguće
     pročitati."; the reply's quote (a 12 pt name, 13 pt text; "Poruka nije dostupna"; not tappable); the time (10, < 12.5);
     ✓ "Poslano" / ✓✓ "Pročitano" (11; direct chats, mine). **No tap action; a 350 ms long press opens the sheet.**
149. Photos: one 220 × 220, two to four 108 × 108, "+N" on the fourth; a tap → the photo viewer; no loading or failure state;
     the caption.
150. A poll in the chat: "📊 {{question}}", "Jedan odgovor" / "Više odgovora" · "Zatvorena" / "Zatvara se …" (12), "Anketa:
     savjetodavno, nije odluka kluba" (12 bold; `chat-poll-notice`); each option ○ ◉ / ☐ ☑, the text, the count, a bar (34,
     6 apart, < 44; `chat-poll-option-<o>`): a tap votes at once, my single choice again takes it back; still tappable in a
     read-only conversation; the voters' names (11) and "Glasalo: {{n}}" (12); "Zatvori anketu" (27.6; mine, open) → asks.
151. Reactions under a bubble "👍 3" (21.6, 4 apart; mine by a border only): a tap on mine removes it, on another makes it mine.
152. "{{names}} piše…" (12; never cleared by itself); "Kopirano." (12, 2.5 s); the error line (13 red, a tap clears it;
     `chat-error`); the read-only notice instead of the composer (`chat-readonly`, the API's sentence: 117802, 117009,
     117004, 117003, 117806–117809); no "new messages ↓".
153. The message sheet (long press only; a bottom modal; the title the preview, 12): the eight reactions (≈ 42 × 40, 2–4 apart;
     `chat-react-<emoji>`), ↩️ Odgovori (`sheet-reply`), 📋 Kopiraj (`sheet-copy`), 🔒 Zatvori anketu, 🚩 Prijavi poruku
     (`sheet-report`), 🗑️ Obriši za mene (always; `sheet-deleteMe`), 🚫 Obriši za sve (mine, < 24 h; `sheet-deleteAll`),
     Odustani (≈ 47); items ≈ 50.
154. The report's reasons (a sheet): "Zašto prijavljujete poruku?" Vrijeđanje ili zlostavljanje · Neprimjeren sadržaj · Traži
     kontakt ili susret · Nešto drugo (`sheet-<reason>`): a tap sends at once, no note; then "Poruka je prijavljena" ·
     "Prijava je otišla osobi za zaštitu djece u klubu i predsjedniku. …" (OK).
155. The alerts that ask: "Zatvori anketu" · "Nakon zatvaranja nitko više ne može glasati."; "Obriši za mene" · "Poruka se briše
     samo kod vas."; "Obriši za sve" · "Poruka se briše svima. U razgovoru s maloljetnicima kopija se čuva 90 dana za osobu za
     zaštitu djece u klubu." (the 90-day sentence missing when the view failed).
156. The composer: the reply bar "Odgovor za: {{name}}" (12) with ✕ (≈ 24 × 22, < 44); the photo-consent notice (rule 6) "Bez
     privole za interne fotografije: {{names}}. Ne šaljite fotografije na kojima su." (`chat-photo-consent`); the staged photos
     (64 × 64, ✕ 22 with slop 38; removed unasked); ＋ "Dodaj" (40, < 44; `chat-attach`) → Kamera · Galerija · Anketa (a
     sheet; `sheet-camera|gallery|poll`); the field "Poruka" / "Opis fotografija (nije obavezan)" (38; max 4000; Return a new
     line; `chat-input`); ↑ "Pošalji" (40; off by opacity; a spinner; `chat-send`); the draft lost on Natrag (a restart waits for
     it).
157. Picking photos: "Najviše {{n}} fotografija u jednoj poruci."; the rule-6 check before the picker (117810 "Fotografije u
     razgovorima s maloljetnicima u ovom klubu nisu uključene."); "Aplikacija nema pristup kameri ili galeriji.";
     "Fotografiju nije bilo moguće pripremiti."; 117811.
158. The chat's poll form (a level; no testIDs): ‹ "Odustani" (discards unasked), "Nova anketa", "Pošalji" in the top bar (off with
     no word why); Pitanje (38, max 300), Odgovori (2–10, 38, 8 apart; ✕ ≈ 35 × 38 unasked; "＋ Dodaj odgovor" a 16.8 pt link),
     "Može se odabrati više odgovora" (a switch), "Anketa se zatvara" Ručno · Za 1 sat · Za 1 dan · Za 3 dana · Za tjedan dana
     (31.6), "Svi u razgovoru vide tko je što odabrao." (12); 117817, 117818.


**A.17 O razgovoru, Nova poruka, the photo viewer, the Obavijesti and Ankete segments** (`ChatInfoPanel.tsx`,
`NewChatPanel.tsx`, `PhotoViewer.tsx`, `components/AnnouncementRows`, `components/PollRows`)
159. O razgovoru (an inner level): ‹ Natrag, "O razgovoru", "Spremi" in the top bar (`my.CanManage` and a changed name; renames
     unasked; no testID); the error; the avatar 72, the title (inline 18), the club (12).
160. The roster hints (13): the group's "Razgovor grupe slijedi popis kluba: treneri grupe, igrači s vlastitim računom (od 16
     godina) i roditelji ili skrbnici maloljetnih igrača. Pratnja (baka, djed) nije u razgovorima.", the parents', "Stožer: …",
     "Uprava: predsjednik, blagajnik i tajnik."; the minors' card (`chat-info-minors`); the closed card.
161. "Naziv razgovora" (CanManage; 38, max 80); "U razgovoru: {{n}}" (12); each member a row (48, 6 apart; not a target): "Ana
     Horvat (Vi)", "trener" / "mama · Luka" / "igrač" (rule 5: never a contact; `chat-member-<user>`), 🔒 (12) on one added
     by rule 2, its hint "🔒 Roditelji i skrbnici djeteta u razgovoru dodani su sami i ne mogu se ukloniti; razgovor mogu
     utišati." (12); ✕ "Ukloni: {{name}}" (CanManage, not auto; ≈ 39 × 38 with slop) → asks "Ukloni iz razgovora".
162. "Dodajte osobe" (CanManage; chat.people; a failure silent): rows with a check circle (44), "roditelj · Luka · U11 ·
     maloljetan", Dodaj odabrane (45; adds unasked) and its hint "Nove osobe vide poruke od trenutka dodavanja. …" (12).
163. "🔕 Utišaj razgovor" (a switch ≈ 31; `chat-mute`) and its hint; "Izađi iz razgovora" (42; custom or player kind, not auto;
     asks "Više nećete vidjeti nove poruke ovog razgovora."; `chat-leave`); "Obriši razgovor kod mene" (42; direct, custom,
     player, not auto; asks "Razgovor nestaje s vašeg popisa; sljedeća poruka ga vraća."); roster kinds offer none (117827).
164. Nova poruka (✏️; an inner level): ‹ "Odustani", "Nova poruka" / "Novi razgovor" with "Otvori" in the top bar (custom mode);
     club chips with several clubs (31.6; no state); staff only "💬 Nova poruka" · "👥 Novi razgovor" (31.6;
     `chat-new-direct|custom`); the custom mode's "Naziv razgovora" (`chat-new-title`) and hint; the direct mode's hint (staff:
     "Privatno pišete odraslima. Maloljetnom igraču pišete porukom igraču i roditeljima." / others: "Privatno možete pisati
     osoblju kluba, a roditeljima iste grupe samo ako klub to dopušta.").
165. The search "Traži po imenu, djetetu ili grupi" (38); a spinner (forever with no club: a helper, a parent whose child is in
     no group); "Nema osoba kojima možete pisati u ovom klubu."; the people (48 / 44, 6 apart; `chat-person-<user>`) with why
     ("predsjednik", "trener · U11", "igrač · maloljetan", "roditelj · Luka · U11"), staff first; who is offered is the API's
     `chat.people`.
166. A tap opens a private chat (rule 4); 117806 on a minor → asks "Privatni razgovor s maloljetnikom nije dopušten" · "Odrasla
     osoba ne dopisuje se privatno s maloljetnim igračem. Pošaljite poruku igraču ({{name}}) i njegovim roditeljima: …" ·
     Odustani · Poruka igraču i roditeljima (→ the 'player' conversation; 117829, 117830, 117843); other refusals an error line
     (117805, 117807, 117808, 117809; a minor tapping staff: 117806 with no offer); custom: picks toggle, Otvori (117823, 117824,
     117825, 117842); Odustani discards unasked.
167. The photo viewer (a Modal, 95 % black): pages by swipe only (no arrows; on the web a horizontal scroll), a tap anywhere
     closes, "n / total" (14), ✕ "Zatvori" (≈ 30 × 43, no testID), the caption (15); a failed photo is black with no word; no
     zoom, save or share.
168. Obavijesti segment (`messages-announcements`): "＋ Nova obavijest" (42; "Klub" mode, an active-club role PR SE C TM;
     `messages-announcement-new`); empty "Još nema obavijesti." (also while loading or after a failure).
169. Ankete segment (`messages-polls`): "Anketa: savjetodavno, nije odluka kluba" (13, inline 800); "＋ Nova anketa" (42; the same
     writers; `messages-poll-new`); empty "Nema anketa." (also while loading or after a failure).
170. AnnouncementRows (Poruke, Početna; `ann-row-<id>`, `home-ann-<id>`): 📤 mine / 📣 (20, inline), "❗ " + the title + " 📎",
     bold when unopened, "NK Primjer · Ana Horvat · 13.11. 14:05 · ispravljeno · povučeno · otvorilo 12/14" (mine) and the
     excerpt; dimmed when withdrawn; "●" (12, inline; "Nepročitano"); an important unopened one first.
171. PollRows (Poruke, Početna; `poll-row-<id>`, `home-poll-<id>`): 📤 / 🗳️, the question (bold when it waits for me), "NK Primjer ·
     Ana Horvat · zatvorena | odgovorili ste | otvorena do {{when}} · odgovorilo 9 od 14 (mine) · savjetodavno"; dimmed when
     closed; "●" ("čeka vaš odgovor"); open-and-unanswered first; never for a helper.

**A.18 Obavijest, Obavijesti kluba, Nova obavijest** (`screens/AnnouncementScreen`, `KlubAnnouncementsScreen`,
`KlubAnnouncementFormScreen`)
172. Obavijest (`announcement`, `/obavijest/<id>`, the mails link here; the recipients P, H, PL, C, TM, B as targeted, the author,
     PR, SE): ‹ Natrag, "Obavijest"; the error; opening it calls `seen` once (a recipient).
173. "Obavijest je povukao/la {{who}}, {{when}}. Razlog: …" (`announcement-withdrawn`); the title with "❗ " (15), "NK Primjer · Ana
     Horvat, trener · 13.11. 14:05" (12), "✎ Ispravljeno {{when}}", the body (selectable; inline 16 pt, not following the size)
     or "Obavijest je povučena: tekst i privitci više nisu dostupni." for a recipient.
174. The files "📎 {{name}}" (42, 8 apart; a spinner; "Dijeljenje datoteka na ovom uređaju nije dostupno." / "Privitak nije
     otvoren. …"); "Za: U11 · Roditelji i pratnja, Igrači" and "Dobili ste je kao: roditelj (Luka)" (12).
175. "▸ / ▾ PRIJE ISPRAVKA (n)" (≈ 26): "Ispravio/la …" with the old title and text.
176. "TKO JE PROČITAO" (`my.CanSeeSeen`): "Otvorilo {{n}} od {{of}} · e-poštom poslano: {{m}}", "Prikaži popis" / "Sakrij popis"
     (42), the rows "✓ / ○ {{name}} (bez aplikacije)", the kinds, "Otvoreno …" / "nije otvoreno · e-pošta isključena | bez e-pošte
     | šalje se e-poštom | poslano e-poštom | e-pošta nije poslana"; never a contact.
177. `my.CanManage` (author, PR, SE): "✎ Ispravi" (42) → the correction; "Povuci obavijest" (42, 8 under Ispravi) → an inline
     panel: "Primatelji će vidjeti da je obavijest povučena, ali ne i njezin tekst. E-pošta koja još nije otišla neće otići."
     (12), "Razlog (nije obavezno)", "Povuci obavijest" (danger; no cancel; a white spinner on pale red).
178. Obavijesti kluba (☰; PR SE C TM; the API: PR SE all, C TM their own): ‹ Natrag, "Obavijesti" (no club bar); pull to refresh
     (its spinner on every load); "＋ Nova obavijest" (45; `access.CanWrite`; `klub-announcements-new`) or "Klub je u pripremi:
     obavijesti se šalju tek kad je klub aktivan." (for any CanWrite ≠ 1); the error; "Klub još nema obavijesti."; the rows
     (ListRow, two lines cut: "{{targets}} · {{author}} · 13.11. 14:05 · ispravljeno · povučeno · otvorilo 12/14"; at most 100).
179. Nova obavijest (`klubAnnouncementForm`, `/klub/obavijesti/nova`; with an id the correction, `/obavijest/<id>/ispravak`): ‹
     Natrag (discards unasked), "Nova obavijest" / the correction's title; a spinner; "ann.form.correctNote" / "ann.setupNote"
     info cards.
180. Naslov (38; max by `ANNOUNCEMENT_LIMITS`; one line) and Tekst (multiline ≥ 140) (`klub-announcement-title|body`); 🖼 "Slike
     ({{n}} od 5)" (42; the library; "ann.form.photosDenied") and "remove all" (12 pt hint text, unasked); "PDF-ove dodajete u
     konzoli." (12); "Važno" (a switch with its hint; `klub-announcement-important`).
181. The audience: its hint (the coach's "only your groups" or the board's); Cijeli klub · Sekcije · Grupe (chips ≈ 32; where
     offered); the sections or groups (chips; a coach's only group preselected; "ann.form.noGroups"); Roditelji i pratnja (on),
     Igrači, Treneri, Uprava (`MayBoard`) as switches with hints (`klub-announcement-<To…>`); the preview "Obavijest će dobiti
     {{n}} osoba" with its channels' line (push, mail, off, no e-mail, contacts) (`klub-announcement-preview`).
182. The blocked reason (12) above "Pošalji" / "Spremi ispravak" (45; a spinner; `klub-announcement-send`): "ann.form.needTitle",
     "needBody", "needScope", "needAudience", the SendCode's sentence, "ann.form.nobody"; the error; after sending the
     announcement opens.

**A.19 Glas kluba** (`screens/PollScreen`, `KlubPollsScreen`, `KlubPollFormScreen`, `DecisionsScreen`, `DecisionScreen`)
183. Anketa (`poll`, `/anketa/<id>`; recipients P, PL, C, TM, B as asked, never H; managers the author, PR, SE; opening marks
     its alerts read): ‹ Natrag, "Anketa"; the error; the notice "Anketa: savjetodavno, nije odluka kluba" (13, 800) and "Odgovori
     pomažu upravi i trenerima, ali ne odlučuju: odluke donose tijela kluba." (`poll-notice`).
184. The card: the question (15), "NK Primjer · Ana Horvat, trener · 13.11." (12), "anonimno | s imenom · više odgovora | jedan
     odgovor · rezultati nakon zatvaranja | rezultati nakon odgovora", "Zatvorena …" / "otvorena do …" (`poll-state`), "Pitani
     ste kao: …".
185. The answer: "Vaš odgovor" / "Odaberite jedan ili više odgovora" / "Odaberite jedan odgovor" (12); answered "Odgovorili ste
     {{when}}. Anketa je anonimna: …" / "… {{when}}: {{what}}" (`poll-answered`); the options ○ ◉ / ☐ ☑ (≈ 32, 6 apart;
     `poll-pick-<o>`); "Pošaljite odgovor" (45; dimmed until picked; `poll-send`) → the inline confirm "Odgovor se šalje jednom i
     ne može se promijeniti. Odgovarate u svoje ime (ne za svako dijete posebno)." (12) and "Da, pošaljite" (45; `poll-send-ok`;
     no Odustani; a tap on an option hides it); FINAL; "Nije spremljeno, pokušajte ponovno.".
186. Cannot answer (`poll-cannot`): "Anketa je zatvorena: odgovori se više ne primaju.", "Na ovu anketu već ste odgovorili: jedan
     odgovor po korisničkom računu.", "Klub je još u pripremi: …".
187. Rezultati (`poll-results`): hidden "Rezultati se vide kad se anketa zatvori." / "… nakon što odgovorite."; shown "odgovorilo
     {{a}} od {{n}}", each option "✓ {{label}} · {{votes}} ({{pct}} %)" with a bar (inline 6), the notice again (12).
188. A named poll's manager: "▸ / ▾ TKO JE ŠTO ODABRAO (n)" (≈ 26): "✓ / ○ {{name}}: {{choice}}" + via; anonymous: "Anketa je
     anonimna: veza osobe i odgovora se ne čuva, pa nema ni popisa imena.".
189. Manager, open: "Zatvorite anketu" (42; unasked, final; `poll-close`) with "Odgovori se više ne primaju, a rezultate vide svi
     koje ste pitali."; "Ova anketa je savjetovala odluku kluba ›" (12, ≈ 23) → Odluke (all clubs); re-read on `polls:changed`.
190. Ankete (☰; PR SE C TM; the API: PR SE all, C TM their own): ‹ Natrag, "Ankete" (no club bar); the notice (13 bold, orange);
     "＋ Nova anketa" (45; `access.CanAsk`) or "Ankete se postavljaju kad je klub aktivan."; the error; "Klub još nema anketa.";
     the rows (🗳️ inline 20; "{{targets}} · {{author}} · zatvorena | otvorena do … · odgovorilo 9 od 14 · anonimno"); pull.
191. Nova anketa (`klubPollForm`, `/klub/ankete/nova`; PR SE C TM; a coach's own groups): ‹ Natrag (discards unasked); the notice;
     "Pitanje" (38, max 300, "npr. Koji termin vam više odgovara?"); "Ponuđeni odgovori (od 2 do 10)" (38, 8 apart, max 120),
     ✕ (≈ 26 × 22; unasked), "＋ Dodajte odgovor" (≈ 27); "Može se odabrati više odgovora", "Anonimna anketa" with "Čuvaju se
     samo zbrojevi i tko je odgovorio, nikad tko je što odabrao." (switches).
192. "Kada se vide rezultati" rezultati nakon odgovora (default) | nakon zatvaranja; "Anketa je otvorena" 1 · 3 · 7 (default) ·
     14 · 30 d.; "KOGA PITATE" (12): Cijeli klub · Sekcije · Grupe (B), the sections, the groups (the only one preselected);
     Roditelji i pratnja ("Roditelji i skrbnici (pratnja ne dobiva ankete)."), Igrači, Treneri, Uprava (`MayBoard`) switches.
193. The preview "Anketu će dobiti {{n}} osoba (svatko jednom)" and "Pratnja ne dobiva ankete: izostavljeno {{n}}." (nothing when
     it fails); the blocked reason (12): "Upišite pitanje.", "Upišite barem dva različita odgovora i uklonite prazne.",
     "Odaberite grupe." (also for Sekcije), "Odaberite koga pitate.", "U odabranoj publici nema nikoga.", 117009;
     "Postavite anketu" (45; unasked; then the poll opens; `klub-poll-send`).
194. Odluke kluba (`decisions`, `/odluke` "Moje" ☰ and `/klub/odluke` "Klub" ☰ (no club passed: every club's); B all, members,
     parents and staff the "members" ones): the info "Odluke tijela kluba (skupština, upravni odbor, predsjednik) …" (13); club
     chips with several (≈ 32; no role); the error; "Niste član nijednog kluba (ni roditelj člana)." / "Klub još nije objavio
     nijednu odluku."; the rows (📜 inline 20; "1/2026 · {{title}}", "NK Primjer · Upravni odbor · {{day}} · zamijenjena
     odlukom 2/2026 · 📎 1"; a replaced one dimmed); pull (two spinners on the first load).
195. Odluka (`decision`, `/odluka/<id>`; read only: never edited, no vote): "zamijenjena odlukom {{label}}" / "stavljena izvan
     snage …" (≈ 56; a target only when I may read the newer one); "{{label}} · {{title}}"; "NK Primjer · Upravni odbor · {{day}}
     · {{session}}" (12); "ispravlja odluku …" / "stavlja izvan snage odluku …" (12, ≈ 23; blue or grey: colour alone); the text
     (inline 16); the files (42, 8 apart); "Upisao/la … · samo uprava | svi članovi" (12); "SAVJETODAVNA ANKETA" → Anketa; "Odluka
     upisana u knjigu odluka ne mijenja se: ispravak ili stavljanje izvan snage nova je odluka." (12).

**A.20 Članarine and Uplatnica** (`screens/FeesScreen`, `screens/SlipScreen`, `components/SlipBarcode`; "Moje" ☰ (no roles); the
API's rows: own, P's children, H only as the named payer)
196. Članarine (`fees`, `/clanarine`): ‹ Natrag; the lead "Što klubovi terete vas i vašu djecu: …" (14); a spinner; the error;
     empty "Ovdje će biti članarine kad vas klub poveže s članom i izda prvo terećenje."; pull; re-read on `fees:changed`.
197. Each member a card (≈ 117; `fees-member-<m>`): the name (20), "NK Primjer · ja / · vi ste platitelj", "Otvoreno: {{amount}}"
     (20 bold), "dospjelo {{amount}}" (red) / "sljedeće dospijeće {{date}}", or "Sve je podmireno." / "U pretplati: …" (green);
     the footnote "Novac ide izravno na račun kluba. Aplikacija ne naplaćuje ništa …" (12).
198. A member (`/clanarine/<member>`; the alerts slip_new, fee_reminder): the name, the club, "Ukupno za platiti: {{amount}}" /
     "U pretplati" / "Sve je podmireno." (17), "duguje: … / duguje dugo: …" (12, red on pale red).
199. "Za platiti": each open charge (`fees-charge-<c>`): "Članarina studeni 2026" / "Početno stanje" (20), the left amount (20
     bold), "plaćeno {{paid}} od {{amount}}", "uračunat popust …", "dospijeva …" / "dospjelo …" (red); "Plati" (≈ 40; a charge
     with a reference; `fees-plati-<c>`) → Uplatnica; "Nema otvorenih terećenja.".
200. The pay box (`fees-pay-<c>`): "Podaci za uplatu" (13 bold), labels 11 (< 12.5): Primatelj, IBAN (formatted), "Model i poziv na
     broj" "HR01 …", Iznos (15, selectable: copied only by a long press); "Klub još nije upisao račun: pitajte blagajnika."; the
     footnote "Najlakše je barkodom: dodirnite „Plati” …" (12).
201. "Ostala terećenja" (`fees-earlier`): title (struck when cancelled), "otvoreno|djelomično plaćeno|plaćeno|stornirano|otpisano ·
     {{date}}", the amount; "Uplate" (`fees-payments`): "Pretplata {{amount}}: plaća iduće terećenje.", "Uplata na račun" / "Uplata u
     gotovini" · "{{date}} · poništeno · potvrda N/YYYY", "Potvrda o uplati (PDF)" (≈ 32; the share sheet / a download; alerts
     "Uplate" · "Dijeljenje na ovom uređaju nije moguće." / "Datoteku trenutačno nije moguće preuzeti. …"), the hint (12).
202. "Prikažite karticu ({{n}})" / "Sakrijte karticu" (≈ 32): every line with "saldo {{amount}}" and the hint "Kartica: sve stavke po
     datumu, …" (12, partly stale).
203. Uplatnica (`slip`, `/clanarine/<member>/uplatnica/<charge>`): ‹ Natrag; the error "Uplatnicu trenutačno nije moguće učitati.";
     a dead slip: "Plaćeno" · "Ova članarina je plaćena. Hvala!", "Otkazano", "Zamijenjeno", "Otpisano", "Plaćanje trenutačno nije
     moguće", "Klub nema račun za uplate", "Nema uplatnice" (also for an open slip missing its data).
204. The head (`slip-head`): the club, the member (20), the charge, the amount (28, 800), "Već plaćeno: …", "Rok plaćanja: …".
205. The barcode (`slip-barcode`; PDF417, black on white in any theme, inline width min(window − 60, 640)); "Otvorite aplikaciju
     svoje banke na drugom uređaju, odaberite plaćanje skeniranjem i usmjerite kameru na barkod. …" (12).
206. "Podaci za plaćanje": Primatelj, IBAN (shown formatted, copied raw), Model i poziv na broj, Iznos, Opis plaćanja (labels 11,
     values 15 selectable), each "Kopiraj" / "Kopirano" 2 s (≈ 32 × 76; `slip-copy-<key>`); "Šifra namjene: OTHR" (12).
207. "Podijeli PDF" (≈ 40) and "Podijeli sliku barkoda" (≈ 42), 10 apart, both off and "Pripremam…" while either shares (alerts
     "Uplatnica" · …); the footnote "Novac ide izravno na račun kluba {{club}}; …" (12); pull.

**A.21 Privole** (`screens/ConsentsScreen`, `components/ConsentTextBlock`; "Moje" ☰ › Privole, Postavke › Privatnost; own and P's
children; signing only with the API's `CanSign`)
208. The list (`consents`, `/privole`): the lead "Za sebe i za svako dijete kojem ste roditelj ili skrbnik: …"; a spinner; the error
     "Nešto nije u redu. Pokušajte ponovno."; empty "Još nemate članstvo za koje biste potpisivali privole. …"; each member a card
     "Luka Horvat" · "NK Primjer · ja", "Nedostaje odgovora: {{n}}" (12 bold red) / "Uključeno {{yes}} od {{all}} neobaveznih
     privola"; "Tekstovi privola su nacrt: …" (12); no refresh (a quiet re-read on top again).
209. A member (`/privole/<member>`): the name, the club, "Do 18. godine privole za vas potpisuje roditelj ili skrbnik. …" / "Član je
     punoljetan: privole potpisuje sam, …" / "Ove privole ne možete mijenjati."; the errors at the top.
210. "Čeka vaš odgovor" (`CanSign`, something missing): the lead, each purpose's label (" *" notice and rules) with a switch (≈ 31;
     `consents-pending-<p>`) and its text block; "* obavezno. Sve što ostavite isključeno bilježi se kao "ne" …" (12); "Spremite
     odgovore" (≈ 39; off offline; unasked; records "ne" for every optional one left off); "Potvrdite obavijest o obradi podataka i
     pravila kluba.".
211. "Sve privole" (`consents-row-<p>`): Obavijest o obradi podataka, Pravila kluba, Fotografije unutar kluba, Javna mrežna stranica
     kluba, Društvene mreže kluba, Prijenos utakmica uživo, Arhiva snimki, Rezultati s imenom i prezimenom; the state "još bez
     odgovora" / "da, od …" / "ne, od …" · the signer · "tekst je u međuvremenu promijenjen" (12, green / red with words); a switch
     on the optional ones (sent at once, a new row each); "Otvorite pravila kluba ({{name}})" (≈ 32; the PDF; on a phone with the
     form closed only an error line); the hint "Promjena vrijedi odmah. …" (12).
212. "Prikažite povijest ({{n}})" (≈ 32): "{{purpose}}: da | ne", "{{date}} · {{signer}} · verzija teksta {{version}}"; "Svaki
     zapis ostaje: …" (12).
213. ConsentTextBlock: "Pročitajte tekst" / "Sakrijte tekst" (13, ≈ 22, 6 under the row), the paragraphs (13/19), "verzija teksta
     …" / "nacrt, verzija teksta …" (11).

**A.22 Upis u klub and my sign-up requests** (`screens/SignupScreen`, `components/MySignupRequests`; `signup`, `/k/<slug>/upis`,
`/k/<slug>`; SO and all, the one public screen; sending needs an account; the draft persisted per slug)
214. ‹ Natrag (signed in) / "Prijava" (signed out), "Upis u klub"; a spinner; closed (117562) "Klub trenutačno ne prima upise" ·
     "Obrazac za upis ovog kluba nije otvoren. …"; a failed load with "Pokušajte ponovno" (≈ 39).
215. The sent card "Zahtjev je poslan" · "Klub će ga pregledati i odgovoriti: …"; the club card: the name, the city, the intro, "Obrazac
     možete pročitati i ispuniti bez računa. …" (12).
216. "Tko se upisuje": Moje dijete · Ja (≈ 32); "Koje dijete": my full-level children + "Drugo dijete"; a picked child "{{name}},
     datum rođenja {{date}}. Podaci se uzimaju iz Moja djeca: …"; otherwise Ime, Prezime, Datum rođenja (typed "dd.mm.gggg.");
     the self hint "Osobno se mogu upisati punoljetne osobe. …".
217. "Spol (neobavezno)" muški · ženski (a second tap off); "OIB (neobavezno)" and its hint; Adresa, Poštanski broj, Mjesto; a typed
     child's "Djetetu sam" mama · tata · skrbnik.
218. "Željena grupa": "Klub nije označio grupe …" or the groups "U11 (2015.)" for the birth year + "Ne znam, neka odluči klub", and
     the hint by the date.
219. "Kontakt": Moj telefon ("+385 91 234 5678"), "Vašu e-poštu klub dobiva iz vašeg računa."; a child's other contacts (at most 3):
     "Ime i prezime ({{n}}. roditelj ili skrbnik)", the relation chips (a new one "tata"), E-pošta, Telefon, "Uklonite ovu osobu"
     (a red 17 pt text, 0 under the field, unasked); "Dodajte drugog roditelja ili skrbnika" (≈ 39).
220. "Pitanja kluba": a text field, choice chips or da / ne per question, " *" required.
221. "Privole": the draft badge (12); "Obavezno za upis": "Pročitao/la sam: {{title}}" and the rules (ticks ≈ 25) with their texts
     and "Otvorite pravila kluba (…)" (≈ 24); "Neobavezno: svaka svrha posebno" with its hint and a switch per purpose with its
     text.
222. "Poruka klubu (neobavezno)"; the first problem only, by the button ("Upišite ime.", "Upišite datum rođenja kao dd.mm.gggg.",
     "Odaberite jeste li djetetu mama, tata ili skrbnik.", "OIB nije ispravan: …", "Telefon nije ispravno upisan.", "Upišite ime i
     prezime drugog roditelja …", "E-pošta drugog roditelja …", "Odgovorite na obavezno pitanje: …", "Za upis potvrdite obavijest
     …"); "Pošaljite zahtjev za upis" / "Prijavite se i pošaljite" (≈ 39; unasked); the signed-out hint; "Slanjem potvrđujete …".
223. My requests (here, in Moji klubovi; nothing on a failed read): "Moji zahtjevi za upis"; per request the name, "NK Primjer · U11",
     "Čeka odgovor kluba · {{date}}" / "Odobren" / "Odbijen" / "Povučen" (12), "Klub još nije odgovorio.", "Obrazloženje kluba: …",
     "Pitanje kluba: …" + "Vaš odgovor: …"; "Vaš odgovor klubu" (≥ 70, max 500) + "Pošaljite odgovor"; "Otvorite članstvo"; "Povucite
     zahtjev" (asks "Povući zahtjev?" · "{{name}}, {{club}}: klub više neće vidjeti ovaj zahtjev kao otvoren. …").

**A.23 Moja djeca** (`screens/ChildrenScreen`, `components/ChildOverview`; `children`, `/djeca`, `/djeca/<id>`; all; the levels P
(full) and H (helper))
224. The list: ‹ Natrag, "MOJA DJECA", "+" "DODAJ DIJETE" (off offline); the error and the notice (green); the club invitations
     (A.3, item 36); pull.
225. An adult's invitation (`received-invite`): "{{name}} vas poziva uz dijete: …" / "… da preuzmete vlastiti račun člana", "Kao: tata
     (pratnja)", the level's hint (12), Prihvati · Odbij (38.8, 10 apart, off offline; Odbij unasked); "Prihvaćeno. Sada ste uz
     dijete: …" / "Poziv je odbijen.".
226. A spinner; empty "Još nema djece. …"; each child a ListRow (the initial 36, "vi ste mama · pratnja · 9 g. · 4. 3. 2015.") →
     the child; "Dodaj dijete" (38.8); the footnote "Nema obiteljskog računa: …" (12); "Kako: Dodajte dijete i pozovite drugu odraslu
     osobu ›".
227. The child: the first name as the title; the full name (20), "9 g. · 4. 3. 2015.", "Vi ste: mama (roditelj / skrbnik)"; H's
     note "Kao pratnja vidite raspored, dolaske i obavijesti djetetovih grupa i možete javiti dolazi li dijete. Ne vidite …".
228. "Pregled po klubovima" (`ChildOverview`; a spinner; "Pregled se ne može učitati."; "Dijete još nije član nijednog kluba u
     aplikaciji."; H "Kao pratnja vidite raspored i dolaske; …"): per club "NK Primjer · U11" (16), "📅 Sljedeći termini" (up to 3
     EventCards, always the first palette colour; "Nema termina u sljedeća dva tjedna."), "✅ Dolasci" "Ovaj mjesec: 7 od 8 · 88 %",
     "Sezona …"; P: "💶 Članarina" (43.8) "Otvoreno: …" + "Kartica člana ›", "🩺 Liječnička svjedodžba" (24) the line with the dot,
     "✍️ Privole" (43.8) "Bez odgovora: 1" + "Otvorite privole ›".
229. "Odrasle osobe uz dijete" (a spinner forever on a failure): each "{{name}} (vi)" · "tata · pratnja"; P on a helper's row
     "Postavi kao roditelja / skrbnika" (asks "Promijeniti razinu?" · "{{name}} će moći sve za dijete, i pozivati druge. …") and
     "Ukloni" (asks "Ukloniti osobu?"), my own "Ukloni mene" (asks "Ukloniti sebe?", the last guardian's sentence) — links 28.8,
     16 apart; the hints (12); "Dodaj odraslu osobu" (P, fewer than 6) / "Dijete već ima 6 odraslih osoba, što je najviše.".
230. "Pozivi koji čekaju" (P): "{{email}} · tata · pratnja · vrijedi do …", "Povuci" (28.8; asks "Povući poziv?" · "Poveznica iz
     poruke više neće vrijediti.").
231. "Vlastiti račun djeteta" (P): "… ima vlastiti račun." / from 16 "… može imati vlastiti račun. …" + "Pozovi dijete na vlastiti
     račun" (38.8) / "Poziv … je poslan i čeka." / under 16 "Dijete može imati vlastiti račun tek od 16 godina: …".
232. Dodaj odraslu osobu (P; five questions on one screen): E-pošta osobe, Ime (neobavezno), "Tko je djetetu" mama · tata (default) ·
     skrbnik · baka · djed · druga odrasla osoba, "Razina" roditelj / skrbnik · pratnja (follows the relation), "Za koju djecu"
     (this one preselected), "Poziv vrijedi 14 dana …"; "Pošalji poziv"; "Upišite ispravnu e-poštu.", "Odaberite barem jedno
     dijete."; the notices.
233. Vlastiti račun (P): the lead, "E-pošta djeteta", "Pošalji poziv"; Dodaj dijete (all): Ime, Prezime (optional, unmarked), Datum
     rođenja (typed "dd.mm.gggg"), "Ja sam" mama (default) · tata · skrbnik, the hint, "Dodaj dijete"; "Upišite ime djeteta.",
     "Upišite datum rođenja u obliku dd.mm.gggg."; then the child with "{{name}} je dodan(a). …"; offline every write off with no
     word.

**A.24 Moji klubovi** (`screens/ClubsScreen`; `clubs`, `/klubovi`; all)
234. ‹ Natrag, "MOJI KLUBOVI"; the club invitations; my sign-up requests (A.22); the lead "Klubovi u kojima imate ulogu. Dodirnite
     klub da ga otvorite u načinu „Klub”." / "Nemate ulogu ni u jednom klubu. …".
235. Each club with a role (K; ≈ 73; `club-<id>`): the name (17), "Predsjednik · Trener · {{city}}", "Zahtjev čeka odobrenje" / "U
     pripremi" / "Pauziran: samo čitanje" / "Zatvoren" (12, orange), "✓" and a 2 pt border on the active one, a spinner while
     switching; off when closed, offline or busy with no word; a tap switches to "Klub" at once; "Klub se nije mogao otvoriti. …";
     the foot "Odabrani klub pamti se na vašem računu, …".
236. "KLUBOVI VAS I VAŠE DJECE": each club's members "Luka (U11)" · "vaše članstvo" / "članstvo vašeg djeteta" / "dijete kojem ste
     pratnja" · "bivši član" (12) → Članstvo; the empty and the foot sentences.
237. "🔑 Imam kod za povezivanje" → the claim; "DRUGI KLUBOVI": "📝 Prijavite klub" → Prijava kluba; "➕ Pridruži se drugom klubu"
     with its body, the field "npr. nk-primjer" (34.8; not following the size), "To nije adresa kluba. …", "Otvorite obrazac za
     upis" (38) → the sign-up form; pull; failures silent.

**A.25 Kod za povezivanje** (`screens/ClaimScreen`, `components/CodeScanner`; `claim`, `/p/<code>`; all)
238. ‹ Natrag, "KOD ZA POVEZIVANJE"; the lead; "Kod za povezivanje" "XXXXX-XXXXX" (20 bold, 44; formatted as typed); "Provjerite
     kod" (38.8; off until the shape is right, offline, busy); "Skenirajte QR kod" (Ph; 38.8) → the scanner; the errors
     ("Kod ima deset znakova …", 117548, 117550, 117009); "Kod ima deset znakova i piše se kao XXXXX-XXXXX. Vrijedi jednom." (12);
     a code from the address checked at once.
239. "Član iz pisma": the club, the name (20), "Datum rođenja: …" / "nije upisano", "Provjerite je li to vaše dijete: …" / "…
     vaši podaci: …", "S ovim su članom već povezane druge odrasle osobe. …", "Već ste povezani s ovim članom." + "Otvorite
     „Moji klubovi”".
240. "Tko ste ovom članu?" Ovo je moje dijete · To sam ja (preselected when only one); "Ja sam:" mama · tata · skrbnik (none
     preselected); "Je li to isto dijete koje već imate u aplikaciji: {{name}}?" Da / Da: … / Ne; the hints; the errors;
     "Potvrdite" (38.8; unasked; the tie is permanent and the code used); "S ovim se kodom ne možete povezati. …" (red); the
     footnote (12).
241. Done: ✅, "Povezani ste s članom …" / "Vaš članski karton u klubu … je povezan", "Klub … sada je među vašim klubovima. …", "Još
     jedan korak: klub traži vaše privole. Nedostaje: {{n}}." + "Potvrdite privole", "Otvorite članstvo", "Imam još jedan kod".
242. The scanner (Ph; a full-screen dark Modal, a static sheet): "Skenirajte QR kod", ✕ 44 "Zatvori"; the frame; "Usmjerite kameru
     na QR kod s pisma kluba." / "Ovo nije kod za povezivanje. …"; "Dopustite kameru" / "Otvorite postavke" (42); closed while
     covered; the web build draws nothing.

**A.26 Članstvo, the medical block, Popis članova** (`screens/MembershipScreen`, `components/MedicalBlock`, `AttendanceBlock`,
`screens/MembersListScreen`; `membership`, `/klubovi/clanstvo/<id>`; P and M/PL everything, H name, club, groups and attendance)
243. ‹ Natrag, "Članstvo"; a spinner; the error; pull (not the medical block); re-read on `club:changed`.
244. The record: the name (20), "vaše članstvo" / "članstvo vašeg djeteta" / "dijete kojem ste pratnja" · "bivši član"; Klub; P/M:
     Članski broj, Kategorija, Datum rođenja, Datum pristupanja, Prestanak članstva, Adresa, "OIB: klub ga ima | klub ga nema"
     (never the number); H "Kao pratnja vidite ime, klub i grupe." and "Roditelj vas je odredio kao platitelja članarine.".
245. Grupe ("U11" · "Nogomet · Igralište · od 1. 9. 2026."); Dolasci (AttendanceBlock: as item 119; nothing on any failure).
246. MedicalBlock, the parent's (P, M, PL; never H): the status box in its colour and word "🩺 Vrijedi" / "Uskoro istječe" /
     "Istekla" / "Nema svjedodžbe" with its line ("Vrijedi do …", "Istječe za {{n}} dana (…)", "Vrijedi još danas (…)", "Istekla
     …", "Potrebna do …", "Bila je potrebna do …"), "✎ Unio roditelj: čeka potvrdu kluba s papira.", "Privola roditelja za
     pregled nije predana."; "Svjedodžba vrijedi 12 mj. (prema sportu)."; each exam "Pregled … → vrijedi do … · skraćeno" with who;
     Obriši (29.6; on my own unconfirmed one; asks "Obrisati pregled?").
247. "Upiši datum pregleda" (36.8) → the inline form: "Datum pregleda" (typed dd.mm.gggg; 40), "Vrijedi do (samo ako je na
     svjedodžbi kraće)" (typed, the worked-out date its placeholder), "Izračunato: vrijedi do … (… mj.)." / its hint, a minor's
     "Privola roditelja za pregled predana" (on), "Klub će datum potvrditi kad vidi svjedodžbu.", "Upisuju se samo datumi: bez
     dijagnoze, bez napomena, bez skeniranja."; Spremi (36.8) · Odustani (29.6), 8 apart; the alerts "Liječnička svjedodžba"
     with their sentences; "Pregled se sada ne može upisati.".
248. "▸ / ▾ Tko je gledao zdravstvene podatke" (≈ 17): "Svaki uvid osoblja kluba u ove podatke (trener, tajnik, predsjednik),
     kada i odakle. …", each look "Ana Horvat · Trener", "12. 11. 2026. 14:05 · Uvid · … · aplikacija"; "Nitko iz kluba još nije
     gledao ove podatke." (also on a failure).
249. Odrasle osobe (P/M): "{{name}} (vi)" · "mama · roditelj / skrbnik · plaća članarinu" / "sam član"; "Vidite samo ime i odnos
     drugih odraslih osoba, nikad njihove kontakte.".
250. "Tko plaća članarinu" (P/M, not left): "Svi roditelji / skrbnici" and each adult (chips 31.6; a tap saves at once); "Članarinu
     plaćaju svi roditelji / skrbnici." / "Platitelj članarine: …"; "Platitelj dobiva uplatnice i podsjetnike. Platitelj može biti
     i pratnja.".
251. "Moji kontakt podaci" (P/M): Moj telefon, Moja e-pošta, Adresa člana, Poštanski broj, Mjesto (38); "Spremite kontakt podatke"
     (38.8; only the changes); the messages; "Promjena vrijedi odmah. …".
252. "Ispravak podataka" (P/M): the lead; "Zatražite ispravak" → Ime, Prezime (prefilled), OIB (empty; "upišite samo ako ga treba
     ispraviti"), Datum rođenja (typed, prefilled), "Napomena tajniku (nije obavezno)"; "Pošaljite ispravak tajniku" · Odustani
     (a 28.8 link); the errors; "Ispravak je poslan tajniku kluba."; no withdraw.
253. "Moji zahtjevi": "Istupanje iz kluba" / "Ispravak: Prezime → Horvat" / "Ispravak: OIB" · "čeka tajnika" / "prihvaćen" /
     "odbijen" / "povučen" · "poslano …", "Vaša napomena: …", "Odgovor tajnika: …".
254. "Pristup roditelja" (M/PL own, with adults): the switch "Roditelji zadržavaju pristup i nakon moje 18. godine" (on, or off as
     a minor: at once; off of age asks "Ukinuti pristup roditelja?" · "Punoljetni ste: …"); the messages and the hint.
255. "Popis članova" (outline 38.8; `CanSeeList`) → the list; "Istupanje iz kluba" (P/M): the lead, "Napomena tajniku", "Zatražite
     istupanje iz kluba" (asks "Istupanje iz kluba" · "Poslati tajniku zahtjev za istupanje člana … iz kluba …? …") / "Zahtjev za
     istupanje je poslan i čeka tajnika kluba."; the footnote (12); offline the buttons off.
256. Popis članova (`membersList`, `/klubovi/<club>/popis-clanova`; an adult own member with `CanSeeList`): ‹ Natrag; the club (20);
     closed "Popis članova dostupan je na uvid kod tajnika."; open "Članova: {{n}}" (12) and each member with the category (12; not a
     target); the error; pull.

**A.27 Prijava kluba** (`screens/ClubRequestScreen`; `clubRequest`, `/prijava-kluba`; all signed in)
257. ‹ Natrag, "PRIJAVA KLUBA"; the lead "Klub u Na Terenu prijavljuje član uprave: …"; "Zahtjev je poslan. Status vidite niže.".
258. "OIB kluba" (number pad, 38; changing it drops the form), its hint, "Potraži" (38.8; off offline), the errors.
259. The data: "Klub je pronađen u Registru …" / "Klub nije u našoj kopiji Registra …", Službeni naziv (+ its hint), Kratki naziv,
     Adresa, Poštanski broj, Mjesto, RNO broj (typed).
260. "Porezni profil": its hint; Pravni oblik Udruga · s.d.d. · d.o.o. · Obrt · Ustanova; U sustavu PDV-a Ne | Da; Obveznik poreza na
     dobit Ne | Da; Knjigovodstvo Jednostavno | Dvojno; Godina osnivanja (typed, required, unmarked); the live note of what it
     switches.
261. "Vaša uloga u klubu" Predsjednik (default) · Blagajnik · Tajnik; not the president: "E-pošta predsjednika" and its name;
     "Napomena (nije obavezno)" and the hint "Ne učitavate nikakve dokumente. …"; "Pošalji zahtjev" (38.8; unasked); the checks.
262. "MOJI ZAHTJEVI": a spinner; "Još niste poslali nijedan zahtjev." (also on a failure); each "NK Primjer" · "OIB … · Predsjednik"
     · "Čeka odobrenje" / "Odobren" / "Nije odobren" (red) / "Povučen", "Javit ćemo vam se …" / "Razlog: …" / "Klub je u pripremi
     i u njemu imate ulogu. …" + "Otvori Moje klubove" (28.8); no withdraw; "Dok zahtjev čeka, za isti klub nije moguće poslati
     novi.".

**A.28 Posebno uvjerenje and Prijavi zabrinutost** (`screens/BackgroundMineScreen`, `screens/ConcernScreen`)
263. Posebno uvjerenje (`backgroundMine`, `/posebno-uvjerenje`; all; read only): ‹ Natrag; a spinner; "Podaci se nisu mogli
     učitati."; "Nijedan klub nema zapis o vašem posebnom uvjerenju."; "Klub traži uvjerenje": "NK Primjer: kao volonter / vozač /
     član uprave / suradnik".
264. "Što je klub upisao": "izdano 01.02.2026. · uredno", "novo do …", "zatraženo …" / "privola …", "upisao: …"; "Zabrana rada s
     djecom": "ne smije raditi s djecom od … · osuda" / "postupak u tijeku", "ugovor raskinut do …: otvoreno / napravljeno / ne
     odnosi se", "dužnost napuštena do …", "ukinuta …".
265. "Tko je gledao": "Ana Horvat · predsjednik" / "obrisani korisnik · tajnik", "12.11.2026. 14:05 · NK Primjer · uvid · vaše
     uvjerenje · aplikacija | konzola" (the day from UTC, the hour local); the footnote "Klub čuva samo datume i "uredno", …" (12);
     pull.
266. Prijavi zabrinutost (`concern`, `/zabrinutost` "Moje", `/klub/zabrinutost` "Klub" (every role); anyone with standing in a club;
     a helper the API's sentence): ‹ Natrag; "🚨 Hitni slučajevi: odmah nazovite policiju na 192." (Ph: dials 192; 38 / 56); the
     duty to report and "Ovdje prijavljujete zabrinutost koja nije vezana uz jednu poruku: …" (13).
267. A spinner; "Niste ni u jednom klubu kojem biste mogli poslati prijavu." (also on a failure); "✓ Prijava je poslana" + "Osoba za
     zaštitu djece u klubu … dobila je obavijest." / "Predsjednik kluba … dobio je obavijest."; club chips (several; the active one
     preselected); "Prijavu prima: … (osoba za zaštitu djece u klubu)." / "Klub nije odredio osobu za zaštitu djece: prijavu prima
     predsjednik kluba."; "Opišite što vas brine" (≥ 140, max 4000); "Tekst se sprema šifriran i vidi ga samo osoba za zaštitu djece i
     predsjednik kluba." (12); "Pošalji prijavu" (45; off under 10 characters, unexplained; unasked); the error.

**A.29 Naplata u gotovini, Dužnici, Blagajna** (`screens/KlubCashScreen`, `KlubDebtorsScreen`, `KlubTreasuryScreen`)
268. Naplata u gotovini (`klubCash`, `/klub/clanovi/<id>/gotovina`; TR PR by the API's `View` card; audited): ‹ Natrag (no club
     bar); a spinner; the error at the top "Nije uspjelo. …" / "Upišite iznos veći od nule (ili odaberite terećenja)."; other views
     "Gotovinu upisuju blagajnik i predsjednik kluba.".
269. The done card at the top: "Upisano {{amount}}, potvrda br. {{no}}." (green), "Potvrda je poslana platiteljima: {{n}}." / "Potvrda
     nije poslana e-poštom (…).", "Podijeli potvrdu (PDF)" (≈ 39; its alerts).
270. The member: the name, "članski broj … · pretplata …"; "Što se plaća": "Član nema otvorenih terećenja: uplata će biti pretplata."
     or each charge (title, "{{left}} · {{due}}", a switch ≈ 31); "Iznos (prazno = zbroj odabranih)" (typed, decimal; the sum its
     placeholder); "Tko je uplatio" (typed, optional); "Upiši uplatu" / "Upisujem…" (≈ 39; unasked); the footnote "Gotovinu upisuju
     samo blagajnik i predsjednik. …" (12).
271. Dužnici (`klubDebtors`, `/klub/duznici`; ☰ PR TR; the API's view: full PR TR, owes SE, icon C): ‹ Natrag, the club bar; the stop
     (full only, a red border): "Klub nije aktivan: …" / "Podsjetnici ne idu: još nije uvezen nijedan izvadak. …" / "Podsjetnici danas
     ne idu: zadnji izvadak uvezen je … (prije … dana), …".
272. "Dužnika: {{n}} · dospjelo i neplaćeno {{amount}}" (13); group chips (≈ 32; several); a spinner; "Popis dužnika nije učitan.";
     "Nitko ne duguje.".
273. Each debtor a card (→ the member): "Horvat Luka" (16), "U11 · istupio/la" (13), the overdue amount (16 bold red; full) or
     "duguje" / "duguje dugo" (13); full: "dospjelo … (prije … dana) · dugo duguje", "zadnji podsjetnik … – prije dospijeća | podsjetnik
     | opomena | ponovljena opomena" / "još bez podsjetnika", "podsjetnici pauzirani do …" (italic); the footnote "Koraci podsjetnika,
     pauze s razlogom i izvoz u Excel su u konzoli: …" (12).
274. Blagajna (`klubTreasury`, `/klub/blagajna`; ☰ PR TR; the API with the Uprava plan, 117401; the form with `CanWrite`): ‹ Natrag,
     the club bar; a spinner; the errors at the top "Blagajnu nije moguće otvoriti." / "Upišite iznos veći od nule, npr. 18,00." /
     "Odaberite vrstu."; the fiscal notice "Na Terenu ne izdaje fiskalizirane račune ni eRačune." (where the club has it).
275. "Stanje blagajne danas" (28 bold); "Stanje je bilo ispod nule … (najniže …). Provjerite unose u konzoli." (red); "Isplata s izvoda
     koje čekaju vrstu: {{n}} (u konzoli).".
276. The done card: "Spremljeno: {{doc}} · {{amount}}", "Fotografija računa je spremljena uz unos.", "Upozorenje: s ovim unosom
     blagajna pada ispod nule." (red), "Podijelite uplatnicu (PDF)" / "Podijelite isplatnicu (PDF)" (≈ 39; no busy state).
277. "Brzi unos gotovine": Izdatak (default) · Primitak (≈ 32; switching clears the kind); "Iznos (€)" "0,00" (38); "Vrsta" the
     codebook's kinds for the direction (≈ 32); "Opis (svrha)" "npr. Pranje dresova"; "Od koga je račun" / "Tko je uplatio";
     "📷 Fotografirajte račun" · "🖼️ Odaberite sliku" (≈ 39, 8 apart; "Račun spreman: …"; no remove; the permission and preparing
     alerts); "Spremite unos" (≈ 39; today's date only; unasked; numbered; then the photo, its failure alert).
278. The footnote "Svaki gotovinski unos dobiva sljedeći broj uplatnice ili isplatnice. …" (12); "Zadnji unosi blagajne" (the 10
     newest, ≈ 54, touching): "{{doc}} · {{description}}", "{{date}} · {{kind}} · storno", the movement (green / red); a tap shares its
     PDF; "Dodirnite unos za njegov PDF. …" (12).

**A.30 Liječničke svjedodžbe and Obveze kluba** (`screens/KlubMedicalScreen`, `KlubObligationsScreen`)
279. Liječničke svjedodžbe (`klubMedical`, `/klub/lijecnicki`; ☰ PR SE C; the API (Uprava plan): PR SE every current member, C their
     groups, TM TR 117871; **every read a logged look**: on open, each chip, each pull, the return from a member; never the socket):
     ‹ Natrag, the club bar; "Članova: … · istekla: … · nema je: … · uskoro istječe: … · unio roditelj: …".
280. Stanje: Svi · Istekla · Nema je · Uskoro istječe · Unio roditelj · Vrijedi and the groups (chips ≈ 32; each a look); a spinner;
     the error; "Nema članova s tim stanjem.".
281. Each member a card (→ the member): the MedicalDot (24, colour; ✎ 10 for a parent's entry), "Horvat Luka" (16), "U11 · Istekla",
     the date line + "unio roditelj" + "privola roditelja nije predana"; the footnote "Pregled se upisuje na stranici člana. Svako
     otvaranje ovog popisa bilježi se u evidenciji uvida. …" (12).
282. Obveze kluba (`klubObligations`, `/klub/obveze`; ☰ B; the API's kinds per role: PR all; SE medical, coach register, member data,
     volunteers, assembly, registry; TR statement_old, annual_report; all B rno_change, aed_first_aid; background and ban steps PR
     only; reads of medical and criminal-record lines are logged looks): ‹ Natrag, the club bar; the intro "Što zakon još traži od
     kluba: …" (13).
283. Otvorene (default) · Zatvorene · Sve and "↻ Osvježite" (an action among the filter chips, ≈ 32); "Otvoreno … · kasni … · rok unutar
     30 dana …"; "Osvježeno: … novih ili ponovno otvorenih, … riješenih u podacima."; the error; a spinner; "Nema obveza za ovaj
     prikaz.".
284. Each kind a card "{{name}} ({{n}})" (16 bold) with "Iz podataka kluba" / "Iz kalendara zakona (podsjetnik) · datum je procjena"
     (12) and "Propis: … ›" (12, ≈ 14).
285. Each line (a toggle ≈ 36): "{{name}}: nema liječničkog pregleda (rok …)." (14), "Rok: … / Bez roka · kasni (red) · Obavljeno |
     Odbačeno | Riješeno u podacima (…) · {{reason}}" (12), the note (12, italic).
286. Its panel: "Otvorite gdje se to rješava ›" (→ the member or Odluke) / "Rješava se u konzoli ›" (the browser) / "Rješava se izvan
     aplikacije (…)." (≈ 25); "Razlog" Riješeno na papiru / izvan aplikacije · Osoba više nije u klubu · Ne odnosi se na klub · Drugo;
     a sensitive line "Za liječničke svjedodžbe i posebna uvjerenja bira se samo razlog, bez bilješke." else "Bilješka …" (inline
     14); "Obavljeno" · "Odbacite" (≈ 39, 8 apart; unasked; disabled looking enabled); "Vratite na otvorene"; the footnote (12).

**A.31 Zaštita djece and Upisi** (`screens/KlubSafeguardingScreen`, `KlubSignupsScreen`)
287. Zaštita djece (`klubSafeguarding`, `/klub/zastita`; ☰ every K; the API SG and PR, else 117839; kept copies SG only; the openings
     log PR all, SG their own): ‹ Natrag, the club bar (no root testID); a spinner (forever with no active club); the error; the info
     (SG: "Vi ste osoba za zaštitu djece u klubu: …"; PR: "Kao predsjednik vidite prijave i zabrinutosti. Kopije obrisanih poruka otvara
     samo osoba za zaštitu djece (…).").
288. "PRIJAVLJENE PORUKE": "🔴 / ✓ Vrijeđanje ili zlostavljanje · {{from}}" with "{{when}} · {{conversation}} · obrisana nakon prijave"
     (one line); "PRIJAVE ZABRINUTOSTI": "🔴 / ✓ {{who}}" · when; "Nema.".
289. SG: "KOPIJE OBRISANIH PORUKA (90 DANA)" with its hint and "🔐 {{from}} · {{conversation}}" · "Obrisana … · čuva se do … · otvarana:
     …"; "ZAPIS OTVARANJA KOPIJA": "{{user}} · {{when}}" and the reason (cut).
290. A detail (with "‹ Natrag na popis" 12, ≈ 23): a report "🚩 {{reason}}", "Prijavio/la …", the conversation, "Poruka: …" and the
     body (or "Poruku nije moguće pročitati."), "obrisana nakon prijave", photos 108, "Napomena: …", "✓ Riješeno (…): …"; a concern
     "Od: …" and its text; open ones: "Što je učinjeno" and "Označi kao riješeno" (45; off under 3; unasked; no reopen).
291. A kept copy: "🔐 Otvaranje kopije obrisane poruke", "Upišite zašto otvarate kopiju (od 10 do 500 znakova). …", the reason, "Otvori
     kopiju (zabilježit će se)" (45; a logged look, audited) → the body, the photos, "Otvaranje je zabilježeno. Kopija se briše nakon
     …".
292. Upisi (`klubSignups`, `/klub/upisi`; ☰ PR SE; the alert signup_request; Danas' line): ‹ Natrag, the club bar; "Čekaju odluku
     (n)" · "Svi" (≈ 32); the error; "Nema zahtjeva koji čekaju odluku." / "Još nema zahtjeva za upis."; each request a card (the name,
     "{{birth}} · {{group}} | grupu odlučuje klub", "Poslao/la …", "Čeka odgovor kluba | Odobren | Odbijen | Povučen · stigao odgovor
     · pitanje poslano") → the request; "Obrazac za upis i pregled privola uređujete u konzoli." (12).
293. A request (`klubSignup`, `/klub/upisi/<id>`; the OIB shown decrypted; the decision audited): the notes "{{name}}: upis je
     odobren." / "Zahtjev je odbijen." / "Pitanje je poslano."; the error; the name, the state, "Datum rođenja", "OIB", the address,
     "Željena grupa", "Poruka"; "Član s ovim OIB-om već je na popisu članova: …" / "Na popisu članova već postoji osoba istog imena i
     datuma rođenja. …"; "Obrazloženje: …"; "Otvorite člana" (≈ 39).
294. "Roditelji i skrbnici" (the sender and the contacts with e-mail and phone), "Odgovori na pitanja kluba", "Potpisano na obrascu"
     ("{{purpose}}: da | ne"), "Pitanje kluba: …" + "Odgovor: …" / "Roditelj još nije odgovorio.".
295. "Odluka": "Grupa u koju se upisuje" (chips ≈ 32, " ⚠" for another birth year, "⚠ označava grupu za drugo godište."); "Odobrite
     upis" (≈ 39; asks "{{name}}: upisati u grupu {{group}}?" · "Nastaje član s idućim članskim brojem …" · Odustani · Odobrite upis;
     "Odaberite grupu …"); "Postavite pitanje" → "Pitanje roditelju" + "Pošaljite pitanje" + Odustani; "Odbijte zahtjev" (a red 17 pt
     text) → "Obrazloženje (vidi ga roditelj)" + "Odbijte" (unasked, final) + Odustani; all off offline or busy.

**A.32 Postavke** (`screens/SettingsScreen`, `AccountCard.tsx`, `components/ClubAnnouncementPrefs`, `utils/settingsView.ts`;
`settings`, `/postavke`; all; a 680 px column on the web)
296. ‹ Natrag, "POSTAVKE"; the account card (the whole card → Profil; the photo or initial 48, the name, the e-mail; "KLUB …" (K),
     "ULOGE I U DRUGIM KLUBOVIMA n", "ČLAN KLUBA …" (PL), "DJECA …" (P), "PRATNJA …" (H); labels 12); the sections'
     `settings-section-<s>`.
297. 👤 Profil "Ime, kontakt, klubovi i prijavljeni uređaji" (12) → Profil; ❓ Kako koristiti aplikaciju → Pomoć; rows 46 (66 with a
     hint), touching.
298. JEZIK: Jezik aplikacije "HR" (11) "Hrvatski" → Jezik (HR Hrvatski ✓ · EN English; a tap saves and closes).
299. PRIKAZ: Tema Sustav · Svijetlo · Tamno and Veličina teksta Mala · Normalna · Velika (37.5, 8 apart; saved at once, optimistic).
300. OBAVIJESTI (Ph, push): Push obavijesti, Zvukovi upozorenja (switches ≈ 31; optimistic, a refusal undone silently at the next
     sign-in).
301. OBAVIJESTI KLUBOVA (whom a club's announcements reach; also the web and push-less builds): per club the name, "Push obavijesti" and
     "E-pošta" / "E-pošta (račun nema adresu)" switches (sent at once; "Nije spremljeno. …"), "Važne obavijesti kluba stižu e-poštom
     uvijek, i kad je e-pošta isključena." (inline 13); a failed load draws nothing.
302. DOPUŠTENJA → its page: "Na Terenu traži samo ova dopuštenja, …"; Obavijesti with its hint and "DOPUŠTENO" / "Ne koristi se" /
     "Isključeno" / "Još nije pitano" (10–11); Kamera "Pita se pri korištenju"; "Otvori postavke telefona" (46.7; nothing on the web).
303. IZVANMREŽNI NAČIN: the switch (red track) with "Koristite aplikaciju bez interneta: …" / "Uključeno od …"; on asks "Uključiti
     izvanmrežni način?" · "Aplikacija će prestati razgovarati s poslužiteljem. …" · Odustani · Prijeđi na izvanmrežno; off unasked;
     offline a red border and "Dok je izvanmrežni način uključen, ništa se ne sinkronizira. …" (12); "Kako: Koristite aplikaciju bez
     mreže ›".
304. PRIVATNOST: Vaši podaci → its page (Što čuvamo, Tko to vidi, Ispravak, Brisanje, Pitajte nas; "Pišite nam" 46.7 → mailto); Privole
     → Privole (`settings-consents`); not offline "Pošalji mi moje podatke" (asks "Kopija vaših podataka" · "Sve što čuvamo o vašem
     računu šaljemo kao datoteku e-mailom, …" · Odustani · Pošalji; "Šaljemo" / "Greška").
305. RAČUN: "Obriši podatke aplikacije" (asks "Ovo uklanja podatke spremljene na ovom telefonu. Sve u vašem računu ostaje na poslužitelju
     i ostajete prijavljeni." · Odustani · Obriši; it also wipes unsent attendance taps, offline mode, "Klub" mode and the stack, unsaid);
     not offline "Obriši račun" (red) with "Zatraženo — dovršava se do …" → Obriši račun.
306. Odjava (a danger outline button 48.7; `settings-logout`) → the sign-out question.
307. O APLIKACIJI: ℹ️ "O aplikaciji Na Terenu" with "Ispravak je spreman." and "0.0.1 · 1a2b3c4d" → O aplikaciji; ✨ "Novosti" "v0.0.1 ·
     2026-11-11" → Novosti.
308. Obriši račun (an inner level; not offline): with a request "Brisanje je zatraženo" · "Zatražili ste … Račun će biti obrisan do …"
     and "Povuci zahtjev" (46.7; unasked) → "Zahtjev povučen" · "Vaš račun ostaje. …"; our admin's "Ovo je račun našeg administratora
     koji se ne može obrisati iz aplikacije.".
309. Otherwise the lead "Zahtjev za brisanje računa šalje se nama. Ovim dodirom ništa se ne briše.", the four lines, "Želite li najprije
     kopiju?" with "Pošalji mi moje podatke" (sends at once, unasked here), "ZAŠTO ODLAZITE? (NEOBAVEZNO)" (max 500), "UPIŠITE OBRIŠI ZA
     POTVRDU" (40.7), "Zatraži brisanje računa" (48.7; off until the word; asks "Obrisati račun?" · "Račun ćemo obrisati u roku od 30
     dana. …" · Odustani · Zatraži brisanje), "Ostajete prijavljeni, pa se možete predomisliti." (12), "Kako: Obrišite svoj račun ›".

**A.33 O aplikaciji and Novosti** (`screens/AboutScreen`, `UpdatesRow.tsx`, `WhatsNewScreen.tsx`; all)
310. O aplikaciji (`about`, `/postavke/o-aplikaciji`): "Verzija" "0.0.1 · 1a2b3c4d" → Novosti, with which code runs (Ph): "Ažuriranja
     preko zraka isključena su u ovom izdanju" / "Ugrađeni kod · kanal X" / "Ugrađeni kod (ažuriranje se nije pokrenulo)" / "Ažuriranje
     1a2b3c4d · … · kanal X".
311. UpdatesRow (Ph with OTA on; none today): "Provjeri ažuriranja" and its seven status lines, offline "Izvanmrežni način je uključen:
     ažuriranja se ne provjeravaju"; "Ponovno pokreni za ažuriranje" (unasked; greyed with "Evidencija dolazaka još nije poslana. …" /
     "Još se nešto sprema, šalje ili piše. …").
312. PRAVNO: Pravila privatnosti ↗, Uvjeti korištenja ↗, Obrada podataka za klubove ↗; KONTAKT: Pišite nam · info@naterenu.app ↗;
     "Na Terenu 0.0.1" (12).
313. Novosti (`whatsnew`, `/postavke/novosti`): each entry "v0.0.1" / "v0.0.1, ažuriranje N" (15 bold), "OVA VERZIJA" (10), the date
     (12), the bullets (14); no targets; no empty state.

**A.34 Pomoć** (`screens/HelpScreen`; `help`, `/pomoc`; all, offline too)
314. ‹ Natrag, "KAKO"; the lead (13); the search "Pretraži pomoć…" (38.8) with ✕ "Očisti" (36.8); "{{n}} od {{total}}" / "Ništa ne
     odgovara upitu „…”.".
315. PRVI KORACI: 🧒 "Dodajte dijete i pozovite drugu odraslu osobu", 🏟️ "Način „Klub” za trenere i upravu"; RAČUN: ✈️ "Koristite
     aplikaciju bez mreže", 🗑 "Obrišite svoj račun"; each card (≈ 100): the title (15), the summary (12), "Počnite na: IZBORNIK |
     Postavke" (10), "✓ Pročitano"; "Ovi članci dio su aplikacije, pa rade i bez mreže." (12).
316. An article: the title upper case; the summary (15); KORACI (numbered, 12 pt badges); DOBRO JE ZNATI; POGLEDAJTE I (rows 42.8, 6
     apart); "JE LI OVO POMOGLO?" Da / Ne (40.8, 10 apart; once per article) → "Hvala — zabilježeno." / "Žao nam je. …" + "Pišite nam o
     ovom članku" (40.8 → mailto); no testIDs.

**A.35 Obavijesti** (`screens/AlertsScreen`; `alerts`, `/obavijesti`; all)
317. ‹ Natrag, "OBAVIJESTI", "Označi sve pročitanim" in the top bar (38; off with none unread); a full spinner; pull (the list swapped for
     the spinner).
318. Each alert a row (≥ 44, 6 apart): a blue 8 pt dot when unread (colour alone, plus weight), the kind's label (35 kinds, from "Dobili
     ste ulogu u klubu" to "Klub je zatvoren"; any other "Obavijest"), the message (3 lines), the age "Upravo sad" / "5min" / "3h" / "2d"
     (12, shrinking).
319. A tap marks it read and opens what the kind opens (chat_report, chat_concern, announcement, poll, slip_new, fee_reminder, event_*,
     rsvp_reminder, signup_request, club_role_added, club_request_approved, signup_decided, signup_question, guardian_*, member_invite,
     member_request_decided, medical_reminder); not tappable: reminder, member_request, club_request_refused, medical_digest,
     background_reminder, coach_warnings, coach_proposal, coach_proposal_decided, club_export_*, club_close_asked, club_closed.
320. A swipe left only: "✓ Pročitano" (unread) and "✕ Izbriši" (at once, unasked, no undo; 72 wide, 11 pt); the API's answer ignored.
321. "Još nema obavijesti." (also after a failure, which sets the badges to 0); it sets the app's unread count; a quiet re-read on top
     again.

**A.36 Profil** (`screens/ProfileScreen`; `profile`, `/profil`; all)
322. ‹ Natrag, "PROFIL", "Uredi" in the top bar (off offline or with no profile); a spinner; pull.
323. The photo 88 (a target; off offline): appAlert "Fotografija profila" · "📷 Fotografirajte" · "🖼 Odaberite iz fotografija" · "Ukloni
     fotografiju" (removes at once; with a photo) · "Odustani" (dropped on Android with four buttons); "Promijenite fotografiju" / "Dodajte
     fotografiju" (12); a spinner while uploading.
324. The name (21), "Djeca: {{n}}" / "Još niste povezani ni s jednim djetetom"; the notice line (13, green for every message, errors too).
325. KONTAKT: E-pošta (selectable), Telefon; MOJE ULOGE U KLUBOVIMA: "NK Primjer · Trener · Blagajnik" per club or "Klub se pojavi ovdje
     kad vam njegova uprava dodijeli ulogu. …"; RAČUN: Član od, Broj računa "#id", Jezik "hr".
326. PRIJAVLJENI UREĐAJI (not offline; hidden on a failed read): "{{device}}" + "Ovaj uređaj" / "Prijavljen …", ✕ on the others (36, slop
     48 × 44; 8 apart; asks "Odjaviti ovaj uređaj? Morat će se ponovno prijaviti."), "Odjavi sve ostale uređaje" (48.7; asks), the hint
     "Dali ste nekome mobitel? …" (12).
327. "Promijeni lozinku" (48.7; off offline with "Uključen je izvanmrežni način — …" 12).
328. UREDI PROFIL (a level): "Odustani" (drops the edits unasked) · "Spremi" in the top bar; IME, PREZIME, "E-POŠTA" read only with "E-pošta
     se ne mijenja: …", TELEFON ("+385…"; an empty one means unchanged, so it cannot be removed) and "Međunarodni format, …"; fields 40.7,
     labels and hints 12; "Ime ne može biti prazno." / "Profil nije moguće spremiti.".
329. LOZINKA (a level): TRENUTNA, NOVA, PONOVITE NOVU LOZINKU, "Promjena lozinke odjavljuje vaše ostale uređaje."; "Ispunite obje
     lozinke." / "Nove lozinke se ne podudaraju." / "Lozinku nije moguće promijeniti."; no testIDs on this screen.

**A.37 Prijava, the dormant parts** (`screens/SignInScreen` → the library's `AuthScreen` and forms; `auth`, `/prijava`,
`/registracija`; SO)
330. Login: "Dobrodošli natrag" / "Prijavite se za nastavak", E-mail (51.2; `login-email`), Lozinka with the eye (51.2; `login-password`),
     "Prijava" (51.2; `login-submit`), "Zaboravili ste lozinku?" and "Nemate račun? Registracija" (16.8 links); the inline errors (12);
     the alerts ("Prijava neuspješna", 4035 "Potrebna nadogradnja", "Greška", the English "OK" of "Uskoro je dostupna nadogradnja").
331. Registration: "Kreiraj račun", Puno ime, E-mail, Lozinka, Potvrdi lozinku, the ticks "Prihvaćam Uvjete korištenja" and
     "Pročitao/la sam Pravila privatnosti" (24) with their inline links, "Registracija" (51.2), "Već imate račun? Prijava", "Niste primili
     potvrdni e-mail? Pošalji ponovno" (16.8); the alerts.
332. Forgot password, new password, verify e-mail: their fields, buttons and `DialogScreen` results ("Provjerite e-mail", "Lozinka
     ažurirana"); over the sign-up form only, a top bar with Natrag.
333. `screens/SoonScreen`, `screens/SoonTabScreen` and `components/ComingSoon` ("USKORO · ZADATAK {{task}}" 11): unreachable
     (`TAB_PLACEHOLDERS` empty, no ☰ row with `tasks`, `app:soon` empty); `AppHeaderNav`'s default actions unused.

## Appendix B. Task 66's walk-through: every §3 row and Appendix A item, where it is now and who sees it (read from the code 2026-12-09)

Code paths are under `app/src/naTerenuApp/`. Paths in the app use its Croatian labels. "Više" is the page's `MoreGroup`; "Što je ovo?" is the page's `WhatIsRow`. Who-sees codes are Appendix A's: SO, P, H, PL, M, K, C, TM, PR, TR, SE, B, SG, Ph and Web. "API" means the server decides (`View`, `my.Can…`, a guardian's `Level`). "as before" means it is unchanged from 2026-11-29.

### B.1 Findings

**Nothing is missing.** All 92 §3 rows and all 333 items still have a home. Item 333 describes the placeholders, which nobody can reach (below).

**No audience changed.**
- The ☰ role lists (`navigation/appTabs.ts:109-132`) equal the lists written out in `utils/__tests__/menuView.test.ts:26-40`, and match A.2 item 29 role by role. The "Moje" list is the same 12 rows.
- The other gates in the app match Appendix A: the member page's Dolasci (PR SE C TM) and Liječnička (PR SE C) in `utils/rosterView.ts:164-169`; the segments' ＋ in `utils/messagesSegments.ts:19-22`; Otvori konzolu (`isBoardOf`) in `YouScreen:82`; Moja djeca's P / H parts in `utils/childrenView.ts:83-117`; Članstvo's levels and "not left" in `utils/membershipView.ts:41-58` (tested against the old sections); Postavke' push and offline rows in `utils/settingsView.ts:110-122`. Everything else is the API's.

**Changes the owner decided on (§7.1). They change content or entry points, not the audience:**
1. Item 194: "Klub" Izbornik › Više › Odluke now lists the active club's decisions only (`appTabs.ts:127` `activeClub: true`; §7.1 found 3, task 57). Until then it listed every club's. The same people see the row, and every club's decisions remain in "Moje" Izbornik › Više › Odluke kluba and via Anketa › Više and Obveze kluba.
2. Item 319: Obavijesti › an alert › Otvori now also opens `club_request_refused`, `medical_digest` and `coach_proposal_decided` (`utils/alertTarget.ts:30-38`; §7.1 found 9, task 64). These are the targets a push already opened for the same recipient; the medical read and its log are unchanged.
3. New ways in, each for its ☰ row's audience: Danas › Blagajna tile (PR TR, `todayView.ts:116` `treasuryFor`), Danas › Sljedeći termin, the roster's Sljedeći termin tile, and the club bar on Obavijesti kluba, Ankete and Naplata u gotovini.

**The docs and the code disagree on wording only; the code is as before:**
- Item 96: Appendix A names Dolasci' page title "Dolasci"; the code's title is "Evidencija" (`KlubAttendanceScreen:139`). Task 51 says "title still Evidencija".
- Item 108: Appendix A says "B" sees the coach-register warnings. The code shows them where the API's `my.CanSee` = 1, which is PR and SE (`RosterScreen:97-113`, `rosterView.ts:128`). Task 52 found this; the app never gated them itself.
- Item 178: the page title "Obavijesti" became "Obavijesti kluba" (§6 q3).
- Item 273: the API's views per role are as Appendix A gives them. The page is reached by PR TR only.

**Parts that went on purpose, the information kept (each said in its task):**
- Item 159: O razgovoru's 72 pt avatar (task 55).
- Item 180: the 12 pt "remove all"; Ukloni is now per picture (56).
- Item 140: "Datume upišite kao GGGG-MM-DD."; the dates are DateSteps now (53).
- Item 49: Početna's per-member "Sve je podmireno."; it is in Članarine i uplate › the member (48).
- Item 322: Profil's top-bar Uredi; each value is a row now (64).

**The tasks' results agree with the code.** I checked every testID the tasks name and their rule modules. Items one task placed and a later task moved are where the later task put them:
- 36 (48→60);
- 120 (52→59, the MedicalBlock `staff` variant);
- 213 (58→61, `ConsentTextBlock` deleted);
- 223 (60→61);
- 18 (47→59/65, `HelpLink` deleted);
- 19 (`ListRow` deleted → `Row`);
- 58 (RsvpReasonPage on Početna, Raspored, Termin and Moja djeca).

**Placeholders (item 333): unreachable, holding no other item, and gone.** No ☰ row had `tasks`, `TAB_PLACEHOLDERS` was empty and
`renderTabScreen` handled all seven tabs, so task 66 deleted `screens/SoonScreen`, `screens/SoonTabScreen`, `components/ComingSoon`,
the `soon` member of `NavScreen`, `TAB_PLACEHOLDERS`, `MenuItemDef.tasks` (a row's `screen` is required now), `menuView`'s placeholder
value, `renderTabScreen`'s `default` and the texts `app:soon` / `app:placeholder` (the code line numbers in this appendix are those of
the morning of 2026-12-09, before those edits).

### B.2 §3 "Where everything moves" (92 rows)

| # | §3 row (short) | where now | who sees | code |
|---|---|---|---|---|
| 1 | tab root pill, 38 pt buttons, 9 pt badge | large title on the left; 44 pt ❓ 🔔 (✏️ ⚙️); badge ≥11 pt, "Obavijesti, nepročitano: n" | all | components/AppHeaderNav |
| 2 | 👤 Profil in Izbornik's header | Izbornik › account tile; Postavke › account tile | all | YouScreen (menu-profile); SettingsScreen/AccountCard.tsx |
| 3 | tab bar 9 pt; faint OFFLINE | 12 pt, 52 pt places, 24 pt glyphs; OFFLINE readable | all; OFFLINE when offline | components/AppFooterNav |
| 4 | KlubBar 12 pt roles; looks tappable | 56 pt row; "Promijeni ›" only with several clubs | K | components/KlubBar |
| 5 | pushed bar 38 pt; Uredi/Spremi/Pošalji/Otvori/Označi sve | ScreenHeader 44 pt; each word now its page's bottom button or a row | all | components/ScreenHeader, BottomButton |
| 6 | "Ispravak je spreman." bar | the same bar, 44 pt Kasnije · Ponovno pokreni (over the tab bar) | Ph with OTA | components/UpdateReadyBar (in AppFooterNav) |
| 7 | three "Kako: …" HelpLinks | Što je ovo? → its article: Moja djeca, Postavke (offline), Obriši račun | all | ChildrenScreen:279; SettingsScreen:417,512 |
| 8 | appAlert questions before actions | asked on the page (Ask, two big buttons) | as before | components/Ask |
| 9 | unasked irreversible actions | each asked on its page (poll, announcement, report, sign-up, restore, claim, invitation, Odbaci, alert, photo, deletion) | as before | Ask in each screen |
| 10 | system Switch ≈31 pt | switch Row, Uključeno / Isključeno | as before | components/Row (toggle) |
| 11 | chips everywhere | Choice / Segment / row → question / switch row | as before | components/Choice, Segment |
| 12 | 14–17 pt text links | rows or the bottom button | as before | components/Row |
| 13 | 38–40 pt fields, 37–39 pt buttons | 50 pt fields, BottomButton / Row | as before | stylesheets/sizes.ts |
| 14 | 12 pt labels / hints | 12.5 pt; then Što je ovo? or the row's line | as before | components/WhatIsRow |
| 15 | failed loads silent | "Pokušajte ponovno" rows: schedule-failed, alerts-error, messages-*-failed, consents-error, clubs-load-error, concern-load-error, cr-requests-error, child-adults-error, member-fees-error, member-attendance-error | as before | each screen |
| 16 | pull as the only refresh | pull stays; failure rows retry | as before | each screen |
| 17 | colour alone carries meaning | word added: person's name on the stripe, dot + word, roster words, "Novo", "Odabrano", reactions as text | as before | EventCard, MedicalDot, rosterView |
| 18 | Web stretched to the window | column ≤600 pt above 700; Esc = Natrag | Web | App.tsx AppColumn, utils/wideLayout.ts |
| 19 | Početna consent / announcement / update cards | Uvjeti, Obavijest, Nova verzija tiles → their pages | owed docs / all / Ph | HomeScreen (home-consent, -platform-announcement, -update) |
| 20 | invitation cards; Čeka vas poziv | Poziv kluba tile per invitation; Čeka vas poziv tile | invitee / P | HomeScreen, components/ClubInvites |
| 21 | "Klub: NK Primjer" card | Klub tile (switches) | K | home-klub-switch |
| 22 | person chips + Prikazano | Segment (one child) / Za: row → Za koga?; the note is its line | with children | HomeScreen, PersonPickScreen |
| 23 | pick's clubs card | Početna › Više › Klubovi i članstva | all | home-clubs |
| 24 | Stranica djeteta link | Početna › Više › Sve o djetetu: Luka | child picked | home-child-page |
| 25 | three EventCards with RSVP | ≤2 occurrence tiles with Dolazim · Ne dolazim 50 pt; the 3rd a row; Cijeli raspored a row | API (pick) | home-events |
| 26 | open fees card | Za platiti tile per member → Članarine | API (own, P, H as payer) | home-fees-<m> |
| 27 | warnings | Treba vas tile → the warning's place / a page of rows | own, P full | home-warnings |
| 28 | announcements and polls cards | rows under the tiles; Sve obavijesti / Sve ankete rows | API | home-announcements, home-polls |
| 29 | mode card, 36.8 pt buttons | mode tile; Promijeni klub and Otvori konzolu ↗ rows; hints in Što je ovo? | K; konzola B | YouScreen, menuView.modeTileView |
| 30 | 120 pt tiles, 12 pt desc, badges | rows (description its line, badge a value in words) | ☰ roles | YouScreen, menuView.menuRowValue |
| 31 | paperwork among daily rows | Izbornik › Više: Moje: Privole, Odluke kluba, Posebno uvjerenje, Prijava kluba; Klub: Dužnici, Blagajna, Liječničke svjedodžbe, Obveze kluba, Odluke, Zaštita djece | roles as 11-29 | utils/menuView.ts:30-36 |
| 32 | 📣 Obavijesti beside 🔔 Obavijesti | "Obavijesti kluba" and "Obavijesti" | PR SE C TM / all | appTabs.ts:115; HR klubMenu.announce |
| 33 | Tjedan · Popis, ‹ ›, hidden Ovaj tjedan | Segment; ‹ · Ovaj tjedan · › 44/50 pt | Moje all | ScheduleScreen |
| 34 | RSVP 28.8 + reason box | Dolazim · Ne dolazim 50 pt; Zašto ne dolazi? page (Choice sends) | CanAnswer | components/RsvpButtons (RsvpReasonPage) |
| 35 | Uredi; inline cancel; Vrati; Obriši text | Termin › Više › Uredi termin, Otkaži termin (Zašto? → question), Vrati termin, Obriši termin (asking) | my.CanWrite | EventScreen, utils/eventView.ts |
| 36 | staff RSVP list inline | Tko dolazi tile → its page; answer-for 50 pt | CanSeeReplies / CanAnswerStaff | event-replies-open |
| 37 | 📋 Evidencija dolazaka 38.8 | Evidencija dolazaka tile | CanSeeReplies, day came | event-attendance |
| 38 | Danas' 27.6 pt chip | Evidencija tile per today's sheet | AttCanWrite / AttMarked | KlubTodayScreen |
| 39 | KlubTodayCards lines | tiles Upisi (PR SE), Dužnici (PR TR; SE a line), Blagajna (PR TR), Obveze kluba (B); Moje grupe (C TM); Više › Što čeka upravu | API parts | utils/todayView.ts |
| 40 | Danas event cards (target in target) | rows; the attendance on its tile | K | KlubTodayScreen |
| 41 | ＋ Novi termin above the list | a row after the week | CanWriteAny | klub-event-new |
| 42 | Termini group chips | Grupa: row → Koja grupa?; ＋ Novi termin bottom button | PR SE C TM | klub-events-group |
| 43 | ✓ Svi prisutni at the top | the bottom button | writer (API) | attendance-all |
| 44 | four 37.6 pt statuses | four ≥50 pt, two rows of two on phones | writer | AttendanceSheetScreen |
| 45 | 🩺 dot colour only | dot + its word | API CanSee | components/MedicalDot |
| 46 | + Gost link; ☐ coaches; Ostali treneri | row → its page; switch rows; a row | writer | attendance-guest-add, attendance-coaches |
| 47 | change log at the foot | Više › Promjene evidencije | sheet readers | attendance-changes-open |
| 48 | Odbaci unasked | asks on the page | writer | attendance-discard-ask |
| 49 | Dolasci unsent links, red Odbaci | rows → the sheet; Pošalji sada bottom | PR SE C TM | klub-attendance-unsent |
| 50 | Dolasci numbers | Dolasci › Više › Brojke dolazaka | PR SE C TM | klub-attendance-numbers |
| 51 | inactive group by opacity | "neaktivna" in words | K | components/GroupsList |
| 52 | roster dots, grey legend | dots + words in the row; legend in Što je ovo? | K reaching it | RosterScreen (roster-attention-<m>) |
| 53 | chat buttons; parents' switch | rows; Više › switch row, asks when off | members; switch shown to all | components/ChatLinks.tsx, roster-parents-ask |
| 54 | coach-register warnings box | row → its page | API CanSee (PR SE) | roster-coach-warnings |
| 55 | member blocks inline | Članarine, Dolasci, Liječnička svjedodžba rows → pages; Nazovi / Pošalji e-poštu rows | View; PR SE C TM; PR SE C | MemberScreen |
| 56 | event form one screen | one question per screen, DateStep / TimeStep, summary | CanWriteAny | KlubEventFormScreen |
| 57 | coach profile 13 fields | Što mijenjate? rows → each field's question | C TM (CanPropose) | KlubCoachProfileScreen |
| 58 | stacked segments, club chips | Segment; Klub: row → Koji klub? | all | MessagesScreen |
| 59 | ✏️ switches a non-writer; ＋ buttons | ✏️ always Nova poruka; ＋ as the segments' bottom buttons | ＋: Klub PR SE C TM | messagesSegments.ts |
| 60 | long press only | a tap opens the message's page; the long press stays | members | chat-message-page |
| 61 | reaction chips; reason sends at once | reactions as text, Reakcija on the page; Zašto prijavljujete? → question | members | chat-reactions-<id>, chat-report-ask |
| 62 | chat poll 34 pt options | 56 pt chosen rows | members | MessageBubble.tsx |
| 63 | composer 40 pt, draft lost | 44 pt round buttons; leaving with a draft asks | writers | Composer.tsx |
| 64 | O razgovoru ✕, Dodaj, Spremi on top | member's page with Ukloni asking; Dodaj odabrane asking; Spremi at the bottom | CanManage | ChatInfoPanel.tsx |
| 65 | photo viewer swipe only, 30 pt ✕ | ‹ Prethodna · Sljedeća ›, ✕ 44 pt | members | PhotoViewer.tsx |
| 66 | Ispravi / Povuci, inline panel | Obavijest › Više › Ispravi, Povuci obavijest → page asking | CanManage | AnnouncementScreen |
| 67 | Nova obavijest long form | text on the page; Kome row → Kome?; Više › Slike and Važna obavijest; Pošalji at the bottom | writers (API) | KlubAnnouncementFormScreen |
| 68 | final answer by a sentence; Zatvorite unasked | answer's asking page; Anketa › Više › Zatvorite anketu (asks) | recipients / managers | PollScreen |
| 69 | Nova anketa ~11 questions | one question per screen | PR SE C TM (CanAsk) | KlubPollFormScreen |
| 70 | pay box inline, copy by long press, Prikažite karticu | Uplatnica / Podaci za uplatu with Kopiraj rows; Više › Kartica, Uplate, Ostala terećenja | own, P, H as payer | FeesScreen |
| 71 | Kopiraj 32 pt, two share buttons | Kopiraj rows; Podijeli PDF bottom; Više › Podijeli sliku barkoda | same | SlipScreen |
| 72 | card of switches ("ne" saved) | one question per purpose (Pristajem · Ne pristajem); switch rows; Više › Povijest | own, P; CanSign | ConsentsScreen |
| 73 | header +, links, Odbij unasked, forms | Dodaj dijete at the bottom; the adult's page asking; one question per screen | all / P | ChildrenScreen |
| 74 | Članstvo one long page | rows → their pages; correction one question per screen | P/M (H fewer) | MembershipScreen |
| 75 | cards off silently, join field | tiles with their reason; Više › Pridruži se drugom klubu → its page | K / all | ClubsScreen |
| 76 | Potvrdite ties at once | the question on the page, Poveži se | all | ClaimScreen (claim-ask) |
| 77 | Prijava kluba ~15 questions | one question per screen | all signed in | ClubRequestScreen |
| 78 | Upis u klub one screen | one question per screen + summary; each problem on its step | SO and all | SignupScreen |
| 79 | Naplata switches, typed amount, done card | switch rows; Iznos and Tko je uplatio rows; Upiši uplatu bottom; done = the answer | TR PR (View card) | KlubCashScreen |
| 80 | Dužnici group chips, stop card | Grupa: row; the stop a tile → its page | PR TR (stop: full) | KlubDebtorsScreen |
| 81 | Blagajna chips, fixed photo, last 10 | Segment, Choices, Fotografija računa → page with Ukloni; Više › Zadnji unosi blagajne | PR TR (CanWrite) | KlubTreasuryScreen |
| 82 | Liječničke status / group chips | Stanje: and Grupa: rows → questions (each a logged look) | PR SE C | KlubMedicalScreen |
| 83 | Obveze filters + Osvježite, toggles | Segment; Više › Osvježite; each line a row → its page | B (kinds per role) | KlubObligationsScreen |
| 84 | Označi kao riješeno unasked; Natrag na popis | asking on the page; the page's own ‹ Natrag | SG, PR (row: all K) | KlubSafeguardingScreen |
| 85 | Odbijte zahtjev red text | Upisi › request › Više › Odbijte zahtjev → page asking | PR SE | KlubSignupsScreen |
| 86 | Profil Uredi, photo sheet, device ✕, "hr" | value rows → questions; photo's page; Više › Prijavljeni uređaji; tones; "Hrvatski" | all | ProfileScreen |
| 87 | Obavijesti swipe-only, top-bar action | row → alert page (Otvori, Označi kao pročitano, Više › Obriši asking); Označi sve pročitanim bottom; swipe stays | all | AlertsScreen |
| 88 | Pomoć 38.8 search, Da / Ne, see-also | 50 pt search, 44 pt ✕; Choice buttons; rows | all | HelpScreen |
| 89 | Veličina teksta segment | Postavke › Prikaz › Veličina › Koliko veliko? Manja · Srednja · Veća | all | SizeScreen, settingsView.ts |
| 90 | Tema segment; switches; Odjava button | Segment 44 pt; switch rows; Odjava a danger row | all (push rows Ph) | SettingsScreen |
| 91 | clear-data question silent on attendance | the question on the page, with the unsent count | all | settings-clear-ask |
| 92 | Obriši račun one level; two unasked | one question per screen; Pošalji mi moje podatke and Povuci zahtjev ask | all, not offline | SettingsScreen (settings-delete-*) |

### B.3 Appendix A, item by item

| # | item | where now | who sees | code |
|---|---|---|---|---|
| **A.1** 1 | start spinner | as before | all | App.tsx:719 |
| 2 | maintenance screen | as before (DialogScreen) | all, offline too | App.tsx:724 |
| 3 | version gate | as before | all, not offline | App.tsx:745 |
| 4 | sign-out question | Postavke › Odjava → question (unsent count) | signed in | App.tsx:763 |
| 5 | notification permission prompt | as before | Ph, push builds | utils/permissions.ts |
| 6 | offline mode, OFFLINE mark | tab bar, OFFLINE readable | offline | components/AppFooterNav |
| 7 | tapped push targets | same table, now also Obavijesti' Otvori | recipient | utils/alertTarget.ts |
| 8 | app links (invite, upis, /p/) | as before | Ph | hooks/useAppLinks.ts |
| 9 | mode guard | as before | K | App.tsx, utils/clubMode.ts |
| 10 | signed out: sign-in on top | as before | SO | App.tsx (auth) |
| 11 | back order, covered layers | as before; Esc on the web | all | App.tsx, utils/navLayers.ts |
| 12 | re-reads at sign-in / foreground | as before | signed in | App.tsx |
| 13 | tab bar | Početna · Raspored · Poruke · Izbornik / Danas · Grupe · Poruke · Izbornik | all / K | appTabs.ts, AppFooterNav |
| 14 | tab root header | large title, 44 pt buttons, badge in words | all | components/AppHeaderNav |
| 15 | pushed top bar | ScreenHeader 44 pt, header-action-* | all | components/ScreenHeader |
| 16 | "Ispravak je spreman." bar | over the tab bar, Kasnije · Ponovno pokreni | Ph, OTA on | components/UpdateReadyBar |
| 17 | get-the-app bar | as before (✕ RoundButton, Preuzmi 44) | Web in a phone browser | components/GetAppBar |
| 18 | HelpLink "Kako: …" | Što je ovo? → article (Moja djeca, Postavke, Obriši račun) | all | ChildrenScreen:279, SettingsScreen:417,512 |
| 19 | ListRow | replaced by Row everywhere (deleted) | — | components/Row |
| 20 | SwipeBackWrapper levels | as before | all | components/SwipeBackWrapper |
| 21 | club bar | 56 pt row, Promijeni › with several clubs | K | components/KlubBar |
| 22 | web appAlert | AppDialogHost as before | Web | App.tsx:1385 |
| 23 | accessibility | as before + aria-*, inert layers | all | __tests__/accessibility.test.ts |
| **A.2** 24 | Izbornik header 👤 ❓ ⚙️ | 👤 → account tile; ❓ Pomoć, ⚙️ Postavke | all | YouScreen:88 |
| 25 | Moje mode card | mode tile "Klub: …" (off offline, its line) | K in Moje | YouScreen, menuView.modeTileView |
| 26 | Klub mode card | mode tile: Natrag u Moje; Promijeni klub row; Otvori konzolu ↗ | K; several clubs; B | YouScreen:130-149 |
| 27 | tiles, badges | rows; "Nepročitano: n", "Poziva: n" | all | menuView.menuRowValue |
| 28 | Moje rows | account tile Profil; Moja djeca, Moji klubovi, Članarine i uplate, Obavijesti, Pomoć, Postavke, Prijavi zabrinutost; Više › Privole, Odluke kluba, Posebno uvjerenje, Prijava kluba | all | menuView.ts:30-31 |
| 29 | Klub rows by role | first: Termini, Dolasci, Popis grupe, Obavijesti kluba, Ankete, Upisi, Članovi, Moj profil trenera, Obavijesti, Pomoć, Postavke, Prijavi zabrinutost; Više › Dužnici, Blagajna, Liječničke svjedodžbe, Obveze kluba, Odluke, Zaštita djece | roles unchanged | appTabs.ts:109-132 |
| 30 | 14+4 rows, two "Obavijesti" | same count; "Obavijesti kluba" + "Obavijesti" | PR | menuView.test.ts:92 |
| **A.3** 31 | Početna header | title, ❓, 🔔 with badge | all (Moje) | HomeScreen:203 |
| 32 | pull, re-reads | as before | all | HomeScreen |
| 33 | consent card | Uvjeti tile → page: 2 ↗ rows, Prihvaćam | owed documents | home-consent |
| 34 | platform announcement | Obavijest tile → page, Sakrij | all | home-platform-announcement |
| 35 | update card | Nova verzija tile → page: Sakrij · Ažuriraj | Ph | HomeScreen/UpdateAvailableCard.tsx |
| 36 | club invitations | Poziv kluba tile → page (Ja sam, isto dijete, Prihvati · Odbij asks) | invitee | components/ClubInvites |
| 37 | Čeka vas poziv | tile → Moja djeca | P | home-invites |
| 38 | Klub: … card | Klub tile | K | home-klub-switch |
| 39 | Dobrodošli | greeting line | all | home-greeting |
| 40 | person chips | Segment (1 child) / Za: row → Za koga? | with children | PersonPickScreen |
| 41 | no child + link | Više › Moja djeca row with the text | no child | home-open-children |
| 42 | pick note (+ helper) | the Za koga's line; Što je ovo? | with children | home-for |
| 43 | Stranica djeteta | Više › Sve o djetetu: Luka | child picked | home-child-page |
| 44 | clubs card; Imam kod | Više › Klubovi i članstva; Imam kod za povezivanje tile | all; pick with no club | home-clubs, home-claim |
| 45 | Sljedeći događaji | ≤2 tiles with Dolazim · Ne dolazim; 3rd a row; Cijeli raspored | API (pick) | home-events |
| 46 | Obavijesti kluba (n) | rows; Sve obavijesti → Poruke › Obavijesti | API | home-announcements |
| 47 | Otvorene ankete | rows + notice; Sve ankete → Poruke › Ankete | API, never via H | home-polls |
| 48 | warnings | Treba vas tile → its place / page of rows | own, P full | home-warnings |
| 49 | Otvorene članarine | Za platiti tile per member with open charges | API (H only payer) | home-fees-<m> |
| **A.4** 50 | Raspored header, people | ❓ 🔔; Segment / Za: row | Moje all; with children | ScheduleScreen |
| 51 | Tjedan · Popis, ‹ › | Segment; ‹ · Ovaj tjedan · › | all | schedule-view, -prev, -next |
| 52 | day headings | as before | all | schedule-day-<d> |
| 53 | empty texts | Popis empty on the page; hint in Što je ovo? | all | schedule-empty, -what-is |
| 54 | spinner, failed reads | retry rows | all | schedule-failed, -week-failed |
| 55 | pull, re-read | as before | all | ScheduleScreen |
| 56 | EventCard | Tile: stripe + name, answer line | as before | components/EventCard |
| 57 | RsvpButtons | Dolazim · Ne dolazim 50 pt | CanAnswer | components/RsvpButtons |
| 58 | reason box | Zašto ne dolazi? page, Choice sends | CanAnswer | RsvpReasonPage |
| 59 | tap counts | 1 / 3 as before | — | utils/rsvpView.ts |
| **A.5** 60 | Termin top bar, Uredi | Više › Uredi termin | CanWrite | EventScreen, eventView.ts |
| 61 | spinner, errors, done line | retry row; errors on their pages; event-done | as before | event-error, event-done |
| 62 | the card | PageAnswer + Facts; no-RSVP line in Što je ovo? | as before | event-facts |
| 63 | Dolazi li? | per member, 50 pt pair | my members | event-mine |
| 64 | Sljedeći termini | EventCards | opened without a day | event-upcoming |
| 65 | RSVP list | Tko dolazi tile → page (dot + word) | CanSeeReplies | event-replies-open |
| 66 | answer for | Dolazi · Ne dolazi on Tko dolazi | CanAnswerStaff | event-staff-<m> |
| 67 | Evidencija dolazaka | tile; "otvara se na dan" in Što je ovo? | CanSeeReplies, the day came | event-attendance |
| 68 | Otkaži termin | Više › Otkaži termin → Zašto? → question | CanWrite | event-cancel-* |
| 69 | Vrati termin | Više › Vrati termin (asks) | CanWrite, cancelled | event-restore-ask |
| 70 | Obriši termin | Više › Obriši termin (asks) | CanWrite, no answers | event-delete-ask |
| 71 | testIDs | kept / moved | — | api/bin/e2eTask16ui.sh |
| **A.6** 72 | Danas / Termini headers | title ❓ 🔔 + club bar / Natrag + club bar | K / PR SE C TM | KlubTodayScreen |
| 73 | Moje grupe | Moje grupe group: rows → roster | C TM | klub-today-groups |
| 74 | Čeka vas | Upisi tile; Više › Što čeka upravu (↗ lines) | PR SE | klub-today-signups, -waiting |
| 75 | Novac | Dužnici tile; SE count a line; statement lines in Što čeka upravu | PR TR / SE | utils/todayView.ts |
| 76 | Obveze kluba | tile (or a row under Više); its line in Što čeka upravu | B | klub-today-obligations |
| 77 | ＋ Novi termin | row (Danas) / bottom button (Termini) | CanWriteAny | klub-event-new |
| 78 | group chips | Grupa: row → Koja grupa? | Termini's roles | klub-events-group |
| 79 | spinner, error, empty | retry row; texts as before | K | klub-events-error |
| 80 | occurrence cards | rows | K | klub-events-day-<d> |
| 81 | Evidencija chip | Evidencija tile (same testID) | AttCanWrite / AttMarked | klub-event-<e>-<d>-attendance |
| 82 | foot, pull | Što je ovo?; pull | K | klub-today-what-is |
| **A.7** 83 | sheet top, club bar, hold | as before | API | AttendanceSheetScreen |
| 84 | spinner, error, offline | retry row; offline line | API | attendance-error, -offline |
| 85 | unsent banner | Pošalji sada · Odbaci (asks) | writer | attendance-unsent, -discard-ask |
| 86 | occurrence card | PageAnswer + Facts | API | attendance-occurrence |
| 87 | Svi prisutni | bottom button | writer | attendance-all |
| 88 | counts | the answer's line | API | attendance-counts |
| 89 | player card | card; dot + word | API; dot by CanSee | attendance-players |
| 90 | four statuses | 50 pt pairs | writer | attendance-player-<m>-<s> |
| 91 | Ispričan reason | 50 pt field + Spremi | writer | -reason |
| 92 | guest link and form | ＋ Dodaj gosta row → page | writer | attendance-guest-add |
| 93 | coaches ☐ | switch rows; Ostali treneri row | writer (read-only: Facts) | attendance-coaches |
| 94 | change log | Više › Promjene evidencije | API | attendance-changes-open |
| 95 | first-saved line, foot | its row's line; Što je ovo? | API | attendance-what-is |
| **A.8** 96 | Dolasci top (title "Evidencija"), pull | as before | PR SE C TM | KlubAttendanceScreen:139 |
| 97 | Nije poslano | rows → sheet; Pošalji sada bottom | same | klub-attendance-unsent |
| 98 | Zadnjih 7 dana | rows | same | klub-attendance-sheet-* |
| 99 | Brojke chips | Više › Brojke dolazaka: Segment; Grupa: → Koja grupa? | same | klub-attendance-numbers |
| 100 | numbers per group / player / coach | Facts; player rows → member | same | klub-attendance-player-* |
| 101 | error, spinner, foot | retry; Što je ovo? | same | klub-attendance-what-is |
| **A.9** 102 | Grupe / Popis grupe top | as before | K / PR C TM | GroupsTabScreen, GroupsScreen |
| 103 | Sezona, empties | heading; as before | same | groups-season |
| 104 | group cards | Rows; "neaktivna" in words | API rows | group-row-<id> |
| 105 | spinner, error, pull | retry row | same | groups-error |
| **A.10** 106 | roster top, pull | as before (medical look on pull) | K reaching it | RosterScreen |
| 107 | head, next event | answer; Sljedeći termin tile → Termin | same | roster-next-event |
| 108 | coach-register warnings | row → page | API CanSee (PR SE) | roster-coach-warnings |
| 109 | chat buttons, parents switch | rows; Više › switch row (asks off) | members; switch shown to all | ChatLinks.tsx |
| 110 | error, spinner, empty | retry row | same | roster-error |
| 111 | legend | Što je ovo? | same | roster-what-is |
| 112 | member rows | Row → member | same | roster-row-<id> |
| 113 | three dots | dots + words; VoiceOver per dot | API columns | roster-attention-<m> |
| 114 | Članova u grupi | Više | same | roster-count |
| **A.11** 115 | member top, pull, error | retry row | per role | MemberScreen |
| 116 | record | answer + Facts | API columns | member-record |
| 117 | Poruka igraču i roditeljima | row | current member; API | member-chat |
| 118 | Članarine block | Članarine row → page; Naplati gotovinu bottom | API View; cash: card | member-fees-open, -cash |
| 119 | Dolasci block | Dolasci row → page | PR SE C TM | member-attendance-open |
| 120 | Liječnička svjedodžba | row (= Prikaži) → page; exams rows; Potvrdi / Obriši ask | PR SE C | member-medical-open |
| 121 | Grupe, Kontakti, Povijest | Nazovi / Pošalji e-poštu rows; Više › Grupe, Povijest grupa | per role (history PR SE) | member-contacts, -history |
| **A.12** 122 | Članovi top, search | 50 pt field | B | MemberSearchScreen |
| 123 | count, rows, empties | rows, line | B | member-search-row-* |
| **A.13** 124 | Natrag / Spremi | Natrag asks; Spremi termin on the summary | CanWriteAny / CanWrite | KlubEventFormScreen |
| 125 | Što mijenjate? | first page / summary row | series edit | -scope |
| 126 | Vrsta, Naziv, Grupe, Protivnik | rows → pages; the only group preselected | writers | -kind-row, -groups-row |
| 127 | Mjesto | Gdje? Choices; Drugo mjesto typed | writers | -place-row |
| 128 | Dan, times | Koji dan? DateStep; U koliko sati? | writers | -day-row, -time-row |
| 129 | Okupljanje, Napomena | rows → pages | writers | -meet-row, -note-row |
| 130 | Ponavlja se | switch row; Dani i zadnji dan row | writers | -repeat |
| 131 | RSVP settings | switch row; Rok i razlog row | writers | -rsvp, -rsvp-details |
| 132 | save, foot, checks | bottom button; errors above it; foot in Što je ovo? | writers | -save, -what-is |
| 133 | Spremljeno, clashes | page; Promijeni vrijeme ili mjesto; Gotovo | writers | -saved, klub-event-clashes |
| 134 | testIDs | kept | — | api/bin/e2eTask16ui.sh |
| **A.14** 135 | coach profile top, pull | retry; pull keeps the draft | C TM | KlubCoachProfileScreen |
| 136 | sent note | success / danger tone | C TM | coach-profile-note |
| 137 | card, 13 fields | answer + Facts | C TM | coach-profile-card |
| 138 | Upozorenja | line / row → page | C TM | coach-profile-warnings |
| 139 | Moji prijedlozi | row → page | C TM | coach-profile-proposals |
| 140 | Predložite izmjenu | bottom → Što mijenjate? → each field | CanPropose | coach-profile-propose |
| **A.15** 141 | Poruke header | ✏️ always Nova poruka, ❓, 🔔 | all | MessagesScreen:561 |
| 142 | club chips | Klub: row → Koji klub? | Moje, several clubs | chat-filter |
| 143 | segments | one Segment | all | messages-segment |
| 144 | errors, empty | retry row | all | chat-list-error |
| 145 | conversation rows | Rows; 🔕 / 🔒 in words; badge | members | chat-conv-<id> |
| **A.16** 146 | opening, ⓘ | ⓘ 44 pt | members | chat-info |
| 147 | Starije, day / system lines | row; lines in words | members | chat-load-earlier |
| 148 | bubble | tap → message page; long press | members | chat-bubble-<id> |
| 149 | photos | as before | members | MessageBubble.tsx |
| 150 | chat poll | chosen Rows; Zatvori anketu on the message page | members | chat-poll-option-* |
| 151 | reactions | text under the bubble | members | chat-reactions-<id> |
| 152 | typing, Kopirano, error, read-only | as before; typing goes after 4 s | members | chat-typing, chat-readonly |
| 153 | message sheet | message page: Reakcija, Odgovori, Kopiraj, Zatvori anketu, Prijavi, Obriši za mene / za sve | as before rules | chat-message-page, utils/messageActions.ts |
| 154 | report reasons | Zašto prijavljujete? → Prijaviti poruku? → told line | members | chat-report-ask, chat-reported |
| 155 | asking alerts | on the page, same words | members | MessagesScreen askLevel |
| 156 | composer | 44 pt ＋ ↑, 50 pt field, 3-row page, draft asks | writers | Composer.tsx |
| 157 | picking photos | as before | writers | utils/pickAttachment.ts |
| 158 | chat poll form | 4 steps, Pošalji last, discard asks | writers | PollForm.tsx |
| **A.17** 159 | O razgovoru head | title + club (avatar dropped) | members | ChatInfoPanel.tsx |
| 160 | rule hints, minors, closed | text on O razgovoru | members | chat-info-minors |
| 161 | name, members, ✕ | Naziv razgovora row; U razgovoru: n → member page, Ukloni asks | members; CanManage | chat-members |
| 162 | Dodajte osobe | row → page; Dodaj odabrane asks | CanManage | chat-add-ask |
| 163 | mute, leave, delete | switch row; rows asking | as before rules | chat-mute, -leave, -hide |
| 164 | Nova poruka | ‹ Natrag; Klub: row; Segment | all; Novi razgovor staff | NewChatPanel.tsx |
| 165 | search, people | 50 pt search; rows; no-club line | API chat.people | chat-person-* |
| 166 | tap, minor offer | page: Odustani · Poruka igraču i roditeljima | API | chat-minor-ask |
| 167 | photo viewer | ‹ Prethodna · Sljedeća ›, ✕ 44 | members | PhotoViewer.tsx |
| 168 | Obavijesti segment | ＋ Nova obavijest bottom; retry | all; ＋ Klub PR SE C TM | messages-announcements |
| 169 | Ankete segment | notice line; ＋ Nova anketa bottom | same | messages-polls |
| 170 | AnnouncementRows | Rows, state in words, "Novo" | API | components/AnnouncementRows |
| 171 | PollRows | Rows, "čeka vaš odgovor" | API, never H | components/PollRows |
| **A.18** 172 | Obavijest open, seen | retry row; seen once | recipients, author, PR SE | AnnouncementScreen |
| 173 | withdrawn, title, body | answer; tones; body follows Veličina | same | announcement-title, -body |
| 174 | files, Za, Dobili ste | rows ↗; Facts | same | announcement-facts |
| 175 | Prije ispravka | Više › Prije ispravka | when edits came | announcement-edits-toggle |
| 176 | Tko je pročitao | Više › Tko je pročitao | CanSeeSeen | announcement-seen-toggle |
| 177 | Ispravi, Povuci | Više › Ispravi; Povuci obavijest (asks) | CanManage | announcement-withdraw-page |
| 178 | Obavijesti kluba list | page + club bar; ＋ Nova obavijest bottom | PR SE C TM (API) | KlubAnnouncementsScreen |
| 179 | form top, notes | Natrag asks; notes as lines | writers | KlubAnnouncementFormScreen |
| 180 | Naslov, Tekst, Slike, Važno | on the page; Više › Slike, Važna obavijest | writers | -photos-row, -important |
| 181 | audience | Kome row → Kome? | writers; Uprava MayBoard | klub-announcement-audience |
| 182 | blocked reason, send | above Pošalji / Spremi ispravak | writers | -blocked, -send |
| **A.19** 183 | Anketa top, notice | PollNotice on every page | recipients (never H), managers | PollScreen |
| 184 | card | question as the answer; lines | same | poll-question, -state |
| 185 | answer | Choices / rows → asking page | CanAnswer | poll-send-page |
| 186 | cannot answer | the page's notice | same | poll-cannot |
| 187 | Rezultati | row → page / line | ResultsVisible | poll-results |
| 188 | Tko je što odabrao | row → page | manager, named poll | poll-people-toggle |
| 189 | Zatvorite anketu, decision link | Više › Zatvorite anketu (asks); Više › savjetovala odluku | managers / API | poll-close, -decisions |
| 190 | Ankete | page + club bar; ＋ Nova anketa bottom | PR SE C TM (CanAsk) | KlubPollsScreen |
| 191 | Nova anketa question, answers | Pitanje → Odgovori → Kako? | PR SE C TM | KlubPollFormScreen |
| 192 | timing, days, KOGA | Kako? Segment / Choices; Kome? | same; Uprava MayBoard | klub-poll-how-page |
| 193 | preview, blocked, send | summary; Postavite anketu bottom | same | klub-poll-send |
| 194 | Odluke kluba | Moje: Izbornik › Više › Odluke kluba (all clubs); Klub: Izbornik › Više › Odluke (active club) | B all; others "members" ones | DecisionsScreen, appTabs.ts:127 |
| 195 | Odluka | read only; rows | API | DecisionScreen |
| **A.20** 196 | Članarine list | page; lead in Što je ovo?; retry | own, P, H as payer | FeesScreen |
| 197 | member card | row; footnote stays | same | fees-member-<m> |
| 198 | member page | answer total + state | same | fees-member-screen |
| 199 | open charges | rows → Uplatnica / Podaci za uplatu | same | fees-charge-<c> |
| 200 | pay box | Podaci za uplatu page, Kopiraj rows | same | fees-pay-<c> |
| 201 | Ostala, Uplate, PDF | Više › Ostala terećenja, Uplate | same | fees-earlier-open, -payments-open |
| 202 | Prikažite karticu | Više › Kartica | same | fees-card-toggle |
| 203 | dead slip states | answer in words | same | slip-state-* |
| 204 | slip head | answer + card | same | slip-head |
| 205 | barcode | as before; tip in Što je ovo? | same | slip-barcode |
| 206 | Podaci za plaćanje | CopyRows; OTHR line | same | components/CopyRow |
| 207 | share, footnote | Podijeli PDF bottom; Više › Podijeli sliku barkoda | same | slip-share-pdf, -png |
| **A.21** 208 | Privole list | member rows | own, P (not H) | ConsentsScreen |
| 209 | member page | read-only reason card | same | consents-cannot-sign |
| 210 | Čeka vaš odgovor | one purpose per screen | CanSign | consents-ask-page |
| 211 | Sve privole | switch rows / rows → text | same; switch CanSign | consents-row-* |
| 212 | povijest | Više › Povijest | same | consents-history-toggle |
| 213 | ConsentTextBlock | on each question; Više › Tekstovi privola | same | consents-texts-page |
| **A.22** 214 | Upis u klub top, closed, failed | answer + retry | SO and all | SignupScreen |
| 215 | sent card, club card | sent page; club answer | same | signup-sent, -club |
| 216 | Tko se upisuje, child | steps | same; children full, signed in | signup-who-* |
| 217 | Spol, OIB, Adresa, Djetetu sam | steps | same | signup-sex-*, -rel-* |
| 218 | Željena grupa | step | same | signup-groups |
| 219 | Kontakt, other parents | Moj telefon; rows → pages; Uklonite a danger row | same | signup-contact-* |
| 220 | Pitanja kluba | one step each | same | signup-q-* |
| 221 | Privole | steps, Pristajem · Ne pristajem | same | signup-purpose-* |
| 222 | Poruka, checks, send | summary; Pošaljite zahtjev za upis | same | signup-summary, -send |
| 223 | my requests | rows → pages (Moji klubovi, Upis u klub) | sender | components/MySignupRequests |
| **A.23** 224 | Moja djeca top | Dodaj dijete bottom; invitation tiles | all | ChildrenScreen |
| 225 | adult's invitation | tile → page; Odbij asks | invitee | received-invite |
| 226 | children rows, footnote, Kako | rows; Što je ovo? (+ article) | all | children-what-is |
| 227 | child head, helper note | answer; note | P, H | child-page, helper-note |
| 228 | Pregled po klubovima | club tile → page | P (all), H (fewer) | components/ChildOverview |
| 229 | Odrasle osobe | page; actions ask | P; me Ukloni mene | child-adults-open |
| 230 | Pozivi koji čekaju | rows → page; Povuci asks | P | child-pending-* |
| 231 | Vlastiti račun | row → page | P | child-own |
| 232 | Dodaj odraslu osobu | one question per screen | P | invite-form-* |
| 233 | own-account form; Dodaj dijete | steps | P / all | own-form, child-form-* |
| **A.24** 234 | Moji klubovi top | page; lead in Što je ovo? | all | ClubsScreen |
| 235 | club cards | tiles with reason | K | club-<id> |
| 236 | Klubovi vas i vaše djece | rows → Članstvo | own, P, H | memberships |
| 237 | Imam kod, Drugi klubovi, join | Više › Imam kod za povezivanje, Pridruži se drugom klubu, Prijavite klub | all | clubs-claimCode, -joinClub |
| **A.25** 238 | code page | 50 pt field; Skenirajte row; Provjerite kod bottom | all; scan Ph | ClaimScreen |
| 239 | Član iz pisma | answer + lines | all | claim-member |
| 240 | Tko ste?, Potvrdite | steps → question, Poveži se | all | claim-ask |
| 241 | done | page, bottom button | all | claim-done |
| 242 | scanner | as before | Ph | components/CodeScanner.tsx |
| **A.26** 243 | Članstvo top | retry; pull | P, M/PL, H | MembershipScreen |
| 244 | record | answer + Facts; helper note | P/M whole; H name, club, groups | membership-record |
| 245 | Grupe, Dolasci | rows → pages | all levels | membership-row-groups |
| 246 | parent's MedicalBlock | Liječnička svjedodžba row → page | P, M, PL (never H) | components/MedicalBlock |
| 247 | Upiši datum pregleda | form page, DateStep | same | MedicalBlock |
| 248 | Tko je gledao | row → page | same | MedicalBlock |
| 249 | Odrasle osobe | row → page | P/M | membership-row-adults |
| 250 | Tko plaća | row → page | P/M, not left | membership-row-payer |
| 251 | Moji kontakt podaci | row → page | P/M, not left | membership-row-contact |
| 252 | Ispravak podataka | one question per screen | P/M, not left | membership-correction |
| 253 | Moji zahtjevi | row → page | P/M | membership-row-requests |
| 254 | Pristup roditelja | switch row (asks off of age) | M/PL with adults | membership-keep |
| 255 | Popis članova, Istupanje | rows; Istupanje asks | CanSeeList; P/M not left | membership-list, -leave |
| 256 | Popis članova page | answer; rows | own adult, CanSeeList | MembersListScreen |
| **A.27** 257 | Prijava kluba top | sent line; lead in Što je ovo? | all signed in | ClubRequestScreen |
| 258 | OIB kluba, Potraži | step; bottom | same | cr-oib, cr-find |
| 259 | data | rows → fields | same | cr-found |
| 260 | Porezni profil | steps | same | cr-switches |
| 261 | role, president, Napomena, send | steps; Pošalji zahtjev | same | cr-role-*, cr-send |
| 262 | Moji zahtjevi | rows → page; retry | sender | cr-requests |
| **A.28** 263 | Posebno uvjerenje | answer | all | BackgroundMineScreen |
| 264 | Što je klub upisao, Zabrana | rows → pages | own | background-mine-check-* |
| 265 | Tko je gledao, footnote | row → page; Što je ovo? | own | background-mine-what-is |
| 266 | concern top, 192 | 192 row; duty; intro in Što je ovo? | standing in a club | ConcernScreen |
| 267 | concern form | Choices; text; Pošalji prijavu | same | concern-* |
| **A.29** 268 | Naplata top, errors | + club bar; retry | TR PR (View card) | KlubCashScreen |
| 269 | done card | answer; Podijeli potvrdu | same | klub-cash-done |
| 270 | charges, Iznos, Tko, send | switch rows; rows; Upiši uplatu | same | klub-cash-amount-row |
| 271 | Dužnici top, stop | stop tile → page | PR TR; stop full | KlubDebtorsScreen |
| 272 | totals, group chips | answer; Grupa: → Koja grupa? | API view | klub-debtors-group |
| 273 | debtor cards | rows per View | full / owes / icon | klub-debtor-* |
| 274 | Blagajna top, fiscal | club bar; notice | PR TR (Uprava plan) | KlubTreasuryScreen |
| 275 | balance | answer; warnings | same | klub-treasury-balance |
| 276 | done card | notice; share row | same | klub-treasury-done |
| 277 | Brzi unos | Segment, Choices, Fotografija računa (Ukloni) | CanWrite | klub-treasury-photo-row |
| 278 | footnotes, last 10 | Što je ovo?; Više › Zadnji unosi blagajne | same | klub-treasury-last |
| **A.30** 279 | Liječničke top, counts | answer | PR SE C (API) | KlubMedicalScreen |
| 280 | status / group chips | Stanje:, Grupa: rows → questions | same | klub-medical-status, -group |
| 281 | member cards | rows dot + word → member | same | klub-medical-<m> |
| 282 | Obveze top, intro | intro in Što je ovo? | B (kinds per role) | KlubObligationsScreen |
| 283 | filters, Osvježite | Segment; Više › Osvježite | same | klub-obligations-filter, -refresh |
| 284 | kind cards, Propis | headings; Propis ↗ | same | klub-obligations-kind-* |
| 285 | lines | rows, state in words | same | klub-obligation-<id> |
| 286 | line panel | its page | same | klub-obligation-<id> |
| **A.31** 287 | Zaštita djece top, info | answer + SG / PR line | row all K; API SG, PR | KlubSafeguardingScreen |
| 288 | reports, concerns | rows with state | SG, PR | safeguarding-report-row-* |
| 289 | kept copies, log | rows | SG; log PR all / SG own | safeguarding-kept-row-* |
| 290 | detail | page; Označi kao riješeno asks | SG, PR | safeguarding-handle-ask |
| 291 | open a kept copy | page, reason first | SG | safeguarding-open |
| 292 | Upisi list | Segment; rows; note in Što je ovo? | PR SE | KlubSignupsScreen |
| 293 | request | facts; Otvorite člana | PR SE | klub-signup-facts |
| 294 | parents, answers, signed | sections | PR SE | klub-signup-contacts |
| 295 | Odluka | Grupa row; Odobrite asks; Više › Postavite pitanje, Odbijte zahtjev (asks) | PR SE | klub-signup-approve-ask, -refuse |
| **A.32** 296 | Postavke top, account card | account tile → Profil | all | SettingsScreen/AccountCard.tsx |
| 297 | Profil, Kako koristiti | rows | all | settings-profile, -help |
| 298 | Jezik | row → page | all | settings-language |
| 299 | Prikaz | Tema Segment; Veličina → Koliko veliko? | all | settings-theme, -size |
| 300 | push switches | switch rows | Ph, push | settings-push, -sounds |
| 301 | Obavijesti klubova | switch rows; failure rows | API (members) | components/ClubAnnouncementPrefs |
| 302 | Dopuštenja | row → page | all | settings-permissions-page |
| 303 | Izvanmrežni način | switch row; question; article in Što je ovo? | all | settings-offline-ask |
| 304 | Privatnost | Vaši podaci; Privole; Pošalji mi moje podatke (asks) | all; export not offline | settings-export-ask |
| 305 | Račun | Obriši podatke aplikacije (asks); Obriši račun row | all; delete not offline | settings-clear-ask |
| 306 | Odjava | danger row → question | all | settings-logout |
| 307 | O aplikaciji rows | rows | all | settings-about, -whatsnew |
| 308 | deletion pending, admin | page; Povuci zahtjev asks | not offline | settings-delete-withdraw |
| 309 | deletion steps | 3 steps + question | not offline | settings-delete-* |
| **A.33** 310 | Verzija, running code | Verzija row → Novosti | all; code line Ph | AboutScreen |
| 311 | UpdatesRow | Provjeri ažuriranja; restart bottom | Ph, OTA on | AboutScreen/UpdatesRow.tsx |
| 312 | Pravno, Kontakt, footer | rows ↗; "Na Terenu 0.0.1" | all | about-*, AboutScreen:99 |
| 313 | Novosti | as before | all | AboutScreen/WhatsNewScreen.tsx |
| **A.34** 314 | Pomoć top, search | 50 pt search, ✕ 44 | all, offline too | HelpScreen |
| 315 | articles | rows; notes in Što je ovo? | all | help-article-* |
| 316 | article | steps, rows, Ne · Da, mail | all | help-page-* |
| **A.35** 317 | Obavijesti top | Označi sve pročitanim bottom | all | AlertsScreen |
| 318 | alert rows | rows, "Novo" | all | alert-row-* |
| 319 | tap | alert page: Otvori (+3 kinds), Označi kao pročitano | recipient | alert-open, alertTarget.ts |
| 320 | swipe | swipe stays; Više › Obriši (asks) | all | alert-delete-ask |
| 321 | empty, failure | retry; badge kept | all | alerts-error |
| **A.36** 322 | Profil top, Uredi | Uredi gone; value rows | all | ProfileScreen |
| 323 | photo | photo page; Ukloni asks | all (off offline) | profile-photo-page |
| 324 | name, notice | answer; tones | all | profile-answer |
| 325 | facts, roles | Facts (Jezik "Hrvatski"); roles | all | profile-facts, -clubs |
| 326 | devices | Više › Prijavljeni uređaji (asks) | not offline | profile-devices-row |
| 327 | Promijeni lozinku | row → page | all (off offline) | profile-password-row |
| 328 | Uredi profil | Ime i prezime, Telefon rows → pages | all | profile-name-row, -phone-row |
| 329 | Lozinka | page | all | profile-password-page |
| **A.37** 330 | login | as before (library) | SO | SignInScreen → library AuthScreen |
| 331 | registration | as before | SO | same |
| 332 | forgot / new password, verify | as before | SO | same |
| 333 | SoonScreen, SoonTabScreen, ComingSoon | went in task 66 (unreachable since task 25) | nobody | — |

**Counted:**
- §3: 92 rows checked; all 92 have a home; 0 missing.
- Appendix A: 333 items checked; 333 have a home (332 reachable; item 333, the placeholders nobody could reach, went in task 66); 0 missing.
- Audiences changed from 2026-11-29: 0.
