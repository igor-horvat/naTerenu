USE `naTerenu`;

-- OUR PRICE LIST, from which day (task 84, PLAN §4.29): PRICES ARE DATA. One row = the whole list from ValidFrom on; a period costs what
-- was in force on its FIRST day, so a changed price counts from the next period. Our staff add a row in the console (behind the
-- step-up; tomorrow at the earliest); a day that has come is never edited.
--   Tier1Max / Tier2Max   the last member of the first and the second step: "to 100", "to 250", above
--   Tier1..3Cents         Uprava, a month
--   CourtCents            Tereni, a month for each court
--   YearMonths            how many months a year costs
-- The seeded row is a PROPOSAL (PLAN §9 question 4), not the owner's decision; no club sees a price until our staff put it on a plan.
CREATE TABLE IF NOT EXISTS `SubscriptionPrices` (
    `ValidFrom`   date NOT NULL,
    `Tier1Max`    smallint(5) UNSIGNED NOT NULL,
    `Tier1Cents`  int(11) UNSIGNED NOT NULL,
    `Tier2Max`    smallint(5) UNSIGNED NOT NULL,
    `Tier2Cents`  int(11) UNSIGNED NOT NULL,
    `Tier3Cents`  int(11) UNSIGNED NOT NULL,
    `CourtCents`  int(11) UNSIGNED NOT NULL,
    `YearMonths`  tinyint(3) UNSIGNED NOT NULL DEFAULT '10',
    `SetAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `SetByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ValidFrom`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `SubscriptionPrices` (`ValidFrom`, `Tier1Max`, `Tier1Cents`, `Tier2Max`, `Tier2Cents`, `Tier3Cents`, `CourtCents`, `YearMonths`)
    VALUES ('2026-01-01', 100, 1900, 250, 2900, 4900, 1000, 10);
