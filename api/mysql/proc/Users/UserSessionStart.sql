USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSessionStart`;
DELIMITER $$
CREATE PROCEDURE `UserSessionStart`(
    IN _UserID     INT UNSIGNED,
    IN _DeviceID   VARCHAR(36),
    IN _Jti        VARCHAR(36),
    IN _ExpiresAt  DATETIME,
    IN _AppName    VARCHAR(50),
    IN _AppVersion VARCHAR(50)
)
MyProc:BEGIN
    -- POST /login: records the sign-in the new token names (ported from busLine).
    -- Best effort on the API side: a login whose row could not be written still
    -- signs in -- the token is then simply not revocable before it expires.
    -- Prunes sessions expired more than 7 days ago, 500 at a time. No result set.
    DECLARE myappname    VARCHAR(10) DEFAULT NULL;
    DECLARE myappversion VARCHAR(20) DEFAULT NULL;
    IF _UserID IS NULL OR _Jti IS NULL OR TRIM(_Jti) = '' OR _ExpiresAt IS NULL THEN
        LEAVE MyProc;
    END IF;
    SET myappname    = LEFT(LOWER(NULLIF(TRIM(COALESCE(_AppName, '')), '')), 10);
    SET myappversion = LEFT(NULLIF(TRIM(COALESCE(_AppVersion, '')), ''), 20);
    INSERT INTO `UserSessions`
        (`UserID`, `DeviceID`, `Jti`, `IssuedAt`, `ExpiresAt`, `AppName`, `AppVersion`)
    VALUES
        (_UserID, LEFT(COALESCE(_DeviceID, ''), 36), _Jti, NOW(), _ExpiresAt, myappname, myappversion)
    ON DUPLICATE KEY UPDATE
        `ExpiresAt`  = VALUES(`ExpiresAt`),
        `AppName`    = COALESCE(VALUES(`AppName`), `AppName`),
        `AppVersion` = COALESCE(VALUES(`AppVersion`), `AppVersion`);
    DELETE FROM `UserSessions`
        WHERE `ExpiresAt` < DATE_SUB(NOW(), INTERVAL 7 DAY)
        LIMIT 500;
END $$
DELIMITER ;
