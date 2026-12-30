USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerWithdraw`;
DELIMITER $$
CREATE PROCEDURE `VolunteerWithdraw`(
    IN _UserID   INT UNSIGNED,
    IN _SignupID INT UNSIGNED
)
MyProc:BEGIN
    -- "ODUSTAJEM" (PLAN §4.28 step 2; Zakon o volonterstvu čl. 12(7): a minor may stop at any time; task 83): the volunteer themself
    -- or a child's full guardian takes a sign-up back ('signed' or 'accepted' -> 'withdrawn'; the hours already entered stay). The
    -- leader gets `volunteer_signup` (ClubSendCheck 'staff'). POST /volunteering/signups/:id/withdraw.
    -- Codes: 118321 (a 403) | 117003 | 117004 | 118320 | 117010. Sets: signup { SignupID, Status }, alerts.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE myclub, myclub2, myaction, myvol, mysignup, myleader INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myvname, mybyname VARCHAR(101) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VolunteerWithdraw: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT s.`SignupID`, s.`ClubID`, s.`ActionID`, s.`VolunteerID`, s.`Status` INTO mysignup, myclub, myaction, myvol, mystatus
        FROM `VolunteerSignups` s WHERE s.`SignupID` = _SignupID LIMIT 1;
    IF IFNULL(mysignup, 0) = 0 THEN
        SELECT 118321 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerActorLevel`(_UserID, myvol, mylevel, myclub2);
    IF mylevel NOT IN ('own', 'full') THEN
        SELECT 118321 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: a volunteer may always step back
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus NOT IN ('signed', 'accepted') THEN
        SELECT 118320 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT a.`Title`, IFNULL(a.`LeaderUserID`, 0) INTO mytitle, myleader FROM `VolunteerActions` a WHERE a.`ActionID` = myaction LIMIT 1;
    SELECT LEFT(TRIM(CONCAT(v.`Name`, ' ', v.`Surname`)), 101) INTO myvname FROM `Volunteers` v WHERE v.`VolunteerID` = myvol LIMIT 1;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'staff', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    UPDATE `VolunteerSignups` s SET s.`Status` = 'withdrawn', s.`DecidedByUserID` = _UserID, s.`DecidedByName` = IFNULL(mybyname, ''), s.`DecidedAt` = UTC_TIMESTAMP()
        WHERE s.`SignupID` = mysignup AND s.`Status` IN ('signed', 'accepted');
    IF mysendcode = 0 AND myleader > 0 THEN
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT u.`UserID`, _UserID, 'volunteer_signup', myaction,
                   LEFT(CONCAT(IF(u.`LangID` = 1, 'A volunteer withdrew', 'Volonter je odustao'), ' · ', mytitle, ': ', IFNULL(myvname, '')), 255)
            FROM `Users` u WHERE u.`UserID` = myleader AND u.`UserID` <> _UserID AND u.`DeletedAt` IS NULL AND u.`Activity` = 1;
    END IF;
    COMMIT;
    SELECT 'signup' AS _set, mysignup AS `SignupID`, 'withdrawn' AS `Status`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_signup' AND n.`RefID` = myaction;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
