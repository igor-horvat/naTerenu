USE `naTerenu`;

-- A CLUB'S EXPORT (task 26; PLAN §3.1 "When a club leaves ... a full export ... in one ZIP, as iZgrada's building export", §5.1):
-- ONE ROW PER ZIP the club's president asked for (Postavke kluba > Izvoz) or that closing the club made. Built by the API's jobs
-- worker (the minute job `club-exports`: ClubExportClaim -> ClubExportData -> the ZIP into storage -> ClubExportDone), never inside
-- a request; the requester gets the alert `club_export_ready` and downloads it in the console (ClubExportFileGet: the club's
-- presidents only, every download audited).
--   Kind            export   asked from the console
--                   closing  made because the club is being closed (ClubCloseAsk; AdminClubStatusSet -> closed queues one too)
--   WithSensitive   1 = the medical dates, the criminal-record checks and bans and the sensitive-data log are in it: only when a
--                   PRESIDENT asked, and ClubExportData LOGS the look (SensitiveAccessLog, action 'export'). Chat texts are never in it.
--   Status          queued -> running -> ready -> expired (the sweep: the file goes after ExportKeepDays, the row stays) | failed
--                   (three tries: ClubExportFail). A claim older than an hour goes back to queued (a restart resumes).
--   FileS3Key       club-exports/<ClubID>/<uuid>.zip (S3, or api/uploads/ locally); NULL once expired
--   Contents        what went in: { parts: { <file>: rows }, files: n, pdfs: [...] } (no names)
--   Downloads / LastDownloadAt   how often it was taken (each download is also an AdminActions row: club.export-download)
-- Erase: the requester's id is cleared and the name becomes "Bivši korisnik" (the export is the club's); see api/docs/DATA-rights.md.
CREATE TABLE IF NOT EXISTS `ClubExports` (
    `ExportID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Kind`               enum('export','closing') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'export',
    `WithSensitive`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `RequestedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `RequestedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RequestedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Status`             enum('queued','running','ready','failed','expired') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'queued',
    `Tries`              tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `ClaimedAt`          datetime NULL DEFAULT NULL,
    `ReadyAt`            datetime NULL DEFAULT NULL,
    `ExpiresAt`          datetime NULL DEFAULT NULL,
    `FileS3Key`          varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `FileName`           varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SizeBytes`          bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    `Contents`           json NULL DEFAULT NULL,
    `ErrorCode`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Downloads`          int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LastDownloadAt`     datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ExportID`),
    KEY `IX_ClubExports_Club` (`ClubID`, `Status`),
    KEY `IX_ClubExports_Queue` (`Status`, `ClaimedAt`),
    KEY `IX_ClubExports_By` (`RequestedByUserID`),
    CONSTRAINT `FK_ClubExports_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
