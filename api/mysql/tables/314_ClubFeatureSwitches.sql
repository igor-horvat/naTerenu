USE `naTerenu`;

-- WHAT THE PRESIDENT SWITCHED OFF (task 69; PLAN §4.17, §6): Postavke kluba › Moduli. A club is OFFERED a feature when it has an
-- active section of a kind that offers it (clubRules.ts CLUB_FEATURES, ClubFeaturesFill); an offered feature is ON by default,
-- once its task has built it. A row here is the president's choice for one feature (ClubFeatureSet, audited by the API as
-- `club.feature`): Enabled 0 = switched off, 1 = switched on again. No row = on. Who switched is in the audit (AdminActions),
-- not here: the row holds no person.
CREATE TABLE IF NOT EXISTS `ClubFeatureSwitches` (
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `Feature`    varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Enabled`    tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `UpdatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `Feature`),
    CONSTRAINT `FK_ClubFeatureSwitches_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
