USE `naTerenu`;

-- A LESSON TYPE (task 72; PLAN §4.19 step 2, §6 `LessonType`): what a coach offers -- "Privatni sat 60 min", "Sat u paru" -- with
-- its length (15..240 minutes), how many players (1..4) and THE PRICE PER PLAYER (0 = free). Each type is ONE coach's (CoachUserID;
-- the coach writes their own, the board -- president, treasurer, secretary -- writes it for them: LessonTypeSave). Its packs are
-- LessonPackOffers. Switched off (Active 0), never deleted: a lesson and a pack name it. CoachName keeps the coach's name for the
-- club's record when an erase clears CoachUserID (and CreatedByUserID / UpdatedByUserID).
CREATE TABLE IF NOT EXISTS `LessonTypes` (
    `TypeID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `CoachUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `CoachName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Name`             varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Minutes`          smallint(5) UNSIGNED NOT NULL DEFAULT '60',
    `MaxPlayers`       tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `PriceCents`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Active`           tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TypeID`),
    KEY `IX_LessonTypes_Club` (`ClubID`, `CoachUserID`, `Active`),
    KEY `IX_LessonTypes_Coach` (`CoachUserID`),
    KEY `IX_LessonTypes_Created` (`CreatedByUserID`),
    KEY `IX_LessonTypes_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_LessonTypes_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
