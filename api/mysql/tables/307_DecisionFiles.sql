USE `naTerenu`;

-- A decision's attachments (task 24; PLAN §6 `DecisionFile`): the signed minutes as a scan, a PDF or a picture (sniffed), at most
-- 10, 20 MB each, stored PRIVATELY at decisions/<ClubID>/<uuid>.<ext> and streamed only through the API to whoever may read the
-- decision. APPEND-ONLY: a scan may be ADDED after the decision was entered (the minutes are signed later), never removed or
-- replaced. S3ReferencedKeysGet lists the key. An erase clears AddedByUserID; AddedByName stays.
CREATE TABLE IF NOT EXISTS `DecisionFiles` (
    `FileID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `DecisionID`      int(11) UNSIGNED NOT NULL,
    `S3Key`           varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`        varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`         datetime NOT NULL,
    PRIMARY KEY (`FileID`),
    KEY `IX_DecisionFiles_Decision` (`DecisionID`, `FileID`),
    KEY `IX_DecisionFiles_AddedBy` (`AddedByUserID`),
    CONSTRAINT `FK_DecisionFiles_Decisions`
        FOREIGN KEY (`DecisionID`) REFERENCES `Decisions` (`DecisionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
