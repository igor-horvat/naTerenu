USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FamilyReference`;
DELIMITER $$
CREATE PROCEDURE `FamilyReference`(
    IN  _FamilyNo  INT UNSIGNED,     -- the club's family slip number, 10000 .. 9999999
    IN  _Period    CHAR(6),          -- 'YYYYMM'
    OUT _Reference VARCHAR(22)       -- NULL when the parts do not fit
)
MyProc:BEGIN
    -- A FAMILY SLIP'S REFERENCE (task 77, PLAN §4.22 step 1): model HR01, '0-<Period>-<FamilyNo><K>', K = MOD11INI over all the
    -- digits (FeeMod11Ini, as every HR01 of ours). P1 = 0 is never a member number (they start at 1) and a family number is never
    -- a plan's (plans stop at 9999): the matcher tells it from a charge's (statementRules.ts findFeeReference -> familyNo).
    -- familyFeesRules.ts familyReference() is its twin (familyFees.spec.ts / familyFees.db.spec.ts compare).
    DECLARE myk TINYINT UNSIGNED DEFAULT NULL;
    SET _Reference = NULL;
    IF IFNULL(_FamilyNo, 0) < 10000 OR _FamilyNo > 9999999 OR _Period IS NULL OR _Period NOT REGEXP '^[0-9]{6}$' THEN
        LEAVE MyProc;
    END IF;
    CALL `FeeMod11Ini`(CONCAT('0', _Period, _FamilyNo), myk);
    IF myk IS NULL THEN
        LEAVE MyProc;
    END IF;
    SET _Reference = CONCAT('0-', _Period, '-', _FamilyNo, myk);
END $$

DELIMITER ;
