USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventGet`;
DELIMITER $$
CREATE PROCEDURE `EventGet`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE             -- one occurrence (its original day), or NULL = the event alone
)
MyProc:BEGIN
    -- ONE EVENT, AND ONE OCCURRENCE WITH ITS RSVP LIST (PLAN §4.7, §2.3 "an event opens the RSVP list with who answered what
    -- and who has not"; task 16). Who may read it:
    --   a club role in its club           the event (any role); the LIST ('replies': every member on the occurrence's list
    --                                      with the answer, the reason, who answered and when, and whether anybody can
    --                                      answer for them at all) only for the board and the coaches / team managers of
    --                                      one of its groups (CanSeeReplies)
    --   an adult of a member on the list  the event and 'mine' (my members on it, each with the answer and CanAnswer); a
    --   (own, guardian, helper)           club in requested / setup shows nothing to parents
    --   anybody else                      117702 (a 403: nobody learns an event exists)
    -- Codes: 117702 | 117707 not a day of it.
    -- Sets: event, groups, occurrence (with a day), my { Staff, IsBoard, CanWrite, CanSeeReplies, CanAnswerStaff }, mine,
    -- replies + counts (CanSeeReplies and a day).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myboard, mycanwrite, mycansee, mycananswer TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mygroups JSON DEFAULT NULL;
    DECLARE mydeadline SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myrsvp TINYINT UNSIGNED DEFAULT 0;
    SELECT e.`ClubID`, e.`RsvpDeadlineHours`, e.`RsvpOn` INTO myclub, mydeadline, myrsvp
        FROM `Events` e WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL LIMIT 1;
    IF myclub = 0 THEN
        SELECT 117702 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    SET myboard = IF(mypres = 1 OR mysec = 1, 1, 0);
    SET mygroups = IFNULL((SELECT JSON_ARRAYAGG(eg.`GroupID`) FROM `EventGroups` eg WHERE eg.`EventID` = _EventID), JSON_ARRAY());
    IF myrole = 1 THEN
        CALL `EventWriteCheck`(_UserID, myclub, mygroups, mycode);
        SET mycanwrite = IF(mycode = 0, 1, 0);
        SET mycansee = IF(myboard = 1 OR EXISTS (
            SELECT 1 FROM `EventGroups` eg INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = eg.`GroupID`
                INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                WHERE eg.`EventID` = _EventID AND r.`UserID` = _UserID AND r.`ClubID` = myclub AND r.`Active` = 1), 1, 0);
    END IF;
    -- with no day both tables are made empty (the selects below read them either way)
    CALL `EventOccurrencesFill`(0, _EventID, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY);
    DELETE FROM `tmpEventOcc` WHERE NOT (`OccurDate` <=> _OccurDate);
    CALL `EventOccMembersFill`();
    CALL `EventMyMembersFill`(_UserID);
    IF _OccurDate IS NOT NULL THEN
        DELETE mm FROM `tmpMyMembers` mm WHERE NOT EXISTS (SELECT 1 FROM `tmpOccMembers` om WHERE om.`MemberID` = mm.`MemberID`);
    ELSE
        DELETE mm FROM `tmpMyMembers` mm
            WHERE NOT EXISTS (SELECT 1 FROM `MemberGroups` mg INNER JOIN `EventGroups` eg ON eg.`GroupID` = mg.`GroupID` AND eg.`EventID` = _EventID
                              WHERE mg.`MemberID` = mm.`MemberID` AND mg.`ToDate` IS NULL);
    END IF;
    IF myrole = 0 AND NOT EXISTS (SELECT 1 FROM `tmpMyMembers`) THEN
        SELECT 117702 AS exit_code; LEAVE MyProc;
    END IF;
    IF _OccurDate IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `tmpEventOcc`) THEN
        SELECT 117707 AS exit_code; LEAVE MyProc;
    END IF;
    IF _OccurDate IS NOT NULL THEN
        SELECT IF(mycanwrite = 1 AND myrsvp = 1 AND o.`Cancelled` = 0 AND UTC_TIMESTAMP() < o.`EndUtc` AND mystatus IN ('setup', 'active'), 1, 0)
            INTO mycananswer FROM `tmpEventOcc` o LIMIT 1;
    END IF;
    SELECT 'event' AS _set, e.`EventID`, e.`ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, e.`Kind`, e.`Title`, e.`PlaceID`, e.`PlaceText`,
        IFNULL(p.`Name`, e.`PlaceText`) AS `Place`, DATE_FORMAT(e.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(e.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`, e.`MeetMinutes`, e.`RepeatDays`, e.`RepeatUntil`, e.`RsvpOn`,
        e.`RsvpDeadlineHours`, e.`RsvpReasonNeeded`, e.`Note`, e.`Opponent`, e.`CancelledAt`, e.`CancelReason`, e.`SplitFromEventID`
        FROM `Events` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID` LEFT JOIN `Places` p ON p.`PlaceID` = e.`PlaceID`
        WHERE e.`EventID` = _EventID;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name` FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
        WHERE eg.`EventID` = _EventID ORDER BY g.`Name`;
    IF _OccurDate IS NOT NULL THEN
        SELECT 'occurrence' AS _set, o.`EventID`, o.`OccurDate`, DATE_FORMAT(o.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(o.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
            DATE_FORMAT(o.`StartUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `StartUtc`, DATE_FORMAT(o.`EndUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `EndUtc`, o.`Cancelled`, o.`CancelReason`,
            o.`Changed`, o.`PlaceID`, o.`PlaceText`, IFNULL(p.`Name`, o.`PlaceText`) AS `Place`, o.`Note`,
            DATE_FORMAT(o.`StartUtc` - INTERVAL mydeadline HOUR, '%Y-%m-%dT%H:%i:%sZ') AS `DeadlineUtc`,
            IF(UTC_TIMESTAMP() >= o.`StartUtc`, 1, 0) AS `Started`, IF(UTC_TIMESTAMP() >= o.`EndUtc`, 1, 0) AS `Ended`
            FROM `tmpEventOcc` o LEFT JOIN `Places` p ON p.`PlaceID` = o.`PlaceID`;
    END IF;
    SELECT 'my' AS _set, myrole AS `Staff`, myboard AS `IsBoard`, mycanwrite AS `CanWrite`, mycansee AS `CanSeeReplies`, mycananswer AS `CanAnswerStaff`;
    SELECT 'mine' AS _set, m.`MemberID`, m.`Name`, m.`Surname`, mm.`Level`, r.`Answer`, r.`Reason`, r.`ByLevel`, r.`ByName`, r.`AnsweredAt`,
        IF(_OccurDate IS NOT NULL AND myrsvp = 1 AND mystatus = 'active'
           AND EXISTS (SELECT 1 FROM `tmpEventOcc` o WHERE o.`Cancelled` = 0 AND UTC_TIMESTAMP() < o.`StartUtc` - INTERVAL mydeadline HOUR), 1, 0) AS `CanAnswer`
        FROM `tmpMyMembers` mm
        INNER JOIN `ClubMembers` m ON m.`MemberID` = mm.`MemberID`
        LEFT JOIN `EventReplies` r ON r.`EventID` = _EventID AND r.`OccurDate` = _OccurDate AND r.`MemberID` = mm.`MemberID`
        ORDER BY m.`Name`, m.`Surname`;
    IF mycansee = 1 AND _OccurDate IS NOT NULL THEN
        SELECT 'replies' AS _set, om.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, g.`Name` AS `GroupName`, r.`Answer`, r.`Reason`, r.`ByLevel`,
            r.`ByName`, r.`AnsweredAt`,
            IF(EXISTS (SELECT 1 FROM `Persons` ps WHERE ps.`PersonID` = m.`PersonID` AND ps.`UserID` IS NOT NULL)
               OR EXISTS (SELECT 1 FROM `Guardians` gd WHERE gd.`ChildPersonID` = m.`PersonID` AND gd.`EndedAt` IS NULL), 1, 0) AS `Reachable`
            FROM `tmpOccMembers` om
            INNER JOIN `ClubMembers` m ON m.`MemberID` = om.`MemberID`
            INNER JOIN `ClubGroups` g ON g.`GroupID` = om.`GroupID`
            LEFT JOIN `EventReplies` r ON r.`EventID` = om.`EventID` AND r.`OccurDate` = om.`OccurDate` AND r.`MemberID` = om.`MemberID`
            ORDER BY IF(r.`Answer` IS NULL, 0, IF(r.`Answer` = 'no', 1, 2)), m.`Surname`, m.`Name`;
        SELECT 'counts' AS _set, CAST(COUNT(*) AS UNSIGNED) AS `Listed`, CAST(IFNULL(SUM(IF(r.`Answer` = 'yes', 1, 0)), 0) AS UNSIGNED) AS `Yes`,
            CAST(IFNULL(SUM(IF(r.`Answer` = 'no', 1, 0)), 0) AS UNSIGNED) AS `No`, CAST(IFNULL(SUM(IF(r.`Answer` IS NULL, 1, 0)), 0) AS UNSIGNED) AS `Pending`
            FROM `tmpOccMembers` om
            LEFT JOIN `EventReplies` r ON r.`EventID` = om.`EventID` AND r.`OccurDate` = om.`OccurDate` AND r.`MemberID` = om.`MemberID`;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
