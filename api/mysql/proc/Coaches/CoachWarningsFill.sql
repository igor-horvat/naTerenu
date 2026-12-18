USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachWarningsFill`;
DELIMITER $$
CREATE PROCEDURE `CoachWarningsFill`(
    IN _ClubID INT UNSIGNED,
    IN _AsOf   DATE                 -- NULL = today (Zagreb)
)
MyProc:BEGIN
    -- sensitive-exempt: of the criminal-record data it reads only YES / NO -- "a clear, current posebno uvjerenje is on file" -- per coach or team manager of a group with minors (PLAN §4.12's fourth warning, shown to the secretary); no date, no content and no ban leave it
    -- THE COACH REGISTER'S FOUR WARNINGS (PLAN §4.12 step 2; task 21) -- THE ONE PLACE they are worked out (coachRules.ts
    -- coachWarnings is the twin; the group's page, Uprava › Treneri, the secretary's weekly count, and task 25's obligations
    -- list read THIS). Into tmpCoachWarnings (Kind, UserID, GroupID, DaysLeft, Unknown), one row per (kind, person, group),
    -- for the active coach / team-manager roles of the club's CURRENT, ACTIVE groups (tmpMinorGroups):
    --   notInRegister  a COACH of a group whose profile does not say "in the Registar stručnih kadrova" (čl. 29/3; Unknown 1 =
    --                  nothing entered yet)
    --   level1Alone    a group with under-16s whose ONLY coach is of level 1, with no pedagogical competences and no mentor of
    --                  level 3 or higher (čl. 17-20); an unknown level raises nothing
    --   licence        a coach's licence runs out within 60 days or has run out (DaysLeft; čl. 20/6)
    --   noCheck        a coach or a TEAM MANAGER of a group with minors with no clear, current criminal-record check on file
    --                  (issued, "clear", the next check not passed; §4.13)
    -- WARNINGS NEVER BLOCK in this version (§4.12 step 3: a pilot club enters its real state). Internal: no result set.
    DECLARE myasof DATE DEFAULT IFNULL(_AsOf, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    CALL `ClubMinorGroupsFill`(_ClubID, myasof);
    DROP TEMPORARY TABLE IF EXISTS `tmpCoachGroups`;
    CREATE TEMPORARY TABLE `tmpCoachGroups` (
        `UserID`  INT UNSIGNED NOT NULL,
        `GroupID` INT UNSIGNED NOT NULL,
        `Role`    VARCHAR(15) NOT NULL,
        PRIMARY KEY (`UserID`, `GroupID`, `Role`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpCoachGroups` (`UserID`, `GroupID`, `Role`)
        SELECT r.`UserID`, gc.`GroupID`, r.`Role` FROM `GroupCoaches` gc
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = gc.`GroupID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpCoachWarnings`;
    CREATE TEMPORARY TABLE `tmpCoachWarnings` (
        `Kind`     VARCHAR(20) NOT NULL,
        `UserID`   INT UNSIGNED NOT NULL,
        `GroupID`  INT UNSIGNED NOT NULL,
        `DaysLeft` INT NULL,
        `Unknown`  TINYINT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`Kind`, `UserID`, `GroupID`)
    ) ENGINE=MEMORY;
    -- 1. not in the register
    INSERT IGNORE INTO `tmpCoachWarnings` (`Kind`, `UserID`, `GroupID`, `Unknown`)
        SELECT 'notInRegister', cg.`UserID`, cg.`GroupID`, IF(p.`InRegister` IS NULL, 1, 0)
        FROM `tmpCoachGroups` cg LEFT JOIN `CoachProfiles` p ON p.`ClubID` = _ClubID AND p.`UserID` = cg.`UserID`
        WHERE cg.`Role` = 'coach' AND IFNULL(p.`InRegister`, 0) <> 1;
    -- 2. a level 1 coach alone with under-16s (the coaches counted first: a temporary table is read once per statement)
    DROP TEMPORARY TABLE IF EXISTS `tmpCoachCount`;
    CREATE TEMPORARY TABLE `tmpCoachCount` (`GroupID` INT UNSIGNED NOT NULL PRIMARY KEY, `Coaches` INT NOT NULL, `OnlyUserID` INT UNSIGNED NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpCoachCount` (`GroupID`, `Coaches`, `OnlyUserID`)
        SELECT cg.`GroupID`, COUNT(DISTINCT cg.`UserID`), MIN(cg.`UserID`) FROM `tmpCoachGroups` cg WHERE cg.`Role` = 'coach' GROUP BY cg.`GroupID`;
    INSERT IGNORE INTO `tmpCoachWarnings` (`Kind`, `UserID`, `GroupID`)
        SELECT 'level1Alone', c.`OnlyUserID`, c.`GroupID` FROM `tmpCoachCount` c
        INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = c.`GroupID` AND t.`Under16` = 1
        INNER JOIN `CoachProfiles` p ON p.`ClubID` = _ClubID AND p.`UserID` = c.`OnlyUserID`
        WHERE c.`Coaches` = 1 AND p.`Level` = 1 AND p.`Pedagogical` = 0 AND IFNULL(p.`MentorLevel`, 0) < 3;
    -- 3. the licence: within 60 days, or run out
    INSERT IGNORE INTO `tmpCoachWarnings` (`Kind`, `UserID`, `GroupID`, `DaysLeft`)
        SELECT 'licence', cg.`UserID`, cg.`GroupID`, DATEDIFF(p.`LicenceValidUntil`, myasof)
        FROM `tmpCoachGroups` cg INNER JOIN `CoachProfiles` p ON p.`ClubID` = _ClubID AND p.`UserID` = cg.`UserID`
        WHERE cg.`Role` = 'coach' AND p.`LicenceValidUntil` IS NOT NULL AND DATEDIFF(p.`LicenceValidUntil`, myasof) <= 60;
    -- 4. no clear, current criminal-record check for a coach or team manager of a group with minors
    INSERT IGNORE INTO `tmpCoachWarnings` (`Kind`, `UserID`, `GroupID`)
        SELECT 'noCheck', cg.`UserID`, cg.`GroupID` FROM `tmpCoachGroups` cg
        INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = cg.`GroupID` AND t.`Minors` = 1
        WHERE NOT EXISTS (SELECT 1 FROM `BackgroundChecks` b WHERE b.`ClubID` = _ClubID AND b.`UserID` = cg.`UserID` AND b.`Clear` = 1
                            AND b.`IssuedOn` IS NOT NULL AND (b.`NextCheckOn` IS NULL OR b.`NextCheckOn` >= myasof));
    DROP TEMPORARY TABLE IF EXISTS `tmpCoachCount`;
END $$

DELIMITER ;
