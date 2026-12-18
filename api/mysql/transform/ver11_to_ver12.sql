-- naTerenu DB v11 -> v12  ATTENDANCE (task 17; PLAN §4.8, §5.6, §6)
--
-- Adds: Attendance (the sheet of an occurrence: one row per player -- guests too -- and per coach present, saved per tap,
--       never deleted), AttendanceChanges (every change of a row after its first save: old -> new, who, when; append-only).
--       Clubs.ManagersTakeAttendance (team managers take attendance; default off) has existed since v1: nothing to add.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver11_to_ver12.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, a guarded version row).


-- THE ATTENDANCE SHEET (evidencija dolazaka; PLAN §4.8, §5.6, §6 `Attendance`; task 17): ONE ROW PER (occurrence, player)
-- and ONE PER (occurrence, coach) -- the occurrence is (EventID, OccurDate), its ORIGINAL day, as EventReplies keys it. A
-- sheet is the rows of one occurrence; there is no header row: "taken" = it has rows.
--   Kind = 'member'   a player: MemberID; GroupID = the stay that put them on the occurrence's list that day
--                     (EventOccMembersFill), or for a GUEST (Guest 1: a member of the club from another group) their own
--                     group that day
--   Kind = 'coach'    a coach present (PLAN §4.8 "the coaches present are ticked too": the base for coach hours, later):
--                     CoachUserID + CoachName (a user who held a coach / team-manager role in the club when ticked; the
--                     name stays when the account is erased -- ClubRoles rows go with an erase, so the role's id is not
--                     the key). A coach is present or absent (unticked) only.
--   Status            present | absent | excused | late
--   Reason            for excused: pre-filled from "Ne dolazim" with its reason (FromRsvp 1), or typed
--   MarkedAt          THE NEWEST TAP'S INSTANT (UTC, ms; the phone's clock, never later than the server's now) that set or
--                     agreed with the status: a mark sent late from a phone that was offline loses to a newer one already
--                     saved (AttendanceMarkApply: 'stale'), and the same mark sent twice changes nothing ('same')
--   ByUserID, ByName  who marked it last; CreatedAt = the first save
-- SAVED PER TAP through ONE writer, AttendanceMarkApply (AttendanceSave calls it; "Svi prisutni" only inserts the rows that
-- are missing). A SHEET IS NEVER DELETED (the later proof for grants, RESEARCH §4.5): no proc deletes a row, every change
-- after the first save is an AttendanceChanges row, the foreign keys RESTRICT (an event, a member, a club with a sheet
-- cannot be deleted by a cascade), and EventDelete refuses an event with a sheet (117730). "This and the following" moves
-- the rows from that day on to the new event (EventUpdate / EventCancel), as it moves the replies.
-- Who writes: AttendanceAccessCheck (the board any time after the day came; a coach -- a team manager while
-- Clubs.ManagersTakeAttendance -- of one of the event's groups until 7 days after the day). An erase clears the ids.
CREATE TABLE IF NOT EXISTS `Attendance` (
    `AttendanceID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`        int(11) UNSIGNED NOT NULL,
    `EventID`       int(11) UNSIGNED NOT NULL,
    `OccurDate`     date NOT NULL,
    `Kind`          enum('member','coach') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `GroupID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `Guest`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CoachUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `CoachName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`        enum('present','absent','excused','late') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Reason`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FromRsvp`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `MarkedAt`      datetime(3) NOT NULL,
    `ByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`     datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt`     datetime NULL DEFAULT NULL,
    PRIMARY KEY (`AttendanceID`),
    -- one row per (occurrence, player) and per (occurrence, coach); a NULL never collides (a coach row has no member,
    -- a player row no coach; an erased coach keeps the row with CoachUserID NULL)
    UNIQUE KEY `UK_Attendance_Member` (`EventID`, `OccurDate`, `MemberID`),
    UNIQUE KEY `UK_Attendance_Coach` (`EventID`, `OccurDate`, `CoachUserID`),
    KEY `IX_Attendance_Club` (`ClubID`, `OccurDate`),
    KEY `IX_Attendance_Member` (`MemberID`, `OccurDate`),
    KEY `IX_Attendance_Coach` (`CoachUserID`),
    KEY `IX_Attendance_By` (`ByUserID`),
    CONSTRAINT `FK_Attendance_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Attendance_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Attendance_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- EVERY CHANGE OF AN ATTENDANCE ROW AFTER ITS FIRST SAVE (PLAN §4.8 "a sheet is never deleted, only corrected, and
-- corrections are logged", §6 `AttendanceChange`; task 17). APPEND-ONLY: written ONLY by AttendanceMarkApply when a mark
-- changes a row's status or reason (the same mark again writes nothing); no proc updates or deletes a row (an erase
-- clears ByUserID; the name stays). The tap on the field that turns "Svi prisutni"'s present into absent is a change too:
-- the log is the sheet's whole story, who and when.
--   OldStatus / NewStatus, OldReason / NewReason
--   TappedAt   the tap's instant (the phone's; UTC, ms), ChangedAt when the server wrote it (they differ for a mark sent
--              late from a phone that was offline)
--   AfterDays  days between the occurrence's day and the change (Zagreb's): over 7 = a correction by the board
CREATE TABLE IF NOT EXISTS `AttendanceChanges` (
    `ChangeID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `AttendanceID`  int(11) UNSIGNED NOT NULL,
    `ClubID`        int(11) UNSIGNED NOT NULL,
    `OldStatus`     enum('present','absent','excused','late') COLLATE utf8mb4_unicode_ci NOT NULL,
    `NewStatus`     enum('present','absent','excused','late') COLLATE utf8mb4_unicode_ci NOT NULL,
    `OldReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NewReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TappedAt`      datetime(3) NOT NULL,
    `AfterDays`     smallint(5) NOT NULL DEFAULT '0',
    `ByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ChangedAt`     datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ChangeID`),
    KEY `IX_AttendanceChanges_Row` (`AttendanceID`),
    KEY `IX_AttendanceChanges_Club` (`ClubID`, `ChangedAt`),
    KEY `IX_AttendanceChanges_By` (`ByUserID`),
    CONSTRAINT `FK_AttendanceChanges_Attendance`
        FOREIGN KEY (`AttendanceID`) REFERENCES `Attendance` (`AttendanceID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 12 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 12);
