USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementMailClaim`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementMailClaim`(
    IN _Limit INT UNSIGNED     -- at most this many (the minute job's share)
)
MyProc:BEGIN
    -- THE MINUTE JOB announcement-mails (task 19; iZgrada's NoticeMailClaim): the next queued mails, IMPORTANT FIRST, then the
    -- oldest, marked 'sending'. Re-checked HERE, at sending time: a claim older than 10 minutes goes back to the queue; a
    -- WITHDRAWN announcement's queued mail, and a club's that is no longer active, is dropped; a person who has switched the
    -- club's mail off since is 'off' (unless it is important). The address is read NOW (the account's, or the contact's),
    -- never copied into the queue.
    -- Sets: items [{ RecipientID, AnnouncementID, ClubID, ClubName, Title, Body, IsImportant, AuthorName, AuthorRole, SentAt,
    --       CorrectedAt, Files, FileNames, Email, Name, LangID, HasAccount, Kinds, Via }].
    DECLARE mylimit INT UNSIGNED DEFAULT LEAST(GREATEST(IFNULL(_Limit, 20), 1), 200);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpAnnClaim`;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubAnnouncementMailClaim: ', IFNULL(@myerr, '')), 100));
        SELECT 117869 AS exit_code;
    END;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnClaim`;
    CREATE TEMPORARY TABLE `tmpAnnClaim` (`RecipientID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    START TRANSACTION;
    UPDATE `ClubAnnouncementRecipients` SET `MailState` = 'queued', `MailClaimedAt` = NULL
        WHERE `MailState` = 'sending' AND `MailClaimedAt` < NOW() - INTERVAL 10 MINUTE;
    UPDATE `ClubAnnouncementRecipients` r
        INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
        SET r.`MailState` = 'dropped', r.`MailClaimedAt` = NULL
        WHERE r.`MailState` = 'queued' AND (a.`WithdrawnAt` IS NOT NULL OR c.`Status` <> 'active');
    UPDATE `ClubAnnouncementRecipients` r
        INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        INNER JOIN `ClubAnnouncementPrefs` p ON p.`UserID` = r.`UserID` AND p.`ClubID` = a.`ClubID` AND p.`EmailOn` = 0
        SET r.`MailState` = 'off'
        WHERE r.`MailState` = 'queued' AND a.`IsImportant` = 0;
    INSERT INTO `tmpAnnClaim` (`RecipientID`)
        SELECT r.`RecipientID` FROM `ClubAnnouncementRecipients` r INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        WHERE r.`MailState` = 'queued'
        ORDER BY a.`IsImportant` DESC, r.`RecipientID`
        LIMIT mylimit;
    UPDATE `ClubAnnouncementRecipients` r INNER JOIN `tmpAnnClaim` t ON t.`RecipientID` = r.`RecipientID`
        SET r.`MailState` = 'sending', r.`MailClaimedAt` = NOW();
    COMMIT;
    SELECT 'items' AS _set, r.`RecipientID`, a.`AnnouncementID`, a.`ClubID`, c.`ShortName` AS `ClubName`, a.`Title`, a.`Body`, a.`IsImportant`,
           a.`AuthorName`, a.`AuthorRole`, a.`SentAt`, a.`CorrectedAt`,
           (SELECT COUNT(*) FROM `ClubAnnouncementFiles` f WHERE f.`AnnouncementID` = a.`AnnouncementID`) AS `Files`,
           (SELECT GROUP_CONCAT(f.`FileName` ORDER BY f.`SortOrder` SEPARATOR '\n') FROM `ClubAnnouncementFiles` f WHERE f.`AnnouncementID` = a.`AnnouncementID`) AS `FileNames`,
           IF(r.`UserID` IS NULL, IFNULL(TRIM(mc.`Email`), ''), IF(u.`DeletedAt` IS NULL, IFNULL(TRIM(u.`Email`), ''), '')) AS `Email`,
           IF(r.`UserID` IS NULL, IFNULL(mc.`Name`, ''), TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, '')))) AS `Name`,
           IFNULL(u.`LangID`, 5) AS `LangID`, IF(r.`UserID` IS NULL, 0, 1) AS `HasAccount`, r.`Kinds`, r.`Via`
        FROM `tmpAnnClaim` t
        INNER JOIN `ClubAnnouncementRecipients` r ON r.`RecipientID` = t.`RecipientID`
        INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
        LEFT JOIN `Users` u ON u.`UserID` = r.`UserID`
        LEFT JOIN `MemberContacts` mc ON mc.`ContactID` = r.`ContactID`
        ORDER BY a.`IsImportant` DESC, r.`RecipientID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnClaim`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
