USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteFileGet`;
DELIMITER $$
CREATE PROCEDURE `VoteFileGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED,
    IN _FileID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE ATTACHMENT OF A VOTE TO READ (task 81): the board of the vote's club (VoteBoardAccess), or a member or a parent with a row
    -- on its roll (VoteMineFill, a club active or paused) -- anybody else and a file of another vote 118258 (a 403). Answers where
    -- the file is (the API streams it; nothing is logged but the id).
    -- Sets: file { FileID, S3Key, FileName, MimeType, SizeBytes, Sha256 }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF myclub > 0 AND mycode = 0 THEN
        SET myok = 1;
    ELSEIF myclub > 0 THEN
        CALL `VoteMineFill`(_UserID, _VoteID);
        IF EXISTS (SELECT 1 FROM `tmpVoteMine`) AND EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = myclub AND c.`Status` IN ('active', 'paused')) THEN
            SET myok = 1;
        END IF;
    END IF;
    IF myok = 0 OR NOT EXISTS (SELECT 1 FROM `VoteFiles` f WHERE f.`FileID` = _FileID AND f.`VoteID` = _VoteID) THEN
        SELECT 118258 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, f.`FileID`, f.`S3Key`, f.`FileName`, f.`MimeType`, f.`SizeBytes`, f.`Sha256`
        FROM `VoteFiles` f WHERE f.`FileID` = _FileID AND f.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
