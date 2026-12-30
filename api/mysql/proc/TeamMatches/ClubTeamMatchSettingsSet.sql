USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubTeamMatchSettingsSet`;
DELIMITER $$
CREATE PROCEDURE `ClubTeamMatchSettingsSet`(
    IN _UserID     INT UNSIGNED,
    IN _ClubID     INT UNSIGNED,
    IN _StatsMinAge TINYINT UNSIGNED
)
MyProc:BEGIN
    -- THE AGE LIMIT FOR GOALS PER CHILD AND RANKINGS (PLAN §4.24 step 5, §9 question 31; task 79): under it, no ranking and no child's
    -- goals shown to other families. 12 by our default; A CLUB MAY ONLY MAKE IT STRICTER (12-18: else 118215). The president or the
    -- secretary (118212, 403); ClubWriteCheck. Sets: settings { ClubID, StatsMinAge }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 118212 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _StatsMinAge IS NULL OR _StatsMinAge < 12 OR _StatsMinAge > 18 THEN
        SELECT 118215 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Clubs` SET `MatchStatsMinAge` = _StatsMinAge WHERE `ClubID` = _ClubID;
    SELECT 'settings' AS _set, _ClubID AS `ClubID`, _StatsMinAge AS `StatsMinAge`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
