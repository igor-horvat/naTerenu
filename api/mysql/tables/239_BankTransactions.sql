USE `naTerenu`;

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
--                 not_fee    a grant, a sponsor, a donation...: NotFeeType keeps the income type of
--                            its treasury entry (task 22); 'transfer' = a deposit from the club's
--                            cash box (the transfer's bank side)
--                 ignored    with a reason (Note)
--                 outgoing   an outgoing line: task 22 makes its SUGGESTED expense entry at once
--                            (TreasuryLineEntryMake), the treasurer types it
--   MatchKind     how it was matched / suggested: exact | member | hint | name | manual | family (task 77).
--   RefFamilyNo   task 77: a FAMILY SLIP's reference was found (P1 = 0, P3 = the slip's number from 10000; RefMemberNo NULL).
--   PaymentGroupID  task 77: the line paid several members at once (PaymentGroups); PaymentID is then the group's first.
--   AutoOff       1 once a match of this line was undone: it is never matched automatically again
--                 (re-matching only suggests).
--   TreasuryEntryID   the line's treasury entry (task 22): a payment's first entry (TreasuryPaymentHook), a
--                 "not a fee" income, a transfer, an outgoing line's expense. A BANK ENTRY IS NEVER TYPED TWICE: a
--                 line has its entries only through this link (NULL again when they are storno'd).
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
    `RefFamilyNo`      int(11) UNSIGNED NULL DEFAULT NULL,
    `Status`           enum('matched','suggested','unmatched','not_fee','ignored','outgoing') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'unmatched',
    `MatchKind`        enum('','exact','member','hint','name','manual','family') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SuggestMemberID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `SuggestChargeID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `Suggestion`       json NULL DEFAULT NULL,
    `PaymentID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `PaymentGroupID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `NotFeeType`       enum('','ticket','bar','rental','sponsorship','donation','grant','other','transfer') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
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
