USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DecisionNumberNext`;
DELIMITER $$
CREATE PROCEDURE `DecisionNumberNext`(
    IN  _ClubID INT UNSIGNED,
    IN  _Year   SMALLINT UNSIGNED,
    OUT _No     INT UNSIGNED
)
MyProc:BEGIN
    -- THE NEXT NUMBER OF THE REGISTER OF DECISIONS, WITH NO GAPS (PLAN §4.15 "The register of decisions" step 2: "7/2027"; task 24)
    -- -- THE one place a decision gets its number. MUST BE CALLED INSIDE THE CALLER'S TRANSACTION (ClubDecisionCreate): the counter's
    -- row (DecisionCounters) is written FIRST, so its lock is held until the decision is committed -- parallel entries wait for each
    -- other and get consecutive numbers, and an entry that rolls back takes its number back with it. The counter only goes up
    -- (CashNumberNext's and MemberNumberNext's pattern; glas.db.spec.ts races five connections). Internal; selects nothing.
    SET _No = 0;
    IF IFNULL(_ClubID, 0) = 0 OR IFNULL(_Year, 0) < 1900 THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `DecisionCounters` (`ClubID`, `Year`, `LastNumber`) VALUES (_ClubID, _Year, 1)
        ON DUPLICATE KEY UPDATE `LastNumber` = `LastNumber` + 1;
    SELECT `LastNumber` INTO _No FROM `DecisionCounters` WHERE `ClubID` = _ClubID AND `Year` = _Year;
END $$

DELIMITER ;
