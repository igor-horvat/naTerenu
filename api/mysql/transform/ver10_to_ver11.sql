-- naTerenu DB v10 -> v11  THE CALENDAR AND RSVP (task 16; PLAN §4.7, §5.6, §5.11, §6)
--
-- Adds: Events (a single event or a weekly series, Zagreb's wall-clock times, the place, RSVP's settings),
--       EventGroups (the groups it is for), EventExceptions (one occurrence moved, re-placed or cancelled),
--       EventReplies ("Dolazim / Ne dolazim" per occurrence and member, with who answered),
--       EventRsvpReminders (the reminders owed: 48 hours before and the deadline's last hour, per adult);
--       Clubs.ManagersEditEvents (a team manager writes events as a coach does; default on);
--       the alert types 'event_cancelled', 'event_changed', 'rsvp_reminder'; the queue kind 'rsvp'.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver10_to_ver11.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, a guarded ADD COLUMN, enums widened by appending).

-- Appended values only: every existing one keeps its position.
ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder') NOT NULL;
ALTER TABLE `ReminderQueue` MODIFY COLUMN `Kind` enum('generic','rsvp') COLLATE utf8mb4_unicode_ci NOT NULL;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Clubs' AND COLUMN_NAME = 'ManagersEditEvents');
SET @sql = IF(@has = 0, 'ALTER TABLE `Clubs` ADD COLUMN `ManagersEditEvents` tinyint(1) UNSIGNED NOT NULL DEFAULT ''1'' AFTER `ManagersTakeAttendance`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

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

-- WHICH GROUPS AN EVENT IS FOR (PLAN §4.7 step 1, §6 `EventGroup`; task 16): one or more of the club's
-- groups of the current season. The occurrence's list (who is asked "Dolazim / Ne dolazim") is the
-- members whose stay in one of these groups covers its day (MemberGroups FromDate <= day < ToDate or
-- open, not left by then): a member who moves or leaves drops out of the FUTURE lists, the past ones keep
-- them (EventOccMembersFill). A coach writes only events whose every group is theirs (EventWriteCheck).
CREATE TABLE IF NOT EXISTS `EventGroups` (
    `EventID`  int(11) UNSIGNED NOT NULL,
    `GroupID`  int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`EventID`, `GroupID`),
    KEY `IX_EventGroups_Group` (`GroupID`),
    CONSTRAINT `FK_EventGroups_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventGroups_ClubGroups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ONE OCCURRENCE OF A SERIES CHANGED OR CANCELLED (PLAN §4.7 step 3, §6 `EventException`; task 16):
-- keyed by the occurrence's ORIGINAL day (OccurDate, Zagreb's), which is also how its replies are keyed,
-- so moving a training from Tuesday to Wednesday keeps who said they come.
--   Cancelled + CancelReason   "Trening otkazan: teren pod vodom" (one tap; EventCancel scope 'one')
--   StartLocal / EndLocal      a new wall-clock time (NULL = the series'); at most 7 days from OccurDate
--   PlaceSet = 1               PlaceID / PlaceText replace the series' place for that day
--   Note                       NULL = the series'
-- "This and the following" is not an exception: it ends the series and starts a new one (Events
-- .SplitFromEventID). EventOccurrencesFill applies these rows; nothing else reads them to decide.
CREATE TABLE IF NOT EXISTS `EventExceptions` (
    `EventID`          int(11) UNSIGNED NOT NULL,
    `OccurDate`        date NOT NULL,
    `Cancelled`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CancelReason`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartLocal`       datetime NULL DEFAULT NULL,
    `EndLocal`         datetime NULL DEFAULT NULL,
    `PlaceSet`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PlaceID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `PlaceText`        varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`             varchar(1000) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ChangedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ChangedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`EventID`, `OccurDate`),
    CONSTRAINT `FK_EventExceptions_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventExceptions_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- "DOLAZIM / NE DOLAZIM" (RSVP; PLAN §4.7 step 2, §6 `EventReply`; task 16): ONE ROW PER (occurrence,
-- member) -- the occurrence is (EventID, OccurDate), its original day. The same idea as weAndMe's
-- two attendee tables: the answer is the MEMBER's (a child without an account), given by an adult.
--   Answer, Reason   "no" may need a reason (Events.RsvpReasonNeeded)
--   ByLevel          who answered: own (the member themself), full (a guardian), helper (pratnja:
--                    baka, djed -- PLAN §2.1 lets them), staff (the coach, for someone who phoned)
--   ByUserID, ByName who; an erase clears the id, the name stays (the club's record of that day)
-- A new answer replaces the old one (EventReplySet is the one writer). Task 17's attendance sheet
-- pre-fills "excused" from a "no" with its reason.
CREATE TABLE IF NOT EXISTS `EventReplies` (
    `EventID`     int(11) UNSIGNED NOT NULL,
    `OccurDate`   date NOT NULL,
    `MemberID`    int(11) UNSIGNED NOT NULL,
    `Answer`      enum('yes','no') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Reason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByLevel`     enum('own','full','helper','staff') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AnsweredAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`EventID`, `OccurDate`, `MemberID`),
    KEY `IX_EventReplies_Member` (`MemberID`, `OccurDate`),
    KEY `IX_EventReplies_By` (`ByUserID`),
    CONSTRAINT `FK_EventReplies_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_EventReplies_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

INSERT INTO `VersionDB` (`Version`) SELECT 11 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 11);
