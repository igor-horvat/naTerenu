USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSubscriptionGet`;
DELIMITER $$
CREATE PROCEDURE `ClubSubscriptionGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Today  DATE
)
MyProc:BEGIN
    -- THE CLUB'S OWN PAGE (task 84, PLAN §4.29; the klub console only): THE PRESIDENT AND THE TREASURER (117002 for the secretary, a coach, a team manager;
    -- 117001 for anybody with no role there, a parent too: both 403). The plan, until when it is covered, what the next period costs, what is open to
    -- pay, which features are read-only now, the payments (not the cancelled ones), and what our slip needs when our account is set.
    -- Never our note. An amount only for a club that has a plan or the add-on to pay (Due).
    -- Sets: subscription, features [{ Feature, Need, IsReadOnly }], payments, slip (no row = none).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myplan, mycourts TINYINT UNSIGNED DEFAULT 1;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubEffectivePlanGet`(_ClubID, myplan, mycourts);
    CALL `SubscriptionFill`(_ClubID, _Today);
    CALL `SubscriptionPeriodsFill`(1, _Today, _Today);
    SELECT 'subscription' AS _set, t.`ClubID`, t.`PlanID`, t.`Courts`, t.`Pilot`, t.`Period`, t.`State`, t.`Covered`, t.`Due`, t.`Beta`,
           IF(t.`AgreedCents` IS NULL, 0, 1) AS `Agreed`, DATE_FORMAT(t.`CoveredUntil`, '%Y-%m-%d') AS `CoveredUntil`,
           DATE_FORMAT(t.`PaidUntil`, '%Y-%m-%d') AS `PaidUntil`, DATE_FORMAT(t.`OpenUntil`, '%Y-%m-%d') AS `OpenUntil`,
           DATE_FORMAT(n.`PeriodFrom`, '%Y-%m-%d') AS `NextFrom`, DATE_FORMAT(n.`PeriodUntil`, '%Y-%m-%d') AS `NextUntil`, n.`AmountCents` AS `NextCents`,
           n.`Members`, n.`CourtCount`, n.`Estimate`, IF(myplan < 2, 1, 0) AS `UpravaReadOnly`, IF(mycourts = 0, 1, 0) AS `TereniReadOnly`
        FROM `tmpSubscription` t LEFT JOIN `tmpPeriods` n ON n.`ClubID` = t.`ClubID` AND n.`N` = 1;
    SELECT 'features' AS _set, f.`Feature`, f.`Need`, IF((f.`Need` = 'uprava' AND myplan < 2) OR (f.`Need` = 'tereni' AND mycourts = 0), 1, 0) AS `IsReadOnly`
        FROM `PlanFeatures` f ORDER BY f.`SortOrder`;
    SELECT 'payments' AS _set, DATE_FORMAT(p.`PaidOn`, '%Y-%m-%d') AS `PaidOn`, p.`AmountCents`, DATE_FORMAT(p.`PeriodFrom`, '%Y-%m-%d') AS `PeriodFrom`,
           DATE_FORMAT(p.`PeriodUntil`, '%Y-%m-%d') AS `PeriodUntil`, p.`InvoiceNo`
        FROM `SubscriptionPayments` p WHERE p.`ClubID` = _ClubID AND p.`CancelledAt` IS NULL ORDER BY p.`PaymentID` DESC;
    -- the slip: every period that has begun and is not paid, or the next one
    SELECT 'slip' AS _set, c.`ClubID`, c.`LegalName`, c.`Address`, c.`PostalCode`, c.`City`, x.`Periods`, x.`AmountCents`,
           DATE_FORMAT(x.`PeriodFrom`, '%Y-%m-%d') AS `PeriodFrom`, DATE_FORMAT(x.`PeriodUntil`, '%Y-%m-%d') AS `PeriodUntil`,
           g.`Iban`, g.`Holder`, g.`HolderAddress`
        FROM (SELECT COUNT(*) AS `Periods`, SUM(n.`AmountCents`) AS `AmountCents`, MIN(n.`PeriodFrom`) AS `PeriodFrom`, MAX(n.`PeriodUntil`) AS `PeriodUntil`
              FROM `tmpPeriods` n WHERE n.`ClubID` = _ClubID) x
        INNER JOIN `Clubs` c ON c.`ClubID` = _ClubID
        INNER JOIN (SELECT MAX(IF(a.`ConfigKey` = 'subscription_iban', a.`ConfigValue`, '')) AS `Iban`,
                           MAX(IF(a.`ConfigKey` = 'subscription_holder', a.`ConfigValue`, '')) AS `Holder`,
                           MAX(IF(a.`ConfigKey` = 'subscription_address', a.`ConfigValue`, '')) AS `HolderAddress`
                    FROM `AppConfig` a WHERE a.`ConfigKey` IN ('subscription_iban', 'subscription_holder', 'subscription_address')) g
        WHERE x.`Periods` > 0 AND x.`AmountCents` > 0 AND g.`Iban` <> '';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
