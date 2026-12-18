USE `naTerenu`;

-- "NEVER SILENTLY CHANGED" (PLAN §4.10 step 4; task 19): every correction keeps the text as it was before, APPEND-ONLY (no
-- proc updates or deletes a row). The announcement shows "ispravljeno" with the time; whoever may read it may read these.
-- An erase clears ByUserID; ByName stays.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementEdits` (
    `EditID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `OldTitle`        varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `OldBody`         text COLLATE utf8mb4_unicode_ci NOT NULL,
    `ByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EditedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`EditID`),
    KEY `IX_ClubAnnouncementEdits_Announcement` (`AnnouncementID`, `EditID`),
    KEY `IX_ClubAnnouncementEdits_By` (`ByUserID`),
    CONSTRAINT `FK_ClubAnnouncementEdits_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
