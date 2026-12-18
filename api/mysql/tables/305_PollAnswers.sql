USE `naTerenu`;

-- WHO CHOSE WHAT -- A NAMED POLL ONLY (task 24; PLAN §6 `PollAnswer`): one row per (account, option chosen); the author and the
-- president / secretary read the names (never a contact). AN ANONYMOUS POLL NEVER WRITES HERE (PollAnswerSet; glas.spec.ts and
-- glas.db.spec.ts hold it to that): no column anywhere links an account to an option of an anonymous poll. Never changed (an
-- answer is final); an erase clears UserID and Name and keeps the row (the tally stays).
CREATE TABLE IF NOT EXISTS `PollAnswers` (
    `AnswerID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`     int(11) UNSIGNED NOT NULL,
    `OptionID`   int(11) UNSIGNED NOT NULL,
    `UserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`AnswerID`),
    UNIQUE KEY `UK_PollAnswers_One` (`PollID`, `UserID`, `OptionID`),
    KEY `IX_PollAnswers_User` (`UserID`),
    KEY `IX_PollAnswers_Option` (`OptionID`),
    CONSTRAINT `FK_PollAnswers_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_PollAnswers_Options`
        FOREIGN KEY (`OptionID`) REFERENCES `PollOptions` (`OptionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
