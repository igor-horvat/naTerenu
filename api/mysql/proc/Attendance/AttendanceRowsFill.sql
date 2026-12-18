USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AttendanceRowsFill`;
DELIMITER $$
CREATE PROCEDURE `AttendanceRowsFill`(
    IN _ClubID INT UNSIGNED,
    IN _From   DATE,          -- Zagreb's days, inclusive, at most 400 apart (EventOccurrencesFill's limit)
    IN _To     DATE
)
MyProc:BEGIN
    -- WHAT THE NUMBERS COUNT (PLAN §4.8 step 4; task 17) -- THE ONE PLACE: every attendance row of the club's occurrences
    -- that START on a day in [_From, _To] (EventOccurrencesFill: a moved training by the day it was held) and were NOT
    -- CANCELLED (a sheet stays when its training is cancelled afterwards, but a training that did not happen is nobody's
    -- absence), into the TEMPORARY table tmpAttRows with the event's kind and the occurrence's length (the coaches' hours,
    -- later). The stats, a member's numbers and the Excel all read it, so they cannot disagree; THE PERCENT is
    -- attendanceRules.ts attendancePercent's: (present + late) / (present + late + absent) -- excused never counts
    -- against a player, a guest's appearance is counted apart and never in the percent. Internal; no result set.
    DROP TEMPORARY TABLE IF EXISTS `tmpAttRows`;
    CREATE TEMPORARY TABLE `tmpAttRows` (
        `AttendanceID` int(11) UNSIGNED NOT NULL,
        `EventID`      int(11) UNSIGNED NOT NULL,
        `OccurDate`    date NOT NULL,
        `Day`          date NOT NULL,
        `StartLocal`   datetime NOT NULL,
        `Minutes`      int(11) NOT NULL DEFAULT '0',
        `EventKind`    varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Title`        varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `RowKind`      varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `MemberID`     int(11) UNSIGNED NULL,
        `GroupID`      int(11) UNSIGNED NULL,
        `Guest`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `CoachUserID`  int(11) UNSIGNED NULL,
        `CoachName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Status`       varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Reason`       varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `ByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        PRIMARY KEY (`AttendanceID`),
        KEY `IX_tmpAttRows_Member` (`MemberID`),
        KEY `IX_tmpAttRows_Occ` (`EventID`, `OccurDate`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 400 THEN
        LEAVE MyProc;
    END IF;
    CALL `EventOccurrencesFill`(_ClubID, 0, _From, _To);
    INSERT INTO `tmpAttRows` (`AttendanceID`, `EventID`, `OccurDate`, `Day`, `StartLocal`, `Minutes`, `EventKind`, `Title`, `RowKind`, `MemberID`, `GroupID`, `Guest`,
            `CoachUserID`, `CoachName`, `Status`, `Reason`, `ByName`)
        SELECT a.`AttendanceID`, a.`EventID`, a.`OccurDate`, DATE(o.`StartLocal`), o.`StartLocal`, TIMESTAMPDIFF(MINUTE, o.`StartLocal`, o.`EndLocal`), e.`Kind`, e.`Title`,
            a.`Kind`, a.`MemberID`, a.`GroupID`, a.`Guest`, a.`CoachUserID`, a.`CoachName`, a.`Status`, a.`Reason`, a.`ByName`
        FROM `tmpEventOcc` o
        INNER JOIN `Attendance` a ON a.`EventID` = o.`EventID` AND a.`OccurDate` = o.`OccurDate`
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        WHERE o.`Cancelled` = 0 AND a.`ClubID` = _ClubID;
END $$

DELIMITER ;
