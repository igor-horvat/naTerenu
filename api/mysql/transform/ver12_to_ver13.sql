-- naTerenu DB v12 -> v13  THE CHAT WITH THE SAFEGUARDING RULES (Svlačionica; task 18; PLAN §4.9, §5.6, §5.7, §6)
--
-- Adds: Conversations (group / parents / staff / board made and kept by the roster; custom, player, direct), ConversationMembers
--       (who is in, why, by whom; kept when they leave), Messages (the body ENCRYPTED by the API), MessageHidden, MessagePhotos
--       (S3 prefix chat/<ClubID>/), MessagePolls, MessagePollOptions (encrypted), MessagePollVotes, MessageReactions,
--       MessageReports (rule 7: the copy kept with the report), MessageKept (rule 8: the 90-day copy) + MessageKeptOpens (the
--       logged requests, append-only), ConcernReports (rule 10, encrypted), ConversationMemberLog, ChatExclusions (task 21's
--       child-work ban keeps a person out of minors' conversations);
--       ClubGroups.ParentsChat (the optional Parents conversation of a group), Notifications.Type + chat_report, chat_concern.
--       Clubs.PhotosInMinorsChats and Clubs.ParentChats have existed since v1: nothing to add.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver12_to_ver13.sql
--       bash bin/saveProceduresInDB.sh
--       then, once, for every club: CALL ChatRosterSyncAll(); (the daily step chat-roster does it too)
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, guarded ALTERs, a guarded version row).

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern') NOT NULL;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ClubGroups' AND COLUMN_NAME = 'ParentsChat');
SET @sql = IF(@has = 0, 'ALTER TABLE `ClubGroups` ADD COLUMN `ParentsChat` tinyint(1) UNSIGNED NOT NULL DEFAULT ''0'' AFTER `Active`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;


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


-- "DELETE FOR ME" (task 18; weAndMe's MessageHidden): one row per message a member no longer wants to see. Nobody else's
-- view changes. Holds a UserID: AdminUserErase deletes the person's rows, UserDataExportGet lists them.
CREATE TABLE IF NOT EXISTS `MessageHidden` (
    `MessageID` bigint(20) UNSIGNED NOT NULL,
    `UserID`    int(11) UNSIGNED NOT NULL,
    `HiddenAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MessageID`, `UserID`),
    KEY `IX_MessageHidden_User` (`UserID`),
    CONSTRAINT `FK_MessageHidden_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessageHidden_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- THE PICTURES OF A 'photos' MESSAGE (task 18; weAndMe's MessagePhotos): 1 to 10 per send, PRIVATE files under
-- chat/<ClubID>/<uuid>.<ext>, streamed by GET /chat/photos/:id only to a member of that conversation whose history reaches
-- the message (MessagePhotoGet). PHOTOS IN A CONVERSATION WITH MINORS ARE OFF unless the club switches them on
-- (Clubs.PhotosInMinorsChats; rule 6, MessagePhotosSend).
-- Deleted for everyone: in a conversation WITHOUT minors the rows go (and the files, unless a report keeps the message);
-- WITH minors they stay, hidden, for the 90 days of the kept copy (MessageKept), and the daily step ChatKeptPurge removes
-- them. A reported message's pictures stay with the report. In S3ReferencedKeysGet: the sweep keeps every file a row names.
CREATE TABLE IF NOT EXISTS `MessagePhotos` (
    `PhotoID`        bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`      bigint(20) UNSIGNED NOT NULL,
    `ConversationID` int(11) UNSIGNED NOT NULL,
    `S3Key`          varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `SortOrder`      tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`PhotoID`),
    KEY `IX_MessagePhotos_Message` (`MessageID`, `SortOrder`),
    KEY `IX_MessagePhotos_Conversation` (`ConversationID`),
    CONSTRAINT `FK_MessagePhotos_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- A 'poll' MESSAGE (task 18; weAndMe's MessagePolls): the question is the message's Body (encrypted), who asked is its
-- FromUserID (the only one who closes it). Open while ClosedAt is NULL and CloseAt (if any) has not passed -- worked out
-- at read time. Both UTC. Not anonymous (who chose what is shown), as in weAndMe. A club's formal polls and decisions are
-- task 24's, not these.
CREATE TABLE IF NOT EXISTS `MessagePolls` (
    `PollID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `MessageID`  bigint(20) UNSIGNED NOT NULL,
    `IsMultiple` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CloseAt`    datetime NULL DEFAULT NULL,
    `ClosedAt`   datetime NULL DEFAULT NULL,
    `CreatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`PollID`),
    UNIQUE KEY `UK_MessagePolls_Message` (`MessageID`),
    CONSTRAINT `FK_MessagePolls_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- A poll's 2 to 10 answers, in the order typed (task 18). Text is ENCRYPTED like the question (context
-- 'chat:<ConversationID>'): the API checks that they differ before it encrypts them. Fixed once the poll is made.
CREATE TABLE IF NOT EXISTS `MessagePollOptions` (
    `OptionID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `PollID`    int(11) UNSIGNED NOT NULL,
    `SortOrder` tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Text`      varchar(700) COLLATE utf8mb4_unicode_ci NOT NULL,
    PRIMARY KEY (`OptionID`),
    KEY `IX_MessagePollOptions_Poll` (`PollID`, `SortOrder`),
    CONSTRAINT `FK_MessagePollOptions_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `MessagePolls` (`PollID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Who chose what (task 18; weAndMe's MessagePollVotes): one row per person per option; a vote is replaced as a whole.
-- Holds a UserID: AdminUserErase deletes the person's votes, UserDataExportGet lists them.
CREATE TABLE IF NOT EXISTS `MessagePollVotes` (
    `OptionID` int(11) UNSIGNED NOT NULL,
    `UserID`   int(11) UNSIGNED NOT NULL,
    `PollID`   int(11) UNSIGNED NOT NULL,
    `VotedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`OptionID`, `UserID`),
    KEY `IX_MessagePollVotes_PollUser` (`PollID`, `UserID`),
    KEY `IX_MessagePollVotes_User` (`UserID`),
    CONSTRAINT `FK_MessagePollVotes_Options`
        FOREIGN KEY (`OptionID`) REFERENCES `MessagePollOptions` (`OptionID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessagePollVotes_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- REACTIONS (thumbs up, heart, laughing face; task 18 -- weAndMe had them as "later"): one per person per message, as WhatsApp; another emoji
-- replaces it, the same one again takes it back (MessageReactionSet). Holds a UserID: erase deletes, export lists.
CREATE TABLE IF NOT EXISTS `MessageReactions` (
    `MessageID` bigint(20) UNSIGNED NOT NULL,
    `UserID`    int(11) UNSIGNED NOT NULL,
    `Emoji`     varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ReactedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MessageID`, `UserID`),
    KEY `IX_MessageReactions_User` (`UserID`),
    CONSTRAINT `FK_MessageReactions_Messages`
        FOREIGN KEY (`MessageID`) REFERENCES `Messages` (`MessageID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_MessageReactions_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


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


-- EVERY OPENING OF A KEPT COPY (PLAN §4.9 rule 8 "opened only through a logged request"; task 18): who, which copy, why
-- (the reason is required: 10..500 characters), when. APPEND-ONLY: written ONLY by ClubChatKeptOpen, never updated or
-- deleted (an erase clears UserID; the name stays). KeptID / MessageID are plain numbers on purpose -- the log outlives the
-- copy it names (ChatKeptPurge deletes the copy after 90 days, the log stays). The president reads the log of the club
-- (who opened what, never the text); the safeguarding contact their own.
CREATE TABLE IF NOT EXISTS `MessageKeptOpens` (
    `OpenID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `KeptID`          int(11) UNSIGNED NOT NULL,
    `MessageID`       bigint(20) UNSIGNED NOT NULL,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `ConversationID`  int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `UserName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Reason`          varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
    `OpenedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`OpenID`),
    KEY `IX_MessageKeptOpens_Club` (`ClubID`, `OpenedAt`),
    KEY `IX_MessageKeptOpens_User` (`UserID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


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


-- A PERSON KEPT OUT OF THE CLUB'S CONVERSATIONS WITH MINORS (PLAN §4.13 step 4; task 18 leaves the proc, TASK 21 CALLS IT):
-- a person under a child-work ban (ChildWorkBan) is removed from every conversation of the club with HasMinors = 1 at once
-- (ChatRemoveFromMinors) and ChatRosterSync never adds them to one again while the row is open (LiftedAt NULL). The Staff
-- and Board conversations are not minors' conversations. An erase deletes the person's rows.
CREATE TABLE IF NOT EXISTS `ChatExclusions` (
    `ExclusionID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NOT NULL,
    `Reason`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `LiftedAt`        datetime NULL DEFAULT NULL,
    `LiftedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`ExclusionID`),
    KEY `IX_ChatExclusions_Club` (`ClubID`, `UserID`, `LiftedAt`),
    KEY `IX_ChatExclusions_User` (`UserID`),
    KEY `IX_ChatExclusions_By` (`ByUserID`),
    KEY `IX_ChatExclusions_Lifted` (`LiftedByUserID`),
    CONSTRAINT `FK_ChatExclusions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


INSERT INTO `VersionDB` (`Version`) SELECT 13 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 13);
