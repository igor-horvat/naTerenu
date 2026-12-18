USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberAttendanceGet`;
DELIMITER $$
CREATE PROCEDURE `MemberAttendanceGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE PLAYER'S NUMBERS (PLAN §4.8 step 4: this month, the season, percent; per event kind; task 17), for both sides
    -- (attendanceRules.ts memberAttendanceView is the twin):
    --   STAFF    the president and the secretary any member of the club; a coach / team manager a member NOW in one of
    --            their groups (as the roster is) -> View 'staff' (with who marked each row)
    --   PARENTS  through MemberAccessCheck: the member themself (own), a guardian (full) and a HELPER (pratnja: PLAN §2.1
    --            lists attendance among what a helper sees) -- OWN CHILD ONLY; a club in requested / setup shows nothing
    --            to parents -> View 'parent'
    --   anybody else: 117501 (a 403, as every member proc: nobody learns a record exists)
    -- The season is the club's current one (cut to the last 365 days and to today); "this month" is Zagreb's. What counts
    -- and the percent are AttendanceRowsFill's / attendancePercent's.
    -- Sets: member { MemberID, Name, Surname, ClubID, ClubName, View }, season { Name, From, To }, totals (Scope month |
    -- season), kinds (the season), recent (the season's rows, newest first, at most 40).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE mytoday, myfrom, myto, mymonth DATE DEFAULT NULL;
    DECLARE myseason VARCHAR(20) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID), 0);
    IF myclub = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF mypres = 1 OR mysec = 1 THEN
        SET mystaff = 1;
    ELSEIF (mycoach = 1 OR mymgr = 1) AND EXISTS (
        SELECT 1 FROM `MemberGroups` mg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = mg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL AND r.`UserID` = _UserID AND r.`ClubID` = myclub AND r.`Active` = 1
              AND r.`Role` IN ('coach', 'team_manager')) THEN
        SET mystaff = 1;
    END IF;
    IF mystaff = 0 THEN
        CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, mymemberclub);
        IF mylevel = '' OR mymemberclub <> myclub OR mystatus NOT IN ('active', 'paused') THEN
            SELECT 117501 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    SET mymonth = mytoday - INTERVAL (DAY(mytoday) - 1) DAY;
    SELECT s.`Name`, s.`StartDate`, s.`EndDate` INTO myseason, myfrom, myto FROM `Seasons` s WHERE s.`ClubID` = myclub AND s.`IsCurrent` = 1 LIMIT 1;
    SET myto = LEAST(IFNULL(myto, mytoday), mytoday);
    SET myfrom = GREATEST(IFNULL(myfrom, mytoday - INTERVAL 365 DAY), mytoday - INTERVAL 365 DAY);
    IF myfrom > myto THEN
        SET myfrom = myto;
    END IF;
    -- the month may begin before the season (a season that starts mid-month): read both
    CALL `AttendanceRowsFill`(myclub, LEAST(myfrom, mymonth), mytoday);
    DELETE FROM `tmpAttRows` WHERE NOT (`MemberID` <=> _MemberID);
    SELECT 'member' AS _set, m.`MemberID`, m.`Name`, m.`Surname`, m.`ClubID`, c.`ShortName` AS `ClubName`, IF(mystaff = 1, 'staff', 'parent') AS `View`
        FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID;
    SELECT 'season' AS _set, myseason AS `Name`, myfrom AS `From`, myto AS `To`, mymonth AS `MonthFrom`;
    SELECT 'totals' AS _set, t.`Scope`, t.`Present`, t.`Late`, t.`Excused`, t.`Absent`, t.`Guest`,
        IF(t.`Present` + t.`Late` + t.`Absent` = 0, NULL, (200 * (t.`Present` + t.`Late`) + (t.`Present` + t.`Late` + t.`Absent`)) DIV (2 * (t.`Present` + t.`Late` + t.`Absent`))) AS `Percent`
        FROM (
            SELECT s.`Scope`,
                CAST(IFNULL(SUM(r.`Guest` = 0 AND r.`Status` = 'present'), 0) AS UNSIGNED) AS `Present`,
                CAST(IFNULL(SUM(r.`Guest` = 0 AND r.`Status` = 'late'), 0) AS UNSIGNED) AS `Late`,
                CAST(IFNULL(SUM(r.`Guest` = 0 AND r.`Status` = 'excused'), 0) AS UNSIGNED) AS `Excused`,
                CAST(IFNULL(SUM(r.`Guest` = 0 AND r.`Status` = 'absent'), 0) AS UNSIGNED) AS `Absent`,
                CAST(IFNULL(SUM(r.`Guest` = 1 AND r.`Status` IN ('present', 'late')), 0) AS UNSIGNED) AS `Guest`
            FROM (SELECT 'month' AS `Scope`, mymonth AS `F` UNION ALL SELECT 'season', myfrom) s
            LEFT JOIN `tmpAttRows` r ON r.`Day` >= s.`F` AND r.`Day` <= mytoday
            GROUP BY s.`Scope`
        ) t
        ORDER BY FIELD(t.`Scope`, 'month', 'season');
    SELECT 'kinds' AS _set, k.`Kind`, k.`Present`, k.`Late`, k.`Excused`, k.`Absent`, k.`Guest`,
        IF(k.`Present` + k.`Late` + k.`Absent` = 0, NULL, (200 * (k.`Present` + k.`Late`) + (k.`Present` + k.`Late` + k.`Absent`)) DIV (2 * (k.`Present` + k.`Late` + k.`Absent`))) AS `Percent`
        FROM (
            SELECT r.`EventKind` AS `Kind`,
                CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'present') AS UNSIGNED) AS `Present`, CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'late') AS UNSIGNED) AS `Late`,
                CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'excused') AS UNSIGNED) AS `Excused`, CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'absent') AS UNSIGNED) AS `Absent`,
                CAST(SUM(r.`Guest` = 1 AND r.`Status` IN ('present', 'late')) AS UNSIGNED) AS `Guest`
            FROM `tmpAttRows` r WHERE r.`Day` >= myfrom GROUP BY r.`EventKind`
        ) k
        ORDER BY FIELD(k.`Kind`, 'training', 'match', 'tournament', 'camp', 'meeting', 'other');
    -- who marked a row is the staff's to see; a parent's row has no such column (absent, not NULL)
    IF mystaff = 1 THEN
        SELECT 'recent' AS _set, r.`EventID`, r.`OccurDate`, DATE_FORMAT(r.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, r.`Title`, r.`EventKind` AS `Kind`,
            r.`Status`, r.`Reason`, r.`Guest`, r.`ByName`
            FROM `tmpAttRows` r WHERE r.`Day` >= myfrom
            ORDER BY r.`StartLocal` DESC, r.`EventID`
            LIMIT 40;
    ELSE
        SELECT 'recent' AS _set, r.`EventID`, r.`OccurDate`, DATE_FORMAT(r.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, r.`Title`, r.`EventKind` AS `Kind`,
            r.`Status`, r.`Reason`, r.`Guest`
            FROM `tmpAttRows` r WHERE r.`Day` >= myfrom
            ORDER BY r.`StartLocal` DESC, r.`EventID`
            LIMIT 40;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
