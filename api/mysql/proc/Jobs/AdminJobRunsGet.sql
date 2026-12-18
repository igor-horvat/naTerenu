USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminJobRunsGet`;
DELIMITER $$
CREATE PROCEDURE `AdminJobRunsGet`(
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- The console's jobs page: the daily steps' runs of the last 60 days (and any "as of" day of a test), newest first,
    -- and every minute job's lock; the API joins them to its registered jobs. Staff only (115202).
    -- Sets: runs { JobKey, RunDate, Status, Forced, Runs, RunBy, StartedAt, FinishedAt, Summary },
    --       locks { JobKey, LockedBy, LockedUntil, Runs, LastStartedAt, LastFinishedAt, LastStatus, LastSummary }.
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SELECT 115202 AS exit_code;
        LEAVE MyProc;
    END IF;
    SELECT 'runs' AS _set, j.`JobKey`, j.`RunDate`, j.`Status`, j.`Forced`, j.`Runs`, j.`RunBy`, j.`StartedAt`, j.`FinishedAt`, j.`Summary`
        FROM `JobRuns` j
        WHERE j.`StartedAt` >= NOW() - INTERVAL 60 DAY
        ORDER BY j.`StartedAt` DESC, j.`RunDate` DESC
        LIMIT 1000;
    SELECT 'locks' AS _set, l.`JobKey`, l.`LockedBy`, l.`LockedUntil`, l.`Runs`, l.`LastStartedAt`, l.`LastFinishedAt`,
            l.`LastStatus`, l.`LastSummary`
        FROM `JobLocks` l ORDER BY l.`JobKey`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
