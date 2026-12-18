USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PushTokenDelete`;
DELIMITER $$
CREATE PROCEDURE `PushTokenDelete`(
    IN _UserID    INT UNSIGNED,
    IN _PushToken VARCHAR(255)
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;

    DELETE FROM UserDeviceTokens
    WHERE `UserID` = _UserID AND `PushToken` = _PushToken;

    SELECT mycode AS exit_code;
END
