USE `naTerenu`;

-- A MEMBER'S CREDIT (preplata; PLAN §4.3 step 6, §6 "MemberCredit -- not a table: SUM of unallocated
-- payment amounts (a ledger, never a stored balance)"; task 14) -- A VIEW: what the member paid and
-- was not yet put on a charge, plus what is left of a live opening credit. One row per member with
-- a source of credit (a member with no row has none).
--   FromPayments   active payments' amounts minus their active allocations
--   FromOpening    live opening credits' amounts minus what was used of them (Charges.PaidCents); since task 77 also
--                  a credit moved in from a brother or sister (Kind 'transfer_in', CreditTransfers), the same way
--   CreditCents    the two together. MemberCreditApply spends it on the member's open charges,
--                  oldest due first: so a credit never sits beside an open charge for long -- it
--                  pays the next charge issued.
CREATE OR REPLACE VIEW `MemberCredits` AS
    SELECT x.`ClubID`, x.`MemberID`,
        CAST(SUM(x.`FromPayments`) AS SIGNED) AS `FromPayments`,
        CAST(SUM(x.`FromOpening`) AS SIGNED) AS `FromOpening`,
        CAST(SUM(x.`FromPayments`) + SUM(x.`FromOpening`) AS SIGNED) AS `CreditCents`
    FROM (
        SELECT p.`ClubID`, p.`MemberID`,
            CAST(p.`AmountCents` - IFNULL((SELECT SUM(a.`AmountCents`) FROM `PaymentAllocations` a
                                           WHERE a.`PaymentID` = p.`PaymentID` AND a.`Status` = 'active'), 0) AS SIGNED) AS `FromPayments`,
            CAST(0 AS SIGNED) AS `FromOpening`
            FROM `Payments` p WHERE p.`Status` = 'active' AND p.`MemberID` IS NOT NULL
        UNION ALL
        SELECT c.`ClubID`, c.`MemberID`, CAST(0 AS SIGNED) AS `FromPayments`,
            CAST(IF(c.`AmountCents` > c.`PaidCents`, c.`AmountCents` - c.`PaidCents`, 0) AS SIGNED) AS `FromOpening`
            FROM `Charges` c WHERE c.`Kind` IN ('opening_credit', 'transfer_in') AND c.`Status` <> 'cancelled'
    ) x
    GROUP BY x.`ClubID`, x.`MemberID`;
