USE `naTerenu`;

-- HOW A CLUB BILLS ITS COURTS (task 71; PLAN §4.18 steps 12-15): one row per club, written by ClubCourtPriceSettingsSave (the
-- president or the treasurer, the console's Tereni › Cijene). NO ROW = THE DEFAULTS (CourtPriceSettingsRead;
-- courtPriceRules.ts DEFAULT_PRICE_SETTINGS is the twin):
--   Billing           'booking'  a charge per booking, issued with the booking (BookingCreate), due in DueDays (the default)
--                     'monthly'  the month's bookings of a member summed into ONE charge by the charge run (the daily step
--                                'charge-run' from the club's day, or the treasurer's "Obračunajte"): "Tereni, studeni 2026: 6 h"
--   DueDays           a court charge is due this many days after it is issued (8)
--   LateCancel        a booking the STAFF cancel inside the cancel window (CourtRules.CancelHours): 'none' no charge, 'half' half
--                     the price, 'all' the whole price (the default); the staff may waive it, and a booking cancelled for the club's
--                     own event never pays. Cancelled in time, nothing is owed.
--   NoShowCents       the fee a no-show marked by the staff adds, as its own charge (0 = none; the price itself stays)
--   StopOverdueCents  NO NEW BOOKING by a member (staff are not held) while that member's OVERDUE charges are above this amount
--                     (0 = off, the default); the booking page says why
-- No person.
CREATE TABLE IF NOT EXISTS `CourtPriceSettings` (
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `Billing`           enum('booking','monthly') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booking',
    `DueDays`           smallint(5) UNSIGNED NOT NULL DEFAULT '8',
    `LateCancel`        enum('none','half','all') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
    `NoShowCents`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `StopOverdueCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `UpdatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ClubID`),
    CONSTRAINT `FK_CourtPriceSettings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
