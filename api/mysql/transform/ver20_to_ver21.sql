-- naTerenu DB v20 -> v21  THE SPORTS LIST AND WHAT EACH SPORT SWITCHES ON (task 69; PLAN §1.7, §3.1 step 1, §4.11, §4.17, §6)
--
-- Adds: Sports (the list: a code, the names in hr and en, the kind team / racket / individual / other, the default medical interval
--       from the Pravilnik NN 27/2026, the order, active; seeded), Sections.SportID (a section points at a sport; Sections.Sport
--       stays the name shown: the sport's Croatian name, or Ostalo's typed name), ClubFeatureSwitches (what the president switched
--       off in Postavke kluba › Moduli), ClubRequestSports (the sports a club request asked for: the approval makes the sections).
-- THE MAPPING of today's free-text sections: by the FOLDED NAME (onboardingRules.ts foldText, the same expression here and in
-- SportOfName: lower case, č ć đ š ž folded, everything but a-z 0-9 dropped) against the sport's Code (the folded Croatian name),
-- its folded English name and its Aliases ("Nogomet" -> nogomet, "mali nogomet" -> futsal); a matched section takes the sport's
-- Croatian name. When two sections of one club fold to the same sport, the one already named exactly so wins (else the active,
-- else the older); the other, and ANYTHING ELSE, goes under Ostalo with its text kept.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver20_to_ver21.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the seed by Code where missing, the column / key / foreign key guarded,
-- only sections without a sport are mapped, a guarded version row).

-- ---- the list ------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Sports` (
    `SportID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Code`           varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameHr`         varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `NameEn`         varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`           enum('team','racket','individual','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MedicalMonths`  tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    `MedicalClass`   varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ClassConfirmed` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Aliases`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SortOrder`      smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Active`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SportID`),
    UNIQUE KEY `UK_Sports_Code` (`Code`),
    UNIQUE KEY `UK_Sports_NameHr` (`NameHr`),
    KEY `IX_Sports_Order` (`Active`, `SortOrder`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SPORTS-SEED-BEGIN
INSERT INTO `Sports` (`Code`, `NameHr`, `NameEn`, `Kind`, `MedicalMonths`, `MedicalClass`, `ClassConfirmed`, `Aliases`, `SortOrder`)
SELECT s.`Code`, s.`NameHr`, s.`NameEn`, s.`Kind`, s.`MedicalMonths`, s.`MedicalClass`, s.`ClassConfirmed`, s.`Aliases`, s.`SortOrder`
FROM (
              SELECT 'nogomet' AS `Code`, 'Nogomet' AS `NameHr`, 'Football' AS `NameEn`, 'team' AS `Kind`, 12 AS `MedicalMonths`, 'IIC' AS `MedicalClass`, 1 AS `ClassConfirmed`, 'soccer' AS `Aliases`, 10 AS `SortOrder`
    UNION ALL SELECT 'futsal', 'Futsal', 'Futsal', 'team', 12, '', 0, 'malinogomet', 20
    UNION ALL SELECT 'rukomet', 'Rukomet', 'Handball', 'team', 12, 'IIC', 1, '', 30
    UNION ALL SELECT 'kosarka', 'Košarka', 'Basketball', 'team', 12, 'IIC', 1, '', 40
    UNION ALL SELECT 'odbojka', 'Odbojka', 'Volleyball', 'team', 12, 'IB', 1, '', 50
    UNION ALL SELECT 'vaterpolo', 'Vaterpolo', 'Water polo', 'team', 12, 'IIC', 1, '', 60
    UNION ALL SELECT 'tenis', 'Tenis', 'Tennis', 'racket', 12, 'IIC', 1, '', 110
    UNION ALL SELECT 'padel', 'Padel', 'Padel', 'racket', 12, 'IB', 1, '', 120
    UNION ALL SELECT 'stolnitenis', 'Stolni tenis', 'Table tennis', 'racket', 12, 'IB', 1, 'pingpong', 130
    UNION ALL SELECT 'badminton', 'Badminton', 'Badminton', 'racket', 12, 'IC', 1, '', 140
    UNION ALL SELECT 'squash', 'Squash', 'Squash', 'racket', 12, 'IC', 1, '', 150
    UNION ALL SELECT 'atletika', 'Atletika', 'Athletics', 'individual', 12, 'IIC', 1, '', 210
    UNION ALL SELECT 'plivanje', 'Plivanje', 'Swimming', 'individual', 12, 'IIC', 1, '', 220
    UNION ALL SELECT 'gimnastika', 'Gimnastika', 'Gymnastics', 'individual', 12, 'IIIB', 1, '', 230
    UNION ALL SELECT 'judo', 'Judo', 'Judo', 'individual', 12, 'IIIB', 1, '', 240
    UNION ALL SELECT 'karate', 'Karate', 'Karate', 'individual', 12, 'IIB', 1, '', 250
    UNION ALL SELECT 'ostalo', 'Ostalo', 'Other', 'other', 12, '', 0, '', 900
) s
WHERE NOT EXISTS (SELECT 1 FROM `Sports` x WHERE x.`Code` = s.`Code` COLLATE utf8mb4_unicode_ci);
-- SPORTS-SEED-END

-- ---- a section points at a sport --------------------------------------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Sections' AND COLUMN_NAME = 'SportID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Sections` ADD COLUMN `SportID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `ClubID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- SECTION-FOLD-BEGIN
DROP TEMPORARY TABLE IF EXISTS `tmpSectionFold`;
CREATE TEMPORARY TABLE `tmpSectionFold` (
    `SectionID` INT UNSIGNED NOT NULL PRIMARY KEY,
    `ClubID`    INT UNSIGNED NOT NULL,
    `Active`    TINYINT UNSIGNED NOT NULL,
    `Name`      VARCHAR(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Folded`    VARCHAR(60) COLLATE utf8mb4_unicode_ci NOT NULL
) ENGINE=MEMORY;
INSERT INTO `tmpSectionFold` (`SectionID`, `ClubID`, `Active`, `Name`, `Folded`)
    SELECT s.`SectionID`, s.`ClubID`, s.`Active`, s.`Sport`, REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(TRIM(s.`Sport`)), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '')
    FROM `Sections` s WHERE s.`SportID` IS NULL;
DROP TEMPORARY TABLE IF EXISTS `tmpSectionSport`;
CREATE TEMPORARY TABLE `tmpSectionSport` (
    `SectionID` INT UNSIGNED NOT NULL PRIMARY KEY,
    `SportID`   INT UNSIGNED NOT NULL,
    `Ranked`    INT UNSIGNED NOT NULL
) ENGINE=MEMORY;
INSERT INTO `tmpSectionSport` (`SectionID`, `SportID`, `Ranked`)
    SELECT x.`SectionID`, x.`SportID`,
           ROW_NUMBER() OVER (PARTITION BY x.`ClubID`, x.`SportID` ORDER BY x.`Exact` DESC, x.`Active` DESC, x.`SectionID`)
    FROM (
        SELECT f.`SectionID`, f.`ClubID`, f.`Active`, sp.`SportID`, IF(f.`Name` = sp.`NameHr`, 1, 0) AS `Exact`
        FROM `tmpSectionFold` f
        INNER JOIN `Sports` sp ON sp.`Kind` <> 'other' AND f.`Folded` <> ''
            AND (sp.`Code` = f.`Folded` OR REGEXP_REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(TRIM(sp.`NameEn`)), 'č', 'c'), 'ć', 'c'), 'đ', 'd'), 'š', 's'), 'ž', 'z'), '[^a-z0-9]+', '') = f.`Folded` OR FIND_IN_SET(f.`Folded`, sp.`Aliases`) > 0)
    ) x;
UPDATE `Sections` s
    INNER JOIN `tmpSectionSport` t ON t.`SectionID` = s.`SectionID` AND t.`Ranked` = 1
    INNER JOIN `Sports` sp ON sp.`SportID` = t.`SportID`
    SET s.`SportID` = sp.`SportID`, s.`Sport` = sp.`NameHr`;
UPDATE `Sections` s SET s.`SportID` = (SELECT sp.`SportID` FROM `Sports` sp WHERE sp.`Code` = 'ostalo') WHERE s.`SportID` IS NULL;
DROP TEMPORARY TABLE IF EXISTS `tmpSectionSport`;
DROP TEMPORARY TABLE IF EXISTS `tmpSectionFold`;
-- SECTION-FOLD-END

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Sections' AND COLUMN_NAME = 'SportID' AND IS_NULLABLE = 'YES');
SET @sql = IF(@has = 1, 'ALTER TABLE `Sections` MODIFY COLUMN `SportID` int(11) UNSIGNED NOT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Sections' AND INDEX_NAME = 'IX_Sections_SportID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Sections` ADD KEY `IX_Sections_SportID` (`SportID`, `Active`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Sections' AND CONSTRAINT_NAME = 'FK_Sections_Sports');
SET @sql = IF(@has = 0, 'ALTER TABLE `Sections` ADD CONSTRAINT `FK_Sections_Sports` FOREIGN KEY (`SportID`) REFERENCES `Sports` (`SportID`) ON DELETE RESTRICT ON UPDATE NO ACTION', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- the president's switches ---------------------------------------------------------------------------------------
-- WHAT THE PRESIDENT SWITCHED OFF (task 69; PLAN §4.17, §6): Postavke kluba › Moduli. A club is OFFERED a feature when it has an
-- active section of a kind that offers it (clubRules.ts CLUB_FEATURES, ClubFeaturesFill); an offered feature is ON by default,
-- once its task has built it. A row here is the president's choice for one feature (ClubFeatureSet, audited by the API as
-- `club.feature`): Enabled 0 = switched off, 1 = switched on again. No row = on. Who switched is in the audit (AdminActions),
-- not here: the row holds no person.
CREATE TABLE IF NOT EXISTS `ClubFeatureSwitches` (
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `Feature`    varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Enabled`    tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `UpdatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `Feature`),
    CONSTRAINT `FK_ClubFeatureSwitches_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- the sports of a club request -----------------------------------------------------------------------------------
-- THE SPORTS A CLUB REQUEST ASKED FOR (task 69; PLAN §3.1 step 1 "Koji sport?"): one row per sport chosen, written by
-- ClubRequestCreate with the request. The approval (AdminClubRequestApprove) makes the club's sections from them, each with the
-- sport's default medical interval (Sports.MedicalMonths). Name is the name the asker typed for a sport of kind 'other'
-- (Ostalo), '' for a sport of the list. Our admin sees them on the request; the asker's export carries them with it. No person.
CREATE TABLE IF NOT EXISTS `ClubRequestSports` (
    `RequestSportID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `RequestID`       int(11) UNSIGNED NOT NULL,
    `SportID`         int(11) UNSIGNED NOT NULL,
    `Name`            varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`RequestSportID`),
    UNIQUE KEY `UK_ClubRequestSports` (`RequestID`, `SportID`, `Name`),
    CONSTRAINT `FK_ClubRequestSports_Requests`
        FOREIGN KEY (`RequestID`) REFERENCES `ClubRequests` (`RequestID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubRequestSports_Sports`
        FOREIGN KEY (`SportID`) REFERENCES `Sports` (`SportID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 21 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 21);
