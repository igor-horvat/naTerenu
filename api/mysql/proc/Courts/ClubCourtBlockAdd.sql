USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtBlockAdd`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtBlockAdd`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _PlaceID     INT UNSIGNED,      -- a court, or 0 = every court of the club
    IN _Reason      VARCHAR(120),      -- "Održavanje", "Teren zatvoren"
    IN _StartLocal  DATETIME,          -- Zagreb's wall clock
    IN _EndLocal    DATETIME,
    IN _RepeatDays  TINYINT UNSIGNED,  -- 0 = once; else weekly on these days (bit 0 Monday) until _RepeatUntil
    IN _RepeatUntil DATE
)
MyProc:BEGIN
    -- THE BOARD'S BLOCK OF A COURT (PLAN §4.18 step 3; task 70): maintenance, a closed court -- one-off (it may run over
    -- several days) or weekly (within one day, at most a year). THE PRESIDENT, THE TREASURER OR THE SECRETARY, with the
    -- feature 'courts' on. New bookings are refused on it (118060); the bookings already under it come back in
    -- 'bookingClashes' for the board to cancel with a reason.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118051 no such court | 118076 no reason | 118072 the times.
    -- Sets: block { BlockID }, bookingClashes.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myplace INT UNSIGNED DEFAULT NULLIF(IFNULL(_PlaceID, 0), 0);
    DECLARE myreason VARCHAR(120) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 120);
    DECLARE myrepeat TINYINT UNSIGNED DEFAULT IFNULL(_RepeatDays, 0);
    DECLARE myid INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = myplace AND p.`ClubID` = _ClubID AND p.`Kind` = 'court') THEN
        SELECT 118051 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 2 THEN
        SELECT 118076 AS exit_code; LEAVE MyProc;
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    IF _StartLocal IS NULL OR _EndLocal IS NULL OR _EndLocal <= _StartLocal OR DATEDIFF(_EndLocal, _StartLocal) > 366
       OR DATE(_EndLocal) < mytoday OR myrepeat > 127
       OR (myrepeat > 0 AND (_RepeatUntil IS NULL OR _RepeatUntil < DATE(_StartLocal) OR DATEDIFF(_RepeatUntil, _StartLocal) > 366
                             OR TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal) > 1440
                             OR NOT (DATE(_EndLocal) = DATE(_StartLocal) OR _EndLocal = TIMESTAMP(DATE(_StartLocal) + INTERVAL 1 DAY)))) THEN
        SELECT 118072 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `CourtBlocks` (`ClubID`, `PlaceID`, `Reason`, `StartLocal`, `EndLocal`, `RepeatDays`, `RepeatUntil`, `CreatedByUserID`)
        VALUES (_ClubID, myplace, myreason, _StartLocal, _EndLocal, myrepeat, IF(myrepeat = 0, NULL, _RepeatUntil), _UserID);
    SET myid = LAST_INSERT_ID();
    SELECT 'block' AS _set, myid AS `BlockID`, _ClubID AS `ClubID`;
    CALL `CourtBlocksFill`(_ClubID, mytoday, mytoday + INTERVAL 366 DAY);
    DROP TEMPORARY TABLE IF EXISTS `tmpClashSpans`;
    CREATE TEMPORARY TABLE `tmpClashSpans` ENGINE=InnoDB AS
        SELECT k.`PlaceID`, k.`StartLocal`, k.`EndLocal` FROM `tmpCourtBlocks` k WHERE k.`BlockID` = myid;
    CALL `CourtBookingClashesSelect`(_ClubID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
