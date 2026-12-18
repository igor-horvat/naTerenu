USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubExportsList`;
DELIMITER $$
CREATE PROCEDURE `ClubExportsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- Postavke kluba > Izvoz (task 26): the club's exports (newest first) and the closing request, THE PRESIDENT's.
    -- An export with the sensitive data is downloadable by the president who asked for it only (ClubExportFileGet): `Mine`.
    -- Sets: club { ClubID, ShortName, Status }, exports [...], closure { the latest request } (none = no row).
    -- Codes: 117001 | 118001.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 OR mystatus = 'requested' THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 118001 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'club' AS _set, c.`ClubID`, c.`ShortName`, c.`Status` FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'exports' AS _set, x.`ExportID`, x.`Kind`, x.`WithSensitive`, x.`RequestedByName`, x.`RequestedAt`, x.`Status`, x.`ReadyAt`,
        x.`ExpiresAt`, x.`FileName`, x.`SizeBytes`, x.`Contents`, x.`ErrorCode`, x.`Downloads`, x.`LastDownloadAt`,
        IF(x.`RequestedByUserID` = _UserID, 1, 0) AS `Mine`,
        IF(x.`Status` = 'ready' AND x.`FileS3Key` IS NOT NULL AND x.`ExpiresAt` > NOW()
           AND (x.`WithSensitive` = 0 OR x.`RequestedByUserID` = _UserID), 1, 0) AS `CanDownload`
    FROM `ClubExports` x WHERE x.`ClubID` = _ClubID
    ORDER BY x.`ExportID` DESC LIMIT 50;
    SELECT 'closure' AS _set, k.`ClosureID`, k.`Status`, k.`Reason`, k.`AskedByName`, k.`AskedAt`, k.`ExportID`, k.`WithdrawnAt`, k.`ClosedAt`,
        x.`Status` AS `ExportStatus`
    FROM `ClubClosures` k LEFT JOIN `ClubExports` x ON x.`ExportID` = k.`ExportID`
    WHERE k.`ClubID` = _ClubID ORDER BY k.`ClosureID` DESC LIMIT 1;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
