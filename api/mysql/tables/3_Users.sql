USE `naTerenu`;

CREATE TABLE `Users` (
    `UserID` int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `Email` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- E.164 (+385...), asked at sign-up and changeable on the profile; normalised and
    -- checked by the API (common/validation/phone.ts). NOT VERIFIED (no SMS yet) and
    -- therefore NOT UNIQUE and never a login: anybody can type anybody's number, and
    -- a unique key would let them lock the real owner out of signing up.
    `Phone` varchar(20) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Surname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Password` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Salt` varchar(25) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PassUuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- When the account was made, as the profile shows it (UserSignUp sets it).
    `FirstDate` datetime NOT NULL DEFAULT '1970-01-01 00:00:00',
    -- When the row was created, whoever created it (sign-up, an accepted invitation, the
    -- seed): the console's dashboard counts sign-ups by it. Never written by hand.
    `CreatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `LastDate` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `Activity` tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `RetryNr` tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Role` tinyint(3) UNSIGNED NOT NULL DEFAULT '255',
    `ExpireDate` datetime NOT NULL DEFAULT '1970-01-01 00:00:00',
    `ThemeID` int(11) UNSIGNED NOT NULL DEFAULT '0',
    -- 5 = Croatian, naTerenu's default; 1 = English. The apps' numbering (Languages).
    `LangID` int(11) UNSIGNED NOT NULL DEFAULT '5',
    -- IANA name. Anything that turns a time into the user's own day or hour needs it
    -- (a reminder's FireAt is computed from it, in UTC). naTerenu is for Croatia first,
    -- so a new account is Europe/Zagreb until the client says otherwise.
    `Timezone`          varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Europe/Zagreb',
    `ManagedBy_UserID` int(11) UNSIGNED DEFAULT NULL,
    `Perm` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ProfilePicture` varchar(500) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    -- Set by AdminUserErase (ver13_to_ver14, busLine's design): the row is then an
    -- anonymised TOMBSTONE -- it is not deleted, because rows that outlive the person
    -- (AdminActions, an invite's InvitedBy, a club role's GivenBy) point at it. Activity is 0 forever on such a
    -- row, so anything that reads Activity = 0 as "not verified yet" must also test
    -- DeletedAt IS NULL.
    `DeletedAt` datetime NULL DEFAULT NULL,
    PRIMARY KEY (`UserID`),
    UNIQUE KEY `UK_Email_idx` (`Email`),
    KEY `IDX_Users_CreatedAt` (`CreatedAt`),
    KEY `IDX_Users_Phone` (`Phone`),
    KEY `FK_Users_Themes_idx` (`ThemeID`),
    KEY `FK_Users_Users_idx` (`ManagedBy_UserID`),
    CONSTRAINT `FK_Users_Themes` FOREIGN KEY (`ThemeID`) REFERENCES `Themes` (`ThemeID`) ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT `FK_Users_Users` FOREIGN KEY (`ManagedBy_UserID`) REFERENCES `Users` (`UserID`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
