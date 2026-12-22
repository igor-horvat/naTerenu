USE `naTerenu`;

-- A COACH'S FREE TIME FOR ONE LESSON (task 72; PLAN §4.19 step 3, §6 `LessonSlot`): StartLocal..EndLocal in Zagreb's wall clock
-- (one day; StartUtc / EndUtc the same instants), on a court (PlaceID) or without one (NULL: a lesson elsewhere, a hall, a run).
-- The coach opens them one-off or WEEKLY over a period (LessonSlotsOpen cuts a span into slots of the lesson's length and repeats
-- it on the chosen weekdays until a date: one row per slot, SeriesID = the first slot of that call). ONE LESSON AT MOST PER SLOT
-- (Lessons.UK_Lessons_Slot). A SLOT ON A COURT HOLDS THE COURT through task 70's rules (the view LessonSlotsHolding, read by
-- CourtBusyFill and under BookingCreate's lock): nobody books the court under it, and a slot whose court is taken -- a booking,
-- another slot, a club event, a block, the court closed -- is refused (LessonSlotsOpen locks the court's row as BookingCreate does).
-- Removed (LessonSlotRemove: the coach or the board, not while a lesson is booked in it) it keeps its row with RemovedAt. An erase
-- clears the ids (the club's record of a lesson stays) and removes the erased coach's future free slots.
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
