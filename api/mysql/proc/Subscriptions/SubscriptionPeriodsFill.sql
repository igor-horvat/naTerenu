USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SubscriptionPeriodsFill`;
DELIMITER $$
CREATE PROCEDURE `SubscriptionPeriodsFill`(
    IN _Min   INT UNSIGNED,   -- the next this many periods of each club, whenever they begin
    IN _Until DATE,           -- and every one that begins no later than this day (NULL = none more); at most 60 each
    IN _Today DATE
)
MyProc:BEGIN
    -- THE PERIODS NOT PAID YET (task 84, PLAN §4.29), from tmpSubscription (SubscriptionFill first), for the clubs that have something to pay:
    -- each a month or a year, one after another from NextFrom.
    -- THE MONTH'S END: a period begins on AnchorDay, or on the month's last day when the month is shorter, so 31 January is followed by
    -- 28 February and then by 31 March.
    -- THE COUNTS are the kept ones (SubscriptionCounts: the period's first day); a period with none yet is counted as of its first day when
    -- that has come, else as of today (Estimate 1). THE MEMBERS: on the list that day, not left, of the category active or executive
    -- (PLAN §9 question 36). THE COURTS: the club's courts in use.
    -- THE AMOUNT: the agreed monthly one, else the price list in force on the period's first day (Uprava by the members' step, Tereni per
    -- court); a year is its YearMonths. Twins: subscriptionRules.ts periodsFrom, monthCents. Fills tmpPeriods. Internal; selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpPeriods`;
    CREATE TEMPORARY TABLE `tmpPeriods` (
        `ClubID`      INT UNSIGNED NOT NULL,
        `N`           SMALLINT UNSIGNED NOT NULL,
        `PeriodFrom`  DATE NOT NULL,
        `PeriodUntil` DATE NOT NULL,
        `Members`     INT UNSIGNED NULL,
        `CourtCount`  SMALLINT UNSIGNED NULL,
        `IsKept`      TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `Estimate`    TINYINT UNSIGNED NOT NULL DEFAULT 0,
        `PriceFrom`   DATE NULL,
        `MonthCents`  INT UNSIGNED NOT NULL DEFAULT 0,
        `AmountCents` INT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`ClubID`, `N`)
    ) ENGINE=InnoDB;
    INSERT INTO `tmpPeriods` (`ClubID`, `N`, `PeriodFrom`, `PeriodUntil`)
        WITH RECURSIVE nums AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM nums WHERE n < 60),
        months AS (
            SELECT t.`ClubID`, nums.n, t.`AnchorDay`,
                   (t.`NextFrom` - INTERVAL (DAY(t.`NextFrom`) - 1) DAY) + INTERVAL ((nums.n - 1) * IF(t.`Period` = 'year', 12, 1)) MONTH AS m0,
                   (t.`NextFrom` - INTERVAL (DAY(t.`NextFrom`) - 1) DAY) + INTERVAL (nums.n * IF(t.`Period` = 'year', 12, 1)) MONTH AS m1
            FROM `tmpSubscription` t INNER JOIN nums
            WHERE t.`NextFrom` IS NOT NULL AND t.`Due` = 1),
        days AS (
            SELECT m.`ClubID`, m.n, m.m0 + INTERVAL (LEAST(m.`AnchorDay`, DAY(LAST_DAY(m.m0))) - 1) DAY AS d0,
                   m.m1 + INTERVAL (LEAST(m.`AnchorDay`, DAY(LAST_DAY(m.m1))) - 2) DAY AS d1
            FROM months m)
        SELECT d.`ClubID`, d.n, d.d0, d.d1 FROM days d
        WHERE d.n <= IFNULL(_Min, 0) OR (_Until IS NOT NULL AND d.d0 <= _Until);
    UPDATE `tmpPeriods` n INNER JOIN `SubscriptionCounts` k ON k.`ClubID` = n.`ClubID` AND k.`PeriodFrom` = n.`PeriodFrom`
        SET n.`Members` = k.`Members`, n.`CourtCount` = k.`CourtCount`, n.`IsKept` = 1;
    UPDATE `tmpPeriods` n
        SET n.`Estimate` = IF(n.`PeriodFrom` > _Today, 1, 0),
            n.`Members` = (SELECT COUNT(*) FROM `ClubMembers` m WHERE m.`ClubID` = n.`ClubID` AND m.`Category` IN ('active', 'executive')
                           AND (m.`JoinedDate` IS NULL OR m.`JoinedDate` <= LEAST(n.`PeriodFrom`, _Today))
                           AND (m.`LeftDate` IS NULL OR m.`LeftDate` > LEAST(n.`PeriodFrom`, _Today))),
            n.`CourtCount` = (SELECT COUNT(*) FROM `Places` p WHERE p.`ClubID` = n.`ClubID` AND p.`Kind` = 'court' AND p.`Active` = 1)
        WHERE n.`IsKept` = 0;
    UPDATE `tmpPeriods` n
        SET n.`PriceFrom` = IFNULL((SELECT MAX(x.`ValidFrom`) FROM `SubscriptionPrices` x WHERE x.`ValidFrom` <= n.`PeriodFrom`),
                                   (SELECT MIN(x.`ValidFrom`) FROM `SubscriptionPrices` x));
    UPDATE `tmpPeriods` n
        INNER JOIN `tmpSubscription` t ON t.`ClubID` = n.`ClubID`
        INNER JOIN `SubscriptionPrices` x ON x.`ValidFrom` = n.`PriceFrom`
        SET n.`MonthCents` = IFNULL(t.`AgreedCents`,
                IF(t.`PlanID` > 1, IF(n.`Members` <= x.`Tier1Max`, x.`Tier1Cents`, IF(n.`Members` <= x.`Tier2Max`, x.`Tier2Cents`, x.`Tier3Cents`)), 0)
                + IF(t.`Courts` = 1, n.`CourtCount` * x.`CourtCents`, 0));
    -- a statement of its own: one UPDATE of joined tables does not promise the order of its assignments
    UPDATE `tmpPeriods` n
        INNER JOIN `tmpSubscription` t ON t.`ClubID` = n.`ClubID`
        INNER JOIN `SubscriptionPrices` x ON x.`ValidFrom` = n.`PriceFrom`
        SET n.`AmountCents` = n.`MonthCents` * IF(t.`Period` = 'year', x.`YearMonths`, 1);
END $$

DELIMITER ;
