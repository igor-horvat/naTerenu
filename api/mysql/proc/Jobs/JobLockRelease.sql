USE `naTerenu`;
DROP PROCEDURE IF EXISTS `JobLockRelease`;
DELIMITER $$
CREATE PROCEDURE `JobLockRelease`(
    IN _JobKey  VARCHAR(40),
    IN _RunBy   VARCHAR(80),        -- only the holder frees it
    IN _Status  VARCHAR(10),        -- done | failed
    IN _Summary JSON
)
MyProc:BEGIN
    -- A minute job's run ended (JobLocks): record how, and free the lock -- only if this
    -- process still holds it (a holder whose lease ran out and was taken over frees nothing).
    -- Sets: none.
    UPDATE `JobLocks`
        SET `LockedBy` = '', `LockedUntil` = NULL, `LastFinishedAt` = UTC_TIMESTAMP(),
            `LastStatus` = IF(_Status = 'done', 'done', 'failed'), `LastSummary` = _Summary
        WHERE `JobKey` = _JobKey AND `LockedBy` = LEFT(IFNULL(_RunBy, ''), 80);
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
