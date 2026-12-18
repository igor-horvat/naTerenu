USE `naTerenu`;

-- The words of an announcement, one row per language (DB 25). LangISO is Languages'
-- own code (HR, EN, DE, FR, ES, IT, PO, HU). A user whose language has no row gets the
-- EN row; an announcement with no EN row is not shown to them at all -- an empty card
-- is worse than none (AnnouncementCurrentGet).
CREATE TABLE IF NOT EXISTS `AnnouncementTexts` (
    `AnnouncementID` int(11) UNSIGNED NOT NULL,
    `LangISO`        char(2)      COLLATE utf8mb4_unicode_ci NOT NULL,
    `Title`          varchar(80)  COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Body`           varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`         timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`AnnouncementID`, `LangISO`),
    CONSTRAINT `FK_AnnouncementTexts_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `Announcements` (`AnnouncementID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
