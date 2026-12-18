USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryAccess`;
DELIMITER $$
CREATE PROCEDURE `TreasuryAccess`(
    IN  _UserID INT UNSIGNED,
    IN  _ClubID INT UNSIGNED,
    IN  _Write  TINYINT UNSIGNED,    -- 1 = the caller writes: the status guard too
    OUT _Code   INT
)
MyProc:BEGIN
    -- WHO WORKS THE TREASURY (PLAN §4.14 "Who: treasurer and president. (Uprava)", §2.1; task 22) -- THE ONE RULE of the
    -- Club* treasury procs: a club role there (117001 otherwise: nobody learns a club exists), the PRESIDENT OR THE TREASURER
    -- (117002: not the secretary, not a coach), the (Uprava) plan (ClubPlanCheck 2 -> ClubEffectivePlanGet: 117401), and for a
    -- write the status guard (ClubWriteCheck: 117003 closed, 117004 paused). Asks ClubAccessGet itself. Internal; selects nothing.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Code = 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SET _Code = 117001; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SET _Code = 117002; LEAVE MyProc;
    END IF;
    CALL `ClubPlanCheck`(_ClubID, 2, mycode);
    IF mycode <> 0 THEN
        SET _Code = mycode; LEAVE MyProc;
    END IF;
    IF IFNULL(_Write, 0) = 1 THEN
        CALL `ClubWriteCheck`(_ClubID, mycode);
        IF mycode <> 0 THEN
            SET _Code = mycode; LEAVE MyProc;
        END IF;
    END IF;
END $$

DELIMITER ;
