USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalVisibleFill`;
DELIMITER $$
CREATE PROCEDURE `MedicalVisibleFill`(
    IN _ClubID INT UNSIGNED,
    IN _Role   VARCHAR(20)          -- MedicalStaffAccess's answer (tmpMedGroups filled for a coach)
)
MyProc:BEGIN
    -- WHICH MEMBERS A STAFF ROLE SEES THE MEDICAL DATA OF (task 20; with MedicalStaffAccess, the one rule): into
    -- tmpMedVisible (MemberID). The president and the secretary: every member of the club who has not left; a coach: the
    -- members with an OPEN stay (MemberGroups.ToDate NULL) in one of tmpMedGroups who have not left; anybody else: none.
    -- Every staff proc of the medical data intersects what it lists with this. Internal: no result set.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DROP TEMPORARY TABLE IF EXISTS `tmpMedVisible`;
    CREATE TEMPORARY TABLE `tmpMedVisible` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    IF _Role IN ('president', 'secretary') THEN
        INSERT INTO `tmpMedVisible` (`MemberID`)
            SELECT m.`MemberID` FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday);
    ELSEIF _Role = 'coach' THEN
        INSERT IGNORE INTO `tmpMedVisible` (`MemberID`)
            SELECT mg.`MemberID` FROM `MemberGroups` mg
            INNER JOIN `tmpMedGroups` t ON t.`GroupID` = mg.`GroupID`
            INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
            WHERE mg.`ToDate` IS NULL;
    END IF;
END $$

DELIMITER ;
