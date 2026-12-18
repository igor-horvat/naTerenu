USE `naTerenu`;

-- A club's bank accounts (PLAN §3.1 step 4, §6). The slips name the default one (task 13).
-- Only the president changes them (ClubBankAccountSave), behind the password step-up. Fees go
-- straight to the club's own account: we hold no money.
CREATE TABLE IF NOT EXISTS `ClubBankAccounts` (
    `BankAccountID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    -- 21 characters, HR + 19 digits, mod-97 checked by the API (common/validation/iban.ts).
    `Iban`            varchar(34) COLLATE utf8mb4_unicode_ci NOT NULL,
    `BankName`        varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The account holder's name exactly as the bank has it ('' = the club's LegalName).
    `HolderName`      varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- Euro cents, with the day it holds for (the treasury's opening balance, task 22).
    `OpeningBalance`  bigint(20) NOT NULL DEFAULT '0',
    `OpeningDate`     date NULL DEFAULT NULL,
    `IsDefault`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Active`          tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BankAccountID`),
    UNIQUE KEY `UK_ClubBankAccounts_Iban` (`ClubID`, `Iban`),
    CONSTRAINT `FK_ClubBankAccounts_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
