CREATE TABLE `Themes` (
    `ThemeID` int(11) UNSIGNED NOT NULL,
    `ThemeName` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ThemeID`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
