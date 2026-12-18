USE `weAndMe`;

-- Which calendars THIS user has switched on in the combined view.
--
-- NO ROW MEANS VISIBLE. A new calendar then shows up for everybody without a row
-- written per member, and a member who joins later sees everything from the start.
-- Only switching one OFF (or back on) writes a row.
--
-- A preference, not a permission: a row here can never make a private calendar
-- visible to someone who is not its owner -- EventsGetRange checks that separately.
CREATE TABLE `UserCalendarPrefs` (
    `UserID`     int(11) UNSIGNED NOT NULL,
    `CalendarID` int(11) UNSIGNED NOT NULL,
    `IsVisible`  tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserID`, `CalendarID`),
    KEY `IDX_UserCalendarPrefs_Calendar` (`CalendarID`),
    CONSTRAINT `FK_UserCalendarPrefs_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_UserCalendarPrefs_Calendars`
        FOREIGN KEY (`CalendarID`) REFERENCES `Calendars` (`CalendarID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
