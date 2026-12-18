USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubImportCheckSave`;
DELIMITER $$
CREATE PROCEDURE `ClubImportCheckSave`(
    IN _UserID      INT UNSIGNED,
    IN _BatchID     INT UNSIGNED,
    IN _Mapping     JSON,             -- ["Name", "", "Oib", ...]: a field per column of the file
    IN _Remember    JSON,             -- { "<normalised header>": "<Field or ''>" }
    IN _New         INT UNSIGNED,
    IN _Changed     INT UNSIGNED,
    IN _Duplicate   INT UNSIGNED,
    IN _Wrong       INT UNSIGNED,
    IN _Skipped     INT UNSIGNED,
    IN _Warning     INT UNSIGNED,
    IN _Fingerprint CHAR(64)
)
MyProc:BEGIN
    -- A DRY RUN'S RESULT ON ITS BATCH, AND THE MAPPING REMEMBERED FOR THE CLUB (PLAN §4.1 step 3;
    -- task 09): THE PRESIDENT OR THE SECRETARY. The counts and the fingerprint are what the API
    -- worked out; "apply" must arrive at the same fingerprint. No member changes here.
    -- Codes: 117525 | 117002 | 117003 | 117004 | 117526 applied or abandoned already | 117010.
    -- Sets: batch { BatchID, ClubID, Status }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mybatch VARCHAR(10) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubImportCheckSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT b.`ClubID`, b.`Status` INTO myclub, mybatch FROM `ImportBatches` b WHERE b.`BatchID` = _BatchID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117525 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117525 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mybatch NOT IN ('uploaded', 'checked') THEN
        SELECT 117526 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Mapping IS NULL OR JSON_TYPE(_Mapping) <> 'ARRAY' OR _Remember IS NULL OR JSON_TYPE(_Remember) <> 'OBJECT'
       OR IFNULL(_Fingerprint, '') NOT REGEXP '^[0-9a-f]{64}$' THEN
        SELECT 117010 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `ImportBatches` b SET b.`Status` = 'checked', b.`Mapping` = _Mapping, b.`RowsNew` = IFNULL(_New, 0), b.`RowsChanged` = IFNULL(_Changed, 0),
        b.`RowsDuplicate` = IFNULL(_Duplicate, 0), b.`RowsWrong` = IFNULL(_Wrong, 0), b.`RowsSkipped` = IFNULL(_Skipped, 0),
        b.`RowsWarning` = IFNULL(_Warning, 0), b.`Fingerprint` = _Fingerprint, b.`CheckedAt` = NOW()
        WHERE b.`BatchID` = _BatchID;
    INSERT INTO `ImportMappings` (`ClubID`, `Header`, `Field`)
        SELECT myclub, LEFT(j.`h`, 80), LEFT(IFNULL(JSON_UNQUOTE(JSON_EXTRACT(_Remember, CONCAT('$."', j.`h`, '"'))), ''), 20)
        FROM JSON_TABLE(JSON_KEYS(_Remember), '$[*]' COLUMNS (`h` VARCHAR(100) PATH '$')) j
        WHERE j.`h` REGEXP '^[a-z0-9 ]{1,80}$'
        ON DUPLICATE KEY UPDATE `Field` = VALUES(`Field`);
    COMMIT;
    SELECT 'batch' AS _set, _BatchID AS `BatchID`, myclub AS `ClubID`, 'checked' AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
