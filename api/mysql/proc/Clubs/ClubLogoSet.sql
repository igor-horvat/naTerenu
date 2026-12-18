USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLogoSet`;
DELIMITER $$
CREATE PROCEDURE `ClubLogoSet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _S3Key  VARCHAR(255)       -- the key the API just stored under clubs/<ClubID>/; '' = remove
)
MyProc:BEGIN
    -- The club's logo: the president. The key is the API's own (never a client string); the
    -- old key comes back so the API deletes the old file after the commit.
    -- Codes: 117001 | 117002 | 117003 / 117004.
    -- Sets: logo { ClubID, OldKey }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myold VARCHAR(255) DEFAULT NULL;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`LogoS3Key` INTO myold FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    UPDATE `Clubs` SET `LogoS3Key` = NULLIF(IFNULL(_S3Key, ''), '') WHERE `ClubID` = _ClubID;
    SELECT 'logo' AS _set, _ClubID AS `ClubID`, myold AS `OldKey`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
