USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AppConfigFlagsGet`;
DELIMITER $$
CREATE PROCEDURE `AppConfigFlagsGet`()
MyProc:BEGIN
    -- The runtime switches, in one round trip, read through
    -- RuntimeFlagsService's 10-second cache. No actor and no guard: they are not secrets
    -- (an app has to be told it is in maintenance). A missing row means "off".
    SELECT `ConfigKey`, `ConfigValue`
        FROM `AppConfig`
        WHERE `ConfigKey` IN ('maintenance_enabled', 'maintenance_message', 'beta_all_free');
END $$
DELIMITER ;
