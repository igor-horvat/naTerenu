USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerDecide`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerDecide`(
    IN _UserID      INT UNSIGNED,
    IN _SignupID    INT UNSIGNED,      -- a sign-up to decide, or 0 with the next two: the board puts a volunteer on an action
    IN _ActionID    INT UNSIGNED,
    IN _VolunteerID INT UNSIGNED,
    IN _Decision    VARCHAR(10),       -- accept | decline | remove
    IN _Note        VARCHAR(300)       -- a decline's or a removal's note (optional; shown to the volunteer)
)
MyProc:BEGIN
    -- ACCEPT, DECLINE OR TAKE OFF A VOLUNTEER (PLAN §4.28 steps 2-4; task 83): the board or THE ACTION'S LEADER (VolunteerActionAccess
    -- write). With _SignupID 0 the board (not the leader) PUTS a volunteer of the club on the action, accepted at once.
    --   accept    a sign-up 'signed' (or one put on by the board: new, withdrawn, declined, removed) -> 'accepted', after
    --             VolunteerAcceptCheck: the age rule (118310-118315) and, with children, the criminal-record check (118308, 118307)
    --   decline   'signed' -> 'declined';  remove   'accepted' or 'signed' -> 'removed' (the hours already entered stay)
    -- The person and a child's full guardians get `volunteer_decided` (where the club may send: ClubSendCheck 'parents').
    -- An open action takes people; a closed one only from the board; a cancelled one nobody (118304). Over Needed is allowed (a
    -- warning in the console). Audited by the controller (volunteers.decide).
    -- POST /volunteer-signups/:id/decide, POST /volunteer-actions/:id/volunteers.
    -- Codes: 118302 | 118301 | 118321 no such sign-up for you | 118303 not a volunteer of this club | 118304 | 118320 the state |
    -- the age and check codes | 117003 | 117004 | 117010. Sets: signup { SignupID, Status }, alerts.
    DECLARE mycode, mysendcode INT DEFAULT 0;
    DECLARE myclub, myaction, myvol, mysignup, mylock INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleader, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus, myastatus, mynew VARCHAR(10) DEFAULT '';
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myclubname VARCHAR(60) DEFAULT '';
    DECLARE myvname VARCHAR(101) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerDecide: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF IFNULL(_SignupID, 0) > 0 THEN
        SELECT s.`SignupID`, s.`ActionID`, s.`VolunteerID`, s.`Status` INTO mysignup, myaction, myvol, mystatus
            FROM `VolunteerSignups` s WHERE s.`SignupID` = _SignupID LIMIT 1;
        IF IFNULL(mysignup, 0) = 0 THEN
            SELECT 118321 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SET myaction = IFNULL(_ActionID, 0), myvol = IFNULL(_VolunteerID, 0);
    END IF;
    CALL `VolunteerActionAccess`(_UserID, myaction, 1, mycode, myclub, myboard, myleader, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 118302 AND mysignup > 0, 118321, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF mysignup = 0 THEN
        IF myboard = 0 THEN
            SELECT 118301 AS exit_code; LEAVE MyProc;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM `Volunteers` v WHERE v.`VolunteerID` = myvol AND v.`ClubID` = myclub) THEN
            SELECT 118303 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT s.`SignupID`, s.`Status` INTO mysignup, mystatus FROM `VolunteerSignups` s WHERE s.`ActionID` = myaction AND s.`VolunteerID` = myvol LIMIT 1;
        IF IFNULL(_Decision, '') <> 'accept' OR mystatus = 'accepted' THEN
            SELECT IF(mystatus = 'accepted', 118319, 118320) AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT a.`Status`, a.`Title` INTO myastatus, mytitle FROM `VolunteerActions` a WHERE a.`ActionID` = myaction LIMIT 1;
    IF myastatus = 'cancelled' OR (myastatus = 'closed' AND myboard = 0 AND _Decision = 'accept') THEN
        SELECT 118304 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Decision, '') NOT IN ('accept', 'decline', 'remove')
       OR (_Decision = 'accept' AND _SignupID > 0 AND mystatus <> 'signed')
       OR (_Decision = 'decline' AND mystatus <> 'signed')
       OR (_Decision = 'remove' AND mystatus NOT IN ('signed', 'accepted')) THEN
        SELECT 118320 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Decision = 'accept' THEN
        CALL `VolunteerAcceptCheck`(myclub, myvol, myaction, mycode);
        IF mycode <> 0 THEN
            SELECT mycode AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SET mynew = IF(_Decision = 'accept', 'accepted', IF(_Decision = 'decline', 'declined', 'removed'));
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT LEFT(TRIM(CONCAT(v.`Name`, ' ', v.`Surname`)), 101) INTO myvname FROM `Volunteers` v WHERE v.`VolunteerID` = myvol LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'parents', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    CREATE TEMPORARY TABLE `tmpVolTell` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `LangID` INT UNSIGNED NOT NULL DEFAULT 5) ENGINE=MEMORY;
    START TRANSACTION;
    SELECT a.`ActionID` INTO mylock FROM `VolunteerActions` a WHERE a.`ActionID` = myaction FOR UPDATE;
    IF mysignup = 0 THEN
        INSERT INTO `VolunteerSignups` (`ClubID`, `ActionID`, `VolunteerID`, `Status`, `SignedByUserID`, `SignedByName`, `DecidedByUserID`, `DecidedByName`, `DecidedAt`)
            VALUES (myclub, myaction, myvol, 'accepted', _UserID, IFNULL(mybyname, ''), _UserID, IFNULL(mybyname, ''), UTC_TIMESTAMP());
        SET mysignup = LAST_INSERT_ID();
    ELSE
        UPDATE `VolunteerSignups` s SET s.`Status` = mynew, s.`DecidedByUserID` = _UserID, s.`DecidedByName` = IFNULL(mybyname, ''),
                s.`DecidedAt` = UTC_TIMESTAMP(), s.`DecideNote` = LEFT(TRIM(IFNULL(_Note, '')), 300)
            WHERE s.`SignupID` = mysignup;
    END IF;
    IF mysendcode = 0 THEN
        CALL `VolunteerTellFill`(myvol);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT t.`UserID`, _UserID, 'volunteer_decided', myaction,
                   LEFT(CONCAT(IF(t.`LangID` = 1, IF(mynew = 'accepted', 'Volunteering accepted', IF(mynew = 'declined', 'Volunteering not accepted', 'Taken off the volunteers')),
                                                  IF(mynew = 'accepted', 'Volontiranje prihvaćeno', IF(mynew = 'declined', 'Prijava za volontiranje nije prihvaćena', 'Uklonjeni s popisa volontera'))),
                               ' · ', IFNULL(myclubname, ''), ': ', mytitle, ' (', IFNULL(myvname, ''), ')'), 255)
            FROM `tmpVolTell` t WHERE t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'signup' AS _set, mysignup AS `SignupID`, mynew AS `Status`, myaction AS `ActionID`, myclub AS `ClubID`;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_decided' AND n.`RefID` = myaction;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
