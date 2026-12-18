USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PushTokenGetForUser`;
DELIMITER $$
CREATE PROCEDURE `PushTokenGetForUser`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    SELECT
        `UserDeviceTokenID`,
        `UserID`,
        `PushToken`,
        `Platform`,
        `DeviceID`,
        `AppVersion`,
        `LastSeenLC`
    FROM UserDeviceTokens
    WHERE `UserID` = _UserID;

    SELECT mycode AS exit_code;
END
