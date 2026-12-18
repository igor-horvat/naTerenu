USE `naTerenu`;

-- WHO IS IN A CONVERSATION (PLAN §4.9, §6 `ConversationMember`; task 18): one row per (conversation, user), KEPT when
-- they leave (LeftAt, LeftReason): the conversation's history of who was in it. ConversationAccessCheck lets in ONLY a row
-- with LeftAt NULL -- there is no other way in (rule 9: no back door for the board or our admin).
--   Standing   why they are in: staff (a club role), player (their own member record, 16+), guardian (a full guardian of
--              a minor member: ForMemberID), parent (a guardian picked by a person: a direct / custom chat)
--   Source     system  the roster put them there (group, parents, staff, board) and takes them out again;
--              picked  a person added them (custom, direct, player's coach), or they made it;
--              auto    a minor's guardian added by rule 2: NOT REMOVABLE, cannot leave while the child is in it.
--   ForMemberID          a guardian's child that brought them (the label "Ana, mama Luke"); a player's own record
--   LastReadMessageID    how far they have read (the unread count is one comparison; in a direct chat the other's ✓✓)
--   ClearedUpToID        messages up to it are not shown to them: they joined later, or deleted the chat for themselves
--   HiddenAt             "Delete chat" for me (custom / direct only) until the next message
--   IsMuted              muted for me: no push, the count greyed (a guardian can mute a chat, not leave it: rule 2)
-- Written by ChatRosterSync (system / auto rows) and the conversation procs (picked rows); an erase deletes the row.
CREATE TABLE IF NOT EXISTS `ConversationMembers` (
    `ConversationID`    int(11) UNSIGNED NOT NULL,
    `UserID`            int(11) UNSIGNED NOT NULL,
    `Standing`          enum('staff','player','guardian','parent') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Source`            enum('system','picked','auto') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ForMemberID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `LastReadMessageID` bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    `ClearedUpToID`     bigint(20) UNSIGNED NOT NULL DEFAULT '0',
    `HiddenAt`          datetime NULL DEFAULT NULL,
    `IsMuted`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `JoinedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `LeftAt`            datetime NULL DEFAULT NULL,
    `LeftReason`        varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ConversationID`, `UserID`),
    KEY `IX_ConversationMembers_User` (`UserID`, `LeftAt`),
    CONSTRAINT `FK_ConversationMembers_Conversations`
        FOREIGN KEY (`ConversationID`) REFERENCES `Conversations` (`ConversationID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_ConversationMembers_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
