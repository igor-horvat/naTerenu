-- Na Terenu DEMO DATA -- the CODE PROFILE ONLY (a laptop), for development and for showing the
-- apps. NEVER on a server: bin/seedDemo.sh refuses outside the code profile, and
-- bin/createTablesInDB.sh calls it only there.
--
-- Loaded by bin/seedDemo.sh AFTER it has filled tmpDemoUsers (one row per account, each with
-- its own random password, which the script prints and stores nowhere). Passwords are stored as
-- the API stores them: SHA-256 of password + salt (kriptiraj).
--
-- What is here (task 02; PLAN §11):
--   * our admin: one account with Users.Role 0 (the console)
--   * "NK Primjer" (an udruga, the plain tax case, ACTIVE, with a signed DPA record and one bank
--     account): a president, a treasurer, a secretary, two coaches; the season 2026/27, the
--     section Nogomet, three groups (U9, U11, U13); coach 1 has U9 and U11, coach 2 has U13
--   * parents with children (PERSONS and GUARDIAN LINKS; no household):
--       Luka Horvat    a mother and a father (guardians) and a grandmother (helper)
--       Ema and Filip Kovač   two siblings; mother and father EACH tied to BOTH
--       Nika Babić     one parent alone
--       Dino Marić     16, WITH AN OWN ACCOUNT (the person carries the UserID); his mother is his guardian
--   * "KK Primjer" (a second club, in SETUP: it sends nothing to parents) where one of those
--     parents -- Marko Kovač, the siblings' father -- is the treasurer; its own president,
--     season, section and one group
--
-- Task 69 added: every section points at its sport of the list (Nogomet, Košarka); RK Uzorak's request asks for
-- Rukomet. The tennis club "TK Primjer" is demoTennis.sql (loaded by bin/seedDemo.sh after the rest).
--
-- Task 07 added: two places for NK Primjer and one for KK Primjer; the RNO register filled from the
-- SAMPLE file (16 made-up organisations); one club request that waits ("RK Uzorak", asked by Sanja
-- Babić as its secretary). KK Primjer is the club to try the onboarding checklist on: in setup, with
-- no DPA, no bank account and no safeguarding contact yet.
--
-- THE MEMBER RECORDS (task 08) are in demoMembers.sql, loaded right after this file by
-- bin/seedDemo.sh: they point at THE SAME PERSONS, found by (Name, Surname, BirthDate) for a demo
-- child and by the account's e-mail for a demo adult -- the names and the birth dates below are
-- fixed for that. The groups are 'U9', 'U11', 'U13' of season '2026/27' in club slug 'nk-primjer'.
-- All addresses are @naterenu.test (a reserved name: nothing is ever delivered there).

-- Refuse to run twice, and without the accounts the script fills in.
SET @demo_ok = ((SELECT COUNT(*) FROM tmpDemoUsers) > 0
                AND NOT EXISTS (SELECT 1 FROM `Users` WHERE `Email` LIKE '%@naterenu.test'));

-- Verified accounts (Activity 1), Croatian, both consents.
INSERT INTO `Users` (`Email`, `Password`, `Salt`, `PassUuid`, `Name`, `Surname`, `Activity`, `Role`, `ExpireDate`,
                     `ThemeID`, `LangID`, `Perm`, `FirstDate`)
    SELECT t.`Email`, SHA2(CONCAT(t.`Password`, t.`Salt`), 256), t.`Salt`, UUID(), t.`Name`, t.`Surname`, 1, t.`Role`,
           NOW() + INTERVAL 3 MONTH, 0, 5, '11-111111111', NOW()
    FROM tmpDemoUsers t WHERE @demo_ok;
INSERT IGNORE INTO `UserSettings` (`UserID`, `LangID`)
    SELECT u.`UserID`, 5 FROM `Users` u INNER JOIN tmpDemoUsers t ON t.`Email` = u.`Email` WHERE @demo_ok;
INSERT IGNORE INTO `UserConsents` (`UserID`, `DocType`, `DocVersion`, `Source`, `AppName`, `Locale`)
    SELECT u.`UserID`, d.`DocType`, d.`DocVersion`, 'seed', 'seed', 'hr'
    FROM `Users` u INNER JOIN tmpDemoUsers t ON t.`Email` = u.`Email`
    CROSS JOIN (SELECT 'privacy' AS `DocType`, '2026-11-11' AS `DocVersion` UNION ALL SELECT 'terms', '2026-11-11') d
    WHERE @demo_ok;

SET @u_admin  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'admin@naterenu.test');
SET @u_pres   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test');
SET @u_treas  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'blagajnik@naterenu.test');
SET @u_sec    = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @u_coach1 = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener1@naterenu.test');
SET @u_coach2 = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener2@naterenu.test');
SET @u_mama1  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test');
SET @u_tata1  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tata.horvat@naterenu.test');
SET @u_baka1  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'baka.horvat@naterenu.test');
SET @u_mama2  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.kovac@naterenu.test');
SET @u_tata2  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tata.kovac@naterenu.test');
SET @u_mama3  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.babic@naterenu.test');
SET @u_mama4  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.maric@naterenu.test');
SET @u_dino   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'dino.maric@naterenu.test');
SET @u_preskk = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik.kk@naterenu.test');

-- ---- persons: every account its own (Dino's carries his birth date: he is 16) ----------------
INSERT IGNORE INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`, `Sex`, `CreatedByUserID`)
    SELECT u.`UserID`, u.`Name`, u.`Surname`,
           IF(u.`Email` = 'dino.maric@naterenu.test', '2010-05-14', NULL),
           IF(u.`Email` = 'dino.maric@naterenu.test', 'm', ''),
           IF(u.`Email` = 'dino.maric@naterenu.test', @u_mama4, u.`UserID`)
    FROM `Users` u INNER JOIN tmpDemoUsers t ON t.`Email` = u.`Email` WHERE @demo_ok;
SET @p_dino = (SELECT `PersonID` FROM `Persons` WHERE `UserID` = @u_dino);

-- ---- children without an account --------------------------------------------------------------
INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`, `Sex`, `CreatedByUserID`)
    SELECT NULL, 'Luka', 'Horvat', '2016-03-21', 'm', @u_mama1 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT NULL, 'Ema',   'Kovač', '2015-09-02', 'f', @u_mama2 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT NULL, 'Filip', 'Kovač', '2017-11-30', 'm', @u_mama2 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT NULL, 'Nika',  'Babić', '2014-06-08', 'f', @u_mama3 FROM DUAL WHERE @demo_ok;
SET @p_luka  = (SELECT `PersonID` FROM `Persons` WHERE `UserID` IS NULL AND `Name` = 'Luka'  AND `Surname` = 'Horvat' AND `BirthDate` = '2016-03-21' AND `CreatedByUserID` = @u_mama1);
SET @p_ema   = (SELECT `PersonID` FROM `Persons` WHERE `UserID` IS NULL AND `Name` = 'Ema'   AND `Surname` = 'Kovač'  AND `BirthDate` = '2015-09-02' AND `CreatedByUserID` = @u_mama2);
SET @p_filip = (SELECT `PersonID` FROM `Persons` WHERE `UserID` IS NULL AND `Name` = 'Filip' AND `Surname` = 'Kovač'  AND `BirthDate` = '2017-11-30' AND `CreatedByUserID` = @u_mama2);
SET @p_nika  = (SELECT `PersonID` FROM `Persons` WHERE `UserID` IS NULL AND `Name` = 'Nika'  AND `Surname` = 'Babić'  AND `BirthDate` = '2014-06-08' AND `CreatedByUserID` = @u_mama3);

-- ---- guardian links: one row per (child, adult) -----------------------------------------------
INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `AddedByUserID`)
    -- Luka: mother and father (guardians), grandmother (helper)
    SELECT @p_luka, @u_mama1, 'mother', 'full', @u_mama1 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @p_luka,  @u_tata1, 'father',      'full',   @u_mama1 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @p_luka,  @u_baka1, 'grandmother', 'helper', @u_mama1 FROM DUAL WHERE @demo_ok
    -- two siblings: each parent tied to both
    UNION ALL SELECT @p_ema,   @u_mama2, 'mother', 'full', @u_mama2 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @p_ema,   @u_tata2, 'father', 'full', @u_mama2 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @p_filip, @u_mama2, 'mother', 'full', @u_mama2 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @p_filip, @u_tata2, 'father', 'full', @u_mama2 FROM DUAL WHERE @demo_ok
    -- a parent alone with one child
    UNION ALL SELECT @p_nika,  @u_mama3, 'mother', 'full', @u_mama3 FROM DUAL WHERE @demo_ok
    -- a child of 16 with an own account: his mother is still his guardian (until 18)
    UNION ALL SELECT @p_dino,  @u_mama4, 'mother', 'full', @u_mama4 FROM DUAL WHERE @demo_ok;

-- ---- NK Primjer: the club, its account, its DPA, its structure --------------------------------
INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Address`, `PostalCode`, `City`, `LegalForm`, `InVat`, `ProfitTaxPayer`,
                     `Bookkeeping`, `FoundedYear`, `Status`, `ContactEmail`, `ContactPhone`, `SafeguardingUserID`, `CreatedByUserID`)
    SELECT '58204193762', 'Nogometni klub Primjer', 'NK Primjer', 'nk-primjer', 'Sportska 1', '10000', 'Zagreb', 'udruga', 0, 0,
           'single', 1998, 'active', 'klub@naterenu.test', '+38512345670', @u_sec, @u_admin
    FROM DUAL WHERE @demo_ok
    UNION ALL
    SELECT '31975028646', 'Košarkaški klub Primjer', 'KK Primjer', 'kk-primjer', 'Dvoranska 5', '10000', 'Zagreb', 'udruga', 0, 0,
           'single', 2011, 'setup', 'kk@naterenu.test', '+38512345671', NULL, @u_admin
    FROM DUAL WHERE @demo_ok;
SET @c_nk = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @c_kk = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'kk-primjer');

INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `HolderName`, `OpeningBalance`, `OpeningDate`, `IsDefault`)
    SELECT @c_nk, 'HR2923600001102345678', 'Demo banka', 'NOGOMETNI KLUB PRIMJER', 0, '2026-08-01', 1 FROM DUAL WHERE @demo_ok;
INSERT INTO `ClubContracts` (`ClubID`, `Kind`, `Status`, `SignedOn`, `SignedByName`, `PlanTerms`, `Notes`, `CreatedByUserID`)
    SELECT @c_nk, 'dpa', 'signed', '2026-11-01', 'Zoran Predsjednić', 'Pilot: besplatno.', 'Demo zapis; PDF nije priložen.', @u_admin
    FROM DUAL WHERE @demo_ok;

INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`)
    SELECT @c_nk, '2026/27', '2026-08-01', '2027-07-31', 1 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_kk, '2026/27', '2026-09-01', '2027-06-30', 1 FROM DUAL WHERE @demo_ok;
-- A section points at its sport of the list (Sports, task 69) and shows its Croatian name.
INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`)
    SELECT @c_nk, sp.`SportID`, sp.`NameHr`, sp.`MedicalMonths` FROM `Sports` sp WHERE @demo_ok AND sp.`Code` = 'nogomet'
    UNION ALL SELECT @c_kk, sp.`SportID`, sp.`NameHr`, sp.`MedicalMonths` FROM `Sports` sp WHERE @demo_ok AND sp.`Code` = 'kosarka';
SET @s_nk   = (SELECT `SeasonID`  FROM `Seasons`  WHERE `ClubID` = @c_nk AND `Name` = '2026/27');
SET @s_kk   = (SELECT `SeasonID`  FROM `Seasons`  WHERE `ClubID` = @c_kk AND `Name` = '2026/27');
SET @sec_nk = (SELECT `SectionID` FROM `Sections` WHERE `ClubID` = @c_nk AND `Sport` = 'Nogomet');
SET @sec_kk = (SELECT `SectionID` FROM `Sections` WHERE `ClubID` = @c_kk AND `Sport` = 'Košarka');

-- (the place of each group is set below, once the places exist: ClubGroups.PlaceID, task 08)
INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`, `BornFrom`, `BornTo`, `TakesNewMembers`)
    SELECT @c_nk, @s_nk, @sec_nk, 'U9',  '2017-01-01', '2018-12-31', 1 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_nk, @s_nk, @sec_nk, 'U11', '2015-01-01', '2016-12-31', 1 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_nk, @s_nk, @sec_nk, 'U13', '2013-01-01', '2014-12-31', 0 FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_kk, @s_kk, @sec_kk, 'Škola košarke', '2014-01-01', '2018-12-31', 1 FROM DUAL WHERE @demo_ok;
UPDATE `ClubGroups` SET `GroupKey` = `GroupID` WHERE @demo_ok AND `GroupKey` IS NULL AND `ClubID` IN (@c_nk, @c_kk);
SET @g_u9  = (SELECT `GroupID` FROM `ClubGroups` WHERE `SeasonID` = @s_nk AND `Name` = 'U9');
SET @g_u11 = (SELECT `GroupID` FROM `ClubGroups` WHERE `SeasonID` = @s_nk AND `Name` = 'U11');
SET @g_u13 = (SELECT `GroupID` FROM `ClubGroups` WHERE `SeasonID` = @s_nk AND `Name` = 'U13');

-- ---- roles per (user, club) ---------------------------------------------------------------------
INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`, `GivenByUserID`)
    SELECT @c_nk, @u_pres, 'president', CURDATE(), @u_admin FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_nk, @u_treas,  'treasurer', CURDATE(), @u_pres FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_nk, @u_sec,    'secretary', CURDATE(), @u_pres FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_nk, @u_coach1, 'coach',     CURDATE(), @u_sec  FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_nk, @u_coach2, 'coach',     CURDATE(), @u_sec  FROM DUAL WHERE @demo_ok
    -- the second club: its own president, and ONE OF THE PARENTS as its treasurer (a role per (user, club))
    UNION ALL SELECT @c_kk, @u_preskk, 'president', CURDATE(), @u_admin  FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_kk, @u_tata2,  'treasurer', CURDATE(), @u_preskk FROM DUAL WHERE @demo_ok;
INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`, `Kind`)
    SELECT r.`ClubRoleID`, @g_u9, 'main' FROM `ClubRoles` r WHERE @demo_ok AND r.`ClubID` = @c_nk AND r.`UserID` = @u_coach1 AND r.`Role` = 'coach'
    UNION ALL SELECT r.`ClubRoleID`, @g_u11, 'main' FROM `ClubRoles` r WHERE @demo_ok AND r.`ClubID` = @c_nk AND r.`UserID` = @u_coach1 AND r.`Role` = 'coach'
    UNION ALL SELECT r.`ClubRoleID`, @g_u13, 'main' FROM `ClubRoles` r WHERE @demo_ok AND r.`ClubID` = @c_nk AND r.`UserID` = @u_coach2 AND r.`Role` = 'coach'
    UNION ALL SELECT r.`ClubRoleID`, @g_u11, 'assistant' FROM `ClubRoles` r WHERE @demo_ok AND r.`ClubID` = @c_nk AND r.`UserID` = @u_coach2 AND r.`Role` = 'coach';

-- ---- task 07: places, the RNO register (the SAMPLE file), a waiting club request ------------------
INSERT INTO `Places` (`ClubID`, `Name`, `Address`, `Kind`)
    SELECT @c_nk, 'Glavni teren', 'Sportska 1, Zagreb', 'field' FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_nk, 'Pomoćni teren', 'Sportska 1, Zagreb', 'field' FROM DUAL WHERE @demo_ok
    UNION ALL SELECT @c_kk, 'Školska dvorana', 'Dvoranska 5, Zagreb', 'hall' FROM DUAL WHERE @demo_ok;
-- Where each group trains (task 08: a group points at one of the club's places).
UPDATE `ClubGroups` g INNER JOIN `Places` p ON p.`ClubID` = g.`ClubID`
        AND p.`Name` = CASE g.`Name` WHEN 'U13' THEN 'Glavni teren' WHEN 'Škola košarke' THEN 'Školska dvorana' ELSE 'Pomoćni teren' END
    SET g.`PlaceID` = p.`PlaceID`
    WHERE @demo_ok AND g.`ClubID` IN (@c_nk, @c_kk);

-- Our copy of the RNO register: the 16 MADE-UP organisations of docs/samples/rno-sample.csv, as one
-- applied load (the real file is the owner's to download: PLAN §10 outside step 6). Not one is real.
INSERT INTO `RnoLoads` (`Token`, `Status`, `FileName`, `RowsTotal`, `RowsNew`, `LoadedByUserID`, `AppliedAt`)
    SELECT UUID(), 'applied', 'rno-sample.csv', 16, 16, @u_admin, NOW() FROM DUAL WHERE @demo_ok;
SET @rno_load = (SELECT MAX(`LoadID`) FROM `RnoLoads`);
INSERT INTO `RnoRegistry` (`Oib`, `RnoNumber`, `Name`, `Address`, `PostalCode`, `City`, `LegalForm`, `LoadID`)
    SELECT '99000001003', '900100', 'Nogometni klub Primjer Zaprešić', 'Ulica Sportova 1', '10290', 'Zaprešić', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000001378', '900101', 'Košarkaški klub Primjer Samobor', 'Trg Košarke 4', '10430', 'Samobor', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000001749', '900102', 'Rukometni klub Uzorak Velika Gorica', 'Rukometna 12', '10410', 'Velika Gorica', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000002119', '900103', 'Odbojkaški klub Proba Sisak', 'Odbojkaška ulica 3', '44000', 'Sisak', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000002485', '900104', 'Malonogometni klub Ogled Karlovac', 'Futsalska 7', '47000', 'Karlovac', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000002854', '900105', 'Vaterpolo klub Pokus Šibenik', 'Obala 22', '22000', 'Šibenik', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000003228', '900106', 'Atletski klub Skica Varaždin', 'Stadionska 5', '42000', 'Varaždin', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000003599', '900107', 'Plivački klub Model Rijeka', 'Bazenska cesta 9', '51000', 'Rijeka', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000003960', '900108', 'Teniski klub Nacrt Osijek', 'Teniska 14', '31000', 'Osijek', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000004331', '900109', 'Judo klub Primjerak Split', 'Borilačka 2', '21000', 'Split', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000004702', '900110', 'Gimnastički klub Predložak Zadar', 'Dvoranska 6', '23000', 'Zadar', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000005070', '900111', 'Hokejaški klub Šablona Zagreb', 'Ledena 1', '10000', 'Zagreb', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000005447', '900112', 'Ženski nogometni klub Uzorak Đakovo', 'Ulica Đure Sporta 8', '31400', 'Đakovo', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000005810', '900113', 'Škola nogometa Primjer Čakovec', 'Školska 10', '40000', 'Čakovec', 'Udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000006187', '900114', 'Savez sportova Primjer županije', 'Savezna 3', '10000', 'Zagreb', 'Savez udruga', @rno_load FROM DUAL WHERE @demo_ok
    UNION ALL SELECT '99000006550', '900115', 'Sportski centar Primjer', 'Centar 1', '10000', 'Zagreb', 'Ustanova', @rno_load FROM DUAL WHERE @demo_ok
    ON DUPLICATE KEY UPDATE `Name` = VALUES(`Name`);

-- A club request that waits for our admin ("Zahtjevi klubova"): Sanja Babić (mama.babic) asks as
-- the SECRETARY of a club that is in the register, and names its president. The club's row is
-- 'requested': nobody has a role there.
INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Address`, `PostalCode`, `City`, `LegalForm`, `InVat`, `ProfitTaxPayer`,
                     `Bookkeeping`, `RnoNumber`, `FoundedYear`, `Status`, `CreatedByUserID`)
    SELECT '99000001749', 'Rukometni klub Uzorak Velika Gorica', 'RK Uzorak', 'rk-uzorak', 'Rukometna 12', '10410', 'Velika Gorica', 'udruga', 0, 0,
           'single', '900102', 2004, 'requested', @u_mama3
    FROM DUAL WHERE @demo_ok;
INSERT INTO `ClubRequests` (`ClubID`, `UserID`, `Oib`, `LegalName`, `ShortName`, `Address`, `PostalCode`, `City`, `RnoNumber`, `LegalForm`,
                            `InVat`, `ProfitTaxPayer`, `Bookkeeping`, `FoundedYear`, `RoleClaimed`, `PresidentEmail`, `PresidentName`, `Note`, `InRegistry`)
    SELECT (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'rk-uzorak'), @u_mama3, '99000001749', 'Rukometni klub Uzorak Velika Gorica', 'RK Uzorak', 'Rukometna 12', '10410', 'Velika Gorica',
           '900102', 'udruga', 0, 0, 'single', 2004, 'secretary', 'predsjednik.rk@naterenu.test', 'Robert Rukometić',
           'Tajnica sam kluba od 2022.; predsjednik je upisan u Registru udruga.', 1
    FROM DUAL WHERE @demo_ok;
-- ... asking for Rukomet ("Koji sport?", task 69): the approval makes the section.
INSERT INTO `ClubRequestSports` (`RequestID`, `SportID`, `Name`)
    SELECT q.`RequestID`, sp.`SportID`, '' FROM `ClubRequests` q INNER JOIN `Sports` sp ON sp.`Code` = 'rukomet'
    WHERE @demo_ok AND q.`Oib` = '99000001749' AND q.`Status` = 'open';

-- The board opens "Klub" mode in its club.
UPDATE `UserSettings` SET `ActiveClubID` = @c_nk WHERE @demo_ok AND `UserID` IN (@u_pres, @u_treas, @u_sec, @u_coach1, @u_coach2);

SELECT IF(@demo_ok, 'demo data loaded', 'demo data NOT loaded: it is already there, or no accounts were given') AS `Result`;
