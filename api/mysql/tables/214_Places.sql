USE `naTerenu`;

-- A PLACE of a club (PLAN §3.1, §6): a field, a hall, somewhere else it trains or plays. Later
-- the calendar's place (task 16) and the booking calendar's resource (Phase 5). The president
-- or the secretary keeps the list (ClubPlaceSave). A place is switched off, never deleted.
-- A group trains at one (ClubGroups.PlaceID, task 08).
CREATE TABLE IF NOT EXISTS `Places` (
    `PlaceID`    int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `Name`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`    varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Kind`       enum('field','hall','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'field',
    `Active`     tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`     timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PlaceID`),
    UNIQUE KEY `UK_Places_Name` (`ClubID`, `Name`),
    CONSTRAINT `FK_Places_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
