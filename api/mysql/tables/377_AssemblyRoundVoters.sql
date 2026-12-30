USE `naTerenu`;

-- WHO MAY VOTE IN A ROUND, FROZEN AT ITS OPENING (task 82, PLAN §4.27 step 3): one row per member of the roll with the right who was
-- present (Via room | online) or represented by a proxy whose holder was present (Via proxy, HolderMemberID, ProxyID). ONE PERSON,
-- ONE VOTE PER ITEM: the ballot itself is VoteCasts' (UK_VoteCasts_Member: one per member, by phone, by paper or by proxy -- the
-- server decides); this row says only HOW that member's one ballot may come. Paper 1 = it comes on paper, entered at the desk.
-- Coming in after the opening gives no vote in that round; leaving after it takes none away.
CREATE TABLE IF NOT EXISTS `AssemblyRoundVoters` (
    `VoteID`          int(11) UNSIGNED NOT NULL,
    `MemberID`        int(11) UNSIGNED NOT NULL,
    `Via`             enum('room','online','proxy') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Paper`           tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `HolderMemberID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `ProxyID`         int(11) UNSIGNED NULL DEFAULT NULL,
    PRIMARY KEY (`VoteID`, `MemberID`),
    KEY `IX_AssemblyRoundVoters_Member` (`MemberID`),
    KEY `IX_AssemblyRoundVoters_Holder` (`HolderMemberID`),
    CONSTRAINT `FK_AssemblyRoundVoters_Rounds`
        FOREIGN KEY (`VoteID`) REFERENCES `AssemblyRounds` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_AssemblyRoundVoters_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
