USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSignupRulesFileSet`;
DELIMITER $$
CREATE PROCEDURE `ClubSignupRulesFileSet`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _S3Key    VARCHAR(255),      -- the key the API just stored under clubs/<ClubID>/; '' = remove the file
    IN _FileName VARCHAR(150)
)
MyProc:BEGIN
    -- THE CLUB'S RULES AS A FILE (one PDF; PLAN §3.3; task 11): the president or the secretary.
    -- The key is the API's own (never a client string); the old key comes back so the API deletes
    -- the old file after the commit. THE RULES' VERSION IS STAMPED: a new file is a new text.
    -- Codes: 117001 | 117002 | 117003 / 117004.
    -- Sets: rules { ClubID, OldKey, RulesVersion }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myold VARCHAR(255) DEFAULT NULL;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT f.`RulesFileS3Key` INTO myold FROM `SignupForms` f WHERE f.`ClubID` = _ClubID;
    INSERT INTO `SignupForms` (`ClubID`, `RulesFileS3Key`, `RulesFileName`, `RulesVersion`, `UpdatedByUserID`)
        VALUES (_ClubID, NULLIF(IFNULL(_S3Key, ''), ''), IF(IFNULL(_S3Key, '') = '', '', LEFT(TRIM(IFNULL(_FileName, '')), 150)),
                IF(IFNULL(_S3Key, '') = '', '', DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')), _UserID)
        ON DUPLICATE KEY UPDATE `RulesFileS3Key` = VALUES(`RulesFileS3Key`), `RulesFileName` = VALUES(`RulesFileName`),
            `RulesVersion` = IF(VALUES(`RulesFileS3Key`) IS NULL AND IFNULL(`RulesText`, '') = '', '', DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:%i:%s')),
            `UpdatedByUserID` = _UserID;
    SELECT 'rules' AS _set, _ClubID AS `ClubID`, myold AS `OldKey`, f.`RulesVersion` FROM `SignupForms` f WHERE f.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
