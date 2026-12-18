USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminConfigSet`;
DELIMITER $$
CREATE PROCEDURE `AdminConfigSet`(
    IN _ActorUserID INT UNSIGNED,
    IN _Key         VARCHAR(60),
    IN _Value       VARCHAR(200)
)
MyProc:BEGIN
    -- One AppConfig row, from the console's Configuration page (2026-10-13). Staff only
    -- (115203). The API decides WHICH keys and WHAT values (admin/configKeys.ts, 115205 /
    -- 115206 / 115207); this proc only refuses a key that does not exist (115205) -- it
    -- never creates one, so a typo cannot add a row the API would then read.
    -- Answers { ConfigKey, Before, After }.
    DECLARE myrole   TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mybefore VARCHAR(200) DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115203 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT `ConfigValue` INTO mybefore FROM `AppConfig` WHERE `ConfigKey` = _Key LIMIT 1;
    IF mybefore IS NULL THEN
        SELECT 115205 AS exit_code;
        LEAVE MyProc;
    END IF;
    UPDATE `AppConfig` SET `ConfigValue` = _Value WHERE `ConfigKey` = _Key;
    SELECT _Key AS `ConfigKey`, mybefore AS `Before`, _Value AS `After`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
