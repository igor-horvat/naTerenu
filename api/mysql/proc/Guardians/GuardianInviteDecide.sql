USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianInviteDecide`;
DELIMITER $$
CREATE PROCEDURE `GuardianInviteDecide`(
    IN _UserID   INT UNSIGNED,
    IN _InviteID INT UNSIGNED,
    IN _Accept   TINYINT UNSIGNED     -- 1 = confirm, 0 = decline
)
MyProc:BEGIN
    -- "An existing account gets an alert and confirms" (PLAN §3.2 step 1 / 4): the invited
    -- account answers by the invitation's id, signed in. ONLY THE ACCOUNT WHOSE VERIFIED E-MAIL
    -- IS THE INVITATION'S ADDRESS: anybody else gets "not found" (117101), so an id tells
    -- nothing. Declining spends it too (the sender sees it gone and may invite again).
    -- Codes: 117101 | 117104 your e-mail is not verified | GuardianInviteAttach's | 117310.
    -- Sets: result { InviteID, Kind, Accepted, Attached }, alerts (guardian_added rows).
    DECLARE myemail VARCHAR(100) DEFAULT NULL;
    DECLARE myactivity TINYINT DEFAULT 0;
    DECLARE myinvite INT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(12) DEFAULT '';
    DECLARE myattached INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('GuardianInviteDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117310 AS exit_code;
    END;
    SELECT LOWER(`Email`), `Activity` INTO myemail, myactivity FROM `Users`
        WHERE `UserID` = _UserID AND `DeletedAt` IS NULL LIMIT 1;
    IF myemail IS NULL OR IFNULL(myactivity, 0) <> 1 THEN
        SELECT 117104 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n WHERE n.`UserID` = _UserID;
    START TRANSACTION;
    SELECT gi.`InviteID`, gi.`Kind` INTO myinvite, mykind FROM `GuardianInvites` gi
        WHERE gi.`InviteID` = _InviteID AND gi.`Email` = myemail AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW()
        LIMIT 1 FOR UPDATE;
    IF IFNULL(myinvite, 0) = 0 THEN
        ROLLBACK;
        SELECT 117101 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Accept, 0) = 1 THEN
        CALL `GuardianInviteAttach`(myinvite, _UserID, myattached, mycode);
        IF mycode <> 0 THEN
            ROLLBACK;
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        UPDATE `GuardianInvites` SET `Status` = 'declined', `AcceptedByUserID` = _UserID, `AcceptedAt` = NOW()
            WHERE `InviteID` = myinvite;
    END IF;
    COMMIT;
    SELECT 'result' AS _set, myinvite AS `InviteID`, mykind AS `Kind`, IF(IFNULL(_Accept, 0) = 1, 1, 0) AS `Accepted`, myattached AS `Attached`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`UserID` = _UserID AND n.`NotificationID` > mylastnotif AND n.`Type` = 'guardian_added';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
