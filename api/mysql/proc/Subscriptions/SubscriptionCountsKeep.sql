USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionCountsKeep`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionCountsKeep`(
    IN _ClubID INT UNSIGNED,   -- one club; 0 = every club
    IN _Today  DATE
)
MyProc:BEGIN
    -- THE COUNT OF A PERIOD'S FIRST DAY IS KEPT (task 84, PLAN §4.29): every period that has begun, is not paid and has no count yet gets one
    -- in SubscriptionCounts, as of its first day; a kept one is never changed. The daily step, and a payment before it counts. THE ONE
    -- WRITER with AdminSubscriptionPaymentAdd (a period paid before it begins). Internal; selects nothing (tmpSubscription and tmpPeriods stay).
    CALL `SubscriptionFill`(_ClubID, _Today);
    CALL `SubscriptionPeriodsFill`(0, _Today, _Today);
    INSERT IGNORE INTO `SubscriptionCounts` (`ClubID`, `PeriodFrom`, `Members`, `CourtCount`, `CountedOn`)
        SELECT n.`ClubID`, n.`PeriodFrom`, n.`Members`, n.`CourtCount`, _Today FROM `tmpPeriods` n WHERE n.`IsKept` = 0 AND n.`PeriodFrom` <= _Today;
END $$

DELIMITER ;
