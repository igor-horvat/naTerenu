USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportFileGet`;
DELIMITER $$
CREATE PROCEDURE `ClubExportFileGet`(
    IN _UserID   INT UNSIGNED,
    IN _ExportID INT UNSIGNED
)
MyProc:BEGIN
    -- THE DOWNLOAD of a club's export (task 26): a PRESIDENT of that club, the file still kept (ready, not past ExpiresAt). AN EXPORT
    -- WITH THE SENSITIVE DATA goes ONLY TO THE PRESIDENT WHO ASKED FOR IT (whose look the build logged as 'export'); to anybody else it
    -- is "not found". Counts the download; the API audits it (club.export-download) and streams the file from storage.
    -- Codes: 118003 no such export for you | 118004 not ready / expired.
    -- Set: file { ExportID, ClubID, FileS3Key, FileName, SizeBytes, WithSensitive }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myby INT UNSIGNED DEFAULT NULL;
    DECLARE mysens, myready TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    SELECT x.`ClubID`, x.`RequestedByUserID`, x.`WithSensitive`,
           IF(x.`Status` = 'ready' AND x.`FileS3Key` IS NOT NULL AND x.`ExpiresAt` > NOW(), 1, 0)
        INTO myclub, myby, mysens, myready
        FROM `ClubExports` x WHERE x.`ExportID` = _ExportID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118003 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF mypres = 0 OR (mysens = 1 AND NOT (myby <=> _UserID)) THEN
        SELECT 118003 AS exit_code; LEAVE MyProc;
    END IF;
    IF myready = 0 THEN
        SELECT 118004 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `ClubExports` SET `Downloads` = `Downloads` + 1, `LastDownloadAt` = NOW() WHERE `ExportID` = _ExportID;
    SELECT 'file' AS _set, x.`ExportID`, x.`ClubID`, x.`FileS3Key`, x.`FileName`, x.`SizeBytes`, x.`WithSensitive`
        FROM `ClubExports` x WHERE x.`ExportID` = _ExportID;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
