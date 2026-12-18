USE `weAndMe`;

-- Who is in a conversation, and how far they have read.
--
-- `LastReadMessageID` rather than a per-message read receipt table: the unread
-- count is one comparison, and a family thread does not need to know which of
-- four people has seen which of nine hundred messages. DB 50: in a direct chat it
-- is also the other person's ✓✓ (MessagesGet set 'reads', socket 'message:read').
CREATE TABLE `ConversationMembers` (
    `ConversationID`    int(11) UNSIGNED NOT NULL,
    `UserID`            int(11) UNSIGNED NOT NULL,
    `LastReadMessageID` bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    -- DB 50: messages up to and including this id are not shown to this member --
    -- they deleted the chat from their list (ConversationHide), or were added to
    -- the group after them (ConversationMembersSet). History starts after it.
    `ClearedUpToID`     bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    -- DB 50: set by "Delete chat" (only for me); the chat is off the list until the
    -- next message in it, which clears it for everybody (MessageInsert).
    `HiddenAt`          datetime NULL DEFAULT NULL,
    -- DB 50: 🔕 for me -- no push, and the unread count is greyed and left out of
    -- the app's total.
    `IsMuted`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `JoinedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ConversationID`, `UserID`),
    KEY `IDX_ConversationMembers_User` (`UserID`),
    CONSTRAINT `FK_ConversationMembers_Conversations`
        FOREIGN KEY (`ConversationID`) REFERENCES `Conversations` (`ConversationID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ConversationMembers_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`)
        ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
