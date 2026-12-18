USE `weAndMe`;
DROP PROCEDURE IF EXISTS `EventOccurrencesFill`;
DELIMITER $$
CREATE PROCEDURE `EventOccurrencesFill`(
    -- 0 = every household (the reminder feeder); otherwise one.
    IN _HouseholdID INT UNSIGNED,
    -- 0 = every event; otherwise one (a reminder re-fed after an edit).
    IN _EventID     INT UNSIGNED,
    IN _From        DATE,
    IN _To          DATE
)
MyProc:BEGIN
    -- THE ONE PLACE RECURRENCE IS EXPANDED. Fills the session's TEMPORARY table
    -- tmpEventOcc with every occurrence of every live event whose START falls on a
    -- day in [_From, _To]. EventsGetRange draws from it and ReminderQueueFeedEvents
    -- queues from it, so the calendar and the reminders can never disagree about
    -- when something happens. Nothing is materialised in Events.
    --
    -- NO PRIVACY HERE and no result sets: callers join Calendars for who may see
    -- what, and read the table themselves.
    --
    -- THE BUG THIS REPLACES: the expansion used to count steps from the event's
    -- FIRST occurrence and cap the count by the window's length -- so a weekly event
    -- vanished from a six-week agenda about six weeks after it started, and from the
    -- December view of anything that began in September. Each event now starts
    -- counting at the step just before the window (`base`), and the cap applies from
    -- there. Occurrences are still computed from StartsAt each time, so a monthly
    -- event on the 31st is the 30th in April and the 31st again in May.
    DROP TEMPORARY TABLE IF EXISTS `tmpEventOcc`;
    CREATE TEMPORARY TABLE `tmpEventOcc` (
        `EventID`    int(11) UNSIGNED NOT NULL,
        `OccurStart` datetime NOT NULL,
        `OccurEnd`   datetime NOT NULL,
        PRIMARY KEY (`EventID`, `OccurStart`)
    ) ENGINE=MEMORY;

    IF _From IS NULL OR _To IS NULL OR _To < _From THEN
        LEAVE MyProc;
    END IF;

    INSERT IGNORE INTO `tmpEventOcc` (`EventID`, `OccurStart`, `OccurEnd`)
    WITH RECURSIVE seq (n) AS (
        SELECT 0 UNION ALL SELECT n + 1 FROM seq WHERE n < 400
    )
    SELECT x.`EventID`, x.`OccurStart`,
           -- Every repeat keeps the original DURATION, not the original end time.
           DATE_ADD(x.`OccurStart`, INTERVAL x.`DurationMin` MINUTE)
    FROM (
        SELECT
            ev.`EventID`,
            ev.`RecurrenceUntil`,
            ev.`DurationMin`,
            CASE ev.`Recurrence`
                WHEN 'none'    THEN ev.`StartsAt`
                WHEN 'daily'   THEN DATE_ADD(ev.`StartsAt`, INTERVAL (ev.`base` + seq.n) DAY)
                WHEN 'weekly'  THEN DATE_ADD(ev.`StartsAt`, INTERVAL 7 * (ev.`base` + seq.n) DAY)
                WHEN 'monthly' THEN DATE_ADD(ev.`StartsAt`, INTERVAL (ev.`base` + seq.n) MONTH)
                ELSE                DATE_ADD(ev.`StartsAt`, INTERVAL (ev.`base` + seq.n) YEAR)
            END AS `OccurStart`
        FROM (
            SELECT
                e.`EventID`, e.`StartsAt`, e.`Recurrence`, e.`RecurrenceUntil`,
                TIMESTAMPDIFF(MINUTE, e.`StartsAt`, e.`EndsAt`) AS `DurationMin`,
                -- Steps from the first occurrence to just before the window; one
                -- step of slack so the window's first day is never skipped.
                GREATEST(0, CASE e.`Recurrence`
                    WHEN 'daily'   THEN DATEDIFF(_From, DATE(e.`StartsAt`))
                    WHEN 'weekly'  THEN FLOOR(DATEDIFF(_From, DATE(e.`StartsAt`)) / 7)
                    WHEN 'monthly' THEN TIMESTAMPDIFF(MONTH, DATE(e.`StartsAt`), _From)
                    WHEN 'yearly'  THEN TIMESTAMPDIFF(YEAR, DATE(e.`StartsAt`), _From)
                    ELSE 0
                END - 1) AS `base`
            FROM `Events` e
            WHERE e.`IsDeleted` = 0
              AND (_HouseholdID = 0 OR e.`HouseholdID` = _HouseholdID)
              AND (_EventID = 0 OR e.`EventID` = _EventID)
              -- A one-off outside the window, or a repeat that ended before it, has
              -- nothing to offer; skip it before the cross join multiplies it.
              AND DATE(e.`StartsAt`) <= _To
              AND (e.`Recurrence` <> 'none' OR DATE(e.`StartsAt`) >= _From)
              AND (e.`RecurrenceUntil` IS NULL OR e.`RecurrenceUntil` >= _From)
        ) AS ev
        CROSS JOIN seq
        WHERE (ev.`Recurrence` <> 'none' OR seq.n = 0)
          -- How many steps the window can hold, counted from `base` (plus slack).
          AND (ev.`Recurrence` <> 'daily'   OR seq.n <= DATEDIFF(_To, _From) + 2)
          AND (ev.`Recurrence` <> 'weekly'  OR seq.n <= (DATEDIFF(_To, _From) / 7) + 2)
          AND (ev.`Recurrence` <> 'monthly' OR seq.n <= (DATEDIFF(_To, _From) / 28) + 2)
          AND (ev.`Recurrence` <> 'yearly'  OR seq.n <= (DATEDIFF(_To, _From) / 365) + 2)
    ) AS x
    WHERE DATE(x.`OccurStart`) BETWEEN _From AND _To
      AND (x.`RecurrenceUntil` IS NULL OR DATE(x.`OccurStart`) <= x.`RecurrenceUntil`);
END $$
DELIMITER ;
