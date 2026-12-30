-- naTerenu DB v28 -> v29  A TEAM'S MATCHES: THE SQUAD, THE LINEUP, THE MATCH TAPPED AS IT IS PLAYED, THE SEASON'S NUMBERS (task 79; PLAN §4.24, §6)
--
-- Adds: TeamMatches (the match part of an occurrence of an event of kind 'match' of a team sport: home / away, the competition, the
--       periods, the status, the score, when the squad was called, when the players see the lineup, who taps it),
--       TeamMatchPlayers (the squad and the lineup: called / removed, starter or bench, position, shirt number, captain, who was told),
--       TeamMatchEvents (APPEND-ONLY: every tap of the match with the phone's own id, so a resend adds nothing; an undo marks its tap);
--       Clubs.MatchStatsMinAge (the age limit for goals per child and rankings: 12, a club may only raise it);
--       Notifications.Type + match_called, match_result; SensitiveAccessLog.Context + squad (the squad checked against the certificates).
-- Kept apart from the racket clubs' MatchResults / TournamentMatches (tasks 73, 74): nothing there changes.
-- Nothing existing changes meaning: every event of kind 'match' reads as a match with the defaults until somebody writes one.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver28_to_ver29.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the column guarded through information_schema, the enums widened by
-- MODIFY with every value kept in its place, a guarded version row).

-- ---- as mysql/tables/353_TeamMatches.sql ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TeamMatches` (
    `TeamMatchID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `EventID`            int(11) UNSIGNED NOT NULL,
    `OccurDate`          date NOT NULL,
    `SportCode`          varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Venue`              enum('home','away','neutral') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'home',
    `Competition`        varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Periods`            tinyint(3) UNSIGNED NOT NULL DEFAULT '2',
    `PeriodMinutes`      tinyint(3) UNSIGNED NOT NULL DEFAULT '45',
    `Status`             enum('planned','live','finished') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'planned',
    `OurScore`           smallint(5) UNSIGNED NULL DEFAULT NULL,
    `TheirScore`         smallint(5) UNSIGNED NULL DEFAULT NULL,
    `ScoreText`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScoreSource`        enum('','live','hand') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SquadSentAt`        datetime NULL DEFAULT NULL,
    `SquadSentByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `SquadSentByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LineupShow`         enum('manual','now','meet','start') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'manual',
    `LineupShownAt`      datetime NULL DEFAULT NULL,
    `ScorerUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ScorerName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScorerSince`        datetime(3) NULL DEFAULT NULL,
    `StartedAt`          datetime(3) NULL DEFAULT NULL,
    `FinishedAt`         datetime(3) NULL DEFAULT NULL,
    `FinishedToldAt`     datetime NULL DEFAULT NULL,
    `Source`             enum('app','csv') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'app',
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt`          datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TeamMatchID`),
    UNIQUE KEY `UK_TeamMatches_Occurrence` (`EventID`, `OccurDate`),
    KEY `IX_TeamMatches_Club` (`ClubID`, `OccurDate`),
    KEY `IX_TeamMatches_Scorer` (`ScorerUserID`),
    KEY `IX_TeamMatches_SentBy` (`SquadSentByUserID`),
    KEY `IX_TeamMatches_CreatedBy` (`CreatedByUserID`),
    CONSTRAINT `FK_TeamMatches_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TeamMatches_Events`
        FOREIGN KEY (`EventID`) REFERENCES `Events` (`EventID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/354_TeamMatchPlayers.sql ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TeamMatchPlayers` (
    `TeamMatchPlayerID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TeamMatchID`        int(11) UNSIGNED NOT NULL,
    `MemberID`           int(11) UNSIGNED NOT NULL,
    `Status`             enum('called','removed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'called',
    `Starter`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Position`           varchar(4) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ShirtNo`            tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Captain`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CalledAt`           datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `CalledByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `CalledByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ToldAt`             datetime NULL DEFAULT NULL,
    `RemovedAt`          datetime NULL DEFAULT NULL,
    `RemovedToldAt`      datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TeamMatchPlayerID`),
    UNIQUE KEY `UK_TeamMatchPlayers_Member` (`TeamMatchID`, `MemberID`),
    KEY `IX_TeamMatchPlayers_Member` (`MemberID`),
    KEY `IX_TeamMatchPlayers_CalledBy` (`CalledByUserID`),
    CONSTRAINT `FK_TeamMatchPlayers_TeamMatches`
        FOREIGN KEY (`TeamMatchID`) REFERENCES `TeamMatches` (`TeamMatchID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TeamMatchPlayers_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/355_TeamMatchEvents.sql -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TeamMatchEvents` (
    `TeamMatchEventID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TeamMatchID`        int(11) UNSIGNED NOT NULL,
    `ClientID`           char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`               enum('goal','point','yellow','red','suspension','foul','sub','period_start','period_end','end','undo') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Side`               enum('us','them') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'us',
    `Period`             tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Minute`             smallint(5) UNSIGNED NULL DEFAULT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `InMemberID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `Points`             tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `OwnGoal`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `UndoesClientID`     char(36) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Undone`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TappedAt`           datetime(3) NOT NULL,
    `ByUserID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`             varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`TeamMatchEventID`),
    UNIQUE KEY `UK_TeamMatchEvents_Client` (`TeamMatchID`, `ClientID`),
    KEY `IX_TeamMatchEvents_Member` (`MemberID`),
    KEY `IX_TeamMatchEvents_InMember` (`InMemberID`),
    KEY `IX_TeamMatchEvents_By` (`ByUserID`),
    CONSTRAINT `FK_TeamMatchEvents_TeamMatches`
        FOREIGN KEY (`TeamMatchID`) REFERENCES `TeamMatches` (`TeamMatchID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- Clubs (as mysql/tables/201_Clubs.sql) -------------------------------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Clubs' AND COLUMN_NAME = 'MatchStatsMinAge');
SET @sql = IF(@has = 0, 'ALTER TABLE `Clubs` ADD COLUMN `MatchStatsMinAge`          tinyint(3) UNSIGNED NOT NULL DEFAULT \'12\' AFTER `PublicPage`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- the alerts (as mysql/tables/29_Notifications.sql) ------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed','instalment_asked','instalment_decided','match_called','match_result') NOT NULL;

-- ---- the sensitive-data log's contexts (as mysql/tables/286_SensitiveAccessLog.sql) ------------------------------------------
ALTER TABLE `SensitiveAccessLog` MODIFY COLUMN `Context`    enum('roster','occurrence','list','member','check','export','person','ban','obligations','lesson','squad') COLLATE utf8mb4_unicode_ci NOT NULL;


INSERT INTO `VersionDB` (`Version`) SELECT 29 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 29);
