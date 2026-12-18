USE `naTerenu`;

-- A PERSON KEPT OUT OF THE CLUB'S CONVERSATIONS WITH MINORS (PLAN §4.13 step 4; task 18 leaves the proc, TASK 21 CALLS IT):
-- a person under a child-work ban (ChildWorkBan) is removed from every conversation of the club with HasMinors = 1 at once
-- (ChatRemoveFromMinors) and ChatRosterSync never adds them to one again while the row is open (LiftedAt NULL). The Staff
-- and Board conversations are not minors' conversations. An erase deletes the person's rows.
CREATE TABLE IF NOT EXISTS `ChatExclusions` (
    `ExclusionID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NOT NULL,
    `Reason`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `LiftedAt`        datetime NULL DEFAULT NULL,
    `LiftedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ExclusionID`),
    KEY `IX_ChatExclusions_Club` (`ClubID`, `UserID`, `LiftedAt`),
    KEY `IX_ChatExclusions_User` (`UserID`),
    KEY `IX_ChatExclusions_By` (`ByUserID`),
    KEY `IX_ChatExclusions_Lifted` (`LiftedByUserID`),
    CONSTRAINT `FK_ChatExclusions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
