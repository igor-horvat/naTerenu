USE `naTerenu`;

-- THE 90-DAY COPY (PLAN §4.9 rule 8, §9 question 12 -- the plan's recommendation, THE LAWYER CONFIRMS the 90 days and
-- whether members must be told: ORDERTODO; task 18): a message DELETED FOR EVERYONE in a conversation WITH MINORS is gone
-- for the members and kept here for KeptUntil = DeletedAt + 90 days, for the club's SAFEGUARDING CONTACT ONLY, who opens it
-- ONLY through a logged request with a reason (ClubChatKeptOpen -> MessageKeptOpens). The president does not see it, nor
-- our admin. BodyEnc is the ciphertext as it was (context 'chat:<ConversationID>'); a 'photos' message's pictures stay in
-- MessagePhotos, hidden. The daily step chat-kept-purge (ChatKeptPurge) DELETES the row after KeptUntil (and the pictures,
-- unless a report keeps them). An erase clears FromUserID (the name stays for the 90 days).
CREATE TABLE IF NOT EXISTS `MessageKept` (
    `KeptID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`       bigint(20) UNSIGNED NOT NULL,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `ConversationID`  int(11) UNSIGNED NOT NULL,
    `Kind`            enum('text','photos','poll','system') COLLATE utf8mb4_unicode_ci NOT NULL,
    `BodyEnc`         text COLLATE utf8mb4_unicode_ci NOT NULL,
    `FromUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `FromName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SentAt`          datetime NOT NULL,
    `DeletedAt`       datetime NOT NULL,
    `KeptUntil`       datetime NOT NULL,
    PRIMARY KEY (`KeptID`),
    UNIQUE KEY `UK_MessageKept_Message` (`MessageID`),
    KEY `IX_MessageKept_Club` (`ClubID`, `DeletedAt`),
    KEY `IX_MessageKept_Until` (`KeptUntil`),
    KEY `IX_MessageKept_From` (`FromUserID`),
    CONSTRAINT `FK_MessageKept_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
