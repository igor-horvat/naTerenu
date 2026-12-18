USE `naTerenu`;

-- AN ENTRY'S ATTACHMENT (PLAN §4.14 step 2 "the document: the bill's number; a photo or PDF", §6 `TreasuryFile`; task 22):
-- the bill's photo (also from the phone's camera) or a PDF, at most 10 per entry, 10 MB each, PDF or a picture (sniffed, not
-- trusted from the name). Stored PRIVATELY: treasury/<ClubID>/<uuid>.<ext> (S3, or api/uploads/ in the code profile), read
-- only through the API (the treasurer, the president), listed by S3ReferencedKeysGet (swept when no row points at it).
-- Removed (the row deleted) only while the entry's month is OPEN (117940); in a closed month the attachment stays with it.
-- The accountant's ZIP carries them (ClubTreasuryExportGet).
CREATE TABLE IF NOT EXISTS `TreasuryFiles` (
    `FileID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `EntryID`           int(11) UNSIGNED NOT NULL,
    `S3Key`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Bytes`             int(11) UNSIGNED NOT NULL DEFAULT '0',
    `UploadedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UploadedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`FileID`),
    KEY `IX_TreasuryFiles_Entry` (`EntryID`),
    KEY `IX_TreasuryFiles_Uploaded` (`UploadedByUserID`),
    CONSTRAINT `FK_TreasuryFiles_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TreasuryFiles_Entries`
        FOREIGN KEY (`EntryID`) REFERENCES `TreasuryEntries` (`EntryID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
