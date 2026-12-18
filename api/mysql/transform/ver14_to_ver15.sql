-- naTerenu DB v14 -> v15  MEDICAL CERTIFICATES AND THE SENSITIVE-DATA LOG (task 20; PLAN §4.11, §5.8, §6 `MedicalCheck`,
--                          `SensitiveAccessLog`, §9 question 16)
--
-- Adds: MedicalChecks (one row per exam: ONLY DATES AND THE GUARDIAN'S-CONSENT TICK -- no diagnosis, no text, no scan:
--       there is no such column), SensitiveAccessLog (append-only: who, the role at that moment, the club, the kind, the
--       action, the context, when, from which app) with SensitiveAccessSubjects (whose data each row covers), and
--       MedicalReminders (what the daily step `medical` sent, once per step); Notifications.Type + medical_reminder,
--       medical_digest.
-- Run:  bash bin/importInDBFromFile.sh -f mysql/transform/ver14_to_ver15.sql
--       bash bin/saveProceduresInDB.sh
-- Idempotent: safe to run twice (CREATE TABLE IF NOT EXISTS, the enum widened by appending, a guarded version row).

ALTER TABLE `Notifications` MODIFY COLUMN `Type` ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest') NOT NULL;

-- A MEMBER'S MEDICAL CERTIFICATE (liječnička svjedodžba; PLAN §4.11, §4.0, §6 `MedicalCheck`, §9 question 16 -- the
-- plan's recommendation, the lawyer confirms; task 20). ONE ROW PER EXAM, AND ONLY DATES AND A TICK: the table has NO
-- column for a diagnosis, a restriction, a note, a text or a scan, on purpose (GDPR čl. 9; RESEARCH §4.7). The CURRENT
-- certificate of a member is the row with the latest ExamDate (then the highest id); MedicalStatusFill is THE ONE PLACE
-- a status is worked out from it (valid / expiring within 30 days / expired / missing).
--   ExamDate         the day of the exam (not in the future)
--   FitUntil         "sposoban do": worked out as ExamDate + IntervalMonths - 1 day, and possibly SHORTENED by whoever
--                    typed it (never longer than worked out)
--   IntervalMonths   the interval it was worked out with: the member's section's MedicalMonths (24 class IA, 12 IB-IIIC,
--                    or the club's shorter one; Pravilnik NN 27/2026 čl. 6), the shortest when in several sections
--   GuardianConsent  for a MINOR at the exam: 1 = the guardian's consent form for the exam was handed in (čl. 9), 0 = not
--                    (shown as a warning); NULL = an adult (not asked)
--   EnteredBy        staff (the secretary, the president, a coach of the member's group) | guardian (full: mama, tata,
--                    skrbnik) | self (the member) -- a guardian's or the member's entry shows "unio roditelj" / "unio
--                    član" until staff confirm it from the paper (ConfirmedAt)
--   Confirmed*       who of the staff confirmed it (a staff entry is confirmed by its writer)
-- EVERY PROC THAT RETURNS OR CHANGES A ROW of this table for someone other than the caller and the caller's own children
-- writes SensitiveAccessLog in the same call (PLAN §5.8; bin/CheckSensitiveProcs.sh fails otherwise). Our admin's
-- procs and the accountant's exports never read it. A row is deleted only by MedicalCheckDelete (a mistake; logged).
-- An erase clears the user ids (the names stay: the club's record of who entered it).
CREATE TABLE IF NOT EXISTS `MedicalChecks` (
    `MedicalCheckID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`             int(11) UNSIGNED NOT NULL,
    `MemberID`           int(11) UNSIGNED NOT NULL,
    `ExamDate`           date NOT NULL,
    `FitUntil`           date NOT NULL,
    `IntervalMonths`     tinyint(3) UNSIGNED NOT NULL,
    `GuardianConsent`    tinyint(1) UNSIGNED NULL DEFAULT NULL,
    `EnteredBy`          enum('staff','guardian','self') COLLATE utf8mb4_unicode_ci NOT NULL,
    `EnteredRole`        enum('president','secretary','coach','guardian','self') COLLATE utf8mb4_unicode_ci NOT NULL,
    `EnteredByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`          datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ChangedAt`          datetime NULL DEFAULT NULL,
    `ConfirmedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`MedicalCheckID`),
    KEY `IX_MedicalChecks_Member` (`MemberID`, `ExamDate`),
    KEY `IX_MedicalChecks_Club` (`ClubID`, `FitUntil`),
    KEY `IX_MedicalChecks_Entered` (`EnteredByUserID`),
    KEY `IX_MedicalChecks_Confirmed` (`ConfirmedByUserID`),
    CONSTRAINT `FK_MedicalChecks_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_MedicalChecks_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- THE SENSITIVE-DATA LOG (evidencija uvida; PLAN §5.8, §4.11 step 7, §4.13 step 4, §6 `SensitiveAccessLog`; task 20):
-- every look at and every change of health data (and, from task 21, criminal-record data) BY SOMEONE OTHER THAN THE
-- PERSON AND THEIR OWN GUARDIANS. APPEND-ONLY: written ONLY by SensitiveAccessLogAdd, which THE PROCEDURES THEMSELVES
-- call in the same call that reads or writes (so no route can read without a trace; bin/CheckSensitiveProcs.sh fails on
-- a proc that touches MedicalChecks / BackgroundChecks and does not call it). No proc updates or deletes a row, except
-- AdminUserErase, which ANONYMISES the actor (ByUserID NULL, ByName '') and keeps the row.
--   ByUserID / ByName  who (the name as it was then)
--   ByRole             the role that gave the access AT THAT MOMENT: president | secretary | coach (team_manager,
--                      treasurer: never -- they have no access; kept in the enum for task 21's switches)
--   Kind               medical | background (task 21)
--   Action             list (a roster's icons, an occurrence's list, the list: ONE ROW PER LIST OPENED, its members in
--                      SensitiveAccessSubjects) | view (one member's page) | create | change | delete | export
--   Context            roster | occurrence | list | member | check | export: where it happened
--   GroupID / EventID / OccurDate   what was opened (a roster's group, an occurrence)
--   Subjects           how many people's data the row covers (its SensitiveAccessSubjects rows)
--   App                the session's app (UserSessions.AppName by the token's jti): naterenu (the app and its web
--                      build) | srv (the console) | '' (not known)
-- WHO READS IT: the president (the whole club; ClubSensitiveLogGet), each person "who looked at mine"
-- (MemberSensitiveLogGet: the member themself and their guardians), our admin COUNTS ONLY (AdminSensitiveLogCounts).
-- It is in the user's export (the rows they made; the rows about their own records) and survives an erase anonymised.
CREATE TABLE IF NOT EXISTS `SensitiveAccessLog` (
    `LogID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`     int(11) UNSIGNED NOT NULL,
    `At`         datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `ByUserID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`     varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByRole`     enum('president','secretary','coach','team_manager','treasurer') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`       enum('medical','background') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Action`     enum('list','view','create','change','delete','export') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Context`    enum('roster','occurrence','list','member','check','export') COLLATE utf8mb4_unicode_ci NOT NULL,
    `GroupID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EventID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `OccurDate`  date NULL DEFAULT NULL,
    `Subjects`   smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `App`        varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    PRIMARY KEY (`LogID`),
    KEY `IX_SensitiveAccessLog_Club` (`ClubID`, `At`),
    KEY `IX_SensitiveAccessLog_By` (`ByUserID`),
    CONSTRAINT `FK_SensitiveAccessLog_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHOSE DATA A SENSITIVE-DATA LOG ROW COVERS (PLAN §5.8 "whose data (member or person)"; task 20): one row per member
-- (medical: the club's member record, and its person at that moment) or per person (task 21: a coach's background
-- check). A list opened is ONE log row with one subject row per member on it -- what "who looked at mine" reads.
-- The caller's own record and their own children are never subjects (SensitiveAccessLogAdd drops them: a guardian's
-- look at their own child is not logged). APPEND-ONLY, as the log.
CREATE TABLE IF NOT EXISTS `SensitiveAccessSubjects` (
    `SubjectID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `LogID`      int(11) UNSIGNED NOT NULL,
    `MemberID`   int(11) UNSIGNED NULL DEFAULT NULL,
    `PersonID`   int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`SubjectID`),
    KEY `IX_SensitiveAccessSubjects_Log` (`LogID`),
    KEY `IX_SensitiveAccessSubjects_Member` (`MemberID`, `LogID`),
    KEY `IX_SensitiveAccessSubjects_Person` (`PersonID`, `LogID`),
    CONSTRAINT `FK_SensitiveAccessSubjects_Log`
        FOREIGN KEY (`LogID`) REFERENCES `SensitiveAccessLog` (`LogID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- WHAT THE DAILY STEP `medical` SENT (PLAN §4.11 step 5, §5.11; task 20), ONCE PER STEP: one row per reminder and
-- receiver, so a second run the same day (or the next day) adds nothing (UK_MedicalReminders_Once).
--   Kind     d30 | d7 | d0  -- to the member's adults (full guardians, and the member's own account) 30 and 7 days
--                              before the day a certificate is needed (FitUntil, or for a new member the joining day +
--                              1 month) and on that day (up to 3 days late, should the job miss a day)
--            digest         -- the weekly counts to the secretary (the presidents when the club has none) and to each
--                              coach for their groups ("uskoro istječe 3, istekla 1, nema je 2"); ONE PER ISO WEEK
--   ForDate  the day it is about (d*: the due day; digest: the week's Monday)
--   MemberID the member (0 for a digest: no foreign key)
-- Only ACTIVE clubs (ClubSendCheck 'parents': nothing in setup). A warning only: nothing is ever blocked. An erase
-- deletes the account's rows.
CREATE TABLE IF NOT EXISTS `MedicalReminders` (
    `ReminderID`  int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`      int(11) UNSIGNED NOT NULL,
    `MemberID`    int(11) UNSIGNED NOT NULL DEFAULT '0',
    `UserID`      int(11) UNSIGNED NOT NULL,
    `Kind`        enum('d30','d7','d0','digest') COLLATE utf8mb4_unicode_ci NOT NULL,
    `ForDate`     date NOT NULL,
    `SentAt`      datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ReminderID`),
    UNIQUE KEY `UK_MedicalReminders_Once` (`Kind`, `ClubID`, `MemberID`, `UserID`, `ForDate`),
    KEY `IX_MedicalReminders_User` (`UserID`),
    KEY `IX_MedicalReminders_Member` (`MemberID`),
    CONSTRAINT `FK_MedicalReminders_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `VersionDB` (`Version`) SELECT 15 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `VersionDB` WHERE `Version` = 15);
