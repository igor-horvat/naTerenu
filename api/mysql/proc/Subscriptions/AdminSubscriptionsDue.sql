USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionsDue`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionsDue`(
    IN _AdminUserID INT UNSIGNED,
    IN _Today       DATE,
    IN _Days        SMALLINT UNSIGNED   -- 0 to 366: the periods that begin within so many days, and every late one
)
MyProc:BEGIN
    -- WHAT TO INVOICE (task 84, PLAN §4.29): the periods not paid that have begun or begin within _Days, with what an invoice needs. NO INVOICE IS
    -- MADE HERE: the list goes to the program that makes them. Estimate 1 = the period has not begun, so its members and courts are today's.
    -- Our admin only (115203). Set: due.
    DECLARE mycode INT DEFAULT 0;
    CALL `SubscriptionStaffCheck`(_AdminUserID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `SubscriptionFill`(0, _Today);
    CALL `SubscriptionPeriodsFill`(0, _Today + INTERVAL LEAST(IFNULL(_Days, 30), 366) DAY, _Today);
    SELECT 'due' AS _set, n.`ClubID`, c.`ShortName`, c.`LegalName`, c.`Oib`, c.`Address`, c.`PostalCode`, c.`City`, c.`ContactEmail`, c.`Status` AS `ClubStatus`,
           t.`PlanID`, t.`Courts`, t.`Period`, IF(t.`AgreedCents` IS NULL, 0, 1) AS `Agreed`, n.`N`, DATE_FORMAT(n.`PeriodFrom`, '%Y-%m-%d') AS `PeriodFrom`,
           DATE_FORMAT(n.`PeriodUntil`, '%Y-%m-%d') AS `PeriodUntil`, n.`Members`, n.`CourtCount`, n.`Estimate`, n.`MonthCents`, n.`AmountCents`,
           IF(n.`PeriodFrom` <= _Today, 1, 0) AS `Late`
        FROM `tmpPeriods` n
        INNER JOIN `tmpSubscription` t ON t.`ClubID` = n.`ClubID`
        INNER JOIN `Clubs` c ON c.`ClubID` = n.`ClubID`
        WHERE n.`AmountCents` > 0
        ORDER BY n.`PeriodFrom`, c.`ShortName`, n.`ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
