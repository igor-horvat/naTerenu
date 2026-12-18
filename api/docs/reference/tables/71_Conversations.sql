USE `weAndMe`;

-- Phase H, module `messages`. The metered resource the plan matrix held a slot
-- for since v0.1.0 -- UserLimits.MessagesSent finally gets a writer.
--
-- DB 50: three kinds.
--   'family' = the household's own chat: everybody in the household, made by
--              ConversationEnsure, never left, renamed or deleted. It was called
--              'group' until DB 50 (ver49_to_ver50 renamed the rows).
--   'group'  = chosen members of the household ("Parents", "Kids and grandma"),
--              with a name and an emoji or a photo. CreatedByUserID is its admin:
--              adds, removes, renames. Anyone may leave; the admin leaving hands
--              it to the longest-standing member (ConversationLeave), and the last
--              one out deletes it.
--   'direct' = the two rows in ConversationMembers and nobody else.
-- Only members of the household can be in any of them, and being in the household
-- is not being in a group: every proc checks ConversationMembers, so a child never
-- sees a group they are not in.
CREATE TABLE `Conversations` (
    `ConversationID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `HouseholdID`     int(11) UNSIGNED NOT NULL,
    `Kind`            enum('family','group','direct') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'family',
    `Title`           varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- DB 50, groups only: one emoji shown instead of a photo ('' = the default 👥).
    `Emoji`           varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- DB 50, groups only: a PRIVATE S3 key (messages/<HouseholdID>/<uuid>.jpg),
    -- streamed by GET /messages/:ConversationID/photo to members only. Listed in
    -- S3ReferencedKeysGet, so the orphan sweep leaves it alone.
    `PhotoS3Key`      varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    -- DB 50: the group's admin. NULL for 'family' and 'direct'.
    `CreatedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    -- Denormalised for the list screen, which orders by it. Recomputing "when was
    -- the last message" per conversation on every open is the query that makes
    -- chat lists slow.
    `LastMessageAt`   datetime NULL DEFAULT NULL,
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ConversationID`),
    KEY `IDX_Conversations_Household` (`HouseholdID`, `LastMessageAt`),
    KEY `IDX_Conversations_CreatedBy` (`CreatedByUserID`),
    CONSTRAINT `FK_Conversations_Households`
        FOREIGN KEY (`HouseholdID`) REFERENCES `Households` (`HouseholdID`)
        ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Conversations_CreatedBy`
        FOREIGN KEY (`CreatedByUserID`) REFERENCES `Users` (`UserID`)
        ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
