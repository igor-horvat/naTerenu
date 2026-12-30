-- naTerenu DB v31 -> v32  VOTES 3: THE SESSION IN THE ROOM AND ONLINE, PROXIES, THE MINUTES (task 82; PLAN §4.27, §6)
--
-- Adds: Assemblies (a session of a body beside its Votes row: the place, online, the statute's proxies, tie and wait rules copied at
--       the call, the chair, the recorder and the verifiers), AssemblyItems (the agenda, never edited), AssemblyAttendance (who is
--       present, in the room or online, by card, by hand or joining in the app), AssemblyProxies (who for whom, the signed paper as a
--       file), AssemblyRounds (a round of voting on one item for a few minutes), AssemblyRoundVoters (who may vote in it, frozen at
--       its opening), AssemblyPaperEntries (paper entered by two people: a public ballot, or a secret round's totals),
--       AssemblyMinutes (the text, the signed scan, the lock), AssemblyFilings (what goes to the county office, never sent);
--       Votes + Mode (vote | session | round), ParentVoteID, ItemSeq, RoundNo, Status + postponed, UK_Votes_No with ItemSeq and RoundNo;
--       StatuteBodies + Remote, RemoteArticle, TieRule, TieArticle, WaitMinutes, WaitQuorum, WaitArticle;
--       VoteCasts.CastAs + proxy, paper; VoteChain.Kind + attendance, proxy, officers, waited, round_opened, postponed, ended, minutes;
--       Notifications.Type + session_round.
-- Every vote of v31 is Mode 'vote' and keeps working as it was; an older app sees a session as a vote with no ballot (its roll).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver31_to_ver32.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the columns, the keys and the foreign key guarded through
-- information_schema, the enums widened by MODIFY with every value kept in its place, a guarded version row).
-- ---- Votes (as mysql/tables/360_Votes.sql) ----------------------------------------------------------------------------------
ALTER TABLE `Votes` MODIFY COLUMN `Status` enum('called','cancelled','postponed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'called';
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'Mode');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `Mode` enum(\'vote\',\'session\',\'round\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'vote\' AFTER `DecisionID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'ParentVoteID');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `ParentVoteID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `Mode`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'ItemSeq');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `ItemSeq` tinyint(3) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `ParentVoteID`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND COLUMN_NAME = 'RoundNo');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD COLUMN `RoundNo` tinyint(3) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `ItemSeq`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
-- the number of the year is the session's for its rounds too: the key takes the item and the round (0 / 0 for a vote and a session)
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND INDEX_NAME = 'UK_Votes_No' AND COLUMN_NAME = 'RoundNo');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` DROP INDEX `UK_Votes_No`, ADD UNIQUE KEY `UK_Votes_No` (`ClubID`, `Year`, `No`, `ItemSeq`, `RoundNo`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND INDEX_NAME = 'IX_Votes_Parent');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD KEY `IX_Votes_Parent` (`ParentVoteID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Votes' AND CONSTRAINT_NAME = 'FK_Votes_Parent');
SET @sql = IF(@has = 0, 'ALTER TABLE `Votes` ADD CONSTRAINT `FK_Votes_Parent` FOREIGN KEY (`ParentVoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- StatuteBodies (as mysql/tables/357_StatuteBodies.sql) --------------------------------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'Remote');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `Remote` tinyint(1) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `NoticeArticle`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'RemoteArticle');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `RemoteArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `Remote`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'TieRule');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `TieRule` enum(\'not_adopted\',\'repeat\',\'chair\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'not_adopted\' AFTER `RemoteArticle`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'TieArticle');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `TieArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `TieRule`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'WaitMinutes');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `WaitMinutes` smallint(5) UNSIGNED NOT NULL DEFAULT \'0\' AFTER `TieArticle`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'WaitQuorum');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `WaitQuorum` enum(\'none\',\'third\',\'half\') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'none\' AFTER `WaitMinutes`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'StatuteBodies' AND COLUMN_NAME = 'WaitArticle');
SET @sql = IF(@has = 0, 'ALTER TABLE `StatuteBodies` ADD COLUMN `WaitArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT \'\' AFTER `WaitQuorum`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- VoteCasts, VoteChain (as mysql/tables/368_VoteCasts.sql, 371_VoteChain.sql) -----------------------------------------------
ALTER TABLE `VoteCasts` MODIFY COLUMN `CastAs` enum('self','guardian','proxy','paper') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'self';
ALTER TABLE `VoteChain` MODIFY COLUMN `Kind` enum('called','roll_changed','file_added','opened','cast','reminder','cancelled','closed','decision','attendance','proxy','officers','waited','round_opened','postponed','ended','minutes') COLLATE utf8mb4_unicode_ci NOT NULL;

-- ---- as mysql/tables/372_Assemblies.sql ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Assemblies` (
    `VoteID`              int(11) UNSIGNED NOT NULL,
    `Regular`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Place`               varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Remote`              tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `RemoteArticle`       varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OnlineUrl`           varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ProxiesAllowed`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ProxyLimit`          tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `ProxiesArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TieRule`             enum('not_adopted','repeat','chair') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'not_adopted',
    `TieArticle`          varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WaitMinutes`         smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `WaitQuorum`          enum('none','third','half') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
    `WaitArticle`         varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ChairMemberID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ChairName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RecorderMemberID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `RecorderName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Verifier1MemberID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `Verifier1Name`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Verifier2MemberID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `Verifier2Name`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OfficersAt`          datetime NULL DEFAULT NULL,
    `WaitStartedAt`       datetime NULL DEFAULT NULL,
    `PostponeReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `RepeatOfVoteID`      int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`VoteID`),
    KEY `IX_Assemblies_Repeat` (`RepeatOfVoteID`),
    CONSTRAINT `FK_Assemblies_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/373_AssemblyItems.sql ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyItems` (
    `ItemID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `Seq`          tinyint(3) UNSIGNED NOT NULL,
    `Title`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Text`         text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Decides`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TypeCode`     enum('annual_report','financial_report','election','statute_change','fee','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'other',
    `Majority`     enum('votes_cast','present_half','all_half','present_two_thirds','all_two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'present_half',
    `Secret`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TypeArticle`  varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Kind`         enum('yes_no','choice','election') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'yes_no',
    `Seats`        tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `Options`      json NULL,
    `Represents`   tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`ItemID`),
    UNIQUE KEY `UK_AssemblyItems_Seq` (`VoteID`, `Seq`),
    CONSTRAINT `FK_AssemblyItems_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/374_AssemblyAttendance.sql -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyAttendance` (
    `VoteID`     int(11) UNSIGNED NOT NULL,
    `MemberID`   int(11) UNSIGNED NOT NULL,
    `Via`        enum('room','online') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'room',
    `Paper`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Method`     enum('card','hand','self') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'hand',
    `InAt`       datetime NOT NULL,
    `OutAt`      datetime NULL DEFAULT NULL,
    `ByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`VoteID`, `MemberID`),
    KEY `IX_AssemblyAttendance_Member` (`MemberID`),
    KEY `IX_AssemblyAttendance_By` (`ByUserID`),
    CONSTRAINT `FK_AssemblyAttendance_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyAttendance_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/375_AssemblyProxies.sql ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyProxies` (
    `ProxyID`             int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`              int(11) UNSIGNED NOT NULL,
    `PrincipalMemberID`   int(11) UNSIGNED NOT NULL,
    `HolderMemberID`      int(11) UNSIGNED NOT NULL,
    `S3Key`               varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
    `FileName`            varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MimeType`            varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'application/octet-stream',
    `SizeBytes`           int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Sha256`              char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `Status`              enum('active','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `Live`                tinyint(1) UNSIGNED NULL DEFAULT '1',
    `AddedByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`             datetime NOT NULL,
    `WithdrawnByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WithdrawnAt`         datetime NULL DEFAULT NULL,
    `WithdrawnHow`        enum('','member','board') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ProxyID`),
    UNIQUE KEY `UK_AssemblyProxies_Live` (`VoteID`, `PrincipalMemberID`, `Live`),
    KEY `IX_AssemblyProxies_Holder` (`VoteID`, `HolderMemberID`),
    KEY `IX_AssemblyProxies_Principal` (`PrincipalMemberID`),
    KEY `IX_AssemblyProxies_HolderMember` (`HolderMemberID`),
    KEY `IX_AssemblyProxies_AddedBy` (`AddedByUserID`),
    KEY `IX_AssemblyProxies_WithdrawnBy` (`WithdrawnByUserID`),
    CONSTRAINT `FK_AssemblyProxies_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyProxies_Principal`
        FOREIGN KEY (`PrincipalMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyProxies_Holder`
        FOREIGN KEY (`HolderMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/376_AssemblyRounds.sql -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyRounds` (
    `VoteID`            int(11) UNSIGNED NOT NULL,
    `SessionVoteID`     int(11) UNSIGNED NOT NULL,
    `ItemID`            int(11) UNSIGNED NOT NULL,
    `RoundNo`           tinyint(3) UNSIGNED NOT NULL,
    `Reason`            enum('first','tie','again') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'first',
    `Minutes`           tinyint(3) UNSIGNED NOT NULL,
    `Present`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Room`              smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Online`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Proxies`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `PaperVoters`       smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Quorum`            enum('none','third','half','two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Reduced`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Seats`             tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `PaperDoneAt`       datetime NULL DEFAULT NULL,
    `PaperDoneByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `PaperDoneByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `OpenedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `OpenedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`VoteID`),
    UNIQUE KEY `UK_AssemblyRounds_No` (`ItemID`, `RoundNo`),
    KEY `IX_AssemblyRounds_Session` (`SessionVoteID`),
    KEY `IX_AssemblyRounds_OpenedBy` (`OpenedByUserID`),
    KEY `IX_AssemblyRounds_PaperBy` (`PaperDoneByUserID`),
    CONSTRAINT `FK_AssemblyRounds_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyRounds_Session`
        FOREIGN KEY (`SessionVoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyRounds_Items`
        FOREIGN KEY (`ItemID`) REFERENCES `AssemblyItems` (`ItemID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/377_AssemblyRoundVoters.sql ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyRoundVoters` (
    `VoteID`          int(11) UNSIGNED NOT NULL,
    `MemberID`        int(11) UNSIGNED NOT NULL,
    `Via`             enum('room','online','proxy') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Paper`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `HolderMemberID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ProxyID`         int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`VoteID`, `MemberID`),
    KEY `IX_AssemblyRoundVoters_Member` (`MemberID`),
    KEY `IX_AssemblyRoundVoters_Holder` (`HolderMemberID`),
    CONSTRAINT `FK_AssemblyRoundVoters_Rounds`
        FOREIGN KEY (`VoteID`) REFERENCES `AssemblyRounds` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyRoundVoters_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/378_AssemblyPaperEntries.sql -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyPaperEntries` (
    `EntryID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`             int(11) UNSIGNED NOT NULL,
    `Kind`               enum('ballot','totals') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `ChoicesKey`         mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
    `Ballots`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Invalid`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Status`             enum('pending','confirmed','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `EnteredByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`          datetime NOT NULL,
    `ConfirmedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`EntryID`),
    KEY `IX_AssemblyPaperEntries_Round` (`VoteID`, `Kind`, `Status`),
    KEY `IX_AssemblyPaperEntries_Member` (`MemberID`),
    KEY `IX_AssemblyPaperEntries_EnteredBy` (`EnteredByUserID`),
    KEY `IX_AssemblyPaperEntries_ConfirmedBy` (`ConfirmedByUserID`),
    CONSTRAINT `FK_AssemblyPaperEntries_Rounds`
        FOREIGN KEY (`VoteID`) REFERENCES `AssemblyRounds` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/379_AssemblyMinutes.sql ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyMinutes` (
    `VoteID`            int(11) UNSIGNED NOT NULL,
    `Text`              mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
    `SavedByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `SavedByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SavedAt`           datetime NOT NULL,
    `ScanS3Key`         varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanFileName`      varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanMimeType`      varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanSizeBytes`     int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ScanSha256`        char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    `ScanByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `ScanByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ScanAt`            datetime NULL DEFAULT NULL,
    `TextSha256`        char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    `LockedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `LockedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LockedAt`          datetime NULL DEFAULT NULL,
    `LockedHash`        char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
    PRIMARY KEY (`VoteID`),
    KEY `IX_AssemblyMinutes_SavedBy` (`SavedByUserID`),
    KEY `IX_AssemblyMinutes_ScanBy` (`ScanByUserID`),
    KEY `IX_AssemblyMinutes_LockedBy` (`LockedByUserID`),
    CONSTRAINT `FK_AssemblyMinutes_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/380_AssemblyFilings.sql ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `AssemblyFilings` (
    `FilingID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`        int(11) UNSIGNED NOT NULL,
    `Kind`          enum('minutes','statute','representatives') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ItemID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `Article`       varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DueOn`         date NULL DEFAULT NULL,
    `DoneOn`        date NULL DEFAULT NULL,
    `DoneByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DoneByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`          varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`     datetime NOT NULL,
    PRIMARY KEY (`FilingID`),
    UNIQUE KEY `UK_AssemblyFilings_Kind` (`VoteID`, `Kind`, `ItemID`),
    KEY `IX_AssemblyFilings_DoneBy` (`DoneByUserID`),
    CONSTRAINT `FK_AssemblyFilings_Assemblies`
        FOREIGN KEY (`VoteID`) REFERENCES `Assemblies` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- the alerts (as mysql/tables/29_Notifications.sql) ------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed','instalment_asked','instalment_decided','match_called','match_result','vote_called','vote_objection','vote_objection_decided','vote_cancelled','vote_reminder','vote_result','session_round') NOT NULL;

-- ---- the version ----------------------------------------------------------------------------------------------------------------
INSERT INTO `VersionDB` (`Version`) SELECT 32 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 32);
