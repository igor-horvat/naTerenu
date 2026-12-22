USE `naTerenu`;

-- EVERY MOVE ON A LADDER (task 73; PLAN §4.20 step 4, §6 `LadderMove`): one row per player whose place changed, written by
-- LadderPlaceSet (the one writer of LadderPlayers.Position) in the same call -- who, from where to where (NULL = off the ladder),
-- why ('join', 'challenge' a confirmed win, 'no_answer' an expired challenge counted as a loss, 'declined' one declined under that
-- rule, 'hand' the board's move with its `Note`, 'inactive' the drop, 'leave', 'erase'), the challenge, and for the board's move by
-- whom (`ByName`; the audit log has it too). Append-only. The players shifted by a move carry the same reason and challenge.
CREATE TABLE IF NOT EXISTS `LadderMoves` (
    `MoveID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LadderID`        int(11) UNSIGNED NOT NULL,
    `LadderPlayerID`  int(11) UNSIGNED NOT NULL,
    `FromPos`         smallint(5) UNSIGNED NULL DEFAULT NULL,
    `ToPos`           smallint(5) UNSIGNED NULL DEFAULT NULL,
    `Reason`          enum('join','challenge','no_answer','declined','hand','inactive','leave','erase') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Main`            tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `ChallengeID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `ByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`          varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`            varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`              datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MoveID`),
    KEY `IX_LadderMoves_Ladder` (`LadderID`, `MoveID`),
    KEY `IX_LadderMoves_Player` (`LadderPlayerID`),
    KEY `IX_LadderMoves_Challenge` (`ChallengeID`),
    KEY `IX_LadderMoves_By` (`ByUserID`),
    CONSTRAINT `FK_LadderMoves_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderMoves_Players`
        FOREIGN KEY (`LadderPlayerID`) REFERENCES `LadderPlayers` (`LadderPlayerID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
