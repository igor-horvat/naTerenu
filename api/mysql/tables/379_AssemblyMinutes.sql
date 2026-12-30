USE `naTerenu`;

-- THE MINUTES (zapisnik; task 82, PLAN §4.27 step 6): drafted by the app from the session (the time and place, the chair, the
-- recorder and the verifiers, who was present in numbers, each item with its text, result and decision), edited by the recorder
-- (or the president, the secretary), printed as a PDF with the list of those present as its attachment, SIGNED BY HAND, and its
-- scan kept (private, `assemblies/<ClubID>/<uuid>.<ext>`). Then LOCKED by the president or the secretary (AssemblyMinutesLock):
-- the text's and the scan's SHA-256 into the session's chain (`minutes`), and nothing here changes again. The names stay when an
-- account is erased.
CREATE TABLE IF NOT EXISTS `AssemblyMinutes` (
    `VoteID`            int(11) UNSIGNED NOT NULL,
    `Text`              mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
    `SavedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `SavedByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SavedAt`           datetime NOT NULL,
    `ScanS3Key`         varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanFileName`      varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanMimeType`      varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanSizeBytes`     int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ScanSha256`        char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    `ScanByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `ScanByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanAt`            datetime NULL DEFAULT NULL,
    `TextSha256`        char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    `LockedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `LockedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LockedAt`          datetime NULL DEFAULT NULL,
    `LockedHash`        char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    PRIMARY KEY (`VoteID`),
    KEY `IX_AssemblyMinutes_SavedBy` (`SavedByUserID`),
    KEY `IX_AssemblyMinutes_ScanBy` (`ScanByUserID`),
    KEY `IX_AssemblyMinutes_LockedBy` (`LockedByUserID`),
    CONSTRAINT `FK_AssemblyMinutes_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
