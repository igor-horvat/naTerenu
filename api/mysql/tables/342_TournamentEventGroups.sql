USE `naTerenu`;

-- THE GROUPS WHOSE MEMBERS MAY ENTER AN EVENT (task 74; PLAN §4.21 step 1): read only while the event's JoinScope is 'groups' (a
-- member NOW in one of them, MemberGroups.ToDate NULL). Written with the event (TournamentEventSave). Names nobody.
CREATE TABLE IF NOT EXISTS `TournamentEventGroups` (
    `TournamentEventID`  int(11) UNSIGNED NOT NULL,
    `GroupID`            int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`TournamentEventID`, `GroupID`),
    KEY `IX_TournamentEventGroups_Group` (`GroupID`),
    CONSTRAINT `FK_TournamentEventGroups_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEventGroups_Groups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
