USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PushTokenUpsert`;
DELIMITER $$
CREATE PROCEDURE `PushTokenUpsert`(
    IN _UserID     INT UNSIGNED,
    IN _PushToken  VARCHAR(255),
    IN _Platform   VARCHAR(10),
    IN _DeviceID   VARCHAR(100),
    IN _AppVersion VARCHAR(50)
)
MyProc:BEGIN
    DECLARE mycode   INT DEFAULT 0;
    DECLARE rollback INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION SET rollback = 1;

    START TRANSACTION;

    -- A device can only belong to one user at a time: if the same device reappears under a different user
    -- (account switch on the same phone), drop the old rows for that DeviceID first.
    IF _DeviceID IS NOT NULL AND _DeviceID <> '' THEN
        DELETE FROM UserDeviceTokens
        WHERE `DeviceID` = _DeviceID AND `UserID` <> _UserID;
    END IF;

    -- Upsert by unique PushToken
    INSERT INTO UserDeviceTokens (`UserID`, `PushToken`, `Platform`, `DeviceID`, `AppVersion`, `LastSeenLC`)
    VALUES (_UserID, _PushToken, _Platform, _DeviceID, _AppVersion, NOW())
    ON DUPLICATE KEY UPDATE
        `UserID`     = _UserID,
        `Platform`   = _Platform,
        `DeviceID`   = _DeviceID,
        `AppVersion` = _AppVersion,
        `LastSeenLC` = NOW();

    IF rollback = 1 THEN
        SET mycode = 10;
        ROLLBACK;
    ELSE
        COMMIT;
    END IF;

    SELECT mycode AS exit_code;
END
