USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionsOut`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionsOut`()
MyProc:BEGIN
    -- The rows of Pretplate (task 84) from tmpSubscription and tmpPeriods (the caller filled both, with at least the next period): the late ones
    -- first, then the ones due soon. Owes*: every period that has begun and is not paid. Set: subscriptions. Internal.
    SELECT 'subscriptions' AS _set, t.`ClubID`, c.`ShortName`, c.`LegalName`, c.`City`, c.`Status` AS `ClubStatus`, t.`HasRow`, t.`PlanID`, t.`Courts`,
           t.`Pilot`, t.`Period`, t.`AgreedCents`, t.`Due`, t.`State`, t.`Covered`, t.`IsReadOnly`,
           DATE_FORMAT(t.`FreeUntil`, '%Y-%m-%d') AS `FreeUntil`, DATE_FORMAT(t.`PaidUntil`, '%Y-%m-%d') AS `PaidUntil`,
           DATE_FORMAT(t.`CoveredUntil`, '%Y-%m-%d') AS `CoveredUntil`, DATE_FORMAT(t.`OpenUntil`, '%Y-%m-%d') AS `OpenUntil`,
           DATE_FORMAT(n.`PeriodFrom`, '%Y-%m-%d') AS `NextFrom`, DATE_FORMAT(n.`PeriodUntil`, '%Y-%m-%d') AS `NextUntil`,
           n.`AmountCents` AS `NextCents`, n.`Members`, n.`CourtCount`, n.`Estimate`,
           IFNULL(s.`Note`, '') AS `Note`, s.`StartedAt`, s.`UpdatedAt`
        FROM `tmpSubscription` t
        INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID`
        LEFT JOIN `ClubSubscriptions` s ON s.`ClubID` = t.`ClubID`
        LEFT JOIN `tmpPeriods` n ON n.`ClubID` = t.`ClubID` AND n.`N` = 1
        ORDER BY FIELD(t.`State`, 'late', 'soon', 'paid', 'free', 'core', 'none'), t.`CoveredUntil`, c.`ShortName`, t.`ClubID`;
END $$

DELIMITER ;
