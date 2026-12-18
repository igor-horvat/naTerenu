USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubEventsList`;
DELIMITER $$
CREATE PROCEDURE `ClubEventsList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _From    DATE,              -- Zagreb's days, at most 100 apart
    IN _To      DATE,
    IN _Mine    TINYINT UNSIGNED,  -- 1 = only events of my groups (a coach's "Danas"); the board gets all anyway
    IN _GroupID INT UNSIGNED,      -- 0 = all
    IN _PlaceID INT UNSIGNED       -- 0 = all (the console's month per place)
)
MyProc:BEGIN
    -- THE CLUB'S CALENDAR (PLAN §4.7 step 5; task 16): "Danas" in the app's "Klub" mode, the console's month per club and
    -- per place. ANY CLUB ROLE READS EVERY EVENT OF THE CLUB (the times and places are no secret among the staff); per
    -- occurrence:
    --   CanWrite        EventWriteCheck's rule (the board; a coach / a team manager while the club allows it, when every
    --                   group of the event is theirs)
    --   CanSeeReplies   the board, or a coach / team manager of ANY of its groups: then Listed / Yes / No (who answered
    --                   what is EventGet's), else those three are NULL
    --   AttMarked       task 17: how many players the occurrence's attendance sheet has marked (for whoever reads it)
    --   AttCanWrite     task 17: AttendanceAccessCheck's write rule for this occurrence, worked out for the list (the
    --                   board once its day came; a coach / team manager while Clubs.ManagersTakeAttendance -- of one of its
    --                   groups for 7 days after; never cancelled, never in a paused / closed club)
    -- Codes: 117001 no role in that club | 117719 a bad window.
    -- Sets: my { IsBoard, CanWriteAny, ManagersEditEvents, ClubStatus }, events, groups (the current season's active ones,
    -- with Mine / CanWrite), places.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myboard, mymgrok, myattok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT NULL;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 100 THEN
        SELECT 117719 AS exit_code; LEAVE MyProc;
    END IF;
    SET myboard = IF(mypres = 1 OR mysec = 1, 1, 0);
    SET mymgrok = IFNULL((SELECT c.`ManagersEditEvents` FROM `Clubs` c WHERE c.`ClubID` = _ClubID), 0);
    SET myattok = IFNULL((SELECT c.`ManagersTakeAttendance` FROM `Clubs` c WHERE c.`ClubID` = _ClubID), 0);
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DROP TEMPORARY TABLE IF EXISTS `tmpMyEventGroups`;
    CREATE TEMPORARY TABLE `tmpMyEventGroups` (`GroupID` int(11) UNSIGNED NOT NULL, `CanWrite` tinyint(1) UNSIGNED NOT NULL,
        `CanAttend` tinyint(1) UNSIGNED NOT NULL DEFAULT '0', PRIMARY KEY (`GroupID`)) ENGINE=InnoDB;
    INSERT INTO `tmpMyEventGroups` (`GroupID`, `CanWrite`, `CanAttend`)
        SELECT gc.`GroupID`, MAX(IF(r.`Role` = 'coach' OR mymgrok = 1, 1, 0)), MAX(IF(r.`Role` = 'coach' OR myattok = 1, 1, 0))
        FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
        WHERE r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')
        GROUP BY gc.`GroupID`;
    CALL `EventOccurrencesFill`(_ClubID, 0, _From, _To);
    IF IFNULL(_GroupID, 0) > 0 THEN
        DELETE o FROM `tmpEventOcc` o WHERE NOT EXISTS (SELECT 1 FROM `EventGroups` eg WHERE eg.`EventID` = o.`EventID` AND eg.`GroupID` = _GroupID);
    END IF;
    IF IFNULL(_PlaceID, 0) > 0 THEN
        DELETE FROM `tmpEventOcc` WHERE NOT (`PlaceID` <=> _PlaceID);
    END IF;
    IF IFNULL(_Mine, 0) = 1 AND myboard = 0 THEN
        DELETE o FROM `tmpEventOcc` o
            WHERE NOT EXISTS (SELECT 1 FROM `EventGroups` eg INNER JOIN `tmpMyEventGroups` g ON g.`GroupID` = eg.`GroupID` WHERE eg.`EventID` = o.`EventID`);
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpEventFlags`;
    CREATE TEMPORARY TABLE `tmpEventFlags` (`EventID` int(11) UNSIGNED NOT NULL, `CanWrite` tinyint(1) UNSIGNED NOT NULL, `CanSee` tinyint(1) UNSIGNED NOT NULL,
        `CanAttend` tinyint(1) UNSIGNED NOT NULL DEFAULT '0', PRIMARY KEY (`EventID`)) ENGINE=InnoDB;
    INSERT INTO `tmpEventFlags` (`EventID`, `CanWrite`, `CanSee`, `CanAttend`) SELECT DISTINCT o.`EventID`, myboard, myboard, myboard FROM `tmpEventOcc` o;
    IF myboard = 0 THEN
        UPDATE `tmpEventFlags` f SET f.`CanSee` = 1
            WHERE EXISTS (SELECT 1 FROM `EventGroups` eg INNER JOIN `tmpMyEventGroups` g ON g.`GroupID` = eg.`GroupID` WHERE eg.`EventID` = f.`EventID`);
        UPDATE `tmpEventFlags` f SET f.`CanAttend` = 1
            WHERE EXISTS (SELECT 1 FROM `EventGroups` eg INNER JOIN `tmpMyEventGroups` g ON g.`GroupID` = eg.`GroupID` AND g.`CanAttend` = 1 WHERE eg.`EventID` = f.`EventID`);
        UPDATE `tmpEventFlags` f SET f.`CanWrite` = 1
            WHERE f.`CanSee` = 1
              AND NOT EXISTS (SELECT 1 FROM `EventGroups` eg LEFT JOIN `tmpMyEventGroups` g ON g.`GroupID` = eg.`GroupID` AND g.`CanWrite` = 1
                              WHERE eg.`EventID` = f.`EventID` AND g.`GroupID` IS NULL);
    END IF;
    CALL `EventOccMembersFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpEventCounts`;
    CREATE TEMPORARY TABLE `tmpEventCounts` ENGINE=InnoDB AS
        SELECT om.`EventID`, om.`OccurDate`, CAST(COUNT(*) AS UNSIGNED) AS `Listed`,
            CAST(SUM(IF(r.`Answer` = 'yes', 1, 0)) AS UNSIGNED) AS `Yes`, CAST(SUM(IF(r.`Answer` = 'no', 1, 0)) AS UNSIGNED) AS `No`
        FROM `tmpOccMembers` om
        LEFT JOIN `EventReplies` r ON r.`EventID` = om.`EventID` AND r.`OccurDate` = om.`OccurDate` AND r.`MemberID` = om.`MemberID`
        GROUP BY om.`EventID`, om.`OccurDate`;
    -- task 17: the sheets' marks so far
    DROP TEMPORARY TABLE IF EXISTS `tmpEventAtt`;
    CREATE TEMPORARY TABLE `tmpEventAtt` ENGINE=InnoDB AS
        SELECT a.`EventID`, a.`OccurDate`, CAST(COUNT(*) AS UNSIGNED) AS `Marked`
        FROM `Attendance` a INNER JOIN `tmpEventFlags` f ON f.`EventID` = a.`EventID` AND f.`CanSee` = 1
        WHERE a.`ClubID` = _ClubID AND a.`Kind` = 'member' AND a.`OccurDate` BETWEEN _From - INTERVAL 7 DAY AND _To + INTERVAL 7 DAY
        GROUP BY a.`EventID`, a.`OccurDate`;
    SELECT 'my' AS _set, myboard AS `IsBoard`,
        IF(myboard = 1 OR EXISTS (SELECT 1 FROM `tmpMyEventGroups` g WHERE g.`CanWrite` = 1), 1, 0) AS `CanWriteAny`,
        mymgrok AS `ManagersEditEvents`, mystatus AS `ClubStatus`;
    SELECT 'events' AS _set, o.`EventID`, o.`OccurDate`, e.`Kind`, e.`Title`, DATE_FORMAT(o.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(o.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
        DATE_FORMAT(o.`StartUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `StartUtc`, DATE_FORMAT(o.`EndUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `EndUtc`, e.`MeetMinutes`,
        o.`PlaceID`, IFNULL(p.`Name`, o.`PlaceText`) AS `Place`, e.`Opponent`, o.`Note`, o.`Cancelled`, o.`CancelReason`, o.`Changed`,
        IF(e.`RepeatDays` > 0, 1, 0) AS `Series`, e.`RsvpOn`, e.`RsvpDeadlineHours`, e.`RsvpReasonNeeded`,
        (SELECT GROUP_CONCAT(eg.`GroupID` ORDER BY eg.`GroupID`) FROM `EventGroups` eg WHERE eg.`EventID` = o.`EventID`) AS `GroupIDs`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = o.`EventID`) AS `GroupNames`,
        f.`CanWrite`, f.`CanSee` AS `CanSeeReplies`,
        IF(f.`CanSee` = 1, CAST(IFNULL(k.`Listed`, 0) AS UNSIGNED), NULL) AS `Listed`, IF(f.`CanSee` = 1, CAST(IFNULL(k.`Yes`, 0) AS UNSIGNED), NULL) AS `Yes`,
        IF(f.`CanSee` = 1, CAST(IFNULL(k.`No`, 0) AS UNSIGNED), NULL) AS `No`,
        IF(f.`CanSee` = 1, CAST(IFNULL(t.`Marked`, 0) AS UNSIGNED), NULL) AS `AttMarked`,
        IF(f.`CanAttend` = 1 AND o.`Cancelled` = 0 AND mystatus IN ('setup', 'active') AND DATE(o.`StartLocal`) <= mytoday
           AND (myboard = 1 OR DATE(o.`StartLocal`) >= mytoday - INTERVAL 7 DAY), 1, 0) AS `AttCanWrite`
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        INNER JOIN `tmpEventFlags` f ON f.`EventID` = o.`EventID`
        LEFT JOIN `tmpEventCounts` k ON k.`EventID` = o.`EventID` AND k.`OccurDate` = o.`OccurDate`
        LEFT JOIN `tmpEventAtt` t ON t.`EventID` = o.`EventID` AND t.`OccurDate` = o.`OccurDate`
        LEFT JOIN `Places` p ON p.`PlaceID` = o.`PlaceID`
        ORDER BY o.`StartUtc`, o.`EventID`
        LIMIT 3000;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, IF(mg.`GroupID` IS NULL, 0, 1) AS `Mine`, IF(myboard = 1 OR IFNULL(mg.`CanWrite`, 0) = 1, 1, 0) AS `CanWrite`
        FROM `ClubGroups` g
        INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        LEFT JOIN `tmpMyEventGroups` mg ON mg.`GroupID` = g.`GroupID`
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1
        ORDER BY g.`Name`;
    SELECT 'places' AS _set, p.`PlaceID`, p.`Name`, p.`Kind`, p.`Address` FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Active` = 1 ORDER BY p.`Name`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEventCounts`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEventAtt`;
    DROP TEMPORARY TABLE IF EXISTS `tmpEventFlags`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMyEventGroups`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
