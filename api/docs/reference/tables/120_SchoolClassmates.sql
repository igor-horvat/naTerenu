USE `weAndMe`;

-- Every child in the class (DB 32) -- "Luka: Ivana and Petar".
--
-- DB 39: a classmate is JUST A NAME (PersonID NULL) unless the family links them to
-- a person in People -- picked in the form, or made one with the "+" next to the
-- name (SchoolClassmateLink). Saving a class never adds anybody to People. The
-- parents are rows of their own (128_SchoolClassmateParents), name-only or linked
-- the same way; PersonRelations is not used here any more.
--
-- THIS IS OTHER PEOPLE'S DATA, typed in by the family: names and numbers of
-- children and parents who never signed up. It is shown only to the family, never
-- matched against Users, and goes with the class (cascade) or with the erase of
-- the person it is for (AdminUserErase).
CREATE TABLE `SchoolClassmates` (
    `ClassmateID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClassID`      int(11) UNSIGNED NOT NULL,
    -- Denormalised from SchoolClasses, for the erase and the export.
    `HouseholdID`  int(11) UNSIGNED NOT NULL,
    -- The child (DB 36), when linked. NULL = name only (DB 39). Notes -- allergies,
    -- the address, "best friend" -- are the person's while linked. Key in 122_People.sql.
    `PersonID`     int(11) UNSIGNED NULL DEFAULT NULL,
    -- DB 39: the name as typed. While linked, a copy of People.Name from the last save
    -- or link -- the class shows the person's own name, so a rename in People shows
    -- here -- and what the row keeps when it is unlinked.
    `Name`         varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- DB 39: a name-only classmate's notes; while linked, People.Notes is shown and
    -- this is a copy of them (what an unlink keeps).
    `Notes`        varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`       timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClassmateID`),
    -- A PERSON is in a class once; any number of name-only rows (NULL) may be.
    UNIQUE KEY `UK_SchoolClassmates_Person` (`ClassID`, `PersonID`),
    KEY `IDX_SchoolClassmates_Class` (`ClassID`),
    KEY `IDX_SchoolClassmates_Person` (`PersonID`),
    KEY `IDX_SchoolClassmates_Household` (`HouseholdID`),
    CONSTRAINT `FK_SchoolClassmates_Classes`
        FOREIGN KEY (`ClassID`) REFERENCES `SchoolClasses` (`ClassID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_SchoolClassmates_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
