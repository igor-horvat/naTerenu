USE `naTerenu`;

-- AN EVENT'S DRAW (task 74; PLAN §4.21 step 3, §6 `Draw`): made by the board once the entries are closed (TournamentDrawSave), and
-- MADE AGAIN as often as wanted UNTIL THE FIRST MATCH IS PLAYED (a match with any result): the earlier one stays 'replaced' (its
-- matches go; a court they held is freed). THE DRAW IS ONE FUNCTION OF ITS INPUT (tournamentRules.ts makeDraw): `Entries` -- the
-- entries in the order read, each with its seed, as JSON [{"e": EntryID, "s": Seed}] -- and `RandomSeed`, the random part (a 32-bit
-- number drawn by the API when the draw was made): the same two give the same draw, so it can be shown how it was made. `Format`,
-- `Size` (the knockout's lines, the next power of two; 0 while it is groups only), `GroupCount`, `Advance` as the event had them, and
-- `GroupEntries` (the groups' entries, JSON [[EntryID ...] ...]) for a round robin or groups. A groups_knockout's knockout is made later,
-- from the groups' tables (no random part: `KnockoutAt`, `KnockoutByName`). Who made it: `MadeByName` (and the audit log); the ids
-- are cleared by an erase, the names "Bivši korisnik".
CREATE TABLE IF NOT EXISTS `TournamentDraws` (
    `DrawID`              int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TournamentEventID`   int(11) UNSIGNED NOT NULL,
    `ClubID`              int(11) UNSIGNED NOT NULL,
    `Version`             smallint(5) UNSIGNED NOT NULL DEFAULT '1',
    `Format`              enum('knockout','roundrobin','groups_knockout') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Size`                smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `GroupCount`          tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Advance`             tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `RandomSeed`          int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Entries`             json NOT NULL,
    `GroupEntries`        json NULL DEFAULT NULL,
    `Status`              enum('current','replaced') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'current',
    `MadeAt`              datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `MadeByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `MadeByName`          varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `KnockoutAt`          datetime NULL DEFAULT NULL,
    `KnockoutByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `KnockoutByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReplacedAt`          datetime NULL DEFAULT NULL,
    `DateLC`              timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`DrawID`),
    KEY `IX_TournamentDraws_Event` (`TournamentEventID`, `Status`),
    KEY `IX_TournamentDraws_Made` (`MadeByUserID`),
    KEY `IX_TournamentDraws_Knockout` (`KnockoutByUserID`),
    CONSTRAINT `FK_TournamentDraws_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
