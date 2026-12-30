USE `naTerenu`;

-- THE SECRET BALLOT BOX (task 81; PLAN §4.26 step 3, §6 `SecretBallot`): WHAT WAS CHOSEN, APART FROM WHO CHOSE IT. One row per cast
-- and proposal, written by VoteCast in the cast's transaction, with NOTHING THAT LEADS BACK TO THE VOTER: no member, no user, no time,
-- no counter (the key is RANDOM_BYTES, so the rows' order is random too), no DateLC; never in a log, an alert, an audit row or an error
-- report (VoteCast's handler logs a number only). votes2.db.spec.ts searches the whole database for a link. What the server's
-- administrator could still do is PLAN §4.26 "The limits".
--   Answer / Picks   as VoteBallots
-- Closing the vote hashes the box (every row, ordered by BallotKey) into the chain's `closed` event: a row added, removed or changed
-- after the end is found by bin/CheckVoteChain.js; before the end, the box must hold exactly one row per cast and proposal.
CREATE TABLE IF NOT EXISTS `VoteSecretBallots` (
    `BallotKey`    char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `ProposalID`   int(11) UNSIGNED NOT NULL,
    `Answer`       enum('for','against','abstain','option') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Picks`        json NULL DEFAULT NULL,
    PRIMARY KEY (`BallotKey`),
    KEY `IX_VoteSecretBallots_Proposal` (`VoteID`, `ProposalID`),
    CONSTRAINT `FK_VoteSecretBallots_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteSecretBallots_VoteProposals`
        FOREIGN KEY (`ProposalID`) REFERENCES `VoteProposals` (`ProposalID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
