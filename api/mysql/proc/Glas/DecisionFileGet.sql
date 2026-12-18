USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DecisionFileGet`;
DELIMITER $$
CREATE PROCEDURE `DecisionFileGet`(
    IN _UserID INT UNSIGNED,
    IN _FileID INT UNSIGNED
)
MyProc:BEGIN
    -- A DECISION'S ATTACHMENT, for whoever may read the decision (DecisionAccess + its visibility; task 24). 117987 otherwise (a
    -- 403: also no such file). The API streams it from decisions/<ClubID>/… .
    -- Sets: file { FileID, DecisionID, ClubID, S3Key, FileName, MimeType, SizeBytes }.
    DECLARE myclub, mydecision INT UNSIGNED DEFAULT 0;
    DECLARE myvis VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT d.`ClubID`, d.`DecisionID`, d.`Visibility` INTO myclub, mydecision, myvis
        FROM `DecisionFiles` f INNER JOIN `Decisions` d ON d.`DecisionID` = f.`DecisionID`
        WHERE f.`FileID` = _FileID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117987 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `DecisionAccess`(_UserID, myclub, mycode, myboard, myenter, myrole);
    IF mycode <> 0 OR (myboard = 0 AND myvis <> 'members') THEN
        SELECT 117987 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, f.`FileID`, f.`DecisionID`, myclub AS `ClubID`, f.`S3Key`, f.`FileName`, f.`MimeType`, f.`SizeBytes`
        FROM `DecisionFiles` f WHERE f.`FileID` = _FileID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
