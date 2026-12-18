USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventRsvpRemindersFeed`;
DELIMITER $$
CREATE PROCEDURE `EventRsvpRemindersFeed`(
    IN _Now DATETIME              -- UTC; NULL = now (a test passes its own instant)
)
MyProc:BEGIN
    -- THE RSVP REMINDERS, AN HOURLY STEP OF THE JOBS WORKER (PLAN §4.7 step 2, §5.11 "RSVP reminders (hourly step)"; task 16;
    -- the job `rsvp-reminders`, a jobs-worker job with a one-hour interval, locked in the database). For every occurrence of
    -- an ACTIVE club with RSVP on, not cancelled, still to come, whose reminder time falls in [now - 60 min, now + 75 min)
    -- (a missed hour is caught up; an older one is let go, as ReminderQueueAdd lets go of anything an hour late):
    --   deadline   start - RsvpDeadlineHours - 60 minutes: the deadline's last hour
    --   48h        start - 48 hours, unless that is not at least 2 hours before the deadline's (calendarRules.ts
    --              rsvpReminderTimes is the twin)
    -- ONE REMINDER PER (occurrence, step, adult) -- the adults (the member's own account, guardians, helpers) of the
    -- members on its list WHO HAVE NO ANSWER -- naming those members, in the adult's language; channel PUSH for an adult
    -- with a push token, EMAIL for one without (the app on the web, or no app: PLAN §4.7 "push; e-mail if no app"). Written
    -- as EventRsvpReminders (the once-per-step rule: UK_EventRsvpReminders_Once) and queued as ReminderQueue Kind 'rsvp'
    -- at its time; the minute job `reminders` sends it and re-checks it at fire time (EventRsvpReminderRecheck).
    -- IDEMPOTENT: a second run of the same hour adds nothing. Sets: summary { Occurrences, Reminders, Push, Email }.
    DECLARE mynow DATETIME DEFAULT IFNULL(_Now, UTC_TIMESTAMP());
    DECLARE myfrom, myto DATETIME;
    DECLARE myday DATE;
    DECLARE mylast INT UNSIGNED DEFAULT 0;
    DECLARE myocc, myrem, mypush, myemail INT DEFAULT 0;
    SET myfrom = mynow - INTERVAL 60 MINUTE, myto = mynow + INTERVAL 75 MINUTE;
    SET myday = DATE(CONVERT_TZ(mynow, 'UTC', 'Europe/Zagreb'));
    -- a deadline is at most 14 days: occurrences up to 16 days ahead can owe a reminder in this window
    CALL `EventOccurrencesFill`(0, 0, myday - INTERVAL 1 DAY, myday + INTERVAL 16 DAY);
    DELETE o FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = o.`ClubID`
        WHERE o.`Cancelled` = 1 OR e.`RsvpOn` = 0 OR c.`Status` <> 'active' OR o.`StartUtc` <= mynow;
    DROP TEMPORARY TABLE IF EXISTS `tmpRsvpDue`;
    CREATE TEMPORARY TABLE `tmpRsvpDue` (
        `EventID`    int(11) UNSIGNED NOT NULL,
        `OccurDate`  date NOT NULL,
        `ClubID`     int(11) UNSIGNED NOT NULL,
        `Step`       varchar(8) COLLATE utf8mb4_unicode_ci NOT NULL,
        `FireAt`     datetime NOT NULL,
        `StartLocal` datetime NOT NULL,
        `DeadlineLocal` datetime NOT NULL,
        PRIMARY KEY (`EventID`, `OccurDate`, `Step`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    INSERT INTO `tmpRsvpDue` (`EventID`, `OccurDate`, `ClubID`, `Step`, `FireAt`, `StartLocal`, `DeadlineLocal`)
        SELECT o.`EventID`, o.`OccurDate`, o.`ClubID`, 'deadline', o.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR - INTERVAL 60 MINUTE, o.`StartLocal`,
            CONVERT_TZ(o.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR, 'UTC', 'Europe/Zagreb')
        FROM `tmpEventOcc` o INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        WHERE o.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR - INTERVAL 60 MINUTE >= myfrom
          AND o.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR - INTERVAL 60 MINUTE < myto;
    INSERT INTO `tmpRsvpDue` (`EventID`, `OccurDate`, `ClubID`, `Step`, `FireAt`, `StartLocal`, `DeadlineLocal`)
        SELECT o.`EventID`, o.`OccurDate`, o.`ClubID`, '48h', o.`StartUtc` - INTERVAL 48 HOUR, o.`StartLocal`,
            CONVERT_TZ(o.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR, 'UTC', 'Europe/Zagreb')
        FROM `tmpEventOcc` o INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        WHERE o.`StartUtc` - INTERVAL 48 HOUR >= myfrom AND o.`StartUtc` - INTERVAL 48 HOUR < myto
          AND o.`StartUtc` - INTERVAL 48 HOUR <= o.`StartUtc` - INTERVAL e.`RsvpDeadlineHours` HOUR - INTERVAL 60 MINUTE - INTERVAL 120 MINUTE;
    DELETE o FROM `tmpEventOcc` o WHERE NOT EXISTS (SELECT 1 FROM `tmpRsvpDue` d WHERE d.`EventID` = o.`EventID` AND d.`OccurDate` = o.`OccurDate`);
    SET myocc = (SELECT COUNT(*) FROM `tmpEventOcc`);
    CALL `EventOccMembersFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpRsvpTo`;
    CREATE TEMPORARY TABLE `tmpRsvpTo` ENGINE=InnoDB AS
        SELECT d.`EventID`, d.`OccurDate`, d.`Step`, d.`ClubID`, a.`UserID`, d.`FireAt`, d.`StartLocal`, d.`DeadlineLocal`,
            LEFT(GROUP_CONCAT(DISTINCT m.`MemberID` ORDER BY m.`MemberID`), 200) AS `MemberIDs`,
            LEFT(GROUP_CONCAT(DISTINCT m.`Name` ORDER BY m.`Name` SEPARATOR ', '), 100) AS `Names`
        FROM `tmpRsvpDue` d
        INNER JOIN `tmpOccMembers` om ON om.`EventID` = d.`EventID` AND om.`OccurDate` = d.`OccurDate`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = om.`MemberID`
        INNER JOIN (
            SELECT p.`PersonID`, p.`UserID` FROM `Persons` p WHERE p.`UserID` IS NOT NULL
            UNION
            SELECT g.`ChildPersonID`, g.`AdultUserID` FROM `Guardians` g WHERE g.`EndedAt` IS NULL
        ) a ON a.`PersonID` = m.`PersonID`
        INNER JOIN `Users` u ON u.`UserID` = a.`UserID` AND u.`DeletedAt` IS NULL AND u.`Activity` = 1
        WHERE NOT EXISTS (SELECT 1 FROM `EventReplies` r WHERE r.`EventID` = d.`EventID` AND r.`OccurDate` = d.`OccurDate` AND r.`MemberID` = om.`MemberID`)
        GROUP BY d.`EventID`, d.`OccurDate`, d.`Step`, d.`ClubID`, a.`UserID`, d.`FireAt`, d.`StartLocal`, d.`DeadlineLocal`;
    SELECT IFNULL(MAX(r.`ReminderID`), 0) INTO mylast FROM `EventRsvpReminders` r;
    INSERT IGNORE INTO `EventRsvpReminders` (`ClubID`, `EventID`, `OccurDate`, `Step`, `UserID`, `MemberIDs`, `FireAt`, `Channel`)
        SELECT t.`ClubID`, t.`EventID`, t.`OccurDate`, t.`Step`, t.`UserID`, t.`MemberIDs`, t.`FireAt`,
            IF(EXISTS (SELECT 1 FROM `UserDeviceTokens` k WHERE k.`UserID` = t.`UserID`), 'push', 'email')
        FROM `tmpRsvpTo` t;
    -- queued at its time (ReminderQueueAdd's rules, set-based: INSERT IGNORE on UK_ReminderQueue_Once, nothing an hour late)
    INSERT IGNORE INTO `ReminderQueue` (`Kind`, `RefID`, `ClubID`, `UserID`, `FireAt`, `Channel`, `Message`)
        SELECT 'rsvp', r.`ReminderID`, r.`ClubID`, r.`UserID`, r.`FireAt`, r.`Channel`,
            LEFT(IF(u.`LangID` = 5,
                CONCAT('Dolazi li ', t.`Names`, ': ', e.`Title`, ', ',
                       ELT(WEEKDAY(t.`StartLocal`) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ', DATE_FORMAT(t.`StartLocal`, '%e.%c. %H:%i'),
                       '? Odgovorite do ', ELT(WEEKDAY(t.`DeadlineLocal`) + 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'), ' ',
                       DATE_FORMAT(t.`DeadlineLocal`, '%e.%c. %H:%i'), '.'),
                CONCAT('Is ', t.`Names`, ' coming: ', e.`Title`, ', ',
                       ELT(WEEKDAY(t.`StartLocal`) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ', DAY(t.`StartLocal`), ' ',
                       ELT(MONTH(t.`StartLocal`), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), ' ',
                       DATE_FORMAT(t.`StartLocal`, '%H:%i'), '? Please answer by ',
                       ELT(WEEKDAY(t.`DeadlineLocal`) + 1, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'), ' ', DAY(t.`DeadlineLocal`), ' ',
                       ELT(MONTH(t.`DeadlineLocal`), 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'), ' ',
                       DATE_FORMAT(t.`DeadlineLocal`, '%H:%i'), '.')), 255)
        FROM `EventRsvpReminders` r
        INNER JOIN `tmpRsvpTo` t ON t.`EventID` = r.`EventID` AND t.`OccurDate` = r.`OccurDate` AND t.`Step` = r.`Step` COLLATE utf8mb4_unicode_ci AND t.`UserID` = r.`UserID`
        INNER JOIN `Events` e ON e.`EventID` = r.`EventID`
        INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
        WHERE r.`ReminderID` > mylast AND r.`FireAt` >= UTC_TIMESTAMP() - INTERVAL 1 HOUR;
    SELECT COUNT(*), IFNULL(SUM(`Channel` = 'push'), 0), IFNULL(SUM(`Channel` = 'email'), 0) INTO myrem, mypush, myemail
        FROM `EventRsvpReminders` WHERE `ReminderID` > mylast;
    SELECT 'summary' AS _set, myocc AS `Occurrences`, myrem AS `Reminders`, mypush AS `Push`, myemail AS `Email`;
    DROP TEMPORARY TABLE IF EXISTS `tmpRsvpTo`;
    DROP TEMPORARY TABLE IF EXISTS `tmpRsvpDue`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
