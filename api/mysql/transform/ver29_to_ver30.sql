-- naTerenu DB v29 -> v30  VOTES 1: THE CLUB'S RULES FROM ITS STATUTE, DECISION TYPES AND THE VOTER ROLL (task 80; PLAN §4.25, §6)
--
-- Adds: ClubStatutes (the voting rules a president typed from the statute, each with its article, confirmed by a second board member;
--       one row per version, a confirmed one never edited), StatuteBodies (the bodies, their quorum and whether the statute lets each
--       vote electronically), StatuteDecisionTypes (the six kinds of decision: body, majority, secret, article), ClubBodyMembers (who
--       sits on the board and the supervisory board), Votes (a vote called: its number of the year, the rules frozen at the call,
--       binding or a consultation only), VoteCounters (the gapless number), VoteRoll (the voter roll FROZEN at the call, each member
--       with or without the right and why not), VoteRollChanges (APPEND-ONLY: the board's corrections with their reason),
--       VoteObjections (a member's objection before the vote);
--       Notifications.Type + vote_called, vote_objection, vote_objection_decided, vote_cancelled; MemberConsents.Purpose + minor_vote (a parent's
--       written consent to a minor's vote, Zakon o udrugama čl. 17(4)).
-- The simple polls (Glas kluba, task 24) and the register of decisions do not change.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver29_to_ver30.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enums widened by MODIFY with every value kept in its place, a
-- guarded version row).

-- ---- as mysql/tables/356_ClubStatutes.sql ------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ClubStatutes` (
    `StatuteID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Version`            smallint(5) UNSIGNED NOT NULL,
    `Status`             enum('draft','confirmed','replaced') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
    `AdoptedOn`          date NULL DEFAULT NULL,
    `Reference`          varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `VoterCategories`    set('active','supporting','honorary','executive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active,executive',
    `VotersArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `FeeRule`            enum('none','membership','any') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
    `FeeArticle`         varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MinorsVote`         tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `MinorsArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ParentVotes`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ParentVotesArticle` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ProxiesAllowed`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ProxyLimit`         tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `ProxiesArticle`     varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SecretAllowed`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `SecretArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TypedByUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `TypedByName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `TypedAt`            datetime NOT NULL,
    `UpdatedAt`          datetime NULL DEFAULT NULL,
    `ConfirmedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedByRole`    varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedAt`        datetime NULL DEFAULT NULL,
    `ReturnedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ReturnedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReturnedAt`         datetime NULL DEFAULT NULL,
    `ReturnNote`         varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ReplacedAt`         datetime NULL DEFAULT NULL,
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`StatuteID`),
    UNIQUE KEY `UK_ClubStatutes_Version` (`ClubID`, `Version`),
    KEY `IX_ClubStatutes_Status` (`ClubID`, `Status`),
    KEY `IX_ClubStatutes_TypedBy` (`TypedByUserID`),
    KEY `IX_ClubStatutes_ConfirmedBy` (`ConfirmedByUserID`),
    KEY `IX_ClubStatutes_ReturnedBy` (`ReturnedByUserID`),
    CONSTRAINT `FK_ClubStatutes_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/357_StatuteBodies.sql -----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `StatuteBodies` (
    `StatuteID`      int(11) UNSIGNED NOT NULL,
    `Body`           enum('assembly','board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Article`        varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Quorum`         enum('none','third','half','two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'half',
    `QuorumArticle`  varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EVote`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `EVoteArticle`   varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`StatuteID`, `Body`),
    CONSTRAINT `FK_StatuteBodies_ClubStatutes`
        FOREIGN KEY (`StatuteID`) REFERENCES `ClubStatutes` (`StatuteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/358_StatuteDecisionTypes.sql ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `StatuteDecisionTypes` (
    `StatuteID`  int(11) UNSIGNED NOT NULL,
    `TypeCode`   enum('annual_report','financial_report','election','statute_change','fee','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Body`       enum('assembly','board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'assembly',
    `Majority`   enum('votes_cast','present_half','all_half','present_two_thirds','all_two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'present_half',
    `Secret`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Article`    varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`StatuteID`, `TypeCode`),
    CONSTRAINT `FK_StatuteDecisionTypes_ClubStatutes`
        FOREIGN KEY (`StatuteID`) REFERENCES `ClubStatutes` (`StatuteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/359_ClubBodyMembers.sql ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ClubBodyMembers` (
    `BodyMemberID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Body`             enum('board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `FromDate`         date NOT NULL,
    `ToDate`           date NULL DEFAULT NULL,
    `AddedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`          datetime NOT NULL,
    `EndedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EndedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EndedAt`          datetime NULL DEFAULT NULL,
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`BodyMemberID`),
    KEY `IX_ClubBodyMembers_Body` (`ClubID`, `Body`, `ToDate`),
    KEY `IX_ClubBodyMembers_Member` (`MemberID`),
    KEY `IX_ClubBodyMembers_AddedBy` (`AddedByUserID`),
    KEY `IX_ClubBodyMembers_EndedBy` (`EndedByUserID`),
    CONSTRAINT `FK_ClubBodyMembers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_ClubBodyMembers_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/360_Votes.sql -------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Votes` (
    `VoteID`             int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `Year`               smallint(5) UNSIGNED NOT NULL,
    `No`                 int(11) UNSIGNED NOT NULL,
    `Title`              varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `TypeCode`           enum('annual_report','financial_report','election','statute_change','fee','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Body`               enum('assembly','board','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL,
    `StatuteID`          int(11) UNSIGNED NOT NULL,
    `Binding`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `EVoteArticle`       varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Majority`           enum('votes_cast','present_half','all_half','present_two_thirds','all_two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Quorum`             enum('none','third','half','two_thirds') COLLATE utf8mb4_unicode_ci NOT NULL,
    `QuorumArticle`      varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Secret`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TypeArticle`        varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartsAt`           datetime NOT NULL,
    `RollDate`           date NOT NULL,
    `RollSize`           smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `RollEligible`       smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Status`             enum('called','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'called',
    `CalledByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `CalledByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CalledByRole`       varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CalledAt`           datetime NOT NULL,
    `CancelledByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CancelledByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CancelledAt`        datetime NULL DEFAULT NULL,
    `CancelReason`       varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`             timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`VoteID`),
    UNIQUE KEY `UK_Votes_No` (`ClubID`, `Year`, `No`),
    KEY `IX_Votes_Statute` (`StatuteID`),
    KEY `IX_Votes_CalledBy` (`CalledByUserID`),
    KEY `IX_Votes_CancelledBy` (`CancelledByUserID`),
    CONSTRAINT `FK_Votes_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_Votes_ClubStatutes`
        FOREIGN KEY (`StatuteID`) REFERENCES `ClubStatutes` (`StatuteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/361_VoteCounters.sql ------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteCounters` (
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `Year`        smallint(5) UNSIGNED NOT NULL,
    `LastNumber`  int(11) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`ClubID`, `Year`),
    CONSTRAINT `FK_VoteCounters_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/362_VoteRoll.sql ----------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteRoll` (
    `VoteRollID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`          int(11) UNSIGNED NOT NULL,
    `MemberID`        int(11) UNSIGNED NOT NULL,
    `MemberNo`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Name`            varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Surname`         varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Category`        enum('active','supporting','honorary','executive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `Age`             tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Eligible`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Reason`          enum('','category','no_birth_date','minor_under14','minor_not_allowed','minor_no_consent','fee_unpaid','corrected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Casts`           enum('self','guardian') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'self',
    `FrozenEligible`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `FrozenReason`    enum('','category','no_birth_date','minor_under14','minor_not_allowed','minor_no_consent','fee_unpaid','corrected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedLater`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CorrectedAt`     datetime NULL DEFAULT NULL,
    PRIMARY KEY (`VoteRollID`),
    UNIQUE KEY `UK_VoteRoll_Member` (`VoteID`, `MemberID`),
    KEY `IX_VoteRoll_Member` (`MemberID`),
    CONSTRAINT `FK_VoteRoll_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteRoll_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/363_VoteRollChanges.sql ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteRollChanges` (
    `ChangeID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`         int(11) UNSIGNED NOT NULL,
    `MemberID`       int(11) UNSIGNED NOT NULL,
    `FromEligible`   tinyint(1) UNSIGNED NULL DEFAULT NULL,
    `FromReason`     varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ToEligible`     tinyint(1) UNSIGNED NOT NULL,
    `ToReason`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`           varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ObjectionID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByRole`         varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`             datetime NOT NULL,
    PRIMARY KEY (`ChangeID`),
    KEY `IX_VoteRollChanges_Vote` (`VoteID`, `ChangeID`),
    KEY `IX_VoteRollChanges_Member` (`MemberID`),
    KEY `IX_VoteRollChanges_By` (`ByUserID`),
    CONSTRAINT `FK_VoteRollChanges_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- as mysql/tables/364_VoteObjections.sql ----------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VoteObjections` (
    `ObjectionID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Text`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','accepted','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CreatedAt`        datetime NOT NULL,
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ObjectionID`),
    KEY `IX_VoteObjections_Vote` (`VoteID`, `Status`),
    KEY `IX_VoteObjections_Member` (`MemberID`),
    KEY `IX_VoteObjections_By` (`ByUserID`),
    KEY `IX_VoteObjections_DecidedBy` (`DecidedByUserID`),
    CONSTRAINT `FK_VoteObjections_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- the alerts (as mysql/tables/29_Notifications.sql) ------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed','instalment_asked','instalment_decided','match_called','match_result','vote_called','vote_objection','vote_objection_decided','vote_cancelled') NOT NULL;

-- ---- the consents' purposes (as mysql/tables/227_MemberConsents.sql) -----------------------------------------------------------
ALTER TABLE `MemberConsents` MODIFY COLUMN `Purpose`          enum('notice','rules','photos_internal','public_web','social_media','live_stream','recording_archive','results_names','minor_vote') COLLATE utf8mb4_unicode_ci NOT NULL;


INSERT INTO `VersionDB` (`Version`) SELECT 30 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 30);
