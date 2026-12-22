USE `naTerenu`;

-- HOW A CLUB BILLS AND CANCELS ITS LESSONS (task 72; PLAN §4.19 step 5): one row per club, written by ClubLessonSettingsSave (the
-- president or the treasurer, the console's Privatni sati › Postavke). NO ROW = THE DEFAULTS (LessonSettingsRead; lessonRules.ts
-- DEFAULT_LESSON_SETTINGS is the twin):
--   BillAt       'booking'  a single lesson's charge is made when it is booked (the default)
--                'held'     ... once it took place: when the coach marks it Održan, or Nije došao (a no-show keeps the price)
--   DueDays      a lesson's or a pack's charge is due this many days after it is made (8)
--   CancelHours  a member (or a guardian) cancels in the app until this many hours before the lesson (24); after it: the club
--   LateCancel   the staff cancelling a player inside that window: 'none' nothing owed (a pack's lesson given back), 'half' half the
--                price, 'all' the whole price (the default; a pack's lesson stays used either way) -- unless they waive it
--   NoShowCents  the fee a no-show adds, as its own charge (0 = none; the price itself stays)
-- The same choices as the courts' (CourtPriceSettings, task 71), kept apart: a club may cancel a court and a lesson by other rules.
-- No person.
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
