USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSettingsSave`;
DELIMITER $$
CREATE PROCEDURE `UserSettingsSave`(
    IN _UserID            INT UNSIGNED,
    IN _LangID            TINYINT UNSIGNED,
    IN _ThemeID           TINYINT UNSIGNED,
    IN _PushNotifications TINYINT UNSIGNED,
    IN _AlertSounds       TINYINT UNSIGNED
)
MyProc:BEGIN
    INSERT INTO `UserSettings`
        (`UserID`, `LangID`, `ThemeID`, `PushNotifications`, `AlertSounds`)
    VALUES
        (_UserID, _LangID, _ThemeID, _PushNotifications, _AlertSounds)
    ON DUPLICATE KEY UPDATE
        `LangID`            = _LangID,
        `ThemeID`           = _ThemeID,
        `PushNotifications` = _PushNotifications,
        `AlertSounds`       = _AlertSounds;

    -- Keep Users table in sync (LangID / ThemeID still there for legacy)
    UPDATE `Users`
    SET `LangID` = _LangID, `ThemeID` = _ThemeID
    WHERE `UserID` = _UserID;

    SELECT 0 AS exit_code;
END $$
DELIMITER ;
