USE `naTerenu`;

-- THE GROUPS WHOSE MEMBERS MAY JOIN A LADDER (task 73; PLAN §4.20 step 1): read only while the ladder's JoinScope is 'groups' (a
-- member NOW in one of them, MemberGroups.ToDate NULL). Written with the ladder (LadderSave). Names nobody.
CREATE TABLE IF NOT EXISTS `LadderGroups` (
    `LadderID`  int(11) UNSIGNED NOT NULL,
    `GroupID`   int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`LadderID`, `GroupID`),
    KEY `IX_LadderGroups_Group` (`GroupID`),
    CONSTRAINT `FK_LadderGroups_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderGroups_Groups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
