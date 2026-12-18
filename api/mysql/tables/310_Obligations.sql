USE `naTerenu`;

-- OBVEZA KLUBA (task 25; PLAN §4.16, §5.10, §6 `Obligation (club, kind, subject?, due, status, source)`): ONE THING THE LAW STILL
-- WANTS FROM THE CLUB, raised by the daily step `obligations` -- ObligationsFill(club, day), THE ONE WRITER of new rows, IDEMPOTENT
-- (a second run of the same day adds and changes nothing) -- and decided by the board (ClubObligationDecide).
--   Kind          ObligationKinds.Code
--   ObKey         THE SUBJECT AND THE OCCURRENCE, so one condition is one row and a NEW occurrence is a new row:
--                   m:<MemberID>[|<day>]   a member (medical_missing; medical_expired with its "fit until"; member_data)
--                   u:<UserID>[|<day>]     a coach (coach_register; coach_licence with the licence's day)
--                   p:<UserID>|<day or ->  a person needing a criminal-record check (the next check's day; - = none)
--                   b:<BanID>:<step>       a step of a conviction (removed | contract | office)
--                   y:<year>               a yearly report (annual_report, volunteers_report)
--                   d:<day>                the day of an assembly session or of a change of the club's data
--                   none | last:<day>      statement_old (never imported | the last import's day)
--                   aed                    aed_first_aid
--   Source        data (RESOLVED by the fill when the data no longer shows it) | calendar (stays until decided)
--   MemberID / UserID / PersonID / SubjectName   who it is about (none for a club-wide one); the name as when last seen
--   Detail        what exactly: member_data 'oib' | 'birth' | 'oib,birth'; coach_register 'no' | 'unknown'; background_check
--                 'missing' | 'expired' | 'due'; ban_step the step; statement_old 'none' | 'old'; registry / RNO the fields
--                 that changed that day ('address,name,president')
--   DueDate       the day it is due (NULL = now / no legal deadline)
--   Status        open | done (the board did it) | dismissed (does not apply, with a reason) | resolved (the data no longer
--                 shows it: set by the fill; a resolved row raised again is open again)
--   Reason / Note the board's decision: Reason on_paper | left_club | not_needed | other; Note free text up to 300 -- NEVER on a
--                 Sensitive kind (a medical certificate, a criminal-record check: PLAN §4.0, no diagnosis, no offence)
-- Erase: DecidedByUserID cleared (the name stays: the club's record); a data row about the erased coach / person is deleted (the
-- fill raises what still holds). No proc deletes any other row.
CREATE TABLE IF NOT EXISTS `Obligations` (
    `ObligationID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`           int(11) UNSIGNED NOT NULL,
    `Kind`             varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ObKey`            varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Source`           enum('data','calendar') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `UserID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `PersonID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `SubjectName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Detail`           varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DueDate`          date NULL DEFAULT NULL,
    `Status`           enum('open','done','dismissed','resolved') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `FirstSeenOn`      date NOT NULL,
    `LastSeenOn`       date NOT NULL,
    `ResolvedOn`       date NULL DEFAULT NULL,
    `Reason`           enum('','on_paper','left_club','not_needed','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`ObligationID`),
    UNIQUE KEY `UK_Obligations_Key` (`ClubID`, `Kind`, `ObKey`),
    KEY `IX_Obligations_Club` (`ClubID`, `Status`, `DueDate`),
    KEY `IX_Obligations_Member` (`MemberID`),
    KEY `IX_Obligations_User` (`UserID`),
    KEY `IX_Obligations_DecidedBy` (`DecidedByUserID`),
    CONSTRAINT `FK_Obligations_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Obligations_Kinds`
        FOREIGN KEY (`Kind`) REFERENCES `ObligationKinds` (`Code`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
