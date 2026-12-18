USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryFileDelete`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryFileDelete`(
    IN _UserID INT UNSIGNED,
    IN _FileID INT UNSIGNED
)
MyProc:BEGIN
    -- TAKE A WRONG ATTACHMENT OFF AN ENTRY (task 22): THE TREASURER OR THE PRESIDENT, ONLY WHILE THE ENTRY'S MONTH IS OPEN (117940:
    -- in a closed month the attachment stays with its entry). The row goes; the file is deleted by the API (and by the sweep if
    -- that fails: no row points at it any more). Audited by the controller (treasury.file-delete).
    -- Codes: 117921 | 117002 | 117401 | 117003 | 117004 | 117940 | 117949.  Sets: file { FileID, EntryID, ClubID, S3Key }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myentry, myacc, mytoacc INT UNSIGNED DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE mykey VARCHAR(300) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubTreasuryFileDelete: ', IFNULL(@myerr, '')), 100));
        SELECT 117949 AS exit_code;
    END;
    SELECT f.`ClubID`, f.`EntryID`, f.`S3Key`, e.`AccountID`, IFNULL(e.`ToAccountID`, 0), e.`EntryDate` INTO myclub, myentry, mykey, myacc, mytoacc, myday
        FROM `TreasuryFiles` f INNER JOIN `TreasuryEntries` e ON e.`EntryID` = f.`EntryID` WHERE f.`FileID` = _FileID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TreasuryAccess`(_UserID, myclub, 1, mycode);
    IF mycode = 117001 THEN
        SELECT 117921 AS exit_code; LEAVE MyProc;
    END IF;
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `MonthClosings` mc WHERE mc.`AccountID` IN (myacc, mytoacc) AND mc.`Month` >= DATE_FORMAT(myday, '%Y%m')) THEN
        SELECT 117940 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    DELETE FROM `TreasuryFiles` WHERE `FileID` = _FileID;
    COMMIT;
    SELECT 'file' AS _set, _FileID AS `FileID`, myentry AS `EntryID`, myclub AS `ClubID`, mykey AS `S3Key`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
