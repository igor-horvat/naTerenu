USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchEnsure`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchEnsure`(
    IN  _ClubID      INT UNSIGNED,
    IN  _EventID     INT UNSIGNED,
    IN  _OccurDate   DATE,
    IN  _SportCode   VARCHAR(30),
    IN  _UserID      INT UNSIGNED,
    OUT _TeamMatchID INT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 79): THE MATCH'S ROW, MADE ON ITS FIRST WRITE (a match of the calendar has none until the coach does something with
    -- it: TeamMatchGet answers the defaults). The sport's usual periods; the venue 'home'. Called by a writer after its checks.
    DECLARE myperiods, myminutes TINYINT UNSIGNED DEFAULT 2;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _TeamMatchID = 0;
    SELECT tm.`TeamMatchID` INTO _TeamMatchID FROM `TeamMatches` tm WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate LIMIT 1;
    IF IFNULL(_TeamMatchID, 0) > 0 THEN
        LEAVE MyProc;
    END IF;
    CALL `TeamMatchSportFill`(_SportCode);
    SELECT s.`Periods`, s.`PeriodMinutes` INTO myperiods, myminutes FROM `tmpMatchSports` s LIMIT 1;
    INSERT IGNORE INTO `TeamMatches` (`ClubID`, `EventID`, `OccurDate`, `SportCode`, `Periods`, `PeriodMinutes`, `CreatedByUserID`, `CreatedByName`)
        VALUES (_ClubID, _EventID, _OccurDate, IFNULL(_SportCode, ''), myperiods, myminutes, _UserID,
                IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), ''));
    SELECT tm.`TeamMatchID` INTO _TeamMatchID FROM `TeamMatches` tm WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate LIMIT 1;
    SET _TeamMatchID = IFNULL(_TeamMatchID, 0);
END $$

DELIMITER ;
