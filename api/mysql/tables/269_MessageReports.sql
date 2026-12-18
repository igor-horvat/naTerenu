USE `naTerenu`;

-- A REPORTED MESSAGE (PLAN §4.9 rule 7, §6 `MessageReport`; task 18): anyone in the conversation reports a message; it goes
-- to the club's SAFEGUARDING CONTACT (Clubs.SafeguardingUserID) and the PRESIDENT (alert chat_report), WITH THE MESSAGE KEPT
-- even if it is deleted afterwards: BodyEnc is a copy of the ciphertext at the moment of the report (its context stays
-- 'chat:<ConversationID>'), the sender and the time beside it; a 'photos' message's pictures stay (MessagePhotos rows are not
-- removed while a report names the message). One open report per (message, reporter).
--   Reason      bullying | inappropriate | contact (asks for contact / a meeting) | other
--   NoteEnc     what the reporter wrote, ENCRYPTED (context 'chat-report:<ClubID>')
--   Status      open | handled (HandledNoteEnc: what was done, encrypted the same way)
-- Read ONLY by the safeguarding contact and the presidents (ClubChatReportsList / Get), never by our admin. An erase clears
-- ByUserID / MsgFromUserID / HandledByUserID (the names stay: the club's safeguarding record).
CREATE TABLE IF NOT EXISTS `MessageReports` (
    `ReportID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `ConversationID`    int(11) UNSIGNED NOT NULL,
    `MessageID`         bigint(20) UNSIGNED NOT NULL,
    `ByUserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`            varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Reason`            enum('bullying','inappropriate','contact','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `NoteEnc`           text COLLATE utf8mb4_unicode_ci NULL,
    `MsgKind`           enum('text','photos','poll','system') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MsgFromUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `MsgFromName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MsgSentAt`         datetime NOT NULL,
    `BodyEnc`           text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Status`            enum('open','handled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `HandledByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `HandledByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `HandledNoteEnc`    text COLLATE utf8mb4_unicode_ci NULL,
    `HandledAt`         datetime NULL DEFAULT NULL,
    `CreatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ReportID`),
    KEY `IX_MessageReports_Club` (`ClubID`, `Status`, `CreatedAt`),
    KEY `IX_MessageReports_Message` (`MessageID`),
    KEY `IX_MessageReports_By` (`ByUserID`),
    KEY `IX_MessageReports_From` (`MsgFromUserID`),
    KEY `IX_MessageReports_Handled` (`HandledByUserID`),
    CONSTRAINT `FK_MessageReports_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessageReports_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
