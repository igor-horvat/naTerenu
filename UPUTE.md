# Upute — Na Terenu

Sve što trebaš da pokreneš Na Terenu na iPhoneu, na Androidu i u pregledniku (web aplikacija) i
provjeriš je. Ide se odozgo prema dolje. Svaka naredba se može kopirati; svaki blok počinje svojim
`cd`.

Detaljnije:
- `ORDERTODO.md` — objava nove verzije, svaki korak s razlogom; na kraju *Waiting for you, per
  task*, ono što samo ti možeš napraviti (po zadacima 02–28)
- `PUBLISHNEWcode.md` — nova verzija na mobitelu kablom (kratki popis)
- `PUBLISHNEWdev.md` — TestFlight i Play internal testing (A), popravak preko zraka (B), EAS projekt (C)
- `api/ORDERTODO.md` — server: prvi i svaki sljedeći deploy
- `docs/REHEARSAL.md` — proba cijele prve verzije (automatska na Macu i ručna s upravom kluba);
  `docs/GO-LIVE.md` — što je još ostalo prije pilot-kluba; `docs/PLAN.md` — specifikacija

Četiri dijela, jedna verzija (`APPVERSION.txt`):
- **aplikacija** (`app/src/naTerenuApp`): roditelji, igrači, treneri i uprava u istoj aplikaciji, u
  dva načina rada, **Moje** i **Klub**; na kabel se na mobitelu zove **Na Terenu Code**;
- **web aplikacija**: ista ta aplikacija u pregledniku, kamo roditelja vodi poveznica za upis
  (`/k/<klub>/upis`) ili kod s pisma kluba (`/p/<kod>`);
- **konzola** (`app/src/naTerenuSrv`): za nas i za upravu kluba (članovi, uplatnice, izvadci,
  blagajna, knjige);
- **web stranica** (`app/src/naTerenuWeb`): naslovnica za uprave klubova, stranica kluba
  `/k/<klub>`, pravni tekstovi, linkovi iz e-pošte i uplatnica po poveznici (`/u/…`).

Na Terenu još nije objavljena ni na serveru (20.11.2026.): sve ispod radi na Macu. Lokalni API
e-poštu **ne šalje** (samo je zapiše u svoj terminal), a s pravim bankama, poreznom i trgovinama
aplikacija ne razgovara.

**Lokalna baza `naTerenu_code` se nikad ne gradi ispočetka**: u njoj su tvoji testni računi, a
lozinke demo računa ispisane su jednom (11.11.2026.) i nigdje nisu spremljene. Nova verzija baze
dolazi kao transformacija, na postojeću bazu (`ORDERTODO.md` §5).

---

## 1. Jednom

- Xcode → Settings → Accounts: prijava s tvojim osobnim Apple ID-jem. Build na kabel potpisuje
  njegov tim `NXRVYNS26A` (upisan u `app.config.js`): to je plaćeni tim (Apple Developer Program), isti ID koji je
  imao besplatni Personal Team.
- iPhone: Settings → Privacy & Security → **Developer Mode** uključen (restartat će se).
- iPhone spojen kablom, otključan, tapni **Trust**.
- Android: Postavke → O telefonu → 7 puta tapni **Broj međuverzije** (Build number; na Samsungu
  je pod Informacije o softveru), pa u Postavkama **Mogućnosti za razvojne programere** →
  **USB debugging** uključen. Spoji kablom i na mobitelu dopusti ovaj Mac (**Always allow from
  this computer**). Nazivi ovise o proizvođaču.
- Android SDK je u `~/Library/Android/sdk`. Da ga Gradle i `adb` uvijek nađu, dodaj ove retke u
  `~/.zshrc` (to nisu naredbe za terminal, nego postavke koje svaki novi terminal pročita):
  ```text
  export ANDROID_HOME=$HOME/Library/Android/sdk
  export PATH=$PATH:$ANDROID_HOME/platform-tools
  export LANG=en_US.UTF-8      # bez toga pod install zna pasti bez poruke
  ```
- Paketi u svim mapama projekta (API, aplikacija, konzola, web stranica, library):
  ```bash
  cd ~/_mycode/naTerenu/app/src/naTerenuApp
  npm run install:all          # pnpm install u svakoj mapi s pnpm-lock.yaml
  ```
  (pnpm, ne `npm install`: vidi root `CLAUDE.md`.)
- **Vremenske zone u MySQL-u na Macu**, jednom po MySQL serveru: bez njih procedure ne mogu
  preračunati zagrebačko vrijeme (treninzi, dnevni poslovi). Traži root lozinku MySQL-a; nekoliko
  poruka "Unable to load time zone" je normalno:
  ```bash
  cd ~/_mycode/naTerenu/api
  /usr/local/mysql/bin/mysql_tzinfo_to_sql /usr/share/zoneinfo | /usr/local/mysql/bin/mysql -u root -p mysql
  bash bin/CheckDbTimezones.sh      # mora reći OK
  ```
- **Lokalna baza `naTerenu_code`** već postoji (napravljena 11.11.2026., od tada samo
  transformacijama do verzije 20). **Ne gradi je ponovno.** Samo na novom Macu, gdje je još nema:
  ```bash
  cd ~/_mycode/naTerenu/api
  bash bin/createDBAndUser.sh                        # baza i korisnik iz api/.env; traži root lozinku
  printf 'YES\n' | bash bin/createTablesInDB.sh && bash bin/saveProceduresInDB.sh
  ```
  Na kraju **jednom** ispiše lozinke demo računa: spremi ih u svoj upravitelj lozinki. Ako si
  lozinku demo računa izgubio, ne gradi bazu: u aplikaciji **Zaboravili ste lozinku?** → upiši
  adresu → link za novu lozinku pojavi se u terminalu API-ja (§3).
- **Demo računi** (svi `@naterenu.test`): `admin@` (naš administrator, konzola), u klubu **NK
  Primjer** `predsjednik@`, `tajnik@` (ujedno osoba za zaštitu djece), `blagajnik@`, `trener1@`
  (U9 i U11), `trener2@`; roditelji `mama.horvat@` i `tata.horvat@` (dijete **Luka Horvat**, U11),
  `baka.horvat@` (Lukina baka, **pratnja**), `mama.kovac@` i `tata.kovac@` (Ema i Filip Kovač; tata
  je i blagajnik kluba **KK Primjer**, koji je još u pripremi), `mama.babic@` (Nika Babić),
  `dino.maric@` (Dino Marić, 16 godina, vlastiti račun).

## 2. Prije svakog builda — provjera na Macu

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm test && npm run typecheck && npm run bundle:ios     # mora proći bez grešaka (npm test: "# fail 0")
```

```bash
cd ~/_mycode/naTerenu/app
bash bin/CheckI18nKeys.sh --all && bash bin/CheckLegalVersions.sh
```

Prije izdanja još i **proba** (`docs/REHEARSAL.md`): cijela prva verzija kao jedna priča (novi klub
"NK Proba" od zahtjeva do izvoza), na vlastitoj privremenoj bazi (tvoju bazu ne dira), 3–5 minuta.
Lokalni API mora biti zaustavljen (port 5190), ili proba uzme drugi port pokraj njega:
`API_PORT=5199 bash bin/rehearsal.sh`.

```bash
cd ~/_mycode/naTerenu/api
bash bin/rehearsal.sh                        # mora završiti s "0 failed" (20.11.2026.: 207 passed)
```

`npm test` (zadatak 35) za par sekundi provjeri aplikaciju i zajedničku biblioteku: provjeru verzije, adresu
API-ja, poruke o greškama, poveznice, "Moje" i "Klub", evidenciju bez veze, NOVOSTI i prijevode. Cijeli popis, s
konzolom, web stranicom i API-jem: `ORDERTODO.md` §3.

**Build bez mobitela** (kad se promijenilo nešto nativno: paket, `app.json`, `app.config.js`,
`appLinks.js`, `plugins/`, `eas.json`, Expo SDK). Pokaže grešku builda u terminalu, bez kabla i
bez potpisivanja. Naredbe su u `ORDERTODO.md` §4. U weAndMeu je prvi put trajao oko 9 minuta za
iOS i 14 za Android, a treba oko 10 GB slobodnog diska (§5, "Nema mjesta na disku"). U Na Terenu
još nije pokrenut.

## 3. Dev build s Metrom: build i instalacija na mobitele

Prvo API na Macu (bez njega nema prijave ni podataka), u svom terminalu:

```bash
cd ~/_mycode/naTerenu/api && npm run start:dev
```

API je na portu 5190, s lokalnom bazom `naTerenu_code`. Lokalni API e-poštu **ne šalje**: link
svakog maila (potvrda e-maila, nova lozinka, pozivnica, uplatnica `/u/…`) samo zapiše u svoj
terminal, i taj link vodi na web stranicu (`http://localhost:5974`, ispod). Dnevni poslovi
(obračun, opomene, podsjetnici) rade unutar tog API-ja.

**iPhone:**

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run ios:device
```

- Prije toga spoji iPhone kablom i otključaj ga.
- Ako pita za uređaj, odaberi svoj iPhone.
- Prvi build traje nekoliko minuta, sljedeći su brži.
- Na kraju se pokrene Metro (server koji aplikaciji šalje JavaScript, port 8095). Ostavi terminal
  otvoren.
- Na iPhoneu otvori **Na Terenu Code**. Ako javi da developer nije pouzdan:
  Settings → General → VPN & Device Management → trust.

**Android:** prvo zaustavi Metro iz iPhone terminala (Ctrl+C), pa:

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run android:device
```

- Mobitel spojen kablom, otključan, USB debugging uključen (§1).
- Njegov Metro sad poslužuje oba mobitela. Ostavi terminal otvoren.
- Na mobitelu otvori **Na Terenu Code**.

Oba mobitela moraju biti na istom Wi-Fiju kao Mac: Code build sam nađe API na Macu (adresa s koje
Metro šalje JavaScript), ništa se ne upisuje.

**Push obavijesti** na Code buildu trebaju plaćeni Apple tim i EAS projekt (`ORDERTODO.md` ›
*Waiting for you* › 7): `PUSH=1 APPLE_TEAM_ID=<plaćeni tim> npm run ios:device`. Bez toga sve
radi, a obavijesti se vide u aplikaciji (zvonce **Obavijesti** na Početnoj).

**Konzola i web stranica**, svaka u svom terminalu. Od zadatka 75 konzola ima dvije adrese: **konzola za klubove**
(uprava kluba) i **administracija** (samo naš tim):

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuSrv && npm run dev:klub:lan   # konzola za klubove http://localhost:5975
```

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuSrv && npm run dev:lan        # administracija http://localhost:5973
```

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuWeb && npm run dev:lan     # web stranica http://localhost:5974
```

U konzolu za klubove (5975) prijavljuje se uprava kluba (`predsjednik@`, `tajnik@`, `blagajnik@`), u administraciju
(5973) `admin@` (Klubovi, Zahtjevi klubova, Sustav); svatko vidi samo ono što mu uloga dopušta. **Otvori konzolu** u
aplikaciji (Code build) otvara konzolu za klubove na Macu, pa za nju mora raditi `npm run dev:klub:lan`.

## 4. Web aplikacija

Ista aplikacija u pregledniku. Iz Metra, s automatskim osvježavanjem (API mora raditi, §3):

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run web                  # http://localhost:8095
```

- Na Macu otvori `http://localhost:8095/k/nk-primjer/upis`: obrazac za upis NK Primjera, bez
  prijave.
- **Na mobitelu u pregledniku**: `http://<IP Maca>:8095` (IP: Pomoćne naredbe). Na mobitelu se na
  vrhu pojavi traka **Aplikacija Na Terenu** s gumbom **Preuzmi** i **Sakrij na jedan dan**.
- Bez prijave `/raspored` ili `/klub/grupe` traže prijavu, pa otvore baš taj zaslon.

Gotov build web aplikacije, kakav ide na server (pravila kao na Apacheu):

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run build:web && npm run preview:web     # http://localhost:4975 (preview:web:lan za mobitel)
```

Ne pokreći `npm run web` i `npm run ios:device` odjednom: oba koriste Metro na 8095. Na serveru
(kad bude postavljen, `ORDERTODO.md` §6) web aplikacija je na `https://app.dev.naterenu.app`
(adresa je zasad samo prijedlog: domena još nije registrirana).

## 5. Svaki dan, i kad build ne prođe

### Svaki dan

| Što se promijenilo | Što pokrenuti |
|---|---|
| samo kod, prijevodi ili slike u `app/src/naTerenuApp/`, `app/src/library/`, `app/src/assets/` | `npm run start` (mobitel) ili `npm run web` (preglednik) u `app/src/naTerenuApp`, pa otvori aplikaciju |
| novi native paket, `app.config.js`, `app.json`, `appLinks.js`, `plugins/`, nadogradnja Expo SDK-a | `npm run ios:device` i `npm run android:device` |
| prošlo je 7 dana od zadnjeg iPhone builda | `npm run ios:device` (build s besplatnim timom istekne nakon 7 dana; Android ne istječe) |
| kod API-ja (`api/src/`) | `npm run start:dev` sam ponovno pokrene API (watch); ako ne, Ctrl+C pa opet |
| `api/mysql/` | `ORDERTODO.md` §5 (transformacija na postojeću bazu, nikad nova baza) |
| konzola ili web stranica | u `app/src/naTerenuSrv` `npm run dev:klub:lan` (konzola za klubove, 5975) i `npm run dev:lan` (administracija, 5973); u `app/src/naTerenuWeb` `npm run dev:lan` (5974) |

### Ako build ne prođe

**Greška sa signingom** (iPhone): build na kabel potpisuje tim `NXRVYNS26A` (plaćeni). Drugi tim:
```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
APPLE_TEAM_ID=<id tima> npm run ios:device
```
Ili `npm run xcode` → target Na Terenu Code → Signing & Capabilities → Team. Push obavijesti
besplatni tim ne može potpisati; uključuju se samo s `PUSH=1` i plaćenim timom (§3).

**Greške s podovima ili cacheom** (najčešće nakon nadogradnje SDK-a):
```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
rm -rf ios ~/Library/Developer/Xcode/DerivedData/NaTerenuCode-*
LANG=en_US.UTF-8 npm run ios:device
```

**Android: "SDK location not found"**: nema `ANDROID_HOME` (§1). **Android: čudne greške Gradlea**:
```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
rm -rf android
npm run android:device
```

**Typecheck javlja stotine "cannot find module"**: nedostaje `node_modules` u aplikaciji ili u
`app/src/library` (§1, `npm run install:all`).

**Web export kaže da bundle ima tuđi API**: `scripts/postWebExport.js` odbija bundle s adresom
drugog okruženja (Metroov cache). Pokreni `npm run build:web` ponovno; skripte već brišu cache.

**API javlja da je port 5190 zauzet**: stari API još radi (ili proba). Pomoćne naredbe: "oslobodi
port 5190".

**Baza javlja da joj fali verzija** (API ili `CheckEraseCoverage.sh` traži stupac ili proceduru
koje nema; `…/api/v1/health` kaže `"db":false`): nedostaje transformacija ili procedure. `ORDERTODO.md` §5, nikad
`createTablesInDB.sh`.

**Mac ne vidi mobitel:**
```bash
cd ~/_mycode/naTerenu
xcrun devicectl list devices                          # iPhone mora biti "available"
~/Library/Android/sdk/platform-tools/adb devices      # Android mora pisati "device", ne "unauthorized"
```

**Nema mjesta na disku**: drži oko 10 GB slobodno (`df -h /System/Volumes/Data`). Na 8 GB RAM-a
macOS za vrijeme builda puni swap na istom disku. Što god obrišeš od ovoga, vraća se samo od sebe:
`~/Library/Developer/Xcode/DerivedData/NaTerenuCode-*` (sljedeći build traje dulje), `ios/` i
`android/` u aplikaciji (vrati ih `npm run prebuild`).

**Greška se ne vidi**: build bez mobitela (`ORDERTODO.md` §4) ispiše cijeli log u terminal.

---

## 6. Što provjeriti na mobitelu

Svaki gotov zadatak koji mijenja aplikaciju ovdje dopiše što provjeriti: što tapnuti i što se
treba dogoditi, na mobitelu, a kad zadatak mobitel ne mijenja, na Macu. Najnoviji je na vrhu. Što
ne prođe, javi (§7).

Koji build je gdje (20.11.2026.):
- **Na Terenu Code**: jedini build, na kabel (§3). JavaScript stiže iz Metra, API je na Macu,
  ažuriranja preko zraka su isključena.
- **Web aplikacija**: lokalno iz Metra ili kao gotov build (§4). Na serveru još nije.
- **Na Terenu Dev** (TestFlight / Play internal) još ne postoji: nema EAS projekta ni store builda
  (`PUBLISHNEWdev.md` C, pa A). Stavke "na store buildu" i "na serveru" čekaju njega i dev server.

Put do postavki: **Izbornik** (☰, zadnja kartica dolje) → redak **Postavke**, ili ⚙️ gore desno u Izborniku (u načinu
Moje i u načinu Klub). Na vrhu Postavki je pločica s imenom (otvara **Profil**), ispod redovi po odjeljcima. **Veličina** je
**Postavke › Prikaz › Veličina** → **Koliko veliko?**: **Manja · Srednja · Veća** (do zadatka 46 „Veličina teksta”: Mala ·
Normalna · Velika); ondje je i **Tema** (**Sustav · Svijetlo · Tamno**). Pri dnu, u odjeljku **O aplikaciji**, redak
**O aplikaciji Na Terenu** (verzija desno) otvara stranicu **O aplikaciji**: tamo je **Verzija**, a tap na nju otvara
**Novosti** (redak **Novosti** ispod retka O aplikaciji Na Terenu otvara ih izravno). Od zadatka 65 naslovi su „Postavke”,
„O aplikaciji” i „Novosti” (dosad velikim slovima: POSTAVKE, O APLIKACIJI, NOVOSTI). Do zadatka 39 Verzija i Provjeri
ažuriranja bili su u kartici **Račun**: točke starijih zadataka koje to spominju sada vrijede na stranici **O aplikaciji**
(od zadatka 65 je **Ponovno pokreni za ažuriranje** velika tipka na njezinu dnu). Aplikacija je na hrvatskom; drugi jezik:
Postavke → **Jezik aplikacije** → stranica **Jezik** s velikim tipkama **Hrvatski · English** (tap mijenja jezik i vraća u
Postavke).

### Zadatak 84 · Pretplata kluba: na račun, izvan aplikacije, isključena (28.12.2026.)

Mi vodimo tko je besplatan, tko je platio i komu treba račun; klub u konzoli vidi svoj **Paket kluba**; aplikacija **ništa ne prodaje**.
Uvodno razdoblje (sve besplatno) **ostaje uključeno**, pa klubovi ne osjete ništa. Baza ide na verziju 34: prije provjere `ORDERTODO.md`
› 74 (transformacija, pa procedure; nakon 67–73). Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build ne treba); API i obje konzole
moraju biti novi. Prekidač uvodnog razdoblja isprobaj **samo na lokalnoj bazi** i na kraju ga vrati na uključeno.

**Administracija (naša konzola, `npm run dev`), prijavljen kao administrator:**
- [ ] Izbornik › **Pretplate**: gore „Uvodno razdoblje je uključeno…”, popis klubova sa stanjem (**besplatno** i datum), članovima i terenima
- [ ] **Cijene i postavke**: cjenik 19 / 29 / 49 € (do 100, do 250, više), 10 € po terenu, godina kao 10 mjeseci. **Novi cjenik** od danas
      ne prolazi (najranije od sutra). Spremanje traži lozinku. **Naš IBAN** je prazan
- [ ] Klub › **Dogovor s klubom**: paket Uprava, dodatak Tereni, mjesečno ili godišnje, dogovorena cijena, **pilot-klub** (bez datuma
      „Besplatno do” ne može se spremiti; najviše godinu dana)
- [ ] Klub kojem je „Besplatno do” u prošlosti: **ništa se ne mijenja** dok je uvodno razdoblje uključeno i dok ne dođe 1.9.2027.
      (**Naplata počinje**; za probu ga stavi na raniji dan). Tada stanje **kasni**, a u **Za račune** je njegovo razdoblje i u **Preuzmi CSV**
- [ ] **Upiši uplatu**: pokriva prvo neplaćeno razdoblje, stanje **plaćeno**; dvaput isti gumb ne upisuje dvije uplate. **Poništi** traži
      razlog; uplata ostaje na popisu kao **poništeno**
- [ ] **Kraj uvodnog razdoblja**: popis tko bi što izgubio; **Isključi uvodno razdoblje** se odbija dok svaki klub s popisa nije obaviješten barem 30
      dana prije. „Zapiši da je javljeno” s danom prije 31 dan i napomenom → sada se može isključiti

**Konzola za klubove (`npm run dev:klub`):**
- [ ] **Predsjednik** i **blagajnik**: **Paket kluba** – stanje, do kada, iznos, što je u kojem dijelu. Bez IBAN-a piše „Uplatnica još nije
      dostupna”; kad ga upišeš u postavkama, tu je uplatnica s barkodom i **Preuzmi uplatnicu (PDF)** (probaj je skenirati bankom, ne plaćaj)
- [ ] **Tajnik**: nema Paketa kluba u izborniku, a `/club/plan` ne otvara ništa
- [ ] S isključenim uvodnim razdobljem i neplaćenim klubom: Blagajna, Liječnički pregledi, Treneri, Glasanja, Volonteri, Tereni imaju gore
      traku „Ovaj dio je sada samo za čitanje…”; **sve se vidi i izvozi** (knjige, popisi, CSV), a novi unos se odbija istom rečenicom.
      Članovi, članarine, kalendar, dolasci i poruke rade normalno, i **popis članova se izvozi**

**Mobitel (Na Terenu Code):**
- [ ] Uvodno razdoblje uključeno: nigdje ništa novo
- [ ] Isključeno i klub nije platio, način **Klub**: na Blagajni, Liječničkim svjedodžbama, Terenima, Privatnim satima, Rang-listama i Turnirima gore piše
      „Sve se vidi. **Uređuje se u konzoli kluba.**” (trener: „Ovdje se sada ne upisuje novo…”); u **Moje**: Rezerviraj teren, Privatni sati, Rang-lista,
      Turniri i Volontiranje pišu isto, s imenom kluba. **Nigdje nema cijene, paketa ni poveznice**
- [ ] Otkaži rezervaciju i odustani od volonterske akcije u takvom klubu: **radi**
- [ ] Vrati **Uključi uvodno razdoblje**: rečenice nestanu nakon ponovnog otvaranja aplikacije

### Zadatak 83 · Volonteri: akcije, dob, privola, ugovor, sati, troškovi, potvrda, godišnje izvješće (28.12.2026.)

Uprava u konzoli upiše **volontersku akciju** (što, kada, gdje, koliko ljudi, što se očekuje, voditelj) i što zakon o njoj pita;
članovi i roditelji se **prijavljuju u aplikaciji**, voditelj akcije ih prihvaća i **upisuje sate**, a volonter ih **potvrđuje**.
Za maloljetnika od 15 do 18 treba **pisana privola roditelja**, mlađi od 15 može samo na odgoj za volontiranje; za **rad s djecom**
treba isto posebno uvjerenje kao za trenere. Ugovor kao PDF za potpis, troškovi kroz Blagajnu, potvrda o volontiranju kao PDF i
**godišnje izvješće** (brojke za obrazac i CSV, podsjetnik od 1. ožujka). Baza ide na verziju 33: prije provjere `ORDERTODO.md` › 73
(transformacija, pa procedure; nakon 67–72). Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build ne treba); API i
konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola za klubove: `npm run dev:klub` (§2). Treba ti klub s
**predsjednikom** i **tajnikom**, **trener** s računom (voditelj akcije), tvoj račun kao **roditelj** (puni pristup) djeteta od 15 do
17 godina povezanog kodom, i po mogućnosti dijete mlađe od 15.

- [ ] Konzola, **tajnik** › **Volonteri** › **Nova akcija**: Naziv akcije, Što se radi, Što se očekuje od volontera, Mjesto, Prvi dan
  i Zadnji dan, Početak (sat) i Završetak (sat), Koliko ljudi treba, Voditelj akcije (trener), Vrsta usluge › **Stvori akciju**.
  Druga akcija s kvačicama **Dugotrajno** i **Rad s djecom** (u okviru „Što zakon traži” piše što to znači za ugovor i dob). Bez
  naziva tipka piše zašto ne može. Trener u konzoli Volontere nema.
- [ ] Aplikacija, roditelj › **Izbornik** › **Više** › **Volontiranje**: gore redak **Privola za volontiranje: <ime djeteta>** →
  tekst (s napomenom da je nacrt) → **Pristajem** → „Spremljeno.” Ispod **Akcije kluba** s „Slobodnih mjesta: N”.
- [ ] Akcija › **Prijavi se** › **Koga prijavljujete?** dijete › sažetak „Prijaviti: …?” › **Prijavi** → „Prijava je poslana”; redak
  djeteta „Prijava čeka odobrenje”. Bez privole (ili privola povučena) redak piše zašto ne može: „Za maloljetnika treba pisana
  privola roditelja (čl. 12 st. 1).” Dijete mlađe od 15 na običnu akciju: „Mlađi od 15 godina može samo na akciju odgoja za
  volontiranje (čl. 13 st. 1).”
- [ ] **Prijavi se** za sebe (**Ja**) na akciju s djecom: aplikacija pita samo ono što klub ne zna (**Koji je vaš datum rođenja?**,
  **Spol?** s „Ne želim reći”, **Jeste li hrvatski državljanin?**); na akciji koja ne traži ugovor pita **Želite li pisani ugovor?**.
  Na stranici akcije redak „Klub za ovo piše ugovor o volontiranju (Zakon o volonterstvu čl. 26 st. 3): dugotrajno volontiranje, rad
  s djecom …”.
- [ ] Trener (voditelj), aplikacija › Volontiranje › **Akcije koje vodite** › akcija › **Volonteri na akciji**: samo imena (bez datuma
  rođenja, privole i provjere) › volonter › **Prihvati**. Roditelj dobije obavijest, redak „Prihvaćen”.
- [ ] Konzola, tajnik › Volonteri › akcija s djecom › **Prijave**: u stupcu **Dob i uvjerenje** „Nema urednog posebnog uvjerenja” ›
  **Prihvati**: **odbijeno** jednom neutralnom rečenicom. Predsjednik upiše uvjerenje (Posebna uvjerenja, lozinka) › ponovno
  **Prihvati**: prolazi, „Posebno uvjerenje uredno”. Na popisu posebnih uvjerenja osoba piše uz razlog „volonter”.
- [ ] U stupcu **Ugovor**: „Pisani ugovor: dugotrajno, s djecom, volonter ga je zatražio” i „Ugovor nije potpisan” › **Preuzmi ugovor
  (PDF)** (UGOVOR O VOLONTIRANJU, gore crveno NACRT) › **Učitaj potpisani ugovor** (PDF ili slika, **Dan potpisa**) › **Spremi
  potpisani ugovor** → „Potpisani ugovor je spremljen uz prijavu.”, redak „Potpisan <dan>”, **Otvori potpisani**. U aplikaciji na
  stranici akcije **Ugovor o volontiranju: <ime>** otvara PDF.
- [ ] Trener › volonter › **Upiši sate** › **Koji dan je volontirao/la …?** (danas) › **Od kada?** › **Do kada?** › **Spremi sate** →
  „Sati su upisani … Čekaju potvrdu volontera.” Dan poslije danas: tipka piše „Dan mora biti unutar akcije i ne poslije danas …”.
- [ ] Roditelj › Volontiranje › **Potvrdite sate: <akcija>** › **Točno** → „Sati su potvrđeni.” Drugi unos › **Nije točno** › **Što nije
  točno?** (barem 3 znaka) › **Pošalji**; voditelj ispravi, roditelj opet potvrdi. Potvrđeni unos trener više ne može promijeniti
  ni obrisati.
- [ ] Konzola, **blagajnik** › Volonteri › volonter › **Naknade troškova** („Naknada troškova nije nagrada …”) › **Isplati trošak iz
  blagajne**: Vrsta troška prijevoz, Iznos (€) 12,00, Broj računa › **Isplati trošak** › pitanje › potvrdi → „Trošak je isplaćen:
  isplatnica je u Blagajni.”; u Blagajni unos vrste „Naknada troškova volontera”. Tajnik taj dio nema.
- [ ] Roditelj › Volontiranje › **Trebam potvrdu o volontiranju: <ime>** › **Zatraži potvrdu** (drugi put ne može) › tajnik u
  konzoli › Volonteri › **Zahtjevi za potvrdu** › volonter › **Potvrde o volontiranju** › **Izdaj potvrdu** → „Potvrda je izdana.” ›
  **Preuzmi PDF**; u aplikaciji redak **Potvrda o volontiranju: <ime>** otvara PDF (POTVRDA O VOLONTIRANJU, potvrđeni sati).
- [ ] Konzola, tajnik › Volonteri › **Godišnje izvješće** › **Godina izvješća**: „Aplikacija izvješće ne šalje …”, **Organizator
  volontiranja** (podaci kluba), **Brojevi za <godina>.** kao u obrascu (osobe, dugotrajno, Ž / M, dobne skupine, državljanstvo, sati,
  potvrde, troškovi po vrsti u eurima, vrste usluga), uz svaki **Kopiraj**, gore **Kopiraj sve** i **Preuzmi CSV**; žuto „Nije
  uračunato …” dok sati čekaju potvrdu ili su osporeni.
- [ ] Podsjetnik: na Macu `POST /admin/jobs/run { "Step": "volunteers", "AsOf": "<sljedeća godina>-03-01" }` (naš admin, lozinka) →
  tajnik u aplikaciji (Obavijesti) dobije „Izvješće o volonterima”, jednom. Aplikacija izvješće nikome ne šalje.

### Zadatak 82 · Glasanja, 3. dio: sjednica u dvorani i na daljinu, glasanje na mobitelu i papiru, punomoći, zapisnik (27.12.2026.)

Uprava u konzoli **saziva sjednicu** s dnevnim redom; na dan sjednice stol (predsjednik ili tajnik, **predsjedatelj** i **zapisničar**)
bilježi **prisutne** (iskaznica, ručno, ili član sam **na daljinu** u aplikaciji), kvorum se broji uživo, a predsjedatelj **otvara
glasanje o točki** na nekoliko minuta. Prisutni glasaju na mobitelu, opunomoćenik za onoga koga zastupa, a tko nema mobitel na
**papiru** (listić upisuju dvije osobe; na tajnom glasanju samo zbroj). Nakon kraja aplikacija pripremi **zapisnik**, on se potpiše
rukom, priloži se sken i zaključa, a nastane popis **što se predaje uredu koji vodi registar udruga**. Baza ide na verziju 32: prije
provjere `ORDERTODO.md` › 72 (transformacija, pa procedure; nakon 67–71). Aplikacija se mijenja samo u JavaScriptu (otisak je isti,
novi build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola za klubove: `npm run dev:klub` (§2). Treba ti klub s
potvrđenim pravilima iz statuta (zadatak 80), **predsjednik** i **tajnik**, i barem tri **odrasla člana** na popisu: jedan s tvojim
računom na mobitelu (zapis povezan kodom), jedan drugi s računom (za punomoć) i jedan bez računa (glasa na papiru). Da sjednica
počne odmah, rok za sazivanje skupštine u statutu neka bude 0.

- [ ] Konzola, **predsjednik** › Glasanja › Statut › **Upiši pravila iz statuta**: uz Skupštinu je dio **Sjednice** – **Na daljinu**
  (s člankom), **Neriješeno** (nije usvojeno · ponovljeno glasanje · odlučuje predsjedatelj, s člankom), **Čekanje kvoruma** (minute
  i kvorum nakon čekanja, s člankom); punomoći s najviše po osobi i člankom. Na daljinu **bez** članka → spremanje je odbijeno; s
  člankom se sprema, tajnik potvrdi.
- [ ] Glasanja › **Sazovi sjednicu**: tijelo Skupština, naslov, mjesto, početak, „Članovi mogu sudjelovati i na daljinu” s
  **Poveznica na sastanak (https://…)**. Dnevni red: točka 1 izvješće (bez glasanja), točka 2 „O točki se glasa” (vrsta npr.
  Godišnje izvješće), točka 3 izbor (tajno, dvoje kandidata, 1 mjesto). Bez poveznice ili s izborom 3 mjesta za 2 kandidata tipka
  piše zašto ne može. **Pregled** pokazuje rok, kvorum, na daljinu, punomoći i pravilo za neriješeno → **Sazovi** → pitanje → potvrdi.
- [ ] Aplikacija, član › **Izbornik** › **Više** › **Glasanja**: redak „sjednica” sa „sazvano za …”; otvori ga: na vrhu što je ovo,
  **O sjednici** (Početak, Mjesto, Na daljinu „da, prema statutu”, Punomoći), **Dnevni red** s tri točke („izvješće, bez glasanja”,
  „glasa se”, „tajno”). Prije otvaranja tipke **Pridruži se na daljinu** nema.
- [ ] Konzola, sjednica › **Predsjedatelj, zapisničar i ovjerovitelji**: isti član dvaput → odbijeno; predsjedatelj i zapisničar s
  popisa, ovjerovitelj 2 **Upiši ime…** (gost) → **Spremi** → „Spremljeno.” Predsjedatelj (svojim računom u konzoli) sada vidi tipke
  stola; **blagajnik** ih ne vidi (samo čita).
- [ ] **Otvori sjednicu** (od početka) → pitanje → potvrdi: „u tijeku” i **Otisak dnevnog reda**.
- [ ] **Prisutni**: član s tvojim mobitelom pokaže **iskaznicu** (Izbornik › Članska iskaznica) → u konzoli **Kod s iskaznice** (upiši ili
  skeniraj) → **Upiši prisutnost** → „Prisutan/na: …”. Član bez računa: na popisu **U dvorani, papir**. **Prisutnost i kvorum**
  pokazuje koliko je prisutno s pravom glasa i postoji li kvorum.
- [ ] **Punomoći** › Nova punomoć: tko daje (drugi član s računom), tko je nositelj (ti), **Potpisana punomoć (PDF ili slika)** →
  **Dodaj punomoć**. Bez datoteke tipka piše što nedostaje. Kvorum broji i zastupanog („po punomoći”).
- [ ] Aplikacija (drugi član, onaj koji je dao punomoć) › sjednica: **Punomoći** „… → <ti>”, **Vrijedi**. Ti: „Zastupate: …”.
- [ ] Konzola, točka 2 › **Otvori glasanje** (Minuta 3) → pitanje → potvrdi: „U tijeku: …, glasanje 1”. Na mobitelu stiže obavijest;
  na stranici sjednice **Glasanja na sjednici** „Glasajte: …” i dolje **Glasaj** → otvara glasanje kruga: glasaj za sebe, pa
  (**Za koga glasate?**) za onoga koga zastupaš. Zastupani član na svom mobitelu **nema** tipku Glasaj za sebe.
- [ ] Konzola, isti krug › papir: kod člana bez mobitela odaberi odgovor s listića → **Unesi listić** → „čeka drugi unos (…)”. Druga
  osoba stola (npr. tajnik) unese **isti** odgovor → „glas je upisan”; drugačiji odgovor → odbijeno, prvi unos ostaje (Povuci moj
  unos ga briše). **Papir je gotov** → pitanje → potvrdi. Kad prođu minute, točka pokazuje rezultat i „usvojeno”.
- [ ] Točka 3 (tajno) › Otvori glasanje: na papiru se ne upisuje nijedan listić, nego **Listića u kutiji**, **Nevažećih** i zbroj po
  kandidatu → **Unesi zbrojeve** → druga osoba unese iste brojeve → „Zbrojevi potvrđeni”. Pogrešan zbroj (više glasova nego
  listića) → odbijeno. Ako je neriješeno i statut kaže ponovljeno: **Ponovi glasanje o izjednačenima** s istim kandidatima,
  „glasanje 2”.
- [ ] Aplikacija (član koji je dao punomoć) › sjednica › punomoć › **Povuci punomoć** → **Povući punomoć?** na stranici → potvrdi →
  „Punomoć je povučena.” Zatim **Pridruži se na daljinu: <ime>** → „na daljinu od …”; **Poveznica na sastanak** otvara sastanak. Sljedeće
  glasanje on glasa sam, a ti više nemaš Za koga.
- [ ] Konzola › **Završi sjednicu** dok je glasanje otvoreno → odbijeno; nakon njega → potvrdi. **Zapisnik**: „Prikazan je nacrt
  aplikacije” (ZAPISNIK, vrijeme i mjesto, predsjedatelj, zapisničar, ovjerovitelji, prisutni u brojevima, svaka točka s rezultatom);
  dopiši rečenicu → **Spremi zapisnik** → **Zapisnik (PDF)** (popis prisutnih u prilogu). **Zaključaj zapisnik** bez skena → tipka
  kaže „Najprije priložite potpisani sken.” **Priloži sken** (PDF ili slika) → **Zaključaj zapisnik** → potvrdi: „Zaključao/la …”;
  tekst se više ne mijenja.
- [ ] **Što se predaje uredu koji vodi registar udruga**: za redovnu skupštinu zapisnik („bez zakonskog roka”), za izbor osoba
  ovlaštenih za zastupanje „rok …” (60 dana) s člankom Zakona o udrugama; **Dan predaje** → **Označi kao predano** → „predano …”.
  „Aplikacija ne šalje ništa uredu niti ikome drugome.”
- [ ] Nova sjednica bez dovoljno prisutnih: **Otvori glasanje** → odbijeno (nema kvoruma); **Čekaj sniženi kvorum** → „čeka se do …”;
  **Odgodi sjednicu** s razlogom → „odgođena”; u aplikaciji redak „odgođeno”. **Sazovi ponovljenu sjednicu** otvara novi poziv istog
  tijela.

### Zadatak 81 · Glasanja, 2. dio: obvezujuće glasanje, tajnost, lanac zapisa i rezultat (27.12.2026.)

Uprava raspiše glasanje s **prijedlozima**, prilozima, **početkom i krajem**; kad počne, sve je zaključano **otiskom**. Član u
aplikaciji **glasa** (jedan prijedlog po ekranu, **Pošalji glas** jednom) i dobije **potvrdu**; rezultat se vidi tek **nakon kraja**,
ni uprava ga ne vidi prije. Uprava šalje **Podsjeti**, provjerava **lanac zapisa** i **upisuje rezultat u knjigu odluka**. Baza ide na
verziju 31: prije provjere `ORDERTODO.md` › 71 (transformacija, pa procedure; nakon 67–70). Aplikacija se mijenja samo u JavaScriptu
(otisak je isti, novi build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola za klubove: `npm run dev:klub` (§2). Treba ti klub s
potvrđenim pravilima iz statuta (zadatak 80) gdje skupština **ima** članak o elektroničkom glasanju, **predsjednik** i **tajnik**, i
barem dva **odrasla člana** s vlastitim računom koji su svoj zapis povezali kodom („to sam ja”) – jedan od njih može biti tvoj račun
na mobitelu. Da se glasanje otvori i završi za sat vremena, rok za sazivanje skupštine u statutu neka bude 0 (ili raspiši glasanje
toliko dana unaprijed koliko rok kaže i pričekaj).

- [ ] Konzola, **predsjednik** › Glasanja › Statut › **Upiši pravila iz statuta**: uz Skupštinu je **Rok za sazivanje (dana)**; upiši
  8 **bez** članka → **Spremi nacrt**: odbijeno (rok bez članka). S člankom (npr. 19) se sprema; tajnik potvrdi. U Važećim pravilima
  stupac roka piše „najmanje 8 dana prije početka”. (Za ostatak provjere vrati rok na 0 i ponovno potvrdi.)
- [ ] Predsjednik › **Raspiši glasanje**: vrsta **Izbor osoba**, **Pregled** pokazuje rok i najraniji početak, a kad pravo glasa ima
  manje od 5 osoba i glasanje je tajno, upozorenje „mala skupina”. Pod **Prijedlozi** dodaj **Izbor osoba** (2 mjesta, tri
  kandidata, svaki u svom retku) i **+ Dodaj prijedlog** **Za / protiv / suzdržan** (npr. „Izvješće o radu”). Kraj prije početka ili
  3 mjesta s jednim kandidatom: tipka piše zašto ne može. Početak za 5 minuta, **Kraj glasanja** za sat i 10 minuta → Raspiši →
  pitanje piše trajanje, broj prijedloga i da se tekst nakon početka ne mijenja → potvrdi.
- [ ] Na stranici glasanja panel **Glasanje**: faza „raspisano”, trajanje, s pravom glasa; **Dodaj datoteke** (PDF) → „Dodano
  datoteka: 1.” s otiskom (SHA-256); **Otvori** je otvara.
- [ ] Aplikacija, član › **Izbornik** › **Više** › **Glasanja**: redak glasanja; otvori ga – prije početka nema tipke Glasaj, a piše
  „Glasanje traje od … do …”. Prijedlozi i datoteka su ispod; dodir na datoteku je otvori (bez mreže: poruka na stranici, ne prozor).
- [ ] Nakon početka (osvježi stranicu): u konzoli faza „otvoreno”, **Otisak sadržaja**, a **Dodaj datoteke** više nema; ispod piše
  „Dok glasanje traje nitko ne vidi ni odaziv ni djelomični rezultat.”
- [ ] Aplikacija › glasanje › **Glasaj** (dolje; ako glasaš i za dijete, prvo **Za koga glasate?**): prvi ekran „Prijedlog 1 od 2”
  s kandidatima – odaberi dva (treći se ne može dodati), **Dalje** → drugi ekran **Za · Protiv · Suzdržan** → **Poslati glas?** sa svim
  odgovorima i „Glasanje je tajno: bilježi se da ste glasali, a ne što ste odabrali.” → **Pošalji glas**: na stranici „Glas za <ime>
  predan <vrijeme> · potvrda XXXX-XXXX-XXXX”. Tipke Glasaj više nema; drugi dodir ne šalje ništa. U Glasanjima redak piše „glas predan”.
- [ ] Drugi član glasa sa svog mobitela (ili u pregledniku). Konzola i aplikacija za vrijeme glasanja **ne pokazuju odaziv ni
  rezultat**.
- [ ] Konzola › **Podsjeti one koji nisu glasali** → pitanje → potvrdi: obavijest (i push) dobiju samo oni koji nisu glasali, i u
  njoj piše glasanje, klub i kad se zatvara – ništa o drugima. Drugi Podsjeti odmah: odbijeno (6 sati).
- [ ] Nakon kraja: aplikacija › glasanje: „Glasanje je završilo …”, **Rezultat** s odazivom, kvorumom i većinom (od onih koji su
  glasali i od svih s pravom glasa), **Vaš glas · …** i „potvrda je među prebrojanima”. Konzola: Rezultat, **Tko je glasao (n)** (imena,
  na tajnom glasanju bez odabira), **Otisak zadnjeg zapisa**.
- [ ] Konzola › **Provjeri lanac zapisa** → „Lanac je cijel: n zapisa, svaki s otiskom prethodnoga.”
- [ ] Konzola › **Upiši u knjigu odluka** → pitanje → potvrdi: u Glasanjima › Odluke je nova odluka sa sljedećim brojem godine i
  otiskom; tipke više nema. Glasanje tijela bez članka o elektroničkom glasanju upisuje se kao **savjetovanje** (pitanje to kaže).
- [ ] Javno glasanje (vrsta npr. **Godišnje izvješće**, bez tajnosti): nakon kraja konzola ima i „Javno glasanje: tko je kako glasao”.

### Zadatak 80 · Glasanja, 1. dio: pravila iz statuta, vrste odluka i popis birača (27.12.2026.)

Uprava u konzoli prepiše **pravila glasanja iz statuta** (svako s brojem članka), drugi član uprave ih potvrdi, a glasanje se
**raspiše** s popisom birača **zamrznutim** na dan raspisivanja. Član u aplikaciji vidi **„Imaš pravo glasa”** ili zašto ne i može
poslati **prigovor na popis**; roditelj daje **privolu za glasanje** djetetu od 14 godina kad statut to dopušta. Glasački listići i
prebrojavanje još ne postoje (sljedeći korak). Obične ankete su iste kao prije. Baza ide na verziju 30: prije provjere
`ORDERTODO.md` › 70 (transformacija, pa procedure; nakon 67, 68 i 69). Aplikacija se mijenja samo u JavaScriptu (otisak je isti,
novi build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola za klubove: `npm run dev:klub` (§2). Treba ti klub
s **predsjednikom** i još jednim članom uprave (**tajnik** ili **blagajnik**), **roditelj** djeteta mlađeg od 14 godina, i (za
privolu) dijete od **14 do 17 godina** kojem je taj roditelj puni roditelj / skrbnik; po želji i **pratnja** (baka) tog djeteta.
Statut koji upisuješ može biti izmišljen (pilot klub statut još nije poslao).

- [ ] Konzola, **predsjednik** › **Glasanja**: gore „Pravila iz statuta još nisu potvrđena…”, a Raspiši glasanje se ne može.
  Traka **Glasanja · Statut** → **Statut** › **Upiši pravila iz statuta**: Statut usvojen, Oznaka statuta, Tko glasa (kategorije)
  s člankom, Uvjet članarine (npr. „plaćena članarina dospjela do dana raspisivanja”) s člankom, kvačica „Statut dopušta glasanje
  maloljetnika od 14 godina…” **bez** članka → **Spremi nacrt**: odbijeno (dopušteno bez članka). Upiši članak (npr. 14), za
  Skupštinu članak o elektroničkom glasanju (npr. 20), Upravni odbor bez njega; šest vrsta odluka s prijedlozima aplikacije (uz
  prijedlog piše odakle je, npr. Zakon o udrugama) → **Spremi nacrt** → „Nacrt je spremljen: čeka potvrdu drugog člana uprave.”
- [ ] Isti predsjednik: **Nacrt čeka potvrdu** piše „Vi ste upisali ovaj nacrt: potvrditi ga mora drugi član uprave.” i
  **Potvrdi** ne prolazi.
- [ ] Konzola, **tajnik** (ili blagajnik) › Glasanja › Statut: **Vrati** s napomenom → predsjednik vidi „Vraćeno (…): …”, ispravi i
  ponovno spremi. Tajnik **Potvrdi** → „Pravila su potvrđena.” Gore su **Važeća pravila**; ispod **Verzije**.
- [ ] Predsjednik › Statut › **Članovi tijela**: Upravni odbor → Traži člana → dodaj jednog ili dva odrasla člana → **Spremi: Upravni
  odbor** → „Upravni odbor: spremljeno, članova n.”
- [ ] Predsjednik › **Glasanja** › **Raspiši glasanje**: naslov „Godišnje izvješće 2026”, vrsta **Godišnje izvješće**, početak za
  dva-tri dana → **Pregled**: gore „Obvezujuće glasanje: statut kluba (čl. 20)…”, popis s razlogom za svakog bez prava (dijete
  mlađe od 14: „Mlađi od 14 godina”; dijete od 14+: „Maloljetan: nema pisane privole roditelja”; član bez plaćene članarine: „Uvjet
  članarine…”). Pregled ništa ne upisuje. **Raspiši** → „Raspisati …?” s brojem članova → potvrdi: otvori se glasanje **1/2026**.
- [ ] **Roditelj** dobije obavijest (i push) o raspisanom glasanju; **pratnja** ne dobije ništa. Dodir na obavijest otvori
  **Glasanje**.
- [ ] Aplikacija, **roditelj** › **Izbornik** › **Više** › **Glasanja**: gore redak **Privola za glasanje: <dijete 14+>** („Nije
  dana”), ispod glasanje 1/2026 s „… nema pravo glasa” za svako dijete. Otvori glasanje: na vrhu je rečenica „Obvezujuće
  glasanje…”, za dijete mlađe od 14 „Mlađi od 14 godina”, „Popis birača zaključan <datum>”, i **Pravila iz statuta** s člancima.
- [ ] U konzoli upiši **novog člana** (Članovi › Novi član) i/ili zabilježi uplatu članarine nekome tko je nije platio: na popisu
  glasanja 1/2026 ništa se ne mijenja (novi član nije na popisu).
- [ ] Roditelj › Glasanja › **Privola za glasanje: <dijete 14+>** → tekst privole („Tekst privole je nacrt…”) → **Pristajem**:
  redak pokazuje „Dana”. Za već raspisano glasanje dijete i dalje nema pravo glasa (popis je zamrznut) – za to je prigovor.
- [ ] Roditelj › Glasanje 1/2026 › **Prigovor na popis** → **Za koga je prigovor?** → dijete 14+ → tekst (npr. „Privola je dana
  …”) → **Pošalji prigovor** → „Prigovor je poslan upravi.”; ispod „Prigovor: <dijete> · Čeka upravu”.
- [ ] **Pratnja** (baka) na tom djetetu: u Izborniku › Više › Glasanja nema glasanja, prigovor ne može.
- [ ] Konzola, predsjednik i tajnik dobiju obavijest o prigovoru. **Blagajnik** › glasanje 1/2026: Prihvati / Odbij ne prolazi.
  **Tajnik** › **Prigovori na popis** → **Prihvati** s obrazloženjem → red djeteta „Ima pravo”, u **Zapisniku ispravaka** red „po
  prigovoru”. Roditelj dobije obavijest, a u aplikaciji piše „<dijete> ima pravo glasa”.
- [ ] (Neobavezno) Roditelj pošalje drugi prigovor pa **Povuci prigovor** → „Povući prigovor?” → potvrdi: „Prigovor je povučen.”
- [ ] Konzola › glasanje 1/2026 › u retku člana **Oduzmi pravo** (ili **Daj pravo**) s razlogom → red se promijeni, a u Zapisniku
  ispravaka je razlog i tko je ispravio.
- [ ] **Popis birača (PDF)**: preuzme se PDF s „POPIS BIRAČA 1/2026”, rečenicom „Obvezujuće glasanje…” i svakim članom s razlogom.
- [ ] Raspiši glasanje vrste **Ostalo** (tijelo Upravni odbor, bez članka o elektroničkom glasanju): u Pregledu, na glasanju, u
  aplikaciji i u PDF-u piše „**Savjetovanje, nije odluka kluba**…”, a na popisu su samo članovi Upravnog odbora.
- [ ] **Otkaži glasanje** bez razloga ne prolazi; s razlogom → Otkazano, a oni kojima je javljeno raspisivanje dobiju obavijest.
- [ ] Engleski (Postavke › Jezik › English): Izbornik › More › **Votes**, „You may vote”, **Object to the roll**, a glasanje
  Upravnog odbora počinje s „A consultation, not a decision of the club”.

### Zadatak 79 · Utakmice momčadi: sastav, postava, zapisnik uživo i statistika (27.12.2026.)

U klubu s momčadskim sportom (nogomet, futsal, rukomet, košarka, odbojka, vaterpolo ili drugi) termin vrste **utakmica** ima
**Utakmicu**: sastav od onih koji su odgovorili „Dolazim” (bez valjane liječničke ne može), poziv s vremenom okupljanja, postavu po
sportu, **zapisnik uživo koji radi i bez signala**, rezultat rukom, izvještaj za objavu i sezonu momčadi. Klub bez momčadskog sporta
od toga ne vidi ništa. Baza ide na verziju 29: prije provjere `ORDERTODO.md` › 69 (transformacija, pa procedure; nakon 67 i 68).
Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Treba ti klub s grupom nogometa (sekcija Nogomet u
konzoli, Grupe i sezone), **trener** te grupe, **roditelj** djeteta u grupi (dijete s valjanom liječničkom) i drugi roditelj
djeteta **bez** valjane liječničke (ili mu je u konzoli obriši). Za zapisnik bez mreže dovoljan je trenerov mobitel; rezultat uživo
gledaj na drugom mobitelu ili u web aplikaciji na Macu (`npm run web`, §4). Konzola za klubove: `npm run dev:klub` (§2).

- [ ] **Trener**, „Klub” › Danas › Novi termin: vrsta **Utakmica**, protivnik „NK Gost”, danas za sat-dva, okupljanje 45 minuta
  prije, „Pitaj tko dolazi” uključeno → Spremi. Otvori termin: ispod je pločica **Utakmica** („Sastav, postava, rezultat”). Isti
  termin za grupu tenisa (ako je klub ima) nema te pločice.
- [ ] Pločica Utakmica → stranica **Utakmica**: gore vrijeme početka i „NK Primjer U11 – NK Gost”, ispod činjenice (Protivnik,
  Igramo kao, Početak, Mjesto, Okupljanje, Trajanje „2 × 45 min (poluvremena)”). **Podaci o utakmici** → „Igramo kao domaćin ili
  gost?” → **Gost**, Natjecanje „Liga U11”, Koliko traje? 2 × 25 → Spremi: gore se strane zamijene („NK Gost – NK Primjer U11”).
- [ ] **Roditelji** na terminu odgovore **Dolazim** (oba djeteta).
- [ ] Trener › **Sastav** → „Tko igra?”: oba djeteta s „dolazi”; dijete bez svjedodžbe ima 🩺 i „nema liječničke: ne može igrati”
  (ili „liječnička istekla…”) i ne može se odabrati. Ispod piše „Bez valjane liječničke svjedodžbe igrač ne može u sastav (Zakon o
  sportu). Pregled svjedodžbi se bilježi.” Odaberi drugo dijete → **Spremi sastav**. Redak Sastav: 1, „poziv još nije poslan”.
- [ ] Konzola, predsjednik › **Evidencija uvida u osjetljive podatke**: trenerov pogled piše „sastav utakmice <termin>”.
- [ ] **Pošalji poziv** → „Poslati poziv na utakmicu?” s brojem igrača i vremenom okupljanja → **Pošalji poziv**: „Poziv je poslan
  (n).” Roditelj i pratnja djeteta dobiju obavijest **Poziv na utakmicu** s vremenom okupljanja; dodir na nju otvara Utakmicu.
  **Pošalji poziv ponovno** bez promjene sastava: „Nema koga obavijestiti: svi u sastavu već su dobili poziv.”
- [ ] **Postava** → „Tko počinje, na kojem mjestu i s kojim brojem?”: dodir na igrača → U postavi ili na klupi?, **Mjesto**
  (Vratar · Obrana · Vezni red · Napad), **Broj dresa** (npr. 9), kapetan → Gotovo. Gore „U postavi 1, može od … do …”. **Kad
  igrači vide postavu?** → **Odmah** prije nego je postava cijela: „Postava nije potpuna: …”. **Kad ja odlučim** →
  **Spremi postavu**: roditelj vidi sastav, a postavu ne („Trener će pokazati postavu kad odluči.”).
- [ ] **Zapisnik uživo** (trener): **Počni: 1. poluvrijeme** → **Gol** → „Gol: tko?” → dijete (ili „Ne znam / autogol
  protivnika”) → **Gol protivnika**. Gore 1:1 (u redoslijedu domaćin – gost). Na drugom mobitelu roditelj na Utakmici vidi
  **„Uživo · …”** i rezultat bez osvježavanja.
- [ ] **Bez signala**: trener uključi način rada u zrakoplovu, upiše **Žuti karton** i **Izmjena** (Tko izlazi? · Tko ulazi?).
  Upisi su u zapisniku, a piše „Na ovom uređaju čeka neposlanih upisa: 2. Šalju se sami kad bude mreže.” Zatvori i ponovno otvori
  aplikaciju: upisi su još tu. Isključi način rada u zrakoplovu: upisi se pošalju **jednom** (u zapisniku nisu dvaput).
- [ ] **Jedna osoba vodi zapisnik**: tajnik (ili drugi trener) otvori Zapisnik uživo: piše „Zapisnik vodi <trener>. Preuzmite ga samo
  ako se tako dogovorite.”, a njegov dodir na Gol se odbije. **Preuzmi zapisnik** → sad on vodi.
- [ ] **Poništi zadnji upis** → „Poništiti zadnji upis?” → **Poništi**: zadnji upis nestane iz zapisnika, rezultat se vrati.
- [ ] **Mlađi od 12**: drugi roditelj (dijete nije u sastavu, ali je na popisu termina) na Utakmici vidi rezultat i „Gol” bez imena
  („Gol · strijelac se ne prikazuje”); roditelj strijelca vidi ime svog djeteta.
- [ ] **Kraj utakmice** → „Završiti utakmicu?” → **Kraj utakmice**: gore konačni rezultat u boji (zeleno pobjeda, žuto neriješeno,
  crveno poraz). Roditelji iz sastava dobiju jednom obavijest **Rezultat utakmice**.
- [ ] **Rezultat rukom** → „Kako je završilo?” (prvo domaćin, onda gost) → Spremi: redak piše „upisan rukom: zapisnik se ne broji”.
  **Vrati rezultat iz zapisnika**: opet rezultat iz upisa uživo.
- [ ] **Podijeli izvještaj**: tekst s rezultatom i natjecanjem; dijete bez privole „objava imena uz rezultate” je samo „#9”, a
  strijelci mlađi od 12 se ne navode. **Kopiraj tekst** („Tekst je kopiran.”) i **Podijeli** (izbornik dijeljenja telefona).
- [ ] Trener, „Klub” › Izbornik › **Utakmice** („Sastavi, rezultati uživo, sezona momčadi”): Sljedeće i Odigrane, svaka otvara svoju
  Utakmicu. **Sezona momčadi** → Koja momčad? → zapis „Odigrano 1 · pobjeda …”, Igrači (nastupi, minute; za mlađe od 12 bez golova,
  po prezimenu) i Strijelci (samo od 12 godina). Blagajnik u Izborniku nema Utakmice.
- [ ] **Otkazivanje**: trener otkaže termin utakmice (Termin › Više › **Otkaži termin** › Otkaži i obavijesti): roditelji djece iz poziva dobiju obavijest o
  otkazivanju, i oni koji nisu odgovorili.
- [ ] **Konzola** (klub, predsjednik) › **Utakmice**: popis s momčadi, protivnikom, Igramo kao, stanjem i rezultatom („upisano
  rukom” gdje je tako). **Upiši rezultat** za današnju → Spremi rezultat; **Vrati na zapisnik** pita.
- [ ] Konzola › Utakmice › **Uvoz rasporeda (CSV)**: odaberi momčad, zalijepi retke (`Datum;Vrijeme;Protivnik;Domaćin` i dvije
  utakmice, jedna s 31.2.) → **Provjeri**: „Redak 3: datum (npr. 14.3.2027.)”, ništa napravljeno. Ispravi → Provjeri → **Uvezi
  utakmice (2)**: dvije utakmice u kalendaru (u aplikaciji na Rasporedu). Isti uvoz ponovno: „već postoji: 2”.
- [ ] Konzola › **Sezona momčadi** → momčad → tablica igrača, Strijelci, **Preuzmi CSV** (otvori u Excelu: hrvatska slova, `;`).
- [ ] Konzola › **Dobna granica za statistiku**: 11 se odbije („Granica je od 12 do 18 godina…”), 14 → **Spremi granicu**:
  „Granica je 14 godina.” U aplikaciji dijete od 12–13 godina sad je među mlađima.

### Zadatak 78 · Članska iskaznica, dolazak skeniranjem i evidencija bez signala (27.12.2026.)

Član i roditelj u aplikaciji imaju **Člansku iskaznicu** s QR kodom koji se mijenja svakih 30 sekundi; za dijete bez mobitela
iskaznica se **ispiše**. Trener u evidenciji **skenira iskaznice** jednu za drugom, a **Danas sprema današnje evidencije na
telefon**, pa evidencija i skeniranje rade i bez signala. Zvuka nema (samo vibracija i riječi: zvuk traži novi build,
`ORDERTODO.md` › Waiting for you › 78). Baza ide na verziju 28: prije provjere `ORDERTODO.md` › 68 (transformacija, pa procedure).
Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Treba ti **roditelj** s djetetom u grupi (ili član sam
sebi) i **trener** te grupe s današnjim treningom (ako danas nema treninga, trener ga doda: Danas › Novi termin). Iskaznicu roditelja
otvori na drugom mobitelu ili u web aplikaciji na Macu (`npm run web`, §4), a trener skenira svojim mobitelom. Konzola za klubove:
`npm run dev:klub` (§2).

- [ ] **Roditelj**, „Moje” › Izbornik › redak **Članska iskaznica** („Vaša i iskaznice vaše djece, s QR kodom za dolazak na
  trening”). Gore „Spremnih iskaznica: 1”; za svako dijete kartica s imenom, QR kodom, ispod „Kod se mijenja svakih 30 sekundi:
  snimka zaslona ne vrijedi.” i „Osvježeno upravo”, a ispod činjenice Klub, Grupe, Sezona, Kategorija, Članski broj.
- [ ] Gledaj kod pola minute: **mijenja se** sam, bez dodira. Skeniraj ga kamerom mobitela (obična aplikacija Kamera): pokaže se
  samo niz slova (`NT1A.…`), bez imena i bez poveznice.
- [ ] **Bez signala**: uključi način rada u zrakoplovu, zatvori i ponovno otvori Člansku iskaznicu. Iskaznica se otvori, piše „Nema
  veze: iskaznica je s ovog telefona. Trener je prima s oznakom „bez signala”.” i kad je osvježena („Osvježeno prije N min”). Isključi
  način rada u zrakoplovu.
- [ ] Kod djeteta › Više › **Dodaj fotografiju** → „Odakle fotografija?” (Kamera · Fotografije) → odaberi sliku: slika je na iskaznici.
  Piše da ostaje samo na ovom telefonu; na drugom mobitelu istog roditelja slike nema. **Ukloni fotografiju** pita i briše je.
- [ ] Više › **Ispiši iskaznicu** → „Ispisati iskaznicu?” → **Ispiši**: otvori se PDF s karticom („Luka P.”, klub, grupa, sezona,
  „Iskaznica 1”, kod) i uputom; nema prezimena, adrese ni datuma rođenja. Ispiši još jednom: „Iskaznica 2”, a ispod kartice
  „Ispisana iskaznica 2 od …. Nova poništava ovu.”
- [ ] **Baka** (pratnja), ista stranica: Lukina iskaznica bez članskog broja i kategorije, i nema Ispiši iskaznicu.
- [ ] **Trener**, „Klub” › Danas › pločica **Evidencija** današnjeg treninga → evidencija → redak **🪪 Skeniraj iskaznice** →
  stranica **Skeniranje iskaznica**. Prvi put pita za kameru („Kamera se koristi za skeniranje članskih iskaznica na treningu.” ·
  **Dopustite kameru**). Ispod kamere „Iskaznica na popisu: N · osvježeno upravo”.
- [ ] Usmjeri kameru na roditeljevu iskaznicu: veliko **✓ Upisan** s imenom i kratkom vibracijom; ispisanu karticu (Iskaznica 2)
  odmah zatim, bez dodira: **✓ Upisan**. Ista iskaznica opet: „Već upisan” (dvije kratke vibracije). Ispisana Iskaznica 1: „✗
  Iskaznica je poništena” (duga vibracija). Snimka zaslona iskaznice stara tri minute: „Kod je istekao”. Iskaznica djeteta druge
  grupe: „Nije na ovom popisu”.
- [ ] Ako dijete duguje članarinu, ispod imena je mala riječ „Članarina: kasni” / „duguje dugo” (trener) — u velikom odgovoru i u
  vibraciji nema ničega o novcu. Medicinska točka je ista kao u evidenciji, bez detalja.
- [ ] **Gotovo** (dolje) → natrag na evidenciju: skenirani su Tu, a uz ime piše „skenirano” (iskaznica otvorena bez signala:
  „skenirano · iskaznica bez signala”). Dodir na Kasni / Nema i dalje mijenja oznaku ručno.
- [ ] **Trener bez signala**: s mrežom otvori Danas (sprema današnje evidencije), uključi način rada u zrakoplovu. Danas piše „Nema
  veze: prikazano stanje od …”; evidencija se otvori, Skeniraj iskaznice radi s popisom na telefonu, a oznake čekaju („nije
  poslano”). Isključi način rada u zrakoplovu: pošalju se jednom.
- [ ] **Dva trenera, jedno dijete**: trener bez signala označi dijete **Nema**; tajnik ili drugi trener s mrežom zatim označi
  **Kasni**; prvi trener se vrati na mrežu. Vrijedi **Kasni** (kasnija oznaka). Evidencija › Više › **Promjene evidencije**: obje
  promjene, a trenerova je žuta: „Nema · <trener> · nije primijenjeno, vrijedi kasnija oznaka: Kasni · <tajnik>”.
- [ ] **Roditelj**: Više › **Nova iskaznica na mobitelu** → „Napraviti novu iskaznicu na mobitelu?” → **Napravi novu**: nakon
  osvježavanja nova iskaznica (drugi kod). Trener zatvori i ponovno otvori evidenciju (s mrežom) i skenira staru snimku: „Iskaznica
  je poništena”.
- [ ] **Konzola** (klub, predsjednik ili tajnik) › Članovi › dijete: odjeljak **Članska iskaznica** — redovi „U aplikaciji” i
  „Ispisana 1 / 2” sa stanjem (vrijedi / poništena, razlog), tko i kada; kod ispisane **PDF** preuzme karticu; **Poništi** pita;
  **Ispiši iskaznicu** pita, pa preuzme PDF („Preuzeto: …”). Nigdje kod ni ključ.
- [ ] **Web aplikacija** (preglednik): Članska iskaznica radi isto; u evidenciji nema retka Skeniraj iskaznice (u pregledniku nema
  skenera), ručno označavanje radi.

### Zadatak 77 · Jedna uplata za više djece, rate i pretplata (27.12.2026.)

Roditelj može **jednom uplatnicom platiti otvorena zaduženja više djece** u istom klubu (jedan iznos, jedan poziv na broj, jedan
barkod; svako zaduženje zadržava svoj poziv na broj). Blagajnik zaduženje **dijeli na rate**, a roditelj rate može **zatražiti**;
**pretplata** (višak ili otkazano plaćeno zaduženje) troši se na sljedeće zaduženje, **vraća** se (gotovinom ili bankom: aplikacija
samo pripremi nalog, **nikad ne šalje novac**) ili se, uz pristanak platitelja, **prenosi bratu ili sestri**. Gotovina za cijelu
obitelj je jedan unos u blagajni i jedna potvrda. Kartičnog plaćanja nema. Baza ide na verziju 27: prije provjere `ORDERTODO.md` ›
67, točka 1 (transformacija, pa procedure). Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build ne treba); API i
konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola za klubove: `npm run dev:klub` (§2). Treba ti
roditelj s **dvoje djece u istom klubu** (on je platitelj oba), oboje s otvorenim zaduženjem s pozivom na broj, klub s bankovnim
računom (Postavke kluba › Žiro računi) u statusu aktivan, i blagajnik ili predsjednik. Drugi roditelj iste djece (ako ga imaš) za
točku „Dva roditelja”.

- [ ] **Aplikacija, roditelj**, „Moje” › Izbornik › **Članarine i uplate**: ispod djece red **Zajednička uplatnica** („Jedna uplata
  za više djece u istom klubu”). Nema ga kad klub nema barem dva otvorena zaduženja na popisu.
- [ ] Tap → **Što plaćate zajedno?** (s djecom u dva kluba najprije **Za koji klub?**): zaduženja oba djeteta kao prekidači („Luka
  H. · …”, iznos i „dospijeće …”), nijedno uključeno; gore zbroj. S jednim uključenim tipka je siva, iznad nje „Odaberite barem dva
  zaduženja.”. Uključi oba → dolje **Napravi uplatnicu · 105,00 €** (zbroj) → stranica uplatnice: gore iznos i „Zaduženja: 2 · <klub>”,
  ispod svako zaduženje s iznosom, barkod, **Podaci za plaćanje** za kopiranje (IBAN, model HR01, poziv na broj
  **0-<godina><mjesec>-…**, iznos, opis) i „Svako zaduženje zadržava svoj poziv na broj: možete ga platiti i zasebno.”; dolje
  **Podijeli PDF**, pod **Više** **Podijeli sliku barkoda**. Barkod skeniraj bankovnom aplikacijom: iznos i poziv na broj su s uplatnice.
- [ ] **Jedno zaduženje plati zasebno** (njegova Uplatnica, ili gotovina u „Klub” načinu) pa otvori zajedničku uplatnicu: **Promijenjena**,
  „Nešto s ove uplatnice plaćeno je ili promijenjeno zasebno. Napravite novu uplatnicu (otvoreno …).”, kod tog zaduženja „plaćeno
  zasebno”. S tri ili više zaduženja dolje **Napravi novu uplatnicu** → nova s ostatkom (stara je **Zamijenjena**); s jednim
  preostalim nove nema: plati ga njegovom Uplatnicom.
- [ ] **Konzola, blagajnik** › **Izvadci i uplate**: uvezi izvod s uplatom na poziv na broj zajedničke uplatnice. Točan iznos: sva
  njezina zaduženja su **plaćena** bez klika (svako dijete svoja uplata). Manji iznos: redak je **prijedlog** s razlogom „Zajednička
  uplatnica, ali je uplaćeno manje…”, a otvoren redak pokazuje raspodjelu po djetetu (najstarije dospijeće prvo) → **Prihvati
  obiteljsku uplatu** → pitanje s iznosom → plaćeno / djelomično plaćeno kako je pisalo. Veći iznos: „…višak postaje pretplata”, uz
  **Pretplata ide** (član). Isti izvod drugi put: ništa novo.
- [ ] **Aplikacija, roditelj**, Članarine i uplate › dijete › **Više** › **Plaćanje na rate**: broj zaduženja koja možete tražiti na
  rate, **Zatražite rate** › zaduženje → **Na koliko rata?** (npr. 2, „otprilike … po rati”) → **Dalje** → **Poruka klubu**
  (neobavezno) → **Pošaljite zahtjev** → u **Moji zahtjevi** „Čeka odluku kluba”, „Klub još nije odlučio. Dobit ćete obavijest.”.
  **Povucite zahtjev** → **Povući zahtjev?** → **Povuci zahtjev** → „Povučeno”; pošalji ga ponovno za sljedeću točku.
- [ ] **Konzola, blagajnik** › Članarine › **Zahtjevi za rate**: zahtjev s imenom, brojem rata i porukom. Kartica člana › **Plaćanje na
  rate**: „… traži 2 rata, …” s **Podijeli po zahtjevu** i **Odbij**. Podijeli po zahtjevu → Broj rata, Prva rata, datumi i iznosi
  (zbroj mora biti točno iznos terećenja: inače „Rate zbrojene moraju dati točno iznos terećenja.”) → **Podijeli na rate** → pitanje
  → „Terećenje je podijeljeno na rate.”. Na kartici: terećenje otkazano „Podijeljeno na 2 rata”, a dvije rate sa svojim pozivom na
  broj i rokom; već plaćeno prešlo je na prvu ratu.
- [ ] **Aplikacija, roditelj**: obavijest da je klub odlučio; Plaćanje na rate › zahtjev „Odobreno”; u Članarinama i uplatama umjesto
  zaduženja dvije rate, svaka sa svojom Uplatnicom. Podsjetnik (Dužnici) dolazi samo za ratu kojoj je prošao rok.
- [ ] **Konzola**, kartica člana › **Otkaži u pretplatu** kod plaćenog (ili djelomično plaćenog) terećenja (ili rate) → razlog →
  „Otkazati terećenje u pretplatu?” → „Terećenje je otkazano; novac je pretplata člana.”; gore **Pretplata: …**. Rate podijeljenog
  terećenja otkazuju se zajedno.
- [ ] **Povrat pretplate** (kartica): Način **Gotovina**, iznos veći od pretplate → „Iznos mora biti veći od nule i najviše …”; manji →
  **Isplati gotovinom** → „Povrat isplaćen: isplatnica …”; u **Blagajni** izdatak **Povrat preplate članu** s tom isplatnicom. Način
  **Banka**, Primatelj i IBAN → **Pripremi nalog** → **Podaci za nalog** (s računa kluba, na račun, iznos, model HR99, opis) i barkod
  (PNG) za bankarstvo kluba; „Aplikacija nikad ne šalje novac…”. Kad uvezeš izvod s tom isplatom (isti iznos i IBAN), povrat je
  plaćen sam; inače na izlaznom retku izvoda **Povrat pretplate…** → **Poveži s povratom**.
- [ ] **Prijenos pretplate bratu ili sestri** (kartica): Komu (brat ili sestra s istim platiteljem), **Tko je pristao** (platitelj),
  **Kako** (Osobno · Telefonom · E-poštom · Porukom), Kada → **Prenesi pretplatu** → pitanje → „Pretplata je prenesena.”; kod oba
  člana redak prijenosa s „pristao/la …”. Članarine › **Pretplate**: svi s pretplatom, član koji je otišao s pretplatom na vrhu
  („otišao …”), povrati i prijenosi.
- [ ] **Aplikacija, blagajnik**, „Klub” › Grupe › član › Članarine › **Naplati gotovinu** › **Naplata za cijelu obitelj**: član i
  braća i sestre s istim platiteljem, njihova otvorena zaduženja kao prekidači, **Iznos** (npr. više od zbroja) → **Pretplata ide** →
  **Kome ide pretplata?** (Tko je uplatio kao u Naplati u gotovini) → dolje **Upiši uplatu · …** → gotovo: „Upisano …, potvrda br. …”
  (jedan broj), dolje **Gotovo · Podijeli potvrdu (PDF)**. U Blagajni
  je **jedan** unos; u Članarinama roditelja svako dijete ima svoju uplatu. Član bez brata ili sestre: „Nema braće ni sestara”.
- [ ] **Dva roditelja**: drugi roditelj u Članarinama i uplatama vidi što je otvoreno i plaćeno, ali ne zajedničku uplatnicu prvoga,
  ni njegov zahtjev za rate ni poruku, ni njegove kontakte. Potvrdu obiteljske gotovine otvara samo platitelj sve djece na njoj.
- [ ] Tajnik i trener: u konzoli i aplikaciji nema Zahtjeva za rate, Pretplata ni Naplate za cijelu obitelj; pratnja (baka) ne vidi
  Zajedničku uplatnicu.

### Zadatak 76 · Konzola za klubove na serveru: arhiva, upute za server, poveznica na stranici (23.12.2026.)

Aplikacija na mobitelu se **ne mijenja** (samo novi test). Novo je: na **web stranici** poveznica **Prijava za upravu kluba**, a
za server posebna arhiva konzole za klubove (`klub_…`) i upute kako adresu `klub.dev.naterenu.app` dodati na server
(`api/docs/RUNBOOK-environments.md` §4b). **Na serveru još ništa nije napravljeno**: to radiš ti, redom iz §4b (DNS, vhostovi,
certifikat, prvi deploy konzole za klubove, pa izdanje s API-jem, na kraju ažuriranje aplikacije preko zraka).

Na Macu (stranica: u `app/src/naTerenuWeb` `npm run dev` na `:5974`, ili gotov build `npm run build:code && npm run preview` na
`:4974`; konzola za klubove u `app/src/naTerenuSrv` `npm run dev:klub` na `:5975`, ili `npm run build:klub:code && npm run
preview:klub` na `:4976`):
- [ ] `http://localhost:5974/`: u zaglavlju desno, iza ostalih poveznica, uokvireno **Prijava za upravu kluba**; tap otvara
  `http://localhost:5975` (prijava konzole za klubove, **Na Terenu za klubove**).
- [ ] Na dnu stranice, stupac **Za klubove**: zadnji redak **Prijava za upravu kluba**, isto na `localhost:5975`.
- [ ] Gotov build stranice na `http://localhost:4974/`: obje poveznice vode na `http://localhost:4976` (gotov build konzole za
  klubove).
- [ ] **EN** (gore izbor **Jezik** › English, ili `?lang=en`): „Club board sign-in” na oba mjesta.
- [ ] Uski prozor (mobitel u pregledniku, ili prozor uži od 680 px): ☰ **Izbornik** stranice ima **Prijava za upravu kluba** kao
  zadnji redak, a tap otvara konzolu za klubove.
- [ ] Nigdje na stranici nema poveznice na administraciju (`admin.…`, `localhost:5973`).
- [ ] Konzola: u alatima preglednika (Elements) `<html … data-console="naterenu-console:klub">` na `:5975` i
  `data-console="naterenu-console:staff"` na `:5973`.

Na serveru (nakon §4b, `api/docs/RUNBOOK-environments.md`):
- [ ] `https://dev.naterenu.app`: **Prijava za upravu kluba** (zaglavlje i podnožje) otvara `https://klub.dev.naterenu.app`.
- [ ] `https://klub.dev.naterenu.app`: predsjednik kluba se prijavi i otvori se **Pregled**; `https://admin.dev.naterenu.app`:
  prijavi se naš administrator, a predsjednik koji se ondje prijavi dobije poveznicu na konzolu za klubove.
- [ ] Na mobitelu (Na Terenu Dev, **nakon** ažuriranja preko zraka sa zadatkom 75): Klub › Izbornik › **Otvori konzolu** otvara
  `https://klub.dev.naterenu.app`.

### Zadatak 75 · Konzola za klubove na svojoj adresi (23.12.2026.)

Uprava kluba (predsjednik, blagajnik, tajnik) od sada radi u **konzoli za klubove** (`klub.naterenu.app`, za dev
`klub.dev.naterenu.app`; na Macu `http://localhost:5975`, gotov build `:4976`), a **administracija** (`admin.naterenu.app`;
na Macu `:5973`, gotov build `:4973`) je samo za naš tim. To su dva builda iste konzole: u svakom su samo njegovi zasloni,
a adrese stranica ostaju iste (`/club/...`). Na serveru još ništa od toga nije (adresu klub na server stavljaš ti po
zadatku 76: `api/docs/RUNBOOK-environments.md` §4b).
U aplikaciji se mijenjaju samo **Otvori konzolu** (sada otvara konzolu za klubove) i ime konzole u popisu uređaja; to je
JavaScript, pa može ići kao ažuriranje preko zraka (otisak `development` je isti prije i poslije).

Na Macu (API radi, §3; u `app/src/naTerenuSrv` u dva terminala `npm run dev:klub` i `npm run dev`, ili gotovi buildovi
`npm run build:klub:code && npm run preview:klub` i `npm run build:code && npm run preview`):
- [ ] `http://localhost:5975/login`: naslov **Na Terenu za klubove**, ispod „Konzola za upravu kluba: predsjednik, blagajnik
  i tajnik.”; kartica preglednika piše **Na Terenu za klubove**. Na **EN** „Na Terenu for clubs”.
- [ ] `http://localhost:5973/login`: naslov **Na Terenu · administracija**, „Administracija Na Terenu: samo za naš tim.”, a
  ispod tipke **Prijavi se** „Vodite klub? Uprava kluba prijavljuje se u konzolu za klubove:” s poveznicom na `localhost:5975`.
- [ ] **Konzola za klubove, `predsjednik@`**: otvori se **Pregled**; gore lijevo **Na Terenu za klubove**, u izborniku samo
  izbornik kluba (nema Klubova, Korisnika ni Sustava), gore izbor kluba.
- [ ] **Konzola za klubove, `blagajnik@`**: izbornik › **Članarine** i **Blagajna** otvaraju se (`/club/fees`, `/club/treasury`).
- [ ] **Konzola za klubove, `trener1@`**: stranica **Konzola je za upravu kluba** (sve je u aplikaciji), kao dosad.
- [ ] **Konzola za klubove, `admin@`** (nije u upravi nijednog kluba): prijava odbijena, „Ovo je konzola za klubove, a vaš
  račun nije u upravi nijednog kluba. Administracija Na Terenu ima svoju adresu:” s poveznicom na `localhost:5973`.
- [ ] **Konzola za klubove, `mama.horvat@`**: prijava odbijena kao dosad („Ova konzola je za upravu kluba …”).
- [ ] **Administracija, `predsjednik@`** (i `blagajnik@`, `tajnik@`): prijava odbijena, žuta poruka „Ova adresa je samo za tim
  Na Terenu. Uprava kluba (predsjednik, blagajnik, tajnik) prijavljuje se u konzolu za klubove:” s poveznicom na `localhost:5975`.
  Na mobitelu u **Profil › Više › Prijavljeni uređaji** te odbijene prijave nema (sesija je odmah odjavljena).
- [ ] **Administracija, `trener1@`**: odbijena s riječima stranice „Konzola je za upravu kluba”.
- [ ] **Administracija, `admin@`**: **Klubovi**, gore lijevo **Na Terenu · administracija**, nema izbornika kluba. Klubovi ›
  NK Primjer › **Pregled za podršku** (samo čitanje) otvara se i zapisan je u reviziji.
- [ ] **Stara adresa**: prijavljen kao `tajnik@` u konzoli za klubove, otvori `http://localhost:5973/club/members?q=Horvat`:
  preglednik sam prijeđe na `http://localhost:5975/club/members?q=Horvat` (Članovi s pretragom „Horvat”).
- [ ] **Prijava od prije** (predsjednik je bio prijavljen u administraciji prije ove promjene): kod idućeg otvaranja
  administracija ga odjavi, „Ova adresa je samo za tim Na Terenu, pa ste odjavljeni.”, s poveznicom na konzolu za klubove.

Na mobitelu (Code build; na Macu radi `npm run dev:klub:lan`):
- [ ] `predsjednik@`, način **Klub** › **Izbornik** › **Otvori konzolu ↗**: otvori se konzola za klubove (`<IP Maca>:5975`),
  ne administracija. Na Na Terenu Dev (nakon deploya, zadatak 76) `https://klub.dev.naterenu.app`.
- [ ] Prijavi se u konzolu za klubove, pa na mobitelu **Izbornik › Postavke › Profil › Više › Prijavljeni uređaji**: konzola je
  u popisu s opisom preglednika, kao dosad; samo prijava konzole bez opisa uređaja sada se zove **Konzola** (dosad
  „Administratorska konzola”; EN „Console”).

### Nova ikona: teren s četiri sporta (22.12.2026., bez zadatka; verzija 0.0.2)

Ikona aplikacije je jedan teren s četiri sporta (dosad „NT” na zelenom): gore lijevo nogomet na travi (šesnaesterac), gore
desno tenis na zemlji, dolje lijevo košarka na parketu (reket i linija za tricu), dolje desno bazen sa stazama; sve spajaju
bijeli križ, okvir i središnji krug. Ikona i početni ekran su u nativnom dijelu aplikacije: stižu samo s **novim buildom**,
ovdje s verzijom **0.0.2** (zato tereni i turniri nisu otišli kao ažuriranje 0.0.1 preko zraka). Ikona weba i konzole u
kartici preglednika je isti teren i stiže s idućim deployem.

- [ ] **Na Macu**: `cd ~/_mycode/naTerenu/app && bash bin/GenerateIcons.sh --dry-run` napiše `icon.png` … `favicon.ico` i mapu
  s njima; `icon.png` u njoj je teren s četiri sporta na zelenoj podlozi.
- [ ] **Na mobitelu, novi build** (kabel ili TestFlight): na početnom zaslonu ikona je teren u četiri boje (zelena, narančasta,
  boja drva, plava) s bijelim križem i krugom u sredini.
- [ ] Pri pokretanju aplikacije bijeli ekran pokazuje ikonu, a ispod nje cijeli natpis **Na Terenu** (dosad samo „Na Te”).
- [ ] **U pregledniku** (nakon deploya): kartica `naterenu.app`, konzole i web aplikacije ima malu ikonu u četiri boje s bijelim
  križem i krugom.

### Zadatak 74 · Turniri (22.12.2026.)

Turnir kluba za sportove s reketom: discipline (singl ili parovi), prijave s kotizacijom na računu člana, ždrijeb (kup sustav s
nositeljima i slobodnim prolazima, svatko sa svakim, grupe pa kup sustav), raspored mečeva po terenima i rezultati kao na
rang-listi. **Imena u ždrijebu vide samo članovi kluba u aplikaciji, nikad na webu.** Baza ide na verziju 26: prije provjere
`ORDERTODO.md` › 65, točka 1 (transformacija, pa procedure). Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build
ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola: `npm run dev` (§2). Treba ti teniski klub iz
zadataka 69 i 70 (sekcija Tenis, dva terena s radnim vremenom), barem četiri odrasla člana s računom (npr. A, B, C i D), roditelj
(puni skrbnik) djeteta člana i, za probu, pratnja (npr. baka) istog djeteta.

- [ ] **Konzola, predsjednik ili tajnik**, izbornik **Turniri** › **Novi turnir**: Naziv „Zimski turnir”, Sport Tenis, Prvi dan i Zadnji
  dan (subota i nedjelja), Meč na terenu 90 → **Spremi** → „Spremljeno: Zimski turnir.” i red u tablici (stanje „nacrt”). Zadnji dan
  prije prvoga → „Zadnji dan nije prije prvoga, a turnir traje najviše 31 dan.”.
- [ ] U turniru **Nova disciplina**: „Muški singl”, Vrsta pojedinačno, Sustav kup sustav, Najviše prijava 16, Rok prijave (petak prije
  turnira), Kotizacija 10 → Spremi. Druga: „Parovi”, Vrsta parovi, bez kotizacije. Treća: „Juniori do 12”, Rođeni od (1.1. prije 12
  godina). → **Objavi turnir** → „Objaviti Zimski turnir?” → potvrdi → „Turnir Zimski turnir je objavljen.”.
- [ ] **Član A**, „Moje” › Izbornik › **Turniri** (redak „Prijave, ždrijeb, moj sljedeći meč, rezultati”) → Zimski turnir → Muški singl
  → **Prijavi se** (dolje) → **Poslati prijavu?** s „A u disciplini Muški singl.” i „Kotizacija 10,00 € ide na račun člana; uplatnica
  stiže kao i za članarinu.” → **Prijavi** → pod **Prijavljeni** je A. U Članarinama A-a je kotizacija (uplatnica kad klub ima bankovni račun). Članovi B, C i D
  isto.
- [ ] **Povuci prijavu** (član, dok su prijave otvorene): „Povući prijavu?” → kotizacija se poništava. Prijavi se ponovno.
- [ ] **Roditelj**: Juniori do 12 → Prijavi se → **Koga prijavljujete?** → dijete → Prijavi. Odrasli član u Juniorima do 12 ne vidi
  Prijavi se. **Pratnja** (baka) u Turnirima ne može prijaviti dijete.
- [ ] **Parovi, član A**: Prijavi se → **Tko je partner?** (i „Partner potvrđuje prijavu u aplikaciji. …”) → B → Prijavi. Prijava je
  „čeka partnera”. **Član B** dobiva obavijest i push „A vas zove u par: Parovi (Zimski turnir). Potvrdite ili odbijte u Turnirima.”;
  u Turnirima pod **Čeka vas** „Igrate li u paru: A?” → **Igram u paru** → A dobiva „B igra u paru s vama …”. Na drugom paru **Ne
  mogu** → „partner ne može”, prijava nije upisana.
- [ ] **Konzola**, disciplina Muški singl: **Dodaj prijavu** › „ili gost (ime i prezime)” „Ivo Gost” → Dodaj prijavu → u prijavama je
  „gost (bez računa)”, bez kotizacije. Još jedna prijava (6 ukupno) → stupac Nositelj: A 1, B 2 → **Spremi nositelje** →
  „Nositelja: 2.”. Nositelj 4 bez 3 → „Nositelji su 1, 2, 3 … redom, svaki jednom.”. (Ili **Uzmi s rang-liste**: Rang-lista, Koliko.)
- [ ] **Zatvori prijave** → **Ždrijeb** → „Napraviti ždrijeb za Muški singl?” → „Ždrijeb 1 je gotov (slučajni broj …).”. U tablici mečeva
  1. kolo (ždrijeb za 8): A i B imaju **slobodan prolaz**, ostala dva meča su između ostalih četiriju. **Novi ždrijeb** radi dok nijedan
  meč nema rezultat. **PDF ždrijeba** otvara ždrijeb za oglasnu ploču.
- [ ] **Aplikacija, član** (bilo koji član kluba): Turniri › Muški singl › **Ždrijeb**: popis po kolima „1. kolo” (ili Četvrtfinale),
  „Polufinale”, „Finale”; kod A-a „slobodan prolaz u sljedeće kolo”, protivnik koji se još ne zna je „(čeka)”. Na webu kluba
  (stranica kluba) turnira i imena nema.
- [ ] **Raspored, konzola**: meč 1. kola › **Raspored** → Teren 1, subota, 09:00 → **Spremi termin** → „Termin spremljen: …”; drugi meč
  na Teren 2 u 09:00. U **Raspored mečeva** (Dan: subota) su oba; u „Klubu” › Tereni u subotu od 9 do 10:30 teren drži blokada
  „Turnir: Muški singl”. Meč s kvačicom „ne prije …” (npr. 10:30) → u rasporedu „ne prije 10:30”. **PDF rasporeda** za taj dan.
- [ ] **Teren zauzet**: član rezervira Teren 1 za nedjelju 10:00; u konzoli meč na Teren 1 u nedjelju 10:00 → „Na terenu su
  rezervacije članova: 1.” → **Otkaži rezervacije (1) i stavi meč** → rezervacija je otkazana (član dobiva obavijest, naknada se ne
  naplaćuje), meč je u rasporedu. Teren zauzet terminom kluba ili privatnim satom → odbijeno, bez nuđenja.
- [ ] **Igrači dobivaju obavijest i push** „Vaš meč (Muški singl): C – D, 2.1. 09:00, Teren 1.”; tap otvara **Meč turnira** (Disciplina,
  Kolo, Prva strana, Druga strana, Teren i vrijeme).
- [ ] **Početna na dan meča** (igrač, ili roditelj djeteta koje igra): pločica **Meč danas** s vremenom i terenom; tap otvara meč.
  Dan prije i dan poslije pločice nema.
- [ ] **Rezultat, igrač C**: Meč turnira › **Upiši rezultat** → **Kako je završilo?** Odigran meč → **Rezultat po setovima** („Prvi broj:
  C · drugi: D”) „6:4 6:3” → Dalje → **Spremiti rezultat?** („Druga strana potvrđuje u 48 sati; bez odgovora rezultat je potvrđen i
  pobjednik ide dalje.”) → **Spremi**. **Igrač D** dobiva „Rezultat za potvrdu (Muški singl): C – D 6:4 6:3. Potvrdite ili osporite u 48
  sati.” → **Potvrđujem** → u ždrijebu C ide u sljedeće kolo, na mjesto „(čeka)”. Kad su oba meča 1. kola potvrđena, polufinala imaju
  oba igrača (A protiv pobjednika, B protiv pobjednika).
- [ ] **Spor**: na drugom meču druga strana **Ne slažem se** → **S čim se ne slažete?** → Pošalji → predsjednik i tajnik dobiju
  obavijest; nitko ne ide dalje. U konzoli meč „osporen” → **Potvrdi** (vrijedi kako je upisan) ili **Upiši točan**.
- [ ] **„Klub” › Izbornik › Turniri** (trener, predsjednik, tajnik): **Raspored za …** po terenima (Teren 1, Teren 2, Bez terena), **Dan**
  → **Koji dan?**; meč → **Upiši rezultat** → „Rezultat s terena vrijedi odmah i pobjednik ide dalje.” → Spremi → pobjednik je odmah u
  sljedećem kolu, bez potvrde.
- [ ] **Grupe** (nova disciplina „Grupe pa kup”, Sustav grupe pa kup sustav, 2 grupe, prolazi 1, 6 prijava): Ždrijeb → u aplikaciji
  „Grupa A”, „Grupa B” s tablicom (pobjede, pa setovi, pa gemovi). Kad su svi mečevi grupa odigrani, u konzoli **Ždrijeb završnice** →
  finale između pobjednika grupa A i B. Prije toga: „Završnica se radi kad su odigrani svi mečevi u grupama.”.
- [ ] **Povlačenje u konzoli**: prijava › **Povuci** s razlogom; poslije zatvaranja prijava kotizacija ostaje dok ne označiš **Vrati
  kotizaciju**. **Otkaži disciplinu** / **Otkaži turnir**: kotizacije se vraćaju, tereni oslobađaju, prijavljeni dobivaju obavijest.
- [ ] Klub bez sporta s reketom (NK Primjer): u Izborniku nema Turnira ni u „Moje” ni u „Klubu”, u konzoli ih nema u izborniku.
- [ ] U pregledniku (`http://<IP Maca>:8095`, širina mobitela i laptopa): isto; Esc vraća korak natrag.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Turniri, Meč turnira i Turniri u „Klubu” – jedno pitanje po stranici, glavna radnja velika
  i dolje.

### Zadatak 73 · Rang-lista i izazovi (22.12.2026.)

Rang-lista kluba (samo singl): igrači izazivaju one iznad sebe, a rezultat pomiče poredak po jednom pravilu – **izazivač koji
pobijedi preuzima mjesto izazvanog, a svi između pomiču se za jedno mjesto dolje**. **Izazov nema razgovora.** Baza ide na verziju
25: prije provjere `ORDERTODO.md` › 64, točka 1 (transformacija, pa procedure). Aplikacija se mijenja samo u JavaScriptu (otisak je
isti, novi build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola: `npm run dev` (§2). Treba ti teniski klub iz
zadataka 69 i 70 (sekcija Tenis, teren s radnim vremenom), dva odrasla člana s računom (npr. A i B), roditelj (puni skrbnik)
djeteta člana i, za probu, pratnja (npr. baka) istog djeteta.

- [ ] **Konzola, predsjednik ili tajnik**, izbornik **Rang-liste** › **Nova rang-lista**: Naziv „Muški singl”, Sport Tenis, Tko se može
  pridružiti **Svi članovi sekcije**; pravila su već upisana (3 mjesta gore, 7 dana za odgovor, 14 za igru, 7 dana zaštite, pad 0 =
  isključeno), Izazov bez odgovora **poraz izazvanoga**, Stanje otvorena → **Spremi** → „Spremljeno: Muški singl.” i red u tablici.
  Naziv od jednog slova → Spremi ne radi i piše „Naziv ima od 2 do 60 znakova.”.
- [ ] Isto u aplikaciji: **„Klub” › Izbornik › Rang-liste** › **Nova rang-lista** → **Naziv rang-liste** → **Koji sport?** → **Tko se
  može pridružiti?** (Odabrane grupe → **Koje grupe?**) → sažetak, svako pravilo je redak koji otvara svoju stranicu → **Spremi**.
  Trener vidi Rang-liste, ali nema Nova rang-lista.
- [ ] **Član A**, „Moje” › Izbornik › **Rang-lista** › Muški singl › **Pridruži se** (dolje) → pitanje „Prijaviti … na rang-listu?” i
  jasno ispod: „Na rang-listi se vide ime, mjesto i rezultati. Vide ih članovi kluba na ovoj rang-listi.” i „Novi igrač dolazi na
  dno: 1. mjesto.” → **Pridruži se** → gore krupno „1. mjesto”. **Član B** isto → „2. mjesto” (novi igrač ide na dno).
- [ ] **Roditelj**: Pridruži se → **Koga prijavljujete?** → dijete → dijete je na dnu. **Pratnja** (baka) u Rang-listi ne vidi
  rang-listu tog kluba i ne može prijaviti dijete.
- [ ] **Izazov, član B**: gore „2. mjesto”, ispod **Koga možete izazvati**: A „Može se izazvati” → **Izazovi** → „Izazvati A (1. mjesto)?”
  i „A dobiva obavijest i odgovara do …” → **Izazovi**. Pod **Moji izazovi**: „Čeka odgovor do …”. Igrač ispod B-a se ne nudi.
- [ ] **Član A** dobiva obavijest i push „Izazov (Muški singl): B (2.) izaziva A (1.). Odgovor do …”; tap otvara **Izazov**. Dolje
  **Prihvaćam · Odbijam**. (Za dijete obavijest dobiju oba roditelja, pratnja ne.)
- [ ] **Prihvaćam** → **Kada možete igrati?** → Termin 1 (dan i sat) → **Dodaj termin** → Termin 2 → **Pošalji**. Termin u prošlosti
  ili poslije roka: „Termini moraju biti u budućnosti, različiti i u roku za igru.”. B dobije obavijest „Izazov prihvaćen …”.
  (**Odbijam** pita „Odbiti izazov?” i kaže „Odbijeni izazov računa se kao poraz: B preuzima vaše mjesto.” – probaj na drugom paru.)
- [ ] **Član B**, izazov: **Odaberite termin** → **Koji termin?** → prvi → **Rezerviraj teren** → otvara se rezervacija terena s danom
  i s A kao igračem („Oba igrača već su upisana”) → teren i sat → **Rezerviraj** → „Rezervacija je povezana s izazovom.”. Na izazovu
  su Termin i Teren. U **Porukama** nije nastao nikakav novi razgovor.
- [ ] **Upiši rezultat** → **Kako je završilo?** **Odigran meč** → **Rezultat po setovima** („Prvi broj: B · drugi: A”) „6:4 6:3” →
  **Dalje** → **Spremiti rezultat?** („Protivnik potvrđuje u 48 sati; bez odgovora rezultat je potvrđen.”) → **Spremi**. „6:5 6:3”
  → „To nije teniski rezultat (npr. 6:4 6:3).”; „6:4 3:6 10:8” (super tie-break) prolazi. B sam ne može potvrditi.
- [ ] **Član A** dobiva „Rezultat za potvrdu (Muški singl): B – A 6:4 6:3. Potvrdite ili osporite u 48 sati.” → izazov → **Potvrđujem**
  → B je 1., A 2.; na Rang-listi **Pomaci** (Više) pišu tko je s kojeg mjesta otišao kamo i zbog kojeg izazova. S tri igrača: kad 3.
  pobijedi 1., on je 1., a 1. i 2. idu jedno mjesto dolje.
- [ ] **Spor** (novi izazov, rezultat upisan): druga strana **Ne slažem se** → **S čim se ne slažete?** razlog (barem 3 znaka) →
  **Pošalji**. Predsjednik i tajnik dobiju „Spor oko rezultata”; nitko se ne pomiče. **„Klub” › Rang-liste › Sporovi za odluku** →
  izazov → **Odluči** → **Odluka o sporu**: Rezultat stoji · Ispravljeni rezultat · Poništi meč → **Obrazloženje odluke** → **Spremi**;
  oba igrača dobiju obavijest „Odluka o meču”. Isto u konzoli: Rang-liste › **Sporovi za odluku** › **Odluči**.
- [ ] **Pomakni ručno** (predsjednik ili tajnik): u aplikaciji Rang-lista › igrač › **Pomakni ručno** → **Na koje mjesto: …?** → **Dalje**
  → **Zašto?** → „Pomakni na N. mjesto”; u konzoli Rang-liste › naziv rang-liste › **Poredak** › **Pomakni ručno** (Na mjesto, Razlog)
  → „… je sada N.”. Bez razloga ne ide. U **Pomacima** je „ručni pomak” s razlogom i imenom, a u konzoli u zapisu radnji.
- [ ] **Napusti rang-listu** (igrač): pitanje „Odjaviti … s rang-liste?” → **Odjavi** → igrači ispod idu gore za jedno mjesto, rezultati
  ostaju.
- [ ] **Rokovi** (dnevni korak u 07:00, sam od sebe): izazov bez odgovora poslije roka je „Istekao bez odgovora” (uz pravilo
  „Poraz” izazivač preuzima mjesto), prihvaćeni bez rezultata poslije roka za igru „Nije odigran u roku”, rezultat bez potvrde 48
  sati je potvrđen; zadnji dan za odgovor (izazvanom) i dva dana prije roka za igru (obojici) stiže obavijest „Rok izazova”.
- [ ] U pregledniku (`http://<IP Maca>:8095`, širina mobitela i laptopa): isto; Esc vraća korak natrag.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Rang-lista, izazov i Rang-liste u „Klubu” – jedno pitanje po stranici, glavna radnja velika
  tipka na dnu, pitanja na stranici (nema sistemskih upozorenja).

### Zadatak 72 · Privatni sati (21.12.2026.)

Trener i 1–4 igrača na terenu, sat po sat ili iz **paketa**. Trener kojeg predsjednik ili tajnik označi **Daje privatne sate**
otvara slobodne termine (jednom ili svaki tjedan, na terenu ili bez njega: **termin na terenu drži teren**), član ih rezervira u
aplikaciji, cijena ide na račun člana kao u zadatku 71, a trener označi **Održan** ili **Nije došao**. Baza ide na verziju 24: prije
provjere `ORDERTODO.md` › 63, točka 1 (transformacija, pa procedure). Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi
build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola: `npm run dev` (§2). Treba ti teniski klub iz
zadatka 70 (teren, npr. „Teren 3”, s radnim vremenom), trener s računom, roditelj (puni skrbnik) djeteta člana i, za probu,
pratnja (npr. baka) istog djeteta.

- [ ] **Konzola, predsjednik ili tajnik**, izbornik **Privatni sati** › **Treneri**: kod trenera **Uključi** → „… sada daje
  privatne sate.”, stupac Daje privatne sate „Da”. Stupac **Maloljetni igrači** je „Ne” dok klub nema trenerovo uvjerenje o
  nekažnjavanju (blagajnik taj stupac ne vidi).
- [ ] **Vrste sati i paketi** › **Nova vrsta sata**: Naziv „Privatni sat 60 min”, Čija: trener, Trajanje 60 min, Igrača najviše 1,
  Cijena po igraču 25 → **+ Dodaj paket**: 5 sati za 110 €, vrijedi 10 tjedana → **Spremi** → red „5 sati · 110,00 € · 10 tj.”.
  Cijena 2000 → Spremi ne radi i piše „Cijena mora biti od 0 do 1.000,00 €.”.
- [ ] **Aplikacija, trener**, „Klub” › Izbornik › **Privatni sati**: gore krupno „Sati s maloljetnicima čekaju” i ispod zašto (nema
  uvjerenja); **Ovaj mjesec**; **Moji termini (4 tjedna)** prazno; **Vrste sati** s „Privatni sat 60 min”.
- [ ] **Otvori termine** (dolje): **Koji dan?** (sljedeći utorak) → **Od kada?** 17:00 → **Do kada?** 18:00 → **Koliko traje jedan sat?**
  60 min → **Na kojem terenu?** Teren 3 → **Ponavlja se?** **Svaki tjedan** → **Do kada se ponavlja?** (za četiri tjedna) → sažetak
  „Otvara se termina: 5” → **Otvori** → „Otvoreno termina: 5.”. U Mojim terminima pet utoraka 17:00–18:00 · Teren 3, „slobodan”.
- [ ] **Termin drži teren**: drugi član, „Moje” › **Rezerviraj teren** za taj utorak: Teren 3 u 17:00 se ne nudi; u konzoli
  **Rezervacije** › Dan pokazuje „Privatni sat” na Terenu 3. Drugi otvori termine trenera preko tog vremena → „Taj se termin
  preklapa s drugim slobodnim terminom istog trenera.”.
- [ ] **Roditelj** prije uvjerenja: „Moje” › Izbornik › **Privatni sati** › **Rezerviraj sat** → Za koga? dijete → piše „Rezervacija
  sata za maloljetnika kod ovog trenera trenutno nije moguća: javite se klubu.” (bez razloga).
- [ ] **Konzola, predsjednik**: Uprava › **Posebna uvjerenja** › trenerovo uvjerenje „Nije pronađeno” (lozinka) → Privatni sati ›
  Treneri: Maloljetni igrači „Da”. U aplikaciji trener sada ima „Smijete voditi sate s maloljetnicima”.
- [ ] **Roditelj**: **Privatni sati** › **Rezerviraj sat** → (**Kod koga?** i **Koji sat?** samo ako ima više izbora) → **Za koga?**
  dijete → **Kada?** „Utorak … · 17:00–18:00”, Teren 3 → **Kako plaćate?** **Kupite paket 5 × Privatni sat 60 min** (ili **Jedan
  sat** 25,00 €) → sažetak: red **Plaćanje** s „Iz paketa, ostalo 4 …” odnosno cijenom → **Rezerviraj sat** → „Iz paketa, ostalo 4.”
  i „Trener je obaviješten, sat je u Rasporedu.” → **Otvori sat**.
- [ ] **Pratnja** (baka) u Privatnim satima nema tog djeteta u **Za koga?**, a sat ne vidi ni u Rasporedu.
- [ ] **Trener** dobiva obavijest (i push) „Rezerviran privatni sat”; tap otvara sat. Sat je u **Rasporedu** trenera i roditelja
  (red 🧑‍🏫 „Privatni sat 60 min · 17:00–18:00”), i kod drugog roditelja djeteta.
- [ ] **Roditelj**, Izbornik › **Članarine i uplate**: zaduženje „Paket 5 × Privatni sat 60 min”, 110,00 €, s uplatnicom (poziv
  na broj HR01 …). U Privatnim satima **Moji paketi**: „paket: ostalo 4 · vrijedi do …”.
- [ ] **Otkaži sat** (roditelj, više od 24 h prije): **Otkazati sat?** „Trener će dobiti obavijest.” → **Otkaži sat** → „Sat je
  otkazan.”, paket opet „ostalo 5”. Unutar roka tipke nema (piše „Rok za otkazivanje je prošao. Javite se klubu:” s kontaktom).
  Rezerviraj ponovno. **Trener** može otkazati uvijek: traži **Razlog (obavezno)**, pa pitanje s „Igrači i njihovi roditelji dobit
  će obavijest s razlogom.”; roditelj dobije „Privatni sat otkazan”.
- [ ] **Kad sat počne**, trener otvara sat (Raspored ili Privatni sati): kod igrača **✓ Održan · ✗ Nije došao** i 🩺 stanje
  liječničke svjedodžbe (taj pogled je u Evidenciji uvida, „privatni sat”). Tap **✓ Održan** → „održan”; isti tap još jednom
  poništava. Prije početka sata tipki nema.
- [ ] Na stranici sata trener ima samo **Poruka igraču i roditeljima**: otvara razgovor igrača s roditeljima (nema privatnog
  razgovora s djetetom).
- [ ] **Konzola**, Privatni sati › **Sati trenera** (ovaj mjesec): trener „Održani 1”, „Sati (h) 1,00” → **Preuzmi CSV** (datoteka
  sati-trenera-…csv). **Satovi**: sat s igračem „održan · iz paketa”. **Kupljeni paketi**: paket „1 od 5”; **Otkaži paket** se nudi
  samo dok nijedan sat nije iskorišten (predsjednik, blagajnik).
- [ ] U pregledniku (`http://<IP Maca>:8095`, širina mobitela i laptopa): isto; Esc vraća korak natrag.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Privatni sati, hod rezervacije, stranica sata i trenerovi termini — jedno pitanje po
  stranici, tipke na dnu pod palcem, nigdje sistemski upitnik.

### Zadatak 71 · Cijene terena na računu člana (21.12.2026.)

Rezervacija terena može imati **cijenu**: klub upiše cjenik (članovi, gosti, rasvjeta), a cijena rezervacije ide **na račun člana
u klubu** i plaća se uplatnicom (HUB-3A, poziv na broj) ili u gotovini, kao članarina. Kartičnog plaćanja nema. Bez ijednog pravila
cijene sve je besplatno, kao u zadatku 70. Baza ide na verziju 23: prije provjere `ORDERTODO.md` › 62, točka 1 (transformacija, pa
procedure). Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build ne treba); API i konzola moraju biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola: `npm run dev` (§2). Treba ti teniski klub iz
zadatka 70 (teren s radnim vremenom), s **bankovnim računom** (Postavke kluba › Žiro računi; bez njega zaduženje nastaje, ali
uplatnice nema) i u statusu aktivan; član s računom (ili roditelj djeteta člana) i blagajnik ili predsjednik.

- [ ] **Konzola, blagajnik** (ili predsjednik), **Tereni** › dolje **Cijene terena**: iznad tablice obavijest o fiskalizaciji (ako je
  klub ima u poreznom profilu). **Dodaj cijenu**: Naziv „Dan”, Teren: svi tereni, Dani: pon–ned, Vrijeme 07:00 do 18:00, Član / h
  0, Gost / h 12 → **Spremi** → „Cijena je spremljena.”, red u tablici. Druga: „Večer”, 18:00 do 24:00, Član / h 8, Gost / h 12,
  Rasvjeta / h 2 → spremljeno. Treća koja se preklapa s „Dan” (npr. svi dani, 10:00 do 12:00) → odbijeno: „Ta cijena preklapa se s pravilom
  „Dan”: …”. Tajnik i trener cijene ne vide.
- [ ] Ispod **Naplata terena**: Naplata „Zaduženje za svaku rezervaciju”, Rok plaćanja 8, Kasno otkazivanje „cijela cijena”,
  Naknada za nedolazak 5, Bez novih rezervacija iznad duga 0 → **Spremi** → „Naplata je spremljena.” i rečenice ispod (npr.
  „Svaka rezervacija odmah postaje zaduženje s rokom od 8 dana.”).
- [ ] **Aplikacija, član ili roditelj**, „Moje” › Izbornik › **Rezerviraj teren**: sutra **19:00** na terenu sa svjetlima, 1 h, u
  **Tko još igra?** dodaj gosta → sažetak ima red **Cijena** „12,00 €” s „cijena za goste” i **Plaćanje** „na račun člana, uplatnica
  odmah, rok 8 dana”; u **Obračun** piše dio po dio. **Rezerviraj** → „Rezervirano” i „Cijena 12,00 € je na vašem računu u klubu;
  uplatnica je u Članarinama i uplatama.”. Bez gosta, iza 18:00, cijena je **10,00 €** (8 + 2 rasvjeta); prije 18:00 **Besplatno**.
- [ ] **Izbornik › Članarine i uplate**: kod tog člana novo zaduženje s nazivom terena i termina (npr. „Teren 1, 22.12. 19:00-20:00”),
  12,00 €, rok za 8 dana; tap otvara **Uplatnicu** s pozivom na broj (HR01 …) i barkodom. Stranica rezervacije (Raspored › tap) ima
  **Terećenje** sa stanjem „otvoreno”.
- [ ] **Otkaži rezervaciju** više od roka unaprijed (24 h, ili koliko klub ima): otkazano, a zaduženje u Članarinama i uplatama je
  **otkazano** (ništa se ne plaća). Unutar roka član tipku nema (kontakt kluba, kao u zadatku 70).
- [ ] **Aplikacija, uprava**, „Klub” › Izbornik › **Tereni**: tap na rezervaciju s cijenom koja počinje za manje od roka → **Otkaži
  rezervaciju** → razlog → pitanje **Otkazati kasno?** s „po pravilu kluba član plaća 12,00 €” i tri tipke **Odustani · Otkaži bez
  naplate · Otkaži, član plaća 12,00 €**. „Otkaži, član plaća” → zaduženje ostaje (na stranici rezervacije **Kasno otkazano**, „po
  pravilu kluba ostaje 12,00 €”); „Otkaži bez naplate” → zaduženje je otkazano.
- [ ] Rezervacija koja je počela: uprava na njezinoj stranici ima **Nije došao** → **Nitko nije došao?** s „…član dobiva i naknadu za
  nedolazak od 5,00 € kao posebno terećenje.” → potvrdi → na stranici „Nije došao”, „Član plaća naknadu 5,00 €”, a u Članarinama i
  uplatama člana novo zaduženje „Nedolazak: …”. **Poništi oznaku „nije došao”** briše oznaku i otkazuje naknadu. Prije početka
  termina tipke nema; član je nikad nema.
- [ ] **Plaćanje izvodom**: blagajnik u konzoli uveze izvod (**Izvadci i uplate**) s uplatom 12,00 € i pozivom na broj tog zaduženja →
  zaduženje je **plaćeno** bez klika; na stranici rezervacije Terećenje „plaćeno”; u Blagajni je primitak vrste **Najam terena**.
- [ ] **Gotovina**: „Klub” › Grupe › član › Članarine › **Naplati gotovinu** (ili konzola › kartica člana): zaduženje za teren je među
  otvorenima sa svojim nazivom → Upiši uplatu → plaćeno, potvrda kao za članarinu. Gost koji plaća gotovinom: rezervaciju upiše član
  koji ga je doveo, pa se zaduženje tog člana naplati u gotovini.
- [ ] **Mjesečna naplata**: u konzoli Naplata terena › Naplata „Jedno zaduženje mjesečno” → spremi. Nova rezervacija u aplikaciji kaže
  „Cijena … zbrojit će se s ostalim rezervacijama u mjesecu u jedno terećenje.”, a u Članarinama i uplatama nema zasebnog zaduženja.
  Konzola › Tereni › **Obračun terena** pokazuje člana, mjesec, „rezervacija: 1 · 1 h” i „mjesec još traje”; završeni mjesec je
  „spremno” i **Obračunaj terene** napravi jedno zaduženje po članu („Tereni, prosinac 2026: 2 h”) s uplatnicom; drugi put „Nema
  završenog mjeseca za obračun.”. Sam se obračun radi dnevnim korakom od dana obračuna članarina.
- [ ] **Zaustavljanje zbog duga** (neobavezno): Naplata terena › Bez novih rezervacija iznad duga 10 → spremi. Član s dospjelim
  neplaćenim zaduženjem većim od 10 € u Rezerviraj teren dobije „Rezervacija nije moguća: dug u kašnjenju je …, a klub dopušta
  najviše 10,00 €. Podmirite dug (Članarine i uplate) ili se javite klubu.” i ne može rezervirati; uprava za njega i dalje može.
  Vrati na 0 (isključeno).
- [ ] **Konzola › Rezervacije**: stupac **Cijena** („besplatno”, iznos, „gost”, „duguje …”, „kasno otkazano”, „nije došao” i stanje
  zaduženja). **Tereni › Zaduženja za terene**: zadnja zaduženja s „Za što”, iznosom, rokom, pozivom na broj i stanjem.
- [ ] Nogometni klub i teniski klub bez ijedne cijene: nigdje nema cijene ni zaduženja za terene; rezervacija je besplatna kao prije.

### Zadatak 70 · Tereni i rezervacije (21.12.2026.)

Klub sa sportom s reketom (tenis, padel, …) dobiva **Terene** i **Rezervacije**: članovi rezerviraju teren u aplikaciji (još bez
plaćanja: cijene su zadatak 71). Nogometni klub od toga ne vidi ništa. Baza ide na verziju 22: prije provjere `ORDERTODO.md` › 61,
točka 1 (transformacija, pa procedure). Aplikacija se mijenja samo u JavaScriptu (otisak je isti, novi build ne treba); API mora
biti novi.

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola: `npm run dev` (§2). Treba ti teniski klub s
terenom: u svojoj bazi daj testnom klubu sekciju Tenis (Postavke kluba › Sportovi › Dodaj sport › Tenis), pa u konzoli
**Tereni** dodaj teren i u **Radno vrijeme** razdoblje (bez razdoblja je svaki teren zatvoren). Član s računom (ili roditelj
djeteta člana) i trener iz tog kluba. (Ili demo TK Primjer na probnoj bazi: `ORDERTODO.md` › 61, točka 2.)

- [ ] **Konzola, predsjednik** (ili tajnik): u izborniku su **Tereni** i **Rezervacije**. Tereni › **Dodaj teren**: naziv, podloga
  (zemlja, tvrda, trava, umjetna trava, tepih, ostalo), dvorana, svjetla, može se rezervirati, za koje sekcije → spremljeno u
  tablici. **Radno vrijeme**: razdoblje „Zima” za sve terene, od–do, za svaki dan u tjednu otvoreno od–do → u popisu razdoblja
  piše njegovo vrijeme. **Pravila rezervacija**: termin 60 min, najkraće 60, najdulje 120, 7 dana unaprijed, 2 otvorene
  rezervacije, otkazivanje do 24 h, „Članovi vide imena” isključeno → spremljeno. Blagajnik vidi Terene samo za čitanje i
  dodaje blokade; trener nema konzolu.
- [ ] Nogometni klub (npr. NK Primjer): u konzoli nema ni Tereni ni Rezervacije; u aplikaciji ni u „Moje” ni u „Klub” nema
  redaka Rezerviraj teren / Tereni. Mjesta u Postavke kluba ne pokazuju terene (uređuju se samo u Tereni).
- [ ] **Aplikacija, član ili roditelj**, „Moje” › **Izbornik** › **Rezerviraj teren** (redak odmah ispod Moji klubovi): s više
  klubova prvo **Koji klub?**; zatim **Za koga je teren?** (ti „(ja)” i tvoja djeca; baka ili druga pratnja ne vidi nijedno dijete
  i ne može rezervirati) → **Kada?**: dan − / + (Danas, Sutra, …) i ispod po terenu slobodni termini kao redovi
  („Slobodno: 14”). Tapni sutra **18:00** na terenu 1 → **Koliko dugo?** (1 h, 2 h; bez izbora ako je moguće samo jedno) →
  **Tko još igra?** (neobavezno; **Dodaj suigrača** › **Gost (upišite ime)** → ime → **Dodaj**) → **Gotovo** → sažetak (Klub, Za
  koga, Kada, Teren, Trajanje, Suigrači, „Otkazati možete u aplikaciji do 24 h prije početka.”) → **Rezerviraj**. **Treba:**
  „Rezervirano”, „Rezervacija je u vašem Rasporedu.” i **Pogledaj rezervaciju**.
- [ ] **Raspored**: rezervacija je među treninzima tog dana (teren, vrijeme, za koga). Tap otvori **Rezervacija**: podaci i na dnu
  **Otkaži rezervaciju**.
- [ ] **Drugi član** (drugi račun) isti teren sutra: 18:00 više nije među slobodnim terminima, i nigdje ne piše čiji je.
- [ ] **Otkaži rezervaciju** na rezervaciji za više od 24 h: pitanje „Otkazati rezervaciju?” na stranici → **Otkaži
  rezervaciju** → stanje **Otkazano**, termin je opet slobodan. Na rezervaciji koja počinje za manje od 24 h tipke nema, nego
  „Za otkazivanje u aplikaciji je kasno (24 h prije početka). Javite se klubu:” i **Nazovite klub** / **Pišite klubu**.
- [ ] **Početna** na dan rezervacije: pločica **Teren danas** s vremenom i terenom; tap otvara rezervaciju.
- [ ] **Aplikacija, trener ili uprava**, „Klub” › **Izbornik** › **Tereni** (iza Dolasci; blagajniku prvi redak): dan − / + i po
  terenu raspored dana — rezervacije **s imenom** („igraju: …”, „rezervirala uprava”), treninzi i blokade. **Rezerviraj za
  nekoga**: isti koraci, za člana po imenu ili **Netko tko nije član** (upisano ime). Tap na tuđu rezervaciju → **Otkaži
  rezervaciju** → „Zašto otkazujete?” (barem tri slova) → otkazano; onaj tko je rezervirao dobije obavijest „Rezervacija je
  otkazana” s razlogom (i push, ako ima aplikaciju na mobitelu).
- [ ] Uprava (predsjednik, blagajnik, tajnik), Tereni › **Dodaj blokadu**: koji teren (ili Svi tereni), razlog („Npr. održavanje
  terena”), dan, od–do, po želji „Ponavlja se” s danima u tjednu i Do → spremljeno; u to vrijeme članovi nemaju slobodnih termina.
  Trener tipku ne vidi.
- [ ] **Trener**, „Klub” › Danas › **＋ Novi termin**: trening na terenu (Gdje? → teren) u vrijeme nečije rezervacije → **Spremi termin**.
  **Treba:** termin je spremljen, a ispod „Na terenu su već rezervacije (1)” s tom rezervacijom; **Otkaži rezervacije** →
  razlog → „Otkazano: 1. Igrači su obaviješteni.”; član dobije obavijest. Termin treninga više nije slobodan za rezervaciju.
- [ ] **Konzola › Rezervacije**: **Dan** (tereni × sati), **Tjedan** (tereni × dani), **Popis** s „Prikaži i otkazane” i izvozom
  **CSV**; otkazivanje iz popisa traži razlog. Blokada dodana u Tereni › Blokade preko postojećih rezervacija pokaže karticu
  „Rezervacije u to vrijeme” s **Otkaži rezervacije** i **Ostavi ih**.
- [ ] Baka (pratnja) u Izborniku nema djeteta za rezervaciju; nigdje (ni u Tereni ni u Rezervacijama) nema tuđeg broja mobitela ni
  e-adrese, samo imena.

### Zadatak 69 · Sportovi i što svaki sport uključuje (21.12.2026.)

Sekcija kluba sada je **sport s popisa** (Nogomet, Futsal, Rukomet, Košarka, Odbojka, Vaterpolo, Tenis, Padel, Stolni tenis,
Badminton, Squash, Atletika, Plivanje, Gimnastika, Judo, Karate, Ostalo s upisanim nazivom), a sport odlučuje što klub dobiva:
sportovi s reketom (tenis, padel, …) uključuju šest modula koji tek dolaze (zadaci 70–74). Prijava kluba pita **Koji sport?**.
Baza ide na verziju 21: prije provjere `ORDERTODO.md` › 60, točka 1 (transformacija, pa procedure). Aplikacija se mijenja samo u
JavaScriptu (otisak je isti, novi build ne treba); API mora biti novi (stari odbija sportove u zahtjevu).

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje. Konzola: `npm run dev` (§2).

- [ ] **Prijava kluba** (Izbornik › Više › Prijava kluba, ili `/prijava-kluba` u web aplikaciji): nakon **Godina osnivanja** →
  **Dalje** dolazi **Koji sport?** s popisom sportova kao redovima. Tapni **Tenis**: redak dobije ✓, a ispod piše
  „Tenis: tereni i rezervacije, privatni sati, rang-lista i turniri”. Tapni i **Nogomet**: dodaje se redak
  „Nogomet: članovi, članarine, raspored i dolasci”. Tapni Tenis opet: odznači se.
- [ ] Bez ijednog sporta **Dalje** ne ide dalje i piše „Odaberite barem jedan sport.”. Tapni **Ostalo**: otvori se **Naziv sporta**;
  bez upisanog naziva piše „Upišite naziv sporta (barem 2 znaka).”.
- [ ] Pošalji zahtjev (s Tenisom). U konzoli kao naš administrator (`admin@naterenu.test`): **Zahtjevi klubova** → u popisu stupac
  **Sportovi** „Tenis”; zahtjev pokazuje sport i što uključuje. Nakon odobrenja (potpisan ugovor s PDF-om, lozinka) piše
  „Sekcije: Tenis …”.
- [ ] Taj klub, kao predsjednik u konzoli: **Postavke kluba › Sportovi**: Tenis, reketaški, 12 mj. Ispod je **Moduli**: Tereni,
  Rezervacije, Cjenik terena, Privatni sati, Rang-lista, Turniri, svaki s jednim retkom opisa i „dolazi sa zadatkom 70” … „74”.
  **Isključi** kod Rang-liste → stanje „isključen”, tipka postaje **Uključi**; vrati je. Naš administrator u
  **Revizijskom zapisniku** vidi obje promjene („Modul kluba uključen ili isključen”). Postavke kluba ima samo predsjednik.
- [ ] Postavke kluba › Sportovi › **Dodaj sport**: izbornik sportova; odabir sporta upiše njegov rok (npr. „Zadani rok za sport
  Odbojka: 12 mj. …”), rok se može promijeniti (1–24). Isti sport drugi put: „Taj sport ili taj naziv već je upisan za klub.”.
  Dok je forma otvorena i nakon spremanja ekran ostaje gdje je bio (nema vrtnje preko cijelog ekrana).
- [ ] Nogometni klub (npr. NK Primjer, `predsjednik@`): Moduli pišu „Sportovi kluba ne uključuju dodatne module.”.
- [ ] Naš administrator: **Klubovi** imaju stupac **Sportovi** i izbor **Svi sportovi** / sport (npr. Tenis pokaže samo klubove s
  tenisom); stranica kluba pokazuje sekcije i module. Novi izbornik **Sportovi**: popis sa stupcima vrste, roka i razreda iz
  Pravilnika (Futsal i Ostalo „nije potvrđeno”); **Uredi** kod sporta, promjena engleskog naziva → spremljeno.
- [ ] Naš administrator, **Klubovi › Novi klub**: pitanje **Koji sport?** s istim recima ispod; klub nastaje s tim sekcijama.
- [ ] **Moji klubovi** (aplikacija): pločica kluba pod ulogama i gradom piše sportove („predsjednik · Zagreb · Tenis”); s jezikom
  English „Tennis”.
- [ ] Stranica kluba na webu (`/k/<klub>`, kad klub ima javnu stranicu i prikaz sportova): sportovi na jeziku stranice (EN:
  „Football”, „Tennis”).
- [ ] Na Macu, nakon transformacije na `naTerenu_code`: tvoji testni klubovi u Postavke kluba › Sportovi imaju sport s popisa;
  što se nije prepoznalo stoji kao **Ostalo** s upisanim nazivom (promijeni ga s Uredi).

### Web aplikacija opet se može izgraditi (18.12.2026., bez zadatka)

Od zadatka 35 provjera na kraju web builda (`postWebExport.js`) odbijala je svaki web build aplikacije, jer su u njemu bile
adrese sva tri okruženja. Sad svaki build nosi samo svoje (dev samo `*.dev.naterenu.app`, prod samo `*.naterenu.app`), pa prvi
deploy na dev može uključiti i web aplikaciju. Aplikacija bira isti API kao i prije. Samo JavaScript: otisak je isti, a store
builda još nema.

- [ ] **Na Macu**: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run build:dev:web` završi retkom
  `postWebExport: development -> …` bez `ERROR` (upozorenje o `androidSha256` je očekivano dok nema Google Playa).
- [ ] **Na Code buildu** (Metro): prijava radi kao i prije, a u Metrovu logu pri pokretanju piše `====> configEnvCode`.
- [ ] **Na serveru** (nakon prvog deploya na dev): `https://app.dev.naterenu.app/prijava` u pregledniku, prijava dev računom →
  otvori se **Početna**.
- [ ] **Na store buildu** (Na Terenu Dev, TestFlight): prijava radi, i to prema dev serveru (`api.dev.naterenu.app`).

### Domena naterenu.app, Xcode 27 za store build, Team ID (9.12.2026., bez zadatka)

Domena je **naterenu.app** (dosad zamjenski `naterenu.hr`): API `api.naterenu.app`, web aplikacija `app.naterenu.app`, konzola
`admin.naterenu.app` (od zadatka 75 za upravu kluba `klub.naterenu.app`, a `admin.` samo za naš tim), stranica `naterenu.app`, a za dev isto s `dev.` (`app.dev.naterenu.app` …); adrese `info@naterenu.app`. Na Code
buildu se ništa ne mijenja (API je i dalje na Macu). Store build iOS-a gradi se s Xcodeom 27, a Team ID `NXRVYNS26A` upisan je za
univerzalne poveznice. Ovo je **novi build, ne ažuriranje** (otisak se promijenio), ali store builda još nema pa nijedan nije odsječen.

- [ ] **Na Code buildu**: Izbornik › Postavke › **O aplikaciji Na Terenu** › Kontakt › **Pišite nam** otvara mail na
  `info@naterenu.app`; isto Postavke › Privatnost › **Vaši podaci** › **Pišite nam**, i u Pomoći: bilo koji članak ›
  Je li ovo pomoglo? › **Ne** › **Pišite nam o ovom članku**.
- [ ] **Na store buildu** (Na Terenu Dev, prvi `npm run build:dev:ios`): u EAS-ovu logu builda, korak „Spin up build environment”,
  piše `macos-tahoe-26.6-xcode-27.2`; mail App Store Connecta za taj build nema upozorenja ITMS-90725.
- [ ] **Na store buildu**: Na Terenu Dev se otvara na iPhoneu s iOS-om 27 i ne gasi se odmah; isto nakon što ga potpuno zatvoriš
  i ponovno otvoriš.
- [ ] **Na store buildu i serveru**: poveznica `https://app.dev.naterenu.app/k/<klub>/upis` (ili `/p/<kod>`), tapnuta u Bilješkama ili
  Porukama, otvara aplikaciju na toj stranici — i kad je aplikacija zatvorena i kad je u pozadini. (Na Androidu tek kad se u
  `appLinks.json` upišu SHA-256 otisci.)

### Zadatak 66: Jednom rukom, korak 21 od 21: pospremanje i tekstovi izvan aplikacije (9.12.2026.)

Zadnji korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §5, točka 10). Za korisnika se gotovo ništa ne mijenja: iz koda su
uklonjeni dijelovi koje više ništa ne koristi (ekrani „Uskoro” do kojih nijedan redak ne vodi, stari stilovi, tipke zaglavlja koje
nijedan ekran ne crta, trinaest tekstova koje ništa ne prikazuje). Jedina vidljiva promjena: crveni redak greške ispod poruka u
razgovoru (tap ga sakrije) sada je visok barem kao okrugla tipka (dosad samo redak teksta). Provjereno je da svaka od 333 stavke iz
Dodatka A i svaki redak §3 ima svoje mjesto i da ih vide isti ljudi kao 29.11.2026. (popis: `docs/LAYOUT-ONE-HAND.md` Dodatak B).
Članci Pomoći, starije točke ove upute (dobile su „(od zadatka NN: …)” ili ispravljen put), skripta probe s upravom
(`docs/REHEARSAL.md`, R0–R24) i `docs/PLAN.md` §2.3 opisuju aplikaciju kakva je sada. Tko što vidi isto je kao prije.

Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (1166 testova; prije 1162).

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje; novi build ne treba.

- [ ] Na Macu: `npm test` (`# fail 0`), pa proba (`bash ~/_mycode/naTerenu/api/bin/rehearsal.sh`) prolazi (prije 12. u mjesecu
  R13.6 i R13.8 padnu: podsjetnik za članarinu s rokom 15. računa se deset dana unaprijed).
- [ ] Prođi `docs/REHEARSAL.md` (skriptu uprave, R0–R24) na Na Terenu Code: svaki korak kaže što tapnuti i to radi. Na početku
  skripte je kratko objašnjenje: ☰ je kartica **Izbornik**, **Više** je skupina redaka na dnu stranice, glavna radnja je velika
  tipka na dnu, obrasci idu pitanje po pitanje s **Dalje**.
- [ ] **Pomoć** (Izbornik → Pomoć): sva četiri članka opisuju ekrane kakvi su sada. Moja djeca: poziv koji čeka povlači se na
  stranici djeteta (Odrasle osobe uz dijete › poziv › **Povuci**, pa pitanje „Povući poziv?”), vlastiti račun djeteta je redak
  **Vlastiti račun djeteta**; Način Klub: „Klub: …” je pločica; Izvanmrežni način: uključivanje pita; Obrišite svoj račun: tri koraka.
- [ ] **Poruke**: otvori razgovor, isključi mrežu (Wi-Fi i podaci) i pošalji poruku → iznad polja za pisanje crveni redak greške,
  visok barem kao okrugla tipka; tap ga sakrije.
- [ ] Jednom rukom, svaki demo račun (`mama.horvat@`, `baka.horvat@`, `dino.maric@`, `trener1@`, `predsjednik@`, `tajnik@`,
  `blagajnik@` `naterenu.test`) jednom kroz sve kartice, u oba načina (ONE-HAND-DESIGN §4): ništa ispod veličine prsta, ništa
  odrezano uz **Veća**, ništa što si prije vidio nije nestalo (gdje je što: `docs/LAYOUT-ONE-HAND.md` Dodatak B).
- [ ] Ostalo je kako je bilo: četiri naslova i dalje su velikim slovima (MOJA DJECA, MOJI KLUBOVI, KOD ZA POVEZIVANJE, PRIJAVA
  KLUBA), za razliku od Profila i Postavki (zadaci 64 i 65); hoćeš li i njih kao ostale, reci (`ORDERTODO.md` › 59).

### Zadatak 65: Jednom rukom, korak 20 od 21: Postavke, O aplikaciji, Novosti, Obriši račun (9.12.2026.)

Dvadeseti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Postavke, O aplikaciji, Obriši račun”). **Postavke**:
naslov „Postavke” (dosad „POSTAVKE”); gore je **pločica s imenom** (fotografija, e-pošta, Klub / Član kluba / Djeca / Pratnja; tap
otvara Profil); svaki redak je svoja kartica, u istim odjeljcima i istim redoslijedom kao prije. **Prekidači** (Push obavijesti,
Zvukovi upozorenja, Obavijesti klubova, Izvanmrežni način) su cijeli redovi s riječju „Uključeno / Isključeno”; kad se promjena ne
spremi, prekidač se vrati i piše „Nije spremljeno. Pokušajte ponovno.” (dosad je ostao prebačen i tiho se vraćao pri sljedećoj
prijavi). Kad se Obavijesti klubova ne učitaju, to piše s ponovnim pokušajem (dosad ih nije bilo). **Jezik** je stranica s velikim
tipkama **Hrvatski · English**. **Dopuštenja**: na mobitelu svako dopuštenje sa stanjem riječima i **Otvori postavke telefona** na
dnu; u pregledniku oba „Ne koristi se” i nema tipke (dosad je tipka ondje ništa nije radila). **Izvanmrežni način** uključivanje
pita na stranici, isključivanje je odmah; dok je uključen, ispod piše od kada i upozorenje. **Pošalji mi moje podatke** i **Obriši
podatke aplikacije** pitaju na stranici; Obriši podatke aplikacije sada kaže i da se gubi **neposlana evidencija dolazaka** (isti
broj kao pitanje pri odjavi). **Obriši račun** ide korak po korak: **Što se događa?** (i tu **Pošalji mi moje podatke** pita, dosad
je slalo odmah) → **Dalje** → **Zašto odlazite?** → **Dalje** → **Upišite OBRIŠI** → **Zatraži brisanje računa** → pitanje
„Obrisati račun?” s **Odustani · Zatraži brisanje**; šalje se isti zahtjev kao prije. S otvorenim zahtjevom **Povuci zahtjev** je na
dnu i pita (dosad je povlačilo odmah). **Odjava** je crveni redak, pitanje „Odjaviti se?” isto kao prije. Na kraju **Što je ovo?**
(„Kako: Koristite aplikaciju bez mreže”). **O aplikaciji** (naslov „O aplikaciji”): Verzija, Provjeri ažuriranja (sa stanjem
ispod), pravni dokumenti i **Pišite nam** kao redovi s ↗; kad ispravak čeka, **Ponovno pokreni za ažuriranje** je velika tipka na
dnu (siva, s razlogom iznad, dok se nešto šalje). **Novosti** (naslov „Novosti”): kao prije, „Ova verzija” riječima. Tko što vidi
isto je kao prije.

Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (1162 testa; prije 1138).

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje; novi build ne treba.

- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik → Postavke**: gore pločica s imenom (Profil, e-pošta, „Član kluba”,
  „Djeca”); tap otvara **Profil**. Redovi su u istom redoslijedu kao prije (Profil, Kako koristiti aplikaciju, Jezik, Prikaz,
  Obavijesti, Obavijesti klubova, Dopuštenja, Izvanmrežni način, Privatnost, Račun, Odjava, O aplikaciji); svaki prekidač je cijeli
  redak s „Uključeno / Isključeno”, tap bilo gdje na retku ga prebaci.
- [ ] **Push obavijesti** i **Zvukovi upozorenja** (samo na mobitelu s pushom): isključi bez mreže (Wi-Fi i podaci isključeni,
  izvanmrežni način isključen) → prekidač se vrati i ispod piše crveno da nije spremljeno. Uključi mrežu: prebacivanje radi.
- [ ] **Obavijesti klubova**: po klubu **Push obavijesti** i **E-pošta** kao redovi; napomena ispod iste veličine kao ostali tekst
  (prati **Veličinu**).
- [ ] **Jezik aplikacije** → stranica **Jezik** s velikim tipkama **Hrvatski · English**; tap mijenja jezik i vraća u Postavke.
- [ ] **Dopuštenja aplikacije** → **Obavijesti** i **Kamera** sa stanjem riječima („Dopušteno”, „Pita se pri korištenju” …),
  **Otvori postavke telefona** na dnu otvara postavke telefona.
- [ ] **Izvanmrežni način**: uključivanje pita na stranici („Uključiti izvanmrežni način?”, **Odustani · Prijeđi na izvanmrežno**);
  uključen, ispod piše „Uključeno od …” i upozorenje; isključivanje je odmah, bez pitanja.
- [ ] **Vaši podaci**: pet tekstova, svaki u svojoj kartici (naslov pa tekst), i **Pišite nam** ↗; „Ispravak” kaže Profil › Ime i
  prezime i Profil › Telefon.
- [ ] **Pošalji mi moje podatke** pita na stranici („Kopija vaših podataka”, **Odustani · Pošalji**); **Pošalji** → „Šaljemo”.
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, na dan treninga: **Danas → Evidencija** (da se evidencija učita), pa
  **Postavke → Izvanmrežni način** uključi, vrati se na **Danas → Evidencija** i tapni nekoga (**✗ Nema**). **Izbornik → Postavke →
  Obriši podatke aplikacije**: pitanje sada kaže „Na ovom uređaju čeka neposlana evidencija dolazaka (1): brisanjem se gubi.”
  (**Odustani · Obriši**). **Odustani**, isključi izvanmrežni način da se evidencija pošalje.
- [ ] **Obriši račun** (kao `mama.horvat@`): tri koraka (**Što se događa?** → **Dalje**, **Zašto odlazite?** → **Dalje**, **Upišite
  OBRIŠI**: **Zatraži brisanje računa** siva dok ne upišeš riječ), pa pitanje „Obrisati račun?” s **Odustani · Zatraži brisanje**.
  **Pošalji mi moje podatke** u prvom koraku pita kao u Privatnosti. Nakon zahtjeva: „Brisanje je zatraženo” s datumima,
  **Povuci zahtjev** na dnu pita („Povući zahtjev za brisanje računa?”, **Odustani · Povuci zahtjev**), pa „Zahtjev povučen”.
  Datumi se čitaju „Zatražili ste 9. prosinca 2026. Račun …” (dosad „2026..”). Povlačenje s lijevog ruba i Android Natrag idu
  korak po korak natrag.
- [ ] **Odjava** je crveni redak; pitanje „Odjaviti se?” isto kao prije (s neposlanom evidencijom kaže i to).
- [ ] **O aplikaciji Na Terenu**: **Verzija** (tap → Novosti), **Provjeri ažuriranja** (na buildu s ažuriranjima, stanje ispod),
  **Pravila privatnosti**, **Uvjeti korištenja**, **Obrada podataka za klubove** i **Pišite nam** kao redovi s ↗. **Novosti**: zapisi
  kao prije, „Ova verzija” riječima.
- [ ] Tamna tema i **Veća** veličina: pločica, redovi, stranice brisanja računa i O aplikaciji čitaju se cijeli, ništa nije odrezano.
- [ ] U pregledniku (`http://localhost:8095/postavke`, širina mobitela i laptopa): **Dopuštenja** pišu „Ne koristi se” i nema tipke
  koja ništa ne radi; nema retka Push obavijesti; Postavke su stupac na sredini.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Postavke, O aplikaciji, Obriši račun — sve se dohvati palcem, glavne tipke su na dnu.

### Zadatak 64: Jednom rukom, korak 19 od 21: Profil, Obavijesti, Pomoć (9.12.2026.)

Devetnaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Profil, Obavijesti, Pomoć”). **Profil**: gore ime i
„Djeca: 2”, fotografija je pločica **Fotografija profila** koja otvara svoju stranicu (**📷 Fotografirajte**, **🖼 Odaberite iz
fotografija**, **Ukloni fotografiju** koja sada pita, **Odustani** na dnu – na Androidu ga dosad nije bilo); podaci (E-pošta, Član od,
Broj računa, **Jezik „Hrvatski”** – dosad „hr”) i uloge po klubovima; **Ime i prezime** i **Telefon** su redovi, svaki sa svojim
pitanjem i **Spremi** na dnu (gumb **Uredi** gore je otišao); **Promijeni lozinku** redak; **Više → Prijavljeni uređaji (n)** sa
stranicom na kojoj svaki drugi uređaj otvara pitanje **Odjavi**, a **Odjavi sve ostale uređaje** je na dnu i pita. Poruka nakon
spremanja je zelena, greška crvena (dosad je sve bilo zeleno). **Broj telefona se i dalje ne može obrisati**: API prazno polje
čita kao „bez promjene”; stranica to sada kaže („Prazno polje ne briše broj: … ostaje upisan.”), a odluka je tvoja (`ORDERTODO.md`
› 57). **Obavijesti**: svaka obavijest je redak, nepročitana piše **„Novo”** (dosad plava točka); tap otvara **stranicu obavijesti**
s cijelim tekstom, **Otvori** na dnu (za svaku vrstu koju otvara i push – sada i „Zahtjev za klub nije odobren”, „Liječničke
svjedodžbe ovaj tjedan” i „Vaš prijedlog”), **Označi kao pročitano** i **Više → Obriši** koje pita (dosad je povlačenje brisalo
odmah). **Označi sve pročitanim** je velika tipka na dnu. Povlačenje ulijevo i dalje radi kao prečac (Pročitano odmah, Obriši pita).
Kad se popis ne učita, piše to s **Pokušajte ponovno**, a broj na 🔔 ostaje (dosad „Još nema obavijesti.” i 0). **Pomoć**: naslov
**Pomoć** (dosad „KAKO”), pretraga je veliko polje s velikim ✕, članci su redovi („Pročitano” riječima, „Počnite na: Izbornik”);
u članku su koraci numerirani, **Pogledajte i** redovi, a **Je li ovo pomoglo?** ima velike tipke **Ne · Da**; uvod i „Ovi članci
dio su aplikacije …” su pod **Što je ovo?**. Tko što vidi isto je kao prije.

Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (1138 testova).

Na mobitelu: Na Terenu Code (na kabel, §3), Metro i ponovno učitavanje; novi build ne treba.

- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik → (pločica s imenom) → Profil**: gore ime i „Djeca: …”, ispod
  pločica **Fotografija profila** → stranica s **📷 Fotografirajte**, **🖼 Odaberite iz fotografija** i **Odustani** na dnu; s
  fotografijom i **Ukloni fotografiju** (crveno), koja pita „Ukloniti fotografiju profila?” s **Odustani · Ukloni fotografiju**. Na
  Androidu je **Odustani** tu.
- [ ] **Ime i prezime** i **Telefon** su redovi, svaki sa svojim pitanjem i **Spremi** na dnu; nakon spremanja na Profilu piše
  zeleno „✓ Profil je spremljen.”. Isprazni ime → **Spremi**: crveno „Ime ne može biti prazno.”. Isprazni telefon: ispod piše
  „Prazno polje ne briše broj: … ostaje upisan.” (broj se ne briše, kao i dosad). **Jezik** piše „Hrvatski”. Greške su crvene.
- [ ] **Promijeni lozinku**: tri polja i **Spremi** na dnu; različite nove lozinke → crveno „Nove lozinke se ne podudaraju.”.
- [ ] **Više → Prijavljeni uređaji (n)**: ovaj uređaj piše „Ovaj uređaj” (ne može se odjaviti); drugi uređaj → stranica
  „Odjaviti ovaj uređaj? Morat će se ponovno prijaviti.” s **Odustani · Odjavi**; s dva ili više uređaja **Odjavi sve ostale
  uređaje** na dnu pita na stranici.
- [ ] Izvanmrežni način uključen: fotografija, **Ime i prezime**, **Telefon** i **Promijeni lozinku** su sivi, ispod piše
  „Uključen je izvanmrežni način — …”; **Prijavljeni uređaji** se ne vide (kao i dosad).
- [ ] **Izbornik → Obavijesti**: nepročitane pišu „Novo” (podebljano); tap otvara obavijest s cijelim tekstom, **Otvori** na dnu
  (gdje obavijest nešto otvara), **Označi kao pročitano** i **Više → Obriši** (pita „Obrisati obavijest?” s **Odustani · Obriši**).
  **Označi sve pročitanim** je na dnu (siva kad je sve pročitano, s rečenicom zašto). Povlačenje ulijevo i dalje radi: **Pročitano**
  odmah, **Obriši** otvara isto pitanje.
- [ ] Obavijest „Zahtjev za klub nije odobren” sada se otvara i iz popisa (kao iz push obavijesti): **Otvori** vodi na **Prijava
  kluba**. Kao `predsjednik@naterenu.test`: „Liječničke svjedodžbe ovaj tjedan” → **Otvori** vodi na **Liječničke svjedodžbe**.
- [ ] Bez mreže (Wi-Fi i podaci isključeni, izvanmrežni način isključen) otvori **Obavijesti**: piše da se nisu učitale, s
  **Pokušajte ponovno**; broj na 🔔 ostaje kakav je bio (dosad 0).
- [ ] **Izbornik → Pomoć**: naslov **Pomoć**, pretraga velika s velikim ✕; članci su redovi, otvoreni piše „Pročitano”. U članku
  koraci 1., 2., …, **Pogledajte i** redovi, **Je li ovo pomoglo?** s **Ne · Da**; **Ne** → „Žao nam je …” i redak **Pišite nam o
  ovom članku ↗** (otvara poštu).
- [ ] U pregledniku (Metro ili build, 393 pt i laptop): sve isto u stupcu na sredini; Obavijesti bez povlačenja – sve se radi
  tapom (redak → stranica obavijesti); **Esc** vraća stranicu po stranicu.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4), palcem desne ruke: Profil (fotografija, Ime i prezime, Spremi), Obavijesti (obavijest →
  Otvori, Označi sve pročitanim), Pomoć (članak → Ne · Da).

### Zadatak 63: Jednom rukom, korak 18 od 21: evidencije: liječničke svjedodžbe, obveze, zaštita djece, upisi, posebno uvjerenje, prijava zabrinutosti (9.12.2026.)

Osamnaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „The board's records”). **Liječničke svjedodžbe**: gore
krupno broj članova i brojke (istekla, nema je, uskoro istječe, unio roditelj), **Stanje: Svi** i **Grupa: Sve grupe** su redovi koji
otvaraju izbor (dosad male tipke u nizu), svaki član je redak s 🩺 i riječju stanja u boji. **Svako otvaranje, svaki izbor koji
promijeni prikaz, povlačenje i povratak sa stranice člana bilježe se kao i prije** (povratak sa „Što je ovo?” ne). **Obveze kluba**:
**Otvorene · Zatvorene · Sve** traka, gore broj otvorenih, svaka obveza je redak koji otvara **svoju stranicu** (rok, stanje, **Otvorite
gdje se to rješava**, **Razlog** kao velike tipke, **Bilješka**, na dnu **Odbacite · Obavljeno**; kad tipka ne radi, iznad piše zašto),
**Osvježite** je pod **Više**. **Zaštita djece**: gore koliko je otvoreno, popisi su redovi koji otvaraju svoje stranice; **Označi kao
riješeno** sada pita („Označiti kao riješeno? To se u aplikaciji ne može vratiti.”), a kopija obrisane poruke: upiši razlog, pa **Otvori
kopiju (zabilježit će se)** na dnu. Bez kluba ili kad učitavanje ne uspije piše to (dosad se vrtjelo zauvijek). **Upisi**: **Čekaju
odluku · Svi** traka, zahtjev je redak; na zahtjevu su podaci, **Grupa u koju se upisuje** je redak (grupa za drugo godište piše „⚠ drugo
godište”), **Odobrite upis** na dnu pita na stranici, a **Postavite pitanje** i **Odbijte zahtjev** su pod **Više** (odbijanje ima svoju
stranicu s obrazloženjem i **Odustani · Odbijte**). **Posebno uvjerenje**: gore što klubovi traže, **Što je klub upisao** i **Tko je
gledao** su redovi sa svojim stranicama; vrijeme uvida sada je točno (dosad je dan bio po UTC-u). **Prijavi zabrinutost**: gore redak
„🚨 Hitni slučajevi: …192.” (na mobitelu poziva 192), ispod dužnost prijave, **Pošalji prijavu** na dnu, a iznad nje piše koliko teksta
treba. **Tko što vidi isto je**, šalje se isto što i dosad. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra:
`npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (1088 testova; prije 1022).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `tajnik@naterenu.test`, način Klub. **Izbornik → Više → Liječničke svjedodžbe**: gore krupno „Članova: …”, ispod
  „istekla: … · nema je: … · uskoro istječe: … · unio roditelj: …”; **Stanje: Svi** otvara **Koje stanje?** (Svi, Istekla, Nema je,
  Uskoro istječe, Unio roditelj, Vrijedi), izbor vrati na popis; **Grupa: Sve grupe** otvara **Koja grupa?**; svaki član ima 🩺 i desno
  riječ („Vrijedi”, „Uskoro istječe”, „Istekla”, „Nema svjedodžbe”) u boji; tap otvara člana. (Svako otvaranje i svaki izbor bilježi se
  kao prije; predsjednik to vidi u Evidenciji uvida u konzoli. Isti izbor još jednom ne bilježi ništa, kao i dosad.)
- [ ] **Više → Obveze kluba**: **Otvorene · Zatvorene · Sve**; gore „Otvoreno: …” i „kasni … · rok unutar 30 dana …”; vrste kao
  naslovi s izvorom i **Propis** ↗; obveza je redak koji otvara svoju stranicu: rok, stanje, **Otvorite gdje se to rješava**, **Razlog**
  (velike tipke; drugi dodir poništi), **Bilješka** (kod liječničkih svjedodžbi i posebnih uvjerenja nema je), na dnu **Odbacite ·
  Obavljeno** (bez razloga iznad piše „Odaberite razlog.” ili „Za Odbacite odaberite razlog ili upišite bilješku.”); zatvorena ima
  **Vratite na otvorene**. **Više → Osvježite**: ispod brojki piše „Osvježeno: …”.
- [ ] **Više → Zaštita djece**: gore „Otvoreno: …” (ili „Sve je riješeno”) i rečenica o tvojoj ulozi; redovi **Prijavljene poruke**,
  **Prijave zabrinutosti**, **Kopije obrisanih poruka (90 dana)** i (kad ga ima) **Zapis otvaranja kopija**. Prijava: stanje riječju
  („Otvoreno” / „Riješeno”); na njenoj stranici **Što je učinjeno** → upiši → **Spremi**, pa **Označi kao riješeno** na dnu sada pita
  „Označiti kao riješeno?” s **Odustani · Označi kao riješeno**. Kopija obrisane poruke: na stranici upiši razlog (dok je kraći od 10
  znakova, tipka ne radi i piše zašto), pa **Otvori kopiju (zabilježit će se)** → tekst i „Otvaranje je zabilježeno. …”.
- [ ] **Izbornik → Upisi**: **Čekaju odluku (n) · Svi**; zahtjev je redak (ime, rođen · grupa, tko je poslao, desno stanje). Na zahtjevu:
  ime krupno, stanje, podaci, roditelji, odgovori, **Potpisano na obrascu**; **Grupa u koju se upisuje** → izbor grupe („⚠ drugo
  godište” riječima); **Odobrite upis** na dnu pita kao prije („…: upisati u grupu …?”, **Odustani · Odobrite upis**). **Više → Odbijte
  zahtjev** otvara stranicu **Obrazloženje (vidi ga roditelj)** s **Odustani · Odbijte**; bez teksta piše „Upišite obrazloženje: vidjet
  će ga roditelj.” **Više → Postavite pitanje** isto, s **Pošaljite pitanje**.
- [ ] Kao `predsjednik@naterenu.test`: **Zaštita djece** nema redak **Kopije obrisanih poruka** (otvara ih samo osoba za zaštitu djece),
  a **Zapis otvaranja kopija** vidi.
- [ ] Kao `blagajnik@naterenu.test`: nema Liječničkih svjedodžbi u Izborniku; **Više → Zaštita djece** vrati rečenicu da nema pristup,
  kao prije (redak s **Pokušajte ponovno**); **Obveze kluba** pokazuju samo njegove (izvadak, godišnji izvještaj).
- [ ] Kao `trener1@naterenu.test` u načinu Klub: **Liječničke svjedodžbe** samo za članove njegovih grupa.
- [ ] Kao `mama.horvat@naterenu.test`: **Izbornik → Prijavi zabrinutost**: gore redak „🚨 Hitni slučajevi: odmah nazovite policiju na
  192.” (na mobitelu tap poziva 192), ispod dužnost prijave; s više klubova **Klub** kao velike tipke; „Prijavu prima: …”; dok je tekst
  kraći od 10 znakova, iznad **Pošalji prijavu** piše „Upišite barem 10 znakova.”. Nakon slanja gore „✓ Prijava je poslana” i kome je
  javljeno, dolje **Gotovo**, a redak **Nova prijava**.
- [ ] Kao `trener1@naterenu.test` u načinu Moje: **Izbornik → Više → Posebno uvjerenje**: redovi **Što je klub upisao** (izdano …
  · uredno) i **Tko je gledao** (ime, uloga, vrijeme); vrijeme je točno i iza ponoći (dosad je dan bio jučerašnji).
- [ ] U pregledniku (Metro na 8095, `/klub/lijecnicki`, `/klub/obveze`, `/klub/zastita`, `/klub/upisi`, `/posebno-uvjerenje`,
  `/zabrinutost`; uski prozor i široki): sve isto; **Esc** vraća s izbora / stranice obveze / prijave korak natrag; redak policije je
  tekst (nema poziva).
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Liječničke svjedodžbe, Obveze, Zaštita djece, Upisi -- sve tipke palcem, ništa ispod 44 pt,
  glavna radnja na dnu.

### Zadatak 62: Jednom rukom, korak 17 od 21: novac uprave: naplata u gotovini, dužnici, blagajna (9.12.2026.)

Sedamnaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „The board's money”). **Naplata u gotovini** je jedna
stranica s trakom kluba: gore krupno **Upisujete: 45,00 €** i član, svako terećenje je **redak s prekidačem** (cijeli redak je tipka;
dosad mali prekidač), **Iznos** i **Tko je uplatio** su redovi koji otvaraju svoje polje, a **Upiši uplatu · 45,00 €** je velika tipka
na dnu (bez pitanja, kao dosad). Nakon upisa krupno piše **Upisano …, potvrda br. …** i je li poslana platiteljima, a dolje su
**Gotovo · Podijeli potvrdu (PDF)** (dosad je potvrda bila gore, izvan pogleda). **Dužnici**: gore broj dužnika i iznos, zaustavljeni
podsjetnici su **crvena pločica** koja otvara objašnjenje (iste riječi), **Grupa: Sve grupe** otvara **Koja grupa?**, a svaki dužnik
je redak s iznosom i riječju „duguje” / „duguje dugo”. **Blagajna**: stanje krupno gore, upozorenja i napomena o fiskalizaciji kao
prije, pa **Brzi unos gotovine** na samoj stranici: **Izdatak · Primitak** traka, **Iznos (€)**, **vrste kao velike tipke**, **Opis
(svrha)** i **Od koga je račun** kao redovi, **Fotografija računa** kao redak (fotografija se sada može i **ukloniti**), **Spremite
unos** na dnu; nakon spremanja gore piše **Spremljeno: I-… · …** s **Podijelite isplatnicu (PDF)**, a **zadnji unosi su pod Više**.
**Tko što vidi isto je**, a šalje se isto što i dosad. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra:
`npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (1022 testa; prije 982).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `blagajnik@naterenu.test`, način Klub. **Danas → Blagajna**: gore krupno stanje blagajne i „Stanje blagajne
  danas”; **Brzi unos gotovine**: **Izdatak · Primitak** (traka), polje **Iznos (€)**, **Vrsta** kao velike tipke (po dvije u redu),
  redovi **Opis (svrha)** i **Od koga je račun** („neobavezno”), **Fotografija računa**, a na dnu **Spremite unos** (dok iznos ili vrsta
  nedostaju, ne radi i iznad piše zašto, npr. „Upišite iznos veći od nule, npr. 18,00.”). **Primitak** isprazni odabranu vrstu i
  pokaže vrste primitaka, a redak postane **Tko je uplatio**.
- [ ] **Fotografija računa** → stranica s **📷 Fotografirajte račun** i **🖼️ Odaberite sliku**: nakon odabira vraća na Blagajnu, a u
  retku piše „Račun spreman: …”. Opet **Fotografija računa** → **Ukloni** (crveno): fotografije više nema.
- [ ] Spremi izdatak (npr. **Iznos** 1,50, **Ostali izdaci**, **Spremite unos**): stranica se vrati na vrh, ispod stanja zeleno piše
  „Spremljeno: I-n/2026 · 1,50 €” (s fotografijom i „Fotografija računa je spremljena uz unos.”), a ispod je redak **Podijelite
  isplatnicu (PDF)** (dok priprema, piše „Pripremam…”). Stanje gore se smanji. Ako klub ima napomenu o fiskalizaciji, piše isto kao
  prije: „Na Terenu ne izdaje fiskalizirane račune ni eRačune.”
- [ ] **Više → Zadnji unosi blagajne**: deset najnovijih, svaki redak „I-n/2026 · opis”, datum i vrsta, desno iznos zeleno („u
  blagajnu”) ili crveno („iz blagajne”); tap na unos dijeli njegov PDF.
- [ ] Brojanje: s **Danas** izdatak s vrstom je 4 dodira (pločica **Blagajna**, **Iznos**, vrsta, **Spremite unos**); kroz
  **Izbornik → Više → Blagajna** 5, kao prije.
- [ ] **Danas → Dužnici**: gore „Dužnika: 37” i „dospjelo i neplaćeno …”, ispod crvena pločica **Podsjetnici ne idu** („Nema
  izvatka”) → stranica s rečenicom kao prije; **Grupa: Sve grupe** → **Koja grupa?** (Sve grupe, U11, U13, U9) → npr. U11: popis samo
  te grupe. Dužnik je redak: ime, grupa, desno iznos crveno s „duguje dugo”, ispod „dospjelo … (prije … dana)”, „još bez podsjetnika”
  i kod Dina „podsjetnici pauzirani do …”. Tap otvara člana.
- [ ] Član (npr. Luka Horvat) → **Članarine → Naplati gotovinu**: traka kluba, gore „Upisujete: 0,00 €” i „Luka Horvat · članski broj
  5”; terećenja su redovi s prekidačem („Uključeno” / „Isključeno”); **Iznos** („zbroj odabranih”) i **Tko je uplatio**
  („neobavezno”) su redovi; dolje **Upiši uplatu** ne radi dok nema iznosa. Tap na **Trenarina …** → gore „Upisujete: 35,00 €”, dolje
  **Upiši uplatu · 35,00 €** → nakon upisa krupno zeleno „Upisano 35,00 €, potvrda br. n/2026.” i je li poslana platiteljima, dolje
  **Gotovo · Podijeli potvrdu (PDF)**, a redak **Upišite još jednu uplatu** vraća na naplatu. Brojanje: **Naplati gotovinu**,
  terećenje, **Upiši uplatu** = 3 dodira, bez listanja.
- [ ] **Iznos** → „Koliko je uplaćeno?”: upiši npr. 12,50 → **Spremi** → redak pokazuje 12,50 €, a tipka dolje „Upiši uplatu · 12,50 €”.
- [ ] Kao `predsjednik@naterenu.test`: Dužnici i Blagajna isto kao blagajnik. Kao `tajnik@naterenu.test` (preko adrese /klub/duznici u
  pregledniku): samo imena i grupe, bez iznosa, datuma i pločice podsjetnika, kao prije.
- [ ] U pregledniku na mobitelu i računalu (`http://<IP Maca>:8095`, uska i široka stranica): Blagajna, Dužnici i naplata isti;
  fotografija računa se bira iz datoteke; Esc i tipka preglednika Natrag zatvaraju stranicu iznosa, opisa ili fotografije.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Blagajna (izdatak od pločice do spremljenog) i naplata u gotovini — prekidači i **Spremite
  unos** / **Upiši uplatu** su pod palcem.

### Zadatak 61: Jednom rukom, korak 16 od 21: upis u klub (9.12.2026.)

Šesnaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Upis u klub”): **obrazac za upis u klub** (`/k/<klub>/upis`)
više nije jedan dugi ekran s petnaestak polja, nego **jedno pitanje po stranici**: prvo klub i **Tko se upisuje?** (**Moje dijete · Ja**,
ništa unaprijed odabrano), pa redom koje dijete, ime i prezime, datum rođenja, spol, OIB, adresa, tko ste djetetu, grupa, vaš telefon,
drugi roditelj ili skrbnik, pitanja kluba (svako na svojoj stranici), obavijest i pravila (**Potvrđujem**), svaka neobavezna privola
(**Pristajem · Ne pristajem**, dosad prekidač) i poruka klubu. Na kraju je **sažetak**: svaki odgovor je redak koji otvara svoje pitanje,
a dolje **Pošaljite zahtjev za upis** (neprijavljeni: **Prijavite se i pošaljite**). **Svaka greška piše se na svom pitanju** (dosad
samo prva, kod tipke na dnu): **Dalje** tada ne radi, a iznad njega piše zašto. Upisano i **korak na kojem ste** čuvaju se na uređaju,
pa vas prijava vraća na sažetak sa svime upisanim. Kod drugog roditelja ništa nije unaprijed odabrano (dosad „tata”), a **Uklonite
ovu osobu** je crveni redak na stranici te osobe. **Tko što vidi isto je**, a šalje se isto što i dosad. **Samo JavaScript**: nije
potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (982 testa; prije 960).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Odjavljen, otvori poveznicu kluba (`http://<IP Maca>:8095/k/nk-primjer/upis`): gore **NK Primjer** (Zagreb), uvod kluba,
  „Niste prijavljeni. …”, pa **Tko se upisuje?** s **Moje dijete · Ja** (ništa nije odabrano; **Dalje** dolje ne radi i piše „Odaberite
  tko se upisuje.”). **Moje dijete** → pitanja jedno po jedno, s „Pitanje 2 od 22” gore: **Ime i prezime**, **Datum rođenja**, **Spol
  (neobavezno)** (muški · ženski · bez odgovora), **OIB (neobavezno)**, **Adresa**, **Djetetu sam** (mama · tata · skrbnik; tap ide
  dalje), **Željena grupa**, **Moj telefon**, **Drugi roditelj ili skrbnik?**, tri **pitanja kluba** (svako na svojoj stranici), obavijest
  i pravila kluba s tekstom (**Potvrđujem** je velika tipka na dnu; potvrđeno je redak s ✓ koji tapom poništava), šest neobaveznih
  privola s tekstom (**Ne pristajem · Pristajem** na dnu; odgovor piše na stranici), **Poruka klubu**.
- [ ] Na kraju **sažetak** (svaki odgovor je redak) s **Prijavite se i pošaljite** na dnu: otvori se prijava; prijavi se kao
  `mama.horvat@naterenu.test` → vraća te na **sažetak sa svime upisanim** → **Pošaljite zahtjev za upis** → „Zahtjev je poslan”, ispod
  **Moji zahtjevi za upis** s novim zahtjevom (tap → njegova stranica), **Upišite još nekoga** i **Gotovo** na dnu.
- [ ] Prijavljen kao `mama.horvat@naterenu.test`: **Izbornik → Moji klubovi → Više → Pridruži se drugom klubu** → `nk-primjer` →
  **Otvorite obrazac za upis** → **Moje dijete** → **Koje dijete?**: **Luka Horvat** (s datumom rođenja) i **Drugo dijete**. Tap na Luku:
  ime i datum se ne pitaju („Podaci se uzimaju iz Moja djeca …”), a pod **Željena grupa** su samo grupe za njegovo godište i „Ne znam,
  neka odluči klub”. **Drugo dijete** → pita ime i prezime.
- [ ] Pogrešan OIB (npr. `12345678901`): na koraku OIB-a iznad **Dalje** piše „OIB nije ispravan: provjerite znamenke.” i **Dalje** ne
  radi; obrisan OIB → **Dalje** radi (OIB nije obavezan). Isto za datum rođenja (`31.2.2016.`) i telefon.
- [ ] Obavezno pitanje kluba („Veličina dresa”, piše „Obavezno pitanje”): bez odgovora **Dalje** ne radi i piše „Odgovorite na obavezno
  pitanje: Veličina dresa”; tap na veličinu ide dalje.
- [ ] **Drugi roditelj ili skrbnik?** → **Dodajte drugog roditelja ili skrbnika** → stranica „2. roditelj ili skrbnik”: ime i prezime,
  **Djetetu je** (šest odgovora, **ništa nije unaprijed odabrano**), e-pošta, telefon, crveni redak **Uklonite ovu osobu**, **Gotovo**
  dolje. Natrag bez ičega upisanog: osoba nestaje. Svaka dodana osoba je redak sa svojom stranicom; najviše tri.
- [ ] U sažetku tap na redak (npr. **OIB**) otvara to pitanje; dolje piše **Gotovo** i vraća na sažetak. Redak s greškom piše grešku
  i „provjerite”, a **Pošaljite …** ne radi i piše zašto.
- [ ] Zatvoreni obrazac (npr. `…/k/kk-primjer/upis`): krupno „Klub trenutačno ne prima upise” i objašnjenje.
- [ ] U pregledniku na mobitelu i računalu (`http://<IP Maca>:8095/k/nk-primjer/upis`, uska i široka stranica): obrazac je isti;
  **osvježavanje stranice zadrži odgovore i korak**; Esc i tipka preglednika Natrag vraćaju korak natrag.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): upis od prvog pitanja do poslanog zahtjeva — odgovori i **Dalje** su dolje, pod palcem.

### Zadatak 60: Jednom rukom, korak 15 od 21: Moji klubovi, kod za povezivanje, prijava kluba, pozivnice (9.12.2026.)

Petnaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Moji klubovi, Kod za povezivanje, Prijava kluba, the
invitations”): u **Mojim klubovima** svaki klub u kojem imate ulogu je **pločica** koja jednim dodirom otvara način Klub (gore piše
„✓ Odabran” na odabranom klubu i stanje kluba riječima, npr. „U pripremi”; kad ne radi, iznad pločica piše zašto); **Klubovi vas i vaše
djece** su redovi; vaši **zahtjevi za upis** su redovi koji otvaraju svoju stranicu (odgovor klubu, **Otvorite članstvo**, **Povucite
zahtjev** koji pita); **Više** ima **Imam kod za povezivanje**, **Pridruži se drugom klubu** (sada svoja stranica) i **Prijavite klub**.
**Pozivnica kluba** (na Početnoj, u Mojim klubovima i u Moja djeca) je pločica → stranica s **Ja sam**, pitanjem o istom djetetu i
**Odbijte · Prihvatite** na dnu; **Odbijte** pita. **Kod za povezivanje** ide pitanje po pitanje i **prije trajnog povezivanja pita**
(„Povezati se s članom …?” · **Odustani · Poveži se**; dosad je **Potvrdite** odmah povezivao). **Prijava kluba** ide pitanje po
pitanje; uloga više nije unaprijed odabrana, a godina osnivanja piše da je obavezna. Kad se nešto ne učita, sada piše s **Pokušajte
ponovno**. **Tko što vidi isto je.** **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno
učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (960 testova; prije 932).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `tata.kovac@naterenu.test` (blagajnik u KK Primjer, djeca u NK Primjer). **Izbornik → Moji klubovi**: **KK Primjer**
  je pločica („U PRIPREMI”, ispod „Blagajnik · Zagreb”); tap prebaci u način Klub. **Natrag u Moje** → opet Moji klubovi: na pločici sada
  piše **„✓ Odabran · U pripremi”**.
- [ ] Postavke → uključi **izvanmrežni način** → Moji klubovi: iznad pločice piše „Izvanmrežni način je uključen: klub se ne može
  promijeniti.”, a pločica ne reagira. Isključi ga opet.
- [ ] Ispod su **Klubovi vas i vaše djece**: „NK Primjer”, pa redovi **Ema (U11)** i **Filip (U9)** („članstvo vašeg djeteta”) koji
  otvaraju članstvo. **Više** ima **Imam kod za povezivanje**, **Pridruži se drugom klubu**, **Prijavite klub**; na dnu **Što je ovo?**.
- [ ] **Pridruži se drugom klubu** → „Koji klub?”, upiši `nk primjer` → **Otvorite obrazac za upis** (dolje) → „To nije adresa kluba. …”;
  upiši `nk-primjer` → otvara se obrazac za upis NK Primjer.
- [ ] Prijavi se kao `mama.babic@naterenu.test`: pod **Moji zahtjevi za upis** su **Tin Babić** („… · klub vas nešto pita”, desno „Čeka
  odgovor kluba” i datum) i **Mia Babić** (desno crveno **Odbijen**). Tin → stranica s pitanjem kluba, poljem **Vaš odgovor klubu** i
  **Pošaljite odgovor** na dnu; **Povucite zahtjev** (crveni redak) pita „Povući zahtjev?” na stranici, **Odustani** vraća natrag. Mia →
  „Obrazloženje kluba: …”.
- [ ] Pozivnica kluba: kao `tajnik@` u konzoli pozovi roditelja jednog člana bez roditelja na e-poštu `mama.horvat@naterenu.test`.
  Prijavi se kao `mama.horvat@`: na Početnoj je pločica **Poziv kluba** („NK Primjer vas je povezao s članom …”), ista je i u Mojim
  klubovima i u Moja djeca. Tap → stranica s uputom i „Pozivnica vrijedi do …” (jedna točka na kraju), **Ja sam** (mama · tata · skrbnik;
  „mama” je odabrana jer je tako upisao klub) i dolje **Odbijte · Prihvatite**. **Odbijte** pita „Odbiti pozivnicu?” na stranici.
  **Prihvatite** → stranica piše „Povezani ste s članom …”, dolje **Gotovo**; član je u Mojim klubovima.
- [ ] **Imam kod za povezivanje** (novi kod: `tajnik@` u konzoli, Članovi, pismo s kodom): upiši kod (ili na mobitelu **Skenirajte QR
  kod**, redak ispod polja) → **Provjerite kod** (dolje) → **Član iz pisma** (ime krupno, datum rođenja) → **Dalje** → **Ja sam:** (tap
  ide dalje; za člana od 16–17 godina prije toga **Tko ste ovom članu?**) → stranica **„Povezati se s članom … (NK Primjer)?”** s „Kod
  vrijedi jednom; vezu može ukinuti tajnik kluba.” i **Odustani · Poveži se**. **Odustani** vraća korak natrag, ništa nije povezano;
  **Poveži se** → ✅ stranica kao prije (**Otvorite članstvo** / **Potvrdite privole**, **Imam još jedan kod**). Isti kod ponovno: odbijen.
- [ ] **Skenirajte QR kod**: naslov i tipke (✕, **Dopustite kameru** / **Otvorite postavke**) rastu s Postavke › Prikaz › Veličina.
- [ ] **Izbornik → Više → Prijava kluba**: OIB kluba → **Potraži** (dolje) → podaci (svaki je redak, tap ga otvara za ispravak, **Gotovo**)
  → **Točno** → pravni oblik → PDV → porez na dobit → knjigovodstvo (na sva četiri ispod piše što to znači za klub; **Dvojno** mijenja
  tekst) → godina osnivanja (prazno: **Dalje** ne radi i piše „Upišite godinu osnivanja …”) → **Vaša uloga u klubu** (ništa unaprijed
  odabrano; tap ide dalje; za tajnika/blagajnika još e-pošta predsjednika) → napomena → **Pošalji zahtjev**. Na prvoj stranici je zahtjev
  redak „Čeka odobrenje”; tap → njegova stranica.
- [ ] U pregledniku (`http://<IP Maca>:8095`, na širini mobitela i laptopa): kod se upisuje (nema skenera), ostalo isto; Esc vraća
  korak natrag.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Moji klubovi, pozivnica, kod za povezivanje, prijava kluba — sve se dohvaća palcem, tipke su
  dolje.

### Zadatak 59: Jednom rukom, korak 14 od 21: Moja djeca, Članstvo, liječnička svjedodžba, Popis članova (9.12.2026.)

Četrnaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Moja djeca, Članstvo, Popis članova”): u **Moja djeca**
je **Dodaj dijete** velika tipka na dnu (plavi **+** gore je otišao), poziv druge osobe je pločica, a svako dijete redak. Na stranici
djeteta svaki klub je **pločica** koja otvara stranicu kluba: sljedeći termini s **Dolazim · Ne dolazim** (u djetetovoj boji, prva dva
kao na Početnoj, treći redak), pa redovi **Dolasci**, **Članarina**, **Liječnička svjedodžba** (stanje riječima) i **Privole**.
**Odrasle osobe uz dijete** su redak → stranica: svaka osoba je redak → njezina stranica s **Postavi kao roditelja / skrbnika**,
**Ukloni**, **Ukloni mene** – svaka pita na stranici, istim riječima kao prije; tamo su i **Pozivi koji čekaju** i **Dodaj odraslu osobu**
na dnu. Oba obrasca idu **pitanje po pitanje**, a „mama” i „tata” više nisu unaprijed odabrani. **Odbij** poziv sada pita. **Članstvo**
je odgovor s podacima i redovi koji otvaraju svoje stranice; **Ispravak podataka** je pitanje po pitanje. **Liječnička svjedodžba** je
stranica: stanje krupno riječima, pregledi kao redovi, **Upiši datum pregleda** → datum s − / + (ili upisan) → vrijedi do → privola →
**Spremi**; **Potvrdi s papira** sada pita. **Popis članova**: klub i „Članova: n” gore, članovi u jednoj kartici. **Tko što vidi isto
je**, a i čitanja zdravstvenih podataka: trener jednim tapom na redak ima jedan zabilježeni uvid, kao prije. **Samo JavaScript**: nije
potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (932 testa; prije 891).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik → Moja djeca**: **Dodaj dijete** je velika tipka na dnu; Luka je redak
  („vi ste mama · 10 g. · …”); na dnu **Što je ovo?** s rečenicom „Nema obiteljskog računa …” i člankom **Kako: Dodajte dijete …**.
- [ ] Otvori Luku: gore ime i dob, „Vi ste: mama (roditelj / skrbnik)”; pločica **NK Primjer · U11** („Sljedeći: …”) otvara stranicu
  kluba: dva sljedeća termina s **Dolazim · Ne dolazim** (zelena traka i „LUKA” – njegova boja kao u Rasporedu), treći kao redak, pa
  redovi **Dolasci** („Ovaj mjesec: …”, tap → mjesec, sezona), **Članarina** („Otvoreno: …”), **Liječnička svjedodžba** (desno riječ,
  npr. „Uskoro istječe”, ispod datum) i **Privole**.
- [ ] Luka → **Odrasle osobe uz dijete** (desno broj, ispod imena) → baka → **Ukloni** pita na stranici („Ukloniti osobu?” · Odustani ·
  Ukloni), kao prije; **Odustani** vraća natrag. Na sebi („(vi)”) je samo **Ukloni mene**.
- [ ] Na stranici odraslih **Dodaj odraslu osobu** (dolje): e-pošta → ime (nije obavezno) → **Tko je osoba djetetu?** (ništa nije
  odabrano; tap ide dalje) → razina (odabrana prema odnosu) → **Za koju djecu?** (Luka već označen) → **Pošalji poziv**; poziv je pod
  **Pozivi koji čekaju**, a tap na njega → **Povuci** pita.
- [ ] **Dodaj dijete**: ime i prezime → datum rođenja (dd.mm.gggg) → **Tko ste vi djetetu?** (mama · tata · skrbnik, ništa nije
  odabrano) → **Dodaj dijete**; završiš na stranici novog djeteta s „… je dodan(a).”. (Na testnoj bazi; dijete se ne briše samo.)
- [ ] Luka → pločica kluba → **Liječnička svjedodžba** otvara **Članstvo**: gore ime i „članstvo vašeg djeteta · NK Primjer”,
  podaci (OIB samo „klub ga ima”), pa redovi **Grupe, Dolasci, Liječnička svjedodžba, Odrasle osobe, Tko plaća članarinu, Moji kontakt
  podaci, Ispravak podataka, Istupanje iz kluba**. **Liječnička svjedodžba** → stanje krupno riječima, pregledi kao redovi, **Tko je
  gledao zdravstvene podatke** je redak; **Upiši datum pregleda** → datum − / + (ili **Upišite datum**) → **Dalje** → vrijedi do →
  **Dalje** → privola uključena → **Spremi**: novi pregled „unio roditelj · nije potvrđeno”.
- [ ] Članstvo → **Ispravak podataka**: „Što ispravljate?” (označi npr. Prezime) → novo prezime → napomena → **Pošaljite ispravak
  tajniku**; pod **Moji zahtjevi** „čeka tajnika”. **Istupanje iz kluba** → tipka na dnu pita („Istupanje iz kluba” · Odustani ·
  Pošaljite zahtjev) – na testnoj bazi tapni **Odustani**.
- [ ] Prijavi se kao `baka.horvat@naterenu.test`: Luka ima samo raspored i dolaske (bilješka pratnje, nema redaka Članarina,
  Liječnička svjedodžba, Privole ni Vlastiti račun), kao prije; u Članstvu nema retka Liječnička svjedodžba.
- [ ] Prijavi se kao `trener1@naterenu.test`, način **Klub**, **Grupe → U11 → Luka Horvat → Liječnička svjedodžba** (jedan uvid):
  pregled koji je unio roditelj → **Potvrdi s papira** sada pita („Potvrditi pregled s papira?” · Odustani · Potvrdi s papira).
  **‹ Natrag** pa opet **Liječnička svjedodžba**: isti podaci, bez novog uvida.
- [ ] Prijavi se kao `dino.maric@naterenu.test` (16 godina): **Izbornik → Moji klubovi** → svoje članstvo: podaci i redovi kao gore;
  s roditeljima uz sebe **Pristup roditelja** je redak s prekidačem.
- [ ] Pomoć → „Dodajte dijete i pozovite drugu odraslu osobu”: koraci odgovaraju aplikaciji (pitanje po pitanje; poziv se povlači na
  stranici Odrasle osobe uz dijete).
- [ ] U pregledniku (`npm run web`, uski i široki prozor): Moja djeca, stranica kluba, Članstvo i liječnička svjedodžba isto; **Esc**
  vraća razinu po razinu.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Moja djeca, dijete, stranica kluba, odrasle osobe, članstvo, liječnička svjedodžba – palcem,
  bez druge ruke.

### Zadatak 58: Jednom rukom, korak 13 od 21: Članarine, Uplatnica, Privole (9.12.2026.)

Trinaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Članarine, Uplatnica, Privole”): **Članarine i uplate**
pokazuju svakog člana kao redak, a na stranici člana gore je „Ukupno za platiti: …” i stanje riječima; **svaka otvorena članarina je
redak koji otvara Uplatnicu** (dosad tipka **Plati**). **Ostala terećenja**, **Uplate** (s **Potvrda o uplati (PDF)**) i **Kartica** su
pod **Više**. Na **Uplatnici** su iznos i rok krupno, barkod kao i dosad, a podaci za plaćanje su **redovi: tap na redak kopira**;
**Podijeli PDF** je velika tipka na dnu, **Podijeli sliku barkoda** pod Više. U **Privolama** ono što nedostaje dolazi **pitanje po
pitanje** s cijelim tekstom i **Pristajem · Ne pristajem** (obavijest i pravila: **Potvrđujem**), na kraju **Spremite odgovore** – „ne” se
sada bira, više se ne upisuje samo od sebe; svaka neobavezna privola je redak s prekidačem, a tekstovi i povijest su pod **Više**.
**Tko što vidi isto je.** Kopiranje poziva na broj s Početne i dalje su tri tapa, dvije privole koje nedostaju također. **Samo
JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (891 test; prije 854).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik → Članarine i uplate**: svaki član je redak („Luka Horvat” · „NK
  Primjer”, desno „Otvoreno: …” crveno i „dospjelo …”; tvoje „· ja”), ispod rečenica „Novac ide izravno na račun kluba. …”, na dnu
  **Što je ovo?** s uvodom.
- [ ] Tap na **Luka Horvat**: gore krupno „Ukupno za platiti: …”, ispod „Luka Horvat · NK Primjer” i crveno „duguje dugo: …”. Pod
  **Za platiti** svaka otvorena članarina je redak s nazivom, iznosom i rokom („dospjelo 15. 11. 2026.” crveno ili „dospijeva …”).
- [ ] Tap na članarinu otvara **Uplatnicu**: krupno iznos i „Rok plaćanja: …”, kartica s klubom, članom i članarinom, barkod (crno na
  bijelom, i u tamnoj temi), pa pod **Podaci za plaćanje** redovi **Primatelj, IBAN, Model i poziv na broj, Iznos, Opis plaćanja** –
  tap bilo gdje na redak kopira, desno 2 sekunde piše zeleno „Kopirano” (IBAN se zalijepi bez razmaka). Ispod „Šifra namjene: OTHR” i
  „Novac ide izravno na račun kluba NK Primjer; …”. **Podijeli PDF** je na dnu i otvara dijeljenje, **Više → Podijeli sliku barkoda**
  isto; **Što je ovo?** ima uputu za skeniranje barkoda.
- [ ] S **Početne**: pločica **Za platiti** → članarina → redak **Model i poziv na broj**: tri tapa, kao prije (pločica, Plati, Kopiraj).
- [ ] Na stranici člana **Više → Kartica (n)**: sve stavke po datumu sa „saldo …”. **Što je ovo?** sada kaže „Uplate s izvatka banke i u
  gotovini vide se ovdje čim ih klub upiše.” (dosad je pisalo da će se vidjeti kad klub počne uvoziti izvatke).
- [ ] Blagajnik (`blagajnik@naterenu.test`, Klub › član Luka › Članarine › **Naplati gotovinu**) naplati 5,00 €: mami se odmah pojavi
  **Više → Uplate (1)**: „Uplata u gotovini · … · potvrda n/2026” i redak **Potvrda o uplati (PDF)** koji otvara dijeljenje. Plaćeno
  terećenje (ako ga ima) je pod **Više → Ostala terećenja** s riječju „plaćeno”.
- [ ] **Izbornik → Više → Privole**: Luka je redak („Uključeno 2 od 6 neobaveznih privola”). Na njegovoj stranici svaka privola je redak
  sa stanjem ispod naziva („da, od 2. 12. 2026. · Ana Horvat” zeleno, „ne, od …” crveno): obavijest i pravila otvaraju svoj tekst,
  neobavezne su redak s prekidačem („Uključeno” / „Isključeno”). Tap na redak **Društvene mreže kluba** odmah sprema (bez pitanja, kao
  dosad); **Više → Povijest** pokazuje novi zapis iznad staroga. **Više → Tekstovi privola** → privola: cijeli tekst s „nacrt, verzija
  teksta …”. **Pravila kluba ↗** otvara PDF pravila (ako je obrazac kluba zatvoren, redak kaže da ga otvorite u pregledniku).
- [ ] Prijavi se kao `mama.babic@naterenu.test` (Nika još nema nijednu privolu): **Izbornik → Više → Privole → Nika Babić**: pod **Čeka
  vaš odgovor** „Pitanje 1 od 8”, „Obavijest o obradi …” s cijelim tekstom i **Potvrđujem**; tap vodi na sljedeće pitanje (**‹ Natrag**
  vraća jedno po jedno), neobavezne imaju **Pristajem · Ne pristajem**. Na kraju „Vaši odgovori” s odgovorom uz svaku svrhu i
  **Spremite odgovore** na dnu; nakon spremanja nema više „Čeka vaš odgovor”, a stanja pišu „da” / „ne” prema odabiru. Dva pitanja koja
  nedostaju su tri tapa (Pristajem, Pristajem, Spremite odgovore), kao prije (dva prekidača i Spremite odgovore).
- [ ] Prijavi se kao `dino.maric@naterenu.test` (16 godina): **Izbornik → Više → Privole → Dino Marić**: na vrhu „Do 18. godine
  privole za vas potpisuje roditelj ili skrbnik. Ovdje vidite što je potpisano.”, nema pitanja ni prekidača; svaka privola je redak
  sa stanjem koji otvara tekst.
- [ ] Prijavi se kao `baka.horvat@naterenu.test`: **Članarine i uplate** kaže „Ovdje će biti članarine kad vas klub poveže s članom …”
  (Luka nije na popisu), **Privole** su prazne, kao prije.
- [ ] U pregledniku (`npm run web`, uski i široki prozor): Članarine, Uplatnica i Privole isto; **Podijeli PDF** preuzme datoteku;
  **Esc** vraća razinu po razinu.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Članarine, Uplatnica, Privole – palcem, bez druge ruke.

### Zadatak 57: Jednom rukom, korak 12 od 21: Glas kluba: ankete i odluke (9.12.2026.)

Dvanaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Glas kluba”): **Anketa** na vrhu uvijek ima „Anketa:
savjetodavno, nije odluka kluba”, pitanje je krupno, a odgovori su velike tipke (ili redovi s ✓ kad ih smijete odabrati više).
**Pošaljite odgovor** je velika tipka na dnu i otvara stranicu „Poslati odgovor?” s vašim odgovorom i **Odustani · Pošalji odgovor**:
odgovor se šalje jednom, kao i prije. **Rezultati** i **Tko je što odabrao** su redovi koji otvaraju svoje stranice, a **Zatvorite
anketu** je pod **Više** i sada pita prije zatvaranja. **Nova anketa** pita jedno po jedno (pitanje, odgovori, kome, kako) pa
pokaže sažetak s brojem osoba i **Postavite anketu**. **Izbornik › Više › Odluke** u načinu Klub pokazuje odluke aktivnog kluba;
odluka se samo čita, tekst prati Veličinu. **Tko što vidi isto je.** Odgovor na anketu s Početne i dalje je četiri tapa. **Samo
JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (854 testa; prije 814).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. Na **Početnoj**, pod **Otvorene ankete**, otvori „Jeste li zadovoljni terminima
  treninga ove sezone?”: na vrhu je „Anketa: savjetodavno, nije odluka kluba” s rečenicom ispod, pitanje je krupno, ispod „NK Primjer ·
  Zoran Predsjednić, predsjednik · …”, „anonimno · jedan odgovor · rezultati nakon odgovora”, „otvorena do …” i „Pitani ste kao: …”.
  Odgovori su velike tipke; **Pošaljite odgovor** je na dnu, siv s „Odaberite jedan odgovor” iznad dok ništa nije odabrano.
- [ ] Odaberi **Djelomično** → **Pošaljite odgovor**: otvara se stranica „Poslati odgovor?” s „Vaš odgovor: Djelomično”, rečenicom
  „Odgovor se šalje jednom i ne može se promijeniti. Odgovarate u svoje ime (ne za svako dijete posebno).” i **Odustani · Pošalji
  odgovor** na dnu. **Odustani** (i ‹ Natrag, povlačenje s lijevog ruba) vraća na pitanje s odabranim odgovorom. **Pošalji odgovor**:
  piše „Vaš odgovor: Odgovorili ste … Anketa je anonimna …” zelenim slovima. Od Početne to su četiri tapa (anketa, odgovor, Pošaljite
  odgovor, Pošalji odgovor), kao i prije.
- [ ] Ispod je redak **Rezultati** („odgovorilo n od m”): otvara stranicu s napomenom, pitanjem i svakim odgovorom („Djelomično · 2
  (100 %)” s trakom). Na anketi „Koja boja novih trening-majica za U11?” (više odgovora) odgovori su redovi s ✓, a dok ne odgovoriš
  piše „Rezultati se vide nakon što odgovorite.”
- [ ] Zatvorena anketa „Koji dan vam odgovara za godišnju skupštinu kluba?”: „Odgovorili ste …: Subota, 12. prosinca u 11 sati”,
  **Rezultati** (s ✓ uz tvoj odgovor) i pod **Više** **Ova anketa je savjetovala odluku kluba** koja otvara **Odluke kluba**.
- [ ] **Izbornik → Više → Odluke kluba**: odluke kao redovi („2/2026 · Visina članarine …”, „Upravni odbor · 20. 10. 2026. ·
  zamijenjena odlukom 4/2026”, više nisu blijede); **Što je ovo?** na dnu ima uvodni tekst. Odluka 2/2026: gore redak
  „zamijenjena odlukom 4/2026” koji otvara 4/2026; ondje redak „ispravlja odluku 2/2026”. Odluka 3/2026: redak **Savjetodavna anketa**
  s pitanjem, „odgovorilo 5 od 9 · Anketa: savjetodavno, nije odluka kluba” otvara anketu. Odluka se samo čita (nema ispravka ni
  glasanja); **Postavke › Prikaz › Veličina → Veća**: tekst odluke sada raste (dosad je ostajao isti).
- [ ] Prijavi se kao `baka.horvat@naterenu.test`: na Početnoj nema anketa, kao prije; **Izbornik → Više → Odluke kluba** piše „Niste
  član nijednog kluba (ni roditelj člana).”
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub: **Izbornik → Ankete** ima traku kluba, „Ankete: 0” s „Anketa: savjetodavno,
  nije odluka kluba” ispod i **＋ Nova anketa** na dnu. Ona pita jedno po jedno: **Pitanje** (napomena na vrhu) → **Dalje** →
  **Ponuđeni odgovori** (✕ uz svaki, **＋ Dodajte odgovor**; s praznim odgovorom **Dalje** je siv s razlogom iznad) → **Kome?** (U9 i U11
  kao redovi s ✓, **Roditelji i skrbnici** (dosad „Roditelji i pratnja”), **Igrači**, **Treneri** kao redovi s prekidačem; bez grupe
  „Odaberite grupe.”) → **Kako?** (više odgovora, anonimno, **Nakon odgovora · Nakon zatvaranja**, 1 · 3 · 7 · 14 · 30 d.) → sažetak:
  redovi Pitanje, Odgovori, Koga pitate, Kako (tap vraća na taj korak, **Gotovo** natrag na sažetak), „Anketu će dobiti n osoba (svatko
  jednom)” i **Postavite anketu** na dnu. Nakon slanja otvori se anketa.
- [ ] S upisanim pitanjem **‹ Natrag** na prvom koraku pita „Odbaciti anketu?” (**Odustani · Odbaci**); bez ičega upisanog samo zatvori.
- [ ] Na svojoj anketi **Više → Zatvorite anketu** sada otvara stranicu „Zatvoriti anketu?” s „Odgovori se više ne primaju, a
  rezultate vide svi koje ste pitali.” i **Odustani · Zatvori anketu** (dosad se zatvarala odmah).
- [ ] Prijavi se kao `tajnik@naterenu.test`, način Klub: **Izbornik → Ankete** pokazuje sve tri ankete kluba (stanje riječima,
  „odgovorilo n od m”); zatvorena anketa tajnika ima redak **Tko je što odabrao (9)** koji otvara stranicu s imenima i odgovorima.
  **Izbornik → Više → Odluke** ima traku kluba i pokazuje odluke aktivnog kluba (dosad svih klubova).
- [ ] Prijavi se kao `predsjednik@naterenu.test`, način Klub: **Izbornik → Više → Odluke** pokazuje i 1/2026 (samo uprava); njegova
  anonimna anketa piše „Anketa je anonimna: veza osobe i odgovora se ne čuva, pa nema ni popisa imena.” U **Nova anketa › Kome?**
  ima **Cijeli klub · Sekcije · Grupe**; uz **Sekcije** bez odabrane sekcije piše „Odaberite sekcije.” (dosad „Odaberite grupe.”).
- [ ] U pregledniku (`npm run web`, uski i široki prozor): anketa, njezina stranica „Poslati odgovor?”, Nova anketa korak po korak i
  odluke isto; **Esc** vraća korak po korak.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): anketa od Početne do poslanog odgovora, palcem, bez druge ruke.

### Zadatak 56: Jednom rukom, korak 11 od 21: obavijesti kluba: obavijest, popis i nova obavijest (8.12.2026.)

Jedanaesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Announcements”): **Nova obavijest** je jedno pitanje,
poruka: **Naslov** (kursor je već u njemu) i **Tekst** na stranici, a **Pošalji** je velika tipka na dnu, iznad tipkovnice, s
razlogom iznad nje dok nešto nedostaje. **Kome** je redak s već odabranom publikom kao i prije i brojem osoba („U11 · roditelji ·
14 osoba”) koji otvara **Kome?**; **Slike** i **Važna obavijest** su pod **Više**. Brza obavijest vlastitoj grupi od Danas je pet
tapova (prije šest). **Obavijest** gore ima naslov i autora, tekst prati Veličinu, privitci su redovi, a **Prije ispravka**, **Tko je
pročitao**, **Ispravi** i **Povuci obavijest** (sada pita na svojoj stranici, s **Odustani**) su pod **Više**. **Obavijesti kluba**
imaju traku kluba i **＋ Nova obavijest** na dnu. **Tko što vidi isto je**; otvaranje obavijesti broji se kao pročitano jednom, kao
i prije. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje); fingerprint
je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (814 testova; prije 787).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub. **Poruke → Obavijesti → ＋ Nova obavijest**: kursor je već u **Naslov**
  i tipkovnica je gore; upiši naslov, tapni **Tekst** (ili Return na tipkovnici), upiši; **Pošalji** je na dnu iznad tipkovnice.
  Dok naslov ili tekst nedostaje, tipka je siva i iznad nje piše zašto („Upišite naslov (barem 3 znaka).”). **Pošalji** zatvori
  obrazac i otvori poslanu obavijest. Od Danas to je pet tapova (Poruke, Obavijesti, ＋ Nova obavijest, Tekst, Pošalji; prije šest).
  (Demo `trener1@` vodi U9 i U11, pa grupu prvo odabere u **Kome?**: s jednom grupom ona je već odabrana.)
- [ ] Redak **Kome** pokazuje publiku i broj („U11 · roditelji · 14 osoba”, s dvije grupe „nije odabrano”); tap otvara **Kome?**:
  grupe kao redovi s ✓ („Članova: 12”), **Roditelji i pratnja**, **Igrači**, **Treneri** kao redovi s prekidačem i opisom, ispod
  „Obavijest će dobiti n osoba.” s kanalima, pa **Gotovo** na dnu. **Uprava** i **Cijeli klub · Sekcije · Grupe** trener nema.
- [ ] **Više → Slike (0 od 5)** → **Odaberite slike** na dnu: odabrane slike su redovi sa sličicom i crvenim **Ukloni** (tap
  uklanja tu jednu); s pet slika tipka je siva s „Najviše 5 slika.”. **Važna obavijest** je redak s prekidačem (Uključeno /
  Isključeno) i opisom ispod naslova.
- [ ] S upisanim naslovom ili tekstom **‹ Natrag** (i povlačenje s lijevog ruba) pita „Odbaciti obavijest?” (**Odustani ·
  Odbaci**); bez ičega upisanog samo zatvori.
- [ ] Poslana obavijest (autor): gore naslov (s ❗ kad je važna) i „NK Primjer · Ime, trener · vrijeme”, tekst u kartici, privitci
  kao redovi (📎 naziv ↗), **Za** (i kod primatelja **Dobili ste je kao**). **Postavke › Prikaz › Veličina → Veća**: tekst obavijesti
  sada raste s ostalim (dosad je ostajao isti). **Više → Tko je pročitao** („Otvorilo n od m” desno) otvara stranicu: gore
  „Otvorilo n od m” i „E-poštom poslano: k”, pa osobe (✓ / ○, ime, kako su u publici, „Otvoreno …” zeleno ili stanje e-pošte),
  nikad e-pošta ni telefon.
- [ ] **Više → Ispravi** otvara isti obrazac samo s Naslovom i Tekstom, napomenom da se ispravak ne skriva i **Spremi ispravak**
  na dnu; nakon spremanja obavijest ima „✎ Ispravljeno …”, a **Više → Prije ispravka (1)** pokazuje stari naslov i tekst.
- [ ] **Više → Povuci obavijest**: stranica „Povući obavijest?” s objašnjenjem, poljem **Razlog (nije obavezno)** i **Odustani ·
  Povuci obavijest** (dosad je bila ploča bez Odustani). Nakon povlačenja gore crveno „Obavijest je povukao/la …”.
- [ ] Prijavi se kao `mama.horvat@naterenu.test`: obavijest je na Početnoj (i u **Poruke → Obavijesti** s „Novo”); otvaranje je
  broji kao pročitanu, jednom (kod autora „Otvorilo 1 od …”; drugo otvaranje broj ne mijenja). Nema **Više** s Ispravi ni Tko je
  pročitao. Povučena obavijest pokazuje samo „Obavijest je povučena: tekst i privitci više nisu dostupni.”.
- [ ] Kao `baka.horvat@naterenu.test` (pratnja): obavijest grupe se otvara isto, **Dobili ste je kao: baka · Luka Horvat**; i ona ima **Više → Prije ispravka** kad je obavijest ispravljena.
- [ ] Kao `predsjednik@naterenu.test`, način Klub: **Izbornik → Obavijesti kluba**: traka kluba gore, „Obavijesti: n”, svaka
  obavijest redak („povučeno · otvorilo 0/34 · …”, desno crveno **❗ Važno** za važnu), **＋ Nova obavijest** na dnu. U obrascu
  **Kome** odmah piše „Cijeli klub · roditelji · n osoba”; **Kome?** ima traku **Cijeli klub · Sekcije · Grupe** i **Uprava**.
  Povlačenje popisa prema dolje osvježi ga bez praznog ekrana.
- [ ] U pregledniku (`npm run web`, na širini mobitela i laptopa): obrazac isto, **Pošalji** ostaje vidljiv na dnu; na laptopu
  sve je u stupcu na sredini; Esc s upisanim naslovom pita „Odbaciti obavijest?”.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): nova obavijest od Danas do poslane (Poruke, Obavijesti, ＋ Nova obavijest, Tekst,
  Pošalji) palcem, bez posezanja na vrh ekrana; Kome? i Gotovo isto.

### Zadatak 55: Jednom rukom, korak 10 od 21: Poruke: o razgovoru, nova poruka, anketa u razgovoru, fotografije, obavijesti i ankete (8.12.2026.)

Deseti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Poruke”): **O razgovoru** su redovi (**U razgovoru: n** →
članovi → stranica člana s **Ukloni iz razgovora**, **Dodajte osobe**, **Utišaj razgovor** kao prekidač, **Naziv razgovora**,
**Izađi iz razgovora**, **Obriši razgovor kod mene**), a sve što briše, uklanja ili dodaje **pita na stranici** (dosad je **Dodaj
odabrane** dodavao odmah, a ✕ za uklanjanje bio sitan). **Nova poruka**: osobe su redovi s razlogom („roditelj · Luka”), osoblje ima
traku **Nova poruka · Novi razgovor**, ponuda **Poruka igraču i roditeljima** je stranica s **Odustani**, a maloljetni igrač koji
dodirne trenera više ne stane u slijepoj ulici. **Anketa u razgovoru** pita jedno pitanje po stranici i piše zašto još ne ide dalje.
U pregledniku fotografija su **‹ Prethodna** · **Sljedeća ›** i veliki **✕**. U **Obavijestima** i **Anketama** su **＋ Nova
obavijest** i **＋ Nova anketa** velike tipke na dnu, a neuspjelo učitavanje to kaže. **Tko što vidi isto je**; jedan poziv više
samo kad maloljetni igrač dodirne trenera. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i
ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (785 testova; prije 731).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub. **Poruke** → **U11** → **ⓘ**: gore naslov („U11”) i klub, ispod pravilo
  razgovora grupe i kartica o maloljetnicima (tekst), pa redovi. **U razgovoru: 6** otvara članove: svaki je redak s imenom i
  razlogom („mama · Luka”), a roditelji koje je aplikacija dodala sama imaju „🔒 dodan sam”; tap na člana otvara njegovu stranicu
  (ime i razlog, nikad kontakt). **Utišaj razgovor** je redak s prekidačem i riječju Uključeno / Isključeno; tap bilo gdje na retku
  ga mijenja.
- [ ] Na vlastitom razgovoru (✏️ → **Novi razgovor**, ili **Turnir Poreč**): **ⓘ** → **Dodajte osobe** → odaberi jednu ili više osoba
  (✓ desno) → **Dodaj odabrane** pita „Dodati odabrane osobe (n)?” s „… Uz maloljetnog igrača dolaze i njegovi roditelji.” (dosad bez
  pitanja). **U razgovoru** → drugi član (ne roditelj s 🔒) → **Ukloni iz razgovora** na dnu pita „Ukloniti … iz razgovora?”
  (**Odustani · Ukloni**). Roditelj s 🔒 nema tu tipku.
- [ ] Na istom razgovoru **Naziv razgovora** → upiši novi naziv → **Spremi** na dnu (dosad gore desno); dok je naziv isti piše
  „Upišite novi naziv.”. **Izađi iz razgovora** i **Obriši razgovor kod mene** pitaju na stranici, istim riječima kao prije.
- [ ] **✏️ Nova poruka**: gore **Nova poruka · Novi razgovor** (traka, samo osoblje), ispod pravilo („Privatno pišete odraslima. …”),
  polje za traženje (veće), pa osobe kao redovi s razlogom („trener · U11”, „roditelj · Luka · U11”, „igrač · U13 · maloljetan”). Tap
  na maloljetnog igrača (npr. Dino Marić) otvara stranicu **„Privatni razgovor s maloljetnikom nije dopušten”** s **Odustani · Poruka
  igraču i roditeljima** (dosad prozor). Trener koji nije u Dinovoj grupi nakon tipke dobije na istoj stranici crveno „Poruku igraču i
  roditeljima šalje trener igračeve grupe, tajnik ili predsjednik.”.
- [ ] **Novi razgovor**: **Naziv razgovora** → **Dalje** → „Tko je u razgovoru?” (redovi s ✓) → **Otvori** na dnu (dok nitko nije
  odabran piše „Odaberite barem jednu osobu.”).
- [ ] Prijavi se kao `dino.maric@naterenu.test` (16 godina): **✏️ Nova poruka** → tap na trenera ili nekoga iz uprave: umjesto tišine
  otvori se stranica „Privatni razgovor s maloljetnikom nije dopušten”; ako s tom osobom već postoji razgovor s tvojim roditeljima,
  nudi **Otvori razgovor s roditeljima**, inače piše rečenicu kluba i **Natrag**.
- [ ] U razgovoru **＋ → Anketa**: **Pitanje** (polje je odmah aktivno) → **Dalje** → **Odgovori** (Return prelazi na sljedeći, **✕**
  uz svaki od tri nadalje, **＋ Dodaj odgovor** redak) → **Dalje** → **Jedan ili više odgovora?** (**Jedan odgovor · Više
  odgovora**) → **Dalje** → **Anketa se zatvara** (Ručno, Za 1 sat, …) → **Pošalji**. Dok nešto nedostaje, iznad tipke piše zašto
  („Upišite pitanje.”, „Upišite barem dva različita odgovora.”). **‹ Natrag** ide korak natrag; s upisanim pitanjem ili odgovorom
  na prvom koraku pita **„Odbaciti anketu?”**.
- [ ] Fotografija u razgovoru u kojem su dopuštene (npr. **Stožer**): tap na sliku otvara preglednik: gore „1 / 2” i veliki okrugli
  **✕**, dolje **‹ Prethodna** i **Sljedeća ›** (na kraju siva); povlačenje i dalje radi, tap na sliku zatvara.
- [ ] **Poruke → Obavijesti**: na dnu velika tipka **＋ Nova obavijest** (samo za one koji smiju: način Klub, predsjednik, tajnik,
  trener, voditelj ekipe); obavijesti su redovi, neotvorena podebljana s „Novo”, važna s „❗ Važno” desno. **Ankete** isto s **＋ Nova
  anketa**, a ispod trake piše „Anketa: savjetodavno, nije odluka kluba”; anketa koja čeka odgovor ima „čeka vaš odgovor”. Kao
  `mama.horvat@naterenu.test` tih tipki nema, a redovi su isti.
- [ ] Bez mreže (izvanmrežni način isključen, Wi-Fi i mobilni podaci isključeni), pa otvori aplikaciju: **Obavijesti** kažu
  „Obavijesti se nisu učitale.” i nude **Pokušajte ponovno** (dosad „Još nema obavijesti.”); **Ankete** isto. Vrati mrežu → **Pokušajte
  ponovno** učita popis.
- [ ] U pregledniku (Metro ili build, 393 pt i laptop): O razgovoru, Nova poruka, anketa i Obavijesti isto, u stupcu na sredini;
  **Esc** vraća korak (u anketi s upisanim tekstom pita „Odbaciti anketu?”). Fotografije se u pregledniku ne učitaju (preglednik
  ne šalje prijavu uz sliku, i prije): preglednik slika piše „Fotografija se nije učitala.”, tipke ‹ › i ✕ rade.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4), palcem desne ruke: O razgovoru (redovi i pitanja na dnu), Nova poruka (osobe i stranica
  „Poruka igraču i roditeljima”), anketa korak po korak, preglednik fotografija (‹ › i ✕), Obavijesti / Ankete s tipkom na dnu.

### Zadatak 54: Jednom rukom, korak 9 od 21: Poruke: popis, razgovor, poruka i pisanje (8.12.2026.)

Deveti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Poruke”): **Razgovori · Obavijesti · Ankete** su jedna traka
od tri dijela (dosad jedan ispod drugog), svaki razgovor je redak (nepročitani podebljan, s brojem), a **tap na poruku otvara
stranicu poruke** (dosad sve samo dugim pritiskom): **Reakcija**, **Odgovori**, **Kopiraj**, **Prijavi poruku**, **Obriši za mene**,
**Obriši za sve**. Prijava nakon razloga još pita „Prijaviti poruku?”. Polje za pisanje i tipke **＋** i **↑** su veće, a izlaz s
napisanom porukom pita „Odbaciti poruku?”. Sistemske poruke pišu riječima, „… piše” nestaje. **Tko što vidi isto je** (pravila
reda poruke su ista kao u starom izborniku), pozivi poslužitelju su isti. O razgovoru, Nova poruka, obrazac ankete, preglednik
fotografija te Obavijesti i Ankete idu u zadatku 55. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra:
`npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (731 test; prije 673).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Poruke**: gore **Razgovori · Obavijesti · Ankete** u jednom retku (prije su
  bili jedan ispod drugog), s brojem nepročitanih u zagradi. Svaki razgovor je redak: znak vrste ili početno slovo, naslov („U11”,
  „U11 · roditelji”, „Tomislav Trenerić”), ispod zadnja poruka („Vi: …”, „Petra Kovač: …”), desno vrijeme. Razgovor s nepročitanim
  porukama ima **podebljan naslov i broj** (VoiceOver: „nepročitano: 4”); utišan razgovor u retku piše „🔕 utišan”, a broj je siv.
- [ ] Otvori **U11**: dan („Jučer”, „Danas”) je veći, ⓘ (O razgovoru) je okrugla tipka gore desno. Kao `dino.maric@naterenu.test`
  otvori **Turnir Poreč**: sistemska poruka piše riječima „Tina Jurić otvara razgovor” (dosad „chat.sysCreated”; dodani, uklonjeni,
  izlazak i novi naziv isto riječima).
- [ ] **Tap** na poruku (ne dugi pritisak) otvara stranicu **Poruka**: gore ime pošiljatelja i vrijeme, poruka cijela, pa redovi
  **Reakcija** (desno „Nema” ili vaša), **Odgovori**, **Kopiraj**, **Prijavi poruku** (na tuđoj), **Obriši za mene** (i **Obriši
  za sve** na svojoj poruci mlađoj od 24 sata). Dugi pritisak i dalje otvara istu stranicu. Na obrisanoj poruci je samo Obriši za
  mene.
- [ ] **Reakcija** → osam velikih tipki (dvije u retku); tap vrati u razgovor, a ispod poruke piše npr. „👍 1 · i vi” (reakcije su
  tekst, više nisu male tipke). Na stranici poruke vaša je reakcija označena („Vaša reakcija · dodir je uklanja”); tap na nju je makne.
- [ ] **Prijavi poruku** (na tuđoj poruci, npr. Ivana Horvata u U11) → **Zašto prijavljujete poruku?** (četiri velike tipke) → razlog
  → pitanje **„Prijaviti poruku?”** s **Odustani · Prijavi** (dosad je razlog odmah slao prijavu). Nakon **Prijavi** u razgovoru
  zeleno piše **„✓ Poruka je prijavljena”** i da je prijava otišla osobi za zaštitu djece u klubu i predsjedniku; tap ga skloni
  (dosad prozor s U redu). Kao `tajnik@naterenu.test`: **Izbornik → Više → Zaštita djece** pokazuje tu prijavu
  (od zadatka 63: u retku **Prijavljene poruke**, koji otvara svoju stranicu).
- [ ] **Obriši za mene** i **Obriši za sve** pitaju na stranici, istim riječima kao prije (Obriši za sve u razgovoru s djecom:
  „… kopija se čuva 90 dana za osobu za zaštitu djece u klubu.”). **Kopiraj** vraća u razgovor s „Kopirano.”, **Odgovori** u
  razgovor s trakom „Odgovor za: …” (njezin ✕ je velik).
- [ ] Polje za pisanje i tipke **＋** i **↑** su veće (okrugle, 44 pt), **↑** je sivo dok ništa nije napisano. S napisanom porukom
  **‹ Natrag** pita **„Odbaciti poruku?”** (**Odustani** ostaje u razgovoru s porukom, **Odbaci** izlazi); isto povlačenjem s
  lijevog ruba. Bez napisanog teksta izlazi bez pitanja.
- [ ] **＋** otvara stranicu **Dodaj** s redovima **Kamera**, **Galerija**, **Anketa** (dosad izbornik odozdo). Kao
  `trener1@naterenu.test` u U11 **Galerija** prije odabira slike crveno javi „Fotografije u razgovorima s maloljetnicima u ovom klubu
  nisu uključene.”, kao prije.
- [ ] Anketa u razgovoru (U11, „Tko ide na turnir …”): odgovori su veliki redovi, vaš s ✓, ispod „glasova: 2 · Vi, Ivan Horvat”;
  tap glasa, drugi tap na svoj odgovor ga povlači, kao prije. „Anketa: savjetodavno, nije odluka kluba” je na njoj. U zatvorenoj
  anketi i u razgovoru samo za čitanje redovi su sivi. **Zatvori anketu** (na svojoj otvorenoj anketi) sada je na stranici poruke.
- [ ] Dok druga osoba piše, ispod razgovora piše „… piše”; nestane oko 4 sekunde nakon što prestane (dosad je ostajalo).
- [ ] Kao `baka.horvat@naterenu.test`: **Poruke** → „Još nema razgovora. Razgovori grupe otvaraju se sami čim je dijete u grupi.”,
  kao prije. Bez mreže popis piše „Poruke se nisu učitale.” s **Pokušajte ponovno** (dosad bez ponovnog pokušaja).
- [ ] ✏️ gore na Poruke uvijek otvara **Nova poruka** (i na Obavijesti i Ankete; dosad je piscu otvarao obrazac obavijesti / ankete);
  **＋ Nova obavijest** i **＋ Nova anketa** su i dalje u svojim karticama (od zadatka 55: velike tipke na dnu kartice).
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub: **Poruke** → razgovor grupe **U11** → upiši → **↑**: četiri tapa, kao prije.
- [ ] Račun u dva kluba (ako ga imaš): u načinu Moje gore redak **Klub: Svi klubovi** → **Koji klub?** (velike tipke); odabir vrati na
  popis s razgovorima tog kluba (dosad mali gumbi u traci).
- [ ] U pregledniku (Metro ili build, 393 pt i laptop): tap mišem na poruku otvara stranicu poruke (bez držanja); **Esc** vraća
  korak (s napisanom porukom pita „Odbaciti poruku?”); sve u stupcu na sredini.
- [ ] Jednom rukom (ONE-HAND-DESIGN §4), palcem desne ruke: popis razgovora, razgovor (pisanje i ↑ dolje), stranica poruke i
  prijava do „Prijavi” na dnu, bez druge ruke.

### Zadatak 53: Jednom rukom, korak 8 od 21: novi termin i Moj profil trenera (8.12.2026.)

Osmi korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „The event form and Moj profil trenera”): **Novi termin**
pita jedno pitanje po stranici. Pita samo ono na što još nema odgovora: **Koja grupa?** (samo kad imaš više grupa; jedina grupa je
već odabrana) i **Gdje?**, pa je tu **sažetak**: dan (**Sutra**) i vrijeme (**17:00–18:30**) su njegovi redovi, kao i Vrsta, Naziv,
Okupljanje, Napomena, **Ponavlja se svaki tjedan** i **Pitaj tko dolazi** (prekidači), a **Spremi termin** je velika tipka na dnu.
Dan i vrijeme biraju se s − / +, bez tipkanja. Uobičajeni trening: **＋ Novi termin, mjesto, Spremi termin** (3 dodira; prije 4).
**Moj profil trenera**: gore ime i grupe, podaci kluba, **Upozorenja** i **Moji prijedlozi** kao redovi, **Predložite izmjenu** na dnu
→ **Što mijenjate?** (svako polje svoje pitanje). **Tko što vidi isto je**, pozivi poslužitelju su isti; termin se sprema s istim
podacima kao prije. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje);
fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (673 testa; prije 629).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub. **Danas → ＋ Novi termin**: s dvije grupe (U9, U11) prvo pitanje je
  **Koja grupa?** (redovi, tap označi ✓, **Dalje** na dnu; bez grupe ispod piše „Odaberite barem jednu grupu.”). Ako imaš samo
  jednu grupu, ona je već odabrana i prvo pitanje je **Gdje?**.
- [ ] **Gdje?**: ispod piše „⚽ Trening U11 · Sutra · 17:00–18:30”, a mjesta kluba su velike tipke (**Glavni teren**, **Pomoćni
  teren**, **Drugo mjesto**). Tap na mjesto otvara **sažetak**; **Drugo mjesto** otvara polje za upis.
- [ ] **Sažetak**: gore „⚽ Trening U11” i „Sutra · 17:00–18:30 · Glavni teren”, pa redovi **Grupe**, **Dan** („Sutra”, ispod
  cijeli datum), **Vrijeme**, **Mjesto**, **Vrsta**, **Naziv** („Prazno = vrsta i grupa …”), **Okupljanje prije početka** („Bez”),
  **Napomena**, **Ponavlja se svaki tjedan** (Isključeno), **Pitaj tko dolazi** (Uključeno) i **Rok i razlog** („2 h prije · razlog
  ne treba”), na dnu **Što je ovo?**; **Spremi termin** je velika tipka na dnu. Gornja traka više nema „Spremi”.
- [ ] **Dan** → **Koji dan?**: jedan red − / + mijenja dan za jedan („Danas”, „Sutra”, pa „16. prosinca”, preko kraja mjeseca i
  godine); **Gotovo** vraća na sažetak. **Drugi dan…** otvara polje s datumom kao „9.12.2026” (dan prvi): upiši npr. 24.12.2026 →
  **Gotovo**.
- [ ] **Vrijeme** → **U koliko sati?**: **Početak 17:00** i **Završetak 18:30**, − / + po 15 minuta (17:45 + → 18:00). Završetak
  prije početka: **Gotovo** je sivo, iznad piše „Završetak mora biti nakon početka.”. **Završava drugi dan (kamp, turnir)** otvara
  dan završetka (− / +) i **Završava isti dan**.
- [ ] **Vrsta** → šest velikih tipki (⚽ Trening … 📌 Događaj), tap vrati na sažetak. Uz 🏆 Utakmica pojavi se redak **Protivnik**
  (upis, **Gotovo**). **Okupljanje** → Bez · 15 · 30 · 45 · 60 min.
- [ ] Tapni **Spremi termin**: termin je u rasporedu. Ako se preklapa s drugim na istom mjestu (npr. U11 sutra u 17:00 na Glavnom
  terenu), otvori se **Spremljeno** s okvirom „⚠️ Preklapa se s drugim terminom na istom mjestu” i redovima preklapanja, redak
  **Promijeni vrijeme ili mjesto** (vraća na sažetak; ponovno spremanje mijenja isti termin, ne radi novi) i **Gotovo** na dnu.
- [ ] Na sažetku **Ponavlja se svaki tjedan** je prekidač: jedan tap ga uključi (dan u tjednu i „do” za 90 dana postave se sami),
  pa se pojavi redak **Dani i zadnji dan** („sri · do 9. ožujka”): dani u tjednu su redovi s prekidačem, **Do (zadnji dan)** − / +.
  **Rok i razlog**: Do početka · 2 h · 24 h · 48 h prije i prekidač **Za „Ne dolazim” treba razlog**.
- [ ] Usred obrasca **‹ Natrag** ide korak natrag; na prvom pitanju, ako si nešto odabrao, pita **„Odbaciti termin?”** s **Odustani**
  (ostaješ u obrascu) i **Odbaci**. Ništa odabrano: obrazac se zatvori bez pitanja. Isto povlačenjem s lijevog ruba.
- [ ] Uredi termin iz serije (Danas → trening U11 → **Više › Uredi termin**): prvo pitanje **Što mijenjate?** (**Samo ovaj termin**,
  **Ovaj i sljedeći**, **Svi termini**). Uz „Samo ovaj termin” u sažetku se mijenjaju samo dan, vrijeme, mjesto i napomena (Grupe,
  Vrsta, Naziv, Okupljanje su sivi, Ponavlja se i Pitaj tko dolazi nema). Promijeni vrijeme pa tapni **Što mijenjate?** → **Svi
  termini**: prvo pita „Prijeći na „Svi termini”?” (**Odustani** · **Prijeđi**). Gumb na dnu je **Spremi promjenu**.
- [ ] Aplikacija na engleskom (Postavke → Jezik → English): **Another day…** pokazuje i čita datum kao „9.12.2026” (dan prvi),
  „12/24/2026” ne prihvaća; dan i vrijeme u sažetku pišu se riječima. Nema više zamjene dana i mjeseca.
- [ ] Bez mreže otvori uređivanje termina: redak kaže zašto se nije učitao, ispod **Pokušajte ponovno**, a **Spremi** nema
  (dosad je obrazac nudio Spremi s praznim podacima).
- [ ] **Izbornik → Moj profil trenera**: gore ime i grupe („U11, U9”), ispod podaci kluba (Razina, Registar, licencija, sati,
  ugovor, datum rođenja), redak **⚠️ Upozorenja** s brojem (tap otvara upozorenja) ili „Nema upozorenja.”, **Moji prijedlozi**
  kad ih ima, **Što je ovo?**; **Predložite izmjenu** je velika tipka na dnu.
- [ ] **Predložite izmjenu** → **Što mijenjate?**: svako polje je redak s vrijednošću; **U Registru**, **Pedagoške kompetencije** i
  **Ugovor s klubom** su prekidači u retku. **Razina (1–5)**, **Razina mentora** i **Sati usavršavanja** su − / + („Nije upisano” ispod
  najmanjeg), datumi su − / + za dan, mjesec i godinu (i **Nije upisano**), broj u Registru, mentor i licencija se upisuju.
  Promijenjeno polje ispod vrijednosti piše „U profilu: …”. **Pošalji prijedlog** je sivo dok ništa nije promijenjeno („Još niste
  ništa promijenili.”), a šalje samo promjene; nakon slanja na profilu zeleno piše „Prijedlog je poslan. …”.
- [ ] Greška pri slanju (npr. bez mreže) piše se **crveno** iznad tipke, ne zeleno. **‹ Natrag** s promjenama pita **„Odbaciti
  prijedlog?”**; povlačenje profila prema dolje ne briše otvoren prijedlog.
- [ ] U pregledniku (Metro ili build, 393 pt i laptop): obrazac i profil isto, u stupcu na sredini; **Esc** vraća korak (na prvom
  pitanju s odabirom pita „Odbaciti termin?”).
- [ ] Jednom rukom (ONE-HAND-DESIGN §4), palcem desne ruke: od **Danas → ＋ Novi termin** do spremljenog termina, i od **Moj profil
  trenera** do poslanog prijedloga, bez druge ruke.

### Zadatak 52: Jednom rukom, korak 7 od 21: Grupe, popis grupe, član i Članovi (8.12.2026.)

Sedmi korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Grupe, the roster, the member, Članovi”): **Grupe** su
retci, a neaktivna grupa to piše riječju. **Popis grupe** počinje grupom, pločicom **Sljedeći termin** i redovima razgovora;
svaki član je redak u kojem uz tri oznake (📅 🩺 💶) **riječima piše što treba pažnju**, a VoiceOver svaku oznaku čita njezinim
riječima. Prekidač **Razgovor roditelja grupe** je pod **Više** i **prije zatvaranja pita**. **Stranica člana**: gore ime i
podaci, pa redovi **Poruka igraču i roditeljima**, **Članarine**, **Dolasci**, **Liječnička svjedodžba** (tap je dosadašnji
**Prikaži**) i **Nazovi** / **Pošalji e-poštu**; **Grupe** i **Povijest grupa** pod **Više**. **Članovi** imaju polje od 50 pt i
retke. **Tko što vidi isto je**, pozivi poslužitelju su isti; liječnički podaci čitaju se kao prije: oznake na popisu grupe jednom
po otvaranju i na povlačenje, svjedodžba člana na tap retka, jednom dok je stranica člana otvorena. **Samo JavaScript**: nije
potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (629 testova; prije 602).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub. **Grupe**: gore „SEZONA 2026/27”, svaka grupa je redak (ime; ispod
  sport, godište, mjesto i treneri; desno „Članova: 12” i ›). Neaktivna grupa (ako postoji) ispod broja piše „neaktivna” (dosad
  samo bljeđa). Isto **Izbornik → Popis grupe**.
- [ ] Otvori **U11**: gore veliko „U11” i „Nogomet · godište … · teren”, pa pločica **SLJEDEĆI TERMIN** („Sutra 17:00”, „⚽ Trening
  U11”; tap otvara Termin), pa **Razgovor grupe** i **Razgovor roditelja** kao veliki redovi (tap otvara Poruke s tim razgovorom).
- [ ] Svaki član je redak: ime, godište; ispod tri oznake, a desno od njih riječima što treba pažnju, svaki dio u svojoj boji
  („📅 bez odgovora · 🩺 istekla · 💶 duguje dugo”: narančasto traži pažnju, crveno nije u redu) ili zeleno „sve u redu”. Čega
  tvoja uloga ne vidi, toga nema ni u riječima (oznaka je siva). Tap na redak otvara člana.
- [ ] VoiceOver na retku člana čita ime, godište i svaku oznaku njezinim riječima: „Dolazak: dolazi” / „ne dolazi” / „bez
  odgovora”, „Liječnički pregled: …”, „Članarina: u redu / duguje / duguje dugo” (dolazak više ne kaže riječi članarine).
- [ ] Pri dnu, pod **Više**: **Razgovor roditelja grupe (roditelji i treneri)** je redak s prekidačem i riječju (Uključeno /
  Isključeno). Tap ga isključuje, ali **prvo pita** „Zatvoriti razgovor roditelja?” s **Odustani · Zatvori**: Odustani ne mijenja
  ništa, Zatvori zatvori razgovor (ostaje za čitanje). Ponovni tap uključi ga odmah. Ispod „Članova u grupi: 12”; **Što je ovo?**
  objašnjava oznake.
- [ ] Povuci popis grupe prema dolje: 🩺 oznake ponovno se učitaju (jedan zabilježeni uvid, kao prije).
- [ ] Kao `predsjednik@naterenu.test` ili `tajnik@naterenu.test`: na popisu U11 je redak **⚠️ Upozorenja registra trenera: n**;
  tap otvara stranicu s upozorenjima („… (ništa ne priječe)”, za svakog trenera što nedostaje). Trener i blagajnik taj redak nemaju.
- [ ] Otvori člana (npr. **Luka Horvat**): gore ime i „Članski broj 5”, ispod podaci koje tvoja uloga vidi (trener: datum rođenja;
  blagajnik: kategorija; predsjednik i tajnik sve), pa redovi **Poruka igraču i roditeljima**, **💶 Članarine** (desno stanje
  riječju, „duguje dugo”), **📋 Dolasci** („Ovaj mjesec: …”), **🩺 Liječnička svjedodžba** (ispod rečenica da se svaki uvid
  bilježi), pa **KONTAKTI**: **📞 Nazovi: 091 …** i **✉️ Pošalji e-poštu** kao veliki redovi, razmaknuti (tap otvara poziv / e-poštu).
  Pod **Više** **Grupe** (i **Povijest grupa** predsjedniku i tajniku), na dnu **Što je ovo?** (konzola, iznosi, poruka igraču).
  Bivši član nema **Poruka igraču i roditeljima**, kao prije.
- [ ] Tap na **Liječnička svjedodžba** otvara podatke — to je jedan zabilježeni uvid, kao prije **Prikaži**. **‹ Natrag** pa opet
  tap: isti podaci, bez novog uvida (dok je stranica člana otvorena). Blagajnik taj redak nema, kao prije.
- [ ] Kao `blagajnik@naterenu.test`: član → **Članarine** → stanje, saldo i stavke, a na dnu velika tipka **Naplati gotovinu**
  (otvara naplatu): dva dodira od člana. Kao `tajnik@naterenu.test` samo „Duguje” / „Ne duguje”, bez iznosa, kao prije; trener
  „u redu / duguje / duguje dugo”, bez iznosa.
- [ ] Isključi mrežu i otvori člana (ili povuci): kod **Članarine** i **Dolasci** piše da nije uspjelo, desno **Pokušajte
  ponovno** (dosad ništa); uključi mrežu i tapni: učita se.
- [ ] Kao `predsjednik@naterenu.test`: **Izbornik → Članovi**: veliko polje, ispod „Sadašnjih članova: n”; upiši ime: „Pronađeno:
  n”, a svaki član je redak („br. 5 · U11 · 2016. godište”) koji otvara člana.
- [ ] **Postavke › Prikaz › Veličina › Veća**, pa **Manja**: na Grupama, popisu grupe i stranici člana ništa nije odrezano;
  oznake uz člana rastu s tekstom. Vrati **Srednja**.
- [ ] U pregledniku (http://localhost:8095, uski i široki prozor): Grupe, popis grupe i član isto, u stupcu na sredini;
  **Esc** vraća s pitanja, upozorenja i stranica člana (Članarine, Dolasci, Liječnička svjedodžba).
- [ ] Jednom rukom (ONE-HAND-DESIGN §4): Grupe, popis grupe (član, razgovor, Sljedeći termin), član (Članarine, Nazovi).

### Zadatak 51: Jednom rukom, korak 6 od 21: evidencija dolazaka i Dolasci (8.12.2026.)

Šesti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „The attendance sheet and Dolasci”): **evidencija
dolazaka** počinje odgovorom (trening, dan i sat, brojke), **✓ Svi prisutni** je velika tipka na dnu, a kod svakog igrača
**✓ Tu · Kasni · Ispričan · ✗ Nema** su tipke od 50 pt, razmaknute barem 10 pt — na mobitelu dva reda po dvije (četiri riječi
ne stanu u jedan red), na širokom prozoru u jednom redu; i dalje jedan dodir. Uz 🩺 piše i riječ. Gost se traži na svojoj
stranici, treneri su redovi s prekidačem, **Odbaci** sada pita, promjene su pod **Više**. **Dolasci** (Izbornik) imaju
neposlane i nedavne evidencije kao retke, **Pošalji sada** dolje, a brojke pod **Više › Brojke dolazaka**. **Kako se dodir
čuva, šalje i ponovno šalje nije se promijenilo**; tko što vidi isto je; liječnički podaci čitaju se jednom po otvaranju, kao
prije. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje);
fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (602 testa; prije 569).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, na dan treninga (U9 utorkom i četvrtkom u 16:30, U11 ponedjeljkom,
  srijedom i petkom u 17:00). **Danas** → pločica **Evidencija**: gore naslov „⚽ Trening U9”, dan i sat, i brojke
  („Prisutni 0 · kasne 0 · ispričani 0 · odsutni 0 · bez oznake 10 · gosti 0”), ispod „Možete mijenjati do …”; na dnu velika
  tipka **✓ Svi prisutni (10)** — pod palcem.
- [ ] Tapni **✓ Svi prisutni**: svi su „✓ Prisutan”, a oni koji su javili „Ne dolazim” „✉ Ispričan” s razlogom. Tipka nestane.
  Dva tapa od Danas, kao prije.
- [ ] Kod jednog igrača tapni **✗ Nema**: red postane „✗ Odsutan” (crveno), kartica igrača crvenkasta, a tipka **✗ Nema**
  popunjena crveno. Tipke **✓ Tu · Kasni · Ispričan · ✗ Nema** su velike (dva reda po dvije) i razmaknute; u jednom potezu
  palcem ne pogodiš susjednu. Dva tapa od Danas.
- [ ] 🩺 uz igrača ima i riječ („Vrijedi” zeleno, „Uskoro istječe” narančasto, „Istekla” / „Nema svjedodžbe” crveno), ne samo
  boju. Kao uloga koja ne vidi liječničke podatke 🩺 je siv i bez riječi, kao prije.
- [ ] **Ispričan**: ispod je polje za razlog (prazno ili razlog iz „Ne dolazim”); kad nešto upišeš, desno se pojavi **Spremi**,
  oboje visoko 50 pt. Četiri tapa i upis, kao prije.
- [ ] Na dnu popisa **＋ Dodaj gosta iz druge grupe** otvara stranicu „Gost iz druge grupe kluba”: polje je odmah aktivno, upiši
  „Horvat”, **Traži** (velika tipka na dnu), tapni pronađenog igrača: stranica se zatvori, a on je na popisu kao „gost iz U11”,
  prisutan. **Natrag** (ili prijelaz prstom s lijevog ruba) vraća na evidenciju.
- [ ] **TRENERI PRISUTNI**: svaki trener je redak s prekidačem i riječju („Prisutan” / „Bez oznake” / „Odsutan”); tap na cijeli
  red prebaci. **Ostali treneri kluba (n)** je redak koji ih prikaže.
- [ ] **Više → Promjene evidencije (n)**: ispod piše „Evidencija prvi put spremljena …”; otvara stranicu s promjenama
  („Prisutan → Odsutan · Tomislav Trenerić · 08.12. 17:50”). **Što je ovo?** objašnjava spremanje, gosta i trenere.
- [ ] Isključi Wi-Fi i mobilne podatke, tapni nekoga: na retku „· nije poslano”, gore „⏳ Nije poslano: 1. …” i **Pošalji sada**
  (velika tipka u kartici). Uključi mrežu: pošalje se jednom, natpis nestane. Ako klub odbije dodir („Klub nije prihvatio: …”),
  **Odbaci** sada prvo pita „Odbaciti neposlane dodire?” s **Odustani · Odbaci**; Odustani ništa ne briše.
- [ ] Trening stariji od 7 dana (npr. iz **Dolasci** ili poveznicom): nema tipki ni „Svi prisutni”; piše **Samo pregled** „Rok od
  7 dana je prošao: ispravak upisuje tajnik ili predsjednik.”, a treneri su redovi teksta.
- [ ] **Izbornik → Dolasci**: gore „Zadnjih 7 dana: n termina” (ili „Nije poslano: n” narančasto dok nešto čeka); ispod
  **NIJE POSLANO** (ako ima) i **ZADNJIH 7 DANA** kao redovi („Evidentirano: 10 od 10” zeleno ili „Evidencija još nije vođena”
  narančasto, „samo pregled”, „nije poslano”); tap otvara evidenciju. **Pošalji sada** je velika tipka na dnu dok nešto čeka.
- [ ] **Više → Brojke dolazaka**: **Ovaj mjesec · Sezona**, **Grupa: Sve grupe** otvara **Koja grupa?** (Sve grupe, U11, U9),
  ispod po grupama i po vrsti („U11 · 86 od 99 · 87 % · ispričan: 9 · termina: 9”), igrači kao redovi (tap otvara člana) i
  treneri („termina: 16 · sati: 20”), kao prije.
- [ ] Kao `predsjednik@naterenu.test`: Dolasci pokazuju termine svih grupa; jučerašnji trening U11 otvara se i može se ispraviti.
- [ ] Na Androidu: tipka za natrag zatvara pitanje (Odbaci), stranicu gosta i Promjene, pa evidenciju; na Dolasci Koja grupa?,
  pa Brojke, pa Dolasci.
- [ ] U pregledniku (http://localhost:8095/klub, mobitel i široki prozor): evidencija isto, na širokom prozoru četiri tipke u
  jednom redu; **Esc** vraća s pitanja, sa stranice gosta i s Brojki.
- [ ] Jednom rukom, samo palcem, s loptom u drugoj ruci (ONE-HAND-DESIGN §4), na **Manja**, **Srednja** i **Veća**: **Svi
  prisutni**, pa jedan **✗ Nema**, bez promjene stiska.

### Zadatak 50: Jednom rukom, korak 5 od 21: Danas i Termini (8.12.2026.)

Peti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Danas and Termini”): **Danas** u načinu Klub počinje
odgovorom („Danas: 1 termin” i sljedeći termin), pa idu velike pločice: **Evidencija** za svaki današnji trening čiju evidenciju
smiješ voditi (dosad mali „📋 Evidencija” u kartici), **Sljedeći termin**, pa brojke tvoje uloge (**Upisi**, **Dužnici**,
**Blagajna**, **Obveze kluba**). Najviše pet pločica; šesta je redak pod **Više**. Tjedan je popis redaka, **＋ Novi termin**
redak nakon tjedna, **Moje grupe** ispod, a sve ostalo s dosadašnjih kartica uprave je pod **Više › Što čeka upravu**.
**Termini** (Izbornik) imaju redak **Grupa: Sve grupe** i veliku tipku **＋ Novi termin** dolje. **Tko što vidi nije se
promijenilo**; Danas ne čita liječničke podatke. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra:
`npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (569 testova; prije 542).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, na dan treninga (U9 utorkom i četvrtkom u 16:30, U11 ponedjeljkom,
  srijedom i petkom u 17:00). **Danas**: gore piše **Danas: 1 termin** i ispod „16:30 · ⚽ Trening U9”; prva velika pločica je
  **EVIDENCIJA · 0 od 10 · ⚽ Trening U9 · 16:30**. Tap otvara evidenciju odmah, jednim dodirom (kao prije mali „📋 Evidencija”
  u kartici). Dok dodiri čekaju na mobitelu, na pločici piše „… · nije poslano” u narančastoj boji.
- [ ] Ispod je pločica **Sljedeći termin** („Sutra 17:00”, „⚽ Trening U11 · ✓ 2 · ✗ 1 · ? 9”), pa tjedan: ispod naslova dana
  („Danas”, „Srijeda, 9. prosinca”) svaki je termin jedan redak (vrijeme, „⚽ Trening U11 · U11 · Glavni teren”, desno
  ✓ · ✗ · ?); tap otvara **Termin**. U retku nema druge tipke. Otkazani termin desno crveno piše „Otkazano: …”.
- [ ] **＋ Novi termin** je redak nakon tjedna i otvara obrazac; ispod je **MOJE GRUPE** s tvojim grupama („U11 · članova: 12”),
  svaka otvara popis grupe. **Što je ovo?** objašnjava popis i pločicu Evidencija.
- [ ] Kao `predsjednik@naterenu.test`: pločice **Upisi** („1 za odobrenje”) i **Dužnici** („37 · dospjelo …”) otvaraju svoje
  popise jednim tapom, **Blagajna** („Brzi unos”) otvara Blagajnu. Na dan s evidencijom pločica je šest, pa je **Obveze
  kluba** („Kasni: …” crveno) redak pod **Više** (jedan tap, nakon pomicanja); bez evidencije je pločica. **Više → Što čeka
  upravu**: zahtjevi roditelja i prijedlozi trenera (↗ konzola), izvadak („Treba uvesti” crveno kad kasni), zadnji obračun kao
  tekst, i redak obveza.
- [ ] Kao `blagajnik@naterenu.test`: pločice **Dužnici**, **Blagajna** i **Obveze kluba**; kao `tajnik@naterenu.test` nema pločice
  Dužnici ni Blagajna, a broj dužnika je samo redak teksta („Dužnici 37”), kao prije.
- [ ] **Izbornik → Termini**: četiri tjedna redaka; **Grupa: Sve grupe** otvara **Koja grupa?** s velikim tipkama (Sve grupe,
  U11, U9), tap izabere i vrati; **＋ Novi termin** je velika tipka na dnu. Današnja evidencija je i ovdje pločica.
- [ ] Povuci prema dolje: Danas se ponovno učita (termini i brojke). Kad se ne učita (način rada u zrakoplovu, pa povuci), piše
  greška s **Pokušajte ponovno**.
- [ ] U pregledniku (http://localhost:8095/klub, mobitel i široki prozor): Danas isto, na širokom prozoru u stupcu na sredini;
  **Esc** vraća sa **Što čeka upravu** na Danas i s **Koja grupa?** na Termine.
- [ ] Jednom rukom, samo palcem (ONE-HAND-DESIGN §4): Danas i Termini na **Manja**, **Srednja** i **Veća** — od otvaranja
  aplikacije (Danas) do evidencije jedan tap.

### Zadatak 49: Jednom rukom, korak 4 od 21: Raspored, Termin i javljanje dolaska (8.12.2026.)

Četvrti korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Raspored and Termin”): **Raspored** i **Termin** složeni
su od pločica, redaka i velikih tipki; **Dolazim · Ne dolazim** su svuda (Početna, Raspored, Termin, stranica djeteta) velike
tipke, a razlog za „Ne dolazim” je zasebna stranica **Zašto ne dolazi?**. Na Terminu su popis odgovora (**Tko dolazi**) i
evidencija pločice, a Uredi, Otkaži, Vrati i Obriši pod **Više**; Otkaži, Vrati i Obriši pitaju na stranici prije nego što
nešto naprave. **Tko što vidi nije se promijenilo**, a liječnički podaci na popisu čitaju se jednom po otvaranju Termina, kao
prije. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje);
fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (542 testa; prije 515).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Raspored**: ispod **Svi · Luka · Ja** je **Tjedan · Popis** kao veliki
  dvodijelni prekidač; ispod „Ovaj tjedan” (i datuma) su **‹ · Ovaj tjedan · ›** kao velike tipke (srednja je blijeda dok si na
  ovom tjednu). Svaki termin je pločica: gore **LUKA · NK PRIMJER** i Lukina boja lijevo, veliko vrijeme, „⚽ Trening U11 ·
  Glavni teren · okupljanje u 16:45”, pa „Dolazi · Ana Horvat (roditelj)” ili „Odgovorite do …”; ispod su **Dolazim** i
  **Ne dolazim** kao velike tipke. Otkazani termin je crvena pločica „Otkazano: …” bez tipki. Tap na **Dolazim**: tipka
  postane **✓ Dolazim**.
- [ ] Na Treningu U11 (traži razlog) tapni **Ne dolazim**: otvori se stranica **Zašto ne dolazi? (klub to traži)** s velikim
  tipkama **Bolest · Škola · Putujemo**; tap na **Bolest** odmah šalje i vraća na Raspored („Ne dolazi: Bolest · Ana Horvat
  (roditelj)”). Ponovno **Ne dolazim** → ispod **Drugi razlog** upiši razlog (barem 2 znaka) → **Pošalji: ne dolazi** dolje.
  **‹ Natrag** (ili povlačenje s lijevog ruba) vraća bez slanja.
- [ ] Termin bez razloga (Roditeljski sastanak U11): **Ne dolazim** šalje odmah, kao prije.
- [ ] Tap na pločicu termina otvara **Termin**: gore naslov, dan i vrijeme, „⚽ Trening · NK Primjer”; ispod popis (Mjesto,
  Okupljanje, Grupe, Ponavlja se, Odgovor „Odgovorite do …”, Napomena), pa **Dolazi li?** s Lukom i tipkama. Nakon roka u
  Odgovoru piše „Rok za odgovor je prošao” i tipki nema (dosad je i nakon roka pisalo „Odgovorite do”).
- [ ] **Postavke › Izvanmrežni način** uključen, pa na Rasporedu **›** pet puta (tjedan iza sljedeća četiri): piše „Taj se
  tjedan nije mogao učitati.” s **Pokušajte ponovno** (dosad sedam „—”). Isključi izvanmrežni način i tapni redak: tjedan se
  učita.
- [ ] Prijavi se kao `baka.horvat@naterenu.test` (pratnja): Raspored s Lukinim terminima, tipkama i stranicom **Zašto ne
  dolazi?**, kao mama. Kao `dino.maric@naterenu.test` (vlastiti račun): njegovi termini s njegovim imenom na pločici.
- [ ] Prijavi se kao `trener1@naterenu.test`, način Klub, **Danas** → trening: **Termin**. Pločica **Tko dolazi** („Dolaze: … ·
  Ne dolaze: … · Bez odgovora: …”) otvara popis **Bez odgovora**, **Ne dolaze**, **Dolaze**: uz svakog 🩺 i riječ (Vrijedi,
  Uskoro istječe, Istekla, Nema svjedodžbe); tipke **Dolazi · Ne dolazi** za odgovor u ime igrača koji je nazvao su velike.
  Na dan termina pločica **Evidencija dolazaka** otvara evidenciju (inače „Evidencija dolazaka otvara se na dan termina.” je
  u **Što je ovo?**).
- [ ] **Više → Otkaži termin**: **Zašto?** s tipkama **Kiša · Teren pod vodom · Trener je spriječen** (i **Drugi razlog** pa
  **Dalje**); tap na **Kiša** otvara pitanje „Otkazati Trening U11, sri 9. 12. 17:00?” s „Razlog: Kiša”, „Roditelji, pratnja i
  treneri grupe dobit će obavijest odmah …”, retkom **Što otkazujete: Samo ovaj termin** (tap: **Samo ovaj termin · Ovaj i
  sljedeći · Svi termini**) i dolje **Odustani · Otkaži i obavijesti**. **Odustani** vraća na Termin. Ponovi i otkaži: gore
  piše „Spremljeno. Obaviješteno: … (e-poštom: …)”, naslov je „Otkazano: Kiša”, a roditelji dobiju obavijest. S Danasa su to
  4 dodira, kao prije.
- [ ] **Više → Vrati termin (ipak se održava)** sada pita „Vratiti termin?” (**Odustani · Vrati termin**) prije nego što vrati
  termin i obavijesti sve. **Više → Uredi termin** otvara obrazac (dosad „Uredi” gore desno).
- [ ] Prijavi se kao `tajnik@naterenu.test`, način Klub, **Izbornik › Termini** → trening na koji nitko nije odgovorio: **Više →
  Obriši termin** pita „Obrisati termin?” i, jer se trening ponavlja, piše da se briše cijeli niz (**Odustani · Obriši
  termin**).
- [ ] U pregledniku (http://localhost:8095, mobitel i široki prozor): Raspored i Termin isto, u stupcu na sredini; **Esc** vraća
  sa Zašto ne dolazi? na Raspored, s pitanja na Zašto?, pa na Termin.
- [ ] Jednom rukom, samo palcem (ONE-HAND-DESIGN §4): Raspored, Termin, Tko dolazi, Zašto ne dolazi? i Otkaži termin, na
  **Manja**, **Srednja** i **Veća**.

### Zadatak 48: Jednom rukom, korak 3 od 21: Početna i Izbornik (8.12.2026.)

Treći korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §2 „Početna” i „Izbornik”): **Početna** i **Izbornik**
složeni su od pločica i redaka. Na Početnoj je **prva velika pločica sljedeći trening**, a odmah ispod nje **Dolazim · Ne
dolazim** kao velike tipke; Izbornik umjesto pločica u dva stupca ima retke, a papirologija je pod **Više**. **Tko što vidi
nije se promijenilo**: svaki redak i pločica pokazuju se istim ljudima kao prije. **Samo JavaScript**: nije potreban novi
build (Na Terenu Code iz Metra: `npm run start` i ponovno učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (515 testova; prije 484).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Početna**: ispod **Dobrodošli, Ana** su **Svi · Luka · Ja** kao tri
  velika dijela, ispod njih „Prikazano: …”. Prva velika pločica je Lukin **sljedeći trening** (npr. „SUTRA · 17:00 · ⚽ Trening
  U11 · Luka: bez odgovora · do …”, lijevo Lukina boja), a odmah ispod nje **Dolazim** i **Ne dolazim** kao velike tipke, bez
  pomicanja ekrana. Tapni **Dolazim**: tipka postane **✓ Dolazim**, a pločica kaže „Luka: dolazi”.
- [ ] **Ne dolazim**: kad trening traži razlog, ispod tipki se otvori dosadašnji okvir s razlozima i **Pošalji** (zasebnu
  stranicu „Zašto ne dolazi?” donosi zadatak 49) (od zadatka 49: otvori se stranica **Zašto ne dolazi?** s tipkama Bolest ·
  Škola · Putujemo, vidi Zadatak 49); kad ne traži, odgovor ode odmah i pločica kaže „Luka: ne dolazi”.
- [ ] Tap na pločicu otvara **Termin**. Otkazani termin je crvena pločica **Otkazano** s razlogom. Treći sljedeći termin je
  redak ispod pločica, a zatim **Cijeli raspored** (prebaci na karticu Raspored).
- [ ] Ako Luka (ili ti) ima otvorenu članarinu, pločica **Za platiti** pokazuje iznos, ime i „dospjelo …”, po jedna za svakog
  člana; tap otvara njegove **Članarine**, a ondje **Plati** otvara **Uplatnicu**. Član koji nema ništa otvoreno nema pločicu
  („Sve je podmireno.” je u Izbornik › Članarine i uplate). (od zadatka 58: umjesto **Plati** tap na redak članarine otvara
  **Uplatnicu**.)
- [ ] **Treba vas** pokazuje koliko upozorenja ima i koja („Liječnička svjedodžba: nema svjedodžbe, uskoro istječe · Privole
  bez odgovora”). S jednim upozorenjem tap otvara članstvo (ili **Privole** tog člana); s više otvara stranicu s retkom po
  upozorenju, a svaki otvara isto što i prije. **‹ Natrag** (ili povlačenje s lijevog ruba) vraća na Početnu.
- [ ] Ispod pločica su **Obavijesti kluba (n)** kao redovi (važna prva, desno **Važno**, ostale **Novo**) i **Sve obavijesti**
  (Poruke › Obavijesti), pa **Otvorene ankete (n)** s „Anketa: savjetodavno, nije odluka kluba” i **Sve ankete**.
- [ ] Pod **Više** su **Klubovi i članstva** (stranica s članstvima, svako otvara svoje), a uz odabranog Luku i **Sve o
  djetetu: Luka** (Moja djeca s Lukom).
- [ ] Na dnu **Što je ovo?** otvara objašnjenja Početne („Prikazano: …”).
- [ ] Kad postoje, na vrhu su pločice obavijesti, svaka otvara svoju stranicu: **Uvjeti** (novi dokumenti: Uvjeti korištenja ↗,
  Pravila privatnosti ↗ i dolje **Prihvaćam**; ako prihvaćanje ne uspije, sada piše), **Obavijest** (naša objava: tekst i
  **Sakrij**), **Nova verzija** (samo na mobitelu: rok, tekst, **Sakrij zasad · Ažuriraj**), **Poziv kluba** (po jedna za
  svaki poziv: dosadašnja kartica poziva, Prihvatite / Odbijte; od zadatka 60: stranica poziva s **Ja sam**, pitanjem o istom djetetu
  i **Odbijte · Prihvatite** na dnu, a **Odbijte** pita), **Čeka vas poziv** (otvara Moja djeca). Najviše pet pločica;
  što ne stane, redak je pod **Više**.
- [ ] Prijavi se kao `tata.kovac@naterenu.test` (dvoje djece): umjesto tri dijela je redak **Za: Svi** (desno „Osoba: 3”);
  tap otvara **Za koga?** s velikim tipkama **Svi · Ema · Filip · Ja**; tap na **Ema** vraća na Početnu, a ondje i na
  **Rasporedu** je odabrana Ema. S dva termina, dvije članarine i Treba vas pločica je pet, pa je njegova **Klub: KK Primjer** redak
  pod **Više** (i pločica na vrhu Izbornika).
- [ ] Prijavi se kao `baka.horvat@naterenu.test` (pratnja): **Svi · Luka · Ja**, a uz Luku piše „Uz ovo dijete ste pratnja:
  vidite raspored, dolaske i obavijesti.”. Na Početnoj trening s **Dolazim · Ne dolazim**, bez **Za platiti**, **Treba vas** i
  anketa, kao prije.
- [ ] Prijavi se kao `dino.maric@naterenu.test` (vlastiti račun, bez djece): nema **Svi · Ja** (prikazuje isto); pločice su
  njegov trening i ono što se tiče njega; bez djece **Više › Moja djeca** s rečenicom „Još niste povezani ni s jednim djetetom…”.
- [ ] **Izbornik** (`mama.horvat@`): gore pločica **PROFIL** s imenom i e-mailom (otvara Profil; 👤 u zaglavlju više nema,
  ostaju ❓ i ⚙️), zatim redovi **Moja djeca**, **Moji klubovi**, **Članarine i uplate**, **Obavijesti** (desno „Nepročitano: n”
  kad ih ima), **Pomoć**, **Postavke**, **Prijavi zabrinutost**; pod **Više** **Privole**, **Odluke kluba**, **Posebno
  uvjerenje**, **Prijava kluba**. S pozivom za dijete **Moja djeca** desno piše „Poziva: 1”. VoiceOver na Obavijestima kaže i
  „Nepročitano: 3”.
- [ ] Prijavi se kao `trener1@naterenu.test`: na Početnoj i u Izborniku pločica **NAČIN RADA: MOJE · Klub: NK Primjer** tapom
  prebaci u način Klub (Danas). U načinu Klub Izbornik ima pločicu **NAČIN RADA: KLUB · Natrag u Moje** (NK Primjer · Trener),
  pa **Termini**, **Dolasci**, **Popis grupe**, **Obavijesti kluba**, **Ankete**, **Moj profil trenera**, **Obavijesti**,
  **Pomoć**, **Postavke**, **Prijavi zabrinutost**, a pod **Više** **Liječničke svjedodžbe**, **Odluke**, **Zaštita djece**;
  **Natrag u Moje** vraća na Početnu. **Što je ovo?** ima objašnjenje načina rada i **Kako: Način „Klub” za trenere i upravu**.
- [ ] **Postavke › Izvanmrežni način** uključen: pločica **Klub: NK Primjer** je blijeda i piše „Izvanmrežni način je uključen:
  klub se ne može promijeniti.”; u načinu Klub **Natrag u Moje** radi i tada. Isključi ga.
- [ ] Kao `blagajnik@naterenu.test` u načinu Klub: gore **Članovi**, a **Dužnici**, **Blagajna**, **Obveze kluba**, **Odluke** i
  **Zaštita djece** pod **Više**. Uprava (predsjednik, blagajnik, tajnik) ispod **Natrag u Moje** ima redak **Otvori konzolu ↗**
  (otvara konzolu u pregledniku, ispod „Konzola je za papirologiju uprave: …”), kao i prije. Kao `predsjednik@naterenu.test` gore Termini, Dolasci, Popis grupe, Obavijesti kluba,
  Ankete, Upisi, Članovi, a pod **Više** Dužnici, Blagajna, Liječničke svjedodžbe, Obveze kluba, Odluke, Zaštita djece. Kao
  `tajnik@naterenu.test`: gore Termini, Dolasci, Obavijesti kluba, Ankete, Upisi, Članovi. **Nijedna uloga nema redak koji
  prije nije imala, i nijedan nije nestao.**
- [ ] **Veća** (Postavke › Prikaz › Veličina): na Početnoj i u Izborniku ništa nije odrezano, pločice i retci samo narastu.
- [ ] U pregledniku (široki prozor, http://localhost:8095, i preglednik na mobitelu): Početna i Izbornik jednako, u stupcu na
  sredini; na stranici Početne (npr. Treba vas) **Esc** vraća na Početnu.
- [ ] Jednom rukom, samo palcem (ONE-HAND-DESIGN §4): Početna (Dolazim za Luku jednim dodirom, bez pomicanja) i Izbornik, na
  **Manja**, **Srednja** i **Veća**.

### Zadatak 47: Jednom rukom, korak 2 od 21: zaglavlja, donja traka, traka kluba, široki prozor (8.12.2026.)

Drugi korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md` §1, §2): **okvir** svake stranice — zaglavlje kartice,
zaglavlje otvorenog zaslona, donja traka, traka kluba, traka „Ispravak je spreman.”, poveznice „Kako: …”, traka za
preuzimanje aplikacije u pregledniku mobitela i retci starih popisa. **Sadržaj stranica nije mijenjan** (to su koraci
48–66). Svaka tipka okvira barem je 44 pt i 10 pt od susjedne, nijedan tekst okvira nije manji od 11 pt, na **Manja**,
**Srednja** i **Veća**. **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz Metra: `npm run start` i ponovno
učitavanje); fingerprint je isti.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (484 testa; prije 452).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Početna**: naslov **Na Terenu** velik je lijevo (više nije okvir u
  sredini koji izgleda kao tipka), desno su okrugle tipke **❓** i **🔔** veličine prsta, 10 pt razmaka; s nepročitanim
  obavijestima na 🔔 je crveni broj. VoiceOver na 🔔: „Obavijesti, nepročitano: 3” (s brojem koji piše). ❓ otvara
  **Pomoć**, 🔔 **Obavijesti**, kao i prije.
- [ ] **Raspored**: naslov **Raspored** lijevo, ❓ 🔔 desno. **Poruke**: naslov **Poruke**, desno ✏️ ❓ 🔔 (✏️ radi kao
  prije; od zadatka 54: ✏️ uvijek otvara Nova poruka). **Izbornik**: naslov **Izbornik** (dosad „IZBORNIK”), desno 👤 (Profil), ❓ (Pomoć), ⚙️ (Postavke); 👤 ostaje do
  zadatka 48 (od zadatka 48: 👤 više nema, Profil je pločica na vrhu Izbornika).
- [ ] Donja traka: **Početna · Raspored · Poruke · Izbornik** u jednom retku, veće ikone i natpisi; otvorena kartica ima
  sivu pozadinu i podebljane riječi. **Postavke › Prikaz › Veličina › Veća**, pa **Manja**: ništa u traci nije odrezano ni
  u dva retka. Vrati **Srednja**.
- [ ] Na iPhoneu s Face ID-om donja traka završava odmah iznad crtice za povratak na početni zaslon (dosad je ispod
  natpisa bilo oko 51 pt praznog, sada koliko traži crtica, oko 34 pt). Natpisi ne smiju biti ispod crtice.
- [ ] Bilo koji otvoreni zaslon (npr. **Izbornik → ❓ Pomoć**): **‹ Natrag** gore lijevo velik je (44 pt). **Obavijesti**:
  **Označi sve pročitanim** desno visoka je kao Natrag. **Moja djeca**: plavi **+** gore desno okrugao je i velik. (od zadatka 59: **+**
  je otišao, **Dodaj dijete** je velika tipka na dnu. Od zadatka 64: **Označi sve pročitanim** je velika tipka na dnu Obavijesti.)
- [ ] **Izbornik → Moja djeca**: ispod popisa je redak **Kako: Dodajte dijete i pozovite drugu odraslu osobu** preko cijele
  širine, s kratkim opisom članka ispod i › desno; tap otvara članak. Isto ispod kartice **Postavke › Izvanmrežni način**
  („Kako: Koristite aplikaciju bez mreže”). (od zadatka 59: u Moja djeca je članak na kraju **Što je ovo?**; u Postavkama kao prije. Od zadatka 65 i u Postavkama: redak **Što je ovo?** na dnu, „Kako: Koristite aplikaciju bez mreže”.)
- [ ] **Postavke → Izvanmrežni način** uključen (**Prijeđi na izvanmrežno**; od zadatka 65 pitanje je na stranici): donja traka je crvena, iznad ikona bijelim
  piše **OFFLINE** i dobro se čita, sve riječi su bijele, otvorena kartica tamnije je crvena. Isključi ga.
- [ ] Prijavi se kao `trener1@naterenu.test`, **Klub: NK Primjer**: donja traka **Danas · Grupe · Poruke · Izbornik**
  plava, sve riječi bijele (i neotvorene), otvorena kartica tamnije plava. Ispod zaglavlja redak **Klub: NK Primjer**, u
  drugom retku **Trener**; s jednim klubom tap na njega ne radi ništa i nema „Promijeni ›”. Kao `predsjednik@naterenu.test`
  drugi redak je **Predsjednik**; kao `tata.kovac@naterenu.test` (KK Primjer) **Blagajnik · U pripremi**.
- [ ] S ulogama u **dva** kluba redak piše **Promijeni ›** i cijeli otvara **Moji klubovi**. Nijedan demo račun nema uloge
  u dva kluba (`tata.kovac@` je samo blagajnik KK Primjer); u pregledniku provjereno na probnoj bazi s dodanom ulogom. Na
  mobitelu: kad netko dobije ulogu i u drugom klubu (npr. u konzoli kao `predsjednik@` › **Uloge** pozovite `tata.kovac@`
  kao trenera, a poziv prihvatite poveznicom iz terminala API-ja).
- [ ] Na mobitelu s ažuriranjem koje čeka (kad postoji Na Terenu Dev): traka **Ispravak je spreman.** ima **Kasnije** i
  **Ponovno pokreni** kao prave tipke (Ponovno pokreni plava, **desno**); dok se šalje evidencija Ponovno pokreni je siva;
  kad je tekst dug, tipke su ispod njega. Na webu se ta traka ne prikazuje.
- [ ] Najveći tekst na iPhoneu (**Pristupačnost › Zaslon i veličina teksta › Veći tekst**) uz **Veća**: naslovi zaglavlja
  smanje se prije nego da se odrežu, natpisi donje trake ostaju u jednom retku, ikone ne rastu.
- [ ] U pregledniku na računalu (`npm run web`, http://localhost:8095, prozor širi od 700): cijela aplikacija je **stupac
  na sredini** (najviše 600 pt: zaglavlje, traka kluba, stranica i donja traka), sa strane siva pozadina; i otvoreni
  zasloni (npr. **Postavke**) su u istom stupcu. **Esc** radi kao **Natrag**: zatvara otvoreni zaslon, a u **Mojoj djeci**
  s otvorenim djetetom prvo vraća na popis; na kartici (Početna, Raspored…) ne radi ništa. **Tab** prolazi kroz tipke redom.
- [ ] U pregledniku na mobitelu (iPhone ili Android, npr. `http://<IP Maca>:8095/prijava`): traka **Aplikacija Na Terenu**
  ima veliki okrugli **✕** (Sakrij na jedan dan) i **Preuzmi** visine prsta; ✕ je skriva na dan, kao i prije.
- [ ] iPad, ako ga imate (Na Terenu Code ili preglednik): i ondje je aplikacija stupac od 600 pt na sredini; povlačenje natrag
  počinje s lijevog ruba stupca.
- [ ] Jednom rukom, samo palcem (ONE-HAND-DESIGN §4): zaglavlje (❓ 🔔 desno gore), traka kluba i donja traka, u načinu
  **Moje** i **Klub**, na **Manja**, **Srednja** i **Veća**.

### Zadatak 46: Jednom rukom, korak 1 od 21: gradivni blokovi i Veličina (8.12.2026.)

Prvi korak preuređenja „jednom rukom” (`docs/LAYOUT-ONE-HAND.md`, PLAN §8 odluka 14). **Nijedan ekran još nije
preuređen**: ovaj korak dodaje dijelove koje koriste sljedeći koraci (pločice, retke, velike tipke, korake − / +, stranicu
„Što je ovo?”), od **Veličine teksta** radi **Veličinu**, potamnjuje narančaste riječi i povećava najsitniji zajednički
tekst (12 → 12,5 pt: Moja djeca i obrasci, Poruke, popisi). **Samo JavaScript**: nije potreban novi build (Na Terenu Code iz
Metra: `npm run start` i ponovno učitavanje); fingerprint je isti, pa kasnije ide i preko zraka.

**Na Macu:** `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` → `# fail 0` (452 testa; prije 394).

**Na mobitelu: Na Terenu Code (na kabel, §3)**
- [ ] Prijavi se kao `mama.horvat@naterenu.test`. **Izbornik** → **Postavke** → **Prikaz**: **Tema** su tri dijela visine
  prsta (**Sustav · Svijetlo · Tamno**), odabrani je plav; tap na drugi odmah mijenja temu. Ispod je redak **Veličina** s
  vrijednošću **Srednja**. Tapni ga: otvori se **Koliko veliko?** s tri velike tipke **Manja · Srednja · Veća** i rečenicom
  ispod njih („Mijenja tekst, pločice, retke i tipke cijele aplikacije. …”).
- [ ] **Veća**: tekst cijele aplikacije odmah naraste, i na samoj stranici (Postavke, pa **Početna**, **Raspored**,
  **Poruke**). **Manja**: odmah se smanji, ništa nije odrezano. Vrati **Srednja**. **Natrag** vraća u Postavke, a redak
  Veličina pokazuje odabranu.
- [ ] Zatvori aplikaciju do kraja i otvori je: veličina ostaje. Odjavi se i prijavi istim računom: veličina je ona koju si
  odabrao (sprema se na računu). Nakon odjave obrazac za prijavu je opet **Srednja**.
- [ ] **Izvanmrežni način** uključen: Veličina se na mobitelu promijeni odmah, ništa se ne javlja; račun zadržava staru dok
  se ne spremi s mrežom (sljedeća prijava vrati onu s računa).
- [ ] Narančaste riječi (npr. „Promijenjeno vrijeme ili mjesto” na terminu, „⚠ Ažurirajte uskoro”) tamnije su i dobro se
  čitaju na bijelom; narančasta crta uz karticu ažuriranja i rub kartice preklapanja u obrascu termina ostali su iste boje.
  Plave poveznice (npr. „Promijeni” u traci kluba, „Kopiraj” na uplatnici) u svijetloj temi malo su tamnije, u tamnoj
  svjetlije. (od zadatka 58: na uplatnici „Kopiraj” više nije plava tipka nego riječ u retku koji kopira. Od zadatka 48
  kartica ažuriranja je pločica **Nova verzija** na Početnoj sa svojom stranicom, od zadatka 53 okvir preklapanja je na
  stranici **Spremljeno** obrasca termina, a „Promijeni ›” u traci kluba od zadatka 47 piše samo s ulogama u dva kluba.)
  U načinu **Klub** (`trener1@naterenu.test`) donja traka i dalje je plava s bijelim slovima.
- [ ] Moja djeca (oznake polja i napomene ispod obrasca) i Poruke (vrijeme ispod poruke, ✓, „… piše”, imena u grupi):
  sitni tekst malo je veći i na **Manja** još se čita.
- [ ] Najveći tekst na iPhoneu (**Postavke › Pristupačnost › Zaslon i veličina teksta › Veći tekst**) uz **Veća**: na stranici
  Koliko veliko? ništa nije odrezano. Tamni način: čitljivo.
- [ ] U pregledniku (`npm run web`, http://localhost:8095, prijavljen), uskom i širokom prozoru: **Postavke › Prikaz ›
  Veličina** radi jednako i ostaje nakon osvježavanja stranice; adresa ostaje `/postavke`.
- [ ] Jednom rukom, samo palcem (ONE-HAND-DESIGN §4): stranica Koliko veliko? (tri tipke i Natrag dohvatljivi, tekst
  čitljiv u jednom pogledu, nijedna tipka ispod 44 pt ni na **Manja**).

### Zadatak 67 · Povlačenje natrag: zaslon ispod se vidi i prima dodir, drugi popravak (7.12.2026.)

U myMailsu (isti kod za zaslone kao ova aplikacija) vlasnik je 7.12. otvorio Postavke › Profil i povukao natrag s
lijevog ruba: dok je vukao, ispod Profila vidjela se stranica ispod svih zaslona umjesto Postavki, a nakon povlačenja
ništa nije primalo dodir; tek drugo povlačenje vratilo je Postavke. Isto se ovdje događa nakon svakog drugog zaslona.
Uzrok: kad se otvori novi zaslon, njegovo uklizavanje pomakne i zaslon ispod za cijeli ekran udesno (jedna zajednička
vrijednost klizanja), a novi React Native (Fabric) ga više ne vrati. Sad svaki zaslon klizi na svojoj vrijednosti, pa se
zaslon ispod nikad ne pomiče (`App.tsx`). U myMailsu 0.3.3 to je na iPhoneu provjereno 7.12.2026.

**Samo JavaScript.** Ide preko zraka kao ažuriranje: promijenjeni su samo `App.tsx` i jedan test, ništa što fingerprint
broji. **Ovdje nije provjereno na mobitelu:** web build to ne može pokazati (nema nativnog animiranja), pa je provjera
tvoja, na iPhoneu.

**Što provjeriti:**
- [ ] Dva zaslona duboko (npr. ⚙️ Postavke › pločica računa, Profil), povuci natrag s lijevog ruba **polako**: dok
  vučeš, ispod se vidi prvi zaslon (Postavke), ne kartica ispod. Pusti: prvi tap na njemu radi. Deset puta, brzo i
  polako, i na najtežem zaslonu koji nađeš dva duboko.
- [ ] Nakon toga ponovno otvori isti zaslon: uklizi zdesna preko prvoga.
- [ ] Kratko povlačenje pa pusti: zaslon se vrati na mjesto i prima dodir.
- [ ] Uključi **Smanji pokret** (postavke iPhonea › Pristupačnost › Pokret): isto, bez klizanja.
- [ ] Kao prije: jedan zaslon duboko natrag na karticu, tipka ‹ Natrag s dva duboko.

### Zadatak 45: svaki ekran otvara druge ekrane preko aplikacije, kao u weAndMe (24.11.2026.)

Iz weAndMeova zadatka 49 (G1) i tempoLabovih zadataka 89 i 90. **Na ekranu se ništa ne mijenja:** isti dodiri otvaraju iste
ekrane, a Natrag, povlačenje s lijevog ruba i tipka za natrag na Androidu rade kao i prije. Promijenilo se samo kako ekran
otvara drugi: više ga ne slaže sam, nego to radi `App.tsx`. Zato se ovdje provjerava baš to, da svaki dodir i dalje vodi
kamo treba. **Samo JavaScript:** fingerprint je isti prije i poslije (dev iOS `a01a46a7…`, Android `b1903217…`), pa nije
potreban novi build. Provjerava se na **Na Terenu Code s Metrom** (§3) ili u web aplikaciji iz Metra (§4). API se ne mijenja.

**Za svaku točku:** otvori ekran i vrati se gumbom **Natrag** gore lijevo. Zatim ga otvori opet i vrati se
**povlačenjem s lijevog ruba udesno** (na Androidu i **tipkom za natrag**). **Treba:** otvori se ekran iz točke, a povratak
vodi na ekran s kojeg si krenuo, onakav kakav je bio (zadatak 40). Za način **Moje** treba roditelj s djetetom u klubu (npr.
demo mama). Za način **Klub** treba uloga u klubu: predsjednik vidi gotovo sve, trener svoju grupu, Danas i Dolaske, a
blagajnik Dužnike i Blagajnu.

Način **Moje**:
1. **Početna**:
   - 🔔 otvara **Obavijesti** (do zadatka 64 naslov „OBAVIJESTI”), a ❓ **Pomoć**.
   - Termin u „Sljedeći događaji” (od zadatka 48: pločica sljedećeg termina) otvara **Termin**. **Cijeli raspored** prebaci na karticu **Raspored** (to je kartica,
     ne ekran: Natrag ne postoji, a povlačenje s ruba vraća na Početnu).
   - Redak kluba u kartici klubova (od zadatka 48: Više › Klubovi i članstva) otvara članstvo. Bez kluba, **Imam kod za povezivanje** otvara **KOD ZA POVEZIVANJE**, s
     praznim poljem (od zadatka 48: pločica **Povezivanje s klubom**, „Imam kod za povezivanje”).
   - Obavijest otvara obavijest, a **Sve obavijesti** vodi na **Poruke › Obavijesti**. Anketa otvara **Anketa**, a **Sve
     ankete** vodi na **Poruke › Ankete**.
   - Upozorenje o liječničkoj svjedodžbi otvara članstvo, a privole bez odgovora **Privole** tog člana. (od zadatka 48:
     pločica **Treba vas**; s više upozorenja prvo stranica s retkom po upozorenju.)
   - Otvorena članarina otvara **Članarine i uplate** tog člana. Ondje **Plati** otvara **Uplatnica**. (od zadatka 58: tap na
     redak članarine.)
   - S odabranim djetetom u retku osoba, **Stranica djeteta: …** (od zadatka 48: Više › **Sve o djetetu: …**) otvara **MOJA DJECA** s tim djetetom. Ondje termin,
     članarina, redak liječničkog pregleda i privole otvaraju svoje ekrane. (od zadatka 59: prvo pločica kluba **NK Primjer · U11**, pa
     na njezinoj stranici.)
   - Bez djece **Otvori „Moja djeca”**, a s pozivom **Pogledaj poziv**: oba otvaraju **MOJA DJECA** (od zadatka 48: bez djece
     Više › **Moja djeca**, a poziv je pločica **Čeka vas poziv**).
   - **Klub: …** (samo s ulogom u klubu) prebaci u način **Klub**, na karticu **Danas**, bez ičega otvorenog iznad. S više
     klubova i nijednim odabranim otvara **MOJI KLUBOVI**.
2. **Raspored**: termin otvara **Termin**. 🔔 i ❓ rade kao na Početnoj.
3. **Poruke**:
   - Razgovor se otvara u istom ekranu, a Natrag vraća na popis.
   - **Obavijesti**: obavijest otvara obavijest.
   - (Od zadatka 64, ☰ › **Obavijesti**: obavijest otvara svoju stranicu, a **Otvori** na dnu ono što otvara i push.)
   - **Ankete**: anketa otvara **Anketa**. Ako je anketa savjetovala odluku, **Ova anketa je savjetovala odluku kluba**
     otvara **Odluke kluba** (od zadatka 57: na anketi pod **Više**).
4. **Izbornik** (☰): svaki redak otvara svoj ekran: **Moja djeca**, **Moji klubovi**, **Prijava kluba**, **Članarine i
   uplate**, **Privole**, **Profil**, **Postavke**, **Pomoć**, **Obavijesti**, **Prijavi zabrinutost**, **Odluke kluba** i
   **Posebno uvjerenje** (od zadatka 48: Privole, Odluke kluba, Posebno uvjerenje i Prijava kluba pod **Više**). 👤 (od
   zadatka 48: pločica **Profil** na vrhu) otvara **Profil**, ❓ **Pomoć**, a ⚙️ **Postavke**. Iz njih:
   - **Moji klubovi**:
     - članstvo otvara članstvo, a ondje **Popis članova** popis članova kluba;
     - **Pridruži se drugom klubu** (upiši adresu ili kratki naziv kluba) otvara obrazac kluba;
     - **Imam kod za povezivanje** otvara **KOD ZA POVEZIVANJE**, s praznim poljem;
     - **Prijavite klub** otvara **PRIJAVA KLUBA**. Kod odobrenog zahtjeva **Otvori Moje klubove** vraća u Moje klubove.
     (od zadatka 60: ta tri retka su pod **Više**; **Pridruži se drugom klubu** prvo otvara svoju stranicu „Koji klub?”, a
     **Otvorite obrazac za upis** je tipka na dnu; zahtjev u Prijavi kluba je redak → njegova stranica s **Otvori Moje klubove** na dnu.)
   - **KOD ZA POVEZIVANJE**, nakon povezivanja: **Otvorite članstvo**, **Potvrdite privole** i **Otvorite „Moji klubovi”**
     otvaraju svoje ekrane.
   - **Članarine i uplate**: osoba otvara svoju karticu, a ondje **Plati** otvara **Uplatnica**. (od zadatka 58: redak članarine
     otvara Uplatnicu; kartica je pod **Više › Kartica**.)
   - **Privole**: osoba otvara svoje privole.
   - **Odluke kluba**: odluka otvara **Odluka …**. Ondje „zamijenjena odlukom …” i odluka koju ta zamjenjuje otvaraju tu
     odluku, a **Savjetodavna anketa** otvara **Anketa** (od zadatka 57: to su redovi; odluka koju vidi samo uprava piše „Tu odluku
     vidi samo uprava.”).
   - **Postavke**: **Profil**, **Privole**, **O aplikaciji Na Terenu**, **Novosti** i **Kako koristiti aplikaciju** (kao u
     zadatku 39).
   - **Klub: …** na vrhu prebaci u način Klub, na karticu Danas.

Način **Klub**:
5. **Danas**:
   - Termin otvara **Termin**. Ondje **Uredi** (za onoga tko piše termine) otvara obrazac termina, a **📋 Evidencija**
     otvara **Evidencija dolazaka**. (Od zadatka 49: **Više › Uredi termin** i pločica **Evidencija dolazaka**. Od zadatka 50:
     na Danas je evidencija pločica **Evidencija** na vrhu, a termin redak.)
   - **＋ Novi termin** otvara prazan obrazac. (Od zadatka 53: obrazac pita jedno pitanje po stranici, prvo **Koja grupa?**
     ili, s jednom grupom, **Gdje?**, pa sažetak sa **Spremi termin** na dnu.)
   - Kartice na vrhu: grupa u **Moje grupe** otvara popis grupe, **Upisi za odobrenje: …** otvara **Upisi**, **Dužnika: …**
     otvara **Dužnici** (blagajniku i predsjedniku), a redak u **Obveze kluba** otvara **Obveze kluba**. (Od zadatka 50: pločice
     **Upisi**, **Dužnici**, **Blagajna**, **Obveze kluba**; **Moje grupe** ispod tjedna, ostalo pod **Više › Što čeka upravu**.)
   - S više klubova, traka kluba ispod zaglavlja otvara **MOJI KLUBOVI**.
6. **Grupe**: grupa otvara popis grupe, a član na njemu stranicu člana.
   - Na popisu grupe **Razgovor grupe** i **Razgovor roditelja** prebacuju na karticu **Poruke**, s tim razgovorom
     otvorenim, a ekrani iznad se zatvore (kao i prije).
   - Na stranici člana **Poruka igraču i roditeljima** isto vodi na Poruke, s tim razgovorom. **Naplati gotovinu**
     (blagajniku i predsjedniku) otvara naplatu. (Od zadatka 52: član → **Članarine** → **Naplati gotovinu** na dnu.)
7. **Poruke**:
   - U **Obavijesti** ✏️ ili **＋ Nova obavijest** otvara obrazac (od zadatka 54: ✏️ uvijek otvara Nova poruka, obrazac samo
     **＋ Nova obavijest**). **Pošalji** zatvori obrazac i otvori poslanu obavijest;
     Natrag s nje vodi na Poruke.
   - Isto za **＋ Nova anketa** u **Ankete**: nakon slanja otvori se anketa.
   - Obavijest i anketa s popisa otvaraju svoj ekran. Na vlastitoj obavijesti **Ispravi** otvara obrazac s njom (od
     zadatka 56: **Više → Ispravi**).
8. **Izbornik** (☰) u načinu Klub:
   - **Promijeni klub** (s više klubova) otvara **MOJI KLUBOVI**. Odabir kluba prebaci na **Danas** u tom klubu, bez ičega
     otvorenog.
   - **Natrag u Moje** prebaci na **Početnu**.
   - Svaki redak otvara svoj ekran: **Termini**, **Dolasci**, **Popis grupe**, **Članovi**, **Upisi**, **Obavijesti**,
     **Liječničke svjedodžbe**, **Moj profil trenera**, **Dužnici**, **Blagajna**, **Ankete**, **Odluke**, **Obveze kluba**,
     **Zaštita djece** i **Prijavi zabrinutost** (vidiš one koje tvoja uloga smije). (od zadatka 48: **Obavijesti** su
     **Obavijesti kluba**, a **Dužnici**, **Blagajna**, **Liječničke svjedodžbe**, **Odluke**, **Obveze kluba** i **Zaštita
     djece** su pod **Više**.) Iz njih:
     - **Termini**: termin, **📋 Evidencija** i **＋ Novi termin** rade kao na Danas. (Od zadatka 50: pločica **Evidencija**,
       redak **Grupa:** i tipka **＋ Novi termin** dolje.)
     - **Dolasci**: termin otvara **Evidencija dolazaka**, a igrač svoju stranicu člana. (Od zadatka 51: igrači su pod **Više ›
       Brojke dolazaka**.)
     - **Članovi**, **Dužnici** i **Liječničke svjedodžbe**: član otvara stranicu člana.
     - **Obveze kluba**: **Otvorite gdje se to rješava** otvara stranicu člana, a na retku odluka **Odluke kluba**. (od
       zadatka 63: obveza je redak koji otvara svoju stranicu, a ondje je **Otvorite gdje se to rješava**.)
     - **Upisi**: zahtjev otvara taj zahtjev, a kod prihvaćenog **Otvorite člana** otvara stranicu člana.
     - **Obavijesti** i **Ankete**: **＋ Nova obavijest** i **＋ Nova anketa** otvaraju obrazac, a postojeća otvara svoj
       ekran. (od zadatka 48: **Obavijesti kluba**; od zadataka 56 i 57 **＋ Nova obavijest** i **＋ Nova anketa** su velike
       tipke na dnu.)
9. Tap na push za novu poruku prebaci na **Poruke**, s tim razgovorom otvorenim, kao i prije.
10. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 393` i `# fail 0`.

### Zadatak 44: VoiceOver i Smanji pokret, provjera ažuriranja bez veze, testovi-čuvari, i18next u prijavi (23.11.2026.)

Iz weAndMeovih zadataka 46, 47, 49 i 50. **Samo JavaScript:** fingerprint je isti prije i poslije (dev iOS `a01a46a7…`,
Android `b1903217…`), pa nije potreban novi build. Provjerava se na **Na Terenu Code s Metrom** (§3), na iPhoneu; točke 1–4
traže VoiceOver ili Smanji pokret, a njih ima samo mobitel. API se ne mijenja.

Prije provjere, za VoiceOver:
- Uključuje se u **Postavke › Pristupačnost › VoiceOver** (Settings › Accessibility › VoiceOver). Lakše je s prečacem:
  **Postavke › Pristupačnost › Prečac pristupačnosti › VoiceOver**, pa ga trostruki klik bočne tipke uključi i isključi.
- Dok je uključen: jedan tap označi stavku i pročita je, dvostruki tap je „tapni”, povlačenje jednim prstom udesno ili
  ulijevo ide na sljedeću ili prethodnu stavku. **Povratak je Z s dva prsta**: dva prsta na ekran, pa brzo
  lijevo-desno-lijevo, kao da crtaš slovo Z.

1. **Povratak s dva prsta (VoiceOver):**
   - Na **Početnoj** označi 🔔 i dvostruko tapni: otvori se **Obavijesti** (do zadatka 64 naslov „OBAVIJESTI”). Z s dva
     prsta: natrag na **Početnu**.
   - Na Početnoj opet Z: **ništa se ne dogodi** (najviše kratki zvuk), aplikacija ostaje na Početnoj. Isto na
     **Rasporedu**, **Porukama** i **Izborniku**.
   - **Izbornik** → ⚙️ (**Postavke**; do zadatka 65 „POSTAVKE”) → **Jezik** (od zadatka 65 redak **Jezik aplikacije** →
     stranica **Jezik**). Z vrati na **Postavke**, isto kao tipka **Natrag** na Jeziku, a ne na Izbornik. Još jedan Z vrati
     na **Izbornik**.
   - Odjavljen, na ekranu **Prijava** (bez ičega ispod): Z ne radi ništa, Prijava ostaje.
2. **Smanji pokret uključen** (**Postavke › Pristupačnost › Pokret › Smanji pokret**; Settings › Accessibility › Motion
   › Reduce Motion), VoiceOver isključen:
   - Na Početnoj tapni 🔔. **Obavijesti** se samo pojave, ne kliznu s desna.
   - Prstom s lijevog ruba polako vuci udesno: ekran prati prst kao i prije. Pusti ga nakon trećine širine: odmah nestane,
     bez klizanja, i vidi se Početna.
   - Opet otvori Obavijesti, vuci malo, manje od trećine, i pusti: ekran je odmah opet na mjestu, bez opruge.
   - **Izbornik** → ⚙️ → **Jezik**, pa povlačenje s ruba: natrag na Postavke bez klizanja.
   - Na **Rasporedu** povlačenje s ruba ide na **Početnu** bez klizanja.
3. **Smanji pokret isključen:** sve klizi kao i prije. Otvoreni ekran uđe s desna, a pušten nakon povlačenja klizne van ili
   se vrati na mjesto.
4. **Donja traka i sadržaj ispod otvorenog ekrana (VoiceOver):**
   - Na Početnoj, u donjoj traci: **Početna** se čita kao kartica, *odabrana*; **Raspored**, **Poruke** i **Izbornik** kao
     kartice bez „odabrano”. U načinu **Klub** isto za **Danas**, **Grupe**, **Poruke** i **Izbornik**.
   - 🔔 se čita kao tipka **Obavijesti**, ❓ kao **Pomoć** (tako je bilo i prije; od zadatka 47 s nepročitanima „Obavijesti,
     nepročitano: 3”).
   - Otvori **Obavijesti** i povlači jednim prstom udesno do zadnje stavke, pa još jednom: VoiceOver ne prelazi na
     sadržaj Početne ispod (nekad je mogao), nego ostaje na zadnjoj stavci (kratki zvuk).
5. **Ažuriranje preko zraka nakon pokretanja bez veze** (kasnije, **na Na Terenu Dev buildu** s uključenim ažuriranjima;
   na Code buildu su isključena): objavi ažuriranje i pokreni se u njega, pa objavi još jedno. Uključi **način rada u
   zrakoplovu** (i provjeri da je Wi-Fi isključen), potpuno zatvori aplikaciju i otvori je: ništa se ne pojavi. Isključi
   način rada u zrakoplovu i unutar minute pošalji aplikaciju u pozadinu i vrati je. **Treba:** za nekoliko sekundi iznad
   donje trake **Ispravak je spreman. · Ponovno pokreni · Kasnije** (od zadatka 47: **Kasnije · Ponovno pokreni**, Ponovno
   pokreni desno) (dosad tek nakon 30 minuta). Na iPhoneu; Android tu
   grešku zove „Unable to resolve host”, a ona se i dalje broji kao provjera (pravilo weAndMea i tempoLaba).
   Dok traka stoji: kao trener, bez veze, otvori evidenciju (**Danas** → trening) i tapni jednog igrača, zatvori je.
   **Treba:** traka piše **Ispravak je spreman. Prvo se mora poslati evidencija dolazaka.**, a **Ponovno pokreni** je siv
   (i na **O aplikaciji Na Terenu**: „Evidencija dolazaka još nije poslana. …”). Kad se veza vrati i evidencija pošalje,
   **Ponovno pokreni** opet radi. Tako je bilo i prije; kod koji to čita premješten je u `hooks/useRestartHold.ts`.
6. **Prijava i jezik** (jedna linija u prijavi: i18next se sada uvozi na vrhu, ne `require()`): zatvori aplikaciju
   skroz i otvori je, prijavi se. Početna je na hrvatskom, bez ključeva poput `home.headerTitle`; **Izbornik** → **Postavke**
   → **Jezik** → engleski: tekstovi odmah na engleskom, pa natrag na hrvatski.
7. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 383` i `# fail 0`.

### Zadatak 43: odjava s drugog mjesta vrijedi već pri sljedećem dodiru, odjava bez veze ostaje odjava (23.11.2026.)

Samo JavaScript (nije potreban novi build): **Na Terenu Code s Metrom** (§3), na iPhoneu i na Androidu; točke 1, 2 i 4
vrijede i u web aplikaciji iz Metra (§4). API se ne mijenja. Za točku 1 treba **probni račun** (ne svoj: „Odjavi sa svih
uređaja” na vlastitom računu odjavljuje i tvoju konzolu) i administrator u konzoli (`http://localhost:5973`).
1. Mobitel: **Prijava** probnim računom i ostani na **Početnoj**. Radi to odmah nakon prijave: prijava mlađa od sat
   vremena se ne obnavlja, pa je sigurno da odjavljuje ovaj ispravak, a ne obnova prijave. U konzoli kao administrator:
   **Korisnici** → pronađi probni račun → otvori ga → **Sesije** → **Odjavi sa svih uređaja** → **Odjavi svugdje**. Na
   mobitelu, **bez prebacivanja aplikacije u pozadinu**, tapni nešto što učitava podatke: povuci Početnu prema dolje ili
   **Izbornik** → **Članarine**. **Treba:** ekran **Prijava**, najkasnije pri tom dodiru. Dosad je aplikacija ostajala „prijavljena”, a svaki
   zahtjev javljao grešku, sve do sljedeće obnove prijave (do oko 1 h 15 min). Evidencija dolazaka upisana, a još
   neposlana, ostaje i šalje se nakon sljedeće prijave, kao i dosad kad bi prijava istekla.
2. Isto s drugog uređaja: probni račun prijavljen na mobitelu i u pregledniku (`http://localhost:8095/`). U pregledniku
   **Izbornik** → **Profil** → **Prijavljeni uređaji** → **Odjavi sve ostale uređaje** → potvrdi (od zadatka 64: **Profil → Više →
   Prijavljeni uređaji (n)**, a potvrda je stranica s **Odustani · Odjavi sve ostale uređaje**). Na mobitelu tapni nešto
   što učitava podatke. **Treba:** mobitel odmah na ekranu **Prijava**, preglednik ostaje prijavljen.
3. Odjava bez veze: mobitel prijavljen. Uključi **način rada u zrakoplovu** (i provjeri da je Wi-Fi isključen) →
   **Izbornik** → **Postavke** → na dnu **Odjava** → **Odjaviti se?** → **Odjava**. **Treba:** nakon nekoliko sekundi
   ekran **Prijava**. Isključi način rada u zrakoplovu, zatvori aplikaciju (ukloni je iz nedavnih) i otvori je ponovno.
   **Treba:** i dalje ekran **Prijava**, ne Početna. (Sam slučaj koji je ispravljen, obnova prijave koja stigne tek nakon
   odjave, na mobitelu se vidi samo kad obnova krene baš u trenutku odjave; njega provjerava `npm test`.)
4. Greška koja nije odjava ne odjavljuje: bez veze (Wi-Fi i mobilni podaci isključeni, **Izvanmrežni način** isključen)
   povuci Početnu prema dolje. **Treba:** „Nema veze s poslužiteljem. …”, a aplikacija ostaje prijavljena i nakon što
   uključiš vezu.
5. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 341` i `# fail 0`.
6. **Na Na Terenu Dev buildu** (kasnije, kad ga bude: TestFlight / Play internal): točke 1 i 3 još jednom, s dev
   serverom.

### Zadatak 42: slanje datoteka s mobitela — fotografija profila, račun u Blagajni, slike obavijesti i Poruka (22.11.2026.)

Samo JavaScript (nije potreban novi build): **Na Terenu Code s Metrom** (§3), na iPhoneu i na Androidu. Greška je bila u
svakom buildu na mobitelu (i u Na Terenu Code), nikad u pregledniku: **web aplikacija ovdje ništa ne dokazuje**. Dosad je
slanje datoteke odmah javljalo „Nešto je pošlo po zlu. Pokušajte ponovno.” (u Blagajni „Unos je spremljen, ali
fotografija računa nije.”), a ništa nije stiglo do API-ja. Gdje se vidi da je datoteka stigla: na ekranu (točke ispod), u
terminalu Metra redak `[ApiClient] Response status: 201 for POST …` (ne `Request failed for POST …`), i na
Macu nova datoteka u `~/_mycode/naTerenu/api/uploads/` (`ls -lt` u mapi iz točke: najnovija je na vrhu, s današnjim
vremenom). Ako je mobitel na Wi-Fiju, a API na Macu, mreža mora biti ista (§3).
1. **Izbornik** → **Profil** → tap na fotografiju ili početno slovo na vrhu (ispod piše **Dodajte fotografiju** ili
   **Promijenite fotografiju**; od zadatka 64 pločica **Fotografija profila** otvara svoju stranicu) → **Fotografija profila**: **🖼 Odaberite iz fotografija** → odaberi sliku (kvadratni
   izrez) → **Odaberi** (Android: potvrdi izrez kvačicom). **Treba:** nema „Nešto je pošlo po zlu”, na vrhu Profila je nova
   fotografija, a i kartica na vrhu **Postavki** ima je (od zadatka 65: pločica s imenom). Na Macu: `ls -lt ~/_mycode/naTerenu/api/uploads/avatars | head -3`.
   Ponovi s **📷 Fotografirajte**.
2. Način **Klub**, uloga predsjednik ili blagajnik: **Izbornik** → **Blagajna** (od zadatka 48: **Izbornik → Više →
   Blagajna**; od zadatka 50 i pločica **Blagajna** na **Danas**) → **Brzi unos gotovine**: **Izdatak**,
   **Iznos (€)** npr. `1,50`, **Vrsta**, pa **📷 Fotografirajte račun** (ili **🖼️ Odaberite sliku**) → ispod piše **Račun
   spreman: …** → **Spremite unos** (od zadatka 62: **Fotografija računa** je redak koji otvara te dvije tipke, a „Račun spreman: …”
   piše u retku). **Treba:** **Spremljeno: I-… · 1,50 €** i ispod **Fotografija računa je spremljena uz
   unos.**, bez „fotografija računa nije”. U konzoli (**Blagajna**) taj unos ima fotografiju. Na Macu:
   `ls -lt ~/_mycode/naTerenu/api/uploads/treasury/*/ | head -5`. (Unos u blagajni ostaje: ovo je baza na Macu, ne
   klupska.)
3. Način **Klub**, uloga predsjednik, tajnik ili trener: **Izbornik** → **Obavijesti** → **＋ Nova obavijest**: **Naslov**,
   **Tekst**, **Kome** (npr. jedna grupa), **Dodaj slike (0/5)** → odaberi dvije slike → **Pošalji**. **Treba:** nema
   „Nešto je pošlo po zlu”, otvara se poslana obavijest, a ispod teksta su dva gumba **📎 <naziv slike>** (tap otvara
   dijeljenje slike). (Od zadatka 56: **Izbornik → Obavijesti kluba**; slike su **Više → Slike → Odaberite slike**, Kome je
   redak koji otvara **Kome?**, a privitci su redovi **📎 <naziv slike>** ↗.) Na Macu:
   `ls -lt ~/_mycode/naTerenu/api/uploads/announcements/*/ | head -5` (dvije nove). Obavijest bez slika i dalje se šalje.
4. **Poruke** → razgovor u kojem su fotografije dopuštene (u razgovoru s maloljetnicima samo ako ih je klub uključio, inače
   piše „Fotografije u razgovorima s maloljetnicima u ovom klubu nisu uključene.” — to je pravilo, ne greška) → **+** →
   **Galerija** → odaberi do 10 slika → upiši **Opis fotografija (nije obavezan)** → **Pošalji**. **Treba:** nema „Nešto je
   pošlo po zlu”, poruka sa slikama i opisom je u razgovoru, a drugi sudionik je vidi. Ponovi s **Kamera**. (od zadatka
   54: **+** otvara stranicu **Dodaj** s redovima **Kamera**, **Galerija**, **Anketa**; **Pošalji** je okrugla tipka **↑**.)
   Na Macu: `ls -lt ~/_mycode/naTerenu/api/uploads/chat/*/ | head -5`.
5. **Na Macu, Console.app** (Applications → Utilities → Console; mobitel na kabel, otključan): lijevo odaberi iPhone →
   **Start streaming**, u tražilicu upiši `FormDataPart`, pa ponovi točke 1–4. **Treba:** nijedan redak
   `Unsupported FormDataPart implementation` (prije ispravka bio je uz `[ApiClient] Request failed for POST
   …/user/profile/me/avatar`). Isto u terminalu Metra: nema `Request failed for POST`. Android: `adb logcat | grep -i
   formdatapart` ne ispisuje ništa.
6. Bez veze (Wi-Fi i mobilni podaci isključeni, **Izvanmrežni način** isključen) ponovi točku 1. **Treba:** „Nema veze s
   poslužiteljem. Provjerite internetsku vezu i pokušajte ponovno.”, kao i za svaki drugi zahtjev bez veze, ne „Nešto je
   pošlo po zlu”. Uključi vezu.
7. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 321` i `# fail 0`.
8. **Na Na Terenu Dev buildu** (kasnije, kad ga bude: TestFlight / Play internal): točke 1–5 još jednom, s dev serverom;
   tamo `uploads/` ne postoji (datoteke idu u S3), pa je dokaz ekran i Console.app.

### Zadatak 40: popis ostaje gdje je bio kad se vratiš s člana, kao u weAndMe (21.11.2026.)

Samo JavaScript (nije potreban novi build): Na Terenu Code s Metrom (§3) ili web iz Metra (§4). Dosad se ekran ispod
otvorenog gradio iznova: **Natrag** ga je vraćao na vrh, prazne tražilice, s kotačićem i ponovnim učitavanjem. Sada ostaje
kakav je bio. „Natrag” u točkama ispod je gumb **Natrag** gore lijevo; svaku točku ponovi i **povlačenjem s lijevog ruba
udesno**, a na Androidu i tipkom za natrag. Za točke 1–4 i 8 treba uloga u klubu (predsjednik, tajnik ili trener), u
načinu **Klub**.
1. **Izbornik** → **Članovi**. Pomakni popis do dna i tapni zadnjeg člana → **Član** → Natrag. **Treba:** popis je točno
   ondje gdje si stao, isti članovi, bez kotačića; ništa ne trepne.
2. U **Članovi** upiši dio imena (npr. „Lu”), tapni rezultat → Natrag. **Treba:** u polju i dalje piše „Lu” s istim
   rezultatima. Tipkovnica je zatvorena (otvaranje člana ju zatvara); tap u polje i možeš nastaviti tipkati.
3. **Grupe** (donja traka) → grupa → pomakni **Popis grupe** dolje → član → Natrag: popis grupe je gdje je bio. Natrag →
   Grupe.
4. **Izbornik** → **Liječničke svjedodžbe**: odaberi grupu (npr. **U11**), tapni člana sa statusom **Nema svjedodžbe** → na
   stranici člana **Prikaži** (od zadatka 52: redak **Liječnička svjedodžba**) → **Upiši pregled** → **Spremi** (od zadatka 59
   pregled se upisuje korak po korak, s **Dalje**, do **Spremi**) → Natrag. **Treba:** odabrana grupa je ostala, popis je na
   istom mjestu, a taj član ima novi status (bez kotačića preko popisa). (od zadatka 63: grupa se bira u retku **Grupa: Sve
   grupe** → **Koja grupa?**, a Liječničke svjedodžbe su pod **Izbornik → Više**.)
5. **Izbornik** → **Postavke**: pomakni do dna → **O aplikaciji Na Terenu** → Natrag. **Treba:** Postavke su i dalje na
   dnu. Isto za **Novosti**.
6. **Postavke** → **Kako koristiti aplikaciju**: pomakni popis članaka dolje, otvori članak. **Treba:** članak se otvara na
   svom vrhu (dosad se otvarao pomaknut kao popis). Natrag: popis članaka je gdje je bio.
7. **Obavijesti** (u Izborniku): pomakni dolje, tapni obavijest koja nešto otvara (npr. termin) → Natrag. **Treba:** popis
   na istom mjestu, ta obavijest je pročitana, bez kotačića. (Od zadatka 64: tap otvara stranicu obavijesti, pa **Otvori** → Natrag
   vraća na tu stranicu, a još jedan Natrag na popis, na isto mjesto.)
8. **Izbornik** → **Termini** (odaberi grupu) → današnji termin → **Evidencija dolazaka** → Natrag → Natrag: svaki ekran
   je onakav kakav je bio, Termini s istom odabranom grupom. (od zadatka 50: grupa se bira u retku **Grupa: Sve grupe** →
   **Koja grupa?**; od zadatka 49 na Terminu je pločica **Evidencija dolazaka**.)
9. Način **Moje**: **Izbornik** → **Privole** → osoba s „Nedostaje odgovora: …” → odgovori → Natrag. **Treba:** popis je
   na istom mjestu, a „Nedostaje odgovora” za tu osobu je nestalo. (od zadatka 48: **Izbornik → Više → Privole**; od
   zadatka 58 osoba je redak, a odgovara se pitanje po pitanje pod **Čeka vaš odgovor**, pa **Spremite odgovore**.)
10. **Izbornik** → **Moji klubovi** → **Pridruži se drugom klubu** (adresa ili kratki naziv kluba) → obrazac kluba →
    **Pošaljite zahtjev za upis** → Natrag. **Treba:** novi zahtjev je odmah na popisu zahtjeva u Mojim klubovima. (od zadatka 60:
    **Pridruži se drugom klubu** je pod **Više** i ima svoju stranicu; zahtjev je redak pod **Moji zahtjevi za upis**.)
11. Ako stigne push dok je otvoren **Skenirajte QR kod** (Početna → **Imam kod za povezivanje**) i tapneš ga: skener se
    zatvara (kamera se gasi), otvara se ono što push otvara; Natrag vraća na ekran s kodom, bez kamere. (od zadatka 60:
    **Skenirajte QR kod** je redak ispod polja za kod.)
12. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 310` i `# fail 0`.

### Zadatak 39: Postavke kao u weAndMe — račun na vrhu, O aplikaciji kao zasebna stranica (20.11.2026.)

Samo JavaScript (nije potreban novi build): Na Terenu Code s Metrom (§3) ili web iz Metra (§4). Nijedna postavka nije
uklonjena, samo premještena; popis gdje je što: `CHANGELOG.md` › „Task 39”.
1. **Izbornik** → **Postavke**. **Treba:** na vrhu kartica s fotografijom ili početnim slovom, imenom i e-mailom. Ispod
   crte samo ono što za tebe postoji: **Klub** (klub u kojem imaš ulogu i uloge, npr. „NK Primjer · Trener”), **Član
   kluba** (klub za koji igraš ili u kojem si član), **Djeca** (djeca kojima si roditelj ili skrbnik), **Pratnja** (djeca
   koju pratiš). Roditelj bez uloge vidi samo Djecu (i Član kluba ako je i sam član). Igrač samo Član kluba. Trener i
   uprava vide Klub s ulogama. Tap na karticu otvara **Profil**, **Natrag** vraća u Postavke.
2. Ispod kartice redom: **Profil** (ime, kontakt, klubovi i prijavljeni uređaji), **Kako koristiti aplikaciju**, **JEZIK**,
   **PRIKAZ** (Tema, Veličina teksta; od zadatka 46: Tema tri dijela, **Veličina** redak → Koliko veliko?), **OBAVIJESTI** (Push obavijesti, Zvukovi upozorenja: samo na mobitelu s pushom),
   **OBAVIJESTI KLUBOVA** (kad neki klub šalje obavijesti; napomena na dnu sada ima rub kao i reci iznad), **DOPUŠTENJA**,
   **IZVANMREŽNI NAČIN**, **PRIVATNOST** (Vaši podaci, Privole, Pošalji mi moje podatke), **RAČUN** (Obriši podatke
   aplikacije, Obriši račun), crveni gumb **Odjava**, i na dnu **O APLIKACIJI** (O aplikaciji Na Terenu s verzijom
   desno, Novosti s najnovijim zapisom ispod). (od zadatka 65: kartica je pločica, svaki red svoja kartica, prekidači su cijeli
   redovi, **Odjava** je crveni redak, a na dnu je **Što je ovo?**.)
3. **Privole** → otvara isti ekran kao Izbornik → **Privole** (od zadatka 48: Izbornik → **Više** → **Privole**). **Natrag**
   vraća u Postavke.
4. **Pošalji mi moje podatke** → pitanje **Kopija vaših podataka** s objašnjenjem, **Odustani** / **Pošalji**. **Pošalji** →
   **Šaljemo** (na Macu se mail samo zapiše u log API-ja). **Vaši podaci** više nemaju taj gumb (tekstovi i **Pišite
   nam** su ostali). **Obriši račun** i dalje nudi kopiju prije zahtjeva. (od zadatka 65: pitanje je na stranici, s **Odustani ·
   Pošalji** na dnu; i u prvom koraku **Obriši račun** **Pošalji mi moje podatke** pita isto, dosad je slalo odmah.)
5. **O aplikaciji Na Terenu** → ekran **O APLIKACIJI**: **Verzija** `0.0.1` (na mobitelu ispod sitnije **Ažuriranja
   preko zraka isključena su u ovom izdanju**, u pregledniku ništa), pa **PRAVNO**: **Pravila privatnosti**, **Uvjeti
   korištenja**, **Obrada podataka za klubove** (svaki otvara stranicu weba), pa **KONTAKT**: **Pišite nam**
   (`info@naterenu.app`, otvara mail). Na dnu „Na Terenu 0.0.1”. Tap **Verzija** → **NOVOSTI** (**v0.0.1**, **Ova
   verzija**); **Natrag** → O aplikaciji → **Natrag** → Postavke. Lijevi rub (povlačenje udesno) radi isto. (od zadatka 65:
   naslovi **O aplikaciji** i **Novosti**, svaki red je kartica, pravni reci i **Pišite nam** imaju ↗, **Ova verzija** je riječ.)
6. Postavke → **Novosti** (zadnji redak) → **Novosti** izravno (od zadatka 65 ispod je još redak **Što je ovo?**).
7. **Izvanmrežni način** uključi. **Treba:** nema **Obriši račun** ni **Pošalji mi moje podatke** (oba šalju zahtjev
   poslužitelju), **Obriši podatke aplikacije** ostaje. Isključi.
8. **Tamno** pa **Velika** slova (od zadatka 46: **Veličina** → **Veća**): kartica na vrhu, reci i O aplikaciji čitaju se
   cijeli (dugi reci prelaze u dva retka), ništa nije odrezano. Isto u **Svijetlo**. Vrati svoje.
9. **Jezik** → engleski: **SETTINGS**, kartica (**CLUB**, **MEMBER OF**, **CHILDREN**), **About Na Terenu**, **What's
   new**, ekran **ABOUT** (**LEGAL** s **Data processing for clubs**, **CONTACT**). Vrati hrvatski. (od zadatka 65: naslovi
   **Settings** i **About**; Jezik je stranica s velikim tipkama **Hrvatski · English**.)
10. Web aplikacija u širokom prozoru preglednika (`http://localhost:8095/postavke`): Postavke su stupac na sredini
    (najviše oko 680 točaka širok; od zadatka 47 najviše 600 pt, kao cijela aplikacija), ne razvučene od ruba do ruba.
    **O aplikaciji Na Terenu**: adresa je `/postavke/o-aplikaciji`, **Novosti** `/postavke/novosti`; osvježi stranicu: ista
    stranica ostaje.
11. **Na Na Terenu Dev buildu** (kasnije, kad ga bude): točke 6–10 zadatka 37 sada su na stranici **O aplikaciji Na
    Terenu** (Verzija, ispod **Provjeri ažuriranja** / **Ponovno pokreni za ažuriranje**). Dok ispravak čeka, u Postavkama
    ispod **O aplikaciji Na Terenu** piše **Ispravak je spreman.** (od zadatka 65: **Ponovno pokreni za ažuriranje** je velika
    tipka na dnu stranice O aplikaciji; redak **Provjeri ažuriranja** ostaje i piše stanje.)
12. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 281` i `# fail 0`.

### Zadatak 38: prijava traje 30 dana od zadnjeg otvaranja, kao u eventDrawMe (20.11.2026.)

Samo JavaScript u aplikaciji (nije potreban novi build: Na Terenu Code s Metrom, §3, ili web iz Metra, §4), ali **najprije
novi API** (`npm run build` u `api/` i ponovno pokrenut API; na serveru i `bin/saveProceduresInDB.sh`). Aplikacija (mobitel
i preglednik) dobiva prijavu od 30 dana i obnavlja je pri svakom otvaranju; konzola ostaje 8 sati. Prijava stara manje od
sat vremena ne obnavlja se, pa točke 3–5 radi barem sat nakon prijave.
1. Mobitel: **Prijava** svojim računom. Zatvori aplikaciju (ukloni je iz nedavnih) i otvori je **sutradan** (više od
   8 sati poslije). **Treba:** odmah Početna, bez ekrana Prijava (dosad je nakon 8 sati tražila ponovnu prijavu).
2. Web aplikacija u pregledniku (`http://localhost:8095/`): prijavi se, zatvori karticu, otvori je sutradan. **Treba:** i
   dalje prijavljen. **Izbornik** → **Profil** → **Prijavljeni uređaji**: vide se i mobitel i preglednik. (Od zadatka 64:
   **Profil → Više → Prijavljeni uređaji (n)**; ovaj uređaj piše „Ovaj uređaj”, ostali su redovi, a **Odjavi** pita na stranici
   uređaja.)
3. Barem sat nakon prijave na mobitelu: u pregledniku **Izbornik** → **Profil** → **Prijavljeni uređaji** → uz mobitel
   **Odjavi** → potvrdi (od zadatka 64: **Profil → Više → Prijavljeni uređaji (n)** → mobitel → pitanje na stranici,
   **Odustani · Odjavi**). Na mobitelu prebaci aplikaciju u pozadinu i vrati je. **Treba:** ekran **Prijava** (odjava s
   drugog uređaja vrijedi odmah; dosad je mobitel to saznao tek kad bi prijava istekla).
4. Ponovno se prijavi na mobitelu i u pregledniku. Barem sat poslije, na mobitelu **Izbornik** → **Profil** → **Promijeni
   lozinku** (trenutna, nova, ponovite novu). **Treba:** **Lozinka je promijenjena.**, a mobitel ostaje prijavljen i
   sutradan. Preglednik: osvježi stranicu ili vrati karticu. **Treba:** ekran **Prijava** (stara lozinka ne vrijedi, nova
   vrijedi).
5. Isto s **Odjavi sve ostale uređaje** (Profil › Prijavljeni uređaji; od zadatka 64 **Profil › Više › Prijavljeni uređaji
   (n)**, tipka na dnu, pita na stranici): ostali uređaji idu na Prijavu, ovaj ostaje.
6. Trener na mobitelu u načinu **Klub** (račun s ulogom trenera). Predsjednik u konzoli: **Uloge** → uz trenera **Ukloni
   ulogu** → potvrdi. **Treba:** na trenerovu mobitelu u nekoliko sekundi nema više „Klub: …” (aplikacija se vraća u
   **Moje**), podaci kluba se više ne otvaraju, a trener ostaje prijavljen. Vrati mu ulogu (Uloge → pozovi ponovno).
7. **Postavke** → **Izvanmrežni način** uključi, aplikaciju prebaci u pozadinu i vrati. **Treba:** i dalje prijavljen,
   ništa se ne mijenja. Isključi izvanmrežni način.
8. Konzola (`http://localhost:5973`): prijava kao prije; nakon 30 minuta bez rada odjavljuje kao prije, a nakon 8 sati
   (na Macu 4 sata) treba se ponovno prijaviti, i bez neaktivnosti.
9. Na Macu: `cd ~/_mycode/naTerenu/api && npx jest sessions.db` (15 prolazi) i `cd ~/_mycode/naTerenu/app/src/naTerenuApp &&
   npm test` (239 prolazi).

### Zadatak 37: koji kod radi, Provjeri ažuriranja, Ponovno pokreni, Novosti s „ažuriranjem N” (20.11.2026.)

Samo JavaScript (nativno se ništa ne mijenja, nije potreban novi build): dovoljno je Na Terenu Code s Metrom (§3) ili
web iz Metra. Ažuriranja preko zraka u Code buildu su isključena, pa se gumbi i traka „Ispravak je spreman” vide tek na
Na Terenu Dev buildu (točke 6–10, kad postoji EAS projekt i store build: `PUBLISHNEWdev.md` C, pa A i B).
1. **Izbornik** → **Postavke** → skroz dolje, kartica **Račun** → **Verzija**: desno piše `0.0.1`, a ispod riječi
   Verzija sitnije **Ažuriranja preko zraka isključena su u ovom izdanju**. Ispod nema gumba **Provjeri ažuriranja**.
2. Tap **Verzija** → **Novosti**: na vrhu **v0.0.1** s oznakom **Ova verzija**, ispod datum i stavke na hrvatskom.
   **Natrag**. Postavke → **Jezik** → engleski: Novosti su na engleskom (**WHAT'S NEW**, od zadatka 65 **What's new**; **This version**), redak pod
   Version **Over-the-air updates are off in this build**. Vrati hrvatski.
3. Postavke → **Tema**: **Tamno**, pa **Veličina teksta**: **Velika** (od zadatka 46: **Veličina** → **Veća**): redak ispod Verzije čita se cijeli (prelazi u dva
   retka, ništa nije odrezano) i u tamnoj i u svijetloj temi. Vrati **Normalna** (od zadatka 46: **Srednja**) i svoju temu.
4. **Početna**, **Raspored**, **Poruke**, **Izbornik** (i u načinu **Klub**: **Danas**, **Grupe**): iznad donje trake
   nema nikakve nove trake (u Code buildu ispravak nikad nije spreman).
5. Web iz Metra (`npm run web`, `http://localhost:8095/`): **Izbornik** → **Postavke** → **Verzija**: samo `0.0.1`,
   bez retka ispod i bez gumba; Novosti kao u točki 2.
6. **Na Na Terenu Dev buildu** (kasnije): Postavke → **Verzija**: ispod piše **Ugrađeni kod · kanal development**, ispod
   retka **Provjeri ažuriranja**. Bez objavljenog ispravka: tap → **Traži se ažuriranje…** → **Nema ažuriranja: ovo je
   najnovije.**
7. Objavi ispravak (`PUBLISHNEWdev.md` B, npr. promijenjen jedan tekst). Postavke → **Provjeri ažuriranja**: **Traži se
   ažuriranje…**, **Preuzima se ažuriranje…**, pa gumb postaje **Ponovno pokreni za ažuriranje** (ispod **Ažuriranje je
   preuzeto.**; od zadatka 65 redak **Provjeri ažuriranja** piše **Ažuriranje je preuzeto.**, a **Ponovno pokreni za ažuriranje**
   je velika tipka na dnu stranice). **Natrag** na Početnu: iznad donje trake piše **Ispravak je spreman.** · **Ponovno pokreni** ·
   **Kasnije** (od zadatka 47: **Kasnije · Ponovno pokreni**, tipke od 44 pt). Tap **Kasnije**: traka nestaje (do idućeg pokretanja). Postavke → **Ponovno pokreni za ažuriranje**:
   aplikacija se ponovno pokrene, promijenjeni tekst je tu, a **Verzija** pokazuje `0.0.1 · 1a2b3c4d` i ispod
   **Ažuriranje 1a2b3c4d · <datum i vrijeme> · kanal development**. Novosti: na vrhu **v0.0.1, ažuriranje 1** s **Ova
   verzija**, ispod **v0.0.1** bez oznake.
8. **Evidencija bez veze** (kao trener, sljedeći ispravak preuzet, traka vidljiva): **Danas** → trening → **Evidencija**
   (od zadatka 50: na Danas izravno pločica **Evidencija**) u načinu rada u zrakoplovu, tapni dva igrača (**nije
   poslano**), **Natrag**: traka piše **Ispravak je spreman. Prvo se mora poslati evidencija dolazaka.**, a **Ponovno
   pokreni** je siv i ne reagira; isto u Postavkama (**Evidencija dolazaka još nije poslana. Ponovno pokrenite kad se
   pošalje.**; od zadatka 65 na stranici O aplikaciji, iznad sive tipke **Ponovno pokreni za ažuriranje** na dnu).
   Isključi način rada u zrakoplovu: kad nestane „nije poslano”, **Ponovno pokreni** opet radi. Aplikacija se sama ne
   pokreće ponovno ni u jednom trenutku.
9. **Izvanmrežni način** uključen (Postavke): gumb piše **Izvanmrežni način je uključen: ažuriranja se ne provjeravaju**
   i ne reagira (od zadatka 65 to piše sivi redak umjesto **Provjeri ažuriranja**); preuzet ispravak i dalje nudi
   **Ponovno pokreni za ažuriranje** (za to ne treba veza).
10. Tamna tema i **Velika** slova (od zadatka 46: **Veća**): traka iznad donje trake čita se cijela (tekst gore,
    **Ponovno pokreni** i **Kasnije** desno ispod kad nema mjesta), ništa ne prekriva donju traku ni sadržaj.
11. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 228` i `# fail 0`.

### Zadatak 36: prijava u sigurnoj pohrani mobitela, jezik mobitela, Metro (20.11.2026.)

Aplikacija izgleda isto. Prijava se na mobitelu sada čuva u sigurnoj pohrani uređaja (iPhone: Keychain, Android:
Keystore), a ne kao običan tekst, a jezik mobitela aplikacija čita kao i ostale naše aplikacije (`expo-localization`).
Oboje je nativno, pa treba **novi Code build na kabel**. Web aplikacija radi kao prije.
1. **Prije novog builda**, sa starim Na Terenu Code na mobitelu: prijavi se i **ne odjavljuj se**. Staru aplikaciju
   **ne briši**: novi build ide preko nje (obrisana aplikacija gubi i staru prijavu).
2. Novi build, kao u §3: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run ios:device` (Android:
   `npm run android:device`). Build mora proći.
3. Otvori aplikaciju: **i dalje si prijavljen**, bez nove prijave, i **Početna** pokazuje tvoje podatke. Zatvori
   aplikaciju do kraja (povuci je gore s popisa otvorenih) i otvori je ponovo: i dalje prijavljen.
4. Veza uživo: dok netko u konzoli objavi obavijest tvom klubu, ona stiže odmah, bez osvježavanja.
5. Kao trener (npr. trener1): **Izbornik** → **Klub: NK Primjer** → **Danas** → trening → **Evidencija** (od zadatka 50:
   na Danas izravno pločica **Evidencija**). U načinu rada u zrakoplovu tapni igrača: piše **nije poslano**; isključi
   način rada u zrakoplovu: natpis nestaje, igrač ostaje označen.
6. **Izbornik** → **Postavke** → **Odjava** → **Odjava**: otvara se prijava. Zatvori aplikaciju do kraja i otvori je
   ponovo: i dalje prijava (prijava je obrisana i iz sigurne pohrane).
7. **Mobitel na engleskom**, odjavljen: iPhone Settings → General → Language & Region → iPhone Language → English (ili
   samo za aplikaciju: Settings → Apps → Na Terenu Code → Language → English); Android: Postavke → Sustav → Jezici →
   English na vrh. Otvori aplikaciju: prijava je **na engleskom** (gumb **Sign In**). Vrati mobitel na hrvatski: prijava
   je opet na hrvatskom (**Prijava**).
8. Mobitel još na engleskom, prijavi se računom kojem je u Postavkama **Jezik** hrvatski: nakon prijave aplikacija je na
   hrvatskom (jezik računa vrijedi nakon prijave, kao prije).
9. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 184` i `# fail 0`.
10. Web iz Metra (`npm run web`, `http://localhost:8095/`): prijavi se, osvježi stranicu (Cmd+R): i dalje prijavljen;
    **Izbornik** → **Postavke** → **Odjava** → **Odjava**: prijava. Preglednik na engleskom otvara prijavu na engleskom.

### Zadatak 35: testovi aplikacije (`npm test`) i slika ekrana bez Simulatora (20.11.2026.)

Aplikacija izgleda i radi isto. Dijelovi koda (provjera verzije, adresa API-ja, poruke o greškama, poveznice, "Moje" i
"Klub", evidencija bez veze) premješteni su u male zasebne datoteke da ih testovi mogu provjeriti; ovo je kratka proba
da se ništa nije pomaknulo.
1. Na Macu: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test`. Na kraju piše `# pass 149` i `# fail 0`.
2. Na mobitelu (Code build, Metro: `npm start`): odjavi se, pa se prijavi s **krivom lozinkom**. Poruka je rečenica na
   hrvatskom, bez adrese poslužitelja i bez broja greške. Zatim se prijavi ispravno.
3. Kao trener (npr. trener1): **Izbornik** → **Klub: NK Primjer** → **Danas** → trening → **Evidencija** (od zadatka 50:
   na Danas izravno pločica **Evidencija**). Uključi način rada u zrakoplovu, tapni jednog igrača: na retku piše **nije
   poslano**, gore **⏳ Nije poslano: 1. Šaljemo čim se veza vrati.** Isključi način rada u zrakoplovu: natpis nestaje sam (ili tapni **Pošalji sada**), a igrač ostaje
   označen kako si tapnuo. Zatvori i ponovno otvori evidenciju: oznaka je ista.
4. **Izbornik** → **Natrag u Moje**: otvara se **Početna**. Ponovno **Klub: NK Primjer**: otvara se isti klub, bez
   pitanja koji.
5. Na Macu, slika ekrana bez Simulatora, na privremenoj bazi (tvoju bazu ne dira; port 5190 slobodan, oko 2 minute):
   naredba je u `app/CLAUDE.md` › "Looking at a screen". Nastane `/tmp/pocetna.png`: Početna mame Ane Horvat s Lukinim
   treninzima.

### Zadatak 34: nova oznaka aplikacije `com.staronaut.naterenu`, ulaz `index.ts` (20.11.2026.)

Aplikacija izgleda i radi isto; promijenila se njezina oznaka (bundle id), pa je sljedeći Code build **nova
aplikacija** na mobitelu, pored stare.
1. **Stari Na Terenu Code** (oznaka `hr.naterenu.app.code`), ako je na mobitelu, prvo obriši. iPhone: drži ikonu →
   **Ukloni aplikaciju** → **Izbriši aplikaciju**. Android, mobitel na kablu:
   `adb uninstall hr.naterenu.app.code`.
2. Novi build, kao u §3: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm run ios:device` (Android:
   `npm run android:device`). Build mora proći. Na iPhoneu možda opet treba Settings → General → VPN & Device
   Management → trust.
3. Na mobitelu je **jedan** **Na Terenu Code**. Na Androidu `adb shell pm list packages | grep naterenu` piše samo
   `package:com.staronaut.naterenu.code`.
4. Otvori ga: prijava ispočetka (prijava i postavke ostale su u staroj aplikaciji). Prijavi se, pa: **Početna**,
   **Raspored**, **Poruke** i **Izbornik** otvaraju se kao prije.
5. **Izbornik** → **Postavke** → na dnu **Verzija**: piše `0.0.1`; tap otvara **Novosti**. (od zadatka 39: Postavke →
   **O aplikaciji Na Terenu** → **Verzija**.)
6. Na Macu, web iz Metra: `npm run web`, pa u pregledniku `http://localhost:8095/k/nk-primjer/upis`: otvara se
   obrazac za upis u NK Primjer (bez prijave), a `http://localhost:8095/` traži prijavu.
7. Na Macu: `npm run update:dev -- "proba"` mora stati s porukom `✖ No EAS Update for development: Na Terenu Dev has
   no EAS project yet …`. Ništa nije poslano; tako ostaje dok ne napraviš dev EAS projekt (`PUBLISHNEWdev.md` C).

### Zadatak 32: lozinka prije dodjele, veza uživo bez tokena u adresi (20.11.2026.)

Na Macu, u konzoli (`npm run dev` u `app/src/naTerenuSrv`, API na Macu). Lozinka se traži jednom i vrijedi 5 minuta;
"Potvrdite svojom lozinkom" je polje u okviru ispod gumba.
1. **Naš administrator**, Klubovi → **Stvori klub i pozovi predsjednika**: okvir pita „Otvoriti klub …?” i traži lozinku.
   Bez lozinke gumb je siv; s krivom piše da lozinka nije ispravna; s točnom se otvara stranica kluba.
2. Na stranici kluba: **Aktiviraj**, **Zaustavi**, **Vrati u pripremu**, **Zatvori klub** i u kartici **Paket**
   „Prebaci na: …” traže lozinku (osim ako je upisana u zadnjih 5 minuta). Isto „Aktiviraj klub” u popisu koraka.
3. **Zahtjevi klubova** → zahtjev s potpisanim ugovorom → **Odobri zahtjev**: traži lozinku.
4. **Predsjednik** kluba, **Uloge** → pozovi nekoga kao **Blagajnik**, pa nekoga kao **Tajnik**: okvir piše što ta
   uloga otvara (novac kluba; OIB-i, liječničke potvrde, registar trenera) i traži lozinku. **Trener** i **Voditelj
   ekipe**: bez lozinke. „Promijeni ulogu” u blagajnika ili tajnika također traži lozinku.
5. **Tajnik**, Uloge → pozovi trenera: bez lozinke.
6. Predsjednik, **Postavke kluba** → **Osoba za zaštitu djece** → odaberi osobu → **Spremi**: traži lozinku.
   „Nitko” se sprema bez nje.
7. Na mobitelu (Na Terenu Code), prijavljen kao roditelj: dok netko u konzoli dodaje obavijest ili ulogu, obavijest stiže
   odmah (veza uživo radi kao prije). Odjavi se u aplikaciji i prijavi ponovo: obavijesti opet stižu uživo.

### Prije prvog izdanja: cijela aplikacija (20.11.2026., zadaci 02–28)

Sve što su zadaci 02–28 napravili. Do sada je provjereno samo na Macu: API proba
(`docs/REHEARSAL.md`, 201 provjera, 0 grešaka, 13. i 20.11.2026.) i preglednik u zadacima (skripte
`api/bin/e2eTask*ui.sh`), **nikad na mobitelu**. Prije početka:
- API (§3) i konzola (§3) rade; Na Terenu Code na mobitelu (§3), ili web aplikacija (§4);
- lozinke demo računa (§1); dva mobitela, ili mobitel i preglednik na Macu: jedan **roditelj**
  (`mama.horvat@`), drugi **trener** (`trener1@`) ili netko iz **uprave**;
- demo klub **NK Primjer** je aktivan, s grupama U9, U11 i U13 i sezonom 2026/27; **KK Primjer** je
  još u pripremi (u pripremi roditeljima ništa ne odlazi).

Što god tu napraviš ostaje u `naTerenu_code` (članovi, uplate i evidencije se ne brišu): to je
tvoja testna baza, i tako treba.

**Moje: Početna i Moja djeca** (`mama.horvat@`)
- [ ] Dolje **Početna · Raspored · Poruke · Izbornik**. Na Početnoj red **Svi · Luka · Ja**; ispod
  **Sljedeći događaji**, **Otvorene članarine**, **Obavijesti kluba**, **Upozorenja** (Lukina
  liječnička svjedodžba uskoro istječe) i **Otvorene ankete**. Tap na **Luka** → *Prikazano: Luka.*
  i **Stranica djeteta: Luka** → po klubu raspored, dolasci, članarina, datum pregleda i privole.
  (Od zadatka 48: pločice sljedećeg termina, **Za platiti** i **Treba vas**, obavijesti i ankete kao redovi, a
  **Sve o djetetu: Luka** pod **Više**; vidi „Zadatak 48”.)
- [ ] Izbornik → **Moja djeca** → Luka → **Odrasle osobe uz dijete**: tata i baka, samo ime i odnos
  (*Vidite samo ime i odnos. Kontakt i druga djeca tih osoba nisu vidljivi.*). (od zadatka 59: redak → stranica s odraslima, rečenica je
  u **Što je ovo?**.)
- [ ] **Dodaj odraslu osobu** → **E-pošta osobe**, **Tko je djetetu**, **Razina** (roditelj /
  skrbnik ili pratnja) → **Pošalji poziv** → *Poziv je poslan na … Vrijedi 14 dana.*, pa pod
  **Pozivi koji čekaju**; **Povuci** ga ukloni. (Mail je samo u terminalu API-ja.) (od zadatka 59: na stranici **Odrasle osobe uz
  dijete**, jedno pitanje po stranici; **Povuci** je na stranici poziva i pita.)
- [ ] `baka.horvat@` (pratnja): kod Luke *Kao pratnja vidite raspored, dolaske i obavijesti
  djetetovih grupa …*, nema gumba za poziv; na Početnoj samo raspored i obavijesti, bez članarina,
  upozorenja i anketa.
- [ ] Izbornik → **Moji klubovi** → **Imam kod za povezivanje** → **KOD ZA POVEZIVANJE**: upiši
  kod (ili **Skenirajte QR kod**) → **Provjerite kod** → ime i datum rođenja člana → **Potvrdite**. (od zadatka 60: **Više › Imam kod
  za povezivanje**; član iz pisma → **Dalje** → tko ste mu → **Povezati se s članom …?** · **Odustani · Poveži se**.)
  Kriv kod: *Kod za povezivanje nije ispravan, već je iskorišten ili je istekao.* Novi kod daje
  tajnik u konzoli (Članovi, pismo s kodom); demo kod iz seeda ispisan je samo jednom.

**Moje: Plati** (`mama.horvat@`)
- [ ] Izbornik → **Članarine i uplate** → **Članarine**: *Ukupno za platiti*, pod **Za platiti**
  Lukina terećenja s *dospijeva …*; **Prikažite karticu** pokaže sve stavke sa saldom. (od zadatka 58: **Više › Kartica**.)
- [ ] **Plati** → **Uplatnica**: veliki barkod, **Primatelj**, **Model i poziv na broj** (`HR01
  …`), **Iznos**, **Opis plaćanja**; **Kopiraj** → *Kopirano*; **Podijeli PDF** i **Podijeli sliku
  barkoda** otvore dijeljenje. (od zadatka 58: tap na redak članarine otvara Uplatnicu, tap na redak podatka kopira,
  **Podijeli PDF** je na dnu, **Podijeli sliku barkoda** pod **Više**.)
- [ ] **Skeniraj barkod aplikacijom svoje banke** (s ekrana drugog mobitela): banka mora sama
  popuniti IBAN, iznos, model, poziv na broj i opis. **Nikad još probano ni s jednom bankom**
  (`docs/GO-LIVE.md` F): ne plaćaj, samo provjeri što je banka popunila.
- [ ] Blagajnik na drugom mobitelu naplati gotovinu za Luku (ispod, *Klub: uprava*): mami se kod
  tog terećenja odmah, bez osvježavanja, pojavi **plaćeno**, a pod **Uplate** *Uplata u gotovini* i
  **Potvrda o uplati (PDF)**. (od zadatka 58: plaćeno terećenje je pod **Više › Ostala terećenja**, uplate pod **Više › Uplate**,
  a potvrda je redak.)

**Moje: dolazim / ne dolazim** (`mama.horvat@`, pa `baka.horvat@`)
- [ ] **Raspored** (**Tjedan** / **Popis**): Lukini treninzi U11 (pon, sri, pet). Tap na trening →
  **Termin** → **Dolazim** → *Dolazi*.
- [ ] Drugi trening → **Ne dolazim** → *Zašto ne dolazi? (klub to traži)* → razlog → **Pošalji: ne
  dolazi** → *Ne dolazi: …*. Nakon roka: *Rok za odgovor je prošao: javite se treneru.* (Od zadatka 49 *Zašto ne dolazi?* je
  zasebna stranica: **Bolest** / **Škola** / **Putujemo** šalju odmah, **Drugi razlog** se upiše pa **Pošalji: ne dolazi**.)
- [ ] Trening koji je trener otkazao (ispod, *Klub: trener*) piše *Otkazano: <razlog>*, a mama je o tome
  dobila obavijest.
- [ ] Baka može odgovoriti za Luku isto tako (pratnja to smije).

**Moje: Poruke (Svlačionica)** (`mama.horvat@`)
- [ ] **Poruke**: gore **Razgovori · Obavijesti · Ankete**. U **Razgovori** razgovor grupe U11 (i
  roditelja U11); baka nema nijedan razgovor (pratnja nema razgovore).
- [ ] Napiši poruku → **Pošalji**; trener je vidi odmah. *Dugi pritisak: odgovor, reakcija,
  prijava, brisanje*: **Odgovori**, reakcija, **Kopiraj**. (Od zadatka 54: dovoljan je tap na poruku, otvara stranicu poruke;
  **Pošalji** je okrugla tipka **↑**.)
- [ ] Dugi pritisak na tuđu poruku → **Prijavi poruku** → *Zašto prijavljujete poruku?* → razlog →
  *Poruka je prijavljena* (od zadatka 54: tap na poruku; nakon razloga pitanje „Prijaviti poruku?” → **Prijavi**, a „Poruka je
  prijavljena” piše u razgovoru, bez U redu); tajnik (osoba za zaštitu djece) je vidi u **Zaštita djece** (ispod).
- [ ] **Obavijesti**: važna obavijest tajnika roditeljima U11; otvori je (tajnik u **Tko je
  pročitao** vidi samo imena; od zadatka 56 kod autora pod **Više → Tko je pročitao**). **Ankete**: na svakoj *Anketa: savjetodavno, nije odluka kluba*;
  otvorena anonimna anketa predsjednika → odgovor → **Pošaljite odgovor** → **Da, pošaljite**;
  drugi put se ne može. (od zadatka 57: **Pošaljite odgovor** otvara stranicu „Poslati odgovor?” s **Odustani · Pošalji
  odgovor**.)
- [ ] Izbornik → **Privole** (jedan prekidač po svrsi, svaka promjena novi zapis; od zadatka 58: redak s prekidačem), **Odluke kluba**
  (odluka 2/2026 *zamijenjena odlukom 4/2026*), **Prijavi zabrinutost** (na vrhu *Hitni slučajevi:
  odmah nazovite policiju na 192.*). (od zadatka 48: **Privole** i **Odluke kluba** su pod **Izbornik → Više**.)

**Klub: trener** (`trener1@`)
- [ ] Na Početnoj i u Izborniku **Klub: NK Primjer** → dolje **Danas · Grupe · Poruke · Izbornik**
  u boji kluba, ispod zaglavlja traka kluba s ulogom. **Natrag u Moje** vraća način Moje.
- [ ] **Danas**: **Moje grupe** (*U11 · članova: …*; od zadatka 50 ispod tjedna), današnji i sljedeći termini; tap na trening →
  **Dolaze / Ne dolaze / Bez odgovora** (i *Ispričan …* za one koji su javili da ne dolaze). (od zadatka 49: na Terminu
  pločica **Tko dolazi** otvara popise **Bez odgovora**, **Ne dolaze**, **Dolaze**.)
- [ ] **Evidencija dolazaka** u dva dodira: na treningu današnjeg dana **📋 Evidencija** (od zadatka 50 pločica **Evidencija**) → **Svi
  prisutni (N)** (od zadatka 51 velika tipka na dnu) → tap na onoga tko nije došao → **✗ Nema** (ili **Kasni**, **Ispričan**).
  Uključi način rada u zrakoplovu, tapni još jednoga → *⏳ Nije poslano: 1. Šaljemo čim se veza
  vrati.* → isključi ga → poslano jednom, bez duplikata. Trening stariji od 7 dana: *Rok od 7 dana
  je prošao: ispravak upisuje tajnik ili predsjednik.*
- [ ] **Grupe** → U11 → **Popis grupe**: uz svakog člana oznake **Dolazak**, **Liječnički
  pregled** (🩺: vrijedi / uskoro istječe / istekla ili je nema) i **Članarina** (u redu / duguje /
  duguje dugo), nikad iznos; član bez OIB-a i adrese. (Od zadatka 52 u retku člana riječima piše i što treba pažnju; legenda
  je pod **Što je ovo?**.)
- [ ] Izbornik → **Termini** → **Novi termin** (Trening, grupe, dani) → spremi; termin u isto vrijeme
  na istom terenu dobije upozorenje, ali se sprema. (Od zadatka 53: **Koja grupa?** / **Gdje?**, pa sažetak i **Spremi termin**; upozorenje je na
  stranici **Spremljeno** s **Promijeni vrijeme ili mjesto**.) Trening → **Otkaži termin** → **Kiša** / **Teren
  pod vodom** / **Trener je spriječen** → **Otkaži i obavijesti** → *Spremljeno. Obaviješteno: N
  (e-poštom: M).* → mama odmah dobije obavijest. **Vrati termin (ipak se održava)**. (Od zadatka 49: Trening → **Više ›
  Otkaži termin** → **Zašto?** **Kiša** → pitanje → **Otkaži i obavijesti**; **Vrati termin** prvo pita.)
- [ ] Izbornik → **Dolasci**: postoci po igraču i grupi (od zadatka 51 pod **Više › Brojke dolazaka**). **Ankete** → **Nova anketa** (samo svoje
  grupe) → *Pratnja ne dobiva ankete: izostavljeno N.* → **Postavite anketu** (od zadatka 57: pitanje, odgovori, kome, kako
  jedno po jedno, pa sažetak s tim retkom i **Postavite anketu** na dnu). **Moj profil
  trenera** → **Predložite izmjenu** (od zadatka 53: velika tipka na dnu → **Što mijenjate?**, svako polje svoje pitanje).
- [ ] Trener ne može privatno pisati djetetu: aplikacija nudi razgovor s djetetom i roditeljima (od zadatka 55: na stranici s
  **Odustani · Poruka igraču i roditeljima**, ne u prozoru).

**Klub: uprava** (`predsjednik@`, `tajnik@`, `blagajnik@`)
- [ ] **Članovi** (Izbornik, uprava): *Ime, članski broj ili cijeli OIB* → član → podaci po ulozi
  (tajnik i predsjednik sve, blagajnik broj, ime, grupe i platitelje).
- [ ] **Dužnici** (blagajnik, predsjednik): *Dužnika: N · dospjelo i neplaćeno …*, uz Dina
  *podsjetnici pauzirani do 31.12.2026.*; koraci podsjetnika i pauze su u konzoli (od zadatka 62: „Dužnika: N” krupno, iznos
  ispod; ta rečenica je pod **Što je ovo?**). Tajnik na
  **Danas** vidi samo *Dužnika: N* (od zadatka 50: redak teksta „Dužnici N”, bez iznosa).
- [ ] **Naplata u gotovini** (blagajnik): Članovi → Luka Horvat → **Članarine** → **Naplati
  gotovinu** → **Što se plaća**, **Iznos**, **Tko je uplatio** → **Upiši uplatu** → *Upisano …,
  potvrda br. N.* → **Podijeli potvrdu (PDF)** (NACRT, *nije račun*) (od zadatka 62: **Iznos** i **Tko je uplatio** su redovi
  sa svojim poljem, tipka je **Upiši uplatu · …** na dnu, a **Podijeli potvrdu (PDF)** dolje nakon upisa). Tajnik taj gumb nema: kod
  člana vidi samo **Duguje** / **Ne duguje**.
- [ ] **Blagajna** (blagajnik, predsjednik; tajnik je nema u Izborniku): *Stanje blagajne danas*,
  *Isplata s izvoda koje čekaju vrstu: N (u konzoli)* → **Brzi unos gotovine** → **Izdatak**,
  **Iznos (€)** 18,00, **Vrsta**, **Opis (svrha)** *Pranje dresova*, **Fotografirajte račun** →
  **Spremite unos** → *Spremljeno: I-… · 18,00 €* → **Podijelite isplatnicu (PDF)** (NACRT) (od zadatka 62:
  **Opis (svrha)** i **Fotografija računa** su redovi sa svojom stranicom, zadnji unosi su pod **Više**).
- [ ] **Knjige** su samo u konzoli: Izbornik → **Otvori konzolu** → **Blagajna › Knjige**: knjiga
  blagajne i knjiga primitaka i izdataka za 2026., PDF i Excel, *NACRT* na svakoj stranici;
  provjere prije ispisa samo upozoravaju. Ugodnije na Macu nego na mobitelu.
- [ ] **Upisi** (predsjednik, tajnik): **Čekaju odluku** → zahtjev → **Odobrite upis** (vidi *Upis
  preko obrasca kluba* ispod). (od zadatka 63: grupa je redak koji otvara izbor, **Odobrite upis** je na dnu i pita na stranici,
  a **Postavite pitanje** i **Odbijte zahtjev** su pod **Više**.)
- [ ] **Ankete** (predsjednik, tajnik): zatvorena anketa tajnika s rezultatima i *Tko je što
  odabrao*; anonimna anketa predsjednika bez imena (*Anketa je anonimna …*). **Odluke**: knjiga
  odluka; nova odluka se upisuje u konzoli. (od zadatka 57: **Rezultati** i **Tko je što odabrao** su redovi koji otvaraju svoje
  stranice; **Odluke** u načinu Klub pokazuju odluke aktivnog kluba.)
- [ ] **Obveze kluba** (uprava): popis s rokovima (liječničke svjedodžbe, registar trenera,
  godišnji financijski izvještaj …); redove s posebnim uvjerenjima vidi samo predsjednik.
- [ ] **Zaštita djece** (`tajnik@`): **Prijavljene poruke** (mamina prijava), **Prijave
  zabrinutosti**, **Kopije obrisanih poruka (90 dana)** → **Otvori kopiju (zabilježit će se)** traži
  razlog. (od zadatka 63: svaki popis je redak koji otvara svoju stranicu; kod kopije se prvo upiše razlog, a **Otvori kopiju
  (zabilježit će se)** je tipka na dnu.)

**Upis preko obrasca kluba** (roditelj bez aplikacije, preglednik)
- [ ] Web stranica `http://localhost:5974/k/nk-primjer` (na mobitelu `http://<IP Maca>:5974/…`; web
  stranica i web aplikacija iz Metra moraju raditi, §3 i §4): stranica kluba → **Upiši se** → web
  aplikacija na 8095, **Upis u klub**, bez prijave.
- [ ] **Tko se upisuje** → **Moje dijete** → ime, prezime, **Datum rođenja** (ostanu samo grupe za
  to godište) → **Željena grupa**, **Kontakt**, **Pitanja kluba**, **Privole** (obavezno:
  *Pročitao/la sam …*; neobavezno: svaka svrha svoj prekidač) → **Prijavite se i pošaljite** →
  prijava ili novi račun (`…@example.com`, link za potvrdu u terminalu API-ja) → obrazac je i dalje
  popunjen → **Pošaljite zahtjev za upis** → *Zahtjev je poslan*; pod **Moji zahtjevi za upis**
  *Čeka odgovor kluba*. (od zadatka 61: jedno pitanje po stranici, svaka neobavezna privola **Pristajem ·
  Ne pristajem** umjesto prekidača; **Prijavite se i pošaljite** je na sažetku, a nakon prijave vraća na sažetak; zahtjev je redak
  pod **Moji zahtjevi za upis**.)
- [ ] `tajnik@` → Klub → **Upisi** → zahtjev → grupa → **Odobrite upis** → *…: upis je odobren.*
  (od zadatka 63: **Grupa u koju se upisuje** je redak → izbor grupe; **Odobrite upis** na dnu pita na stranici);
  roditelju *Odobren* i **Otvorite članstvo**; dijete je u **Moja djeca**, a u konzoli novi član s
  idućim brojem. (od zadatka 60: u **Mojim klubovima** zahtjev je redak → njegova stranica, **Otvorite članstvo** na dnu.)

**Web aplikacija**
- [ ] Mobitel bez aplikacije, u pregledniku `http://<IP Maca>:8095` (§4): prijava, pa isto što i u
  aplikaciji (Moje i Klub); na vrhu traka **Aplikacija Na Terenu** s **Preuzmi** i **Sakrij na
  jedan dan**.
- [ ] Bez prijave `http://<IP Maca>:8095/raspored` → prijava → otvori se Raspored. Strelica natrag
  u pregledniku vraća prethodni zaslon.
- [ ] Evidencija dolazaka u pregledniku bez mreže: *Nema veze: prikazan je popis spremljen na ovom
  uređaju …*, oznake se pošalju kad se veza vrati.
- [ ] **Na serveru**: poveznica `https://app.dev.naterenu.app/k/<klub>/upis` ili `/p/<kod>` s
  instaliranom aplikacijom otvara aplikaciju (kad je `appLinks.json` popunjen, *Waiting for you* ›
  8).

**Postavke i verzija**
- [ ] Izbornik → Postavke → **O aplikaciji Na Terenu** → **Verzija** → **Novosti**: verzija 0.0.1 označena **Ova verzija**. Do
  prvog izdanja tekst je stari (od 11.11.: kaže da raspored, poruke i članarine tek dolaze);
  `/changes` ga napiše ponovno.
- [ ] Postavke → **Jezik** → English: aplikacija na engleskom. **Tema**, **Veličina teksta** (od zadatka 46: **Size**),
  **Izvanmrežni način**; **Vaši podaci** → **Pošalji mi moje podatke** (*Šaljemo*; mail u terminalu
  API-ja). (od zadatka 39 **Pošalji mi moje podatke** je svoj redak pod Privatnost, a od zadatka 65 pita na stranici,
  **Odustani · Pošalji**.)
- [ ] **Na store buildu**: push obavijesti, otvaranje poveznica u aplikaciji i ažuriranja preko
  zraka (Postavke › O aplikaciji › Verzija `0.0.1 · <8 znakova>`) čekaju Na Terenu Dev.

## 7. Kad nešto ne štima

Javi: što si tapnuo, što je pisalo (screenshot), na kojem mobitelu i buildu (Postavke → O aplikaciji Na Terenu → Verzija),
kojim demo računom, i zadnjih tridesetak redaka iz terminala s Metrom i iz terminala s API-jem.
Greška u JavaScriptu na Na Terenu Code pokaže se crveno na mobitelu i u terminalu s Metrom; greška
s API-ja u terminalu API-ja. U web aplikaciji, konzoli i na web stranici: konzola preglednika
(Safari → Develop, Chrome → Inspect). Kod probe s upravom kluba (`docs/REHEARSAL.md`) dopiši broj
koraka (npr. R10.4).

## 8. Kasnije: server, TestFlight i Play, pa App Store i Google Play

Prvo ime i domena, pa AWS i dvije kućne mape na Staronaut serveru, pa API, konzola, web stranica i
web aplikacija na dev (`docs/GO-LIVE.md` A i B, `api/docs/RUNBOOK-environments.md`). Pilot-klub
može krenuti s web aplikacijom; aplikacije u trgovinama mogu doći kasnije (`docs/PLAN.md` §9,
pitanje 20).

Build koji se instalira bez kabla i ne istječe nakon 7 dana: **Na Terenu Dev**. Bundle id je od
zadatka 34 `com.staronaut.naterenu` (Dev: `com.staronaut.naterenu.dev`), a EAS projekti idu pod Expo
tim `staronauts-team`. Zatim jednom EAS projekt, zapisi u
App Store Connectu i Play Consoleu i ključevi za push (`PUBLISHNEWdev.md` C, `ORDERTODO.md` ›
*Waiting for you* › 7), pa:

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
rm -rf node_modules && pnpm install --frozen-lockfile
npm run build:dev:all && npm run submit:dev:all
```

Prvi Android `.aab` se u Play Console učitava ručno.

Nakon toga popravak samo u JavaScriptu, prijevodima ili slikama ide bez novog builda, preko zraka:
`npm run update:dev -- "opis"` (`PUBLISHNEWdev.md` B; poruka ide odmah iza `--`, bez `-m`). `APPVERSION.txt` ostaje na verziji
builda koji popravljaš. Ažuriranje stiže samo na build s istim "otiskom" native dijela (runtime
`fingerprint`) i pokreće se tek pri sljedećem otvaranju aplikacije, nikad usred evidencije dolazaka
ili poruke. Web aplikacija se ne ažurira preko zraka, nego novim deployem.

Aplikacija u App Storeu i na Google Playu dolazi kad bude imala svoj EAS projekt
(`PUBLISHNEWdev.md` C, prod).

## Pomoćne naredbe

```bash
cd ~/_mycode/naTerenu/app/src/naTerenuApp
npm run xcode                   # otvori Xcode projekt (nakon prebuilda)
npm run doctor                  # expo-doctor: jesu li paketi usklađeni sa SDK-om
npm run prebuild                # ios/ i android/ ispočetka (Na Terenu Code)
xcrun devicectl list devices    # vidi li Mac iPhone
```

```bash
cd ~/_mycode/naTerenu
ipconfig getifaddr en0          # IP Maca na Wi-Fiju (za preglednik na mobitelu)
```

```bash
cd ~/_mycode/naTerenu/api
lsof -nP -tiTCP:5190 -sTCP:LISTEN | xargs kill     # oslobodi port 5190 (stari API ili proba)
curl -s http://localhost:5190/api/v1/health; echo  # radi li API: verzija, "db":true i "schema" (verzija baze)
echo "SELECT MAX(Version) FROM VersionDB;" | bash bin/connectToDB.sh   # verzija lokalne baze (mora biti kao mysql/currentDBversion.txt)
bash bin/CheckDbTimezones.sh    # vremenske zone u MySQL-u
```
