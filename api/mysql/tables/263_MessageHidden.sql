USE `naTerenu`;

-- "DELETE FOR ME" (task 18; weAndMe's MessageHidden): one row per message a member no longer wants to see. Nobody else's
-- view changes. Holds a UserID: AdminUserErase deletes the person's rows, UserDataExportGet lists them.
CREATE TABLE IF NOT EXISTS `MessageHidden` (
    `MessageID` bigint(20) UNSIGNED NOT NULL,
    `UserID`    int(11) UNSIGNED NOT NULL,
    `HiddenAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MessageID`, `UserID`),
    KEY `IX_MessageHidden_User` (`UserID`),
    CONSTRAINT `FK_MessageHidden_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessageHidden_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
