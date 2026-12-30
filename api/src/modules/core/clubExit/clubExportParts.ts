/**
 * THE LIST OF PARTS of a club's export (task 26; PLAN §3.1 "the club gets a full export (members list, charges and payments,
 * treasury entries and books, decisions, attendance as CSV, Excel and PDF in one ZIP, as iZgrada's building export)") -- THE ONE
 * PLACE it lives, as iZgrada's exportParts.ts.
 *
 * Every part is one CSV file (`podaci-csv/NN-<file>.csv`) and one sheet of the workbook (`podaci-excel/podaci-kluba.xlsx`), with its
 * line in PROCITAJ-ME.txt. Its rows are ONE NAMED SET of ClubExportData (mysql/proc/ClubExit/ClubExportData.sql). A LATER MODULE adds
 * its part HERE and its set in ClubExportData in the same change: clubExit.spec.ts fails until every part's set is in the proc and
 * every set of the proc (but meta and files) is a part.
 *
 * `sensitive` parts exist only in an export the PRESIDENT asked WITH the health and criminal-record data (ClubExportData reads those
 * tables only then and logs the look). NEVER A CHAT TEXT: there is no chat part, and clubExit.spec.ts holds ClubExportData to it.
 *
 * Columns: `key` = the set's column, `header` = the Croatian heading (the club's records are Croatian, as the books and the members
 * list), `type` how a value is written (clubExportFormat.ts), `words` an enum's Croatian words. Never a token, a hash or a storage key;
 * an OIB only where the club keeps one (the members', opened with the club's key for the president).
 */

export type ColumnType = 'text' | 'int' | 'money' | 'date' | 'datetime' | 'bool';

export interface ExportColumn {
    key: string;
    header: string;
    type?: ColumnType;
    words?: Readonly<Record<string, string>>;
    width?: number;
}

export interface ExportPart {
    /** The CSV file's name (after the number): ASCII, lower case. */
    file: string;
    /** The Excel sheet's name: at most 31 characters, none of [ ] : * ? / \ */
    sheet: string;
    /** PROCITAJ-ME's line: what one row is. */
    title: string;
    /** The named set of ClubExportData. */
    set: string;
    /** Only in an export with the health and criminal-record data. */
    sensitive?: boolean;
    columns: readonly ExportColumn[];
}

export const W = {
    // the members list's own words (memberRules.categoryLabel)
    category: { active: 'redovni', supporting: 'podupirući', honorary: 'počasni', executive: 'član tijela' },
    sex: { M: 'M', F: 'Ž', m: 'M', f: 'Ž', '': '' },
    relation: { mother: 'Majka', father: 'Otac', legal_guardian: 'Skrbnik', other: 'Ostalo', self: 'Član', grandmother: 'Baka', grandfather: 'Djed' },
    purpose: {
        notice: 'Obavijest o obradi', rules: 'Pravila kluba', photos_internal: 'Fotografije (interno)', public_web: 'Objava na webu',
        social_media: 'Društvene mreže', live_stream: 'Prijenos uživo', recording_archive: 'Arhiva snimki', results_names: 'Rezultati s imenom',
    },
    signedAs: { guardian: 'Roditelj / skrbnik', self: 'Član osobno' },
    role: { president: 'Predsjednik', treasurer: 'Blagajnik', secretary: 'Tajnik', coach: 'Trener', team_manager: 'Voditelj ekipe' },
    rhythm: { monthly: 'Mjesečno', season: 'Sezona', term: 'Polugodište', oneoff: 'Jednokratno', one_off: 'Jednokratno' },
    chargeStatus: { open: 'Otvoreno', partly: 'Djelomično plaćeno', paid: 'Plaćeno', cancelled: 'Stornirano', written_off: 'Otpisano' },
    method: { bank: 'Banka', cash: 'Gotovina' },
    paymentStatus: { active: 'Vrijedi', undone: 'Poništeno' },
    direction: { in: 'Uplata', out: 'Isplata', credit: 'Uplata', debit: 'Isplata' },
    lineStatus: { matched: 'Upareno', suggested: 'Prijedlog', unmatched: 'Neupareno', not_fee: 'Nije članarina', ignored: 'Zanemareno' },
    eventKind: { training: 'Trening', match: 'Utakmica', tournament: 'Turnir', camp: 'Kamp', meeting: 'Sastanak', other: 'Ostalo' },
    attendanceKind: { member: 'Član', coach: 'Trener' },
    attendanceStatus: { present: 'Prisutan', absent: 'Odsutan', excused: 'Opravdano odsutan', late: 'Kasni' },
    scope: { club: 'Cijeli klub', groups: 'Grupe', sections: 'Sekcije', roles: 'Uloge' },
    exportKind: { export: 'Izvoz', closing: 'Izvoz za zatvaranje' },
    entered: { staff: 'Klub', guardian: 'Roditelj' },
    banKind: { pending: 'Postupak u tijeku', conviction: 'Pravomoćna presuda' },
    venue: { home: 'Domaćin', away: 'Gost', neutral: 'Neutralni teren' },
    matchStatus: { planned: 'Najavljena', live: 'U tijeku', finished: 'Završena' },
    scoreSource: { '': '', live: 'Zapisnik uživo', hand: 'Upisano rukom' },
    matchSource: { app: 'Aplikacija', csv: 'Uvoz CSV' },
    squadStatus: { called: 'Pozvan', removed: 'Maknut iz sastava' },
    body: { assembly: 'Skupština', board: 'Upravni odbor', supervisory: 'Nadzorni odbor' },
    statuteStatus: { draft: 'Nacrt', confirmed: 'Potvrđeno', replaced: 'Zamijenjeno' },
    feeRule: { none: 'Bez uvjeta', membership: 'Plaćena članarina', any: 'Bez dugovanja' },
    voteType: { annual_report: 'Godišnje izvješće', financial_report: 'Financijsko izvješće', election: 'Izbor osoba', statute_change: 'Promjena statuta', fee: 'Članarina', other: 'Ostalo' },
    majority: { votes_cast: 'Više za nego protiv', present_half: 'Više od pola glasovalih', all_half: 'Više od pola svih', present_two_thirds: '2/3 glasovalih', all_two_thirds: '2/3 svih' },
    quorum: { none: 'Bez kvoruma', third: 'Trećina', half: 'Više od pola', two_thirds: 'Dvije trećine' },
    voteStatus: { called: 'Raspisano', cancelled: 'Otkazano', postponed: 'Odgođeno' },
    rollReason: { '': '', category: 'Kategorija bez prava glasa', no_birth_date: 'Nema datuma rođenja', minor_under14: 'Mlađi od 14', minor_not_allowed: 'Maloljetnik: statut ne dopušta', minor_no_consent: 'Maloljetnik: nema privole', fee_unpaid: 'Uvjet članarine', corrected: 'Ispravak uprave' },
    casts: { self: 'Član', guardian: 'Roditelj za dijete', proxy: 'Po punomoći', paper: 'Na papiru (upisano za stolom)' },
    objectionStatus: { open: 'Otvoren', accepted: 'Prihvaćen', refused: 'Odbijen', withdrawn: 'Povučen' },
    proposalKind: { yes_no: 'Za / protiv / suzdržan', choice: 'Jedna od više mogućnosti', election: 'Izbor osoba' },
    answer: { for: 'Za', against: 'Protiv', abstain: 'Suzdržan', option: 'Odabrano' },
    chainKind: { called: 'Raspisano', roll_changed: 'Ispravak popisa', file_added: 'Prilog dodan', opened: 'Otvoreno (tekst zaključan)', cast: 'Glas predan',
        reminder: 'Podsjetnik', cancelled: 'Otkazano', closed: 'Zatvoreno i prebrojano', decision: 'Upisano u registar odluka',
        // task 82: a session's chain
        attendance: 'Prisutnost', proxy: 'Punomoć', officers: 'Predsjedavajući i zapisničar', waited: 'Čeka se kvorum',
        round_opened: 'Otvoren krug glasanja', postponed: 'Odgođeno', ended: 'Sjednica završena', minutes: 'Zapisnik zaključan' },
    via: { room: 'U dvorani', online: 'Na daljinu', proxy: 'Punomoć' },
    attendMethod: { card: 'Iskaznica', hand: 'Ručno', self: 'Sam (online)' },
    tieRule: { not_adopted: 'Nije usvojeno', repeat: 'Ponovljeno glasanje', chair: 'Odlučuje predsjedavajući' },
    roundReason: { first: 'Prvi krug', tie: 'Ponovljeno (jednak broj glasova)', again: 'Ponovljeno (bez rezultata)' },
    paperKind: { ballot: 'Listić (javno)', totals: 'Zbroj (tajno)' },
    paperStatus: { pending: 'Čeka drugu osobu', confirmed: 'Potvrđeno', withdrawn: 'Povučeno' },
    proxyStatus: { active: 'Vrijedi', withdrawn: 'Povučena' },
    filingKind: { minutes: 'Zapisnik redovne skupštine', statute: 'Promjena statuta', representatives: 'Osobe ovlaštene za zastupanje' },
    // task 83, volunteers
    volunteerKind: { member: 'Član', adult: 'Korisnik (odrasla osoba)', outside: 'Izvan kluba' },
    volunteerService: { administrative: 'Administrativne', intellectual: 'Intelektualne', social: 'Socijalne', physical: 'Fizički poslovi', other: 'Drugo' },
    abroadRegion: { '': '', eu: 'EU', europe: 'Europa izvan EU', africa: 'Afrika', asia: 'Azija', other: 'Ostalo' },
    volunteerAction: { open: 'Otvorena', closed: 'Zatvorena', cancelled: 'Otkazana' },
    volunteerSignup: { signed: 'Prijavljen', accepted: 'Prihvaćen', declined: 'Odbijen', withdrawn: 'Povukao se', removed: 'Skinut', cancelled: 'Akcija otkazana' },
    volunteerHours: { entered: 'Čeka potvrdu', confirmed: 'Potvrđeno', disputed: 'Osporeno' },
    confirmedHow: { '': '', app: 'U aplikaciji', paper: 'Na papiru' },
    volunteerCost: { travel: 'Prijevoz', lodging: 'Smještaj', food: 'Prehrana', training: 'Edukacija', other: 'Ostalo' },
    volunteerConfirmation: { asked: 'Zatražena', issued: 'Izdana' },
    sensKind: { medical: 'Zdravstveni', background: 'Kaznena evidencija' },
    sensAction: { list: 'Popis', view: 'Pregled', create: 'Unos', change: 'Izmjena', delete: 'Brisanje', export: 'Izvoz' },
} as const;

const T = (key: string, header: string, width?: number): ExportColumn => ({ key, header, ...(width ? { width } : {}) });
const N = (key: string, header: string): ExportColumn => ({ key, header, type: 'int', width: 9 });
const M = (key: string, header: string): ExportColumn => ({ key, header, type: 'money', width: 12 });
const D = (key: string, header: string): ExportColumn => ({ key, header, type: 'date', width: 12 });
const DT = (key: string, header: string): ExportColumn => ({ key, header, type: 'datetime', width: 17 });
const B = (key: string, header: string): ExportColumn => ({ key, header, type: 'bool', width: 7 });
const E = (key: string, header: string, words: Readonly<Record<string, string>>, width = 16): ExportColumn => ({ key, header, words, width });

export const EXPORT_PARTS: readonly ExportPart[] = [
    {
        file: 'clanovi', sheet: 'Članovi', set: 'members', title: 'Članovi: zapis kluba o svakom članu (i bivšem), s OIB-om ako ga klub ima',
        columns: [N('MemberNo', 'Broj člana'), T('Name', 'Ime', 16), T('Surname', 'Prezime', 18), T('Oib', 'OIB', 13), D('BirthDate', 'Datum rođenja'),
            E('Sex', 'Spol', W.sex, 5), T('Address', 'Adresa', 26), T('PostalCode', 'Pošta', 7), T('City', 'Mjesto', 14), D('JoinedDate', 'Datum pristupanja'),
            E('Category', 'Kategorija', W.category, 12), D('LeftDate', 'Datum prestanka'), T('LeftReason', 'Razlog prestanka', 20), T('GroupsNow', 'Grupe sada', 16),
            B('Claimed', 'Povezan s osobom'), T('Note', 'Napomena', 30)],
    },
    {
        file: 'clanstvo-u-grupama', sheet: 'Članstvo u grupama', set: 'memberGroups', title: 'Članstvo u grupama: od kada do kada je član bio u kojoj grupi',
        columns: [N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), T('Season', 'Sezona', 10), T('GroupName', 'Grupa', 14), D('FromDate', 'Od'), D('ToDate', 'Do')],
    },
    {
        file: 'kontakti', sheet: 'Kontakti', set: 'memberContacts', title: 'Kontakti roditelja i članova kako ih klub vodi (tko plaća članarinu)',
        columns: [N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), T('Name', 'Kontakt', 22), E('Relation', 'Odnos', W.relation, 10), T('Email', 'E-pošta', 26),
            T('Phone', 'Telefon', 15), B('IsPayer', 'Platitelj')],
    },
    {
        file: 'privole', sheet: 'Privole', set: 'consents', title: 'Privole: svaki dan pristanak i svaki opoziv (redak po redak, nikad mijenjan)',
        columns: [N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), E('Purpose', 'Svrha', W.purpose, 22), B('Given', 'Dano'), T('TextVersion', 'Verzija teksta', 12),
            T('SignedByName', 'Potpisao', 22), E('SignedAs', 'Kao', W.signedAs, 16), DT('SignedAt', 'Vrijeme'), T('Source', 'Izvor', 8)],
    },
    {
        file: 'grupe', sheet: 'Grupe', set: 'groups', title: 'Grupe po sezonama',
        columns: [T('Season', 'Sezona', 10), B('IsCurrent', 'Tekuća'), T('GroupName', 'Grupa', 14), T('Sport', 'Sport', 12), D('BornFrom', 'Rođeni od'),
            D('BornTo', 'Rođeni do'), T('Place', 'Mjesto', 18), B('Active', 'Aktivna'), N('MembersNow', 'Članova sada')],
    },
    {
        file: 'uloge', sheet: 'Uprava i treneri', set: 'roles', title: 'Uloge u klubu sada: uprava, treneri i voditelji (bez kontakata)',
        columns: [T('Person', 'Osoba', 24), E('Role', 'Uloga', W.role, 14), D('FromDate', 'Od'), T('Groups', 'Grupe', 20)],
    },
    {
        file: 'treneri', sheet: 'Registar trenera', set: 'coaches', title: 'Stručni kadar: razina, Registar stručnih kadrova, licenca, ugovor',
        columns: [T('CoachName', 'Trener', 22), N('Level', 'Razina'), B('InRegister', 'U Registru'), T('RegisterNumber', 'Broj u Registru', 14),
            B('Pedagogical', 'Ped. kompetencije'), T('MentorName', 'Mentor', 18), N('MentorLevel', 'Razina mentora'), T('LicenceNumber', 'Licenca', 12),
            D('LicenceValidUntil', 'Licenca do'), N('TrainingHours', 'Sati usavršavanja'), D('TrainingFrom', 'Usavršavanje od'), B('HasContract', 'Ugovor'),
            D('ContractFrom', 'Ugovor od'), DT('UpdatedAt', 'Ažurirano')],
    },
    {
        file: 'planovi-clanarina', sheet: 'Planovi članarina', set: 'feePlans', title: 'Planovi članarina i naknada',
        columns: [N('PlanNo', 'Broj'), T('Name', 'Naziv', 24), T('Season', 'Sezona', 10), T('IncomeType', 'Vrsta prihoda', 14), M('AmountCents', 'Iznos (EUR)'),
            E('Rhythm', 'Ritam', W.rhythm, 12), T('Months', 'Mjeseci', 14), N('DueDay', 'Dan dospijeća'), D('OneOffDate', 'Datum (jednokratno)'),
            T('Categories', 'Kategorije', 14), B('Active', 'Aktivan'), T('Note', 'Napomena', 24)],
    },
    {
        file: 'popusti-i-oslobodenja', sheet: 'Popusti i oslobođenja', set: 'feeRules', title: 'Popusti, oslobođenja i stipendije po članu',
        columns: [N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), T('Kind', 'Vrsta', 12), T('Plan', 'Plan', 20), N('Percent', 'Postotak'), M('AmountCents', 'Iznos (EUR)'),
            T('Reason', 'Razlog', 14), T('ReasonText', 'Obrazloženje', 24), D('FromDate', 'Od'), D('ToDate', 'Do'), DT('EndedAt', 'Završeno')],
    },
    {
        file: 'zaduzenja', sheet: 'Zaduženja', set: 'charges', title: 'Zaduženja: svaka članarina, naknada i početno stanje s pozivom na broj',
        columns: [N('ChargeID', 'ID'), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), T('Kind', 'Vrsta', 10), T('PlanName', 'Plan', 20),
            T('IncomeType', 'Vrsta prihoda', 12), T('Period', 'Razdoblje', 8), M('BaseCents', 'Osnovica (EUR)'), M('DiscountCents', 'Popust (EUR)'),
            M('AmountCents', 'Iznos (EUR)'), M('PaidCents', 'Plaćeno (EUR)'), D('DueDate', 'Dospijeće'), T('Model', 'Model', 6), T('Reference', 'Poziv na broj', 22),
            E('Status', 'Stanje', W.chargeStatus, 14), T('Reason', 'Razlog', 20), DT('IssuedAt', 'Izdano')],
    },
    {
        file: 'uplate', sheet: 'Uplate', set: 'payments', title: 'Uplate: banka i gotovina, s brojem potvrde za gotovinu',
        columns: [N('PaymentID', 'ID'), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), E('Method', 'Način', W.method, 9), M('AmountCents', 'Iznos (EUR)'),
            D('PaidOn', 'Datum'), T('PayerName', 'Uplatitelj', 22), E('Status', 'Stanje', W.paymentStatus, 10), T('UndoReason', 'Razlog poništenja', 20),
            T('Confirmation', 'Potvrda', 10), N('TransactionID', 'Stavka izvatka'), N('GroupID', 'Zajednička uplata'), T('Note', 'Napomena', 20),
            T('TakenByName', 'Primio', 18)],
    },
    {
        file: 'raspored-uplata', sheet: 'Raspored uplata', set: 'allocations', title: 'Koja je uplata zatvorila koje zaduženje (ostatak je pretplata člana)',
        columns: [N('PaymentID', 'Uplata'), N('ChargeID', 'Zaduženje'), N('CreditChargeID', 'Iz pretplate'), M('AmountCents', 'Iznos (EUR)'), T('Status', 'Stanje', 9),
            DT('CreatedAt', 'Vrijeme')],
    },
    {
        file: 'izvadci', sheet: 'Izvadci', set: 'statements', title: 'Uvezeni izvadci banke',
        columns: [N('StatementID', 'ID'), T('Iban', 'IBAN', 24), T('Format', 'Format', 8), T('FileName', 'Datoteka', 24), T('StatementNo', 'Broj izvatka', 10),
            D('FromDate', 'Od'), D('ToDate', 'Do'), M('OpeningCents', 'Početno stanje (EUR)'), M('ClosingCents', 'Završno stanje (EUR)'),
            M('CreditCents', 'Uplate (EUR)'), M('DebitCents', 'Isplate (EUR)'), N('LinesInFile', 'Stavki'), DT('ImportedAt', 'Uvezeno')],
    },
    {
        file: 'stavke-izvadaka', sheet: 'Stavke izvadaka', set: 'statementLines', title: 'Stavke izvadaka i što je klub s njima napravio',
        columns: [N('TransactionID', 'ID'), N('StatementID', 'Izvadak'), D('BookingDate', 'Datum'), E('Direction', 'Smjer', W.direction, 8), M('AmountCents', 'Iznos (EUR)'),
            T('PartyName', 'Platitelj / primatelj', 24), T('PartyIban', 'IBAN', 24), T('Model', 'Model', 6), T('Reference', 'Poziv na broj', 22),
            T('Description', 'Opis', 30), E('Status', 'Stanje', W.lineStatus, 12), N('PaymentID', 'Uplata'), T('NotFeeType', 'Vrsta (nije članarina)', 14),
            T('Note', 'Napomena', 20)],
    },
    {
        file: 'dogadaji', sheet: 'Događaji', set: 'events', title: 'Treninzi, utakmice i ostali događaji (tjedni nizovi s danima i krajem)',
        columns: [N('EventID', 'ID'), E('Kind', 'Vrsta', W.eventKind, 10), T('Title', 'Naziv', 24), T('Groups', 'Grupe', 16), T('Place', 'Mjesto', 18),
            T('StartLocal', 'Početak', 16), T('EndLocal', 'Kraj', 16), N('RepeatDays', 'Dani ponavljanja (bitovi)'), D('RepeatUntil', 'Ponavlja se do'),
            T('Opponent', 'Protivnik', 16), T('Note', 'Napomena', 20), DT('CancelledAt', 'Otkazano'), T('CancelReason', 'Razlog otkazivanja', 20)],
    },
    {
        file: 'promjene-termina', sheet: 'Promjene termina', set: 'eventChanges', title: 'Pojedinačni termini koji su otkazani ili promijenjeni',
        columns: [N('EventID', 'Događaj'), D('OccurDate', 'Termin'), B('Cancelled', 'Otkazan'), T('CancelReason', 'Razlog', 20), T('StartLocal', 'Novi početak', 16),
            T('EndLocal', 'Novi kraj', 16), T('Place', 'Mjesto', 18), T('Note', 'Napomena', 20), DT('ChangedAt', 'Promijenjeno')],
    },
    {
        file: 'evidencija-dolazaka', sheet: 'Evidencija dolazaka', set: 'attendance', title: 'Evidencija dolazaka: tko je bio na kojem terminu (i treneri)',
        columns: [N('EventID', 'Događaj'), T('Title', 'Naziv', 20), D('OccurDate', 'Termin'), T('GroupName', 'Grupa', 12), E('Kind', 'Tko', W.attendanceKind, 8),
            N('MemberNo', 'Broj člana'), T('Person', 'Ime i prezime', 22), E('Status', 'Dolazak', W.attendanceStatus, 14), T('Reason', 'Razlog', 18),
            B('Guest', 'Gost'), DT('MarkedAt', 'Upisano')],
    },
    {
        file: 'obavijesti', sheet: 'Obavijesti', set: 'announcements', title: 'Obavijesti kluba s tekstom kako su poslane (ispravci i povučene označeni)',
        columns: [N('AnnouncementID', 'ID'), T('Title', 'Naslov', 24), T('Body', 'Tekst', 50), E('Scope', 'Kome', W.scope, 12), B('IsImportant', 'Važno'),
            T('AuthorName', 'Autor', 18), E('AuthorRole', 'Uloga autora', W.role, 12), DT('SentAt', 'Poslano'), N('RecipientCount', 'Primatelja'),
            N('SeenCount', 'Pročitalo'), DT('CorrectedAt', 'Ispravljeno'), DT('WithdrawnAt', 'Povučeno'), T('WithdrawReason', 'Razlog povlačenja', 20)],
    },
    {
        file: 'ankete', sheet: 'Ankete', set: 'polls', title: 'Ankete (savjetodavne, nisu odluke kluba)',
        columns: [N('PollID', 'ID'), T('Question', 'Pitanje', 30), E('Scope', 'Kome', W.scope, 12), B('Multiple', 'Više odgovora'), B('Anonymous', 'Anonimna'),
            T('AuthorName', 'Autor', 18), DT('CreatedAt', 'Postavljena'), DT('ClosesAt', 'Zatvara se'), DT('ClosedAt', 'Zatvorena'),
            N('RecipientCount', 'Upitanih'), N('Answered', 'Odgovorilo')],
    },
    {
        file: 'rezultati-anketa', sheet: 'Rezultati anketa', set: 'pollResults', title: 'Rezultati anketa po odgovoru (tko je što odabrao nije zapis kluba)',
        columns: [N('PollID', 'Anketa'), T('Question', 'Pitanje', 30), N('Sort', 'Redni broj'), T('Label', 'Odgovor', 24), N('Votes', 'Glasova')],
    },
    // ---- only with the health and criminal-record data (the president asked; ClubExportData logged the look) ------------------
    {
        file: 'lijecnicki-pregledi', sheet: 'Liječnički pregledi', set: 'medicalChecks', sensitive: true,
        title: 'Liječničke svjedodžbe: samo datumi i privola roditelja (PLAN §4.11)',
        columns: [N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), D('ExamDate', 'Datum pregleda'), D('FitUntil', 'Sposoban do'), N('IntervalMonths', 'Interval (mj.)'),
            B('GuardianConsent', 'Privola roditelja'), E('EnteredBy', 'Unio', W.entered, 9), T('EnteredByName', 'Unio (ime)', 18), DT('EnteredAt', 'Uneseno'),
            T('ConfirmedByName', 'Potvrdio', 18), DT('ConfirmedAt', 'Potvrđeno')],
    },
    {
        file: 'posebna-uvjerenja', sheet: 'Posebna uvjerenja', set: 'backgroundChecks', sensitive: true,
        title: 'Posebna uvjerenja iz kaznene evidencije: samo datumi i "uredno" (PLAN §4.13)',
        columns: [T('PersonName', 'Osoba', 22), D('ConsentOn', 'Privola'), D('RequestedOn', 'Zatraženo'), D('IssuedOn', 'Izdano'), B('Clear', 'Uredno'),
            D('NextCheckOn', 'Sljedeća provjera'), T('EnteredByName', 'Unio', 18), DT('EnteredAt', 'Uneseno')],
    },
    {
        file: 'zabrane-rada-s-djecom', sheet: 'Zabrane rada s djecom', set: 'childWorkBans', sensitive: true,
        title: 'Zabrane rada s djecom i tri koraka (Zakon o sportu čl. 111)',
        columns: [T('PersonName', 'Osoba', 22), E('Kind', 'Vrsta', W.banKind, 16), D('FromDate', 'Od'), D('RemovedOn', 'Udaljen'), D('ConvictionOn', 'Presuda'),
            T('ContractStep', 'Ugovor', 10), D('ContractDoneOn', 'Ugovor riješen'), T('OfficeStep', 'Dužnost', 10), D('OfficeDoneOn', 'Dužnost riješena'),
            DT('LiftedAt', 'Ukinuto'), T('LiftReason', 'Razlog ukidanja', 20)],
    },
    {
        file: 'evidencija-uvida', sheet: 'Evidencija uvida', set: 'sensitiveLog', sensitive: true,
        title: 'Evidencija uvida u zdravstvene podatke i kaznenu evidenciju (tko, kada, što)',
        columns: [DT('At', 'Vrijeme'), T('ByName', 'Tko', 20), E('ByRole', 'Uloga', W.role, 12), E('Kind', 'Podaci', W.sensKind, 16),
            E('Action', 'Radnja', W.sensAction, 10), T('Context', 'Gdje', 12), N('Subjects', 'Osoba'), T('App', 'Aplikacija', 8)],
    },
    // task 77, at the end so that no earlier file's number moves (a club may already keep its exports by those names)
    {
        file: 'povrati-preplata', sheet: 'Povrati preplata', set: 'creditRefunds', title: 'Preplate vraćene članovima (gotovinom ili na račun)',
        columns: [N('RefundID', 'ID'), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), E('Method', 'Način', W.method, 9), M('AmountCents', 'Iznos (EUR)'),
            T('PayeeName', 'Primatelj', 22), T('PayeeIban', 'IBAN', 24), T('Description', 'Opis', 24), T('Status', 'Stanje', 10), D('PaidOn', 'Isplaćeno'),
            N('TransactionID', 'Stavka izvatka'), T('CreatedByName', 'Unio', 18), DT('CreatedAt', 'Vrijeme'), T('CancelReason', 'Razlog otkazivanja', 20)],
    },
    {
        file: 'prijenosi-preplata', sheet: 'Prijenosi preplata', set: 'creditTransfers', title: 'Preplate prenesene bratu ili sestri, uz pristanak platitelja',
        columns: [N('TransferID', 'ID'), N('FromMemberNo', 'Od (broj)'), T('FromMember', 'Od člana', 22), N('ToMemberNo', 'Na (broj)'), T('ToMember', 'Na člana', 22),
            M('AmountCents', 'Iznos (EUR)'), T('AgreedByName', 'Pristao', 20), T('AgreedHow', 'Kako', 10), D('AgreedOn', 'Kada'), T('Note', 'Napomena', 20),
            T('ByName', 'Unio', 18), DT('CreatedAt', 'Vrijeme')],
    },
    // task 79, at the end too
    {
        file: 'utakmice', sheet: 'Utakmice', set: 'teamMatches', title: 'Utakmice momčadi: protivnik, domaćin ili gost, natjecanje, rezultat',
        columns: [N('TeamMatchID', 'ID'), D('OccurDate', 'Datum'), T('Title', 'Termin', 22), T('Opponent', 'Protivnik', 20), E('Venue', 'Mjesto', W.venue, 10),
            T('Competition', 'Natjecanje', 18), T('SportCode', 'Sport', 10), E('Status', 'Stanje', W.matchStatus, 11), N('OurScore', 'Mi'), N('TheirScore', 'Oni'),
            T('ScoreText', 'Rezultat (setovi)', 14), E('ScoreSource', 'Rezultat iz', W.scoreSource, 14), E('Source', 'Unesena', W.matchSource, 11),
            T('SquadSentByName', 'Sastav poslao', 18), DT('SquadSentAt', 'Sastav poslan'), T('ScorerName', 'Zapisničar', 18)],
    },
    {
        file: 'sastavi-utakmica', sheet: 'Sastavi utakmica', set: 'teamMatchPlayers', title: 'Tko je bio u sastavu, postava, golovi i kartoni po utakmici',
        columns: [N('TeamMatchID', 'Utakmica'), D('OccurDate', 'Datum'), T('Title', 'Termin', 22), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22),
            E('Status', 'Sastav', W.squadStatus, 14), B('Starter', 'Početna postava'), T('Position', 'Pozicija', 8), N('ShirtNo', 'Broj dresa'),
            B('Captain', 'Kapetan'), N('Goals', 'Golovi / koševi'), N('Cards', 'Kartoni'), T('CalledByName', 'Pozvao', 18), DT('CalledAt', 'Pozvan')],
    },
    // task 80, at the end too: the statute's voting rules, the bodies, the votes and their frozen rolls
    {
        file: 'pravila-statuta', sheet: 'Pravila statuta', set: 'statutes', title: 'Pravila glasanja iz statuta, svaka verzija: tko je upisao i tko potvrdio',
        columns: [N('StatuteID', 'ID'), N('Version', 'Verzija'), E('Status', 'Stanje', W.statuteStatus, 11), T('Reference', 'Statut', 24), D('AdoptedOn', 'Donesen'),
            T('VoterCategories', 'Glasaju kategorije', 18), T('VotersArticle', 'Članak', 8), E('FeeRule', 'Uvjet članarine', W.feeRule, 14), T('FeeArticle', 'Članak', 8),
            B('MinorsVote', 'Maloljetnici 14+'), T('MinorsArticle', 'Članak', 8), B('ParentVotes', 'Roditelj za dijete'), B('SecretAllowed', 'Tajno glasanje'),
            B('ProxiesAllowed', 'Punomoći'), N('ProxyLimit', 'Najviše punomoći'), T('Bodies', 'Tijela', 40), T('Types', 'Vrste odluka', 60),
            T('TypedByName', 'Upisao', 18), DT('TypedAt', 'Upisano'), T('ConfirmedByName', 'Potvrdio', 18), DT('ConfirmedAt', 'Potvrđeno'), DT('ReplacedAt', 'Zamijenjeno')],
    },
    {
        file: 'clanovi-tijela', sheet: 'Članovi tijela', set: 'bodyMembers', title: 'Tko je u upravnom i nadzornom odboru, od kada do kada',
        columns: [N('BodyMemberID', 'ID'), E('Body', 'Tijelo', W.body, 14), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), D('FromDate', 'Od'), D('ToDate', 'Do'),
            T('AddedByName', 'Upisao', 18), T('EndedByName', 'Završio', 18)],
    },
    {
        file: 'glasanja', sheet: 'Glasanja', set: 'votes', title: 'Raspisana glasanja: broj, vrsta, tijelo, obvezujuće ili savjetovanje, popis birača',
        columns: [N('VoteID', 'ID'), T('Label', 'Broj', 9), T('Title', 'Naslov', 30), E('TypeCode', 'Vrsta odluke', W.voteType, 18), E('Body', 'Tijelo', W.body, 14),
            B('Binding', 'Obvezujuće'), E('Majority', 'Većina', W.majority, 16), E('Quorum', 'Kvorum', W.quorum, 12), B('Secret', 'Tajno'), N('StatuteID', 'Pravila (ID)'),
            D('RollDate', 'Popis na dan'), DT('StartsAt', 'Početak (UTC)'), N('RollSize', 'Na popisu'), N('RollEligible', 'S pravom glasa'),
            E('Status', 'Stanje', W.voteStatus, 11), T('CalledByName', 'Raspisao', 18), DT('CalledAt', 'Raspisano'), T('CancelledByName', 'Otkazao', 18),
            DT('CancelledAt', 'Otkazano'), T('CancelReason', 'Razlog otkazivanja', 24), DT('EndsAt', 'Kraj (UTC)'), N('NoticeDays', 'Rok najave (dana)'),
            DT('OpenedAt', 'Otvoreno (UTC)'), T('ContentHash', 'Otisak teksta (SHA-256)', 66), DT('FinishedAt', 'Prebrojano (UTC)'), N('DecisionID', 'Odluka (ID)')],
    },
    {
        file: 'popisi-biraca', sheet: 'Popisi birača', set: 'voteRoll', title: 'Popis birača svakog glasanja, zamrznut na dan raspisivanja',
        columns: [T('Vote', 'Glasanje', 9), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), E('Category', 'Kategorija', W.category, 12), N('Age', 'Dob'),
            B('Eligible', 'Pravo glasa'), E('Reason', 'Razlog', W.rollReason, 22), E('Casts', 'Glasa', W.casts, 16), B('FrozenEligible', 'Pravo glasa (zamrznuto)'),
            E('FrozenReason', 'Razlog (zamrznuto)', W.rollReason, 22), B('AddedLater', 'Dodan ispravkom'), DT('CorrectedAt', 'Ispravljeno')],
    },
    {
        file: 'ispravci-popisa-biraca', sheet: 'Ispravci popisa birača', set: 'voteRollChanges', title: 'Ispravci zamrznutih popisa birača, svaki s razlogom',
        columns: [N('ChangeID', 'ID'), T('Vote', 'Glasanje', 9), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), B('FromEligible', 'Prije'),
            E('FromReason', 'Razlog prije', W.rollReason, 20), B('ToEligible', 'Poslije'), E('ToReason', 'Razlog poslije', W.rollReason, 20), T('Note', 'Obrazloženje', 30),
            N('ObjectionID', 'Prigovor'), T('ByName', 'Ispravio', 18), E('ByRole', 'Uloga', W.role, 12), DT('At', 'Vrijeme')],
    },
    {
        file: 'prigovori-na-popis', sheet: 'Prigovori na popis', set: 'voteObjections', title: 'Prigovori članova i roditelja na popis birača i odgovori uprave',
        columns: [N('ObjectionID', 'ID'), T('Vote', 'Glasanje', 9), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), T('ByName', 'Podnio', 18),
            T('Text', 'Prigovor', 36), E('Status', 'Stanje', W.objectionStatus, 11), DT('CreatedAt', 'Podnesen'), T('DecidedByName', 'Odlučio', 18),
            DT('DecidedAt', 'Odlučeno'), T('Note', 'Obrazloženje', 30)],
    },
    // task 81: the proposals, the files, who voted, a public vote's choices, a secret vote's box (no member), the hash chains
    {
        file: 'prijedlozi-glasanja', sheet: 'Prijedlozi', set: 'voteProposals', title: 'Prijedlozi svakog glasanja, kako su raspisani i zaključani',
        columns: [T('Vote', 'Glasanje', 9), N('Seq', 'Redni broj'), E('Kind', 'Vrsta', W.proposalKind, 22), T('Title', 'Naslov', 30), T('Text', 'Tekst', 60),
            N('Seats', 'Mjesta'), T('Options', 'Mogućnosti / kandidati', 40)],
    },
    {
        file: 'prilozi-glasanja', sheet: 'Prilozi', set: 'voteFiles', title: 'Prilozi glasanja s otiskom (SHA-256)',
        columns: [T('Vote', 'Glasanje', 9), N('FileID', 'ID'), T('FileName', 'Datoteka', 30), T('MimeType', 'Vrsta', 16), N('SizeBytes', 'Veličina (B)'),
            T('Sha256', 'SHA-256', 66), T('AddedByName', 'Dodao', 18), DT('AddedAt', 'Dodano')],
    },
    {
        file: 'predani-glasovi', sheet: 'Tko je glasao', set: 'voteCasts', title: 'Tko je glasao (član sam ili roditelj) i potvrda glasa -- bez izbora tajnog glasanja',
        columns: [T('Vote', 'Glasanje', 9), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), E('CastAs', 'Glasao', W.casts, 16), T('CastByName', 'Predao', 18),
            DT('CastAt', 'Vrijeme'), T('Receipt', 'Potvrda', 16), N('ChainSeq', 'Događaj u lancu')],
    },
    {
        file: 'javni-glasovi', sheet: 'Javni glasovi', set: 'voteBallots', title: 'Javna glasanja: tko je kako glasao',
        columns: [T('Vote', 'Glasanje', 9), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), N('Proposal', 'Prijedlog'), E('Answer', 'Glas', W.answer, 12),
            T('Picks', 'Odabrane mogućnosti (ID)', 20)],
    },
    {
        file: 'tajna-glasacka-kutija', sheet: 'Tajna kutija', set: 'voteSecretBox', title: 'Tajna glasanja: izbori bez ikakve veze s glasačem (nasumičan ključ), nakon kraja',
        columns: [T('Vote', 'Glasanje', 9), T('BallotKey', 'Ključ', 34), N('Proposal', 'Prijedlog'), E('Answer', 'Glas', W.answer, 12), T('Picks', 'Odabrane mogućnosti (ID)', 20)],
    },
    {
        file: 'lanac-glasanja', sheet: 'Lanac', set: 'voteChain', title: 'Lanac događaja svakog završenog glasanja: svaki s otiskom prethodnog (bin/CheckVoteChain.js)',
        columns: [T('Vote', 'Glasanje', 9), N('VoteID', 'ID glasanja'), N('Seq', 'Redni broj'), E('Kind', 'Događaj', W.chainKind, 20), T('At', 'Vrijeme (UTC)', 19),
            T('Payload', 'Sadržaj (JSON)', 80), T('PrevHash', 'Otisak prethodnog', 66), T('Hash', 'Otisak', 66)],
    },
    // task 82: sessions in the room and online, proxies, rounds, paper, the minutes and the filings for the county office
    {
        file: 'sjednice', sheet: 'Sjednice', set: 'sessions', title: 'Sjednice tijela (u dvorani i na daljinu): pravila iz statuta, predsjedavajući, zapisničar, ovjerovitelji',
        columns: [N('VoteID', 'ID'), T('Label', 'Broj', 9), T('Title', 'Naslov', 30), E('Body', 'Tijelo', W.body, 16), N('Regular', 'Redovna'),
            T('Place', 'Mjesto', 24), DT('StartsAt', 'Početak'), N('Remote', 'Na daljinu'), N('ProxiesAllowed', 'Punomoći'), N('ProxyLimit', 'Najviše po osobi'),
            E('TieRule', 'Jednak broj glasova', W.tieRule, 18), N('WaitMinutes', 'Čekanje (min)'), E('WaitQuorum', 'Kvorum nakon čekanja', W.quorum, 14),
            T('ChairName', 'Predsjedavajući', 18), T('RecorderName', 'Zapisničar', 18), T('Verifier1Name', 'Ovjerovitelj', 18), T('Verifier2Name', 'Ovjerovitelj', 18),
            E('Status', 'Stanje', W.voteStatus, 11), DT('OpenedAt', 'Otvorena'), DT('FinishedAt', 'Završena'), DT('WaitStartedAt', 'Čekanje od'),
            T('PostponeReason', 'Zašto odgođena', 30), N('RepeatOfVoteID', 'Ponavlja sjednicu (ID)')],
    },
    {
        file: 'dnevni-red', sheet: 'Dnevni red', set: 'sessionItems', title: 'Dnevni red svake sjednice: točke, o čemu se glasa i kako',
        columns: [T('Session', 'Sjednica', 9), N('Seq', 'Točka'), T('Title', 'Naslov', 30), T('Text', 'Tekst', 60), N('Decides', 'Glasa se'),
            E('TypeCode', 'Vrsta odluke', W.voteType, 18), E('Majority', 'Većina', W.majority, 18), N('Secret', 'Tajno'), E('Kind', 'Oblik', W.proposalKind, 22),
            N('Seats', 'Mjesta'), T('Options', 'Mogućnosti / kandidati (JSON)', 40), N('Represents', 'Osobe za zastupanje')],
    },
    {
        file: 'prisutnost-sjednica', sheet: 'Prisutnost', set: 'sessionAttendance', title: 'Tko je bio prisutan na sjednici (u dvorani ili na daljinu) i kako je zabilježeno',
        columns: [T('Session', 'Sjednica', 9), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22), E('Via', 'Gdje', W.via, 12), N('Paper', 'Glasa na papiru'),
            E('Method', 'Zabilježeno', W.attendMethod, 12), DT('InAt', 'Došao'), DT('OutAt', 'Otišao'), T('ByName', 'Zabilježio', 18)],
    },
    {
        file: 'punomoci', sheet: 'Punomoći', set: 'sessionProxies', title: 'Punomoći: tko za koga, potpisani papir s otiskom (SHA-256), povučene',
        columns: [N('ProxyID', 'ID'), T('Session', 'Sjednica', 9), T('Principal', 'Daje punomoć', 22), T('Holder', 'Opunomoćenik', 22), T('FileName', 'Datoteka', 24),
            T('Sha256', 'SHA-256', 66), E('Status', 'Stanje', W.proxyStatus, 10), T('AddedByName', 'Unio', 18), DT('AddedAt', 'Uneseno'),
            T('WithdrawnByName', 'Povukao', 18), DT('WithdrawnAt', 'Povučeno'), T('WithdrawnHow', 'Kako', 10)],
    },
    {
        file: 'krugovi-glasanja', sheet: 'Krugovi glasanja', set: 'sessionRounds', title: 'Krugovi glasanja na sjednici: tko je mogao glasati (u brojkama), kvorum, papir',
        columns: [N('VoteID', 'ID'), T('Session', 'Sjednica', 9), N('ItemSeq', 'Točka'), N('RoundNo', 'Krug'), E('Reason', 'Zašto', W.roundReason, 22),
            T('Title', 'Naslov', 30), N('Secret', 'Tajno'), N('Minutes', 'Minuta'), N('Present', 'Mogli glasati'), N('Room', 'U dvorani'), N('Online', 'Na daljinu'),
            N('Proxies', 'Po punomoći'), N('PaperVoters', 'Na papiru'), E('Quorum', 'Kvorum', W.quorum, 14), N('Reduced', 'Smanjeni kvorum'), N('Seats', 'Mjesta'),
            DT('StartsAt', 'Otvoren'), DT('EndsAt', 'Kraj'), DT('PaperDoneAt', 'Papir unesen'), DT('FinishedAt', 'Prebrojano'), T('OpenedByName', 'Otvorio', 18),
            N('DecisionID', 'Odluka (ID)')],
    },
    {
        file: 'glasaci-krugova', sheet: 'Glasači krugova', set: 'sessionRoundVoters', title: 'Tko je mogao glasati u svakom krugu (zamrznuto pri otvaranju)',
        columns: [T('Session', 'Sjednica', 9), N('ItemSeq', 'Točka'), N('RoundNo', 'Krug'), N('MemberNo', 'Broj člana'), T('Member', 'Član', 22),
            E('Via', 'Kako', W.via, 12), N('Paper', 'Na papiru'), N('HolderNo', 'Opunomoćenik (broj člana)')],
    },
    {
        file: 'papirnati-glasovi', sheet: 'Papir', set: 'sessionPaper', title: 'Papirnati glasovi upisani za stolom: javni listić po članu, tajno samo zbroj; svaki upisan dvaput',
        columns: [N('EntryID', 'ID'), T('Session', 'Sjednica', 9), N('ItemSeq', 'Točka'), N('RoundNo', 'Krug'), E('Kind', 'Vrsta', W.paperKind, 14),
            N('MemberNo', 'Broj člana'), T('ChoicesKey', 'Upisano (JSON)', 40), N('Ballots', 'Listića'), N('Invalid', 'Nevažećih'),
            E('Status', 'Stanje', W.paperStatus, 14), T('EnteredByName', 'Upisao', 18), DT('EnteredAt', 'Upisano'), T('ConfirmedByName', 'Potvrdio', 18),
            DT('ConfirmedAt', 'Potvrđeno')],
    },
    {
        file: 'zapisnici', sheet: 'Zapisnici', set: 'sessionMinutes', title: 'Zapisnici sjednica: tekst, potpisani sken s otiskom, zaključavanje',
        columns: [T('Session', 'Sjednica', 9), T('Text', 'Tekst', 80), T('SavedByName', 'Uredio', 18), DT('SavedAt', 'Spremljeno'), T('ScanFileName', 'Sken', 24),
            T('ScanSha256', 'SHA-256 skena', 66), T('TextSha256', 'SHA-256 teksta', 66), T('LockedByName', 'Zaključao', 18), DT('LockedAt', 'Zaključano'),
            T('LockedHash', 'Otisak u lancu', 66)],
    },
    {
        file: 'prijave-uredu', sheet: 'Za registar udruga', set: 'sessionFilings', title: 'Što treba predati nadležnom uredu (Zakon o udrugama čl. 19, 27): rok, predano',
        columns: [N('FilingID', 'ID'), T('Session', 'Sjednica', 9), E('Kind', 'Što', W.filingKind, 26), N('Item', 'Točka'), T('Article', 'Propis', 30),
            D('DueOn', 'Rok'), D('DoneOn', 'Predano'), T('DoneByName', 'Zabilježio', 18), T('Note', 'Napomena', 30)],
    },
    // task 83, volunteers (Zakon o volonterstvu NN 58/07, 22/13, 84/21): the actions, the people, the sign-ups with the contracts, the hours,
    // the costs paid back (never a reward: čl. 15), the confirmations (čl. 34)
    {
        file: 'volonterske-akcije', sheet: 'Volonterske akcije', set: 'volunteerActions', title: 'Akcije volontiranja: što, kada, gdje, koliko ljudi, što se očekuje, i činjenice o kojima zakon pita',
        columns: [N('ActionID', 'ID'), T('Title', 'Naziv', 26), T('What', 'Opis', 40), T('Expected', 'Što se očekuje', 30), T('Place', 'Mjesto', 20),
            D('StartsOn', 'Od'), T('StartTime', 'Od sati', 8), D('EndsOn', 'Do'), T('EndTime', 'Do sati', 8), N('Needed', 'Potrebno ljudi'), T('LeaderName', 'Voditelj', 18),
            B('LongTerm', 'Dugotrajno'), B('WithChildren', 'S djecom'), B('Abroad', 'Inozemstvo'), E('AbroadRegion', 'Regija', W.abroadRegion, 14),
            B('MinorsAccompanied', 'Pratnja maloljetnika'), B('HigherRisk', 'Povećani rizik'), B('Educational', 'Odgoj za volontiranje'), T('EduBasis', 'Program', 24),
            E('Service', 'Vrsta usluge', W.volunteerService, 16), E('Status', 'Stanje', W.volunteerAction, 11), T('CancelReason', 'Razlog otkazivanja', 24),
            T('CreatedByName', 'Upisao', 18), DT('CreatedAt', 'Upisano')],
    },
    {
        file: 'volonteri', sheet: 'Volonteri', set: 'volunteers', title: 'Volonteri kluba: član, korisnik ili osoba izvan kluba, s podacima za godišnje izvješće',
        columns: [N('VolunteerID', 'ID'), E('Kind', 'Tko', W.volunteerKind, 18), N('MemberNo', 'Broj člana'), T('Name', 'Ime', 14), T('Surname', 'Prezime', 16),
            D('BirthDate', 'Datum rođenja'), E('Sex', 'Spol', W.sex, 6), B('ForeignCitizen', 'Strani državljanin'), D('PaperConsentOn', 'Pisana suglasnost (papir)'),
            T('PaperConsentByName', 'Suglasnost upisao', 18), T('AddedByName', 'Dodao', 18), DT('AddedAt', 'Dodano')],
    },
    {
        file: 'prijave-volontera', sheet: 'Prijave volontera', set: 'volunteerSignups', title: 'Prijave na akcije i odluke uprave, s potpisanim ugovorom (sken u datoteke/volonteri/)',
        columns: [N('SignupID', 'ID'), N('ActionID', 'Akcija'), T('Action', 'Naziv akcije', 24), N('VolunteerID', 'Volonter'), E('Status', 'Stanje', W.volunteerSignup, 14),
            B('WantsContract', 'Traži ugovor'), T('SignedByName', 'Prijavio', 18), DT('SignedAt', 'Prijavljeno'), T('DecidedByName', 'Odlučio', 18), DT('DecidedAt', 'Odlučeno'),
            T('DecideNote', 'Napomena', 24), T('ContractName', 'Ugovor', 24), T('ContractSha256', 'SHA-256 ugovora', 66), D('ContractSignedOn', 'Potpisan'),
            T('ContractByName', 'Ugovor spremio', 18)],
    },
    {
        file: 'sati-volontiranja', sheet: 'Sati volontiranja', set: 'volunteerHours', title: 'Sati volontiranja: upisao voditelj, potvrdio volonter (ili roditelj, ili na papiru)',
        columns: [N('HoursID', 'ID'), N('ActionID', 'Akcija'), N('VolunteerID', 'Volonter'), D('Day', 'Dan'), T('FromTime', 'Od', 8), T('ToTime', 'Do', 8), N('Minutes', 'Minuta'),
            E('Status', 'Stanje', W.volunteerHours, 13), E('ConfirmedHow', 'Kako', W.confirmedHow, 13), T('DisputeReason', 'Razlog osporavanja', 24),
            T('EnteredByName', 'Upisao', 18), DT('EnteredAt', 'Upisano'), T('ConfirmedByName', 'Potvrdio', 18), DT('ConfirmedAt', 'Potvrđeno')],
    },
    {
        file: 'troskovi-volontera', sheet: 'Troškovi volontera', set: 'volunteerCosts', title: 'Naknade troškova volonterima (nikad nagrada: čl. 15), svaka s unosom u Blagajni',
        columns: [N('CostID', 'ID'), N('VolunteerID', 'Volonter'), N('ActionID', 'Akcija'), E('Kind', 'Vrsta', W.volunteerCost, 12), N('EntryID', 'Unos u Blagajni'),
            M('Cents', 'Iznos (EUR)'), D('EntryDate', 'Dan'), T('DocumentNo', 'Dokument', 14), T('AddedByName', 'Upisao', 18), DT('AddedAt', 'Upisano')],
    },
    {
        file: 'potvrde-o-volontiranju', sheet: 'Potvrde o volontiranju', set: 'volunteerConfirmations', title: 'Potvrde o volontiranju (čl. 34): zatražene i izdane, kako su izdane',
        columns: [N('ConfirmationID', 'ID'), N('VolunteerID', 'Volonter'), E('Status', 'Stanje', W.volunteerConfirmation, 10), D('FromDay', 'Od'), D('ToDay', 'Do'),
            N('Minutes', 'Minuta'), T('Actions', 'Akcije', 50), T('Training', 'Osposobljavanje', 24), T('SignerName', 'Potpisuje', 18), T('AskedByName', 'Zatražio', 18),
            DT('AskedAt', 'Zatraženo'), T('IssuedByName', 'Izdao', 18), DT('IssuedAt', 'Izdano')],
    },
];

/** The sets of ClubExportData that are not parts: the club's own data (the README) and the stored files (the ZIP's folders). */
export const NON_PART_SETS = ['meta', 'files'] as const;

/** The CSV's name inside the ZIP: podaci-csv/01-clanovi.csv */
export const partCsvName = (i: number, p: ExportPart): string => `podaci-csv/${String(i + 1).padStart(2, '0')}-${p.file}.csv`;

/** The workbook inside the ZIP. */
export const XLSX_NAME = 'podaci-excel/podaci-kluba.xlsx';
