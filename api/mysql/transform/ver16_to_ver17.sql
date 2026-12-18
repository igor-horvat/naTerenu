-- naTerenu DB v16 -> v17  THE TREASURY (Blagajna; task 22; PLAN §4.0, §4.14 steps 1-5 and 7, §5.9, §5.12, §6 `TreasuryAccount`,
--                          `TreasuryEntry`, `TreasuryFile`, `CashCounter`, `MonthClosing`)
--
-- Adds: TreasuryTypes (the income types of the plan and THE ACCOUNTANT'S DRAFT LIST OF EXPENSE TYPES -- the one seed file is
--       mysql/defaultData/treasuryTypes.sql, its rows are repeated below), TreasuryAccounts (the cash box and one row per bank
--       account; the cash box's opening balance), TreasuryEntries (every euro in and out with its type; transfers; storno; the
--       cash documents' uplatnica / isplatnica numbers -- CashCounters had those kinds since v9), TreasuryFiles (the bill's photo
--       or PDF: S3 prefix treasury/<ClubID>/, swept when no row points at it), MonthClosings (a closed month changes only by
--       storno); BankTransactions.NotFeeType + 'transfer' (a deposit from the cash box).
-- THEN, ONCE: every payment, "not a fee" line and outgoing line task 14 recorded gets its entries (TreasuryBackfill: the
--       payments in the order they were paid, so the cash box's uplatnica numbers follow the days).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver16_to_ver17.sql
--       bash bin/saveProceduresInDB.sh
--       bash bin/importInDBFromFile.sh -f mysql/transform/ver16_to_ver17.sql    <- AGAIN: the backfill needs the v17 procs (the
--                                                                                  first run says so and skips it)
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enum widened by appending, the types upserted, the backfill
-- touches only what has no entry, a guarded version row).

ALTER TABLE `BankTransactions` MODIFY COLUMN `NotFeeType` enum('','ticket','bar','rental','sponsorship','donation','grant','other','transfer') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '';

-- THE TYPES OF TREASURY ENTRIES (vrste primitaka i izdataka; PLAN §4.0 "every income and expense line has a type,
-- because the type decides the tax treatment", §4.14 step 2, §10 step 4; task 22). One row per (Direction, Code):
--   Direction 'in'   the INCOME types of PLAN §4.14: the fee plans' five (membership, training, camp, event_fee, other:
--                    FeePlans.IncomeType, Source 'plan') and the "not a fee" ones of a bank line (ticket, bar, rental,
--                    sponsorship, donation, grant: BankTransactions.NotFeeType, Source 'line'). Fixed by the plan.
--   Direction 'out'  the EXPENSE types: a short list THE ACCOUNTANT CONFIRMS (outside step 4; Source 'list'). THE ONE SEED
--                    FILE IS ../defaultData/treasuryTypes.sql: change it there and run it again (an upsert by Direction + Code;
--                    a code that goes is switched off with Active 0, never deleted: entries keep their code).
--   NameHr / NameEn  what the screens, the exports and the cash documents print. Sort: the order offered.
-- A transfer between the cash box and a bank account has NO type (TreasuryEntries.Kind 'transfer', Type ''): it is neither a
-- receipt nor an expenditure. The procs check an entry's type against the ACTIVE rows of its direction (117924).
CREATE TABLE IF NOT EXISTS `TreasuryTypes` (
    `Direction`  enum('in','out') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Code`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameHr`     varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameEn`     varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Source`     enum('plan','line','list') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'list',
    `Sort`       smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Active`     tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`Direction`, `Code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
    `Source`           enum('hand','payment','bank_line') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hand',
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

-- AN ENTRY'S ATTACHMENT (PLAN §4.14 step 2 "the document: the bill's number; a photo or PDF", §6 `TreasuryFile`; task 22):
-- the bill's photo (also from the phone's camera) or a PDF, at most 10 per entry, 10 MB each, PDF or a picture (sniffed, not
-- trusted from the name). Stored PRIVATELY: treasury/<ClubID>/<uuid>.<ext> (S3, or api/uploads/ in the code profile), read
-- only through the API (the treasurer, the president), listed by S3ReferencedKeysGet (swept when no row points at it).
-- Removed (the row deleted) only while the entry's month is OPEN (117940); in a closed month the attachment stays with it.
-- The accountant's ZIP carries them (ClubTreasuryExportGet).
CREATE TABLE IF NOT EXISTS `TreasuryFiles` (
    `FileID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `EntryID`           int(11) UNSIGNED NOT NULL,
    `S3Key`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Bytes`             int(11) UNSIGNED NOT NULL DEFAULT '0',
    `UploadedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UploadedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`FileID`),
    KEY `IX_TreasuryFiles_Entry` (`EntryID`),
    KEY `IX_TreasuryFiles_Uploaded` (`UploadedByUserID`),
    CONSTRAINT `FK_TreasuryFiles_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TreasuryFiles_Entries`
        FOREIGN KEY (`EntryID`) REFERENCES `TreasuryEntries` (`EntryID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A CLOSED MONTH OF ONE ACCOUNT (zaključen mjesec; PLAN §4.14 step 5, §6 `MonthClosing`; task 22): the treasurer (or the
-- president) closes a month that has ENDED; from then on THAT MONTH'S ENTRIES OF THAT ACCOUNT CHANGE ONLY BY STORNO -- no new
-- hand entry dated in it, no correction, no attachment removed, the opening balance fixed; whatever still arrives for it (a
-- late statement line, an undone payment, a storno) is dated the first open day (TreasuryOpenDayGet). Closing a month closes
-- every earlier open month of the account too (one row each, in order). Refused while a SUGGESTED (untyped) expense of those
-- months waits (117934). Never reopened in this version.
--   Month         'YYYYMM'
--   BalanceCents  the account's balance at the month's end, as it was when closed
CREATE TABLE IF NOT EXISTS `MonthClosings` (
    `AccountID`       int(11) UNSIGNED NOT NULL,
    `Month`           char(6) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `BalanceCents`    bigint(20) NOT NULL DEFAULT '0',
    `ClosedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ClosedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ClosedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`AccountID`, `Month`),
    KEY `IX_MonthClosings_Club` (`ClubID`, `Month`),
    KEY `IX_MonthClosings_Closed` (`ClosedByUserID`),
    CONSTRAINT `FK_MonthClosings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MonthClosings_Accounts`
        FOREIGN KEY (`AccountID`) REFERENCES `TreasuryAccounts` (`AccountID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE TYPES: the same rows as mysql/defaultData/treasuryTypes.sql (the one seed file; the accountant's answer changes it there).
DROP TEMPORARY TABLE IF EXISTS `tmpTreasuryTypeSeed`;
CREATE TEMPORARY TABLE `tmpTreasuryTypeSeed` (
    `Direction` VARCHAR(3) NOT NULL, `Code` VARCHAR(20) NOT NULL, `NameHr` VARCHAR(80) NOT NULL, `NameEn` VARCHAR(80) NOT NULL,
    `Source` VARCHAR(4) NOT NULL, `Sort` SMALLINT UNSIGNED NOT NULL, PRIMARY KEY (`Direction`, `Code`));
INSERT INTO `tmpTreasuryTypeSeed` (`Direction`, `Code`, `NameHr`, `NameEn`, `Source`, `Sort`) VALUES
    ('in',  'membership',  'Članarina',                         'Membership fee',            'plan', 10),
    ('in',  'training',    'Trenarina',                         'Training fee',              'plan', 20),
    ('in',  'camp',        'Kamp i pripreme',                   'Camp',                      'plan', 30),
    ('in',  'event_fee',   'Kotizacija',                        'Event fee',                 'plan', 40),
    ('in',  'ticket',      'Ulaznice',                          'Tickets',                   'line', 50),
    ('in',  'bar',         'Šank',                              'Bar',                       'line', 60),
    ('in',  'rental',      'Najam',                             'Rental',                    'line', 70),
    ('in',  'sponsorship', 'Sponzorstvo',                       'Sponsorship',               'line', 80),
    ('in',  'donation',    'Donacija',                          'Donation',                  'line', 90),
    ('in',  'grant',       'Potpora (proračun, zajednica)',     'Grant',                     'line', 100),
    ('in',  'other',       'Ostali primici',                    'Other income',              'plan', 110),
    ('out', 'rent',        'Najam dvorane i terena',            'Hall and field rent',       'list', 10),
    ('out', 'equipment',   'Oprema',                            'Equipment',                 'list', 20),
    ('out', 'competition', 'Suci i natjecanja',                 'Referees and competition',  'list', 30),
    ('out', 'travel',      'Putni troškovi',                    'Travel',                    'list', 40),
    ('out', 'coach_fees',  'Naknade trenerima',                 'Coaches'' fees',            'list', 50),
    ('out', 'bank_fees',   'Bankovne naknade',                  'Bank fees',                 'list', 60),
    ('out', 'other',       'Ostali izdaci',                     'Other expenses',            'list', 70);
INSERT INTO `TreasuryTypes` (`Direction`, `Code`, `NameHr`, `NameEn`, `Source`, `Sort`, `Active`)
    SELECT s.`Direction`, s.`Code`, s.`NameHr`, s.`NameEn`, s.`Source`, s.`Sort`, 1 FROM `tmpTreasuryTypeSeed` s
    ON DUPLICATE KEY UPDATE `NameHr` = VALUES(`NameHr`), `NameEn` = VALUES(`NameEn`), `Source` = VALUES(`Source`), `Sort` = VALUES(`Sort`), `Active` = 1;
UPDATE `TreasuryTypes` t SET t.`Active` = 0
    WHERE t.`Source` = 'list' AND NOT EXISTS (SELECT 1 FROM `tmpTreasuryTypeSeed` s WHERE s.`Direction` = t.`Direction` AND s.`Code` = t.`Code`);
DROP TEMPORARY TABLE IF EXISTS `tmpTreasuryTypeSeed`;

INSERT INTO `VersionDB` (`Version`) SELECT 17 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 17);

-- THE BACKFILL, once the v17 procs are imported (the second run of this file); idempotent.
SET @has = (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME = 'TreasuryBackfill'
            AND ROUTINE_TYPE = 'PROCEDURE');
SET @sql = IF(@has = 1, 'CALL `TreasuryBackfill`(0)',
              'SELECT ''TreasuryBackfill is not imported yet: run bin/saveProceduresInDB.sh, then this file again'' AS `NextStep`');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
