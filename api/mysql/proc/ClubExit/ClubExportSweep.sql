USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportSweep`;
DELIMITER $$
CREATE PROCEDURE `ClubExportSweep`()
MyProc:BEGIN
    -- A READY EXPORT PAST ITS DAYS (task 26; the minute job `club-exports` runs it): EXPIRED, its file's key handed back for the API to
    -- delete. THE ZIP IS A COPY of the club's records, made for a download -- not the records, which nothing deletes automatically
    -- (PLAN §9 question 19). The row stays (who asked, when, what went in).
    -- Set: files { ExportID, FileS3Key }.
    DROP TEMPORARY TABLE IF EXISTS `tmpExportSweep`;
    CREATE TEMPORARY TABLE `tmpExportSweep` (`ExportID` INT UNSIGNED NOT NULL PRIMARY KEY, `FileS3Key` VARCHAR(255) NOT NULL);
    INSERT INTO `tmpExportSweep` (`ExportID`, `FileS3Key`)
        SELECT x.`ExportID`, x.`FileS3Key` FROM `ClubExports` x
        WHERE x.`Status` = 'ready' AND x.`ExpiresAt` <= NOW() AND x.`FileS3Key` IS NOT NULL;
    UPDATE `ClubExports` x INNER JOIN `tmpExportSweep` t ON t.`ExportID` = x.`ExportID`
        SET x.`Status` = 'expired', x.`FileS3Key` = NULL;
    SELECT 'files' AS _set, t.`ExportID`, t.`FileS3Key` FROM `tmpExportSweep` t;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportSweep`;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
