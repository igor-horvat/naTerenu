CREATE TABLE `UserLogins` (
    `UserLoginID` int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserDeviceID` int(11) UNSIGNED NOT NULL DEFAULT '0',
    -- The version that signed in THIS time (DB 23): the device row keeps only the last.
    `AppVersion` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
    `AppName` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
    `DateLC` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserLoginID`),
    KEY `FK_UserLogins_UserDevices_idx` (`UserDeviceID`),
    CONSTRAINT `FK_UserLogins_UserDevices` FOREIGN KEY (`UserDeviceID`) REFERENCES `UserDevices` (`UserDeviceID`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
