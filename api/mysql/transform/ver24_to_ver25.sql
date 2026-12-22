-- naTerenu DB v24 -> v25  THE LADDER AND CHALLENGES (task 73; PLAN §4.20, §6)
--
-- Adds: Ladders (a club's internal ladder of one racket section: the name, who may join, the rules -- range, the days to answer
--       and to play, what an unanswered challenge counts as, the safe days, the drop for inactivity), LadderGroups (the groups
--       whose members may join), LadderPlayers (who is on it, at which place: no gap, no place twice), MatchResults (a match's
--       result as tennis writes it -- sets, a walkover, retired --, entered by one side and confirmed by the other or by the
--       board; KEPT APART FROM THE LADDER for task 74's tournaments), LadderChallenges (a challenge: the answer, up to three
--       times, the booked court, the result, the deadlines), LadderMoves (every move: who, from where to where, why, the
--       challenge); Notifications.Type + ladder_challenged, ladder_answered, ladder_deadline, ladder_result, ladder_disputed,
--       ladder_decided, ladder_moved.
-- Nothing existing changes meaning: no ladder exists before.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver24_to_ver25.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enum widened by MODIFY with every value, a guarded version row).

-- ---- as mysql/tables/334_Ladders.sql ---------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Ladders` (
    `LadderID`         int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `SectionID`        int(11) UNSIGNED NOT NULL,
    `Name`             varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Format`           enum('singles') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'singles',
    `JoinScope`        enum('all','groups') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
    `RangeUp`          tinyint(3) UNSIGNED NOT NULL DEFAULT '3',
    `AnswerDays`       tinyint(3) UNSIGNED NOT NULL DEFAULT '7',
    `PlayDays`         tinyint(3) UNSIGNED NOT NULL DEFAULT '14',
    `Unanswered`       enum('loss','nothing') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'loss',
    `SafeDays`         tinyint(3) UNSIGNED NOT NULL DEFAULT '7',
    `DropPlaces`       tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `DropDays`         smallint(5) UNSIGNED NOT NULL DEFAULT '30',
    `Status`           enum('open','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`LadderID`),
    KEY `IX_Ladders_Club` (`ClubID`, `Status`),
    KEY `IX_Ladders_Section` (`SectionID`),
    KEY `IX_Ladders_Created` (`CreatedByUserID`),
    KEY `IX_Ladders_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_Ladders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Ladders_Sections`
        FOREIGN KEY (`SectionID`) REFERENCES `Sections` (`SectionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/335_LadderGroups.sql ----------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LadderGroups` (
    `LadderID`  int(11) UNSIGNED NOT NULL,
    `GroupID`   int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`LadderID`, `GroupID`),
    KEY `IX_LadderGroups_Group` (`GroupID`),
    CONSTRAINT `FK_LadderGroups_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderGroups_Groups`
        FOREIGN KEY (`GroupID`) REFERENCES `ClubGroups` (`GroupID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/336_LadderPlayers.sql ---------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LadderPlayers` (
    `LadderPlayerID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LadderID`        int(11) UNSIGNED NOT NULL,
    `MemberID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`            varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Position`        smallint(5) UNSIGNED NULL DEFAULT NULL,
    `Status`          enum('active','left') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `JoinedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `JoinedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `JoinedByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LastPlayedAt`    datetime NULL DEFAULT NULL,
    `LastDropAt`      datetime NULL DEFAULT NULL,
    `LeftAt`          datetime NULL DEFAULT NULL,
    `LeftByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `LeftByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LeftReason`      varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`          timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`LadderPlayerID`),
    UNIQUE KEY `UK_LadderPlayers_Member` (`LadderID`, `MemberID`),
    UNIQUE KEY `UK_LadderPlayers_Position` (`LadderID`, `Position`),
    KEY `IX_LadderPlayers_MemberID` (`MemberID`),
    KEY `IX_LadderPlayers_Joined` (`JoinedByUserID`),
    KEY `IX_LadderPlayers_Left` (`LeftByUserID`),
    CONSTRAINT `FK_LadderPlayers_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderPlayers_Members`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/337_MatchResults.sql ----------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `MatchResults` (
    `ResultID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Context`            enum('ladder') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ladder',
    `RefID`              int(11) UNSIGNED NOT NULL,
    `Kind`               enum('sets','walkover','retired') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'sets',
    `Sets`               json NULL DEFAULT NULL,
    `ScoreText`          varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `WinnerSide`         tinyint(3) UNSIGNED NOT NULL,
    `RetiredSide`        tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Status`             enum('pending','confirmed','disputed','replaced','void') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `EnteredSide`        tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `EnteredByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ConfirmBy`          datetime NULL DEFAULT NULL,
    `ConfirmedAt`        datetime NULL DEFAULT NULL,
    `ConfirmedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`    varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedHow`       enum('player','timeout','board') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `DisputedAt`         datetime NULL DEFAULT NULL,
    `DisputedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `DisputedByName`     varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DisputeReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`          datetime NULL DEFAULT NULL,
    `DecidedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Decision`           enum('upheld','replaced','void') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `DecisionNote`       varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ResultID`),
    KEY `IX_MatchResults_Ref` (`Context`, `RefID`),
    KEY `IX_MatchResults_Club` (`ClubID`, `Status`),
    KEY `IX_MatchResults_Pending` (`Status`, `ConfirmBy`),
    KEY `IX_MatchResults_Entered` (`EnteredByUserID`),
    KEY `IX_MatchResults_Confirmed` (`ConfirmedByUserID`),
    KEY `IX_MatchResults_Disputed` (`DisputedByUserID`),
    KEY `IX_MatchResults_Decided` (`DecidedByUserID`),
    CONSTRAINT `FK_MatchResults_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/338_LadderChallenges.sql ------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LadderChallenges` (
    `ChallengeID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LadderID`           int(11) UNSIGNED NOT NULL,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `ChallengerID`       int(11) UNSIGNED NOT NULL,
    `ChallengedID`       int(11) UNSIGNED NOT NULL,
    `ChallengerPos`      smallint(5) UNSIGNED NOT NULL,
    `ChallengedPos`      smallint(5) UNSIGNED NOT NULL,
    `Status`             enum('open','accepted','declined','expired','played','lapsed','withdrawn','void') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `Live`               tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `Outcome`            enum('','challenger','challenged') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Moved`              tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `AnswerBy`           date NOT NULL,
    `PlayBy`             date NULL DEFAULT NULL,
    `Time1Local`         datetime NULL DEFAULT NULL,
    `Time2Local`         datetime NULL DEFAULT NULL,
    `Time3Local`         datetime NULL DEFAULT NULL,
    `PickedTime`         tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `BookingID`          int(11) UNSIGNED NULL DEFAULT NULL,
    `ResultID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`      varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `AnsweredAt`         datetime NULL DEFAULT NULL,
    `AnsweredByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AnsweredByName`     varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ClosedAt`           datetime NULL DEFAULT NULL,
    `AnswerRemindedAt`   datetime NULL DEFAULT NULL,
    `PlayRemindedAt`     datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ChallengeID`),
    KEY `IX_LadderChallenges_Ladder` (`LadderID`, `Live`, `Status`),
    KEY `IX_LadderChallenges_Club` (`ClubID`, `Status`),
    KEY `IX_LadderChallenges_Challenger` (`ChallengerID`, `Live`),
    KEY `IX_LadderChallenges_Challenged` (`ChallengedID`, `Live`),
    KEY `IX_LadderChallenges_Booking` (`BookingID`),
    KEY `IX_LadderChallenges_Result` (`ResultID`),
    KEY `IX_LadderChallenges_Created` (`CreatedByUserID`),
    KEY `IX_LadderChallenges_Answered` (`AnsweredByUserID`),
    CONSTRAINT `FK_LadderChallenges_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Challenger`
        FOREIGN KEY (`ChallengerID`) REFERENCES `LadderPlayers` (`LadderPlayerID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Challenged`
        FOREIGN KEY (`ChallengedID`) REFERENCES `LadderPlayers` (`LadderPlayerID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Bookings`
        FOREIGN KEY (`BookingID`) REFERENCES `Bookings` (`BookingID`) ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderChallenges_Results`
        FOREIGN KEY (`ResultID`) REFERENCES `MatchResults` (`ResultID`) ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/339_LadderMoves.sql -----------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `LadderMoves` (
    `MoveID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LadderID`        int(11) UNSIGNED NOT NULL,
    `LadderPlayerID`  int(11) UNSIGNED NOT NULL,
    `FromPos`         smallint(5) UNSIGNED NULL DEFAULT NULL,
    `ToPos`           smallint(5) UNSIGNED NULL DEFAULT NULL,
    `Reason`          enum('join','challenge','no_answer','declined','hand','inactive','leave','erase') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Main`            tinyint(1) UNSIGNED NOT NULL DEFAULT '1',
    `ChallengeID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `ByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`          varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`            varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`              datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`MoveID`),
    KEY `IX_LadderMoves_Ladder` (`LadderID`, `MoveID`),
    KEY `IX_LadderMoves_Player` (`LadderPlayerID`),
    KEY `IX_LadderMoves_Challenge` (`ChallengeID`),
    KEY `IX_LadderMoves_By` (`ByUserID`),
    CONSTRAINT `FK_LadderMoves_Ladders`
        FOREIGN KEY (`LadderID`) REFERENCES `Ladders` (`LadderID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_LadderMoves_Players`
        FOREIGN KEY (`LadderPlayerID`) REFERENCES `LadderPlayers` (`LadderPlayerID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- the seven alert types --------------------------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved') NOT NULL;

INSERT INTO `VersionDB` (`Version`) SELECT 25 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 25);
