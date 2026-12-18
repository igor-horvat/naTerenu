USE `naTerenu`;
DROP PROCEDURE IF EXISTS `FeeReference`;
DELIMITER $$
CREATE PROCEDURE `FeeReference`(
    IN  _MemberNo  INT UNSIGNED,
    IN  _Period    CHAR(6),          -- 'YYYYMM'
    IN  _PlanNo    INT UNSIGNED,     -- the fee plan's number in the club; 0 = the opening balance
    OUT _Reference VARCHAR(22)       -- NULL when the parts do not fit
)
MyProc:BEGIN
    -- A CHARGE'S POZIV NA BROJ (PLAN §4.4 step 1, §9 question 21 -- the plan's recommendation; task
    -- 12), model HR01: P1-P2-P3 = <MemberNo>-<YYYYMM>-<PlanNo><K>.
    -- HR01 puts the WHOLE content under one check digit (FINA, "Jedinstveni pregled osnovnih modela
    -- poziva na broj": "(P1 - P2 - P3)K", "MOD11INI"): K is computed over all the digits of P1, P2
    -- and P3 without the hyphens (FeeMod11Ini) and appended as the last digit of P3.
    -- fees/feeReference.ts is the same; jest checks both against FINA's examples and each other.
    -- Limits: a part at most 12 digits, the whole at most 22 characters with the hyphens -- a member
    -- number up to 9 digits and a plan number up to 4 fit (9 + 6 + 4 + 1 digits and 2 hyphens).
    -- One live charge per (member, plan, period), so the reference finds the charge, and P1 alone
    -- still finds the member. Internal: selects nothing.
    DECLARE myk TINYINT UNSIGNED DEFAULT NULL;
    SET _Reference = NULL;
    IF IFNULL(_MemberNo, 0) = 0 OR _MemberNo > 999999999 OR _PlanNo IS NULL OR _PlanNo > 9999
            OR IFNULL(_Period, '') NOT REGEXP '^20[0-9]{2}(0[1-9]|1[0-2])$' THEN
        LEAVE MyProc;
    END IF;
    CALL `FeeMod11Ini`(CONCAT(_MemberNo, _Period, _PlanNo), myk);
    IF myk IS NULL THEN
        LEAVE MyProc;
    END IF;
    SET _Reference = CONCAT(_MemberNo, '-', _Period, '-', _PlanNo, myk);
END $$

DELIMITER ;
