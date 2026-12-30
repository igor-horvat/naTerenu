USE `naTerenu`;

-- PAPER, ENTERED BY TWO PEOPLE (task 82, PLAN §4.27 step 2): a member who votes on paper hands the ballot in; the desk types it.
--   ballot   a PUBLIC round: one member's paper ballot. The first person's entry waits here (pending); A SECOND, DIFFERENT PERSON
--            typing the same choices makes it the member's one ballot (VoteCast, CastAs 'paper'; the entry confirmed); different
--            choices are refused (118280) and the two look at the paper again
--   totals   a SECRET round: ONLY THE PAPER TOTALS -- Ballots in the box, Invalid of them, and per proposal the counts (Counts, as
--            VoteCountFill counts: [{ ProposalID, Answer, OptionID, Votes }]) -- never a member: the same two-person rule; the
--            confirmed totals go into the round's close (PaperCounts) beside the phones' box
-- ChoicesKey is the entry's canonical form (what the second entry must match). A pending entry may be withdrawn (a typo).
-- The names stay when an account is erased.
CREATE TABLE IF NOT EXISTS `AssemblyPaperEntries` (
    `EntryID`            int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`             int(11) UNSIGNED NOT NULL,
    `Kind`               enum('ballot','totals') COLLATE utf8mb4_unicode_ci NOT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `ChoicesKey`         mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
    `Ballots`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Invalid`            smallint(5) UNSIGNED NOT NULL DEFAULT '0',
    `Status`             enum('pending','confirmed','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
    `EnteredByUserID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `EnteredByName`      varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `EnteredAt`          datetime NOT NULL,
    `ConfirmedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ConfirmedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ConfirmedAt`        datetime NULL DEFAULT NULL,
    PRIMARY KEY (`EntryID`),
    KEY `IX_AssemblyPaperEntries_Round` (`VoteID`, `Kind`, `Status`),
    KEY `IX_AssemblyPaperEntries_Member` (`MemberID`),
    KEY `IX_AssemblyPaperEntries_EnteredBy` (`EnteredByUserID`),
    KEY `IX_AssemblyPaperEntries_ConfirmedBy` (`ConfirmedByUserID`),
    CONSTRAINT `FK_AssemblyPaperEntries_Rounds`
        FOREIGN KEY (`VoteID`) REFERENCES `AssemblyRounds` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
