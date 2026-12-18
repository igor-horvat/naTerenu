-- naTerenu DB v13 -> v14  ANNOUNCEMENTS (obavijesti kluba; task 19; PLAN §4.10, §5.6, §6 `Announcement`, `AnnouncementFile`,
--                          `AnnouncementSeen`)
--
-- Adds: ClubAnnouncements (one-way news of the board or a coach: title, text, scope, audience, important, corrected /
--       withdrawn -- never silently changed), ClubAnnouncementTargets (the sections or groups), ClubAnnouncementFiles (S3
--       prefix announcements/<ClubID>/), ClubAnnouncementRecipients (who it went to, fixed when sent: the alert, the push, the
--       mail's state, and SeenAt = the plan's AnnouncementSeen), ClubAnnouncementEdits (the text before each correction,
--       append-only), ClubAnnouncementPrefs (a person's push / mail switches per club; no row = on);
--       Notifications.Type + announcement, announcement_corrected.
-- The club's announcements are NOT the platform's `Announcements` (ours, to all users), which stay as they were.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver13_to_ver14.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enum widened by appending, a guarded version row).

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected') NOT NULL;

-- A CLUB'S ANNOUNCEMENT (obavijest; PLAN §4.10, §5.6, §6 `Announcement`; task 19): one-way news from the board or a coach,
-- with push, mail and "seen by". NOT our own announcements to all users (`Announcements`, the platform's).
-- Who writes (ClubAnnouncementWriteCheck): the president and the secretary to anyone; a coach or a team manager to their
-- OWN groups only (Scope 'groups', every group theirs, never the board). Only an ACTIVE club sends (ClubSendCheck 'parents':
-- nothing in setup). It is SENT when it is made: who it went to is ClubAnnouncementRecipients, fixed at that moment.
--   Scope        club (every current member) | sections (ClubAnnouncementTargets 'section') | groups (… 'group')
--   To*          the audience inside the scope: ToParents = the members' guardians AND helpers (pratnja: "the announcements
--                of their child's groups") and the club's typed contacts without an account; ToPlayers = the members' own
--                accounts; ToCoaches = the coaches / team managers of the scope's groups (the club's all for 'club');
--                ToBoard = the president, the treasurer, the secretary
--   IsImportant  stays on top of Home until opened, and ALWAYS goes by mail (the person's mail switch does not stop it)
-- NEVER SILENTLY CHANGED: a correction keeps the old text in ClubAnnouncementEdits and sets CorrectedAt ("ispravljeno" with
-- the time); a withdrawal sets WithdrawnAt (the recipients see that it was withdrawn, not its text); nothing is deleted.
-- An erase clears the user ids; AuthorName stays (the club's record of what was sent, as the chat keeps a sender's name).
CREATE TABLE IF NOT EXISTS `ClubAnnouncements` (
    `AnnouncementID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `AuthorUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `AuthorName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AuthorRole`         enum('president','secretary','coach','team_manager') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Title`              varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Body`               text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Scope`              enum('club','sections','groups') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ToParents`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToPlayers`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToCoaches`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ToBoard`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `IsImportant`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `RecipientCount`     int(11) UNSIGNED NOT NULL DEFAULT '0',
    `SentAt`             datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CorrectedAt`        datetime NULL DEFAULT NULL,
    `CorrectedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnAt`        datetime NULL DEFAULT NULL,
    `WithdrawnByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WithdrawReason`     varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`AnnouncementID`),
    KEY `IX_ClubAnnouncements_Club` (`ClubID`, `SentAt`),
    KEY `IX_ClubAnnouncements_Author` (`AuthorUserID`),
    KEY `IX_ClubAnnouncements_Corrected` (`CorrectedByUserID`),
    KEY `IX_ClubAnnouncements_Withdrawn` (`WithdrawnByUserID`),
    CONSTRAINT `FK_ClubAnnouncements_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The sections or groups an announcement's Scope names (task 19): one row each. 'club' has none. The names are read live
-- (a renamed group shows its new name); a group of last season stays named as it was.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementTargets` (
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `Kind`            enum('section','group') COLLATE utf8mb4_unicode_ci NOT NULL,
    `RefID`           int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`AnnouncementID`, `Kind`, `RefID`),
    KEY `IX_ClubAnnouncementTargets_Ref` (`Kind`, `RefID`),
    CONSTRAINT `FK_ClubAnnouncementTargets_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- An announcement's attachments (task 19; PLAN §6 `AnnouncementFile`): at most 5, each a PDF or a picture of at most 10 MB
-- (what the bytes ARE: common/s3/fileType.ts), stored PRIVATELY at announcements/<ClubID>/<uuid>.<ext> (S3, the disk in the
-- code profile) and streamed only through the API to whoever may read the announcement (ClubAnnouncementFileGet). A
-- withdrawn announcement's files are no longer given to its recipients (its author and the board still open them).
-- Never deleted with the announcement (nothing deletes one); S3ReferencedKeysGet lists the key.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementFiles` (
    `FileID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `S3Key`           varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`        varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `SortOrder`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `CreatedAt`       datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`FileID`),
    KEY `IX_ClubAnnouncementFiles_Announcement` (`AnnouncementID`, `SortOrder`),
    CONSTRAINT `FK_ClubAnnouncementFiles_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHO AN ANNOUNCEMENT WENT TO, AND "SEEN BY" (task 19; PLAN §4.10 steps 2-3, §6 `AnnouncementSeen`): one row per person,
-- fixed when it is sent by ClubAnnouncementAudienceFill (THE ONE AUDIENCE RULE) -- never re-worked when a roster changes.
--   UserID      an account (the in-app alert `announcement`, the push when the person's switch is on), or
--   ContactID   a contact the club typed on a member's record (MemberContacts) with an e-mail and NO account anywhere: mail
--               only, once per address ("poslano e-poštom" in the seen-by list)
--   Kinds       how they are in the audience: parent (a guardian, full) / helper (pratnja) / player (the member's own
--               account) / coach / board / contact
--   Via         the members through whom they were reached: [{ PersonID, Name, Relation }] (Relation 'self' = their own
--               record) -- what "mama · Luka Horvat" is drawn from; never a contact detail
--   Push        1 = the alert was pushed (ClubAnnouncementPrefs.PushOn, on unless switched off)
--   MailState   off (the person switched announcements' mail off; never for an important one) | noEmail | queued | sending |
--               sent | failed | dropped (withdrawn, or the club stopped being active, before it went)
--   SeenAt      the first time the app opened it (ClubAnnouncementSeenSet) -- what the sender's "seen by" shows
-- The table IS the plan's AnnouncementSeen: one row per recipient, its SeenAt the mark. An erase deletes the account's rows.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementRecipients` (
    `RecipientID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `ContactID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `Kinds`           set('parent','helper','player','coach','board','contact') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Via`             json NULL,
    `Push`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `MailState`       enum('off','noEmail','queued','sending','sent','failed','dropped') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'noEmail',
    `MailClaimedAt`   datetime NULL DEFAULT NULL,
    `MailedAt`        datetime NULL DEFAULT NULL,
    `SeenAt`          datetime NULL DEFAULT NULL,
    PRIMARY KEY (`RecipientID`),
    UNIQUE KEY `UK_ClubAnnouncementRecipients_User` (`AnnouncementID`, `UserID`),
    UNIQUE KEY `UK_ClubAnnouncementRecipients_Contact` (`AnnouncementID`, `ContactID`),
    KEY `IX_ClubAnnouncementRecipients_Mine` (`UserID`, `AnnouncementID`),
    KEY `IX_ClubAnnouncementRecipients_Mail` (`MailState`, `RecipientID`),
    KEY `IX_ClubAnnouncementRecipients_ContactID` (`ContactID`),
    CONSTRAINT `FK_ClubAnnouncementRecipients_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubAnnouncementRecipients_Contacts`
        FOREIGN KEY (`ContactID`) REFERENCES `MemberContacts` (`ContactID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- "NEVER SILENTLY CHANGED" (PLAN §4.10 step 4; task 19): every correction keeps the text as it was before, APPEND-ONLY (no
-- proc updates or deletes a row). The announcement shows "ispravljeno" with the time; whoever may read it may read these.
-- An erase clears ByUserID; ByName stays.
CREATE TABLE IF NOT EXISTS `ClubAnnouncementEdits` (
    `EditID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `AnnouncementID`  int(11) UNSIGNED NOT NULL,
    `OldTitle`        varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `OldBody`         text COLLATE utf8mb4_unicode_ci NOT NULL,
    `ByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EditedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`EditID`),
    KEY `IX_ClubAnnouncementEdits_Announcement` (`AnnouncementID`, `EditID`),
    KEY `IX_ClubAnnouncementEdits_By` (`ByUserID`),
    CONSTRAINT `FK_ClubAnnouncementEdits_Announcements`
        FOREIGN KEY (`AnnouncementID`) REFERENCES `ClubAnnouncements` (`AnnouncementID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A PERSON'S SWITCHES FOR A CLUB'S ANNOUNCEMENTS (task 19; ☰ → Postavke → Obavijesti; iZgrada's per-person settings): push
-- and mail, PER CLUB. NO ROW = BOTH ON (a switch back to on deletes the row). An important announcement goes by mail
-- whatever EmailOn says (PLAN §4.10 step 2); the in-app alert is always written (the inbox).
CREATE TABLE IF NOT EXISTS `ClubAnnouncementPrefs` (
    `UserID`     int(11) UNSIGNED NOT NULL,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `PushOn`     tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `EmailOn`    tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `UpdatedAt`  datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`UserID`, `ClubID`),
    KEY `IX_ClubAnnouncementPrefs_Club` (`ClubID`),
    CONSTRAINT `FK_ClubAnnouncementPrefs_Users`
        FOREIGN KEY (`UserID`) REFERENCES `Users` (`UserID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubAnnouncementPrefs_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 14 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 14);
