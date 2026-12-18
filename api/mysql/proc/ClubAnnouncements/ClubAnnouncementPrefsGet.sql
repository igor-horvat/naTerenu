USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementPrefsGet`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementPrefsGet`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- ☰ → POSTAVKE → OBAVIJESTI KLUBOVA (task 19): my switches for each club whose announcements can reach me -- a club role,
    -- my own member record, a member record of a child I am tied to (as a guardian or a helper), or one I already got an
    -- announcement from; a club in requested or closed is not listed. No row = both on.
    -- Sets: prefs [{ ClubID, ClubName, PushOn, EmailOn, HasEmail }] -- HasEmail 0 = the account has no address (mail cannot go).
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnPrefClubs`;
    CREATE TEMPORARY TABLE `tmpAnnPrefClubs` (`ClubID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpAnnPrefClubs` (`ClubID`)
        SELECT r.`ClubID` FROM `ClubRoles` r WHERE r.`UserID` = _UserID AND r.`Active` = 1;
    INSERT IGNORE INTO `tmpAnnPrefClubs` (`ClubID`)
        SELECT m.`ClubID` FROM `Persons` p INNER JOIN `ClubMembers` m ON m.`PersonID` = p.`PersonID`
        WHERE p.`UserID` = _UserID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    INSERT IGNORE INTO `tmpAnnPrefClubs` (`ClubID`)
        SELECT m.`ClubID` FROM `Guardians` g INNER JOIN `ClubMembers` m ON m.`PersonID` = g.`ChildPersonID`
        WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE());
    INSERT IGNORE INTO `tmpAnnPrefClubs` (`ClubID`)
        SELECT a.`ClubID` FROM `ClubAnnouncementRecipients` r INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        WHERE r.`UserID` = _UserID;
    SELECT 'prefs' AS _set, c.`ClubID`, c.`ShortName` AS `ClubName`, IFNULL(p.`PushOn`, 1) AS `PushOn`, IFNULL(p.`EmailOn`, 1) AS `EmailOn`,
           IF(TRIM(IFNULL((SELECT u.`Email` FROM `Users` u WHERE u.`UserID` = _UserID), '')) = '', 0, 1) AS `HasEmail`
        FROM `tmpAnnPrefClubs` t
        INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID` AND c.`Status` NOT IN ('requested', 'closed')
        LEFT JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = _UserID AND p.`ClubID` = c.`ClubID`
        ORDER BY c.`ShortName`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnPrefClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
