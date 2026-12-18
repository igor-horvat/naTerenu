USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubChargeRunDraft`;
DELIMITER $$
CREATE PROCEDURE `ClubChargeRunDraft`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Period CHAR(6)               -- 'YYYYMM'
)
MyProc:BEGIN
    -- DRAFT A PERIOD'S CHARGES, OR REFRESH ITS DRAFT (PLAN §4.3 step 3; task 12): THE TREASURER OR
    -- THE PRESIDENT, by hand (the daily job does the same on the club's day: ChargeRunsDaily). Works
    -- in a club in `setup` too: a draft is the board's own and nothing is sent. The work is
    -- ChargeRunDraftDo's. With nothing to charge (no plan runs, or everybody already has their
    -- charge) no draft is kept and RunID is 0 -- so a second run for a period adds nothing.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117010 | 117605 the period.
    -- Sets: run { RunID, ClubID, Period, Lines }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myrun, mylines INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubChargeRunDraft: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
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
    IF IFNULL(_Period, '') NOT REGEXP '^20[0-9]{2}(0[1-9]|1[0-2])$' THEN
        SELECT 117605 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    CALL `ChargeRunDraftDo`(_ClubID, _Period, _UserID, mybyname, myrun, mylines);
    COMMIT;
    SELECT 'run' AS _set, myrun AS `RunID`, _ClubID AS `ClubID`, _Period AS `Period`, mylines AS `Lines`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
