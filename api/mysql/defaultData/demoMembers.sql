-- Na Terenu DEMO DATA, part 2: THE MEMBER RECORDS of "NK Primjer" (task 08; PLAN §4.1, §4.2, §11).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh right after demoData.sql -- and also into a database
-- that already holds the demo data of an earlier task (it runs when the demo club is there and has
-- no member yet; a second run does nothing).
--
--   * nine records LINKED TO THE DEMO PERSONS (ClubMembers.PersonID, "claimed"):
--       1 Zoran Predsjednić, 2 Blaženka Blagajnić, 3 Tanja Tajnić   the board, members of the bodies, of full age
--       4 Ana Horvat          a supporting member of full age (Luka's mother): the members' view of the list
--       5 Luka Horvat (U11)   6 Ema Kovač (U11)   7 Filip Kovač (U9)   8 Nika Babić (U13)
--       9 Dino Marić (U13)    16, with his own account
--   * thirty more WITHOUT A PERSON (numbers 10-39), ten in each group, some with data missing ON
--     PURPOSE -- no birth date, no joining date, no address, no contact -- and two who left;
--   * THE OIBs ARE NOT HERE: an OIB is stored only encrypted, with the API's key, so bin/seedDemo.sh
--     adds them afterwards (bin/seedDemoOibs.js: made-up numbers with a valid check digit, for about
--     two thirds of the members; the rest have none, on purpose).
-- Every name, address and number is made up; every e-mail is @naterenu.test.

SET @dm_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dm_sec  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @dm_ok = (@dm_club IS NOT NULL AND @dm_sec IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM `ClubMembers` WHERE `ClubID` = @dm_club));
SET @dm_season = (SELECT `SeasonID` FROM `Seasons` WHERE `ClubID` = @dm_club AND `Name` = '2026/27');
SET @dm_u9  = (SELECT `GroupID` FROM `ClubGroups` WHERE `SeasonID` = @dm_season AND `Name` = 'U9');
SET @dm_u11 = (SELECT `GroupID` FROM `ClubGroups` WHERE `SeasonID` = @dm_season AND `Name` = 'U11');
SET @dm_u13 = (SELECT `GroupID` FROM `ClubGroups` WHERE `SeasonID` = @dm_season AND `Name` = 'U13');

-- ---- the nine linked to the demo persons ------------------------------------------------------
INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `Sex`, `Address`, `PostalCode`, `City`, `JoinedDate`,
                           `Category`, `PersonID`, `Note`, `CreatedByUserID`)
    SELECT @dm_club, x.`No`, p.`Name`, p.`Surname`, IFNULL(p.`BirthDate`, x.`Birth`), IF(p.`Sex` = '', x.`Sex`, p.`Sex`), x.`Address`, '10000', 'Zagreb',
           x.`Joined`, x.`Category`, p.`PersonID`, x.`Note`, @dm_sec
    FROM (
        SELECT 1 AS `No`, 'predsjednik@naterenu.test' AS `Email`, NULL AS `Name`, NULL AS `Surname`, NULL AS `ChildBirth`,
               '1974-02-11' AS `Birth`, 'm' AS `Sex`, 'Sportska 12' AS `Address`, '2009-03-01' AS `Joined`, 'executive' AS `Category`, 'Predsjednik kluba.' AS `Note`
        UNION ALL SELECT 2, 'blagajnik@naterenu.test', NULL, NULL, NULL, '1981-07-30', 'f', 'Ilica 210', '2015-09-10', 'executive', ''
        UNION ALL SELECT 3, 'tajnik@naterenu.test',    NULL, NULL, NULL, '1986-11-05', 'f', 'Savska cesta 41', '2018-01-15', 'executive', ''
        UNION ALL SELECT 4, 'mama.horvat@naterenu.test', NULL, NULL, NULL, '1985-04-18', 'f', 'Vukovarska 7', '2023-09-01', 'supporting', ''
        UNION ALL SELECT 5, NULL, 'Luka',  'Horvat', '2016-03-21', NULL, 'm', 'Vukovarska 7', '2023-09-01', 'active', ''
        UNION ALL SELECT 6, NULL, 'Ema',   'Kovač',  '2015-09-02', NULL, 'f', 'Maksimirska 88', '2022-09-05', 'active', ''
        UNION ALL SELECT 7, NULL, 'Filip', 'Kovač',  '2017-11-30', NULL, 'm', 'Maksimirska 88', '2024-09-02', 'active', ''
        UNION ALL SELECT 8, NULL, 'Nika',  'Babić',  '2014-06-08', NULL, 'f', 'Ozaljska 15', '2021-09-06', 'active', ''
        UNION ALL SELECT 9, 'dino.maric@naterenu.test', NULL, NULL, NULL, '2010-05-14', 'm', 'Selska cesta 3', '2019-09-02', 'active', 'Pomaže treneru U13.'
    ) x
    INNER JOIN `Persons` p ON (x.`Email` IS NOT NULL AND p.`UserID` = (SELECT u.`UserID` FROM `Users` u WHERE u.`Email` = x.`Email`))
                           OR (x.`Email` IS NULL AND p.`UserID` IS NULL AND p.`Name` = x.`Name` AND p.`Surname` = x.`Surname` AND p.`BirthDate` = x.`ChildBirth`
                               AND EXISTS (SELECT 1 FROM `Guardians` g INNER JOIN `Users` gu ON gu.`UserID` = g.`AdultUserID`
                                           WHERE g.`ChildPersonID` = p.`PersonID` AND gu.`Email` LIKE '%@naterenu.test'))
    WHERE @dm_ok
    ORDER BY x.`No`;

-- ---- thirty more, without a person; some with data missing on purpose, two who left -----------
INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `Sex`, `Address`, `PostalCode`, `City`, `JoinedDate`,
                           `LeftDate`, `LeftReason`, `Category`, `Note`, `CreatedByUserID`)
    SELECT @dm_club, v.`No`, v.`Name`, v.`Surname`, v.`Birth`, v.`Sex`, v.`Address`, v.`PostalCode`, v.`City`, v.`Joined`, v.`LeftOn`, v.`Reason`,
           'active', IF(v.`HasContact` = 0, 'Kontakt roditelja još nije upisan.', ''), @dm_sec
    FROM (VALUES
        ROW(10, 'Ivan', 'Perić', '2017-01-01', 'm', 'Ilica 3', '10000', 'Zagreb', '2022-09-01', NULL, '', 'U9', 1),
        ROW(11, 'Marko', 'Novak', '2018-06-08', 'm', 'Savska cesta 5', '10000', 'Zagreb', '2023-09-02', NULL, '', 'U9', 1),
        ROW(12, 'Petar', 'Jurić', '2017-11-15', 'm', '', '', '', '2024-09-03', NULL, '', 'U9', 1),
        ROW(13, 'Mia', 'Knežević', '2018-04-22', 'f', 'Maksimirska 9', '10000', 'Zagreb', '2025-09-04', NULL, '', 'U9', 1),
        ROW(14, 'Luka', 'Vuković', NULL, 'm', 'Ozaljska 11', '10000', 'Zagreb', '2022-09-05', NULL, '', 'U9', 1),
        ROW(15, 'Matej', 'Marković', '2018-02-08', 'm', 'Selska cesta 13', '10000', 'Zagreb', NULL, NULL, '', 'U9', 1),
        ROW(16, 'Filip', 'Petrović', '2017-07-15', 'm', '', '', '', '2024-09-07', NULL, '', 'U9', 1),
        ROW(17, 'Lana', 'Matić', '2018-12-22', 'f', 'Dubrava 17', '10000', 'Zagreb', '2025-09-08', NULL, '', 'U9', 0),
        ROW(18, 'David', 'Tomić', '2017-05-01', 'm', 'Zagrebačka 19', '10000', 'Zagreb', NULL, NULL, '', 'U9', 1),
        ROW(19, 'Karlo', 'Pavlović', '2018-10-08', 'm', 'Nova cesta 21', '10000', 'Zagreb', '2023-09-10', '2026-10-15', 'Preselili su se.', 'U9', 1),
        ROW(20, 'Leon', 'Božić', '2015-03-15', 'm', 'Ilica 23', '10000', 'Zagreb', '2024-09-11', NULL, '', 'U11', 1),
        ROW(21, 'Noa', 'Blažević', '2016-08-22', 'm', 'Savska cesta 25', '10000', 'Zagreb', '2025-09-12', NULL, '', 'U11', 1),
        ROW(22, 'Toma', 'Grgić', '2015-01-01', 'm', '', '', '', '2022-09-13', NULL, '', 'U11', 1),
        ROW(23, 'Nika', 'Šimić', '2016-06-08', 'f', 'Maksimirska 29', '10000', 'Zagreb', '2023-09-14', NULL, '', 'U11', 1),
        ROW(24, 'Roko', 'Lončar', NULL, 'm', 'Ozaljska 31', '10000', 'Zagreb', '2024-09-15', NULL, '', 'U11', 1),
        ROW(25, 'Fran', 'Đurić', '2016-04-22', 'm', 'Selska cesta 33', '10000', 'Zagreb', '2025-09-16', NULL, '', 'U11', 1),
        ROW(26, 'Borna', 'Čović', '2015-09-01', 'm', '', '', '', '2022-09-17', NULL, '', 'U11', 1),
        ROW(27, 'Lucija', 'Žagar', '2016-02-08', 'f', 'Dubrava 37', '10000', 'Zagreb', '2023-09-18', NULL, '', 'U11', 0),
        ROW(28, 'Lovro', 'Ćosić', '2015-07-15', 'm', 'Zagrebačka 39', '10000', 'Zagreb', '2024-09-19', NULL, '', 'U11', 1),
        ROW(29, 'Dominik', 'Barišić', '2016-12-22', 'm', 'Nova cesta 41', '10000', 'Zagreb', '2025-09-20', NULL, '', 'U11', 1),
        ROW(30, 'Ivan', 'Vidović', '2013-05-01', 'm', 'Ilica 43', '10000', 'Zagreb', '2022-09-01', NULL, '', 'U13', 1),
        ROW(31, 'Marko', 'Radić', '2014-10-08', 'm', 'Savska cesta 45', '10000', 'Zagreb', '2023-09-02', NULL, '', 'U13', 1),
        ROW(32, 'Petar', 'Filipović', '2013-03-15', 'm', '', '', '', '2024-09-03', NULL, '', 'U13', 1),
        ROW(33, 'Petra', 'Šarić', '2014-08-22', 'f', 'Maksimirska 49', '10000', 'Zagreb', '2025-09-04', NULL, '', 'U13', 1),
        ROW(34, 'Luka', 'Lovrić', NULL, 'm', 'Ozaljska 51', '10000', 'Zagreb', '2022-09-05', NULL, '', 'U13', 1),
        ROW(35, 'Matej', 'Bošnjak', '2014-06-08', 'm', 'Selska cesta 53', '10000', 'Zagreb', NULL, NULL, '', 'U13', 1),
        ROW(36, 'Filip', 'Mandić', '2013-11-15', 'm', '', '', '', '2024-09-07', NULL, '', 'U13', 1),
        ROW(37, 'Ema', 'Klarić', '2014-04-22', 'f', 'Dubrava 57', '10000', 'Zagreb', '2025-09-08', NULL, '', 'U13', 0),
        ROW(38, 'David', 'Jukić', '2013-09-01', 'm', 'Zagrebačka 59', '10000', 'Zagreb', NULL, NULL, '', 'U13', 1),
        ROW(39, 'Karlo', 'Galić', '2014-02-08', 'm', 'Nova cesta 61', '10000', 'Zagreb', '2023-09-10', '2026-10-15', 'Prelazak u drugi klub.', 'U13', 1)
    ) AS v (`No`, `Name`, `Surname`, `Birth`, `Sex`, `Address`, `PostalCode`, `City`, `Joined`, `LeftOn`, `Reason`, `GroupName`, `HasContact`)
    WHERE @dm_ok;

-- ---- the groups: who is in which now (a former member's stay ended on the day they left) ------
INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `ToDate`, `AddedByUserID`)
    SELECT m.`MemberID`,
           CASE WHEN m.`MemberNo` IN (5, 6) THEN @dm_u11 WHEN m.`MemberNo` = 7 THEN @dm_u9 WHEN m.`MemberNo` IN (8, 9) THEN @dm_u13
                WHEN m.`MemberNo` BETWEEN 10 AND 19 THEN @dm_u9 WHEN m.`MemberNo` BETWEEN 20 AND 29 THEN @dm_u11 ELSE @dm_u13 END,
           '2026-08-01', m.`LeftDate`, @dm_sec
    FROM `ClubMembers` m
    WHERE @dm_ok AND m.`ClubID` = @dm_club AND m.`MemberNo` >= 5;

-- ---- the guardians' contacts as the club has them (the payer first) ----------------------------
INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`)
    SELECT m.`MemberID`, x.`Ord`, x.`Name`, x.`Relation`, x.`Email`, x.`Phone`, x.`IsPayer`
    FROM (
        SELECT 4 AS `No`, 1 AS `Ord`, 'Ana Horvat' AS `Name`, 'self' AS `Relation`, 'mama.horvat@naterenu.test' AS `Email`, '+385911000101' AS `Phone`, 1 AS `IsPayer`
        UNION ALL SELECT 5, 1, 'Ana Horvat',   'mother', 'mama.horvat@naterenu.test', '+385911000101', 1
        UNION ALL SELECT 5, 2, 'Ivan Horvat',  'father', 'tata.horvat@naterenu.test', '+385911000102', 0
        UNION ALL SELECT 5, 3, 'Marija Horvat', 'grandmother', '', '+385911000103', 0
        UNION ALL SELECT 6, 1, 'Petra Kovač',  'mother', 'mama.kovac@naterenu.test', '+385911000201', 0
        UNION ALL SELECT 6, 2, 'Marko Kovač',  'father', 'tata.kovac@naterenu.test', '+385911000202', 1
        UNION ALL SELECT 7, 1, 'Petra Kovač',  'mother', 'mama.kovac@naterenu.test', '+385911000201', 0
        UNION ALL SELECT 7, 2, 'Marko Kovač',  'father', 'tata.kovac@naterenu.test', '+385911000202', 1
        UNION ALL SELECT 8, 1, 'Sanja Babić',  'mother', 'mama.babic@naterenu.test', '+385911000301', 1
        UNION ALL SELECT 9, 1, 'Ivana Marić',  'mother', 'mama.maric@naterenu.test', '+385911000401', 1
    ) x
    INNER JOIN `ClubMembers` m ON m.`ClubID` = @dm_club AND m.`MemberNo` = x.`No`
    WHERE @dm_ok;
INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`)
    SELECT m.`MemberID`, 1, CONCAT(ELT(1 + m.`MemberNo` % 6, 'Marija', 'Ivana', 'Petra', 'Maja', 'Sandra', 'Kristina'), ' ', m.`Surname`), 'mother',
           CONCAT('roditelj', m.`MemberNo`, '@naterenu.test'), CONCAT('+3859190', LPAD(m.`MemberNo`, 5, '0')), 1
    FROM `ClubMembers` m
    WHERE @dm_ok AND m.`ClubID` = @dm_club AND m.`MemberNo` >= 10 AND m.`Note` = '';
INSERT INTO `MemberContacts` (`MemberID`, `Ord`, `Name`, `Relation`, `Email`, `Phone`, `IsPayer`)
    SELECT m.`MemberID`, 2, CONCAT(ELT(1 + m.`MemberNo` % 5, 'Tomislav', 'Ante', 'Goran', 'Dario', 'Mario'), ' ', m.`Surname`), 'father',
           '', CONCAT('+3859891', LPAD(m.`MemberNo`, 5, '0')), 0
    FROM `ClubMembers` m
    WHERE @dm_ok AND m.`ClubID` = @dm_club AND m.`MemberNo` >= 10 AND m.`Note` = '' AND m.`MemberNo` % 3 = 0;

-- ---- the counter: the next free member number is 40 -------------------------------------------
INSERT INTO `MemberCounters` (`ClubID`, `LastNo`)
    SELECT @dm_club, MAX(m.`MemberNo`) FROM `ClubMembers` m WHERE @dm_ok AND m.`ClubID` = @dm_club HAVING MAX(m.`MemberNo`) IS NOT NULL
    ON DUPLICATE KEY UPDATE `LastNo` = GREATEST(`LastNo`, VALUES(`LastNo`));

-- The club lets its members of full age see the list of members of full age (PLAN §4.2 step 3 is
-- OFF by default; the demo keeps the default, so the app shows "dostupan je na uvid kod tajnika").
SELECT IF(@dm_ok, CONCAT('demo members loaded: ', (SELECT COUNT(*) FROM `ClubMembers` WHERE `ClubID` = @dm_club)),
          'demo members NOT loaded: they are already there, or the demo club is not') AS `Result`;
