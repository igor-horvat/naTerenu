USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportClaim`;
DELIMITER $$
CREATE PROCEDURE `ClubExportClaim`()
MyProc:BEGIN
    -- THE JOBS WORKER takes the next club export (task 26; the minute job `club-exports`): ONE AT A TIME (the oldest queued),
    -- marked running with a try counted. A run older than an hour went with a restart: back to queued (three tries, then
    -- ClubExportFail marks it failed). No caller, no access check: the requester's rights are asked again by ClubExportData and by
    -- every module proc the builder calls AS THE REQUESTER.
    -- Set: job { ExportID, ClubID, Kind, WithSensitive, RequestedByUserID, RequestedByName, ShortName } (none = nothing to do).
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET myid = 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubExportClaim: ', IFNULL(@myerr, '')), 100));
        SELECT 118007 AS exit_code;
    END;
    START TRANSACTION;
    UPDATE `ClubExports` SET `Status` = 'queued'
        WHERE `Status` = 'running' AND `ClaimedAt` < NOW() - INTERVAL 1 HOUR AND `Tries` < 3;
    UPDATE `ClubExports` SET `Status` = 'failed', `ErrorCode` = IFNULL(`ErrorCode`, 118007)
        WHERE `Status` = 'running' AND `ClaimedAt` < NOW() - INTERVAL 1 HOUR AND `Tries` >= 3;
    SELECT x.`ExportID` INTO myid FROM `ClubExports` x
        WHERE x.`Status` = 'queued' ORDER BY x.`ExportID` LIMIT 1 FOR UPDATE;
    IF IFNULL(myid, 0) > 0 THEN
        UPDATE `ClubExports` SET `Status` = 'running', `ClaimedAt` = NOW(), `Tries` = `Tries` + 1 WHERE `ExportID` = myid;
    END IF;
    COMMIT;
    SELECT 'job' AS _set, x.`ExportID`, x.`ClubID`, x.`Kind`, x.`WithSensitive`, x.`RequestedByUserID`, x.`RequestedByName`, x.`Tries`,
        c.`ShortName`
    FROM `ClubExports` x INNER JOIN `Clubs` c ON c.`ClubID` = x.`ClubID`
    WHERE x.`ExportID` = myid;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
