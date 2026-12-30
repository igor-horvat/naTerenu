USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtPeriodSave`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtPeriodSave`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _PeriodID INT UNSIGNED,         -- 0 = a new period
    IN _PlaceID  INT UNSIGNED,         -- 0 = the club's hours; a court = that court's own (its override)
    IN _Name     VARCHAR(60),          -- "Ljeto", "Zima", "Balon"
    IN _FromDate DATE,
    IN _ToDate   DATE,
    IN _Hours    JSON                  -- [{"Weekday": 0, "OpensAt": "07:00", "ClosesAt": "22:00"}, ...]; a day not named is closed
)
MyProc:BEGIN
    -- A PERIOD OF OPENING HOURS (PLAN §4.18 step 1; task 70): the club's hours per weekday for some dates (a summer and a
    -- winter season, a balloon), or one court's own. Which one holds on a day is CourtHoursFill's rule. THE PRESIDENT OR THE
    -- SECRETARY, with the feature 'courts' on. The hours are on the half hour, the latest close 24:00 (bookingRules.ts
    -- hoursProblem is the twin). Saving replaces the period's hours; bookings already made stay.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118071 no such period | 118051 no such court | 118076 no name
    --        | 118074 the dates | 118069 the hours.
    -- Sets: period { PeriodID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myid INT UNSIGNED DEFAULT IFNULL(_PeriodID, 0);
    DECLARE myplace INT UNSIGNED DEFAULT NULLIF(IFNULL(_PlaceID, 0), 0);
    DECLARE myname VARCHAR(60) DEFAULT LEFT(TRIM(IFNULL(_Name, '')), 60);
    DECLARE myn, mybad, mydistinct INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubCourtPeriodSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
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
    IF myid > 0 AND NOT EXISTS (SELECT 1 FROM `CourtPeriods` cp WHERE cp.`PeriodID` = myid AND cp.`ClubID` = _ClubID) THEN
        SELECT 118071 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = myplace AND p.`ClubID` = _ClubID AND p.`Kind` = 'court') THEN
        SELECT 118051 AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myname) < 2 THEN
        SELECT 118076 AS exit_code; LEAVE MyProc;
    END IF;
    IF _FromDate IS NULL OR _ToDate IS NULL OR _ToDate < _FromDate OR DATEDIFF(_ToDate, _FromDate) > 400 THEN
        SELECT 118074 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Hours IS NULL OR JSON_TYPE(_Hours) <> 'ARRAY' OR JSON_LENGTH(_Hours) > 7 THEN
        SELECT 118069 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*), COUNT(DISTINCT j.`wd`),
           SUM(IF(j.`wd` IS NULL OR j.`wd` > 6
                  OR IFNULL(j.`o`, '') NOT REGEXP '^([01][0-9]|2[0-3]):(00|30)$'
                  OR IFNULL(j.`c`, '') NOT REGEXP '^(([01][0-9]|2[0-3]):(00|30)|24:00)$'
                  OR TIME(CONCAT(j.`c`, ':00')) <= TIME(CONCAT(j.`o`, ':00')), 1, 0))
        INTO myn, mydistinct, mybad
        FROM JSON_TABLE(_Hours, '$[*]' COLUMNS (`wd` TINYINT UNSIGNED PATH '$.Weekday' NULL ON ERROR,
                                                `o` VARCHAR(10) PATH '$.OpensAt' NULL ON ERROR,
                                                `c` VARCHAR(10) PATH '$.ClosesAt' NULL ON ERROR)) j;
    IF IFNULL(mybad, 0) > 0 OR myn <> mydistinct THEN
        SELECT 118069 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myid = 0 THEN
        INSERT INTO `CourtPeriods` (`ClubID`, `PlaceID`, `Name`, `FromDate`, `ToDate`) VALUES (_ClubID, myplace, myname, _FromDate, _ToDate);
        SET myid = LAST_INSERT_ID();
    ELSE
        UPDATE `CourtPeriods` SET `PlaceID` = myplace, `Name` = myname, `FromDate` = _FromDate, `ToDate` = _ToDate
            WHERE `PeriodID` = myid AND `ClubID` = _ClubID;
        DELETE FROM `CourtHours` WHERE `PeriodID` = myid;
    END IF;
    INSERT INTO `CourtHours` (`PeriodID`, `Weekday`, `OpensAt`, `ClosesAt`)
        SELECT myid, j.`wd`, TIME(CONCAT(j.`o`, ':00')), TIME(CONCAT(j.`c`, ':00'))
        FROM JSON_TABLE(_Hours, '$[*]' COLUMNS (`wd` TINYINT UNSIGNED PATH '$.Weekday', `o` VARCHAR(10) PATH '$.OpensAt',
                                                `c` VARCHAR(10) PATH '$.ClosesAt')) j;
    COMMIT;
    SELECT 'period' AS _set, myid AS `PeriodID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
