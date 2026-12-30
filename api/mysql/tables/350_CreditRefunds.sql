USE `naTerenu`;

-- PAYING A CREDIT BACK (povrat preplate; PLAN §4.22 step 5, §4.3 step 6: "paying a credit back is a treasury expense entry tied to
-- the member"; task 77): THE TREASURER OR THE PRESIDENT gives a member's credit back, BY BANK OR IN CASH. THE APP PREPARES THE DATA;
-- IT NEVER SENDS MONEY. The credit is used at once by the refund's own charge (Charges Kind 'refund', paid by the member's credit:
-- CreditSpendOn), so it pays nothing else meanwhile.
--   cash   paid at once: the cash box's ISPLATNICA (TreasuryEntryInsert, type 'refund', Source 'refund'); Status paid.
--   bank   PREPARED: the data for the club's internet banking (the payee, their IBAN, the amount, the description; a HUB-3A barcode
--          with the club as the payer: ClubCreditRefundGet). The money leaves from the club's own bank; THE STATEMENT'S OUTGOING
--          LINE pays it (CreditRefundLineLink at import: one prepared refund of that amount -- and that IBAN, when both have one --
--          takes the line, and the line's expense entry is booked with type 'refund'). A bank entry is never typed twice.
--   Cancelled (ClubCreditRefundCancel, with a reason): the refund's charge is cancelled, the credit is the member's again; a cash
--          one's isplatnica is storno'd. A refund's treasury entry is never storno'd from Blagajna (118181): cancel the refund.
--   PayeeName / PayeeIban   who gets it (as the treasurer typed: by default the member's payer, the IBAN the money came from).
-- Written by ClubCreditRefund, ClubCreditRefundCancel and CreditRefundLineLink. Never deleted (the club's books: the names stay;
-- an erased account's ids are cleared).
CREATE TABLE IF NOT EXISTS `CreditRefunds` (
    `RefundID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `Method`           enum('cash','bank') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `PayeeName`        varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PayeeIban`        varchar(34) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Description`      varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('prepared','paid','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'prepared',
    `PaidOn`           date NULL DEFAULT NULL,
    `TransactionID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `TreasuryEntryID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CancelledByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`  varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledAt`      datetime NULL DEFAULT NULL,
    `CancelReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`RefundID`),
    KEY `IX_CreditRefunds_Club` (`ClubID`, `Status`, `CreatedAt`),
    KEY `IX_CreditRefunds_Member` (`MemberID`),
    KEY `IX_CreditRefunds_Charge` (`ChargeID`),
    KEY `IX_CreditRefunds_Transaction` (`TransactionID`),
    CONSTRAINT `FK_CreditRefunds_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CreditRefunds_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
