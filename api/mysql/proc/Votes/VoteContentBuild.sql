USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteContentBuild`;
DELIMITER $$
CREATE PROCEDURE `VoteContentBuild`(
    IN  _VoteID INT UNSIGNED,
    OUT _Json   MEDIUMTEXT
)
MyProc:BEGIN
    -- WHAT A VOTE IS ABOUT, AS ONE JSON TEXT (task 81; PLAN §4.26 step 1): its proposals in their order, each with its options, the
    -- files with their SHA-256, and the roll ([[MemberID, Eligible, Reason, Casts], ...] by member):
    --   {"Roll": [...], "Files": [{FileID, FileName, Sha256, SizeBytes}], "Proposals": [{ProposalID, Seq, Kind, Title, Text, Seats,
    --    Options: [{OptionID, Seq, Label}]}]}
    -- (MySQL writes a JSON object's keys in its own order). The chain's `called` and `opened` events carry it; the opening's
    -- fingerprint (Votes.ContentHash) is of the `opened` event's text. bin/CheckVoteChain.js reads it back against the tables.
    -- Internal: selects nothing.
    DECLARE myprops, myfiles, myroll MEDIUMTEXT DEFAULT NULL;
    SET SESSION group_concat_max_len = 16777216;
    SELECT GROUP_CONCAT(CAST(JSON_OBJECT('ProposalID', p.`ProposalID`, 'Seq', p.`Seq`, 'Kind', p.`Kind`, 'Title', p.`Title`, 'Text', p.`Text`,
               'Seats', p.`Seats`,
               'Options', CAST(CONCAT('[', IFNULL((SELECT GROUP_CONCAT(CAST(JSON_OBJECT('OptionID', o.`OptionID`, 'Seq', o.`Seq`, 'Label', o.`Label`) AS CHAR CHARACTER SET utf8mb4)
                                                                   ORDER BY o.`Seq` SEPARATOR ',')
                                                   FROM `VoteOptions` o WHERE o.`ProposalID` = p.`ProposalID`), ''), ']') AS JSON)) AS CHAR CHARACTER SET utf8mb4)
               ORDER BY p.`Seq` SEPARATOR ',')
        INTO myprops FROM `VoteProposals` p WHERE p.`VoteID` = _VoteID;
    SELECT GROUP_CONCAT(CAST(JSON_OBJECT('FileID', f.`FileID`, 'FileName', f.`FileName`, 'Sha256', f.`Sha256`, 'SizeBytes', f.`SizeBytes`) AS CHAR CHARACTER SET utf8mb4)
               ORDER BY f.`FileID` SEPARATOR ',')
        INTO myfiles FROM `VoteFiles` f WHERE f.`VoteID` = _VoteID;
    SELECT GROUP_CONCAT(CONCAT('[', r.`MemberID`, ',', r.`Eligible`, ',"', r.`Reason`, '","', r.`Casts`, '"]') ORDER BY r.`MemberID` SEPARATOR ',')
        INTO myroll FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID;
    SET _Json = CAST(JSON_OBJECT('Proposals', CAST(CONCAT('[', IFNULL(myprops, ''), ']') AS JSON),
                                 'Files', CAST(CONCAT('[', IFNULL(myfiles, ''), ']') AS JSON),
                                 'Roll', CAST(CONCAT('[', IFNULL(myroll, ''), ']') AS JSON)) AS CHAR CHARACTER SET utf8mb4);
END $$

DELIMITER ;
