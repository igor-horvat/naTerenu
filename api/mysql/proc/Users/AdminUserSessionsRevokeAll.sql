USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminUserSessionsRevokeAll`;
DELIMITER $$
CREATE PROCEDURE `AdminUserSessionsRevokeAll`(
    IN _ActorUserID  INT UNSIGNED,      -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _TargetUserID INT UNSIGNED
)
MyProc:BEGIN
    -- ADMIN ONLY. "Sign this person out everywhere" (busLine's AdminUserSessionRevokeAll,
    -- 2026-10-13): a lost phone, a shared tablet, a password they think somebody has.
    -- REVOKES, never deletes: a deleted live row would drop off the denylist and its
    -- token would work again. The caller invalidates SessionDenylistService after.
    --
    -- Exit codes: 0 ok | 115203 caller is not an admin | 115204 no such user.
    -- Answers { SessionsRevoked } -- 0 is not an error.

    DECLARE mycode INT DEFAULT 0;
    DECLARE myactorrole TINYINT UNSIGNED DEFAULT 255;
    DECLARE myexists    INT UNSIGNED DEFAULT 0;

    SELECT `Role` INTO myactorrole
        FROM Users WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT COUNT(*) INTO myexists FROM Users WHERE `UserID` = _TargetUserID;
    IF myexists = 0
    THEN
        SET mycode = 115204;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `UserSessions`
        SET `RevokedAt` = NOW(), `RevokedByUserID` = _ActorUserID
        WHERE `UserID` = _TargetUserID AND `RevokedAt` IS NULL AND `ExpiresAt` > NOW();
    SELECT ROW_COUNT() AS `SessionsRevoked`;
    SELECT mycode AS exit_code;
END $$
DELIMITER ;
