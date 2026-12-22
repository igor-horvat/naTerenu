USE `naTerenu`;

-- A CLUB'S OWN TOURNAMENT (task 74; PLAN §4.21, §6 `Tournament`): a club championship, a junior cup, mixed doubles at the end of
-- the season -- of one racket section, on the club's own courts. The board (the president or the secretary) keeps it
-- (TournamentSave): the name, the dates (StartDate..EndDate, Zagreb's days, at most 60 days), the minutes a match takes on a court
-- (MatchMinutes: how long a scheduled match BLOCKS ITS COURT through task 70's CourtBlocks; 30-240 by 15, 90 by default), a note.
-- Its EVENTS (TournamentEvents: "Muški singl", "Mješoviti parovi", "Juniori do 12") hold the entries, the draw and the matches.
-- `Status`: 'draft' (the board prepares it: only the club's staff see it), 'published' (the club's members see it; entries open
-- per event), 'finished', 'cancelled'. Names nobody but who made and changed it (cleared by an erase).
CREATE TABLE IF NOT EXISTS `Tournaments` (
    `TournamentID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SectionID`        int(11) UNSIGNED NOT NULL,
    `Name`             varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `StartDate`        date NOT NULL,
    `EndDate`          date NOT NULL,
    `MatchMinutes`     smallint(5) UNSIGNED NOT NULL DEFAULT '90',
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('draft','published','finished','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TournamentID`),
    KEY `IX_Tournaments_Club` (`ClubID`, `Status`, `StartDate`),
    KEY `IX_Tournaments_Section` (`SectionID`),
    KEY `IX_Tournaments_Created` (`CreatedByUserID`),
    KEY `IX_Tournaments_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_Tournaments_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Tournaments_Sections`
        FOREIGN KEY (`SectionID`) REFERENCES `Sections` (`SectionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
