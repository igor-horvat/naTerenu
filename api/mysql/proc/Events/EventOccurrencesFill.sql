USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventOccurrencesFill`;
DELIMITER $$
CREATE PROCEDURE `EventOccurrencesFill`(
    IN _ClubID  INT UNSIGNED,    -- 0 = every club (the RSVP reminders' hourly step)
    IN _EventID INT UNSIGNED,    -- 0 = every event (of that club)
    IN _From    DATE,            -- Zagreb's days, inclusive: an occurrence counts by the day it (now) starts on
    IN _To      DATE
)
MyProc:BEGIN
    -- THE ONE PLACE A SERIES BECOMES OCCURRENCES (PLAN §4.7 step 1, §5.1 "no second recurrence engine"; task 16; weAndMe's
    -- EventOccurrencesFill, docs/reference/proc/Events/, rewritten for the club's calendar). Fills the session's TEMPORARY
    -- table tmpEventOcc with every occurrence of every live (not deleted) event whose start falls on a day in [_From, _To]:
    -- the lists, the app's week, the console's month, the clash warning, the notices and the RSVP reminders all read it, so
    -- they cannot disagree about when something happens. Nothing is materialised. calendarRules.ts expandOccurrences is its
    -- twin (calendar.db.spec.ts runs both on random series).
    --
    -- WHAT IS DIFFERENT FROM weAndMe: the times are ZAGREB'S WALL CLOCK (Events.StartLocal), so each occurrence keeps its
    -- local time across a change of the clocks and its UTC instant is worked out per day (CONVERT_TZ: the hour that does
    -- not exist in spring is the moment the clocks jump, the hour that happens twice in autumn the first of the two);
    -- weAndMe stored UTC and added 7 days, which moved a weekly event by an hour twice a year. A series is weekly on
    -- chosen days (RepeatDays: bit 0 Monday ... bit 6 Sunday, MySQL's WEEKDAY()) until RepeatUntil; weAndMe's daily /
    -- monthly / yearly are not needed by a club.
    --
    -- EXCEPTIONS (EventExceptions, by the occurrence's ORIGINAL day = OccurDate): a new wall-clock start (and end; else the
    -- series' length), a place (PlaceSet), a note, or Cancelled with a reason. A cancelled EVENT cancels every occurrence
    -- with its own reason. A moved occurrence may have moved up to 7 days: the series is expanded 7 days either side of the
    -- window and kept by the day it now starts on.
    -- NO PRIVACY HERE and no result sets: the callers decide who may see what and read the table themselves.
    DECLARE myfrom, myto DATE;
    DROP TEMPORARY TABLE IF EXISTS `tmpEventOcc`;
    CREATE TEMPORARY TABLE `tmpEventOcc` (
        `EventID`      int(11) UNSIGNED NOT NULL,
        `ClubID`       int(11) UNSIGNED NOT NULL,
        `OccurDate`    date NOT NULL,
        `StartLocal`   datetime NOT NULL,
        `EndLocal`     datetime NOT NULL,
        `StartUtc`     datetime NOT NULL,
        `EndUtc`       datetime NOT NULL,
        `Cancelled`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `CancelReason` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Changed`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        `PlaceID`      int(11) UNSIGNED NULL DEFAULT NULL,
        `PlaceText`    varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Note`         varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        PRIMARY KEY (`EventID`, `OccurDate`),
        KEY `IX_tmpEventOcc_Start` (`StartUtc`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 400 THEN
        LEAVE MyProc;
    END IF;
    SET myfrom = _From - INTERVAL 7 DAY, myto = _To + INTERVAL 7 DAY;
    INSERT INTO `tmpEventOcc` (`EventID`, `ClubID`, `OccurDate`, `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`, `Cancelled`, `CancelReason`,
            `Changed`, `PlaceID`, `PlaceText`, `Note`)
    WITH RECURSIVE `days` (`d`) AS (
        SELECT myfrom UNION ALL SELECT `d` + INTERVAL 1 DAY FROM `days` WHERE `d` < myto
    )
    SELECT o.`EventID`, o.`ClubID`, o.`OccurDate`, o.`S`, o.`E`,
           CONVERT_TZ(o.`S`, 'Europe/Zagreb', 'UTC'), CONVERT_TZ(o.`E`, 'Europe/Zagreb', 'UTC'),
           o.`Cancelled`, o.`CancelReason`, o.`Changed`, o.`PlaceID`, o.`PlaceText`, o.`Note`
    FROM (
        SELECT e.`EventID`, e.`ClubID`, dd.`d` AS `OccurDate`,
            IFNULL(x.`StartLocal`, TIMESTAMP(dd.`d`, TIME(e.`StartLocal`))) AS `S`,
            -- every occurrence keeps the first one's WALL-CLOCK length; a moved one its own end, else that length
            IF(x.`StartLocal` IS NOT NULL,
               IFNULL(x.`EndLocal`, x.`StartLocal` + INTERVAL TIMESTAMPDIFF(MINUTE, e.`StartLocal`, e.`EndLocal`) MINUTE),
               TIMESTAMP(dd.`d`, TIME(e.`StartLocal`)) + INTERVAL TIMESTAMPDIFF(MINUTE, e.`StartLocal`, e.`EndLocal`) MINUTE) AS `E`,
            IF(e.`CancelledAt` IS NOT NULL OR IFNULL(x.`Cancelled`, 0) = 1, 1, 0) AS `Cancelled`,
            CASE WHEN e.`CancelledAt` IS NOT NULL THEN e.`CancelReason` WHEN IFNULL(x.`Cancelled`, 0) = 1 THEN x.`CancelReason` ELSE '' END AS `CancelReason`,
            IF(x.`EventID` IS NOT NULL AND (x.`StartLocal` IS NOT NULL OR x.`PlaceSet` = 1 OR x.`Note` IS NOT NULL), 1, 0) AS `Changed`,
            IF(IFNULL(x.`PlaceSet`, 0) = 1, x.`PlaceID`, e.`PlaceID`) AS `PlaceID`,
            IF(IFNULL(x.`PlaceSet`, 0) = 1, x.`PlaceText`, e.`PlaceText`) AS `PlaceText`,
            IFNULL(x.`Note`, e.`Note`) AS `Note`
        FROM `Events` e
        INNER JOIN `days` dd
            ON dd.`d` >= DATE(e.`StartLocal`)
           AND dd.`d` <= IF(e.`RepeatDays` = 0, DATE(e.`StartLocal`), e.`RepeatUntil`)
           AND (e.`RepeatDays` = 0 OR (e.`RepeatDays` & (1 << WEEKDAY(dd.`d`))) <> 0)
        LEFT JOIN `EventExceptions` x ON x.`EventID` = e.`EventID` AND x.`OccurDate` = dd.`d`
        WHERE e.`DeletedAt` IS NULL
          AND (_ClubID = 0 OR e.`ClubID` = _ClubID)
          AND (_EventID = 0 OR e.`EventID` = _EventID)
          -- a single event outside the window, or a series that ended before it, offers nothing
          AND DATE(e.`StartLocal`) <= myto
          AND IF(e.`RepeatDays` = 0, DATE(e.`StartLocal`), e.`RepeatUntil`) >= myfrom
    ) o
    WHERE DATE(o.`S`) BETWEEN _From AND _To;
END $$

DELIMITER ;
