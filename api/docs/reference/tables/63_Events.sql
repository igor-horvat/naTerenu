USE `weAndMe`;

-- Phase E, module `calendar`. Agenda, week, month and year, all fed by one proc.
--
-- Shared with the family by construction: an event is keyed HouseholdID, so
-- "shareable with family accounts" was Phase A's doing and is not a feature here.
CREATE TABLE `Events` (
    `EventID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID`     int(11) UNSIGNED NOT NULL,
    -- Phase E2 (ver16_to_ver17): which of the household's calendars this is in.
    -- Always the same household's; a private calendar's events are seen by its
    -- owner only. Its foreign key, FK_Events_Calendars, is added at the end of
    -- 78_Calendars.sql: tables are created in file order and Calendars comes later.
    `CalendarID`      int(11) UNSIGNED NOT NULL,
    `Title`           varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- Stored UTC. The client sends UTC and renders local; an event at 14:00 is at
    -- 14:00 for everyone in the household, wherever they happen to be that week.
    -- This is the opposite of HabitEntries, where the user's own calendar day is
    -- the unit -- and the difference is deliberate: a habit is about your day, an
    -- appointment is about a moment.
    `StartsAt`        datetime NOT NULL,
    `EndsAt`          datetime NOT NULL,
    -- An all-day event has no meaningful time, so StartsAt/EndsAt hold midnight
    -- and midnight, and the client must not apply a timezone shift to them -- a
    -- birthday party "on the 5th" is not 23:00 on the 4th for anyone.
    `IsAllDay`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Location`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Notes`           varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Recurrence`      enum('none','daily','weekly','monthly','yearly') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
    -- NULL with a recurrence means "for ever", which the range reader bounds at
    -- the window it was asked for. Nothing is ever materialised.
    `RecurrenceUntil` date NULL DEFAULT NULL,
    -- A per-event override; '' means the calendar's colour (since E2).
    `Colour`          char(7) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID` int(11) UNSIGNED NOT NULL,
    -- Creation time, distinct from DateLC, which moves on every edit. The
    -- calendar's free allowance is "ten NEW events a month", and counting that
    -- needs a timestamp that does not change when somebody fixes a typo.
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `IsDeleted`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`EventID`),
    -- Every read is "this household, this window".
    KEY `IDX_Events_Household` (`HouseholdID`, `IsDeleted`, `StartsAt`),
    KEY `IDX_Events_Calendar` (`CalendarID`),
    CONSTRAINT `FK_Events_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Events_Users`
        FOREIGN KEY (`CreatedByUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
