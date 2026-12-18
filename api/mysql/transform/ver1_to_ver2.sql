-- naTerenu DB v1 -> v2  Club onboarding (task 07; PLAN §3.1, §5.3, §6)
--
-- Adds:   RnoLoads, RnoRegistry, RnoStaging  (our copy of the public RNO register and its uploads)
--         ClubRequests                       (a board member asks for their club; our admin decides)
--         Places                             (a club's fields and halls)
-- Alters: Notifications.Type                 (+ club_request_approved, club_request_refused; appended)
-- No S3 prefix is new: the DPA's PDF is ClubContracts.FileS3Key (contracts/), as in version 1.
--
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver1_to_ver2.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice. The same tables are in mysql/tables/ (210-214, 29).

CREATE TABLE IF NOT EXISTS `RnoLoads` (
    `LoadID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Token`           char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`          enum('staged','applied') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'staged',
    `FileName`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RowsTotal`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsBad`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsNew`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsChanged`     int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsGone`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsSame`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LoadedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `AppliedAt`       datetime NULL DEFAULT NULL,
    PRIMARY KEY (`LoadID`),
    UNIQUE KEY `UK_RnoLoads_Token` (`Token`),
    KEY `IX_RnoLoads_Applied` (`Status`, `AppliedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `RnoRegistry` (
    `Oib`         char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
    `RnoNumber`   varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Name`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`  varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LegalForm`   varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`      enum('listed','gone') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'listed',
    `LoadID`      int(11) UNSIGNED NOT NULL,
    `LoadedAt`    datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `GoneAt`      datetime NULL DEFAULT NULL,
    PRIMARY KEY (`Oib`),
    KEY `IX_RnoRegistry_Name` (`Name`),
    KEY `IX_RnoRegistry_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `RnoStaging` (
    `LoadID`      int(11) UNSIGNED NOT NULL,
    `Oib`         char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
    `RnoNumber`   varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Name`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`  varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LegalForm`   varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`LoadID`, `Oib`),
    CONSTRAINT `FK_RnoStaging_RnoLoads`
        FOREIGN KEY (`LoadID`) REFERENCES `RnoLoads` (`LoadID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ClubRequests` (
    `RequestID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Oib`             char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
    `LegalName`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ShortName`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`         varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`      varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`            varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RnoNumber`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LegalForm`       enum('udruga','sdd','doo','obrt','ustanova') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'udruga',
    `InVat`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ProfitTaxPayer`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Bookkeeping`     enum('single','double') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'single',
    `FoundedYear`     smallint(5) UNSIGNED NULL DEFAULT NULL,
    `RoleClaimed`     enum('president','treasurer','secretary') COLLATE utf8mb4_unicode_ci NOT NULL,
    `PresidentEmail`  varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PresidentName`   varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`            varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `InRegistry`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Status`          enum('open','approved','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `RefuseReason`    varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedAt`       datetime NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`RequestID`),
    KEY `IX_ClubRequests_Status` (`Status`, `CreatedAt`),
    KEY `IX_ClubRequests_User` (`UserID`),
    KEY `IX_ClubRequests_Oib` (`Oib`),
    KEY `IX_ClubRequests_Club` (`ClubID`),
    CONSTRAINT `FK_ClubRequests_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Places` (
    `PlaceID`    int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `Name`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`    varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Kind`       enum('field','hall','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'field',
    `Active`     tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PlaceID`),
    UNIQUE KEY `UK_Places_Name` (`ClubID`, `Name`),
    CONSTRAINT `FK_Places_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The alert types of the club request: APPENDED, so every existing value keeps its position
-- (running it twice sets the same list again).
ALTER TABLE `Notifications` MODIFY COLUMN `Type`
    ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder',
         'club_request_approved','club_request_refused') NOT NULL;

INSERT INTO `VersionDB` (`Version`) SELECT 2 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 2);
