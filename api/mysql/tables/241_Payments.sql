USE `naTerenu`;

-- A PAYMENT OF A MEMBER'S FEES (uplata; PLAN §4.3 step 6, §4.5 steps 3 and 5, §5.12, §6 `Payment`;
-- task 14): money that reached the club FOR ONE MEMBER -- a matched bank line (Method bank,
-- TransactionID) or cash handed to the treasurer or the president (Method cash). Amounts are
-- integer euro cents. WE NEVER HOLD MONEY: a payment records what the club received.
--   How it is spent is PaymentAllocations (charge, amount); WHAT IS NOT ALLOCATED IS THE MEMBER'S
--   CREDIT (the view MemberCredits: a sum, never a stored balance), and it pays the next charge
--   issued for the member by itself (MemberCreditApply).
--   MemberID      NULL is allowed by the plan's model ("member?"); every payment of task 14 names one.
--   PayerName     who paid: the bank line's party; for cash, who handed it over (as typed).
--   TakenBy*      cash: who received it (the treasurer or the president: PLAN §9 question 13).
--   Status        active | undone. UNDOING (ClubPaymentUndo; audited; a reason) reverses the
--                 payment AND its allocations; the charges and the card follow. The row stays: a
--                 cash payment keeps its confirmation's number (no gaps), struck out.
--   Live          1 while active: UK_Payments_Transaction keeps ONE active payment per bank line AND MEMBER (task 77: a
--                 family's line pays each child by a payment of its own, all of one group).
--   GroupID       task 77: the PaymentGroups row when the money came once for several members (a family reference, cash
--                 for a family): the group has the confirmation's number and the treasury entries; undoing one undoes all.
--   ConfirmationYear / ConfirmationNo   CASH: the "potvrda o uplati" number, the next of the
--                 club's year from the locked counter row (CashCounters 'confirmation'): no gaps,
--                 never reused, shown as "<No>/<Year>". NULL for a bank payment.
--   ConfirmationMailedAt / ConfirmationMails   when the confirmation PDF was mailed to the member's
--                 payers and to how many (never in setup: ClubSendCheck 'parents').
--   TreasuryEntryID   the payment's (first) treasury entry -- one per income type of what it paid; a cash one with its
--                 uplatnica number (TreasuryPaymentHook, task 22). Undoing the payment stornos them; the id stays.
-- Written by PaymentMake (the one place a payment is made: BankLinePay for a bank line,
-- ClubCashPaymentAdd for cash) and ClubPaymentUndo; each is one transaction that writes who.
-- Never deleted (an erased account's ids are cleared, the names stay: the club's records).
CREATE TABLE IF NOT EXISTS `Payments` (
    `PaymentID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`               int(11) UNSIGNED NOT NULL,
    `MemberID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `Method`               enum('bank','cash') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`          int(11) UNSIGNED NOT NULL,
    `PaidOn`               date NOT NULL,
    `TransactionID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `GroupID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `PayerName`            varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`                 varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TakenByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `TakenByName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`               enum('active','undone') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `UndoneAt`             datetime NULL DEFAULT NULL,
    `UndoneByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `UndoneByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `UndoReason`           varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmationYear`     smallint(5) UNSIGNED NULL DEFAULT NULL,
    `ConfirmationNo`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmationMailedAt` datetime NULL DEFAULT NULL,
    `ConfirmationMails`    tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `TreasuryEntryID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`            datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Live`                 tinyint(1) GENERATED ALWAYS AS (IF(`Status` = 'active', 1, NULL)) STORED,
    `DateLC`               timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PaymentID`),
    -- in the order a database migrated to 27 lists them (the transaction's key made again by ver26_to_ver27, the group's added last)
    UNIQUE KEY `UK_Payments_Confirmation` (`ClubID`, `ConfirmationYear`, `ConfirmationNo`),
    UNIQUE KEY `UK_Payments_Transaction` (`TransactionID`, `MemberID`, `Live`),
    KEY `IX_Payments_Member` (`MemberID`, `Status`, `PaidOn`),
    KEY `IX_Payments_Club` (`ClubID`, `PaidOn`),
    KEY `IX_Payments_Group` (`GroupID`),
    CONSTRAINT `FK_Payments_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Payments_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
