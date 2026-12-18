USE `naTerenu`;

-- WHAT A PAYMENT (OR A CREDIT) PAID (PLAN §4.5 steps 2-3, §6 `PaymentAllocation`; task 14): an
-- amount of one source put on one charge of the same member.
--   PaymentID        the source is a payment (a bank line or cash) ...
--   CreditChargeID   ... or an OPENING CREDIT (Charges Kind 'opening_credit': the club owed the member
--                    when it started; its PaidCents = how much of it was used). Exactly one is set.
--   ChargeID         the charge paid (Kind fee or opening, open or partly paid when it was made).
--   Auto             1 = made by the credit rule (MemberCreditApply: a credit pays the next charge by
--                    itself), 0 = by the payment that brought the money.
--   Status           active | undone (the payment was undone: ClubPaymentUndo). A charge's PaidCents
--                    is ALWAYS the sum of its active rows (ChargePaidRecalc), never typed.
-- Written by PaymentMake, MemberCreditApply and ClubPaymentUndo, inside their transactions.
-- Never deleted.
CREATE TABLE IF NOT EXISTS `PaymentAllocations` (
    `AllocationID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `PaymentID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `CreditChargeID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `Auto`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Status`           enum('active','undone') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `UndoneAt`         datetime NULL DEFAULT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`AllocationID`),
    KEY `IX_PaymentAllocations_Payment` (`PaymentID`, `Status`),
    KEY `IX_PaymentAllocations_Credit` (`CreditChargeID`, `Status`),
    KEY `IX_PaymentAllocations_Charge` (`ChargeID`, `Status`),
    KEY `IX_PaymentAllocations_Member` (`MemberID`, `Status`),
    CONSTRAINT `FK_PaymentAllocations_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_PaymentAllocations_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_PaymentAllocations_Payments`
        FOREIGN KEY (`PaymentID`) REFERENCES `Payments` (`PaymentID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
