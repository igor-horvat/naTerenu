USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAttendanceExport`;
DELIMITER $$
CREATE PROCEDURE `ClubAttendanceExport`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED,
    IN _From    DATE,
    IN _To      DATE
)
MyProc:BEGIN
    -- THE EXCEL OF ONE GROUP FOR A PERIOD (PLAN §4.8 step 4: "the players by the dates"; task 17): the grid's parts, the file
    -- is attendanceExport.ts's. The SAME SCOPE AS ClubAttendanceStats (the board any group, a coach / team manager their own;
    -- 117728 otherwise) and the same rows (AttendanceRowsFill: not cancelled, by the day it was held): the group's sheets
    -- as the columns, its players and the guests who came as the rows, a cell per mark, the coaches present at the bottom.
    -- The controller audits it (attendance.export). Codes: 117001 | 117728 (403) | 117729 | 117735 no group named.
    -- Sets: club { ShortName }, group { GroupID, Name }, sheets, players, cells, coaches.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_GroupID, 0) = 0 THEN
        SELECT 117735 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres = 1 OR mysec = 1, 1, 0);
    IF NOT EXISTS (SELECT 1 FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID AND g.`ClubID` = _ClubID)
       OR (myboard = 0 AND NOT EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                                       WHERE gc.`GroupID` = _GroupID AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1
                                         AND r.`Role` IN ('coach', 'team_manager'))) THEN
        SELECT 117728 AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 366 THEN
        SELECT 117729 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AttendanceRowsFill`(_ClubID, _From, _To);
    -- the group's sheets; on them its players and every guest (a joint training's other group is not in this group's file)
    DELETE r FROM `tmpAttRows` r WHERE NOT EXISTS (SELECT 1 FROM `EventGroups` eg WHERE eg.`EventID` = r.`EventID` AND eg.`GroupID` = _GroupID);
    DELETE FROM `tmpAttRows` WHERE `RowKind` = 'member' AND `Guest` = 0 AND NOT (`GroupID` <=> _GroupID);
    SELECT 'club' AS _set, c.`ShortName` FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'group' AS _set, g.`GroupID`, g.`Name` FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID;
    SELECT 'sheets' AS _set, s.`EventID`, s.`OccurDate`, s.`Day`, DATE_FORMAT(s.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, s.`Kind`, s.`Title`
        FROM (SELECT r.`EventID`, r.`OccurDate`, MIN(r.`Day`) AS `Day`, MIN(r.`StartLocal`) AS `StartLocal`, MIN(r.`EventKind`) AS `Kind`, MIN(r.`Title`) AS `Title`
              FROM `tmpAttRows` r GROUP BY r.`EventID`, r.`OccurDate`) s
        ORDER BY s.`StartLocal`, s.`EventID`
        LIMIT 400;
    SELECT 'players' AS _set, m.`MemberID`, m.`MemberNo`, m.`Surname`, m.`Name`, p.`OnlyGuest`
        FROM (SELECT r.`MemberID`, MIN(r.`Guest`) AS `OnlyGuest` FROM `tmpAttRows` r WHERE r.`RowKind` = 'member' GROUP BY r.`MemberID`) p
        INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID`
        ORDER BY p.`OnlyGuest`, m.`Surname`, m.`Name`, m.`MemberID`;
    SELECT 'cells' AS _set, r.`MemberID`, r.`EventID`, r.`OccurDate`, r.`Status`, r.`Guest`
        FROM `tmpAttRows` r WHERE r.`RowKind` = 'member';
    SELECT 'coaches' AS _set, r.`CoachUserID`, r.`CoachName`, r.`EventID`, r.`OccurDate`, r.`Status`, r.`Minutes`
        FROM `tmpAttRows` r WHERE r.`RowKind` = 'coach' ORDER BY r.`CoachName`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
