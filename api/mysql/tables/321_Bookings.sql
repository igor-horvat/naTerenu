USE `naTerenu`;

-- A COURT BOOKING (task 70; PLAN §4.18 step 4, §6 `Booking`): one court, from StartLocal to EndLocal (Zagreb's wall clock, one
-- day; StartUtc / EndUtc the same instants in UTC, for "still to come" and the cancel window), who booked it (the account:
-- BookedByUserID, its name kept in BookedByName) and FOR WHOM: the booker's own member record or a child they are a guardian of
-- (ForMemberID), or -- staff only -- somebody by name (ForName, ForMemberID NULL). Source: 'member' (the member or a guardian
-- in the app) or 'staff' (the board or a coach on somebody's behalf). Status 'booked' or 'cancelled' (with who, when and why:
-- CancelledBy 'booker' | 'staff'). THE OTHER PLAYERS are BookingPlayers.
-- NEVER TWO BOOKINGS ON ONE COURT AT ONE TIME: BookingCreate locks the court's Places row (SELECT ... FOR UPDATE) and refuses
-- an overlap with a booking, a club's event or a block before it inserts (courts.db.spec.ts runs parallel bookings of one
-- slot). Nothing deletes a booking: an erase clears the ids and puts "Bivši korisnik" in the names (the club's record stays).
-- THE PRICE (task 71; PLAN §4.18 steps 11-15): with the feature 'courtPrices' on, BookingCreate works the price out ONCE
-- (CourtPriceFill) and FREEZES it here -- Priced 1, PriceCents, PriceGuest (a guest played, or the booking is for somebody who is not
-- a member: the guest's price), PriceLines (the pieces [{ From, To, Minutes, PerHour, LightsPerHour, RuleID, Label }]) -- so a rule
-- changed later changes no booking. BillCents = WHAT IT OWES NOW: the price while booked; 0 cancelled in time (or waived, or for the
-- club's own event); cancelled late by the staff (CancelLate 1) the club's rule (none / half / all); a no-show keeps it. ChargeID =
-- the charge that carries it (one per booking, or the month's charge of the member); FeeChargeID = a no-show's fee, its own charge.
-- NoShow* = the staff marked that nobody came (who, when). A booking for somebody who is not a member (ForName) is priced at the
-- guest's price but charged to nobody: the staff take it at the club, outside the app (a guest who pays cash in Naplata u gotovini
-- is booked on the member who brought them).
CREATE TABLE IF NOT EXISTS `Bookings` (
    `BookingID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `PlaceID`            int(11) UNSIGNED NOT NULL,
    `StartLocal`         datetime NOT NULL,
    `EndLocal`           datetime NOT NULL,
    `StartUtc`           datetime NOT NULL,
    `EndUtc`             datetime NOT NULL,
    `ForMemberID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ForName`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BookedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `BookedByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Source`             enum('member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `Status`             enum('booked','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booked',
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelledBy`        enum('','booker','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelLate`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Priced`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PriceCents`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `PriceGuest`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PriceLines`         json NULL DEFAULT NULL,
    `BillCents`          int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ChargeID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `NoShow`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `NoShowAt`           datetime NULL DEFAULT NULL,
    `NoShowByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `NoShowByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FeeChargeID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BookingID`),
    KEY `IX_Bookings_Court` (`PlaceID`, `Status`, `StartLocal`),
    KEY `IX_Bookings_Club` (`ClubID`, `StartLocal`),
    KEY `IX_Bookings_Member` (`ForMemberID`, `Status`, `EndUtc`),
    KEY `IX_Bookings_Booker` (`BookedByUserID`),
    KEY `IX_Bookings_Bill` (`ClubID`, `ChargeID`, `StartLocal`),
    KEY `IX_Bookings_Charge` (`ChargeID`),
    KEY `IX_Bookings_FeeCharge` (`FeeChargeID`),
    CONSTRAINT `FK_Bookings_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Bookings_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Bookings_Members`
        FOREIGN KEY (`ForMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_Bookings_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_Bookings_FeeCharges`
        FOREIGN KEY (`FeeChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
