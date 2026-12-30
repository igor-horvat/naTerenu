-- naTerenu DB v30 -> v31  VOTES 2: BINDING VOTES (task 81; PLAN §4.26, §6)
--
-- Adds: VoteProposals (each proposal's text, written at the call, never edited), VoteOptions (a choice's options, an election's
--       candidates), VoteFiles (attachments, added only before the opening), VoteCasts (WHO voted: one per member, with a random
--       receipt), VoteBallots (a PUBLIC vote's choices by member), VoteSecretBallots (A SECRET VOTE'S BOX: the choices with no member,
--       no time, no order), VoteChain (APPEND-ONLY: every event with the fingerprint of the one before);
--       Votes + EndsAt, NoticeDays, NoticeArticle, OpenedAt, ContentHash, FinishedAt, RemindedAt, AutoRemindedAt, DecisionID;
--       StatuteBodies + NoticeDays, NoticeArticle (the statute's notice period); Decisions.Body + supervisory, Decisions + VoteID,
--       Consultation; Notifications.Type + vote_reminder, vote_result.
-- A vote called under v30 (no end, no proposals) keeps working as it was and takes no ballots (118263).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver30_to_ver31.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the columns and the index guarded through information_schema, the enums
-- widened by MODIFY with every value kept in its place, a guarded version row).

-- ---- as mysql/tables/365_VoteProposals.sql -----------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteProposals` (
    `ProposalID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `Seq`          tinyint(3) UNSIGNED NOT NULL,
    `Kind`         enum('yes_no','choice','election') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'yes_no',
    `Title`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Text`         text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Seats`        tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    PRIMARY KEY (`ProposalID`),
    UNIQUE KEY `UK_VoteProposals_Seq` (`VoteID`, `Seq`),
    CONSTRAINT `FK_VoteProposals_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/366_VoteOptions.sql -------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteOptions` (
    `OptionID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ProposalID`   int(11) UNSIGNED NOT NULL,
    `Seq`          tinyint(3) UNSIGNED NOT NULL,
    `Label`        varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    PRIMARY KEY (`OptionID`),
    UNIQUE KEY `UK_VoteOptions_Seq` (`ProposalID`, `Seq`),
    CONSTRAINT `FK_VoteOptions_VoteProposals`
        FOREIGN KEY (`ProposalID`) REFERENCES `VoteProposals` (`ProposalID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/367_VoteFiles.sql ---------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteFiles` (
    `FileID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`         int(11) UNSIGNED NOT NULL,
    `S3Key`          varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`       varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`       varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Sha256`         char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `AddedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`        datetime NOT NULL,
    PRIMARY KEY (`FileID`),
    KEY `IX_VoteFiles_Vote` (`VoteID`),
    KEY `IX_VoteFiles_AddedBy` (`AddedByUserID`),
    CONSTRAINT `FK_VoteFiles_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/368_VoteCasts.sql ---------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteCasts` (
    `CastID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`        int(11) UNSIGNED NOT NULL,
    `MemberID`      int(11) UNSIGNED NOT NULL,
    `CastAs`        enum('self','guardian') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'self',
    `CastByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CastByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CastAt`        datetime(3) NOT NULL,
    `Receipt`       char(14) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `ChainSeq`      int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`CastID`),
    UNIQUE KEY `UK_VoteCasts_Member` (`VoteID`, `MemberID`),
    UNIQUE KEY `UK_VoteCasts_Receipt` (`VoteID`, `Receipt`),
    KEY `IX_VoteCasts_Member` (`MemberID`),
    KEY `IX_VoteCasts_CastBy` (`CastByUserID`),
    CONSTRAINT `FK_VoteCasts_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteCasts_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/369_VoteBallots.sql -------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteBallots` (
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `MemberID`     int(11) UNSIGNED NOT NULL,
    `ProposalID`   int(11) UNSIGNED NOT NULL,
    `Answer`       enum('for','against','abstain','option') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Picks`        json NULL DEFAULT NULL,
    PRIMARY KEY (`VoteID`, `MemberID`, `ProposalID`),
    KEY `IX_VoteBallots_Proposal` (`ProposalID`),
    KEY `IX_VoteBallots_Member` (`MemberID`),
    CONSTRAINT `FK_VoteBallots_VoteCasts`
        FOREIGN KEY (`VoteID`, `MemberID`) REFERENCES `VoteCasts` (`VoteID`, `MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteBallots_VoteProposals`
        FOREIGN KEY (`ProposalID`) REFERENCES `VoteProposals` (`ProposalID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/370_VoteSecretBallots.sql -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteSecretBallots` (
    `BallotKey`    char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `ProposalID`   int(11) UNSIGNED NOT NULL,
    `Answer`       enum('for','against','abstain','option') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Picks`        json NULL DEFAULT NULL,
    PRIMARY KEY (`BallotKey`),
    KEY `IX_VoteSecretBallots_Proposal` (`VoteID`, `ProposalID`),
    CONSTRAINT `FK_VoteSecretBallots_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteSecretBallots_VoteProposals`
        FOREIGN KEY (`ProposalID`) REFERENCES `VoteProposals` (`ProposalID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/371_VoteChain.sql ---------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteChain` (
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `Seq`          int(11) UNSIGNED NOT NULL,
    `Kind`         enum('called','roll_changed','file_added','opened','cast','reminder','cancelled','closed','decision') COLLATE utf8mb4_unicode_ci NOT NULL,
    `At`           datetime NOT NULL,
    `Payload`      mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
    `PrevHash`     char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `Hash`         char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    PRIMARY KEY (`VoteID`, `Seq`),
    CONSTRAINT `FK_VoteChain_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- Votes (as mysql/tables/360_Votes.sql) ----------------------------------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'EndsAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `EndsAt` datetime NULL DEFAULT NULL AFTER `CancelReason`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'NoticeDays');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `NoticeDays` tinyint(3) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `EndsAt`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'NoticeArticle');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `NoticeArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `NoticeDays`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'OpenedAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `OpenedAt` datetime NULL DEFAULT NULL AFTER `NoticeArticle`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'ContentHash');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `ContentHash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT \'\' AFTER `OpenedAt`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'FinishedAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `FinishedAt` datetime NULL DEFAULT NULL AFTER `ContentHash`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'RemindedAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `RemindedAt` datetime NULL DEFAULT NULL AFTER `FinishedAt`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'AutoRemindedAt');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `AutoRemindedAt` datetime NULL DEFAULT NULL AFTER `RemindedAt`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'DecisionID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `DecisionID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `AutoRemindedAt`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND INDEX_NAME = 'IX_Votes_Due');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD KEY `IX_Votes_Due` (`Status`, `FinishedAt`, `EndsAt`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- StatuteBodies (as mysql/tables/357_StatuteBodies.sql) --------------------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'NoticeDays');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `NoticeDays` tinyint(3) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `EVoteArticle`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'NoticeArticle');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `NoticeArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `NoticeDays`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- Decisions (as mysql/tables/306_Decisions.sql) -----------------------------------------------------------------------------
ALTER TABLE `Decisions` MODIFY COLUMN `Body` enum('assembly','board','president','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Decisions' AND COLUMN_NAME = 'VoteID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Decisions` ADD COLUMN `VoteID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `EnteredAt`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Decisions' AND COLUMN_NAME = 'Consultation');
SET @sql = IF(@has = 0, 'ALTER TABLE `Decisions` ADD COLUMN `Consultation` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `VoteID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Decisions' AND INDEX_NAME = 'UK_Decisions_Vote');
SET @sql = IF(@has = 0, 'ALTER TABLE `Decisions` ADD UNIQUE KEY `UK_Decisions_Vote` (`VoteID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- the alerts (as mysql/tables/29_Notifications.sql) ------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed','instalment_asked','instalment_decided','match_called','match_result','vote_called','vote_objection','vote_objection_decided','vote_cancelled','vote_reminder','vote_result') NOT NULL;

-- ---- the version ----------------------------------------------------------------------------------------------------------------
INSERT INTO `VersionDB` (`Version`) SELECT 31 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 31);
