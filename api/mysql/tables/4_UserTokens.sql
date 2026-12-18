CREATE TABLE `UserTokens` (
    `UserTokenID` int NOT NULL AUTO_INCREMENT,
    `UserID` int UNSIGNED NOT NULL DEFAULT '0',
    `Token` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Purpose` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Activity` TINYINT UNSIGNED NOT NULL DEFAULT '1',
    `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserTokenID`),
    KEY `FK_UserTokens_Users_idx` (`UserID`),
    KEY `UK_UserID_Purpose` (`UserID`, `Purpose`),
    CONSTRAINT `FK_UserTokens_Users` FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
