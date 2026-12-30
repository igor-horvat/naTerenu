USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerActionAccess`;
DELIMITER $$
CREATE PROCEDURE `VolunteerActionAccess`(
    IN  _UserID   INT UNSIGNED,
    IN  _ActionID INT UNSIGNED,
    IN  _Write    TINYINT UNSIGNED,  -- 1 = the caller changes something on the action (accepts, enters hours)
    OUT _Code     INT,
    OUT _ClubID   INT UNSIGNED,
    OUT _Board    TINYINT UNSIGNED,  -- the president or the secretary
    OUT _Leader   TINYINT UNSIGNED,  -- the action's leader (VolunteerActions.LeaderUserID)
    OUT _Money    TINYINT UNSIGNED   -- the president or the treasurer
)
MyProc:BEGIN
    -- WHO WORKS ONE ACTION (PLAN §4.28 "Who"; task 83): the board as VolunteerBoardAccess says, AND THE ACTION'S LEADER (an account the
    -- club knows, named by the board) for their own action -- the names of its volunteers and their hours, accepting a sign-up,
    -- never a birth date, a consent or the criminal-record answer. The treasurer reads. A write passes ClubWriteCheck. Anybody else:
    -- 118302 "no such action for you" (a 403: nobody learns an action exists). Internal; selects nothing.
    DECLARE myboardcode INT DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myleader INT UNSIGNED DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0, _ClubID = 0, _Board = 0, _Leader = 0, _Money = 0;
    SELECT a.`ClubID`, a.`LeaderUserID` INTO _ClubID, myleader FROM `VolunteerActions` a WHERE a.`ActionID` = _ActionID LIMIT 1;
    IF IFNULL(_ClubID, 0) = 0 THEN
        SET _Code = 118302, _ClubID = 0; LEAVE MyProc;
    END IF;
    SET _Leader = IF(myleader IS NOT NULL AND myleader = _UserID, 1, 0);
    CALL `VolunteerBoardAccess`(_UserID, _ClubID, 0, myboardcode, _Board, _Money);
    IF myboardcode <> 0 AND _Leader = 0 THEN
        SET _Code = IF(myboardcode IN (117001, 118301), 118302, myboardcode); LEAVE MyProc;
    END IF;
    IF myboardcode <> 0 THEN
        SET _Board = 0, _Money = 0;
    END IF;
    IF IFNULL(_Write, 0) = 1 THEN
        IF _Board = 0 AND _Leader = 0 THEN
            SET _Code = 118301; LEAVE MyProc;
        END IF;
        CALL `ClubFeatureWriteCheck`(_ClubID, 'volunteers', mycode);
        IF mycode <> 0 THEN
            SET _Code = mycode; LEAVE MyProc;
        END IF;
    END IF;
END $$

DELIMITER ;
