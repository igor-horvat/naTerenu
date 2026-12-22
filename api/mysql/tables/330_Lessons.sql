USE `naTerenu`;

-- A BOOKED LESSON (task 72; PLAN §4.19 step 4, §6 `Lesson`): the slot taken by one lesson type -- the coach, the type, its length
-- from the slot's start (StartLocal..EndLocal, Zagreb's wall clock), the court -- with its players (LessonPlayers: one to the type's
-- MaxPlayers, each booked on their own). Live = 1 while 'booked', NULL once 'cancelled', so UK_Lessons_Slot keeps ONE LIVE LESSON
-- PER SLOT (a cancelled one frees the slot for a new one). Cancelled by the coach or the board (with a reason; the players are told)
-- or by itself when its last player cancels. The type's name, length and the coach's name are frozen (CoachName, TypeName): the
-- club's record of a lesson, and the coach's hours (ClubLessonHours), never change after it. An erase clears the ids, keeps the names.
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
