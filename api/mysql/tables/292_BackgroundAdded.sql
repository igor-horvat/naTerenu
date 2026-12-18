USE `naTerenu`;

-- WHO ELSE NEEDS A POSEBNO UVJERENJE (PLAN §4.13 step 1 "anyone the president adds (a volunteer, a driver)"; RESEARCH §4.1
-- "Concl.": volunteers too; task 21). The people with a coach or team-manager role in a group with minors need one by their
-- role (BackgroundRequiredFill); THIS TABLE holds the others the PRESIDENT adds -- an account the club knows (a role holder,
-- a guardian or helper of a member, an adult member). One OPEN row per (club, person); EndedAt = taken off the list (kept).
-- It holds no criminal-record data (who should be checked, not the result). An erase deletes the person's rows.
CREATE TABLE IF NOT EXISTS `BackgroundAdded` (
    `BgPersonID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NOT NULL,
    `Kind`            enum('volunteer','driver','board','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'volunteer',
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `EndedAt`         datetime NULL DEFAULT NULL,
    `EndedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`BgPersonID`),
    KEY `IX_BackgroundAdded_Club` (`ClubID`, `UserID`, `EndedAt`),
    KEY `IX_BackgroundAdded_User` (`UserID`),
    KEY `IX_BackgroundAdded_Added` (`AddedByUserID`),
    KEY `IX_BackgroundAdded_Ended` (`EndedByUserID`),
    CONSTRAINT `FK_BackgroundAdded_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
