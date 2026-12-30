USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerBoardAccess`;
DELIMITER $$
CREATE PROCEDURE `VolunteerBoardAccess`(
    IN  _UserID INT UNSIGNED,
    IN  _ClubID INT UNSIGNED,
    IN  _Write  TINYINT UNSIGNED,    -- 1 = the caller changes something: the president or the secretary, the status guard and the plan;
                                     -- 2 = the same without the plan (`plan-open`: a cancelled action, a confirmation)
    OUT _Code   INT,
    OUT _Board  TINYINT UNSIGNED,    -- 1 = the president or the secretary (everything but the money)
    OUT _Money  TINYINT UNSIGNED     -- 1 = the president or the treasurer (the costs: TreasuryAccess)
)
MyProc:BEGIN
    -- WHO WORKS THE CLUB'S VOLUNTEERS (PLAN §4.28 "Who"; task 83) -- THE ONE RULE of the ClubVolunteer* procs: a club role there
    -- (117001 otherwise: nobody learns a club exists), the president, the secretary or the treasurer (118301 for a coach or a team
    -- manager), a read never asks the plan (task 84); a write is the president's or the secretary's (118301 for the treasurer)
    -- and passes the status guard and the (Uprava) plan (ClubFeatureWriteCheck: 117003 closed, 117004 paused, 117401). The action's leader is not a board role: their own
    -- action is asked by VolunteerActionAccess. Twin: volunteerRules.ts boardOf. Internal; selects nothing.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    SET _Code = 0, _Board = 0, _Money = 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SET _Code = 117001; LEAVE MyProc;
    END IF;
    SET _Board = IF(mypres = 1 OR mysec = 1, 1, 0), _Money = IF(mypres = 1 OR mytreas = 1, 1, 0);
    IF _Board = 0 AND mytreas = 0 THEN
        SET _Code = 118301; LEAVE MyProc;
    END IF;
    IF IFNULL(_Write, 0) > 0 THEN
        IF _Board = 0 THEN
            SET _Code = 118301; LEAVE MyProc;
        END IF;
        IF _Write = 1 THEN
            CALL `ClubFeatureWriteCheck`(_ClubID, 'volunteers', mycode);
        ELSE
            CALL `ClubWriteCheck`(_ClubID, mycode);
        END IF;
        IF mycode <> 0 THEN
            SET _Code = mycode; LEAVE MyProc;
        END IF;
    END IF;
END $$

DELIMITER ;
