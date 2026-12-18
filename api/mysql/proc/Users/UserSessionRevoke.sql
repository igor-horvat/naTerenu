USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSessionRevoke`;
DELIMITER $$
CREATE PROCEDURE `UserSessionRevoke`(
    IN _UserID    INT UNSIGNED,
    IN _SessionID INT UNSIGNED
)
MyProc:BEGIN
    -- Sign out ONE of your own devices ("the phone I gave my child"). Another
    -- account's session, an unknown one or one already ended is "not found" (115657).
    DECLARE myrevoked INT UNSIGNED DEFAULT 0;
    UPDATE `UserSessions`
        SET `RevokedAt` = NOW(), `RevokedByUserID` = _UserID
        WHERE `SessionID` = _SessionID AND `UserID` = _UserID
          AND `RevokedAt` IS NULL AND `ExpiresAt` > NOW();
    SET myrevoked = ROW_COUNT();
    IF myrevoked = 0 THEN
        SELECT 115657 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT myrevoked AS `SessionsRevoked`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
