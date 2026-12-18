CREATE TABLE `UserDevices` (
    `UserDeviceID` int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserID` int(11) UNSIGNED NOT NULL DEFAULT '0',
    `DeviceID` char(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Logins` mediumint UNSIGNED NOT NULL DEFAULT '0',
    `DeviceInfo` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    -- What signed in last from this device (DB 23, BUILD-STEPS 13.8): the version the
    -- client sent at login, and its NORMALISED name ('app' | 'srv' | 'web'). NULL from
    -- a build that sends none -- never overwritten by a later NULL.
    `AppVersion` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
    `AppName` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
    `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateUP` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserDeviceID`),
    UNIQUE KEY `UK_UserDevices_UserID_DeviceID` (`UserID`, `DeviceID`),
    KEY `FK_UserDevices_Users_idx` (`UserID`),
    CONSTRAINT `FK_UserDevices_Users` FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
