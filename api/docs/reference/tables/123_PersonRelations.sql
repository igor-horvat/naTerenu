USE `weAndMe`;

-- DB 36: how two people in the family's list belong together: two siblings to the
-- same parents, a grandparent to a grandchild. (Until DB 39 it also tied a classmate
-- to their parents; those are SchoolClassmateParents rows now, and School writes no
-- relation. The ties School made before DB 39 were left as they were.)
--
--   parent  -- PersonID is a parent of RelatedPersonID. One direction.
--   partner -- symmetric: stored with PersonID < RelatedPersonID, one row covers both
--   sibling    ways and the unique key catches the same pair added twice (the
--              SantaExclusions trick).
--
-- Both people are in the same household (PersonRelationAdd checks it); HouseholdID is
-- denormalised for the list, the export and the erase.
CREATE TABLE `PersonRelations` (
    `RelationID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID`     int(11) UNSIGNED NOT NULL,
    `PersonID`        int(11) UNSIGNED NOT NULL,
    `RelatedPersonID` int(11) UNSIGNED NOT NULL,
    `Kind`            enum('parent','partner','sibling') COLLATE utf8mb4_unicode_ci NOT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`RelationID`),
    UNIQUE KEY `UK_PersonRelations_Pair` (`PersonID`, `RelatedPersonID`, `Kind`),
    KEY `IDX_PersonRelations_Related` (`RelatedPersonID`),
    KEY `IDX_PersonRelations_Household` (`HouseholdID`),
    CONSTRAINT `FK_PersonRelations_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_PersonRelations_Person`
        FOREIGN KEY (`PersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_PersonRelations_Related`
        FOREIGN KEY (`RelatedPersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
