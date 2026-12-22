USE `naTerenu`;

-- A BOUGHT PACK (task 72; PLAN §4.19 steps 4-5, §6 `LessonPack`): a member's pack of one lesson type -- ONE CHARGE when it is bought
-- (ChargeID: income type 'training', its HR01 reference and slip, as every charge), then EVERY LESSON BOOKED FROM IT USES ONE (Used
-- counts up in LessonBook, under the member's row lock; a lesson cancelled in time, or cancelled by the coach, gives it back; a late
-- cancel by the club's rule 'none' gives it back, 'half' and 'all' keep it used; a no-show keeps it). Left = Lessons - Used, on the
-- member's page and on the booking ("iz paketa, ostalo 4"). VALID UNTIL ValidUntil (the day bought + the offer's weeks): a lesson
-- after that day is not booked from it, and what is left lapses (no refund). Name freezes what was bought ("Paket 5 sati: Privatni
-- sat 60 min"), PriceCents its price. Bought by the member or a guardian (full) in the app, or by the staff for a member (Source).
-- Cancelled (LessonPackCancel: the president or the treasurer, only while nothing was used) its charge goes (CourtChargeDrop).
-- An erase clears BoughtByUserID / CancelledByUserID (the names stay: the club's record of a charge).
CREATE TABLE IF NOT EXISTS `LessonPacks` (
    `PackID`             int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `TypeID`             int(11) UNSIGNED NOT NULL,
    `OfferID`            int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`               varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Lessons`            tinyint(3) UNSIGNED NOT NULL,
    `Used`               tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `PriceCents`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ValidUntil`         date NOT NULL,
    `Status`             enum('active','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `ChargeID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `Source`             enum('member','staff') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `BoughtByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `BoughtByName`       varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BoughtAt`           datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelReason`       varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`PackID`),
    KEY `IX_LessonPacks_Member` (`MemberID`, `TypeID`, `Status`, `ValidUntil`),
    KEY `IX_LessonPacks_Club` (`ClubID`, `BoughtAt`),
    KEY `IX_LessonPacks_Type` (`TypeID`),
    KEY `IX_LessonPacks_Charge` (`ChargeID`),
    KEY `IX_LessonPacks_Bought` (`BoughtByUserID`),
    KEY `IX_LessonPacks_Cancelled` (`CancelledByUserID`),
    CONSTRAINT `FK_LessonPacks_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Types`
        FOREIGN KEY (`TypeID`) REFERENCES `LessonTypes` (`TypeID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Offers`
        FOREIGN KEY (`OfferID`) REFERENCES `LessonPackOffers` (`OfferID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LessonPacks_Charges`
        FOREIGN KEY (`ChargeID`) REFERENCES `Charges` (`ChargeID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
