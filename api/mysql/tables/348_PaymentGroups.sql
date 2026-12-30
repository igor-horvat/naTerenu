USE `naTerenu`;

-- ONE PAYMENT FOR SEVERAL MEMBERS (PLAN §4.22 steps 2 and 7; task 77): money that came in once -- one bank line with a family
-- reference, or cash handed over once for a family -- and paid charges of several members. IT IS SPLIT INTO ONE `Payments` ROW
-- PER MEMBER (Payments.GroupID), so every member's card, credit, undo and every guardian's view stay what they were: a member's
-- payment is that member's (a half-brother's part is never on another child's card), and what is left over is ONE member's credit
-- (CreditMemberID: by default the member of the oldest charge; the treasurer may pick another member of the group before
-- confirming). The group carries what is ONE for the family:
--   cash   ONE CONFIRMATION NUMBER (CashCounters 'confirmation', the same counter as a single payment's: no gaps), ONE
--          treasury entry per income type (TreasuryGroupHook: an UPLATNICA), the confirmation mailed once to the payers of all
--          the members (FamilyPayersFill);
--   bank   the line (TransactionID: every payment of the group carries it), the family slip it came with.
--   Status active | undone: undoing any payment of a group undoes THE GROUP (ClubPaymentUndo): the line goes back to unmatched.
-- Written by PaymentGroupMake (BankLineFamilyPay, ClubCashFamilyPaymentAdd) and ClubPaymentUndo. Never deleted (an erased
-- account's ids are cleared; the names stay: the club's records, as Payments).
CREATE TABLE IF NOT EXISTS `PaymentGroups` (
    `GroupID`              int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`               int(11) UNSIGNED NOT NULL,
    `Method`               enum('bank','cash') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`          int(11) UNSIGNED NOT NULL,
    `PaidOn`               date NOT NULL,
    `TransactionID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `FamilySlipID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `CreditMemberID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `PayerName`            varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`                 varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TakenByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `TakenByName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmationYear`     smallint(5) UNSIGNED NULL DEFAULT NULL,
    `ConfirmationNo`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmationMailedAt` datetime NULL DEFAULT NULL,
    `ConfirmationMails`    tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `TreasuryEntryID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `Status`               enum('active','undone') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `UndoneAt`             datetime NULL DEFAULT NULL,
    `UndoneByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `UndoneByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `UndoReason`           varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`            datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`GroupID`),
    UNIQUE KEY `UK_PaymentGroups_Confirmation` (`ClubID`, `ConfirmationYear`, `ConfirmationNo`),
    KEY `IX_PaymentGroups_Club` (`ClubID`, `PaidOn`),
    KEY `IX_PaymentGroups_Transaction` (`TransactionID`),
    KEY `IX_PaymentGroups_FamilySlip` (`FamilySlipID`),
    CONSTRAINT `FK_PaymentGroups_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
