USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSessionRevokeOthers`;
DELIMITER $$
CREATE PROCEDURE `UserSessionRevokeOthers`(
    IN _UserID  INT UNSIGNED,
    -- The calling token's jti: that session stays. NULL / '' signs out every one.
    IN _KeepJti VARCHAR(36)
)
MyProc:BEGIN
    -- "Sign out everywhere else". Answers how many were ended (0 is not an error).
    UPDATE `UserSessions`
        SET `RevokedAt` = NOW(), `RevokedByUserID` = _UserID
        WHERE `UserID` = _UserID AND `RevokedAt` IS NULL AND `ExpiresAt` > NOW()
          AND `Jti` <> COALESCE(_KeepJti, '');
    SELECT ROW_COUNT() AS `SessionsRevoked`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
