-- naTerenu DB v21 -> v22  COURTS AND THE BOOKING CALENDAR (task 70; PLAN §4.18, §6)
--
-- Adds: Places.Kind 'court' and a court's Surface, Indoor, Lights, Bookable; CourtSections (the sports a court serves),
--       CourtPeriods + CourtHours (the opening hours per weekday, in periods: the club's, or one court's own), CourtRules (the
--       club's booking rules; no row = the defaults), CourtBlocks (the board's blocks, one-off or weekly), Bookings (a court,
--       from-to, who booked it, for whom, the source, the state) and BookingPlayers (the other players: a member or a guest's
--       name); Notifications.Type + booking_cancelled.
-- Nothing existing changes meaning: every place keeps its kind, the new columns take their defaults.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver21_to_ver22.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the columns guarded, the enums widened by MODIFY with every value,
-- a guarded version row).

-- ---- a place may be a court --------------------------------------------------------------------------------------------
ALTER TABLE `Places` MODIFY COLUMN `Kind` enum('field','hall','other','court') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'field';

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Places' AND COLUMN_NAME = 'Surface');
SET @sql = IF(@has = 0, 'ALTER TABLE `Places` ADD COLUMN `Surface` enum(\'\',\'clay\',\'hard\',\'grass\',\'artificial\',\'carpet\',\'other\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `Active`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Places' AND COLUMN_NAME = 'Indoor');
SET @sql = IF(@has = 0, 'ALTER TABLE `Places` ADD COLUMN `Indoor` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `Surface`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Places' AND COLUMN_NAME = 'Lights');
SET @sql = IF(@has = 0, 'ALTER TABLE `Places` ADD COLUMN `Lights` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `Indoor`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Places' AND COLUMN_NAME = 'Bookable');
SET @sql = IF(@has = 0, 'ALTER TABLE `Places` ADD COLUMN `Bookable` tinyint(1) UNSIGNED NOT NULL DEFAULT \'1\' AFTER `Lights`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- the courts' tables (as mysql/tables/316-322) ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `CourtSections` (
    `PlaceID`    int(11) UNSIGNED NOT NULL,
    `SectionID`  int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`PlaceID`, `SectionID`),
    KEY `IX_CourtSections_Section` (`SectionID`),
    CONSTRAINT `FK_CourtSections_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtSections_Sections`
        FOREIGN KEY (`SectionID`) REFERENCES `Sections` (`SectionID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CourtPeriods` (
    `PeriodID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `PlaceID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FromDate`   date NOT NULL,
    `ToDate`     date NOT NULL,
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PeriodID`),
    KEY `IX_CourtPeriods_Club` (`ClubID`, `FromDate`, `ToDate`),
    KEY `IX_CourtPeriods_Place` (`PlaceID`),
    CONSTRAINT `FK_CourtPeriods_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtPeriods_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CourtHours` (
    `PeriodID`   int(11) UNSIGNED NOT NULL,
    `Weekday`    tinyint(3) UNSIGNED NOT NULL,
    `OpensAt`    time NOT NULL,
    `ClosesAt`   time NOT NULL,
    PRIMARY KEY (`PeriodID`, `Weekday`),
    CONSTRAINT `FK_CourtHours_Periods`
        FOREIGN KEY (`PeriodID`) REFERENCES `CourtPeriods` (`PeriodID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CourtRules` (
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SlotMinutes`      smallint(5) UNSIGNED NOT NULL DEFAULT '60',
    `MinMinutes`       smallint(5) UNSIGNED NOT NULL DEFAULT '60',
    `MaxMinutes`       smallint(5) UNSIGNED NOT NULL DEFAULT '120',
    `DaysAhead`        smallint(5) UNSIGNED NOT NULL DEFAULT '7',
    `MaxOpen`          smallint(5) UNSIGNED NOT NULL DEFAULT '2',
    `CancelHours`      smallint(5) UNSIGNED NOT NULL DEFAULT '24',
    `MembersSeeNames`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `UpdatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_CourtRules_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `CourtBlocks` (
    `BlockID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `PlaceID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Reason`           varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `StartLocal`       datetime NOT NULL,
    `EndLocal`         datetime NOT NULL,
    `RepeatDays`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `RepeatUntil`      date NULL DEFAULT NULL,
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `RemovedAt`        datetime NULL DEFAULT NULL,
    `RemovedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BlockID`),
    KEY `IX_CourtBlocks_Club` (`ClubID`, `RemovedAt`, `StartLocal`),
    KEY `IX_CourtBlocks_Place` (`PlaceID`),
    CONSTRAINT `FK_CourtBlocks_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtBlocks_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Bookings` (
    `BookingID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `PlaceID`            int(11) UNSIGNED NOT NULL,
    `StartLocal`         datetime NOT NULL,
    `EndLocal`           datetime NOT NULL,
    `StartUtc`           datetime NOT NULL,
    `EndUtc`             datetime NOT NULL,
    `ForMemberID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ForName`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BookedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `BookedByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Source`             enum('member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `Status`             enum('booked','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booked',
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelledBy`        enum('','booker','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BookingID`),
    KEY `IX_Bookings_Court` (`PlaceID`, `Status`, `StartLocal`),
    KEY `IX_Bookings_Club` (`ClubID`, `StartLocal`),
    KEY `IX_Bookings_Member` (`ForMemberID`, `Status`, `EndUtc`),
    KEY `IX_Bookings_Booker` (`BookedByUserID`),
    CONSTRAINT `FK_Bookings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Bookings_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Bookings_Members`
        FOREIGN KEY (`ForMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `BookingPlayers` (
    `BookingID`  int(11) UNSIGNED NOT NULL,
    `Ord`        tinyint(3) UNSIGNED NOT NULL,
    `MemberID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `GuestName`  varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`BookingID`, `Ord`),
    KEY `IX_BookingPlayers_Member` (`MemberID`),
    CONSTRAINT `FK_BookingPlayers_Bookings`
        FOREIGN KEY (`BookingID`) REFERENCES `Bookings` (`BookingID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_BookingPlayers_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- the alert to the booker ------------------------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled') NOT NULL;

INSERT INTO `VersionDB` (`Version`) SELECT 22 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 22);
