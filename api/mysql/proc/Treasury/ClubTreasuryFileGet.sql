USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryFileGet`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryFileGet`(
    IN _UserID INT UNSIGNED,
    IN _FileID INT UNSIGNED
)
MyProc:BEGIN
    -- AN ENTRY'S ATTACHMENT, TO OPEN (task 22): THE TREASURER OR THE PRESIDENT of its club; the API streams it from the private store.
    -- Codes: 117921 | 117002 | 117401.  Sets: file { FileID, EntryID, ClubID, S3Key, FileName, MimeType, Bytes }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT f.`ClubID` INTO myclub FROM `TreasuryFiles` f WHERE f.`FileID` = _FileID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccess`(_UserID, myclub, 0, mycode);
    IF mycode = 117001 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, f.`FileID`, f.`EntryID`, f.`ClubID`, f.`S3Key`, f.`FileName`, f.`MimeType`, f.`Bytes` FROM `TreasuryFiles` f WHERE f.`FileID` = _FileID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
