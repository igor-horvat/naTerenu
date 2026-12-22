USE `naTerenu`;

-- THE BOARD'S OWN BLOCKS ON THE COURTS (task 70; PLAN §4.18 step 3, §6 `CourtBlock`): maintenance, a closed court, the school's
-- PE -- one-off or WEEKLY, as the calendar's series (RepeatDays: bit 0 Monday ... bit 6 Sunday; until RepeatUntil, at most 366
-- days; StartLocal / EndLocal the first occurrence in Zagreb's wall clock, at most 14 days long). PlaceID NULL = every court of
-- the club. The club's EVENTS on a court (a training series, a match, a tournament) block their time BY THEMSELVES: they are
-- not copied here (CourtBusyFill reads the calendar's EventOccurrencesFill). CourtBlocksFill expands the series (the twin:
-- bookingRules.ts expandBlocks). Written by ClubCourtBlockAdd / CourtBlockRemove (the president or the secretary): a removed
-- block keeps its row (RemovedAt). The ids of who added and removed it are cleared by an erase (the club's record stays).
-- Task 74: A TOURNAMENT MATCH SET ON A COURT HOLDS IT WITH A BLOCK OF ITS OWN (`TournamentMatchID`: the match; written and removed
-- only by TournamentMatchSchedule and the draw -- CourtBlockRemove refuses it, 118146), so everything that reads a court's day sees it.
CREATE TABLE IF NOT EXISTS `CourtBlocks` (
    `BlockID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `PlaceID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Reason`           varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `StartLocal`       datetime NOT NULL,
    `EndLocal`         datetime NOT NULL,
    `RepeatDays`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `RepeatUntil`      date NULL DEFAULT NULL,
    `TournamentMatchID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `RemovedAt`        datetime NULL DEFAULT NULL,
    `RemovedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BlockID`),
    KEY `IX_CourtBlocks_Club` (`ClubID`, `RemovedAt`, `StartLocal`),
    KEY `IX_CourtBlocks_Place` (`PlaceID`),
    KEY `IX_CourtBlocks_Match` (`TournamentMatchID`),
    CONSTRAINT `FK_CourtBlocks_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtBlocks_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
