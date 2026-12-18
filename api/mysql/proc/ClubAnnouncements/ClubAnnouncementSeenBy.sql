USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementSeenBy`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementSeenBy`(
    IN _UserID         INT UNSIGNED,
    IN _AnnouncementID INT UNSIGNED
)
MyProc:BEGIN
    -- "SEEN BY" FOR THE SENDER (PLAN §4.10 step 3; task 19): its author, the president or the secretary (117859, a 403;
    -- 117856 for anybody who may not even read it). One row per recipient: who opened it in the app and when; for the others
    -- what the mail did ("poslano e-poštom", switched off, no address, failed). NAMES, KINDS AND THE CHILDREN'S NAMES ONLY --
    -- NEVER an e-mail or a phone (PLAN §4.9 rule 5, §4.0). A contact without an account shows the name the club typed.
    -- Sets: counts { Recipients, Seen, Mailed, MailQueued, MailFailed, MailOff, NoEmail, Contacts, Push },
    --       people [{ RecipientID, Kind account|contact, Name, Kinds, Via, SeenAt, MailState, MailedAt, Push }] -- seen first.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrec, myauth, myboard, mywd TINYINT UNSIGNED DEFAULT 0;
    CALL `ClubAnnouncementAccess`(_UserID, _AnnouncementID, myclub, myrec, myauth, myboard, mywd);
    IF myclub = 0 OR (myrec + myauth + myboard) = 0 THEN
        SELECT 117856 AS exit_code; LEAVE MyProc;
    END IF;
    IF (myauth + myboard) = 0 THEN
        SELECT 117859 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'counts' AS _set, COUNT(*) AS `Recipients`,
           CAST(IFNULL(SUM(r.`SeenAt` IS NOT NULL), 0) AS UNSIGNED) AS `Seen`,
           CAST(IFNULL(SUM(r.`MailState` = 'sent'), 0) AS UNSIGNED) AS `Mailed`,
           CAST(IFNULL(SUM(r.`MailState` IN ('queued', 'sending')), 0) AS UNSIGNED) AS `MailQueued`,
           CAST(IFNULL(SUM(r.`MailState` = 'failed'), 0) AS UNSIGNED) AS `MailFailed`,
           CAST(IFNULL(SUM(r.`MailState` = 'off'), 0) AS UNSIGNED) AS `MailOff`,
           CAST(IFNULL(SUM(r.`MailState` = 'noEmail'), 0) AS UNSIGNED) AS `NoEmail`,
           CAST(IFNULL(SUM(r.`UserID` IS NULL), 0) AS UNSIGNED) AS `Contacts`,
           CAST(IFNULL(SUM(r.`Push` = 1), 0) AS UNSIGNED) AS `Push`
        FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = _AnnouncementID;
    SELECT 'people' AS _set, r.`RecipientID`, IF(r.`UserID` IS NULL, 'contact', 'account') AS `Kind`,
           IF(r.`UserID` IS NULL, IFNULL(NULLIF(TRIM(mc.`Name`), ''), ''), TRIM(CONCAT(IFNULL(u.`Name`, ''), ' ', IFNULL(u.`Surname`, '')))) AS `Name`,
           r.`Kinds`, r.`Via`, r.`SeenAt`, r.`MailState`, r.`MailedAt`, r.`Push`
        FROM `ClubAnnouncementRecipients` r
        LEFT JOIN `Users` u ON u.`UserID` = r.`UserID`
        LEFT JOIN `MemberContacts` mc ON mc.`ContactID` = r.`ContactID`
        WHERE r.`AnnouncementID` = _AnnouncementID
        ORDER BY r.`SeenAt` IS NULL, `Name`, r.`RecipientID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
