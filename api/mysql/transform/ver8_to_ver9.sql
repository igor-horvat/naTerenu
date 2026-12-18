-- naTerenu DB v8 -> v9  BANK STATEMENTS, MATCHING, PAYMENTS AND CASH (task 14; PLAN §4.3 step 6, §4.5, §5.5, §5.12, §6)
--
-- Adds: BankStatements (one imported camt.053 / CSV file of one of the club's accounts, with its
--       balances), BankTransactions (its lines: idempotent per account by the bank's reference or a
--       hash; the HR01 reference as found; matched / suggested / unmatched / not a fee / ignored /
--       outgoing), CsvMappings (a bank's CSV columns, remembered), Payments (bank or cash, active /
--       undone; a cash payment's confirmation number), PaymentAllocations (what a payment or an
--       opening credit paid), PayerHints (who pays for whom, learned from matches), CashCounters
--       (the gapless numbers: the confirmation now, task 22's uplatnica / isplatnica later) and the
--       VIEW MemberCredits (a member's credit: never a stored balance).
-- Views: MemberLedger gets the payments as credit lines (EntryKind 'payment'); its file is now
--       tables/246_MemberLedger.sql and MemberFeeState's 247_ (they must load after Payments).
-- S3:   statements/<ClubID>/<uuid>.<xml|csv|xlsx> -- KEPT (s3Sweep.ts KEPT_PREFIXES), listed by
--       S3ReferencedKeysGet.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver8_to_ver9.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE VIEW).
-- An opening credit that existed before this version pays the member's open charges the next time
-- something happens to that member (a charge issued, a payment); the demo seed applies the demo's.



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

-- ONE LINE OF A BANK STATEMENT (stavka izvatka; PLAN §4.5 steps 1-4, §6 `BankTransaction`; task 14).
--   LineKey       THE SAME LINE TWICE ADDS NOTHING (UK_BankTransactions_Line, per account): 'r:' +
--                 the bank's own reference (camt.053 AcctSvcrRef; a CSV's mapped reference column)
--                 when the file gives one that is unique in it, else 'h:' + SHA-256 of the booking
--                 day, in / out, the amount, the other party, the reference / description and the
--                 line's n-th place among identical lines of the same file (statementRules.ts
--                 lineKey) -- so two equal payments of one day stay two, and the same file again
--                 is the same keys. The first file that brought a line owns it (StatementID).
--   Direction     in (a payment to the club) | out (the club paid: task 22 makes its expense entry).
--   PartyName / PartyIban   the other side as the bank printed it: the PAYER of an incoming line,
--                 the PAYEE of an outgoing one. PartyIbanHash is its keyed hash (FieldCrypto, scope
--                 payer-iban:<ClubID>) and PartyNameKey its folded words, sorted (PayerHints).
--   Model / Reference / Description   the structured creditor reference and the free text.
--   RefFound .. RefPlanNo   OUR HR01 REFERENCE AS FOUND (statementRules.ts findFeeReference): in
--                 the structured field or TYPED INTO THE DESCRIPTION, hyphens and spaces ignored;
--                 RefValid = its MOD11INI control digit holds; the parts even when it does not
--                 (P1 alone still finds the member).
--   Status        matched    a Payment was made (PaymentID): by the exact reference with no click,
--                            or the treasurer accepted / picked
--                 suggested  a member was found (the reference named a member but not an open
--                            charge of this amount, a PayerHint, a member's name): SuggestMemberID,
--                            SuggestChargeID (the named charge) and Suggestion (what accepting would
--                            pay) -- NEVER applied without a click
--                 unmatched  nothing found (Suggestion may list Candidates)
--                 not_fee    a grant, a sponsor, a donation...: NotFeeType keeps the income type
--                            for task 22's treasury entry
--                 ignored    with a reason (Note)
--                 outgoing   an outgoing line, kept for task 22 (a suggested expense entry)
--   MatchKind     how it was matched / suggested: exact | member | hint | name | manual.
--   AutoOff       1 once a match of this line was undone: it is never matched automatically again
--                 (re-matching only suggests).
--   TreasuryEntryID   task 22's entry for this line (NULL now).
-- Written by ClubStatementImport (with BankLineMatch), BankLineMatch, BankLinePay and the
-- treasurer's decisions (ClubBankLineAccept / Assign / NotFee / Ignore / Reopen, ClubPaymentUndo),
-- each one transaction that writes who decided. Never deleted.
CREATE TABLE IF NOT EXISTS `BankTransactions` (
    `TransactionID`    int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `StatementID`      int(11) UNSIGNED NOT NULL,
    `BankAccountID`    int(11) UNSIGNED NOT NULL,
    `LineKey`          varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `BankRef`          varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BookingDate`      date NOT NULL,
    `ValueDate`        date NULL DEFAULT NULL,
    `Direction`        enum('in','out') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `PartyName`        varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PartyIban`        varchar(34) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PartyIbanHash`    char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `PartyNameKey`     varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Model`            varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Reference`        varchar(35) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Description`      varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RefFound`         varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RefSource`        enum('','structured','description') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RefValid`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `RefMemberNo`      int(11) UNSIGNED NULL DEFAULT NULL,
    `RefPeriod`        char(6) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RefPlanNo`        smallint(5) UNSIGNED NULL DEFAULT NULL,
    `Status`           enum('matched','suggested','unmatched','not_fee','ignored','outgoing') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'unmatched',
    `MatchKind`        enum('','exact','member','hint','name','manual') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SuggestMemberID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `SuggestChargeID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `Suggestion`       json NULL DEFAULT NULL,
    `PaymentID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `NotFeeType`       enum('','ticket','bar','rental','sponsorship','donation','grant','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AutoOff`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    `TreasuryEntryID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`TransactionID`),
    UNIQUE KEY `UK_BankTransactions_Line` (`BankAccountID`, `LineKey`),
    KEY `IX_BankTransactions_Statement` (`StatementID`, `Status`),
    KEY `IX_BankTransactions_Club` (`ClubID`, `Status`, `BookingDate`),
    KEY `IX_BankTransactions_Suggest` (`SuggestMemberID`),
    KEY `IX_BankTransactions_Payment` (`PaymentID`),
    CONSTRAINT `FK_BankTransactions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_BankTransactions_BankStatements`
        FOREIGN KEY (`StatementID`) REFERENCES `BankStatements` (`StatementID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
--   Live          1 while active: UK_Payments_Transaction keeps ONE active payment per bank line.
--   ConfirmationYear / ConfirmationNo   CASH: the "potvrda o uplati" number, the next of the
--                 club's year from the locked counter row (CashCounters 'confirmation'): no gaps,
--                 never reused, shown as "<No>/<Year>". NULL for a bank payment.
--   ConfirmationMailedAt / ConfirmationMails   when the confirmation PDF was mailed to the member's
--                 payers and to how many (never in setup: ClubSendCheck 'parents').
--   TreasuryEntryID   task 22's cash / bank entry for this payment (TreasuryPaymentHook; NULL now).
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
    UNIQUE KEY `UK_Payments_Transaction` (`TransactionID`, `Live`),
    UNIQUE KEY `UK_Payments_Confirmation` (`ClubID`, `ConfirmationYear`, `ConfirmationNo`),
    KEY `IX_Payments_Member` (`MemberID`, `Status`, `PaidOn`),
    KEY `IX_Payments_Club` (`ClubID`, `PaidOn`),
    CONSTRAINT `FK_Payments_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Payments_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- WHO PAYS FOR WHOM, LEARNED (PLAN §4.5 step 2, §6 `PayerHint`; task 14): when a bank line is
-- matched to a member -- by its exact reference, or because the treasurer accepted or picked --
-- the payer's IBAN (its keyed hash: FieldCrypto, scope payer-iban:<ClubID>; the IBAN itself is not
-- kept here) and name (as printed, and folded: NameKey) are remembered for that member. A later
-- line WITHOUT a reference from the same IBAN (else the same name) is then SUGGESTED for that
-- member -- never matched without a click. One row per (club, IBAN hash or name, member); Uses and
-- LastAt rank them. Written by PayerHintLearn only.
CREATE TABLE IF NOT EXISTS `PayerHints` (
    `HintID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `IbanHash`    char(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PayerName`   varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NameKey`     varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MemberID`    int(11) UNSIGNED NOT NULL,
    `Uses`        int(11) UNSIGNED NOT NULL DEFAULT '1',
    `LastAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`HintID`),
    UNIQUE KEY `UK_PayerHints` (`ClubID`, `IbanHash`, `NameKey`, `MemberID`),
    KEY `IX_PayerHints_Name` (`ClubID`, `NameKey`),
    KEY `IX_PayerHints_Member` (`MemberID`),
    CONSTRAINT `FK_PayerHints_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_PayerHints_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE CASH DOCUMENTS' NUMBERS, WITH NO GAPS (PLAN §4.14 step 4, §6 `CashCounter`; task 14 makes the
-- table for the CONFIRMATION OF A CASH PAYMENT -- "potvrda o uplati" -- and task 22 adds its
-- uplatnica / isplatnica numbers to the same rule): one row per (club, year, kind) with the last
-- number given. CashNumberNext is the only writer: it raises LastNo INSIDE THE CALLER'S TRANSACTION,
-- so the row's lock makes two parallel cash payments wait for each other and get consecutive
-- numbers; a rolled-back payment rolls its number back too (no gap). A number is never reused: the
-- counter only goes up, and an undone payment keeps its number. The MemberCounters pattern.
CREATE TABLE IF NOT EXISTS `CashCounters` (
    `ClubID`  int(11) UNSIGNED NOT NULL,
    `Year`    smallint(5) UNSIGNED NOT NULL,
    `Kind`    enum('confirmation','uplatnica','isplatnica') COLLATE utf8mb4_unicode_ci NOT NULL,
    `LastNo`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`  timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `Year`, `Kind`),
    CONSTRAINT `FK_CashCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A MEMBER'S CREDIT (preplata; PLAN §4.3 step 6, §6 "MemberCredit -- not a table: SUM of unallocated
-- payment amounts (a ledger, never a stored balance)"; task 14) -- A VIEW: what the member paid and
-- was not yet put on a charge, plus what is left of a live opening credit. One row per member with
-- a source of credit (a member with no row has none).
--   FromPayments   active payments' amounts minus their active allocations
--   FromOpening    live opening credits' amounts minus what was used of them (Charges.PaidCents)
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
        SELECT c.`ClubID`, c.`MemberID`, CAST(0 AS SIGNED),
            CAST(IF(c.`AmountCents` > c.`PaidCents`, c.`AmountCents` - c.`PaidCents`, 0) AS SIGNED)
            FROM `Charges` c WHERE c.`Kind` = 'opening_credit' AND c.`Status` <> 'cancelled'
    ) x
    GROUP BY x.`ClubID`, x.`MemberID`;

-- THE MEMBER CARD'S LINES (kartica člana; PLAN §4.3 step 7; task 12) -- A VIEW, NEVER A STORED
-- BALANCE: every line that moves what a member owes, as a debit (the member owes more) or a credit
-- (the member owes less). The card is this view in date order with a running sum; a member's
-- balance is SUM(DebitCents) - SUM(CreditCents) (above zero = owes).
--   a charge or an opening debt   debit = its amount; cancelled = 0 (the line stays, struck out);
--                                 written off = only what was paid before the write-off
--   an opening credit             credit = its amount (cancelled = 0)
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
        CAST(CASE WHEN c.`Kind` = 'opening_credit' OR c.`Status` = 'cancelled' THEN 0
                  WHEN c.`Status` = 'written_off' THEN c.`PaidCents`
                  ELSE c.`AmountCents` END AS SIGNED) AS `DebitCents`,
        CAST(IF(c.`Kind` = 'opening_credit' AND c.`Status` <> 'cancelled', c.`AmountCents`, 0) AS SIGNED) AS `CreditCents`
        FROM `Charges` c
    UNION ALL
    SELECT p.`ClubID`, p.`MemberID`, p.`PaidOn`, CAST('payment' AS CHAR(16)) COLLATE utf8mb4_unicode_ci, p.`PaymentID`,
        CAST(p.`Method` AS CHAR(80)) COLLATE utf8mb4_unicode_ci, CAST('' AS CHAR(6)) COLLATE utf8mb4_unicode_ci, NULL,
        CAST(p.`Status` AS CHAR(12)) COLLATE utf8mb4_unicode_ci, CAST(0 AS SIGNED), CAST(IF(p.`Status` = 'active', p.`AmountCents`, 0) AS SIGNED)
        FROM `Payments` p WHERE p.`MemberID` IS NOT NULL;

INSERT INTO `VersionDB` (`Version`) SELECT 9 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 9);
