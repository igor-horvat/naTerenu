USE `naTerenu`;

-- A CLUB'S LADDER (task 73; PLAN §4.20, §6 `Ladder`): an internal ladder of one racket section (rang-lista: "Muški singl",
-- "Juniori do 14"), singles only. The board (the president or the secretary) keeps it (LadderSave): the name, the section, who may
-- join (JoinScope: every current member, or the members of the chosen groups -- LadderGroups), and THE RULES with their defaults
-- (ladderRules.ts DEFAULT_LADDER_RULES, the proc's and the app's twin): a player challenges up to RangeUp places above (3), the
-- challenged answers within AnswerDays (7), an accepted challenge is played within PlayDays (14), an unanswered (or declined)
-- challenge counts as Unanswered ('loss': the challenger takes the place; 'nothing'), a player who defended is safe from the same
-- challenger for SafeDays (7), and the optional drop for inactivity: DropPlaces places after DropDays days without a match (0 = off,
-- the default). A closed ladder takes no new players and no new challenges; its history stays. Names nobody.
CREATE TABLE IF NOT EXISTS `Ladders` (
    `LadderID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SectionID`        int(11) UNSIGNED NOT NULL,
    `Name`             varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Format`           enum('singles') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'singles',
    `JoinScope`        enum('all','groups') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
    `RangeUp`          tinyint(3) UNSIGNED NOT NULL DEFAULT '3',
    `AnswerDays`       tinyint(3) UNSIGNED NOT NULL DEFAULT '7',
    `PlayDays`         tinyint(3) UNSIGNED NOT NULL DEFAULT '14',
    `Unanswered`       enum('loss','nothing') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'loss',
    `SafeDays`         tinyint(3) UNSIGNED NOT NULL DEFAULT '7',
    `DropPlaces`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `DropDays`         smallint(5) UNSIGNED NOT NULL DEFAULT '30',
    `Status`           enum('open','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`LadderID`),
    KEY `IX_Ladders_Club` (`ClubID`, `Status`),
    KEY `IX_Ladders_Section` (`SectionID`),
    KEY `IX_Ladders_Created` (`CreatedByUserID`),
    KEY `IX_Ladders_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_Ladders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Ladders_Sections`
        FOREIGN KEY (`SectionID`) REFERENCES `Sections` (`SectionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
