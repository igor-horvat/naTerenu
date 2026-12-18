USE `naTerenu`;

-- "DOES THIS MEMBER OWE, AND FOR HOW LONG" (PLAN §4.3 step 8, §2.1, §4.6 step 4; tasks 12 and 15) -- THE
-- one place: one row per member with a card line.
--   BalanceCents   the ledger's sum (above zero = owes)
--   OverdueCents   the unpaid part of live charges whose due date has passed
--   OwesLongDays   THE CLUB'S "OPOMENA" STEP (DunningSteps 'warning'.Days; no row = 21, the plan's
--                  default -- dunningRules.ts DUNNING_DEFAULTS): task 15 made "owes long" the club's
--   FeeState       ok    nothing overdue (or the balance is not above zero)
--                  warn  owes: something is overdue
--                  bad   owes long: the oldest overdue charge was due OwesLongDays or more days ago
--                        (the day the opomena goes; feeRules.ts feeState is the twin)
-- A member with no row owes nothing ('ok'). WHO GETS WHICH COLUMN is the procs' business: the
-- president and the treasurer the amounts; the secretary only "owes / doesn't" (FeeState <> 'ok');
-- a coach and a team manager the FeeState as one icon, NEVER AN AMOUNT.
CREATE OR REPLACE VIEW `MemberFeeState` AS
    SELECT l.`ClubID`, l.`MemberID`, l.`BalanceCents`, IFNULL(o.`OverdueCents`, 0) AS `OverdueCents`, o.`OldestOverdue`,
        CAST(IFNULL(ds.`Days`, 21) AS SIGNED) AS `OwesLongDays`,
        CAST(CASE WHEN l.`BalanceCents` <= 0 OR IFNULL(o.`OverdueCents`, 0) = 0 THEN 'ok'
                  WHEN o.`OldestOverdue` <= CURDATE() - INTERVAL IFNULL(ds.`Days`, 21) DAY THEN 'bad'
                  ELSE 'warn' END AS CHAR(4)) AS `FeeState`
        FROM (SELECT g.`ClubID`, g.`MemberID`, CAST(SUM(g.`DebitCents`) - SUM(g.`CreditCents`) AS SIGNED) AS `BalanceCents`
                  FROM `MemberLedger` g GROUP BY g.`ClubID`, g.`MemberID`) l
        LEFT JOIN (SELECT c.`MemberID`, CAST(SUM(c.`AmountCents` - c.`PaidCents`) AS SIGNED) AS `OverdueCents`, MIN(c.`DueDate`) AS `OldestOverdue`
                       FROM `Charges` c
                       WHERE c.`Kind` IN ('fee', 'opening') AND c.`Status` IN ('open', 'partly') AND c.`DueDate` < CURDATE()
                       GROUP BY c.`MemberID`) o ON o.`MemberID` = l.`MemberID`
        LEFT JOIN `DunningSteps` ds ON ds.`ClubID` = l.`ClubID` AND ds.`StepKey` = 'warning';
