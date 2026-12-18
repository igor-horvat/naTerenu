USE `naTerenu`;

-- THE MESSAGES (PLAN §4.9, §5.7, §6 `Message`; task 18; weAndMe's Messages, on the club). One send is one row:
--   text     Body = the text
--   photos   Body = the caption ('' = none); the pictures are MessagePhotos
--   poll     Body = the question; the options and votes are MessagePoll*
--   system   written by the procs, never typed: 'event:payload' (created, added:<ids>, removed:<ids>, left, renamed) --
--            the ONLY plain Body: the app words it in the reader's language
-- THE BODY IS NEVER PLAIN TEXT (PLAN §5.7): the API encrypts it (common/crypto, context 'chat:<ConversationID>') before
-- the proc and decrypts it after; the procs store and copy ciphertext ('v<key>:<base64>') and never compare it. No log
-- carries it.
-- DELETED FOR EVERYONE (MessageDelete: the sender, 24 hours): the row stays as "Poruka je obrisana" with Body ''. In a
-- conversation with minors (HasMinors) the ciphertext moves to MessageKept for 90 days first (rule 8); a reported one is
-- in its MessageReports row too (rule 7). "Delete for me" is a MessageHidden row.
-- An erased sender: FromUserID NULL, FromName stays (the others' record of what was said).
CREATE TABLE IF NOT EXISTS `Messages` (
    `MessageID`        bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ConversationID`   int(11) UNSIGNED NOT NULL,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `FromUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `FromName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Kind`             enum('text','photos','poll','system') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'text',
    `Body`             text COLLATE utf8mb4_unicode_ci NOT NULL,
    -- the message this one answers; not a foreign key (the quote shows "not available" when it is out of the reader's history)
    `ReplyToMessageID` bigint(20) UNSIGNED NULL DEFAULT NULL,
    `SentAt`           datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `IsDeleted`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DeletedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`MessageID`),
    KEY `IX_Messages_Conversation` (`ConversationID`, `MessageID`),
    KEY `IX_Messages_From` (`FromUserID`),
    KEY `IX_Messages_Club` (`ClubID`, `SentAt`),
    CONSTRAINT `FK_Messages_Conversations`
        FOREIGN KEY (`ConversationID`) REFERENCES `Conversations` (`ConversationID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
