USE `naTerenu`;

-- THE MEMBER CARD'S LINES (kartica člana; PLAN §4.3 step 7; task 12) -- A VIEW, NEVER A STORED
-- BALANCE: every line that moves what a member owes, as a debit (the member owes more) or a credit
-- (the member owes less). The card is this view in date order with a running sum; a member's
-- balance is SUM(DebitCents) - SUM(CreditCents) (above zero = owes).
--   a charge or an opening debt   debit = its amount; cancelled = 0 (the line stays, struck out);
--                                 written off = only what was paid before the write-off
--   an opening credit             credit = its amount (cancelled = 0)
--   task 77                       refund (a credit paid back) and transfer_out (moved to a brother or sister):
--                                 debits, paid by the credit; transfer_in: a credit, as an opening credit. A
--                                 SPLIT charge is cancelled (0) and its instalments are charges of their own.
--   a payment (task 14)           credit = its amount, EntryKind 'payment', RefID = the PaymentID,
--                                 Status active | undone (undone = 0: the line stays, struck out),
--                                 PlanName = the method ('bank' | 'cash'), DueDate NULL
-- The card, MemberFeeState and every list follow by themselves. Keep the column list. How a payment
-- was spent (PaymentAllocations) does not move the balance: it only says which charges are paid.
-- Every text column is COLLATE utf8mb4_unicode_ci in both halves (a UNION of a cast and a column
-- of two collations is "Illegal mix of collations").
CREATE OR REPLACE VIEW `MemberLedger` AS
    SELECT c.`ClubID`, c.`MemberID`, c.`EntryDate`,
        CAST(IF(c.`Kind` = 'fee', 'charge', c.`Kind`) AS CHAR(16)) COLLATE utf8mb4_unicode_ci AS `EntryKind`,
        c.`ChargeID` AS `RefID`, c.`PlanName`, c.`Period`, c.`DueDate`, CAST(c.`Status` AS CHAR(12)) COLLATE utf8mb4_unicode_ci AS `Status`,
        CAST(CASE WHEN c.`Kind` IN ('opening_credit', 'transfer_in') OR c.`Status` = 'cancelled' THEN 0
                  WHEN c.`Status` = 'written_off' THEN c.`PaidCents`
                  ELSE c.`AmountCents` END AS SIGNED) AS `DebitCents`,
        CAST(IF(c.`Kind` IN ('opening_credit', 'transfer_in') AND c.`Status` <> 'cancelled', c.`AmountCents`, 0) AS SIGNED) AS `CreditCents`
        FROM `Charges` c
    UNION ALL
    SELECT p.`ClubID`, p.`MemberID`, p.`PaidOn`, CAST('payment' AS CHAR(16)) COLLATE utf8mb4_unicode_ci, p.`PaymentID`,
        CAST(p.`Method` AS CHAR(80)) COLLATE utf8mb4_unicode_ci, CAST('' AS CHAR(6)) COLLATE utf8mb4_unicode_ci, NULL,
        CAST(p.`Status` AS CHAR(12)) COLLATE utf8mb4_unicode_ci, CAST(0 AS SIGNED), CAST(IF(p.`Status` = 'active', p.`AmountCents`, 0) AS SIGNED)
        FROM `Payments` p WHERE p.`MemberID` IS NOT NULL;
