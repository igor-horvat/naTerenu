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
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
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
