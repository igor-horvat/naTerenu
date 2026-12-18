USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TreasuryCashDaysFill`;
DELIMITER $$
CREATE PROCEDURE `TreasuryCashDaysFill`(
    IN _AccountID INT UNSIGNED
)
MyProc:BEGIN
    -- AN ACCOUNT'S BALANCE DAY BY DAY (PLAN §4.14 step 5: "the cash balance may never go below zero on any day: the app warns";
    -- task 22): tmpTreasDays (Day, NetCents, BalanceCents) -- every day with a movement, from the opening day on, with the
    -- balance at that day's end (the balance only changes on such a day, so a day below zero is one of these). Twin:
    -- treasuryRules.ts balanceDays / negativeDays. The caller reads `WHERE BalanceCents < 0`. Internal; selects nothing.
    DECLARE myopening BIGINT DEFAULT 0;
    DECLARE myfrom DATE DEFAULT NULL;
    CALL `TreasuryAccountOpening`(_AccountID, myopening, myfrom);
    DROP TEMPORARY TABLE IF EXISTS `tmpTreasDays`;
    CREATE TEMPORARY TABLE `tmpTreasDays` (`Day` DATE NOT NULL PRIMARY KEY, `NetCents` BIGINT NOT NULL, `BalanceCents` BIGINT NOT NULL) ENGINE=MEMORY;
    INSERT INTO `tmpTreasDays` (`Day`, `NetCents`, `BalanceCents`)
        SELECT d.`Day`, d.`Net`, myopening + SUM(d.`Net`) OVER (ORDER BY d.`Day`)
        FROM (SELECT e.`EntryDate` AS `Day`,
                     CAST(SUM(CASE WHEN e.`AccountID` = _AccountID AND e.`Kind` = 'in' THEN e.`AmountCents`
                                   WHEN e.`AccountID` = _AccountID THEN -e.`AmountCents`
                                   ELSE e.`AmountCents` END) AS SIGNED) AS `Net`
              FROM `TreasuryEntries` e
              WHERE (e.`AccountID` = _AccountID OR e.`ToAccountID` = _AccountID) AND e.`EntryDate` >= IFNULL(myfrom, '1000-01-01')
              GROUP BY e.`EntryDate`) d;
END $$

DELIMITER ;
