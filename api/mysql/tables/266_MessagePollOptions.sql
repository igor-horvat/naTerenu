USE `naTerenu`;

-- A poll's 2 to 10 answers, in the order typed (task 18). Text is ENCRYPTED like the question (context
-- 'chat:<ConversationID>'): the API checks that they differ before it encrypts them. Fixed once the poll is made.
CREATE TABLE IF NOT EXISTS `MessagePollOptions` (
    `OptionID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`    int(11) UNSIGNED NOT NULL,
    `SortOrder` tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Text`      varchar(700) COLLATE utf8mb4_unicode_ci NOT NULL,
    PRIMARY KEY (`OptionID`),
    KEY `IX_MessagePollOptions_Poll` (`PollID`, `SortOrder`),
    CONSTRAINT `FK_MessagePollOptions_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `MessagePolls` (`PollID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
