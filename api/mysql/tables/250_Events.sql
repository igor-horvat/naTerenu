USE `naTerenu`;

-- THE CLUB'S EVENTS (termini: trening, utakmica, turnir, kamp, sastanak; PLAN §4.7, §6 `Event`; task 16),
-- on weAndMe's calendar (docs/reference/tables/63_Events.sql) hung on the CLUB and its GROUPS instead of
-- the household. One row is a single event or a WEEKLY SERIES; NOTHING IS MATERIALISED: the occurrences
-- are worked out in ONE place, EventOccurrencesFill (calendarRules.ts expandOccurrences is its twin).
--
-- THE TIMES ARE ZAGREB'S WALL CLOCK, NOT UTC (the one place this database keeps a local time, on
-- purpose): a training "every Monday at 17:00" is at 17:00 after the clocks change, so the series keeps
-- its LOCAL start and the UTC instant of each occurrence is worked out per day (CONVERT_TZ with
-- Europe/Zagreb; bin/CheckDbTimezones.sh). weAndMe stored UTC and added 7 days, which moves a weekly
-- event by an hour twice a year.
--   StartLocal / EndLocal   the FIRST occurrence (EndLocal may be on a later day: a camp, a tournament;
--                           at most 14 days). Every occurrence keeps the same wall-clock length.
--   MeetMinutes             okupljanje: how many minutes before the start (NULL = none)
--   RepeatDays              0 = one occurrence; else a WEEKLY SERIES on these days: bit 0 Monday ...
--                           bit 6 Sunday (MySQL WEEKDAY()); from StartLocal's day to RepeatUntil
--                           (inclusive, at most 366 days)
--   PlaceID / PlaceText     a place of the club's list (Places), or typed ('' = none)
--   RsvpOn, RsvpDeadlineHours (0 = until the start; parents answer until then, the coach any time
--                           before the end), RsvpReasonNeeded ("Ne dolazim" needs a reason)
--   SplitFromEventID        "this and the following" ended that series the day before and made this
--                           one (its exceptions and replies from that day on moved here)
--   CancelledAt             the WHOLE event (or the split-off rest of a series) is cancelled: every
--                           occurrence shows "Otkazano" with CancelReason. One occurrence: EventExceptions.
--   DeletedAt               made by mistake and nobody answered: gone from every view (EventDelete)
-- Who writes: a coach (a team manager while Clubs.ManagersEditEvents) for own groups, the secretary and
-- the president for all (EventWriteCheck). Never deleted by a proc: an erase clears the ids.
CREATE TABLE IF NOT EXISTS `Events` (
    `EventID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Kind`               enum('training','match','tournament','camp','meeting','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'training',
    `Title`              varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `PlaceID`            int(11) UNSIGNED NULL DEFAULT NULL,
    `PlaceText`          varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartLocal`         datetime NOT NULL,
    `EndLocal`           datetime NOT NULL,
    `MeetMinutes`        smallint(5) UNSIGNED NULL DEFAULT NULL,
    `RepeatDays`         tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `RepeatUntil`        date NULL DEFAULT NULL,
    `RsvpOn`             tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `RsvpDeadlineHours`  smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `RsvpReasonNeeded`   tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Note`               varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Opponent`           varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SplitFromEventID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DeletedAt`          datetime NULL DEFAULT NULL,
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedAt`          datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`EventID`),
    -- every read is "this club, this window" (a series that began before the window still counts)
    KEY `IX_Events_Club` (`ClubID`, `DeletedAt`, `StartLocal`),
    KEY `IX_Events_Place` (`PlaceID`),
    KEY `IX_Events_Split` (`SplitFromEventID`),
    CONSTRAINT `FK_Events_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Events_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
