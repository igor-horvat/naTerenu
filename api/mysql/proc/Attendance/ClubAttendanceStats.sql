USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAttendanceStats`;
DELIMITER $$
CREATE PROCEDURE `ClubAttendanceStats`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _From    DATE,              -- Zagreb's days, at most 366 apart
    IN _To      DATE,
    IN _GroupID INT UNSIGNED       -- 0 = every group the caller may see
)
MyProc:BEGIN
    -- THE NUMBERS FOR STAFF (PLAN §4.8 step 4: per player -- the period, percent --, per group, per event kind; task 17):
    -- "Klub" mode's ☰ › Evidencija and the console's Evidencija dolazaka. WHO (attendanceRules.ts statsScope is the twin):
    --   the president and the secretary   every group of the club
    --   a coach / team manager            their own groups only (GroupCoaches of an active role): the sheets of events of
    --                                     their groups, and on them the rows of THEIR groups' players and the guests
    --   anybody else                      117728 (a 403); no role at all 117001
    -- What counts is AttendanceRowsFill's (not cancelled, by the day it was held) and THE PERCENT is attendancePercent's:
    -- (present + late) / (present + late + absent), rounded half up; excused is shown and never counts against a player,
    -- a guest's appearance is counted apart (Guest) and never in a percent; NULL when nothing counts.
    -- Codes: 117001 | 117728 (403) | 117729 a bad window.
    -- Sets: my, totals, groups, kinds, players, coaches (sessions present and their minutes: the base for coach hours),
    -- sheets (newest first, at most 500).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mygroup INT UNSIGNED DEFAULT IFNULL(_GroupID, 0);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres = 1 OR mysec = 1, 1, 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpAttMyGroups`;
    CREATE TEMPORARY TABLE `tmpAttMyGroups` (`GroupID` int(11) UNSIGNED NOT NULL, PRIMARY KEY (`GroupID`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpAttMyGroups` (`GroupID`)
        SELECT gc.`GroupID` FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
        WHERE r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager');
    IF myboard = 0 AND NOT EXISTS (SELECT 1 FROM `tmpAttMyGroups`) THEN
        SELECT 117728 AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 366 THEN
        SELECT 117729 AS exit_code; LEAVE MyProc;
    END IF;
    IF mygroup > 0 AND (NOT EXISTS (SELECT 1 FROM `ClubGroups` g WHERE g.`GroupID` = mygroup AND g.`ClubID` = _ClubID)
                        OR (myboard = 0 AND NOT EXISTS (SELECT 1 FROM `tmpAttMyGroups` x WHERE x.`GroupID` = mygroup))) THEN
        SELECT 117728 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AttendanceRowsFill`(_ClubID, _From, _To);
    -- the sheets in scope: every one for the board; for a group, its events'; for a coach, the events of their groups
    DROP TEMPORARY TABLE IF EXISTS `tmpAttEvents`;
    CREATE TEMPORARY TABLE `tmpAttEvents` (`EventID` int(11) UNSIGNED NOT NULL, PRIMARY KEY (`EventID`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpAttEvents` (`EventID`)
        SELECT DISTINCT r.`EventID` FROM `tmpAttRows` r
        WHERE (mygroup = 0 OR EXISTS (SELECT 1 FROM `EventGroups` eg WHERE eg.`EventID` = r.`EventID` AND eg.`GroupID` = mygroup))
          AND (myboard = 1 OR EXISTS (SELECT 1 FROM `EventGroups` eg INNER JOIN `tmpAttMyGroups` g ON g.`GroupID` = eg.`GroupID` WHERE eg.`EventID` = r.`EventID`));
    DELETE r FROM `tmpAttRows` r WHERE NOT EXISTS (SELECT 1 FROM `tmpAttEvents` x WHERE x.`EventID` = r.`EventID`);
    -- on them, the players of the groups in scope (a joint training's other group is not mine) and every guest
    DELETE r FROM `tmpAttRows` r
        WHERE r.`RowKind` = 'member' AND r.`Guest` = 0
          AND ((mygroup > 0 AND NOT (r.`GroupID` <=> mygroup))
               OR (myboard = 0 AND NOT EXISTS (SELECT 1 FROM `tmpAttMyGroups` g WHERE g.`GroupID` = r.`GroupID`)));

    SELECT 'my' AS _set, myboard AS `IsBoard`, _From AS `From`, _To AS `To`, mygroup AS `GroupID`;
    SELECT 'totals' AS _set, t.`Sheets`, t.`Present`, t.`Late`, t.`Excused`, t.`Absent`, t.`Guest`,
        IF(t.`Present` + t.`Late` + t.`Absent` = 0, NULL, (200 * (t.`Present` + t.`Late`) + (t.`Present` + t.`Late` + t.`Absent`)) DIV (2 * (t.`Present` + t.`Late` + t.`Absent`))) AS `Percent`
        FROM (
            SELECT CAST(COUNT(DISTINCT r.`EventID`, r.`OccurDate`) AS UNSIGNED) AS `Sheets`,
                CAST(IFNULL(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'present'), 0) AS UNSIGNED) AS `Present`,
                CAST(IFNULL(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'late'), 0) AS UNSIGNED) AS `Late`,
                CAST(IFNULL(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'excused'), 0) AS UNSIGNED) AS `Excused`,
                CAST(IFNULL(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'absent'), 0) AS UNSIGNED) AS `Absent`,
                CAST(IFNULL(SUM(r.`RowKind` = 'member' AND r.`Guest` = 1 AND r.`Status` IN ('present', 'late')), 0) AS UNSIGNED) AS `Guest`
            FROM `tmpAttRows` r
        ) t;

    -- ---- per group: the groups in scope (the current season's, and any the rows name), then their numbers -------------
    DROP TEMPORARY TABLE IF EXISTS `tmpAttG`;
    CREATE TEMPORARY TABLE `tmpAttG` (`GroupID` int(11) UNSIGNED NOT NULL, `Sheets` int(11) UNSIGNED NOT NULL DEFAULT '0',
        `Present` int(11) UNSIGNED NOT NULL DEFAULT '0', `Late` int(11) UNSIGNED NOT NULL DEFAULT '0', `Excused` int(11) UNSIGNED NOT NULL DEFAULT '0',
        `Absent` int(11) UNSIGNED NOT NULL DEFAULT '0', `Guest` int(11) UNSIGNED NOT NULL DEFAULT '0', PRIMARY KEY (`GroupID`)) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpAttG` (`GroupID`)
        SELECT g.`GroupID` FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1 AND (mygroup = 0 OR g.`GroupID` = mygroup)
          AND (myboard = 1 OR EXISTS (SELECT 1 FROM `tmpAttMyGroups` x WHERE x.`GroupID` = g.`GroupID`));
    INSERT IGNORE INTO `tmpAttG` (`GroupID`)
        SELECT DISTINCT r.`GroupID` FROM `tmpAttRows` r WHERE r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`GroupID` IS NOT NULL;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttAgg`;
    CREATE TEMPORARY TABLE `tmpAttAgg` ENGINE=InnoDB AS
        SELECT r.`GroupID`, SUM(r.`Status` = 'present') AS `P`, SUM(r.`Status` = 'late') AS `L`, SUM(r.`Status` = 'excused') AS `E`, SUM(r.`Status` = 'absent') AS `A`
        FROM `tmpAttRows` r WHERE r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`GroupID` IS NOT NULL GROUP BY r.`GroupID`;
    UPDATE `tmpAttG` g INNER JOIN `tmpAttAgg` a ON a.`GroupID` = g.`GroupID` SET g.`Present` = a.`P`, g.`Late` = a.`L`, g.`Excused` = a.`E`, g.`Absent` = a.`A`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttAgg`;
    CREATE TEMPORARY TABLE `tmpAttAgg` ENGINE=InnoDB AS
        SELECT eg.`GroupID`, COUNT(DISTINCT o.`EventID`, o.`OccurDate`) AS `S`, SUM(o.`Guests`) AS `G`
        FROM (SELECT r.`EventID`, r.`OccurDate`, SUM(r.`RowKind` = 'member' AND r.`Guest` = 1 AND r.`Status` IN ('present', 'late')) AS `Guests`
              FROM `tmpAttRows` r GROUP BY r.`EventID`, r.`OccurDate`) o
        INNER JOIN `EventGroups` eg ON eg.`EventID` = o.`EventID`
        GROUP BY eg.`GroupID`;
    UPDATE `tmpAttG` g INNER JOIN `tmpAttAgg` a ON a.`GroupID` = g.`GroupID` SET g.`Sheets` = a.`S`, g.`Guest` = IFNULL(a.`G`, 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpAttAgg`;
    SELECT 'groups' AS _set, g.`GroupID`, cg.`Name`, g.`Sheets`, g.`Present`, g.`Late`, g.`Excused`, g.`Absent`, g.`Guest`,
        IF(g.`Present` + g.`Late` + g.`Absent` = 0, NULL, (200 * (g.`Present` + g.`Late`) + (g.`Present` + g.`Late` + g.`Absent`)) DIV (2 * (g.`Present` + g.`Late` + g.`Absent`))) AS `Percent`
        FROM `tmpAttG` g INNER JOIN `ClubGroups` cg ON cg.`GroupID` = g.`GroupID`
        ORDER BY cg.`Name`;

    SELECT 'kinds' AS _set, k.`Kind`, k.`Sheets`, k.`Present`, k.`Late`, k.`Excused`, k.`Absent`, k.`Guest`,
        IF(k.`Present` + k.`Late` + k.`Absent` = 0, NULL, (200 * (k.`Present` + k.`Late`) + (k.`Present` + k.`Late` + k.`Absent`)) DIV (2 * (k.`Present` + k.`Late` + k.`Absent`))) AS `Percent`
        FROM (
            SELECT r.`EventKind` AS `Kind`, CAST(COUNT(DISTINCT r.`EventID`, r.`OccurDate`) AS UNSIGNED) AS `Sheets`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'present') AS UNSIGNED) AS `Present`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'late') AS UNSIGNED) AS `Late`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'excused') AS UNSIGNED) AS `Excused`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'absent') AS UNSIGNED) AS `Absent`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 1 AND r.`Status` IN ('present', 'late')) AS UNSIGNED) AS `Guest`
            FROM `tmpAttRows` r GROUP BY r.`EventKind`
        ) k
        ORDER BY FIELD(k.`Kind`, 'training', 'match', 'tournament', 'camp', 'meeting', 'other');

    SELECT 'players' AS _set, p.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`,
        (SELECT MIN(g.`Name`) FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` WHERE mg.`MemberID` = p.`MemberID` AND mg.`ToDate` IS NULL) AS `GroupName`,
        p.`Present`, p.`Late`, p.`Excused`, p.`Absent`, p.`Guest`,
        IF(p.`Present` + p.`Late` + p.`Absent` = 0, NULL, (200 * (p.`Present` + p.`Late`) + (p.`Present` + p.`Late` + p.`Absent`)) DIV (2 * (p.`Present` + p.`Late` + p.`Absent`))) AS `Percent`
        FROM (
            SELECT r.`MemberID`,
                CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'present') AS UNSIGNED) AS `Present`, CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'late') AS UNSIGNED) AS `Late`,
                CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'excused') AS UNSIGNED) AS `Excused`, CAST(SUM(r.`Guest` = 0 AND r.`Status` = 'absent') AS UNSIGNED) AS `Absent`,
                CAST(SUM(r.`Guest` = 1 AND r.`Status` IN ('present', 'late')) AS UNSIGNED) AS `Guest`
            FROM `tmpAttRows` r WHERE r.`RowKind` = 'member' GROUP BY r.`MemberID`
        ) p
        INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
        ORDER BY m.`Surname`, m.`Name`, m.`MemberID`
        LIMIT 3000;

    SELECT 'coaches' AS _set, r.`CoachUserID`, r.`CoachName`, CAST(COUNT(*) AS UNSIGNED) AS `Sessions`, CAST(SUM(r.`Minutes`) AS UNSIGNED) AS `Minutes`
        FROM `tmpAttRows` r WHERE r.`RowKind` = 'coach' AND r.`Status` = 'present'
        GROUP BY r.`CoachUserID`, r.`CoachName`
        ORDER BY r.`CoachName`;

    SELECT 'sheets' AS _set, s.`EventID`, s.`OccurDate`, DATE_FORMAT(s.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, s.`Kind`, s.`Title`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = s.`EventID`) AS `GroupNames`,
        s.`Present`, s.`Late`, s.`Excused`, s.`Absent`, s.`Guest`, s.`Coaches`,
        CAST((SELECT COUNT(*) FROM `AttendanceChanges` ch INNER JOIN `Attendance` a ON a.`AttendanceID` = ch.`AttendanceID`
              WHERE a.`EventID` = s.`EventID` AND a.`OccurDate` = s.`OccurDate`) AS UNSIGNED) AS `Changes`,
        (SELECT a.`ByName` FROM `Attendance` a WHERE a.`EventID` = s.`EventID` AND a.`OccurDate` = s.`OccurDate` ORDER BY a.`AttendanceID` LIMIT 1) AS `TakenBy`
        FROM (
            SELECT r.`EventID`, r.`OccurDate`, MIN(r.`StartLocal`) AS `StartLocal`, MIN(r.`EventKind`) AS `Kind`, MIN(r.`Title`) AS `Title`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'present') AS UNSIGNED) AS `Present`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'late') AS UNSIGNED) AS `Late`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'excused') AS UNSIGNED) AS `Excused`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 0 AND r.`Status` = 'absent') AS UNSIGNED) AS `Absent`,
                CAST(SUM(r.`RowKind` = 'member' AND r.`Guest` = 1 AND r.`Status` IN ('present', 'late')) AS UNSIGNED) AS `Guest`,
                CAST(SUM(r.`RowKind` = 'coach' AND r.`Status` = 'present') AS UNSIGNED) AS `Coaches`
            FROM `tmpAttRows` r GROUP BY r.`EventID`, r.`OccurDate`
        ) s
        ORDER BY s.`StartLocal` DESC, s.`EventID`
        LIMIT 500;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttG`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttEvents`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAttMyGroups`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
