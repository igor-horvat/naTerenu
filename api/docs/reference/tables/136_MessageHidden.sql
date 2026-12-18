USE `weAndMe`;

-- Module `messages` (DB 50). "Delete for me": one row per message a member no longer
-- wants to see. Nobody else's view changes, and the message still counts in the
-- sender's monthly quota (it was sent). "Delete for everyone" is Messages.IsDeleted.
--
-- Holds a UserID: AdminUserErase deletes the person's rows and UserDataExportGet lists
-- them ('messagesHidden'). The CASCADE on Users never fires by itself, because an
-- erased account is anonymised in place, not deleted.
CREATE TABLE `MessageHidden` (
    `MessageID` bigint(20) UNSIGNED NOT NULL,
    `UserID`    int(11) UNSIGNED NOT NULL,
    `HiddenAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MessageID`, `UserID`),
    KEY `IDX_MessageHidden_User` (`UserID`),
    CONSTRAINT `FK_MessageHidden_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessageHidden_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
