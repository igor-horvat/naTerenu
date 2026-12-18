CREATE TABLE `Languages` (
    `LangID` int(11) UNSIGNED NOT NULL,
    `LangISO` tinytext COLLATE utf8mb4_unicode_ci NOT NULL,
    `LangName` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- 1 = offered (LanguagesGet lists it, an account may choose it). HR and EN (exportDefaultData.sql).
    `Active` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`LangID`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
