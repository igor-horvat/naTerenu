USE `naTerenu`;

-- WHAT A CLUB PAID US (task 84, PLAN §4.29), typed by our staff when it is seen on our account. Never edited, never deleted: a wrong one
-- is cancelled with a reason, the last one first (the periods follow each other). The amount is what came; ExpectedCents what was asked.
--   PeriodFrom / PeriodUntil   the days it covers: the next Periods months or years from the first unpaid day
--   AnchorDay                  the day of the month its periods begin on (31 January -> 28 February -> 31 March)
--   InvoiceNo                  the invoice's number in the program that makes them
CREATE TABLE IF NOT EXISTS `SubscriptionPayments` (
    `PaymentID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `PaidOn`            date NOT NULL,
    `AmountCents`       int(11) UNSIGNED NOT NULL,
    `ExpectedCents`     int(11) UNSIGNED NOT NULL,
    `PlanID`            tinyint(3) UNSIGNED NOT NULL,
    `Courts`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Period`            enum('month','year') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Periods`           smallint(5) UNSIGNED NOT NULL,
    `PeriodFrom`        date NOT NULL,
    `PeriodUntil`       date NOT NULL,
    `AnchorDay`         tinyint(3) UNSIGNED NOT NULL,
    `InvoiceNo`         varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`              varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RecordedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `RecordedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledAt`       datetime NULL DEFAULT NULL,
    `CancelledByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`PaymentID`),
    KEY `IX_SubscriptionPayments_Club` (`ClubID`, `CancelledAt`, `PeriodUntil`),
    KEY `IX_SubscriptionPayments_RecordedBy` (`RecordedByUserID`),
    KEY `IX_SubscriptionPayments_CancelledBy` (`CancelledByUserID`),
    CONSTRAINT `FK_SubscriptionPayments_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
