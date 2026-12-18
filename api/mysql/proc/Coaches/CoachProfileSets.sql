USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CoachProfileSets`;
DELIMITER $$
CREATE PROCEDURE `CoachProfileSets`(
    IN _ClubID       INT UNSIGNED,
    IN _CoachUserID  INT UNSIGNED,
    IN _CallerUserID INT UNSIGNED,
    IN _IsBoard      TINYINT UNSIGNED,   -- the caller is the president or the secretary
    IN _CanWrite     TINYINT UNSIGNED    -- ClubWriteCheck said 0
)
MyProc:BEGIN
    -- ONE COACH'S PAGE IN THE COACH REGISTER (PLAN §4.12; task 21), the same sets for CoachProfileGet and after every write:
    --   coach      { UserID, Name, Surname, Roles }
    --   profile    the CoachProfiles row (none = nothing entered yet), days as 'YYYY-MM-DD', Under18
    --   groups     the current groups the person coaches / manages, with Minors / Under16
    --   warnings   THIS PERSON's warnings (CoachWarningsFill): a coach sees their own, never another's
    --   proposals  their last 5 proposals (open first)
    --   my         { Self, IsBoard, CanWrite (the board), CanPropose (the coach themself) }
    -- The caller has decided the access. Never a contact detail. Internal.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE myrole TINYINT UNSIGNED DEFAULT 0;
    CALL `CoachWarningsFill`(_ClubID, mytoday);
    SET myrole = IF(EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = _CoachUserID AND r.`Active` = 1
                            AND r.`Role` IN ('coach', 'team_manager')), 1, 0);
    SELECT 'coach' AS _set, u.`UserID`, u.`Name`, u.`Surname`,
        IFNULL((SELECT GROUP_CONCAT(DISTINCT r.`Role` ORDER BY r.`Role` SEPARATOR ',') FROM `ClubRoles` r
                WHERE r.`ClubID` = _ClubID AND r.`UserID` = u.`UserID` AND r.`Active` = 1), '') AS `Roles`, myrole AS `IsCoach`
        FROM `Users` u WHERE u.`UserID` = _CoachUserID;
    SELECT 'profile' AS _set, p.`CoachProfileID`, p.`Level`, p.`InRegister`, p.`RegisterNumber`, p.`Pedagogical`, p.`MentorName`, p.`MentorLevel`,
        p.`LicenceNumber`, DATE_FORMAT(p.`LicenceValidUntil`, '%Y-%m-%d') AS `LicenceValidUntil`, p.`TrainingHours`,
        DATE_FORMAT(p.`TrainingFrom`, '%Y-%m-%d') AS `TrainingFrom`, p.`HasContract`, DATE_FORMAT(p.`ContractFrom`, '%Y-%m-%d') AS `ContractFrom`,
        DATE_FORMAT(p.`BirthDate`, '%Y-%m-%d') AS `BirthDate`, IF(p.`BirthDate` IS NOT NULL AND p.`BirthDate` > mytoday - INTERVAL 18 YEAR, 1, 0) AS `Under18`,
        IF(p.`LicenceValidUntil` IS NULL, NULL, DATEDIFF(p.`LicenceValidUntil`, mytoday)) AS `LicenceDaysLeft`,
        p.`UpdatedAt`, p.`UpdatedByName`
        FROM `CoachProfiles` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = _CoachUserID;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, t.`Minors`, t.`Under16`, r.`Role`, gc.`Kind`
        FROM `GroupCoaches` gc
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID AND r.`UserID` = _CoachUserID AND r.`Active` = 1
        INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = gc.`GroupID`
        INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID`
        ORDER BY g.`Name`;
    SELECT 'warnings' AS _set, w.`Kind`, w.`GroupID`, g.`Name` AS `GroupName`, w.`DaysLeft`, w.`Unknown`
        FROM `tmpCoachWarnings` w LEFT JOIN `ClubGroups` g ON g.`GroupID` = w.`GroupID`
        WHERE w.`UserID` = _CoachUserID
        ORDER BY FIELD(w.`Kind`, 'noCheck', 'level1Alone', 'notInRegister', 'licence'), g.`Name`;
    SELECT 'proposals' AS _set, x.`ProposalID`, x.`Changes`, x.`Status`, x.`CreatedAt`, x.`DecidedAt`, x.`DecidedByName`, x.`Reason`
        FROM `CoachProposals` x WHERE x.`ClubID` = _ClubID AND x.`UserID` = _CoachUserID
        ORDER BY x.`Status` = 'open' DESC, x.`ProposalID` DESC LIMIT 5;
    SELECT 'my' AS _set, IF(_CallerUserID = _CoachUserID, 1, 0) AS `Self`, IFNULL(_IsBoard, 0) AS `IsBoard`,
        IF(IFNULL(_IsBoard, 0) = 1 AND IFNULL(_CanWrite, 0) = 1, 1, 0) AS `CanWrite`,
        IF(_CallerUserID = _CoachUserID AND myrole = 1 AND IFNULL(_CanWrite, 0) = 1, 1, 0) AS `CanPropose`;
END $$

DELIMITER ;
