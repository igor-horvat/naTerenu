USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SessionDenylistGet`;
DELIMITER $$
CREATE PROCEDURE `SessionDenylistGet`()
MyProc:BEGIN
    -- The token identities AuthGuard must refuse right now: revoked and not yet
    -- expired. Normally zero rows; read at most every 10 s (SessionDenylistService).
    SELECT `Jti`
        FROM `UserSessions`
        WHERE `RevokedAt` IS NOT NULL
          AND `ExpiresAt` > NOW();
END $$
DELIMITER ;
