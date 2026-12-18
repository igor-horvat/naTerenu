USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementSeenSet`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementSeenSet`(
    IN _UserID         INT UNSIGNED,
    IN _AnnouncementID INT UNSIGNED
)
MyProc:BEGIN
    -- "SEEN BY" (PLAN §4.10 step 3; task 19): the app OPENED it. Only a RECIPIENT counts (its author and the board read
    -- without counting: Counted 0); the first open is kept (SeenAt never moves). The caller's alerts about it are marked read
    -- (the API puts them on the socket). Not a club write: it passes in any status. Codes: 117856.
    -- Sets: seen { AnnouncementID, Counted, SeenAt, First }, alertsRead [{ NotificationID }].
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrec, myauth, myboard, mywd, myfirst TINYINT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpAnnAlertsRead`;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubAnnouncementSeenSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117869 AS exit_code;
    END;
    CALL `ClubAnnouncementAccess`(_UserID, _AnnouncementID, myclub, myrec, myauth, myboard, mywd);
    IF myclub = 0 OR (myrec + myauth + myboard) = 0 THEN
        SELECT 117856 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnAlertsRead`;
    CREATE TEMPORARY TABLE `tmpAnnAlertsRead` (`NotificationID` int(11) UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    START TRANSACTION;
    IF myrec = 1 THEN
        SET myfirst = IF(EXISTS (SELECT 1 FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = _AnnouncementID
                                     AND r.`UserID` = _UserID AND r.`SeenAt` IS NULL), 1, 0);
        UPDATE `ClubAnnouncementRecipients` SET `SeenAt` = NOW()
            WHERE `AnnouncementID` = _AnnouncementID AND `UserID` = _UserID AND `SeenAt` IS NULL;
    END IF;
    INSERT INTO `tmpAnnAlertsRead` (`NotificationID`)
        SELECT n.`NotificationID` FROM `Notifications` n
        WHERE n.`UserID` = _UserID AND n.`Type` IN ('announcement', 'announcement_corrected') AND n.`RefID` = _AnnouncementID AND n.`IsRead` = 0;
    UPDATE `Notifications` n INNER JOIN `tmpAnnAlertsRead` t ON t.`NotificationID` = n.`NotificationID` SET n.`IsRead` = 1;
    COMMIT;
    SELECT 'seen' AS _set, _AnnouncementID AS `AnnouncementID`, myclub AS `ClubID`, myrec AS `Counted`, myfirst AS `First`,
           (SELECT r.`SeenAt` FROM `ClubAnnouncementRecipients` r WHERE r.`AnnouncementID` = _AnnouncementID AND r.`UserID` = _UserID) AS `SeenAt`,
           (SELECT a.`AuthorUserID` FROM `ClubAnnouncements` a WHERE a.`AnnouncementID` = _AnnouncementID) AS `AuthorUserID`;
    SELECT 'alertsRead' AS _set, t.`NotificationID` FROM `tmpAnnAlertsRead` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpAnnAlertsRead`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
