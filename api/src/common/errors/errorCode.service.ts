import { Injectable } from '@nestjs/common';

@Injectable()
export class ErrorCodeService {

    private static parsed: Map<number, string> | null = null;

    public giveMeMessage(exitcode: unknown): string {
        const masterCodes =
            `
//2000+ success messages
2000=Upit je uspješno završen.

//3000+ warning messages
3000=Lozinka uskoro prestaje važiti! Molimo napravite reset lozinke!
3001=Korisnik nema dozvole za pristup željenoj komponenti.
3002=Minimalna verzija aplikacije uskoro prestaje važiti! Molimo napravite ažuriranje.

//4000+ error messages
4000=Došlo je do pogreške, molimo kontaktirajte korisničku podršku.
4001=Molimo da se ponovno prijavite.
4002=Molimo da se provijerite pristupne podatke i ponovno se prijavite.
4009=Greška u bazi podataka, pokušajte ponovno!
4024=Nije moguće postaviti staru lozinku.
4025=Molimo ponovno zatražite promjenu lozinke. Trenutni link više nije važeći.
4035=Molimo napravite ažuriranje aplikacije.
4040=Traženi račun ne postoji.
4041=Zahtjev sadrži polje koje ovaj poziv ne prima. Molimo ažurirajte aplikaciju.

//40100 LoginDto
40101=Email mora biti validan.
40102=Password mora imati malo, veliko slovo i specijalne znakove te dužinu od najmanje 8 znakova.
40103=DeviceId mora postojati
40104=DeviceId mora biti string
40105=DeviceId mora biti popunjen
40106=DeviceInfo mora postojati
40107=DeviceInfo mora biti string
40108=AppVersion mora postojati
40109=AppVersion mora biti string
40110=AppVersion mora biti popunjen
40111=Upišite ispravan broj telefona, npr. 091 234 5678 ili +385 91 234 5678.
40112=AppName mora biti string
40113=Upišite ime.

//40200 ForgotpasswordDto
40201=Email mora biti validan

//40300 GetUserFromUserIDDto
40301=UserID mora biti popunjen
40302=UserID mora biti integer
40303=UserID mora biti minimalno 1

//40400 NewpasswordDto
40401=uuid mora biti validan
40402=Password mora imati malo, veliko slovo i specijalne znakove te dužinu od najmanje 8 znakova.

//40600 UpdateUserDto
40601=Ime korisnika mora postojati
40602=Ime korisnika mora biti string
40603=Ime korisnika mora biti popunjeno
40604=Prezime korisnika mora postojati
40605=Prezime korisnika mora biti string
40606=Prezime korisnika mora biti popunjeno
40607=Password korisnika mora postojati
40608=Password korisnika mora biti string
40609=Password korisnika mora biti popunjeno
40610=Password mora imati malo, veliko slovo i specijalne znakove te dužinu od najmanje 8 znakova.
40611=ThemeID mora postojati.
40612=ThemeID mora biti integer.
40613=ThemeID mora biti minimalno 0.
40614=LangID mora postojati.
40615=LangID mora biti integer.
40616=LangID mora biti minimalno 1.
40617=Jezik mora biti hrvatski, engleski, njemački ili talijanski.
40618=ThemeID mora biti maksimalno 2.
40620=LangID mora postojati.
40621=LangID mora biti integer.
40622=LangID mora biti minimalno 1.
40623=Jezik mora biti hrvatski, engleski, njemački ili talijanski.
40624=ThemeID mora postojati.
40625=ThemeID mora biti integer.
40626=ThemeID mora biti minimalno 0.
40627=ThemeID mora biti maksimalno 2.
40628=PushNotifications mora postojati.
40629=PushNotifications mora biti integer.
40630=PushNotifications mora biti minimalno 0.
40631=PushNotifications mora biti maksimalno 1.
40632=AlertSounds mora postojati.
40633=AlertSounds mora biti integer.
40634=AlertSounds mora biti minimalno 0.
40635=AlertSounds mora biti maksimalno 1.
40700=Name mora postojati.

//40700 GetRouteByRouteIDDto
40701=RouteID mora postojati
40702=RouteID mora biti integer
40703=RouteID mora biti minimalno 1
40704=Surname mora biti string.
40705=Surname mora biti popunjen.
40706=Email mora biti validan.
40707=Upišite ispravan broj telefona, npr. 091 234 5678 ili +385 91 234 5678.
40708=Profilna slika mora biti tekst.
40750=Trenutna lozinka mora biti string.

//RouteDeactivateDto
41551=NotificationID mora postojati.
41552=NotificationID mora biti integer.
41553=NotificationID mora biti minimalno 1.

//41860 storage - S3 orphan sweep
41860=Oznaka brisanja mora biti 0 ili 1.

46101=Push token mora postojati.
46102=Push token mora biti tekst.
46103=Push token mora imati najmanje 10 znakova.
46104=Push token može imati najviše 255 znakova.
46105=Platforma mora postojati.
46106=Platforma mora biti tekst.
46107=Platforma mora biti ios, android ili web.
46108=DeviceID mora biti tekst.
46109=DeviceID može imati najviše 100 znakova.
46110=Verzija aplikacije mora biti tekst.
46111=Verzija aplikacije može imati najviše 50 znakova.
//46781-46788 account data - deletion request / erase DTOs (were translated in the app, never registered here)
46781=Razlog mora biti tekst.
46782=Razlog može imati najviše 500 znakova.
46783=Potvrdni e-mail je obavezan.
46784=Potvrda mora biti e-mail adresa.
46785=Status mora biti 2 ili 3.
46786=Napomena je obavezna.
46787=Izvor mora biti email ili console.
46788=Broj zahtjeva nije ispravan.

// 46901-46903 the console's password step-up (common/auth/reauth, 2026-10-13)
46901=Za ovu radnju potrebno je potvrditi lozinku.
46902=Potvrda lozinke nije važeća za ovu prijavu. Molimo ponovno upišite lozinku.
46903=Potvrda lozinke je istekla. Molimo ponovno upišite lozinku.
// 42001-42040 Clubs DTOs (modules/core/clubs/dto)
42001=Klub nije ispravno naveden.
42002=Uloga u klubu nije ispravno navedena.
42003=Pozivnica nije ispravno navedena.
42004=Ugovor nije ispravno naveden.
42005=Bankovni račun nije ispravno naveden.
42006=E-mail adresa nije ispravna.
42007=Ime je predugo (najviše 100 znakova).
42008=Uloga mora biti: predsjednik, blagajnik, tajnik, trener ili voditelj ekipe.
42009=Za trenera i voditelja ekipe odaberite barem jednu grupu.
42010=Puni naziv kluba je obavezan (najviše 200 znakova).
42011=Kratki naziv kluba je obavezan (najviše 60 znakova).
42012=Adresa ili mjesto su predugi.
42013=Poštanski broj ima 5 znamenki.
42014=Pravni oblik mora biti: udruga, s.d.d., d.o.o., obrt ili ustanova.
42015=Vrijednost mora biti da ili ne.
42016=Knjigovodstvo mora biti jednostavno ili dvojno.
42017=Broj je predug.
42018=Godina osnivanja nije ispravna.
42019=Broj telefona nije ispravan (npr. +385 91 234 5678).
42020=Web adresa mora počinjati s http:// ili https://.
42021=Dan obračuna članarina mora biti između 1 i 28.
42022=IBAN nije ispravan (HR i 19 znamenki).
42023=Naziv banke ili vlasnika računa je predug.
42024=Početno stanje nije ispravno.
42025=Datum mora biti u obliku GGGG-MM-DD.
42026=Logo mora biti JPEG, PNG ili WebP slika do 5 MB.
42027=Dokument mora biti PDF do 20 MB.
42029=Poveznica pozivnice nije ispravna.
42030=Ime je obavezno (najviše 50 znakova).
42031=Prezime je predugo (najviše 50 znakova).
42032=Aplikacija nije ispravno navedena.
42033=Jezik nije ispravno naveden.
42034=OIB nije ispravan.
42035=Adresa stranice kluba smije imati mala slova, brojke i crtice (3 do 60 znakova).
42036=Status kluba nije ispravan.
42037=Odabir nije ispravan.
42038=Vrsta ugovora nije ispravna.
42039=Status ugovora nije ispravan.
42040=Tekst je predug.
// 42041-42049 club onboarding DTOs (task 07)
42041=Zahtjev kluba nije ispravno naveden.
42042=Odaberite svoju ulogu u klubu: predsjednik, blagajnik ili tajnik.
42043=Upišite e-mail adresu predsjednika kluba.
42044=Upišite razlog odbijanja (najviše 500 znakova).
42045=Upišite naziv sporta (najviše 60 znakova).
42046=Rok liječničkog pregleda mora biti od 1 do 24 mjeseca.
42047=Upišite naziv mjesta i odaberite vrstu (igralište, dvorana ili drugo).
42048=Osoba nije ispravno navedena.
42049=Datoteka registra nije poslana, prevelika je (najviše 30 MB) ili oznaka učitavanja nije ispravna.

// 42051-42066 Persons and guardians DTOs (modules/core/persons/dto)
42051=Osoba nije ispravno navedena.
42052=Veza s djetetom nije ispravno navedena.
42053=Pozivnica nije ispravno navedena.
42054=Ime je obavezno (najviše 50 znakova).
42055=Prezime je predugo (najviše 50 znakova).
42056=Datum rođenja mora biti u obliku GGGG-MM-DD.
42057=Spol nije ispravno naveden.
42058=Dijete dodaje roditelj ili skrbnik: odaberite mama, tata ili skrbnik.
42059=Vrsta pozivnice nije ispravna.
42060=E-mail adresa nije ispravna.
42061=Ime je predugo (najviše 100 znakova).
42062=Odaberite odnos: mama, tata, skrbnik, baka, djed ili drugo.
42063=Razina mora biti roditelj / skrbnik ili pratnja.
42064=Odaberite barem jedno dijete.
42065=Odgovor na pozivnicu mora biti prihvaćam ili odbijam.
42066=Korisnik nije ispravno naveden.
// 42071-42087 seasons, groups and members DTOs (modules/core/members/dto; task 08)
42071=Član nije ispravno naveden.
42072=Upišite ime člana (ime i prezime najviše po 50 znakova).
42073=OIB nije ispravan: provjerite svih 11 znamenki.
42074=Datum nije ispravan.
42075=Spol mora biti muški, ženski ili prazno.
42076=Odaberite kategoriju članstva: redovni, podupirući, počasni ili član tijela.
42077=Tekst je predug (adresa, mjesto ili napomena).
42078=Kontakt nije ispravan: upišite ime i odnos, a e-mail i telefon u ispravnom obliku (najviše 6 kontakata).
42079=Grupe nisu ispravno navedene.
42080=Članski broj nije ispravan.
42081=Upišite naziv sezone (npr. 2026/27) te datum početka i završetka.
42082=Grupa nije ispravno upisana: naziv, sport, godišta i mjesto.
42083=Treneri grupe nisu ispravno navedeni.
42084=Filtar popisa članova nije ispravan.
42085=Odaberite oblik (PDF ili Excel) i ispravan datum popisa.
42086=Razlog prestanka članstva je predug (najviše 200 znakova).
42087=Sezona ili grupa nije ispravno navedena.
// 42088-42091 the members import's DTOs (modules/core/members/dto; task 09)
42088=Odaberite datoteku za uvoz (.xlsx ili .csv, najviše 5 MB).
42089=Stupci nisu ispravno povezani s poljima.
42090=Uvoz nije ispravno naveden.
42091=Provjera uvoza nije ispravno navedena: ponovite provjeru.
// 42092-42099 guardians, invitations and claims: DTOs (modules/core/members/dto/claims.dto.ts; task 10)
42092=Popis članova nije ispravno naveden.
42093=Kod za povezivanje nije ispravno upisan.
42094=Odaberite: "moje dijete" ili "to sam ja", te jeste li mama, tata ili skrbnik.
42095=E-mail adresa ili odnos nisu ispravno upisani.
42096=Razlog nije ispravno upisan (najviše 200 znakova).
42097=Kontakt podaci nisu ispravno upisani: provjerite telefon, e-mail i adresu.
42098=Zahtjev nije ispravno naveden.
42099=Pozivnica ili zahtjev nisu ispravno navedeni.
// 42101-42110 the sign-up form and consents: DTOs (modules/core/members/dto/signup.dto.ts; task 11)
42101=Obrazac za upis nije ispravno naveden.
42102=Pitanja obrasca nisu ispravno navedena: svako pitanje treba tekst, a izbor 2 do 20 odgovora.
42103=Podaci o osobi koja se upisuje nisu ispravno upisani: provjerite ime i datum rođenja.
42104=Kontakt podaci nisu ispravno upisani: provjerite ime, e-mail i telefon.
42105=Odgovori na pitanja kluba nisu ispravno navedeni.
42106=Odgovorite na sva obavezna pitanja kluba.
42107=Privole nisu ispravno navedene.
42108=Zahtjev za upis ili odluka nisu ispravno navedeni.
42109=Adresa kluba nije ispravna.
42110=Pravila kluba moraju biti PDF datoteka do 5 MB.

//42111 fees DTOs (task 12)
42111=Plan članarine nije ispravno naveden: provjerite naziv, iznos, ritam, mjesece i dan dospijeća.
42112=Razdoblje nije ispravno navedeno (godina i mjesec).
42113=Popust, oslobođenje ili drugi plan nisu ispravno navedeni.
42114=Iznos ili datum dospijeća nisu ispravno navedeni.
42115=Upišite razlog (najmanje 3 znaka).
42116=Početno stanje nije ispravno navedeno: provjerite iznos i datum.
42117=Oznaka plana, obračuna, stavke ili terećenja nije ispravna.
42118=Filtar terećenja nije ispravan.
42119=Odabir uplatnica nije ispravan (razdoblje, obračun, grupa ili jezik).
42120=Uvoz izvatka nije ispravno naveden: odaberite žiro račun kluba i stupce datoteke.
42121=Odluka o stavci izvatka nije ispravno navedena (član ili vrsta prihoda).
42122=Raspodjela uplate nije ispravno navedena (terećenja i iznosi).
42123=Uplata u gotovini nije ispravno navedena: provjerite iznos, datum i ime uplatitelja.
42124=Upišite razlog (najmanje 3 znaka).
42125=Odabir uplata nije ispravan (način, stanje, razdoblje ili jezik).
42126=Oznaka izvatka, stavke ili uplate nije ispravna.
42127=Koraci podsjetnika nisu ispravni: provjerite dane, način slanja i tekst (dopuštena polja: {{club}}, {{member}}, {{amount}}, {{due}}).
42128=Pauza podsjetnika nije ispravno navedena: upišite datum završetka i razlog (najmanje 3 znaka).
42129=Odabir dužnika ili podsjetnika nije ispravan (grupa, dan, korak ili jezik).
42130=Oznaka pauze nije ispravna.

// 42131-42135 the calendar's DTOs (task 16)
42131=Događaj nije ispravno naveden: provjerite vrstu, grupe, mjesto, vrijeme i ponavljanje.
42132=Odabir termina nije ispravan (razdoblje od najviše 100 dana, dan ili oznaka).
42133=Opseg promjene nije ispravan: samo ovaj termin, ovaj i sljedeći ili svi, uz dan termina.
42134=Odgovor nije ispravno naveden: dan termina, član i "Dolazim" ili "Ne dolazim".
42135=Upišite razlog otkazivanja (od 2 do 200 znakova).

// 42136-42139 attendance's DTOs (task 17)
42136=Evidencija nije ispravno navedena: dan termina, član ili trener, oznaka (prisutan, odsutan, ispričan, kasni) i vrijeme dodira; najviše 300 oznaka.
42137=Odabir nije ispravan: razdoblje od najviše godinu dana i grupa (za izvoz u Excel odaberite grupu).
42138=Upišite barem 2 znaka imena, prezimena ili broj člana.
42139=Dan termina nije ispravan (GGGG-MM-DD).

// 42141-42149 the chat's DTOs (task 18)
42141=Poruka nije ispravna: upišite od 1 do 4000 znakova.
42142=Anketa nije ispravna: pitanje, od 2 do 10 različitih odgovora (do 100 znakova) i vrijeme zatvaranja u budućnosti.
42143=Ta reakcija nije ponuđena.
42144=Razgovor nije ispravno naveden: klub, naziv (od 2 do 80 znakova) i osobe.
42145=Prijava nije ispravna: odaberite razlog; napomena najviše 1000 znakova (riješeno: od 3 do 1000 znakova).
42146=Prijava zabrinutosti nije ispravna: odaberite klub i opišite od 10 do 4000 znakova.
42147=Upišite razlog otvaranja, od 10 do 500 znakova.
42148=Oznaka razgovora, poruke ili kluba nije ispravna.
42149=Odaberite uključeno ili isključeno.

// 42150-42159 the club's announcements' DTOs (task 19)
42150=Oznaka obavijesti, privitka ili kluba nije ispravna.
42151=Publika nije ispravna: klub, sekcije ili grupe.
42152=Odaberite uključeno ili isključeno.
42153=Naslov obavijesti: od 3 do 120 znakova, u jednom retku.
42154=Tekst obavijesti: od 1 do 5000 znakova.
42155=Razlog povlačenja: najviše 200 znakova.
42156=Pretraga nije ispravna.
42157=Postavka nije ispravna: klub i uključeno ili isključeno.

// 42160-42164 medical certificates and the sensitive-data log's DTOs (task 20)
42160=Oznaka člana, pregleda, grupe ili termina nije ispravna.
42161=Datum pregleda mora biti u obliku GGGG-MM-DD.
42162=Datum "vrijedi do" mora biti u obliku GGGG-MM-DD.
42163=Filtar popisa nije ispravan: grupa i stanje.
42164=Razdoblje evidencije uvida nije ispravno: od, do, član i vrsta.

// 42165-42173 the coach register's and criminal-record certificates' DTOs (task 21)
42165=Oznaka kluba, trenera, prijedloga, uvjerenja, zabrane ili osobe nije ispravna.
42166=Datum mora biti u obliku GGGG-MM-DD.
42167=Podatak o treneru nije ispravan: razina 1–5, broj do 30 znakova, licencija do 40, sati 0–2000, ime mentora do 101 znaka.
42168=Vrsta zabrane, korak, stanje ili razlog ukidanja nije ispravan.
42169=Vrsta osobe nije ispravna: volonter, vozač, uprava ili drugo.
42170=Odaberite da ili ne.
42171=Odluka o prijedlogu: prihvati ili odbij, razlog najviše 200 znakova u jednom retku.
42172=Pretraga: najviše 60 znakova.
42173=Razdoblje za novo posebno uvjerenje: od 1 do 36 mjeseci.

// 42174-42182 the treasury's DTOs (task 22)
42174=Oznaka kluba, računa, unosa ili priloga nije ispravna.
42175=Datum mora biti u obliku GGGG-MM-DD.
42176=Unos nije ispravan: vrsta kretanja (primitak, izdatak, prijenos), iznos u centima od 1 do 100.000.000, vrsta, opis do 300 znakova, partner do 140, broj računa do 60.
42177=OIB partnera nije ispravan.
42178=Mjesec mora biti u obliku GGGGMM.
42179=Filtar unosa nije ispravan: račun, vrsta kretanja, vrsta, stanje, razdoblje i pretraga do 60 znakova.
42180=Razlog storna: od 3 do 300 znakova.
42181=Izvoz: format csv, xlsx ili zip i razdoblje od – do (GGGG-MM-DD).
42182=Početno stanje: iznos u centima i datum (GGGG-MM-DD).

// 42183-42185 the books' DTOs (task 23)
42183=Razdoblje knjige: od – do u obliku GGGG-MM-DD, jezik hr ili en.
42184=Knjiga mora biti knjiga blagajne (cash) ili knjiga primitaka i izdataka (receipts).
42185=Format knjige: pdf ili xlsx; potvrda knjigovođe: 1 ili 0.

// 42186-42195 Glas kluba's DTOs: polls and the register of decisions (task 24)
42186=Neispravan broj ankete, odluke ili priloga.
42187=Publika ankete: obuhvat (cijeli klub, sekcije ili grupe), popis sekcija ili grupa i koga pitate (roditelje, igrače, trenere, upravu).
42188=Pitanje ankete: od 3 do 300 znakova, u jednom retku.
42189=Ponuđeni odgovori: od 2 do 10, svaki do 120 znakova.
42190=Postavke ankete: jedan ili više odgovora, s imenom ili anonimno, rezultati nakon odgovora ili nakon zatvaranja i vrijeme zatvaranja.
42191=Odgovor na anketu: odaberite ponuđeni odgovor.
42192=Odluka: tijelo (skupština, upravni odbor ili predsjednik), vidljivost (uprava ili svi članovi) i vrsta promjene (ispravak ili stavljanje izvan snage).
42193=Odluka: naslov od 3 do 200 znakova, tekst do 20.000 znakova, sjednica do 120 znakova.
42194=Datum odluke u obliku GGGG-MM-DD.
42195=Knjiga odluka: godina, pretraga do 60 znakova, izvoz u formatu pdf ili xlsx, jezik hr ili en.

// 42196-42199 Home, the child's page, Danas and the obligations list's DTOs (task 25)
42196=Neispravan broj kluba, osobe ili obveze.
42197=Odluka o obvezi: stanje (obavljeno, odbačeno ili ponovno otvoreno), razlog s popisa i napomena do 300 znakova.
42198=Popis obveza: otvorene, zatvorene ili sve.
42199=Danas: termini 0 ili 1.

// 42200-42203 data rights and the club's exit: DTOs (task 26)
42200=Neispravan broj kluba ili izvoza.
42201=Razlog zatvaranja: do 500 znakova.
42202=Osjetljivi podaci u izvozu: 0 ili 1.

// 42204-42209 sports and what they switch on: DTOs (task 69)
42204=Odaberite sport s popisa.
42205=Sportovi kluba: najviše 10, svaki sport s popisa; za Ostalo upišite naziv (2 do 60 znakova).
42206=Neispravan modul kluba.
42207=Uključeno: 0 ili 1.
42208=Sport: oznaka od 2 do 30 malih slova ili znamenki, nazivi od 2 do 60 znakova, vrsta (momčadski, s reketom, pojedinačni), interval od 1 do 24 mjeseca.
42209=Neispravan broj sporta.

// 42210-42215 courts and the booking calendar: DTOs (task 70)
42210=Neispravan broj terena, razdoblja, blokade ili rezervacije.
42211=Neispravan datum ili vrijeme.
42212=Teren: naziv do 100 znakova, podloga s popisa, 0 ili 1.
42213=Pravila rezervacija: neispravan broj.
42214=Rezervacija: za koga i najviše 3 igrača.
42215=Razlog ili naziv: neispravna duljina.

// 42216-42218 court prices: DTOs (task 71)
42216=Cijena terena: dani u tjednu, od-do na pola sata, datumi i iznosi od 0 do 1.000,00 € po satu.
42217=Naplata terena: način, rok od 0 do 90 dana, kasno otkazivanje, nedolazak i granica duga.
42218=Neispravna oznaka (0 ili 1).

// 42219-42224 private lessons: DTOs (task 72)
42219=Neispravan broj sata, termina, vrste, paketa, trenera ili člana.
42220=Vrsta sata: naziv do 60 znakova, trajanje, igrači, cijena i paketi u dopuštenim granicama.
42221=Termini: datum i vrijeme (GGGG-MM-DD HH:MM), trajanje termina i ponavljanje.
42222=Postavke privatnih sati: neispravna vrijednost.
42223=Rezervacija sata: za koga, i najviše jedan način plaćanja (paket koji imate ili novi paket).
42224=Oznaka sata: held, no_show ili prazno.

// 42225-42229 the ladder: DTOs (task 73)
42225=Neispravan broj rang-liste, igrača, izazova, člana, rezervacije ili mjesta.
42226=Rang-lista: naziv do 60 znakova, sekcija, tko se upisuje i pravila kao cijeli brojevi.
42227=Odgovor na izazov: Prihvaćam s jednim do tri termina (GGGG-MM-DD HH:MM) ili Odbijam; odabir termina 1 do 3.
42228=Rezultat: setovi, predaja bez borbe ili predaja, setovi kao parovi brojeva 0 do 30, strana 1 ili 2.
42229=Razlog ili napomena do 300 znakova, i odluka: upheld, replaced ili void.

// 42230-42236 tournaments: DTOs (task 74)
42230=Neispravan broj turnira, discipline, prijave, meča, člana ili terena.
42231=Turnir: naziv do 80 znakova, sekcija, datumi (GGGG-MM-DD), trajanje meča u minutama, napomena do 300 znakova i stanje.
42232=Disciplina: naziv do 60 znakova, singl ili parovi, tko se prijavljuje, dob, broj prijava, rok, kotizacija i oblik.
42233=Prijava: igrač (član ili gost po imenu), partner u parovima, razlog do 200 znakova.
42234=Nositelji i ždrijeb: nositelji kao parovi prijave i broja, ili rang-lista i broj nositelja.
42235=Raspored: teren, početak (GGGG-MM-DD HH:MM) i "ne prije".
42236=Stanje discipline (open, closed ili cancelled) ili dan rasporeda (GGGG-MM-DD).

// 42237-42243 family slips, instalments, credits: DTOs (task 77)
42237=Neispravan broj zajedničke uplatnice, zahtjeva, povrata ili zajedničke uplate.
42238=Zajednička uplatnica: odaberite od 2 do 30 zaduženja.
42239=Rate: od 2 do 12 rata, svaka s datumom (GGGG-MM-DD) i iznosom u centima.
42240=Zahtjev za rate: broj rata od 2 do 12, napomena do 300 znakova; odgovor kluba od 3 do 300 znakova.
42241=Povrat pretplate: gotovina ili banka, iznos, primatelj (2 do 140 znakova), IBAN, opis do 140 znakova, datum (GGGG-MM-DD).
42242=Prijenos pretplate: član, iznos, platitelj koji je pristao, kako (osobno, telefonom, e-poštom, porukom) i kada (GGGG-MM-DD).
42243=Gotovina za obitelj: iznos, zaduženja s iznosima, čija je pretplata, tko je platio, datum.

// 42244-42246 the membership card: DTOs (task 78)
42244=Neispravna iskaznica: vrsta (u aplikaciji ili tiskana), oznaka i ključ.
42245=Razlog poništenja iskaznice: izgubljena, obnovljena u aplikaciji ili član otišao (samo uprava).
42246=Neispravan broj iskaznice ili člana.

// 42247-42254 a team's matches: DTOs (task 79)
42247=Utakmica: domaćin, gosti ili neutralno, natjecanje do 80 znakova, poluvremena / četvrtine i minute.
42248=Sastav: dan utakmice (GGGG-MM-DD) i najviše 40 igrača.
42249=Postava: igrači sastava, početna postava ili klupa, pozicija, broj dresa 0-99 i kada je igrači vide.
42250=Zapisnik utakmice: oznaka svakog unosa, vrsta (gol, karton, izmjena, dio igre), dio igre, minuta, igrač, vrijeme unosa; najviše 200 unosa.
42251=Rezultat: dva broja od 0 do 999, setovi kao 25:21 18:25.
42252=Uvoz rasporeda: momčad i CSV do 100 000 znakova.
42253=Neispravan dan, razdoblje ili momčad.
42254=Dobna granica za statistiku je od 12 do 18 godina.

// 42255-42265 votes 1, the statute's rules and the voter roll: DTOs (task 80)
42255=Pravila iz statuta: oznaka do 120 znakova, datum donošenja, barem jedna kategorija birača, tijela (skupština uvijek), svih šest vrsta odluka; tajna vrsta samo ako statut dopušta tajno glasanje.
42256=Svako pravilo koje nešto propisuje treba članak statuta: tko glasa, svako tijelo i njegov kvorum, elektroničko glasanje, članarina, maloljetnici, glas roditelja, punomoći i tajno glasanje.
42257=Glasanje: naslov od 3 do 200 znakova u jednom retku, vrsta odluke i početak glasanja.
42258=Ispravak popisa: ima ili nema pravo glasa i razlog od 3 do 300 znakova.
42259=Prigovor: član i obrazloženje od 5 do 500 znakova.
42260=Odluka o prigovoru: prihvaćam ili odbijam i obrazloženje od 3 do 300 znakova.
42261=Neispravan broj kluba, statuta, glasanja, člana ili prigovora.
42262=Članovi tijela: upravni ili nadzorni odbor i najviše 30 članova.
42263=Privola: da ili ne.
42264=Otkazivanje glasanja: razlog od 3 do 300 znakova.
42265=Povrat nacrta: napišite što ne odgovara statutu (3 do 300 znakova).
42266=Poziv na glasanje: kraj i prijedlozi (naslov 3 do 200 znakova, tekst do 5000, vrsta, mjesta i mogućnosti).
42267=Glasački listić: član i odgovor na svaki prijedlog.
42268=Neispravan broj glasanja ili priloga.
// 42269-42277 votes 3, sessions, rounds, paper, proxies, the minutes: DTOs (task 82)
42269=Poziv na sjednicu: tijelo, naslov od 3 do 200 znakova, mjesto, početak i dnevni red (1 do 30 točaka).
42270=Predsjedavajući, zapisničar i ovjerovitelji: član s popisa ili ime do 100 znakova.
42271=Prisutnost: član, način (iskaznica, ručno, sam), mjesto (dvorana ili na daljinu), glasa li na papiru, dolazak ili odlazak.
42272=Kod s iskaznice: očitajte ga ponovno.
42273=Krug glasanja: točka, trajanje od 1 do 30 minuta, razlog (prvi, jednak broj glasova, ponovno) i kandidati ponovljenog kruga.
42274=Zbroj s papira: za svaki odgovor i kandidata broj od 0 do 9999, broj listića i nevažećih.
42275=Punomoć: tko je daje, kome, i potpisani papir (PDF ili slika, do 10 MB).
42276=Zapisnik: tekst od 10 do 60 000 znakova; sken potpisanog zapisnika kao PDF ili slika do 20 MB.
42277=Upišite dan (GGGG-MM-DD) i napomenu do 300 znakova; razlog odgode od 3 do 300 znakova.
// 42278-42289 volunteers: DTOs (task 83)
42278=Akcija volontiranja: naziv od 3 do 120 znakova, opis, mjesto, dani (GGGG-MM-DD), vremena (SS:MM), broj ljudi, voditelj, vrsta usluge i oznake (0 ili 1).
42279=Stanje akcije: otvorena, zatvorena ili otkazana, uz razlog do 300 znakova.
42280=Odluka o prijavi: prihvati, odbij ili skini s akcije, uz napomenu do 300 znakova; volonter kojeg dodajete mora biti odabran.
42281=Volonter: član, korisnik ili osoba izvan kluba s imenom i prezimenom (do 50 znakova), datumom rođenja (GGGG-MM-DD), spolom i državljanstvom.
42282=Upišite dan potpisa ugovora (GGGG-MM-DD).
42283=Sati: dan (GGGG-MM-DD), od i do (SS:MM).
42284=Odgovor na sate: točno ili nije točno, uz razlog od 3 do 300 znakova.
42285=Trošak: vrsta (prijevoz, smještaj, prehrana, edukacija, ostalo), iznos u centima, dan, broj dokumenta i opis do 300 znakova.
42286=Potvrda: razdoblje od i do (GGGG-MM-DD) i osposobljavanje do 300 znakova.
42287=Godina od 2021. do ove godine i jezik (hr ili en).
42288=Prijava: član, datum rođenja, spol, državljanstvo i želi li ugovor; privola: da ili ne.
42289=Neispravan broj zapisa.

// 42290-42300 the club's subscription: DTOs (task 84)
42290=Klub ili uplata nisu ispravni.
42291=Provjerite što je klub odabrao i kako plaća.
42292=Datum nije ispravan.
42293=Iznos nije ispravan.
42294=Tekst je predug.
42295=Broj razdoblja ili dana nije ispravan.
42296=Upišite razlog (3 do 300 znakova).
42297=Provjerite brojeve i iznose.
42298=Provjerite postavke.
42299=IBAN nije ispravan.
42300=Provjerite klubove i način obavijesti.

// 43201-43202 the console's jobs page (audit/jobs.controller.ts)
43201=Posao nije ispravno označen.
43202=Dan mora biti u obliku GGGG-MM-DD.

//100100 Procedura : UserGetOnlyByEmail
1=Lozinka je pred istekom.
100102=Korisnik je neaktivan.
100103=Previše neuspješnih pokušaja prijave.
100104=Vrijeme korištenja lozinke je isteklo.
100105=Korisnik ne postoji.

//100200 Procedura : UserGetByEmail
1=Lozinka je pred istekom.
100201=Korisnik ne postoji.
100202=Korisnik je neaktivan.
100203=Previše neuspješnih pokušaja prijave.
100206=Rollback reset.
100207=Rollback set.
100208=Kriva lozinka.

//100300 Procedura : UserGet
100301=Korisnik ne postoji.

//100400 Procedura : UserPassTokenUpdate
10-Rollback
100401=Korisnik ne postoji.
100402=Korisnik je neaktivan.

// 100700 UserTokenSave
10 - Rollback
100701=Korisnik ne postoji.
100702=Korisnik je neaktivan.

// 100800 UserTokenGet
100801=Token ne postoji.
100802=Korisnik je neaktivan.

// 100900 UserRequestSave
10 - Rollback
100901=Korisnik već postoji.


10 - Rollback

10 - Rollback

10 - Rollback

10 - Rollback

10 - Rollback

// 102500 UserVerifyEmailToken
102501=Token ne postoji.
102502=Korisnik je već aktivan.

// 102600 UserSignUp
102601=Korisnik s tim e-mailom već postoji.

// 102700 UserSendVerification
102701=Korisnik s traženim e-mailom ne postoji.
102702=Korisnik s traženim e-mailom je već aktivan.

// 102900, 103100, 103200, 105400) are dead for the same reason and still say so.

// 107000 UserUpdateProfile
107001=Korisnik ne postoji.
107002=Email već postoji.
107003=E-mail se ne mijenja u profilu.

// 106700 UserUpdatePassword
10 - Rollback
106701=Korisnik ne postoji.

// 106800 UserUpdateSettings
10 - Rollback
106801=Korisnik ne postoji.

10 - Rollback

// 115200 AdminUsersList (admin console)
115202=Samo administrator može listati sve korisnike.
115203=Samo administrator može pregledati ili mijenjati tuđi račun.
115204=Taj korisnik ne postoji ili je račun obrisan.
115205=Tu postavku nije moguće mijenjati iz konzole.
115206=Vrijednost nije ispravna za tu postavku.
115207=Minimalna verzija ne smije biti iznad objavljene verzije te aplikacije.
115208=Taj uređaj za obavijesti ne postoji.
115209=Taj zapis ne postoji.
115210=Naziv ne smije biti prazan i može imati najviše 50 znakova.

// 1156xx Account data: export, deletion requests, erase (busLine's block). 115614 and
// 115647 are the "hand it over first" rule ported from weAndMe, moved from a family's owner to a club's president.
115601=Korisnik ne postoji.
115602=Kopija podataka je već zatražena. Pokušajte ponovno za 10 minuta.
115611=Korisnik ne postoji.
115612=Račun je već obrisan.
115613=Račun osoblja ne može tražiti brisanje.
115614=Jedini ste predsjednik kluba: prvo dodijelite ulogu predsjednika drugoj osobi.
115621=Nema otvorenog zahtjeva za brisanje.
115631=Samo administrator.
115641=Samo administrator.
115642=Korisnik ne postoji.
115643=Email se ne podudara.
115644=Nema izvoza podataka.
115645=Račun je već obrisan.
115646=Račun osoblja se ne može obrisati.
115647=Račun je jedini predsjednik kluba koji nije zatvoren: prvo se uloga predaje drugoj osobi.
115648=Greška baze podataka, ništa nije obrisano.
115651=Samo administrator.
115652=Nema otvorenog zahtjeva.
115653=Nedopušteni status.
115654=Ta slika profila ne postoji.
115655=Slika profila mora biti JPEG, PNG, WebP ili HEIC do 10 MB.
115656=Slika profila nije spremljena, pokušajte ponovno.
115657=Ta prijava ne postoji ili je već odjavljena.
115658=Trenutna lozinka nije ispravna.
115659=Previše pogrešnih lozinki, pokušajte ponovno za 15 minuta.
115660=Upišite trenutnu lozinku.
115661=Nepoznata vrsta dokumenta.
115662=Verzija dokumenta nedostaje.
115663=Za otvaranje računa potrebno je prihvatiti Uvjete korištenja i Pravila privatnosti.
115664=Veličina teksta mora biti mala, normalna ili velika.
115665=Neispravna postavka.
115672=Ta obavijest ne postoji.
115673=Obavijest nije ispravna: potreban je engleski tekst, naslov u svakom jeziku i kraj nakon početka.
115674=Podaci drugog korisnika nisu dostupni.

// 1036xx The reminder queue (Reminders/*.sql)
103601=Podsjetnik nema vrijeme ili primatelja.
103602=Podsjetnike nije moguće preuzeti.

// 1170xx Clubs: access, the status guard, roles (Clubs/*.sql)
117001=Klub ne postoji ili u njemu nemate ulogu.
117002=Vaša uloga u klubu to ne dopušta.
117003=Klub je zatvoren: podaci se više ne mogu mijenjati.
117004=Klub je privremeno zaustavljen: podaci se mogu samo čitati.
117005=U tom klubu nemate ulogu.
117006=Vrijednost nije ispravna (uloga, pravni oblik, vrsta ili status).
117007=Trener i voditelj ekipe moraju imati barem jednu grupu, i to grupu ovog kluba.
117008=Taj prijelaz statusa kluba nije dopušten.
117009=Klub je još u pripremi: roditeljima se ništa ne šalje dok ne postane aktivan.
117010=Promjena nije spremljena, pokušajte ponovno.
117011=OIB nije ispravan.
117012=Uloga ne postoji ili nije u vašem klubu.
117013=Klub s tim OIB-om već postoji.
117014=Ta adresa stranice kluba je zauzeta.
117015=Klub mora imati predsjednika: prvo dodijelite ulogu drugoj osobi.
117016=Datoteku nije moguće spremiti.
117017=Datoteka ne postoji.
117018=Taj IBAN je već upisan za klub.
117019=Zapis ne postoji u tom klubu.
117020=Nema ispravnih podataka za promjenu.
// 117021-117032 club onboarding (Rno/*.sql, ClubRequests/*.sql, Clubs/Club{Checklist,GoActive,Section,Place,Safeguarding}*.sql)
117021=Klub s tim OIB-om već koristi Na Terenu: zamolite predsjednika kluba da vam pošalje pozivnicu.
117022=Zahtjev za taj klub već čeka odobrenje.
117023=Zahtjev ne postoji ili je već riješen.
117024=Za odobrenje je potreban potpisani ugovor o obradi podataka s priloženim PDF-om.
117025=Klub još ne može postati aktivan: nisu ispunjene sve obavezne stavke pokretanja.
117026=Klub može postati aktivan samo dok je u pripremi.
117027=Osoba za zaštitu djece mora imati ulogu u klubu.
117028=Taj sport ili taj naziv već je upisan za klub.
117029=Imate previše zahtjeva koji čekaju odobrenje.
117030=Datoteka nije CSV registra: nema stupce OIB i Naziv ili nema nijedan ispravan redak.
117031=Učitavanje nije pronađeno ili je isteklo: učitajte datoteku ponovno.
117032=Previše pretraga. Pričekajte minutu.

// 1171xx Invitations (Invites/*.sql; club roles and guardian links)
117101=Pozivnica ne vrijedi: iskorištena je, povučena ili je istekla.
117102=Ta e-mail adresa već ima račun: prijavite se i prihvatite pozivnicu.
117103=Pozivnica je poslana na drugu e-mail adresu.
117104=E-mail adresa nije upisana ili nije potvrđena.
117106=Tu pozivnicu ne možete povući.
117111=Previše pokušaja. Pričekajte minutu.

// 1173xx Persons and guardian links (Persons/*.sql, Guardians/*.sql)
117301=Osoba ne postoji ili niste s njom povezani.
117302=To može samo roditelj ili skrbnik, ne pratnja.
117303=Dijete već ima najveći broj odraslih osoba (6).
117304=Roditelj ili skrbnik ne može ukloniti drugog roditelja ili skrbnika.
117305=Veza s djetetom ne postoji.
117306=Ta osoba je već povezana s djetetom.
117307=Vlastiti račun moguć je tek od navršenih 16 godina.
117308=Ne možete pozvati sami sebe.
117309=Popis djece nije ispravan.
117310=Promjena nije spremljena, pokušajte ponovno.
117311=Odnos ili razina nisu ispravni.
117312=Ime i datum rođenja djeteta su obavezni; dijete mora biti mlađe od 18 godina.
117313=Razina roditelja ili skrbnika ne mijenja se: mijenjati se može samo pratnja.
117314=Dijete već ima vlastiti račun.
117315=Taj račun već ima djecu ili roditelje u aplikaciji i ne može postati račun djeteta.
117316=Dosegnut je najveći broj djece na jednom računu.

// 1174xx The club's plan and subscription (ClubPlanCheck, Subscriptions/*.sql; task 84). 117401 and 117403 are read in the phone app too: a neutral sentence, never a price
117401=Ova je cjelina sada samo za čitanje: sve se vidi i može izvesti, a novo se ne upisuje.
117402=Odabir ne postoji.
117403=Tereni su sada samo za čitanje: sve se vidi i može izvesti, a novo se ne upisuje.
117405=Neki klubovi još nisu obaviješteni barem 30 dana prije. Pogledajte popis.
117406=Pilot mora imati završni dan, najviše godinu dana od danas.
117407=Klub mora biti obaviješten barem 30 dana prije tog dana.
117408=Klub nema što platiti.
117409=Netko je u međuvremenu upisao promjenu. Osvježite stranicu.
117410=Provjerite dan uplate (ne u budućnosti) i broj razdoblja.
117411=Uplata ne postoji.
117412=Poništiti se može samo zadnja uplata.
117413=Upišite razlog (3 do 300 znakova).
117414=Provjerite dan (najranije sutra), granice i iznose.
117415=Provjerite postavke.
117416=Uplatnice sada nema.

// 1175xx seasons, groups, members and the members list (Structure/*.sql, Members/*.sql; task 08)
117501=Član ne postoji ili nije u vašem klubu ili grupi.
117502=Podaci člana nisu ispravni: provjerite ime i datume (datum ne može biti u budućnosti, a pristupanje ni prestanak prije rođenja odnosno pristupanja).
117503=Član s tim OIB-om već je upisan u klub.
117504=Taj članski broj je već zauzet.
117505=Grupa nije aktivna grupa tekuće sezone ovog kluba ili je ne smijete vidjeti.
117506=Sezona nije ispravna: upišite naziv, završetak mora biti nakon početka, a nova sezona mora početi nakon tekuće.
117507=Sezona s tim nazivom već postoji.
117508=Grupa nije ispravna: upišite naziv, a godište "od" ne može biti nakon godišta "do".
117509=Grupa s tim nazivom već postoji u toj sezoni.
117510=Klub još nema tekuću sezonu: prvo dodajte sezonu.
117511=Članstvo je prestalo: prvo vratite člana u klub.
117513=Popis članova mogu vidjeti samo punoljetni članovi kluba.
117514=Trener mora imati aktivnu ulogu trenera ili voditelja ekipe u ovom klubu.
117515=Datum popisa ne može biti u budućnosti.
117516=OIB nije moguće spremiti: ključ za šifriranje nije postavljen na poslužitelju.
117517=U grupi su članovi: prvo ih premjestite u drugu grupu.
// 117521-117531 the import of members from Excel and CSV (task 09)
117521=Datoteku nije moguće pročitati: uvoz prima Excel (.xlsx) i CSV.
117522=Datoteka je prazna: treba imati redak s nazivima stupaca i barem jedan redak s članom.
117523=Datoteka ima previše redaka (najviše 5000): podijelite je na više datoteka.
117524=Stari oblik .xls nije podržan: u Excelu odaberite Spremi kao i oblik .xlsx.
117525=Taj uvoz ne postoji ili nije uvoz vašeg kluba.
117526=Taj je uvoz već primijenjen ili je istekao: učitajte datoteku ponovno.
117527=Odaberite stupac s imenom ("Ime" ili "Ime i prezime", ne oboje); jedno polje smije imati samo jedan stupac.
117528=Popis članova promijenio se nakon provjere: ponovite provjeru pa primijenite uvoz.
117529=U datoteci nema novih ni promijenjenih članova: nema se što uvesti.
117530=Datoteka tog uvoza više se ne čuva.
117531=Datoteku nije moguće spremiti na poslužitelj: pokušajte ponovno.
// 117541-117557 guardians, invitations and claims (task 10)
117541=Članstvo tog člana je prestalo: obratite se tajniku kluba.
117542=Ta je osoba već povezana s drugim članom ovog kluba.
117543=Taj je član već povezan s drugim korisničkim računom.
117544=Član je punoljetan: s kartonom se može povezati samo on sam.
117545=Odabrano dijete ne odgovara članu: ime ili datum rođenja se razlikuju.
117546=Ta je osoba već povezana s tim članom.
117547=Odaberite jeste li mama, tata ili skrbnik.
117548=Kod za povezivanje nije ispravan, već je iskorišten ili je istekao. Zatražite novo pismo od tajnika kluba.
117549=Upišite razlog (najmanje 3 znaka).
117550=Previše pogrešnih kodova. Pokušajte ponovno za sat vremena.
117551=Zahtjev ne postoji ili je već riješen.
117552=Zahtjev nije ispravno upisan: provjerite polje i vrijednost.
117553=Vlastiti račun člana moguć je tek od navršenih 16 godina, a klub mora imati upisan datum rođenja člana.
117554=Odaberite članove (najviše 500 odjednom).
117555=Platitelj mora biti odrasla osoba povezana s tim članom.
117556=Kod nije moguće izraditi: ključ za šifriranje nije postavljen na poslužitelju.
// 117561-117581 the sign-up form, sign-up requests and consents (mysql/proc/Signup, mysql/proc/Consents; task 11). 117561 is a 404.
117561=Stranica kluba nije pronađena.
117562=Ovaj klub trenutačno ne prima upise putem obrasca.
117563=Obrazac nije ispravno ispunjen: provjerite svrhe privola i pitanja.
117564=Upišite ime i datum rođenja djeteta. Dijete mora biti mlađe od 18 godina.
117565=Za vlastiti upis morate upisati datum rođenja i imati navršenih 18 godina. Maloljetnika upisuje roditelj ili skrbnik.
117566=Ta je osoba već član ovog kluba.
117567=Zahtjev za upis te osobe već čeka odgovor kluba.
117568=Ta grupa trenutačno ne prima nove članove.
117569=Ta grupa je za drugo godište.
117570=Za upis je potrebno potvrditi obavijest o obradi podataka i prihvatiti pravila kluba.
117571=Imate previše otvorenih zahtjeva za upis.
117572=Taj zahtjev za upis ne postoji ili više nije otvoren.
117573=Do 18. godine privole potpisuje roditelj ili skrbnik.
117574=Član je punoljetan: privole potpisuje sam, iz svog računa.
117575=Privola nije ispravno navedena.
117576=Upišite obrazloženje, pitanje ili odgovor.
117577=Odaberite grupu u koju se član upisuje.
117579=Klub nije priložio pravila kao datoteku.
117580=Datoteku nije moguće spremiti.
117581=Klub nije postavio pitanje na koje biste odgovorili.

//117601 fee plans and charges (task 12)
117601=Taj plan članarine ne postoji.
117602=Podaci plana nisu ispravni: provjerite naziv, vrstu prihoda, iznos, ritam, mjesece i dan dospijeća (1 do 28).
117603=Odabrana grupa ne pripada sezoni tog plana.
117604=Klub je dosegnuo najveći broj planova članarine (8999).
117605=Razdoblje nije ispravno: odaberite godinu i mjesec.
117606=Taj obračun ne postoji.
117607=Obračun je već izdan i više se ne mijenja.
117608=Ta stavka obračuna ne postoji.
117609=To terećenje ne postoji.
117610=Član već ima terećenje za taj plan i to razdoblje.
117611=Terećenje na koje je evidentirana uplata se ne mijenja: stornirajte ga i izdajte novo.
117612=Upišite razlog (najmanje 3 znaka).
117613=Terećenje je već plaćeno, stornirano ili otpisano, pa to nije moguće.
117614=Član je istupio iz kluba: novo terećenje nije moguće.
117615=Popust, oslobođenje ili drugi plan nisu ispravno upisani: provjerite iznos ili postotak, datume, razlog i plan.
117616=Taj popust ili oslobođenje ne postoji ili je već ukinut.
117617=Član već ima početno stanje. Stornirajte ga uz razlog pa upišite novo.
117618=Iznos nije ispravan: mora biti veći od nule (i datum ne smije biti u budućnosti).
117619=Poziv na broj nije moguće složiti: članski broj ili broj plana je predug.
117620=U obračunu nema ničega za izdati.
117621=Na terećenje je evidentirana uplata: najprije poništite povezivanje te uplate, pa stornirajte terećenje.
117622=Datoteka početnih stanja nedostaje, prevelika je (najviše 1 MB) ili ima više od 2000 redaka.
117623=U datoteci nisu pronađeni stupci "Članski broj" i "Iznos".

// 1176xx HUB-3A slips (task 13)
117624=Klub nema zadani žiro račun, pa uplatnice nije moguće izraditi. Predsjednik ga dodaje u Postavke kluba → Žiro računi.
117625=Ta uplatnica ne postoji. Provjerite poveznicu iz e-pošte.
117626=Za to terećenje nema uplatnice: plaćeno je, stornirano, otpisano ili zamijenjeno novim.
117627=Klub trenutačno ne prima uplate kroz aplikaciju.
117628=Previše uplatnica za jedan PDF (najviše 1000): suzite odabir po razdoblju, grupi ili obračunu.

// 1176xx bank statements, matching, payments and cash (task 14)
117631=Taj izvadak ne postoji.
117632=Odaberite aktivni žiro račun kluba.
117633=Izvadak je za drugi račun: IBAN u datoteci nije odabrani žiro račun kluba.
117635=Ta stavka izvatka ne postoji.
117636=Stavka je već uparena, označena ili je isplata, pa to nije moguće.
117637=Odabrani član nije član tog kluba.
117638=Odaberite vrstu prihoda: ulaznice, šank, najam, sponzorstvo, donacija, potpora ili ostalo.
117639=Ta uplata je već poništena.
117640=Datum uplate ne smije biti u budućnosti ni stariji od godinu dana.
117641=Raspodjela ne odgovara: svako terećenje mora biti otvoreno terećenje tog člana, iznos najviše koliko je otvoreno, a ukupno najviše iznos uplate.
117642=Ta uplata ne postoji.
117643=Datoteka nije ispravan izvadak camt.053 (ISO 20022 XML u UTF-8).
117644=Datoteka sadrži DOCTYPE ili entitete i iz sigurnosnih razloga nije učitana.
117645=Datoteka izvatka je prevelika (najviše 5 MB) ili ima više od 5000 stavaka.
117646=Izvadak nije u eurima.
117647=Datoteka sadrži izvatke više računa: uvezite izvadak jednog računa.
117648=Stupci izvatka nisu odabrani: potrebni su datum i iznos (ili uplata i isplata).
117649=Redak izvatka nije moguće pročitati (datum ili iznos): provjerite odabrane stupce.
117650=Datoteku izvatka nije moguće spremiti ni pročitati.
117651=U datoteci nema nijedne knjižene stavke.
117652=Datoteka nije izvadak: učitajte camt.053 (XML) ili CSV / Excel izvoz iz internetskog bankarstva.
117653=Potvrda o uplati izdaje se samo za uplatu u gotovini.

// 117661-117664 reminders and debtors (task 15)
117661=Nema takve pauze podsjetnika u vašem klubu.
117662=Koraci podsjetnika nisu ispravni: dani izvan dopuštenog raspona, opomena nije nakon podsjetnika ili uključeni korak nema način slanja.
117663=Pauza mora završiti nakon današnjeg dana, najkasnije za godinu dana, i imati razlog.
117664=Ta pauza podsjetnika je već završena.

// 117701-117719 the calendar and RSVP (task 16; 403: 117701, 117702, 117712)
117701=Ne možete uređivati termine tih grupa: trener uređuje termine svojih grupa, tajnik i predsjednik sve.
117702=Nema takvog termina u vašem klubu.
117703=Grupa nije ispravna: odaberite barem jednu aktivnu grupu tekuće sezone kluba.
117704=To mjesto nije na popisu mjesta kluba.
117705=Vrijeme nije ispravno: završetak mora biti nakon početka, a termin traje najviše 14 dana.
117706=Ponavljanje nije ispravno: odaberite dane u tjednu i datum završetka, najviše godinu dana od prvog termina.
117707=Toga dana taj događaj nema termina.
117708=Termin je otkazan.
117709=Za ovaj termin ne prijavljuje se dolazak.
117710=Rok za odgovor je prošao: javite se treneru.
117711=Termin je završio: odgovor se više ne može upisati.
117712=Ne možete odgovoriti za tog člana na ovom terminu.
117713=Upišite razlog zašto član ne dolazi.
117714=Na termin je netko već odgovorio: otkažite ga umjesto brisanja.
117715=Termin se može premjestiti najviše 7 dana od svog dana.
117716=Termin je već otkazan, ili nije otkazan pa ga nema što vratiti.
117717=Podaci termina nisu ispravni: vrsta, opseg promjene, rok za odgovor (najviše 14 dana) ili okupljanje (najviše 4 sata prije).
117718=Upišite razlog otkazivanja.
117719=Razdoblje nije ispravno: najviše 100 dana.

// 117721-117735 attendance (task 17; 403: 117721, 117728)
117721=Evidenciju dolazaka tog termina vode treneri njegovih grupa, tajnik i predsjednik.
117722=Termin je otkazan: za njega se ne vodi evidencija dolazaka.
117723=Evidencija dolazaka otvara se na dan termina.
117724=U ovom klubu voditelji ekipe ne vode evidenciju dolazaka (postavka kluba).
117725=Rok od 7 dana za izmjenu evidencije je prošao: ispravak upisuje tajnik ili predsjednik.
117726=Član nije na popisu ovog termina: dodajte ga kao gosta.
117727=Oznaka nije ispravna: član je prisutan, odsutan, ispričan ili kasni; trener je prisutan ili nije.
117728=Ne možete vidjeti evidenciju te grupe: trener vidi svoje grupe, tajnik i predsjednik sve.
117729=Razdoblje nije ispravno: najviše godinu dana.
117730=Za termin je vođena evidencija dolazaka: otkažite ga umjesto brisanja.
117731=Ta osoba nema ulogu trenera ili voditelja ekipe u klubu.
117732=Gost mora biti član kluba u nekoj od njegovih grupa na dan termina.
117733=Previše oznaka odjednom (najviše 300).
117734=Upišite barem 2 znaka imena, prezimena ili broj člana.
117735=Odaberite grupu za izvoz.

// 117801-117845 the chat with the safeguarding rules (task 18; 403: 117801, 117812, 117816, 117823, 117829, 117832, 117833, 117835, 117837, 117838, 117839, 117841)
117801=Nema takvog razgovora ili niste u njemu.
117802=Razgovor je zatvoren: može se čitati, ali ne i pisati.
117803=Poruka je prazna.
117805=Ne možete otvoriti razgovor sa sobom.
117806=Privatni razgovor odrasle osobe i maloljetnika nije dopušten: pošaljite poruku igraču i roditeljima.
117807=Razgovor dvaju roditelja moguć je samo unutar iste grupe i ako ga klub dopušta.
117808=Takav privatni razgovor nije dopušten: privatno se dopisuju osoblje kluba i odrasli, a roditelji iste grupe ako klub dopušta.
117809=Ta osoba nije u razgovorima kluba.
117810=Fotografije u razgovorima s maloljetnicima u ovom klubu nisu uključene.
117811=Pošaljite od 1 do 10 fotografija, svaku do 20 MB.
117812=Nema takve fotografije ili je ne možete vidjeti.
117813=Za sve možete obrisati samo svoju poruku.
117814=Poruku za sve možete obrisati najkasnije 24 sata nakon slanja.
117815=Sistemsku poruku nije moguće obrisati ni prijaviti.
117816=Nema takve poruke ili je ne možete vidjeti.
117817=Anketa treba imati od 2 do 10 različitih odgovora.
117818=Vrijeme zatvaranja ankete mora biti u budućnosti.
117819=Anketa je zatvorena.
117820=Odgovor ankete nije ispravan (samo jedan odgovor ili odgovor koji ne postoji).
117821=Anketu zatvara samo osoba koja ju je postavila.
117823=Razgovore otvara samo osoblje kluba.
117824=Upišite naziv razgovora (od 2 do 80 znakova).
117825=Odaberite osobe koje su u razgovorima kluba (pratnja nije u razgovorima).
117826=Roditelj ili skrbnik maloljetnog člana ne može biti uklonjen niti izaći iz razgovora u kojem je njegovo dijete; može ga utišati.
117827=Taj razgovor prati popis kluba: ne može se napustiti, preimenovati ni obrisati.
117828=Članove i naziv razgovora mijenja osoblje kluba u razgovoru.
117829=Poruku igraču i roditeljima šalje trener igračeve grupe, tajnik ili predsjednik.
117830=Igrač nema roditelja ili skrbnika s korisničkim računom kojemu se može pisati.
117831=Odaberite razlog prijave.
117832=Nema takve prijave ili je ne možete vidjeti.
117833=Kopiju obrisane poruke otvara samo osoba za zaštitu djece u klubu.
117834=Upišite razlog (od 10 do 500 znakova).
117835=Nema takve kopije ili je istekla (čuva se 90 dana).
117836=Opišite zabrinutost (od 10 do 4000 znakova).
117837=Niste u tom klubu.
117838=Nema takve prijave zabrinutosti ili je ne možete vidjeti.
117839=Prijave vide samo osoba za zaštitu djece i predsjednik kluba.
117840=Promjena nije spremljena, pokušajte ponovno.
117841=Razgovor roditelja grupe uključuju predsjednik, tajnik ili trener te grupe.
117842=Maloljetni član može biti u razgovoru samo uz roditelja ili skrbnika s korisničkim računom.
117843=Igrač je punoljetan: pošaljite mu poruku izravno.
117844=Poruke trenutno nije moguće spremiti (ključ za šifriranje nije postavljen).
117845=Fotografiju nije moguće spremiti.

// 11785x the club's announcements (task 19)
117851=Obavijesti pišu predsjednik, tajnik i treneri.
117852=Trener piše obavijesti samo svojim grupama (ne upravi).
117853=Odaberite sekcije ili grupe kluba iz tekuće sezone.
117854=Odaberite kome je obavijest: roditeljima, igračima, trenerima ili upravi.
117855=U odabranoj publici nema nikoga.
117856=Nema takve obavijesti ili je ne možete vidjeti.
117857=Obavijest mogu ispraviti ili povući samo njezin autor, predsjednik i tajnik.
117858=Povučena obavijest ne može se ispraviti.
117859=Tko je pročitao obavijest vide samo njezin autor, predsjednik i tajnik.
117860=Nema takvog privitka ili ga ne možete otvoriti.
117861=Niste povezani s tim klubom.
117862=Privitak: najviše 5 datoteka, svaka PDF ili slika do 10 MB.
117863=Privitak trenutno nije moguće spremiti ni otvoriti.
117869=Obavijest nije spremljena, pokušajte ponovno.

// 117871-117889 medical certificates and the sensitive-data log (task 20)
117871=Liječničke svjedodžbe vide predsjednik, tajnik i treneri grupe člana.
117872=Liječničke podatke djeteta vide samo roditelji i skrbnici, ne pratnja.
117873=Datum pregleda ne smije biti u budućnosti ni stariji od 5 godina.
117874=Datum "vrijedi do" može biti samo između dana pregleda i izračunatog datuma (može se skratiti, ne i produljiti).
117875=Nema takvog pregleda ili ga ne možete vidjeti.
117876=Upis može promijeniti ili obrisati samo roditelj koji ga je unio, dok ga klub ne potvrdi; potvrđuje samo klub.
117877=Taj upis je već potvrđen ili ga je unio klub.
117878=Evidenciju uvida u osjetljive podatke vidi samo predsjednik kluba.
117879=Član je istupio iz kluba: novi pregled se ne upisuje.
117881=Nema takve grupe ili nije vaša.
117882=Nema takvog termina ili nije vašeg kluba.
117883=Razdoblje evidencije uvida: od – do, najviše godinu dana.
117884=Stanje u popisu nije ispravno.
117889=Liječnička svjedodžba nije spremljena, pokušajte ponovno.

// 117891-117919 the coach register and criminal-record certificates (task 21)
117891=Nije pronađeno.
117892=Zabranu rada s djecom upisuje, mijenja i ukida samo predsjednik kluba; on dodaje i osobe kojima treba uvjerenje.
117893=Ta osoba nije povezana s klubom (uloga, član ili roditelj člana).
117894=Nema takvog uvjerenja ili zabrane.
117895=Ova osoba trenutno ne može biti u grupi s maloljetnicima. Obratite se predsjedniku kluba.
117896=Datumi uvjerenja: nijedan u budućnosti ni stariji od 10 godina; zahtjev nakon privole, uvjerenje nakon zahtjeva; barem jedan datum.
117897=Izdano uvjerenje upisuje se samo kao "uredno". Ako nije uredno, predsjednik upisuje zabranu rada s djecom.
117898=Iduća provjera može biti samo nakon datuma izdavanja, najkasnije za razdoblje kluba (može se skratiti, ne i produljiti).
117899=Uvjerenje se traži samo uz privolu osobe: upišite datum privole.
117900=Za tu osobu zabrana je već upisana.
117901=Datum zabrane ili koraka: ne u budućnosti, najviše godinu dana unatrag i ne prije početka zabrane.
117902=Ta je zabrana već ukinuta.
117903=Vrsta zabrane, korak ili razlog nije ispravan (koraci postoje samo kod osude).
117904=Nema takvog trenera u klubu ili ga ne možete vidjeti.
117905=Podatak o treneru nije ispravan (razina 1–5, sati 0–2000, datumi).
117906=Izmjenu profila predlaže samo trener ili voditelj ekipe sam za sebe.
117907=Nema takvog prijedloga.
117908=O tom je prijedlogu već odlučeno.
117909=Registar trenera vode predsjednik i tajnik.
117910=Ta je osoba već na popisu (ili nije na njemu).
117911=Mentor mora imati razinu 3 ili višu.
117912=Datum rođenja trenera nije moguć.
117919=Podatak nije spremljen, pokušajte ponovno.

// 117921-117949 the treasury (task 22)
117921=Nema takvog unosa, računa ili priloga u vašem klubu.
117922=To nije račun ovog kluba.
117923=Unos na bankovnom računu dolazi s izvoda banke: uvezite izvod, a ručno se upisuje samo blagajna i prijenos.
117924=Vrsta nije na popisu vrsta za taj smjer (primitak ili izdatak).
117925=Iznos mora biti veći od nule i najviše 1.000.000,00 €; početno stanje blagajne ne može biti negativno.
117926=Datum ne može biti u budućnosti, stariji od 10 godina ni prije početnog stanja računa.
117927=Taj je mjesec zaključen: unos se više ne mijenja, ispravlja se stornom.
117928=Prijenos je samo između blagajne i bankovnog računa kluba.
117929=Unos je već storniran ili je i sam storno.
117930=Unos uplate članarine mijenja se poništavanjem uplate (Izvadci i uplate).
117931=Razlog storna mora imati barem 3 znaka.
117932=To se na ovom unosu ne mijenja (iznos, datum, račun i vrsta kretanja ostaju; predloženi unos najprije dobiva vrstu).
117933=Zaključiti se može samo mjesec koji je završio.
117934=Najprije upišite vrstu predloženim isplatama s izvoda u tom razdoblju.
117935=Taj je mjesec već zaključen.
117936=Početno stanje računa ne mijenja se nakon zaključenog mjeseca.
117937=Taj član nije član ovog kluba.
117938=Prilog mora biti PDF ili slika do 10 MB, najviše 10 po unosu.
117939=Taj unos nije gotovinski pa nema uplatnicu ni isplatnicu.
117940=Prilog unosa u zaključenom mjesecu ne može se ukloniti.
117942=Taj prijenos ne odgovara stavci izvoda (račun, iznos ili je već povezan).
117943=Razdoblje izvoza: od – do, najviše tri godine.
117944=OIB se ne može spremiti: ključ za šifriranje nije postavljen.
117945=Prilog nije spremljen ni pročitan: pohrana nije dostupna.
117949=Unos nije spremljen, pokušajte ponovno.

// 117951-117953 the books (task 23)
117951=Knjiga blagajne i knjiga primitaka i izdataka vode se samo u jednostavnom knjigovodstvu: klub s dvojnim knjigovodstvom knjigovođi predaje izvoz unosa (Blagajna › Računi, zaključavanje i izvoz).
117952=Razdoblje knjige mora biti unutar jedne kalendarske godine (od – do).
117953=Knjiga nije ispravno označena.

// 117961-117989 Glas kluba: polls (117961-117975) and the register of decisions (117976-117989) (task 24)
117961=Ankete postavljaju predsjednik, tajnik i treneri.
117962=Trener postavlja ankete samo svojim grupama (ne upravi).
117963=Odaberite sekcije ili grupe kluba iz tekuće sezone.
117964=Odaberite koga pitate: roditelje, igrače, trenere ili upravu.
117965=U odabranoj publici nema nikoga (pratnja ne dobiva ankete).
117966=Nema takve ankete ili je ne možete vidjeti.
117967=Anketu mogu zatvoriti i izvesti, a imena vidjeti, samo njezin autor, predsjednik i tajnik.
117968=Anketa je zatvorena: odgovori se više ne primaju.
117969=Na ovu anketu već ste odgovorili: jedan odgovor po korisničkom računu.
117970=Odaberite jedan od ponuđenih odgovora (ili više njih, ako anketa to dopušta).
117971=Vrijeme zatvaranja ankete mora biti u budućnosti, najviše 90 dana od danas.
117972=Anketa treba pitanje i od 2 do 10 različitih odgovora, svaki do 120 znakova.
117975=Anketa nije spremljena, pokušajte ponovno.
117976=Odluke u knjigu odluka upisuju predsjednik i tajnik.
117977=Nema takve odluke ili je ne možete vidjeti.
117978=Knjigu odluka izvoze predsjednik, tajnik i blagajnik.
117979=Odluka upisana u knjigu odluka ne mijenja se i ne briše: upišite novu odluku koja je ispravlja ili stavlja izvan snage.
117980=Odluka koju nova odluka ispravlja ili stavlja izvan snage mora biti upisana u knjigu odluka ovog kluba.
117981=Ta je odluka već zamijenjena novijom: ispravite ili stavite izvan snage tu noviju odluku.
117982=Anketa koja je savjetovala odluku mora biti anketa ovog kluba.
117983=Datum odluke ne može biti u budućnosti ni stariji od 30 godina.
117984=Odluka treba tijelo, naslov, tekst i vidljivost.
117985=Prilog: najviše 10 datoteka po odluci, svaka PDF ili slika do 20 MB.
117986=Prilog trenutno nije moguće spremiti ni otvoriti.
117987=Nema takvog priloga ili ga ne možete otvoriti.
117988=Ispravak ili stavljanje izvan snage: navedite i odluku koju nova odluka mijenja i vrstu promjene.
117989=Odluka nije upisana, pokušajte ponovno.

// 117991-117996 the obligations list (task 25) (403: 117991, 117992)
117991=Obveze kluba vidi uprava kluba: predsjednik, blagajnik i tajnik.
117992=Nema takve obveze ili je ne možete vidjeti.
117993=Za ovu obvezu odaberite razlog s popisa, bez napomene: ne upisuju se zdravstveni podaci ni podaci iz kaznene evidencije.
117994=Obveza nije u tom stanju: otvorenu možete označiti kao obavljenu ili odbačenu, a obavljenu ili odbačenu ponovno otvoriti.
117995=Za odbačenu obvezu navedite razlog ili napomenu.
117996=Obveze nisu osvježene, pokušajte ponovno.

// 118001-118029 data rights and the club's exit (task 26) (403: 118001, 118003, 118011)
118001=Izvoz podataka kluba traži predsjednik kluba.
118002=Izvoz kluba već se izrađuje: obavijest stiže kad bude gotov.
118003=Nema takvog izvoza ili ga ne možete preuzeti.
118004=Izvoz još nije gotov ili je istekao: zatražite novi.
118005=Izvoz nije zatražen, pokušajte ponovno.
118006=Spremište datoteka nije dostupno: izvoz se trenutno ne može izraditi.
118007=Izvoz nije uspio, pokušajte ponovno.
118008=Tko je zatražio izvoz više nije predsjednik kluba: izvoz nije izrađen.
118011=Zatvaranje kluba traži predsjednik kluba.
118012=Zahtjev za zatvaranje kluba već čeka potvrdu.
118013=Klub u ovom stanju ne može tražiti zatvaranje.
118014=Nema zahtjeva za zatvaranje kluba koji čeka potvrdu.
118015=Izvoz za zatvaranje još nije gotov: zatvaranje se potvrđuje kad izvoz bude spreman.
118016=Navedite razlog zatvaranja (do 500 znakova).
118019=Zatvaranje kluba nije spremljeno, pokušajte ponovno.
118021=Pregled kluba za podršku trenutno nije dostupan, pokušajte ponovno.

// 118031-118049 sports and what they switch on (task 69)
118031=Taj sport nije na popisu ili više nije u ponudi.
118032=Za sport "Ostalo" upišite naziv sporta (2 do 60 znakova).
118033=Klub može imati najviše 10 sportova u zahtjevu.
118034=Sport s tom oznakom ili tim nazivom već postoji.
118035=Taj modul ne postoji.
118036=Taj modul klubu nije ponuđen: nema aktivnu sekciju sporta koji ga uključuje.
118037=Taj modul u klubu nije uključen.
118038=Sport: oznaka od 2 do 30 malih slova ili znamenki, nazivi od 2 do 60 znakova, vrsta i interval od 1 do 24 mjeseca; Ostalo ostaje Ostalo.
118039=Nema takvog sporta.

// 118051-118076 courts and the booking calendar (task 70)
118051=Nema takvog terena u klubu.
118052=Taj teren se ne može rezervirati.
118053=Vrijeme rezervacije nije ispravno: počinje i završava na mreži termina kluba, isti dan.
118054=Trajanje rezervacije nije u pravilima kluba.
118055=Taj termin je već prošao.
118056=Toliko unaprijed klub ne dopušta rezervaciju.
118057=Teren u to vrijeme ne radi.
118058=Taj termin je upravo zauzet: odaberite drugi.
118059=U to vrijeme na terenu je događaj kluba.
118060=Teren je u to vrijeme blokiran.
118061=Imate najviše otvorenih rezervacija koje klub dopušta.
118062=Ne možete rezervirati za tu osobu.
118063=Ta osoba nije trenutno član kluba.
118064=Igrači: najviše 3, svaki član kluba ili ime gosta (barem 2 slova), bez ponavljanja.
118065=Nema takve rezervacije za vas.
118066=Rezervaciju više nije moguće otkazati u aplikaciji: javite se klubu.
118067=Rezervacija je već otkazana ili je prošla.
118068=Upišite razlog otkazivanja (barem 3 znaka).
118069=Radno vrijeme: dan u tjednu jednom, od-do na pola sata, zatvaranje najkasnije u 24:00.
118070=Pravila rezervacija: termin 30 ili 60 min, trajanje 30 do 480 min na mreži termina, 1 do 90 dana unaprijed, 1 do 20 otvorenih, otkazivanje 0 do 168 h.
118071=Nema takvog razdoblja ili blokade za vas.
118072=Vrijeme blokade nije ispravno.
118073=Popis članova u klubu nije otvoren članovima: upišite ime igrača.
118074=Datumi razdoblja nisu ispravni (do 400 dana).
118075=Teren: podloga s popisa i sekcije kluba.
118076=Upišite naziv (ili ime).

// 118077-118082 court prices on the member's account (task 71)
118077=Cijena: barem jedan dan u tjednu, od-do na pola sata (najkasnije 24:00), datum do nakon datuma od, iznosi od 0 do 1.000,00 € po satu, naziv do 60 znakova.
118078=Ta cijena preklapa se s pravilom „{{rule}}”: isti tereni, dan u tjednu, sat i datum.
118079=Naplata terena: po rezervaciji ili mjesečno, rok plaćanja 0 do 90 dana, kasno otkazivanje bez naplate, pola ili cijela cijena, nedolazak do 1.000,00 €, granica duga do 100.000,00 €.
118080=Nova rezervacija nije moguća dok dospjele obveze prema klubu ne budu plaćene (iznad iznosa koji klub dopušta).
118081=Nema takvog pravila cijene u klubu.
118082=Nedolazak se označava tek kad termin počne, na rezervaciji koja nije otkazana.

// 118083-118103 private lessons with a coach (task 72)
118083=Teren je u to vrijeme zauzet privatnim satom.
118084=Taj trener ne daje privatne sate u klubu.
118085=Nema takve vrste sata kod tog trenera.
118086=Vrsta sata: naziv 2 do 60 znakova, trajanje 15 do 240 min (po 15), 1 do 4 igrača, cijena do 1.000,00 €; paket 2 do 50 sati, cijena do 10.000,00 €, vrijedi 1 do 104 tjedna; najviše 5 paketa.
118087=Vrijeme nije ispravno: početak i kraj na 15 minuta, isti dan, u budućnosti (do 180 dana), ponavljanje najviše 14 tjedana.
118088=Teren je u to vrijeme zauzet ili ne radi: odaberite drugo vrijeme ili drugi teren.
118089=Taj se termin preklapa s drugim slobodnim terminom istog trenera.
118090=Nema takvog slobodnog termina.
118091=U tom terminu je rezerviran sat: najprije otkažite sat.
118092=Taj termin je upravo zauzet: odaberite drugi.
118093=Ta osoba je već upisana na taj sat.
118094=Rezervacija sata za maloljetnika kod ovog trenera trenutno nije moguća: javite se klubu.
118095=Paket ne vrijedi za ovaj sat: istekao je, potrošen ili je za drugu vrstu sata.
118096=Nema takvog sata za vas.
118097=Sat više nije moguće otkazati u aplikaciji: javite se treneru ili klubu.
118098=Sat je već otkazan ili je prošao.
118099=Održan ili Nije došao označava se tek kad sat počne, za igrača koji nije otkazan.
118100=Postavke privatnih sati: naplata pri rezervaciji ili nakon sata, rok plaćanja 0 do 90 dana, otkazivanje 0 do 168 sati prije, kasno otkazivanje bez naplate, pola ili cijela cijena, nedolazak do 1.000,00 €.
118101=Nema takvog paketa za vas.
118102=Paket se može otkazati samo dok nijedan sat iz njega nije iskorišten.
118103=Ne možete rezervirati sat za tu osobu.
118104=Rang-lista: naziv 2 do 60 znakova; izazvati se može 1 do 10 mjesta iznad, odgovor 1 do 30 dana, igra 1 do 60 dana, zaštita 0 do 60 dana, pad zbog neaktivnosti 0 do 10 mjesta nakon 7 do 365 dana; upis za grupe traži 1 do 20 grupa.
118105=Rang-lista mora biti za sekciju reketaškog sporta u klubu.
118106=Za tu osobu to ne možete napraviti na rang-listi.
118107=Ta osoba nije trenutni član kluba ili nije u grupama koje se upisuju na ovu rang-listu.
118108=Ta osoba je već na rang-listi.
118109=Nema takve rang-liste za vas.
118110=Rang-lista je zatvorena.
118111=Igrač ima izazov koji još traje: najprije ga završite.
118112=Taj igrač nije na rang-listi.
118113=Taj igrač nije u vašem dometu: izazvati možete samo igrače malo iznad sebe, koliko dopuštaju pravila rang-liste.
118114=Jedan od vas već ima izazov koji traje.
118115=Taj vas je igrač nedavno pobijedio u izazovu: ponovno ga možete izazvati kad prođu dani zaštite.
118116=Nema takvog izazova za vas.
118117=Izazov to više ne čeka: možda je već odgovoren, odigran ili istekao.
118118=Termini: jedan do tri različita termina u budućnosti, najkasnije do zadnjeg dana za igru.
118119=To nije teniski rezultat: dva dobivena seta (6:4, 7:5, 7:6), treći može biti super tie-break do 10 (10:8).
118120=Rezultat potvrđuje ili osporava druga strana.
118121=Upišite razlog (barem 3 znaka).
118122=Ručni pomak: mjesto od 1 do broja igrača, različito od sadašnjeg, i razlog (barem 3 znaka).
118123=Ta rezervacija nije za ovaj izazov: na njoj moraju biti oba igrača.
118124=Rezultat je već upisan i čeka potvrdu ili odluku uprave.
118125=Nema spora za odluku ili odluka nije ispravna.
118126=Turnir: naziv od 2 do 80 znakova, završetak ne prije početka i najviše 31 dan, novi turnir ne u prošlosti, meč od 30 do 240 minuta u koracima od 15, napomena do 300 znakova.
118127=Turnir se igra u sekciji sporta s reketom (tenis, padel, badminton, stolni tenis, squash).
118128=Nema takvog turnira za vas.
118129=Disciplina: naziv od 2 do 60 znakova, prijave od 2 do 64 (round robin 3 do 8; po skupini 3 do 8), rok najkasnije zadnji dan turnira, kotizacija do 1000 EUR, 2 do 8 skupina i 1 ili 2 prolaze dalje.
118130=Nema takve discipline za vas.
118131=To se više ne može promijeniti: vrsta nakon prvih prijava, oblik nakon ždrijeba, a završena ili otkazana disciplina nikako.
118132=Prijave za tu disciplinu nisu otvorene: rok je prošao, prijave su zatvorene ili je ždrijeb već napravljen.
118133=Disciplina je popunjena.
118134=Ne možete prijaviti tog igrača ili tog partnera: prijavljujete sebe ili svoje dijete, a partnera iz svoje obitelji ili punoljetnog člana kad klub pokazuje popis članova.
118135=Taj igrač ne može igrati u toj disciplini: nije u skupinama discipline ili nije u dobnoj granici.
118136=Taj je igrač već prijavljen u toj disciplini.
118137=U singlu se igra sam, u parovima s partnerom.
118138=Ta prijava ne čeka vaš odgovor.
118139=Partner je već odgovorio na tu prijavu.
118140=Prijava se više ne može povući: nakon roka to radi uprava, a nakon ždrijeba se upisuje predaja bez borbe.
118141=Nositelji: brojevi od 1 redom, svaki jednom, najviše polovica prijavljenih; s rang-liste samo u singlu.
118142=Ždrijeb se radi kad se prijave zatvore, a ponovno samo dok nijedan meč nema rezultat.
118143=Ždrijeb ne odgovara prijavama: osvježite stranicu i pokušajte ponovno.
118144=Broj prijava ne odgovara obliku: eliminacija 2 do 64, round robin 3 do 8, skupine po 3 do 8.
118145=Završnica se radi kad su odigrani svi mečevi u skupinama, i samo jednom.
118146=Taj teren drži meč turnira: maknite meč iz rasporeda u Turnirima.
118147=Nema takvog meča za vas.
118148=Teren je tada zauzet: trening, sat ili blokada.
118149=Raspored: početak u danima turnira, svakih 15 minuta, na terenu kluba.
118150=Taj se meč više ne raspoređuje: odigran je ili je slobodan prolaz.
118151=Rezultat se upisuje za meč u kojem su poznata oba igrača i koji još nema potvrđen rezultat.
118152=Nema rezultata koji čeka potvrdu.

// 118161-118185 family slips, instalments, credits (task 77; 118173 not used)
118161=Zajednička uplatnica: odaberite od 2 do 30 otvorenih zaduženja članova jednog kluba.
118162=Za tog člana ne plaćate vi.
118163=Nema takve zajedničke uplatnice za vas.
118164=Poziv na broj zajedničke uplatnice ne može se izraditi.
118165=Nema zajedničke uplatnice s tim pozivom na broj.
118166=Pretplata može ostati samo članu s te uplatnice.
118167=To se zaduženje ne može podijeliti na rate ni otkazati u pretplatu: mora biti otvoreno zaduženje plana ili početnog stanja, a ne već podijeljeno.
118168=Rate: od 2 do 12, zbroj točno jednak iznosu zaduženja, datumi redom, ne prije danas i ne dalje od dvije godine.
118169=Za to zaduženje već postoji otvoren zahtjev za rate.
118170=Nema takvog zahtjeva za rate.
118171=Taj zahtjev više nije otvoren.
118172=Upišite odgovor (barem 3 znaka).
118174=Iznos je veći od pretplate člana.
118175=Povrat: gotovina ili banka, ime primatelja i za banku ispravan IBAN.
118176=Nema takvog povrata, ili se više ne može otkazati.
118177=Pretplata se prenosi drugom članu istog kluba.
118178=Pretplata se prenosi samo bratu ili sestri, uz pristanak jednog od njihovih zajedničkih platitelja.
118179=Iznos je veći od pretplate člana.
118180=Upišite kako je platitelj pristao (osobno, telefonom, e-poštom, porukom) i kada (u zadnjih godinu dana).
118181=Ovaj se unos ne stornira u Blagajni: otkažite povrat pretplate kod člana.
118182=Gotovina za obitelj: zaduženja moraju biti otvorena zaduženja člana i njegove braće i sestara, ne veća od otvorenog i ukupno ne veća od iznosa.
118183=Nema takve zajedničke uplate za vas.
118184=Na staroj uplatnici ostalo je manje od dva otvorena zaduženja: platite ih pojedinačno.
118185=Ta stavka izvatka ne odgovara povratu: mora biti isplata istog iznosa s računa kluba.

// 118186-118189 the membership card (task 78)
118186=Nema takve iskaznice ni člana za vas.
118187=Tiskanu iskaznicu izrađuje i poništava roditelj ili skrbnik, sam član ili uprava kluba (pratnja ne).
118188=Član je otišao iz kluba: nova se iskaznica ne izrađuje.
118189=Ta je iskaznica već poništena.

// 118190-118216 a team's matches: the squad, the lineup, the match as it is played, the season (task 79) (403: 118191, 118193, 118212)
118190=Spremanje utakmice nije uspjelo. Pokušajte ponovno.
118191=Nema takve utakmice za vas.
118192=Ovo nije utakmica momčadi ekipnog sporta (ili klub nema uključene Utakmice).
118193=Sastav, postavu, poziv i rezultat određuje trener momčadi ili uprava kluba.
118194=U sastav možete pozvati samo igrače s popisa termina koji su odgovorili Dolazim.
118195=Igrač nema valjanu liječničku svjedodžbu na dan utakmice: ne može u sastav.
118196=Sastav je prevelik za ovaj sport.
118197=Taj igrač nije u sastavu utakmice.
118198=Broj dresa nije u rasponu sporta ili ga već ima drugi igrač.
118199=Ta pozicija ne postoji u ovom sportu.
118200=Previše igrača u početnoj postavi.
118201=Postava nije potpuna: početna postava (i jedan vratar gdje ga sport ima) prije nego što je igrači vide.
118202=Zapisnik već vodi druga osoba: preuzmite ga ako treba.
118203=Utakmica još nije počela: zapisnik i rezultat od dana utakmice.
118204=Ta je utakmica otkazana.
118205=Taj unos ne postoji u ovom sportu.
118206=Nema unosa koji se može poništiti.
118207=Taj dio igre ne postoji u ovoj utakmici.
118208=Utakmica je završena (ili je počela): to se više ne mijenja.
118209=Nema koga obavijestiti: svi u sastavu već su dobili poziv.
118210=Uvoz rasporeda: provjerite retke (najviše 200) i razdoblje (najviše 400 dana).
118211=Ta je utakmica već u kalendaru.
118212=To može uprava kluba ili trener te momčadi.
118213=Ta grupa nije momčad ekipnog sporta ovog kluba.
118214=Izmjena: igrač koji izlazi i igrač koji ulazi moraju biti dva različita igrača sastava.
118215=Dobna granica za statistiku je od 12 do 18 godina.
118216=Previše unosa odjednom (najviše 200).

// 118221-118245 votes 1: the statute's rules, the bodies, a vote's call and its frozen roll, objections, the minors' consent (task 80)
118221=Spremanje nije uspjelo. Pokušajte ponovno.
118222=Pravila iz statuta upisuje predsjednik kluba.
118223=Pravila potvrđuje drugi član uprave (blagajnik ili tajnik), ne onaj koji ih je upisao.
118224=Nema nacrta pravila koji čeka potvrdu.
118225=To vidi samo uprava kluba (predsjednik, blagajnik, tajnik).
118226=To može predsjednik ili tajnik kluba.
118227=Klub još nema potvrđena pravila iz statuta: neka ih predsjednik upiše, a drugi član uprave potvrdi.
118228=Ta vrsta odluke pripada tijelu kojeg nema u pravilima statuta (a skupština mora biti među tijelima).
118229=Na popisu birača nema nikoga s pravom glasa.
118230=Početak glasanja: od sada do najviše 180 dana unaprijed.
118231=Nema takvog glasanja za vas.
118232=Glasanje je otkazano ili je počelo: popis birača se više ne mijenja.
118233=Upišite obrazloženje.
118234=Taj član nije bio član kluba na dan raspisivanja: na zamrznuti popis ne dolazi.
118235=Popis birača to već kaže.
118236=Prigovor daje član za sebe ili roditelj (skrbnik) za maloljetno dijete; pratnja ne može.
118237=Prigovor se daje samo prije početka glasanja.
118238=Za tog člana već postoji otvoreni prigovor.
118239=Nema takvog prigovora za vas.
118240=O tom je prigovoru već odlučeno (ili je povučen).
118241=Privola za glasanje daje se samo za člana od 14 do 17 godina.
118242=Članovi tijela moraju biti sadašnji članovi kluba.
118243=Tajno glasanje za vrstu odluke traži da ga statut dopušta.
118244=Taj član nije na popisu birača tog glasanja.
118245=Glasanje je već otkazano.
118246=Početak glasanja mora biti barem onoliko dana nakon poziva koliko statut traži.
118247=Kraj glasanja mora biti više od sat vremena nakon početka i najviše 30 dana nakon njega.
118248=Prijedlozi: od 1 do 10; svaki s naslovom od 3 do 200 znakova; izbor s 2 do 30 mogućnosti; izbor osoba s 1 do 30 kandidata i do toliko mjesta.
118249=Glasanje još nije otvoreno.
118250=Glasanje je završilo.
118251=Za tog člana glas je već predan.
118252=Taj član nema pravo glasa na tom glasanju.
118253=Za tog člana ne možete glasati: glasa sam član, a za dijete roditelj ili skrbnik.
118254=Listić mora odgovoriti na svaki prijedlog jednom, kako taj prijedlog dopušta.
118255=Taj član više nije član kluba.
118257=Prilozi se dodaju samo prije otvaranja glasanja.
118258=Taj prilog nije dostupan.
118259=Lanac glasanja može se provjeriti tek kad glasanje završi ili bude otkazano.
118260=Podsjetnik je već poslan u zadnjih 6 sati.
118261=U registar se upisuje tek kad je glasanje prebrojano.
118262=Rezultat tog glasanja već je upisan u registar odluka.
118263=To glasanje nema listića (raspisano prije obvezujućih glasanja).
118264=Glasanje može imati najviše 10 priloga.
118265=Glasanje je otkazano.
// 118266-118297 votes 3: sessions in the room and online, rounds, paper typed twice, proxies, the minutes, the filings (task 82)
118266=To radi stol sjednice (predsjednik ili tajnik kluba, predsjedavajući, zapisničar); poziv, odgodu i zaključavanje zapisnika samo predsjednik ili tajnik.
118267=Nema takve sjednice za vas.
118268=Sjednica još nije otvorena.
118269=Sjednica se otvara od svog početka, i samo jednom.
118270=Sjednica je završena, odgođena ili otkazana (ili je taj krug već prebrojan).
118271=Statut ne dopušta sudjelovanje na daljinu, ili sjednica nema poveznicu.
118272=Taj član nije na popisu birača sjednice.
118273=Krug glasanja to priječi: otvoreni krug najprije se završi (i njegov papir), a sjednica na kojoj se glasovalo završava se, ne odgađa.
118274=Nema kvoruma: krug glasanja se ne može otvoriti.
118275=Krug glasanja: točka o kojoj se glasa i trajanje od 1 do 30 minuta.
118276=Ponovljeni krug: samo nakon prethodnog kruga te točke, najviše tri kruga, s kandidatima te točke (izbor barem dva), kako statut kaže za jednak broj glasova.
118277=Taj član ne glasa u ovom krugu: nije bio prisutan ni zastupan kad se krug otvorio, ili za njega glasa opunomoćenik.
118278=Taj član glasa na papiru: glas upisuje stol sjednice (u tajnom krugu samo zbroj).
118279=Drugi upis mora napraviti druga osoba za stolom.
118280=Drugi upis ne slaže se s prvim: provjerite listić ili povucite prvi upis.
118281=Zbroj se ne slaže: listića najviše koliko je glasača na papiru, nevažećih najviše koliko listića, a odgovori zajedno koliko je važećih listića.
118282=Papir tog kruga je već zaključen (ili je zbroj već potvrđen).
118283=Statut ne dopušta punomoći.
118284=Opunomoćenik već nosi onoliko punomoći koliko statut dopušta.
118285=Ta punomoć nije moguća: dva različita člana s pravom glasa koji glasaju sami, jedna punomoć po članu, a opunomoćenik ne daje svoju.
118286=Punomoć traži potpisani papir; povlači se samo važeća punomoć.
118287=Nema takve punomoći za vas.
118288=Čekanje na kvorum: samo kad ga statut predviđa, jednom, i dok kvoruma nema.
118289=Zapisnik se piše nakon kraja sjednice (10 do 60 000 znakova) i ne mijenja se nakon zaključavanja; razlog odgode ima 3 do 300 znakova; dan predaje nije u budućnosti ni prije sjednice.
118290=Prije zaključavanja spremite sken potpisanog zapisnika.
118291=Nema takve prijave uredu za vas.
118292=Predsjedavajući, zapisničar i dva ovjerovitelja: četiri različite osobe, članovi s popisa ili upisano ime.
118293=Dnevni red: 1 do 30 točaka s naslovom od 3 do 200 znakova; točka o kojoj se glasa ima vrstu odluke te mogućnosti i mjesta kako ta vrsta traži; prijave uredu samo za točke ove sjednice.
118294=Papir još nije gotov: drugi upis čeka (potvrdite ga ili povucite), a tajni krug s glasačima na papiru traži potvrđen zbroj.
118295=Sjednica se otkazuje samo prije otvaranja (poslije se završava ili odgađa), a krug glasanja nikad.
118296=Iskaznica nije važeća za ovu sjednicu: kod je istekao ili nije člana s popisa.
118297=Ponovljena sjednica: samo za odgođenu sjednicu istog tijela.
// 118301-118341 volunteers (task 83; Zakon o volonterstvu NN 58/07, 22/13, 84/21; Pravilnik NN 109/2021)
118301=Volontere vodi predsjednik ili tajnik kluba (blagajnik vidi popis i isplaćuje troškove).
118302=Akcija volontiranja nije pronađena.
118303=Volonter nije pronađen (ili nije član, odnosno korisnik ovog kluba).
118304=Akcija je otkazana ili zatvorena: prijave i izmjene više nisu moguće.
118305=Pratnja ne može prijaviti dijete na volontiranje: to čini roditelj ili skrbnik.
118306=Akcija: naziv od 3 do 120 znakova, dan završetka nije prije početka, oba vremena ili nijedno (završetak poslije početka), broj ljudi do 999, regija za inozemstvo i vrsta usluge.
118307=Za rad s djecom predsjednik mora upisati uredno i važeće posebno uvjerenje (čl. 10 Zakona o volonterstvu).
118308=Za rad s djecom volonter treba vlastiti korisnički račun u aplikaciji, kako bi klub mogao voditi posebno uvjerenje.
118309=Privola za volontiranje daje se samo za člana mlađeg od 18 godina s upisanim datumom rođenja.
118310=Upišite datum rođenja: o njemu ovisi smije li osoba volontirati (čl. 12 i 13) i ulazi u godišnje izvješće.
118311=Maloljetnik volontira samo uz prethodnu pisanu suglasnost roditelja ili skrbnika (čl. 12 st. 1, čl. 13 st. 2).
118312=Maloljetnik ne smije volontirati na akciji s povećanim rizikom (čl. 12).
118313=Volontiranje u inozemstvu: mlađi od 15 godina ne mogu, a od 15 do 18 samo uz pratnju odrasle osobe iz kluba (čl. 12 st. 5).
118314=Mlađi od 15 godina smiju samo u odgoju za volontiranje, u okviru odgojno-obrazovnog programa (čl. 13 st. 1).
118315=Mlađi od 15 godina ne smiju volontirati između 23 i 6 sati (čl. 13 st. 3): upišite vremena akcije unutar 6:00 do 23:00.
118316=Odgoj za volontiranje traži osnovu (program, od 5 do 300 znakova) te dnevno vrijeme početka i završetka.
118317=Voditelj akcije mora biti osoba s ulogom ili vezom u klubu.
118318=Na akciji je maloljetnik kojeg nova pravila ne dopuštaju: najprije ga skinite s akcije.
118319=Ova osoba je već prijavljena na akciju.
118320=Prijava nije u stanju koje to dopušta (odbijena, skinuta ili povučena).
118321=Prijava ili upis sati nije pronađen.
118322=Sati: dan unutar dana akcije i ne u budućnosti, od prije do, od 15 minuta do 16 sati.
118323=Sati se preklapaju s već upisanim satima te osobe.
118324=Sati se upisuju samo prihvaćenom volonteru.
118325=Potvrđeni sati se ne mijenjaju i ne brišu.
118326=Sate potvrđuje volonter, a za dijete roditelj ili skrbnik.
118327=Ovi sati su već potvrđeni.
118328=Napišite razlog od 3 do 300 znakova.
118329=Trošak: vrsta, iznos veći od nule, dan, broj dokumenta i akcija ovog volontera.
118330=Ovo nije isplata iz Blagajne vrste naknada troškova volontera koja još nije povezana.
118331=Razdoblje potvrde: upišite oba dana (ili nijedan, za sve), od nije poslije do, i ne u budućnosti.
118332=Potvrda za ovo razdoblje je već zatražena.
118333=U tom razdoblju nema potvrđenih sati.
118334=Osoba izvan kluba: ime, prezime i datum rođenja.
118335=Potvrda o volontiranju nije pronađena.
118336=Ugovor: PDF ili slika do 10 MB i dan potpisa (ne u budućnosti, najviše tri godine unatrag).
118337=Izvješće se priprema za godinu od 2021. do ove godine.
118338=Stanje akcije: otvorena se zatvara, zatvorena ponovno otvara, a otkazivanje traži razlog od 3 do 300 znakova.
118339=Datum rođenja ne smije biti u budućnosti ni prije 1900., a spol je ženski ili muški.
118340=Pisana suglasnost na papiru: dan potpisa, ne u budućnosti, samo za maloljetnika.
118341=Potvrda je već izdana.

// 1186xx the jobs worker (common/jobs)
118601=Taj posao ne postoji.
118602=Drugi dan može se zadati samo lokalno.
118603=Taj posao upravo radi.

10 - Rollback
`
        // Parsed once per process (busLine, 2026-10-26): the literal never changes at
        // runtime, and this runs for every error response.
        ErrorCodeService.parsed ??= parseMasterCodes(masterCodes);
        return ErrorCodeService.parsed.get(Number(exitcode)) ?? '';
    }
}

// NNNN=message per line; blank lines and // lines are skipped. The message is
// everything after the FIRST "=", further "=" included -- split('=', 2), which
// this used to be, drops every piece after the second, so a text with "=" in it
// was cut there. A repeated code keeps the later line (it is a Map), which
// bin/CheckErrorCodes.sh guards against.
export const parseMasterCodes = (text: string): Map<number, string> => {
    const messages = new Map<number, string>();
    for (const one of text.split('\n')) {
        const oneTrim: string = one.trim();
        if (oneTrim.length === 0 || oneTrim.startsWith('//')) {
            continue;
        }
        const eq: number = one.indexOf('=');
        if (eq < 0) {
            continue;
        }
        messages.set(Number(one.slice(0, eq)), one.slice(eq + 1));
    }
    return messages;
};
