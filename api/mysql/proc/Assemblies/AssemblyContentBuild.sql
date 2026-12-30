USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyContentBuild`;
DELIMITER $$
CREATE PROCEDURE `AssemblyContentBuild`(
    IN  _VoteID INT UNSIGNED,
    OUT _Json   MEDIUMTEXT
)
MyProc:BEGIN
    -- A SESSION'S CONTENT AS ONE TEXT (task 82), for its chain's `called` and `opened` events (and Votes.ContentHash of the opening):
    --   { Agenda: [{ ItemID, Seq, Title, Text, Decides, TypeCode, Majority, Secret, Kind, Seats, Options, Represents }],
    --     Files: [{ FileID, FileName, Sha256, SizeBytes }], Roll: [[MemberID, Eligible, Reason, Casts]] }
    -- voteChain.ts verifySession reads it back against the tables. Internal: selects nothing.
    DECLARE myitems, myfiles, myroll MEDIUMTEXT DEFAULT NULL;
    SET SESSION group_concat_max_len = 16777216;
    SELECT GROUP_CONCAT(CAST(JSON_OBJECT('ItemID', i.`ItemID`, 'Seq', i.`Seq`, 'Title', i.`Title`, 'Text', i.`Text`, 'Decides', i.`Decides`,
               'TypeCode', i.`TypeCode`, 'Majority', i.`Majority`, 'Secret', i.`Secret`, 'Kind', i.`Kind`, 'Seats', i.`Seats`,
               'Options', IFNULL(i.`Options`, JSON_ARRAY()), 'Represents', i.`Represents`) AS CHAR CHARACTER SET utf8mb4)
               ORDER BY i.`Seq` SEPARATOR ',')
        INTO myitems FROM `AssemblyItems` i WHERE i.`VoteID` = _VoteID;
    SELECT GROUP_CONCAT(CAST(JSON_OBJECT('FileID', f.`FileID`, 'FileName', f.`FileName`, 'Sha256', f.`Sha256`, 'SizeBytes', f.`SizeBytes`) AS CHAR CHARACTER SET utf8mb4)
               ORDER BY f.`FileID` SEPARATOR ',')
        INTO myfiles FROM `VoteFiles` f WHERE f.`VoteID` = _VoteID;
    SELECT GROUP_CONCAT(CONCAT('[', r.`MemberID`, ',', r.`Eligible`, ',"', r.`Reason`, '","', r.`Casts`, '"]') ORDER BY r.`MemberID` SEPARATOR ',')
        INTO myroll FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID;
    SET _Json = CAST(JSON_OBJECT('Agenda', CAST(CONCAT('[', IFNULL(myitems, ''), ']') AS JSON),
                                 'Files', CAST(CONCAT('[', IFNULL(myfiles, ''), ']') AS JSON),
                                 'Roll', CAST(CONCAT('[', IFNULL(myroll, ''), ']') AS JSON)) AS CHAR CHARACTER SET utf8mb4);
END $$

DELIMITER ;
