USE `naTerenu`;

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
