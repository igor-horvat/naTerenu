USE `naTerenu`;
DROP PROCEDURE IF EXISTS `JobLockClaim`;
DELIMITER $$
CREATE PROCEDURE `JobLockClaim`(
    IN _JobKey       VARCHAR(40),       -- the minute job: 'reminders', ... (JobsService)
    IN _RunBy        VARCHAR(80),       -- host:pid
    IN _LeaseSeconds INT UNSIGNED,      -- how long the holder may take before another may take over
    IN _EverySeconds INT UNSIGNED       -- 0 = every minute; else at most once per this many seconds (task 16:
                                        -- the hourly RSVP reminders), counted from the last start, in ANY process
)
MyProc:BEGIN
    -- THE MINUTE JOBS' LOCK (common/jobs; JobLocks; PLAN §5.11 "one job with a lock"): may this
    -- process run this job now? ONE UPDATE decides, so of two API processes only one passes:
    -- it takes a free row, or one whose lease ran out (its holder died). The row is made on the
    -- first claim. JobLockRelease frees it. A job with an interval (_EverySeconds) passes only when its
    -- last start is that long ago (30 s of slack for the minute timer), so an "hourly step" runs once an
    -- hour whichever process ticks. Sets: lock { Claimed 1|0, LockedBy (the holder) }.
    DECLARE myclaimed TINYINT UNSIGNED DEFAULT 0;
    INSERT IGNORE INTO `JobLocks` (`JobKey`) VALUES (_JobKey);
    UPDATE `JobLocks`
        SET `LockedBy` = LEFT(IFNULL(_RunBy, ''), 80),
            `LockedUntil` = UTC_TIMESTAMP() + INTERVAL LEAST(GREATEST(IFNULL(_LeaseSeconds, 300), 10), 3600) SECOND,
            `LastStartedAt` = UTC_TIMESTAMP(), `Runs` = `Runs` + 1
        WHERE `JobKey` = _JobKey AND (`LockedBy` = '' OR `LockedUntil` IS NULL OR `LockedUntil` < UTC_TIMESTAMP())
          AND (IFNULL(_EverySeconds, 0) = 0 OR `LastStartedAt` IS NULL
               OR `LastStartedAt` <= UTC_TIMESTAMP() - INTERVAL (LEAST(_EverySeconds, 86400) - 30) SECOND);
    IF ROW_COUNT() = 1 THEN
        SET myclaimed = 1;
    END IF;
    SELECT 'lock' AS _set, myclaimed AS `Claimed`, l.`LockedBy` FROM `JobLocks` l WHERE l.`JobKey` = _JobKey;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
