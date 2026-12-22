USE `naTerenu`;

-- A PERIOD'S HOURS PER WEEKDAY (task 70; PLAN §4.18 step 1): Weekday 0 Monday ... 6 Sunday (MySQL's WEEKDAY(), the calendar's
-- RepeatDays bits), the courts open from OpensAt to ClosesAt (Zagreb's wall clock, on the minute; ClosesAt after OpensAt, at
-- the latest 24:00 = midnight). A weekday with no row is closed. Written with its period (ClubCourtPeriodSave replaces the
-- period's rows). No person.
CREATE TABLE IF NOT EXISTS `CourtHours` (
    `PeriodID`   int(11) UNSIGNED NOT NULL,
    `Weekday`    tinyint(3) UNSIGNED NOT NULL,
    `OpensAt`    time NOT NULL,
    `ClosesAt`   time NOT NULL,
    PRIMARY KEY (`PeriodID`, `Weekday`),
    CONSTRAINT `FK_CourtHours_Periods`
        FOREIGN KEY (`PeriodID`) REFERENCES `CourtPeriods` (`PeriodID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
