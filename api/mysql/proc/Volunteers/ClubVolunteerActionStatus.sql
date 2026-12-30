USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerActionStatus`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerActionStatus`(
    IN _UserID   INT UNSIGNED,
    IN _ActionID INT UNSIGNED,
    IN _Status   VARCHAR(10),        -- open | closed | cancelled
    IN _Reason   VARCHAR(300)        -- a cancel's reason (3-300)
)
MyProc:BEGIN
    -- CLOSE, OPEN AGAIN OR CANCEL AN ACTION (PLAN §4.28 step 1; task 83): the president or the secretary. Closed = no more sign-ups
    -- (the volunteers on it stay, hours go on); open again only from closed; CANCELLED is final, takes a reason, and every sign-up still
    -- signed or accepted becomes 'cancelled' -- each of them and a child's full guardians get `volunteer_cancelled` (only where the club
    -- may send: ClubSendCheck 'parents'; nothing in setup). Hours already entered stay (the work was done). Audited by the controller.
    -- POST /volunteer-actions/:id/status.
    -- Codes: 118302 | 117001 | 118301 | 117401 | 117003 | 117004 | 118304 a cancelled one | 118338 the reason / the state | 117010.
    -- Sets: action { ActionID, Status }, alerts.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myclubname VARCHAR(60) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(300) DEFAULT TRIM(IFNULL(_Reason, ''));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerActionStatus: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT a.`ClubID`, a.`Status`, a.`Title` INTO myclub, mystatus, mytitle FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118302 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: an action may always be cancelled (opening and closing sign-ups may not)
    CALL `VolunteerBoardAccess`(_UserID, myclub, IF(_Status = 'cancelled', 2, 1), mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode IN (117001), 118302, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus = 'cancelled' THEN
        SELECT 118304 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Status, '') NOT IN ('open', 'closed', 'cancelled') OR (_Status = 'open' AND mystatus <> 'closed')
       OR (_Status = 'closed' AND mystatus <> 'open') OR (_Status = 'cancelled' AND CHAR_LENGTH(myreason) < 3) THEN
        SELECT 118338 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'parents', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    CREATE TEMPORARY TABLE `tmpVolTell` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `LangID` INT UNSIGNED NOT NULL DEFAULT 5) ENGINE=MEMORY;
    START TRANSACTION;
    SELECT a.`ActionID` INTO mylock FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID FOR UPDATE;
    UPDATE `VolunteerActions` a SET a.`Status` = _Status, a.`CancelReason` = IF(_Status = 'cancelled', LEFT(myreason, 300), a.`CancelReason`),
            a.`ChangedByUserID` = _UserID, a.`ChangedAt` = UTC_TIMESTAMP()
        WHERE a.`ActionID` = _ActionID;
    IF _Status = 'cancelled' THEN
        IF mysendcode = 0 THEN
            INSERT IGNORE INTO `tmpVolTell` (`UserID`, `LangID`)
                SELECT u.`UserID`, u.`LangID` FROM `VolunteerSignups` s
                INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID` AND v.`Kind` = 'adult'
                INNER JOIN `Users` u ON u.`UserID` = v.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
                WHERE s.`ActionID` = _ActionID AND s.`Status` IN ('signed', 'accepted');
            INSERT IGNORE INTO `tmpVolTell` (`UserID`, `LangID`)
                SELECT u.`UserID`, u.`LangID` FROM `VolunteerSignups` s
                INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID` AND v.`Kind` = 'member'
                INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
                INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
                INNER JOIN `Users` u ON u.`UserID` = p.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
                WHERE s.`ActionID` = _ActionID AND s.`Status` IN ('signed', 'accepted');
            INSERT IGNORE INTO `tmpVolTell` (`UserID`, `LangID`)
                SELECT u.`UserID`, u.`LangID` FROM `VolunteerSignups` s
                INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID` AND v.`Kind` = 'member'
                INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
                INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
                INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
                WHERE s.`ActionID` = _ActionID AND s.`Status` IN ('signed', 'accepted');
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                SELECT t.`UserID`, _UserID, 'volunteer_cancelled', _ActionID,
                       LEFT(CONCAT(IF(t.`LangID` = 1, 'Volunteering cancelled', 'Volontiranje otkazano'), ' · ', IFNULL(myclubname, ''), ': ', mytitle,
                                   ' (', myreason, ')'), 255)
                FROM `tmpVolTell` t;
        END IF;
        UPDATE `VolunteerSignups` s SET s.`Status` = 'cancelled', s.`DecidedByUserID` = _UserID, s.`DecidedAt` = UTC_TIMESTAMP()
            WHERE s.`ActionID` = _ActionID AND s.`Status` IN ('signed', 'accepted');
    END IF;
    COMMIT;
    SELECT 'action' AS _set, _ActionID AS `ActionID`, _Status AS `Status`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_cancelled' AND n.`RefID` = _ActionID;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
