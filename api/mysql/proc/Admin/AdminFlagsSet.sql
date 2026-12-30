USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminFlagsSet`;
DELIMITER $$
CREATE PROCEDURE `AdminFlagsSet`(
    IN _ActorUserID INT UNSIGNED,
    -- Only these three keys can be written here; NULL leaves one as it is.
    IN _MaintenanceEnabled TINYINT UNSIGNED,
    IN _MaintenanceMessage VARCHAR(255),
    -- The free beta (PLAN §4.0, §5.1): 1 = every free club gets everything (ClubEffectivePlanGet).
    IN _BetaAllFree        TINYINT UNSIGNED
)
MyProc:BEGIN
    -- The console's System page. Staff only (115202), checked here as well as by
    -- @Roles('admin'). Answers the values as they are now.
    -- TURNING beta_all_free OFF (task 84, PLAN §4.29) is refused with 117405 while a club that would lose something was not told at least 30
    -- days before (PlanLossFill; Pretplate lists them). Then nothing here is written.
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mynottold INT UNSIGNED DEFAULT 0;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF _BetaAllFree = 0 AND EXISTS (SELECT 1 FROM `AppConfig` g WHERE g.`ConfigKey` = 'beta_all_free' AND LOWER(TRIM(g.`ConfigValue`)) IN ('1', 'true', 'yes', 'on')) THEN
        CALL `PlanLossFill`(DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')));
        SET mynottold = (SELECT COUNT(*) FROM `tmpPlanLoss` t WHERE t.`IsTold` = 0);
        DROP TEMPORARY TABLE IF EXISTS `tmpPlanLoss`;
        IF mynottold > 0 THEN
            SELECT 117405 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    IF _MaintenanceEnabled IS NOT NULL THEN
        INSERT INTO `AppConfig` (`ConfigKey`, `ConfigValue`) VALUES ('maintenance_enabled', IF(_MaintenanceEnabled = 1, '1', '0'))
            ON DUPLICATE KEY UPDATE `ConfigValue` = VALUES(`ConfigValue`);
    END IF;
    IF _MaintenanceMessage IS NOT NULL THEN
        INSERT INTO `AppConfig` (`ConfigKey`, `ConfigValue`) VALUES ('maintenance_message', _MaintenanceMessage)
            ON DUPLICATE KEY UPDATE `ConfigValue` = VALUES(`ConfigValue`);
    END IF;
    IF _BetaAllFree IS NOT NULL THEN
        INSERT INTO `AppConfig` (`ConfigKey`, `ConfigValue`) VALUES ('beta_all_free', IF(_BetaAllFree = 1, '1', '0'))
            ON DUPLICATE KEY UPDATE `ConfigValue` = VALUES(`ConfigValue`);
    END IF;
    SELECT `ConfigKey`, `ConfigValue` FROM `AppConfig`
        WHERE `ConfigKey` IN ('maintenance_enabled', 'maintenance_message', 'beta_all_free');
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
