USE `naTerenu`;
DROP PROCEDURE IF EXISTS `JobRunClaim`;
DELIMITER $$
CREATE PROCEDURE `JobRunClaim`(
    IN _JobKey  VARCHAR(40),        -- the step: 's3-sweep', 'mail-log-prune', ... (JobsService)
    IN _RunDate DATE,               -- the job's day (Zagreb's today, or a test's "as of" day)
    IN _Force   TINYINT UNSIGNED,   -- 1 = a run asked for by hand (the console, a test): runs again on a day already done
    IN _RunBy   VARCHAR(80)         -- host:pid
)
MyProc:BEGIN
    -- THE DAILY STEPS' LOCK (common/jobs; iZgrada's JobRunClaim; JobRuns): may this process
    -- run this step for this day? ONE statement decides, so two API processes that start together cannot both run it:
    --   * the first claim of a day INSERTs the row (the primary key lets one through);
    --   * a day whose run has been "running" for an hour is taken over (its process died);
    --   * a FAILED day is tried again after 30 minutes (the timer asks every 10);
    --   * a forced run takes a day that is done (or failed) again -- never one running right now.
    -- The steps are idempotent on their own, so a second run of a day sends nothing new; this only keeps two runs from
    -- overlapping. Sets: run { Claimed 1|0, Reason running|done|failed (why not) }.
    DECLARE myclaimed TINYINT UNSIGNED DEFAULT 0;
    DECLARE myreason VARCHAR(10) DEFAULT '';
    INSERT IGNORE INTO `JobRuns` (`JobKey`, `RunDate`, `Status`, `Forced`, `Runs`, `RunBy`, `StartedAt`)
        VALUES (_JobKey, _RunDate, 'running', IFNULL(_Force, 0), 1, LEFT(IFNULL(_RunBy, ''), 80), NOW());
    IF ROW_COUNT() = 1 THEN
        SET myclaimed = 1;
    ELSE
        UPDATE `JobRuns`
            SET `Status` = 'running', `Forced` = IFNULL(_Force, 0), `Runs` = `Runs` + 1, `RunBy` = LEFT(IFNULL(_RunBy, ''), 80),
                `StartedAt` = NOW(), `FinishedAt` = NULL
            WHERE `JobKey` = _JobKey AND `RunDate` = _RunDate
              AND ((`Status` = 'running' AND `StartedAt` < NOW() - INTERVAL 60 MINUTE)
                   OR (`Status` = 'failed' AND `StartedAt` < NOW() - INTERVAL 30 MINUTE)
                   OR (IFNULL(_Force, 0) = 1 AND `Status` <> 'running'));
        IF ROW_COUNT() = 1 THEN
            SET myclaimed = 1;
        ELSE
            SET myreason = IFNULL((SELECT `Status` FROM `JobRuns` WHERE `JobKey` = _JobKey AND `RunDate` = _RunDate), '');
        END IF;
    END IF;
    SELECT 'run' AS _set, myclaimed AS `Claimed`, myreason AS `Reason`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
