USE `naTerenu`;

-- THE TREASURY'S ACCOUNTS (PLAN §4.14 step 1, §6 `TreasuryAccount`; task 22): THE CASH BOX (blagajna, one per club) and
-- each of the club's bank accounts (ClubBankAccounts). Made by TreasuryAccountsEnsure the first time the treasury of a club
-- is touched (a bank account added later gets its row then). Never deleted.
--   OpeningCents / OpeningDate   THE CASH BOX'S opening balance (euro cents) and the day it holds for: the treasurer sets
--                 it (ClubTreasuryAccountSave). A BANK ACCOUNT'S opening stays where it always was, on
--                 ClubBankAccounts.OpeningBalance / OpeningDate (Postavke kluba; ClubTreasuryAccountSave writes those two
--                 columns for the treasurer): one fact, one place. NULL here for a bank account.
--                 An account's balance on a day = its opening + every entry from the opening date to that day.
--                 Once a month of the account is CLOSED (MonthClosings), its opening never changes (117936).
--   CashKey       1 for the cash box: UK_TreasuryAccounts_Cash keeps ONE per club.
CREATE TABLE IF NOT EXISTS `TreasuryAccounts` (
    `AccountID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Kind`             enum('cash','bank') COLLATE utf8mb4_unicode_ci NOT NULL,
    `BankAccountID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `OpeningCents`     bigint(20) NULL DEFAULT NULL,
    `OpeningDate`      date NULL DEFAULT NULL,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `UpdatedAt`        datetime NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CashKey`          tinyint(1) GENERATED ALWAYS AS (IF(`Kind` = 'cash', 1, NULL)) STORED,
    PRIMARY KEY (`AccountID`),
    UNIQUE KEY `UK_TreasuryAccounts_Cash` (`ClubID`, `CashKey`),
    UNIQUE KEY `UK_TreasuryAccounts_Bank` (`BankAccountID`),
    KEY `IX_TreasuryAccounts_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_TreasuryAccounts_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
