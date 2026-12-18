USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedHabits`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedHabits`(
    -- The local calendar date being queued for. Passed in rather than taken from
    -- CURDATE() so a catch-up run can queue a specific day, and so the caller --
    -- which knows about timezones -- decides which day it means.
    IN _ForDate DATE
)
MyProc:BEGIN
    -- Queues one reminder per habit that is due on _ForDate and has a time set.
    --
    -- Replaces Phase K's HabitRemindersDue poll. The difference that matters:
    -- ReminderTime is LOCAL wall clock, and this resolves it through
    -- Users.Timezone into a UTC FireAt. The old proc compared it against the
    -- server's clock, which is right in one country and silently three hours out
    -- in the next one -- and a habit reminder that arrives at the wrong time is
    -- how people learn to turn reminders off.
    --
    -- 'avoid' habits are queued too. There is nothing to nag about, but an
    -- encouragement at the hour somebody usually slips is the entire point of
    -- setting a time on one.
    --
    -- No "already done today" filter here: the check belongs at SEND time, not at
    -- queue time, because a habit queued at 07:00 for 21:00 may well be done by
    -- lunchtime. The worker re-checks before it pushes.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myday  DATE;

    SET myday = IFNULL(_ForDate, CURDATE());

    INSERT IGNORE INTO `ReminderQueue`
        (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT
        'habit',
        h.`HabitID`,
        0,                      -- personal: no household owns a habit
        h.`UserID`,
        IFNULL(
            CONVERT_TZ(TIMESTAMP(myday, h.`ReminderTime`),
                       IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`),
                       'UTC'),
            -- FALLBACK when CONVERT_TZ returns NULL, which it does whenever MySQL's
            -- timezone tables are not loaded (`mysql_tzinfo_to_sql`) or the stored zone
            -- name is unknown. This used to fall back to the LOCAL timestamp unchanged,
            -- which silently treats local time as UTC -- two hours wrong in CEST, and
            -- wrong by a whole working day for a distant user, with no error anywhere.
            -- Shifting by the SERVER's real offset is right for anyone in the server's
            -- zone and never worse than the old behaviour. bin/CheckDbTimezones.sh
            -- fails the build when the tables are missing, so this stays a safety net
            -- rather than the normal path.
            DATE_SUB(TIMESTAMP(myday, h.`ReminderTime`),
                     INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND)
        ),
        'push'
    FROM `Habits` h
    INNER JOIN `Users` u ON u.`UserID` = h.`UserID`
    INNER JOIN `UserSettings` s
        ON s.`UserID` = h.`UserID` AND s.`PushNotifications` = 1
    WHERE h.`IsArchived` = 0
      AND h.`ReminderTime` IS NOT NULL
      AND CASE h.`Schedule`
            WHEN 'daily'    THEN 1
            WHEN 'weekdays' THEN IF(WEEKDAY(myday) <= 4, 1, 0)
            WHEN 'custom'   THEN IF((h.`CustomDays` & (1 << WEEKDAY(myday))) > 0, 1, 0)
            ELSE 1
          END = 1;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
