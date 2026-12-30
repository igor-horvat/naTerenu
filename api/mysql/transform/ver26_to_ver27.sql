-- naTerenu DB v26 -> v27  ONE PAYMENT FOR SEVERAL CHILDREN, INSTALMENTS AND CREDITS (task 77; PLAN §4.22, §6)
--
-- Adds: FamilySlips + FamilySlipCharges (a payer's one slip for open charges of several members of one club: one amount, one
--       reference HR01 0-<YYYYMM>-<No><K>, the charges' open amounts as they were), PaymentGroups (money that came once for several
--       members, split into one payment per member: Payments.GroupID), InstalmentRequests (a payer asks, the club decides),
--       CreditRefunds (a credit paid back by bank or cash: the data prepared, never sent), CreditTransfers (a credit moved to a
--       brother or sister, with the payer who agreed);
--       Charges.Kind + refund, transfer_out, transfer_in; Charges.InstalmentOfChargeID / InstalmentNo / Instalments (a charge split
--       into parts); Payments.GroupID and UK_Payments_Transaction now (TransactionID, MemberID, Live); BankTransactions.MatchKind +
--       family, RefFamilyNo, PaymentGroupID; TreasuryEntries.Source + refund; the treasury type out 'refund'; Notifications.Type +
--       instalment_asked, instalment_decided; the views MemberCredits, MemberLedger and SlipCharges know the new kinds.
-- Nothing existing changes meaning: every charge is InstalmentNo 0 / Instalments 0 (not split), every payment GroupID NULL (one
-- member's), the old unique key's rows are unique under the new one.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver26_to_ver27.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the columns and keys guarded, the enums widened by MODIFY with every
-- value, the views replaced, the type an upsert, a guarded version row).

-- ---- as mysql/tables/346_FamilySlips.sql ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `FamilySlips` (
    `FamilySlipID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `No`               int(11) UNSIGNED NOT NULL,
    `Period`           char(6) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Model`            char(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HR01',
    `Reference`        varchar(22) COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReplacedByID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `ReplacedAt`       datetime NULL DEFAULT NULL,
    `UsedAt`           datetime NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`FamilySlipID`),
    UNIQUE KEY `UK_FamilySlips_No` (`ClubID`, `No`),
    KEY `IX_FamilySlips_Reference` (`ClubID`, `Reference`),
    KEY `IX_FamilySlips_By` (`ByUserID`, `ReplacedByID`),
    CONSTRAINT `FK_FamilySlips_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/347_FamilySlipCharges.sql ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `FamilySlipCharges` (
    `FamilySlipID`     int(11) UNSIGNED NOT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`FamilySlipID`, `ChargeID`),
    KEY `IX_FamilySlipCharges_Charge` (`ChargeID`),
    KEY `IX_FamilySlipCharges_Member` (`MemberID`),
    CONSTRAINT `FK_FamilySlipCharges_FamilySlips`
        FOREIGN KEY (`FamilySlipID`) REFERENCES `FamilySlips` (`FamilySlipID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_FamilySlipCharges_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/348_PaymentGroups.sql -------------------------------------------------------------------------------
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

-- ---- as mysql/tables/349_InstalmentRequests.sql --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `InstalmentRequests` (
    `RequestID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `Parts`            tinyint(3) UNSIGNED NOT NULL,
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','approved','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `AskedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `AskedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    `DecisionNote`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Live`             tinyint(1) GENERATED ALWAYS AS (IF(`Status` = 'open', 1, NULL)) STORED,
    PRIMARY KEY (`RequestID`),
    UNIQUE KEY `UK_InstalmentRequests_Open` (`ChargeID`, `Live`),
    KEY `IX_InstalmentRequests_Club` (`ClubID`, `Status`, `CreatedAt`),
    KEY `IX_InstalmentRequests_Member` (`MemberID`),
    KEY `IX_InstalmentRequests_Asked` (`AskedByUserID`),
    CONSTRAINT `FK_InstalmentRequests_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_InstalmentRequests_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/350_CreditRefunds.sql -------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `CreditRefunds` (
    `RefundID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ChargeID`         int(11) UNSIGNED NOT NULL,
    `Method`           enum('cash','bank') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `PayeeName`        varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PayeeIban`        varchar(34) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Description`      varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('prepared','paid','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'prepared',
    `PaidOn`           date NULL DEFAULT NULL,
    `TransactionID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `TreasuryEntryID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CancelledByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`  varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledAt`      datetime NULL DEFAULT NULL,
    `CancelReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`RefundID`),
    KEY `IX_CreditRefunds_Club` (`ClubID`, `Status`, `CreatedAt`),
    KEY `IX_CreditRefunds_Member` (`MemberID`),
    KEY `IX_CreditRefunds_Charge` (`ChargeID`),
    KEY `IX_CreditRefunds_Transaction` (`TransactionID`),
    CONSTRAINT `FK_CreditRefunds_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CreditRefunds_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/351_CreditTransfers.sql -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `CreditTransfers` (
    `TransferID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `FromMemberID`     int(11) UNSIGNED NOT NULL,
    `ToMemberID`       int(11) UNSIGNED NOT NULL,
    `AmountCents`      int(11) UNSIGNED NOT NULL,
    `OutChargeID`      int(11) UNSIGNED NOT NULL,
    `InChargeID`       int(11) UNSIGNED NOT NULL,
    `AgreedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AgreedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AgreedHow`        enum('in_person','phone','email','message') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AgreedOn`         date NOT NULL,
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`TransferID`),
    KEY `IX_CreditTransfers_Club` (`ClubID`, `CreatedAt`),
    KEY `IX_CreditTransfers_From` (`FromMemberID`),
    KEY `IX_CreditTransfers_To` (`ToMemberID`),
    KEY `IX_CreditTransfers_Agreed` (`AgreedByUserID`),
    CONSTRAINT `FK_CreditTransfers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- Charges (as mysql/tables/233_Charges.sql) -------------------------------------------------------------------------
ALTER TABLE `Charges` MODIFY COLUMN `Kind`             enum('fee','opening','opening_credit','refund','transfer_out','transfer_in') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'fee';
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Charges' AND COLUMN_NAME = 'InstalmentOfChargeID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Charges` ADD COLUMN `InstalmentOfChargeID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `RunID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Charges' AND COLUMN_NAME = 'InstalmentNo');
SET @sql = IF(@has = 0, 'ALTER TABLE `Charges` ADD COLUMN `InstalmentNo`     tinyint(3) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `InstalmentOfChargeID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Charges' AND COLUMN_NAME = 'Instalments');
SET @sql = IF(@has = 0, 'ALTER TABLE `Charges` ADD COLUMN `Instalments`      tinyint(3) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `InstalmentNo`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Charges' AND INDEX_NAME = 'IX_Charges_InstalmentOf');
SET @sql = IF(@has = 0, 'ALTER TABLE `Charges` ADD KEY `IX_Charges_InstalmentOf` (`InstalmentOfChargeID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- Payments (as mysql/tables/241_Payments.sql): a family's line pays each member by a payment of its own -----------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Payments' AND COLUMN_NAME = 'GroupID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Payments` ADD COLUMN `GroupID`              int(11) UNSIGNED NULL DEFAULT NULL AFTER `TransactionID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Payments' AND INDEX_NAME = 'IX_Payments_Group');
SET @sql = IF(@has = 0, 'ALTER TABLE `Payments` ADD KEY `IX_Payments_Group` (`GroupID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Payments' AND INDEX_NAME = 'UK_Payments_Transaction' AND COLUMN_NAME = 'MemberID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Payments` DROP INDEX `UK_Payments_Transaction`, ADD UNIQUE KEY `UK_Payments_Transaction` (`TransactionID`, `MemberID`, `Live`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- BankTransactions (as mysql/tables/239_BankTransactions.sql) --------------------------------------------------------
ALTER TABLE `BankTransactions` MODIFY COLUMN `MatchKind`        enum('','exact','member','hint','name','manual','family') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '';
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'BankTransactions' AND COLUMN_NAME = 'RefFamilyNo');
SET @sql = IF(@has = 0, 'ALTER TABLE `BankTransactions` ADD COLUMN `RefFamilyNo`      int(11) UNSIGNED NULL DEFAULT NULL AFTER `RefPlanNo`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'BankTransactions' AND COLUMN_NAME = 'PaymentGroupID');
SET @sql = IF(@has = 0, 'ALTER TABLE `BankTransactions` ADD COLUMN `PaymentGroupID`   int(11) UNSIGNED NULL DEFAULT NULL AFTER `PaymentID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- TreasuryEntries (as mysql/tables/298_TreasuryEntries.sql) ----------------------------------------------------------
ALTER TABLE `TreasuryEntries` MODIFY COLUMN `Source`           enum('hand','payment','bank_line','refund') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hand';

-- ---- the treasury's type (as mysql/defaultData/treasuryTypes.sql) -----------------------------------------------------------
INSERT INTO `TreasuryTypes` (`Direction`, `Code`, `NameHr`, `NameEn`, `Source`, `Sort`, `Active`)
    VALUES ('out', 'refund', 'Povrat preplate članu', 'Refund to a member', 'plan', 65, 1)
    ON DUPLICATE KEY UPDATE `NameHr` = VALUES(`NameHr`), `NameEn` = VALUES(`NameEn`), `Source` = VALUES(`Source`), `Sort` = VALUES(`Sort`), `Active` = 1;

-- ---- the alerts (as mysql/tables/29_Notifications.sql) ------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed','instalment_asked','instalment_decided') NOT NULL;

-- ---- as mysql/tables/237_SlipCharges.sql ---------------------------------------------------------------------------------
CREATE OR REPLACE VIEW `SlipCharges` AS
    SELECT ch.`ChargeID`, ch.`ClubID`, ch.`MemberID`, ch.`Kind`, ch.`FeePlanID`, ch.`PlanNo`, ch.`PlanName`, ch.`Period`,
        ch.`AmountCents`, ch.`PaidCents`,
        CAST(IF(ch.`AmountCents` > ch.`PaidCents`, ch.`AmountCents` - ch.`PaidCents`, 0) AS UNSIGNED) AS `OpenCents`,
        ch.`DueDate`, ch.`Model`, ch.`Reference`, CAST(ch.`Status` AS CHAR(12)) AS `Status`, ch.`IssuedAt`, ch.`RunID`,
        m.`MemberNo`, m.`PersonID`, m.`Name` AS `MemberName`, m.`Surname` AS `MemberSurname`, m.`Address` AS `MemberAddress`,
        m.`PostalCode` AS `MemberPostalCode`, m.`City` AS `MemberCity`, m.`LeftDate`,
        c.`ShortName` AS `ClubName`, CAST(c.`Status` AS CHAR(10)) AS `ClubStatus`,
        IF(IFNULL(b.`HolderName`, '') <> '', b.`HolderName`, c.`LegalName`) AS `RecipientName`,
        c.`Address` AS `RecipientStreet`, TRIM(CONCAT(c.`PostalCode`, ' ', c.`City`)) AS `RecipientCity`,
        b.`Iban`,
        CAST(CASE
            WHEN ch.`Kind` NOT IN ('fee', 'opening') OR ch.`Reference` = '' THEN 'none'
            WHEN ch.`Status` = 'cancelled' AND ch.`Instalments` > 0 AND ch.`InstalmentNo` = 0 THEN 'replaced'
            WHEN ch.`Status` = 'cancelled' AND EXISTS (SELECT 1 FROM `Charges` n LEFT JOIN `FeePlans` p ON p.`FeePlanID` = n.`FeePlanID`
                     WHERE n.`MemberID` = ch.`MemberID` AND n.`Kind` = ch.`Kind` AND n.`PlanNo` = ch.`PlanNo` AND n.`Live` = 1
                       AND n.`ChargeID` > ch.`ChargeID` AND (n.`Period` = ch.`Period` OR p.`Rhythm` = 'season' OR ch.`Kind` = 'opening')) THEN 'replaced'
            WHEN ch.`Status` = 'cancelled' THEN 'cancelled'
            WHEN ch.`Status` = 'written_off' THEN 'written_off'
            WHEN ch.`Status` = 'paid' OR ch.`PaidCents` >= ch.`AmountCents` THEN 'paid'
            WHEN c.`Status` NOT IN ('active', 'paused') THEN 'unavailable'
            WHEN b.`Iban` IS NULL THEN 'noAccount'
            ELSE 'open' END AS CHAR(12)) AS `SlipState`
        FROM `Charges` ch
        INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        INNER JOIN `Clubs` c ON c.`ClubID` = ch.`ClubID`
        LEFT JOIN `ClubBankAccounts` b ON b.`ClubID` = ch.`ClubID` AND b.`IsDefault` = 1 AND b.`Active` = 1;

-- ---- as mysql/tables/245_MemberCredits.sql -------------------------------------------------------------------------------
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
        SELECT c.`ClubID`, c.`MemberID`, CAST(0 AS SIGNED) AS `FromPayments`,
            CAST(IF(c.`AmountCents` > c.`PaidCents`, c.`AmountCents` - c.`PaidCents`, 0) AS SIGNED) AS `FromOpening`
            FROM `Charges` c WHERE c.`Kind` IN ('opening_credit', 'transfer_in') AND c.`Status` <> 'cancelled'
    ) x
    GROUP BY x.`ClubID`, x.`MemberID`;

-- ---- as mysql/tables/246_MemberLedger.sql --------------------------------------------------------------------------------
CREATE OR REPLACE VIEW `MemberLedger` AS
    SELECT c.`ClubID`, c.`MemberID`, c.`EntryDate`,
        CAST(IF(c.`Kind` = 'fee', 'charge', c.`Kind`) AS CHAR(16)) COLLATE utf8mb4_unicode_ci AS `EntryKind`,
        c.`ChargeID` AS `RefID`, c.`PlanName`, c.`Period`, c.`DueDate`, CAST(c.`Status` AS CHAR(12)) COLLATE utf8mb4_unicode_ci AS `Status`,
        CAST(CASE WHEN c.`Kind` IN ('opening_credit', 'transfer_in') OR c.`Status` = 'cancelled' THEN 0
                  WHEN c.`Status` = 'written_off' THEN c.`PaidCents`
                  ELSE c.`AmountCents` END AS SIGNED) AS `DebitCents`,
        CAST(IF(c.`Kind` IN ('opening_credit', 'transfer_in') AND c.`Status` <> 'cancelled', c.`AmountCents`, 0) AS SIGNED) AS `CreditCents`
        FROM `Charges` c
    UNION ALL
    SELECT p.`ClubID`, p.`MemberID`, p.`PaidOn`, CAST('payment' AS CHAR(16)) COLLATE utf8mb4_unicode_ci, p.`PaymentID`,
        CAST(p.`Method` AS CHAR(80)) COLLATE utf8mb4_unicode_ci, CAST('' AS CHAR(6)) COLLATE utf8mb4_unicode_ci, NULL,
        CAST(p.`Status` AS CHAR(12)) COLLATE utf8mb4_unicode_ci, CAST(0 AS SIGNED), CAST(IF(p.`Status` = 'active', p.`AmountCents`, 0) AS SIGNED)
        FROM `Payments` p WHERE p.`MemberID` IS NOT NULL;


INSERT INTO `VersionDB` (`Version`) SELECT 27 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 27);
