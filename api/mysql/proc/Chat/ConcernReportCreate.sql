USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConcernReportCreate`;
DELIMITER $$
CREATE PROCEDURE `ConcernReportCreate`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _BodyEnc TEXT            -- the text, ENCRYPTED by the API ('concern:<ClubID>'; it checked 10..4000 characters)
)
MyProc:BEGIN
    -- RULE 10: "PRIJAVI ZABRINUTOST" (PLAN §4.9; task 18) -- a concern that is not about one message, from ☰. Anybody with
    -- STANDING in the club's chat (ChatStandingGet: a club role, their own record, a full guardian of a member; 117837, a
    -- 403, otherwise -- a helper writes to a guardian, or to the police), in ANY status of the club (a concern is never
    -- blocked). The alert chat_concern goes to the SAFEGUARDING CONTACT (with an active role); with none set, to the
    -- PRESIDENTS. Its text is the club's name, never the concern. Sets: concern { ConcernID, ClubID, ToContact }, alerts.
    DECLARE mys, myb, myq, myp, mym TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycontact, myconcern, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mycontactok TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname, myclubname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ConcernReportCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117840 AS exit_code;
    END;
    CALL `ChatStandingGet`(_ClubID, _UserID, mys, myb, myq, myp, mym);
    IF (mys + myq + myp) = 0 THEN
        SELECT 117837 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_BodyEnc, '') = '' THEN
        SELECT 117836 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`ShortName`, IFNULL(c.`SafeguardingUserID`, 0) INTO myclubname, mycontact FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    SET mycontactok = IF(EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = mycontact AND r.`Active` = 1), 1, 0);
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    INSERT INTO `ConcernReports` (`ClubID`, `ByUserID`, `ByName`, `BodyEnc`) VALUES (_ClubID, _UserID, IFNULL(myname, ''), _BodyEnc);
    SET myconcern = LAST_INSERT_ID();
    IF mycontactok = 1 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT mycontact, _UserID, 'chat_concern', myconcern, LEFT(IFNULL(myclubname, ''), 255) FROM DUAL WHERE mycontact <> _UserID;
    ELSE
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT r.`UserID`, _UserID, 'chat_concern', myconcern, LEFT(IFNULL(myclubname, ''), 255)
            FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` = 'president' AND r.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'concern' AS _set, myconcern AS `ConcernID`, _ClubID AS `ClubID`, mycontactok AS `ToContact`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'chat_concern' AND n.`RefID` = myconcern;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
