USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSessionRefresh`;
DELIMITER $$
CREATE PROCEDURE `UserSessionRefresh`(
    IN _Jti       VARCHAR(36),
    IN _ExpiresAt DATETIME
)
MyProc:BEGIN
    -- GET /refresh/token: the same session, a later expiry. Never extends a revoked
    -- one and never moves an expiry backwards. No result set.
    IF _Jti IS NULL OR TRIM(_Jti) = '' OR _ExpiresAt IS NULL THEN
        LEAVE MyProc;
    END IF;
    UPDATE `UserSessions`
        SET `ExpiresAt` = _ExpiresAt
        WHERE `Jti` = _Jti
          AND `RevokedAt` IS NULL
          AND `ExpiresAt` < _ExpiresAt;
END $$
DELIMITER ;
