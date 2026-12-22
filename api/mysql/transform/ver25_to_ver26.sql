-- naTerenu DB v25 -> v26  CLUB TOURNAMENTS (task 74; PLAN §4.21, §6)
--
-- Adds: Tournaments (a club's own tournament of one racket section: the name, the dates, the minutes a match holds a court),
--       TournamentEvents (its events: singles or doubles, who may enter -- every member, chosen groups, an age limit by date of
--       birth --, the largest field, the entry deadline, the entry fee, the format: knockout, round robin, groups then a knockout),
--       TournamentEventGroups, TournamentEntries (a player or a pair; a doubles partner confirms; a guest by name; the seed; the
--       fee's charges), TournamentDraws (each draw made, with its input and its random part, so it can be shown how it was made),
--       TournamentMatches (the draw's matches, where the winner goes, the court and the time: a match on a court holds it through a
--       court block); CourtBlocks.TournamentMatchID (the block a match holds); MatchResults.Context + 'tournament';
--       Notifications.Type + tournament_partner, tournament_entry, tournament_draw, tournament_match, tournament_result,
--       tournament_disputed.
-- Nothing existing changes meaning: no tournament exists before; every court block is the board's (TournamentMatchID NULL).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver25_to_ver26.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the column and its key guarded, the enums widened by MODIFY with every
-- value, a guarded version row).

-- ---- as mysql/tables/340_Tournaments.sql -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Tournaments` (
    `TournamentID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SectionID`        int(11) UNSIGNED NOT NULL,
    `Name`             varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `StartDate`        date NOT NULL,
    `EndDate`          date NOT NULL,
    `MatchMinutes`     smallint(5) UNSIGNED NOT NULL DEFAULT '90',
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('draft','published','finished','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TournamentID`),
    KEY `IX_Tournaments_Club` (`ClubID`, `Status`, `StartDate`),
    KEY `IX_Tournaments_Section` (`SectionID`),
    KEY `IX_Tournaments_Created` (`CreatedByUserID`),
    KEY `IX_Tournaments_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_Tournaments_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Tournaments_Sections`
        FOREIGN KEY (`SectionID`) REFERENCES `Sections` (`SectionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/341_TournamentEvents.sql ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TournamentEvents` (
    `TournamentEventID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TournamentID`       int(11) UNSIGNED NOT NULL,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Name`               varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`               enum('singles','doubles') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'singles',
    `JoinScope`          enum('all','groups') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
    `BornFrom`           date NULL DEFAULT NULL,
    `BornTo`             date NULL DEFAULT NULL,
    `MaxEntries`         tinyint(3) UNSIGNED NOT NULL DEFAULT '32',
    `EntryDeadline`      date NOT NULL,
    `FeeCents`           int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Format`             enum('knockout','roundrobin','groups_knockout') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'knockout',
    `GroupCount`         tinyint(3) UNSIGNED NOT NULL DEFAULT '2',
    `Advance`            tinyint(3) UNSIGNED NOT NULL DEFAULT '2',
    `Status`             enum('open','closed','drawn','finished','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `WinnerEntryID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`TournamentEventID`),
    KEY `IX_TournamentEvents_Tournament` (`TournamentID`, `Status`),
    KEY `IX_TournamentEvents_Club` (`ClubID`),
    KEY `IX_TournamentEvents_Created` (`CreatedByUserID`),
    KEY `IX_TournamentEvents_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_TournamentEvents_Tournaments`
        FOREIGN KEY (`TournamentID`) REFERENCES `Tournaments` (`TournamentID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEvents_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/342_TournamentEventGroups.sql -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TournamentEventGroups` (
    `TournamentEventID`  int(11) UNSIGNED NOT NULL,
    `GroupID`            int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`TournamentEventID`, `GroupID`),
    KEY `IX_TournamentEventGroups_Group` (`GroupID`),
    CONSTRAINT `FK_TournamentEventGroups_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEventGroups_Groups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/343_TournamentEntries.sql -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TournamentEntries` (
    `EntryID`                  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TournamentEventID`        int(11) UNSIGNED NOT NULL,
    `TournamentID`             int(11) UNSIGNED NOT NULL,
    `ClubID`                   int(11) UNSIGNED NOT NULL,
    `MemberID`                 int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`                     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Guest`                    tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PartnerMemberID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `PartnerName`              varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `PartnerGuest`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Status`                   enum('partner','entered','declined','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'entered',
    `Seed`                     tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `FeeCents`                 int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ChargeID`                 int(11) UNSIGNED NULL DEFAULT NULL,
    `PartnerChargeID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `Source`                   enum('member','board') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'member',
    `EnteredByUserID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`            varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`                datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `PartnerAnsweredAt`        datetime NULL DEFAULT NULL,
    `PartnerAnsweredByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `PartnerAnsweredByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WithdrawnAt`              datetime NULL DEFAULT NULL,
    `WithdrawnByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `WithdrawnByName`          varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WithdrawnReason`          varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`                   timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`EntryID`),
    KEY `IX_TournamentEntries_Event` (`TournamentEventID`, `Status`),
    KEY `IX_TournamentEntries_Tournament` (`TournamentID`),
    KEY `IX_TournamentEntries_Club` (`ClubID`),
    KEY `IX_TournamentEntries_Member` (`MemberID`),
    KEY `IX_TournamentEntries_Partner` (`PartnerMemberID`),
    KEY `IX_TournamentEntries_Entered` (`EnteredByUserID`),
    KEY `IX_TournamentEntries_Answered` (`PartnerAnsweredByUserID`),
    KEY `IX_TournamentEntries_Withdrawn` (`WithdrawnByUserID`),
    KEY `IX_TournamentEntries_Charge` (`ChargeID`),
    KEY `IX_TournamentEntries_PartnerCharge` (`PartnerChargeID`),
    CONSTRAINT `FK_TournamentEntries_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEntries_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentEntries_Partners`
        FOREIGN KEY (`PartnerMemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/344_TournamentDraws.sql -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TournamentDraws` (
    `DrawID`              int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TournamentEventID`   int(11) UNSIGNED NOT NULL,
    `ClubID`              int(11) UNSIGNED NOT NULL,
    `Version`             smallint(5) UNSIGNED NOT NULL DEFAULT '1',
    `Format`              enum('knockout','roundrobin','groups_knockout') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Size`                smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `GroupCount`          tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Advance`             tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `RandomSeed`          int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Entries`             json NOT NULL,
    `GroupEntries`        json NULL DEFAULT NULL,
    `Status`              enum('current','replaced') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'current',
    `MadeAt`              datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `MadeByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `MadeByName`          varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `KnockoutAt`          datetime NULL DEFAULT NULL,
    `KnockoutByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `KnockoutByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReplacedAt`          datetime NULL DEFAULT NULL,
    `DateLC`              timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`DrawID`),
    KEY `IX_TournamentDraws_Event` (`TournamentEventID`, `Status`),
    KEY `IX_TournamentDraws_Made` (`MadeByUserID`),
    KEY `IX_TournamentDraws_Knockout` (`KnockoutByUserID`),
    CONSTRAINT `FK_TournamentDraws_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/345_TournamentMatches.sql -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `TournamentMatches` (
    `MatchID`              int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `DrawID`               int(11) UNSIGNED NOT NULL,
    `TournamentEventID`    int(11) UNSIGNED NOT NULL,
    `TournamentID`         int(11) UNSIGNED NOT NULL,
    `ClubID`               int(11) UNSIGNED NOT NULL,
    `Stage`                enum('group','knockout') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'knockout',
    `GroupNo`              tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Round`                tinyint(3) UNSIGNED NOT NULL,
    `Slot`                 smallint(5) UNSIGNED NOT NULL,
    `Entry1ID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `Entry2ID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `Label1`               varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Label2`               varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `NextMatchID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `NextSide`             tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Status`               enum('waiting','ready','bye','played') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'waiting',
    `WinnerEntryID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ResultID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `PlaceID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `StartLocal`           datetime NULL DEFAULT NULL,
    `NotBefore`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `BlockID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `ScheduledAt`          datetime NULL DEFAULT NULL,
    `ScheduledByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ScheduledByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`               timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`MatchID`),
    UNIQUE KEY `UK_TournamentMatches_Place` (`DrawID`, `Stage`, `GroupNo`, `Round`, `Slot`),
    KEY `IX_TournamentMatches_Event` (`TournamentEventID`, `Stage`, `Round`),
    KEY `IX_TournamentMatches_Tournament` (`TournamentID`, `StartLocal`),
    KEY `IX_TournamentMatches_Court` (`PlaceID`, `StartLocal`),
    KEY `IX_TournamentMatches_Entry1` (`Entry1ID`),
    KEY `IX_TournamentMatches_Entry2` (`Entry2ID`),
    KEY `IX_TournamentMatches_Next` (`NextMatchID`),
    KEY `IX_TournamentMatches_Result` (`ResultID`),
    KEY `IX_TournamentMatches_Block` (`BlockID`),
    KEY `IX_TournamentMatches_Scheduled` (`ScheduledByUserID`),
    CONSTRAINT `FK_TournamentMatches_Draws`
        FOREIGN KEY (`DrawID`) REFERENCES `TournamentDraws` (`DrawID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Events`
        FOREIGN KEY (`TournamentEventID`) REFERENCES `TournamentEvents` (`TournamentEventID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Entry1`
        FOREIGN KEY (`Entry1ID`) REFERENCES `TournamentEntries` (`EntryID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Entry2`
        FOREIGN KEY (`Entry2ID`) REFERENCES `TournamentEntries` (`EntryID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Places`
        FOREIGN KEY (`PlaceID`) REFERENCES `Places` (`PlaceID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_TournamentMatches_Results`
        FOREIGN KEY (`ResultID`) REFERENCES `MatchResults` (`ResultID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- a court block a tournament match holds (as mysql/tables/320_CourtBlocks.sql) ---------------------------------------------
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'CourtBlocks' AND COLUMN_NAME = 'TournamentMatchID');
SET @sql = IF(@has = 0, 'ALTER TABLE `CourtBlocks` ADD COLUMN `TournamentMatchID` int(11) UNSIGNED NULL DEFAULT NULL AFTER `RepeatUntil`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'CourtBlocks' AND INDEX_NAME = 'IX_CourtBlocks_Match');
SET @sql = IF(@has = 0, 'ALTER TABLE `CourtBlocks` ADD KEY `IX_CourtBlocks_Match` (`TournamentMatchID`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---- a tournament's result in the one result table (as mysql/tables/337_MatchResults.sql) -------------------------------------
ALTER TABLE `MatchResults` MODIFY COLUMN `Context` enum('ladder','tournament') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ladder';

-- ---- the alerts (as mysql/tables/29_Notifications.sql) ------------------------------------------------------------------------

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed') NOT NULL;


INSERT INTO `VersionDB` (`Version`) SELECT 26 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 26);
