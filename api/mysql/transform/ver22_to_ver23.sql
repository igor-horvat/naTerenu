-- naTerenu DB v22 -> v23  COURT PRICES ON THE MEMBER'S ACCOUNT (task 71; PLAN §4.18 steps 11-16, §4.3, §6)
--
-- Adds: CourtPriceRules (the club's price list: every court or one, weekdays, a time window, a period, the member's and the
--       guest's price per hour, the lights' surcharge), CourtPriceSettings (how the club bills: per booking or monthly, the days
--       to pay, the late cancel's rule, the no-show fee, the overdue stop; no row = the defaults), the booking's frozen price and
--       what it owes (Bookings.CancelLate, Priced, PriceCents, PriceGuest, PriceLines, BillCents, ChargeID, NoShow, NoShowAt,
--       NoShowByUserID, NoShowByName, FeeChargeID), Charges.IncomeType + 'court', and the treasury's income type 'court'
--       (Najam terena; the same row as mysql/defaultData/treasuryTypes.sql).
-- Nothing existing changes meaning: every booking made before is free (Priced 0), every charge keeps its type.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver22_to_ver23.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the columns, keys and foreign keys guarded, the enum widened by
-- MODIFY with every value, the type an upsert, a guarded version row).

-- ---- the price list and the billing settings (as mysql/tables/323-324) -------------------------------------------------
CREATE TABLE IF NOT EXISTS `CourtPriceRules` (
    `RuleID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`       int(11) UNSIGNED NOT NULL,
    `PlaceID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `Label`        varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Days`         tinyint(3) UNSIGNED NOT NULL DEFAULT '127',
    `FromTime`     time NOT NULL,
    `ToTime`       time NOT NULL,
    `FromDate`     date NULL DEFAULT NULL,
    `ToDate`       date NULL DEFAULT NULL,
    `MemberCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `GuestCents`   int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LightsCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`    datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`       timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`RuleID`),
    KEY `IX_CourtPriceRules_Club` (`ClubID`, `PlaceID`),
    KEY `IX_CourtPriceRules_Place` (`PlaceID`),
    CONSTRAINT `FK_CourtPriceRules_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtPriceRules_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CourtPriceSettings` (
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `Billing`           enum('booking','monthly') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booking',
    `DueDays`           smallint(5) UNSIGNED NOT NULL DEFAULT '8',
    `LateCancel`        enum('none','half','all') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
    `NoShowCents`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `StopOverdueCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `UpdatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_CourtPriceSettings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- a booking's price and what it owes --------------------------------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'CancelLate');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `CancelLate` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `CancelReason`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'Priced');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `Priced` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `CancelLate`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'PriceCents');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `PriceCents` int(11) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `Priced`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'PriceGuest');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `PriceGuest` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `PriceCents`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'PriceLines');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `PriceLines` json NULL DEFAULT NULL AFTER `PriceGuest`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'BillCents');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `BillCents` int(11) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `PriceLines`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'ChargeID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `ChargeID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `BillCents`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'NoShow');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `NoShow` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `ChargeID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'NoShowAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `NoShowAt` datetime NULL DEFAULT NULL AFTER `NoShow`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'NoShowByUserID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `NoShowByUserID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `NoShowAt`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'NoShowByName');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `NoShowByName` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `NoShowByUserID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND COLUMN_NAME = 'FeeChargeID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD COLUMN `FeeChargeID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `NoShowByName`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND INDEX_NAME = 'IX_Bookings_Bill');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD KEY `IX_Bookings_Bill` (`ClubID`, `ChargeID`, `StartLocal`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND INDEX_NAME = 'IX_Bookings_Charge');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD KEY `IX_Bookings_Charge` (`ChargeID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND INDEX_NAME = 'IX_Bookings_FeeCharge');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD KEY `IX_Bookings_FeeCharge` (`FeeChargeID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND CONSTRAINT_NAME = 'FK_Bookings_Charges');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD CONSTRAINT `FK_Bookings_Charges` FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Bookings' AND CONSTRAINT_NAME = 'FK_Bookings_FeeCharges');
SET @sql = IF(@has = 0, 'ALTER TABLE `Bookings` ADD CONSTRAINT `FK_Bookings_FeeCharges` FOREIGN KEY (`FeeChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- a charge may be for a court ----------------------------------------------------------------------------------------
ALTER TABLE `Charges` MODIFY COLUMN `IncomeType` enum('membership','training','camp','event_fee','other','court') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other';

-- ---- the treasury's type of it (the same row as mysql/defaultData/treasuryTypes.sql) --------------------------------------
INSERT INTO `TreasuryTypes` (`Direction`, `Code`, `NameHr`, `NameEn`, `Source`, `Sort`, `Active`)
    VALUES ('in', 'court', 'Najam terena', 'Court rental', 'plan', 75, 1)
    ON DUPLICATE KEY UPDATE `NameHr` = VALUES(`NameHr`), `NameEn` = VALUES(`NameEn`), `Source` = VALUES(`Source`), `Sort` = VALUES(`Sort`), `Active` = 1;

INSERT INTO `VersionDB` (`Version`) SELECT 23 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 23);
