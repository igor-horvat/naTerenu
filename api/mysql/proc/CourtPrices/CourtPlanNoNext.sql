USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtPlanNoNext`;
DELIMITER $$
CREATE PROCEDURE `CourtPlanNoNext`(
    IN  _MemberID INT UNSIGNED,
    IN  _Period   CHAR(6),
    IN  _Monthly  TINYINT UNSIGNED,   -- 1 = the month's charge
    OUT _PlanNo   SMALLINT UNSIGNED   -- 0 = none left (more than 999 court charges of one member in one month)
)
MyProc:BEGIN
    -- INTERNAL (task 71, PLAN §4.18 step 12): P3 OF A COURT CHARGE'S REFERENCE (<MemberNo>-<YYYYMM>-<PlanNo><K>). The month's
    -- charge of a member is 9000 (courtPriceRules.ts COURT_PLAN_NO) while no charge of that member and month ever had it; a booking's
    -- own charge and a no-show's take the next of 9001..9999 that member and month never had (a cancelled one counts too, so a
    -- reference is never given twice). Fee plans stop at 8999 (ClubFeePlanSave). Inside the caller's transaction, under its lock of
    -- the member's or the club's row. Selects nothing.
    DECLARE mymax INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _PlanNo = 0;
    IF _Monthly = 1 AND NOT EXISTS (SELECT 1 FROM `Charges` ch WHERE ch.`MemberID` = _MemberID AND ch.`Period` = _Period AND ch.`PlanNo` = 9000) THEN
        SET _PlanNo = 9000;
        LEAVE MyProc;
    END IF;
    SELECT IFNULL(MAX(ch.`PlanNo`), 9000) INTO mymax FROM `Charges` ch
        WHERE ch.`MemberID` = _MemberID AND ch.`Period` = _Period AND ch.`PlanNo` BETWEEN 9001 AND 9999;
    IF mymax < 9999 THEN
        SET _PlanNo = mymax + 1;
    END IF;
END $$

DELIMITER ;
