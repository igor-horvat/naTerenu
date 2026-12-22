-- naTerenu DB v23 -> v24  PRIVATE LESSONS WITH A COACH (task 72; PLAN §4.19, §6)
--
-- Adds: LessonCoaches (which coaches give private lessons: Daje privatne sate, set by the president or the secretary),
--       LessonTypes (a club's lesson types: the name, the length, 1-4 players, the price per player; the coach's own or the
--       club's), LessonPackOffers (a type's packs: N lessons, the price, valid for N weeks), LessonPacks (a pack a member
--       bought: one charge, the lessons used), LessonSlots (a coach's free times, on a court or without one), Lessons (a
--       booked slot: the type and the time frozen), LessonPlayers (who plays in it, what it owes, Odrzan / Nije dosao),
--       LessonSettings (how the club bills lessons: at booking or after it took place, the days to pay, the cancel window,
--       the late cancel's rule, the no-show fee; no row = the defaults), the view LessonSlotsHolding (the slots that hold
--       their court); Notifications.Type + lesson_booked, lesson_cancelled; SensitiveAccessLog.Context + lesson.
-- Nothing existing changes meaning: no lesson exists before, every court stays as free as it was.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver23_to_ver24.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, CREATE OR REPLACE VIEW, the enums widened by MODIFY with every
-- value, a guarded version row).

-- ---- as mysql/tables/325_LessonCoaches.sql -----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LessonCoaches` (
    `ClubID`        int(11) UNSIGNED NOT NULL,
    `CoachUserID`   int(11) UNSIGNED NOT NULL,
    `GivesLessons`  tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `SetByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `SetAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `CoachUserID`),
    KEY `IX_LessonCoaches_User` (`CoachUserID`),
    KEY `IX_LessonCoaches_SetBy` (`SetByUserID`),
    CONSTRAINT `FK_LessonCoaches_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/326_LessonTypes.sql -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LessonTypes` (
    `TypeID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `CoachUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `CoachName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Name`             varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Minutes`          smallint(5) UNSIGNED NOT NULL DEFAULT '60',
    `MaxPlayers`       tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `PriceCents`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Active`           tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TypeID`),
    KEY `IX_LessonTypes_Club` (`ClubID`, `CoachUserID`, `Active`),
    KEY `IX_LessonTypes_Coach` (`CoachUserID`),
    KEY `IX_LessonTypes_Created` (`CreatedByUserID`),
    KEY `IX_LessonTypes_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_LessonTypes_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/327_LessonPackOffers.sql --------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LessonPackOffers` (
    `OfferID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TypeID`      int(11) UNSIGNED NOT NULL,
    `Lessons`     tinyint(3) UNSIGNED NOT NULL,
    `PriceCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ValidWeeks`  tinyint(3) UNSIGNED NOT NULL DEFAULT '8',
    `Active`      tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`OfferID`),
    KEY `IX_LessonPackOffers_Type` (`TypeID`, `Active`),
    CONSTRAINT `FK_LessonPackOffers_Types`
        FOREIGN KEY (`TypeID`) REFERENCES `LessonTypes` (`TypeID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/328_LessonPacks.sql -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LessonPacks` (
    `PackID`             int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `TypeID`             int(11) UNSIGNED NOT NULL,
    `OfferID`            int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`               varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Lessons`            tinyint(3) UNSIGNED NOT NULL,
    `Used`               tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `PriceCents`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ValidUntil`         date NOT NULL,
    `Status`             enum('active','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `ChargeID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `Source`             enum('member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `BoughtByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `BoughtByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BoughtAt`           datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PackID`),
    KEY `IX_LessonPacks_Member` (`MemberID`, `TypeID`, `Status`, `ValidUntil`),
    KEY `IX_LessonPacks_Club` (`ClubID`, `BoughtAt`),
    KEY `IX_LessonPacks_Type` (`TypeID`),
    KEY `IX_LessonPacks_Charge` (`ChargeID`),
    KEY `IX_LessonPacks_Bought` (`BoughtByUserID`),
    KEY `IX_LessonPacks_Cancelled` (`CancelledByUserID`),
    CONSTRAINT `FK_LessonPacks_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Types`
        FOREIGN KEY (`TypeID`) REFERENCES `LessonTypes` (`TypeID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Offers`
        FOREIGN KEY (`OfferID`) REFERENCES `LessonPackOffers` (`OfferID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/329_LessonSlots.sql -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LessonSlots` (
    `SlotID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `CoachUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `PlaceID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `StartLocal`       datetime NOT NULL,
    `EndLocal`         datetime NOT NULL,
    `StartUtc`         datetime NOT NULL,
    `EndUtc`           datetime NOT NULL,
    `SeriesID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `Status`           enum('open','removed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `RemovedAt`        datetime NULL DEFAULT NULL,
    `RemovedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SlotID`),
    KEY `IX_LessonSlots_Club` (`ClubID`, `Status`, `StartLocal`),
    KEY `IX_LessonSlots_Court` (`PlaceID`, `Status`, `StartLocal`),
    KEY `IX_LessonSlots_Coach` (`CoachUserID`, `Status`, `StartLocal`),
    KEY `IX_LessonSlots_Created` (`CreatedByUserID`),
    KEY `IX_LessonSlots_Removed` (`RemovedByUserID`),
    CONSTRAINT `FK_LessonSlots_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonSlots_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/330_Lessons.sql -----------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Lessons` (
    `LessonID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `SlotID`             int(11) UNSIGNED NOT NULL,
    `CoachUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `CoachName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TypeID`             int(11) UNSIGNED NOT NULL,
    `TypeName`           varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Minutes`            smallint(5) UNSIGNED NOT NULL,
    `MaxPlayers`         tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `PlaceID`            int(11) UNSIGNED NULL DEFAULT NULL,
    `StartLocal`         datetime NOT NULL,
    `EndLocal`           datetime NOT NULL,
    `StartUtc`           datetime NOT NULL,
    `EndUtc`             datetime NOT NULL,
    `Status`             enum('booked','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booked',
    `Live`               tinyint(1) UNSIGNED NULL DEFAULT '1',
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`LessonID`),
    UNIQUE KEY `UK_Lessons_Slot` (`SlotID`, `Live`),
    KEY `IX_Lessons_Club` (`ClubID`, `StartLocal`),
    KEY `IX_Lessons_Coach` (`CoachUserID`, `StartLocal`),
    KEY `IX_Lessons_Type` (`TypeID`),
    KEY `IX_Lessons_Cancelled` (`CancelledByUserID`),
    CONSTRAINT `FK_Lessons_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Lessons_Slots`
        FOREIGN KEY (`SlotID`) REFERENCES `LessonSlots` (`SlotID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Lessons_Types`
        FOREIGN KEY (`TypeID`) REFERENCES `LessonTypes` (`TypeID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/331_LessonPlayers.sql -----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LessonPlayers` (
    `LessonPlayerID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LessonID`           int(11) UNSIGNED NOT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `ForName`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`             enum('booked','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booked',
    `Live`               tinyint(1) UNSIGNED NULL DEFAULT '1',
    `Source`             enum('member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `BookedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `BookedByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PackID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `PriceCents`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `BillCents`          int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ChargeID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `FeeChargeID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelledBy`        enum('','member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelLate`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Outcome`            enum('','held','no_show') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MarkedAt`           datetime NULL DEFAULT NULL,
    `MarkedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `MarkedByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`LessonPlayerID`),
    UNIQUE KEY `UK_LessonPlayers_One` (`LessonID`, `MemberID`, `Live`),
    KEY `IX_LessonPlayers_Member` (`MemberID`, `Status`),
    KEY `IX_LessonPlayers_Pack` (`PackID`),
    KEY `IX_LessonPlayers_Charge` (`ChargeID`),
    KEY `IX_LessonPlayers_FeeCharge` (`FeeChargeID`),
    KEY `IX_LessonPlayers_Booker` (`BookedByUserID`),
    KEY `IX_LessonPlayers_Cancelled` (`CancelledByUserID`),
    KEY `IX_LessonPlayers_Marked` (`MarkedByUserID`),
    CONSTRAINT `FK_LessonPlayers_Lessons`
        FOREIGN KEY (`LessonID`) REFERENCES `Lessons` (`LessonID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_Packs`
        FOREIGN KEY (`PackID`) REFERENCES `LessonPacks` (`PackID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_FeeCharges`
        FOREIGN KEY (`FeeChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/332_LessonSettings.sql ----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LessonSettings` (
    `ClubID`       int(11) UNSIGNED NOT NULL,
    `BillAt`       enum('booking','held') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booking',
    `DueDays`      smallint(5) UNSIGNED NOT NULL DEFAULT '8',
    `CancelHours`  smallint(5) UNSIGNED NOT NULL DEFAULT '24',
    `LateCancel`   enum('none','half','all') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
    `NoShowCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `UpdatedAt`    datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_LessonSettings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/333_LessonSlotsHolding.sql ------------------------------------------------------------------------------
CREATE OR REPLACE VIEW `LessonSlotsHolding` AS
    SELECT s.`SlotID`, s.`ClubID`, s.`PlaceID`, s.`CoachUserID`, s.`StartLocal`, s.`EndLocal`
    FROM `LessonSlots` s
    WHERE s.`Status` = 'open' AND s.`PlaceID` IS NOT NULL
      AND (EXISTS (SELECT 1 FROM `Lessons` l WHERE l.`SlotID` = s.`SlotID` AND l.`Live` = 1)
           OR EXISTS (SELECT 1 FROM `LessonCoaches` lc
                      INNER JOIN `ClubRoles` r ON r.`ClubID` = lc.`ClubID` AND r.`UserID` = lc.`CoachUserID` AND r.`Role` = 'coach' AND r.`Active` = 1
                      WHERE lc.`ClubID` = s.`ClubID` AND lc.`CoachUserID` = s.`CoachUserID` AND lc.`GivesLessons` = 1));

-- ---- the two alert types and the log's context ----------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled') NOT NULL;
ALTER TABLE `SensitiveAccessLog` MODIFY COLUMN `Context` ENUM('roster','occurrence','list','member','check','export','person','ban','obligations','lesson') COLLATE utf8mb4_unicode_ci NOT NULL;

INSERT INTO `VersionDB` (`Version`) SELECT 24 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 24);
