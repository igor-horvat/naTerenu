CREATE TABLE `VersionDB` (
    `ID` int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Version` int(11) unsigned NOT NULL DEFAULT '0',
    `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ID`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
