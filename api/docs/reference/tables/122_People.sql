USE `weAndMe`;

-- DB 36: every person the family knows, in ONE place. Before this, a birthday, a
-- Secret Santa guest, a child's class, a classmate and their parents, a teacher and
-- whoever takes a medication each typed the same human in again, and nothing
-- connected the copies. Now each of those points here (PersonID). Since DB 39 a
-- classmate, their parents and whose class it is are only a name unless the family
-- links them to somebody here (120_SchoolClassmates.sql).
--
-- Keyed HouseholdID like everything shared. A member of the family has a row too
-- (UserID), made by `PersonEnsureMember` when they join, so "Mum" in Secret Santa and
-- "Mum" in Birthdays are the same row.
--
-- THIS IS MOSTLY OTHER PEOPLE'S DATA, typed in by the family: grandparents, friends,
-- classmates and their parents, teachers. It is shown only to the family and NEVER
-- matched against Users -- a person becomes an account only through PersonEnsureMember.
CREATE TABLE `People` (
    `PersonID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID`     int(11) UNSIGNED NOT NULL,
    -- The member account this person is. NULL for everyone without one. One row per
    -- member per family (UK); SET NULL when the account goes (AdminUserErase unlinks
    -- first, and the family keeps the name, as it kept a birthday before DB 36).
    --
    -- Copies of this column live beside a PersonID in SantaParticipants.UserID,
    -- SchoolClasses.ForUserID and Medications.ForUserID, so the secret and privacy
    -- rules there read one column. `PersonAccountSync` is the only writer of the copies.
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    -- For a member: the family's name for them (DisplayName, else Name Surname), kept so
    -- by PersonMemberNameSync. For anybody else: as typed.
    `Name`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- The People screen's filter. One per person: a classmate's mum is 'school' even
    -- though she is also somebody's friend.
    `Circle`          enum('family','friends','school','work','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'family',
    -- Free text, shown as written: 'sister', 'Ana from work'. Was Birthdays.RelationType.
    `RelationLabel`   varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- NULL = not known. Otherwise the Birthdays rule: an unknown YEAR is stored as 1900
    -- with YearKnown = 0. A person with a BirthDate has exactly one live Birthdays row
    -- (PersonSave keeps the two in step) -- the birthday IS this column.
    `BirthDate`       date NULL DEFAULT NULL,
    `YearKnown`       tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Phone`           varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Email`           varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- Allergies, the address, "best friend", the best time to call.
    `Notes`           varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- An S3 key ('people/...', or 'birthdays/...' from before DB 36), streamed only
    -- through the API. Listed in S3ReferencedKeysGet.
    `PhotoUrl`        varchar(500) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `CreatedByUserID` int(11) UNSIGNED NOT NULL,
    -- Soft delete, like Birthdays: an exchange that was revealed still shows who took part.
    `IsDeleted`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PersonID`),
    UNIQUE KEY `UK_People_Member` (`HouseholdID`, `UserID`),
    KEY `IDX_People_Household` (`HouseholdID`, `IsDeleted`, `Name`),
    KEY `IDX_People_User` (`UserID`),
    -- "Whose birthday is in the next N days" -- the reminder sweep, every household.
    KEY `IDX_People_BirthDate` (`BirthDate`),
    KEY `IDX_People_Creator` (`CreatedByUserID`),
    CONSTRAINT `FK_People_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_People_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_People_Creator`
        FOREIGN KEY (`CreatedByUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The keys that point HERE from older tables live in this file, not in theirs, because
-- createTablesInDB.sh runs the files in number order and People did not exist yet at
-- 55, 112, 116, 118-120 (the 78_Calendars precedent).
--
-- CASCADE everywhere, for the Calendars reason: deleting a household cascades to People
-- and to each of these tables in an order InnoDB does not promise, and a NO ACTION key
-- would fail that delete whenever People went first. People are otherwise only ever
-- soft-deleted (PersonDelete), so nothing else ever fires these cascades.
ALTER TABLE `Birthdays`
    ADD CONSTRAINT `FK_Birthdays_People`
        FOREIGN KEY (`PersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE `Medications`
    ADD CONSTRAINT `FK_Medications_People`
        FOREIGN KEY (`ForPersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE `SantaParticipants`
    ADD CONSTRAINT `FK_SantaParticipants_People`
        FOREIGN KEY (`PersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE `SchoolClasses`
    ADD CONSTRAINT `FK_SchoolClasses_People`
        FOREIGN KEY (`ForPersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE `SchoolContacts`
    ADD CONSTRAINT `FK_SchoolContacts_People`
        FOREIGN KEY (`PersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE `SchoolClassmates`
    ADD CONSTRAINT `FK_SchoolClassmates_People`
        FOREIGN KEY (`PersonID`) REFERENCES `People` (`PersonID`)
        ON DELETE CASCADE ON UPDATE NO ACTION;
