USE `naTerenu`;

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
--   Via               how the status was last set (task 78): tap (a button on the sheet) | all ("Svi prisutni") | scan (the
--                     member's card scanned at check-in, PLAN §4.23); rows from before DB version 28 say tap
--   ScanMark          '' | offline: the card was shown from a copy on a phone with no connection ("accepted with a mark")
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
    `Via`           enum('tap','all','scan') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'tap',
    `ScanMark`      enum('','offline') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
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
