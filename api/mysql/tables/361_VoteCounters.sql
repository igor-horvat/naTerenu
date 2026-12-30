USE `naTerenu`;

-- THE NUMBER OF A VOTE, PER CLUB AND YEAR, WITH NO GAPS (task 80; PLAN §4.25 step 5): VoteNumberNext writes this row first INSIDE the
-- call's transaction, so parallel calls wait for each other and a call that rolls back takes its number back (DecisionCounters'
-- pattern). Only goes up; a cancelled vote keeps its number.
CREATE TABLE IF NOT EXISTS `VoteCounters` (
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `Year`        smallint(5) UNSIGNED NOT NULL,
    `LastNumber`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`ClubID`, `Year`),
    CONSTRAINT `FK_VoteCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
