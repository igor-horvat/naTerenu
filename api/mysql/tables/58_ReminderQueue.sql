USE `naTerenu`;

-- One place that owes somebody a push or an e-mail at a time (ported from weAndMe, emptied
-- of its feeders). Later tasks write here instead of each growing a cron of its own: RSVP
-- reminders (task 16), a fee coming due (task 15), a medical certificate running out (task 20).
-- Each adds its Kind to the enum in its transform and its re-check to ReminderQueueClaim.
CREATE TABLE `ReminderQueue` (
    `QueueID`     bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    -- 'generic': RefID and the text are the writer's own. A task that adds a kind appends it
    -- here (one ALTER in its transform, folded back into this file).
    -- 'rsvp' (task 16): RefID = EventRsvpReminders.ReminderID ("Dolazi li Luka?"); re-checked by
    -- EventRsvpReminderRecheck; Channel 'email' for an adult without the app (the worker mails it).
    `Kind`        enum('generic','rsvp') COLLATE utf8mb4_unicode_ci NOT NULL,
    -- The row this reminder is about, depending on Kind. Deliberately NOT a foreign key.
    -- ReminderQueueCancel is what keeps it honest when the target goes.
    `RefID`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    -- Which club it came from, for cancelling a whole club at once (a club that closes) and
    -- for the console. 0 for a personal reminder.
    `ClubID`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    -- Who gets told. One row per recipient: fanning out at write time rather than
    -- at send time means a member who leaves stops being reminded by deletion.
    `UserID`      int(11) UNSIGNED NOT NULL,
    -- What the push and the alert say: the writer's own text (the feeder knows the event's
    -- title or the fee's name when it queues the row).
    `Message`     varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- UTC, always. Computed at WRITE time from the user's local wall-clock wish
    -- plus Users.Timezone. Storing local time here would mean every tick of the
    -- worker had to re-resolve a timezone per row.
    `FireAt`      datetime NOT NULL,
    `Channel`     enum('push','email') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'push',
    -- 0 pending, 1 claimed by a worker, 2 sent, 3 failed, 4 cancelled.
    `Status`      tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    -- Which worker run owns this row. Set when Status goes to 1, in the same
    -- UPDATE, so two workers cannot both believe they have it -- see
    -- ReminderQueueClaim. Belt and braces next to WORKER_ENABLED, because the day
    -- somebody starts a second instance is not the day to discover the ladder.
    `ClaimToken`  char(36) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ClaimedAt`   datetime NULL DEFAULT NULL,
    `SentAt`      datetime NULL DEFAULT NULL,
    `Attempts`    tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `LastError`   varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`QueueID`),
    -- THE IDEMPOTENCE KEY. A feeder that runs twice, or a row saved twice,
    -- must not produce two pushes. Everything that writes here does an
    -- INSERT IGNORE against this.
    UNIQUE KEY `UK_ReminderQueue_Once` (`Kind`, `RefID`, `UserID`, `FireAt`, `Channel`),
    -- The worker's only query: pending rows whose time has come.
    KEY `IDX_ReminderQueue_Due` (`Status`, `FireAt`),
    KEY `IDX_ReminderQueue_Ref` (`Kind`, `RefID`),
    KEY `IDX_ReminderQueue_User` (`UserID`, `FireAt`),
    CONSTRAINT `FK_ReminderQueue_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
