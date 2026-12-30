USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtPeriodDelete`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtPeriodDelete`(
    IN _UserID   INT UNSIGNED,
    IN _PeriodID INT UNSIGNED
)
MyProc:BEGIN
    -- REMOVE A PERIOD OF OPENING HOURS (PLAN §4.18 step 1; task 70): the president or the secretary of its club. Its days fall
    -- back to the next period that covers them (CourtHoursFill), or are closed. Bookings already made stay.
    -- Codes: 118071 no such period of a club of yours | 117002 | 117003 | 117004.
    -- Sets: period { PeriodID, ClubID }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    SELECT cp.`ClubID` INTO myclub FROM `CourtPeriods` cp WHERE cp.`PeriodID` = IFNULL(_PeriodID, 0) LIMIT 1;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myclub = 0 OR myfound = 0 OR myrole = 0 THEN
        SELECT 118071 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    DELETE FROM `CourtPeriods` WHERE `PeriodID` = _PeriodID AND `ClubID` = myclub;
    SELECT 'period' AS _set, _PeriodID AS `PeriodID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
