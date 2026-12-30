USE `naTerenu`;

-- A VOTE'S ATTACHMENTS (task 81; PLAN §4.26 step 1): the report, the plan, the statute's new text. Added by the president or the
-- secretary ONLY BEFORE THE VOTE OPENS (VoteFileAdd; 118257 after), each a `file_added` event of the chain with its SHA-256; the
-- opening hashes their fingerprints with the texts. Never removed (a wrong file: cancel and call again). The file is private
-- (S3 or api/uploads/, `votes/<ClubID>/<uuid>.<ext>`), read only through the API by the board and the members on the roll.
-- Who added it keeps the name when the account is erased.
CREATE TABLE IF NOT EXISTS `VoteFiles` (
    `FileID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`         int(11) UNSIGNED NOT NULL,
    `S3Key`          varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`       varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`       varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Sha256`         char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `AddedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`        datetime NOT NULL,
    PRIMARY KEY (`FileID`),
    KEY `IX_VoteFiles_Vote` (`VoteID`),
    KEY `IX_VoteFiles_AddedBy` (`AddedByUserID`),
    CONSTRAINT `FK_VoteFiles_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
