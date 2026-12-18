USE `naTerenu`;

-- "PRIJAVI ZABRINUTOST" (PLAN §4.9 rule 10, §6 `ConcernReport`; task 18): a concern that is not about one message, sent from
-- ☰ to the club's SAFEGUARDING CONTACT (alert chat_concern; with no contact set, to the presidents). The form says that
-- urgent cases go to the police (192) and that everyone in sport has a duty to report abuse (Zakon o sportu čl. 29/2).
-- BodyEnc = the text, ENCRYPTED (context 'concern:<ClubID>'). Anyone with standing in the club sends one (a club role, an own
-- member record, a guardian of a member; not a helper). Read by the safeguarding contact and the presidents only.
--   Status   open | handled (HandledNoteEnc encrypted the same way)
-- An erase clears ByUserID / HandledByUserID; the names stay (the club's safeguarding record).
CREATE TABLE IF NOT EXISTS `ConcernReports` (
    `ConcernID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BodyEnc`          text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`           enum('open','handled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `HandledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `HandledByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `HandledNoteEnc`   text COLLATE utf8mb4_unicode_ci NULL,
    `HandledAt`        datetime NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ConcernID`),
    KEY `IX_ConcernReports_Club` (`ClubID`, `Status`, `CreatedAt`),
    KEY `IX_ConcernReports_By` (`ByUserID`),
    KEY `IX_ConcernReports_Handled` (`HandledByUserID`),
    CONSTRAINT `FK_ConcernReports_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
