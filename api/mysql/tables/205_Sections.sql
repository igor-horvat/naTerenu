USE `naTerenu`;

-- One sport inside a club (PLAN §1.7, §6): nogomet, futsal. A one-sport club has one.
-- SportID (task 69) is the sport of the list (199_Sports.sql): what it is, its kind -- and so what the club is offered
-- (ClubFeaturesFill) -- and its default medical interval. Sport is the NAME SHOWN: the sport's Croatian name (Sports.NameHr,
-- kept in step by ClubSectionSave and AdminSportSave), or, for a sport of kind 'other' (Ostalo), the name the club typed.
-- The reader's language comes from the sport (NameHr / NameEn) where the kind is not 'other'.
-- MedicalMonths is the section's medical interval: how long a medical certificate holds (prefilled from the sport, 12 or 24,
-- and the club may set it shorter; PLAN §4.11). Kept by the president or the secretary (ClubSectionSave, task 07); groups
-- are task 08. ONE SECTION PER SPORT AND CLUB (117028): a list sport once (Sport is its name, UK_Sections_Sport), Ostalo once
-- per typed name.
CREATE TABLE IF NOT EXISTS `Sections` (
    `SectionID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`         int(11) UNSIGNED NOT NULL,
    `SportID`        int(11) UNSIGNED NOT NULL,
    `Sport`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `MedicalMonths`  tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    `Active`         tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`SectionID`),
    UNIQUE KEY `UK_Sections_Sport` (`ClubID`, `Sport`),
    KEY `IX_Sections_SportID` (`SportID`, `Active`),
    CONSTRAINT `FK_Sections_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Sections_Sports`
        FOREIGN KEY (`SportID`) REFERENCES `Sports` (`SportID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
