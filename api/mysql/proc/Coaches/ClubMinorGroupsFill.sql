USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMinorGroupsFill`;
DELIMITER $$
CREATE PROCEDURE `ClubMinorGroupsFill`(
    IN _ClubID INT UNSIGNED,
    IN _AsOf   DATE                 -- NULL = today (Zagreb)
)
MyProc:BEGIN
    -- WHICH OF THE CLUB'S GROUPS HAVE MINORS (PLAN §4.12 step 2, §4.13 steps 1 and 3; task 21) -- THE ONE PLACE for the coach
    -- register's warnings, the people who need a criminal-record check and the child-work ban (coachRules.ts groupMinors is
    -- its twin). Into tmpMinorGroups (GroupID, Minors, Under16): EVERY ACTIVE GROUP OF THE CURRENT SEASON, with
    --   Minors   1 = a member NOW in it (an open stay, not left) is under 18 -- no birth date counts as a minor, as everywhere --
    --            OR its age limits admit somebody under 18 today (BornTo after today - 18 years, or only BornFrom set)
    --   Under16  the same with 16 (a level 1 coach may not train under-16s alone: Zakon o sportu čl. 17-20)
    -- A group with no limits and no members has none. (The chat's HasMinors is the members' only: a conversation needs a
    -- person in it; a group's limits say who will come.) Internal: no result set.
    DECLARE myasof DATE DEFAULT IFNULL(_AsOf, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DROP TEMPORARY TABLE IF EXISTS `tmpMinorGroups`;
    CREATE TEMPORARY TABLE `tmpMinorGroups` (
        `GroupID` INT UNSIGNED NOT NULL PRIMARY KEY,
        `Minors`  TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Under16` TINYINT UNSIGNED NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    INSERT INTO `tmpMinorGroups` (`GroupID`, `Minors`, `Under16`)
        SELECT g.`GroupID`,
            IF(((g.`BornFrom` IS NOT NULL OR g.`BornTo` IS NOT NULL) AND (g.`BornTo` IS NULL OR g.`BornTo` > myasof - INTERVAL 18 YEAR))
               OR EXISTS (SELECT 1 FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
                          WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL AND (m.`LeftDate` IS NULL OR m.`LeftDate` > myasof)
                            AND (m.`BirthDate` IS NULL OR m.`BirthDate` > myasof - INTERVAL 18 YEAR)), 1, 0),
            IF(((g.`BornFrom` IS NOT NULL OR g.`BornTo` IS NOT NULL) AND (g.`BornTo` IS NULL OR g.`BornTo` > myasof - INTERVAL 16 YEAR))
               OR EXISTS (SELECT 1 FROM `MemberGroups` mg INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
                          WHERE mg.`GroupID` = g.`GroupID` AND mg.`ToDate` IS NULL AND (m.`LeftDate` IS NULL OR m.`LeftDate` > myasof)
                            AND (m.`BirthDate` IS NULL OR m.`BirthDate` > myasof - INTERVAL 16 YEAR)), 1, 0)
        FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
        WHERE g.`ClubID` = _ClubID AND g.`Active` = 1;
END $$

DELIMITER ;
