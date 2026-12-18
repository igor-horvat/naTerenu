USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PushTokenDeleteByValue`;
DELIMITER $$
CREATE PROCEDURE `PushTokenDeleteByValue`(
    IN _PushToken VARCHAR(255)
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    -- Used by the server when Expo reports DeviceNotRegistered for a token —
    -- removes the stale token regardless of which user it belonged to.
    DELETE FROM UserDeviceTokens
    WHERE `PushToken` = _PushToken;

    SELECT mycode AS exit_code;
END
