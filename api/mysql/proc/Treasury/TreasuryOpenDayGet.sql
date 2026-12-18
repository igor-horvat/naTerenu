USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryOpenDayGet`;
DELIMITER $$
CREATE PROCEDURE `TreasuryOpenDayGet`(
    IN  _AccountID INT UNSIGNED,
    IN  _Day       DATE,
    OUT _Open      DATE              -- _Day, or the first day after the account's last closed month
)
MyProc:BEGIN
    -- A CLOSED MONTH NEVER CHANGES (PLAN §4.14 step 5; task 22): what still arrives for a closed month of the account -- a
    -- statement line booked in it, a storno, an undone payment -- is dated THE FIRST OPEN DAY (the first day of the month after
    -- the account's last closed month; closing a month closes every earlier one, so "closed" = up to MAX(Month)). Twin:
    -- treasuryRules.ts openDayFor. Internal; selects nothing.
    DECLARE mylast CHAR(6) DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Open = _Day;
    SELECT MAX(mc.`Month`) INTO mylast FROM `MonthClosings` mc WHERE mc.`AccountID` = _AccountID;
    IF mylast IS NOT NULL AND _Day IS NOT NULL AND DATE_FORMAT(_Day, '%Y%m') <= mylast THEN
        SET _Open = DATE_ADD(STR_TO_DATE(CONCAT(mylast, '01'), '%Y%m%d'), INTERVAL 1 MONTH);
    END IF;
END $$

DELIMITER ;
