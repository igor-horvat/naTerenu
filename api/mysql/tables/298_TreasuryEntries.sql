USE `naTerenu`;

-- A TREASURY ENTRY (unos u Blagajni; PLAN §4.0, §4.14 steps 2-5, §5.9, §5.12, §6 `TreasuryEntry`; task 22): EVERY EURO IN
-- AND OUT OF THE CLUB'S CASH BOX AND BANK ACCOUNTS, each with a TYPE (the type decides the tax treatment). The books of
-- task 23 (knjiga blagajne, knjiga primitaka i izdataka) are generated from these rows. Amounts are euro cents.
--   AccountID     the account (TreasuryAccounts); for a TRANSFER the account the money LEFT, ToAccountID the one it reached
--   Kind          in (a receipt: primitak) | out (an expenditure: izdatak) | transfer (between the cash box and a bank
--                 account -- a deposit or a withdrawal: it moves money but is NEITHER a receipt NOR an expenditure, so it is
--                 in neither total)
--   AmountCents   > 0; A STORNO IS THE SAME KIND WITH THE AMOUNT NEGATIVE ("crveni storno"), so sums by type net to zero
--   Type          TreasuryTypes' code of the Kind's direction; '' for a transfer and for a SUGGESTED expense not yet typed
--   Status        booked | suggested (an OUTGOING BANK LINE's expense the treasurer has not completed: type, partner, the
--                 bill's photo; PLAN §4.5 step 4)
--   Source        hand      typed in Blagajna (cash entries and transfers only: A BANK ENTRY IS NEVER TYPED, it comes
--                           from the statement)
--                 payment   made by TreasuryPaymentHook from a fee payment (task 14's PaymentMake): ONE ENTRY PER INCOME
--                           TYPE of the charges it paid (the fee plan's IncomeType; the unallocated rest -- the member's
--                           credit -- goes with the largest part, else the member's last fee's type, else membership);
--                           undoing the payment (ClubPaymentUndo) stornos them
--                 bank_line made from a statement line that is not a fee payment: an outgoing line (suggested expense), a
--                           line marked "not a fee" (an income with its type), a transfer's bank side
--   PartnerName / PartnerOibEnc / PartnerOibHash   who the bill is from / the money to (a name; the OIB encrypted with the
--                 field key, context treasury-oib:<ClubID>, and its keyed hash: never stored in the clear)
--   DocumentNo    the bill's own number (broj računa); the cash document's number is CashDoc*
--   MemberID      the member (fees: from the payment); PaymentID / TransactionID   where the entry came from
--   CashDocKind / CashDocYear / CashDocNo   EVERY ENTRY THAT MOVES THE CASH BOX gets the next UPLATNICA (cash in) or
--                 ISPLATNICA (cash out) number of the year from the locked counter row (CashNumberNext; CashCounters): no
--                 gaps, also under parallel requests; a storno gets the next number of the same kind. Printed "U-3/2026",
--                 "I-1/2026". NULL for an entry that does not touch the cash box.
--   StornoOfEntryID / StornoByEntryID / StornoReason   A CASH ENTRY IS NEVER DELETED, and no entry is: a mistake is a STORNO
--                 entry that names the original (one storno per entry: UK_TreasuryEntries_Storno). The storno is dated the
--                 day it is made (the first open day: never inside a closed month).
--   EntryDate     the day of the movement; an entry that arrives for a CLOSED month (a late statement line, an undo) is
--                 dated the first open day (TreasuryOpenDayGet): A CLOSED MONTH NEVER CHANGES.
--   Source refund  task 77: a member's credit paid back (CreditRefunds; cash = an isplatnica made by ClubCreditRefund, bank =
--                 the statement's outgoing line typed 'refund' by CreditRefundLineLink). Never storno'd from Blagajna (118181):
--                 cancel the refund.
--   FundingSource Phase 3 (grants): the column exists, unused.
-- Written ONLY by TreasuryEntryInsert (every new row) and, for the fields a person may correct while the month is open
-- (type, description, partner, the bill's number, the member), ClubTreasuryEntrySave; never deleted -- except a SUGGESTED
-- expense with no number when the treasurer says its line is a transfer already typed by hand (TreasuryLineEntryMake).
CREATE TABLE IF NOT EXISTS `TreasuryEntries` (
    `EntryID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `AccountID`        int(11) UNSIGNED NOT NULL,
    `ToAccountID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `EntryDate`        date NOT NULL,
    `Kind`             enum('in','out','transfer') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`      bigint(20) NOT NULL,
    `Type`             varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('booked','suggested') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booked',
    `Source`           enum('hand','payment','bank_line','refund') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hand',
    `Description`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PartnerName`      varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PartnerOibEnc`    varchar(200) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `PartnerOibHash`   char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `DocumentNo`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MemberID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `PaymentID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `TransactionID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CashDocKind`      enum('uplatnica','isplatnica') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `CashDocYear`      smallint(5) UNSIGNED NULL DEFAULT NULL,
    `CashDocNo`        int(11) UNSIGNED NULL DEFAULT NULL,
    `StornoOfEntryID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `StornoByEntryID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `StornoReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FundingSource`    varchar(60) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `UpdatedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`EntryID`),
    UNIQUE KEY `UK_TreasuryEntries_CashDoc` (`ClubID`, `CashDocYear`, `CashDocKind`, `CashDocNo`),
    UNIQUE KEY `UK_TreasuryEntries_Storno` (`StornoOfEntryID`),
    KEY `IX_TreasuryEntries_Account` (`AccountID`, `EntryDate`),
    KEY `IX_TreasuryEntries_To` (`ToAccountID`, `EntryDate`),
    KEY `IX_TreasuryEntries_Club` (`ClubID`, `EntryDate`),
    KEY `IX_TreasuryEntries_Payment` (`PaymentID`),
    KEY `IX_TreasuryEntries_Line` (`TransactionID`),
    KEY `IX_TreasuryEntries_Member` (`MemberID`),
    KEY `IX_TreasuryEntries_Created` (`CreatedByUserID`),
    KEY `IX_TreasuryEntries_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_TreasuryEntries_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TreasuryEntries_Accounts`
        FOREIGN KEY (`AccountID`) REFERENCES `TreasuryAccounts` (`AccountID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
