USE `weAndMe`;

-- Module `school` (DB 32), shown as **Classmates** since DB 39. A class or a group --
-- a school class, a kindergarten group, a club -- and whose it is: my own, my
-- child's, my wife's high-school class. The teachers and who to call, and every
-- classmate with their parents' names -- the list for a birthday invitation, a
-- pick-up, or "whose mum is Ivana?". The key stays `school` (Modules, purchases,
-- quotas); only what the user reads changed.
--
-- Keyed HouseholdID: the whole family reads it. CHANGING a class -- and its
-- contacts and classmates -- is for an adult, whoever added it, or the person it is
-- for when they are a member (SchoolClassAccess); anything else is read-only. There
-- is no private class.
--
-- One row per class per year. Last year's class is ARCHIVED, not deleted:
-- "who was in Ana's class in first grade" is worth answering.
--
-- DB 42: the years of one class or group belong together through GroupID -- the
-- ClassID of its FIRST year ("2.b 2025/26" and "3.b 2026/27" are one group). The
-- group's latest year is its highest ClassID: "new school year"
-- (SchoolClassNewYear) copies the latest row -- whose class, institution, notes,
-- contacts, classmates and their parents -- into a new row of the same group and
-- archives the old one, which is never touched by it again. So at most ONE row of
-- a group is not archived, the latest; a group is ended (archived) when its latest
-- year is. Past years stay editable, under the same SchoolClassAccess rule. Before
-- DB 42 every class was its own group (ver41_to_ver42: GroupID = ClassID).
CREATE TABLE `SchoolClasses` (
    `ClassID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID`     int(11) UNSIGNED NOT NULL,
    -- DB 42: the group -- the ClassID of its first year; = ClassID for a first year
    -- (SchoolClassSave sets it right after the INSERT). Not a foreign key: deleting
    -- the first year leaves the later years one group, under the same number.
    `GroupID`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedByUserID` int(11) UNSIGNED NOT NULL,
    -- WHOSE CLASS (DB 36): a person in the family's list -- a member, or a child with
    -- no account (most children in a family have none). Key in 122_People.sql.
    -- DB 39: NULL = just a name (ForName), nobody in People ("my wife's high-school
    -- class"); a typed name is never added to People.
    `ForPersonID`     int(11) UNSIGNED NULL DEFAULT NULL,
    -- A COPY of People.UserID of ForPersonID, for SchoolClassAccess ("the child it is
    -- for may change it") and the erase. Written only by SchoolClassSave and
    -- PersonAccountSync. SET NULL: an erase deletes the classes FOR the person
    -- (AdminUserErase), so this only ever goes NULL for a row that is about to go.
    `ForUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    -- DB 39: whose class as typed, when ForPersonID is NULL. With a person it is a copy
    -- of their name from the last save; the class shows People.Name then.
    `ForName`         varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- "3.b", "Ladybirds" (a kindergarten group). Shown as written.
    `ClassName`       varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- The institution: a school, a kindergarten, a club (DB 39: "Ustanova").
    `SchoolName`      varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- "2026/27" -- free text, schools write it differently.
    `SchoolYear`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- The parents' chat group, the school's address, the timetable link.
    `Notes`           varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IsArchived`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClassID`),
    KEY `IDX_SchoolClasses_Household` (`HouseholdID`, `IsArchived`),
    KEY `IDX_SchoolClasses_Group` (`GroupID`, `ClassID`),
    KEY `IDX_SchoolClasses_For` (`ForUserID`),
    KEY `IDX_SchoolClasses_Person` (`ForPersonID`),
    KEY `IDX_SchoolClasses_Creator` (`CreatedByUserID`),
    CONSTRAINT `FK_SchoolClasses_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_SchoolClasses_Creator`
        FOREIGN KEY (`CreatedByUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT `FK_SchoolClasses_For`
        FOREIGN KEY (`ForUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
