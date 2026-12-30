# Pitanja za knjigovođu: knjige i blagajna sportske udruge

*Napisano 13. 11. 2026. (zadatak 23). Spremno za slanje: tekst ispod crte šalje se knjigovođi pilot-kluba ili knjigovođi za
neprofitne organizacije (PLAN §10, vanjski korak 4). Uz poruku priložite primjere iz demo-kluba: knjigu blagajne i knjigu
primitaka i izdataka za 2026. kao PDF i Excel (konzola → Blagajna → Knjige, kao `blagajnik@naterenu.test`).*

*Kad stigne odgovor: stupci i zaglavlje svake knjige su jedna datoteka (`api/src/modules/core/books/definitions/knjigaBlagajne.ts`,
`knjigaPrimitakaIzdataka.ts`), vrste primitaka i izdataka jedna seed-datoteka (`api/mysql/defaultData/treasuryTypes.sql`). Nakon
izmjene povećajte `version` u definiciji, a potvrdu knjigovođe upišite u konzoli (Sustav → Knjige: potvrda knjigovođe); do tada svaka
stranica nosi „NACRT”.*

*Dopunjeno 21. 12. 2026. (zadatak 71): odjeljak **H. Najam terena** (cijene terena za članove i goste, teniski i drugi klubovi s
reketom). Kad stigne odgovor: vrsta „Najam terena” je red `court` u `treasuryTypes.sql`; obavijest o fiskalizaciji na ekranima s
cijenama ovisi o poreznom profilu kluba (`ClubTaxSwitchesGet`).*

*Dopunjeno 27. 12. 2026. (zadatak 77): odjeljak **I. Pretplata, povrat i obiteljska uplata**. Kad stigne odgovor: vrsta „Povrat preplate
članu” je red `refund` u `treasuryTypes.sql` (izdatak); povrat i prijenos pretplate rade `ClubCreditRefund` i `ClubCreditTransfer`.*

---

Poštovani,

razvijamo aplikaciju **Na Terenu** za sportske klubove (udruge). Blagajnik u njoj upisuje gotovinske primitke i izdatke (svaki s
blagajničkom uplatnicom ili isplatnicom), a bankovne stavke dolaze iz izvoda banke (camt.053 ili CSV). Iz tih unosa aplikacija
izrađuje **knjigu blagajne** i **knjigu primitaka i izdataka** kao PDF i Excel, za klubove koji vode **jednostavno knjigovodstvo**.
Klub s dvojnim knjigovodstvom ne dobiva knjige, nego izvoz svih unosa (CSV, Excel, ZIP s prilozima) za svog knjigovođu.

Knjige smo složili prema Pravilniku o neprofitnom računovodstvu i računskom planu (NN 1/15, 25/17, 96/18, 103/18, 134/22), čl. 54. Dok
ih vi ne potvrdite, na svakoj stranici piše „NACRT”. U privitku su primjeri obje knjige za izmišljeni klub. Molimo vas da odgovorite
na pitanja ispod: dovoljno je „da” ili kratka ispravka uz broj pitanja.

## A. Knjiga blagajne

Čl. 54. st. 1. traži najmanje: redni broj, datum, broj i oznaku knjigovodstvene isprave, opis poslovne promjene i iznos gotovinske
transakcije. **Sada knjiga ima ove stupce:**

| Stupac | Što sadrži | Osnova |
|---|---|---|
| Rbr. | redni broj u knjizi za cijelu godinu (knjiga za razdoblje ima iste brojeve kao godišnja) | t. 1. |
| Datum | dan uplate ili isplate | t. 2. |
| Isprava | broj blagajničke uplatnice (U-3/2026) ili isplatnice (I-1/2026) | t. 3. |
| Opis poslovne promjene | opis, partner, za storno i stornirana isprava s razlogom | t. 4. |
| Vrsta | vrsta primitka ili izdatka; kod pologa ili podizanja „prijenos” | naš dodatak |
| Uplata (EUR) | iznos uplate | t. 5. (podijeljeno) |
| Isplata (EUR) | iznos isplate | t. 5. (podijeljeno) |
| Saldo (EUR) | stanje blagajne nakon retka | naš dodatak |

Prvi redak je početno stanje (donos iz prethodnog razdoblja). Na dnu svake stranice je „Prijenos na sljedeću stranicu” (zbroj uplata,
zbroj isplata i saldo), a na vrhu sljedeće „Donos s prethodne stranice” s istim brojevima. Na kraju su ukupne uplate i isplate,
završno stanje blagajne i dva mjesta za potpis: sastavio (blagajnik) i odgovorna osoba (zastupnik kluba).

1. Jesu li ovi stupci prihvatljivi? Treba li jedan stupac iznosa, kako piše u čl. 54., ili su uplata, isplata i saldo bolji? Treba li
   stupac „Vrsta”?
2. **Zaglavlje** ima naziv, adresu, OIB, RNO broj, šifru djelatnosti, razdoblje i početno stanje blagajne. **Koju šifru djelatnosti**
   upisujemo: NKD 2007 (npr. 93.12 Djelatnosti sportskih klubova) ili oznaku iz Registra neprofitnih organizacija? Treba li u zaglavlju
   još nešto (npr. sjedište, IBAN, broj knjige, godina)?
3. **Polog gotovine na žiro-račun i podizanje gotovine** upisujemo u knjigu blagajne: polog kao isplatnicu, podizanje kao uplatnicu.
   Nisu ni primitak ni izdatak. Je li to ispravno?
4. **Redoslijed i brojevi:** knjiga je kronološka, po datumu. Broj uplatnice ili isplatnice dodjeljuje se kad se unos spremi. Unos
   upisan naknadno s ranijim datumom zato ima veći broj od kasnijih (npr. U-12 s datumom 8. 11. i U-1 s datumom 10. 11.). Je li to
   prihvatljivo? Ili isprave moraju biti numerirane redom datuma, pa unos s ranijim datumom (osim u tekućem danu) treba odbiti?
5. Treba li uz knjigu i **dnevni blagajnički izvještaj**? Ili je knjiga blagajne s uplatnicama i isplatnicama dovoljna?
6. **Storno:** pogrešan unos se ne briše. Upisuje se storno: isti unos s negativnim iznosom u istom stupcu, s datumom dana stornacije i
   sljedećim brojem iste vrste isprave (storno isplatnice I-21 dobiva I-22 i navodi „STORNO I-21/2026 od 12.11.2026.” s razlogom). Oba
   retka ostaju u knjizi. Je li to prikladan prikaz („crveni storno”)?
7. **Zaključavanje mjeseca:** blagajnik zaključava mjesec po računu (blagajna, svaki žiro-račun). Nakon toga se unosi tog mjeseca mijenjaju
   samo stornom, a što stigne kasnije knjiži se na prvi otvoreni dan. Ponovnog otvaranja nema. Je li to dovoljno? Treba li ikad ponovno
   otvoriti zaključeni mjesec (npr. zbog izvoda koji kasni)?

## B. Knjiga primitaka i izdataka

Čl. 54. st. 2. traži najmanje: redni broj, datum ili razdoblje primitka ili izdatka, broj i naziv knjigovodstvene isprave, opis poslovne
promjene, iznos primitka i iznos izdatka. Uz to se primjenjuje novčano načelo (čl. 56.) i višak ili manjak primitaka (čl. 57.).
**Sada knjiga ima ove stupce:**

| Stupac | Što sadrži | Osnova |
|---|---|---|
| Rbr. | redni broj u knjizi za cijelu godinu | t. 1. |
| Datum | dan kad je novac stigao ili otišao (gotovina: dan uplatnice ili isplatnice; banka: dan knjiženja na izvodu) | t. 2. |
| Isprava (naziv i broj) | „Uplatnica U-3/2026”, „Isplatnica I-1/2026”, „Izvod br. 45” (+ broj računa dobavljača) | t. 3. |
| Opis poslovne promjene | opis i partner; za članarine član i razdoblje | t. 4. |
| Vrsta primitka / izdatka | vidi dio D | naš dodatak |
| Plaćanje | Gotovina ili Banka | naš dodatak |
| Primitak (EUR) | iznos primitka | t. 5. |
| Izdatak (EUR) | iznos izdatka | t. 6. |

Na kraju su ukupni primici i izdaci, višak ili manjak primitaka i jedna rečenica o prijenosima između blagajne i računa (koliko ih je i
na koliko, ali nisu u knjizi). Slijedi **rekapitulacija po vrstama**: svaka vrsta primitka i izdatka s iznosima u gotovini, preko banke i
ukupno. I ova knjiga na svakoj stranici prenosi zbrojeve (prijenos i donos).

8. Jesu li stupci prihvatljivi? Ili knjiga treba **stupce po vrstama** (zaseban stupac za svaku vrstu primitka i izdatka, kao na nekim
   obrascima knjige primitaka i izdataka)? Treba li odvojeno „gotovinom” i „bezgotovinski” u stupcima iznosa?
9. Je li **rekapitulacija po vrstama** na kraju knjige korisna? Trebaju li vrste odgovarati redcima obrasca G-PR-IZ-NPF? Ako da, molimo
   da za svaku našu vrstu (dio D) napišete redak obrasca.
10. **Isprava za bankovne stavke:** „Izvod br. 45” (broj izvoda banke). Kad izvod nema broja (CSV iz internetskog bankarstva), piše
    „Izvod banke”. Je li dovoljno ili treba datum izvoda ili nalog?
11. **Isplate s izvoda kojima blagajnik još nije odredio vrstu** su u knjizi (novac je otišao), označene „bez vrste”, a aplikacija ih
    prije ispisa navodi kao upozorenje. Ili ih treba izostaviti dok se ne razvrstaju?
12. **Prijenosi između blagajne i žiro-računa** nisu ni primici ni izdaci pa ih u ovoj knjizi nema. Ispod zbrojeva je jedna rečenica.
    Je li to ispravno?
13. **Razdoblje i potpis:** knjiga se izrađuje za kalendarsku godinu ili za razdoblje unutar nje. Brojevi teku kroz godinu, a knjiga se
    zaključuje na kraju godine (čl. 54. st. 7.). Knjige iz aplikacije za sada nisu elektronički potpisane. Kako ih klub treba čuvati:
    ispisati i potpisati, tko potpisuje i u kojem roku? Čuva li se knjiga blagajne 7 godina u ispisu ili je PDF dovoljan?

## C. Blagajničke isprave (uplatnica, isplatnica)

14. **Numeriranje:** jedan niz za uplatnice i jedan za isplatnice, po godini, od 1, bez praznina (U-3/2026, I-1/2026). Je li to u redu ili
    treba jedan zajednički niz?
15. Uplatnica i isplatnica (PDF iz aplikacije) imaju: klub, OIB i adresu, vrstu i broj isprave, datum, uplatitelja ili primatelja, svrhu,
    vrstu, broj računa, člana i iznos te potpis blagajnika i uplatitelja ili primatelja. Nedostaje li nešto?
16. Za **gotovinsku uplatu članarine** roditelj sada dobiva potvrdu o uplati (svoj niz brojeva), a blagajna uplatnicu. Treba li roditelju
    dati samu uplatnicu, pa da potvrde ne bude?

## D. Vrste primitaka i izdataka

Svaki primitak i izdatak ima vrstu (o vrsti ovisi i porezni tretman).

**Primici (sada):** Članarina · Trenarina · Kamp i pripreme · Kotizacija · Ulaznice · Šank · Najam · Sponzorstvo · Donacija · Potpora
(proračun, zajednica) · Ostali primici · **Najam terena** (od zadatka 71: rezervacije terena, odjeljak H).

**Izdaci (nacrt):** Najam dvorane i terena · Oprema · Suci i natjecanja · Putni troškovi · Naknade trenerima · Bankovne naknade · Ostali izdaci.

17. Što dodati, razdvojiti ili preimenovati u izdacima? Na primjer režije, osiguranje, liječnički pregledi, uredski materijal, dnevnice
    odvojeno od putnih troškova, ugovori o djelu odvojeno od troškova volontera.
18. Je li „Potpora” jedna vrsta ili se dijeli po davatelju (država, županija, grad, sportska zajednica ili savez)?
19. **Dug člana iz prethodnog razdoblja** (početno stanje) plaćen kasnije: „Ostali primici” ili vrsta same naknade? Kad uplata premaši ono
    što član duguje, ostatak (preplata, kredit člana) sada dobiva vrstu najvećeg dijela uplate. Treba li preplata biti posebna vrsta?
    Povrat preplate zasad nije izrađen. Bio bi ručna isplata.

## E. Prijenosi između blagajne i žiro-računa

20. Polog i podizanje gotovine su posebna vrsta kretanja. Nisu ni primitak ni izdatak i ne ulaze u zbrojeve. U blagajni dobivaju
    isplatnicu (polog) ili uplatnicu (podizanje), a na računu ih povezujemo sa stavkom izvoda. Je li to ispravno? Ili prijenos treba svoju
    ispravu ili nijednu?

## F. Članarina ili usluga

21. Klub naplaćuje **godišnju članarinu** (jednaka za sve članove) i **mjesečnu trenarinu** (po grupi). Porezna uprava je 20. 5. 2026.
    napisala da članarina za koju udruga daje usluge „predstavlja naknadu”, a 19. 6. 2026. da je kotizacija usluga za koju svaki platitelj
    dobiva račun. Je li za udrugu izvan sustava PDV-a koja nije obveznik poreza na dobit **trenarina članarina ili naknada za uslugu**?
    Treba li za trenarinu, kamp ili kotizaciju izdati račun? Ako treba, mislite li da bi trebalo tražiti mišljenje Porezne uprave?
    **Isto pitanje za privatne satove s trenerom** (klubovi s terenima, od prosinca 2026.): član plaća **pojedinačni sat** (npr. 25 € po
    igraču, zaduženje pri rezervaciji ili nakon održanog sata) ili **paket** (npr. 5 sati za 110 €, vrijedi 10 tjedana od kupnje; jedno
    zaduženje pri kupnji, svaki sat troši jedan). Aplikacija ih vodi s vrstom prihoda **„Trenarina / škola sporta”**, kao trenarinu, s pozivom na broj
    HR01 i uplatnicom. Je li to ispravno, ili je privatni sat usluga s vlastitom vrstom primitka? Treba li za sat ili paket izdati
    račun? Kasno otkazivanje i nedolazak naplaćuju se po pravilu kluba: jesu li iste vrste? Paket koji član ne potroši do isteka
    ostaje klubu: treba li to posebno knjižiti?

## G. Izvoz za knjigovođu

22. Izvoz svih unosa (CSV i Excel; ZIP s prilozima) ima: datum, račun, vrstu kretanja, vrstu, iznos, primitak, izdatak, opis, partnera i
    njegov OIB, broj računa ili dokumenta, blagajničku ispravu, člana, izvor, storno-veze, referencu banke i priloge. Je li to dovoljno?
    Kako želite da se prilozi imenuju?

## H. Najam terena (klubovi s terenima za tenis, padel, squash …)

Klub s terenima određuje cijenu sata: **članu** (može biti i 0 €, npr. danju), **gostu** (kad u rezervaciji igra netko tko nije član) i
po želji **dodatak za rasvjetu**. Rezervacija s cijenom postaje **zaduženje na računu člana** (vrsta primitka „Najam terena”, s pozivom na
broj HR01), za svaku rezervaciju ili jednom mjesečno („Tereni, studeni 2026: 6 h”). Plaća se uplatnicom HUB-3A na račun kluba ili
gotovinom u klubu (blagajnik izdaje potvrdu o uplati i blagajničku uplatnicu). Kartično plaćanje nije izrađeno. Aplikacija **ne izdaje
račune**.

23. Je li „Najam terena” ispravna vrsta primitka za ono što **članovi** plaćaju za teren? Treba li najam članovima i najam **gostima**
    voditi kao dvije vrste?
24. Je li iznajmljivanje terena **gostima (nečlanovima)** za udrugu **gospodarska djelatnost** koja podliježe porezu na dobit? Ako jest:
    od kojeg iznosa ili u kojem slučaju, i treba li je klub voditi odvojeno od ostalih primitaka?
25. **Gost plaća gotovinom u klubu.** Aplikacija tu uplatu vodi na člana koji ga je doveo (rezervacija je članova, cijena je gostova) i
    daje potvrdu o uplati, koja nije račun. Treba li gostu izdati **račun**, i mora li to biti **fiskalizirani račun**? Vrijedi li isto
    za člana koji svoj sat plati gotovinom?
26. **Kasno otkazivanje** (pola ili cijela cijena, po pravilu kluba) i **naknada za nedolazak** naplaćuju se iako teren nije korišten.
    Jesu li i to „Najam terena” ili druga vrsta (npr. ostali primici)?
27. Je li jedno **mjesečno zaduženje** s opisom „Tereni, studeni 2026: 6 h” dovoljna isprava za knjigu, ili uz njega treba popis
    termina (dan, sat, teren)?
28. Klub koji je u sustavu PDV-a, obveznik poreza na dobit ili nije udruga na ekranima s cijenama dobiva obavijest „Na Terenu ne izdaje
    fiskalizirane račune ni eRačune”. Treba li toj obavijesti još nešto, npr. da cijene uključuju PDV?

## I. Pretplata, povrat i obiteljska uplata

Kad roditelj uplati više nego što duguje, ili klub otkaže već plaćeno zaduženje (npr. dijete prestane trenirati), novac ostaje
**pretplata člana**. Aplikacija je sama troši na sljedeće zaduženje tog člana, a klub je može **vratiti** ili, uz pristanak
zajedničkog platitelja, **prenijeti bratu ili sestri** (zapisuje se tko je pristao, kako i kada). Povrat: **gotovinom** (isplatnica iz
blagajne, vrsta izdatka „Povrat preplate članu”) ili **bankom** (aplikacija pripremi podatke za nalog, klub ga plati iz svog
internetskog bankarstva; kad stigne izvadak, stavka isplate knjiži se kao isti izdatak). Jedna **obiteljska uplata** (jedna uplatnica
ili jedna gotovinska uplata za više djece) knjiži se kao jedan primitak, a u evidenciji članova raspoređuje po djeci; zaduženje se
može podijeliti i **na rate** (svaka rata je svoje zaduženje s pozivom na broj). Aplikacija ne šalje novac i ne izdaje račune.

29. Je li **povrat pretplate** izdatak u knjizi primitaka i izdataka (vrsta „Povrat preplate članu”), ili ga treba knjižiti kao
    **smanjenje primitka** (storno dijela članarine) u razdoblju u kojem je primitak bio?
30. Je li **isplatnica** s potpisom primatelja dovoljna isprava za povrat gotovinom, ili treba i pisani zahtjev roditelja?
31. **Prijenos pretplate na brata ili sestru**: je li to samo preraspodjela među članovima (u knjigama ništa), kako ga aplikacija sada
    vodi, ili ga treba knjižiti?
32. **Obiteljska uplata** za troje djece ulazi u blagajnu kao **jedan unos** (jedna uplatnica, jedan broj potvrde). Je li to u redu, ili
    knjiga treba stavku po djetetu?
33. Pretplata člana koji je **otišao iz kluba** i nije tražio povrat: koliko je klub mora čuvati i kako je zatvoriti (npr. na kraju
    godine)?

Hvala vam! Vaš odgovor mijenja samo stupce i nazive, a ne podatke koje klub upisuje.
