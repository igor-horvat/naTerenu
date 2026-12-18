USE `naTerenu`;

-- The Home screen's announcement card (DB 25, devel-PLAN 3B.1). Written by staff in the
-- console, read by every app build through GET /announcements/current -- which is how
-- the paid launch gets announced in builds that know nothing about it. One row per
-- announcement; its words, per language, are in AnnouncementTexts.
--
-- Shown while IsActive = 1 and NOW() is inside [StartsAt, EndsAt) (EndsAt NULL = open
-- ended); when several qualify, the newest StartsAt wins. Nothing is deleted: an
-- announcement is switched off (IsActive = 0), so the audit trail keeps what was said.
--
-- CreatedByUserID / UpdatedByUserID carry no foreign key on purpose: authorship columns
-- with one make DELETE FROM Users refuse (devel-PLAN 11.1 #4), and these are staff rows.
CREATE TABLE IF NOT EXISTS `Announcements` (
    `AnnouncementID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    -- Where the card's button goes: nowhere, or the list of my clubs (Moji klubovi).
    `LinkTarget`      enum('none','clubs') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
    `StartsAt`        datetime NOT NULL,
    `EndsAt`          datetime NULL DEFAULT NULL,
    `IsActive`        tinyint(1) UNSIGNED NOT NULL DEFAULT 1,
    `CreatedByUserID` int(11) UNSIGNED NOT NULL DEFAULT 0,
    `UpdatedByUserID` int(11) UNSIGNED NOT NULL DEFAULT 0,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`AnnouncementID`),
    KEY `IX_Announcements_Live` (`IsActive`, `StartsAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
