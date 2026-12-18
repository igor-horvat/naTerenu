USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementsMine`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementsMine`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED       -- 0 = every club ("Moje" mode); a club = "Klub" mode's Poruke
)
MyProc:BEGIN
    -- MY ANNOUNCEMENTS (Poruke, Početna; task 19): what reached ME (a ClubAnnouncementRecipients row of mine) and what I WROTE,
    -- newest first, at most 200. A withdrawn one keeps its row with its title, says "povučeno", and carries no text for a
    -- recipient. Via = the members through whom it reached me (Početna filters by its PersonIDs). Nobody's contact.
    -- Sets: announcements [{ AnnouncementID, ClubID, ClubName, Title, Excerpt, IsImportant, AuthorName, AuthorRole, SentAt,
    --       CorrectedAt, WithdrawnAt, Files, IsMine, IsRecipient, SeenAt, Kinds, Via, Recipients, Seen }],
    --       unread { Unread, Important } (not seen, not withdrawn, received).
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnMine`;
    CREATE TEMPORARY TABLE `tmpAnnMine` (`AnnouncementID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    -- task 26: what reached them from a CLOSED club is gone with the club (PLAN §3.1 "parents ... lose that club"), unless they
    -- still hold a role there (its board keeps reading a closed club)
    INSERT IGNORE INTO `tmpAnnMine` (`AnnouncementID`)
        SELECT r.`AnnouncementID` FROM `ClubAnnouncementRecipients` r
        INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        INNER JOIN `Clubs` cl ON cl.`ClubID` = a.`ClubID`
        WHERE r.`UserID` = _UserID AND (IFNULL(_ClubID, 0) = 0 OR a.`ClubID` = _ClubID)
          AND (cl.`Status` <> 'closed' OR EXISTS (SELECT 1 FROM `ClubRoles` cr0 WHERE cr0.`ClubID` = a.`ClubID` AND cr0.`UserID` = _UserID AND cr0.`Active` = 1));
    INSERT IGNORE INTO `tmpAnnMine` (`AnnouncementID`)
        SELECT a.`AnnouncementID` FROM `ClubAnnouncements` a
        WHERE a.`AuthorUserID` = _UserID AND (IFNULL(_ClubID, 0) = 0 OR a.`ClubID` = _ClubID);
    SELECT 'announcements' AS _set, a.`AnnouncementID`, a.`ClubID`, c.`ShortName` AS `ClubName`, a.`Title`,
           IF(a.`WithdrawnAt` IS NOT NULL AND IFNULL(a.`AuthorUserID`, 0) <> _UserID, '', LEFT(a.`Body`, 200)) AS `Excerpt`,
           a.`IsImportant`, a.`AuthorName`, a.`AuthorRole`, a.`SentAt`, a.`CorrectedAt`, a.`WithdrawnAt`,
           (SELECT COUNT(*) FROM `ClubAnnouncementFiles` f WHERE f.`AnnouncementID` = a.`AnnouncementID`) AS `Files`,
           IF(IFNULL(a.`AuthorUserID`, 0) = _UserID, 1, 0) AS `IsMine`, IF(r.`RecipientID` IS NULL, 0, 1) AS `IsRecipient`,
           r.`SeenAt`, IFNULL(r.`Kinds`, '') AS `Kinds`, r.`Via`,
           IF(IFNULL(a.`AuthorUserID`, 0) = _UserID, a.`RecipientCount`, NULL) AS `Recipients`,
           IF(IFNULL(a.`AuthorUserID`, 0) = _UserID,
              (SELECT COUNT(*) FROM `ClubAnnouncementRecipients` s WHERE s.`AnnouncementID` = a.`AnnouncementID` AND s.`SeenAt` IS NOT NULL), NULL) AS `Seen`
        FROM `tmpAnnMine` t
        INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = t.`AnnouncementID`
        INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
        LEFT JOIN `ClubAnnouncementRecipients` r ON r.`AnnouncementID` = a.`AnnouncementID` AND r.`UserID` = _UserID
        ORDER BY a.`SentAt` DESC, a.`AnnouncementID` DESC
        LIMIT 200;
    SELECT 'unread' AS _set, COUNT(*) AS `Unread`, CAST(IFNULL(SUM(a.`IsImportant` = 1), 0) AS UNSIGNED) AS `Important`
        FROM `ClubAnnouncementRecipients` r
        INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        INNER JOIN `Clubs` cl ON cl.`ClubID` = a.`ClubID`
        WHERE r.`UserID` = _UserID AND r.`SeenAt` IS NULL AND a.`WithdrawnAt` IS NULL AND (IFNULL(_ClubID, 0) = 0 OR a.`ClubID` = _ClubID)
          AND (cl.`Status` <> 'closed' OR EXISTS (SELECT 1 FROM `ClubRoles` cr0 WHERE cr0.`ClubID` = a.`ClubID` AND cr0.`UserID` = _UserID AND cr0.`Active` = 1));
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnMine`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
