USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeRunDiscard`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeRunDiscard`(
    IN _UserID INT UNSIGNED,
    IN _RunID  INT UNSIGNED
)
MyProc:BEGIN
    -- THROW A DRAFT AWAY (task 12): THE TREASURER OR THE PRESIDENT. Only a draft: nobody owed it.
    -- An issued run is never deleted (its charges are cancelled one by one, with a reason).
    -- Codes: 117606 | 117002 | 117003 | 117004 | 117607 the run is issued.
    -- Sets: run { RunID, ClubID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus, myrunstatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SELECT r.`ClubID`, r.`Status` INTO myclub, myrunstatus FROM `ChargeRuns` r WHERE r.`RunID` = _RunID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117606 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117606 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myrunstatus <> 'draft' THEN
        SELECT 117607 AS exit_code; LEAVE MyProc;
    END IF;
    DELETE FROM `ChargeRuns` WHERE `RunID` = _RunID AND `Status` = 'draft';
    SELECT 'run' AS _set, _RunID AS `RunID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
