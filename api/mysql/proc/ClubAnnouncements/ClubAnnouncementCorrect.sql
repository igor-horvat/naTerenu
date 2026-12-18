USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementCorrect`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementCorrect`(
    IN _UserID         INT UNSIGNED,
    IN _AnnouncementID INT UNSIGNED,
    IN _Title          VARCHAR(120),
    IN _Body           TEXT
)
MyProc:BEGIN
    -- A CORRECTION, NEVER SILENT (PLAN §4.10 step 4; task 19): its author or the president / secretary (117857, a 403); not a
    -- withdrawn one (117858); ClubWriteCheck. The text before goes into ClubAnnouncementEdits (append-only), CorrectedAt is
    -- set ("ispravljeno" with the time, shown to everyone who reads it). Nothing changed = nothing written (Changed 0).
    -- WHO HAD ALREADY OPENED IT gets the alert `announcement_corrected` ('NK Primjer: Ispravljeno: <title>' in their
    -- language; pushed by their switch) -- the others will read the corrected text when they open it. No mail goes again.
    -- Sets: announcement { AnnouncementID, ClubID, CorrectedAt, Changed }, alerts [{ …, Push }], watchers [{ UserID }] (every
    -- recipient with an account: their lists read again).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrec, myauth, myboard, mywd TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mychanged TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubAnnouncementCorrect: ', IFNULL(@myerr, '')), 100));
        SELECT 117869 AS exit_code;
    END;
    CALL `ClubAnnouncementAccess`(_UserID, _AnnouncementID, myclub, myrec, myauth, myboard, mywd);
    IF myclub = 0 OR (myrec + myauth + myboard) = 0 THEN
        SELECT 117856 AS exit_code; LEAVE MyProc;
    END IF;
    IF (myauth + myboard) = 0 THEN
        SELECT 117857 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywd = 1 THEN
        SELECT 117858 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mychanged = IF(EXISTS (SELECT 1 FROM `ClubAnnouncements` a WHERE a.`AnnouncementID` = _AnnouncementID
                                   AND (BINARY a.`Title` <> BINARY TRIM(_Title) OR BINARY a.`Body` <> BINARY _Body)), 1, 0);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    IF mychanged = 1 THEN
        START TRANSACTION;
        INSERT INTO `ClubAnnouncementEdits` (`AnnouncementID`, `OldTitle`, `OldBody`, `ByUserID`, `ByName`)
            SELECT a.`AnnouncementID`, a.`Title`, a.`Body`, _UserID, IFNULL(myname, '') FROM `ClubAnnouncements` a WHERE a.`AnnouncementID` = _AnnouncementID;
        UPDATE `ClubAnnouncements` SET `Title` = TRIM(_Title), `Body` = _Body, `CorrectedAt` = NOW(), `CorrectedByUserID` = _UserID
            WHERE `AnnouncementID` = _AnnouncementID;
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT r.`UserID`, _UserID, 'announcement_corrected', _AnnouncementID,
                   LEFT(CONCAT(IFNULL(myclubname, ''), ': ', IF(u.`LangID` = 5, 'Ispravljeno', 'Corrected'), ': ', TRIM(_Title)), 255)
            FROM `ClubAnnouncementRecipients` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL
            WHERE r.`AnnouncementID` = _AnnouncementID AND r.`SeenAt` IS NOT NULL AND r.`UserID` <> _UserID;
        COMMIT;
    END IF;
    SELECT 'announcement' AS _set, a.`AnnouncementID`, a.`ClubID`, a.`CorrectedAt`, mychanged AS `Changed`
        FROM `ClubAnnouncements` a WHERE a.`AnnouncementID` = _AnnouncementID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`, r.`Push`
        FROM `Notifications` n
        INNER JOIN `ClubAnnouncementRecipients` r ON r.`AnnouncementID` = _AnnouncementID AND r.`UserID` = n.`UserID`
        WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'announcement_corrected' AND n.`RefID` = _AnnouncementID;
    SELECT 'watchers' AS _set, r.`UserID` FROM `ClubAnnouncementRecipients` r
        WHERE r.`AnnouncementID` = _AnnouncementID AND r.`UserID` IS NOT NULL AND mychanged = 1;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
