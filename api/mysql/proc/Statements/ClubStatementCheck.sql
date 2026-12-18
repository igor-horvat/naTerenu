USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatementCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubStatementCheck`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Sha    CHAR(64)              -- the uploaded file's SHA-256 ('' = not asked)
)
MyProc:BEGIN
    -- "MAY I IMPORT A STATEMENT HERE, AND INTO WHICH ACCOUNT" (PLAN §4.5 step 1; task 14), asked BEFORE
    -- the uploaded file is stored: THE TREASURER OR THE PRESIDENT of a club that may be written to.
    -- Answers the club's accounts (the file's IBAN must be one of them), the remembered CSV mappings,
    -- and whether THIS FILE was imported already (the same file twice adds nothing).
    -- Codes: 117001 | 117002 | 117003 | 117004.
    -- Sets: club { ClubID, Status }, accounts, mappings, known { StatementID } (none = new).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'club' AS _set, _ClubID AS `ClubID`, mystatus AS `Status`;
    SELECT 'accounts' AS _set, b.`BankAccountID`, b.`Iban`, b.`BankName`, b.`HolderName`, b.`IsDefault`, b.`Active`
        FROM `ClubBankAccounts` b WHERE b.`ClubID` = _ClubID ORDER BY b.`IsDefault` DESC, b.`BankAccountID`;
    SELECT 'mappings' AS _set, k.`MappingID`, k.`BankName`, k.`HeaderKey`, k.`Columns`, k.`HeaderRow`
        FROM `CsvMappings` k WHERE k.`ClubID` = _ClubID ORDER BY k.`DateLC` DESC;
    SELECT 'known' AS _set, s.`StatementID` FROM `BankStatements` s WHERE s.`ClubID` = _ClubID AND s.`FileSha256` = IFNULL(_Sha, '') LIMIT 1;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
