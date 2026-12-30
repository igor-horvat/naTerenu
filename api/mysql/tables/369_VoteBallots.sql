USE `naTerenu`;

-- A PUBLIC VOTE'S CHOICES (task 81; PLAN §4.26 step 3): who voted how, one row per member and proposal, written by VoteCast with the
-- member's VoteCasts row and the chain's `cast` event (which carries the same choices). Never for a secret vote (VoteSecretBallots).
--   Answer   for | against | abstain (a yes / no proposal), option (a choice or an election: Picks), abstain
--   Picks    the option ids chosen, ascending ([12] for a choice, up to Seats ids for an election); NULL otherwise
CREATE TABLE IF NOT EXISTS `VoteBallots` (
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `MemberID`     int(11) UNSIGNED NOT NULL,
    `ProposalID`   int(11) UNSIGNED NOT NULL,
    `Answer`       enum('for','against','abstain','option') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Picks`        json NULL DEFAULT NULL,
    PRIMARY KEY (`VoteID`, `MemberID`, `ProposalID`),
    KEY `IX_VoteBallots_Proposal` (`ProposalID`),
    KEY `IX_VoteBallots_Member` (`MemberID`),
    CONSTRAINT `FK_VoteBallots_VoteCasts`
        FOREIGN KEY (`VoteID`, `MemberID`) REFERENCES `VoteCasts` (`VoteID`, `MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteBallots_VoteProposals`
        FOREIGN KEY (`ProposalID`) REFERENCES `VoteProposals` (`ProposalID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
