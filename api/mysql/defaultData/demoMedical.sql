-- Na Terenu DEMO DATA, part 14: MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG of "NK Primjer" (task 20; PLAN §4.11, §5.8).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoAnnouncements.sql -- also into a database that already holds the
-- demo data of an earlier task. Idempotent: it acts only while the demo club has no medical check. DAYS COUNT FROM THE DAY
-- IT RUNS. Written THROUGH THE REAL PROCEDURES (MedicalCheckSave / Confirm, MedicalGroupStatus, MemberMedicalGet,
-- ClubMedicalList), so the log rows are what the API would have written (their App is '': the seed has no session):
--   * the SECRETARY records most U9 / U11 / U13 players' exams from the paper certificates, today (as a club starting with
--     the app would): valid ones, EMA KOVAČ running out in 11 days and PETAR JURIĆ
--     in 5 (their parents' reminders go with the next daily step `medical`), NOA BLAŽEVIĆ and IVAN VIDOVIĆ EXPIRED, TOMA
--     GRGIĆ'S SHORTENED, ROKO LONČAR'S (no birth date = a minor) without the guardian's consent tick; a few have none;
--   * LUKA HORVAT'S exam was ENTERED BY HIS MOTHER ("unio roditelj": not confirmed yet), 350 days ago: it RUNS OUT in about two
--     weeks (task 25: his mother's Početna warns; demoHome.sql moves an older demo database's entry the same way);
--   * DINO MARIĆ (16, his own account) entered his own, and the secretary CONFIRMED it;
--   * the log: the secretary opened the list and Luka's page, trener1 opened U11's roster, the president exported the list.
-- The weekly digest and the reminders are the running API's daily step (07:00; or POST /admin/jobs/run { Step: 'medical' }).
SET @dm_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dm_new  = IF(@dm_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `MedicalChecks` c WHERE c.`ClubID` = @dm_club), 1, 0);
SET @dm_pres = (SELECT `UserID` FROM `Users` WHERE `Email` = 'predsjednik@naterenu.test');
SET @dm_taj  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @dm_t1   = (SELECT `UserID` FROM `Users` WHERE `Email` = 'trener1@naterenu.test');
SET @dm_ana  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test');
SET @dm_dino = (SELECT `UserID` FROM `Users` WHERE `Email` = 'dino.maric@naterenu.test');
SET @dm_today = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
SET @dm_u11  = (SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                 WHERE g.`ClubID` = @dm_club AND g.`Name` = 'U11' AND g.`Active` = 1 LIMIT 1);

DROP PROCEDURE IF EXISTS `DemoMedicalSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoMedicalSeed`()
MyProc:BEGIN
    DECLARE mymember INT UNSIGNED DEFAULT 0;
    DECLARE mycheck INT UNSIGNED DEFAULT 0;
    DECLARE myfit DATE DEFAULT NULL;
    DECLARE myrow INT DEFAULT 0;
    DECLARE mydays INT DEFAULT 0;
    IF @dm_new <> 1 OR @dm_u11 IS NULL THEN
        LEAVE MyProc;
    END IF;
    -- (member number, days since the exam, a shortened "fit until" in days after the exam or 0, the consent tick)
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoMed`;
    CREATE TEMPORARY TABLE `tmpDemoMed` (`Row` INT NOT NULL PRIMARY KEY, `MemberNo` INT NOT NULL, `Ago` INT NOT NULL, `Short` INT NOT NULL, `Consent` TINYINT NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpDemoMed` VALUES
        -- U11: Ema running out in 11 days, Noa expired a month ago, Toma's shortened to 6 months, Roko without the tick
        (1, 6, 354, 0, 1), (2, 20, 95, 0, 1), (3, 21, 395, 0, 1), (4, 22, 40, 182, 1), (5, 23, 210, 0, 1), (6, 24, 20, 0, 0),
        (7, 25, 300, 0, 1), (8, 26, 150, 0, 1), (9, 27, 61, 0, 1),
        -- U9: Petar running out in 5 days
        (10, 10, 120, 0, 1), (11, 11, 250, 0, 1), (12, 12, 360, 0, 1), (13, 13, 30, 0, 1), (14, 16, 180, 0, 1),
        -- U13: Ivan expired, Nika valid
        (15, 8, 70, 0, 1), (16, 30, 420, 0, 1), (17, 31, 200, 0, 1), (18, 32, 15, 0, 1), (19, 33, 330, 0, 1), (20, 36, 90, 0, 1);
    SET myrow = 1;
    WHILE myrow <= 20 DO
        SET mymember = IFNULL((SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `tmpDemoMed` t ON t.`MemberNo` = m.`MemberNo`
                                WHERE m.`ClubID` = @dm_club AND t.`Row` = myrow), 0);
        SET mydays = (SELECT t.`Ago` FROM `tmpDemoMed` t WHERE t.`Row` = myrow);
        SET myfit = (SELECT IF(t.`Short` > 0, @dm_today - INTERVAL t.`Ago` DAY + INTERVAL t.`Short` DAY, NULL) FROM `tmpDemoMed` t WHERE t.`Row` = myrow);
        IF mymember > 0 THEN
            CALL `MedicalCheckSave`(@dm_taj, mymember, 0, @dm_today - INTERVAL mydays DAY, myfit,
                                    (SELECT t.`Consent` FROM `tmpDemoMed` t WHERE t.`Row` = myrow), '');
        END IF;
        SET myrow = myrow + 1;
    END WHILE;
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoMed`;
    -- Luka Horvat: entered by his MOTHER, not confirmed yet ("unio roditelj"); 350 days ago = running out in about two weeks
    SET mymember = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @dm_club AND `MemberNo` = 5);
    CALL `MedicalCheckSave`(@dm_ana, mymember, 0, @dm_today - INTERVAL 350 DAY, NULL, 1, '');
    UPDATE `MedicalChecks` SET `EnteredAt` = NOW() - INTERVAL 3 DAY WHERE `MemberID` = mymember;
    -- Dino Marić (16, his own account): entered his own exam; the secretary confirmed it from the paper
    SET mymember = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @dm_club AND `MemberNo` = 9);
    CALL `MedicalCheckSave`(@dm_dino, mymember, 0, @dm_today - INTERVAL 75 DAY, NULL, 1, '');
    SET mycheck = (SELECT MAX(`MedicalCheckID`) FROM `MedicalChecks` WHERE `MemberID` = mymember);
    CALL `MedicalCheckConfirm`(@dm_taj, mycheck, '');
    -- the looks, as the API would log them
    CALL `ClubMedicalList`(@dm_taj, @dm_club, 0, '', 0, '');
    CALL `MedicalGroupStatus`(@dm_t1, @dm_u11, '');
    CALL `MemberMedicalGet`(@dm_taj, (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @dm_club AND `MemberNo` = 5), '');
    CALL `ClubMedicalList`(@dm_pres, @dm_club, @dm_u11, '', 1, '');
END $$
DELIMITER ;
CALL `DemoMedicalSeed`();
DROP PROCEDURE IF EXISTS `DemoMedicalSeed`;
