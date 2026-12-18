USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubPlanCheck`;
DELIMITER $$
CREATE PROCEDURE `ClubPlanCheck`(
    IN  _ClubID     INT UNSIGNED,
    IN  _NeedPlanID TINYINT UNSIGNED,   -- 2 = an "Uprava" feature
    OUT _Code       INT
)
MyProc:BEGIN
    -- "Is this feature in the club's plan?" for the procs of the features PLAN §4 marks
    -- (Uprava): the members list export, the registers, the treasury and the books, the
    -- decisions register. 0 = yes; 117401 = the club's plan does not hold it. One line in each
    -- such proc, after its role check; the answer follows ClubEffectivePlanGet (so: always yes
    -- during the free beta). Internal; selects nothing.
    DECLARE myplan TINYINT UNSIGNED DEFAULT 1;
    SET _Code = 0;
    CALL `ClubEffectivePlanGet`(_ClubID, myplan);
    IF myplan < IFNULL(_NeedPlanID, 1) THEN
        SET _Code = 117401;
    END IF;
END $$

DELIMITER ;
