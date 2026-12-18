-- Na Terenu DEMO DATA, part 11: ATTENDANCE of "NK Primjer" (task 17; PLAN §4.8).
-- The CODE PROFILE ONLY, loaded by bin/seedDemo.sh after demoEvents.sql -- also into a database that already holds the
-- demo data of an earlier task. Idempotent: it acts only while the demo club has no attendance row. Written THROUGH THE
-- REAL PROCEDURE (AttendanceSave), tap by tap as the app sends them:
--   * every U9 / U11 / U13 training of the LAST 21 DAYS (counted from the day it runs; not the cancelled ones) has a sheet:
--     "Svi prisutni" (an RSVP "Ne dolazim" becomes excused with its reason), then the taps -- a few absent, late or
--     excused, picked by the member number and the day so the numbers differ from player to player;
--   * the sheets of the last 7 days are the COACHES' (trener1: U9 and U11, trener2: U13 -- each ticks themself present and
--     the other coach of U11 is ticked too); older ones the SECRETARY's (after the coach's 7 days), with the coach ticked;
--   * a GUEST: the first U9 player (by number) at the last U11 training;
--   * a CORRECTION after the 7 days: Luka Horvat on the oldest U11 sheet, present -> excused "Bolest, javila mama", by the
--     secretary (AttendanceChanges, AfterDays > 7).
-- A helper procedure is made for the loop and dropped at the end.
SET @da_club = (SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer');
SET @da_new  = IF(@da_club IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Attendance` a WHERE a.`ClubID` = @da_club), 1, 0);

DROP PROCEDURE IF EXISTS `DemoAttendanceSeed`;
DELIMITER $$
CREATE PROCEDURE `DemoAttendanceSeed`(IN _ClubID INT UNSIGNED)
MyProc:BEGIN
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE myevent INT UNSIGNED DEFAULT 0;
    DECLARE myday, mytoday, myoldest DATE DEFAULT NULL;
    DECLARE mygroup, myuser, mycoach, myother, mysec, myluka, myguest, mylastu11 INT UNSIGNED DEFAULT 0;
    DECLARE mymarks JSON DEFAULT NULL;
    DECLARE mylastday DATE DEFAULT NULL;
    DECLARE mycur CURSOR FOR SELECT `EventID`, `OccurDate`, `GroupID` FROM `tmpDemoOcc` ORDER BY `OccurDate`, `EventID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    IF IFNULL(_ClubID, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    SET mysec = (SELECT `UserID` FROM `Users` WHERE `Email` = 'tajnik@naterenu.test');
    SET myluka = (SELECT `MemberID` FROM `ClubMembers` WHERE `ClubID` = _ClubID AND `MemberNo` = 5);
    -- the three weekly series of the season and their one group each
    CALL `EventOccurrencesFill`(_ClubID, 0, mytoday - INTERVAL 21 DAY, mytoday - INTERVAL 1 DAY);
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoOcc`;
    CREATE TEMPORARY TABLE `tmpDemoOcc` ENGINE=InnoDB AS
        SELECT o.`EventID`, o.`OccurDate`, MIN(eg.`GroupID`) AS `GroupID`
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID` AND e.`Kind` = 'training' AND e.`RepeatDays` > 0
        INNER JOIN `EventGroups` eg ON eg.`EventID` = o.`EventID`
        WHERE o.`Cancelled` = 0
        GROUP BY o.`EventID`, o.`OccurDate`;
    SET mylastu11 = IFNULL((SELECT MAX(d.`EventID`) FROM `tmpDemoOcc` d INNER JOIN `ClubGroups` g ON g.`GroupID` = d.`GroupID` AND g.`Name` = 'U11'), 0);
    SET mylastday = (SELECT MAX(d.`OccurDate`) FROM `tmpDemoOcc` d WHERE d.`EventID` = mylastu11);
    SET myoldest = (SELECT MIN(d.`OccurDate`) FROM `tmpDemoOcc` d WHERE d.`EventID` = mylastu11);
    SET myguest = (SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `MemberGroups` mg ON mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL
                   INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` AND g.`Name` = 'U9'
                   WHERE m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL ORDER BY m.`MemberNo` LIMIT 1);
    SET mydone = 0;
    OPEN mycur;
    myloop: LOOP
        FETCH mycur INTO myevent, myday, mygroup;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        -- the group's coach (U9 and U11: trener1, U13: trener2) and, for U11, the other one
        SET mycoach = IFNULL((SELECT r.`UserID` FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`Active` = 1 AND r.`Role` = 'coach'
                              INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
                              WHERE gc.`GroupID` = mygroup ORDER BY u.`Email` = 'trener1@naterenu.test' DESC, r.`UserID` LIMIT 1), 0);
        SET mydone = 0;
        SET myother = IFNULL((SELECT r.`UserID` FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`Active` = 1 AND r.`Role` = 'coach'
                              WHERE gc.`GroupID` = mygroup AND r.`UserID` <> mycoach ORDER BY r.`UserID` LIMIT 1), 0);
        SET mydone = 0;
        SET myuser = IF(myday >= mytoday - INTERVAL 7 DAY AND mycoach > 0, mycoach, mysec);
        -- the taps: by the member number and the day of the year, a few absent / late / excused
        SET mymarks = (SELECT JSON_ARRAYAGG(JSON_OBJECT('MemberID', x.`MemberID`, 'Status', x.`Status`, 'Reason', x.`Reason`,
                                                        'TappedAt', CONCAT(myday, ' 16:', LPAD(10 + MOD(x.`MemberNo`, 40), 2, '0'), ':00.000')))
                       FROM (SELECT m.`MemberID`, m.`MemberNo`,
                                CASE WHEN MOD(m.`MemberNo` + DAYOFYEAR(myday), 9) = 0 THEN 'absent'
                                     WHEN MOD(m.`MemberNo` + DAYOFYEAR(myday), 11) = 3 THEN 'late'
                                     WHEN MOD(m.`MemberNo` + DAYOFYEAR(myday), 13) = 5 THEN 'excused' END AS `Status`,
                                IF(MOD(m.`MemberNo` + DAYOFYEAR(myday), 13) = 5, 'Bolest', '') AS `Reason`
                             FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
                             WHERE mg.`GroupID` = mygroup AND mg.`FromDate` <= myday AND (mg.`ToDate` IS NULL OR mg.`ToDate` > myday)
                               AND (m.`LeftDate` IS NULL OR m.`LeftDate` > myday)) x
                       WHERE x.`Status` IS NOT NULL);
        SET mymarks = IFNULL(mymarks, JSON_ARRAY());
        IF myuser = mysec AND mycoach > 0 THEN
            SET mymarks = JSON_ARRAY_APPEND(mymarks, '$', JSON_OBJECT('CoachUserID', mycoach, 'Status', 'present', 'TappedAt', CONCAT(myday, ' 16:05:00.000')));
        END IF;
        IF myother > 0 THEN
            SET mymarks = JSON_ARRAY_APPEND(mymarks, '$', JSON_OBJECT('CoachUserID', myother, 'Status', 'present', 'TappedAt', CONCAT(myday, ' 16:06:00.000')));
        END IF;
        IF myevent = mylastu11 AND myday = mylastday AND IFNULL(myguest, 0) > 0 THEN
            SET mymarks = JSON_ARRAY_APPEND(mymarks, '$', JSON_OBJECT('MemberID', myguest, 'Status', 'present', 'Guest', 1, 'TappedAt', CONCAT(myday, ' 16:07:00.000')));
        END IF;
        CALL `AttendanceSave`(myuser, myevent, myday, CONCAT(myday, ' 16:00:00.000'), mymarks);
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    -- the secretary's correction of the oldest U11 sheet, after the coach's 7 days
    IF mylastu11 > 0 AND myoldest IS NOT NULL AND IFNULL(myluka, 0) > 0 THEN
        CALL `AttendanceSave`(mysec, mylastu11, myoldest, NULL,
            JSON_ARRAY(JSON_OBJECT('MemberID', myluka, 'Status', 'excused', 'Reason', 'Bolest, javila mama')));
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpDemoOcc`;
END $$
DELIMITER ;

SET @da_run = IF(@da_new = 1, @da_club, 0);
CALL `DemoAttendanceSeed`(@da_run);
DROP PROCEDURE IF EXISTS `DemoAttendanceSeed`;
