USE `naTerenu`;

-- A poll's options (task 24; PLAN §6 `PollOption`): 2..10, in the asker's order. Votes = THE TALLY: every answer adds 1 to each
-- option it chose (PollAnswerSet, the one writer), named or anonymous alike -- so the results never need a link from an account
-- to an option, and an erased account's answer still counts.
CREATE TABLE IF NOT EXISTS `PollOptions` (
    `OptionID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`     int(11) UNSIGNED NOT NULL,
    `Sort`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Label`      varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Votes`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`OptionID`),
    KEY `IX_PollOptions_Poll` (`PollID`, `Sort`),
    CONSTRAINT `FK_PollOptions_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
