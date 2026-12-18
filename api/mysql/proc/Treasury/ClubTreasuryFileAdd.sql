USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTreasuryFileAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubTreasuryFileAdd`(
    IN _UserID   INT UNSIGNED,
    IN _EntryID  INT UNSIGNED,
    IN _Check    TINYINT UNSIGNED,   -- 1 = may this caller attach a file here now? (asked BEFORE a byte is stored); 0 = record it
    IN _S3Key    VARCHAR(300),       -- treasury/<ClubID>/<uuid>.<ext>, stored by the API after the check
    IN _FileName VARCHAR(200),
    IN _Mime     VARCHAR(60),
    IN _Bytes    INT UNSIGNED
)
MyProc:BEGIN
    -- THE BILL'S PHOTO OR PDF ON AN ENTRY (PLAN §4.14 step 2; task 22): THE TREASURER OR THE PRESIDENT of the entry's club, while
    -- its month is OPEN (117927), at most 10 per entry (117938). The API sniffs the type and the size, asks with _Check 1, stores
    -- the file privately, then records it with _Check 0. Audited by the controller (treasury.file-add).
    -- Codes: 117921 | 117002 | 117401 | 117003 | 117004 | 117927 | 117938 | 117949.
    -- Sets: file { FileID, EntryID, ClubID, FileName } (the check: ok { ClubID }).
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myacc, mytoacc INT UNSIGNED DEFAULT 0;
    DECLARE myday DATE DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubTreasuryFileAdd: ', IFNULL(@myerr, '')), 100));
        SELECT 117949 AS exit_code;
    END;
    SELECT e.`ClubID`, e.`AccountID`, IFNULL(e.`ToAccountID`, 0), e.`EntryDate` INTO myclub, myacc, mytoacc, myday
        FROM `TreasuryEntries` e WHERE e.`EntryID` = _EntryID LIMIT 1;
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
        SELECT 117927 AS exit_code; LEAVE MyProc;
    END IF;
    IF (SELECT COUNT(*) FROM `TreasuryFiles` f WHERE f.`EntryID` = _EntryID) >= 10 THEN
        SELECT 117938 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Check, 0) = 1 THEN
        SELECT 'ok' AS _set, myclub AS `ClubID`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_S3Key, '') NOT LIKE CONCAT('treasury/', myclub, '/%') THEN
        SELECT 117938 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    INSERT INTO `TreasuryFiles` (`ClubID`, `EntryID`, `S3Key`, `FileName`, `MimeType`, `Bytes`, `UploadedByUserID`, `UploadedByName`)
        VALUES (myclub, _EntryID, _S3Key, LEFT(IFNULL(_FileName, ''), 200), LEFT(IFNULL(_Mime, ''), 60), IFNULL(_Bytes, 0), _UserID, IFNULL(mybyname, ''));
    COMMIT;
    SELECT 'file' AS _set, f.`FileID`, f.`EntryID`, f.`ClubID`, f.`FileName`, f.`MimeType`, f.`Bytes` FROM `TreasuryFiles` f WHERE f.`FileID` = LAST_INSERT_ID();
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
