USE `naTerenu`;

-- A PLAYER ON A LADDER (task 73; PLAN §4.20 step 2, §6 `LadderPlayer`): a member record of the club who joined (LadderJoin: the
-- member themselves, or a FULL guardian for their child -- never a helper), at the bottom. `Position` 1..N among the ACTIVE players,
-- WITH NO GAP AND NO PLACE TWICE (the unique key holds the second; every move goes through LadderPlaceSet, the one writer of
-- `Position`, which shifts the players between in the order the key allows); NULL once the player left. `Name` is the name shown
-- on the ladder, frozen at joining (the join page says plainly that the name, the place and the results are shown to the club's
-- members). Leaving takes the player off (Status 'left', Position NULL, everyone below up one); the row stays for the history and a
-- second join re-opens it at the bottom. `LastPlayedAt` (the last finished match) and `LastDropAt` drive the drop for inactivity.
-- An erased account's own record leaves its ladders: the name becomes "Bivši korisnik", the member id is cleared (AdminUserErase).
CREATE TABLE IF NOT EXISTS `LadderPlayers` (
    `LadderPlayerID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LadderID`        int(11) UNSIGNED NOT NULL,
    `MemberID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`            varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Position`        smallint(5) UNSIGNED NULL DEFAULT NULL,
    `Status`          enum('active','left') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `JoinedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `JoinedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `JoinedByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LastPlayedAt`    datetime NULL DEFAULT NULL,
    `LastDropAt`      datetime NULL DEFAULT NULL,
    `LeftAt`          datetime NULL DEFAULT NULL,
    `LeftByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `LeftByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LeftReason`      varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`LadderPlayerID`),
    UNIQUE KEY `UK_LadderPlayers_Member` (`LadderID`, `MemberID`),
    UNIQUE KEY `UK_LadderPlayers_Position` (`LadderID`, `Position`),
    KEY `IX_LadderPlayers_MemberID` (`MemberID`),
    KEY `IX_LadderPlayers_Joined` (`JoinedByUserID`),
    KEY `IX_LadderPlayers_Left` (`LeftByUserID`),
    CONSTRAINT `FK_LadderPlayers_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderPlayers_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
