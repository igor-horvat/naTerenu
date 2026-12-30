USE `naTerenu`;
DROP PROCEDURE IF EXISTS `InstalmentRequestAdd`;
DELIMITER $$
CREATE PROCEDURE `InstalmentRequestAdd`(
    IN _UserID   INT UNSIGNED,
    IN _ChargeID INT UNSIGNED,
    IN _Parts    TINYINT UNSIGNED,     -- how many parts the payer asks for: 2-12
    IN _Note     VARCHAR(300)
)
MyProc:BEGIN
    -- A PAYER ASKS TO PAY A CHARGE IN INSTALMENTS (PLAN §4.22 step 3: "a parent can ask for instalments; the club decides";
    -- task 77): whoever may pay the member's fees (MemberFeesAccessCheck), for a charge that could be split (an open plan charge
    -- or opening debt, not a part, not split), in an active or paused club; ONE open request per charge. The treasurers and the
    -- presidents get `instalment_asked`. The club decides: ClubChargeInstalmentsSet with the request, or ClubInstalmentRequestDecide.
    -- POST /fees/mine/charges/:id/instalment-request.
    -- Codes: 117501 not yours (403) | 117009 the club does not take that now | 118167 this charge cannot be split | 118168 the
    --        number of parts | 118169 a request is already open | 117010. Sets: request { RequestID, ChargeID, MemberID, Parts, Status }, alerts.
    DECLARE myclub, mymember, myfeeplan, myrequest, mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mycan TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mykind VARCHAR(16) DEFAULT '';
    DECLARE mychstatus VARCHAR(12) DEFAULT '';
    DECLARE myclubstatus VARCHAR(10) DEFAULT '';
    DECLARE myinst, myinstno TINYINT UNSIGNED DEFAULT 0;
    DECLARE myplanname VARCHAR(80) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE mymembershort VARCHAR(140) DEFAULT '';
    DECLARE myhr, myen VARCHAR(255) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('InstalmentRequestAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT ch.`ClubID`, ch.`MemberID`, ch.`Kind`, ch.`Status`, IFNULL(ch.`FeePlanID`, 0), ch.`Instalments`, ch.`InstalmentNo`, ch.`PlanName`
        INTO myclub, mymember, mykind, mychstatus, myfeeplan, myinst, myinstno, myplanname
        FROM `Charges` ch WHERE ch.`ChargeID` = _ChargeID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `MemberFeesAccessCheck`(_UserID, mymember, mycan, mylevel);
    IF IFNULL(mycan, 0) = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    SET myclubstatus = IFNULL((SELECT c.`Status` FROM `Clubs` c WHERE c.`ClubID` = myclub), '');
    IF myclubstatus NOT IN ('active', 'paused') THEN
        SELECT 117009 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT ((mykind = 'fee' AND myfeeplan > 0) OR mykind = 'opening') OR mychstatus NOT IN ('open', 'partly') OR myinst > 0 OR myinstno > 0 THEN
        SELECT 118167 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Parts, 0) < 2 OR _Parts > 12 THEN
        SELECT 118168 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `InstalmentRequests` r WHERE r.`ChargeID` = _ChargeID AND r.`Status` = 'open') THEN
        SELECT 118169 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT CONCAT(m.`Name`, ' ', LEFT(m.`Surname`, 1), '.') INTO mymembershort FROM `ClubMembers` m WHERE m.`MemberID` = mymember;
    SELECT IFNULL(MAX(n.`NotificationID`), 0) INTO mylastnotif FROM `Notifications` n;
    START TRANSACTION;
    INSERT INTO `InstalmentRequests` (`ClubID`, `MemberID`, `ChargeID`, `Parts`, `Note`, `AskedByUserID`, `AskedByName`)
        VALUES (myclub, mymember, _ChargeID, _Parts, LEFT(TRIM(IFNULL(_Note, '')), 300), _UserID, IFNULL(myname, ''));
    SET myrequest = LAST_INSERT_ID();
    SET myhr = LEFT(CONCAT('Zahtjev za plaćanje na rate: ', mymembershort, ', ', IF(mykind = 'opening', 'Početno stanje', myplanname), ' (', _Parts, ' rata)'), 255);
    SET myen = LEFT(CONCAT('Asked to pay in instalments: ', mymembershort, ', ', IF(mykind = 'opening', 'Opening balance', myplanname), ' (', _Parts, ' parts)'), 255);
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT u.`UserID`, _UserID, 'instalment_asked', myrequest, IF(u.`LangID` = 5, myhr, myen)
        FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`Role` IN ('president', 'treasurer') AND r.`UserID` <> _UserID;
    COMMIT;
    SELECT 'request' AS _set, r.`RequestID`, r.`ChargeID`, r.`MemberID`, r.`ClubID`, r.`Parts`, r.`Status` FROM `InstalmentRequests` r WHERE r.`RequestID` = myrequest;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'instalment_asked' AND n.`RefID` = myrequest;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
