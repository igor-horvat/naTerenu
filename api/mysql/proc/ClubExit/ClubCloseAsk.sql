USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCloseAsk`;
DELIMITER $$
CREATE PROCEDURE `ClubCloseAsk`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _Reason        VARCHAR(500),
    IN _WithSensitive TINYINT
)
MyProc:BEGIN
    -- "ZATVORITE KLUB" (task 26; PLAN §3.1 "When a club leaves: the president asks"): THE PRESIDENT, behind the step-up (the route's
    -- @RequireReauth, 'club.close-ask'). A club in setup, active or paused; one open request at a time (118012). In one transaction:
    -- the request, THE CLOSING EXPORT QUEUED (ClubExportQueue, Kind 'closing', as this president; _WithSensitive as for any export),
    -- and the alert `club_close_asked` to OUR ADMINS (Users.Role 0). Nothing changes for anybody else until our admin confirms
    -- (AdminClubCloseConfirm).
    -- Codes: 117001 | 118011 not the president | 118012 one waits | 118013 not in setup / active / paused | 118016 no reason | 118019.
    -- Sets: closure { ClosureID, ClubID, Status, ExportID }, alerts.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myexport, myid, mylast INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCloseAsk: ', IFNULL(@myerr, '')), 100));
        SELECT 118019 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 OR mystatus = 'requested' THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 118011 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus NOT IN ('setup', 'active', 'paused') THEN
        SELECT 118013 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) = 0 THEN
        SELECT 118016 AS exit_code; LEAVE MyProc;
    END IF;
    SET mylast = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    START TRANSACTION;
    SELECT c.`ClubID` INTO myid FROM `Clubs` c WHERE c.`ClubID` = _ClubID FOR UPDATE;
    IF EXISTS (SELECT 1 FROM `ClubClosures` k WHERE k.`ClubID` = _ClubID AND k.`Status` = 'asked') THEN
        ROLLBACK;
        SELECT 118012 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubExportQueue`(_ClubID, _UserID, 'closing', _WithSensitive, myexport);
    INSERT INTO `ClubClosures` (`ClubID`, `Reason`, `AskedByUserID`, `AskedByName`, `ExportID`)
        VALUES (_ClubID, LEFT(TRIM(_Reason), 500), _UserID,
                IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), ''), myexport);
    SET myid = LAST_INSERT_ID();
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT u.`UserID`, _UserID, 'club_close_asked', myid, LEFT(c.`ShortName`, 255)
        FROM `Users` u INNER JOIN `Clubs` c ON c.`ClubID` = _ClubID
        WHERE u.`Role` = 0 AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL;
    COMMIT;
    SELECT 'closure' AS _set, myid AS `ClosureID`, _ClubID AS `ClubID`, 'asked' AS `Status`, myexport AS `ExportID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylast AND n.`Type` = 'club_close_asked' AND n.`RefID` = myid;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
