USE `naTerenu`;

-- REACTIONS (thumbs up, heart, laughing face; task 18 -- weAndMe had them as "later"): one per person per message, as WhatsApp; another emoji
-- replaces it, the same one again takes it back (MessageReactionSet). Holds a UserID: erase deletes, export lists.
CREATE TABLE IF NOT EXISTS `MessageReactions` (
    `MessageID` bigint(20) UNSIGNED NOT NULL,
    `UserID`    int(11) UNSIGNED NOT NULL,
    `Emoji`     varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ReactedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MessageID`, `UserID`),
    KEY `IX_MessageReactions_User` (`UserID`),
    CONSTRAINT `FK_MessageReactions_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessageReactions_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
