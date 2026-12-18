CREATE TABLE `VersionAPP` (
  `ID` int unsigned NOT NULL AUTO_INCREMENT,
  `Version` varchar(25) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `ExpireDate` datetime DEFAULT NULL,
  `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
