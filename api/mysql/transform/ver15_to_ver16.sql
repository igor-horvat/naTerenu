-- naTerenu DB v15 -> v16  THE COACH REGISTER AND CRIMINAL-RECORD CERTIFICATES (task 21; PLAN §4.12, §4.13, §5.8, §6
--                          `CoachProfile`, `BackgroundCheck`, `ChildWorkBan`, §9 question 17)
--
-- Adds: CoachProfiles (a coach's level, the Registar stručnih kadrova, the licence, the training hours, the contract, the
--       date of birth: the club's record) with CoachProposals (what a coach proposes about their own profile);
--       BackgroundAdded (anyone the president adds to the people who need a posebno uvjerenje: a volunteer, a driver);
--       BackgroundChecks (ONLY DATES AND "CLEAR: YES" -- no document, no content: there is no such column) and
--       ChildWorkBans ("ne smije raditi s djecom od <date>": a pending case or a conviction, the three dated steps --
--       never the offence); BackgroundReminders (what the daily step `background` sent, once each);
--       Clubs.BackgroundMonths (the club's interval for a new check; default 12: the law sets none);
--       SensitiveAccessLog.Context + person, ban (the log's background rows); Notifications.Type + background_reminder,
--       coach_warnings, coach_proposal, coach_proposal_decided.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver15_to_ver16.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the column guarded, the enums widened by appending, a guarded
-- version row).

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided') NOT NULL;

ALTER TABLE `SensitiveAccessLog` MODIFY COLUMN `Context` enum('roster','occurrence','list','member','check','export','person','ban') COLLATE utf8mb4_unicode_ci NOT NULL;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Clubs' AND COLUMN_NAME = 'BackgroundMonths');
SET @sql = IF(@has = 0, 'ALTER TABLE `Clubs` ADD COLUMN `BackgroundMonths` tinyint(3) UNSIGNED NOT NULL DEFAULT ''12'' AFTER `SecretarySeesBackground`', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- A COACH'S PROFILE IN THE CLUB'S COACH REGISTER (PLAN §4.12 step 1, §6 `CoachProfile`; task 21; Zakon o sportu čl. 17-20,
-- 29; RESEARCH §4.1). ONE ROW PER (CLUB, COACH): the club's own record of a person who holds a coach or team-manager role
-- there. Written by the president or the secretary (CoachProfileSave); the coach sees their own and PROPOSES changes
-- (CoachProposals). Every field may be empty: a club enters its real state, and the four warnings (CoachWarningsFill) never
-- block anything in this version.
--   Level              the coach's qualification level 1-5 (NULL = not entered). A level 1 coach may train under-16s alone
--                      only with pedagogical competences or a mentor of level 3 or higher (čl. 17-20)
--   InRegister         entered in the Registar stručnih kadrova (NISuS): 1 yes, 0 no, NULL not entered; only a coach in
--                      it may run training (čl. 29/3); RegisterNumber its number
--   Pedagogical        has pedagogical competences (pedagoško-psihološko-didaktičko-metodičko obrazovanje)
--   MentorName / MentorLevel   a mentor of level 3 or higher (who; typed: a coach of the club or not)
--   LicenceNumber / LicenceValidUntil   the federation's licence, where the federation asks for one (čl. 20/6)
--   TrainingHours / TrainingFrom        training hours in the current three-year period from TrainingFrom (20 renew it)
--   HasContract / ContractFrom          a contract with the club and from when (čl. 19/7)
--   BirthDate          the coach's date of birth as the club has it (a coach is of full age)
-- An erase clears UserID and keeps the row with CoachName (the club's record).
CREATE TABLE IF NOT EXISTS `CoachProfiles` (
    `CoachProfileID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `UserID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `CoachName`          varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Level`              tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `InRegister`         tinyint(1) UNSIGNED NULL DEFAULT NULL,
    `RegisterNumber`     varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Pedagogical`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `MentorName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `MentorLevel`        tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `LicenceNumber`      varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LicenceValidUntil`  date NULL DEFAULT NULL,
    `TrainingHours`      smallint(5) UNSIGNED NULL DEFAULT NULL,
    `TrainingFrom`       date NULL DEFAULT NULL,
    `HasContract`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `ContractFrom`       date NULL DEFAULT NULL,
    `BirthDate`          date NULL DEFAULT NULL,
    `CreatedAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt`          datetime NULL DEFAULT NULL,
    `UpdatedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `UpdatedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`CoachProfileID`),
    UNIQUE KEY `UK_CoachProfiles_One` (`ClubID`, `UserID`),
    KEY `IX_CoachProfiles_User` (`UserID`),
    KEY `IX_CoachProfiles_Updated` (`UpdatedByUserID`),
    CONSTRAINT `FK_CoachProfiles_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHAT A COACH PROPOSES ABOUT THEIR OWN PROFILE (PLAN §4.12 step 1 "the coach can propose changes"; task 21): the fields
-- as JSON (the same keys CoachProfileSave takes; the DTO checks each), one OPEN proposal per (club, coach) -- a new one
-- withdraws the old. The president or the secretary accepts it (the fields are written, as by CoachProfileSave) or refuses
-- it with a reason. An erase deletes the coach's proposals and clears who decided.
CREATE TABLE IF NOT EXISTS `CoachProposals` (
    `ProposalID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `UserID`           int(11) UNSIGNED NOT NULL,
    `Changes`          json NOT NULL,
    `Status`           enum('open','accepted','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `DecidedAt`        datetime NULL DEFAULT NULL,
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Reason`           varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`ProposalID`),
    KEY `IX_CoachProposals_Club` (`ClubID`, `Status`),
    KEY `IX_CoachProposals_User` (`UserID`),
    KEY `IX_CoachProposals_Decided` (`DecidedByUserID`),
    CONSTRAINT `FK_CoachProposals_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHO ELSE NEEDS A POSEBNO UVJERENJE (PLAN §4.13 step 1 "anyone the president adds (a volunteer, a driver)"; RESEARCH §4.1
-- "Concl.": volunteers too; task 21). The people with a coach or team-manager role in a group with minors need one by their
-- role (BackgroundRequiredFill); THIS TABLE holds the others the PRESIDENT adds -- an account the club knows (a role holder,
-- a guardian or helper of a member, an adult member). One OPEN row per (club, person); EndedAt = taken off the list (kept).
-- It holds no criminal-record data (who should be checked, not the result). An erase deletes the person's rows.
CREATE TABLE IF NOT EXISTS `BackgroundAdded` (
    `BgPersonID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`          int(11) UNSIGNED NOT NULL,
    `UserID`          int(11) UNSIGNED NOT NULL,
    `Kind`            enum('volunteer','driver','board','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'volunteer',
    `AddedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `AddedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedAt`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `EndedAt`         datetime NULL DEFAULT NULL,
    `EndedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`BgPersonID`),
    KEY `IX_BackgroundAdded_Club` (`ClubID`, `UserID`, `EndedAt`),
    KEY `IX_BackgroundAdded_User` (`UserID`),
    KEY `IX_BackgroundAdded_Added` (`AddedByUserID`),
    KEY `IX_BackgroundAdded_Ended` (`EndedByUserID`),
    CONSTRAINT `FK_BackgroundAdded_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A CRIMINAL-RECORD CERTIFICATE (posebno uvjerenje, ZPPOKER čl. 14(2); PLAN §4.13 step 2, §4.0, §6 `BackgroundCheck`, §9
-- question 17 -- the plan's recommendation, the lawyer confirms; task 21). ONE ROW PER CHECK, AND ONLY DATES AND "CLEAR: YES":
-- the table has NO column for the document, its content, an offence or a note, on purpose (GDPR čl. 10; RESEARCH §4.7;
-- bin/CheckSensitiveProcs.sh fails on one). A certificate that is NOT clear is not recorded here: the president records a
-- ChildWorkBan instead.
--   ConsentOn       the day the person consented to the request (the request is made only with it)
--   RequestedOn     the day the club asked for the certificate (not before ConsentOn)
--   IssuedOn        the certificate's day (not before RequestedOn); with it Clear = 1 ("clear: yes")
--   NextCheckOn     the next check: IssuedOn + the club's interval (Clubs.BackgroundMonths, default 12 months: the law sets
--                   none), possibly earlier; IntervalMonths the interval it was worked out with
--   Entered* / Changed*   who of the club (the president, the secretary by the club's switch) entered / last changed it
-- EVERY PROC THAT RETURNS OR CHANGES A ROW of this table for someone other than the caller writes SensitiveAccessLog in
-- the same call (PLAN §5.8). Who sees it: the president; the secretary only with Clubs.SecretarySeesBackground; the person
-- their own (BackgroundMine). Our admin never. An erase clears the ids and keeps the row with PersonName (the club's record).
CREATE TABLE IF NOT EXISTS `BackgroundChecks` (
    `BackgroundCheckID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `UserID`             int(11) UNSIGNED NULL DEFAULT NULL,
    `PersonName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConsentOn`          date NULL DEFAULT NULL,
    `RequestedOn`        date NULL DEFAULT NULL,
    `IssuedOn`           date NULL DEFAULT NULL,
    `Clear`              tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `NextCheckOn`        date NULL DEFAULT NULL,
    `IntervalMonths`     tinyint(3) UNSIGNED NOT NULL DEFAULT '12',
    `EnteredRole`        enum('president','secretary') COLLATE utf8mb4_unicode_ci NOT NULL,
    `EnteredByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`          datetime NULL DEFAULT NULL,
    `ChangedByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ChangedByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`BackgroundCheckID`),
    KEY `IX_BackgroundChecks_Person` (`ClubID`, `UserID`, `IssuedOn`),
    KEY `IX_BackgroundChecks_User` (`UserID`),
    KEY `IX_BackgroundChecks_Entered` (`EnteredByUserID`),
    KEY `IX_BackgroundChecks_Changed` (`ChangedByUserID`),
    CONSTRAINT `FK_BackgroundChecks_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- "NE SMIJE RADITI S DJECOM OD <DATE>" (PLAN §4.13 step 3, §6 `ChildWorkBan`; Zakon o sportu čl. 111; task 21): a PENDING
-- CASE (a criminal case for an offence against a minor is open: čl. 111/5) or a CONVICTION, recorded by the PRESIDENT ONLY
-- behind the step-up (ChildWorkBanCreate). IN THE SAME CALL the person leaves every group with minors (their GroupCoaches
-- rows of the current season's groups with minors) and every conversation of the club with minors (ChatRemoveFromMinors),
-- and no proc puts them back while the ban is open (ChildWorkBanGroupsEnforce, ClubRoleGroupsSet / ClubGroupCoachesSet:
-- 117895). NEVER THE OFFENCE: there is no such column (bin/CheckSensitiveProcs.sh).
--   FromDate       "ne smije raditi s djecom od"; RemovedOn the day the API took them out (the same call)
--   ConvictionOn   for a conviction: the day the club learned of it -- the three dated steps count from it:
--     RemovedBy      + 3 days: removed from the work with children (done by the API at once: RemovedOn)
--     ContractBy     + 8 days: the contract ended (ContractStep open | done | na, ContractDoneOn)
--     OfficeBy       + 30 days: the office left (OfficeStep, OfficeDoneOn)
--   A pending case has no steps (NULL); it may become a conviction (the same row: ChildWorkBanCreate with Kind conviction).
--   Lifted*        the ban lifted (audited; LiftReason, never a text): the conversations follow the roles again
--                  (ChatExclusionLift); the groups are assigned again by hand
-- Who sees it: the president; the secretary only with Clubs.SecretarySeesBackground; the person their own. Every look and
-- change is in SensitiveAccessLog. An erase clears the ids and keeps the row with PersonName (the club's record).
CREATE TABLE IF NOT EXISTS `ChildWorkBans` (
    `BanID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `UserID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `PersonName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Kind`             enum('pending','conviction') COLLATE utf8mb4_unicode_ci NOT NULL,
    `FromDate`         date NOT NULL,
    `RemovedOn`        date NULL DEFAULT NULL,
    `RemovedGroups`    smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `ConvictionOn`     date NULL DEFAULT NULL,
    `RemovedBy`        date NULL DEFAULT NULL,
    `ContractBy`       date NULL DEFAULT NULL,
    `ContractStep`     enum('open','done','na') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `ContractDoneOn`   date NULL DEFAULT NULL,
    `OfficeBy`         date NULL DEFAULT NULL,
    `OfficeStep`       enum('open','done','na') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `OfficeDoneOn`     date NULL DEFAULT NULL,
    `CreatedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CreatedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`        datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`        datetime NULL DEFAULT NULL,
    `LiftedAt`         datetime NULL DEFAULT NULL,
    `LiftedByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `LiftedByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `LiftReason`       enum('case_closed','acquitted','mistake','other') COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    PRIMARY KEY (`BanID`),
    KEY `IX_ChildWorkBans_Person` (`ClubID`, `UserID`, `LiftedAt`),
    KEY `IX_ChildWorkBans_User` (`UserID`),
    KEY `IX_ChildWorkBans_Created` (`CreatedByUserID`),
    KEY `IX_ChildWorkBans_Lifted` (`LiftedByUserID`),
    CONSTRAINT `FK_ChildWorkBans_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHAT THE DAILY STEP `background` SENT (PLAN §4.13 step 5, §4.12 step 2; task 21), ONCE EACH (UK_BackgroundReminders_Once):
--   digest       to the PRESIDENTS, once per ISO week (ForDate = its Monday): the counts of missing checks, checks due
--                again within 30 days or overdue, requested and not issued, and open steps -- COUNTS ONLY, never a name
--   step_before  to the presidents, 2 days before a ban's step is due (RefID = the ban, ForDate = the step's day)
--   step_due     on the step's day (up to 3 days late)
--   coaches      to the SECRETARIES (the presidents when there is none), once per ISO week: the count of the coach
--                register's warnings
-- Only ACTIVE clubs. An erase deletes the receiver's rows.
CREATE TABLE IF NOT EXISTS `BackgroundReminders` (
    `ReminderID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `UserID`      int(11) UNSIGNED NOT NULL,
    `Kind`        enum('digest','step_before','step_due','coaches') COLLATE utf8mb4_unicode_ci NOT NULL,
    `RefID`       int(11) UNSIGNED NOT NULL DEFAULT '0',
    `ForDate`     date NOT NULL,
    `SentAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ReminderID`),
    UNIQUE KEY `UK_BackgroundReminders_Once` (`Kind`, `ClubID`, `RefID`, `UserID`, `ForDate`),
    KEY `IX_BackgroundReminders_User` (`UserID`),
    CONSTRAINT `FK_BackgroundReminders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 16 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 16);
