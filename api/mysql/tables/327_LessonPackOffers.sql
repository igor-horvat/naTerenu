USE `naTerenu`;

-- A PACK ON OFFER (task 72; PLAN §4.19 step 2): a lesson type's pack -- "5 sati za 110 €, vrijedi 8 tjedana" -- with how many lessons
-- (2..50), the price of the whole pack (0..10 000,00 €) and how many weeks it is valid from the day it is bought (1..104). Saved with
-- its type (LessonTypeSave's Offers); switched off, never deleted (a bought pack names it). No person.
CREATE TABLE IF NOT EXISTS `LessonPackOffers` (
    `OfferID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TypeID`      int(11) UNSIGNED NOT NULL,
    `Lessons`     tinyint(3) UNSIGNED NOT NULL,
    `PriceCents`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ValidWeeks`  tinyint(3) UNSIGNED NOT NULL DEFAULT '8',
    `Active`      tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `CreatedAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`      timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`OfferID`),
    KEY `IX_LessonPackOffers_Type` (`TypeID`, `Active`),
    CONSTRAINT `FK_LessonPackOffers_Types`
        FOREIGN KEY (`TypeID`) REFERENCES `LessonTypes` (`TypeID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
