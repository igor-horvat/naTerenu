USE `naTerenu`;

-- A CLUB'S SUBSCRIPTION (task 84, PLAN §4.29): a record our staff keep by hand. NOTHING IS CHARGED AND NO INVOICE IS ISSUED HERE (the
-- invoices are made in another program). One row per club, made when it goes active (SubscriptionStart: the free days) or by our staff.
-- The plan itself is Clubs.PlanID (1 free, 2 uprava).
--   Courts       1 = the add-on Tereni
--   Pilot        1 = free for its first year under the pilot agreement: always with an end (FreeUntil)
--   FreeUntil    the last free day. Never before the day charging starts (AppConfig subscription_starts_on; the view ClubCover)
--   Period       month | year: how the club pays from its next period on
--   AgreedCents  the club's own monthly amount for everything it has, whatever its members and courts: it stays when the price list
--                changes. NULL = the price list (SubscriptionPrices)
--   Note         ours: the club never sees it
-- PAID UNTIL IS NOT HERE: it is the last day of the recorded payments (SubscriptionPayments), so the two can never disagree.
-- A club with no row (in setup) has not begun: everything is open to it. Staff columns only: no person of a club is here.
CREATE TABLE IF NOT EXISTS `ClubSubscriptions` (
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `Courts`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Pilot`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `FreeUntil`       date NULL DEFAULT NULL,
    `Period`          enum('month','year') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'month',
    `AgreedCents`     int(11) UNSIGNED NULL DEFAULT NULL,
    `Note`            varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt`       datetime NULL DEFAULT NULL,
    `UpdatedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ClubID`),
    KEY `IX_ClubSubscriptions_UpdatedBy` (`UpdatedByUserID`),
    CONSTRAINT `FK_ClubSubscriptions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
