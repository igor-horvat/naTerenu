USE `naTerenu`;

-- A PERSON'S SWITCHES FOR A CLUB'S ANNOUNCEMENTS (task 19; ☰ → Postavke → Obavijesti; iZgrada's per-person settings): push
-- and mail, PER CLUB. NO ROW = BOTH ON (a switch back to on deletes the row). An important announcement goes by mail
-- whatever EmailOn says (PLAN §4.10 step 2); the in-app alert is always written (the inbox).
CREATE TABLE IF NOT EXISTS `ClubAnnouncementPrefs` (
    `UserID`     int(11) UNSIGNED NOT NULL,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `PushOn`     tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `EmailOn`    tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `UpdatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserID`, `ClubID`),
    KEY `IX_ClubAnnouncementPrefs_Club` (`ClubID`),
    CONSTRAINT `FK_ClubAnnouncementPrefs_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubAnnouncementPrefs_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
