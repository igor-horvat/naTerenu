USE `naTerenu`;

-- WHO IS PRESENT (task 82, PLAN §4.27 step 1): one row per member of the session's roll who came, in the room or online. Taken at
-- the desk by the member's card (task 78's code, verified by the API), by hand, or by the member joining online in the app
-- (`self`, only where the statute allows a distance: Assemblies.Remote). Leaving sets OutAt (coming back clears it); every in and
-- out is an `attendance` event of the session's chain, so the row's last state is never the only record.
--   Via    room | online;   Paper   1 = votes on paper (no phone): the phone's ballot is refused, the desk enters the paper
--   ByUserID / ByName   who took it (the desk's person, or the member's own account for `self`); the name stays on an erase
CREATE TABLE IF NOT EXISTS `AssemblyAttendance` (
    `VoteID`     int(11) UNSIGNED NOT NULL,
    `MemberID`   int(11) UNSIGNED NOT NULL,
    `Via`        enum('room','online') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'room',
    `Paper`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Method`     enum('card','hand','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hand',
    `InAt`       datetime NOT NULL,
    `OutAt`      datetime NULL DEFAULT NULL,
    `ByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`VoteID`, `MemberID`),
    KEY `IX_AssemblyAttendance_Member` (`MemberID`),
    KEY `IX_AssemblyAttendance_By` (`ByUserID`),
    CONSTRAINT `FK_AssemblyAttendance_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyAttendance_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
