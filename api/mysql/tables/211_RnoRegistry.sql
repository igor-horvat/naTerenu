USE `naTerenu`;

-- OUR COPY OF THE RNO REGISTER (Registar neprofitnih organizacija; PLAN §3.1 step 1, §5.3, §6):
-- public data about legal persons, one row per OIB. The club request looks a club up here by
-- its OIB (RnoLookup) and fills in the name, the RNO number, the address and the legal form.
-- Filled only by our admin's upload (RnoLoads; AdminRnoLoadApply). A row that is missing from a
-- newer file is kept and marked 'gone' (the lookup then answers "not found").
-- LegalForm is the register's own text ("Udruga", "Ustanova" ...): the API maps it to the
-- club's legal form (rnoRules.ts, legalFormOfRno), and the asker may correct it.
CREATE TABLE IF NOT EXISTS `RnoRegistry` (
    `Oib`         char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
    `RnoNumber`   varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Name`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Address`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PostalCode`  varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `City`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LegalForm`   varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`      enum('listed','gone') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'listed',
    `LoadID`      int(11) UNSIGNED NOT NULL,           -- the load that last wrote the row
    `LoadedAt`    datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `GoneAt`      datetime NULL DEFAULT NULL,
    PRIMARY KEY (`Oib`),
    KEY `IX_RnoRegistry_Name` (`Name`),
    KEY `IX_RnoRegistry_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
