USE `naTerenu`;

-- Who chose what (task 18; weAndMe's MessagePollVotes): one row per person per option; a vote is replaced as a whole.
-- Holds a UserID: AdminUserErase deletes the person's votes, UserDataExportGet lists them.
CREATE TABLE IF NOT EXISTS `MessagePollVotes` (
    `OptionID` int(11) UNSIGNED NOT NULL,
    `UserID`   int(11) UNSIGNED NOT NULL,
    `PollID`   int(11) UNSIGNED NOT NULL,
    `VotedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`OptionID`, `UserID`),
    KEY `IX_MessagePollVotes_PollUser` (`PollID`, `UserID`),
    KEY `IX_MessagePollVotes_User` (`UserID`),
    CONSTRAINT `FK_MessagePollVotes_Options`
        FOREIGN KEY (`OptionID`) REFERENCES `MessagePollOptions` (`OptionID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessagePollVotes_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
