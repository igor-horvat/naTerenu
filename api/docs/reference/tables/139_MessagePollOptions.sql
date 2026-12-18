USE `weAndMe`;

-- Module `messages` (DB 50). A poll's 2 to 10 answers, in the order they were typed.
-- Fixed once the poll is made: a changed option would change what people voted for.
CREATE TABLE `MessagePollOptions` (
    `OptionID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`    int(11) UNSIGNED NOT NULL,
    `SortOrder` tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Text`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
    PRIMARY KEY (`OptionID`),
    KEY `IDX_MessagePollOptions_Poll` (`PollID`, `SortOrder`),
    CONSTRAINT `FK_MessagePollOptions_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `MessagePolls` (`PollID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
