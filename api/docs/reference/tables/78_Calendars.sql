USE `weAndMe`;

-- Phase E2, inside module `calendar`. A household has several calendars (Family,
-- Work, Kids' sport, School...), each with its own colour; the calendar screen
-- shows all of them together and each can be switched off per person
-- (79_UserCalendarPrefs).
--
-- Every event belongs to exactly one (Events.CalendarID NOT NULL). Each household
-- has exactly one default, "Family", seeded by HouseholdCreate and backfilled by
-- ver16_to_ver17; it cannot be deleted, and it is where events go when a household
-- calendar is deleted.
--
-- PRIVATE IS AN AUTHORISATION RULE, NOT A DISPLAY RULE. A private calendar is seen
-- by its OwnerUserID and nobody else, and EventsGetRange filters it out IN SQL --
-- a client-side filter would ship those events to every phone in the house. Every
-- event proc refuses an event in someone else's private calendar as "not found".
CREATE TABLE `Calendars` (
    `CalendarID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID` int(11) UNSIGNED NOT NULL,
    -- NULL = the household's. Set only for a private calendar: the one member who
    -- can see it. Visibility is fixed at creation -- turning a private calendar into
    -- a household one would expose every event in it at once.
    `OwnerUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`        varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Colour`      char(7) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '#4F86F7',
    `Visibility`  enum('household','private') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'household',
    `IsDefault`   tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    -- 'google' once Phase S links one to a Google calendar.
    `Source`      enum('local','google') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'local',
    `SortOrder`   tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `IsDeleted`   tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    -- EXACTLY ONE DEFAULT PER HOUSEHOLD, enforced by the database rather than by
    -- hoping every proc remembers: the key is the HouseholdID on the live default
    -- row and NULL on every other, and NULLs never collide in a unique key.
    -- VIRTUAL, not STORED: MySQL 8.0 refuses (1215) a stored generated column whose
    -- base column carries an ON DELETE CASCADE key, and HouseholdID does. A unique
    -- index on a virtual column is enforced all the same.
    `DefaultKey`  int(11) UNSIGNED GENERATED ALWAYS AS
                  (IF(`IsDefault` = 1 AND `IsDeleted` = 0, `HouseholdID`, NULL)) VIRTUAL,
    PRIMARY KEY (`CalendarID`),
    UNIQUE KEY `UK_Calendars_Default` (`DefaultKey`),
    KEY `IDX_Calendars_Household` (`HouseholdID`, `IsDeleted`, `SortOrder`),
    CONSTRAINT `FK_Calendars_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Calendars_Users`
        FOREIGN KEY (`OwnerUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Events.CalendarID's key lives here, not in 63_Events.sql, because createTablesInDB.sh
-- runs the files in number order and Calendars did not exist yet at 63.
--
-- CASCADE, not NO ACTION: deleting a household cascades to both Events and Calendars,
-- in an order InnoDB does not promise, and a NO ACTION key would make that delete fail
-- whenever Calendars went first. Calendars are otherwise only ever soft-deleted.
ALTER TABLE `Events`
    ADD CONSTRAINT `FK_Events_Calendars`
        FOREIGN KEY (`CalendarID`) REFERENCES `Calendars` (`CalendarID`)
        ON DELETE CASCADE ON UPDATE NO ACTION;
