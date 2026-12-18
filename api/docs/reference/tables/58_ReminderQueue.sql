USE `weAndMe`;

-- Phase I. One place that owes somebody a push or an email at a time.
--
-- Birthdays, habits, bills, events and todos all write here instead of each
-- growing a cron of its own. Before this existed, Phase B swept Birthdays nightly
-- and Phase K polled Habits every quarter hour; both of those become writers into
-- this table and their sweeps are deleted, not kept alongside.
--
-- Not a module and never metered: a reminder is a module doing its job. Charging
-- for the module and again for the reminder is the kind of pricing people cancel
-- over.
CREATE TABLE `ReminderQueue` (
    `QueueID`     bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Kind`        enum('birthday','habit','bill','event','list','digest','warranty','service','medication','birthday_today','message','note','cycle','car_service') COLLATE utf8mb4_unicode_ci NOT NULL,
    -- 'birthday' is the "in N days" reminder (Birthdays.ReminderDaysBefore ahead),
    -- 'birthday_today' the one on the day itself (DB 38) -- two kinds rather than one,
    -- so the worker can say which without working the date back out of FireAt.
    -- 'message' (DB 50) is a chat reminder: RefID = MessageReminders.ReminderID.
    -- 'note' (DB 51) is a note's "Remind me": RefID = the NoteID (NoteReminders, one per note).
    -- 'cycle' (DB 54) is "your period may start in N days": RefID = the PeriodID of the
    -- LAST period the forecast was made from, so a period logged since withdraws it
    -- (ReminderQueueClaim) and the next forecast is a new key.
    -- 'car_service' (DB 55) is a car's schedule item coming due -- by date, by odometer or
    -- by the date the km is likely reached: RefID = CarServices.ServiceID. Once per due
    -- per stage (CarServices.RemindStage); FireAt may be "now" when a fueling crossed it.
    -- The row this reminder is about: BirthdayID, HabitID, BillID, EventID...
    -- 0 for 'digest', which is about no single row. Deliberately NOT a foreign key:
    -- it points at six different tables depending on Kind, which no constraint can
    -- express. ReminderQueueCancel is what keeps it honest when the target goes.
    `RefID`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    -- Whose household it came from, for cancelling a whole household at once and
    -- for the console. 0 for a personal reminder (habits).
    `HouseholdID` int(11) UNSIGNED NOT NULL DEFAULT '0',
    -- Who gets told. One row per recipient: fanning out at write time rather than
    -- at send time means a member who leaves stops being reminded by deletion.
    `UserID`      int(11) UNSIGNED NOT NULL,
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
    -- THE IDEMPOTENCE KEY. A nightly feeder that runs twice, or a bill saved twice,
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
