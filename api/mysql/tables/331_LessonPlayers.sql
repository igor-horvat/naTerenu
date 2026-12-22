USE `naTerenu`;

-- A PLAYER OF A LESSON (task 72; PLAN §4.19 steps 4-6): one member record, booked by the member themself, a guardian (full) for
-- their child -- NEVER A HELPER -- or the staff for them (Source). Live = 1 while 'booked' (UK_LessonPlayers_One: a member once per
-- lesson). THE MONEY of this player (PLAN §4.19 step 5): from a pack (PackID; PriceCents 0, the pack's count) or the type's price
-- per player FROZEN here (PriceCents); BillCents = what it owes now (the price while booked; 0 cancelled in time or by the coach;
-- a late cancel the club's rule none / half / all unless waived; a no-show keeps it); ChargeID its charge (made at booking or once
-- it took place: LessonSettings.BillAt), FeeChargeID a no-show's fee. AFTER THE LESSON the coach marks it (Outcome): 'held'
-- (Održan) or 'no_show' (Nije došao), in one tap; '' = not marked. An erase clears the ids (the names stay: the club's record).
CREATE TABLE IF NOT EXISTS `LessonPlayers` (
    `LessonPlayerID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LessonID`           int(11) UNSIGNED NOT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `ForName`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`             enum('booked','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'booked',
    `Live`               tinyint(1) UNSIGNED NULL DEFAULT '1',
    `Source`             enum('member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `BookedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `BookedByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PackID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `PriceCents`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `BillCents`          int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ChargeID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `FeeChargeID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelledBy`        enum('','member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelLate`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Outcome`            enum('','held','no_show') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MarkedAt`           datetime NULL DEFAULT NULL,
    `MarkedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `MarkedByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`LessonPlayerID`),
    UNIQUE KEY `UK_LessonPlayers_One` (`LessonID`, `MemberID`, `Live`),
    KEY `IX_LessonPlayers_Member` (`MemberID`, `Status`),
    KEY `IX_LessonPlayers_Pack` (`PackID`),
    KEY `IX_LessonPlayers_Charge` (`ChargeID`),
    KEY `IX_LessonPlayers_FeeCharge` (`FeeChargeID`),
    KEY `IX_LessonPlayers_Booker` (`BookedByUserID`),
    KEY `IX_LessonPlayers_Cancelled` (`CancelledByUserID`),
    KEY `IX_LessonPlayers_Marked` (`MarkedByUserID`),
    CONSTRAINT `FK_LessonPlayers_Lessons`
        FOREIGN KEY (`LessonID`) REFERENCES `Lessons` (`LessonID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_Packs`
        FOREIGN KEY (`PackID`) REFERENCES `LessonPacks` (`PackID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPlayers_FeeCharges`
        FOREIGN KEY (`FeeChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
