USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerTellFill`;
DELIMITER $$
CREATE PROCEDURE `VolunteerTellFill`(
    IN _VolunteerID INT UNSIGNED
)
MyProc:BEGIN
    -- WHOM AN ALERT ABOUT A VOLUNTEER REACHES (task 83): ADDS to tmpVolTell (UserID, LangID) -- the caller makes it -- the volunteer's
    -- own account (Kind adult; a member's own account) and, for a member under 18 (no birth date = a minor), the member's FULL guardians,
    -- never a helper. A person from outside reaches nobody. Erased and inactive accounts are left out. Internal; selects nothing.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    INSERT IGNORE INTO `tmpVolTell` (`UserID`, `LangID`)
        SELECT u.`UserID`, u.`LangID` FROM `Volunteers` v
        INNER JOIN `Users` u ON u.`UserID` = v.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE v.`VolunteerID` = _VolunteerID AND v.`Kind` = 'adult';
    INSERT IGNORE INTO `tmpVolTell` (`UserID`, `LangID`)
        SELECT u.`UserID`, u.`LangID` FROM `Volunteers` v
        INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        INNER JOIN `Users` u ON u.`UserID` = p.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE v.`VolunteerID` = _VolunteerID AND v.`Kind` = 'member';
    INSERT IGNORE INTO `tmpVolTell` (`UserID`, `LangID`)
        SELECT u.`UserID`, u.`LangID` FROM `Volunteers` v
        INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
        INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE v.`VolunteerID` = _VolunteerID AND v.`Kind` = 'member'
          AND (IFNULL(m.`BirthDate`, v.`BirthDate`) IS NULL OR IFNULL(m.`BirthDate`, v.`BirthDate`) > mytoday - INTERVAL 18 YEAR);
END $$

DELIMITER ;
