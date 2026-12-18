USE `naTerenu`;

-- One upload of the RNO register's public CSV (PLAN §3.1 step 1, §5.3; RESEARCH §4.2): the
-- Ministry of Finance's file from banovac.mfin.hr/rnoprt, uploaded BY HAND by our admin in the
-- console ("RNO registar"). No job fetches it (PLAN §9 question 18, outside step 6).
-- A load is STAGED first (the dry run: RnoStaging holds its rows, the counts are worked out
-- here) and APPLIED by a second call with its Token. A staged load nobody applied is dropped
-- after a day (AdminRnoLoadStart). The newest applied row is "the date of the last load".
CREATE TABLE IF NOT EXISTS `RnoLoads` (
    `LoadID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    -- What the console sends back to apply: a UUID the API makes. Never a file path.
    `Token`           char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`          enum('staged','applied') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'staged',
    `FileName`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RowsTotal`       int(11) UNSIGNED NOT NULL DEFAULT '0',   -- good rows in the file
    `RowsBad`         int(11) UNSIGNED NOT NULL DEFAULT '0',   -- no OIB, a wrong checksum, no name, a repeated OIB
    `RowsNew`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsChanged`     int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsGone`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `RowsSame`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `LoadedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,      -- our admin
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `AppliedAt`       datetime NULL DEFAULT NULL,
    PRIMARY KEY (`LoadID`),
    UNIQUE KEY `UK_RnoLoads_Token` (`Token`),
    KEY `IX_RnoLoads_Applied` (`Status`, `AppliedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
