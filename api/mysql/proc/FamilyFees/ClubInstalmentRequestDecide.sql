USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubInstalmentRequestDecide`;
DELIMITER $$
CREATE PROCEDURE `ClubInstalmentRequestDecide`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED,
    IN _Note      VARCHAR(300)        -- the club's answer, which the asker reads (at least 3 characters)
)
MyProc:BEGIN
    -- THE CLUB SAYS NO TO A REQUEST FOR INSTALMENTS (task 77): the treasurer or the president, with an answer the asker reads
    -- (alert `instalment_decided`). Saying yes is splitting the charge with the request (ClubChargeInstalmentsSet). Audited by
    -- the controller (fees.instalment-refuse). POST /fees/instalment-requests/:id/refuse.
    -- Codes: 118170 no such request of a club of yours (403) | 117002 | 117003 | 117004 | 118171 not open | 118172 the answer | 117010.
    -- Sets: request, alerts.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember, myasker, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myreqstatus VARCHAR(10) DEFAULT '';
    DECLARE mynote VARCHAR(300) DEFAULT LEFT(TRIM(IFNULL(_Note, '')), 300);
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myplanname VARCHAR(80) DEFAULT '';
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubInstalmentRequestDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT r.`ClubID`, r.`MemberID`, r.`Status`, IFNULL(r.`AskedByUserID`, 0), ch.`PlanName`
        INTO myclub, mymember, myreqstatus, myasker, myplanname
        FROM `InstalmentRequests` r INNER JOIN `Charges` ch ON ch.`ChargeID` = r.`ChargeID` WHERE r.`RequestID` = _RequestID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118170 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 118170 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myreqstatus <> 'open' THEN
        SELECT 118171 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(mynote) < 3 THEN
        SELECT 118172 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    UPDATE `InstalmentRequests` SET `Status` = 'refused', `DecidedByUserID` = _UserID, `DecidedByName` = IFNULL(mybyname, ''), `DecidedAt` = NOW(),
           `DecisionNote` = mynote
        WHERE `RequestID` = _RequestID;
    SET myhr = LEFT(CONCAT('Plaćanje na rate nije odobreno (', myplanname, '): ', mynote), 255);
    SET myen = LEFT(CONCAT('Instalments not approved (', myplanname, '): ', mynote), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT u.`UserID`, _UserID, 'instalment_decided', mymember, IF(u.`LangID` = 5, myhr, myen)
        FROM `Users` u WHERE u.`UserID` = myasker AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    COMMIT;
    SELECT 'request' AS _set, r.`RequestID`, r.`ChargeID`, r.`MemberID`, r.`ClubID`, r.`Parts`, r.`Status`, r.`DecisionNote`
        FROM `InstalmentRequests` r WHERE r.`RequestID` = _RequestID;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'instalment_decided' AND n.`RefID` = mymember AND n.`FromUserID` <=> _UserID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
