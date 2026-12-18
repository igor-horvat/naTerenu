USE `weAndMe`;

-- How long before an event to say something, and by what route. Several per
-- event: "a day before" and "ten minutes before" are both reasonable, and people
-- want both for the things that matter.
--
-- These are the INTENTION. The actual owed push is a ReminderQueue row, written
-- by the feeder from these; nothing here is ever "sent".
CREATE TABLE `EventReminders` (
    `ReminderID`    int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `EventID`       int(11) UNSIGNED NOT NULL,
    `MinutesBefore` smallint(5) UNSIGNED NOT NULL DEFAULT '30',
    `Channel`       enum('push','email') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'push',
    PRIMARY KEY (`ReminderID`),
    -- The same lead time twice on one event is two identical pushes.
    UNIQUE KEY `UK_EventReminders_Once` (`EventID`, `MinutesBefore`, `Channel`),
    CONSTRAINT `FK_EventReminders_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
