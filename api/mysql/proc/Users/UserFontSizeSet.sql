USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserFontSizeSet`;
DELIMITER $$
CREATE PROCEDURE `UserFontSizeSet`(
    IN _UserID     INT UNSIGNED,
    IN _FontSizeID TINYINT UNSIGNED
)
MyProc:BEGIN
    -- Text size, 0 small / 1 normal / 2 large (DB 23). Its own proc so UserSettingsSave's
    -- signature (and every caller of it) stays as it is.
    IF _FontSizeID IS NULL OR _FontSizeID > 2 THEN
        SELECT 115664 AS exit_code;
        LEAVE MyProc;
    END IF;
    INSERT INTO `UserSettings` (`UserID`, `FontSizeID`) VALUES (_UserID, _FontSizeID)
        ON DUPLICATE KEY UPDATE `FontSizeID` = _FontSizeID;
    SELECT _FontSizeID AS `FontSizeID`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
