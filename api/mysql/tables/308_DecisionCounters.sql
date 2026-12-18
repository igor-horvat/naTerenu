USE `naTerenu`;

-- THE DECISIONS' COUNTER (PLAN §4.15 step 2 "the next number of the year, with no gaps", §6 `DecisionCounter`; task 24): one row
-- per club and year, LastNumber only goes up. DecisionNumberNext writes it FIRST inside the entering transaction (CashNumberNext's
-- pattern): the row's lock is held until the decision is committed -- two parallel entries wait for each other and get
-- consecutive numbers; one that rolls back takes its number back.
CREATE TABLE IF NOT EXISTS `DecisionCounters` (
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `Year`        smallint(5) UNSIGNED NOT NULL,
    `LastNumber`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`ClubID`, `Year`),
    CONSTRAINT `FK_DecisionCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
