USE `naTerenu`;
DROP PROCEDURE IF EXISTS `JobRunFinish`;
DELIMITER $$
CREATE PROCEDURE `JobRunFinish`(
    IN _JobKey  VARCHAR(40),
    IN _RunDate DATE,
    IN _Status  VARCHAR(10),        -- done | failed
    IN _Summary JSON                -- the run's counts
)
MyProc:BEGIN
    -- A daily step's run ended (common/jobs; JobRuns): done or failed, with what it did. Sets: none.
    UPDATE `JobRuns` SET `Status` = IF(_Status = 'done', 'done', 'failed'), `FinishedAt` = NOW(), `Summary` = _Summary
        WHERE `JobKey` = _JobKey AND `RunDate` = _RunDate;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
