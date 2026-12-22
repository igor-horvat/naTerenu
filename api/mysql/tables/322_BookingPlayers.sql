USE `naTerenu`;

-- THE OTHER PLAYERS OF A BOOKING (task 70; PLAN §4.18 step 4): at most three, in the order the booker gave them -- a member of
-- the club (MemberID; picked from the members' list only while the club lets members see it, Clubs.MembersSeeList, or by the
-- staff) or a guest BY NAME ONLY (GuestName: no contact, no account). Written with the booking. A guest's typed name is the
-- club's record of the booking; an erase of the booker leaves it (it names nobody's account).
CREATE TABLE IF NOT EXISTS `BookingPlayers` (
    `BookingID`  int(11) UNSIGNED NOT NULL,
    `Ord`        tinyint(3) UNSIGNED NOT NULL,
    `MemberID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `GuestName`  varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`BookingID`, `Ord`),
    KEY `IX_BookingPlayers_Member` (`MemberID`),
    CONSTRAINT `FK_BookingPlayers_Bookings`
        FOREIGN KEY (`BookingID`) REFERENCES `Bookings` (`BookingID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_BookingPlayers_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
