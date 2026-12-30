USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchSave`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchSave`(
    IN _UserID        INT UNSIGNED,
    IN _EventID       INT UNSIGNED,
    IN _OccurDate     DATE,
    IN _Venue         VARCHAR(8),        -- home | away | neutral
    IN _Competition   VARCHAR(80),
    IN _Periods       TINYINT UNSIGNED,  -- NULL = keep; volleyball: the sets (3 | 5)
    IN _PeriodMinutes TINYINT UNSIGNED   -- NULL = keep; volleyball 0
)
MyProc:BEGIN
    -- A MATCH'S OWN DETAILS (PLAN §4.24 step 1; task 79): home or away, the competition, how it is played (a youth match plays shorter:
    -- 1-4 periods of 5-60 minutes; volleyball best of 3 or 5 sets). The opponent, the place and the times are the event's (the event's
    -- form, task 16). A picker (TeamMatchWriteCheck). The periods only while the match is planned (118208). 118207 periods out of range.
    -- Sets: match { TeamMatchID, ClubID }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch INT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE myscore VARCHAR(6) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myp, mym TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchSave: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    CALL `TeamMatchWriteCheck`(_UserID, _EventID, _OccurDate, 'picker', mycode, myclub, mysport);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TeamMatchEnsure`(myclub, _EventID, _OccurDate, mysport, _UserID, mymatch);
    CALL `TeamMatchSportFill`(mysport);
    SELECT s.`Score` INTO myscore FROM `tmpMatchSports` s LIMIT 1;
    SELECT tm.`Status`, tm.`Periods`, tm.`PeriodMinutes` INTO mystatus, myp, mym FROM `TeamMatches` tm WHERE tm.`TeamMatchID` = mymatch;
    IF _Periods IS NOT NULL OR _PeriodMinutes IS NOT NULL THEN
        IF (myscore = 'sets' AND (IFNULL(_Periods, myp) NOT IN (3, 5) OR IFNULL(_PeriodMinutes, 0) <> 0))
           OR (myscore <> 'sets' AND (IFNULL(_Periods, myp) NOT BETWEEN 1 AND 4 OR IFNULL(_PeriodMinutes, mym) NOT BETWEEN 5 AND 60)) THEN
            SELECT 118207 AS exit_code; LEAVE MyProc;
        END IF;
        IF mystatus <> 'planned' AND (IFNULL(_Periods, myp) <> myp OR IFNULL(_PeriodMinutes, mym) <> mym) THEN
            SELECT 118208 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `TeamMatches` SET
        `Venue` = IF(_Venue IN ('home', 'away', 'neutral'), _Venue, `Venue`),
        `Competition` = IF(_Competition IS NULL, `Competition`, LEFT(TRIM(_Competition), 80)),
        `Periods` = IFNULL(_Periods, `Periods`),
        `PeriodMinutes` = IF(myscore = 'sets', 0, IFNULL(_PeriodMinutes, `PeriodMinutes`)),
        `UpdatedAt` = NOW()
        WHERE `TeamMatchID` = mymatch;
    SELECT 'match' AS _set, mymatch AS `TeamMatchID`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
