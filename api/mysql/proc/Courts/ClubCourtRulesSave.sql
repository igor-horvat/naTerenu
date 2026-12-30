USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtRulesSave`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtRulesSave`(
    IN _UserID          INT UNSIGNED,
    IN _ClubID          INT UNSIGNED,
    IN _SlotMinutes     SMALLINT UNSIGNED,   -- 30 | 60
    IN _MinMinutes      SMALLINT UNSIGNED,   -- a multiple of the slot, 30..240
    IN _MaxMinutes      SMALLINT UNSIGNED,   -- a multiple of the slot, min..480
    IN _DaysAhead       SMALLINT UNSIGNED,   -- 1..90
    IN _MaxOpen         SMALLINT UNSIGNED,   -- 1..20
    IN _CancelHours     SMALLINT UNSIGNED,   -- 0..168
    IN _MembersSeeNames TINYINT UNSIGNED     -- 0 = members see "zauzeto" (the default)
)
MyProc:BEGIN
    -- THE CLUB'S BOOKING RULES (PLAN §4.18 step 2; task 70): THE PRESIDENT OR THE SECRETARY, with the feature 'courts' on.
    -- The ranges are bookingRules.ts RULE_RANGES (its twin). A change holds for bookings made from now on; a booking made
    -- keeps its times, and its cancel window is read from the rule of the moment.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118070 a rule out of range.
    -- Sets: rules.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courts', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    -- RULE-RANGES-BEGIN
    IF IFNULL(_SlotMinutes, 0) NOT IN (30, 60)
       OR IFNULL(_MinMinutes, 0) < 30 OR _MinMinutes > 240 OR MOD(_MinMinutes, _SlotMinutes) <> 0
       OR IFNULL(_MaxMinutes, 0) < _MinMinutes OR _MaxMinutes > 480 OR MOD(_MaxMinutes, _SlotMinutes) <> 0
       OR IFNULL(_DaysAhead, 0) < 1 OR _DaysAhead > 90
       OR IFNULL(_MaxOpen, 0) < 1 OR _MaxOpen > 20
       OR _CancelHours IS NULL OR _CancelHours > 168
       OR IFNULL(_MembersSeeNames, 0) NOT IN (0, 1) THEN
        SELECT 118070 AS exit_code; LEAVE MyProc;
    END IF;
    -- RULE-RANGES-END
    INSERT INTO `CourtRules` (`ClubID`, `SlotMinutes`, `MinMinutes`, `MaxMinutes`, `DaysAhead`, `MaxOpen`, `CancelHours`, `MembersSeeNames`)
        VALUES (_ClubID, _SlotMinutes, _MinMinutes, _MaxMinutes, _DaysAhead, _MaxOpen, _CancelHours, IFNULL(_MembersSeeNames, 0))
        ON DUPLICATE KEY UPDATE `SlotMinutes` = VALUES(`SlotMinutes`), `MinMinutes` = VALUES(`MinMinutes`), `MaxMinutes` = VALUES(`MaxMinutes`),
            `DaysAhead` = VALUES(`DaysAhead`), `MaxOpen` = VALUES(`MaxOpen`), `CancelHours` = VALUES(`CancelHours`),
            `MembersSeeNames` = VALUES(`MembersSeeNames`);
    SELECT 'rules' AS _set, r.`SlotMinutes`, r.`MinMinutes`, r.`MaxMinutes`, r.`DaysAhead`, r.`MaxOpen`, r.`CancelHours`, r.`MembersSeeNames`
        FROM `CourtRules` r WHERE r.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
