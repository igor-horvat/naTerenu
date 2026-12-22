USE `naTerenu`;

-- A CHALLENGE ON A LADDER (task 73; PLAN §4.20 step 3, §6 `Challenge`): a player challenges one up to the ladder's RangeUp places
-- above (LadderChallengeCreate). `Status`: 'open' (waiting for the answer until `AnswerBy`, Zagreb's day, inclusive), 'accepted'
-- (Prihvaćam with up to three proposed times `Time1-3Local`; the challenger picks one, `PickedTime`; played by `PlayBy`), then
-- 'played' (a result confirmed: `ResultID`, `Outcome`), or closed without a match: 'declined' (Odbijam), 'expired' (no answer by
-- AnswerBy), 'lapsed' (not played by PlayBy), 'withdrawn' (the challenger, while open), 'void' (the board's decision, or an erase).
-- An expired or declined challenge counts as the ladder's `Unanswered` rule ('loss': Outcome 'challenger' and the move). `Live`
-- is 1 while open or accepted: a player is in at most ONE live challenge (checked under the ladder's row lock). THE DEADLINES RUN
-- BY THEMSELVES: the daily step 'ladder' (LadderDeadlinesRun, idempotent: `AnswerRemindedAt`, `PlayRemindedAt` and the statuses).
-- `BookingID` is the court booked from it (task 70's booking, both players in it). A CHALLENGE HAS NO CHAT: the times and the answers
-- are these fields, so no conversation is ever made by one (PLAN §4.9 rule 1). The positions at the time are kept.
CREATE TABLE IF NOT EXISTS `LadderChallenges` (
    `ChallengeID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LadderID`           int(11) UNSIGNED NOT NULL,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `ChallengerID`       int(11) UNSIGNED NOT NULL,
    `ChallengedID`       int(11) UNSIGNED NOT NULL,
    `ChallengerPos`      smallint(5) UNSIGNED NOT NULL,
    `ChallengedPos`      smallint(5) UNSIGNED NOT NULL,
    `Status`             enum('open','accepted','declined','expired','played','lapsed','withdrawn','void') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `Live`               tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Outcome`            enum('','challenger','challenged') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Moved`              tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `AnswerBy`           date NOT NULL,
    `PlayBy`             date NULL DEFAULT NULL,
    `Time1Local`         datetime NULL DEFAULT NULL,
    `Time2Local`         datetime NULL DEFAULT NULL,
    `Time3Local`         datetime NULL DEFAULT NULL,
    `PickedTime`         tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `BookingID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `ResultID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `AnsweredAt`         datetime NULL DEFAULT NULL,
    `AnsweredByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AnsweredByName`     varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ClosedAt`           datetime NULL DEFAULT NULL,
    `AnswerRemindedAt`   datetime NULL DEFAULT NULL,
    `PlayRemindedAt`     datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ChallengeID`),
    KEY `IX_LadderChallenges_Ladder` (`LadderID`, `Live`, `Status`),
    KEY `IX_LadderChallenges_Club` (`ClubID`, `Status`),
    KEY `IX_LadderChallenges_Challenger` (`ChallengerID`, `Live`),
    KEY `IX_LadderChallenges_Challenged` (`ChallengedID`, `Live`),
    KEY `IX_LadderChallenges_Booking` (`BookingID`),
    KEY `IX_LadderChallenges_Result` (`ResultID`),
    KEY `IX_LadderChallenges_Created` (`CreatedByUserID`),
    KEY `IX_LadderChallenges_Answered` (`AnsweredByUserID`),
    CONSTRAINT `FK_LadderChallenges_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Challenger`
        FOREIGN KEY (`ChallengerID`) REFERENCES `LadderPlayers` (`LadderPlayerID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Challenged`
        FOREIGN KEY (`ChallengedID`) REFERENCES `LadderPlayers` (`LadderPlayerID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Bookings`
        FOREIGN KEY (`BookingID`) REFERENCES `Bookings` (`BookingID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Results`
        FOREIGN KEY (`ResultID`) REFERENCES `MatchResults` (`ResultID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
