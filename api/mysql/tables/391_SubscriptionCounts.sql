USE `naTerenu`;

-- HOW MANY MEMBERS AND COURTS A PERIOD IS CHARGED FOR (task 84, PLAN §4.29): taken on the period's FIRST day and KEPT, so an amount does
-- not move with every sign-up. Written by SubscriptionCountsKeep only (the daily step; a recorded payment). A period paid before it
-- begins keeps the count of the day it was paid (CountedOn). Numbers only: nobody is named.
CREATE TABLE IF NOT EXISTS `SubscriptionCounts` (
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `PeriodFrom` date NOT NULL,
    `Members`    int(11) UNSIGNED NOT NULL,
    `CourtCount` smallint(5) UNSIGNED NOT NULL,
    `CountedOn`  date NOT NULL,
    PRIMARY KEY (`ClubID`, `PeriodFrom`),
    CONSTRAINT `FK_SubscriptionCounts_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
