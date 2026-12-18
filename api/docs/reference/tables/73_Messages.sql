USE `weAndMe`;

-- The messages themselves.
--
-- NOTE FOR THE ERASURE WORK (BUILD-STEPS 13.4): a message has two people in it.
-- Erasing the sender must not silently delete what the recipient was sent, and
-- must not leave the recipient looking at a message from nobody. The erasure is
-- pseudonymous rather than anonymous -- keep the row, drop the link. This
-- comment is the warning that the
-- erasure proc has to handle this table on purpose rather than by cascade.
--
-- DB 50: a message has a Kind.
--   'text'     Body is the text.
--   'photos'   Body is the caption ('' = none); the pictures are MessagePhotos.
--   'poll'     Body is the question; options and votes in MessagePoll*.
--   'reminder' Body is what to remember; when and for whom in MessageReminder*.
--   'system'   written by the procs, never typed: "event:payload" -- created,
--              renamed:<title>, added:<ids>, removed:<ids>, left, photo. The app
--              words it in the reader's language. Never counted in the quota or
--              as unread.
-- One send is one row, whatever its Kind: that is what the monthly quota counts.
--
-- `IsDeleted` = deleted FOR EVERYONE (MessageDelete, own messages, 24 hours): the
-- row stays as "Message deleted" with Body emptied, its photos, poll and reminder
-- removed. "Delete for me" is a MessageHidden row and leaves this one alone.
CREATE TABLE `Messages` (
    `MessageID`        bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ConversationID`   int(11) UNSIGNED NOT NULL,
    `HouseholdID`      int(11) UNSIGNED NOT NULL,
    `FromUserID`       int(11) UNSIGNED NOT NULL,
    `Kind`             enum('text','photos','poll','reminder','system') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'text',
    -- 4000 since DB 50: the API always took 4000 (SendMessageDto) and the column
    -- refused anything past 2000.
    `Body`             varchar(4000) COLLATE utf8mb4_unicode_ci NOT NULL,
    -- DB 50: the message this one answers (Reply). Not a foreign key: the quoted
    -- message may be erased with its sender, and the reply then shows no quote.
    `ReplyToMessageID` bigint(20) UNSIGNED NULL DEFAULT NULL,
    `SentAt`           datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `IsDeleted`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `DeletedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`MessageID`),
    -- The only read there is: one conversation, newest first, paged.
    KEY `IDX_Messages_Conversation` (`ConversationID`, `MessageID`),
    -- The monthly quota counts by sender and month.
    KEY `IDX_Messages_From` (`FromUserID`, `SentAt`),
    CONSTRAINT `FK_Messages_Conversations`
        FOREIGN KEY (`ConversationID`) REFERENCES `Conversations` (`ConversationID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Messages_Users`
        FOREIGN KEY (`FromUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
