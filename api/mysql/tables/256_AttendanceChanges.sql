USE `naTerenu`;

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
