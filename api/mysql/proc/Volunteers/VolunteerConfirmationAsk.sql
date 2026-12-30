USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerConfirmationAsk`;
DELIMITER $$
CREATE PROCEDURE `VolunteerConfirmationAsk`(
    IN _UserID      INT UNSIGNED,
    IN _VolunteerID INT UNSIGNED,
    IN _FromDay     DATE,          -- NULL with _ToDay NULL = everything so far
    IN _ToDay       DATE
)
MyProc:BEGIN
    -- "TREBAM POTVRDU" (PLAN §4.28 step 8; Zakon o volonterstvu čl. 34(1), (7); task 83): the volunteer themself or a child's full
    -- guardian (own / full: 118326) asks the club for a confirmation of the CONFIRMED hours in a period. One open request at a time
    -- (118332). The club's secretaries (else its presidents) get `volunteer_confirmation` (ClubSendCheck 'staff').
    -- POST /volunteering/volunteers/:id/confirmation.
    -- Codes: 118326 | 117003 | 117004 | 118331 the period | 118332 | 118333 no confirmed hours in it | 117010.
    -- Sets: confirmation { ConfirmationID }, alerts.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE myclub, myconf INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myvname, mybyname VARCHAR(101) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VolunteerConfirmationAsk: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `VolunteerActorLevel`(_UserID, _VolunteerID, mylevel, myclub);
    IF mylevel NOT IN ('own', 'full') THEN
        SELECT 118326 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: law: the volunteer may ask for the confirmation (Zakon o volonterstvu cl. 34)
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF (_FromDay IS NULL) <> (_ToDay IS NULL) OR _FromDay > _ToDay OR _ToDay > mytoday THEN
        SELECT 118331 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `VolunteerConfirmations` c WHERE c.`VolunteerID` = _VolunteerID AND c.`Status` = 'asked') THEN
        SELECT 118332 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `VolunteerHours` h WHERE h.`VolunteerID` = _VolunteerID AND h.`Status` = 'confirmed'
                   AND (_FromDay IS NULL OR h.`Day` BETWEEN _FromDay AND _ToDay)) THEN
        SELECT 118333 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT LEFT(TRIM(CONCAT(v.`Name`, ' ', v.`Surname`)), 101) INTO myvname FROM `Volunteers` v WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'staff', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    INSERT INTO `VolunteerConfirmations` (`ClubID`, `VolunteerID`, `FromDay`, `ToDay`, `Status`, `AskedByUserID`, `AskedByName`, `AskedAt`)
        VALUES (myclub, _VolunteerID, _FromDay, _ToDay, 'asked', _UserID, IFNULL(mybyname, ''), UTC_TIMESTAMP());
    SET myconf = LAST_INSERT_ID();
    IF mysendcode = 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT DISTINCT r.`UserID`, _UserID, 'volunteer_confirmation', myconf,
                   LEFT(CONCAT(IF(u.`LangID` = 1, 'A confirmation of volunteering asked for', 'Zatražena potvrda o volontiranju'), ' · ', IFNULL(myvname, '')), 255)
            FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
            WHERE r.`ClubID` = myclub AND r.`Active` = 1 AND r.`UserID` <> _UserID
              AND (r.`Role` = 'secretary' OR (r.`Role` = 'president'
                   AND NOT EXISTS (SELECT 1 FROM `ClubRoles` r2 WHERE r2.`ClubID` = myclub AND r2.`Active` = 1 AND r2.`Role` = 'secretary')));
    END IF;
    COMMIT;
    SELECT 'confirmation' AS _set, myconf AS `ConfirmationID`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_confirmation' AND n.`RefID` = myconf;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
