USE `naTerenu`;

-- WHO VOTED (task 81; PLAN §4.26 steps 2-3, §6 `VoteCast`): THE IDENTITY SIDE OF A BALLOT, one row per member on the roll who voted --
-- the member themself or a full guardian, as the frozen roll's Casts says; task 82, in a session's round: `proxy` (the holder of the
-- member's proxy, AssemblyRoundVoters) or `paper` (a paper ballot entered by two people at the desk, AssemblyPaperEntries). UNIQUE (VoteID, MemberID): a second tap, two phones at
-- once, two parents of one child -- ONE row, the rest refused (118251). The ONE writer is VoteCast.
--   Receipt   random (RANDOM_BYTES), shown once to the voter: on the list of counted receipts after the end (VoteMineGet), it
--             proves THAT the vote was counted -- never WHAT was chosen
--   ChainSeq  the vote's chain event of this cast
-- A PUBLIC vote's choices are VoteBallots (by member); A SECRET vote's are VoteSecretBallots, which share NOTHING with this row: no
-- key, no time, no order. Who cast it keeps the name when the account is erased; the cast stays counted (the member's record is the
-- club's).
CREATE TABLE IF NOT EXISTS `VoteCasts` (
    `CastID`        int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`        int(11) UNSIGNED NOT NULL,
    `MemberID`      int(11) UNSIGNED NOT NULL,
    `CastAs`        enum('self','guardian','proxy','paper') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'self',
    `CastByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `CastByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CastAt`        datetime(3) NOT NULL,
    `Receipt`       char(14) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `ChainSeq`      int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`CastID`),
    UNIQUE KEY `UK_VoteCasts_Member` (`VoteID`, `MemberID`),
    UNIQUE KEY `UK_VoteCasts_Receipt` (`VoteID`, `Receipt`),
    KEY `IX_VoteCasts_Member` (`MemberID`),
    KEY `IX_VoteCasts_CastBy` (`CastByUserID`),
    CONSTRAINT `FK_VoteCasts_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteCasts_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
