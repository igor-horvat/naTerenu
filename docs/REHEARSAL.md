# Na Terenu — the rehearsal (Proba)

PLAN §3 and §4 walked from start to end, as one story: a new club, **NK Proba**, from its request to its export
(task 27; PLAN §7 Phase 1 "Done when", §11 task 27). The same steps two ways:

1. **Automated, on the Mac** — `api/bin/rehearsal.sh` does every step through the API on a **fresh `naTerenu_code`**,
   with the local API and **mail only logged**, and records each step's result (R0.1, R0.2 ...). It brings its own
   throwaway MySQL (port 3399; your local database and `api/uploads/` are not touched), loads the schema, the default
   data and the demo seed there, starts the API from `dist/` on 5190 (or `API_PORT`) with the jobs worker's timer off (the script runs
   each job by hand, when the story needs it) and stops everything at the end. ~20 minutes (R33 waits a minute for its vote to end):

   ```bash
   cd ~/_mycode/naTerenu/api
   RECORD=1 bash bin/rehearsal.sh      # writes the results into this file, at the end ("The last run")
   ```

   Port 5190 must be free (stop `npm run start:dev`), or the run takes another one beside it: `API_PORT=5199 RECORD=1 bash
   bin/rehearsal.sh` (the code profile's `API_PORT`, task 30). `SKIP_BUILD=1` uses `dist/` as it is; `KEEP=1` keeps the work dir.
2. **By hand, with the pilot club's board** — the Croatian script below ("Proba s upravom kluba"), on the **dev server**
   (`app.dev.naterenu.app`, `klub.dev.naterenu.app` for the board, `admin.dev.naterenu.app` for our admin: task 75) or, before go-live, on prod with the club still in `setup`
   (nothing goes to a parent in `setup`, PLAN §1.4). The board repeats it in `setup` with its own data: that is the
   checklist's line "what the parents will get" and the last check before "go active" (PLAN §3.1 steps 10–11).

**What the automated run cannot show, and the hand run must:** the screens themselves (the console, the app on a real
phone and in a browser), push on a real phone, the mail in a real inbox (SES), **a slip scanned by a real banking app**
(the barcode is checked against HUB's spec and read back by Apple's reader, never by a bank), a real bank's camt.053
or CSV (the run builds its own file), the accountant reading the two books, and the people: who in the club does
which step.

**People for the hand run:** our admin (the console), the club's president, secretary and treasurer (the console and
the app), two coaches (the app on a phone), a mother and a father of one child (the app; one with an account before, one
without), a grandmother (the app, a helper), a parent who has only a printed letter, a parent who signs a child up
through the form (a phone browser, no app).

---

## Proba s upravom kluba (hrvatski)

Svaki korak: **tko**, **gdje** (konzola = `klub.…` za upravu kluba, a `admin.…` za našeg administratora; aplikacija = mobitel ili
`app.…` u pregledniku, web = `naterenu.app`),
što napraviti i **što treba vidjeti**. Ako nešto izgleda drukčije, zapišite broj koraka (npr. R10.4) i što ste vidjeli.
Brojevi koraka isti su kao u automatskoj probi, pa se rezultat može usporediti.

U aplikaciji: ☰ je zadnja kartica dolje (**Izbornik**); **Više** je skupina redaka pri dnu stranice (rjeđi poslovi, npr.
☰ › Više › Privole); glavna radnja stranice je veliki gumb na dnu ekrana; obrasci pitaju pitanje po pitanje (**Dalje**), a
radnja koja se ne vraća pita još jednom na samoj stranici (**Odustani** · radnja).

### R0 · Prije početka (naš administrator)
1. `https://api.dev.naterenu.app/api/v1/check/health` u pregledniku. **Treba:** `{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}`.
2. `…/api/v1/health` u pregledniku, bez prijave. **Treba:** `"ok":true`, `"config":"dev"`, `"version"` = upravo objavljena
   verzija (`APPVERSION.txt`), `"db":true`, `"schema":21` (`api/mysql/currentDBversion.txt`) i vrijeme poslužitelja; nikakvo
   ime, e-pošta ni klub.
3. `…/api/v1/check` **pokazuje** koji je dnevni posao zadnji završio i kada (`lastDailyStep`).
4. Konzola › Sustav › Poslovi: dnevni koraci imaju današnji ili jučerašnji uspješan rad.
5. Aplikacija na mobitelu, prijavljen: obavijest (npr. nova uloga) stiže odmah, bez osvježavanja — veza uživo radi. Odjavite
   se na jednom uređaju (☰ › Postavke › Profil › Više › Prijavljeni uređaji › uređaj › Odjavi; od zadatka 64 svaki uređaj pita na svojoj stranici): taj uređaj više ne prima ništa uživo, a ostali i dalje primaju. (Automatska
   proba to provjerava i izvana: veza s tokenom u adresi `?token=` i odjavljena sesija su odbijene.)
6. Aplikacija (mobitel ili preglednik), prijavljen jučer: otvorena danas **ostaje prijavljena**, bez ekrana Prijava — prijava
   traje 30 dana od zadnjeg otvaranja. Konzola i dalje traži prijavu nakon 8 sati i odjavljuje nakon 30 minuta bez rada.
   (Automatska proba čita trajanje iz same prijave: aplikacija 30 dana, konzola 4 sata na Macu, 8 na poslužitelju.)

### R1 · Zahtjev kluba i odobrenje (§3.1 koraci 1 i 3)
1. **Predsjednik/ca kluba**, aplikacija (ili `app.…/prijava-kluba` u pregledniku): napravi račun i potvrdi e-poštu.
2. ☰ › Više › Prijava kluba: upiše **OIB kluba** → **Potraži**. **Treba:** naziv, RNO broj, adresa i pravni oblik popune se
   sami iz registra; „Jesu li podaci točni?“ → **Točno** (pogrešan podatak: dodir na njegov redak). Ako klub nije u registru,
   upisuje ih ručno, a naš administrator ih provjerava.
3. Pitanje po pitanje: porezni profil (udruga, nije u sustavu PDV-a, nije obveznik poreza na dobit, jednostavno
   knjigovodstvo: već odabrano, provjeri i **Dalje**; godina osnivanja), pa **Koji sport?** (zadatak 69): jedan ili više
   sportova s popisa (za sport kojeg nema: **Ostalo** i upiše naziv). **Treba:** ispod popisa redak što sport uključuje — za
   Nogomet „Nogomet: članovi, članarine, raspored i dolasci“, za Tenis „Tenis: tereni i rezervacije, privatni sati, rang-lista
   i turniri“. Pa **Vaša uloga u klubu**: Predsjednik (nije unaprijed odabrana), pa napomena → **Pošalji zahtjev**. **Treba:**
   „Zahtjev je poslan.“, a ispod zahtjev sa statusom „Čeka odobrenje“.
4. **Naš administrator**, konzola › Zahtjevi klubova: vidi upisano uz red iz registra, i **sportove** koje klub traži (s
   onim što uključuju). Provjeri u Registru udruga da je osoba ovlaštena zastupati klub (ili telefonom).
5. Pokuša odobriti bez ugovora. **Treba:** odbijeno — „potreban je potpisan ugovor o obradi podataka“.
6. Ugovori i paketi: ugovor o obradi podataka (`docs/legal/DPA-nacrt.md`, kad ga pravnik odobri), status potpisan,
   PDF potpisanog ugovora. Odobri. **Treba:** konzola traži **lozinku administratora** (odobrenje kluba, zadatak 32); nakon
   nje klub je u **pripremi** (`setup`), predsjednik ga vidi u ☰ › Moji klubovi (pločica s oznakom „U pripremi“), a svaki
   traženi sport već je **sekcija kluba** s rokom liječničkog pregleda tog sporta (12 mjeseci).

### R2 · Porezni profil (§3.1 korak 2)
1. **Predsjednik**, konzola › Postavke kluba › Porezni profil. **Treba:** „jednostavan slučaj“ — knjige se nude,
   nema napomene o fiskalizaciji.
2. Probno: dvojno knjigovodstvo → knjige se ne nude; „u sustavu PDV-a“ → na svakom ekranu s novcem napomena „Na Terenu
   ne izdaje fiskalizirane račune ni eRačune“. Vratite stvarno stanje kluba.

### R3 · Podaci kluba, račun, sportovi, tereni (§3.1 korak 4)
1. **Predsjednik**, Postavke kluba: službeni naziv **točno kako ga banka ima** (Provjera primatelja plaćanja ga
   uspoređuje), broj u Registru udruga, šifra djelatnosti, kontakt.
2. Žiro račun (IBAN): **traži ponovni upis lozinke**. Označite ga kao zadani (na uplatnicama je on) i upišite
   početno stanje.
3. **Sportovi** (Postavke kluba › Sportovi): sport iz zahtjeva već je tu (Nogomet, momčadski, 12 mj.). Novi sport se bira
   s popisa (Ostalo s upisanim nazivom); rok liječničkog pregleda zadan je po sportu (Pravilnik, NN 27/2026, čl. 6) i može se
   promijeniti (1 do 24 mjeseca). **Treba:** isti sport drugi put nije moguć („Taj sport ili taj naziv već je upisan za klub.“).
4. **Moduli** (Postavke kluba, ispod Sportova): nogometni klub nema dodatnih modula („Sportovi kluba ne uključuju dodatne
   module.“). Klub s tenisom (u demo podacima TK Primjer) vidi šest modula — Tereni, Rezervacije, Cjenik terena, Privatni
   sati, Rang-lista, Turniri — svaki „dolazi sa zadatkom N“ (70–74) dok nije izgrađen. Prekidač ima samo predsjednik.
5. Tereni / dvorane.

### R4 · Uprava i osoba za zaštitu djece (§3.1 korak 5)
1. **Predsjednik**, Uloge: pozove tajnika/cu i blagajnika/cu e-poštom. **Treba:** konzola za obje uloge traži **lozinku
   predsjednika** (blagajnik otvara novac kluba, tajnik OIB-e i liječničke potvrde; zadatak 32); pozvani dobiju poveznicu,
   postave lozinku i imaju ulogu.
2. Postavke kluba: imenuje **osobu za zaštitu djece** (mora imati ulogu u klubu). **Treba:** i to traži lozinku (ta osoba
   čita prijave poruka i sačuvane kopije); popis koraka (Pregled) — podaci kluba i uprava su zeleni.

### R5 · Sezona, grupe, treneri (§3.1 korak 6)
1. **Tajnik**, Grupe i sezone: sezona 2026/27 s datumima; grupe (npr. U9, U11, U13) s godištima, terenom i tko prima
   nove članove.
2. Pozove trenere po grupama. **Treba:** bez lozinke (trener ne vidi iznose, potvrde ni OIB-e); trener u aplikaciji
   („Klub“ › Grupe) vidi samo svoje grupe.

### R6 · Članovi: uvoz iz Excela (§3.1 korak 7, §4.1)
1. **Tajnik**, Članovi › Uvoz iz Excela: **klupski Excel kakav jest**. **Treba:** stupci prepoznati po hrvatskim
   naslovima (može se promijeniti).
2. Probni uvoz. **Treba:** novi / promijenjeni / dvostruki / neispravni redovi s razlogom (krivi OIB, nemoguć datum,
   grupa koja ne postoji). Ništa još nije upisano.
3. Uvezi. **Treba:** članovi s brojevima redom; isti Excel ponovno ne dodaje ništa. Nitko nije dobio e-poštu.
4. Dva člana ručno (dijete s mamom i tatom i njihovim e-adresama; dijete čiji roditelj ima samo telefon).
5. Popis članova (čl. 12.) kao PDF za današnji dan. **Treba:** trener u aplikaciji vidi svoju grupu bez OIB-a i adrese.

### R7 · Prije nego što roditelji išta dobiju, pa aktivacija (§3.1 koraci 10 i 11)
1. **Tajnik**, Članovi › Pozivnice: pošalje pozivnice. **Treba:** „pripremljeno“ — u pripremi ništa ne odlazi.
2. **Predsjednik**: pogleda „Što će roditelji dobiti“ (pozivnicu, pismo s kodom) i probnu uplatnicu (izmišljeni
   „Luka H.“, pravi IBAN kluba).
3. **Treba:** sve obvezne stavke popisa koraka zelene. **Aktivirajte klub** (predsjednik; za pilot naš administrator).

### R8 · Pozivnice i kodovi: mama, tata, baka (§3.2)
1. **Mama** (još nema račun): e-pošta „NK … vas je povezao s članom Luka P.“ → poveznica → postavi lozinku. **Treba:** u
   aplikaciji ☰ › Moja djeca vidi dijete; na stranici djeteta „Vi ste: mama (roditelj / skrbnik)“.
2. **Tata** (već ima račun): u aplikaciji obavijest istog teksta; potvrdi (od zadatka 60: pločica **Poziv kluba** → stranica, **Ja sam**
   → **Prihvatite**). **Treba:** isto dijete, druga veza.
3. **Mama**, „Moja djeca“ › dijete › **Odrasle osobe uz dijete** › **Dodaj odraslu osobu** (gumb na dnu; pitanje po pitanje:
   e-pošta, ime, **baka**, razina **pratnja**) → **Pošalji poziv**. Baka prihvati (s računom: „Moja djeca“ › pločica **Poziv** ›
   **Prihvati**; bez računa: poveznica iz e-pošte).
   **Treba:** tata (dijete › Odrasle osobe uz dijete) vidi mamu i baku samo po imenu i svojstvu, nikad njihov kontakt.
4. **Tajnik**: pismo s kodom za dijete bez e-adrese roditelja (PDF s QR kodom). **Roditelj**, Početna › **Imam kod za
   povezivanje** (ili ☰ › Moji klubovi › Više › Imam kod za povezivanje): upiše kod → **Provjerite kod** (ili **Skenirajte QR
   kod**). Vidi ime i datum rođenja djeteta („Član iz pisma“) → **Dalje** → **Ja sam:** mama / tata / skrbnik → „Povezati se s
   članom …?“ → **Poveži se**. **Treba:** isti kod drugi put ne radi.
5. **Baka** vidi samo ime, klub i grupu djeteta.

### R9 · Upisnica i privole (§3.3)
1. **Tajnik**, Upisi › Obrazac: otvori obrazac, pitanja kluba, koje privole traži, koje grupe primaju.
2. **Roditelj bez aplikacije**, mobitel: `naterenu.app/k/<klub>` → „Upiši se“. **Treba:** obrazac se čita bez računa;
   slanje traži račun. Privole su odvojene po svrsi (od zadatka 61 svaka svoje pitanje, **Pristajem · Ne pristajem**; obrazac
   ide pitanje po pitanje, do sažetka s **Prijavite se i pošaljite**).
3. **Tajnik**, Upisi: odobri u grupu. **Treba:** novi član s idućim brojem, već povezan s roditeljem.
4. **Roditelj**, ☰ › Više › Privole › dijete › „Sve privole“: isključi jednu privolu (cijeli redak je prekidač, sprema se
   odmah). **Treba:** novi zapis; stari ostaje (Više › Povijest).

### R10 · Članarina, obračun, uplatnice (§4.3, §4.4)
1. **Blagajnik**, Članarine › Planovi: npr. „Trenarina“ 35,00 € mjesečno, dospijeće 15., vrsta prihoda, grupe.
   Popust (npr. 20 % za brata ili sestru).
2. Obračun za ovaj mjesec: **nacrt** (iznosi, popusti, tko je nov) → **Izdaj**. **Treba:** poziv na broj
   `HR01 <član>-<GGGGMM>-<plan><K>`.
3. **Treba:** mama i tata dobiju e-poštu s PDF-om uplatnice i poveznicom; baka ne.
4. **Mama**, aplikacija › Izbornik › Članarine i uplate › dijete › **članarina** (redak; do zadatka 58 „Plati“) › Uplatnica: iznos,
   IBAN, model, poziv na broj, veliki barkod, redovi koji kopiraju („Kopiraj“), „Podijeli PDF“ (i pod Više „Podijeli sliku barkoda“).
5. **Skenirajte barkod bankovnom aplikacijom** (s ekrana drugog mobitela ili s PDF-a). **Treba:** banka popuni IBAN,
   iznos, model, poziv na broj i opis. **Ovo dosad nije probano ni s jednom bankom** (`docs/GO-LIVE.md`).
6. Poveznica iz e-pošte (`naterenu.app/u/…`) otvara istu uplatnicu bez računa.

### R11 · Bankovni izvadak (§4.5)
1. **Blagajnik**, Izvadci i uplate › Uvezite izvadak: **camt.053 (XML) ili CSV iz internetskog bankarstva kluba**.
   **Treba:** uplate s točnim pozivom na broj upisane **bez klika**; ostalo predloženo ili neupareno; početno i
   završno stanje se slažu.
2. **Mama** u aplikaciji odmah, bez osvježavanja, vidi da je plaćeno: Članarine i uplate › dijete „Sve je podmireno.“, uplata
   pod Više › Uplate; poveznica uplatnice kaže da je plaćeno.
3. Isti izvadak ponovno: ništa novo.
4. Uplata koja nije članarina (npr. potpora grada): „Nije članarina“ › vrsta. Odlazna stavka postaje predloženi izdatak.

### R12 · Gotovina (§4.5 korak 5)
1. **Blagajnik**, kartica člana › Naplati gotovinu (ili u aplikaciji, način „Klub“: ☰ › Članovi › član › **Članarine** ›
   **Naplati gotovinu** (gumb na dnu) › **Upiši uplatu**). **Treba:** potvrda o uplati s
   brojem (PDF, „NACRT“, „nije račun“) roditelju e-poštom; u Blagajni uplatnica s idućim brojem. Tajnik ne može.

### R13 · Opomene (§4.6)
1. **Blagajnik**, Dužnici i opomene: koraci (3 dana prije, 7 i 21 dan poslije, mjesečno) i tekstovi; pregled za
   odabrani dan.
2. Pauza za jednog člana s razlogom (vidi ga samo blagajnik i predsjednik).
3. **Treba:** ako je zadnji izvadak stariji od 10 dana, ništa se ne šalje, a konzola traži uvoz izvatka.
4. **Treba:** opomena ide samo platiteljima (roditeljima), nikad djetetu, baki ni u razgovor grupe; tajnik vidi samo
   „duguje / ne duguje“, trener samo oznaku uz ime na popisu grupe (💶 „duguje“ / „duguje dugo“, bez iznosa).

### R14 · Tjedan treninga (§4.7, §4.8)
1. **Trener**, aplikacija „Klub“ › Danas › **＋ Novi termin** (redak ispod tjedna; ili ☰ › Termini › **＋ Novi termin**): grupa
   (jedina trenerova je već odabrana), **Gdje?** teren; na sažetku **Vrijeme** 17:00–18:30 (već upisano), **Ponavlja se svaki
   tjedan** uključite, **Dani i zadnji dan** pon, sri, pet; **Pitaj tko dolazi** ostaje uključeno, a pod **Rok i razlog**
   uključite **Za „Ne dolazim” treba razlog** → **Spremi termin**.
2. **Mama**, Raspored (ili Početna, pločica termina): **Dolazim**. **Baka**: **Ne dolazim** → „Zašto ne dolazi?“ → razlog
   (**Bolest** / **Škola** / **Putujemo** šalje odmah, ili **Drugi razlog** → **Pošalji: ne dolazi**). Drugi roditelj ne može za
   tuđe dijete.
3. **Trener**, Danas › termin (redak u tjednu) › pločica **Tko dolazi**: popis za taj dan s odgovorima. Otkaže jedan trening:
   termin › Više › **Otkaži termin** → „Zašto?“ **Teren pod vodom** → „Otkazati …?“ (Što otkazujete: Samo ovaj termin) →
   **Otkaži i obavijesti**. **Treba:** roditelji te grupe odmah dobiju obavijest (push, a bez aplikacije e-poštu).
4. **Trener**, Danas › pločica **Evidencija** tog treninga (za prošli trening: ☰ › Dolasci › termin): **✓ Svi prisutni** (gumb na
   dnu), pa kod onoga tko nije došao **✗ Nema**. Probajte bez mreže: „⏳ Nije poslano: …“ i „nije poslano“ uz igrača, pa s mrežom
   pošalje se jednom (samo ili **Pošalji sada**).
5. **Mama**, „Moja djeca“ › dijete › pločica kluba › **Dolasci**: dolasci svog djeteta, ne tuđeg.

### R15 · Svlačionica i pravila zaštite djece (§4.9)
1. **Treba:** razgovor grupe (Poruke › U11 › ⓘ **O razgovoru** › „U razgovoru: …“) ima trenere, mamu i tatu — **ne baku**
   (pratnja nema razgovore).
2. **Trener**: poruka grupi; mama je čita.
3. Trener ne može privatno pisati maloljetniku: aplikacija nudi **Poruka igraču i roditeljima** (Grupe › grupa › igrač; roditelji
   su unutra). Roditelj s roditeljem samo ako klub to dopusti.
4. **Mama** prijavi poruku: dodir na poruku › **Prijavi poruku** → razlog → „Prijaviti poruku?“ → **Prijavi**. **Treba:** osoba
   za zaštitu djece vidi prijavu (aplikacija, način „Klub“ › ☰ › Više › **Zaštita djece** › **Prijavljene poruke**).
5. **Trener** obriše poruku za sve: dodir na poruku › **Obriši za sve** → **Obriši**. **Treba:** u razgovoru s maloljetnikom
   kopija se čuva 90 dana samo za osobu za zaštitu djece, koja je otvara uz upisan razlog (zabilježeno): Zaštita djece ›
   **Kopije obrisanih poruka (90 dana)** › kopija › razlog → **Otvori kopiju (zabilježit će se)**.
6. **Naš administrator** vidi samo brojeve, nikad tekst.

### R16 · Obavijest (§4.10)
1. **Tajnik**, Obavijesti › Nova: roditeljima grupe, „važno“. **Treba:** u aplikaciji i e-poštom (važna uvijek
   e-poštom), i pratnja te grupe; ne roditelji drugih grupa.
2. **Mama** je otvori (Početna › Obavijesti kluba, ili Poruke › Obavijesti). **Tajnik**, „Tko je pročitao“: imena, nikad
   kontakti.

### R17 · Liječnički pregledi (§4.11)
1. **Tajnik**, Uprava › Liječnički: za dijete upiše **samo datum pregleda** i kvačicu suglasnosti skrbnika.
2. **Trener**, Grupe › grupa: 🩺 uz ime, a ispod imena riječima što traži pažnju („🩺 istekla“, „🩺 uskoro istječe“, „🩺 nema
   svjedodžbe“; „sve u redu“ kad ništa). Blagajnik i baka ne vide ništa.
3. **Mama**, Članstvo djeteta („Moja djeca“ › dijete › pločica kluba › Liječnička svjedodžba) › **Liječnička svjedodžba**: datumi
   svog djeteta i redak **Tko je gledao zdravstvene podatke**. **Predsjednik**: Evidencija uvida (svaki uvid je zapisan).

### R18 · Treneri, uvjerenja, zabrana (§4.12, §4.13)
1. **Tajnik**, Uprava › Treneri: profil trenera (razina, Registar stručnih kadrova, licencija, ugovor). **Treba:**
   upozorenja (npr. trener razine 1 sam s djecom do 16, nema provjere uvjerenja) — ne blokiraju ništa.
2. **Predsjednik**, Posebna uvjerenja: **traži ponovni upis lozinke**; samo datumi i „uredno“. Tajnik ne vidi ništa
   dok predsjednik to ne uključi.
3. Probno: „ne smije raditi s djecom“ (postupak u tijeku) za jednog trenera. **Treba:** odmah izlazi iz grupa s
   maloljetnicima i njihovih razgovora; nitko ga ne može vratiti dok predsjednik ne ukine zabranu.

### R19 · Blagajna i knjige (§4.14)
1. **Blagajnik**, Blagajna: početno stanje blagajne; račun plaćen gotovinom (s fotografijom računa) → isplatnica s
   brojem (PDF). Uplate članarina već su ondje (iz izvatka i gotovine).
2. Predloženi izdatak iz izvatka: dodijeli vrstu.
3. Blagajna › Knjige: **knjiga blagajne** i **knjiga primitaka i izdataka** (PDF i Excel). **Treba:** „NACRT“ na svakoj
   stranici dok računovođa ne potvrdi stupce; provjere prije ispisa (nisu zabrana).
4. **Računovođa kluba pregleda obje knjige** (`docs/ACCOUNTANT-questions.md`).

### R20 · Anketa i odluka (§4.15)
1. **Tajnik**, Ankete i odluke › Nova anketa klubu. **Treba:** „Anketa: savjetodavno, nije odluka kluba“; roditelj
   dvoje djece odgovara jednom; baka ne dobiva anketu.
2. **Predsjednik**: odluka u knjigu odluka. **Treba:** broj 1/<godina>; odluka se ne može mijenjati, samo nova
   odluka koja je ispravlja. Članovi je čitaju u ☰ › Više › Odluke kluba (u načinu „Klub“: ☰ › Više › Odluke).

### R21 · Obveze (§4.16)
1. **Predsjednik**, Pregled › Obveze › Osvježite. **Treba:** nedostajuće liječničke svjedodžbe, članovi bez OIB-a ili
   datuma rođenja, provjere uvjerenja (samo predsjednik), rokovi zakona (godišnji financijski izvještaj …).
2. **Mama**, Početna: pločica sljedećeg treninga (s **Dolazim · Ne dolazim**), **Za platiti** (članarina, dok je nešto otvoreno)
   i **Treba vas** (npr. „Liječnička svjedodžba: uskoro istječe“) — sve na jednom mjestu. Baka od toga vidi samo pločicu termina.

### R22 · Prava na podatke (GDPR čl. 15, 17, 20)
1. **Tata**, ☰ › Postavke › Privatnost › Pošalji mi moje podatke: preuzme kopiju svojih podataka; Postavke › Račun › Obriši račun: zatraži brisanje. (Od zadatka 65 oboje pita na stranici: Pošalji mi moje podatke → **Pošalji**; Obriši račun ide korak po korak — Što se događa? → **Dalje**, Zašto odlazite? → **Dalje**, upišite OBRIŠI → **Zatraži brisanje računa**, pa „Obrisati račun?” → **Zatraži brisanje**.)
2. **Naš administrator**: izvoz, pa brisanje (lozinka, upisana adresa). **Treba:** dijete ostaje s mamom i bakom;
   klupska evidencija djeteta nepromijenjena; tatina aplikacija više se ne spaja uživo (obrisani račun je odbijen i na vezi uživo).

### R23 · Izvoz kluba (PLAN §3.1 „Kad klub odlazi“)
1. **Predsjednik**, Postavke kluba › Izvoz i zatvaranje: zatraži izvoz. **Treba:** za koju minutu ZIP (CSV, Excel,
   PDF: popis članova, zaduženja i uplate, dolasci, blagajna, knjige, odluke, upute); bez teksta poruka; zdravstveni
   podaci i uvjerenja samo ako ih izričito zatraži. Trener ga ne može tražiti.
2. **Zatvaranje kluba se na probi ne radi** (konačno je).

### R24 · Tereni i rezervacije (§4.18)
1. **Predsjednik**, konzola › Tereni: dok klub ima samo nogomet, Tereni ne postoje (ni u izborniku). Postavke kluba ›
   Sportovi › dodajte **Tenis**. **Treba:** u izborniku se pojave **Tereni** i **Rezervacije**; Postavke kluba › Moduli pokazuju
   tenisove module (Tereni i Rezervacije uključeni).
2. **Predsjednik**, Tereni: novi teren „Teren 1“ (zemlja, svjetla, za sekciju Tenis, može se rezervirati). **Tajnik**,
   Tereni › Radno vrijeme: razdoblje „Zima“ za sve terene, svaki dan 07:00–22:00. **Predsjednik**, Tereni › Pravila
   rezervacija: termin 60 min, 1–2 sata, 14 dana unaprijed, najviše 2 otvorene rezervacije, otkazivanje do 48 h prije
   početka, članovi ne vide imena.
3. **Mama**, aplikacija, „Moje“ › ☰ › **Rezerviraj teren**: za koga je teren (Luka) → Kada? (sutra) → slobodni termini
   Teren 1 → 18:00 → Koliko dugo? 1 h → Tko još igra? (gost: upišite ime) → **Rezerviraj**. **Treba:** „Rezervacija je u
   vašem Rasporedu.“; u **Rasporedu** je rezervacija uz treninge, a na njezinoj stranici **Otkaži rezervaciju**.
4. **Tata drugog djeteta** (Stipe, Filipov tata), Rezerviraj teren za Filipa, sutra: 18:00 nema među slobodnim terminima
   Teren 1, i nigdje ne piše čiji je (API mu taj sat daje samo kao zauzet, bez imena). **Baka** (pratnja) ne može
   rezervirati za Luku. **Tajnik** u aplikaciji („Klub“ › ☰ › **Tereni**)
   vidi i čija je rezervacija.
5. **Mama**: rezervacija za tri dana → **Otkaži rezervaciju** radi. Rezervacija za sutra: za otkazivanje u aplikaciji je
   kasno (48 h), stranica pokazuje kontakt kluba.
6. **Trener** (Toni), aplikacija „Klub“ › Danas › **＋ Novi termin**: trening U11, Gdje? Teren 1, sutra 18:00–19:30. **Treba:** termin je
   spremljen, a ispod piše „Na terenu su već rezervacije (1)“ s Lukinom rezervacijom. **Tajnik** je otkaže s razlogom
   („Trening tenisa U11“; u konzoli Rezervacije › Popis ili u aplikaciji na Tereni). **Treba:** mama dobije obavijest
   „Rezervacija je otkazana“ (i push), na stranici rezervacije je razlog; u 18:00 sada je trening i nitko ne može rezervirati.
7. **Predsjednik**, Tereni › Blokade (ili aplikacija Tereni › **Dodaj blokadu**): Teren 1 za tri dana 07:00–10:00,
   „Održavanje terena“. **Treba:** u to vrijeme nema slobodnih termina; konzola › Rezervacije (Dan, Tjedan, Popis i CSV)
   pokazuje rezervacije, treninge i blokadu.

### R25 · Cijene terena na računu člana (§4.18 koraci 11–16)
1. **Blagajnik**, konzola › Tereni › **Cijene terena**: **Dodaj cijenu** „Dan“ (svi tereni, svaki dan 07:00–18:00, član 0 €,
   gost 12 €), pa „Večer“ (18:00–22:00, član 8 €, gost 12 €). Treća, „Vikend“ (subota i nedjelja 09:00–12:00), se ne sprema:
   **Treba:** „Ta cijena preklapa se s pravilom „Dan“ …“. **Tajnik** cijene ne vidi i ne može ih upisati. **Naplata terena**:
   zaduženje za svaku rezervaciju, rok 8 dana, kasno otkazivanje naplaćuje cijelu cijenu.
2. **Mama**, aplikacija › ☰ › **Rezerviraj teren**: za Luku, za dva dana, Teren 1 u 19:00, 1 h, s gostom. **Treba:** prije
   **Rezerviraj** sažetak pokazuje **Cijena** 12,00 € („cijena za goste“) i Plaćanje „na račun člana, uplatnica odmah, rok 8
   dana“; poslije „Cijena 12,00 € je na vašem računu u klubu; uplatnica je u Članarinama i uplatama.“
3. **Mama**, ☰ › **Članarine i uplate**: kod Luke zaduženje „Teren 1, … 19:00-20:00“, 12,00 €, s pozivom na broj (HR01 …) i
   uplatnicom kao članarina.
4. **Blagajnik**, konzola › Izvadci i uplate: idući izvadak s uplatom 12,00 € i tim pozivom na broj. **Treba:** zaduženje je
   plaćeno bez ijednog klika; na stranici rezervacije Terećenje „plaćeno“; u Blagajni je primitak **Najam terena**.
5. **Tajnik**, aplikacija „Klub“ › ☰ › **Tereni** › Rezerviraj za nekoga: Luka, sutra 21:00–22:00 (8,00 €). Mama tu rezervaciju
   ne može otkazati (kasno je, 48 h). Tajnik je otvori › **Otkaži rezervaciju** › razlog › **Otkazati kasno?** › **Otkaži, član
   plaća 8,00 €**. **Treba:** rezervacija je otkazana, a zaduženje od 8,00 € ostaje na Lukinu računu.

### R26 · Privatni sati s trenerom (§4.19)
1. **Tajnik**, konzola › **Privatni sati** › Treneri: uz Tonija uključi **Daje privatne sate**. **Treba:** uz njegovo ime piše
   „Sati s maloljetnicima: da“ (njegovo posebno uvjerenje iz R18); predsjednik i tajnik vide samo da / ne, nikad zašto.
2. **Trener** (Toni), aplikacija „Klub“ › ☰ › **Privatni sati** › Vrste sati: „Privatni sat 60 min“, 1 igrač, 25,00 €, s
   paketom od 5 sati za 110,00 €, vrijedi 10 tjedana. Zatim **Otvori termine**: Teren 1, utorak 17:00–18:00, ponavlja se svaki
   tjedan četiri tjedna. **Treba:** četiri termina; u Rezerviraj teren Teren 1 u utorak 17–18 je zauzet (tata Kodić ga ne može
   rezervirati), a uprava u dnevnom pregledu terena vidi „Toni …“.
3. **Baka** (pratnja), ☰ › Privatni sati: za Luku ne može rezervirati sat (nije skrbnik).
4. **Mama**, aplikacija › ☰ › **Privatni sati**: Kod koga? Toni · Koji sat? Privatni sat 60 min · Za koga? Luka · Kada?
   utorak 17:00 (Teren 1) · Kako plaćate? **Paket 5 sati · 110,00 €** · sažetak, **Rezerviraj**. **Treba:** „Rezervirano. Iz paketa,
   ostalo 4.“; trener dobije obavijest i push; sat je u maminom Rasporedu (i tatinom, ne i bakinom); u Članarinama i uplatama
   Lukino zaduženje „Paket 5 × Privatni sat 60 min“, 110,00 €, s pozivom na broj i uplatnicom.
5. **Trener**, poslije sata (u automatskoj probi sat je pomaknut u prošlost), na stranici sata: **✓ Održan** jednim dodirom
   (ili **✗ Nije došao**; uz ime je ikona liječničke svjedodžbe). **Treba:** kod mame paket i dalje pokazuje „ostalo 4“;
   **Predsjednik**, konzola › Privatni sati › **Sati trenera**: Toni 1 održan sat u mjesecu, **Preuzmi CSV**.
6. Na stranici sata s maloljetnikom jedina poruka je **Poruka igraču i roditeljima** (trener i svi skrbnici, nikad privatni
   razgovor odraslog i djeteta).

### R27 · Rang-lista i izazovi (§4.20)
1. **Predsjednik**, konzola › **Rang-liste** › Nova rang-lista (trener to ne može): „Juniori do 14”, sport Tenis, mogu se
   pridružiti članovi grupe U11, pravila kako su ponuđena (izazov do 3 mjesta gore, 7 dana za odgovor, 14 dana za meč,
   neodgovoreni izazov je poraz, 7 dana zaštite; bez pada zbog neaktivnosti). **Treba:** rang-lista je u popisu, prazna.
2. **Baka** (pratnja), aplikacija › ☰: nema **Rang-liste** za Luku (pratnja ne vidi rang-listu i ne upisuje dijete).
3. **Mama**, aplikacija › ☰ › **Rang-lista** › Juniori do 14 › **Pridruži se** › Za koga? Luka. Stranica kaže jasno: ime,
   mjesto i rezultati vide se članovima kluba na ovoj rang-listi › **Pridruži se**. **Treba:** Luka je 1. **Tata Kodić** isto za
   Filipa: Filip je 2. (novi igrač ide na dno). Svatko vidi imena i mjesta, nikad kontakt.
4. **Tata Kodić**, Rang-lista: na vrhu „Filip · 2. mjesto”, ispod **Koga može izazvati** › Luka › **Izazovi**. **Treba:** mama i
   tata Proba dobiju obavijest i push („Filip Kodić izaziva Luku Probu …, odgovor do …”), baka ne.
5. **Mama**, otvori izazov › **Prihvaćam** › predloži dva termina (dan i sat, do zadnjeg dana za meč) › **Pošalji**. Baka to ne
   može. Izazov nema razgovora: termini i odgovori su polja izazova, pa se roditelji dvoje djece ne dopisuju privatno.
6. **Tata Kodić**, izazov › odabere prvi termin › **Rezerviraj teren**: otvara se rezervacija terena s Filipom i Lukom kao
   igračima › **Rezerviraj**. **Treba:** na izazovu piše teren i sat.
7. Poslije meča **tata Kodić**, izazov › **Upiši rezultat** › 6:4 6:3 › **Spremi**. On sam ne može potvrditi. **Mama** dobije
   obavijest „Potvrdite rezultat” › **Potvrđujem** (bez odgovora 48 sati rezultat se potvrdi sam; **Ne slažem se** šalje ga
   upravi). **Treba:** Filip je 1., Luka 2.; u Rang-liste › Pomaci piše tko se pomaknuo, s kojeg mjesta i zbog kojeg izazova.
8. **Predsjednik**, konzola › Rang-liste › Juniori do 14 › Luka › **Pomakni ručno** › 1. mjesto, razlog „Rezultat upisan
   pogrešno, potvrdio trener.” **Treba:** Luka 1., Filip 2.; u Pomacima je predsjednik s razlogom, a radnja je u zapisu radnji.
9. Nijedan razgovor nije otvoren između dvije obitelji ni u jednom koraku.

### R28 · Turnir kluba (§4.21)
1. **Predsjednik**, konzola › **Turniri** › Novi turnir (trener to ne može): „Proljetni turnir”, sport Tenis, jedan dan za tjedan
   dana, meč na terenu 60 minuta › **Spremi** › **Objavi turnir**. Pa **Nova disciplina**: „Juniori do 12”, pojedinačno, svi
   članovi rođeni od 1.1.2014., najviše 8 prijava, rok prijave dan prije, kotizacija 5,00 €, kup sustav › **Spremi**.
2. **Baka** (pratnja), aplikacija › ☰: nema **Turnira** za Luku (pratnja ne vidi turnir i ne prijavljuje dijete).
3. **Mama**, aplikacija › ☰ › **Turniri** › Proljetni turnir › Juniori do 12 › **Prijavi se** › Za koga? Luka › **Prijavi**.
   **Treba:** Luka je prijavljen, a na njegovu računu je kotizacija 5,00 € s uplatnicom (Članarine i uplate). **Tata Kodić** isto
   za Filipa. **Predsjednik**, konzola › disciplina › **Dodaj prijavu** › gost „Ivan Gost” (bez računa, bez kotizacije).
4. **Predsjednik**, disciplina › nositelji **Uzmi s rang-liste** (Juniori do 14 iz R27, 1 nositelj: Luka) › **Zatvori prijave** ›
   **Ždrijeb**. **Treba:** ždrijeb za 4: Luka kao nositelj ima slobodan prolaz u finale, Filip igra protiv gosta; slučajni broj
   ždrijeba piše uz ždrijeb. U aplikaciji (mama, tata Kodić) ždrijeb je popis po kolima: Polufinale, Finale.
5. **Tajnik**, konzola › meč Filip – Ivan Gost › **Raspored** › Teren 1, taj dan u 10:00 › **Spremi termin**. **Treba:** Teren 1 je
   zauzet u to vrijeme (rezervacija člana se odbija), a tata Kodić dobije obavijest i push s terenom i satom; baka ništa.
6. **Trener** (Toni), aplikacija › Klub › ☰ › **Turniri** › Proljetni turnir: raspored dana po terenima › meč › **Upiši rezultat**
   › 6:3 6:2 za Filipa. **Treba:** rezultat s terena vrijedi odmah, a Filip je sam prešao u finale protiv Luke.
7. Poslije finala **mama**, meč › **Upiši rezultat** › 6:4 7:5 za Luku › **Spremi** (čeka 48 sati drugu stranu). **Tata Kodić**
   dobije „Potvrdite rezultat” › **Potvrđujem**. **Treba:** disciplina je završena, pobjednik je Luka.
8. **Predsjednik**, konzola › disciplina › **PDF ždrijeba** (za oglasnu ploču): imena i kola. Javna stranica kluba ne pokazuje
   nijedno ime iz ždrijeba, a turnir nije otvorio nijedan razgovor.

### R29 · Obitelj: zajednička uplatnica, rate, pretplata (§4.22)
1. **Tajnik**, konzola › Članovi › Novi član: **Mia Proba** (U9) i njezin brat **Ivo Proba** (U11), kontakti mama Marta (plaća) i tata
   Ante, s e-adresama › Pozivnice za oboje. **Mama** i **tata** (oboje već imaju račun) u aplikaciji potvrde svako dijete.
   **Treba:** Luka, Mia i Ivo su jedna obitelj (zajednički platitelj je mama).
2. **Blagajnik**, konzola › kartica člana › Novo terećenje: Trenarina za sljedeći mjesec za Luku, Miu i Ivu (35,00 € svako, svako sa
   svojim pozivom na broj).
3. **Mama**, aplikacija › Članarine › **Zajednička uplatnica** › Što plaćate zajedno? sva tri › **Napravi uplatnicu · 105,00 €**.
   **Treba:** jedan iznos, jedan poziv na broj (`HR01 0-…`) i jedan barkod; svako zaduženje zadržava svoj poziv na broj. Barkod
   pročita mobilno bankarstvo (u probi ga čita Appleov čitač). **Tata** ne može na svoju uplatnicu staviti Luku (nije njegov), ne
   vidi maminu uplatnicu, a baka nema što platiti zajedno.
4. Mama plati **80,00 €** (25,00 manje) s tim pozivom na broj. **Blagajnik**, konzola › Izvadci › uvoz izvatka. **Treba:** stavka je
   predložena (ne plaća se sama): uz nju piše raspored po djeci, najstarije dospijeće prvo — Luka 35,00, Mia 35,00, Ivo 10,00 —
   pa **Prihvati obiteljsku uplatu**. Mamina uplatnica sada kaže da se promijenila (Ivi ostaje 25,00). Isti izvadak uvezen još
   jednom ne dodaje ništa.
5. **Mama**, Članarine › Ivo › Više › **Plaćanje na rate** › Ivino zaduženje › Na koliko rata? 2 › Poruka klubu › **Pošaljite
   zahtjev**. **Treba:** blagajnik i predsjednik dobiju obavijest; tata ne vidi mamin zahtjev, a njegov drugi zahtjev čeka prvi.
6. **Blagajnik**, konzola › Članarine › **Zahtjevi za rate** › Ivo › kartica › **Plaćanje na rate** › **Podijeli po zahtjevu** ›
   17,50 + 17,50 s datumima › **Podijeli na rate** (rate koje ne daju točan iznos ne mogu se spremiti). **Treba:** plaćenih 10,00
   prelazi na prvu ratu; svaka rata ima svoj poziv na broj; mama dobije obavijest. Tata na treningu plati ostatak prve rate
   gotovinom. Podsjetnici idu po ratama: kasni samo druga rata, nikad podijeljeno zaduženje.
7. Ivo prestaje trenirati. **Blagajnik**, kartica › **Otkaži u pretplatu** s razlogom. **Treba:** obje rate su otkazane, a plaćenih
   17,50 postaje Ivina pretplata. **Tajnik** označi da je Ivo otišao.
8. **Blagajnik**, konzola › Članarine › **Pretplate**: Ivo je prvi (otišao je s pretplatom). Na kartici › **Povrat pretplate**:
   10,00 gotovinom (**Isplati gotovinom**: isplatnica u Blagajni; više od pretplate se ne može) · **Prijenos pretplate bratu ili
   sestri**: 2,50 Miji, pristala mama, telefonom, danas (samo zajednički platitelj može pristati; prijenos se bilježi) · ostatak
   5,00 bankom (**Pripremi nalog**: podaci za nalog i barkod za internetsko bankarstvo kluba; aplikacija ne šalje novac).
   **Treba:** kad u sljedećem izvatku stigne isplata 5,00 na mamin IBAN, povrat je plaćen sam od sebe, a u Blagajni je knjižen kao
   povrat. Ivina pretplata je 0.
9. **Blagajnik**: Mijina sljedeća Trenarina sama potroši njezinu pretplatu (2,50): ostaje 32,50. Aplikacija › Klub › član Mia ›
   Naplati gotovinu › **Naplata za cijelu obitelj** (ili konzola, kartica): Mia i Luka, 70,00 €, pretplata ide Miji. **Treba:**
   jedan unos u blagajni, jedan broj potvrde; potvrdu e-poštom dobije mama (plaća za oba djeteta), tata ne (plaća samo za Miu, a
   potvrda imenuje i Luku). Tajnik ne naplaćuje.
10. **Dva roditelja**: tata u aplikaciji vidi Mijina zaduženja plaćena i istu obiteljsku uplatu kao mama, ali nigdje maminu adresu,
    njezin zahtjev za rate ni njezinu uplatnicu; obiteljsku potvrdu otvara mama, tata ne.

### R30 · Članska iskaznica i dolazak skeniranjem (§4.23)
1. **Mama**, aplikacija › Izbornik › **Članska iskaznica**. **Treba:** Lukina iskaznica s imenom, klubom, kategorijom, sezonom i QR
   kodom; kod se mijenja svakih 30 sekundi, a ispod piše kad je iskaznica zadnji put osvježena. Otvorena još jednom, to je ista
   iskaznica. **Baka** (pratnja) vidi istu iskaznicu, ali bez članskog broja i kategorije, i ne može ispisati karticu; **Stipe**
   (Filipov tata) ne vidi ništa Lukino. Kod u sebi nema ime, OIB ni zdravstvene podatke: stranac koji ga skenira vidi niz slova.
2. Mama uključi **način rada u zrakoplovu** i otvori iskaznicu. **Treba:** iskaznica se otvori, piše „Nema veze: iskaznica je s ovog
   telefona” i kad je osvježena.
3. **Mama**, iskaznica › Više › **Ispiši iskaznicu** › Ispiši (za dijete bez mobitela). **Treba:** PDF s karticom: „Luka P.”, klub,
   grupa i kod — ne prezime, ne adresa, ne datum rođenja. Ispisana još jednom (prva izgubljena): **Iskaznica 2**, a prva je poništena.
4. **Trener** (Toni), aplikacija › Danas › današnji trening U11 › evidencija › **Skeniraj iskaznice**. Usmjeri kameru na maminu
   iskaznicu, pa na ispisanu karticu, jednu za drugom, bez dodira. **Treba:** za svaku veliko „Upisan” ili „ne” uz vibraciju; dolazak
   je na evidenciji kao da ga je dodirnuo. Članarina se ne izgovara i ne boji odgovor: trener vidi samo malu riječ ispod imena, kao
   i na popisu grupe; ništa zdravstveno osim točke kakvu evidencija već ima. **Iva** (trenerica U9) nema popis iskaznica za U11, a
   blagajnik ne vidi evidenciju. Tajnica na istom popisu vidi samo „duguje / ne duguje”.
5. **Trener**: snimka zaslona mamine iskaznice stara tri minute — „Kod je istekao”; poništena prva kartica — „Iskaznica je
   poništena”; iskaznica drugog kluba — „Nije na ovom popisu”; kod s promijenjenim slovom — „Kod nije ispravan”. Iskaznica
   otvorena bez signala (korak 2) — „Upisan”, uz oznaku „iskaznica bez signala”.
6. **Trener bez signala**: način rada u zrakoplovu, skenira Luku, pa se signal vrati. **Treba:** dolazak se pošalje jednom; na
   evidenciji uz Luku piše „skenirano · iskaznica bez signala”.
7. **Dva trenera, jedno dijete**: tajnica (s mrežom) označi Luku kao „kasni”; trener je prije toga bez signala označio „nije
   došao”, a njegova oznaka stigne poslije njezine. **Treba:** vrijedi kasnija oznaka (kasni, tajnica); u **Promjenama evidencije**
   su obje — njezina promjena i trenerova oznaka „nije primijenjeno, vrijedi kasnija oznaka”, s oba imena. Trenerov mobitel koji
   istu oznaku pošalje još dvaput ne dodaje ništa.
8. **Mama** izgubi mobitel: iskaznica › Više › **Nova iskaznica na mobitelu** › Napravi novu. **Treba:** nova iskaznica se pojavi
   pri sljedećem osvježavanju; trenerov sljedeći popis staru prima kao „Iskaznica je poništena”.
9. **Predsjednik**, konzola › Članovi › Luka › **Članska iskaznica**: sve Lukine iskaznice, tko ih je izdao i poništio i zašto —
   nikad kod ni ključ. Trener tu povijest ne vidi. Mamin izvoz podataka navodi iskaznice koje je izdala ili poništila, bez koda.

### R31 · Utakmica momčadi: sastav, postava, zapisnik uživo, statistika (§4.24)
1. **Trener** (Toni), aplikacija › Danas › **Novi termin**: utakmica U11 večeras protiv **NK Gost**, okupljanje 45 minuta prije,
   odgovori uključeni. Termin › **Utakmica** › **Podaci o utakmici**: Gost, natjecanje „Liga U11”, 2 × 25 min. **Treba:** pločica
   Utakmica postoji samo u klubu s momčadskim sportom (TK Primjer je nema); blagajnik vidi utakmicu, ali ne bira sastav.
2. **Trener** › **Sastav** prije ijednog odgovora: nitko se ne može odabrati („nije odgovorio Dolazim”). **Mama** i Filipov roditelj
   odgovore **Dolazim**. **Treba:** Luka se može odabrati; Filip, kojem je liječnička istekla, stoji s „nema liječničke: ne može
   igrati” i ne može u sastav. Pogled na svjedodžbe na toj stranici upisan je u evidenciju uvida (predsjednik ga vidi u konzoli).
3. **Trener** › Spremi sastav (Luka) › **Pošalji poziv**. **Treba:** mama i baka dobiju obavijest „Poziv na utakmicu” s vremenom
   okupljanja (npr. „okupljanje 22:15”); tko nema aplikaciju, dobije e-poruku. Isti poziv poslan još jednom ne šalje ništa novo.
4. **Trener** › **Postava**: Luka u postavi, mjesto i broj dresa; „Kad igrači vide postavu?” › Odmah — odbijeno dok postava nije
   potpuna (početnih igrača koliko sport traži i jedan vratar); › **Kad ja odlučim** — sprema se. **Treba:** mama vidi sastav, ali ne
   i mjesta ni brojeve dok ih trener ne pokaže.
5. **Trener** › **Zapisnik uživo** (od dana utakmice): **Počni: 1. poluvrijeme**, **Gol** › Luka, **Gol protivnika**. **Treba:**
   mamina aplikacija odmah pokazuje 1:1 (Gost – Proba U11, jer igramo kao gost). Trener uključi način rada u zrakoplovu, upiše još
   nešto, pa se signal vrati: upisi se pošalju sami, jednom; isti paket poslan dvaput ne mijenja ništa. Tajnica pokuša upisati
   nešto dok zapisnik vodi trener: odbijeno („zapisnik već vodi druga osoba”), osim ako ga preuzme.
6. **Fikin otac** (KOD, iz drugog dijela kluba) otvori istu utakmicu: vidi da je pao gol, ali **ne ime strijelca** — Luka je mlađi od
   12 godina (dobna granica kluba). Mama Lukin gol vidi s imenom.
7. **Trener** › **Poništi zadnji upis** (gol protivnika) › **Kraj utakmice**. **Treba:** rezultat 0:1 za NK Proba, mama i baka dobiju
   „Rezultat utakmice”. Trener › **Podijeli izvještaj**: „NK Gost – NK Proba U11 0:1”, Liga U11, „Strijelci se ne objavljuju za mlađe
   od 12 godina.”, a Luka je u nastupima imenom samo uz privolu za objavu imena, inače brojem dresa.
8. **Trener**, aplikacija u načinu „Klub” › Izbornik › **Utakmice** › **Sezona momčadi**: jedna pobjeda, Luka 1 nastup i 1 gol;
   popis strijelaca prazan (mlađi od 12). Mama tu statistiku ne može otvoriti. **Tablica sezone (CSV)** u konzoli: „Prezime;Ime;Nastupi”
   i Lukin redak.
9. **Tajnik**, konzola › **Utakmice** › **Uvoz rasporeda**: CSV s retkom „31.02.” — provjera pokaže pogrešan datum u retku 4 i ništa
   ne napravi; ispravljen — dvije nove utakmice (NK Sjever doma, NK Jug u gostima); isti CSV još jednom — „već postoje: 2”.
10. **Predsjednik**, konzola › Utakmice › **Dobna granica**: 10 se ne može (granica se može samo povisiti), 14 se sprema; trener je ne
    može mijenjati. Mamin izvoz podataka navodi Lukine sastave i upise u zapisnik.

### R32 · Glasanja: pravila iz statuta, popis birača, prigovor (§4.25)
1. **Tajnica**, konzola › Članovi: nova članica **Ema Proba** (14 ili 15 godina), majka Marta kao kontakt; pismo s kodom, a **mama**
   kodom poveže Emu u aplikaciji (Moja djeca).
2. **Predsjednica**, konzola › **Glasanja** › **Statut** › Upiši pravila iz statuta: tko glasa (aktivni i izvršni članovi, čl. 12),
   uvjet članarine (čl. 13), maloljetnici od 14 uz pisanu privolu roditelja (čl. 14), tajno glasanje (čl. 21); skupština (čl. 18,
   kvorum čl. 19, **elektroničko glasanje čl. 20**) i upravni odbor (čl. 25, bez elektroničkog glasanja); vrste odluka s člancima, a
   članarina i „Ostalo” bez članka. **Treba:** pravilo koje nešto dopušta bez broja članka se ne sprema; trener i tajnica ne mogu
   upisivati pravila; vrsta bez članka svuda piše „prijedlog aplikacije” s izvorom; glasanje se ne može raspisati prije potvrde.
3. **Predsjednica** pokuša sama potvrditi: odbijeno („Pravila potvrđuje drugi član uprave”). **Blagajnik**, konzola › Glasanja ›
   Statut › **Potvrdi**. **Tajnica** › Članovi tijela: upravni odbor (Zdravko).
4. **Predsjednica**, konzola › Glasanja › **Raspiši glasanje**: „Godišnja skupština”, Godišnje izvješće, početak za 14 dana ›
   **Pregled**. **Treba:** na vrhu „Obvezujuće glasanje: statut kluba (čl. 20) predviđa elektroničko glasanje skupštine.”; popis kakav
   bi se zamrznuo danas: Zdravko ima pravo glasa, Luka „Mlađi od 14 godina”, Ema „Maloljetan: nema pisane privole roditelja”;
   pregled ništa ne upisuje. › **Raspiši**: glasanje **1/<godina>**, popis zamrznut s današnjim danom. Mama dobije jednu obavijest
   (Ema i Luka), baka (pratnja) nijednu.
5. **Tajnica** upiše novog člana (Nikola). **Treba:** na zamrznutom popisu ga nema.
6. **Mama**, aplikacija › ☰ › Više › **Glasanja**: Ema „Nema pravo glasa: nema pisane privole roditelja”; glasa Ema sama, nikad
   roditelj u njezino ime (statut to ne predviđa). Za Luku nema privole (mlađi od 14). › **Privola za glasanje** › **Pristajem**
   (nacrt teksta). **Treba:** privola je upisana kao i ostale privole, ali zamrznuti popis se ne mijenja: Ema i dalje nema pravo.
7. **Mama** › glasanje › **Prigovor na popis** › Ema › tekst › Pošalji. **Treba:** uprava (predsjednica, tajnica) dobije obavijest;
   baka (pratnja) ne može dati prigovor i ne vidi nijedno glasanje.
8. **Tajnica**, konzola › Glasanja › 1/<godina> › Prigovori › **Prihvati** uz obrazloženje (blagajnik ne može odlučivati).
   **Treba:** Emin red ispravljen, ispravka u zapisniku s razlogom, prigovorom i ulogom; mama dobije obavijest i vidi „Ima pravo
   glasa”.
9. **Predsjednica** › **Popis birača (PDF)**: „POPIS BIRAČA 1/<godina>”, obavijest prva.
10. **Tajnica** › Raspiši glasanje › vrsta **Ostalo** (upravni odbor) › Pregled. **Treba:** „Savjetovanje, nije odluka kluba: statut
    kluba ne predviđa elektroničko glasanje upravnog odbora.”; na popisu samo članovi odbora. Otkazivanje traži razlog.

### R33 · Obvezujuće glasanje: listić, tajnost, lanac, rezultat (§4.26)
1. **Tajnica**, konzola › Članovi: četiri odrasla člana (Tomo, Stipe, Ante, Sanja), pismo s kodom svakome; svatko u aplikaciji
   kodom poveže svoj zapis („to sam ja”).
2. **Predsjednica**, Statut › nova verzija: skupština se saziva **najmanje 8 dana unaprijed (čl. 19)**; rok bez članka se ne sprema.
   **Tajnica** › Potvrdi.
3. **Predsjednica** › Raspiši glasanje › **Izbor osoba** › Pregled. **Treba:** tajno glasanje po statutu, rok 8 dana (čl. 19),
   najraniji početak. Početak za 3 dana: odbijeno (rok iz statuta); kraj prije početka: odbijeno; izbor 3 mjesta s jednim
   kandidatom: odbijeno. Početak za 9 dana, kraj dan poslije, dva prijedloga — **Upravni odbor: dva člana** (Petra, Tomo, Stipe) i
   **Izvješće o radu** (za / protiv / suzdržan) › **Raspiši**: glasanje **2/<godina>**, popis zamrznut s četvoricom.
4. Prije početka: Tomo ne može glasati, lanac se ne može provjeriti (ni uprava). **Tajnica** na stranici glasanja doda datoteku
   (popis kandidata, PDF) s otiskom.
5. *(Proba pomiče sat glasanja u bazi: početak sada, kraj za minutu — upravo ono što bi administrator poslužitelja mogao prije kraja,
   vidi PLAN §4.26 „Granice”.)* Glasanje se otvara: tekstovi i datoteka zaključani jednim otiskom; datoteka se više ne može dodati.
6. **Tomo**, aplikacija › Glasanja › 2/<godina> › **Glasaj**: jedan prijedlog po ekranu (Petra i Tomo; Za) › „Poslati glas?” ›
   **Pošalji glas**. **Treba:** potvrda (npr. `AB12-CD34-EF56`) koja ne kaže što je odabrao; drugi dodir odbijen; nitko ne glasa
   za tuđi zapis. **Stipe**: tri kandidata za dva mjesta — listić odbijen; zatim Petra, Protiv.
7. Dok traje: **nitko** ne vidi odaziv ni djelomični rezultat — ni uprava, ni član (Tomo vidi samo svoju potvrdu).
8. **Predsjednica** › **Podsjeti one koji nisu glasali** (blagajnik ne može). **Treba:** obavijest dobiju samo Ante i Sanja, a ne
   piše tko je i kako glasao; drugi podsjetnik unutar 6 sati odbijen.
9. **Tajnica**: Sanja istupi iz kluba. **Treba:** Sanja više ne može glasati, a na zamrznutom popisu ostaje. **Ante**: suzdržan za
   odbor, Za izvješće.
10. **Treba (tajnost):** nigdje nema veze osobe i tajnog odabira — nema imenovanih odgovora, kutija nema stupac osobe ni vrijeme,
    zapisi glasanja kažu tko je glasao, nikad što.
11. Nakon kraja glas se ne prima. **Predsjednica** › glasanje 2/<godina>. **Treba:** glasalo 3 od <n> s pravom glasa; kvorum i
    većina po zamrznutim pravilima, obje osnove (od onih koji su glasali, od svih s pravom); Petra 2, Tomo 1, Stipe 0; tko je glasao
    (imena, bez odabira); Tomova potvrda na popisu prebrojanih (i u njegovoj aplikaciji, „glas predan”).
12. **Predsjednica** › **Provjeri lanac zapisa**: „Lanac je cijel”. `node api/bin/CheckVoteChain.js <id>`: čisto; promijenjen red u
    kutiji (protiv u za) — skripta ga nađe (zatvaranje se više ne slaže s kutijom); vraćen — opet čisto.
13. **Predsjednica** › **Upiši u knjigu odluka** (blagajnik ne može): odluka sa sljedećim brojem godine, s otiskom zadnjeg zapisa
    glasanja; drugi upis odbijen.

### R34 · Sjednica skupštine: prisutnost, glasanje u dvorani, punomoć, zapisnik (§4.27)
1. **Tajnica**, konzola › Članovi: još dvije odrasle članice – **Vesna** (vlastiti račun, kodom poveže svoj zapis) i **Dragica**
   (bez mobitela i bez računa).
2. **Predsjednica**, Statut › nova verzija: skupština smije zasjedati **i na daljinu (čl. 22)**, punomoći **najviše jedna po osobi
   (čl. 24)**, neriješeno = **ponovljeno glasanje (čl. 23)**, bez kvoruma **čeka 30 minuta, zatim trećina (čl. 19)**. Na daljinu
   bez članka se ne sprema. **Tajnica** › Potvrdi.
3. **Predsjednica** › Glasanja › **Sazovi sjednicu** › Pregled. **Treba:** na daljinu i punomoći po statutu, neriješeno ponovljeno,
   čekanje, rok 8 dana. Dnevni red: 1. izvješće predsjednice (bez glasanja), 2. **financijsko izvješće** (za / protiv / suzdržan),
   3. **izbor predsjednika** (tajno, Petra ili Stipe, osoba ovlaštena za zastupanje), 4. **izmjena statuta, čl. 12**. Početak za 3
   dana: odbijeno (rok); na daljinu bez poveznice: odbijeno; izbor 3 mjesta s dvoje kandidata: odbijeno. Početak za 9 dana, redovna
   skupština, s poveznicom › **Sazovi**: sjednica **3/<godina>**, popis zamrznut, pozivnice Tomi i Vesni (baka kao pratnja ne).
4. **Tomo**, aplikacija › Glasanja: redak „sjednica”; na stranici najprije „Glasanje na sjednici: odluku donosi skupština …”,
   dnevni red s četiri točke. **Pridruži se na daljinu** prije otvaranja: odbijeno (sjednica još nije otvorena).
5. **Predsjednica** › **Predsjedatelj, zapisničar i ovjerovitelji**: Tomo dvaput (predsjedatelj i ovjerovitelj) – odbijeno (četiri
   različite osobe); Tomo ih sam ne može imenovati. Predsjedatelj **Tomo**, zapisničar **Stipe**, ovjerovitelji **Ante** i gost
   „Gost Ovjerovitelj” › Spremi.
6. *(Proba pomiče početak sjednice na sada.)* Prije početka se ne otvara; **blagajnik** je ne može otvoriti (nije za stolom);
   **Tomo** (predsjedatelj) › **Otvori sjednicu**: otisak dnevnog reda.
7. **Prisutni**: Stipe pokaže **Člansku iskaznicu** na mobitelu – kod upisan u konzolu (istekli ili tuđi kod odbijen); Tomo ručno;
   ostali s pravom glasa u dvorani **na papiru** (Dragica i ostali bez aplikacije); **Ante** se iz aplikacije pridruži **na
   daljinu**.
8. **Punomoć**: Vesna (nije došla) → Stipe; bez potpisanog papira odbijeno; s PDF-om upisana; druga punomoć za Vesnu odbijena.
   **Treba:** kvorum uživo – svih <n> s pravom glasa: u dvorani, jedan na daljinu, Vesna po punomoći; kvorum postoji.
9. **Tomo** › točka 2 › **Otvori glasanje** (3 minute) – o izvješću (točka 1) se ne glasa; blagajnik ne otvara; dok je jedno
   otvoreno, drugo se ne otvara. **Treba:** obavijest dobiju Tomo, Stipe i Ante, Vesna ne (zastupana je); u Stipinoj aplikaciji dva
   glasa za predati (svoj i Vesnin).
10. **Glasaj** na mobitelima: Tomo, Ante (na daljinu), Stipe za sebe i za Vesnu (protiv). Vesna sa svog mobitela ne može (zastupana);
    drugi glas za nju odbijen. **Papir**: tajnica upiše prvi listić – čeka drugi unos; ista osoba ponovno – odbijeno; zapisničar
    pročita drugačije – odbijeno; predsjedatelj upiše isto – glas se broji; ostali listići isto, po dvoje. Blagajnik ne upisuje.
    **Papir je gotov**. **Treba:** točka 2 usvojena (svi za osim Vesninog protiv).
11. **Točka 3, tajno**: s mobitela Petra 2, Stipe 2, a papir **samo kao zbroj**: listić po listić odbijeno;
    pogrešan zbroj odbijen; zbroj unese jedna osoba, druga isti potvrdi. **Treba:** u bazi nema imenovanih odgovora; **neriješeno** →
    po statutu **Ponovi glasanje o izjednačenima** (Petra, Stipe; drugi kandidat odbijen): glasanje 2, svi za Petru – izabrana.
12. **Vesna**, aplikacija › sjednica › Punomoći › **Povuci punomoć** (tuđa punomoć se ne može povući) → „Punomoć je povučena.”, pa
    **Pridruži se na daljinu**. **Treba:** na daljinu dvoje, po punomoći nitko.
13. **Točka 4** (izmjena statuta): Vesna glasa sama; završiti sjednicu dok je glasanje otvoreno – odbijeno; papir, Papir je gotov.
    **Treba:** usvojeno.
14. Zapisnik prije kraja – odbijen. **Tomo** › **Završi sjednicu**. **Stipe** (zapisničar) › **Zapisnik**: nacrt aplikacije
    (ZAPISNIK, mjesto, na daljinu, predsjedatelj, zapisničar, ovjerovitelji, prisutni, točke s rezultatima); dopiše „Primjedbi na
    zapisnik nije bilo.” › **Spremi zapisnik** › **Zapisnik (PDF)**: spremljeni tekst i „Prilog: popis prisutnih”, bez NACRT.
15. Zaključati bez skena – odbijeno. **Stipe** › **Priloži sken** potpisanog zapisnika; Stipe ga ne zaključava (samo predsjednica ili
    tajnica). **Predsjednica** › **Zaključaj zapisnik**. **Treba:** popis **Što se predaje uredu koji vodi registar udruga** –
    zapisnik redovne skupštine (bez roka), promjena statuta i osoba ovlaštenih za zastupanje (rok 60 dana, čl. 27 Zakona o
    udrugama); zapisnik se više ne mijenja. **Označi kao predano** (današnji dan).
16. `node api/bin/CheckVoteChain.js` za sjednicu i sva četiri glasanja: čisto. Tomova aplikacija: sjednica „završeno”.
17. **Druga sjednica** (izvanredna, jedna točka o članarini; *proba pomiče početak na sada*): otvorena, a prisutnih premalo –
    glasanje odbijeno (nema kvoruma). **Čekaj sniženi kvorum** (drugi put odbijeno); *(proba pomiče čekanje 31 minutu unatrag)* i
    trećine još nema – glasanje odbijeno. **Odgodi sjednicu** s razlogom; u Tominoj aplikaciji „odgođeno”. **Sazovi ponovljenu
    sjednicu** – za završenu sjednicu odbijeno, za odgođenu sazvana (ponovljena od nje).

### R35 · Volonteri: akcija, dob, privola, ugovor, sati, troškovi, potvrda, izvješće (§4.28)
1. **Trener**, konzola: Volonteri nisu njegovi (samo uprava). **Tajnica**, konzola › **Volonteri › Nova akcija**: „Čišćenje
   tribina”, od prije 3 dana do za 10 dana, 09:00–13:00, potrebno 5 osoba, voditelj **Toni**, fizička usluga › **Stvori akciju**. Druga
   akcija „Pomoć na treninzima U9”: **dugotrajno** i **s djecom**, 17:00–18:30, bez voditelja (vodi uprava).
2. **Tajnica** upiše **Maria** (16), Lukina brata, s maminim kontaktom; **mama** ga poveže kodom iz pisma.
3. **Mama**, aplikacija › ☰ › Više › **Volontiranje**: obje akcije; za Maria najprije **Privola za volontiranje** (tekst za
   pročitati). Baka (pratnja) nikoga ne može prijaviti osim sebe.
4. **Mama** › Čišćenje tribina › **Prijavi se** › Za koga? Mario – bez privole odbijeno (čl. 12(1)); **Pristajem** › prijavljen.
   **Treba:** Toni dobije obavijest o prijavi. Luka (mlađi od 15) ni s privolom: samo odgoj za volontiranje (čl. 13(1)).
5. **Mama** za sebe na akciju s djecom: aplikacija pita datum rođenja i spol (klub ih ne zna), pa **Da, želim pisani ugovor**.
6. **Blagajnik** ne prihvaća ljude. **Toni**, aplikacija › akcija › Mario › **Prihvati**; na njegovoj stranici samo imena, bez
   datuma rođenja, privole i provjere. **Tajnica** › mama › Prihvati: **odbijeno** (rad s djecom traži uredno posebno uvjerenje,
   jedna neutralna rečenica). **Predsjednica** upiše maminu provjeru (lozinka), pa tajnica prihvati.
7. **Ugovor**: kod mame razlozi „dugotrajno, s djecom, volonter ga je zatražio” (čl. 26(3)); **Preuzmi ugovor (PDF)** – UGOVOR O
   VOLONTIRANJU s klubom i akcijom; **Učitaj potpisani ugovor** › Spremi: sken uz volonterku (otisak i dan).
8. **Sati**: Toni za dan koji tek dolazi – odbijeno; za danas 09:00–12:00 › mama dobije obavijest › **Točno**. Potvrđeni sati se
   više ne mijenjaju. Tajnica mami upiše 17:00–18:30 › mama **Nije točno** („Ostala sam do 19 sati …”) › tajnica ispravi na
   17:00–19:00 › mama **Točno**.
9. **Trošak**: mamina karta za autobus 12,00 € – tajnica ne isplaćuje; **blagajnik** › Volonteri › mama › **Isplati trošak iz
   blagajne**: prijevoz, 12,00, broj karte › isplatnica, vrsta „Naknada troškova volontera”, nikad nagrada.
10. **Mama** › **Trebam potvrdu** (drugi put odbijeno); **tajnica** › Zahtjevi za potvrdu › **Izdaj potvrdu**: 2 sata › mama › **Potvrda (PDF)**: POTVRDA O
    VOLONTIRANJU; tata je ne može otvoriti.
11. **Tajnica** › Volonteri › **Godišnje izvješće** <godina>: 2 osobe (M 1, Ž 1; 15–17 i 31–45), 1 dugotrajno, 5 sati, 1 potvrda,
    prijevoz 12,00; **CSV** za prepisivanje. Trener ga ne otvara. *(Proba pokreće dnevni korak „volunteers” kao 1. ožujka sljedeće
    godine.)* **Treba:** tajnica dobije podsjetnik na izvješće do 31. ožujka, jednom; aplikacija izvješće ne šalje.

### R36 · Pretplata kluba: besplatno razdoblje, uplata, kašnjenje (§4.29)
**Samo naš administrator, i samo na probnoj bazi:** uvodno razdoblje isključuje se za sve klubove odjednom. S upravom pilot-kluba prođite samo korak 1.
1. **Predsjednik** i **blagajnik**, konzola kluba › **Paket kluba**. **Treba:** „besplatno”, do kojeg dana, i popis što je u kojem dijelu;
   ništa nije samo za čitanje; „Uplatnica još nije dostupna”. **Tajnik** i **trener**: te stranice nemaju, a roditelj u aplikaciji ne vidi ništa o tome.
2. **Naš administrator**, konzola › **Pretplate**. **Treba:** NK Proba je „besplatno” od aktivacije (R7) još 60 dana, „Uvodno razdoblje je uključeno”.
   **Cijene i postavke** › **Naplata počinje** na raniji dan (traži lozinku).
3. Klub › **Dogovor s klubom**: paket Uprava, „Besplatno do” za 10 dana. **Treba:** „uskoro istječe”, idući iznos 19,00 € (do 100 članova).
   Pilot bez datuma se ne sprema.
4. „Besplatno do” prije 20 dana. **Treba:** „kasni”; **Za račune** ima to razdoblje i **Preuzmi CSV** s OIB-om kluba. Blagajnik i dalje upisuje
   u Blagajnu, a nikome ne stiže e-pošta: uvodno razdoblje je uključeno.
5. **Kraj uvodnog razdoblja**: isključivanje se odbija jer klub nije obaviješten. Zapiše se da mu je javljeno prije 31 dan na sastanku → isključi se.
6. **Blagajnik**: novi unos u Blagajnu se odbija („samo za čitanje”), a stanje i Blagajnička knjiga (PDF) rade. **Tajnik**: nema novog liječničkog
   datuma, ali **popis članova se izvozi** i novi član se upiše. Predsjednik vidi posebna uvjerenja, trener i dalje ne.
7. Dnevni korak šalje jednu poruku predsjedniku i blagajniku nakon isteka, samo jednom; na mobitel ne stiže ništa.
8. Naš IBAN upisan u postavke: blagajnik na Paketu kluba ima uplatnicu od 19,00 € s barkodom i PDF.
9. **Upiši uplatu**: isti čas blagajnik opet upisuje. Drugi dodir ne upisuje drugu uplatu. **Poništi** traži razlog, i klub opet „kasni”; upiše se prava uplata.
10. **Uključi uvodno razdoblje** i vrati postavke kako su bile.

### R37 · Na kraju
1. **Trener** (Toni), aplikacija u načinu „Klub”, i dalje prijavljen od R5. **Predsjednik**, konzola › Uloge: **Ukloni ulogu**
   uz trenera. **Treba:** trenerova aplikacija **odmah** više ne otvara klub (vraća se u „Moje”), bez odjave i bez ponovne
   prijave; trener ostaje prijavljen.
2. Nitko izvan uprave nije ništa dobio dok je klub bio u pripremi.
3. Zapišite što je bilo nejasno ili drukčije, s brojem koraka.

---

## The last run

The automated run's results, written by `RECORD=1 bash api/bin/rehearsal.sh` (between the two markers; do not edit
by hand). A failed step is fixed in the code or listed in `docs/GO-LIVE.md` with its reason.

<!-- REHEARSAL-RESULTS:START -->
Last run: **2026-12-28 11:25** (Zagreb), version 0.0.2, DB version 34, a fresh naTerenu_code with the demo seed, 1395 s: **745 passed, 0 failed**.

| Step | Result | What was checked |
|---|---|---|
| **R0** | | **Prije početka: baza, API, provjera zdravlja** |
| R0.1 | ok | GET /check answers: the database answers; the jobs worker is off here (JOBS=0), so ok is false |
| R0.2 | ok | GET /check/health is 503 with the timer off -- the uptime check would mail |
| R0.3 | ok | GET /health (public, no token): ok, the code profile, version 0.0.2 (read from package.json at runtime), the database up at DB version 34 -- those six fields and no one's name or address |
| R0.4 | ok | the API's documentation (Swagger, open on the laptop only) names the same version, 0.0.2 |
| R0.5 | ok | a fresh naTerenu_code at DB version 34, the demo seed loaded |
| R0.6 | ok | the time-zone tables answer (event times are Zagreb's wall clock) |
| R0.7 | ok | our admin signs in (the demo seed's account) |
| R0.8 | ok | our admin turns maintenance ON (behind the password) |
| R0.9 | ok | in maintenance GET /health still answers, with no token: ok, the database up |
| R0.10 | ok | ... while an ordinary route is refused with 503 |
| R0.11 | ok | maintenance OFF again (no password needed to reopen) |
| R0.12 | ok | a daily step run by hand finishes (s3-sweep) |
| R0.13 | ok | GET /check now names the last finished daily step and when |
| R0.14 | ok | the live socket lets a signed-in session in (auth: { token }, as the apps send it) |
| R0.15 | ok | ... and refuses the same token in the URL (?token=: Apache would log it) |
| R0.16 | ok | ... and a socket with no token |
| R0.17 | ok | a second session of our admin signs out |
| R0.18 | ok | the signed-out session's token is refused by the socket too |
| R0.19 | ok | the phone app's sign-in (AppName naterenu: a phone and the app in a browser) lasts 30 days |
| R0.20 | ok | the console's (srv) keeps its hours: 4 in this code profile (8 on dev / prod), and it is not renewed |
| R0.21 | ok | a renewal (the app renews at every open) gives the phone 30 more days, the same session |
| **R1** | | **Zahtjev kluba i odobrenje (PLAN §3.1 koraci 1 i 3)** |
| R1.1 | ok | Petra makes an account and verifies her e-mail (the link from the log) |
| R1.2 | ok | the lookup by OIB finds the club in our copy of the RNO register: name, RNO number, address, legal form |
| R1.3 | ok | Koji sport?: the list (Nogomet a team sport, Tenis a racket sport with its six features, Ostalo last) |
| R1.4 | ok | she asks for the club as its president, with the tax profile and its sport (Nogomet) |
| R1.5 | ok | and sees her request waiting |
| R1.6 | ok | our admin sees what was typed beside the register's row, and the sport asked for |
| R1.7 | ok | approval without the signed DPA is refused (117024) |
| R1.8 | ok | the signed DPA's PDF is on the contract record |
| R1.9 | ok | with the DPA, the approval still needs our admin's password again (the step-up, 46901) |
| R1.10 | ok | approved: the club is in SETUP, Petra is its president, its Nogomet section made with the default 12 months |
| R1.11 | ok | Petra's clubs: NK Proba, president, setup |
| **R2** | | **Porezni profil (§3.1 korak 2)** |
| R2.1 | ok | the plain case: an udruga outside VAT, single-entry -- the books offered, no fiscal notice |
| R2.2 | ok | double-entry: the books are not offered |
| R2.3 | ok | in VAT: every money screen carries the fiscal notice |
| R2.4 | ok | back to the plain case (the pilot's, question 14) |
| **R3** | | **Podaci kluba, račun, sportovi, tereni (§3.1 korak 4)** |
| R3.1 | ok | the name exactly as the bank has it, the Registar udruga number, the activity code, the contact |
| R3.2 | ok | the IBAN needs the password again (the step-up, 46901) |
| R3.3 | ok | with it: the default account (the slips' IBAN), opening 1.000,00 on 1 January |
| R3.4 | ok | the sport from the request is the club's section (Nogomet, a team sport: the Pravilnik's class IIC, 12 months) |
| R3.5 | ok | a football club is offered the team's matches only (Postavke kluba › Moduli: Utakmice, task 79), no racket module |
| R3.6 | ok | one active section per sport (117028) |
| R3.7 | ok | a module its sports do not offer cannot be switched (118036) |
| R3.8 | ok | the sport with its medical class: 12 months (editable, 1 to 24) |
| R3.9 | ok | a field |
| R3.10 | ok | and a hall |
| **R4** | | **Uprava: tajnica, blagajnik, osoba za zaštitu djece (§3.1 korak 5)** |
| R4.1 | ok | the secretary's role (OIBs, medical certificates) needs the president's password again (46901) |
| R4.2 | ok | with it, the president invites the secretary by e-mail |
| R4.3 | ok | the invitation's link is in the mail (logged only) |
| R4.4 | ok | Tanja sets a password on the link: the role attaches (the link proves the address) |
| R4.5 | ok | the treasurer's role (the money) needs it too (46901) |
| R4.6 | ok | the treasurer has his role |
| R4.7 | ok | naming the safeguarding contact (the reports, the kept copies) needs the password (46901) |
| R4.8 | ok | with it, the secretary is named the safeguarding contact |
| R4.9 | ok | the checklist: club data and the board are green |
| **R5** | | **Sezona, grupe, treneri (§3.1 korak 6, §4.1 korak 1)** |
| R5.1 | ok | the season 2026/27 (current) |
| R5.2 | ok | three groups with their age limits and the field: U9, U11, U13 |
| R5.3 | ok | the secretary invites a coach for U11 and U13 -- no password: a coach's role opens no money and no certificates |
| R5.4 | ok | the coach sees his groups: U11 and U13 |
| **R6** | | **Uvoz članova iz Excela (§3.1 korak 7, §4.1 korak 3)** |
| R6.1 | ok | the secretary uploads the club's Excel: the columns are guessed from the Croatian headers |
| R6.2 | ok | the dry run: 24 rows = 19 new, 2 duplicates, 3 wrong (a bad OIB, an impossible date, a group the club does not have) |
| R6.3 | ok | the dry run wrote no member |
| R6.4 | ok | apply: one transaction |
| R6.5 | ok | 19 members in, numbered 1-19, their OIBs encrypted |
| R6.6 | ok | nothing was sent by the import |
| R6.7 | ok | the same file again: nothing new |
| R6.8 | ok | Luka Proba typed in (U11) with his mother's and father's contacts: member no. 20 |
| R6.9 | ok | Filip Kodić, whose father has no e-mail at the club (a letter with a code) |
| R6.10 | ok | the coach's roster: his group, no OIB, no address |
| R6.11 | ok | the statutory members list (čl. 12) as a PDF for a day |
| **R7** | | **Prije nego što roditelji išta dobiju, pa aktivacija (§3.1 koraci 10 i 11)** |
| R7.1 | ok | the invitation batch in setup: Luka's mother and father queued (Filip's father has no e-mail: skipped), PREPARED |
| R7.2 | ok | the worker sends nothing while the club is in setup: both wait, no token |
| R7.3 | ok | the board sees what the parents will get: the mail and the letter |
| R7.4 | ok | and a sample slip (a made-up Luka H., the club's real IBAN) |
| R7.5 | ok | every ● line is green: it may go active |
| R7.6 | ok | in setup nothing went to a parent: no invitation, slip or reminder mail |
| R7.7 | ok | the president goes active |
| **R8** | | **Pozivnice i kodovi: mama, tata, baka na jednom djetetu (§3.2)** |
| R8.1 | ok | active: the two queued invitations go out by themselves (mails, logged only) |
| R8.2 | ok | the mother's link (the site's page): 'NK Proba vas je povezao s članom Luka P.', no account yet |
| R8.3 | ok | Marta sets a password on the link: the claim attaches (the link proves the address) |
| R8.4 | ok | the mother sees Luka in NK Proba, level full |
| R8.5 | ok | the father already has an account: the app shows 'NK Proba: Luka P.' (an alert, nothing attaches unasked) |
| R8.6 | ok | he confirms: a second guardian of the same child |
| R8.7 | ok | the mother invites the grandmother: pratnja (helper) |
| R8.8 | ok | the grandmother accepts |
| R8.9 | ok | Luka's adults: mother, father (full), grandmother (helper) -- names and relations, never a contact |
| R8.10 | ok | the letter for Filip's father: a PDF with his code and its QR |
| R8.11 | ok | the father types the code: the child's name and date of birth, to check |
| R8.12 | ok | he confirms: the code claims the child |
| R8.13 | ok | a second use is refused: the code is dead (117548) |
| R8.14 | ok | the grandmother sees only what a helper may (name, club, groups) |
| **R9** | | **Upisnica kluba i privole (§3.3)** |
| R9.1 | ok | the secretary opens the sign-up form: one question, two consents asked, U9 and U11 take new members |
| R9.2 | ok | the club's public page (no account): its name, sports, the groups that take new members -- never a member |
| R9.3 | ok | the form opens without an account; its consent texts are marked as drafts |
| R9.4 | ok | a mother sends the form for her daughter (U9), photos inside the club yes, social media no |
| R9.5 | ok | the treasurer does not decide (117002) |
| R9.6 | ok | the secretary approves into U9: the next member number, already claimed |
| R9.7 | ok | the consents are rows (append-only) with the text's version and who signed |
| R9.8 | ok | ☰ Privole: she revokes the photos -- a new row, nothing edited |
| R9.9 | ok | five rows now, the newest says no |
| **R10** | | **Članarina, obračun, uplatnice (§4.3, §4.4)** |
| R10.1 | ok | the secretary does not make fee plans (117002) |
| R10.2 | ok | the treasurer: Trenarina U9/U11, 35,00 monthly, due on day 25 of the month, income type training |
| R10.3 | ok | a 20 % sibling discount for Filip |
| R10.4 | ok | the charge run's draft for this month |
| R10.5 | ok | the draft lists U11 with Filip's discount (28,00) |
| R10.6 | ok | issued: the charges are owed and their slips are made |
| R10.7 | ok | Luka's reference: HR01 20-202612-19 (member-period-plan + MOD11INI) |
| R10.8 | ok | THE SLIPS' MAIL: one per payer and child -- the mother and the father (every guardian pays unless one is named), never the grandmother |
| R10.9 | ok | "Plati": the amount, the IBAN, HR01 and the reference, the barcode |
| R10.10 | ok | the grandmother (not a payer) gets no slip (117302) |
| R10.11 | ok | the slip by link (/u/<token>) opens with no account |
| R10.12 | ok | the HUB-3A slip as a PDF |
| R10.13 | ok | its PDF417 read back by macOS's own reader: HRVHUB30 ... HR01 20-202612-19 |
| **R11** | | **Bankovni izvadak: uvoz i uparivanje (§4.5)** |
| R11.1 | ok | the camt.053 imported: 4 lines, LUKA'S AND FILIP'S FEES MATCHED WITH NO CLICK, a grant unmatched, an outgoing line; the balances add up |
| R11.2 | ok | Luka's and Filip's charges are paid |
| R11.3 | ok | the mother sees "Plaćeno" at once |
| R11.4 | ok | the slip's link now says paid (and shows no barcode) |
| R11.5 | ok | the same file again adds nothing |
| R11.6 | ok | the grant: not a fee -- a treasury income of type grant |
| **R12** | | **Gotovina: blagajnik naplaćuje (§4.5 korak 5)** |
| R12.1 | ok | the secretary does not take cash (117002) |
| R12.2 | ok | the treasurer records cash: the payment, the confirmation's number of the year |
| R12.3 | ok | the confirmation of payment as a PDF ("NACRT", not an invoice) |
| R12.4 | ok | and its cash entry has an uplatnica number |
| **R13** | | **Opomene i njihova zaustavljanja (§4.6)** |
| R13.1 | ok | the preview 10 days on: the 'after' step is due for the open charges; the steps are the plan's defaults |
| R13.2 | ok | a pause for one member (a reason only the board sees) |
| R13.3 | ok | the preview: that member PAUSED |
| R13.4 | ok | 12 days on the last statement import is too old: EVERY ROW STOPPED, srv asks to import first |
| R13.5 | ok | the daily step 'dunning' as of +10 days runs |
| R13.6 | ok | it queued the 'after' reminder of Ana's open fee to her mother; nothing for the paused member |
| R13.7 | ok | the step again the same day adds nothing (once per step) |
| R13.8 | ok | THE REMINDER GOES TO THE PAYERS ONLY: Ana's mother by mail (with the slip); never a child, never the grandmother |
| R13.9 | ok | the secretary's debtors: names only (owes / doesn't) |
| R13.10 | ok | the coach's: the icon only, never an amount |
| **R14** | | **Tjedan treninga: raspored, dolazim / ne dolazim, prisutnost (§4.7, §4.8)** |
| R14.1 | ok | the coach makes U11's weekly series: Monday, Wednesday, Friday 17:00 (Zagreb's clock), RSVP on |
| R14.2 | ok | the mother's Raspored: Luka's trainings this week (one row per occurrence and child) |
| R14.3 | ok | the mother: "Dolazim" for the next training |
| R14.4 | ok | the grandmother (pratnja) may answer RSVP too: "Ne dolazim" with a reason |
| R14.5 | ok | another child's parent may not answer for Luka (117712) |
| R14.6 | ok | the coach's list for that day: Luka not coming, with the reason |
| R14.7 | ok | cancel with one tap: "Trening otkazan: teren pod vodom" |
| R14.8 | ok | the group's adults are told at once (the mother's alert) |
| R14.9 | ok | attendance in two taps: "Svi prisutni", then Filip absent |
| R14.10 | ok | the same taps sent twice (a phone's offline queue) change nothing |
| R14.11 | ok | the mother sees Luka's attendance (her own child only) |
| R14.12 | ok | not another child's (117501) |
| **R15** | | **Svlačionica: pravila zaštite djece (§4.9)** |
| R15.1 | ok | U11's group conversation was made by the roster rule |
| R15.2 | ok | its members: the coach, the mother and the father -- NOT the grandmother (pratnja has no chat) |
| R15.3 | ok | the coach writes to U11 |
| R15.4 | ok | the text is stored ENCRYPTED (no plain text in the database) |
| R15.5 | ok | the mother reads it, opened |
| R15.6 | ok | the grandmother has no chat (117809) |
| R15.7 | ok | parent ↔ parent only when the club allows it (117807) |
| R15.8 | ok | staff ↔ a parent: allowed |
| R15.9 | ok | "Poruka igraču i roditeljima": a minor is never alone with an adult -- his guardians are in it |
| R15.10 | ok | the three-way holds the coach and both guardians |
| R15.11 | ok | our admin reads no conversation (no back door) |
| R15.12 | ok | a parent reports a message: it goes to the safeguarding contact |
| R15.13 | ok | the safeguarding contact (the secretary) sees the report |
| R15.14 | ok | the coach deletes it for everyone |
| R15.15 | ok | with a minor in the conversation, a copy is kept for 90 days for the safeguarding contact |
| R15.16 | ok | our admin sees counts only |
| **R16** | | **Obavijest (§4.10)** |
| R16.1 | ok | the secretary to U11's parents, important |
| R16.2 | ok | the mail went to U11's adults (the grandmother as pratnja too), not to U9's mother |
| R16.3 | ok | the mother opens it |
| R16.4 | ok | "seen by": the mother, by name -- never a contact |
| **R17** | | **Liječnički pregledi i zapis uvida (§4.11, §5.8)** |
| R17.1 | ok | the secretary records Luka's exam: only the date and the consent tick |
| R17.2 | ok | the coach's roster: the 🩺 status (Luka's runs out within 30 days) |
| R17.3 | ok | the treasurer sees no health data |
| R17.4 | ok | the grandmother neither (117872) |
| R17.5 | ok | the mother sees her own child's dates |
| R17.6 | ok | every staff look is in the sensitive-data log (the coach's roster, the secretary's entry) |
| R17.7 | ok | "Tko je gledao": the mother sees who looked at Luka's data |
| R17.8 | ok | the president reads the club's log |
| R17.9 | ok | nobody else (117878) |
| **R18** | | **Registar trenera, upozorenja, posebno uvjerenje i zabrana (§4.12, §4.13)** |
| R18.1 | ok | the secretary enters Toni's profile: level 1, in the register |
| R18.2 | ok | the warnings: a level 1 coach alone with under-16s; no criminal-record check -- they block nothing |
| R18.3 | ok | the criminal-record check needs the step-up (46901) |
| R18.4 | ok | the president records it: dates and "uredno" only |
| R18.5 | ok | the secretary does not see it while the president's switch is off (117891) |
| R18.6 | ok | a pending case for Iva: "ne smije raditi s djecom" |
| R18.7 | ok | IN THE SAME CALL she is out of U9 and its conversation |
| R18.8 | ok | nobody puts her back (117895) |
| R18.9 | ok | the case closed: the president lifts the ban (the groups are given back by hand) |
| R18.10 | ok | every look and change of criminal-record data is in the log |
| **R19** | | **Blagajna i obje knjige (§4.14)** |
| R19.1 | ok | Blagajna: the cash box and the bank account |
| R19.2 | ok | the cash box opens with 200,00 on 1 January |
| R19.3 | ok | a bill paid in cash: an isplatnica with the next number |
| R19.4 | ok | the isplatnica as a PDF |
| R19.5 | ok | the fees paid have their entries: the bank's (Luka, Filip), the cash payment's, the grant |
| R19.6 | ok | the statement's outgoing line was a SUGGESTED expense: the treasurer gives it its type |
| R19.7 | ok | the books' preview: both books' sums and the checks; the columns NOT confirmed by the accountant (Nacrt) |
| R19.8 | ok | knjiga blagajne as a PDF, "NACRT" until the accountant confirms the columns |
| R19.9 | ok | knjiga primitaka i izdataka as Excel |
| R19.10 | ok | the secretary gets no book (403) |
| **R20** | | **Anketa i odluka (§4.15)** |
| R20.1 | ok | the secretary asks the club a poll (one recipient per account; pratnja left out) |
| R20.2 | ok | every poll says: "Anketa: savjetodavno, nije odluka kluba" |
| R20.3 | ok | the mother answers -- once, as herself |
| R20.4 | ok | a second answer is refused (117969) |
| R20.5 | ok | the grandmother (pratnja) is not asked |
| R20.6 | ok | the president enters a decision: number 1/2026 of the register |
| R20.7 | ok | a decision is never edited (117979) |
| R20.8 | ok | members read the published decisions (☰ › Odluke) |
| **R21** | | **Obveze (§4.16)** |
| R21.1 | ok | Obveze filled from the club's data and the calendar of the law |
| R21.2 | ok | the president's list: missing medical certificates, members without an OIB or a birth date, Iva's missing criminal-record check, the annual report |
| R21.3 | ok | the secretary's has no criminal-record line |
| R21.4 | ok | the mother's Početna in ONE call: Luka (full), his trainings, his certificate running out |
| R21.5 | ok | the grandmother's: the trainings only -- no fees, no health, no polls |
| **R22** | | **Prava na podatke: izvoz i brisanje korisnika (GDPR čl. 15, 17, 20)** |
| R22.1 | ok | the father's own export |
| R22.2 | ok | he asks for his account to be deleted |
| R22.3 | ok | until the erase his socket still connects |
| R22.4 | ok | our admin exports it first (the step-up) |
| R22.5 | ok | and erases it (typed address, the step-up) |
| R22.6 | ok | the erased account's token is refused by the socket |
| R22.7 | ok | Luka keeps his mother and grandmother; the father's link is gone |
| R22.8 | ok | the club's statutory record of Luka is unchanged |
| **R23** | | **Izvoz kluba (PLAN §3.1 'Kad klub odlazi')** |
| R23.1 | ok | a coach may not export the club (403) |
| R23.2 | ok | the president asks for the club's export |
| R23.3 | ok | the jobs worker built the ZIP |
| R23.4 | ok | the ZIP opens |
| R23.5 | ok | CSV, Excel and PDF: the members list, charges and payments, attendance, the treasury, both books, the register of decisions, a README |
| R23.6 | ok | the members' CSV holds the club's records |
| R23.7 | ok | no chat text, no health or criminal-record data unless the president asks |
| **R24** | | **Tereni i rezervacije (§4.18)** |
| R24.1 | ok | a football club has no Tereni (118036: no racket sport) |
| R24.2 | ok | the president adds Tenis (a racket sport) as a section |
| R24.3 | ok | the mother's clubs now carry Rezervacije switched on (the app's Rezerviraj teren row) |
| R24.4 | ok | Tereni: a clay court with lights, for the tennis section, bookable |
| R24.5 | ok | the secretary sets the winter hours for every court: 07:00-22:00 every day |
| R24.6 | ok | the rules: an hour's slot, 1-2 hours, 14 days ahead, 2 open bookings, cancel up to 48 h before, members see no names |
| R24.7 | ok | Rezerviraj teren: tomorrow Teren 1 is open 07:00-22:00, and the mother may book for Luka |
| R24.8 | ok | the mother books Teren 1 tomorrow 18-19 for Luka, with a guest by name |
| R24.9 | ok | the same hour is refused to Filip's father (118058: never two bookings at one time) |
| R24.10 | ok | the grandmother (pratnja) cannot book for Luka (118062) |
| R24.11 | ok | Filip's father sees the hour as taken, with no name (zauzeto) |
| R24.12 | ok | the board sees whose it is |
| R24.13 | ok | the booking is in the mother's Raspored, beside the trainings |
| R24.14 | ok | Otkaži rezervaciju: a booking in three days, more than 48 h away, is cancelled by the mother |
| R24.15 | ok | one tomorrow is inside the 48 h: no longer hers to cancel (118066; the page shows the club's contact) |
| R24.16 | ok | the coach's training on Teren 1 tomorrow 18:00 is saved, and the clash warning names Luka's booking |
| R24.17 | ok | the secretary cancels it from the warning, with a reason |
| R24.18 | ok | the mother gets the alert (booking_cancelled, pushed) |
| R24.19 | ok | the booking's page: cancelled, with the club's reason |
| R24.20 | ok | the hour is the training's now: a club event blocks the court by itself (118059) |
| R24.21 | ok | the president blocks Teren 1 in three days 07-10 (maintenance) |
| R24.22 | ok | a booking under the block is refused (118060) |
| **R25** | | **Cijene terena na računu člana (§4.18 koraci 11-16)** |
| R25.1 | ok | Tereni: with a racket section the prices are on, and the treasurer may set them |
| R25.2 | ok | the secretary does not set prices (117002: the money is the president's and the treasurer's) |
| R25.3 | ok | Cijene: in the day members free, guests 12 EUR an hour |
| R25.4 | ok | after 18:00 members 8 EUR an hour, guests 12 EUR |
| R25.5 | ok | a rule over another is refused, naming it (118078: Dan) |
| R25.6 | ok | Naplata terena: a charge per booking, due in 8 days, a late cancel the whole price |
| R25.7 | ok | the mother's day sheet carries the club's prices (the summary works the price out from them) |
| R25.8 | ok | the mother books Teren 1 in two days 19-20 for Luka with a guest: 12,00 EUR, charged at once |
| R25.9 | ok | the charge: Najam terena on Luka's account, 12,00 EUR, open, with its HR01 reference |
| R25.10 | ok | ... and its slip, like every charge |
| R25.11 | ok | Članarine i uplate: the court charge by its own name (Teren 1, <day> 19:00-20:00) |
| R25.12 | ok | the next statement imported: the court's payment MATCHED WITH NO CLICK, the balances add up |
| R25.13 | ok | the court charge is paid |
| R25.14 | ok | the booking's page: 12,00 EUR, its charge paid |
| R25.15 | ok | the payment is in Blagajna as Najam terena (the charge's income type) |
| R25.16 | ok | the secretary books tomorrow 21-22 for Luka (the board for a member): 8,00 EUR |
| R25.17 | ok | inside the 48 h the mother cannot cancel it (118066) |
| R25.18 | ok | the secretary cancels it late: the club's rule keeps the whole price |
| R25.19 | ok | ... and the charge stays on Luka's account |
| **R26** | | **Privatni sati s trenerom (§4.19)** |
| R26.1 | ok | the mother's clubs carry Privatni sati switched on (a racket section since R24) |
| R26.2 | ok | the secretary marks Toni: Daje privatne sate |
| R26.3 | ok | Toni's type: Privatni sat 60 min, 25 EUR, and a pack of 5 for 110 EUR valid 10 weeks |
| R26.4 | ok | his page: he gives lessons, and minors too (his clear check since R18) |
| R26.5 | ok | Otvori termine: Tuesdays 17-18 on Teren 1, four weeks |
| R26.6 | ok | the court is the lesson's: Filip's father cannot book Teren 1 then (118083) |
| R26.7 | ok | the grandmother (pratnja) cannot book a lesson for Luka (118103) |
| R26.8 | ok | Privatni sati › Kada?: the mother sees Tuesday 17:00 on Teren 1 for Luka |
| R26.9 | ok | Rezerviraj: Tuesday 17:00 for Luka, buying the pack of 5 -- 4 left |
| R26.10 | ok | the pack's one charge on Luka's account: training, 110,00 EUR, with its HR01 reference |
| R26.11 | ok | Toni is alerted (lesson_booked, pushed) |
| R26.12 | ok | the lesson is in the mother's Raspored |
| R26.13 | ok | ... and not in the grandmother's (a helper's never) |
| R26.14 | ok | Održan waits for the lesson to start (118099) |
| R26.15 | ok | the lesson took place: Toni marks it Održan in one tap (the pack paid: nothing more) |
| R26.16 | ok | the pack shows 4 on the mother's page |
| R26.17 | ok | Sati trenera: the president sees Toni's held lesson in the month |
| **R27** | | **Rang-lista i izazovi (§4.20)** |
| R27.1 | ok | the mother's clubs carry Rang-lista switched on (a racket section since R24) |
| R27.2 | ok | the coach does not make ladders (117002: the president or the secretary) |
| R27.3 | ok | Rang-liste: the president makes Juniori do 14 on Tenis, for U11 (3 places up, 7 days to answer, 14 to play) |
| R27.4 | ok | ... audited (ladder.add), the coach's refused try too |
| R27.5 | ok | the grandmother (pratnja) cannot put Luka on it -- she sees no ladder (118109) |
| R27.6 | ok | the mother puts Luka on it (the join page said: name, place and results are shown to the club's members): 1st |
| R27.7 | ok | Filip's father puts Filip on it: at the bottom, 2nd |
| R27.8 | ok | Filip's father sees the ladder: two names and places, no contact |
| R27.9 | ok | the grandmother does not (118109) |
| R27.10 | ok | Izazovi: Filip (2nd) challenges Luka (1st) |
| R27.11 | ok | Luka's mother and father are told (ladder_challenged), not the grandmother |
| R27.12 | ok | the grandmother cannot answer for Luka (118116) |
| R27.13 | ok | the mother: Prihvaćam, with two times -- fields, not a chat |
| R27.14 | ok | Filip's father picks the first time |
| R27.15 | ok | Rezerviraj teren: Filip's father books Teren 1 for Filip with Luka as the player (a minor, his opponent) |
| R27.16 | ok | ... the court is the challenge's |
| R27.17 | ok | Upiši rezultat: Filip's father enters 6:4 6:3, waiting 48 hours for Luka's side |
| R27.18 | ok | he cannot confirm his own entry (118120) |
| R27.19 | ok | the mother confirms: Potvrđujem |
| R27.20 | ok | Filip takes Luka's place: Filip 1st, Luka 2nd |
| R27.21 | ok | every move logged with the challenge (LadderMoves) |
| R27.22 | ok | a move by hand needs a reason (118122) |
| R27.23 | ok | the president moves Luka back to 1st by hand, with the reason |
| R27.24 | ok | ... logged with who and why, and audited (ladder.move) |
| R27.25 | ok | NO CONVERSATION WAS MADE between the two families by the challenge (PLAN §4.9 rule 1) |
| **R28** | | **Turnir kluba (§4.21)** |
| R28.1 | ok | the mother's clubs carry Turniri switched on (a racket section since R24) |
| R28.2 | ok | the coach does not make tournaments (117002: the president or the secretary) |
| R28.3 | ok | Turniri: the president makes Proljetni turnir on Tenis, one day, published |
| R28.4 | ok | ... its event Juniori do 12: born 2014 or later, a knockout, kotizacija 5,00 EUR |
| R28.5 | ok | the grandmother (pratnja) cannot enter Luka -- she sees no tournament (118130) |
| R28.6 | ok | Prijavi se: the mother enters Luka, the fee on his account |
| R28.7 | ok | the fee: 5,00 EUR on Luka's account, income type event_fee, with its slip |
| R28.8 | ok | Filip's father enters Filip |
| R28.9 | ok | the president adds a guest by name (no fee: not a member) |
| R28.10 | ok | one seed from R27's ladder: Luka (1st) |
| R28.11 | ok | the entries closed |
| R28.12 | ok | Ždrijeb: four lines, three matches |
| R28.13 | ok | the seed has the bye: Luka in the final already, Filip against the guest in the first round |
| R28.14 | ok | Raspored mečeva: the secretary puts it on Teren 1 at 10:00 |
| R28.15 | ok | the court is held: a booking then is refused (118060) |
| R28.16 | ok | Filip's father is told when (tournament_match), the grandmother of nothing |
| R28.17 | ok | the coach from the court side: Filip 6:3 6:2, confirmed at once |
| R28.18 | ok | the final is ready: Luka against Filip (the winner moved on by himself) |
| R28.19 | ok | the mother enters the final: Luka 6:4 7:5, waiting for Filip's side |
| R28.20 | ok | Filip's father confirms |
| R28.21 | ok | the event is finished, with its winner |
| R28.22 | ok | ... the winner's entry is Luka's |
| R28.23 | ok | Ždrijeb (PDF) for the notice board opens, with the names |
| R28.24 | ok | the club's public page names no player of the draw (the names are the members' only) |
| R28.25 | ok | NO CONVERSATION WAS MADE by the tournament (PLAN §4.9 rule 1) |
| **R29** | | **Obitelj: zajednička uplatnica, rate, pretplata (§4.22)** |
| R29.1 | ok | the secretary types in Mia Proba (U9) with her mother's and father's contacts |
| R29.2 | ok | ... and her brother Ivo (U11) |
| R29.3 | ok | the invitations: both parents of both children queued |
| R29.4 | ok | Marta and Ante already have accounts: each confirms both children in the app (four guardian links) |
| R29.5 | ok | the club sees one family: Mia's brothers Luka and Ivo (a common payer: the mother; the father erased in R22 is no payer of Luka's) |
| R29.6 | ok | next month's Trenarina for the three: 35,00 each, open, each with its own HR01 reference |
| R29.7 | ok | Članarine › Zajednička uplatnica: the mother's open charges of the three, in one club |
| R29.8 | ok | the grandmother (pratnja, no payer) gets nothing to put on one |
| R29.9 | ok | the father may not put Luka on his (118162: not his to pay) |
| R29.10 | ok | THE MOTHER'S ONE SLIP: 105,00, one reference, one barcode; the three charges keep their own references |
| R29.11 | ok | the family slip as a HUB-3A PDF |
| R29.12 | ok | its PDF417 read back by macOS's own reader: HRVHUB30 ... 105,00 ... HR01 0-202612-100006 |
| R29.13 | ok | the father does not see the mother's slip (118163) |
| R29.14 | ok | 80,00 on the family reference (25,00 short): SUGGESTED, not paid by itself; the balances add up |
| R29.15 | ok | THE TREASURER SEES THE SPLIT before confirming: oldest due first (Luka 35,00, Mia 35,00, Ivo 10,00), each child by name |
| R29.16 | ok | the secretary does not confirm money (117002) |
| R29.17 | ok | Prihvati: one payment group, a payment per child |
| R29.18 | ok | Luka's and Mia's paid, Ivo's partly (10,00 of 35,00) |
| R29.19 | ok | ... three payments in one group |
| R29.20 | ok | the mother's slip now SAYS SO: changed (what is left is Ivo's own slip) |
| R29.21 | ok | THE SAME FILE AGAIN adds nothing |
| R29.22 | ok | ... no payment more than the three |
| R29.23 | ok | Ivo's rest may be asked in instalments (Plaćanje na rate) |
| R29.24 | ok | the mother asks for two instalments, with a note |
| R29.25 | ok | the father's second request waits for the first (118169) |
| R29.26 | ok | the treasurer and the president are told (instalment_asked); nobody else |
| R29.27 | ok | the father does not see the mother's request (her words are hers) |
| R29.28 | ok | the mother sees hers: open |
| R29.29 | ok | the console's Rate: the request, its charge and the mother's name |
| R29.30 | ok | parts that miss the charge by a cent are refused (118168: they add up to the cent) |
| R29.31 | ok | the treasurer splits it into 17,50 + 17,50 with their days: the request approved, each part its own reference |
| R29.32 | ok | what was paid (10,00) lands on the first part; the charge itself is cancelled, the request approved, the mother told |
| R29.33 | ok | the father pays the first part's rest in cash at training |
| R29.34 | ok | the first instalment is paid, the second open |
| R29.35 | ok | REMINDERS FOLLOW THE INSTALMENTS: a week after the second part's day only it is due, never the split charge |
| R29.36 | ok | A CHARGE CANCELLED AFTER AN INSTALMENT WAS PAID: the parts go, what was paid (17,50) becomes Ivo's credit |
| R29.37 | ok | both parts cancelled, Ivo's credit 17,50 |
| R29.38 | ok | the secretary marks Ivo as left |
| R29.39 | ok | Preplate: a member who left with a credit is listed first |
| R29.40 | ok | more than the credit is refused (118174) |
| R29.41 | ok | 10,00 PAID BACK IN CASH: an isplatnica with its number, 7,50 left |
| R29.42 | ok | ... a treasury entry out of the cash box, of type refund |
| R29.43 | ok | Prebaci bratu ili sestri: Mia, and the payers who may agree (the mother, the father) |
| R29.44 | ok | only a payer of both may agree (118178: Filip's father is not) |
| R29.45 | ok | 2,50 MOVED TO MIA WITH THE MOTHER'S AGREEMENT (by phone, today) |
| R29.46 | ok | logged with who agreed, how and when, and audited; Ivo 5,00 left, Mia 2,50 |
| R29.47 | ok | the rest BY BANK: prepared -- the order's data and its barcode for the club's own banking (the app sends no money) |
| R29.48 | ok | the next statement: the outgoing 5,00 to the mother's IBAN |
| R29.49 | ok | IT PAYS THE PREPARED REFUND BY ITSELF (same amount, same IBAN), booked in Blagajna as a refund; Ivo's credit 0 |
| R29.50 | ok | Mia's next Trenarina USES HER CREDIT (2,50): 32,50 left to pay |
| R29.51 | ok | the secretary does not take cash (117002) |
| R29.52 | ok | FAMILY CASH: 70,00 for Mia and Luka in ONE entry with ONE confirmation's number; the 2,50 over is Mia's credit |
| R29.53 | ok | one uplatnica in the cash box for the group; both charges paid; Mia's credit 2,50 |
| R29.54 | ok | the confirmation mailed to whoever pays for EVERY child on it: the mother (Luka and Mia); not the father, who pays for Mia only (it names Luka) |
| R29.55 | ok | the group's confirmation as a PDF |
| R29.56 | ok | TWO PARENTS: the father sees Mia's charges paid and the family cash payment the mother sees |
| R29.57 | ok | ... and no address of the mother's anywhere in it |
| R29.58 | ok | the mother (a payer of both children) opens the group's confirmation |
| R29.59 | ok | the father pays for Mia only: Luka's half is not his to read (118183) |
| **R30** | | **Članska iskaznica i dolazak skeniranjem (§4.23)** |
| R30.1 | ok | the mother opens Članska iskaznica: Luka's card with its key (the phone makes the code itself) |
| R30.2 | ok | opened again: the same card (made once) |
| R30.3 | ok | the grandmother (pratnja) holds the same card, without the member number or the category |
| R30.4 | ok | ... and prints none (118187) |
| R30.5 | ok | another child's parent: nothing of Luka's card (118186) |
| R30.6 | ok | THE CODE holds no name, no OIB, no health data, no link: NT1A.<the card's random ref>.<the 30-s window>.N.<a MAC> |
| R30.7 | ok | for a child without a phone the mother prints a card: Iskaznica 1 |
| R30.8 | ok | its PDF: "Luka P.", the club, the group -- not the surname, the address, the birth date |
| R30.9 | ok | printed again (the first one lost): Iskaznica 2 |
| R30.10 | ok | ... and Iskaznica 1 is cancelled by it, the reason kept |
| R30.11 | ok | the coach adds an extra U11 training today |
| R30.12 | ok | the coach's CHECK-IN LIST for today's U11 training: Luka's app card and Iskaznica 2 with their keys, Iskaznica 1 among the cancelled |
| R30.13 | ok | ... the fee as a coach sees it on his roster: the state only, no amount, nothing medical |
| R30.14 | ok | the secretary's list: "owes or not" only, as on her roster |
| R30.15 | ok | Iva (U9's coach) gets no list of U11's (117721) |
| R30.16 | ok | nor does the treasurer: the sheet is not hers (117721) |
| R30.17 | ok | ON THE COACH'S PHONE, WITH NO SIGNAL: the mother's code now is accepted |
| R30.18 | ok | ... the card opened from her phone's copy (no signal there either) is accepted WITH THE MARK |
| R30.19 | ok | ... a screenshot of 3 minutes ago is not (expired) |
| R30.20 | ok | ... Iskaznica 2 (printed, its code fixed) is accepted |
| R30.21 | ok | ... Iskaznica 1 is cancelled |
| R30.22 | ok | ... a stranger's card (another club's) is unknown, a changed letter forged |
| R30.23 | ok | the coach's scan, sent when the signal came back: Luka present |
| R30.24 | ok | ... on the sheet as a scan of a card shown with no signal |
| R30.25 | ok | the sheet says it too (Via, ScanMark) -- and an older app simply ignores the two fields |
| R30.26 | ok | TWO COACHES, ONE CHILD: the secretary, online, marks Luka late |
| R30.27 | ok | ... Toni's earlier tap (absent, made offline) arrives after hers: it does not win |
| R30.28 | ok | THE LATER ONE WINS: Luka stays late, by the secretary |
| R30.29 | ok | ... AND BOTH ARE IN THE LOG: her change (Toni's scan replaced) and his lost tap (whose mark stood, since when) |
| R30.30 | ok | his phone sends the same batch twice more (no answer came): nothing more in the log |
| R30.31 | ok | Promjene evidencije shows the lost tap with both names |
| R30.32 | ok | the mother's phone is lost: Nova iskaznica na mobitelu cancels the app card |
| R30.33 | ok | the next opening makes a new one (a new key) |
| R30.34 | ok | the coach's next list: the old phone's code reads "cancelled" |
| R30.35 | ok | the president's console: Luka's cards with who made and cancelled each, why -- never a key or a ref |
| R30.36 | ok | a coach has no card history (118186) |
| R30.37 | ok | the mother's own export lists the four cards she made (one also cancelled) -- no key, no code |
| **R31** | | **Utakmica momčadi: sastav, postava, zapisnik uživo, statistika (§4.24)** |
| R31.1 | ok | the coach puts tonight's U11 match at NK Gost in the calendar, okupljanje 45 minutes before |
| R31.2 | ok | Termin › Utakmica: a football match (two halves), the coach picks, the U11's list to pick from |
| R31.3 | ok | the treasurer (a club role) sees the match, but picks nobody: no list to pick from |
| R31.4 | ok | the erased father's old token (R22) opens nothing |
| R31.5 | ok | away, Liga U11, two halves of 25 minutes |
| R31.6 | ok | Luka has not said "Dolazim" yet: not in the squad (118194) |
| R31.7 | ok | the mother: "Dolazim" for Luka |
| R31.8 | ok | Filip's father: "Dolazim" for Filip |
| R31.9 | ok | FILIP HAS NO VALID CERTIFICATE: football blocks him from the squad (118195) |
| R31.10 | ok | ... and that look at the certificates is in the sensitive-data log (context squad) |
| R31.11 | ok | the squad: Luka (his certificate runs out soon, but is valid today) |
| R31.12 | ok | Pošalji poziv: Luka's adults told (by mail too, where they have no phone with the app) |
| R31.13 | ok | THE CALL with the gathering time: the mother and the grandmother (pratnja), once each -- the father erased his account in R22 |
| R31.14 | ok | sent again: nobody new to tell (118209) |
| R31.15 | ok | shown now, the lineup must be whole (five starters and a goalkeeper: 118201) |
| R31.16 | ok | kept to the coach until he shows it: Luka, forward, no. 9, captain |
| R31.17 | ok | the mother sees Luka in the squad, not the lineup yet |
| R31.18 | ok | THE COACH TAPS: kick-off, Luka's goal in the 7th minute, theirs in the 9th: 1:1 |
| R31.19 | ok | the same batch again (no answer came back to his phone): nothing counted twice |
| R31.20 | ok | ONE PERSON TAPS: the secretary's tap is refused while Toni scores it |
| R31.21 | ok | FILIP'S FATHER (on the list) sees the score live, NOT WHO SCORED: Luka is under 12 |
| R31.22 | ok | Luka's mother sees his goal |
| R31.23 | ok | Poništi: theirs was offside, 1:0; Kraj utakmice |
| R31.24 | ok | THE END told the squad's families once (Luka's mother and grandmother; not the coach who tapped it) |
| R31.25 | ok | Podijeli izvještaj: the score, the competition -- and NO SCORER NAMED UNDER 12 |
| R31.26 | ok | ... who played by name only with the parents' consent (results_names), else the shirt number: "#9" |
| R31.27 | ok | the coach's season (Utakmice › Sezona): 1 won, Luka one match, one goal -- by surname, no ranking of the young |
| R31.28 | ok | a parent has no season table (118212) |
| R31.29 | ok | ... and as a CSV for Excel (; and the BOM): Proba;Luka;1;… |
| R31.30 | ok | the season's fixtures from a CSV, checked first: a 31st of February named on its line, nothing made |
| R31.31 | ok | ... corrected and made: two matches in the calendar |
| R31.32 | ok | they are the U11's matches with their opponents, from the CSV |
| R31.33 | ok | the same file again: both duplicates, nothing made |
| R31.34 | ok | the age limit is the board's, not the coach's (118212) |
| R31.35 | ok | ... and only stricter than 12 (42254) |
| R31.36 | ok | the president makes it 14 |
| R31.37 | ok | the mother's own export: Luka's squad and his goal |
| **R32** | | **Glasanja: pravila iz statuta, popis birača, prigovor (§4.25)** |
| R32.1 | ok | Ema Proba, Luka's sister (2011, so 14 or 15), typed in as a member |
| R32.2 | ok | the mother claims her with the letter's code: Ema's guardian |
| R32.3 | ok | Glasanja are the board's: the coach is refused (118225) |
| R32.4 | ok | the secretary does not type the statute's rules: the president does (118222) |
| R32.5 | ok | a rule that allows something needs its article (minors' votes without one: 42256) |
| R32.6 | ok | the president types them: voters čl. 12, the fee čl. 13, minors 14+ čl. 14, the assembly votes electronically (čl. 20), the board does not |
| R32.7 | ok | no vote before the rules are confirmed (118227) |
| R32.8 | ok | the president cannot confirm what she typed (118223) |
| R32.9 | ok | the treasurer confirms them: version 1 is the club's rules |
| R32.10 | ok | Statut: the kinds the president left without an article read as the app's proposal, with its source |
| R32.11 | ok | the secretary enters the board's members: Zdravko (a member of the club) |
| R32.12 | ok | Pregled for the annual report: the assembly, binding (the statute's čl. 20), the roll with every reason -- writes nothing |
| R32.13 | ok | ... nothing written by the preview |
| R32.14 | ok | RASPIŠI: vote 1/2026, binding, opening in 14 days, the roll frozen today |
| R32.15 | ok | THE CALL told Ema's and Luka's mother once (the guardian of minors on the roll), the grandmother (pratnja) never |
| R32.16 | ok | a new adult member typed in after the call |
| R32.17 | ok | THE ROLL IS FROZEN: the new member is not on it, its day is the call's |
| R32.18 | ok | Glasanja in the mother's app: Ema "nema pravo glasa": no parent's written consent; Ema votes herself, never the parent (the statute says nothing of it) |
| R32.19 | ok | no consent form for Luka: under 14 (118241) |
| R32.20 | ok | Privola za glasanje: the mother's written consent for Ema (a consent row, like the others) |
| R32.21 | ok | ... kept as the plan's other consents: append-only, with the text's version |
| R32.22 | ok | ... but a consent after the call does not change the frozen roll: Ema still has no right |
| R32.23 | ok | the grandmother (pratnja) cannot object (118236) |
| R32.24 | ok | Prigovor na popis: the mother objects for Ema, before the vote opens |
| R32.25 | ok | ... the board is told (the president and the secretary) |
| R32.26 | ok | the treasurer does not decide objections: the president or the secretary (118226) |
| R32.27 | ok | the secretary accepts it: Ema's row is corrected in the same call |
| R32.28 | ok | THE CORRECTION IS IN THE LOG with its reason, the objection and who made it |
| R32.29 | ok | ... and the mother is told |
| R32.30 | ok | "Ima pravo glasa": Ema now has the right |
| R32.31 | ok | the grandmother (pratnja) sees no vote: pratnja does not vote and is not told |
| R32.32 | ok | ... nor this one (118231) |
| R32.33 | ok | the roll as a PDF: POPIS BIRAČA 1/2026, the notice first |
| R32.34 | ok | a board's vote ('Ostalo'): the statute gives the board no electronic voting -- ONLY A CONSULTATION, never called a decision; its roll is the board |
| R32.35 | ok | cancelling needs a reason (42264) |
| **R33** | | **Obvezujuće glasanje: listić, tajnost, lanac, rezultat (§4.26)** |
| R33.1 | ok | four adult members with their own accounts (Tomo, Stipe, Ante, Sanja): each claimed their record, 'this is me' |
| R33.2 | ok | a notice period needs its article too (42256) |
| R33.3 | ok | the statute's second version: the assembly is called at least 8 days ahead (čl. 19) |
| R33.4 | ok | the secretary confirms it |
| R33.5 | ok | Pregled of an election: SECRET by the statute, the notice 8 days (čl. 19), the earliest start, no small-group warning |
| R33.6 | ok | a call 3 days ahead: the statute's 8 days' notice (118246) |
| R33.7 | ok | an end before the start (118247) |
| R33.8 | ok | an election of 3 seats with one candidate (118248) |
| R33.9 | ok | RASPIŠI: vote 2/2026, 9 days ahead, the end a day later, two proposals, secret |
| R33.10 | ok | the call as the board sees it: called, the texts, the candidates in their order; THE ROLL FROZEN with the four on it |
| R33.11 | ok | THE CHAIN STARTS with the call: one event, its fingerprint over 64 zeros |
| R33.12 | ok | no ballot before the start (118249) |
| R33.13 | ok | ... and no chain check before the end, not even for the board (118259) |
| R33.14 | ok | the secretary adds the candidates' list (a PDF) before the opening, with its fingerprint |
| R33.15 | ok | THE VOTE OPENS (its clock runs first): the texts and the file locked by one fingerprint; no turnout, no result |
| R33.16 | ok | ... the fingerprint is the opened event's content (texts, options, files, roll) |
| R33.17 | ok | a file after the opening is refused: a mistake means cancelling and calling again (118257) |
| R33.18 | ok | TOMO VOTES (Glasaj › one proposal per screen › Pošalji glas): his receipt, never what he chose |
| R33.19 | ok | a second tap is refused: one ballot per member (118251) |
| R33.20 | ok | nobody votes for somebody else's record (118231) |
| R33.21 | ok | three candidates for two seats: the ballot is refused as a whole (118254) |
| R33.22 | ok | Stipe votes |
| R33.23 | ok | WHILE IT IS OPEN NOBODY SEES A COUNT: not the board |
| R33.24 | ok | ... nor a member: Tomo sees his own receipt only |
| R33.25 | ok | the treasurer does not send the reminder (118226) |
| R33.26 | ok | Podsjeti: the president reminds those who have not voted |
| R33.27 | ok | THE REMINDER went to Ante and Sanja only, not to Tomo or Stipe who voted |
| R33.28 | ok | ... and it names nobody and counts nothing: the vote, the club, its end |
| R33.29 | ok | a second reminder within 6 hours is refused (118260) |
| R33.30 | ok | Sanja leaves the club during the vote |
| R33.31 | ok | ... and can no longer vote (118255); the frozen roll keeps her |
| R33.32 | ok | Ante votes: suzdržan on the board, za the report |
| R33.33 | ok | THE SECRET: no named answer of this vote anywhere (VoteBallots), the box has no person column and no time |
| R33.34 | ok | ... and the chain's cast events say who voted, never what |
| R33.35 | ok | after the end nothing is taken (118250) |
| R33.36 | ok | COUNTED BY THE FROZEN RULES: 3 of 7 voted, the quorum (more than half) NOT met, both bases (of those who voted, of all with the right) |
| R33.37 | ok | ... the election: Petra 2, Tomo 1, Stipe 0 (one suzdržan); the report adopted exactly where the quorum is |
| R33.38 | ok | ... who voted (three names, never what: the vote is secret), and the receipts counted |
| R33.39 | ok | Tomo's app: the result, his receipt on the counted list |
| R33.40 | ok | Glasanja's row: ended, his vote sent |
| R33.41 | ok | PROVJERI LANAC: every event has the fingerprint of the one before, Tomo's cast's hash is on it |
| R33.42 | ok | bin/CheckVoteChain.js checks the vote from start to end: clean |
| R33.43 | ok | A CHANGED ROW IN THE BOX (against made for, by SQL): the script finds it -- the close no longer matches the box |
| R33.44 | ok | ... put back: clean again |
| R33.45 | ok | the register is the president's or the secretary's (118226) |
| R33.46 | ok | UPIŠI U KNJIGU ODLUKA: the next number of the year, a decision (the statute's clause) |
| R33.47 | ok | ... its text carries the close's fingerprint (the anchor a later rewrite of the chain cannot match) |
| R33.48 | ok | ... once (118262) |
| **R34** | | **Sjednica skupštine: prisutnost, glasanje u dvorani, punomoć, zapisnik (§4.27)** |
| R34.1 | ok | two more adult members before the call: Vesna (her own account, 'this is me') and Dragica (no phone, no account) |
| R34.2 | ok | a session online needs the statute's article too (42256) |
| R34.3 | ok | the statute's third version: the assembly may meet online (čl. 22), proxies one per person (čl. 24), a tie repeated (čl. 23), a 30-minute wait, then a third (čl. 19) |
| R34.4 | ok | the secretary confirms it |
| R34.5 | ok | Pregled of an assembly's session: online and proxies by the statute, a tie repeated, the wait, 8 days' notice, the roll it would freeze |
| R34.6 | ok | a session 3 days ahead: the statute's 8 days' notice (118246) |
| R34.7 | ok | online without the meeting's link (118271) |
| R34.8 | ok | an election of 3 seats with two candidates (118293) |
| R34.9 | ok | SAZOVI SJEDNICU: the regular assembly in 9 days, four items, online too; THE ROLL FROZEN today |
| R34.10 | ok | THE INVITATION: Tomo and Vesna told (the right to vote, an account), the grandmother (pratnja) not |
| R34.11 | ok | Glasanja in Tomo's app: the session's row, with his right to vote |
| R34.12 | ok | the session's page: called, the agenda of four, Tomo on the roll, no round yet |
| R34.13 | ok | ... its notice first: the assembly decides at its session, those present vote on their phones or on paper |
| R34.14 | ok | Pridruži se na daljinu before the chair opens it (118268) |
| R34.15 | ok | the chair, the recorder and the two verifiers are four different persons (118292) |
| R34.16 | ok | a member does not name them (118267) |
| R34.17 | ok | the president names the officers: Tomo chairs, Stipe records, Ante and a guest verify |
| R34.18 | ok | the chair cannot open it before its start (118269) |
| R34.19 | ok | the treasurer is not the desk (118266) |
| R34.20 | ok | OTVORI SJEDNICU: Tomo, the chair, opens it from his phone; the agenda locked by its fingerprint |
| R34.21 | ok | a card's code with a letter changed is no card of this session (118296) |
| R34.22 | ok | AT THE DOOR: Stipe shows Članska iskaznica, the secretary's console reads it -- in the room |
| R34.23 | ok | Tomo marked by hand at the desk |
| R34.24 | ok | the others with the right to vote marked by hand, ON PAPER (no phone): 4, Dragica among them |
| R34.25 | ok | PRIDRUŽI SE NA DALJINU: Ante, from his phone, online |
| R34.26 | ok | a proxy needs its signed paper (118286) |
| R34.27 | ok | PUNOMOĆ: Vesna (away) gives Stipe her proxy, the signed paper kept |
| R34.28 | ok | ... one proxy per member (118285) |
| R34.29 | ok | THE QUORUM, LIVE: all 8 counted -- 6 in the room (4 on paper), Ante online, Vesna by proxy; met |
| R34.30 | ok | a report is not voted on (118275) |
| R34.31 | ok | the treasurer does not open a vote (118266) |
| R34.32 | ok | OTVORI GLASANJE o točki 2 (the financial report) for 3 minutes: the voters frozen -- those present and the proxy |
| R34.33 | ok | one vote at a time (118273) |
| R34.34 | ok | 'Glasanje otvoreno' on the phones of the three present with the app (Stipe also for Vesna), never to Vesna, who is represented |
| R34.35 | ok | Stipe's app: the vote open, two ballots for him to give (his own, Vesna's by proxy) |
| R34.36 | ok | Vesna, away and represented, votes only through her holder (118277) |
| R34.37 | ok | GLASAJ on the phones: Tomo, Ante (online), Stipe for himself and for Vesna (against, as her paper says): a receipt each |
| R34.38 | ok | ... Vesna's ballot cast BY PROXY in her name, once |
| R34.39 | ok | ... a second one for her is refused: one vote per member per item (118251) |
| R34.40 | ok | the treasurer does not type paper ballots (118231) |
| R34.41 | ok | PAPIR: the secretary types the first paper ballot -- it waits for a second person |
| R34.42 | ok | ... not by the same person (118279) |
| R34.43 | ok | ... the recorder reads it otherwise: refused, the paper is looked at again (118280) |
| R34.44 | ok | ... the chair types the same: the paper ballot counts |
| R34.45 | ok | the other paper ballots, each typed by two people |
| R34.46 | ok | ... 4 cast ON PAPER, each in its voter's name |
| R34.47 | ok | PAPIR JE GOTOV: every phone has voted and the paper is in -- counted at once |
| R34.48 | ok | TOČKA 2 USVOJENA: 8 ballots (phones, paper, the proxy), for 7, against 1, by the statute's majority |
| R34.49 | ok | OTVORI GLASANJE o točki 3: the election of the president, SECRET by the statute |
| R34.50 | ok | a secret vote takes no single paper ballot at the desk: only the box's totals (118278) |
| R34.51 | ok | the phones vote, the proxy too (nobody sees how until the count) |
| R34.52 | ok | the box's totals that do not add up are refused (118281) |
| R34.53 | ok | PAPIR (tajno): the secretary counts the box -- 4 ballot(s): Petra 2, Stipe 2, 0 abstained; it waits for a second count |
| R34.54 | ok | ... the chair counts it again, blind, and types the same: confirmed |
| R34.55 | ok | the paper is in: counted |
| R34.56 | ok | THE SECRET: no named ballot of this vote anywhere |
| R34.57 | ok | A TIE, 4 : 4: not adopted -- the statute (čl. 23) repeats the vote of the two |
| R34.58 | ok | the repeated vote only of the two who tied (118276) |
| R34.59 | ok | PONOVI GLASANJE: round 2 of item 3, the two candidates |
| R34.60 | ok | round 2 on the phones |
| R34.61 | ok | the box counted twice: all 4 for Petra |
| R34.62 | ok | PETRA IS ELECTED in round 2 (7 of 8): item 3 adopted |
| R34.63 | ok | Vesna's app: her proxy to Stipe, active |
| R34.64 | ok | nobody else withdraws it (118287) |
| R34.65 | ok | POVUCI PUNOMOĆ: Vesna withdraws it herself, before item 4 opens |
| R34.66 | ok | ... and joins online herself |
| R34.67 | ok | OTVORI GLASANJE o točki 4 (the statute's change: two thirds of all): no proxy any more, Vesna online |
| R34.68 | ok | Stipe holds no proxy any more (118231) |
| R34.69 | ok | four phones, Vesna's her own |
| R34.70 | ok | the session does not end while a vote is open (118273) |
| R34.71 | ok | the paper typed twice, in: counted |
| R34.72 | ok | TOČKA 4 USVOJENA: all 8 for -- two thirds of everyone with the right to vote |
| R34.73 | ok | the minutes come after the end (118289) |
| R34.74 | ok | ZAVRŠI SJEDNICU: the chair closes it |
| R34.75 | ok | the recorder opens THE APP'S DRAFT of the minutes: the time and place, the officers, those present in numbers, each item with its text and result |
| R34.76 | ok | he edits it and saves it |
| R34.77 | ok | ZAPISNIK (PDF): the saved text, then the list of those present as its attachment; no NACRT |
| R34.78 | ok | no lock before the signed scan is kept (118290) |
| R34.79 | ok | signed by hand (the chair, the recorder, the verifiers), the scan kept with its fingerprint |
| R34.80 | ok | the recorder does not lock it: the president or the secretary (118266) |
| R34.81 | ok | ZAKLJUČAJ: locked; FOR THE COUNTY OFFICE a list -- the regular assembly's minutes (čl. 19), the new president and the statute's change within 60 days (čl. 27) |
| R34.82 | ok | after the lock nothing changes (118289) |
| R34.83 | ok | Predano: the president marks the statute's request handed in (the app sends nothing) |
| R34.84 | ok | bin/CheckVoteChain.js: the session's chain and its four votes' chains are clean |
| R34.85 | ok | Tomo's app at the end: ended, four votes, none open |
| R34.86 | ok | an extraordinary session called: one item, the fee |
| R34.87 | ok | the president opens it at its time |
| R34.88 | ok | nobody came: no quorum, no vote (118274) |
| R34.89 | ok | PRIČEKAJ: the statute's 30 minutes begin (čl. 19) |
| R34.90 | ok | ... once (118288) |
| R34.91 | ok | (the wait moved back 31 minutes by SQL) not even a third: still no vote (118274) |
| R34.92 | ok | ODGODI: postponed, with its reason |
| R34.93 | ok | Tomo's Glasanja: the session postponed |
| R34.94 | ok | only a postponed session is repeated (118297) |
| R34.95 | ok | SAZOVI PONOVLJENU SJEDNICU: called again, naming the postponed one |
| R34.96 | ok | ... the repeat points at it |
| **R35** | | **Volonteri: akcija, dob, privola, ugovor, sati, troškovi, potvrda, izvješće (§4.28)** |
| R35.1 | ok | Volonteri are the board's: the coach does not make an action (118301) |
| R35.2 | ok | NOVA AKCIJA: the secretary's 'Čišćenje tribina', 5 people, Toni leads it |
| R35.3 | ok | a second one, long-term, WITH CHILDREN (the board leads it) |
| R35.4 | ok | Mario Proba, Luka's brother (16), typed in as a member |
| R35.5 | ok | the mother claims him with the letter's code |
| R35.6 | ok | the mother's ☰ › Više › Volontiranje: both actions, Mario with the consent's text to read (a minor), herself as an account |
| R35.7 | ok | the grandmother (pratnja) has nobody to sign up but herself |
| R35.8 | ok | PRIJAVI SE for Mario (16) without the parent's written consent: refused (118311, čl. 12(1)) |
| R35.9 | ok | PRIVOLA ZA VOLONTIRANJE: the mother's Pristajem, a consent row |
| R35.10 | ok | ... kept in MemberConsents (purpose volunteering, its version) |
| R35.11 | ok | ... and Mario is signed up |
| R35.12 | ok | Toni, the action's leader, is told (volunteer_signup) |
| R35.13 | ok | Luka (under 15), even with the consent: only an educational action (118314, čl. 13(1)) |
| R35.14 | ok | the mother for herself: the club does not know her birth date, so the app asks it -- without it, refused (118310) |
| R35.15 | ok | ... with them and 'Želim pisani ugovor': signed up for the action with children |
| R35.16 | ok | the treasurer does not accept people (118301) |
| R35.17 | ok | PRIHVATI: Toni, the leader, accepts Mario |
| R35.18 | ok | the leader's page: his volunteer's name, never a birth date, a consent or a check |
| R35.19 | ok | WITH CHILDREN: the mother is not accepted without a clear criminal-record check -- one neutral refusal (118307) |
| R35.20 | ok | the president records the mother's posebno uvjerenje (dates and "uredno") |
| R35.21 | ok | ... then the secretary accepts her |
| R35.22 | ok | the contract's reasons: long-term, with children, she asked (čl. 26(3)) |
| R35.23 | ok | UGOVOR O VOLONTIRANJU to sign, with the club and the action |
| R35.24 | ok | the signed copy kept with the volunteer |
| R35.25 | ok | ... its fingerprint and day |
| R35.26 | ok | hours for a day still to come: refused (118322) |
| R35.27 | ok | UPIŠI SATE: Toni enters Mario's 09:00-12:00 |
| R35.28 | ok | the mother, Mario's guardian, is asked to confirm (volunteer_hours) |
| R35.29 | ok | TOČNO: confirmed in the app |
| R35.30 | ok | a confirmed entry never changes (118325) |
| R35.31 | ok | NIJE TOČNO: the mother disputes her 17:00-18:30 with a reason |
| R35.32 | ok | the secretary corrects it: entered again |
| R35.33 | ok | ... and she confirms 17:00-19:00 |
| R35.34 | ok | a cost is paid back from Blagajna by the treasurer or the president, not the secretary (117002) |
| R35.35 | ok | TROŠAK: her bus ticket (12,00) paid back from the cash box -- an isplatnica |
| R35.36 | ok | ... a Blagajna expense of type 'volunteer' against the ticket, never a reward |
| R35.37 | ok | TREBAM POTVRDU: the mother asks for her confirmation |
| R35.38 | ok | ... once (118332) |
| R35.39 | ok | the secretary issues it: her 2 confirmed hours |
| R35.40 | ok | POTVRDA O VOLONTIRANJU as a PDF in her app |
| R35.41 | ok | ... nobody else's (the grandmother: 403) |
| R35.42 | ok | the yearly report is the board's (118301) |
| R35.43 | ok | GODIŠNJE IZVJEŠĆE 2026: 2 people (M 1, Ž 1; 15-17 and 31-45), 1 long-term, 5 hours, 1 confirmation, travel 12,00 |
| R35.44 | ok | ... as CSV to copy from: 'Ukupan broj volontera;2', 'Ukupan broj sati volontiranja;5' |
| R35.45 | ok | the daily step 'volunteers' as of 1 March 2027 runs |
| R35.46 | ok | THE REMINDER to the secretary: the report for 2026 is due by 31 March (the app never sends it) |
| R35.47 | ok | ... once (the next day adds nothing) |
| **R36** | | **Pretplata kluba: besplatno razdoblje, uplata, kašnjenje (§4.29)** |
| R36.1 | ok | NAŠA KONZOLA › PRETPLATE: NK Proba is free since it went active (R7), the free beta is on, the price list is there |
| R36.2 | ok | our page is our admin's: the president gets a 403 |
| R36.3 | ok | KONZOLA KLUBA › PAKET KLUBA: the president sees it: free, nothing read-only, no slip |
| R36.4 | ok | ... and the treasurer |
| R36.5 | ok | a coach gets a 403 (117002) |
| R36.6 | ok | ... the secretary too (117002) |
| R36.7 | ok | ... and a parent (117001) |
| R36.8 | ok | the settings need the password (46901) |
| R36.9 | ok | charging begins earlier on this throwaway database (the real day stays 1 September 2027) |
| R36.10 | ok | a pilot always has an end (117406) |
| R36.11 | ok | NK Proba takes Uprava, monthly, free for 10 more days: DUE SOON, by the price list 19,00 up to 100 members |
| R36.12 | ok | the free days ended 20 days ago and nothing is paid: LATE |
| R36.13 | ok | ZA RAČUNE: its late period is there, with the club's data |
| R36.14 | ok | ... and as CSV for the program that makes the invoices |
| R36.15 | ok | WITH THE FREE BETA ON a late club still works as before: the treasurer enters a bill |
| R36.16 | ok | the daily step 'subscriptions' runs |
| R36.17 | ok | ... and mails nobody while the beta is on |
| R36.18 | ok | THE SWITCH: refused while a club that would lose something was not told (117405) |
| R36.19 | ok | TKO BI ŠTO IZGUBIO: NK Proba, Uprava; not told |
| R36.20 | ok | told less than 30 days before does not count (117407) |
| R36.21 | ok | it was told 31 days ago at a meeting: written down |
| R36.22 | ok | now the switch goes off |
| R36.23 | ok | PAKET KLUBA says it: Uprava is read-only |
| R36.24 | ok | the clients know what is read-only (a list of features, no reason and no price) |
| R36.25 | ok | UPRAVA IS READ-ONLY: no new entry in Blagajna (117401) |
| R36.26 | ok | ... no new medical date (117401) |
| R36.27 | ok | ... everything is seen: the cash box |
| R36.28 | ok | ... and exported: the cash book |
| R36.29 | ok | ... the criminal-record checks, by their own rule |
| R36.30 | ok | ... which stays: a coach gets a 403 |
| R36.31 | ok | THE MEMBERS LIST THE LAW ASKS FOR exports |
| R36.32 | ok | THE FREE CORE WORKS ON: a new member |
| R36.33 | ok | one mail after the date, to the president and the treasurer |
| R36.34 | ok | ... once |
| R36.35 | ok | ... and nothing of it on the phone (no notification) |
| R36.36 | ok | our account is typed in |
| R36.37 | ok | the treasurer now has a slip with a barcode, 19,00 |
| R36.38 | ok | ... and as a PDF |
| R36.39 | ok | UPLATA: our staff see it on the account and record it: PAID or due soon, read-only no more |
| R36.40 | ok | a second tap records nothing (117409) |
| R36.41 | ok | the same minute the treasurer enters the bill |
| R36.42 | ok | a payment is not cancelled without a reason (42296) |
| R36.43 | ok | PONIŠTI with a reason: late again; the payment stays in the list |
| R36.44 | ok | the right one recorded |
| R36.45 | ok | the free beta is on again |
| R36.46 | ok | and the settings as they were |
| R36.47 | ok | every change is in our audit, with who |
| **R37** | | **Na kraju** |
| R37.1 | ok | Toni, still signed in on his phone since R5, opens the club as its coach |
| R37.2 | ok | the president takes his coach's role away (Uloge › Ukloni) |
| R37.3 | ok | AT ONCE the same token gets nothing of the club (117001), with no renewal and no sign-out |
| R37.4 | ok | ... and his account stays signed in (the role went, not the person) |
| R37.5 | ok | no procedure error was logged (Log4Procedures empty) |
| R37.6 | ok | no mail was really sent (the code profile only logs them) |
| R37.7 | ok | no request body in the API log: not one password, chat text or typed note of this run |
| R37.8 | ok | the contact-details check (every member-facing GET as nine demo personas) passes on this fresh database |
| R37.9 | ok | every table of the fresh database is a row of docs/DATA-rights.md |
<!-- REHEARSAL-RESULTS:END -->
