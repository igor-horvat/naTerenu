USE `naTerenu`;

-- An announcement's attachments (task 19; PLAN §6 `AnnouncementFile`): at most 5, each a PDF or a picture of at most 10 MB
-- (what the bytes ARE: common/s3/fileType.ts), stored PRIVATELY at announcements/<ClubID>/<uuid>.<ext> (S3, the disk in the
-- code profile) and streamed only through the API to whoever may read the announcement (ClubAnnouncementFileGet). A
-- withdrawn announcement's files are no longer given to its recipients (its author and the board still open them).
-- Never deleted with the announcement (nothing deletes one); S3ReferencedKeysGet lists the key.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementFiles` (
    `FileID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `S3Key`           varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`        varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `SortOrder`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`FileID`),
    KEY `IX_ClubAnnouncementFiles_Announcement` (`AnnouncementID`, `SortOrder`),
    CONSTRAINT `FK_ClubAnnouncementFiles_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
