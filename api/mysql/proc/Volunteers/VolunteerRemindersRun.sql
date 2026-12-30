USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerRemindersRun`;
DELIMITER $$
CREATE PROCEDURE `VolunteerRemindersRun`(
    IN _Day    DATE,                -- the job's day (Zagreb)
    IN _ClubID INT UNSIGNED         -- 0 = every club (the daily step); one club = a test's run "as of" a day
)
MyProc:BEGIN
    -- THE DAILY STEP `volunteers` (PLAN §4.28 step 9; Pravilnik NN 109/2021 čl. 4: the report by 31 March for the year before; task 83):
    -- a REMINDER ONLY -- the app prepares the numbers and never sends the report. For the year before, to the club's SECRETARIES (the
    -- presidents when there is none):
    --   first   from 1 March up to the due day (31 March, moved to the next working day: HrWorkdayShift, as ObligationsFill does)
    --   last    7 days before the due day up to it, unless the obligation line (volunteers_report, y:<year>) is done or dismissed
    -- Only a club that may send (ClubSendCheck 'staff') with volunteering that year (an action not cancelled on one of its days, or
    -- an hours entry). Once each (VolunteerReminders); the alert `volunteer_report` (RefID = the club) names nobody.
    -- Sets: alerts, summary { First, Last }.
    -- sensitive-exempt: it reads of Obligations only whether the club's own volunteers_report line is done, dismissed or resolved -- never a member's or a person's line, and it returns nothing of it
    DECLARE myday DATE DEFAULT IFNULL(_Day, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DECLARE myyear SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mydue, myfrom, myto DATE DEFAULT NULL;
    DECLARE mystep VARCHAR(5) DEFAULT '';
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mydone TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfirst, mylast INT DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT t.`ClubID` FROM `tmpVolRemClubs` t;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VolunteerRemindersRun: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myyear = YEAR(myday) - 1;
    SET myfrom = MAKEDATE(myyear, 1), myto = MAKEDATE(myyear + 1, 1) - INTERVAL 1 DAY;
    CALL `HrWorkdayShift`(MAKEDATE(myyear + 1, 1) + INTERVAL 2 MONTH + INTERVAL 30 DAY, 0, mydue);
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    IF myday >= mydue - INTERVAL 7 DAY AND myday <= mydue THEN
        SET mystep = 'last';
    ELSEIF myday >= MAKEDATE(myyear + 1, 1) + INTERVAL 2 MONTH AND myday <= mydue THEN
        SET mystep = 'first';
    END IF;
    IF mystep = '' THEN
        SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message` FROM `Notifications` n WHERE 1 = 0;
        SELECT 'summary' AS _set, 0 AS `First`, 0 AS `Last`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolRemClubs`;
    CREATE TEMPORARY TABLE `tmpVolRemClubs` (`ClubID` INT UNSIGNED NOT NULL PRIMARY KEY, `Step` VARCHAR(5) NOT NULL) ENGINE=MEMORY;
    -- a club that had volunteering that year and has not had this step (the 'last' one also stands for 'first' when the job missed it)
    INSERT INTO `tmpVolRemClubs` (`ClubID`, `Step`)
        SELECT c.`ClubID`, mystep FROM `Clubs` c
        WHERE (IFNULL(_ClubID, 0) = 0 OR c.`ClubID` = _ClubID)
          AND (EXISTS (SELECT 1 FROM `VolunteerActions` a WHERE a.`ClubID` = c.`ClubID` AND a.`Status` <> 'cancelled' AND a.`StartsOn` <= myto AND a.`EndsOn` >= myfrom)
               OR EXISTS (SELECT 1 FROM `VolunteerHours` h WHERE h.`ClubID` = c.`ClubID` AND h.`Day` BETWEEN myfrom AND myto))
          AND NOT EXISTS (SELECT 1 FROM `VolunteerReminders` r WHERE r.`ClubID` = c.`ClubID` AND r.`Year` = myyear AND r.`Step` = mystep)
          AND (mystep = 'first' OR NOT EXISTS (SELECT 1 FROM `Obligations` o WHERE o.`ClubID` = c.`ClubID` AND o.`Kind` = 'volunteers_report'
                                                AND o.`ObKey` = CONCAT('y:', myyear) AND o.`Status` IN ('done', 'dismissed', 'resolved')));
    -- may the club send (setup and active: staff)
    OPEN mycur;
    myloop: LOOP
        SET mydone = 0;
        FETCH mycur INTO myclub;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `ClubSendCheck`(myclub, 'staff', mycode);
        IF mycode <> 0 THEN
            UPDATE `tmpVolRemClubs` t SET t.`Step` = '' WHERE t.`ClubID` = myclub;
        END IF;
    END LOOP;
    CLOSE mycur;
    DELETE FROM `tmpVolRemClubs` WHERE `Step` = '';
    START TRANSACTION;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT r.`UserID`, NULL, 'volunteer_report', t.`ClubID`,
               LEFT(IF(u.`LangID` = 1,
                       CONCAT('Volunteers report ', myyear, ' – ', c.`ShortName`, ': due by ', DATE_FORMAT(mydue, '%e %b %Y'),
                              '. The numbers are in the console, Volunteers › Report; the club files it itself.'),
                       CONCAT('Izvješće o volontiranju za ', myyear, '. – ', c.`ShortName`, ': predaje se do ', DATE_FORMAT(mydue, '%e.%c.%Y.'),
                              ' Brojke su u konzoli, Volonteri › Izvješće; klub ga predaje sam.')), 255)
        FROM `tmpVolRemClubs` t
        INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID`
        INNER JOIN `ClubRoles` r ON r.`ClubID` = t.`ClubID` AND r.`Active` = 1
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE r.`Role` = 'secretary' OR (r.`Role` = 'president'
              AND NOT EXISTS (SELECT 1 FROM `ClubRoles` r2 WHERE r2.`ClubID` = r.`ClubID` AND r2.`Active` = 1 AND r2.`Role` = 'secretary'));
    INSERT INTO `VolunteerReminders` (`ClubID`, `Year`, `Step`, `SentAt`, `Alerts`)
        SELECT t.`ClubID`, myyear, t.`Step`, UTC_TIMESTAMP(),
               (SELECT COUNT(*) FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_report' AND n.`RefID` = t.`ClubID`)
        FROM `tmpVolRemClubs` t;
    IF mystep = 'last' THEN
        INSERT IGNORE INTO `VolunteerReminders` (`ClubID`, `Year`, `Step`, `SentAt`, `Alerts`)
            SELECT t.`ClubID`, myyear, 'first', UTC_TIMESTAMP(), 0 FROM `tmpVolRemClubs` t;
    END IF;
    COMMIT;
    SET myfirst = IF(mystep = 'first', (SELECT COUNT(*) FROM `tmpVolRemClubs`), 0);
    SET mylast = IF(mystep = 'last', (SELECT COUNT(*) FROM `tmpVolRemClubs`), 0);
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` = 'volunteer_report';
    SELECT 'summary' AS _set, myfirst AS `First`, mylast AS `Last`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolRemClubs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
