USE `naTerenu`;

-- A club's year (PLAN §1.7, §6): 2026/27. Groups, fee plans and attendance belong to a season.
-- ONLY THE TABLE here (roles name groups, the seed needs them): the procedures and screens are
-- task 08.
CREATE TABLE IF NOT EXISTS `Seasons` (
    `SeasonID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `Name`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
    `StartDate`  date NOT NULL,
    `EndDate`    date NOT NULL,
    `IsCurrent`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SeasonID`),
    UNIQUE KEY `UK_Seasons_Name` (`ClubID`, `Name`),
    CONSTRAINT `FK_Seasons_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
