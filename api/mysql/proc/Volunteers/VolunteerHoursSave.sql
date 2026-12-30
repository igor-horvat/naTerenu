USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerHoursSave`;
DELIMITER $$
CREATE PROCEDURE `VolunteerHoursSave`(
    IN _UserID   INT UNSIGNED,
    IN _HoursID  INT UNSIGNED,       -- 0 = a new entry for the sign-up below; else the entry to correct
    IN _SignupID INT UNSIGNED,
    IN _Day      DATE,
    IN _FromTime TIME,
    IN _ToTime   TIME
)
MyProc:BEGIN
    -- THE LEADER ENTERS A VOLUNTEER'S HOURS (PLAN §4.28 step 6; task 83): the action's leader, the president or the secretary
    -- (VolunteerActionAccess write) for an ACCEPTED sign-up (118324). The rules (twin: volunteerRules.ts hoursProblem):
    --   the day inside the action's days and not in the future; From < To on the same day, 15 minutes to 16 hours   118322
    --   no overlap with the same person's other hours that day (any action)                                       118323
    --   a child under 15 on that day: only between 06:00 and 23:00 (Zakon o volonterstvu čl. 13(3))                118315
    --   a CONFIRMED entry never changes (118325); a corrected one is 'entered' again (a dispute's reason cleared)
    -- More than 38 hours in a week (čl. 11(2) for longer than 3 months) is not refused: the 'week' set says how many, the console and
    -- the app warn. The volunteer (or a child's full guardians) gets `volunteer_hours` (ClubSendCheck 'parents') to confirm.
    -- POST /volunteer-signups/:id/hours, PUT /volunteer-hours/:id.
    -- Codes: 118302 | 118301 | 118321 | 117003 | 117004 | 118324 | 118322 | 118323 | 118315 | 118325 | 117010.
    -- Sets: hours { HoursID, ActionID, ClubID }, week { Minutes } (the person's minutes in that ISO week), alerts.
    DECLARE mycode, mysendcode, myage INT DEFAULT 0;
    DECLARE myclub, myaction, myvol, mysignup, myhours, mylock INT UNSIGNED DEFAULT 0;
    DECLARE myboard, myleader, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus, myhstatus VARCHAR(10) DEFAULT '';
    DECLARE mystarts, myends, mybirth DATE DEFAULT NULL;
    DECLARE myminutes INT DEFAULT 0;
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE myclubname VARCHAR(60) DEFAULT '';
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VolunteerHoursSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    IF IFNULL(_HoursID, 0) > 0 THEN
        SELECT h.`HoursID`, h.`SignupID`, h.`Status` INTO myhours, mysignup, myhstatus FROM `VolunteerHours` h WHERE h.`HoursID` = _HoursID LIMIT 1;
        IF IFNULL(myhours, 0) = 0 THEN
            SELECT 118321 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SET mysignup = IFNULL(_SignupID, 0);
    END IF;
    SELECT s.`ActionID`, s.`VolunteerID`, s.`Status` INTO myaction, myvol, mystatus FROM `VolunteerSignups` s WHERE s.`SignupID` = mysignup LIMIT 1;
    IF IFNULL(myaction, 0) = 0 THEN
        SELECT 118321 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerActionAccess`(_UserID, myaction, 1, mycode, myclub, myboard, myleader, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 118302, 118321, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF myhours > 0 AND myhstatus = 'confirmed' THEN
        SELECT 118325 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystatus <> 'accepted' THEN
        SELECT 118324 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT a.`StartsOn`, a.`EndsOn`, a.`Title` INTO mystarts, myends, mytitle FROM `VolunteerActions` a WHERE a.`ActionID` = myaction LIMIT 1;
    SET myminutes = IF(_FromTime IS NULL OR _ToTime IS NULL, 0, FLOOR((TIME_TO_SEC(_ToTime) - TIME_TO_SEC(_FromTime)) / 60));
    IF _Day IS NULL OR _Day > mytoday OR _Day < mystarts OR _Day > myends OR myminutes < 15 OR myminutes > 960
       OR _FromTime < '00:00:00' OR _ToTime > '24:00:00' THEN
        SELECT 118322 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `VolunteerHours` h WHERE h.`VolunteerID` = myvol AND h.`Day` = _Day AND h.`HoursID` <> myhours
               AND h.`FromTime` < _ToTime AND h.`ToTime` > _FromTime) THEN
        SELECT 118323 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT IFNULL(m.`BirthDate`, v.`BirthDate`) INTO mybirth FROM `Volunteers` v LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        WHERE v.`VolunteerID` = myvol LIMIT 1;
    IF mybirth IS NOT NULL AND TIMESTAMPDIFF(YEAR, mybirth, _Day) < 15 AND (_FromTime < '06:00:00' OR _ToTime > '23:00:00') THEN
        SELECT 118315 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    SELECT c.`ShortName` INTO myclubname FROM `Clubs` c WHERE c.`ClubID` = myclub LIMIT 1;
    CALL `ClubSendCheck`(myclub, 'parents', mysendcode);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    CREATE TEMPORARY TABLE `tmpVolTell` (`UserID` INT UNSIGNED NOT NULL PRIMARY KEY, `LangID` INT UNSIGNED NOT NULL DEFAULT 5) ENGINE=MEMORY;
    START TRANSACTION;
    SELECT s.`SignupID` INTO mylock FROM `VolunteerSignups` s WHERE s.`SignupID` = mysignup FOR UPDATE;
    IF EXISTS (SELECT 1 FROM `VolunteerHours` h WHERE h.`VolunteerID` = myvol AND h.`Day` = _Day AND h.`HoursID` <> myhours
               AND h.`FromTime` < _ToTime AND h.`ToTime` > _FromTime) THEN
        ROLLBACK;
        SELECT 118323 AS exit_code; LEAVE MyProc;
    END IF;
    IF myhours = 0 THEN
        INSERT INTO `VolunteerHours` (`ClubID`, `ActionID`, `SignupID`, `VolunteerID`, `Day`, `FromTime`, `ToTime`, `Minutes`, `Status`,
                                      `EnteredByUserID`, `EnteredByName`, `EnteredAt`)
            VALUES (myclub, myaction, mysignup, myvol, _Day, _FromTime, _ToTime, myminutes, 'entered', _UserID, IFNULL(mybyname, ''), UTC_TIMESTAMP());
        SET myhours = LAST_INSERT_ID();
    ELSE
        UPDATE `VolunteerHours` h SET h.`Day` = _Day, h.`FromTime` = _FromTime, h.`ToTime` = _ToTime, h.`Minutes` = myminutes, h.`Status` = 'entered',
                h.`DisputeReason` = '', h.`ChangedAt` = UTC_TIMESTAMP(), h.`EnteredByUserID` = _UserID, h.`EnteredByName` = IFNULL(mybyname, '')
            WHERE h.`HoursID` = myhours AND h.`Status` <> 'confirmed';
    END IF;
    IF mysendcode = 0 THEN
        CALL `VolunteerTellFill`(myvol);
        INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
            SELECT t.`UserID`, _UserID, 'volunteer_hours', myaction,
                   LEFT(CONCAT(IF(t.`LangID` = 1, 'Confirm volunteering hours', 'Potvrdite sate volontiranja'), ' · ', IFNULL(myclubname, ''), ': ', mytitle,
                               ', ', DATE_FORMAT(_Day, '%e.%c.%Y.'), ' ', TIME_FORMAT(_FromTime, '%H:%i'), '-', TIME_FORMAT(_ToTime, '%H:%i')), 255)
            FROM `tmpVolTell` t WHERE t.`UserID` <> _UserID;
    END IF;
    COMMIT;
    SELECT 'hours' AS _set, myhours AS `HoursID`, myaction AS `ActionID`, myclub AS `ClubID`;
    SELECT 'week' AS _set, CAST(IFNULL(SUM(h.`Minutes`), 0) AS UNSIGNED) AS `Minutes`
        FROM `VolunteerHours` h WHERE h.`VolunteerID` = myvol AND h.`Day` >= _Day - INTERVAL WEEKDAY(_Day) DAY
          AND h.`Day` < _Day - INTERVAL WEEKDAY(_Day) DAY + INTERVAL 7 DAY;
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_hours' AND n.`RefID` = myaction;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolTell`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
