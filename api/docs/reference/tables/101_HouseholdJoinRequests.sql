USE `weAndMe`;

-- "Join with a code" (DB 23, the Phase A leftover). The family's InviteCode is shown to
-- every member and gets said out loud, so knowing it must NOT be enough to walk in:
-- a code ASKS, and an adult of that family approves or declines (alert type
-- household_join_request). An approval re-checks the owner's MaxMembers.
CREATE TABLE IF NOT EXISTS `HouseholdJoinRequests` (
    `JoinRequestID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID`     int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NOT NULL,
    `Status`          enum('pending','approved','declined') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `DecidedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedAt`       datetime NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`JoinRequestID`),
    -- One request per person per family; asking again re-opens it.
    UNIQUE KEY `UK_HouseholdJoinRequests_Once` (`HouseholdID`, `UserID`),
    KEY `IX_HouseholdJoinRequests_Pending` (`HouseholdID`, `Status`),
    CONSTRAINT `FK_HouseholdJoinRequests_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_HouseholdJoinRequests_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
