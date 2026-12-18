USE `naTerenu`;

-- A GROUP (PLAN §1.7, §6 `Group`): a team or training group in a season -- U11, seniori, škola
-- nogometa. The table is ClubGroups because GROUPS is a reserved word in MySQL 8.
-- One row per season, tied across seasons by GroupKey (the first season's GroupID; ported from weAndMe:
-- school classes per year, docs/reference/): "new season" copies the row (task 08).
-- Kept by the president or the secretary (ClubGroupSave, ClubGroupCoachesSet; task 08); a group is
-- switched off, never deleted (members' history points at it). ClubID is a copy of the season's,
-- so "is this group of that club" is one comparison in every role proc. "Has minors" (PLAN §6) is
-- derived from its members' birth dates, never stored.
CREATE TABLE IF NOT EXISTS `ClubGroups` (
    `GroupID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SeasonID`         int(11) UNSIGNED NOT NULL,
    `SectionID`        int(11) UNSIGNED NOT NULL,
    `GroupKey`         int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`             varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- Age limits by birth date (NULL = none).
    `BornFrom`         date NULL DEFAULT NULL,
    `BornTo`           date NULL DEFAULT NULL,
    -- Where it trains: one of the club's places (task 08; NULL = none). No foreign key (Places is
    -- built after this table): a place is switched off, never deleted, and ClubGroupSave checks it
    -- is the club's.
    `PlaceID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `TakesNewMembers`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Active`           tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    -- Task 18: the group's optional "Parents" conversation (PLAN §4.9: guardians and coaches) is on. Switched by the board or
    -- the group's coaches (ClubGroupParentsChatSet); ChatRosterSync makes / closes the conversation. Off by default.
    `ParentsChat`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`GroupID`),
    UNIQUE KEY `UK_ClubGroups_Name` (`SeasonID`, `Name`),
    KEY `IX_ClubGroups_Club` (`ClubID`, `Active`),
    KEY `IX_ClubGroups_Key` (`GroupKey`),
    KEY `IX_ClubGroups_Place` (`PlaceID`),
    CONSTRAINT `FK_ClubGroups_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubGroups_Seasons`
        FOREIGN KEY (`SeasonID`) REFERENCES `Seasons` (`SeasonID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubGroups_Sections`
        FOREIGN KEY (`SectionID`) REFERENCES `Sections` (`SectionID`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
