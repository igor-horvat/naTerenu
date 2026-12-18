USE `naTerenu`;

-- A BANK'S CSV COLUMNS, MAPPED ONCE AND REMEMBERED (PLAN §4.5 step 1, §6 `CsvMapping`; task 14): one
-- row per club and per HEADER ROW (a bank's export has one): HeaderKey = SHA-256 of the folded
-- header cells in order (statementCsv.ts headerKey), so the next file from that bank is read
-- without asking. Columns = { "<field>": <0-based column>, ... } for date, valueDate, amount |
-- credit + debit, partyName, partyIban, model, reference, description, bankRef, currency
-- (statementCsv.ts CSV_FIELDS); HeaderRow = the header's row in the file (0-based: some banks put
-- the account and the period above it). BankName names it for the screen (the account's bank).
-- Written by ClubStatementImport when the treasurer confirms a mapping (the latest wins).
CREATE TABLE IF NOT EXISTS `CsvMappings` (
    `MappingID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `BankName`         varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `HeaderKey`        char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Headers`          json NULL DEFAULT NULL,
    `Columns`          json NOT NULL,
    `HeaderRow`        smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`MappingID`),
    UNIQUE KEY `UK_CsvMappings_Header` (`ClubID`, `HeaderKey`),
    CONSTRAINT `FK_CsvMappings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
