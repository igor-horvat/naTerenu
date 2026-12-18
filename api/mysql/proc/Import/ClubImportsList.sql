USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubImportsList`;
DELIMITER $$
CREATE PROCEDURE `ClubImportsList`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE IMPORT LOG (task 09): the club's applied imports, newest first -- the counts, who and
    -- when, whether rows were refused and whether the file is still kept (their download needs
    -- it). THE PRESIDENT OR THE SECRETARY.
    -- Codes: 117001 | 117002.
    -- Sets: batches [{ BatchID, FileName, Format, RowsTotal, RowsNew, RowsChanged, RowsDuplicate, RowsWrong, RowsSkipped,
    --                  RowsWarning, RefusedRows, FileKept, ByName, AppliedAt }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'batches' AS _set, b.`BatchID`, b.`FileName`, b.`Format`, b.`RowsTotal`, b.`RowsNew`, b.`RowsChanged`, b.`RowsDuplicate`, b.`RowsWrong`,
           b.`RowsSkipped`, b.`RowsWarning`, IFNULL(JSON_LENGTH(b.`Refused`), 0) AS `RefusedRows`,
           IF(b.`FileS3Key` IS NULL OR b.`FileS3Key` = '', 0, 1) AS `FileKept`, b.`ByName`, b.`AppliedAt`
        FROM `ImportBatches` b WHERE b.`ClubID` = _ClubID AND b.`Status` = 'applied'
        ORDER BY b.`BatchID` DESC LIMIT 200;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
