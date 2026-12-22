USE `naTerenu`;

-- THE SPORTS A COURT SERVES (task 70; PLAN §4.18, §6 `Place` of kind court): one row per (court, section of the club) -- a
-- court of a club with Tenis and Padel sections may serve one or both. Written by ClubCourtSave (the president or the
-- secretary, in the console's Tereni). Read where a court is shown. No person.
CREATE TABLE IF NOT EXISTS `CourtSections` (
    `PlaceID`    int(11) UNSIGNED NOT NULL,
    `SectionID`  int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`PlaceID`, `SectionID`),
    KEY `IX_CourtSections_Section` (`SectionID`),
    CONSTRAINT `FK_CourtSections_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_CourtSections_Sections`
        FOREIGN KEY (`SectionID`) REFERENCES `Sections` (`SectionID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
