USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundRemindersRun`;
DELIMITER $$
CREATE PROCEDURE `BackgroundRemindersRun`(
    IN _Day    DATE,                -- the job's day (Zagreb)
    IN _ClubID INT UNSIGNED         -- 0 = every active club (the daily step); one club = a test's run "as of" a day in SQL
)
MyProc:BEGIN
    -- sensitive-exempt: the reminders carry COUNTS ONLY -- to the club's presidents, and the coach register's count to its secretaries -- never a name, a kind or a check's date
    -- THE DAILY STEP `background` (PLAN §4.13 step 5 "a missing check and a check due again, to the president", §4.12 step 2
    -- "to the secretary"; task 21). A REMINDER ONLY: nothing is blocked. ACTIVE clubs only.
    --   digest       once per ISO week (ForDate = its Monday) to every PRESIDENT: how many of the people who need a check
    --                (BackgroundStatusFill, not the 'former') have none (missing), one run out (expired), one due again within
    --                30 days (due), one asked for and not issued (pending), and how many dated steps of a conviction are open
    --                -- only when one is not zero
    --   step_before  to the presidents, 1-2 days before an open step's day (the contract ended by, the office left by)
    --   step_due     on the day and up to 3 days late
    --   coaches      once per ISO week to every SECRETARY (the presidents when there is none): the count of the coach
    --                register's warnings (CoachWarningsFill) -- only when not zero
    -- Once each (BackgroundReminders, UK_BackgroundReminders_Once). Each new row is an alert (background_reminder /
    -- coach_warnings, RefID = the club) in the receiver's language; the API pushes the alerts and mails the 'mails' set.
    -- Sets: alerts, mails [{ UserID, Email, LangID, Kind, ClubName, ForDate, Missing, Expired, Due, Pending, Steps, Warnings }],
    -- summary { Digests, Steps, Coaches }.
    DECLARE myday DATE DEFAULT IFNULL(_Day, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DECLARE mymonday DATE DEFAULT NULL;
    DECLARE mylastnotif INT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mydone TINYINT UNSIGNED DEFAULT 0;
    DECLARE mydig, mystep, mycoach INT DEFAULT 0;
    DECLARE mycur CURSOR FOR SELECT c.`ClubID` FROM `Clubs` c WHERE c.`Status` = 'active' AND (IFNULL(_ClubID, 0) = 0 OR c.`ClubID` = _ClubID);
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BackgroundRemindersRun: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    SET mymonday = myday - INTERVAL WEEKDAY(myday) DAY;
    SET mylastnotif = IFNULL((SELECT MAX(n.`NotificationID`) FROM `Notifications` n), 0);
    DROP TEMPORARY TABLE IF EXISTS `tmpBgDigest`;
    CREATE TEMPORARY TABLE `tmpBgDigest` (
        `ClubID` INT UNSIGNED NOT NULL PRIMARY KEY,
        `Missing` INT NOT NULL DEFAULT 0, `Expired` INT NOT NULL DEFAULT 0, `Due` INT NOT NULL DEFAULT 0, `Pending` INT NOT NULL DEFAULT 0,
        `Steps` INT NOT NULL DEFAULT 0, `Warnings` INT NOT NULL DEFAULT 0
    ) ENGINE=MEMORY;
    -- the counts, club by club (the fills work per club)
    OPEN mycur;
    myloop: LOOP
        SET mydone = 0;
        FETCH mycur INTO myclub;
        IF mydone = 1 THEN
            LEAVE myloop;
        END IF;
        CALL `BackgroundStatusFill`(myclub, myday);
        INSERT INTO `tmpBgDigest` (`ClubID`, `Missing`, `Expired`, `Due`, `Pending`)
            SELECT myclub, IFNULL(SUM(t.`Status` = 'missing'), 0), IFNULL(SUM(t.`Status` = 'expired'), 0), IFNULL(SUM(t.`Status` = 'due'), 0),
                   IFNULL(SUM(t.`Status` = 'pending'), 0)
            FROM `tmpBgStatus` t WHERE t.`Why` <> 'former';
        CALL `CoachWarningsFill`(myclub, myday);
        UPDATE `tmpBgDigest` d SET d.`Warnings` = (SELECT COUNT(*) FROM `tmpCoachWarnings`) WHERE d.`ClubID` = myclub;
    END LOOP;
    CLOSE mycur;
    UPDATE `tmpBgDigest` d SET d.`Steps` = (SELECT CAST(IFNULL(SUM((w.`ContractStep` = 'open') + (w.`OfficeStep` = 'open')), 0) AS UNSIGNED)
        FROM `ChildWorkBans` w WHERE w.`ClubID` = d.`ClubID` AND w.`LiftedAt` IS NULL AND w.`Kind` = 'conviction');
    -- who gets what
    DROP TEMPORARY TABLE IF EXISTS `tmpBgSend`;
    CREATE TEMPORARY TABLE `tmpBgSend` (
        `Kind`     VARCHAR(12) NOT NULL,
        `ClubID`   INT UNSIGNED NOT NULL,
        `RefID`    INT UNSIGNED NOT NULL DEFAULT 0,
        `UserID`   INT UNSIGNED NOT NULL,
        `ForDate`  DATE NOT NULL,
        `Missing` INT NOT NULL DEFAULT 0, `Expired` INT NOT NULL DEFAULT 0, `Due` INT NOT NULL DEFAULT 0, `Pending` INT NOT NULL DEFAULT 0,
        `Steps` INT NOT NULL DEFAULT 0, `Warnings` INT NOT NULL DEFAULT 0,
        PRIMARY KEY (`Kind`, `ClubID`, `RefID`, `UserID`, `ForDate`)
    ) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpBgSend` (`Kind`, `ClubID`, `RefID`, `UserID`, `ForDate`, `Missing`, `Expired`, `Due`, `Pending`, `Steps`)
        SELECT 'digest', d.`ClubID`, 0, r.`UserID`, mymonday, d.`Missing`, d.`Expired`, d.`Due`, d.`Pending`, d.`Steps`
        FROM `tmpBgDigest` d INNER JOIN `ClubRoles` r ON r.`ClubID` = d.`ClubID` AND r.`Active` = 1 AND r.`Role` = 'president'
        WHERE d.`Missing` + d.`Expired` + d.`Due` + d.`Pending` + d.`Steps` > 0;
    INSERT IGNORE INTO `tmpBgSend` (`Kind`, `ClubID`, `RefID`, `UserID`, `ForDate`, `Warnings`)
        SELECT 'coaches', d.`ClubID`, 0, r.`UserID`, mymonday, d.`Warnings`
        FROM `tmpBgDigest` d INNER JOIN `ClubRoles` r ON r.`ClubID` = d.`ClubID` AND r.`Active` = 1
        WHERE d.`Warnings` > 0
          AND (r.`Role` = 'secretary' OR (r.`Role` = 'president'
               AND NOT EXISTS (SELECT 1 FROM `ClubRoles` r2 WHERE r2.`ClubID` = r.`ClubID` AND r2.`Active` = 1 AND r2.`Role` = 'secretary')));
    -- a conviction's open steps: 1-2 days before (step_before), the day and up to 3 days late (step_due)
    INSERT IGNORE INTO `tmpBgSend` (`Kind`, `ClubID`, `RefID`, `UserID`, `ForDate`, `Steps`)
        SELECT IF(DATEDIFF(x.`DueOn`, myday) > 0, 'step_before', 'step_due'), x.`ClubID`, x.`BanID`, r.`UserID`, x.`DueOn`, 1
        FROM (SELECT w.`ClubID`, w.`BanID`, w.`ContractBy` AS `DueOn` FROM `ChildWorkBans` w
                WHERE w.`LiftedAt` IS NULL AND w.`Kind` = 'conviction' AND w.`ContractStep` = 'open' AND w.`ContractBy` IS NOT NULL
              UNION ALL
              SELECT w.`ClubID`, w.`BanID`, w.`OfficeBy` FROM `ChildWorkBans` w
                WHERE w.`LiftedAt` IS NULL AND w.`Kind` = 'conviction' AND w.`OfficeStep` = 'open' AND w.`OfficeBy` IS NOT NULL) x
        INNER JOIN `Clubs` c ON c.`ClubID` = x.`ClubID` AND c.`Status` = 'active' AND (IFNULL(_ClubID, 0) = 0 OR c.`ClubID` = _ClubID)
        INNER JOIN `ClubRoles` r ON r.`ClubID` = x.`ClubID` AND r.`Active` = 1 AND r.`Role` = 'president'
        WHERE DATEDIFF(x.`DueOn`, myday) BETWEEN -3 AND 2;
    -- accounts that can receive, once each
    DELETE s FROM `tmpBgSend` s LEFT JOIN `Users` u ON u.`UserID` = s.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE u.`UserID` IS NULL;
    DELETE s FROM `tmpBgSend` s INNER JOIN `BackgroundReminders` b ON b.`Kind` = s.`Kind` AND b.`ClubID` = s.`ClubID` AND b.`RefID` = s.`RefID`
        AND b.`UserID` = s.`UserID` AND b.`ForDate` = s.`ForDate`;
    START TRANSACTION;
    INSERT INTO `BackgroundReminders` (`ClubID`, `UserID`, `Kind`, `RefID`, `ForDate`)
        SELECT s.`ClubID`, s.`UserID`, s.`Kind`, s.`RefID`, s.`ForDate` FROM `tmpBgSend` s;
    INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
        SELECT s.`UserID`, NULL, IF(s.`Kind` = 'coaches', 'coach_warnings', 'background_reminder'), s.`ClubID`, LEFT(CASE
            WHEN s.`Kind` = 'digest' AND u.`LangID` = 1 THEN CONCAT('Criminal-record certificates – ', c.`ShortName`, ': ',
                CONCAT_WS(', ', IF(s.`Missing` > 0, CONCAT('missing ', s.`Missing`), NULL), IF(s.`Expired` > 0, CONCAT('expired ', s.`Expired`), NULL),
                          IF(s.`Due` > 0, CONCAT('due again soon ', s.`Due`), NULL), IF(s.`Pending` > 0, CONCAT('requested ', s.`Pending`), NULL),
                          IF(s.`Steps` > 0, CONCAT('open steps ', s.`Steps`), NULL)), '.')
            WHEN s.`Kind` = 'digest' THEN CONCAT('Posebna uvjerenja – ', c.`ShortName`, ': ',
                CONCAT_WS(', ', IF(s.`Missing` > 0, CONCAT('nedostaje ', s.`Missing`), NULL), IF(s.`Expired` > 0, CONCAT('isteklo ', s.`Expired`), NULL),
                          IF(s.`Due` > 0, CONCAT('uskoro novo ', s.`Due`), NULL), IF(s.`Pending` > 0, CONCAT('zatraženo ', s.`Pending`), NULL),
                          IF(s.`Steps` > 0, CONCAT('otvoreni koraci ', s.`Steps`), NULL)), '.')
            WHEN s.`Kind` = 'coaches' AND u.`LangID` = 1 THEN CONCAT('Coach register – ', c.`ShortName`, ': ', s.`Warnings`, ' warning(s).')
            WHEN s.`Kind` = 'coaches' THEN CONCAT('Registar trenera – ', c.`ShortName`, ': upozorenja ', s.`Warnings`, '.')
            WHEN u.`LangID` = 1 THEN CONCAT('Criminal-record certificates – ', c.`ShortName`, ': a step is due ', IF(s.`Kind` = 'step_before', 'on ', 'since '),
                DATE_FORMAT(s.`ForDate`, '%e %b %Y'), '. Open Uprava.')
            ELSE CONCAT('Posebna uvjerenja – ', c.`ShortName`, ': rok za korak ', IF(s.`Kind` = 'step_before', 'je ', 'je bio '),
                DATE_FORMAT(s.`ForDate`, '%d.%m.%Y.'), ' Otvorite Upravu.') END, 255)
        FROM `tmpBgSend` s INNER JOIN `Users` u ON u.`UserID` = s.`UserID` INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`;
    COMMIT;
    SELECT COUNT(*) INTO mydig FROM `tmpBgSend` s WHERE s.`Kind` = 'digest';
    SELECT COUNT(*) INTO mystep FROM `tmpBgSend` s WHERE s.`Kind` IN ('step_before', 'step_due');
    SELECT COUNT(*) INTO mycoach FROM `tmpBgSend` s WHERE s.`Kind` = 'coaches';
    SELECT 'alerts' AS _set, n.`NotificationID`, n.`UserID`, n.`Type`, n.`RefID`, n.`Message`
        FROM `Notifications` n WHERE n.`NotificationID` > mylastnotif AND n.`Type` IN ('background_reminder', 'coach_warnings') AND n.`FromUserID` IS NULL;
    SELECT 'mails' AS _set, u.`UserID`, u.`Email`, u.`LangID`, s.`Kind`, c.`ShortName` AS `ClubName`, DATE_FORMAT(s.`ForDate`, '%Y-%m-%d') AS `ForDate`,
        s.`Missing`, s.`Expired`, s.`Due`, s.`Pending`, s.`Steps`, s.`Warnings`
        FROM `tmpBgSend` s INNER JOIN `Users` u ON u.`UserID` = s.`UserID` INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`
        WHERE IFNULL(u.`Email`, '') <> '';
    SELECT 'summary' AS _set, mydig AS `Digests`, mystep AS `Steps`, mycoach AS `Coaches`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
