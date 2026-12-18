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
            T('Confirmation', 'Potvrda', 10), N('TransactionID', 'Stavka izvatka'), T('Note', 'Napomena', 20), T('TakenByName', 'Primio', 18)],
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
];

/** The sets of ClubExportData that are not parts: the club's own data (the README) and the stored files (the ZIP's folders). */
export const NON_PART_SETS = ['meta', 'files'] as const;

/** The CSV's name inside the ZIP: podaci-csv/01-clanovi.csv */
export const partCsvName = (i: number, p: ExportPart): string => `podaci-csv/${String(i + 1).padStart(2, '0')}-${p.file}.csv`;

/** The workbook inside the ZIP. */
export const XLSX_NAME = 'podaci-excel/podaci-kluba.xlsx';
