USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtRulesRead`;
DELIMITER $$
CREATE PROCEDURE `CourtRulesRead`(
    IN  _ClubID          INT UNSIGNED,
    OUT _SlotMinutes     SMALLINT UNSIGNED,
    OUT _MinMinutes      SMALLINT UNSIGNED,
    OUT _MaxMinutes      SMALLINT UNSIGNED,
    OUT _DaysAhead       SMALLINT UNSIGNED,
    OUT _MaxOpen         SMALLINT UNSIGNED,
    OUT _CancelHours     SMALLINT UNSIGNED,
    OUT _MembersSeeNames TINYINT UNSIGNED
)
MyProc:BEGIN
    -- INTERNAL (task 70, PLAN §4.18 step 2): THE CLUB'S BOOKING RULES, with the defaults where the club saved none (no row in
    -- CourtRules). bookingRules.ts DEFAULT_RULES is the twin (courts.spec.ts reads these numbers). Selects nothing.
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    -- RULES-DEFAULTS-BEGIN
    SET _SlotMinutes = 60, _MinMinutes = 60, _MaxMinutes = 120, _DaysAhead = 7, _MaxOpen = 2, _CancelHours = 24, _MembersSeeNames = 0;
    -- RULES-DEFAULTS-END
    SELECT r.`SlotMinutes`, r.`MinMinutes`, r.`MaxMinutes`, r.`DaysAhead`, r.`MaxOpen`, r.`CancelHours`, r.`MembersSeeNames`
        INTO _SlotMinutes, _MinMinutes, _MaxMinutes, _DaysAhead, _MaxOpen, _CancelHours, _MembersSeeNames
        FROM `CourtRules` r WHERE r.`ClubID` = _ClubID LIMIT 1;
END $$

DELIMITER ;
