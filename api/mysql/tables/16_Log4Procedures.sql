CREATE TABLE `Log4Procedures` (
    `ID` int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Log` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ID`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
