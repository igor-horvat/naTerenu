USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubAnnouncementWithdraw`;
DELIMITER $$
CREATE PROCEDURE `ClubAnnouncementWithdraw`(
    IN _UserID         INT UNSIGNED,
    IN _AnnouncementID INT UNSIGNED,
    IN _Reason         VARCHAR(200)   -- optional
)
MyProc:BEGIN
    -- WITHDRAW (PLAN §4.10 step 4; task 19): its author or the president / secretary (117857, a 403); ClubWriteCheck. It says
    -- so from then on ("povučeno", who, when, why) -- its recipients no longer get the text or the files; nothing is deleted.
    -- The mails still queued are dropped; the recipients' unread alerts about it are marked read (it no longer waits on Home).
    -- Twice = once (Already 1). Sets: announcement { AnnouncementID, ClubID, WithdrawnAt, Already }, watchers [{ UserID }].
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrec, myauth, myboard, mywd TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubAnnouncementWithdraw: ', IFNULL(@myerr, '')), 100));
        SELECT 117869 AS exit_code;
    END;
    CALL `ClubAnnouncementAccess`(_UserID, _AnnouncementID, myclub, myrec, myauth, myboard, mywd);
    IF myclub = 0 OR (myrec + myauth + myboard) = 0 THEN
        SELECT 117856 AS exit_code; LEAVE MyProc;
    END IF;
    IF (myauth + myboard) = 0 THEN
        SELECT 117857 AS exit_code; LEAVE MyProc;
    END IF;
    IF mywd = 0 THEN
        CALL `ClubWriteCheck`(myclub, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
        START TRANSACTION;
        UPDATE `ClubAnnouncements`
            SET `WithdrawnAt` = NOW(), `WithdrawnByUserID` = _UserID, `WithdrawnByName` = IFNULL(myname, ''), `WithdrawReason` = LEFT(TRIM(IFNULL(_Reason, '')), 200)
            WHERE `AnnouncementID` = _AnnouncementID AND `WithdrawnAt` IS NULL;
        UPDATE `ClubAnnouncementRecipients` SET `MailState` = 'dropped', `MailClaimedAt` = NULL
            WHERE `AnnouncementID` = _AnnouncementID AND `MailState` = 'queued';
        UPDATE `Notifications` n INNER JOIN `ClubAnnouncementRecipients` r ON r.`AnnouncementID` = _AnnouncementID AND r.`UserID` = n.`UserID`
            SET n.`IsRead` = 1
            WHERE n.`Type` IN ('announcement', 'announcement_corrected') AND n.`RefID` = _AnnouncementID AND n.`IsRead` = 0;
        COMMIT;
    END IF;
    SELECT 'announcement' AS _set, a.`AnnouncementID`, a.`ClubID`, a.`WithdrawnAt`, mywd AS `Already`
        FROM `ClubAnnouncements` a WHERE a.`AnnouncementID` = _AnnouncementID;
    SELECT 'watchers' AS _set, r.`UserID` FROM `ClubAnnouncementRecipients` r
        WHERE r.`AnnouncementID` = _AnnouncementID AND r.`UserID` IS NOT NULL AND mywd = 0;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
