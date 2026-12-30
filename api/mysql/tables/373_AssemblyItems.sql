USE `naTerenu`;

-- A SESSION'S AGENDA (dnevni red; task 82, PLAN §4.27 step 1): written at the call, NEVER EDITED (a wrong agenda: cancel and call
-- again before the opening), hashed into the opening's content. One row per point, in order:
--   Decides     1 = the body votes on it (a round, AssemblyRoundOpen); 0 = a report, a discussion: nothing to vote
--   TypeCode / Majority / Secret / TypeArticle   the decision's type and what the statute says of it (StatuteDecisionTypes at the call)
--   Kind / Seats / Options   yes_no, a choice of one, an election of Seats (its candidates in Options: a JSON array of labels)
--   Represents  1 = an election of the persons authorised to represent the club: a change to the register (Zakon o udrugama cl. 27)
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
