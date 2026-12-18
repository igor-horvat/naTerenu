-- naTerenu DB v19 -> v20  DATA RIGHTS AND THE CLUB'S EXIT (task 26; PLAN §3.1 "When a club leaves", §5.1 the export / erase rule, §5.8)
--
-- Adds: ClubExports (a club's export: one ZIP of CSV, Excel and PDF, made by the jobs worker, downloaded by the club's presidents;
--       S3 prefix club-exports/), ClubClosures (the president asks, our admin confirms once the closing export is ready);
--       Notifications.Type + club_export_ready, club_export_failed, club_close_asked, club_closed.
-- Nothing else changes in the schema: the erase's new rules (names -> "Bivši korisnik" where a name is not the club's record, a
-- message's text gone with "Poruka je obrisana" left, the 90-day copy) and the closed club's silence are in the procs.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver19_to_ver20.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enum widened by appending, a guarded version row).

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed') NOT NULL;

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

-- CLOSING A CLUB (task 26; PLAN §3.1 "When a club leaves: the president asks; the club gets a full export ..., its status becomes
-- `closed`, parents keep their accounts and lose that club"): ONE ROW PER REQUEST.
--   asked      the president asked (ClubCloseAsk, behind the step-up): the closing export is queued at once (ExportID) and our
--              admins get the alert `club_close_asked`
--   withdrawn  the president took it back (ClubCloseWithdraw) before our admin confirmed
--   closed     OUR ADMIN CONFIRMED (AdminClubCloseConfirm) once the closing export was READY: ClubCloseApply made the club `closed`
--              (final), dropped everything still queued to be sent, and the board got `club_closed`
-- At most one open ('asked') row per club (held by the procs). Nothing of the club's data is deleted by closing: how long we keep
-- it is the lawyer's (PLAN §9 question 19; ORDERTODO.md).
-- Erase: AskedByUserID / WithdrawnByUserID cleared, AskedByName "Bivši korisnik"; ClosedByUserID is our admin (staff are never
-- erased: 115646).
CREATE TABLE IF NOT EXISTS `ClubClosures` (
    `ClosureID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Status`             enum('asked','withdrawn','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'asked',
    `Reason`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AskedByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `AskedByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AskedAt`            datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ExportID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnAt`        datetime NULL DEFAULT NULL,
    `ClosedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `ClosedAt`           datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ClosureID`),
    KEY `IX_ClubClosures_Club` (`ClubID`, `Status`),
    KEY `IX_ClubClosures_Asked` (`AskedByUserID`),
    KEY `IX_ClubClosures_Withdrawn` (`WithdrawnByUserID`),
    KEY `IX_ClubClosures_Export` (`ExportID`),
    CONSTRAINT `FK_ClubClosures_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubClosures_Exports`
        FOREIGN KEY (`ExportID`) REFERENCES `ClubExports` (`ExportID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 20 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 20);
