USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AppConfigGet`;
DELIMITER $$
CREATE PROCEDURE `AppConfigGet`()
MyProc:BEGIN
    SELECT `ConfigKey`, `ConfigValue`
    FROM `AppConfig`;

    SELECT 0 AS exit_code;
END $$
DELIMITER ;
