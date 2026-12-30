USE `naTerenu`;

-- A PROPOSAL'S OPTIONS (task 81; PLAN §4.26 step 1): the choices of a `choice` proposal, the candidates of an `election` (typed names:
-- a candidate need not be a member with an account). 2..30 per proposal, written at the call with the proposal, never edited.
CREATE TABLE IF NOT EXISTS `VoteOptions` (
    `OptionID`     int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `ProposalID`   int(11) UNSIGNED NOT NULL,
    `Seq`          tinyint(3) UNSIGNED NOT NULL,
    `Label`        varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
    PRIMARY KEY (`OptionID`),
    UNIQUE KEY `UK_VoteOptions_Seq` (`ProposalID`, `Seq`),
    CONSTRAINT `FK_VoteOptions_VoteProposals`
        FOREIGN KEY (`ProposalID`) REFERENCES `VoteProposals` (`ProposalID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
