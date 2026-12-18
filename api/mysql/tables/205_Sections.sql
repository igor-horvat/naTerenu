USE `naTerenu`;

-- One sport inside a club (PLAN §1.7, §6): nogomet, futsal. A one-sport club has one.
-- MedicalMonths is the sport's medical class: how long a medical certificate holds (12 or 24
-- months, or shorter; PLAN §4.11). Kept by the president or the secretary (ClubSectionSave, task 07); groups are task 08.
CREATE TABLE IF NOT EXISTS `Sections` (
    `SectionID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`         int(11) UNSIGNED NOT NULL,
    `Sport`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `MedicalMonths`  tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    `Active`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SectionID`),
    UNIQUE KEY `UK_Sections_Sport` (`ClubID`, `Sport`),
    CONSTRAINT `FK_Sections_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
