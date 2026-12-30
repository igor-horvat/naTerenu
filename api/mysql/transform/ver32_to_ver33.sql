-- naTerenu DB v32 -> v33  VOLUNTEERS (task 83; PLAN §4.28, §6)
--
-- Adds: VolunteerActions (what the club asks volunteers for, with what the Zakon o volonterstvu asks about it: long-term, with
--       children, abroad, higher risk, educational, the kind of service), Volunteers (one per club and person: a member, an account
--       the club knows, or a person from outside; the birth date, the sex and the citizenship the report needs, a parent's paper
--       consent), VolunteerSignups (who is on which action, accepted or not, the signed contract's scan), VolunteerHours (entered by
--       the leader, confirmed by the volunteer), VolunteerCosts (a Blagajna entry of the type `volunteer` tied to its volunteer and
--       kind), VolunteerConfirmations (potvrde o volontiranju, asked for and issued), VolunteerReminders (the yearly report's
--       reminder, once per step);
--       Notifications.Type + volunteer_signup, volunteer_decided, volunteer_hours, volunteer_confirmation, volunteer_report,
--       volunteer_cancelled; MemberConsents.Purpose + volunteering (a parent's written consent, čl. 12(1), 13(2));
--       the treasury type out 'volunteer' (Naknada troškova volontera).
-- S3: volunteer-contracts/<ClubID>/<uuid> (the signed contracts; private, swept).
-- Nothing of v32 changes meaning; an older app never sees a volunteer action (it has no screen for one).
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver32_to_ver33.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enums widened by MODIFY with every value kept in its place, the
-- type upserted, a guarded version row).

-- ---- VolunteerActions (as mysql/tables/381_VolunteerActions.sql) --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VolunteerActions` (
    `ActionID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `Title`             varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    `What`              varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Expected`          varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Place`             varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `StartsOn`          date NOT NULL,
    `StartTime`         time NULL DEFAULT NULL,
    `EndsOn`            date NOT NULL,
    `EndTime`           time NULL DEFAULT NULL,
    `Needed`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `LeaderUserID`      int(11) UNSIGNED NULL DEFAULT NULL,
    `LeaderName`        varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LongTerm`          tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `WithChildren`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Abroad`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `AbroadRegion`      enum('','eu','europe','africa','asia','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MinorsAccompanied` tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `HigherRisk`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Educational`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `EduBasis`          varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Service`           enum('administrative','intellectual','social','physical','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'physical',
    `Status`            enum('open','closed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CancelReason`      varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ChangedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ChangedAt`         datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ActionID`),
    KEY `IX_VolunteerActions_Club` (`ClubID`, `Status`, `EndsOn`),
    KEY `IX_VolunteerActions_Leader` (`LeaderUserID`),
    KEY `IX_VolunteerActions_Created` (`CreatedByUserID`),
    KEY `IX_VolunteerActions_Changed` (`ChangedByUserID`),
    CONSTRAINT `FK_VolunteerActions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- Volunteers (as mysql/tables/382_Volunteers.sql) --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `Volunteers` (
    `VolunteerID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`               int(11) UNSIGNED NOT NULL,
    `Kind`                 enum('member','adult','outside') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `UserID`               int(11) UNSIGNED NULL DEFAULT NULL,
    `Name`                 varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Surname`              varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `BirthDate`            date NULL DEFAULT NULL,
    `Sex`                  enum('','m','f') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ForeignCitizen`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `PaperConsentOn`       date NULL DEFAULT NULL,
    `PaperConsentByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `PaperConsentByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedByUserID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`              datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`            datetime NULL DEFAULT NULL,
    PRIMARY KEY (`VolunteerID`),
    UNIQUE KEY `UK_Volunteers_Member` (`ClubID`, `MemberID`),
    UNIQUE KEY `UK_Volunteers_User` (`ClubID`, `UserID`),
    KEY `IX_Volunteers_MemberID` (`MemberID`),
    KEY `IX_Volunteers_UserID` (`UserID`),
    KEY `IX_Volunteers_Added` (`AddedByUserID`),
    KEY `IX_Volunteers_PaperBy` (`PaperConsentByUserID`),
    CONSTRAINT `FK_Volunteers_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Volunteers_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- VolunteerSignups (as mysql/tables/383_VolunteerSignups.sql) --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VolunteerSignups` (
    `SignupID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `ActionID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`       int(11) UNSIGNED NOT NULL,
    `Status`            enum('signed','accepted','declined','withdrawn','removed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'signed',
    `WantsContract`     tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `SignedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `SignedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DecidedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`         datetime NULL DEFAULT NULL,
    `DecideNote`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractS3Key`     varchar(255) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ContractName`      varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractType`      varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractSize`      int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ContractSha256`    char(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractSignedOn`  date NULL DEFAULT NULL,
    `ContractByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ContractByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ContractAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`SignupID`),
    UNIQUE KEY `UK_VolunteerSignups_One` (`ActionID`, `VolunteerID`),
    KEY `IX_VolunteerSignups_Volunteer` (`VolunteerID`, `Status`),
    KEY `IX_VolunteerSignups_Club` (`ClubID`, `Status`),
    KEY `IX_VolunteerSignups_Signed` (`SignedByUserID`),
    KEY `IX_VolunteerSignups_Decided` (`DecidedByUserID`),
    KEY `IX_VolunteerSignups_Contract` (`ContractByUserID`),
    CONSTRAINT `FK_VolunteerSignups_Actions`
        FOREIGN KEY (`ActionID`) REFERENCES `VolunteerActions` (`ActionID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VolunteerSignups_Volunteers`
        FOREIGN KEY (`VolunteerID`) REFERENCES `Volunteers` (`VolunteerID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- VolunteerHours (as mysql/tables/384_VolunteerHours.sql) ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VolunteerHours` (
    `HoursID`           int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`            int(11) UNSIGNED NOT NULL,
    `ActionID`          int(11) UNSIGNED NOT NULL,
    `SignupID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`       int(11) UNSIGNED NOT NULL,
    `Day`               date NOT NULL,
    `FromTime`          time NOT NULL,
    `ToTime`            time NOT NULL,
    `Minutes`           smallint(5) UNSIGNED NOT NULL,
    `Status`            enum('entered','confirmed','disputed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'entered',
    `ConfirmedHow`      enum('','app','paper') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DisputeReason`     varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`         datetime NULL DEFAULT NULL,
    `ConfirmedByUserID` int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`   varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedAt`       datetime NULL DEFAULT NULL,
    PRIMARY KEY (`HoursID`),
    UNIQUE KEY `UK_VolunteerHours_Slot` (`SignupID`, `Day`, `FromTime`),
    KEY `IX_VolunteerHours_Volunteer` (`VolunteerID`, `Day`),
    KEY `IX_VolunteerHours_Club` (`ClubID`, `Day`, `Status`),
    KEY `IX_VolunteerHours_Action` (`ActionID`),
    KEY `IX_VolunteerHours_Entered` (`EnteredByUserID`),
    KEY `IX_VolunteerHours_Confirmed` (`ConfirmedByUserID`),
    CONSTRAINT `FK_VolunteerHours_Signups`
        FOREIGN KEY (`SignupID`) REFERENCES `VolunteerSignups` (`SignupID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- VolunteerCosts (as mysql/tables/385_VolunteerCosts.sql) ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VolunteerCosts` (
    `CostID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`     int(11) UNSIGNED NOT NULL,
    `ActionID`        int(11) UNSIGNED NULL DEFAULT NULL,
    `EntryID`         int(11) UNSIGNED NOT NULL,
    `Kind`            enum('travel','lodging','food','training','other') COLLATE utf8mb4_unicode_ci NOT NULL,
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`CostID`),
    UNIQUE KEY `UK_VolunteerCosts_Entry` (`EntryID`),
    KEY `IX_VolunteerCosts_Volunteer` (`VolunteerID`),
    KEY `IX_VolunteerCosts_Club` (`ClubID`),
    KEY `IX_VolunteerCosts_Added` (`AddedByUserID`),
    CONSTRAINT `FK_VolunteerCosts_Volunteers`
        FOREIGN KEY (`VolunteerID`) REFERENCES `Volunteers` (`VolunteerID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VolunteerCosts_Entries`
        FOREIGN KEY (`EntryID`) REFERENCES `TreasuryEntries` (`EntryID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- VolunteerConfirmations (as mysql/tables/386_VolunteerConfirmations.sql) --------------------------------------------------
CREATE TABLE IF NOT EXISTS `VolunteerConfirmations` (
    `ConfirmationID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `VolunteerID`     int(11) UNSIGNED NOT NULL,
    `FromDay`         date NULL DEFAULT NULL,
    `ToDay`           date NULL DEFAULT NULL,
    `Status`          enum('asked','issued') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'asked',
    `Minutes`         int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Actions`         varchar(2000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Training`        varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignerName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `SignerRole`      varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AskedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AskedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AskedAt`         datetime NULL DEFAULT NULL,
    `IssuedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `IssuedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `IssuedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ConfirmationID`),
    KEY `IX_VolunteerConfirmations_Volunteer` (`VolunteerID`, `Status`),
    KEY `IX_VolunteerConfirmations_Club` (`ClubID`, `Status`, `IssuedAt`),
    KEY `IX_VolunteerConfirmations_Asked` (`AskedByUserID`),
    KEY `IX_VolunteerConfirmations_Issued` (`IssuedByUserID`),
    CONSTRAINT `FK_VolunteerConfirmations_Volunteers`
        FOREIGN KEY (`VolunteerID`) REFERENCES `Volunteers` (`VolunteerID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- VolunteerReminders (as mysql/tables/387_VolunteerReminders.sql) ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS `VolunteerReminders` (
    `ClubID`   int(11) UNSIGNED NOT NULL,
    `Year`     smallint(5) UNSIGNED NOT NULL,
    `Step`     enum('first','last') COLLATE utf8mb4_unicode_ci NOT NULL,
    `SentAt`   datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Alerts`   smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`ClubID`, `Year`, `Step`),
    CONSTRAINT `FK_VolunteerReminders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---- the alerts (as mysql/tables/29_Notifications.sql) ------------------------------------------------------------------------
ALTER TABLE `Notifications` MODIFY COLUMN `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed','instalment_asked','instalment_decided','match_called','match_result','vote_called','vote_objection','vote_objection_decided','vote_cancelled','vote_reminder','vote_result','session_round','volunteer_signup','volunteer_decided','volunteer_hours','volunteer_confirmation','volunteer_report','volunteer_cancelled') NOT NULL;

-- ---- the consents' purposes (as mysql/tables/227_MemberConsents.sql) ----------------------------------------------------------
ALTER TABLE `MemberConsents` MODIFY COLUMN `Purpose`          enum('notice','rules','photos_internal','public_web','social_media','live_stream','recording_archive','results_names','minor_vote','volunteering') COLLATE utf8mb4_unicode_ci NOT NULL;

-- ---- the treasury's type (as mysql/defaultData/treasuryTypes.sql) -------------------------------------------------------------
INSERT INTO `TreasuryTypes` (`Direction`, `Code`, `NameHr`, `NameEn`, `Source`, `Sort`, `Active`)
    VALUES ('out', 'volunteer', 'Naknada troškova volontera', 'Volunteer costs', 'plan', 67, 1)
    ON DUPLICATE KEY UPDATE `NameHr` = VALUES(`NameHr`), `NameEn` = VALUES(`NameEn`), `Source` = VALUES(`Source`), `Sort` = VALUES(`Sort`), `Active` = 1;

-- ---- the version --------------------------------------------------------------------------------------------------------------
INSERT INTO `VersionDB` (`Version`) SELECT 33 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 33);
