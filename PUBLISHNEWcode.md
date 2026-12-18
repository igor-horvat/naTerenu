# Na Terenu — new version on your phone (Na Terenu Code, by cable)

The short list. The long version, with every reason, is `ORDERTODO.md`. Running the app on the
phones and in the browser and checking it, top to bottom in Croatian: `UPUTE.md`.
After this, `PUBLISHNEWdev.md` takes the same version to TestFlight and Play internal testing,
with the server first.

**Until the first release (2026-11-20):** never released, no git repository on purpose ("git
later", `docs/PLAN.md` §8 decision 6). The first time, step 7 starts with `git init`.
**`naTerenu_code` is never rebuilt** (`ORDERTODO.md` step 5): your own test accounts live in it.

---

## 1. Set the version

```bash
cd ~/_mycode/naTerenu
cat APPVERSION.txt                   # the version now; the first release is 0.0.1 as it is
echo 0.0.2 > APPVERSION.txt          # a later one
node bin/syncVersion.js              # copies it into the API, the app, the console and the site
```

## 2. Ask Claude to fill the changelogs

Ask Claude in `~/_mycode/naTerenu`:

> /changes

It fills these, from the work since the last `HI:` commit (the first time: everything under
`[Unreleased]` and `Neobjavljeno`; the files are listed in `ORDERTODO.md` step 2):

| file | language | who reads it |
|---|---|---|
| `CHANGELOG.md` | English | developers, every detail |
| `app/src/naTerenuApp/assets/changelog.json` | Croatian and English | the app and the web app: Izbornik › Postavke › O aplikaciji Na Terenu › Verzija › NOVOSTI (also Postavke › Novosti) |
| `app/src/naTerenuSrv/assets/changelog.json` | Croatian / English | our own notes on the console |
| `HRCHANGES.md` | Croatian | you, to send to the clubs |

Only what a parent, a player, a coach or the board can see goes into the app's changelog.json and
HRCHANGES.md.

## 3. Check what Claude wrote

- The top entry of `app/src/naTerenuApp/assets/changelog.json` has `"version"` **exactly** as in
  `APPVERSION.txt` (otherwise NOVOSTI does not mark it "Ova verzija"), and there is only one entry
  for that version (the first release rewrites the old `0.0.1` placeholder of 2026-11-11).
- `HRCHANGES.md` and `CHANGELOG.md` have the new version on top, with today's date.
- No `[Unreleased]` is left in `CHANGELOG.md`, and no `Neobjavljeno` in `HRCHANGES.md`.

## 4. Checks on the Mac

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm test && npm run typecheck && npm run bundle:ios && npm run build:web   # npm test: every app and library test (~5 s)
```

```bash
cd ~/_mycode/naTerenu/api
bash bin/rehearsal.sh                # every flow on its own throwaway MySQL; ~3–5 minutes; port 5190 free; "0 failed"
```

Then the console, the site, `app/bin` and the rest of the API: `ORDERTODO.md` step 3 (each block is
copy-paste). All must pass. If not: ask Claude to fix it, then run again. A missing `node_modules`:
`npm run install:all` (`UPUTE.md` §1).

## 5. Install on the phone

The Code build talks to the API on the Mac: in a first terminal

```bash
cd ~/_mycode/naTerenu/api
npm run start:dev                    # 5190; the local DB naTerenu_code
```

iPhone on the cable, unlocked; in a second terminal

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run ios:device                   # Android: npm run android:device
```

Leave the terminal open (Metro on 8095). Only JS changed and the app is already installed:
`npm start`. The web app from the same Metro: `npm run web` (`UPUTE.md` §4). The console and the
site: `UPUTE.md` §3.

## 6. Check on the phone

- Izbornik (☰) › Postavke: the last row but one, **O aplikaciji Na Terenu**, shows the new number on the right;
  there, **Verzija** opens **NOVOSTI** with this version's changes on top, marked "Ova verzija".
- As a parent (Luka's mother): **Početna · Raspored · Poruke · Izbornik** open; ☰ › **Moja djeca**,
  **Članarine i uplate** › **Plati**; Raspored › **Dolazim**.
- As a coach: **Klub: NK Primjer** → **Danas · Grupe · Poruke · Izbornik**; Danas › a training ›
  **📋 Evidencija** › **Svi prisutni**.
- The checks of the new tasks: `UPUTE.md` §6 (*Što provjeriti na mobitelu*), every task since the
  last `HI:` commit. Each finished task writes its own there, in Croatian, newest on top.

## 7. Save it in git

The first time only (never before: until then git here answers for `~/_mycode`'s repository,
`ORDERTODO.md` step 9):

```bash
cd ~/_mycode/naTerenu
git init -b main
git rev-parse --show-toplevel        # must say …/_mycode/naTerenu
```

Every release:

```bash
cd ~/_mycode/naTerenu
git status                           # no .env, *.p12, *.pem, *.p8, google-service*.json, google-services.json
git add -A
git commit -m "HI: $(cat APPVERSION.txt)"
bin/tagVersion.sh --check && bin/tagVersion.sh     # v<version>, and db-<N> for a new schema
```

Next: `PUBLISHNEWdev.md` (the server, TestFlight, Play internal testing).
