USE `naTerenu`;

-- A MATCH OF A DRAW (task 74; PLAN §4.21 steps 3-5, §6 `TournamentMatch`): written with its draw (TournamentDrawSave, from
-- tournamentRules.ts makeDraw), never by hand. `Stage` 'group' (a round robin's, `GroupNo` 1.., `Round` its round by the circle
-- method) or 'knockout' (`Round` 1 = the first round .. the final; `Slot` 1.. top to bottom). The two sides are ENTRIES (`Entry1ID`,
-- `Entry2ID`; NULL while not known: `Label1` / `Label2` say from where -- 'A1' the winner of group A, 'B2' its second). THE WINNER
-- GOES ON BY ITSELF: `NextMatchID` / `NextSide` (1 | 2) is where (TournamentMatchFinish puts `WinnerEntryID` there). `Status`
-- 'waiting' (a side not known yet), 'ready' (both known), 'bye' (no opponent in the first round: the entry goes on at once),
-- 'played' (a result confirmed: `ResultID`, MatchResults with Context 'tournament'). THE ORDER OF PLAY (TournamentMatchSchedule,
-- the board): `PlaceID` a court of the club, `StartLocal` Zagreb's wall clock, `NotBefore` 1 = "ne prije" that time; A MATCH ON A
-- COURT HOLDS IT through task 70's CourtBlocks (`BlockID`: a block of the court from the time for the tournament's MatchMinutes,
-- CourtBlocks.TournamentMatchID pointing back), so a booking, a lesson's slot and the day's sheet see it taken. Who set it:
-- `ScheduledByName` (cleared to "Bivši korisnik" by an erase, the id gone).
CREATE TABLE IF NOT EXISTS `TournamentMatches` (
    `MatchID`              int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `DrawID`               int(11) UNSIGNED NOT NULL,
    `TournamentEventID`    int(11) UNSIGNED NOT NULL,
    `TournamentID`         int(11) UNSIGNED NOT NULL,
    `ClubID`               int(11) UNSIGNED NOT NULL,
    `Stage`                enum('group','knockout') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'knockout',
    `GroupNo`              tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Round`                tinyint(3) UNSIGNED NOT NULL,
    `Slot`                 smallint(5) UNSIGNED NOT NULL,
    `Entry1ID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `Entry2ID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `Label1`               varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Label2`               varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NextMatchID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `NextSide`             tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Status`               enum('waiting','ready','bye','played') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'waiting',
    `WinnerEntryID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ResultID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `PlaceID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `StartLocal`           datetime NULL DEFAULT NULL,
    `NotBefore`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `BlockID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `ScheduledAt`          datetime NULL DEFAULT NULL,
    `ScheduledByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ScheduledByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`               timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`MatchID`),
    UNIQUE KEY `UK_TournamentMatches_Place` (`DrawID`, `Stage`, `GroupNo`, `Round`, `Slot`),
    KEY `IX_TournamentMatches_Event` (`TournamentEventID`, `Stage`, `Round`),
    KEY `IX_TournamentMatches_Tournament` (`TournamentID`, `StartLocal`),
    KEY `IX_TournamentMatches_Court` (`PlaceID`, `StartLocal`),
    KEY `IX_TournamentMatches_Entry1` (`Entry1ID`),
    KEY `IX_TournamentMatches_Entry2` (`Entry2ID`),
    KEY `IX_TournamentMatches_Next` (`NextMatchID`),
    KEY `IX_TournamentMatches_Result` (`ResultID`),
    KEY `IX_TournamentMatches_Block` (`BlockID`),
    KEY `IX_TournamentMatches_Scheduled` (`ScheduledByUserID`),
    CONSTRAINT `FK_TournamentMatches_Draws`
        FOREIGN KEY (`DrawID`) REFERENCES `TournamentDraws` (`DrawID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Entry1`
        FOREIGN KEY (`Entry1ID`) REFERENCES `TournamentEntries` (`EntryID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Entry2`
        FOREIGN KEY (`Entry2ID`) REFERENCES `TournamentEntries` (`EntryID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Results`
        FOREIGN KEY (`ResultID`) REFERENCES `MatchResults` (`ResultID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
