-- naTerenu DB v27 -> v28  THE MEMBERSHIP CARD, QR CHECK-IN AND ATTENDANCE WITHOUT A SIGNAL (task 78; PLAN §4.23, §4.8, §6)
--
-- Adds: MemberCards (a member's card: 'app' with a code that changes every 30 seconds, 'print' with a fixed code for a child
--       without a phone; the QR names only the card's random Ref, its key is SecretEnc, encrypted with the field key);
--       Attendance.Via (tap | all | scan) and Attendance.ScanMark ('' | offline: a card shown with no connection);
--       AttendanceChanges.Outcome (changed | lost: a mark that came after a newer one was saved is logged, not applied),
--       AttendanceChanges.Via, PrevByUserID, PrevByName, PrevMarkedAt (the mark that was on the row, so both coaches are in one log row).
-- Nothing existing changes meaning: every row before this says Via 'tap', ScanMark '', Outcome 'changed', PrevByName ''.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver27_to_ver28.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, every column guarded through information_schema, a guarded
-- version row).

-- ---- as mysql/tables/352_MemberCards.sql ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `MemberCards` (
    `CardID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `MemberID`          int(11) UNSIGNED NOT NULL,
    `Kind`              enum('app','print') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Ref`               char(16) COLLATE utf8mb4_unicode_ci NOT NULL,
    `SecretEnc`         varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `PrintNo`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Status`            enum('active','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `IssuedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `IssuedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IssuedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CancelledByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledAt`       datetime NULL DEFAULT NULL,
    `CancelReason`      enum('','lost','reprint','renewed','left') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`CardID`),
    UNIQUE KEY `UK_MemberCards_Ref` (`Ref`),
    KEY `IX_MemberCards_Member` (`MemberID`, `Kind`, `Status`),
    KEY `IX_MemberCards_Club` (`ClubID`, `Status`),
    KEY `IX_MemberCards_Issued` (`IssuedByUserID`),
    KEY `IX_MemberCards_Cancelled` (`CancelledByUserID`),
    CONSTRAINT `FK_MemberCards_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MemberCards_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- Attendance (as mysql/tables/255_Attendance.sql) ---------------------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Attendance' AND COLUMN_NAME = 'Via');
SET @sql = IF(@has = 0, 'ALTER TABLE `Attendance` ADD COLUMN `Via`           enum(\'tap\',\'all\',\'scan\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'tap\' AFTER `FromRsvp`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Attendance' AND COLUMN_NAME = 'ScanMark');
SET @sql = IF(@has = 0, 'ALTER TABLE `Attendance` ADD COLUMN `ScanMark`      enum(\'\',\'offline\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `Via`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- AttendanceChanges (as mysql/tables/256_AttendanceChanges.sql) -------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AttendanceChanges' AND COLUMN_NAME = 'Outcome');
SET @sql = IF(@has = 0, 'ALTER TABLE `AttendanceChanges` ADD COLUMN `Outcome`       enum(\'changed\',\'lost\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'changed\' AFTER `NewReason`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AttendanceChanges' AND COLUMN_NAME = 'Via');
SET @sql = IF(@has = 0, 'ALTER TABLE `AttendanceChanges` ADD COLUMN `Via`           enum(\'tap\',\'all\',\'scan\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'tap\' AFTER `Outcome`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AttendanceChanges' AND COLUMN_NAME = 'PrevByUserID');
SET @sql = IF(@has = 0, 'ALTER TABLE `AttendanceChanges` ADD COLUMN `PrevByUserID`  int(11) UNSIGNED NULL DEFAULT NULL AFTER `Via`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AttendanceChanges' AND COLUMN_NAME = 'PrevByName');
SET @sql = IF(@has = 0, 'ALTER TABLE `AttendanceChanges` ADD COLUMN `PrevByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `PrevByUserID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AttendanceChanges' AND COLUMN_NAME = 'PrevMarkedAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `AttendanceChanges` ADD COLUMN `PrevMarkedAt`  datetime(3) NULL DEFAULT NULL AFTER `PrevByName`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AttendanceChanges' AND INDEX_NAME = 'IX_AttendanceChanges_PrevBy');
SET @sql = IF(@has = 0, 'ALTER TABLE `AttendanceChanges` ADD KEY `IX_AttendanceChanges_PrevBy` (`PrevByUserID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;


INSERT INTO `VersionDB` (`Version`) SELECT 28 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 28);
