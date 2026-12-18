USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubGroupNextEventGet`;
DELIMITER $$
CREATE PROCEDURE `ClubGroupNextEventGet`(
    IN _UserID  INT UNSIGNED,
    IN _GroupID INT UNSIGNED
)
MyProc:BEGIN
    -- THE ROSTER'S RSVP ICON (app/CLAUDE.md "RosterStatusIcons"; task 16): the group's NEXT occurrence with RSVP on -- not
    -- cancelled, not over, in the next 14 days -- and each listed member's answer (yes = ok, no = bad, none = warn on the
    -- screen). The board and the coaches / team managers of that group; a coach of another group is refused (117501, as
    -- the roster is). Codes: 117001 no such group of a club of yours | 117501.
    -- Sets: next { EventID, OccurDate, Title, Kind, StartLocal } (none = no row), replies { MemberID, Answer }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myevent INT UNSIGNED DEFAULT 0;
    DECLARE myday, mytoday DATE DEFAULT NULL;
    SET myclub = IFNULL((SELECT g.`ClubID` FROM `ClubGroups` g WHERE g.`GroupID` = _GroupID), 0);
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 AND NOT EXISTS (
        SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE gc.`GroupID` = _GroupID AND r.`UserID` = _UserID AND r.`Active` = 1) THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `EventOccurrencesFill`(myclub, 0, mytoday, mytoday + INTERVAL 14 DAY);
    DELETE o FROM `tmpEventOcc` o
        WHERE o.`Cancelled` = 1 OR o.`EndUtc` <= UTC_TIMESTAMP()
           OR NOT EXISTS (SELECT 1 FROM `EventGroups` eg WHERE eg.`EventID` = o.`EventID` AND eg.`GroupID` = _GroupID)
           OR NOT EXISTS (SELECT 1 FROM `Events` e WHERE e.`EventID` = o.`EventID` AND e.`RsvpOn` = 1);
    SELECT o.`EventID`, o.`OccurDate` INTO myevent, myday FROM `tmpEventOcc` o ORDER BY o.`StartUtc`, o.`EventID` LIMIT 1;
    DELETE FROM `tmpEventOcc` WHERE NOT (`EventID` = myevent AND `OccurDate` <=> myday);
    CALL `EventOccMembersFill`();
    SELECT 'next' AS _set, o.`EventID`, o.`OccurDate`, e.`Title`, e.`Kind`, DATE_FORMAT(o.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`
        FROM `tmpEventOcc` o INNER JOIN `Events` e ON e.`EventID` = o.`EventID`;
    SELECT 'replies' AS _set, om.`MemberID`, r.`Answer`
        FROM `tmpOccMembers` om
        LEFT JOIN `EventReplies` r ON r.`EventID` = om.`EventID` AND r.`OccurDate` = om.`OccurDate` AND r.`MemberID` = om.`MemberID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
