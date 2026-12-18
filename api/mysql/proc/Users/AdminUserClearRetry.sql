USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminUserClearRetry`;
DELIMITER $$
CREATE PROCEDURE `AdminUserClearRetry`(
    IN _ActorUserID  INT UNSIGNED,      -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _TargetUserID INT UNSIGNED
)
MyProc:BEGIN
    -- ADMIN ONLY. Clears the failed sign-in counter (busLine's AdminUserClearRetry,
    -- 2026-10-13). UserGetByEmail refuses every sign-in once RetryNr is over 10
    -- (100203) and nothing ever lowers it again except a successful sign-in -- which
    -- that refusal makes impossible. Before this the way back was a hand-typed UPDATE.
    --
    -- Not for an erased account: its tombstone has nothing to sign in to.
    -- Exit codes: 0 ok | 115203 caller is not an admin | 115204 no such user (or erased).
    -- Answers { RetryNrBefore }.

    DECLARE mycode INT DEFAULT 0;
    DECLARE myactorrole TINYINT UNSIGNED DEFAULT 255;
    DECLARE mybefore    INT DEFAULT NULL;

    SELECT `Role` INTO myactorrole
        FROM Users WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT `RetryNr` INTO mybefore FROM Users WHERE `UserID` = _TargetUserID AND `DeletedAt` IS NULL LIMIT 1;
    IF mybefore IS NULL
    THEN
        SET mycode = 115204;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE Users SET `RetryNr` = 0 WHERE `UserID` = _TargetUserID;
    SELECT mybefore AS `RetryNrBefore`;
    SELECT mycode AS exit_code;
END $$
DELIMITER ;
