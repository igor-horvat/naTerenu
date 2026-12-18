USE `weAndMe`;

-- DB 39: the parents of a classmate -- "Luka: Ivana and Petar" -- at most 6 per child
-- (SchoolClassmateSave). Before DB 39 every typed parent became a person in People
-- tied to the child by PersonRelations 'parent'; a name-only parent cannot be a
-- relation, so they are rows here.
--
-- Like the classmate, a parent is JUST A NAME (PersonID NULL) with a phone, unless
-- linked to a person in People -- picked in the form, or made one with the "+"
-- (SchoolParentLink). While linked, the class shows the person's own name and phone;
-- Name / Phone keep a copy from the last save or link, which is what the row keeps
-- when it is unlinked. Deleting a row, or the classmate, never touches People.
--
-- The same mum of two siblings in two classes is two rows, or one person linked twice.
--
-- THIS IS OTHER PEOPLE'S DATA, like SchoolClassmates: shown only to the family, goes
-- with the classmate (cascade), the class, or the erase of the person it is for.
CREATE TABLE `SchoolClassmateParents` (
    `ParentID`    int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClassmateID` int(11) UNSIGNED NOT NULL,
    -- Denormalised from SchoolClassmates, for the read, the erase and the export.
    `HouseholdID` int(11) UNSIGNED NOT NULL,
    -- The parent, when linked. NULL = name only.
    `PersonID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`        varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- Free text as the school wrote it; the app strips all but digits and '+' to dial.
    `Phone`       varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The order the form lists them in, from 0.
    `SortOrder`   tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ParentID`),
    -- A PERSON is a parent of a classmate once; any number of name-only rows (NULL).
    UNIQUE KEY `UK_SchoolClassmateParents_Person` (`ClassmateID`, `PersonID`),
    KEY `IDX_SchoolClassmateParents_Household` (`HouseholdID`),
    KEY `IDX_SchoolClassmateParents_Person` (`PersonID`),
    CONSTRAINT `FK_SchoolClassmateParents_Classmates`
        FOREIGN KEY (`ClassmateID`) REFERENCES `SchoolClassmates` (`ClassmateID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_SchoolClassmateParents_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    -- CASCADE for the 122_People.sql reason (a household delete, in any order).
    -- People are otherwise only soft-deleted, and PersonDelete unlinks these rows first.
    CONSTRAINT `FK_SchoolClassmateParents_People`
        FOREIGN KEY (`PersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
