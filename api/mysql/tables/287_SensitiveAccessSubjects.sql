USE `naTerenu`;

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
