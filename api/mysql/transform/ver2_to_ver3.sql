-- naTerenu DB v2 -> v3  Seasons, groups, members and the statutory members list (task 08; PLAN §4.1, §4.2, §5.4, §6)
--
-- Adds:   ClubMembers     (the club's own record of a person: the statutory fields, the OIB encrypted + its keyed hash)
--         MemberCounters  (the member number: next free per club, never reused)
--         MemberGroups    (a member in a group, with the history of moves)
--         MemberContacts  (the guardians' names and contacts as the club has them; payers)
--         MemberChanges   (the audit of the statutory fields)
-- Alters: ClubGroups      (+ PlaceID: one of the club's places; the free-text Place is matched by name, then dropped)
-- No S3 prefix is new. Nothing here is encrypted by SQL: ClubMembers.OibEnc is written by the API only.
--
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver2_to_ver3.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice. The same tables are in mysql/tables/ (206, 215-219).


CREATE TABLE IF NOT EXISTS `ClubMembers` (
    `MemberID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `MemberNo`         int(11) UNSIGNED NOT NULL,
    `Name`             varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Surname`          varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OibEnc`           varchar(160) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `OibHash`          char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `BirthDate`        date NULL DEFAULT NULL,
    `Sex`              enum('','m','f') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Address`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`       varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`             varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `JoinedDate`       date NULL DEFAULT NULL,
    -- redovni / podupirući / počasni / član tijela (PLAN §6).
    `Category`         enum('active','supporting','honorary','executive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `LeftDate`         date NULL DEFAULT NULL,
    `LeftReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The claim: the person this record is about. NULL = not claimed. The person is never the club's.
    `PersonID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `Note`             varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`MemberID`),
    UNIQUE KEY `UK_ClubMembers_No` (`ClubID`, `MemberNo`),
    UNIQUE KEY `UK_ClubMembers_Oib` (`ClubID`, `OibHash`),
    KEY `IX_ClubMembers_Name` (`ClubID`, `Surname`, `Name`),
    KEY `IX_ClubMembers_Person` (`PersonID`),
    CONSTRAINT `FK_ClubMembers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubMembers_Persons`
        FOREIGN KEY (`PersonID`) REFERENCES `Persons` (`PersonID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `MemberCounters` (
    `ClubID`  int(11) UNSIGNED NOT NULL,
    `LastNo`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`  timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_MemberCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `MemberGroups` (
    `MemberGroupID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`        int(11) UNSIGNED NOT NULL,
    `GroupID`         int(11) UNSIGNED NOT NULL,
    `FromDate`        date NOT NULL,
    `ToDate`          date NULL DEFAULT NULL,
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MemberGroupID`),
    KEY `IX_MemberGroups_Member` (`MemberID`, `ToDate`),
    KEY `IX_MemberGroups_Group` (`GroupID`, `ToDate`),
    CONSTRAINT `FK_MemberGroups_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MemberGroups_ClubGroups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `MemberContacts` (
    `ContactID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`   int(11) UNSIGNED NOT NULL,
    `Ord`        tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `Name`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Relation`   enum('mother','father','legal_guardian','grandmother','grandfather','other','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `Email`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Phone`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IsPayer`    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ContactID`),
    KEY `IX_MemberContacts_Member` (`MemberID`, `Ord`),
    KEY `IX_MemberContacts_Email` (`Email`),
    CONSTRAINT `FK_MemberContacts_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `MemberChanges` (
    `ChangeID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MemberID`   int(11) UNSIGNED NOT NULL,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `Field`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
    `OldValue`   varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `NewValue`   varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ChangeID`),
    KEY `IX_MemberChanges_Member` (`MemberID`, `ChangeID`),
    KEY `IX_MemberChanges_By` (`ByUserID`),
    CONSTRAINT `FK_MemberChanges_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ClubGroups.PlaceID: added once; a group's old free-text place becomes the club's place of that name; the text goes.
SET @has_placeid = (SELECT COUNT(*) FROM information_schema.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ClubGroups' AND COLUMN_NAME = 'PlaceID');
SET @sql = IF(@has_placeid = 0,
    'ALTER TABLE `ClubGroups` ADD COLUMN `PlaceID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `BornTo`, ADD KEY `IX_ClubGroups_Place` (`PlaceID`)',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_place = (SELECT COUNT(*) FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ClubGroups' AND COLUMN_NAME = 'Place');
SET @sql = IF(@has_place = 1,
    'UPDATE `ClubGroups` g INNER JOIN `Places` p ON p.`ClubID` = g.`ClubID` AND p.`Name` = g.`Place` SET g.`PlaceID` = p.`PlaceID` WHERE g.`PlaceID` IS NULL AND g.`Place` <> ''''',
    'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql = IF(@has_place = 1, 'ALTER TABLE `ClubGroups` DROP COLUMN `Place`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- A group made before this version without its key across seasons is its own first season.
UPDATE `ClubGroups` SET `GroupKey` = `GroupID` WHERE `GroupKey` IS NULL;

INSERT INTO `VersionDB` (`Version`) SELECT 3 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 3);
