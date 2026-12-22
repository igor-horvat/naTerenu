USE `naTerenu`;

-- THE CLUB'S BOOKING RULES (task 70; PLAN §4.18 step 2): one row per club, written by ClubCourtRulesSave (the president or the
-- secretary, the console's Tereni). NO ROW = THE DEFAULTS (CourtRulesRead; bookingRules.ts DEFAULT_RULES is the twin):
--   SlotMinutes      30 or 60 (60): a booking starts on the slot's grid and lasts a whole number of slots
--   MinMinutes       the shortest booking (60)          MaxMinutes   the longest (120)
--   DaysAhead        how many days ahead a member may book (7: today + 7)
--   MaxOpen          how many bookings still to come a member may hold (2; per member record: a child's count apart)
--   CancelHours      a member cancels until this many hours before the start (24; after it: the club's contact)
--   MembersSeeNames  members see who booked a court (0 = OFF: members see "zauzeto", the staff see the names)
-- The staff booking on somebody's behalf are not held to DaysAhead and MaxOpen. No person.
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
