USE `naTerenu`;
CREATE TABLE IF NOT EXISTS `UserDeviceTokens` (
    `UserDeviceTokenID` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserID`            INT UNSIGNED NOT NULL,
    `PushToken`         VARCHAR(255) NOT NULL,
    `Platform`          ENUM('ios','android','web') NOT NULL,
    `DeviceID`          VARCHAR(100) DEFAULT NULL,
    `AppVersion`        VARCHAR(50) DEFAULT NULL,
    `LastSeenLC`        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserDeviceTokenID`),
    UNIQUE KEY `uniq_token` (`PushToken`),
    KEY `idx_user` (`UserID`),
    KEY `idx_user_device` (`UserID`, `DeviceID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
