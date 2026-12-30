USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteCountFill`;
DELIMITER $$
CREATE PROCEDURE `VoteCountFill`(
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- THE COUNT OF A VOTE'S BALLOTS (task 81; PLAN §4.26 step 5), from the public ballots (VoteBallots) or the secret box
    -- (VoteSecretBallots) -- one of the two holds the vote's choices. tmpVoteCounts (ProposalID, Answer, OptionID, Votes):
    --   Answer for | against | abstain | option (OptionID 0): how many ballots said so (option = picked one or more options)
    --   Answer pick (OptionID set): how many ballots picked that option or candidate
    -- Only numbers: nothing of who. VoteFinishApply puts them into the chain's `closed` event; voteCount.ts works out quorum and
    -- majority from them. Internal: selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteBallotsAll`;
    CREATE TEMPORARY TABLE `tmpVoteBallotsAll` (
        `ProposalID` int(11) UNSIGNED NOT NULL,
        `Answer`     varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `Picks`      json NULL
    ) ENGINE=InnoDB;
    INSERT INTO `tmpVoteBallotsAll` (`ProposalID`, `Answer`, `Picks`)
        SELECT b.`ProposalID`, b.`Answer`, b.`Picks` FROM `VoteBallots` b WHERE b.`VoteID` = _VoteID;
    INSERT INTO `tmpVoteBallotsAll` (`ProposalID`, `Answer`, `Picks`)
        SELECT s.`ProposalID`, s.`Answer`, s.`Picks` FROM `VoteSecretBallots` s WHERE s.`VoteID` = _VoteID;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteCounts`;
    CREATE TEMPORARY TABLE `tmpVoteCounts` (
        `ProposalID` int(11) UNSIGNED NOT NULL,
        `Answer`     varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `OptionID`   int(11) UNSIGNED NOT NULL DEFAULT 0,
        `Votes`      int(11) UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`ProposalID`, `Answer`, `OptionID`)
    ) ENGINE=MEMORY;
    INSERT INTO `tmpVoteCounts` (`ProposalID`, `Answer`, `OptionID`, `Votes`)
        SELECT a.`ProposalID`, a.`Answer`, 0, COUNT(*) FROM `tmpVoteBallotsAll` a GROUP BY a.`ProposalID`, a.`Answer`;
    INSERT INTO `tmpVoteCounts` (`ProposalID`, `Answer`, `OptionID`, `Votes`)
        SELECT a.`ProposalID`, 'pick', j.`OptionID`, COUNT(*)
        FROM `tmpVoteBallotsAll` a, JSON_TABLE(a.`Picks`, '$[*]' COLUMNS (`OptionID` INT UNSIGNED PATH '$')) j
        WHERE a.`Answer` = 'option' AND a.`Picks` IS NOT NULL
        GROUP BY a.`ProposalID`, j.`OptionID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpVoteBallotsAll`;
END $$

DELIMITER ;
