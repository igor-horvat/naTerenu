USE `naTerenu`;

-- Six settings: language, theme, the two notification toggles, the text size and the
-- active club ("Klub" mode).
CREATE TABLE `UserSettings` (
    `UserSettingsID`    int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserID`            int(11) UNSIGNED NOT NULL,
    -- 5 = Croatian (the default), 1 = English (Languages).
    `LangID`            tinyint(3) UNSIGNED NOT NULL DEFAULT '5',
    `ThemeID`           tinyint(3) UNSIGNED NOT NULL DEFAULT '0',  -- 0=System 1=Dark 2=Light
    `PushNotifications` tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `AlertSounds`       tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    -- Text size: 0 small, 1 normal, 2 large. Scaled centrally in the app's
    -- useThemedStyles, so no screen carries its own sizes.
    `FontSizeID`        tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    -- The "Klub" mode club (PLAN §2.3: kept on the server, so a second device opens the same
    -- one; the active-group setting ported from weAndMe, by way of iZgrada's active building).
    -- Only a club where the user has a club role (ClubSetActive checks it). "Moje" mode never
    -- has one. No foreign key, on purpose: ClubSetActive checks the role before writing, and
    -- every read (ClubsMine) re-checks it, so a stale id (a role removed) reads as "no club".
    `ActiveClubID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `DateLC`            timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserSettingsID`),
    UNIQUE KEY `UK_UserSettings_UserID` (`UserID`),
    CONSTRAINT `FK_UserSettings_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed defaults for all existing users (LangID / ThemeID migrate from Users)
INSERT IGNORE INTO `UserSettings` (`UserID`, `LangID`, `ThemeID`)
SELECT `UserID`, `LangID`, `ThemeID` FROM `Users`;
