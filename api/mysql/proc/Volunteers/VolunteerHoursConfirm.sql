USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerHoursConfirm`;
DELIMITER $$
CREATE PROCEDURE `VolunteerHoursConfirm`(
    IN _UserID  INT UNSIGNED,
    IN _HoursID INT UNSIGNED,
    IN _Answer  VARCHAR(10),       -- confirm | dispute
    IN _Reason  VARCHAR(300)       -- a dispute's reason (at least 3 characters)
)
MyProc:BEGIN
    -- THE VOLUNTEER CONFIRMS THE HOURS (PLAN §4.28 step 6; task 83): the volunteer themself or a child's FULL guardian (VolunteerActorLevel
    -- own / full; a helper never: 118326). "Točno" = confirmed (ConfirmedHow 'app'); "Nije točno" with a reason = disputed, the
    -- leader (and whoever entered it) gets `volunteer_hours` (ClubSendCheck 'staff') and corrects it. A disputed entry may still be
    -- confirmed; a confirmed one is final (118327).
    -- POST /volunteering/hours/:id.
    -- Codes: 118326 (a 403) | 117003 | 117004 | 118327 | 118328 | 117010. Sets: hours { HoursID, Status }, alerts.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE myclub, myclub2, myaction, myvol, myhours, myleader, myenteredby INT UNSIGNED DEFAULT 0;
    DECLARE mystatus, mynew VARCHAR(10) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myday DATE DEFAULT NULL;
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myvname, mybyname VARCHAR(101) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VolunteerHoursConfirm: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT h.`HoursID`, h.`ClubID`, h.`ActionID`, h.`VolunteerID`, h.`Status`, h.`Day`, IFNULL(h.`EnteredByUserID`, 0)
        INTO myhours, myclub, myaction, myvol, mystatus, myday, myenteredby
        FROM `VolunteerHours` h WHERE h.`HoursID` = _HoursID LIMIT 1;
    IF IFNULL(myhours, 0) = 0 THEN
        SELECT 118326 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerActorLevel`(_UserID, myvol, mylevel, myclub2);
    IF mylevel NOT IN ('own', 'full') THEN
        SELECT 118326 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'volunteers', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Answer, '') NOT IN ('confirm', 'dispute') OR mystatus = 'confirmed' OR (_Answer = 'dispute' AND mystatus <> 'entered') THEN
        SELECT 118327 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Answer = 'dispute' AND CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) < 3 THEN
        SELECT 118328 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynew = IF(_Answer = 'confirm', 'confirmed', 'disputed');
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT LEFT(TRIM(CONCAT(v.`Name`, ' ', v.`Surname`)), 101) INTO myvname FROM `Volunteers` v WHERE v.`VolunteerID` = myvol LIMIT 1;
    SELECT a.`Title`, IFNULL(a.`LeaderUserID`, 0) INTO mytitle, myleader FROM `VolunteerActions` a WHERE a.`ActionID` = myaction LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'staff', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    IF mynew = 'confirmed' THEN
        UPDATE `VolunteerHours` h SET h.`Status` = 'confirmed', h.`ConfirmedHow` = 'app', h.`ConfirmedByUserID` = _UserID,
                h.`ConfirmedByName` = IFNULL(mybyname, ''), h.`ConfirmedAt` = UTC_TIMESTAMP()
            WHERE h.`HoursID` = myhours AND h.`Status` <> 'confirmed';
    ELSE
        UPDATE `VolunteerHours` h SET h.`Status` = 'disputed', h.`DisputeReason` = LEFT(TRIM(_Reason), 300), h.`ChangedAt` = UTC_TIMESTAMP()
            WHERE h.`HoursID` = myhours AND h.`Status` = 'entered';
        IF mysendcode = 0 THEN
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT u.`UserID`, _UserID, 'volunteer_hours', myaction,
                       LEFT(CONCAT(IF(u.`LangID` = 1, 'Hours not right', 'Sati nisu točni'), ' · ', mytitle, ', ', DATE_FORMAT(myday, '%e.%c.%Y.'), ' (', IFNULL(myvname, ''), ')'), 255)
                FROM `Users` u
                WHERE u.`UserID` IN (myleader, myenteredby) AND u.`UserID` <> _UserID AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
        END IF;
    END IF;
    COMMIT;
    SELECT 'hours' AS _set, myhours AS `HoursID`, mynew AS `Status`, myaction AS `ActionID`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_hours' AND n.`RefID` = myaction;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
