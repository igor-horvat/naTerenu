USE `naTerenu`;

-- A MATCH'S SQUAD AND LINEUP (task 79; PLAN §4.24 steps 2-3, §6 `Squad`, `Lineup`): one row per member the coach CALLED (Status
-- 'called'), picked from those on the occurrence's list who answered "Dolazim" (while the event asks RSVP), and WITH A VALID
-- MEDICAL CERTIFICATE on the match's day where the sport blocks (TeamMatchSquadSet). A player taken out stays as 'removed' (who was
-- told is kept: a removal after the call tells them). THE LINEUP is on the same row: Starter 1 = in the starting lineup, 0 = the
-- bench; Position a code of the sport (teamMatchRules.ts; '' = none, the plain list never), ShirtNo the sport's range, unique in the
-- match; Captain. ToldAt = the call (match_called) reached this player's adults; RemovedToldAt = the removal did.
-- Never deleted: the club's record of who played. An erase clears only who called them (CalledByUserID; the name "Bivši korisnik").
CREATE TABLE IF NOT EXISTS `TeamMatchPlayers` (
    `TeamMatchPlayerID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TeamMatchID`        int(11) UNSIGNED NOT NULL,
    `MemberID`           int(11) UNSIGNED NOT NULL,
    `Status`             enum('called','removed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'called',
    `Starter`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Position`           varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ShirtNo`            tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Captain`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CalledAt`           datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CalledByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `CalledByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ToldAt`             datetime NULL DEFAULT NULL,
    `RemovedAt`          datetime NULL DEFAULT NULL,
    `RemovedToldAt`      datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TeamMatchPlayerID`),
    UNIQUE KEY `UK_TeamMatchPlayers_Member` (`TeamMatchID`, `MemberID`),
    KEY `IX_TeamMatchPlayers_Member` (`MemberID`),
    KEY `IX_TeamMatchPlayers_CalledBy` (`CalledByUserID`),
    CONSTRAINT `FK_TeamMatchPlayers_TeamMatches`
        FOREIGN KEY (`TeamMatchID`) REFERENCES `TeamMatches` (`TeamMatchID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TeamMatchPlayers_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
