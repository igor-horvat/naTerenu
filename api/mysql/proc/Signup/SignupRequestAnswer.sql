USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SignupRequestAnswer`;
DELIMITER $$
CREATE PROCEDURE `SignupRequestAnswer`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED,
    IN _Answer    VARCHAR(500)
)
MyProc:BEGIN
    -- THE SENDER ANSWERS THE CLUB'S QUESTION about their open request (PLAN §3.3 step 4; task 11).
    -- The president and the secretaries get the alert signup_request again.
    -- Codes: 117572 no such open request of yours | 117581 nothing was asked | 117576 no text.
    -- Sets: request { RequestID, ClubID }, alerts.
    DECLARE myclub, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myquestion VARCHAR(500) DEFAULT '';
    SELECT r.`ClubID`, r.`Question` INTO myclub, myquestion FROM `SignupRequests` r
        WHERE r.`RequestID` = _RequestID AND r.`ByUserID` = _UserID AND r.`Status` = 'open' LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117572 AS exit_code; LEAVE MyProc;
    END IF;
    IF myquestion = '' THEN
        SELECT 117581 AS exit_code; LEAVE MyProc;
    END IF;
    IF TRIM(IFNULL(_Answer, '')) = '' THEN
        SELECT 117576 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    UPDATE `SignupRequests` SET `Answer` = LEFT(TRIM(_Answer), 500), `AnswerAt` = NOW() WHERE `RequestID` = _RequestID;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT cr.`UserID`, _UserID, 'signup_request', myclub, LEFT(TRIM(CONCAT(r.`Name`, ' ', r.`Surname`)), 255)
        FROM `ClubRoles` cr INNER JOIN `SignupRequests` r ON r.`RequestID` = _RequestID
        WHERE cr.`ClubID` = myclub AND cr.`Active` = 1 AND cr.`Role` IN ('president', 'secretary') AND cr.`UserID` <> _UserID;
    SELECT 'request' AS _set, _RequestID AS `RequestID`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'signup_request' AND n.`RefID` = myclub AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
