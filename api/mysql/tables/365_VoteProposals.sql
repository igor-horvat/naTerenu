USE `naTerenu`;

-- A VOTE'S PROPOSALS (task 81; PLAN §4.26 step 1, §6 `VoteProposal`): what the members vote on, WRITTEN AT THE CALL, in one
-- transaction with the vote, and NEVER EDITED (no proc updates or deletes a row: votes.spec.ts). A mistake in a text is cancelled and
-- called again. When the vote opens, the texts (with the options and the files' fingerprints) are hashed into Votes.ContentHash and the
-- chain's `opened` event (VoteOpenApply): a row changed later is found by bin/CheckVoteChain.js.
--   Seq    1..10, the order on the ballot
--   Kind   yes_no   = za / protiv / suzdržan
--          choice   = one of several options (VoteOptions), or suzdržan
--          election = up to Seats people of the candidates typed as options, or suzdržan
--   Seats  election only: how many are elected (1..the number of candidates); 1 otherwise
CREATE TABLE IF NOT EXISTS `VoteProposals` (
    `ProposalID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`       int(11) UNSIGNED NOT NULL,
    `Seq`          tinyint(3) UNSIGNED NOT NULL,
    `Kind`         enum('yes_no','choice','election') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'yes_no',
    `Title`        varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Text`         text COLLATE utf8mb4_unicode_ci NOT NULL,
    `Seats`        tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    PRIMARY KEY (`ProposalID`),
    UNIQUE KEY `UK_VoteProposals_Seq` (`VoteID`, `Seq`),
    CONSTRAINT `FK_VoteProposals_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
