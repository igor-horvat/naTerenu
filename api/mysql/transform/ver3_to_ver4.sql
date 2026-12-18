-- naTerenu DB v3 -> v4  THE IMPORT OF MEMBERS FROM EXCEL AND CSV (task 09; PLAN §4.1 step 3, §5.4, §6)
--
-- Adds: ImportBatches (one upload of a club's members file: the import log, with the kept file's
--       key), ImportMappings (the remembered column mapping per club).
-- S3 prefix: imports/<ClubID>/<uuid>.<xlsx|csv> (ImportBatches.FileS3Key; in S3ReferencedKeysGet
--       and SWEPT_PREFIXES; the daily step import-files-prune clears old keys).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver3_to_ver4.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice.


-- ONE UPLOAD OF A CLUB'S MEMBERS FILE (PLAN §4.1 step 3, §5.4, §6 `ImportBatch`; task 09): the
-- secretary's or the president's Excel / CSV, from the upload to "applied". It is THE IMPORT LOG:
-- the counts, who and when, and the rows that were refused.
--   uploaded   the file is parsed and kept; the columns are being mapped
--   checked    a dry run was made: Mapping, the counts and the Fingerprint of its result are here
--   applied    the rows went in, in one transaction (ClubImportApply)
--   abandoned  never applied: the daily step drops it after 7 days (ImportFilesPrune)
-- THE FILE is kept privately (FileS3Key: imports/<ClubID>/<uuid>.<xlsx|csv>; the disk locally) so
-- that "apply" reads the same bytes the dry run did and the refused rows can be downloaded with
-- their cells. It holds every member's data, OIBs included, so it does not stay: ImportFilesPrune
-- clears the key 90 days after the import (7 days when it was never applied) and the S3 sweep then
-- deletes the object. Refused keeps ONLY row numbers and reason keys ([{ r, s, e }]): never a cell.
-- Fingerprint: the SHA-256 of the dry run's result; "apply" runs the check again and is refused
-- (117528) when the members changed in between.
CREATE TABLE IF NOT EXISTS `ImportBatches` (
    `BatchID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `Status`            enum('uploaded','checked','applied','abandoned') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'uploaded',
    `FileName`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FileS3Key`         varchar(200) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Format`            enum('xlsx','csv') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'xlsx',
    `Encoding`          varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RowsTotal`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    -- A field per column of the file, as confirmed: ["Name", "", "Oib", ...] ('' = not imported).
    `Mapping`           json NULL DEFAULT NULL,
    `RowsNew`           int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsChanged`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsDuplicate`     int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsWrong`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsSkipped`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsWarning`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Refused`           json NULL DEFAULT NULL,
    `Fingerprint`       char(64) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    -- Who uploaded it, then who applied it. ByName stays when the account is erased (the club's record).
    `ByUserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`            varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CheckedAt`         datetime NULL DEFAULT NULL,
    `AppliedAt`         datetime NULL DEFAULT NULL,
    `DateLC`            timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BatchID`),
    KEY `IX_ImportBatches_Club` (`ClubID`, `Status`, `BatchID`),
    KEY `IX_ImportBatches_By` (`ByUserID`),
    CONSTRAINT `FK_ImportBatches_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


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

INSERT INTO `VersionDB` (`Version`) SELECT 4 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 4);
