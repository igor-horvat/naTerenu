USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MedicalMine`;
DELIMITER $$
CREATE PROCEDURE `MedicalMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- sensitive-exempt: own records and own children only (MemberAccessCheck's own / full), which PLAN §5.8 does not log
    -- MY PEOPLE'S MEDICAL STATUS (PLAN §2.3 "Početna: warnings (a medical certificate runs out)"; task 20): for every
    -- member record that is the caller's own or a child they are a FULL guardian of (a helper: none), in a club that is
    -- active, paused or closed, who has not left -- the status and the dates. Set: members [{ MemberID, ClubID, ClubName,
    -- PersonID, Name, Surname, Status, Icon, FitUntil, DueBy, DaysLeft, Unconfirmed }].
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `MedicalMembersReset`();
    INSERT IGNORE INTO `tmpMedMembers` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE (m.`LeftDate` IS NULL OR m.`LeftDate` > mytoday)
          AND (p.`UserID` = _UserID OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID
                                                  AND g.`EndedAt` IS NULL AND g.`Level` = 'full'));
    CALL `MedicalStatusFill`(0, mytoday);
    SELECT 'members' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, m.`PersonID`, m.`Name`, m.`Surname`,
        t.`Status`, t.`Icon`, t.`FitUntil`, t.`DueBy`, t.`DaysLeft`, t.`Unconfirmed`
        FROM `tmpMedStatus` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID` INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
        ORDER BY m.`Name`, m.`Surname`, c.`ShortName`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
