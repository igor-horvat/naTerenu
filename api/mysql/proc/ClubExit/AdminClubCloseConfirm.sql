USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminClubCloseConfirm`;
DELIMITER $$
CREATE PROCEDURE `AdminClubCloseConfirm`(
    IN _AdminUserID INT UNSIGNED,
    IN _ClubID      INT UNSIGNED
)
MyProc:BEGIN
    -- OUR ADMIN CONFIRMS A CLUB'S CLOSING (task 26; PLAN §3.1): the president asked (ClubCloseAsk) and THE CLOSING EXPORT IS READY
    -- (118015 otherwise: the club gets its data before it closes). Then ClubCloseApply (closed, nothing more sent, "Klub" mode
    -- cleared), the request marked closed, and the alert `club_closed` to the club's board. The route is behind the step-up and
    -- audited ('club.close-confirm').
    -- Codes: 115203 | 117001 no such club | 118014 nothing waits | 118015 the export is not ready | 118019.
    -- Sets: club { ClubID, Status, OldStatus }, staff (UserID: whose sockets leave the club's room), alerts.
    DECLARE mysysrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myold VARCHAR(10) DEFAULT NULL;
    DECLARE myid, mylast INT UNSIGNED DEFAULT 0;
    DECLARE myexport VARCHAR(10) DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET myid = 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AdminClubCloseConfirm: ', IFNULL(@myerr, '')), 100));
        SELECT 118019 AS exit_code;
    END;
    SELECT `Role` INTO mysysrole FROM `Users` WHERE `UserID` = _AdminUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF mysysrole IS NULL OR mysysrole <> 0 THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`Status` INTO myold FROM `Clubs` c WHERE c.`ClubID` = _ClubID LIMIT 1;
    IF myold IS NULL THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT k.`ClosureID`, x.`Status` INTO myid, myexport FROM `ClubClosures` k LEFT JOIN `ClubExports` x ON x.`ExportID` = k.`ExportID`
        WHERE k.`ClubID` = _ClubID AND k.`Status` = 'asked' ORDER BY k.`ClosureID` DESC LIMIT 1;
    IF IFNULL(myid, 0) = 0 OR myold = 'closed' THEN
        SELECT 118014 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT (myexport <=> 'ready') AND NOT (myexport <=> 'expired') THEN
        SELECT 118015 AS exit_code; LEAVE MyProc;
    END IF;
    SET mylast = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    CALL `ClubCloseApply`(_ClubID);
    UPDATE `ClubClosures` SET `Status` = 'closed', `ClosedByUserID` = _AdminUserID, `ClosedAt` = NOW() WHERE `ClosureID` = myid;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT DISTINCT r.`UserID`, NULL, 'club_closed', _ClubID, LEFT(c.`ShortName`, 255)
        FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
            INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE r.`ClubID` = _ClubID AND r.`Active` = 1 AND r.`Role` IN ('president', 'treasurer', 'secretary');
    COMMIT;
    SELECT 'club' AS _set, _ClubID AS `ClubID`, 'closed' AS `Status`, myold AS `OldStatus`;
    SELECT DISTINCT 'staff' AS _set, r.`UserID` FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`Active` = 1;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'club_closed' AND n.`RefID` = _ClubID;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
