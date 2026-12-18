USE `naTerenu`;

-- The sections or groups an announcement's Scope names (task 19): one row each. 'club' has none. The names are read live
-- (a renamed group shows its new name); a group of last season stays named as it was.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementTargets` (
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `Kind`            enum('section','group') COLLATE utf8mb4_unicode_ci NOT NULL,
    `RefID`           int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`AnnouncementID`, `Kind`, `RefID`),
    KEY `IX_ClubAnnouncementTargets_Ref` (`Kind`, `RefID`),
    CONSTRAINT `FK_ClubAnnouncementTargets_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
