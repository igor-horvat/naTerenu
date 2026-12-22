USE `naTerenu`;

-- AN EVENT OF A TOURNAMENT (task 74; PLAN §4.21 step 1, §6 `TournamentEvent`): "Muški singl", "Mješoviti parovi", "Juniori do 12".
-- `Kind` singles or doubles (an entry names the partner, who confirms). WHO MAY ENTER: every current member of the club, or the
-- members of the chosen groups (`JoinScope` 'groups': TournamentEventGroups), and an AGE LIMIT BY DATE OF BIRTH -- born on or after
-- `BornFrom` (a junior event: "do 12"), on or before `BornTo` (veterans); a member with no birth date is not let into an event with
-- an age limit. `MaxEntries` the largest field (2-64 entries), `EntryDeadline` the last day to enter (Zagreb's, inclusive), and the
-- ENTRY FEE (kotizacija) `FeeCents` -- a charge on each member player's account, income type 'event_fee', made when the entry stands
-- (TournamentChargeMake); 0 = none. THE FORMAT (tournamentRules.ts, the draw's one place): 'knockout' (seeds and byes to the next
-- power of two), 'roundrobin' (one group, 3-8), 'groups_knockout' (`GroupCount` groups of 3-8, the first `Advance` (1-2) of each into a
-- knockout). `Status`: 'open' (entries until the deadline), 'closed' (the board closed them early), 'drawn' (a current draw:
-- TournamentDraws), 'finished' (the last match played: `WinnerEntryID`), 'cancelled'. Names nobody but who made and changed it.
CREATE TABLE IF NOT EXISTS `TournamentEvents` (
    `TournamentEventID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TournamentID`       int(11) UNSIGNED NOT NULL,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Name`               varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`               enum('singles','doubles') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'singles',
    `JoinScope`          enum('all','groups') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
    `BornFrom`           date NULL DEFAULT NULL,
    `BornTo`             date NULL DEFAULT NULL,
    `MaxEntries`         tinyint(3) UNSIGNED NOT NULL DEFAULT '32',
    `EntryDeadline`      date NOT NULL,
    `FeeCents`           int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Format`             enum('knockout','roundrobin','groups_knockout') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'knockout',
    `GroupCount`         tinyint(3) UNSIGNED NOT NULL DEFAULT '2',
    `Advance`            tinyint(3) UNSIGNED NOT NULL DEFAULT '2',
    `Status`             enum('open','closed','drawn','finished','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `WinnerEntryID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TournamentEventID`),
    KEY `IX_TournamentEvents_Tournament` (`TournamentID`, `Status`),
    KEY `IX_TournamentEvents_Club` (`ClubID`),
    KEY `IX_TournamentEvents_Created` (`CreatedByUserID`),
    KEY `IX_TournamentEvents_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_TournamentEvents_Tournaments`
        FOREIGN KEY (`TournamentID`) REFERENCES `Tournaments` (`TournamentID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEvents_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
