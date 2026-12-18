USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubRequestRefuse`;
DELIMITER $$
CREATE PROCEDURE `AdminClubRequestRefuse`(
    IN _AdminUserID INT UNSIGNED,
    IN _RequestID   INT UNSIGNED,
    IN _Reason      VARCHAR(500)       -- what the asker reads; required (the DTO)
)
MyProc:BEGIN
    -- OUR ADMIN REFUSES A CLUB REQUEST with a reason (PLAN §3.1 step 3; audited by the API,
    -- 'club-request.refuse'). The request keeps what was typed and the reason; the club's row
    -- -- still 'requested', with nobody in it -- is DELETED, with any draft contract record, so
    -- the same OIB may ask again. The asker gets an alert.
    -- Codes: 115203 | 117023 no such open request | 117006 no reason | 117010 rolled back.
    -- Sets: result { RequestID, UserID, ClubName, AskerEmail, LangID }, files (S3Key: the
    --       deleted contract PDFs, for the API to remove), alerts (0..1).
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myclub INT UNSIGNED DEFAULT NULL;
    DECLARE myuser INT UNSIGNED DEFAULT NULL;
    DECLARE myfound INT UNSIGNED DEFAULT NULL;
    DECLARE mynotif INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminClubRequestRefuse: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT `Role` INTO mysysrole FROM `Users`
        WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT q.`RequestID`, q.`ClubID`, q.`UserID` INTO myfound, myclub, myuser
        FROM `ClubRequests` q WHERE q.`RequestID` = _RequestID AND q.`Status` = 'open' LIMIT 1;
    IF myfound IS NULL THEN
        SELECT 117023 AS exit_code; LEAVE MyProc;
    END IF;
    IF TRIM(IFNULL(_Reason, '')) = '' THEN
        SELECT 117006 AS exit_code; LEAVE MyProc;
    END IF;
    -- The PDFs of the contract rows that go with the club: listed BEFORE the delete, removed
    -- from the store by the API after it (a rollback answers 117010 and the API removes nothing).
    SELECT 'files' AS _set, k.`FileS3Key` AS `S3Key`
        FROM `ClubContracts` k INNER JOIN `Clubs` c ON c.`ClubID` = k.`ClubID` AND c.`Status` = 'requested'
        WHERE myclub IS NOT NULL AND k.`ClubID` = myclub AND k.`FileS3Key` IS NOT NULL;
    START TRANSACTION;
    UPDATE `ClubRequests` SET `Status` = 'refused', `RefuseReason` = LEFT(TRIM(_Reason), 500),
            `DecidedByUserID` = _AdminUserID, `DecidedAt` = NOW()
        WHERE `RequestID` = _RequestID;
    -- Only a club nobody was ever let into: the foreign keys take its contract rows along and
    -- set the request's ClubID to NULL.
    DELETE FROM `Clubs` WHERE myclub IS NOT NULL AND `ClubID` = myclub AND `Status` = 'requested';
    IF myuser IS NOT NULL THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT myuser, _AdminUserID, 'club_request_refused', _RequestID, LEFT(q.`ShortName`, 255)
            FROM `ClubRequests` q WHERE q.`RequestID` = _RequestID;
        SET mynotif = LAST_INSERT_ID();
    END IF;
    COMMIT;
    SELECT 'result' AS _set, q.`RequestID`, q.`UserID`, q.`ShortName` AS `ClubName`, IFNULL(u.`Email`, '') AS `AskerEmail`,
        IFNULL(u.`LangID`, 5) AS `LangID`
        FROM `ClubRequests` q LEFT JOIN `Users` u ON u.`UserID` = q.`UserID`
        WHERE q.`RequestID` = _RequestID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE mynotif > 0 AND n.`NotificationID` = mynotif;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
