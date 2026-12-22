USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TournamentEligibleFill`;
DELIMITER $$
CREATE PROCEDURE `TournamentEligibleFill`(
    IN _EventID INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 74; PLAN §4.21 step 1): WHO MAY ENTER AN EVENT, into tmpTournamentEligible (MemberID, Name, BirthDate, Adult): the
    -- club's CURRENT members (not left) -- with chosen groups (JoinScope 'groups') only those in one of them now (MemberGroups.ToDate
    -- NULL) --, and with an age limit (BornFrom / BornTo, by the date of birth) only those born within it (no birth date: not with a
    -- limit). Adult = 18 or more today by the record. tournamentRules.ts eligible is the twin. Selects nothing.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myscope VARCHAR(10) DEFAULT 'all';
    DECLARE myfrom, myto DATE DEFAULT NULL;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DROP TEMPORARY TABLE IF EXISTS `tmpTournamentEligible`;
    CREATE TEMPORARY TABLE `tmpTournamentEligible` (
        `MemberID`  int(11) UNSIGNED NOT NULL PRIMARY KEY,
        `Name`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `BirthDate` date NULL DEFAULT NULL,
        `Adult`     tinyint(1) UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    SELECT e.`ClubID`, e.`JoinScope`, e.`BornFrom`, e.`BornTo` INTO myclub, myscope, myfrom, myto
        FROM `TournamentEvents` e WHERE e.`TournamentEventID` = IFNULL(_EventID, 0);
    IF IFNULL(myclub, 0) = 0 THEN
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `tmpTournamentEligible` (`MemberID`, `Name`, `BirthDate`, `Adult`)
        SELECT m.`MemberID`, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 101), m.`BirthDate`,
               IF(m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= mytoday - INTERVAL 18 YEAR, 1, 0)
        FROM `ClubMembers` m
        WHERE m.`ClubID` = myclub AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
          AND (myfrom IS NULL OR (m.`BirthDate` IS NOT NULL AND m.`BirthDate` >= myfrom))
          AND (myto IS NULL OR (m.`BirthDate` IS NOT NULL AND m.`BirthDate` <= myto))
          AND (myscope = 'all' OR EXISTS (
                SELECT 1 FROM `MemberGroups` mg INNER JOIN `TournamentEventGroups` tg ON tg.`GroupID` = mg.`GroupID` AND tg.`TournamentEventID` = _EventID
                WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL));
END $$

DELIMITER ;
