USE `naTerenu`;

-- THE RSVP REMINDERS OWED (PLAN §4.7 step 2, §5.11; task 16): one row per (occurrence, step, adult) --
-- the ONCE-PER-STEP rule -- written by the hourly step `rsvp-reminders` (EventRsvpRemindersFeed), which
-- also queues the push or the mail as a ReminderQueue row (Kind 'rsvp', RefID = ReminderID).
--   Step      48h        48 hours before the start
--             deadline   the last hour before the answers close (start - RsvpDeadlineHours - 1 hour);
--                        a 48h reminder within 2 hours of it is not made (calendarRules.ts rsvpReminderTimes)
--   Channel   push for an adult with the app (a push token), else email (PLAN §4.7: "push; e-mail if no app")
--   MemberIDs the adult's members who had not answered when it was queued (the message names them)
-- At fire time ReminderQueueClaim withdraws it when the occurrence was cancelled or moved, RSVP was
-- switched off, or every one of those members has an answer by then (EventRsvpReminderRecheck).
-- A change of time or RSVP deletes the rows still pending, so the next run queues the new times.
CREATE TABLE IF NOT EXISTS `EventRsvpReminders` (
    `ReminderID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `EventID`     int(11) UNSIGNED NOT NULL,
    `OccurDate`   date NOT NULL,
    `Step`        enum('48h','deadline') COLLATE utf8mb4_unicode_ci NOT NULL,
    `UserID`      int(11) UNSIGNED NOT NULL,
    `MemberIDs`   varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FireAt`      datetime NOT NULL,
    `Channel`     enum('push','email') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'push',
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ReminderID`),
    UNIQUE KEY `UK_EventRsvpReminders_Once` (`EventID`, `OccurDate`, `Step`, `UserID`),
    KEY `IX_EventRsvpReminders_User` (`UserID`),
    CONSTRAINT `FK_EventRsvpReminders_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventRsvpReminders_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
