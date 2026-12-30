USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerConfirmationIssue`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerConfirmationIssue`(
    IN _UserID         INT UNSIGNED,
    IN _ConfirmationID INT UNSIGNED,   -- a request to answer, or 0 with the next three: the board issues one without a request
    IN _VolunteerID    INT UNSIGNED,
    IN _FromDay        DATE,           -- NULL with _ToDay NULL = everything so far
    IN _ToDay          DATE,
    IN _Training       VARCHAR(300)    -- the training the volunteer had, if any (čl. 34(1))
)
MyProc:BEGIN
    -- ISSUE A CONFIRMATION OF VOLUNTEERING (PLAN §4.28 step 8; Zakon o volonterstvu čl. 34; task 83): the president or the secretary.
    -- The numbers are TAKEN NOW (the confirmed minutes in the period, the actions with their dates, what was done, the training, the
    -- president who signs for the club: čl. 34(2)) and never recomputed; the PDF (confirmationPdf.ts) draws them. The volunteer (or a
    -- child's full guardians) gets `volunteer_confirmation` (ClubSendCheck 'parents'). Audited by the controller (volunteers.confirmation).
    -- POST /volunteers/:id/confirmations, POST /volunteer-confirmations/:id/issue.
    -- Codes: 118301 | 118303 | 117003 | 117004 | 118331 | 118333 | 118341 already issued | 117010.
    -- Sets: confirmation { ConfirmationID, Minutes }, alerts.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE myclub, myvol, myconf INT UNSIGNED DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfrom, myto DATE DEFAULT NULL;
    DECLARE myminutes INT UNSIGNED DEFAULT 0;
    DECLARE myactions VARCHAR(2000) DEFAULT '';
    DECLARE mysigner VARCHAR(101) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myclubname VARCHAR(60) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerConfirmationIssue: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF IFNULL(_ConfirmationID, 0) > 0 THEN
        SELECT c.`ConfirmationID`, c.`ClubID`, c.`VolunteerID`, c.`Status`, c.`FromDay`, c.`ToDay` INTO myconf, myclub, myvol, mystatus, myfrom, myto
            FROM `VolunteerConfirmations` c WHERE c.`ConfirmationID` = _ConfirmationID LIMIT 1;
        IF IFNULL(myconf, 0) = 0 THEN
            SELECT 118303 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SELECT v.`VolunteerID`, v.`ClubID` INTO myvol, myclub FROM `Volunteers` v WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
        IF IFNULL(myvol, 0) = 0 THEN
            SELECT 118303 AS exit_code; LEAVE MyProc;
        END IF;
        SET myfrom = _FromDay, myto = _ToDay;
    END IF;
    -- plan-open: law: the club must give the confirmation the volunteer asks for (Zakon o volonterstvu cl. 34)
    CALL `VolunteerBoardAccess`(_UserID, myclub, 2, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 118303, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'issued' THEN
        SELECT 118341 AS exit_code; LEAVE MyProc;
    END IF;
    IF (myfrom IS NULL) <> (myto IS NULL) OR myfrom > myto OR myto > mytoday THEN
        SELECT 118331 AS exit_code; LEAVE MyProc;
    END IF;
    SET myminutes = IFNULL((SELECT SUM(h.`Minutes`) FROM `VolunteerHours` h WHERE h.`VolunteerID` = myvol AND h.`Status` = 'confirmed'
                            AND (myfrom IS NULL OR h.`Day` BETWEEN myfrom AND myto)), 0);
    IF myminutes = 0 THEN
        SELECT 118333 AS exit_code; LEAVE MyProc;
    END IF;
    SET SESSION group_concat_max_len = 65536;
    SET myactions = LEFT(IFNULL((SELECT GROUP_CONCAT(x.`Line` ORDER BY x.`First` SEPARATOR '\n') FROM (
            SELECT MIN(h.`Day`) AS `First`,
                   CONCAT(a.`Title`, ' · ', DATE_FORMAT(MIN(h.`Day`), '%e.%c.%Y.'), IF(MAX(h.`Day`) > MIN(h.`Day`), CONCAT('-', DATE_FORMAT(MAX(h.`Day`), '%e.%c.%Y.')), ''),
                          ' · ', FLOOR(SUM(h.`Minutes`) / 60), ' h', IF(SUM(h.`Minutes`) % 60 > 0, CONCAT(' ', SUM(h.`Minutes`) % 60, ' min'), ''),
                          IF(CHAR_LENGTH(a.`What`) > 0, CONCAT(' · ', LEFT(REPLACE(a.`What`, '\n', ' '), 160)), '')) AS `Line`
            FROM `VolunteerHours` h INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID`
            WHERE h.`VolunteerID` = myvol AND h.`Status` = 'confirmed' AND (myfrom IS NULL OR h.`Day` BETWEEN myfrom AND myto)
            GROUP BY a.`ActionID`, a.`Title`, a.`What`) x), ''), 2000);
    SET mysigner = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `ClubRoles` r INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
                           WHERE r.`ClubID` = myclub AND r.`Role` = 'president' AND r.`Active` = 1 ORDER BY r.`ClubRoleID` LIMIT 1), '');
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'parents', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    CREATE TEMPORARY TABLE `tmpVolTell` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `LangID` INT UNSIGNED NOT NULL DEFAULT 5) ENGINE=MEMORY;
    START TRANSACTION;
    IF myconf = 0 THEN
        INSERT INTO `VolunteerConfirmations` (`ClubID`, `VolunteerID`, `FromDay`, `ToDay`, `Status`)
            VALUES (myclub, myvol, myfrom, myto, 'asked');
        SET myconf = LAST_INSERT_ID();
    END IF;
    UPDATE `VolunteerConfirmations` c SET c.`Status` = 'issued', c.`Minutes` = myminutes, c.`Actions` = myactions,
            c.`Training` = LEFT(TRIM(IFNULL(_Training, '')), 300), c.`SignerName` = mysigner, c.`SignerRole` = 'president',
            c.`IssuedByUserID` = _UserID, c.`IssuedByName` = IFNULL(mybyname, ''), c.`IssuedAt` = UTC_TIMESTAMP()
        WHERE c.`ConfirmationID` = myconf AND c.`Status` = 'asked';
    IF mysendcode = 0 THEN
        CALL `VolunteerTellFill`(myvol);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT t.`UserID`, _UserID, 'volunteer_confirmation', myconf,
                   LEFT(CONCAT(IF(t.`LangID` = 1, 'Your confirmation of volunteering is ready', 'Potvrda o volontiranju je spremna'), ' · ', IFNULL(myclubname, '')), 255)
            FROM `tmpVolTell` t WHERE t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'confirmation' AS _set, myconf AS `ConfirmationID`, myminutes AS `Minutes`, myclub AS `ClubID`, myvol AS `VolunteerID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_confirmation' AND n.`RefID` = myconf;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
