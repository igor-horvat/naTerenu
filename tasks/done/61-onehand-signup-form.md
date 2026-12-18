---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: cba3d12b-4911-4078-942b-4cf8c69fabae
---
# 61 · One-hand layout, step 16 of 21: Upis u klub (the public sign-up form)

Needs: `tasks/done/60-onehand-my-clubs-claim-club-request-invites.md` with `STATUS: DONE`. If it isn't there, change nothing and stop with a question saying so.

## Context
- Read `app/CLAUDE.md` "The sign-up form and consents in the app (task 11)" (`screens/SignupScreen`, the one public screen; every
  typed value in `stores/useSignupDraftStore`, per slug, persisted, version 2; `send()` checks the form, asks for an account
  (`onNeedAccount`), sends and clears the draft), "The app on the web" (`requireAccount`: **what was typed must live in a store**,
  a screen is drawn again when the sign-in covers and uncovers it), and task 60's result.
- The layout: `docs/LAYOUT-ONE-HAND.md` §7.3, then §2 "Upis u klub", §3's line, §4 (the consents' texts and versions are the
  API's), §6 question 23, and Appendix A.22 (items 214–223).
- **Today**: about 15 fields, up to three contacts of four fields each, the club's questions, two ticks, up to six switches and a note
  in one scroll; chips ≈ 32, fields ≈ 38, ticks ≈ 25, "Uklonite ovu osobu" a red 17 pt text 0 pt under a field (unasked), a new
  contact's relation preselected "tata", **only the first problem shown, by the button**, a hard-coded placeholder colour.
- Who: signed out and everybody; the child chips my full-level children only; a helper refused by the API; "Ja" only 18+; sending
  needs an account (the sign-in opens over the form and comes back with the draft).

## What to do
1. **The form** as §2, one question per screen, the steps and their order worked out in a pure **`utils/signupSteps.ts`** with its
   test (which steps show for "Moje dijete" / "Ja", a picked or a typed child, the groups by the birth year, the club's questions
   one per step, the consents; which step each of today's checks belongs to; the body sent: **exactly what today's `send()` sends
   for the same answers**). **The current step and every answer live in `useSignupDraftStore`** (a new field in the draft: bump
   its version with a migration that keeps an older draft's answers), so the sign-in that sending opens comes back to the summary
   with everything kept.
2. The summary page: who, the group, the contacts, the answers, the consents as rows (each opens its step), the sentence "Slanjem
   potvrđujete …", **Pošaljite zahtjev za upis** / **Prijavite se i pošaljite** at the bottom; each problem said on its step.
3. The closed form, the failed load (**Pokušajte ponovno** at the bottom), the sent page with the requests under it, as today.
   `signup-*` testIDs kept on what does the same (`e2eTask11ui` fills the form: change its steps to the steps, keeping every check).
4. The site's links (`/k/<slug>/upis`, `/k/<slug>`) and the universal links open the first step, as today.

## Must not be lost
Appendix A.22 items 214–222, with who sees each (signed out and in, my full-level children, "Ja" 18+, the consents as the API
sends them with their versions, the club's questions and groups), the draft kept across the sign-in, and the body sent.

## Rules
- Everything in `docs/LAYOUT-ONE-HAND.md` §7.3: sizes from the blocks only; nothing lost (every Appendix A item of the
  step's screens keeps a home); **who sees what unchanged** (every moved row, tile and page shows to exactly the people it
  showed to; the API's `View` and `my.Can…`, a guardian's `Level` and `navigation/appTabs.ts`' `roles` decide, never a new
  rule in a screen); **the logged reads of medical and criminal-record data exactly as today** (when and how many; never on
  a socket event, a timer or a focus refresh); questions asked on the page; one question per screen; navigation by props
  (`NavScreen`, `renderNavScreen`, `onOpenX` from AppContent; a page that lives on a screen's data an inner level); a page's
  rule in a pure `utils/` module with its test; texts in HR and EN ("vi", the app's buttons); colour with a word; testIDs
  kept or moved together with the e2e script that drives them; the web kept working; JavaScript only.
- **No git**: Na Terenu has no repository; a git command reaches the parent `~/_mycode`. Never run git, never commit,
  never revert or delete a file that is not this step's.
- Read only, never changed: `~/_mycode/weAndMe`, `~/_mycode/mojaRunda`, `~/_mycode/naRedu`, `~/_mycode/tempoLab` and every
  other repo. In this repo nothing in `app/src/library/`, `app/src/naTerenuSrv/`, `app/src/naTerenuWeb/`, `api/` (except the
  lines of an `api/bin/e2eTask*ui.sh` script that name a testID this step moved), the shared `app/src/assets/i18n/{HR,EN}.json`
  (the `translation` set and `errorcode`) or the database changes. Never rebuild or re-seed `naTerenu_code`.
- pnpm only, never `npm install` or `npm ci`; no package with native code; no change to `app.json`, `app.config.js`,
  `eas.json`, `fingerprint.config.js`, `appLinks.js` or `plugins/`; never `eas`, never a deploy.
- Stop every API, Metro, Chrome and MySQL you started, and delete what you made in `/tmp`.

## Done when
- The checks of `docs/LAYOUT-ONE-HAND.md` §7.3 pass:
  - `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` ends with `# fail 0` (the count before → after in the
    result), and `npm run typecheck` is clean;
  - `cd ~/_mycode/naTerenu/app && bash bin/CheckI18nKeys.sh --all` passes;
  - `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run bundle:ios && rm -rf /tmp/naterenu-ios-bundle` bundles;
  - `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run build:web` exports, and its `scripts/postWebExport.js` check passes
    or stops exactly where it stopped before the first edit (the open host check, `ORDERTODO.md` › *Waiting for you* › 37,
    item 3) and nowhere else: say which;
  - the six fingerprints (`cd ~/_mycode/naTerenu/app/src/naTerenuApp && EXPO_PUBLIC_APP_ENV=<coding|development|production>
    npx expo-updates fingerprint:generate --platform <ios|android>`) are the same before the first edit and after the last
    (coding's follows this Mac's LAN address: say so if it differs, as task 44 did);
  - `bash ~/_mycode/naTerenu/api/bin/rehearsal.sh` passes (226 checks today);
  - the UI scripts of the step's screens, `e2eTask11ui.sh`, pass as many checks after as before, on a throwaway MySQL (`cd ~/_mycode/naTerenu/api && PUSH_SEND=0 JOBS=0 bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh <the servers the script's header asks for: --app, --srv, --site, --metro> -- bash bin/<script>`, as task 45 ran them, before the first edit and after the last); a testID the step moved is changed in its script in the same step; the date- and hour-dependent failures task 45 found (`e2eTask07ui` 1, `e2eTask12ui` 5 outside the 1st–15th, `e2eTask17ui` 1 before 15:00) may fail as they did then: say so.
- The step's screens were looked at in the web build through `app/bin/webShot.mjs` on a throwaway MySQL (`app/CLAUDE.md`
  "Looking at a screen: `bin/webShot.mjs`": `cd ~/_mycode/naTerenu/api && npm run build` first if `dist/` is old, then
  `bash bin/withScratchDb.sh -- bash bin/withLocalServers.sh --metro -- bash -c '…'` with the logins of `$SCRATCH_SEED`;
  never `naTerenu_code`) at 393 and 1 280 pt (`SHOT_W`), light and dark, Manja, Srednja and Veća, HR and EN (signed out (then signing in from the form) and as `mama.horvat@` (Luka, and "Drugo dijete")). A
  web shot is not a phone check.
- The result goes through the Appendix A items this task names, one by one, and says where each one is now and who sees
  it.
- The docs (§7.3 "Done when"): `app/CLAUDE.md` where the step changed what it says (the tree, the feature's bullet, the
  "Tests" table for each new test file, a moved testID); `docs/LAYOUT-ONE-HAND.md` §7.4's row ("Built <date> (not yet
  checked on the phone)" and where things went, what was found); `CHANGELOG.md` a section `## [Unreleased] — Task 61:
  <what> (<date>)` on top, as task 45 wrote its, with Added / Changed / Fixed / Tested, how it ships and the six
  fingerprints; `HRCHANGES.md` one Croatian line on top of the "Neobjavljeno" block; `UPUTE.md` §6 the section named below,
  on top of the tasks (under "Put do postavki"), with the Mac's check (`npm test` → `# fail 0`, the count) and the checks
  below as `- [ ]` lines adjusted to what was built (older checks this step makes wrong get "(od zadatka 61: …)");
  `docs/PLAN.md` where it describes the step's screens; `ORDERTODO.md` › *Waiting for you, per task* a section
  `## <next>. <what> (task 61): what you do` if anything waits for the owner; `docs/REHEARSAL.md` where its Croatian script
  names a label the step changed.

## Phone and web checks (into `UPUTE.md` §6, `### Zadatak 61: Jednom rukom, korak 16 od 21: upis u klub (<datum>.)`)
- [ ] Odjavljen, otvori poveznicu kluba (`…/k/nk-primjer/upis`): **Tko se upisuje?** s **Moje dijete · Ja**; zatim pitanja jedno po
  jedno (ime, datum rođenja, spol i OIB, adresa, tko ste djetetu, grupa, kontakt, drugi roditelj, pitanja kluba, privole).
- [ ] Na kraju sažetak s **Prijavite se i pošaljite**: prijava se otvori, a nakon prijave vraća na sažetak sa svime upisanim.
- [ ] Prijavi se kao `mama.horvat@naterenu.test`, upiši Luku: podaci se uzimaju iz Moja djeca; grupe su samo za njegovo godište.
- [ ] Pogrešan OIB: poruka je na koraku OIB-a, ne na dnu.
- [ ] Drugi roditelj: svaki je redak sa svojom stranicom i **Ukloni**; ništa nije unaprijed odabrano.
- [ ] U pregledniku na mobitelu i računalu: obrazac isto; osvježavanje stranice zadrži odgovore.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): upis od prvog pitanja do poslanog zahtjeva.

## Run 2026-12-09 07:18 · DONE
- session: `cba3d12b-4911-4078-942b-4cf8c69fabae` → VS Code Past Conversations ("task: 61-onehand-signup-form") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume cba3d12b-4911-4078-942b-4cf8c69fabae`
- log: `tasks/watch.sh 20261209-053438-61-onehand-signup-form.jsonl`
- time: 6189s · cost: $22.95

Task 61 is built: the sign-up form (Upis u klub) now asks one question per screen and ends in a summary. Every check passes or fails exactly where it failed before my first edit. I only looked at it in the web build, not on a phone.

**Before starting:** task 60 is in `tasks/done/` with `STATUS: DONE`.

**What changed for the user**
- **The first screen:** the club (name, town, intro), "Niste prijavljeni …" when signed out, and **Tko se upisuje?** with Moje dijete · Ja. Nothing is preselected now ("Moje dijete" was).
- **Then one question per screen:** Koje dijete? → Ime i prezime → Datum rođenja → Spol → OIB → Adresa → Djetetu sam → Željena grupa → Moj telefon → Drugi roditelj ili skrbnik? → each of the club's questions → the notice → the rules → each optional purpose → Poruka klubu → **the summary**.
- **Each problem is said on its own step:** Dalje is off and the reason is written above it. The old screen showed only the first problem, by the button at the bottom.
- **The step you are on is kept in the draft with your answers** (`useSignupDraftStore`, version 3). The sign-in that sending opens brings you back to the summary with everything kept. An older saved draft keeps its answers and starts at the first question.
- **The body sent is exactly the old one.** The test compares it with the old screen's code on 3 000 random forms.

**Choices I made**
- **Each optional purpose must be answered** with Pristajem or Ne pristajem before going on, as in Privole. It used to be a switch where "off" meant no, so this costs one tap per purpose.
- **The consent answers are at the bottom of the page.** In the first shots, Potvrđujem sat below a long legal text, off the screen. Now Potvrđujem, and Ne pristajem · Pristajem, are the bottom buttons, like the invitation's Odbijte · Prihvatite. Once confirmed, a ✓ row takes it back, as the old tick could.
- **Kept preselected, as before:** "Drugo dijete" on Koje dijete? (so a draft typed before signing in isn't blocked afterwards) and "Ne znam, neka odluči klub" on the group. Spol shows "bez odgovora" chosen, because that is what gets sent.
- **The sent page is new:** it has **Upišite još nekoga** and **Gotovo**. Before, an empty form reappeared under the "sent" card.
- **A new contact's relation is no longer preselected** ("tata" was). A contact page you leave with nothing typed removes that contact.

**Fixed on the way**
- Choosing "Ja" after "Moje dijete" was refused because of contacts the form no longer showed and never sent.
- The old red "Uklonite ovu osobu" was an unasked 17 pt text right under a field. It is now a danger row on that person's own page.
- The fields' placeholder colour was a hard-coded grey; it now follows the theme.
- The purposes' hint said "Uključite" (switch on); it now says "Odaberite pristajete li".

**Checks**

| Check | Before | After |
|---|---|---|
| `npm test` | 960 | **982**, `# fail 0` |
| `npm run typecheck` | — | clean |
| `bin/CheckI18nKeys.sh --all` | — | passes |
| `npm run bundle:ios` | — | bundles (1 364 modules) |
| `npm run build:web` | 831 modules, stops at the host check | 832 modules, stops at exactly the same host check (`ORDERTODO.md` › 37, item 3), nowhere else |
| Six fingerprints | recorded | identical (this Mac on 192.168.18.31 both times) |
| Rehearsal | — | 224/226 |
| `e2eTask11ui` | 23/23 | 23/23 |
| `e2eTask06` (with `SITE=http://localhost:4974`) | 34/35 | 34/35 |

- **Rehearsal:** the two failures are R13.6 and R13.8, which fail before the 12th of the month (today is the 9th).
- **`e2eTask06`:** the one failure, both times, is its noindex check (the stopped web build writes no robots.txt).
- **Web shots:** 54 in all, at 393 and 1 280 pt, light and dark, Manja / Srednja / Veća, HR and EN:
  - signed out through every step, then signing in from the summary as `mama.horvat@`;
  - as `mama.horvat@` with Luka, and with "Drugo dijete";
  - as `mama.babic@`: her requests on the form, and Tin's page;
  - the closed form.
- I didn't see the failed-load page: an unknown club gets the same answer as a closed form, as before.

**Appendix A, item by item** (who sees each is unchanged and decided by the API; no medical or criminal-record data on this screen, so no logged reads)
- **214** Natrag, or "Prijava" when signed out, and the title "Upis u klub"; the spinner. The closed form and the failed load are now the page's large answer, with Pokušajte ponovno at the bottom. Everybody sees it, signed out or in.
- **215** The club card is the first screen's answer; the lead moved to Što je ovo?. The sent card became the sent page, described above.
- **216** Tko se upisuje? (nothing preselected); Koje dijete? lists my full-level children only, signed in; the picked child's note; Ime i prezime; Datum rođenja, with the "Ja" hint there. "Ja" is offered to everybody, as before.
- **217** Spol (muški · ženski · bez odgovora), OIB with its hint, Adresa as one step, and Djetetu sam for a typed child.
- **218** Željena grupa: only the groups for the birth year, plus Ne znam; the hint follows the date.
- **219** Moj telefon, then Drugi roditelj ili skrbnik?: each person a row opening their page (nothing preselected, "Uklonite ovu osobu" a danger row); at most three.
- **220** Each club question on its own step. A required one says "Obavezno pitanje" in words.
- **221** The notice and the rules, with their texts and versions from the API, the drafts' note and the rules' file. Each optional purpose has its text and is answered with Pristajem or Ne pristajem.
- **222** Poruka klubu, then the summary: each row opens its step, then "Slanjem potvrđujete …", then **Pošaljite zahtjev za upis** / **Prijavite se i pošaljite**. Sending stays unasked, as before.
- **223** My requests are rows opening task 60's pages, on the form's first screen and on the sent page. They are read only when signed in, and only the sender sees them. The old card is gone.

**Files changed**
- **Screen:** `screens/SignupScreen` (rewritten, new `styles.ts`).
- **New rule module:** `utils/signupSteps.ts`, with its test (22 tests).
- **Store and components:**
  - `stores/useSignupDraftStore` (version 3);
  - `components/MySignupRequests` (the old card removed; `useMySignupRequests` takes an `enabled` flag);
  - `components/ConsentTextBlock` deleted, since nothing uses it now.
- **Small edits:** `App.tsx` (`onOpenWhatIs`, `onOpenHelp`) and `tone.test.ts` (two files fewer use blue words).
- **Texts:** `assets/i18n/app/{HR,EN}.json`: 15 new keys, three reworded, `signup.contactName` removed.
- **Scripts:** only the lines that drive the form, in `e2eTask11ui.sh` and `e2eTask06.sh`. `e2eTask06.sh` isn't a `…ui.sh` script, but it presses the same testIDs, as task 48 also changed it.
- **Docs:**
  - `app/CLAUDE.md`, `docs/LAYOUT-ONE-HAND.md` (§2 note, §7.4 row), `docs/PLAN.md` (§3.3), `docs/REHEARSAL.md` (R9.2);
  - `CHANGELOG.md`, `HRCHANGES.md`;
  - `UPUTE.md` (§6 "Zadatak 61", plus a note on the older form check).
- Nothing new waits for you in `ORDERTODO.md`.

Building the throwaway databases rewrote `api/mysql/db/dropAllProcedures.sql`, as in tasks 57–60; it still lists 524 procedures. I ran no git command.

To check it on the phone, follow `UPUTE.md` §6 "Zadatak 61" on Na Terenu Code from Metro; no new build is needed. Nothing I started is still running, and my `/tmp` files are deleted.

STATUS: DONE
