USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminSubscriptionOut`;
DELIMITER $$
CREATE PROCEDURE `AdminSubscriptionOut`(
    IN _ClubID INT UNSIGNED,
    IN _Today  DATE
)
MyProc:BEGIN
    -- One club's page in Pretplate (task 84): how it stands, its next 12 periods (and every late one), every payment with the cancelled ones, and
    -- what it was told. Sets: subscriptions (one row), periods, payments, notices. Internal: the caller checked our admin.
    CALL `SubscriptionFill`(_ClubID, _Today);
    CALL `SubscriptionPeriodsFill`(12, _Today, _Today);
    CALL `SubscriptionsOut`();
    SELECT 'periods' AS _set, n.`N`, DATE_FORMAT(n.`PeriodFrom`, '%Y-%m-%d') AS `PeriodFrom`, DATE_FORMAT(n.`PeriodUntil`, '%Y-%m-%d') AS `PeriodUntil`,
           n.`Members`, n.`CourtCount`, n.`Estimate`, n.`MonthCents`, n.`AmountCents`, IF(n.`PeriodFrom` <= _Today, 1, 0) AS `Late`
        FROM `tmpPeriods` n WHERE n.`ClubID` = _ClubID ORDER BY n.`N`;
    SELECT 'payments' AS _set, p.`PaymentID`, DATE_FORMAT(p.`PaidOn`, '%Y-%m-%d') AS `PaidOn`, p.`AmountCents`, p.`ExpectedCents`, p.`PlanID`, p.`Courts`,
           p.`Period`, p.`Periods`, DATE_FORMAT(p.`PeriodFrom`, '%Y-%m-%d') AS `PeriodFrom`, DATE_FORMAT(p.`PeriodUntil`, '%Y-%m-%d') AS `PeriodUntil`,
           p.`InvoiceNo`, p.`Note`, p.`RecordedAt`, p.`CancelledAt`, p.`CancelReason`,
           IF(p.`CancelledAt` IS NULL AND p.`PeriodUntil` = (SELECT MAX(z.`PeriodUntil`) FROM `SubscriptionPayments` z
                                                             WHERE z.`ClubID` = p.`ClubID` AND z.`CancelledAt` IS NULL), 1, 0) AS `IsLast`
        FROM `SubscriptionPayments` p WHERE p.`ClubID` = _ClubID ORDER BY p.`PaymentID` DESC;
    SELECT 'notices' AS _set, x.`Kind`, DATE_FORMAT(x.`AboutDay`, '%Y-%m-%d') AS `AboutDay`, DATE_FORMAT(x.`ToldOn`, '%Y-%m-%d') AS `ToldOn`, x.`How`, x.`Mails`, x.`Note`
        FROM `SubscriptionNotices` x WHERE x.`ClubID` = _ClubID ORDER BY x.`NoticeID` DESC LIMIT 50;
END $$

DELIMITER ;
