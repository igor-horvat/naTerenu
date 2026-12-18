USE `naTerenu`;

-- A CONVERSATION OF THE CLUB'S CHAT (Svlačionica; PLAN §4.9, §5.6, §6 `Conversation`; task 18). weAndMe's messages hung
-- on the household; here every conversation hangs on a CLUB. Kinds:
--   group     one per ACTIVE group of the CURRENT season, made and kept by the system (ChatRosterSync), never left:
--             the group's coaches and team managers, its players with an account (16+), the guardians (full) of its
--             minors. SystemKey 'group:<GroupID>'; Title follows the group's name.
--   parents   one per group with minors WHILE ClubGroups.ParentsChat = 1 (optional): the coaches and the guardians.
--             SystemKey 'parents:<GroupID>'.
--   staff     one per club: every club role (the board, coaches, team managers). SystemKey 'staff'.
--   board     one per club: the president, the treasurer, the secretary. SystemKey 'board'.
--   custom    made by staff, members picked ("Turnir Poreč"); a minor picked brings their guardians (rule 2).
--   player    "Poruka igraču i roditeljima" (PLAN §4.9 rule 2): a coach + one minor player + the player's guardians
--             (the guardians alone when the player is under 16). SystemKey 'player:<MemberID>:<UserID of the coach>',
--             ForMemberID = the player.
--   direct    two adults (rule 4): staff <-> an adult, parent <-> parent of one group when Clubs.ParentChats.
--             SystemKey 'direct:<lower UserID>:<higher UserID>' -- one per pair per club.
-- A system conversation of a group that is switched off, of last season or (parents) switched off is CLOSED (ClosedAt,
-- ClosedReason): its members read it, nobody writes, the roster no longer moves it. HasMinors (rules 6 and 8) is the
-- roster's: a group's / parents' conversation of a group with a minor (or a member without a birth date), any conversation
-- with a minor player or a guardian in it; ChatRosterSync keeps it. No row is ever deleted (the club's record).
CREATE TABLE IF NOT EXISTS `Conversations` (
    `ConversationID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Kind`             enum('group','parents','staff','board','custom','direct','player') COLLATE utf8mb4_unicode_ci NOT NULL,
    `SystemKey`        varchar(40) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `GroupID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `ForMemberID`      int(11) UNSIGNED NULL DEFAULT NULL,
    -- a custom conversation's name ("Turnir Poreč"), a group's name; '' = the app words it (Stožer, Uprava, a person)
    `Title`            varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `HasMinors`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ClosedAt`         datetime NULL DEFAULT NULL,
    `ClosedReason`     varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    -- denormalised for the list, which orders by it
    `LastMessageAt`    datetime NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ConversationID`),
    UNIQUE KEY `UK_Conversations_Key` (`ClubID`, `SystemKey`),
    KEY `IX_Conversations_Club` (`ClubID`, `Kind`),
    KEY `IX_Conversations_Group` (`GroupID`),
    KEY `IX_Conversations_Member` (`ForMemberID`),
    KEY `IX_Conversations_CreatedBy` (`CreatedByUserID`),
    CONSTRAINT `FK_Conversations_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
