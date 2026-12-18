USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventsMine`;
DELIMITER $$
CREATE PROCEDURE `EventsMine`(
    IN _UserID INT UNSIGNED,
    IN _From   DATE,              -- Zagreb's days, at most 100 apart
    IN _To     DATE
)
MyProc:BEGIN
    -- "RASPORED" IN "MOJE" MODE (PLAN §2.3, §4.7 step 5; task 16): EVERY OCCURRENCE OF ALL MY PEOPLE IN ALL CLUBS -- mine and
    -- my children's, as a guardian or a helper (EventMyMembersFill: MemberAccessCheck's rule on a list) -- ONE ROW PER
    -- (occurrence, member) on its list, with the member's answer and whether I may answer now (RSVP on, not cancelled, the
    -- club active, before the deadline). The app gives each person a colour. A member who left or moved is on the past
    -- lists only (EventOccMembersFill). Never another member's answer, never a contact.
    -- Codes: 117719 a bad window.
    -- Sets: events.
    DECLARE mydone TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT `ClubID` FROM `tmpMyEventClubs`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 100 THEN
        SELECT 117719 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventMyMembersFill`(_UserID);
    DROP TEMPORARY TABLE IF EXISTS `tmpMyEventClubs`;
    CREATE TEMPORARY TABLE `tmpMyEventClubs` ENGINE=InnoDB AS SELECT DISTINCT `ClubID` FROM `tmpMyMembers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMineRows`;
    CREATE TEMPORARY TABLE `tmpMineRows` (
        `EventID`      int(11) UNSIGNED NOT NULL,
        `OccurDate`    date NOT NULL,
        `MemberID`     int(11) UNSIGNED NOT NULL,
        `StartLocal`   datetime NOT NULL,
        `EndLocal`     datetime NOT NULL,
        `StartUtc`     datetime NOT NULL,
        `EndUtc`       datetime NOT NULL,
        `Cancelled`    tinyint(1) UNSIGNED NOT NULL,
        `CancelReason` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Changed`      tinyint(1) UNSIGNED NOT NULL,
        `PlaceID`      int(11) UNSIGNED NULL,
        `PlaceText`    varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Note`         varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL,
        PRIMARY KEY (`EventID`, `OccurDate`, `MemberID`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    OPEN mycur;
    myloop: LOOP
        SET mydone = 0;
        FETCH mycur INTO myclub;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `EventOccurrencesFill`(myclub, 0, _From, _To);
        CALL `EventOccMembersFill`();
        INSERT IGNORE INTO `tmpMineRows` (`EventID`, `OccurDate`, `MemberID`, `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`, `Cancelled`, `CancelReason`,
                `Changed`, `PlaceID`, `PlaceText`, `Note`)
            SELECT o.`EventID`, o.`OccurDate`, om.`MemberID`, o.`StartLocal`, o.`EndLocal`, o.`StartUtc`, o.`EndUtc`, o.`Cancelled`, o.`CancelReason`,
                o.`Changed`, o.`PlaceID`, o.`PlaceText`, o.`Note`
            FROM `tmpEventOcc` o
            INNER JOIN `tmpOccMembers` om ON om.`EventID` = o.`EventID` AND om.`OccurDate` = o.`OccurDate`
            INNER JOIN `tmpMyMembers` mm ON mm.`MemberID` = om.`MemberID`;
    END LOOP;
    CLOSE mycur;
    SELECT 'events' AS _set, x.`EventID`, x.`OccurDate`, e.`ClubID`, c.`ShortName` AS `ClubName`, e.`Kind`, e.`Title`, DATE_FORMAT(x.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(x.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
        DATE_FORMAT(x.`StartUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `StartUtc`, DATE_FORMAT(x.`EndUtc`, '%Y-%m-%dT%H:%i:%sZ') AS `EndUtc`, e.`MeetMinutes`, IFNULL(p.`Name`, x.`PlaceText`) AS `Place`, e.`Opponent`, x.`Note`, x.`Cancelled`, x.`CancelReason`,
        x.`Changed`, e.`RsvpOn`, e.`RsvpReasonNeeded`, DATE_FORMAT(x.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR, '%Y-%m-%dT%H:%i:%sZ') AS `DeadlineUtc`,
        (SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `EventGroups` eg INNER JOIN `ClubGroups` g ON g.`GroupID` = eg.`GroupID`
            WHERE eg.`EventID` = x.`EventID`) AS `GroupNames`,
        x.`MemberID`, m.`PersonID`, m.`Name` AS `MemberName`, m.`Surname` AS `MemberSurname`, mm.`Level`,
        r.`Answer`, r.`Reason`, r.`ByLevel`, r.`ByName`, r.`AnsweredAt`,
        IF(e.`RsvpOn` = 1 AND x.`Cancelled` = 0 AND c.`Status` = 'active' AND UTC_TIMESTAMP() < x.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR, 1, 0) AS `CanAnswer`
        FROM `tmpMineRows` x
        INNER JOIN `Events` e ON e.`EventID` = x.`EventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = x.`MemberID`
        INNER JOIN `tmpMyMembers` mm ON mm.`MemberID` = x.`MemberID`
        LEFT JOIN `Places` p ON p.`PlaceID` = x.`PlaceID`
        LEFT JOIN `EventReplies` r ON r.`EventID` = x.`EventID` AND r.`OccurDate` = x.`OccurDate` AND r.`MemberID` = x.`MemberID`
        ORDER BY x.`StartUtc`, x.`EventID`, m.`Name`
        LIMIT 3000;
    DROP TEMPORARY TABLE IF EXISTS `tmpMineRows`;
    DROP TEMPORARY TABLE IF EXISTS `tmpMyEventClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
