USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberRequestCreate`;
DELIMITER $$
CREATE PROCEDURE `MemberRequestCreate`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Kind     VARCHAR(12),       -- correction | leave
    IN _Field    VARCHAR(20),       -- correction: Name | Surname | Oib | BirthDate
    IN _NewValue VARCHAR(255),      -- correction: the value asked for (the Oib: the API's CIPHERTEXT)
    IN _NewHash  CHAR(64),          -- correction of the Oib: its keyed hash; else NULL
    IN _Note     VARCHAR(500)
)
MyProc:BEGIN
    -- A GUARDIAN ASKS THE SECRETARY (PLAN §4.1 steps 5 and 6; task 10): a guardian (MemberAccessCheck
    -- 'full') or the member themself ('own'); a helper cannot.
    --   correction  "the statutory fields are the club's record: the guardian sends a correction,
    --               the secretary accepts it" -- one row per field; a newer one for the same field
    --               replaces the open one. Nothing in the record changes here.
    --   leave       "leave a club is a request to the secretary: the end date is the club's to
    --               set". One open at a time (a second one only changes the note).
    -- The president and the secretaries get the alert member_request. A club that is not active
    -- takes none (117501: parents see nothing of it).
    -- Codes: 117501 | 117302 | 117541 left | 117552 a bad field or value | 117003 | 117004 | 117010.
    -- Sets: request { RequestID, MemberID, ClubID, Kind, Field }, alerts.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub, myrequest, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myvalue VARCHAR(255) DEFAULT TRIM(IFNULL(_NewValue, ''));
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('MemberRequestCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
    IF mylevel = '' OR NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = myclub AND c.`Status` IN ('active', 'paused')) THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'helper' THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT m.`LeftDate` INTO myleft FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF myleft IS NOT NULL THEN
        SELECT 117541 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') = 'correction' THEN
        IF IFNULL(_Field, '') NOT IN ('Name', 'Surname', 'Oib', 'BirthDate')
           OR (_Field = 'Name' AND (myvalue = '' OR CHAR_LENGTH(myvalue) > 50))
           OR (_Field = 'Surname' AND CHAR_LENGTH(myvalue) > 50)
           OR (_Field = 'Oib' AND (myvalue = '' OR IFNULL(_NewHash, '') NOT REGEXP '^[0-9a-f]{64}$'))
           OR (_Field = 'BirthDate' AND (myvalue NOT REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR STR_TO_DATE(myvalue, '%Y-%m-%d') IS NULL
                                         OR STR_TO_DATE(myvalue, '%Y-%m-%d') > CURDATE())) THEN
            SELECT 117552 AS exit_code; LEAVE MyProc;
        END IF;
    ELSEIF IFNULL(_Kind, '') <> 'leave' THEN
        SELECT 117552 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    IF _Kind = 'leave' THEN
        SELECT r.`RequestID` INTO myrequest FROM `MemberRequests` r
            WHERE r.`MemberID` = _MemberID AND r.`Kind` = 'leave' AND r.`Status` = 'open' LIMIT 1 FOR UPDATE;
    ELSE
        UPDATE `MemberRequests` SET `Status` = 'withdrawn', `DecidedAt` = NOW()
            WHERE `MemberID` = _MemberID AND `Kind` = 'correction' AND `Field` = _Field AND `Status` = 'open';
    END IF;
    IF IFNULL(myrequest, 0) > 0 THEN
        UPDATE `MemberRequests` SET `Note` = LEFT(TRIM(IFNULL(_Note, '')), 500) WHERE `RequestID` = myrequest;
    ELSE
        INSERT INTO `MemberRequests` (`MemberID`, `ClubID`, `Kind`, `Field`, `NewValue`, `NewHash`, `Note`, `ByUserID`, `ByName`)
            VALUES (_MemberID, myclub, _Kind, IF(_Kind = 'leave', '', _Field), IF(_Kind = 'leave', NULL, myvalue),
                    IF(_Kind = 'correction' AND _Field = 'Oib', _NewHash, NULL), LEFT(TRIM(IFNULL(_Note, '')), 500), _UserID, mybyname);
        SET myrequest = LAST_INSERT_ID();
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT r.`UserID`, _UserID, 'member_request', myclub, LEFT(TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)), 255)
            FROM `ClubRoles` r INNER JOIN `ClubMembers` m ON m.`MemberID` = _MemberID
            WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('president', 'secretary') AND r.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'request' AS _set, myrequest AS `RequestID`, _MemberID AS `MemberID`, myclub AS `ClubID`, _Kind AS `Kind`, IF(_Kind = 'leave', '', _Field) AS `Field`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'member_request' AND n.`RefID` = myclub AND n.`FromUserID` = _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
