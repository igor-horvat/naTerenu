USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminConfigList`;
DELIMITER $$
CREATE PROCEDURE `AdminConfigList`(
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- The console's Configuration page (2026-10-13, from busLine): every AppConfig row
    -- with when it last changed. Staff only (115203). Nothing in AppConfig is a secret --
    -- the credentials live in .env -- so every row is listed; which ones may be WRITTEN is
    -- the API's list (admin/configKeys.ts).
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115203 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT `ConfigKey`, `ConfigValue`, `DateLC` FROM `AppConfig` ORDER BY `ConfigKey`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
