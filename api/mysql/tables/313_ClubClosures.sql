USE `naTerenu`;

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
