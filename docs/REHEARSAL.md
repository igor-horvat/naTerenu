# Na Terenu — the rehearsal (Proba)

PLAN §3 and §4 walked from start to end, as one story: a new club, **NK Proba**, from its request to its export
(task 27; PLAN §7 Phase 1 "Done when", §11 task 27). The same steps two ways:

1. **Automated, on the Mac** — `api/bin/rehearsal.sh` does every step through the API on a **fresh `naTerenu_code`**,
   with the local API and **mail only logged**, and records each step's result (R0.1, R0.2 ...). It brings its own
   throwaway MySQL (port 3399; your local database and `api/uploads/` are not touched), loads the schema, the default
   data and the demo seed there, starts the API from `dist/` on 5190 (or `API_PORT`) with the jobs worker's timer off (the script runs
   each job by hand, when the story needs it) and stops everything at the end. ~4 minutes:

   ```bash
   cd ~/_mycode/naTerenu/api
   RECORD=1 bash bin/rehearsal.sh      # writes the results into this file, at the end ("The last run")
   ```

   Port 5190 must be free (stop `npm run start:dev`), or the run takes another one beside it: `API_PORT=5199 RECORD=1 bash
   bin/rehearsal.sh` (the code profile's `API_PORT`, task 30). `SKIP_BUILD=1` uses `dist/` as it is; `KEEP=1` keeps the work dir.
2. **By hand, with the pilot club's board** — the Croatian script below ("Proba s upravom kluba"), on the **dev server**
   (`app.dev.naterenu.app`, `admin.dev.naterenu.app`) or, before go-live, on prod with the club still in `setup`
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

Svaki korak: **tko**, **gdje** (konzola = `admin.…`, aplikacija = mobitel ili `app.…` u pregledniku, web = `naterenu.app`),
što napraviti i **što treba vidjeti**. Ako nešto izgleda drukčije, zapišite broj koraka (npr. R10.4) i što ste vidjeli.
Brojevi koraka isti su kao u automatskoj probi, pa se rezultat može usporediti.

U aplikaciji: ☰ je zadnja kartica dolje (**Izbornik**); **Više** je skupina redaka pri dnu stranice (rjeđi poslovi, npr.
☰ › Više › Privole); glavna radnja stranice je veliki gumb na dnu ekrana; obrasci pitaju pitanje po pitanje (**Dalje**), a
radnja koja se ne vraća pita još jednom na samoj stranici (**Odustani** · radnja).

### R0 · Prije početka (naš administrator)
1. `https://api.dev.naterenu.app/api/v1/check/health` u pregledniku. **Treba:** `{"ok":true,"db":"ok","jobs":"ok","daily":"ok"}`.
2. `…/api/v1/health` u pregledniku, bez prijave. **Treba:** `"ok":true`, `"config":"dev"`, `"version"` = upravo objavljena
   verzija (`APPVERSION.txt`), `"db":true`, `"schema":20` (`api/mysql/currentDBversion.txt`) i vrijeme poslužitelja; nikakvo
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
   knjigovodstvo: već odabrano, provjeri i **Dalje**; godina osnivanja), pa **Vaša uloga u klubu**: Predsjednik (nije unaprijed
   odabrana), pa napomena → **Pošalji zahtjev**. **Treba:** „Zahtjev je poslan.“, a ispod zahtjev sa statusom „Čeka odobrenje“.
4. **Naš administrator**, konzola › Zahtjevi klubova: vidi upisano uz red iz registra. Provjeri u Registru udruga da je
   osoba ovlaštena zastupati klub (ili telefonom).
5. Pokuša odobriti bez ugovora. **Treba:** odbijeno — „potreban je potpisan ugovor o obradi podataka“.
6. Ugovori i paketi: ugovor o obradi podataka (`docs/legal/DPA-nacrt.md`, kad ga pravnik odobri), status potpisan,
   PDF potpisanog ugovora. Odobri. **Treba:** konzola traži **lozinku administratora** (odobrenje kluba, zadatak 32); nakon
   nje klub je u **pripremi** (`setup`), predsjednik ga vidi u ☰ › Moji klubovi (pločica s oznakom „U pripremi“).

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
3. Sportovi s razredom liječničkog pregleda (12 ili 24 mjeseca) i tereni / dvorane.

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

### R24 · Na kraju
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
Last run: **2026-11-20 17:12** (Zagreb), version 0.0.1, DB version 20, a fresh naTerenu_code with the demo seed, 187 s: **226 passed, 0 failed**.

| Step | Result | What was checked |
|---|---|---|
| **R0** | | **Prije početka: baza, API, provjera zdravlja** |
| R0.1 | ok | GET /check answers: the database answers; the jobs worker is off here (JOBS=0), so ok is false |
| R0.2 | ok | GET /check/health is 503 with the timer off -- the uptime check would mail |
| R0.3 | ok | GET /health (public, no token): ok, the code profile, version 0.0.1 (read from package.json at runtime), the database up at DB version 20 -- those six fields and no one's name or address |
| R0.4 | ok | the API's documentation (Swagger, open on the laptop only) names the same version, 0.0.1 |
| R0.5 | ok | a fresh naTerenu_code at DB version 20, the demo seed loaded |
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
| R1.3 | ok | she asks for the club as its president, with the tax profile |
| R1.4 | ok | and sees her request waiting |
| R1.5 | ok | our admin sees what was typed beside the register's row |
| R1.6 | ok | approval without the signed DPA is refused (117024) |
| R1.7 | ok | the signed DPA's PDF is on the contract record |
| R1.8 | ok | with the DPA, the approval still needs our admin's password again (the step-up, 46901) |
| R1.9 | ok | approved: the club is in SETUP, Petra is its president |
| R1.10 | ok | Petra's clubs: NK Proba, president, setup |
| **R2** | | **Porezni profil (§3.1 korak 2)** |
| R2.1 | ok | the plain case: an udruga outside VAT, single-entry -- the books offered, no fiscal notice |
| R2.2 | ok | double-entry: the books are not offered |
| R2.3 | ok | in VAT: every money screen carries the fiscal notice |
| R2.4 | ok | back to the plain case (the pilot's, question 14) |
| **R3** | | **Podaci kluba, račun, sportovi, tereni (§3.1 korak 4)** |
| R3.1 | ok | the name exactly as the bank has it, the Registar udruga number, the activity code, the contact |
| R3.2 | ok | the IBAN needs the password again (the step-up, 46901) |
| R3.3 | ok | with it: the default account (the slips' IBAN), opening 1.000,00 on 1 January |
| R3.4 | ok | the sport with its medical class: 12 months |
| R3.5 | ok | a field |
| R3.6 | ok | and a hall |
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
| R10.2 | ok | the treasurer: Trenarina U9/U11, 35,00 monthly, due on the 15th, income type training |
| R10.3 | ok | a 20 % sibling discount for Filip |
| R10.4 | ok | the charge run's draft for this month |
| R10.5 | ok | the draft lists U11 with Filip's discount (28,00) |
| R10.6 | ok | issued: the charges are owed and their slips are made |
| R10.7 | ok | Luka's reference: HR01 20-202611-11 (member-period-plan + MOD11INI) |
| R10.8 | ok | THE SLIPS' MAIL: one per payer and child -- the mother and the father (every guardian pays unless one is named), never the grandmother |
| R10.9 | ok | "Plati": the amount, the IBAN, HR01 and the reference, the barcode |
| R10.10 | ok | the grandmother (not a payer) gets no slip (117302) |
| R10.11 | ok | the slip by link (/u/<token>) opens with no account |
| R10.12 | ok | the HUB-3A slip as a PDF |
| R10.13 | ok | its PDF417 read back by macOS's own reader: HRVHUB30 ... HR01 20-202611-11 |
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
| **R24** | | **Na kraju** |
| R24.1 | ok | Toni, still signed in on his phone since R5, opens the club as its coach |
| R24.2 | ok | the president takes his coach's role away (Uloge › Ukloni) |
| R24.3 | ok | AT ONCE the same token gets nothing of the club (117001), with no renewal and no sign-out |
| R24.4 | ok | ... and his account stays signed in (the role went, not the person) |
| R24.5 | ok | no procedure error was logged (Log4Procedures empty) |
| R24.6 | ok | no mail was really sent (the code profile only logs them) |
| R24.7 | ok | no request body in the API log: not one password, chat text or typed note of this run |
| R24.8 | ok | the contact-details check (every member-facing GET as six demo personas) passes on this fresh database |
| R24.9 | ok | every table of the fresh database is a row of docs/DATA-rights.md |
<!-- REHEARSAL-RESULTS:END -->
