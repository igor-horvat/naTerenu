USE `naTerenu`;

-- EVERY OPENING OF A KEPT COPY (PLAN §4.9 rule 8 "opened only through a logged request"; task 18): who, which copy, why
-- (the reason is required: 10..500 characters), when. APPEND-ONLY: written ONLY by ClubChatKeptOpen, never updated or
-- deleted (an erase clears UserID; the name stays). KeptID / MessageID are plain numbers on purpose -- the log outlives the
-- copy it names (ChatKeptPurge deletes the copy after 90 days, the log stays). The president reads the log of the club
-- (who opened what, never the text); the safeguarding contact their own.
CREATE TABLE IF NOT EXISTS `MessageKeptOpens` (
    `OpenID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `KeptID`          int(11) UNSIGNED NOT NULL,
    `MessageID`       bigint(20) UNSIGNED NOT NULL,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `ConversationID`  int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `UserName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Reason`          varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
    `OpenedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`OpenID`),
    KEY `IX_MessageKeptOpens_Club` (`ClubID`, `OpenedAt`),
    KEY `IX_MessageKeptOpens_User` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
