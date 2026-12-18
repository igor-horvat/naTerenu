USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSensitiveLogGet`;
DELIMITER $$
CREATE PROCEDURE `ClubSensitiveLogGet`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _From     DATE,              -- Zagreb's days, inclusive; at most 366 days
    IN _To       DATE,
    IN _MemberID INT UNSIGNED,      -- 0 = everybody; else the rows with that member among their subjects
    IN _Kind     VARCHAR(12)        -- '' | medical | background
)
MyProc:BEGIN
    -- THE CLUB'S SENSITIVE-DATA LOG FOR THE PRESIDENT (PLAN §5.8 "who reads the log: the president, the whole club"; §2.2
    -- srv; task 20): who looked at or changed health (task 21: criminal-record) data, as which role, when, what, from which
    -- app, and whose (the subjects' names -- a member's, or a person's for criminal-record data --, at most 5 per row + the count). The president ONLY (117878, a 403: the secretary
    -- who looks is not the one who reads the log). Reading the log is not itself logged: it holds no health data.
    -- Sets: rows (newest first, at most 500), subjects [{ LogID, MemberID, PersonID, Name, Surname }] of those rows, people
    -- [{ ByUserID, ByName, ByRole, Looks, Changes, LastAt }] (per person and role), counts { Rows, Truncated }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfromat, mytoat DATETIME DEFAULT NULL;
    DECLARE mytotal INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117878 AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _From > _To OR DATEDIFF(_To, _From) > 366 THEN
        SELECT 117883 AS exit_code; LEAVE MyProc;
    END IF;
    -- the window as server-time instants (the log's At is NOW())
    SET myfromat = CONVERT_TZ(TIMESTAMP(_From), 'Europe/Zagreb', @@session.time_zone);
    SET mytoat = CONVERT_TZ(TIMESTAMP(_To + INTERVAL 1 DAY), 'Europe/Zagreb', @@session.time_zone);
    SET myfromat = IFNULL(myfromat, TIMESTAMP(_From)), mytoat = IFNULL(mytoat, TIMESTAMP(_To + INTERVAL 1 DAY));
    DROP TEMPORARY TABLE IF EXISTS `tmpSensRows`;
    CREATE TEMPORARY TABLE `tmpSensRows` (`LogID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO `tmpSensRows` (`LogID`)
        SELECT l.`LogID` FROM `SensitiveAccessLog` l
        WHERE l.`ClubID` = _ClubID AND l.`At` >= myfromat AND l.`At` < mytoat
          AND (IFNULL(_Kind, '') = '' OR l.`Kind` = _Kind)
          AND (IFNULL(_MemberID, 0) = 0 OR EXISTS (SELECT 1 FROM `SensitiveAccessSubjects` s WHERE s.`LogID` = l.`LogID` AND s.`MemberID` = _MemberID))
        ORDER BY l.`LogID` DESC LIMIT 501;
    SELECT COUNT(*) INTO mytotal FROM `tmpSensRows`;
    IF mytotal > 500 THEN
        DELETE FROM `tmpSensRows` WHERE `LogID` = (SELECT x.`LogID` FROM (SELECT MIN(`LogID`) AS `LogID` FROM `tmpSensRows`) x);
    END IF;
    SELECT 'rows' AS _set, l.`LogID`, l.`At`, l.`ByUserID`, l.`ByName`, l.`ByRole`, l.`Kind`, l.`Action`, l.`Context`,
        l.`GroupID`, g.`Name` AS `GroupName`, l.`EventID`, e.`Title` AS `EventTitle`, e.`Kind` AS `EventKind`, l.`OccurDate`, l.`Subjects`, l.`App`
        FROM `SensitiveAccessLog` l INNER JOIN `tmpSensRows` r ON r.`LogID` = l.`LogID`
        LEFT JOIN `ClubGroups` g ON g.`GroupID` = l.`GroupID`
        LEFT JOIN `Events` e ON e.`EventID` = l.`EventID`
        ORDER BY l.`LogID` DESC;
    -- a subject is a member (medical) or, from task 21, a person (background: a coach's, a volunteer's record; MemberID NULL)
    SELECT 'subjects' AS _set, s.`LogID`, s.`MemberID`, IF(s.`MemberID` IS NULL, s.`PersonID`, NULL) AS `PersonID`,
        IFNULL(m.`Name`, IFNULL(p.`Name`, '')) AS `Name`, IFNULL(m.`Surname`, IFNULL(p.`Surname`, '')) AS `Surname`
        FROM `SensitiveAccessSubjects` s INNER JOIN `tmpSensRows` r ON r.`LogID` = s.`LogID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        LEFT JOIN `Persons` p ON p.`PersonID` = s.`PersonID` AND s.`MemberID` IS NULL
        WHERE (m.`MemberID` IS NOT NULL OR p.`PersonID` IS NOT NULL)
          AND ((SELECT COUNT(*) FROM `SensitiveAccessSubjects` s2 WHERE s2.`LogID` = s.`LogID` AND s2.`SubjectID` < s.`SubjectID`) < 5
               OR s.`MemberID` <=> NULLIF(_MemberID, 0))
        ORDER BY s.`LogID` DESC, `Surname`, `Name`;
    SELECT 'people' AS _set, l.`ByUserID`, l.`ByName`, l.`ByRole`,
        CAST(SUM(l.`Action` IN ('list', 'view', 'export')) AS UNSIGNED) AS `Looks`,
        CAST(SUM(l.`Action` IN ('create', 'change', 'delete')) AS UNSIGNED) AS `Changes`,
        MAX(l.`At`) AS `LastAt`
        FROM `SensitiveAccessLog` l
        WHERE l.`ClubID` = _ClubID AND l.`At` >= myfromat AND l.`At` < mytoat AND (IFNULL(_Kind, '') = '' OR l.`Kind` = _Kind)
          AND (IFNULL(_MemberID, 0) = 0 OR EXISTS (SELECT 1 FROM `SensitiveAccessSubjects` s WHERE s.`LogID` = l.`LogID` AND s.`MemberID` = _MemberID))
        GROUP BY l.`ByUserID`, l.`ByName`, l.`ByRole`
        ORDER BY `Looks` + `Changes` DESC, l.`ByName`;
    SELECT 'counts' AS _set, LEAST(mytotal, 500) AS `Rows`, IF(mytotal > 500, 1, 0) AS `Truncated`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
