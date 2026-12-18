USE `naTerenu`;

-- WHO CAME INTO AND WENT OUT OF A CONVERSATION, AND WHY (task 18): one row per change, written by ChatRosterSync and the
-- conversation procs (added | removed, Reason: roster, guardianOfMinor, standing, noGuardian, picked, left, excluded, erased).
-- Two uses: the safeguarding record of who could read what when, and the minute job chat-roster that tells the person's
-- phones at once (NotifiedAt: 'conversations:changed' on their own socket room). An erase clears UserID.
CREATE TABLE IF NOT EXISTS `ConversationMemberLog` (
    `LogID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ConversationID`  int(11) UNSIGNED NOT NULL,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Change`          enum('added','removed') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Reason`          varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`              datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `NotifiedAt`      datetime NULL DEFAULT NULL,
    PRIMARY KEY (`LogID`),
    KEY `IX_ConversationMemberLog_Conv` (`ConversationID`, `At`),
    KEY `IX_ConversationMemberLog_Notify` (`NotifiedAt`),
    KEY `IX_ConversationMemberLog_User` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
