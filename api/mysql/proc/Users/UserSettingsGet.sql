USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSettingsGet`;
DELIMITER $$
CREATE PROCEDURE `UserSettingsGet`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- Create row with defaults if this user has no settings yet
    INSERT IGNORE INTO `UserSettings` (`UserID`) VALUES (_UserID);

    SELECT
        `LangID`,
        `ThemeID`,
        `PushNotifications`,
        `AlertSounds`,
        `FontSizeID`
    FROM `UserSettings`
    WHERE `UserID` = _UserID
    LIMIT 1;

    SELECT 0 AS exit_code;
END $$
DELIMITER ;
