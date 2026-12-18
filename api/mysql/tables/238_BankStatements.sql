USE `naTerenu`;

-- A BANK STATEMENT AS IMPORTED (izvadak; PLAN §4.5 steps 1 and 7, §5.5, §5.12, §6 `BankStatement`;
-- task 14): one uploaded file of ONE of the club's accounts -- camt.053 (ISO 20022 BkToCstmrStmt)
-- or a CSV export mapped once per bank (CsvMappings). The lines are BankTransactions.
--   FileSha256    the SAME FILE TWICE adds nothing: UK_BankStatements_File answers the statement
--                 that file already made (the controller says "already imported").
--   FileS3Key     statements/<ClubID>/<uuid>.<xml|csv|xlsx>: the file as it came, KEPT (the club's
--                 proof of what the bank said; s3Sweep.ts KEPT_PREFIXES), never rendered, never
--                 executed. Read only through the API. S3ReferencedKeysGet lists it.
--   Iban          the account as the file names it (camt.053 Stmt/Acct/Id/IBAN; a CSV: the
--                 account the treasurer picked). It must be BankAccountID's IBAN.
--   StatementNo   the bank's number of the statement (ElctrncSeqNb, else LglSeqNb, else Stmt/Id);
--                 SeqNo is it as a number when it is one, so a GAP between two statements shows.
--   FromDate / ToDate, OpeningCents / ClosingCents   the period and the booked balances (OPBD or
--                 PRCD, CLBD), signed cents; NULL when the file carries none (a CSV usually).
--   CreditCents / DebitCents   the sum of THE FILE'S booked lines (new and already known alike), so
--                 THE BALANCE CHECK is Opening + Credit - Debit = Closing (ClubStatementsList).
--   LinesInFile = LinesNew + LinesKnown (a line already brought by an earlier file of the same
--                 account: BankTransactions' UK); LinesSkipped = not booked (PDNG) or not in EUR.
-- Written by ClubStatementImport only (one transaction with its lines and their matching). A
-- statement is never deleted: undoing a line's match is the undo.
CREATE TABLE IF NOT EXISTS `BankStatements` (
    `StatementID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `BankAccountID`    int(11) UNSIGNED NOT NULL,
    `Format`           enum('camt053','csv') COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`         varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FileS3Key`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FileSha256`       char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileBytes`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Iban`             varchar(34) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StatementNo`      varchar(35) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SeqNo`            int(11) UNSIGNED NULL DEFAULT NULL,
    `FromDate`         date NULL DEFAULT NULL,
    `ToDate`           date NULL DEFAULT NULL,
    `OpeningCents`     bigint(20) NULL DEFAULT NULL,
    `ClosingCents`     bigint(20) NULL DEFAULT NULL,
    `CreditCents`      bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    `DebitCents`       bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    `LinesInFile`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LinesNew`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LinesKnown`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LinesSkipped`     int(11) UNSIGNED NOT NULL DEFAULT '0',
    `MappingID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ImportedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `ImportedByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ImportedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`StatementID`),
    UNIQUE KEY `UK_BankStatements_File` (`ClubID`, `FileSha256`),
    KEY `IX_BankStatements_Account` (`BankAccountID`, `ToDate`),
    CONSTRAINT `FK_BankStatements_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_BankStatements_ClubBankAccounts`
        FOREIGN KEY (`BankAccountID`) REFERENCES `ClubBankAccounts` (`BankAccountID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
