USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionStart`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionStart`(
    IN _ClubID INT UNSIGNED,   -- one club; 0 = every active or paused club that has no row yet (the daily step)
    IN _Today  DATE            -- NULL = Zagreb's day
)
MyProc:BEGIN
    -- A CLUB'S FREE DAYS BEGIN (task 84, PLAN §4.29) when it goes active: AppConfig subscription_trial_days (60) from today; never before the
    -- day charging starts (the view ClubCover). Once per club: a second call changes nothing. Called by ClubGoActive, AdminClubStatusSet and
    -- the daily step. Internal; selects nothing.
    DECLARE mytoday DATE DEFAULT IFNULL(_Today, DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
    DECLARE mydays INT DEFAULT IFNULL((SELECT CAST(c.`ConfigValue` AS UNSIGNED) FROM `AppConfig` c WHERE c.`ConfigKey` = 'subscription_trial_days'), 60);
    INSERT IGNORE INTO `ClubSubscriptions` (`ClubID`, `FreeUntil`, `StartedAt`)
        SELECT c.`ClubID`, mytoday + INTERVAL mydays DAY, NOW() FROM `Clubs` c
        LEFT JOIN `ClubSubscriptions` s ON s.`ClubID` = c.`ClubID`
        WHERE s.`ClubID` IS NULL AND IF(IFNULL(_ClubID, 0) > 0, c.`ClubID` = _ClubID, c.`Status` IN ('active', 'paused'));
END $$

DELIMITER ;
