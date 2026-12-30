USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtChargesRun`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtChargesRun`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE MONTH'S COURT CHARGES, BY HAND (PLAN §4.18 step 12; task 71): the console's Tereni › Cijene › Obračunaj tereni -- what the
    -- daily step does from the club's day (CourtChargesDaily), at once: every booking that owes and has no charge, of a month that is
    -- over, summed per member and month into one charge (CourtChargesRun, idempotent: a second run adds nothing). THE PRESIDENT OR
    -- THE TREASURER, the feature 'courtPrices' on, the club's data writable; also in setup, as the treasurer issues the fees by hand
    -- there (no slip goes out in setup: SlipsMakeForCharge). Under the lock of the club's row: never two runs at once.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037.
    -- Sets: run { ClubID, Charges, Cents, Slips }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylock, mycharges, myslips INT UNSIGNED DEFAULT 0;
    DECLARE mycents BIGINT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCourtChargesRun: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT c.`ClubID` INTO mylock FROM `Clubs` c WHERE c.`ClubID` = _ClubID FOR UPDATE;
    CALL `CourtChargesRun`(_ClubID, mytoday - INTERVAL (DAY(mytoday) - 1) DAY, _UserID, IFNULL(mybyname, ''), mycharges, mycents, myslips);
    COMMIT;
    SELECT 'run' AS _set, _ClubID AS `ClubID`, mycharges AS `Charges`, mycents AS `Cents`, myslips AS `Slips`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
