USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubImportStart`;
DELIMITER $$
CREATE PROCEDURE `ClubImportStart`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _FileName  VARCHAR(200),
    IN _FileS3Key VARCHAR(200),      -- imports/<ClubID>/<uuid>.<ext>: made by the API, never by a client
    IN _Format    VARCHAR(4),        -- xlsx | csv
    IN _Encoding  VARCHAR(20),
    IN _RowsTotal INT UNSIGNED
)
MyProc:BEGIN
    -- AN UPLOADED MEMBERS FILE BECOMES A BATCH (PLAN §4.1 step 3; task 09): THE PRESIDENT OR THE
    -- SECRETARY. The API has parsed the file and stored it; this writes the batch's row and gives
    -- back the club's remembered mapping. Nothing of the members changes.
    -- Codes: 117001 | 117002 | 117003 closed | 117004 paused | 117010 not saved.
    -- Sets: batch { BatchID, ClubID }, mapping [{ Header, Field }].
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubImportStart: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    INSERT INTO `ImportBatches` (`ClubID`, `Status`, `FileName`, `FileS3Key`, `Format`, `Encoding`, `RowsTotal`, `ByUserID`, `ByName`)
        VALUES (_ClubID, 'uploaded', LEFT(TRIM(IFNULL(_FileName, '')), 200), _FileS3Key, IF(_Format = 'csv', 'csv', 'xlsx'),
                LEFT(IFNULL(_Encoding, ''), 20), IFNULL(_RowsTotal, 0), _UserID, IFNULL(mybyname, ''));
    SET myid = LAST_INSERT_ID();
    SELECT 'batch' AS _set, myid AS `BatchID`, _ClubID AS `ClubID`;
    SELECT 'mapping' AS _set, im.`Header`, im.`Field` FROM `ImportMappings` im WHERE im.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
