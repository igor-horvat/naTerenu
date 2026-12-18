USE `naTerenu`;
DROP procedure IF EXISTS `UserUpdatePassword`;
DELIMITER $$
CREATE PROCEDURE `UserUpdatePassword`(
    IN _UserID INT UNSIGNED,
    IN _Password VARCHAR(100), IN _Salt VARCHAR(25),
    -- The calling token's jti: that session stays signed in. NULL / '' = none kept.
    IN _KeepJti VARCHAR(36) )
MyProc:BEGIN
    -- PUT /user/password, after the API checked the CURRENT password (ownPassword).
    -- Since DB 21 (ported from busLine) it also SIGNS OUT EVERY OTHER SESSION of the
    -- account in the same transaction: a password is changed when somebody else may
    -- have it, and their session must not run on. A new PassUuid stops older tokens
    -- renewing as before. Refusals ROLLBACK; EXIT handler, atomic under a deadlock.
    -- Returns data[0] = { SessionsRevoked }, data[1] = exit_code (0 | 106701 | 10).
    DECLARE myuserid INT UNSIGNED DEFAULT NULL;
    DECLARE myrevoked INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SELECT 10 AS exit_code;
    END;

    START TRANSACTION;
    SELECT `UserID` INTO myuserid
        FROM Users WHERE `UserID` = _UserID
        LIMIT 1
        FOR UPDATE;
    IF myuserid IS NULL THEN
        ROLLBACK;
        SELECT 106701 AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE Users SET
        `Password` = _Password, `Salt` = _Salt,
        `PassUuid` = uuid(), `ExpireDate` = DATE_ADD(NOW(), INTERVAL 3 MONTH)
        WHERE `UserID` = myuserid;
    UPDATE `UserSessions`
        SET `RevokedAt` = NOW(), `RevokedByUserID` = myuserid
        WHERE `UserID` = myuserid AND `RevokedAt` IS NULL AND `ExpiresAt` > NOW()
          AND `Jti` <> COALESCE(_KeepJti, '');
    SET myrevoked = ROW_COUNT();
    COMMIT;

    SELECT myrevoked AS `SessionsRevoked`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
