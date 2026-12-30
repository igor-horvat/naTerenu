USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyMinutesFileGet`;
DELIMITER $$
CREATE PROCEDURE `AssemblyMinutesFileGet`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED             -- the session
)
MyProc:BEGIN
    -- THE SIGNED MINUTES' SCAN TO READ (task 82): the board and the desk any time; a member or a parent on the session's roll
    -- (VoteMineFill, a club active or paused) ONCE THE MINUTES ARE LOCKED. Anybody else, and no scan: 118267 (a 403).
    -- Sets: file { VoteID, S3Key, FileName, MimeType, SizeBytes, Sha256 }.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk, myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode = 0 AND (myboard = 1 OR mydesk = 1) THEN
        SET myok = 1;
    ELSEIF EXISTS (SELECT 1 FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID AND m.`LockedAt` IS NOT NULL) THEN
        CALL `VoteMineFill`(_UserID, _VoteID);
        IF EXISTS (SELECT 1 FROM `tmpVoteMine`)
           AND EXISTS (SELECT 1 FROM `Votes` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
                       WHERE v.`VoteID` = _VoteID AND v.`Mode` = 'session' AND c.`Status` IN ('active', 'paused')) THEN
            SET myok = 1;
        END IF;
    END IF;
    IF myok = 0 OR NOT EXISTS (SELECT 1 FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID AND m.`ScanS3Key` <> '') THEN
        SELECT 118267 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, m.`VoteID`, m.`ScanS3Key` AS `S3Key`, m.`ScanFileName` AS `FileName`, m.`ScanMimeType` AS `MimeType`,
           m.`ScanSizeBytes` AS `SizeBytes`, m.`ScanSha256` AS `Sha256`
        FROM `AssemblyMinutes` m WHERE m.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
