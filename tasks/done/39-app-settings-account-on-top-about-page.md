---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: 592bae67-916e-4c38-911e-426232a1707c
---
# 39 · App: Settings in weAndMe's order: the account on top, About as its own page

**Needs:** Na Terenu task 37, and weAndMe task 38:
`~/_mycode/weAndMe/tasks/done/38-app-settings-account-on-top-about-page.md`. **If either is missing, change nothing.** Stop
with a question (`STATUS: QUESTIONS`) saying which one isn't done yet; the owner moves this task back to `todo/` once it is.

Why: the owner wants every app built the same way under the hood, with **weAndMe as the reference**
(2026-11-19, `~/_mycode/_docs/SYNC-PLAN.md` §16). weAndMe (its task 38), tempoLab and eventDrawMe put the account on top of
Settings, and About last, as its own page. weAndMe (`~/_mycode/weAndMe`) is a **read-only source**: copy its shape as task
38 left it. Its result names the files: `settingsView.ts` with its test, the About page.

**naTerenu's rules** are the same as in task 29: no git, never `naTerenu_code`.

What to do, in `app/src/naTerenuApp/` (the ☰ menu, PLAN §2):
1. **Settings order**:
   - **The account card on top**: the name and the e-mail, the active club and its roles, and the children for a
     guardian.
   - Then the groups: the profile, language, theme, text size, alerts, privacy and consents, export my data, delete
     account.
   - **About last, as its own page.**

   Put the rules in a pure `settingsView.ts` with a test that every row of the old screen is in exactly one place, for a
   guardian, a player, a coach and a board member.
2. **The About page**:
   - the version (tapping it opens What's new);
   - the updates block from task 37, moved and otherwise unchanged;
   - privacy, terms and the DPA, and contact.
3. **Every setting stays.** Say where each item went. If `docs/PLAN.md` §2 describes the ☰ menu, update it.
4. **Texts** in HR and EN. Light and dark, large text, and the web app's width.

This is JavaScript only. Check that the fingerprint doesn't change.

Checks: `npm test` with the new test, `npm run typecheck`, `app/bin/CheckI18nKeys.sh`. Look at it with `app/bin/webShot.mjs`
(task 35). Write the phone checks into `UPUTE.md` §6. Add an `[Unreleased]` section to `CHANGELOG.md`. Don't commit.

Done when Settings starts with the account and ends with About, every old item can still be found, and the tests pass.

## Run 2026-11-20 17:54 · DONE
- session: `592bae67-916e-4c38-911e-426232a1707c` → VS Code Past Conversations ("task: 39-app-settings-account-on-top-about-page") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume 592bae67-916e-4c38-911e-426232a1707c`
- log: `tasks/watch.sh 20261120-172058-39-app-settings-account-on-top-about-page.jsonl`
- time: 1917s · cost: $11.99

Task 39 is done. Postavke now starts with an account card and ends with **O aplikaciji Na Terenu**, a page of its own, and every old setting can still be found. All the checks pass, and the fingerprint didn't change, so this can go over the air. Both prerequisites were done (Na Terenu task 37, weAndMe task 38). Nothing was committed or deployed, and `naTerenu_code` wasn't touched: the screens were looked at on throwaway databases.

**Postavke, top to bottom**
- **Account card**: photo or initial, name and e-mail. Below that, only the lines that apply: **Klub** (the active club with your roles, and its status if it isn't active yet), **Uloge i u drugim klubovima** (a count), **Član kluba** (for a player), **Djeca** (for a parent or guardian) and **Pratnja** (for a helper). Tapping the card opens Profil.
- Then: Profil, How to, Jezik, Prikaz, Obavijesti, Obavijesti klubova, Dopuštenja, Izvanmrežni način, Privatnost (Vaši podaci, Privole, Pošalji mi moje podatke), Račun, Odjava. Last comes O aplikaciji, with two rows: O aplikaciji Na Terenu (version on the right) and Novosti.
- **The About page**: Verzija (tapping it opens NOVOSTI) with task 37's updates block under it, unchanged. Then Pravno (privacy, terms, DPA), Kontakt (`info@naterenu.hr`), and the "Na Terenu 0.0.1" footnote.

**Where things moved**
- Version, the updates block, the privacy policy and the terms are on the About page.
- NOVOSTI is its own screen, opened from Verzija or from Postavke › Novosti.
- "Pošalji mi moje podatke" is its own row under Privatnost and asks before sending. The full list is in `CHANGELOG.md` › "Task 39".

**Choices I made** (each is easy to change in `utils/settingsView.ts`):
- **Export is no longer inside Vaši podaci.** It's a row next to it, and the help article's path was updated to match. The delete-account page still offers it first.
- **New links in Postavke:**
  - Profil, which is where the signed-in devices are (PLAN calls these sessions).
  - Privole.
  - The site's `/dpa` page, labelled "Obrada podataka za klubove" as on the site, shown to everyone. The cookie page isn't linked.
- **The card also shows the children you accompany** ("Pratnja"), not only your own.
- **Small extras from looking at the screens:**
  - Obavijesti klubova's note now has the same left margin as the rows above it.
  - The three switches have screen-reader labels.
  - `webShot.mjs` takes `SHOT_W` for a wide window.
- **On the web**, these screens are a centred column (at most 680 px wide) and have their own addresses: `/postavke/o-aplikaciji` and `/postavke/novosti`.

**Checks**
- `npm test`: 281 of 281, including 42 new ones in `utils/__tests__/settingsView.test.ts`. They check that every old row is in exactly one place, for a guardian, a player, a coach and a board member, online, offline and without push. I removed one row and doubled another as a test, and the test failed both times.
- `npm run typecheck`, `bin/CheckI18nKeys.sh --all` and `npm run bundle:ios` pass. The rehearsal passes, 226 of 226.
- Fingerprint is the same before and after: iOS `44db58d1…`, Android `bedb5637…`.
- 15 screenshots in `/tmp/nt39shots/`: each kind of person, light and dark, large text, English, offline mode, About, NOVOSTI and a 1280 px window. Not checked on a real phone.

**Files**
- **New:** `utils/settingsView.ts` and its test, `screens/SettingsScreen/AccountCard.tsx`, `screens/AboutScreen/index.tsx` and `WhatsNewScreen.tsx`. `UpdatesRow.tsx` moved from `screens/SettingsScreen/` to `screens/AboutScreen/`.
- **Changed:**
  - `SettingsScreen/index.tsx` and `styles.ts`, `ClubAnnouncementPrefs`, `App.tsx`, `useAppNavigationStore.ts`, `webRoutes.ts`.
  - The HR and EN texts (15 new keys) and the help article.
  - Two older tests that read the moved files: `updateRun.test.ts` and `changelogView.test.ts`.
  - `bin/webShot.mjs`.
- **Docs:**
  - `CHANGELOG.md` (new `[Unreleased]` section) and `HRCHANGES.md`.
  - `UPUTE.md` §6 "Zadatak 39", plus a note that Verzija has moved.
  - `docs/PLAN.md` §2.3, which describes the ☰ menu.
  - `app/CLAUDE.md` and `CLAUDE.md`.
  - `ORDERTODO.md`: a new *Waiting for you* part 40, and the "Postavke › Verzija" paths. Those paths were also updated in `PUBLISHNEWcode.md`, `PUBLISHNEWdev.md` and `docs/REHEARSAL.md`.

**To check it yourself:** follow `UPUTE.md` §6 "Zadatak 39" on Na Terenu Code with Metro, or in the web app. One thing left for you, outside this folder: mark naTerenu's task 39 as done in `~/_mycode/_docs/SYNC-PLAN.md` §16 and `BUILD-SCHEMA.md`.

STATUS: DONE
