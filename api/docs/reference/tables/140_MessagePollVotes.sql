USE `weAndMe`;

-- Module `messages` (DB 50). Who chose what: one row per person per option. A vote is
-- replaced as a whole (MessagePollVote deletes the person's rows for the poll and adds
-- the new choice), so a single-choice poll never holds two rows for one person.
-- PollID is a copy of the option's, so "this person's votes in this poll" is one key.
--
-- Holds a UserID: AdminUserErase deletes the person's votes (the counts drop by them)
-- and UserDataExportGet lists them ('messagePollVotes').
CREATE TABLE `MessagePollVotes` (
    `OptionID` int(11) UNSIGNED NOT NULL,
    `UserID`   int(11) UNSIGNED NOT NULL,
    `PollID`   int(11) UNSIGNED NOT NULL,
    `VotedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`OptionID`, `UserID`),
    KEY `IDX_MessagePollVotes_PollUser` (`PollID`, `UserID`),
    KEY `IDX_MessagePollVotes_User` (`UserID`),
    CONSTRAINT `FK_MessagePollVotes_Options`
        FOREIGN KEY (`OptionID`) REFERENCES `MessagePollOptions` (`OptionID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessagePollVotes_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
