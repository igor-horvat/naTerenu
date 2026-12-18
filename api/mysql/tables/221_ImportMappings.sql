USE `naTerenu`;

-- THE REMEMBERED COLUMN MAPPING, PER CLUB (PLAN §4.1 step 3, §6 `ImportMapping`; task 09): which
-- field a header of the club's file is. Header is the header as the API normalises it (lower
-- case, no accents, single spaces: "Datum rođenja" -> "datum rodenja"); Field is one of the
-- import's fields (import/importColumns.ts IMPORT_FIELDS) or '' = "this column is not imported".
-- Written at every dry run (ClubImportCheckSave), read at the next upload: the club's next file
-- of the same shape maps itself. No person's data.
CREATE TABLE IF NOT EXISTS `ImportMappings` (
    `ClubID`   int(11) UNSIGNED NOT NULL,
    `Header`   varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Field`    varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`   timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`, `Header`),
    CONSTRAINT `FK_ImportMappings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
