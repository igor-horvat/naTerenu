-- Na Terenu DEMO DATA, part 19: HOME, THE CHILD'S PAGE AND THE OBLIGATIONS LIST of "NK Primjer" (task 25; PLAN §4.16).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoGlas.sql -- also into a database that already holds the demo data of
-- an earlier task. Idempotent. Through the real procedures:
--   * LUKA HORVAT'S CERTIFICATE RUNS OUT: his mother's own, unconfirmed entry (demoMedical.sql) is moved to an exam 350 days ago
--     with MedicalCheckSave AS HER -- only while it is still her unconfirmed entry and has more than 30 days left (an older demo
--     database had it 40 days ago). Her Početna then warns ("ističe"); the grandmother's (pratnja) does not;
--   * THE OBLIGATIONS: today's fill for the club (ObligationsRun, as the daily step `obligations` does): the missing and expired
--     certificates of the players, the coach whose register entry is unknown, the licence running out, the criminal-record checks,
--     the members with no OIB or date of birth, the annual financial report, the AED duty (whatever the day makes due);
--   * ONE DECISION: the SECRETARY dismisses one "members' data" line with a reason and a note ("OIB je na papirnatoj pristupnici"),
--     once (while no line of the club has a decision).
-- Changing the club's address or president raises the two register duties (Registar udruga, RNO): bin/e2eTask25.sh does that on a
-- throw-away club, not on the demo.
SET @dh_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @dh_ana  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'mama.horvat@naterenu.test');
SET @dh_taj  = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
SET @dh_today = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
SET @dh_luka = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = @dh_club AND `MemberNo` = 5);

DROP PROCEDURE IF EXISTS `DemoHomeSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoHomeSeed`()
MyProc:BEGIN
    DECLARE mycheck INT UNSIGNED DEFAULT 0;
    DECLARE myob INT UNSIGNED DEFAULT 0;
    IF @dh_club IS NULL OR @dh_luka IS NULL OR @dh_ana IS NULL THEN
        LEAVE MyProc;
    END IF;
    -- Luka's certificate: the mother's own unconfirmed entry, moved so it runs out in about two weeks
    SET mycheck = IFNULL((SELECT c.`MedicalCheckID` FROM `MedicalChecks` c
                          WHERE c.`MemberID` = @dh_luka AND c.`EnteredBy` = 'guardian' AND c.`EnteredByUserID` = @dh_ana AND c.`ConfirmedAt` IS NULL
                            AND c.`FitUntil` > @dh_today + INTERVAL 30 DAY
                            AND c.`ExamDate` = (SELECT MAX(x.`ExamDate`) FROM `MedicalChecks` x WHERE x.`MemberID` = @dh_luka)
                          ORDER BY c.`MedicalCheckID` DESC LIMIT 1), 0);
    IF mycheck > 0 THEN
        CALL `MedicalCheckSave`(@dh_ana, @dh_luka, mycheck, @dh_today - INTERVAL 350 DAY, NULL, 1, '');
    END IF;
    -- the obligations, as the daily step makes them (its own transaction per club)
    CALL `ObligationsRun`(@dh_today, @dh_club);
    -- one dismissed line with a note, once
    IF @dh_taj IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Obligations` o WHERE o.`ClubID` = @dh_club AND o.`DecidedAt` IS NOT NULL) THEN
        SET myob = IFNULL((SELECT o.`ObligationID` FROM `Obligations` o
                           WHERE o.`ClubID` = @dh_club AND o.`Kind` = 'member_data' AND o.`Status` = 'open' AND o.`Detail` = 'oib'
                           ORDER BY o.`ObligationID` LIMIT 1), 0);
        IF myob > 0 THEN
            CALL `ClubObligationDecide`(@dh_taj, myob, 'dismissed', 'on_paper', 'OIB je na papirnatoj pristupnici u ormaru tajnika.', '');
        END IF;
    END IF;
END $$
DELIMITER ;
CALL `DemoHomeSeed`();
DROP PROCEDURE IF EXISTS `DemoHomeSeed`;
