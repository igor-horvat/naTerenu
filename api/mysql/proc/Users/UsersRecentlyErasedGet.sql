USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UsersRecentlyErasedGet`;
DELIMITER $$
CREATE PROCEDURE `UsersRecentlyErasedGet`()
MyProc:BEGIN
    -- Accounts erased in the last 31 days, for the API's in-memory list of tokens
    -- it must refuse (ErasedAccountsRegistry, loaded at boot).
    --
    -- Why it exists: AuthGuard verifies a JWT and reads no Users row, so a token
    -- issued before an erasure would go on working for the rest of its life under
    -- the tombstone. The erase revokes the sessions too; this is the second lock.
    -- 31 days cover the longest token, the phone app's 30 (task 38; api/CLAUDE.md
    -- "Sessions", ERASED_LOOKBACK_DAYS in common/auth/sessionLifetime.ts -- change
    -- the two together). /refresh/token already refuses a tombstone (Activity 0).
    --
    -- NAMED, because it is empty for essentially every boot.
    DECLARE mycode INT DEFAULT 0;

    SELECT 'erased' AS _set, `UserID`
        FROM `Users`
        WHERE `DeletedAt` IS NOT NULL AND `DeletedAt` > NOW() - INTERVAL 31 DAY;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
