USE `naTerenu`;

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
