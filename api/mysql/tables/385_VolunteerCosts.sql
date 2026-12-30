USE `naTerenu`;

-- A VOLUNTEER'S COST PAID BACK (naknada troška; PLAN §4.28 step 7, §4.14, §6 `VolunteerCost`; task 83): THE MONEY IS BLAGAJNA'S --
-- one TreasuryEntries row of the expense type `volunteer` (in cash an isplatnica made by ClubVolunteerCostAdd through
-- TreasuryEntryInsert; by bank the statement's outgoing line typed `volunteer` in Blagajna, then linked by ClubVolunteerCostLink).
-- This row only says whose cost it was and of which kind, as the report groups them (Pravilnik NN 109/2021: prijevoz, smještaj,
-- prehrana, edukacija, ostali troškovi; Zakon o volonterstvu čl. 15(2)'s list). A COST IS NEVER A REWARD (čl. 3(1), 15): no other kind,
-- and the entry carries the bill's number. A storno of the entry in Blagajna takes it out of the report (ClubVolunteerReportGet).
--   Kind   travel | lodging | food | training | other
-- One row per entry; never changed, never deleted (the entry's storno is the undo).
CREATE TABLE IF NOT EXISTS `VolunteerCosts` (
    `CostID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`     int(11) UNSIGNED NOT NULL,
    `ActionID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `EntryID`         int(11) UNSIGNED NOT NULL,
    `Kind`            enum('travel','lodging','food','training','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`CostID`),
    UNIQUE KEY `UK_VolunteerCosts_Entry` (`EntryID`),
    KEY `IX_VolunteerCosts_Volunteer` (`VolunteerID`),
    KEY `IX_VolunteerCosts_Club` (`ClubID`),
    KEY `IX_VolunteerCosts_Added` (`AddedByUserID`),
    CONSTRAINT `FK_VolunteerCosts_Volunteers`
        FOREIGN KEY (`VolunteerID`) REFERENCES `Volunteers` (`VolunteerID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VolunteerCosts_Entries`
        FOREIGN KEY (`EntryID`) REFERENCES `TreasuryEntries` (`EntryID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
