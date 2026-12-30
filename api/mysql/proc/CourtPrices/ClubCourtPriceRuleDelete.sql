USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtPriceRuleDelete`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtPriceRuleDelete`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _RuleID INT UNSIGNED
)
MyProc:BEGIN
    -- A PRICE RULE GOES (PLAN §4.18 step 11; task 71): the president or the treasurer, the feature 'courtPrices' on. The bookings it
    -- priced keep their price (frozen, with the rule's label in their lines); from now its time is free unless another rule holds.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118081 no such rule.
    -- Sets: rule { RuleID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `CourtPriceRules` r WHERE r.`RuleID` = IFNULL(_RuleID, 0) AND r.`ClubID` = _ClubID) THEN
        SELECT 118081 AS exit_code; LEAVE MyProc;
    END IF;
    DELETE FROM `CourtPriceRules` WHERE `RuleID` = _RuleID AND `ClubID` = _ClubID;
    SELECT 'rule' AS _set, _RuleID AS `RuleID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
