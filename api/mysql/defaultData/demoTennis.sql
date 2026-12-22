-- Na Terenu DEMO DATA, task 69 -- THE TENNIS CLUB "TK Primjer" (the code profile only; loaded by bin/seedDemo.sh after
-- the rest, like every demo*.sql). A racket club: its Tenis section switches on the racket features (clubRules.ts
-- CLUB_FEATURES: courts, booking, courtPrices, lessons, ladder, tournaments), each "dolazi sa zadatkom N" (71-74) in the
-- console's Postavke kluba > Moduli until its task builds it; courts and booking are built (task 70: demoCourts.sql adds
-- the courts and bookings). NK Primjer (Nogomet) is offered none of them.
--   * TK Primjer: an udruga, ACTIVE, a signed DPA record; the season 2026/27, the section Tenis (12 months, the sport's
--     default), one place (Teniski centar Primjer), two groups: Teniska škola U10 and Odrasli
--   * predsjednik.tk@ the president, trener.tk@ the coach of both groups (his "Klub" opens in TK Primjer)
--   * mama.servic@ the mother (guardian) of Mia Servić (2017, Teniska škola U10); igrac.tk@ an adult member (Odrasli)
--   * five member records: the president, the adult player, Mia, and two more children without accounts (U10)
-- Runs once: only when the TK accounts exist (bin/seedDemo.sh ACCOUNTS) and TK Primjer does not. All @naterenu.test.
SET @tk_ok = (EXISTS (SELECT 1 FROM `Users` WHERE `Email` = 'predsjednik.tk@naterenu.test')
              AND NOT EXISTS (SELECT 1 FROM `Clubs` WHERE `Slug` = 'tk-primjer'));
SET @tk_admin = (SELECT `UserID` FROM `Users` WHERE `Email` = 'admin@naterenu.test');
SET @tk_pres  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik.tk@naterenu.test');
SET @tk_coach = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener.tk@naterenu.test');
SET @tk_mama  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.servic@naterenu.test');
SET @tk_igrac = (SELECT `UserID` FROM `Users` WHERE `Email` = 'igrac.tk@naterenu.test');

INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Address`, `PostalCode`, `City`, `LegalForm`, `InVat`, `ProfitTaxPayer`,
                     `Bookkeeping`, `FoundedYear`, `Status`, `ContactEmail`, `ContactPhone`, `SafeguardingUserID`, `CreatedByUserID`)
    SELECT '48273159607', 'Teniski klub Primjer', 'TK Primjer', 'tk-primjer', 'Teniska 3', '10000', 'Zagreb', 'udruga', 0, 0,
           'single', 2005, 'active', 'tk@naterenu.test', '+38512345672', @tk_pres, @tk_admin
    FROM DUAL WHERE @tk_ok;
SET @tk_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'tk-primjer');

INSERT INTO `ClubContracts` (`ClubID`, `Kind`, `Status`, `SignedOn`, `SignedByName`, `PlanTerms`, `Notes`, `CreatedByUserID`)
    SELECT @tk_club, 'dpa', 'signed', '2026-12-01', 'Tea Tenisić', 'Pilot: besplatno.', 'Demo zapis; PDF nije priložen.', @tk_admin
    FROM DUAL WHERE @tk_ok;
INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`)
    SELECT @tk_club, '2026/27', '2026-09-01', '2027-08-31', 1 FROM DUAL WHERE @tk_ok;
SET @tk_season = (SELECT `SeasonID` FROM `Seasons` WHERE `ClubID` = @tk_club AND `Name` = '2026/27');
INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`, `MedicalMonths`)
    SELECT @tk_club, sp.`SportID`, sp.`NameHr`, sp.`MedicalMonths` FROM `Sports` sp WHERE @tk_ok AND sp.`Code` = 'tenis';
SET @tk_section = (SELECT `SectionID` FROM `Sections` WHERE `ClubID` = @tk_club AND `Sport` = 'Tenis');
INSERT INTO `Places` (`ClubID`, `Name`, `Address`, `Kind`)
    SELECT @tk_club, 'Teniski centar Primjer', 'Teniska 3, Zagreb', 'field' FROM DUAL WHERE @tk_ok;
SET @tk_place = (SELECT `PlaceID` FROM `Places` WHERE `ClubID` = @tk_club AND `Name` = 'Teniski centar Primjer');
INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`, `BornFrom`, `BornTo`, `PlaceID`, `TakesNewMembers`)
    SELECT @tk_club, @tk_season, @tk_section, 'Teniska škola U10', '2017-01-01', '2020-12-31', @tk_place, 1 FROM DUAL WHERE @tk_ok
    UNION ALL SELECT @tk_club, @tk_season, @tk_section, 'Odrasli', NULL, '2008-12-31', @tk_place, 1 FROM DUAL WHERE @tk_ok;
UPDATE `ClubGroups` SET `GroupKey` = `GroupID` WHERE @tk_ok AND `GroupKey` IS NULL AND `ClubID` = @tk_club;
SET @tk_u10    = (SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = @tk_club AND `Name` = 'Teniska škola U10');
SET @tk_adults = (SELECT `GroupID` FROM `ClubGroups` WHERE `ClubID` = @tk_club AND `Name` = 'Odrasli');

INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`, `GivenByUserID`)
    SELECT @tk_club, @tk_pres, 'president', CURDATE(), @tk_admin FROM DUAL WHERE @tk_ok
    UNION ALL SELECT @tk_club, @tk_coach, 'coach', CURDATE(), @tk_pres FROM DUAL WHERE @tk_ok;
INSERT INTO `GroupCoaches` (`ClubRoleID`, `GroupID`, `Kind`)
    SELECT r.`ClubRoleID`, g.`GroupID`, 'main' FROM `ClubRoles` r
    INNER JOIN `ClubGroups` g ON g.`ClubID` = r.`ClubID` AND g.`GroupID` IN (@tk_u10, @tk_adults)
    WHERE @tk_ok AND r.`ClubID` = @tk_club AND r.`UserID` = @tk_coach AND r.`Role` = 'coach';

-- Mia Servić: a child without an account, her mother her guardian.
INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`, `Sex`, `CreatedByUserID`)
    SELECT NULL, 'Mia', 'Servić', '2017-04-12', 'f', @tk_mama FROM DUAL WHERE @tk_ok;
SET @tk_mia = (SELECT `PersonID` FROM `Persons` WHERE `UserID` IS NULL AND `Name` = 'Mia' AND `Surname` = 'Servić' AND `CreatedByUserID` = @tk_mama);
INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `AddedByUserID`)
    SELECT @tk_mia, @tk_mama, 'mother', 'full', @tk_mama FROM DUAL WHERE @tk_ok;

INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `Sex`, `Address`, `PostalCode`, `City`, `JoinedDate`,
                           `Category`, `PersonID`, `PayerUserID`, `Note`, `CreatedByUserID`)
    SELECT @tk_club, 1, 'Tea', 'Tenisić', '1979-08-23', 'f', 'Teniska 10', '10000', 'Zagreb', '2005-05-01', 'executive',
           (SELECT `PersonID` FROM `Persons` WHERE `UserID` = @tk_pres), NULL, 'Predsjednica kluba.', @tk_pres FROM DUAL WHERE @tk_ok
    UNION ALL SELECT @tk_club, 2, 'Boris', 'Lobić', '1988-02-17', 'm', 'Trg sporta 4', '10000', 'Zagreb', '2019-04-01', 'active',
           (SELECT `PersonID` FROM `Persons` WHERE `UserID` = @tk_igrac), @tk_igrac, 'Rekreativac, rang-lista.', @tk_pres FROM DUAL WHERE @tk_ok
    UNION ALL SELECT @tk_club, 3, 'Mia', 'Servić', '2017-04-12', 'f', 'Ulica reketa 7', '10000', 'Zagreb', '2024-09-02', 'active',
           @tk_mia, @tk_mama, '', @tk_pres FROM DUAL WHERE @tk_ok
    UNION ALL SELECT @tk_club, 4, 'Jakov', 'Smečić', '2018-01-30', 'm', 'Ilica 40', '10000', 'Zagreb', '2025-09-01', 'active',
           NULL, NULL, 'Kontakt roditelja još nije upisan.', @tk_pres FROM DUAL WHERE @tk_ok
    UNION ALL SELECT @tk_club, 5, 'Lucija', 'Volejić', '2019-07-05', 'f', 'Savska cesta 21', '10000', 'Zagreb', '2026-09-01', 'active',
           NULL, NULL, 'Kontakt roditelja još nije upisan.', @tk_pres FROM DUAL WHERE @tk_ok;
INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`)
    SELECT m.`MemberID`, IF(m.`MemberNo` = 2, @tk_adults, @tk_u10), '2026-09-01', @tk_pres
    FROM `ClubMembers` m WHERE @tk_ok AND m.`ClubID` = @tk_club AND m.`MemberNo` IN (2, 3, 4, 5);

-- The president and the coach open "Klub" mode in TK Primjer.
UPDATE `UserSettings` SET `ActiveClubID` = @tk_club WHERE @tk_ok AND `UserID` IN (@tk_pres, @tk_coach);

SELECT IF(@tk_ok, 'demo tennis club loaded', 'demo tennis club NOT loaded: it is there, or its accounts are not') AS `Result`;
