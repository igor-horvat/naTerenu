-- naTerenu DB v18 -> v19  HOME, THE CHILD'S PAGE AND THE OBLIGATIONS LIST (task 25; PLAN §4.16, §5.10, §5.11, §6 `Obligation`)
--
-- Adds: ObligationKinds (the codebook of what the law wants from a club: data kinds -- missing / expired medical certificates,
--       coaches not in the register, licences running out, missing criminal-record checks, the three steps after a conviction,
--       members without an OIB or a date of birth, a statement not imported for 10 days -- and calendar kinds -- the annual
--       financial report, the volunteers' report, the assembly's minutes, changes to the Registar udruga and the RNO, the AED and
--       first-aid duty -- with who sees each, the regulation and its link; SEEDED below, the same block as tables/309_), Obligations
--       (a club's obligations, raised by the daily step `obligations` -- ObligationsFill, idempotent -- and decided by the board),
--       ClubRegisterChanges (a change of the club's name, address or president in an active club, written by ClubUpdate /
--       ClubRoleAdd / ClubRoleRemove in the same call); SensitiveAccessLog.Context + obligations (the list that names a member's
--       certificate or a person's check is a logged look).
-- Home ("Moje" mode), the child's page and Danas / Pregled add NO table: they are built from the flows that exist.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver18_to_ver19.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the seed upserted by Code, the enum widened by appending, a guarded
-- version row).

ALTER TABLE `SensitiveAccessLog` MODIFY COLUMN `Context` ENUM('roster','occurrence','list','member','check','export','person','ban','obligations') COLLATE utf8mb4_unicode_ci NOT NULL;

-- VRSTE OBVEZA -- the codebook of the club's obligations (task 25; PLAN §4.16, §6 `Obligation`; iZgrada's ObligationKinds as the
-- model): what the law still wants from a club, and where each comes from. ONE ROW PER KIND; the daily step `obligations`
-- (ObligationsFill) raises a club's Obligations rows of these kinds.
--   Code          the kind (obligations/obligationRules.ts OBLIGATION_KINDS is its twin; obligations.spec.ts compares)
--   Source        data      raised from the club's own data, and RESOLVED by itself when the data no longer shows it
--                 calendar  a date of the law (REMINDERS ONLY in v1): stays until the board marks it done or dismissed
--   Roles         the board roles that see it (PLAN §2.1): the president every kind; the treasurer the money; the secretary
--                 the members and the paperwork. Coaches and team managers see no obligation (Obveze is the board's).
--   Sensitive     medical | background: a row names a member's medical certificate or a person's criminal-record check. The
--                 list that shows such a row LOGS THE LOOK (SensitiveAccessLogAdd, context 'obligations'); its decision takes a
--                 reason from a list and NO free note (PLAN §4.0: dates and a flag, never a diagnosis or an offence).
--   LegalForms    the club's Clubs.LegalForm values it applies to ('' = every club)
--   LeadDays      calendar kinds with a yearly / fixed date: raised this many days before the due day (NULL = from the event)
--   Regulation / RegulationUrl   where the duty comes from (Croatian, as published); Confirmed 0 = a date to check
--   Note          what the board should know (Croatian)
-- The seed below is part of the schema's meaning: it lives here and in ver18_to_ver19.sql, the same block (obligations.spec.ts
-- compares). Upserted by Code: a corrected row reaches every database with the next transform.
CREATE TABLE IF NOT EXISTS `ObligationKinds` (
    `Code`           varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Source`         enum('data','calendar') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Roles`          set('president','treasurer','secretary') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Sensitive`      enum('','medical','background') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LegalForms`     varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LeadDays`       smallint(5) UNSIGNED NULL DEFAULT NULL,
    `Regulation`     varchar(400) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RegulationUrl`  varchar(300) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Confirmed`      tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Note`           varchar(500) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `SortOrder`      smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`Code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- OBLIGATION-KINDS-SEED-BEGIN
-- Read on 2026-11-13 (docs/RESEARCH.md §4.1, §4.2, §4.6; Zakon o udrugama čl. 19 and 27 read on zakon.hr the same day).
INSERT INTO `ObligationKinds` (`Code`, `Source`, `Roles`, `Sensitive`, `LegalForms`, `LeadDays`, `Regulation`, `RegulationUrl`, `Confirmed`, `Note`, `SortOrder`) VALUES
    ('medical_missing', 'data', 'president,secretary', 'medical', '', NULL, 'Zakon o sportu (NN 141/22) čl. 15; Pravilnik NN 27/2026: valjana liječnička svjedodžba najkasnije mjesec dana od početka treninga', 'https://narodne-novine.nn.hr/clanci/sluzbeni/2026_03_27_316.html', 1, NULL, 10),
    ('medical_expired', 'data', 'president,secretary', 'medical', '', NULL, 'Zakon o sportu (NN 141/22) čl. 15; Pravilnik NN 27/2026 čl. 6: pregled svakih 12 mjeseci (razred IA: 24), savez može propisati kraće', 'https://narodne-novine.nn.hr/clanci/sluzbeni/2026_03_27_316.html', 1, NULL, 20),
    ('coach_register', 'data', 'president,secretary', '', '', NULL, 'Zakon o sportu (NN 141/22) čl. 29 st. 3: stručne poslove u sportu obavljaju osobe upisane u Registar stručnih kadrova (NISuS)', 'https://www.zakon.hr/z/300/', 1, NULL, 30),
    ('coach_licence', 'data', 'president,secretary', '', '', NULL, 'Zakon o sportu (NN 141/22) čl. 20 st. 6: licenca se obnavlja svake 3 godine (20 sati usavršavanja), gdje je savez traži', 'https://www.zakon.hr/z/300/', 1, NULL, 40),
    ('background_check', 'data', 'president', 'background', '', NULL, 'Zakon o pravnim posljedicama osude, kaznenoj evidenciji i rehabilitaciji čl. 14 st. 2: posebno uvjerenje za osobe koje rade s djecom', 'https://www.zakon.hr/z/554/', 1, 'Koliko često ponoviti provjeru zakon ne kaže: klub to postavlja u Postavkama kluba.', 50),
    ('ban_step', 'data', 'president', 'background', '', NULL, 'Zakon o sportu (NN 141/22) čl. 111: udaljiti osobu u 3 dana, raskinuti ugovor u 8 dana, razriješiti dužnosti u 30 dana', 'https://www.zakon.hr/z/300/', 1, NULL, 60),
    ('member_data', 'data', 'president,secretary', '', '', NULL, 'Zakon o udrugama čl. 12: popis članova vodi i OIB i datum rođenja člana', 'https://www.zakon.hr/z/64/zakon-o-udrugama', 1, NULL, 70),
    ('statement_old', 'data', 'president,treasurer', '', '', NULL, 'Na Terenu: bez izvatka mlađeg od 10 dana podsjetnici za članarine stoje (plaćeno se ne vidi)', NULL, 1, NULL, 80),
    ('annual_report', 'calendar', 'president,treasurer', '', 'udruga,ustanova', 120, 'Zakon o financijskom poslovanju i računovodstvu neprofitnih organizacija (NN 121/14, 114/22); Pravilnik o izvještavanju u neprofitnom računovodstvu: godišnji financijski izvještaj u roku od 60 dana od isteka godine', 'https://mfin.gov.hr/istaknute-teme/neprofitne-organizacije/financijsko-izvjestavanje/116', 1, 'Jednostavno knjigovodstvo: G-PR-IZ-NPF s bilješkama; dvojno: BIL-NPF i PR-RAS-NPF. Rok koji padne na neradni dan pomiče se na prvi radni dan (za 2025. bio je 2. 3. 2026.).', 110),
    ('volunteers_report', 'calendar', 'president,secretary', '', '', 120, 'Zakon o volonterstvu; Pravilnik NN 109/2021: izvješće organizatora volontiranja ministarstvu do 31. ožujka za prethodnu godinu', 'https://narodne-novine.nn.hr/clanci/sluzbeni/2021_10_109_1920.html', 1, 'Samo ako je klub u godini imao volontere (npr. treneri i pomoćnici bez naknade): inače odbacite obvezu.', 120),
    ('assembly_minutes', 'calendar', 'president,secretary', '', 'udruga', NULL, 'Zakon o udrugama čl. 19 st. 1: osoba ovlaštena za zastupanje dostavlja zapisnik s redovne sjednice skupštine nadležnom upravnom tijelu županije, odnosno Grada Zagreba', 'https://www.zakon.hr/z/64/zakon-o-udrugama', 1, 'Zakon ne propisuje rok dostave; upravni nadzor (čl. 43-44) provjerava dostavljaju li se zapisnici. Ako je sjednica bila izvanredna, odbacite obvezu.', 130),
    ('registry_change', 'calendar', 'president,secretary', '', 'udruga', NULL, 'Zakon o udrugama čl. 27 st. 1 i 4: promjena naziva, sjedišta i adrese ili osoba ovlaštenih za zastupanje prijavljuje se Registru udruga u roku od 60 dana od donošenja odluke (kasniji zahtjev se odbacuje)', 'https://www.zakon.hr/z/64/zakon-o-udrugama', 1, 'Rok teče od dana ODLUKE o promjeni; aplikacija ga broji od dana kad je promjena upisana u aplikaciju.', 140),
    ('rno_change', 'calendar', 'president,treasurer,secretary', '', 'udruga,ustanova', NULL, 'Registar neprofitnih organizacija (Ministarstvo financija): promjena podataka prijavljuje se obrascem RNO-P u roku od 7 radnih dana', 'https://mfin.gov.hr/istaknute-teme/neprofitne-organizacije/registar-neprofitnih-organizacija/118', 1, NULL, 150),
    ('aed_first_aid', 'calendar', 'president,treasurer,secretary', '', '', 540, 'Pravilnik NN 27/2026 čl. 13, 14 i 17: na treningu AVD (defibrilator), oprema za prvu pomoć i osoba osposobljena za osnovno održavanje života, nakon prijelaznog razdoblja od 2 godine', 'https://narodne-novine.nn.hr/clanci/sluzbeni/2026_03_27_316.html', 0, 'Datum je procjena (oko 26. 3. 2028.: Pravilnik je objavljen 18. 3. 2026.): potvrdite ga u Pravilniku.', 160)
ON DUPLICATE KEY UPDATE `Source` = VALUES(`Source`), `Roles` = VALUES(`Roles`), `Sensitive` = VALUES(`Sensitive`), `LegalForms` = VALUES(`LegalForms`),
    `LeadDays` = VALUES(`LeadDays`), `Regulation` = VALUES(`Regulation`), `RegulationUrl` = VALUES(`RegulationUrl`), `Confirmed` = VALUES(`Confirmed`),
    `Note` = VALUES(`Note`), `SortOrder` = VALUES(`SortOrder`);
-- OBLIGATION-KINDS-SEED-END

-- OBVEZA KLUBA (task 25; PLAN §4.16, §5.10, §6 `Obligation (club, kind, subject?, due, status, source)`): ONE THING THE LAW STILL
-- WANTS FROM THE CLUB, raised by the daily step `obligations` -- ObligationsFill(club, day), THE ONE WRITER of new rows, IDEMPOTENT
-- (a second run of the same day adds and changes nothing) -- and decided by the board (ClubObligationDecide).
--   Kind          ObligationKinds.Code
--   ObKey         THE SUBJECT AND THE OCCURRENCE, so one condition is one row and a NEW occurrence is a new row:
--                   m:<MemberID>[|<day>]   a member (medical_missing; medical_expired with its "fit until"; member_data)
--                   u:<UserID>[|<day>]     a coach (coach_register; coach_licence with the licence's day)
--                   p:<UserID>|<day or ->  a person needing a criminal-record check (the next check's day; - = none)
--                   b:<BanID>:<step>       a step of a conviction (removed | contract | office)
--                   y:<year>               a yearly report (annual_report, volunteers_report)
--                   d:<day>                the day of an assembly session or of a change of the club's data
--                   none | last:<day>      statement_old (never imported | the last import's day)
--                   aed                    aed_first_aid
--   Source        data (RESOLVED by the fill when the data no longer shows it) | calendar (stays until decided)
--   MemberID / UserID / PersonID / SubjectName   who it is about (none for a club-wide one); the name as when last seen
--   Detail        what exactly: member_data 'oib' | 'birth' | 'oib,birth'; coach_register 'no' | 'unknown'; background_check
--                 'missing' | 'expired' | 'due'; ban_step the step; statement_old 'none' | 'old'; registry / RNO the fields
--                 that changed that day ('address,name,president')
--   DueDate       the day it is due (NULL = now / no legal deadline)
--   Status        open | done (the board did it) | dismissed (does not apply, with a reason) | resolved (the data no longer
--                 shows it: set by the fill; a resolved row raised again is open again)
--   Reason / Note the board's decision: Reason on_paper | left_club | not_needed | other; Note free text up to 300 -- NEVER on a
--                 Sensitive kind (a medical certificate, a criminal-record check: PLAN §4.0, no diagnosis, no offence)
-- Erase: DecidedByUserID cleared (the name stays: the club's record); a data row about the erased coach / person is deleted (the
-- fill raises what still holds). No proc deletes any other row.
CREATE TABLE IF NOT EXISTS `Obligations` (
    `ObligationID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Kind`             varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ObKey`            varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Source`           enum('data','calendar') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `UserID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `PersonID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `SubjectName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Detail`           varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DueDate`          date NULL DEFAULT NULL,
    `Status`           enum('open','done','dismissed','resolved') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `FirstSeenOn`      date NOT NULL,
    `LastSeenOn`       date NOT NULL,
    `ResolvedOn`       date NULL DEFAULT NULL,
    `Reason`           enum('','on_paper','left_club','not_needed','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ObligationID`),
    UNIQUE KEY `UK_Obligations_Key` (`ClubID`, `Kind`, `ObKey`),
    KEY `IX_Obligations_Club` (`ClubID`, `Status`, `DueDate`),
    KEY `IX_Obligations_Member` (`MemberID`),
    KEY `IX_Obligations_User` (`UserID`),
    KEY `IX_Obligations_DecidedBy` (`DecidedByUserID`),
    CONSTRAINT `FK_Obligations_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Obligations_Kinds`
        FOREIGN KEY (`Kind`) REFERENCES `ObligationKinds` (`Code`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A CHANGE THE REGISTERS MUST BE TOLD OF (task 25; PLAN §4.16 "changes to the Registar udruga within 60 days and to the RNO within
-- 7 working days (raised when the president, the address or the name changes)"): ONE ROW PER CHANGE, written IN THE SAME CALL as
-- the change by ClubRegisterChangeNote -- from ClubUpdate (LegalName = the name; Address / PostalCode / City = the address) and
-- ClubRoleAdd / ClubRoleRemove (a president's role) -- and ONLY in an ACTIVE or PAUSED club (data typed in setup is the club's
-- first entry, not a change). The obligations fill turns a day's changes into one registry_change and one rno_change.
--   Field       name | address | president
--   OldValue / NewValue   what it was and became (the president: the person's name; '' = none) -- the club's record
--   ChangedOn   Zagreb's day of the change (the registers' deadlines count from the DECISION: the board's note says so)
-- Erase: ByUserID cleared, the names stay (the club's history, as the register keeps it).
CREATE TABLE IF NOT EXISTS `ClubRegisterChanges` (
    `ChangeID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`       int(11) UNSIGNED NOT NULL,
    `Field`        enum('name','address','president') COLLATE utf8mb4_unicode_ci NOT NULL,
    `OldValue`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NewValue`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ChangedOn`    date NOT NULL,
    `ChangedAt`    datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ChangeID`),
    KEY `IX_ClubRegisterChanges_Club` (`ClubID`, `ChangedOn`),
    KEY `IX_ClubRegisterChanges_By` (`ByUserID`),
    CONSTRAINT `FK_ClubRegisterChanges_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 19 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 19);
