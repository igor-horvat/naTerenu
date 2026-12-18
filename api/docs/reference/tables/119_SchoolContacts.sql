USE `weAndMe`;

-- The grown-ups of a class (DB 32): the class teacher, subject teachers, the
-- kindergarten teacher, the pedagogue, the school office -- and anybody else worth a
-- number in an emergency ("Grandma picks up on Tuesdays").
--
-- IsEmergency = 1 pins the number to the top of the class, where it can be dialled
-- in one tap. Since DB 36 the grown-up is a person in the family's list (People,
-- Circle 'school'): their name, phone and e-mail live there -- free text as the
-- school wrote them; the app strips everything but digits and '+' when it dials --
-- and this row says what they are to THIS class.
CREATE TABLE `SchoolContacts` (
    `ContactID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClassID`     int(11) UNSIGNED NOT NULL,
    -- Denormalised from SchoolClasses, for the erase and the export.
    `HouseholdID` int(11) UNSIGNED NOT NULL,
    `Role`        enum('class_teacher','teacher','educator','after_school','pedagogue','psychologist','principal','office','nurse','other')
                  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    -- Who (DB 36). Key in 122_People.sql.
    `PersonID`    int(11) UNSIGNED NOT NULL,
    -- A teacher's subject ("Maths"), or what an 'other' is ("Ambulance").
    `Label`       varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IsEmergency` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ContactID`),
    KEY `IDX_SchoolContacts_Class` (`ClassID`),
    KEY `IDX_SchoolContacts_Household` (`HouseholdID`),
    KEY `IDX_SchoolContacts_Person` (`PersonID`),
    CONSTRAINT `FK_SchoolContacts_Classes`
        FOREIGN KEY (`ClassID`) REFERENCES `SchoolClasses` (`ClassID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_SchoolContacts_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
