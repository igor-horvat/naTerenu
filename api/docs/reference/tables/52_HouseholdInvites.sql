USE `weAndMe`;

-- Pending invitations. The token is e-mailed as a weAndMeWeb link
-- (https://weandme.staronaut.app/invite/<Token>) and read there unauthenticated, exactly
-- as /verifyemail/<uuid> already works — which is why Token is a UUID and not the
-- household's short InviteCode.
--
-- `Email` is stored even though the invitee may not have an account yet: they sign up,
-- and the accept call matches on the token, not on the address.
CREATE TABLE `HouseholdInvites` (
    `InviteID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID`  int(11) UNSIGNED NOT NULL,
    `Email`        varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Token`        char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Role`         tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `Status`       enum('pending','accepted','revoked','expired') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `InvitedBy`    int(11) UNSIGNED NOT NULL,
    `AcceptedBy`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ExpiresAt`    datetime NOT NULL,
    `DateLC`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`InviteID`),
    UNIQUE KEY `UK_HouseholdInvites_Token` (`Token`),
    KEY `IDX_HouseholdInvites_Household` (`HouseholdID`, `Status`),
    CONSTRAINT `FK_HouseholdInvites_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_HouseholdInvites_Users`
        FOREIGN KEY (`InvitedBy`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
