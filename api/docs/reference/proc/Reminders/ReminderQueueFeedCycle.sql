USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ReminderQueueFeedCycle`;
DELIMITER $$
CREATE PROCEDURE `ReminderQueueFeedCycle`()
MyProc:BEGIN
    -- Queues "your period may start in N days" (DB 54) for every reminder that comes
    -- due in the next 48 hours -- the birthday feeder's window, so a missed nightly run
    -- is caught up by the next one and the queue's unique key keeps a re-run a no-op.
    --
    -- WHEN: N = the person's setting cycle.remindDays (1, 2 or 3; 'off' = none) days
    -- before NextStart, CycleForecastFill's forecast -- the same day the screen shows.
    -- 09:00 in her own zone, converted to UTC here (the birthday rule and fallback).
    --
    -- WHO: only the person herself, never anyone else in the family. HouseholdID 0:
    -- personal, like a habit. RefID = the PeriodID the forecast was made from, so a
    -- period logged in the meantime withdraws it at fire time (ReminderQueueClaim) and
    -- the next forecast is a new key. Push switched off = no reminder, as everywhere.
    DECLARE mycode INT DEFAULT 0;

    CALL `CycleForecastFill`(0);

    INSERT IGNORE INTO `ReminderQueue`
        (`Kind`, `RefID`, `HouseholdID`, `UserID`, `FireAt`, `Channel`)
    SELECT
        'cycle',
        r.`LastPeriodID`,
        0,
        r.`UserID`,
        IFNULL(
            CONVERT_TZ(TIMESTAMP(r.`Day`, '09:00:00'),
                       IF(u.`Timezone` = '', @@session.time_zone, u.`Timezone`),
                       'UTC'),
            -- FALLBACK when CONVERT_TZ returns NULL (no timezone tables, unknown zone):
            -- the SERVER's real offset, as ReminderQueueFeedBirthdays explains.
            DATE_SUB(TIMESTAMP(r.`Day`, '09:00:00'),
                     INTERVAL TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) SECOND)
        ),
        'push'
    FROM (
        SELECT f.`UserID`, f.`LastPeriodID`,
               DATE_SUB(f.`NextStart`, INTERVAL CAST(f.`RemindDays` AS UNSIGNED) DAY) AS `Day`
        FROM `tmpCycleForecast` f
        WHERE f.`RemindDays` IN ('1', '2', '3')
    ) AS r
    INNER JOIN `Users` u ON u.`UserID` = r.`UserID`
    INNER JOIN `UserSettings` s
        ON s.`UserID` = r.`UserID` AND s.`PushNotifications` = 1
    WHERE r.`Day` BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 2 DAY);

    DROP TEMPORARY TABLE IF EXISTS `tmpCycleForecast`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
