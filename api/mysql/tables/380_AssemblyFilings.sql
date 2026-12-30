USE `naTerenu`;

-- WHAT MUST GO TO THE COUNTY OFFICE (the county's office that keeps the register of associations; task 82, PLAN §4.27 step 7), written when the minutes are locked
-- (AssemblyMinutesLock), A LIST TO DO, NEVER SENT BY THE APP:
--   minutes          the regular assembly's minutes (Zakon o udrugama cl. 19(1) podst. 4; the law sets no day: DueOn NULL)
--   statute          an adopted change of the statute: zahtjev za upis promjena, the minutes and the new text (cl. 27(1), (3)),
--                    within 60 days of the decision (cl. 27(4)), DueOn = the session's day + 60
--   representatives  an election of the persons authorised to represent, also a re-election (cl. 27(1)): the request, the
--                    minutes, their ID copies and statements (cl. 27(3)), within 60 days
-- The board marks it done with the day it was handed in (AssemblyFilingDone). The names stay when an account is erased.
CREATE TABLE IF NOT EXISTS `AssemblyFilings` (
    `FilingID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`        int(11) UNSIGNED NOT NULL,
    `Kind`          enum('minutes','statute','representatives') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ItemID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `Article`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DueOn`         date NULL DEFAULT NULL,
    `DoneOn`        date NULL DEFAULT NULL,
    `DoneByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DoneByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`          varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`     datetime NOT NULL,
    PRIMARY KEY (`FilingID`),
    UNIQUE KEY `UK_AssemblyFilings_Kind` (`VoteID`, `Kind`, `ItemID`),
    KEY `IX_AssemblyFilings_DoneBy` (`DoneByUserID`),
    CONSTRAINT `FK_AssemblyFilings_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
