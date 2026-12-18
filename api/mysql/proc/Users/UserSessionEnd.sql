USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserSessionEnd`;
DELIMITER $$
CREATE PROCEDURE `UserSessionEnd`(
    IN _UserID INT UNSIGNED,
    IN _Jti    VARCHAR(36)
)
MyProc:BEGIN
    -- Sign out the session whose token made the call (POST /user/sessions/current/revoke,
    -- the app's Sign out). Never refuses: nothing to end answers 0.
    DECLARE myrevoked INT UNSIGNED DEFAULT 0;
    IF _UserID IS NOT NULL AND _Jti IS NOT NULL AND TRIM(_Jti) <> '' THEN
        UPDATE `UserSessions`
            SET `RevokedAt` = NOW(), `RevokedByUserID` = _UserID
            WHERE `Jti` = _Jti AND `UserID` = _UserID AND `RevokedAt` IS NULL;
        SET myrevoked = ROW_COUNT();
    END IF;
    SELECT myrevoked AS `SessionsRevoked`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
