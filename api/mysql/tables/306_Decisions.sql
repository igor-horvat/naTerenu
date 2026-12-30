USE `naTerenu`;

-- THE REGISTER OF DECISIONS (knjiga odluka; PLAN §4.15 "The register of decisions", §6 `Decision`; task 24): every decision of the
-- club's bodies, entered by the secretary or the president, NUMBERED PER YEAR WITH NO GAPS (7/2027) and NEVER EDITED: no proc
-- updates or deletes a row (glas.spec.ts scans every proc; the only exception is AdminUserErase clearing EnteredByUserID). A
-- correction or a repeal is a NEW decision that names the old one (ReplacesDecisionID + ReplaceKind); the old one then shows
-- "zamijenjena odlukom 9/2027" -- worked out from the newer row, so the old row is never touched. One replacement per decision
-- (UK_Decisions_Replaces: the next correction names the newest).
--   Year / Number   the year of the DECISION'S DATE (SessionDate) and the next number of that year from DecisionCounters,
--                   taken inside the entering transaction (DecisionNumberNext): parallel entries wait and get consecutive
--                   numbers; a rollback takes its number back
--   Body            assembly (skupština) | board (upravni odbor) | president (predsjednik) | supervisory (nadzorni odbor; task 81)
--   SessionDate / Session   the day it was made and the session's name ("3. sjednica Upravnog odbora")
--   Visibility      board (the president, the treasurer, the secretary) | members (also every member, the members' full
--                   guardians and the club's staff: the app's ☰ › Odluke)
--   PollID          the poll that advised it (optional; a poll of the same club)
--   EnteredAt       a UTC instant
--   VoteID          task 81: the vote it was counted in (VoteDecisionEnter, once per vote: UK_Decisions_Vote); NULL = entered by hand
--   Consultation    task 81: 1 = the vote was ONLY A CONSULTATION (no statute clause for electronic voting): its Title starts with
--                   "Savjetovanje: " too, so an older app and every export say so
-- The kind of decision, its quorum and majority are the vote's (Votes, frozen at the call).
CREATE TABLE IF NOT EXISTS `Decisions` (
    `DecisionID`          int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ClubID`              int(11) UNSIGNED NOT NULL,
    `Year`                smallint(5) UNSIGNED NOT NULL,
    `Number`              int(11) UNSIGNED NOT NULL,
    `Body`                enum('assembly','board','president','supervisory') COLLATE utf8mb4_unicode_ci NOT NULL,
    `SessionDate`         date NOT NULL,
    `Session`             varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Title`               varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Text`                text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Visibility`          enum('board','members') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'board',
    `PollID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `ReplacesDecisionID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ReplaceKind`         enum('','correction','repeal') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredByUserID`     int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`       varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredByRole`       enum('president','secretary') COLLATE utf8mb4_unicode_ci NOT NULL,
    `EnteredAt`           datetime NOT NULL,
    `VoteID`              int(11) UNSIGNED NULL DEFAULT NULL,
    `Consultation`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    PRIMARY KEY (`DecisionID`),
    UNIQUE KEY `UK_Decisions_Number` (`ClubID`, `Year`, `Number`),
    UNIQUE KEY `UK_Decisions_Replaces` (`ReplacesDecisionID`),
    KEY `IX_Decisions_Club` (`ClubID`, `SessionDate`),
    KEY `IX_Decisions_Poll` (`PollID`),
    KEY `IX_Decisions_EnteredBy` (`EnteredByUserID`),
    UNIQUE KEY `UK_Decisions_Vote` (`VoteID`),
    CONSTRAINT `FK_Decisions_Clubs`
        FOREIGN KEY (`ClubID`) REFERENCES `Clubs` (`ClubID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Decisions_Polls`
        FOREIGN KEY (`PollID`) REFERENCES `Polls` (`PollID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_Decisions_Replaces`
        FOREIGN KEY (`ReplacesDecisionID`) REFERENCES `Decisions` (`DecisionID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
