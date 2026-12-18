USE `naTerenu`;

-- The rows of an RNO file between its dry run and its apply (RnoLoads). Written in chunks by
-- AdminRnoStageAdd, compared by AdminRnoLoadDiff, emptied by AdminRnoLoadApply; a staged load
-- nobody applied goes with its rows after a day (the foreign key cascades).
CREATE TABLE IF NOT EXISTS `RnoStaging` (
    `LoadID`      int(11) UNSIGNED NOT NULL,
    `Oib`         char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
    `RnoNumber`   varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Name`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`  varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LegalForm`   varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`LoadID`, `Oib`),
    CONSTRAINT `FK_RnoStaging_RnoLoads`
        FOREIGN KEY (`LoadID`) REFERENCES `RnoLoads` (`LoadID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
