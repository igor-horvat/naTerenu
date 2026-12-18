USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCoachesList`;
DELIMITER $$
CREATE PROCEDURE `ClubCoachesList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- UPRAVA › TRENERI (PLAN §4.12, §2.5; task 21): THE PRESIDENT AND THE SECRETARY. The club's coaches and team managers (an
    -- active role) with their profile, the current groups with minors / under-16s and their coaches, THE FOUR WARNINGS
    -- (CoachWarningsFill), and the coaches' open proposals. An (Uprava) feature (ClubPlanCheck 2). Never a contact detail.
    -- Codes: 117001 | 117909 | 117401.
    -- Sets: my { CanWrite }, coaches, groups, warnings, proposals, counts { Coaches, Warnings, Proposals }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE mywarn, mycount, myprop INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117909 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPlanCheck`(_ClubID, 2, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mywc);
    CALL `CoachWarningsFill`(_ClubID, mytoday);
    -- the warnings per person (counted into a table of their own: tmpCoachWarnings is read once per statement)
    DROP TEMPORARY TABLE IF EXISTS `tmpCoachWarnCount`;
    CREATE TEMPORARY TABLE `tmpCoachWarnCount` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `Warnings` INT NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpCoachWarnCount` (`UserID`, `Warnings`) SELECT w.`UserID`, COUNT(*) FROM `tmpCoachWarnings` w GROUP BY w.`UserID`;
    SELECT COUNT(*) INTO mywarn FROM `tmpCoachWarnings`;
    SELECT 'my' AS _set, IF(mywc = 0, 1, 0) AS `CanWrite`, IF(mypres = 1, 'president', 'secretary') AS `Role`;
    SELECT 'coaches' AS _set, u.`UserID`, u.`Name`, u.`Surname`,
        GROUP_CONCAT(DISTINCT r.`Role` ORDER BY r.`Role` SEPARATOR ',') AS `Roles`,
        IFNULL((SELECT GROUP_CONCAT(DISTINCT g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `GroupCoaches` gc
                INNER JOIN `ClubRoles` r2 ON r2.`ClubRoleID` = gc.`ClubRoleID` AND r2.`ClubID` = _ClubID AND r2.`UserID` = u.`UserID` AND r2.`Active` = 1
                INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID` AND g.`Active` = 1
                INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1), '') AS `Groups`,
        p.`CoachProfileID`, p.`Level`, p.`InRegister`, p.`RegisterNumber`, p.`Pedagogical`, p.`MentorName`, p.`MentorLevel`, p.`LicenceNumber`,
        DATE_FORMAT(p.`LicenceValidUntil`, '%Y-%m-%d') AS `LicenceValidUntil`, p.`TrainingHours`, DATE_FORMAT(p.`TrainingFrom`, '%Y-%m-%d') AS `TrainingFrom`,
        p.`HasContract`, DATE_FORMAT(p.`ContractFrom`, '%Y-%m-%d') AS `ContractFrom`, DATE_FORMAT(p.`BirthDate`, '%Y-%m-%d') AS `BirthDate`,
        IFNULL(wc.`Warnings`, 0) AS `Warnings`,
        (SELECT x.`ProposalID` FROM `CoachProposals` x WHERE x.`ClubID` = _ClubID AND x.`UserID` = u.`UserID` AND x.`Status` = 'open' ORDER BY x.`ProposalID` DESC LIMIT 1) AS `OpenProposalID`
        FROM `ClubRoles` r
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
        LEFT JOIN `CoachProfiles` p ON p.`ClubID` = _ClubID AND p.`UserID` = r.`UserID`
        LEFT JOIN `tmpCoachWarnCount` wc ON wc.`UserID` = r.`UserID`
        WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager')
        GROUP BY u.`UserID`, u.`Name`, u.`Surname`, p.`CoachProfileID`, p.`Level`, p.`InRegister`, p.`RegisterNumber`, p.`Pedagogical`, p.`MentorName`,
                 p.`MentorLevel`, p.`LicenceNumber`, p.`LicenceValidUntil`, p.`TrainingHours`, p.`TrainingFrom`, p.`HasContract`, p.`ContractFrom`,
                 p.`BirthDate`, wc.`Warnings`
        ORDER BY u.`Surname`, u.`Name`;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, t.`Minors`, t.`Under16`,
        IFNULL((SELECT GROUP_CONCAT(CONCAT(u.`Name`, ' ', u.`Surname`) ORDER BY gc.`Kind`, u.`Surname` SEPARATOR ', ') FROM `GroupCoaches` gc
                INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`Active` = 1 AND r.`Role` = 'coach'
                INNER JOIN `Users` u ON u.`UserID` = r.`UserID` WHERE gc.`GroupID` = g.`GroupID`), '') AS `Coaches`
        FROM `tmpMinorGroups` t INNER JOIN `ClubGroups` g ON g.`GroupID` = t.`GroupID`
        ORDER BY g.`Name`;
    SELECT 'warnings' AS _set, w.`Kind`, w.`UserID`, u.`Name`, u.`Surname`, w.`GroupID`, g.`Name` AS `GroupName`, w.`DaysLeft`, w.`Unknown`
        FROM `tmpCoachWarnings` w INNER JOIN `Users` u ON u.`UserID` = w.`UserID` LEFT JOIN `ClubGroups` g ON g.`GroupID` = w.`GroupID`
        ORDER BY FIELD(w.`Kind`, 'noCheck', 'level1Alone', 'notInRegister', 'licence'), g.`Name`, u.`Surname`;
    SELECT 'proposals' AS _set, x.`ProposalID`, x.`UserID`, u.`Name`, u.`Surname`, x.`Changes`, x.`CreatedAt`
        FROM `CoachProposals` x INNER JOIN `Users` u ON u.`UserID` = x.`UserID`
        WHERE x.`ClubID` = _ClubID AND x.`Status` = 'open'
        ORDER BY x.`ProposalID`;
    SELECT COUNT(DISTINCT r.`UserID`) INTO mycount FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager');
    SELECT COUNT(*) INTO myprop FROM `CoachProposals` x WHERE x.`ClubID` = _ClubID AND x.`Status` = 'open';
    SELECT 'counts' AS _set, mycount AS `Coaches`, mywarn AS `Warnings`, myprop AS `Proposals`;
    DROP TEMPORARY TABLE IF EXISTS `tmpCoachWarnCount`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
